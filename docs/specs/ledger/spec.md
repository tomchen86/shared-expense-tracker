# Ledger

## Purpose

Bookkeeping: the amount rules (each currency's decimal places, how amount text is parsed and turned back into text, the amount limit, splitting evenly, splitting by percentage, splitting in proportion, and expense dates), and, in the mobile app, the expense form that adds and edits expenses, splitting with a group, stored expenses, the expense list on the Expenses tab, and an expense's details screen. The amount rules live in `packages/domain`, and every client applies the same ones (ADR-0002, ADR-0004); the mobile app stores expenses in the local data (ADR-0006). The expense forms are New Expense, which adds an expense, and Edit Expense, which edits one. A personal expense is an expense that belongs to the local identity's personal space and whose payments and shares are all the personal participant's (SHELL-2.1). A group expense is an expense that belongs to a group's space, with its payments and shares all recorded under the member IDs of this group's members; for members, your member, former members and a member's current name, see groups. Your participants are the personal participant and your member in each group; what you paid in an expense is the sum of the amounts of your participants in its payments, and your share is the sum of the amounts of your participants in its shares. A group expense that involves you is a group expense with one of your participants in its payments or shares, even when that share is 0. The form's space is the group while "Split with others" is on and a group is selected, and the personal space at other times; the split fields are "Split with others", the group, the payers, the amount each payer paid (LEDGER-250.1), the people sharing, the split, each person sharing's percentage (LEDGER-283.2), each person sharing's share amount when the split is By amount (LEDGER-291.1), the items and whom each item is for when the split is By item (LEDGER-300.1, LEDGER-301.1), and, under these two splits, the Left over split (LEDGER-293.2), who shares the Left over (LEDGER-294.1) and each person sharing's Left over percentage (LEDGER-295.1); the split is how the people sharing split this amount, and is Equally, By percentage, By amount or By item (LEDGER-282.3); a share amount is the amount a person sharing bears first under By amount; an item is a row under By item, with a name, an amount and the people it is for, who split it equally, and an item's number ("Item 1") is its place in the list, only shown, not stored; the assigned amounts are each person's share amount under By amount and each item's amount under By item, and the Left over is the amount left after the assigned amounts are subtracted from the form's amount; for the split a group expense stores, see LEDGER-287.4, and every split this spec speaks of is that one; the split a shared ledger's event carries in its money unit (sync's SYNC-381.1) is written here as "the split the money unit carries": the mobile app writes a shared ledger expense's split as it (SYNC-435.1), and that expense's split on every phone is the one its money unit gives (SYNC-391.2, LEDGER-288.3); the form's lists are the category list, Select Group, Who Paid?, Split Between, the Split list that chooses the split, the Left Over list that chooses the Left over split, Shared Between, which chooses who shares the Left over, and Who Shares It?, which chooses whom an item is for: on iOS they are system menus (LEDGER-100.3, LEDGER-297.1, LEDGER-304.1), on Android sheets (LEDGER-101.3, LEDGER-298.1, LEDGER-305.1); closing a list is leaving the list and going back to the form, which neither selects nor removes any option, by tapping outside the menu in the sheet on iOS, and on Android by tapping Cancel or Done, or pressing the back button. The order of the people sharing is the order in which they were selected (LEDGER-49.2), Members' order right after a group is selected (LEDGER-50.5), and the stored order once saved (LEDGER-58.1). The phone region's currency is the currency used by the phone's first preferred language and region. The form's currency is, on New Expense, the new expense's currency (LEDGER-15.1), and on Edit Expense, this expense's currency when the form was opened (LEDGER-16.1); the text in the amount field is a valid amount when, after LEDGER-19.1's conversion, it can be turned into minor units of the form's currency by LEDGER-2.1 to LEDGER-4.1. The form has changes when any of the amount, title, category, date, note or split fields (LEDGER-59.5) differs from when the form was opened; the amount, title and note are compared ignoring leading and trailing spaces. The device's time zone is the time zone the JavaScript runtime reports, and today is today in the device's time zone (LEDGER-8.1). The expense list is the Expenses tab's root screen, with the period row (LEDGER-108.2) and the total above the list (LEDGER-35.6) at the top, and below them the cards of the expenses in the period; the details screen is the screen pushed when a card is tapped, which shows one expense. The period is the dates the expense list or a group's screen shows now: a month, a year, the last three months, a custom range or the whole period (LEDGER-107.2), and each of the two screens has its own period; this month is the month today is in, last month is the month before it, and this year is the year today is in; the period name is the name shown on the period row (LEDGER-108.2). The expenses a screen can list are the expenses it would list regardless of the period: on the expense list, the personal expenses not in the trash and the group expenses not in the trash that involve you; on a group's screen, this group's expenses not in the trash. The total above the list is the line below the period row: for the expense list's, see LEDGER-35.6, and for a group's screen's, GROUPS-68.9. Filters is the screen opened from the expense list or a group's screen that sets which expenses that screen shows (LEDGER-109.2). A filter is the conditions, other than the period and search, that narrow the cards on the expense list or a group's screen: Category, Ledger (the expense list) or Paid by (a group's screen), the expense list's Paid by Me, Amount and Currency (LEDGER-129.1), and each of the two screens has its own filter; a condition is on when it has a selection, its switch is on or it has a number, having a filter means at least one condition is on, and an expense passes the filter when it matches every condition that is on; neither the period nor the sort order counts as a filter. A ledger is the personal space or a group. The capsule row is the row of conditions above the cards when there is a filter (LEDGER-133.2). A saved filter is a set of conditions the user named and saved (LEDGER-143.3), and the expense list and each group's screen have their own. The phone's language does not affect the amounts and dates the app shows: the phone region's currency format is the format English with the phone's region uses to show an amount in a currency, and only English when the phone reports no region or the platform has no English format for this region; the phone's region is the region set on the phone, not the region in the language tag; for the phone region's date format, see LEDGER-30.2. Deleting an expense is moving it to the trash: the local data marks it as in the trash and none of its other data changes, so an expense in the trash is still a stored expense and still counts as using its category (CATEGORIES-34.1, 35.1, 40.1); restoring removes this mark, and permanently deleting removes the expense and its payments and shares from the local data; only personal expenses can be permanently deleted (LEDGER-80.2, LEDGER-81.3). The Undo message is the message shown at the bottom of the screen after an expense is moved to the trash, on which Undo can be tapped; the Undo time is 5 seconds, or 15 seconds while the screen reader is on, and the screen reader is VoiceOver on iOS or TalkBack on Android. Trash is the screen on the Settings tab that lists the personal expenses in the trash; Deleted Expenses is the screen pushed from a group's screen that lists this group's expenses in the trash (groups' GROUPS-174.2); the read-only details screen is the screen pushed when a card is tapped on Trash or Deleted Expenses, which shows an expense in the trash. An expense that needs review, and its current unit and your unit, are as sync defines them (SYNC-129.1 to SYNC-133.1); the mark is the extra line on the card of an expense that needs review (LEDGER-151.1) and the block at the top of its details screen (LEDGER-152.5), which names the member who changed the current unit when the roster says who that is (LEDGER-414.1).

A repayment is a record of one member of a group paying money back to another: it belongs to a group and has a payer and a receiver, both member IDs, and an amount, a currency and a date, with no title, category or note (ADR-0058); once saved, it can be edited (LEDGER-374.2), deleted (LEDGER-377.1) and restored (LEDGER-378.1, LEDGER-381.1): deleting moves it to its group's trash, and a repayment in the trash stays in the local data, listed on that group's Deleted Expenses (LEDGER-379.1); the app does not permanently delete repayments, and only an import (backup's BACKUP-13.3), deleting a read-only copy (groups' GROUPS-180.1) and the results of a shared ledger's sync (sync's SYNC-389.3, SYNC-426.1) make one disappear from the local data; for rejoining a shared ledger, see LEDGER-354.4. The repayments this spec, groups and backup speak of are the repayments a group stores: those recorded on this phone's New Repayment, those an import brings in, and those a shared ledger received from other phones (sync's SYNC-389.3), all under the same rules. The repayments of a group that is not a shared ledger do not leave this phone; a shared ledger's repayments, and their edits, deletions and restorations, are synced to the other members (LEDGER-354.4, ADR-0058). A repayment that needs review (sync's SYNC-424.1) has a mark on its row and its details screen (LEDGER-384.1, LEDGER-385.2, LEDGER-415.1); when a repayment event this phone wrote is not accepted by the other phones, it is listed on Changes Not Applied (LEDGER-387.1). New Repayment is the form that records a repayment (LEDGER-340.1), opened from a group's Balances (groups' GROUPS-178.1); Edit Repayment is the form that edits a repayment (LEDGER-372.1), opened from the repayment's details screen; the lists of the two forms are From, To and Currency (LEDGER-341.2). New Repayment or Edit Repayment has changes when any of From, To, the form's currency, the amount or the date differs from when the form was opened; the amount is compared ignoring leading and trailing spaces. Wherever a group's repayments count in amounts, use currencies or mention members, only repayments not in the trash count; a group has repayments when the local data has repayments that belong to this group and are not in the trash. A repayment's details screen is the screen shown for a repayment not in the trash (LEDGER-370.1, LEDGER-371.1), and a repayment's read-only details screen is the one shown for a repayment in the trash (LEDGER-380.1). A repayment's last modified time is the moment this phone last wrote this repayment (LEDGER-350.3); when another phone's event is applied, it follows sync's SYNC-389.3. A repayment's row is the row shown for a repayment on a group's screen or on Deleted Expenses (LEDGER-350.3, LEDGER-379.1); it is not a card: where this spec and groups speak of cards, counts of expenses, the expenses a screen can list and the total above the list, they mean expenses, not repayments. For how repayments count in the net, see groups.

## Requirements

### Requirement: LEDGER-1.1 A currency's decimal places come from a fixed ISO 4217 table

The domain package SHALL look up each currency's decimal places in a fixed currency table. The table holds every code in ISO 4217 List One that has its decimal places defined; a code not in the table, lowercase codes included, SHALL be treated as unsupported.

#### Scenario: common currencies

- **WHEN** the decimal places of `USD`, `EUR`, `TWD`, `JPY` and `KWD` are looked up
- **THEN** they are 2, 2, 2, 0 and 3 respectively

#### Scenario: unsupported codes

- **WHEN** `XYZ`, `usd`, or `XAU`, for which ISO defines no decimal places, is looked up
- **THEN** the result is unsupported

### Requirement: LEDGER-2.1 Turns amount text into an integer of minor units

WHEN amount text and a currency are parsed, the domain package SHALL first trim the text, then turn it into an integer of the currency's minor units.

#### Scenario: converted by the currency's decimal places

- **WHEN** `12.34` USD, `12.3` AUD, `12` JPY and `1.234` KWD are parsed
- **THEN** the results are 1234, 1230, 12 and 1234 respectively

#### Scenario: leading and trailing spaces

- **WHEN** ` 8.75 ` USD is parsed
- **THEN** the result is 875

### Requirement: LEDGER-3.1 Rejects invalid amount text

IF the amount text is not a positive decimal number, has more decimal places than the currency allows, or the currency is unsupported, THEN the domain package SHALL reject it and return no amount. A positive decimal number is: an integer part that is `0` or digits not starting with `0`; optionally followed by one decimal point and at least one digit; and a value greater than 0.

#### Scenario: zero and negative numbers

- **WHEN** `0`, `0.00` and `-1` USD are parsed
- **THEN** all three are rejected

#### Scenario: not a decimal number

- **WHEN** `12abc`, `1e3`, `Infinity`, the empty string, only spaces, `.5`, `12.`, `05` and `12,5` USD are parsed
- **THEN** all are rejected

#### Scenario: too many decimal places

- **WHEN** `10.999` USD and `1.0` JPY are parsed
- **THEN** the two are both rejected

#### Scenario: an unsupported currency

- **WHEN** `10` XYZ is parsed
- **THEN** it is rejected

### Requirement: LEDGER-4.1 The amount limit is 999,999,999,999 minor units

IF an amount is more than 999,999,999,999 minor units, THEN the domain package SHALL reject it.

#### Scenario: exactly at the limit

- **WHEN** `9999999999.99` USD and `999999999999` JPY are parsed
- **THEN** the results are both 999999999999

#### Scenario: over the limit

- **WHEN** `10000000000.00` USD and `1000000000000` JPY are parsed
- **THEN** the two are both rejected

### Requirement: LEDGER-5.2 Turns an amount back into decimal text

WHEN an integer amount from 0 to 9,007,199,254,740,991 is turned back into text (for example to show a share of a split, or to fill an input box back in), the domain package SHALL output it with the currency's decimal places, without a currency symbol or thousands separators; when the amount is from 1 to 999,999,999,999, the text output parses by LEDGER-2.1 to the same amount.

#### Scenario: output with the currency's decimal places

- **WHEN** 1500 USD, 5 USD, 1200 JPY, 1234 KWD and 999999999999 USD are converted
- **THEN** the results are `15.00`, `0.05`, `1200`, `1.234` and `9999999999.99` respectively, and each parses back to the same amount

#### Scenario: zero and amounts over the limit for one expense

- **WHEN** 0 USD, 0 JPY and 9007199254740991 USD are converted
- **THEN** the results are `0.00`, `0` and `90071992547409.91` respectively

### Requirement: LEDGER-6.1 Splits evenly

WHEN an amount is split evenly among n participants, the domain package SHALL first give each ⌊amount ÷ n⌋, then give the (amount mod n) minor units left one more each, in the participants' order, starting from the first. The shares are returned in the participants' original order and add up to the amount.

#### Scenario: not evenly divisible

- **WHEN** 1000 is split among A, B, C; 10001 among A, B, C
- **THEN** the shares are 334, 333, 333; and 3334, 3334, 3333

#### Scenario: the extra units go by the list's order

- **WHEN** 1000 is split among B, A, C
- **THEN** B gets 334, A gets 333 and C gets 333, returned in the order B, A, C

#### Scenario: an amount smaller than the number of people

- **WHEN** 1 is split between A and B
- **THEN** A gets 1 and B gets 0, and B is still in the result

#### Scenario: evenly divisible

- **WHEN** 1000 is split among A, B, C, D
- **THEN** each gets 250

### Requirement: LEDGER-7.1 Rejects an invalid split

IF the participant list is empty or has a duplicate participant, or the amount is not an integer from 1 to 999,999,999,999, THEN the domain package SHALL reject the split and return no shares.

#### Scenario: invalid participants

- **WHEN** 1000 is split among an empty list, or among A, A, B
- **THEN** the two splits are both rejected

#### Scenario: invalid amounts

- **WHEN** 0, 12.5 and 1000000000000 are split between A and B
- **THEN** all are rejected

#### Scenario: the limit amount

- **WHEN** 999999999999 is split among A, B, C
- **THEN** each gets 333333333333

### Requirement: LEDGER-280.1 Splits by percentage

WHEN an amount is split among the participants by each one's percentage, the domain package SHALL first give each ⌊amount × their percentage ÷ 100⌋, then give the minor units left up to one more each, first to the participant whose "amount × their percentage" has the largest remainder when divided by 100, and when remainders are equal, by the participants' order, earlier first. The shares are returned in the participants' original order, a participant whose percentage is 0 is also in the result, and they add up to the amount.

#### Scenario: evenly divisible

- **WHEN** 1000 is split by A 70, B 30
- **THEN** A gets 700 and B gets 300

#### Scenario: the extra goes to the largest remainder

- **WHEN** 10001 is split by A 33, B 33, C 34; 11 by A 55, B 45
- **THEN** the shares are 3300, 3300, 3401; and 6, 5: the extra unit goes neither to the first participant nor to the largest percentage

#### Scenario: equal remainders go by order

- **WHEN** 1 is split by A 50, B 50; 1 by B 50, A 50
- **THEN** in the earlier split A gets 1 and B gets 0; in the later split B gets 1 and A gets 0, returned in the order B, A

#### Scenario: equal remainders ignore the size of the percentages

- **WHEN** 2 is split by A 25, B 75
- **THEN** A gets 1 and B gets 1

#### Scenario: the product is exactly an integer and a half

- **WHEN** 25 is split by A 58, B 42
- **THEN** A gets 15 and B gets 10

#### Scenario: the extra goes neither to the first participant nor to the largest percentage

- **WHEN** 111 is split by A 55, B 45
- **THEN** A gets 61 and B gets 50

#### Scenario: more than one extra unit

- **WHEN** 2 is split by A 34, B 33, C 33; 10001 by A, B, C, D, 25 each
- **THEN** the shares are 1, 1, 0; and 2501, 2500, 2500, 2500

#### Scenario: a percentage of 0

- **WHEN** 10001 is split by A 100, B 0
- **THEN** A gets 10001 and B gets 0, and B is still in the result

#### Scenario: the limit amount

- **WHEN** 999999999999 is split by A 1, B 99
- **THEN** A gets 10000000000 and B gets 989999999999

### Requirement: LEDGER-281.1 Rejects an invalid split by percentage

IF the participant list is empty, has a duplicate participant, someone's percentage is not an integer from 0 to 100, the percentages do not add up to 100, or the amount is not an integer from 1 to 999,999,999,999, THEN the domain package SHALL reject the split by percentage and return no shares.

#### Scenario: not adding up to 100

- **WHEN** 1000 is split by A 70, B 20, or by A 70, B 40
- **THEN** the two splits are both rejected

#### Scenario: invalid percentages

- **WHEN** 1000 is split by A 33.5, B 66.5, or by A 120, B -20
- **THEN** the two splits are both rejected

#### Scenario: invalid participants

- **WHEN** 1000 is split among an empty list, or by A 50, A 50
- **THEN** the two splits are both rejected

#### Scenario: invalid amounts

- **WHEN** 0, 12.5 and 1000000000000 are split by A 50, B 50
- **THEN** all are rejected

### Requirement: LEDGER-289.1 Splits in proportion

WHEN an amount is split among the participants by each one's weight, the domain package SHALL first give each ⌊amount × their weight ÷ the sum of the weights⌋, then give the minor units left up to one more each, first to the participant whose "amount × their weight" has the largest remainder when divided by the sum of the weights, and when remainders are equal, by the participants' order, earlier first. The shares are returned in the participants' original order, a participant whose weight is 0 is also in the result and gets 0, and they add up to the amount. Every step is integer arithmetic: when the amount times a weight is more than 9,007,199,254,740,991, the result also follows this rule, not one minor unit off.

#### Scenario: evenly divisible

- **WHEN** 8001 is split by A 2000, B 1000; 1000 by A 3000, B 1000
- **THEN** the shares are 5334, 2667; and 750, 250

#### Scenario: the extra goes to the largest remainder

- **WHEN** 8501 is split by A 1000, B 500; 1 by A 1, B 2
- **THEN** the shares are 5667, 2834; and 0, 1: the extra unit does not go to the first participant, and in the earlier split not to the largest weight either

#### Scenario: equal remainders go by order

- **WHEN** 1 is split by A 1, B 1; 1 by B 1, A 1
- **THEN** in the earlier split A gets 1 and B gets 0; in the later split B gets 1 and A gets 0, returned in the order B, A

#### Scenario: equal remainders ignore the size of the weights

- **WHEN** 2 is split by A 1, B 3
- **THEN** A gets 1 and B gets 1

#### Scenario: more than one extra unit

- **WHEN** 11 is split by A, B, C, D, 1 each; 3 by A, B, C, D, 5 each
- **THEN** the shares are 3, 3, 3, 2; and 1, 1, 1, 0

#### Scenario: a weight of 0

- **WHEN** 1000 is split by A 3000, B 0, C 1000
- **THEN** A gets 750, B gets 0 and C gets 250, and B is still in the result

#### Scenario: only one participant

- **WHEN** 1 is split by A 999999999999
- **THEN** A gets 1

#### Scenario: the product is more than 9,007,199,254,740,991

- **WHEN** 999999999997 is split by A 999999999998, B 1; 999999999990 by A 499999999999, B 500000000000
- **THEN** the shares are 999999999996, 1; and 499999999995, 499999999995

#### Scenario: floating point would be one unit off

- **WHEN** 514995135314 is split by A 179021469984, B 406569524226
- **THEN** A gets 157439556055 and B gets 357555579259: the remainders are 292793973426 and 292797020784, and the extra unit is B's

### Requirement: LEDGER-290.1 Rejects an invalid split in proportion

IF the participant list is empty, has a duplicate participant, someone's weight is not an integer from 0 to 999,999,999,999, the weights do not add up to a number from 1 to 999,999,999,999, or the amount is not an integer from 1 to 999,999,999,999, THEN the domain package SHALL reject the split in proportion and return no shares.

#### Scenario: all weights are 0

- **WHEN** 1000 is split by A 0, B 0
- **THEN** it is rejected

#### Scenario: invalid weights

- **WHEN** 1000 is split by A 1.5, B 1, by A -1, B 2, or by A 1000000000000
- **THEN** the three splits are all rejected

#### Scenario: weights adding up to too much

- **WHEN** 1000 is split by A 999999999999, B 1
- **THEN** it is rejected; split by A 999999999998, B 1, it is not rejected

#### Scenario: invalid participants

- **WHEN** 1000 is split among an empty list, or by A 1, A 1
- **THEN** the two splits are both rejected

#### Scenario: invalid amounts

- **WHEN** 0, -1000, 12.5 and 1000000000000 are split by A 1, B 1
- **THEN** all are rejected

### Requirement: LEDGER-306.1 Splits several parts' amounts together

WHEN an amount is split among participants in several parts, each part being an amount and the weights of some of the participants, the domain package SHALL first work out each participant's exact share: in each part they get "this part's amount × their weight in this part ÷ the sum of this part's weights", these are added up, then multiplied by "the amount to split ÷ the sum of the parts' amounts". When the parts' amounts add up to the amount to split, this step changes nothing; when they add up to less, the whole amount is split in the proportions each participant gets in these parts. Each participant first gets the integer part of their exact share, then the minor units left go up to one more each, first to the participant whose exact share has the largest fractional part, and when those are equal, by the participants' order, earlier first: the odd units are worked out once for the whole amount, not for each part. The shares are returned in the participants' order, a participant in no part, or whose weights are all 0, is also in the result and gets 0, and they add up to the amount. When there is only one part and its amount equals the amount to split, the result is the same as LEDGER-289.1's; when every part is for every participant and the weights are all the same, the result is the same as LEDGER-6.1's. Every step is exact arithmetic, without floating point: when a number is more than 9,007,199,254,740,991, the result also follows this rule, not one minor unit off.

#### Scenario: the odd units worked out together

- **WHEN** 3 is split between A and B in three parts, each part's amount being 1, and A's and B's weights all 1
- **THEN** A gets 2 and B gets 1: worked out for each part, A would get 3

#### Scenario: every part for every participant is the same as splitting evenly

- **WHEN** 10001 is split among A, B, C in 101 parts: 100 parts with the amount 100 and one with 1, with weight 1 for all three in each part
- **THEN** the shares are 3334, 3334, 3333, the same as LEDGER-6.1 splitting 10001 evenly

#### Scenario: parts for different people

- **WHEN** 10001 is split among A, B, C in two parts: 3001 for A 1, B 1, and 7000 for A 1, B 1, C 1
- **THEN** the shares are 3834, 3834, 2333: the exact shares are 3833.83…, 3833.83… and 2333.33…, and the two extra units go to A and B, whose fractional parts are larger

#### Scenario: different weights

- **WHEN** 10001 is split between A and B in two parts: 9890 for A 1, and 111 for A 55, B 45
- **THEN** A gets 9951 and B gets 50: the exact shares are 9951.05 and 49.95

#### Scenario: the parts' amounts add up to less than the amount to split

- **WHEN** 10001 is split among A, B, C in two parts: 2000 for A 1, B 1, and 1500 for A 1
- **THEN** the shares are 7144, 2857, 0: A gets 2500 in these two parts and B 1000, and 10001 split 2500 to 1000 is 7143.57… and 2857.42…

#### Scenario: equal fractional parts go by order

- **WHEN** 1 is split between B and A in one part: 1 for A 1, B 1
- **THEN** B gets 1 and A gets 0, returned in the order B, A

#### Scenario: a part with the amount 0

- **WHEN** 100 is split between A and B in two parts: 0 for A 1, and 100 for B 1
- **THEN** A gets 0 and B gets 100, and A is still in the result

#### Scenario: floating point would be one unit off

- **WHEN** 242922121347 is split between A and B in two parts: 80057848480 for A 1, B 1, and 29523196495 for A 1
- **THEN** A gets 154184957051 and B gets 88737164296: the fractional parts are 0.4999994… and 0.5000005…, and the extra unit is B's

### Requirement: LEDGER-307.1 Rejects an invalid split of parts together

IF the participant list is empty or has a duplicate participant, the amount to split is not an integer from 1 to 999,999,999,999, there is no part, a part's amount is not an integer from 0 to 999,999,999,999, the parts' amounts add up to 0 or to more than the amount to split, a part has a participant not on the list or the same participant two times, a weight is not an integer from 0 to 999,999,999,999, or a part's weights do not add up to a number from 1 to 999,999,999,999, THEN the domain package SHALL reject the split in these parts and return no shares.

#### Scenario: invalid parts

- **WHEN** 1000 is split between A and B with no part at all; or in one part whose amount is 0; or in two parts, 600 and 500
- **THEN** the three splits are all rejected

#### Scenario: invalid part amounts

- **WHEN** 1000 is split between A and B in one part, whose amount is -1, 12.5 or 1000000000000
- **THEN** all are rejected

#### Scenario: invalid people in a part

- **WHEN** 1000 is split between A and B, with the part for C 1; or for A 1, A 1
- **THEN** the two splits are both rejected

#### Scenario: invalid weights

- **WHEN** 1000 is split between A and B in one part of 1000, with the weights A 0, B 0; A 1.5, B 1; A -1, B 2; A 1000000000000; or A 999999999999, B 1
- **THEN** all are rejected; with A 999999999998, B 1 it is not rejected

#### Scenario: invalid participants or amounts

- **WHEN** 1000 is split in one part of 1000, for A 1, among an empty list, or among A, A; or 0, -1000, 12.5 and 1000000000000 are split to A in one part whose amount is 1, for A 1
- **THEN** all are rejected

### Requirement: LEDGER-8.1 An expense date uses the calendar of the given time zone

WHEN a moment is turned into an expense date in a time zone, the domain package SHALL use that time zone's calendar date, in the format `YYYY-MM-DD`, not the UTC date. The mobile app passes the device's time zone.

#### Scenario: already the next day locally

- **WHEN** the time zone is `Australia/Sydney` and the moment is `2025-01-01T13:30:00Z` (00:30 on January 2 locally)
- **THEN** the expense date is `2025-01-02`

#### Scenario: still the day before locally

- **WHEN** the time zone is `America/Los_Angeles` and the moment is `2025-01-01T05:00:00Z` (21:00 on December 31 locally)
- **THEN** the expense date is `2024-12-31`

### Requirement: LEDGER-9.1 Decides whether date text is a valid expense date

IF date text is not a valid `YYYY-MM-DD` calendar date, THEN the domain package SHALL decide it is not a valid expense date.

#### Scenario: valid dates

- **WHEN** `2024-02-29` and `2025-12-31` are checked
- **THEN** the two are both valid

#### Scenario: invalid dates

- **WHEN** `2025-02-29`, `2025-02-30`, `2025-13-01`, `2025-1-5`, `2025/01/05` and the empty string are checked
- **THEN** all are invalid

### Requirement: LEDGER-10.1 Rejects an amount that cannot be turned back into text

IF an amount to turn back into text is not an integer from 0 to 9,007,199,254,740,991, or the currency is unsupported, THEN the domain package SHALL reject it and return no text.

#### Scenario: invalid amounts

- **WHEN** -1 USD, 12.5 USD and 9007199254740992 USD are converted
- **THEN** all are rejected

#### Scenario: unsupported currencies

- **WHEN** 100 XYZ and 100 usd are converted
- **THEN** the two are both rejected

### Requirement: LEDGER-11.1 The + button on the Expenses tab opens New Expense

The mobile app SHALL put a + button on the Expenses tab's root screen; the screen gives it no accessibility label of its own, so its accessibility label is "Add expense" (SHELL-41.1); a tap opens New Expense, and tapping it two times in a row also opens only one.

#### Scenario: opening the app

- **WHEN** the app is opened and the local data has opened
- **THEN** the Expenses tab's root screen has a button with the accessibility label "Add expense"

#### Scenario: tapping the + button

- **WHEN** "Add expense" is tapped
- **THEN** New Expense opens, and the current URL is `/expenses/new`

#### Scenario: tapping two times in a row

- **WHEN** "Add expense" is tapped two times in a row
- **THEN** only one New Expense opens; tapping Cancel once goes back to the Expenses root screen

### Requirement: LEDGER-12.1 The expense form's URLs and presentation

The mobile app SHALL open New Expense with the URL `/expenses/new`, and an expense's Edit Expense with `/expenses/<expense's ID>/edit`; the expense form's navigation bar title is "New Expense" or "Edit Expense", and the form rises from the bottom of the screen and covers the tab bar, as a sheet on iOS, and on Android as a full screen with its own header.

#### Scenario: New Expense

- **WHEN** `/expenses/new` is opened on the Expenses tab on iOS
- **THEN** a sheet with the navigation bar title "New Expense" shows

#### Scenario: Edit Expense

- **WHEN** after "Coffee run" is saved, `/expenses/<its ID>/edit` is opened
- **THEN** a sheet with the navigation bar title "Edit Expense" shows, and the title field is "Coffee run"

#### Scenario: Android

- **WHEN** "Add expense" is tapped on Android
- **THEN** New Expense rises from the bottom of the screen and covers the tab bar, with "Cancel" and "Add" on its header

### Requirement: LEDGER-13.2 The expense form's content

The mobile app SHALL give the expense form's header the cancel action "Cancel" and a confirm action, which is "Add" on New Expense and "Save" on Edit Expense (SHELL-47.2, SHELL-48.3); on the form, in order, are the title field with the accessibility label "Expense title", the form's currency code with the amount field to its right, whose accessibility label is "Amount in <form currency>" and which uses a keyboard of digits and a decimal point, the category button with the accessibility label "Category, <category name>", the date field with the accessibility label "Date", and the note field with the accessibility label "Expense note"; the title is bold once typed; when the form opens no field has focus, and the keyboard shows only when the user goes to type.

#### Scenario: New Expense

- **WHEN** the phone region's currency is USD and New Expense is opened after the first launch
- **THEN** the header has "Cancel" and "Add"; the form has, in order, "Expense title", "USD", "Amount in USD", "Category, Food & Dining", "Date" and "Expense note"; the amount field uses a keyboard of digits and a decimal point, and no field has focus

#### Scenario: Edit Expense

- **WHEN** the Edit Expense of a JPY expense is opened
- **THEN** the header has "Cancel" and "Save", and the amount field has "JPY" on its left and the accessibility label "Amount in JPY"

### Requirement: LEDGER-14.3 What New Expense holds when opened

WHEN New Expense is opened, the mobile app SHALL leave the amount, title and note empty, make the category the first, in the stored order, of the form's space's unarchived categories (CATEGORIES-7.5), and make the date today.

#### Scenario: first launch

- **WHEN** today is `2026-10-30`, and New Expense is opened after the first launch
- **THEN** the amount, title and note are empty, the category is "Food & Dining", and the date is `2026-10-30`

#### Scenario: the first category renamed

- **WHEN** Food & Dining is renamed "Meals" on Manage Categories, then New Expense is opened
- **THEN** the category is "Meals"

#### Scenario: the first category archived

- **WHEN** Food & Dining, which an expense uses, is archived, then New Expense is opened
- **THEN** the category is "Transportation"

#### Scenario: opened from a group

- **WHEN** Food & Dining is renamed "Meals" on Brisbane's Group Categories, then "Add expense" is tapped on Brisbane's screen (GROUPS-64.1)
- **THEN** the category is Brisbane's "Meals"; when New Expense is opened from the Expenses tab, the category is still the personal space's "Food & Dining"

#### Scenario: already the next day locally

- **WHEN** the device's time zone is `Australia/Sydney` and it is now `2025-01-01T13:30:00Z` (00:30 on January 2 locally)
- **THEN** the date is `2025-01-02`

#### Scenario: still the day before locally

- **WHEN** the device's time zone is `America/Los_Angeles` and it is now `2025-01-01T05:00:00Z` (21:00 on December 31 locally)
- **THEN** the date is `2024-12-31`

### Requirement: LEDGER-15.1 A new expense uses the phone region's currency

WHEN New Expense is opened, the mobile app SHALL use the phone region's currency as the form's currency, and USD instead when the phone reports no currency, or the currency it reports is unsupported by LEDGER-1.1.

#### Scenario: a currency with decimals

- **WHEN** the phone region's currency is TWD, and the amount "8.75" is typed on New Expense and saved
- **THEN** the form shows "TWD" and "Amount in TWD", and 875 TWD is saved

#### Scenario: a currency without decimals

- **WHEN** the phone region's currency is JPY
- **THEN** Add is disabled when the amount is "12.5"; "1200" is saved as 1200 JPY

#### Scenario: no currency reported

- **WHEN** the phone reports no currency
- **THEN** the form's currency is USD

#### Scenario: an unsupported currency

- **WHEN** the currency the phone reports is `XAU`
- **THEN** the form's currency is USD

### Requirement: LEDGER-16.1 Brings in the expense when Edit Expense is opened

WHEN an expense's Edit Expense is opened, the mobile app SHALL use this expense's currency as the form's currency, and bring in the amount turned back into text by LEDGER-5.2, and its title, category, date and note; the category shows the category's current name.

#### Scenario: bringing in the expense

- **WHEN** the Edit Expense of this expense is opened: "Coffee run", 875 USD, `2024-12-25`, Shopping, the note "Morning treat"
- **THEN** the amount is "8.75", the title "Coffee run", the category "Category, Shopping", the date `2024-12-25` and the note "Morning treat"

#### Scenario: the expense's currency differs from the phone region's

- **WHEN** after the phone region's currency is changed to USD, the Edit Expense of an expense of 1200 JPY is opened
- **THEN** the form's currency is JPY, and the amount is "1200"

#### Scenario: no note

- **WHEN** the Edit Expense of an expense with no note is opened
- **THEN** the note field is empty

#### Scenario: the category renamed

- **WHEN** after an expense of Shopping is saved, Shopping is renamed "Groceries", then this expense's Edit Expense is opened
- **THEN** the category is "Category, Groceries"

### Requirement: LEDGER-17.5 Choosing a category from a list

WHEN the user taps the category button, the mobile app SHALL open the category list, which lists each unarchived category of the form's space in the stored order (CATEGORIES-7.5), each with a dot in the category's color before it, and last the "+ Add New Category" button (LEDGER-62.2), which is not there when the form's group is archived, and mark the one selected on the form as selected; the category button also has the dot of the form's category, and when the form's category is archived, no category is marked as selected; tapping a category selects it and goes back to the form, and closing the list goes back to the form with the category unchanged, so without another choice the expense still uses that archived category after saving, and the same holds for one archived only while the form is open.

#### Scenario: opening the list

- **WHEN** after the first launch, "Category, Food & Dining" is tapped on New Expense
- **THEN** the list is, in order, Food & Dining, Transportation, Shopping, Entertainment, Bills & Utilities, Health, Travel, Other, Uncategorized and "+ Add New Category", with only Food & Dining marked as selected; the dots on the category button and before Food & Dining in the list are `#D81B60`

#### Scenario: an added category

- **WHEN** after "Gym" is added on Manage Categories, the list is opened on New Expense
- **THEN** Gym comes after Uncategorized

#### Scenario: a group's categories

- **WHEN** after "Brisbane" is created, "Flights" is added on its Group Categories and Shopping is renamed "Groceries" there, the list is opened on New Expense
- **THEN** the list is, in order, Food & Dining, Transportation, Shopping, Entertainment, Bills & Utilities, Health, Travel, Other and Uncategorized, the personal space's nine default categories, each name only once; there is no Flights and no Groceries

#### Scenario: a group selected

- **WHEN** after Flights is added in Brisbane and Shopping renamed "Groceries" the same way, Brisbane is selected on New Expense (LEDGER-46.2), then the list is opened
- **THEN** the list is, in order, Food & Dining, Transportation, Groceries, Entertainment, Bills & Utilities, Health, Travel, Other, Uncategorized, Flights and "+ Add New Category"

#### Scenario: choosing a category

- **WHEN** "Shopping" is tapped in the list
- **THEN** the form shows again, and the category button is "Category, Shopping"; when the list is opened again, Shopping is marked as selected

#### Scenario: closing the list

- **WHEN** after the first launch, "Category, Food & Dining" is tapped on New Expense, and the list is closed without a choice
- **THEN** the form shows again, and the category button is still "Category, Food & Dining"

#### Scenario: an archived category

- **WHEN** after Gym, which an expense uses, is archived, the list is opened on New Expense
- **THEN** the list is, in order, Food & Dining, Transportation, Shopping, Entertainment, Bills & Utilities, Health, Travel, Other and Uncategorized, with no Gym

#### Scenario: the expense's category archived

- **WHEN** after Gym is archived, the Edit Expense of an expense of Gym is opened, then the list
- **THEN** the category button is "Category, Gym"; the list has no Gym and no category marked as selected; after the list is closed, the category button is still "Category, Gym"

#### Scenario: an archived group's expense

- **WHEN** after Brisbane, which has the expense Dinner, is archived, `/expenses/<Dinner's ID>/edit` is opened, then the list
- **THEN** the list is, in order, Food & Dining, Transportation, Shopping, Entertainment, Bills & Utilities, Health, Travel, Other and Uncategorized, Brisbane's unarchived categories, with no "+ Add New Category"

#### Scenario: saving without another choice

- **WHEN** after Gym is archived, on the Edit Expense of an expense of Gym, the title is changed to "Spin class" and Save is tapped
- **THEN** the category the expense stores is still Gym's ID, name and color

#### Scenario: archived while the form is open

- **WHEN** on the Edit Expense of an expense of Gym, Gym is removed on Manage Categories, opened by the URL `/manage-categories`, with Archive chosen, Manage Categories is closed, then the title is changed to "Spin class" and Save is tapped
- **THEN** back on the form, the category button is still "Category, Gym"; the category the expense stores is still Gym's ID

#### Scenario: moving the expenses away, then archiving

- **WHEN** on the Edit Expense of an expense of Gym, Gym is removed on Manage Categories, opened by the URL `/manage-categories`, with Move Expenses… chosen and Shopping tapped, Manage Categories is closed, then the title is changed to "Spin class" and Save is tapped
- **THEN** back on the form, the category button is still "Category, Gym"; the category the expense stores is Gym's ID

### Requirement: LEDGER-18.1 The latest date is today

The mobile app SHALL let the date field choose today at the latest; when a day is chosen in the date field, the form's date is that day.

#### Scenario: the latest date

- **WHEN** the device's time zone is `Australia/Sydney`, it is now `2025-01-01T13:30:00Z`, and New Expense or Edit Expense is opened
- **THEN** the latest date the date field can choose is `2025-01-02`

#### Scenario: choosing an earlier date

- **WHEN** `2024-12-25` is chosen in the date field, then a title and amount are typed and Add is tapped
- **THEN** the date field is `2024-12-25`, and the saved expense's date is `2024-12-25`

### Requirement: LEDGER-19.1 Full-width digits and commas in the amount field

The mobile app SHALL first turn full-width digits, "．" and "，" in the amount field's text into half-width ones, then turn "," into ".", and only then decide whether it is a valid amount and parse it by LEDGER-2.1.

#### Scenario: full-width digits

- **WHEN** the form's currency is USD and the amount is "１２.３"
- **THEN** it is saved as 1230

#### Scenario: a comma as the decimal point

- **WHEN** the form's currency is USD and the amount is "12,5"
- **THEN** it is saved as 1250

#### Scenario: a full-width decimal point and comma

- **WHEN** the form's currency is USD and the amount is "１２．３４" or "１２，５"
- **THEN** they are saved as 1234 and 1250 respectively

#### Scenario: a thousands separator comma

- **WHEN** the amount is "1,234.56"
- **THEN** it is not a valid amount, and Add is disabled

### Requirement: LEDGER-20.1 When Add or Save can be tapped

WHILE the form has no changes, the title is empty after trimming, or the amount is not a valid amount, the mobile app SHALL disable Add or Save (SHELL-49.1).

#### Scenario: New Expense just opened

- **WHEN** New Expense is opened
- **THEN** Add is disabled

#### Scenario: an amount of 0

- **WHEN** the title is "Invalid" and the amount is "0"
- **THEN** Add is disabled

#### Scenario: a title of only spaces

- **WHEN** the form's currency is USD, the amount is "8.75" and the title is "   "
- **THEN** Add is disabled; once the title is changed to "Coffee", Add can be tapped

#### Scenario: invalid amounts

- **WHEN** the form's currency is USD, the title is "Coffee" and the amount is "10.999", "12abc", "-1" or "10000000000.00"
- **THEN** Add is disabled; when the amount is "9999999999.99", Add can be tapped

#### Scenario: Edit Expense just opened

- **WHEN** the Edit Expense of "Coffee run" is opened
- **THEN** Save is disabled

#### Scenario: changed and changed back

- **WHEN** on the Edit Expense of "Coffee run", the title is changed to "Lunch"
- **THEN** Save can be tapped; once it is changed back to " Coffee run ", Save is disabled

#### Scenario: a currency without decimals

- **WHEN** the amount of a JPY expense is changed to "12.5"
- **THEN** Save is disabled

### Requirement: LEDGER-21.2 Tapping Add saves a new personal expense

WHEN the user taps Add on New Expense with "Split with others" off, the mobile app SHALL save a new personal expense and close the form: the title and note trimmed, no note stored when it is empty, the amount the parsed integer of minor units, the currency, category and date the form's, and the payments and shares only the personal participant's full amount; tapping Add again before saving finishes still saves only one.

#### Scenario: adding

- **WHEN** the phone region's currency is USD, today is `2026-10-30`, and after the amount " 8.75 ", the title " Coffee run " and the note " Morning treat " are typed, Add is tapped
- **THEN** the form closes and Expenses shows again; one personal expense is saved: "Coffee run", 875 USD, `2026-10-30`, Food & Dining, the note "Morning treat", with the personal participant's 875 as its payment and its share

#### Scenario: a blank note

- **WHEN** the phone region's currency is USD, and after the amount "8.75", the title "Coffee run" and the note "   " are typed on New Expense, Add is tapped
- **THEN** the saved expense has no note

#### Scenario: tapping two times in a row

- **WHEN** after the amount "8.75" and the title "Coffee run" are typed on New Expense, Add is tapped two times in a row, the second time before saving finishes
- **THEN** only one more expense is saved

#### Scenario: turned on, then off

- **WHEN** the phone region's currency is USD, "Split with others" is turned on and Brisbane selected, then it is turned off, and "8.75" and "Coffee run" are typed and Add is tapped
- **THEN** a personal expense is saved, with the personal participant's 875 as its payment and its share

### Requirement: LEDGER-22.2 Tapping Save saves the changes to a personal expense

WHEN the user taps Save on a personal expense's Edit Expense while "Split with others" is off, the mobile app SHALL, by LEDGER-21.2's rules, update this expense with the form's amount, title, category, date and note, keep its ID, its currency and the space it belongs to, change its payments and shares to the personal participant's new amount, then close the form.

#### Scenario: changing the amount

- **WHEN** the amount of "Coffee run" of 875 USD is changed to "12.50" and Save is tapped
- **THEN** the form closes; there is still only this one expense, its amount is 1250 USD, and its payment and share are the personal participant's 1250

#### Scenario: a currency without decimals

- **WHEN** the amount of an expense of 1200 JPY is changed to "1500" and Save is tapped
- **THEN** the amount is 1500 JPY

#### Scenario: changing the category, date and note

- **WHEN** the category is changed to Shopping, the date to `2024-12-25`, and the note cleared, then Save is tapped
- **THEN** the expense's category is Shopping, its date is `2024-12-25`, and it has no note

### Requirement: LEDGER-23.1 Closes the form at once when there are no changes

WHEN the form has no changes and the user taps Cancel, swipes the form down to close it, or presses Android's back button, the mobile app SHALL close the form at once, without showing an alert.

#### Scenario: tapping Cancel

- **WHEN** New Expense is opened, then Cancel is tapped
- **THEN** the form closes, with no alert and no expense saved

#### Scenario: changed and changed back

- **WHEN** on the Edit Expense of "Coffee run", the title is changed to "Lunch" and back to "Coffee run", then Cancel is tapped
- **THEN** the form closes, with no alert

#### Scenario: swiping down

- **WHEN** the form is swiped down on iOS with no changes
- **THEN** the form closes, with no alert

#### Scenario: Android's back button

- **WHEN** the back button is pressed on Android with no changes
- **THEN** the form closes, and Expenses shows again

### Requirement: LEDGER-24.1 Confirms before discarding when there are changes

IF the form has changes and the user taps Cancel, swipes the form down to close it, or presses Android's back button, THEN the mobile app SHALL not close the form yet, and show an alert titled "Discard Changes?" with the message "Your changes will not be saved.", whose options are "Keep Editing" and the destructive "Discard": tapping Keep Editing stays on the form and keeps the input, and tapping Discard closes the form without saving.

#### Scenario: keep editing

- **WHEN** the title "Coffee" is typed on New Expense, then Cancel is tapped, then Keep Editing
- **THEN** the form is still open, and the title is "Coffee"

#### Scenario: discarding

- **WHEN** the title "Coffee" is typed on New Expense, then Cancel is tapped, then Discard
- **THEN** the form closes, and no expense is saved

#### Scenario: only the category changed

- **WHEN** on New Expense only the category is changed to Shopping, then Cancel is tapped
- **THEN** the alert titled "Discard Changes?" shows, with the message "Your changes will not be saved."

#### Scenario: discarding the changes to an expense

- **WHEN** on the Edit Expense of "Coffee run" the title is changed to "Lunch", then Cancel is tapped, then Discard
- **THEN** the expense's title is still "Coffee run"

#### Scenario: swiping down

- **WHEN** the form is swiped down on iOS with changes
- **THEN** the form does not close, and the alert titled "Discard Changes?" shows, with the message "Your changes will not be saved."

#### Scenario: Android's back button

- **WHEN** the back button is pressed on Android with changes
- **THEN** the form does not close, and the alert titled "Discard Changes?" shows, with the message "Your changes will not be saved."

### Requirement: LEDGER-25.1 Locks the form while saving is in progress

WHILE an expense is being saved, the mobile app SHALL disable Cancel and Add or Save, make the amount, title, note, category button and date field unusable, and not close the form on a swipe down or Android's back button, until it is saved or cannot be saved.

#### Scenario: while adding

- **WHEN** Add is tapped and saving has not finished
- **THEN** Cancel and Add are disabled, and no field can be used; once it is saved, the form closes and there is one more expense

#### Scenario: swiping down or pressing the back button

- **WHEN** before saving finishes, the form is swiped down, or the back button is pressed on Android
- **THEN** the form does not close, and there is no alert

#### Scenario: after it cannot be saved

- **WHEN** Add is tapped while the database cannot be written
- **THEN** once it cannot be saved, Cancel and Add can be tapped again, and every field can be used again

### Requirement: LEDGER-26.1 Shows an alert when an expense cannot be saved

IF an expense cannot be saved to the local data, THEN the mobile app SHALL show an alert titled "Unable to Save Expense" with the message "Your expense could not be saved. Please try again.", keep the form open with its input, and leave the stored expenses as they were before Add or Save was tapped; tapping Add or Save again after recovery saves only one.

#### Scenario: adding fails

- **WHEN** while the database cannot be written, "Coffee run" and "8.75" are typed and Add is tapped
- **THEN** the alert titled "Unable to Save Expense" shows, with the message "Your expense could not be saved. Please try again.", the form is still open, the title is "Coffee run", and Add can be tapped; after Cancel and then Discard are tapped, no expense is saved

#### Scenario: trying again

- **WHEN** after "Coffee run" and "8.75" were typed and Add was tapped while the database could not be written, the database recovers and Add is tapped again
- **THEN** the form closes, and only one expense is saved

#### Scenario: editing fails

- **WHEN** while the database cannot be written, the amount of "Coffee run", an expense of 875 USD, is changed to "12.50" and Save is tapped
- **THEN** the alert titled "Unable to Save Expense" shows, with the message "Your expense could not be saved. Please try again."; after Cancel and then Discard are tapped, the expense is still 875 USD

#### Scenario: failing partway through writing

- **WHEN** the form's currency is USD, and "Coffee run" and "8.75" are typed on New Expense and Add is tapped, or on the Edit Expense of "Coffee run" of 875 USD the amount is changed to "12.50" and Save is tapped; of the writes that save an expense, the earlier ones succeed and a later one fails, whichever write it fails at
- **THEN** the stored expenses are the same as before Add or Save was tapped, none before Add and "Coffee run" of 875 USD before Save, with no half-saved expense; after recovery, tapping again saves one whole expense, "Coffee run" of 875 USD for Add and of 1250 USD for Save

#### Scenario: another phone permanently deletes this expense while the form is open

- **WHEN** the Edit Expense of shared ledger Brisbane's Dinner is opened and the title changed to "Supper"; the event of another phone permanently deleting Dinner is applied; Save is tapped. The same holds when Dinner's shares include the former member Blake, with the amount and split disabled from when the form opened (LEDGER-60.6)
- **THEN** the alert titled "Unable to Save Expense" shows, with the message "Your expense could not be saved. Please try again.", the form is still open, and the title is "Supper"; neither Dinner nor Supper is saved, and no event is written

### Requirement: LEDGER-27.2 The expenses the local data keeps

The mobile app SHALL keep in the local data each expense's ID, title, amount, currency, date, category (the category's ID, and the category's name and color at the last save; a shared ledger expense stores the merged category, whose name and color change only when the expense changes category, and stay the same when it is saved again after the category's name or color changes, see SYNC-23.5 and SYNC-29.3), its note if it has one, the space it belongs to (the personal space or a group), and its payments and shares, all still there after the app relaunches.

#### Scenario: relaunching

- **WHEN** "Lunch" (12.00 USD, Shopping, `2026-10-29`, the note "With Sam") and "Coffee run" (8.75 USD, Food & Dining, `2026-10-30`, no note) are added, Lunch's amount is changed to "15.00", and the app is relaunched
- **THEN** the two expenses are both the same as before the relaunch, each with the ID it had: "Coffee run", 875 USD, `2026-10-30`, Food & Dining, with no note, and "Lunch", 1500 USD, `2026-10-29`, Shopping, the note "With Sam", each with the personal participant's full amount as its payment and its share

#### Scenario: the category renamed

- **WHEN** after an expense of Shopping is saved, Shopping is renamed "Groceries" and changed to `#43A047` on Manage Categories
- **THEN** the category the expense stores is still Shopping's ID, with the name and color still "Shopping" and `#FBC02D`

#### Scenario: saving again

- **WHEN** after an expense of Shopping is saved and Shopping is renamed "Groceries" and changed to `#43A047` on Manage Categories, this expense's title is edited and Save is tapped
- **THEN** the category name and color the expense stores are "Groceries" and `#43A047`

#### Scenario: a shared ledger's expense

- **WHEN** Brisbane is a shared ledger (sync); after Dinner of Food & Dining is saved, Brisbane's Food & Dining is renamed "Meals" and changed to `#43A047`, then Dinner's title is edited and Save is tapped
- **THEN** the category name and color Dinner stores are still "Food & Dining" and `#D81B60`; only after Dinner is changed to Travel and back to Meals are they "Meals" and `#43A047`

### Requirement: LEDGER-28.1 Expenses are ordered by date, newest first

The mobile app SHALL order the stored expenses by date, newest first; among those of the same day, the one added later comes first, and editing an expense does not change its place within its day.

#### Scenario: different dates

- **WHEN** A dated `2025-01-01`, B dated `2025-01-03` and C dated `2025-01-02` are added in that order
- **THEN** the order is B, C, A

#### Scenario: the same day

- **WHEN** D and E, each dated `2025-01-01`, are added in that order
- **THEN** the order is E, D

#### Scenario: editing

- **WHEN** D and E, each dated `2025-01-01`, are added in that order, and D's title is edited
- **THEN** the order is still E, D

#### Scenario: changing the date

- **WHEN** D and E, each dated `2025-01-01`, are added in that order, and D's date is changed to `2025-01-02`
- **THEN** the order is D, E

### Requirement: LEDGER-29.4 (manual) Today, the region's currency and dates on a phone

WHERE an iPhone or an Android phone, the mobile app SHALL make New Expense's date today in the phone's time zone and its currency the phone region's currency, show the date in the date field in the phone region's date format (LEDGER-30.2), let the date picker choose no day after today, and show in the date field whichever day is chosen. The phone region's date format is decided by each platform itself, and iPhone and Android may differ.

#### Scenario: local time a day ahead of UTC

- **WHEN** the phone's time zone is set to `Pacific/Auckland`, and New Expense is opened in the local morning (still the day before in UTC)
- **THEN** the date is today locally

#### Scenario: local time a day behind UTC

- **WHEN** the phone's time zone is set to `America/Los_Angeles`, and New Expense is opened in the local evening (already the next day in UTC)
- **THEN** the date is today locally

#### Scenario: the phone region's currency

- **WHEN** the phone's region is set to Japan, and New Expense is opened
- **THEN** the form shows "JPY", and the amount field's accessibility label is "Amount in JPY"

#### Scenario: each of the two platforms uses its own date format

- **WHEN** the language and region of an iPhone and of an Android phone are each set to Traditional Chinese (Australia), today is `2026-10-30`, and New Expense is opened
- **THEN** the date fields on the two phones both use English (Australia), each showing today in its platform's medium date format, "30 Oct 2026"

#### Scenario: choosing a date

- **WHEN** the date picker is opened and the day before yesterday is chosen
- **THEN** no day from tomorrow on can be chosen; once it is chosen, the date field shows the day before yesterday

### Requirement: LEDGER-30.2 The date field uses the phone region's date format

The mobile app SHALL make the date field show the date in the phone region's date format, with the screen reader reading the accessibility label "Date" and the same date; the phone region's date format is the medium date format that English with the phone's region uses, and only English when the phone reports no region or the platform has no English format for this region; once the date field is opened, the text in the system date picker is up to the platform.

#### Scenario: the United States

- **WHEN** the phone's first preferred language and region are English (United States), today is `2026-10-30`, and New Expense is opened
- **THEN** the date field shows "Oct 30, 2026", and the screen reader reads "Date" and "Oct 30, 2026"

#### Scenario: the phone's language is not English

- **WHEN** the phone's first preferred language and region are Traditional Chinese (Australia), today is `2026-10-30`, and New Expense is opened
- **THEN** the date field is the same as on a phone in English (Australia), showing "30 Oct 2026", not "2026年10月30日"

#### Scenario: Japan

- **WHEN** the phone's first preferred language and region are Japanese (Japan), and today is `2026-10-30`
- **THEN** the date field shows "Oct 30, 2026", not "2026/10/30"

#### Scenario: Vietnam

- **WHEN** the phone's first preferred language and region are Vietnamese (Vietnam), and today is `2026-10-30`
- **THEN** the date field, like the date above the cards, shows "Oct 30, 2026"

#### Scenario: the phone reports no region

- **WHEN** the phone's first preferred language is Japanese, with no region, and today is `2026-10-30`
- **THEN** the date field shows "Oct 30, 2026"

#### Scenario: the region in the language differs from the region set on the phone

- **WHEN** the phone's first preferred language is English (United States), the region set on the phone is Australia, and today is `2026-10-30`
- **THEN** the date field shows "30 Oct 2026"

#### Scenario: Android's date picker

- **WHEN** an Android phone's language is Traditional Chinese, the date picker is opened, and a day is chosen
- **THEN** the text in the picker may be Traditional Chinese; once the day is chosen, the date field still shows that day in English with the phone's region

#### Scenario: another day chosen

- **WHEN** the phone's first preferred language and region are English (United States), and `2024-12-25` is chosen in the date field
- **THEN** the date field shows "Dec 25, 2024"

### Requirement: LEDGER-31.5 The expense list lists, in its sort order, the personal expenses in the period that pass the filter

The mobile app SHALL list on the expense list, from top to bottom in the expense list's sort order (LEDGER-121.1), the card of each personal expense that is not in the trash, whose date is in the expense list's period (LEDGER-107.2), and that passes the expense list's filter (LEDGER-129.1), in LEDGER-28.1's order while no sort order has been chosen yet; while searching, it lists the personal expenses that match the search and pass the filter, whatever their dates (LEDGER-125.2); when the expense list shows again after an expense is added, edited, moved to the trash or restored, or after the app relaunches, the cards match the stored expenses. The card of an expense whose date is not in the period after an edit leaves the expense list, and the period does not change; the card of an expense that does not pass the filter after an edit also leaves the expense list, and the filter does not change, even when an option selected in the filter is then used by no expense (LEDGER-141.2).

#### Scenario: different dates

- **WHEN** today is `2026-10-30`, and "A" dated `2026-10-01`, "B" dated `2026-10-03` and "C" dated `2026-10-02` are added in that order
- **THEN** the cards, from top to bottom, are B, C, A

#### Scenario: the same day

- **WHEN** today is `2026-10-30`, and "E", "F" and "D", all dated `2026-10-01`, are added in that order
- **THEN** the cards, from top to bottom, are D, F, E

#### Scenario: only those in the period are listed

- **WHEN** today is `2026-10-30`, and there are "Coffee run" dated `2026-10-01`, "Lunch" dated `2026-09-30` and "Dinner" dated `2025-10-15`
- **THEN** when the period is October 2026, the only card is Coffee run; changed to September 2026, only Lunch; changed to the whole period, from top to bottom Coffee run, Lunch, Dinner

#### Scenario: not in the period after an edit

- **WHEN** the period is October 2026, and on Edit Expense the date of "Coffee run", dated `2026-10-01`, is changed to `2026-09-15` and Save is tapped
- **THEN** after the form closes, the expense list has no card for Coffee run, and the period is still October 2026; changed to September 2026, it has its card

#### Scenario: another sort order

- **WHEN** today is `2026-10-30`, "A" dated `2026-10-01`, "B" dated `2026-10-03` and "C" dated `2026-10-02` are added in that order, and the expense list's sort order is changed to Oldest First
- **THEN** the cards, from top to bottom, are A, C, B

#### Scenario: while searching

- **WHEN** today is `2026-10-30`, there are "Coffee run" dated `2026-10-01` and "Coffee beans" dated `2025-10-15`, and "coffee" is searched for while the period is October 2026
- **THEN** the cards, from top to bottom, are Coffee run, Coffee beans

#### Scenario: with a filter

- **WHEN** there are today's "Coffee run" of Food & Dining and "Shoes" of Shopping, and "Shopping" is selected under Category in Filters
- **THEN** the only card is Shoes

#### Scenario: not passing the filter after an edit

- **WHEN** there are today's "Coffee run" of Food & Dining and "Shoes" and "Hat" of Shopping, and while the filter is Shopping under Category, Shoes' category is changed to Food & Dining on Edit Expense and Save is tapped
- **THEN** after the form closes, the expense list has only Hat's card, and the capsule row's Category is still "Shopping"; after the filter is cleared, there is a card for Shoes

#### Scenario: no expense uses the selected category after an edit

- **WHEN** today's "Shoes" is the only expense of Shopping, there is also today's "Coffee run" of Food & Dining, and while the filter is Shopping under Category, Shoes' category is changed to Food & Dining on Edit Expense and Save is tapped
- **THEN** after the form closes, the capsule row's Category is still "Shopping", there are no cards, and "No Matching Expenses" shows; after the filter is cleared, the cards of Coffee run and Shoes are there

#### Scenario: after adding

- **WHEN** with "Coffee run" there, "Lunch" dated today is added on New Expense
- **THEN** after the form closes, the cards, from top to bottom, are Lunch, Coffee run

#### Scenario: after editing

- **WHEN** the phone's first preferred language and region are English (United States), and on the Edit Expense of "Coffee run", an expense of 875 USD, the title is changed to "Lunch" and the amount to "12.50", and Save is tapped
- **THEN** after the form closes, the card shows "Lunch" and "$12.50", and there is no "Coffee run"

#### Scenario: relaunching

- **WHEN** after "Coffee run" and "Lunch" are added, the app is relaunched
- **THEN** the cards, from top to bottom, are still Lunch, Coffee run

#### Scenario: an expense in the trash

- **WHEN** with "Coffee run" and "Lunch" there, Lunch is moved to the trash, then the app is relaunched
- **THEN** the only card is Coffee run

### Requirement: LEDGER-32.2 Shows a message when there are no expenses

WHILE the local data has no expenses the expense list can list, the mobile app SHALL show "No expenses to display. Add a personal expense or get involved in a group expense." on the expense list, with no cards; it is the same whatever the period is.

#### Scenario: first launch

- **WHEN** the app launches for the first time
- **THEN** the expense list shows "No expenses to display. Add a personal expense or get involved in a group expense.", with no cards

#### Scenario: adding the first expense

- **WHEN** "Coffee run" is added
- **THEN** "No expenses to display. Add a personal expense or get involved in a group expense." goes away, and there is only Coffee run's card

#### Scenario: only group expenses that do not involve you

- **WHEN** there is only one expense of Brisbane, paid by Casey and shared only by Blake
- **THEN** the expense list shows "No expenses to display. Add a personal expense or get involved in a group expense.", with no cards

#### Scenario: a group expense you share

- **WHEN** there is only one expense of Brisbane, paid by Casey and shared by Casey and Taylor
- **THEN** there is no "No expenses to display. Add a personal expense or get involved in a group expense.", only its card

#### Scenario: only expenses of other periods

- **WHEN** today is `2026-10-30`, there are only expenses dated `2026-09-30`, and the period is October 2026
- **THEN** there is no "No expenses to display. Add a personal expense or get involved in a group expense."; the title "No Expenses in October 2026" shows, with the button "Show September 2026" below it (LEDGER-116.3)

### Requirement: LEDGER-33.5 A card's content

The mobile app SHALL make each card a button, with the category's emoji at the far left (CATEGORIES-63.4, CATEGORIES-64.1); to the right of the emoji, the upper line is the expense's title with the card amount on its right, and the lower line is a round dot in the category's current color followed by the category's current name, which is "<category's current name> (Archived)" when the category is archived; it does not show the date (LEDGER-102.1), the payer or the note; the emoji has no background color; on iOS its text size is 24 pt times the multiple of the phone's text size, at most 48 pt; on Android it is 24 sp text, which the system enlarges with the phone's font size like the other text on the card, at most 48 dp, and from Android 14 the system enlarges large text by less than small text, so it is not 24 times the multiple; the dot is a circle 12 pt in diameter, not changing with the text size, filled with the category's current color, the same whether the category is archived or not, and the card has no other category color; the screen reader reads the card as one button, reading in order the title, the card amount, the name of the category on the card and the date, not the emoji or the dot. A personal expense's card amount is its full amount.

#### Scenario: one expense

- **WHEN** after the name "Tom" is saved, "Coffee run" is added: 875 USD, Food & Dining, `2026-10-30`, the note "Morning treat"
- **THEN** the card shows, in order, "Coffee run", "$8.75" and "Food & Dining"; the card has no "Oct 30, 2026", "Morning treat", "Tom" or wording about payment

#### Scenario: screen reader

- **WHEN** "Coffee run" is added (875 USD, Food & Dining, `2026-10-30`, the note "Morning treat"), and the screen reader reads its card
- **THEN** it reads one button, with, in order, "Coffee run", "$8.75", "Food & Dining" and "Oct 30, 2026"

#### Scenario: the category renamed

- **WHEN** after an expense of Shopping is added, Shopping is renamed "Groceries" on Manage Categories
- **THEN** the category on the card is "Groceries"

#### Scenario: the emoji and the dot

- **WHEN** "Coffee run" of 875 USD in Food & Dining, dated `2026-10-30`, is added
- **THEN** on the card, before "Coffee run" is 🍽️ with no background color, and before "Food & Dining" a `#D81B60` dot, and the card has no other `#D81B60`; the screen reader reads only "Coffee run", "$8.75", "Food & Dining" and "Oct 30, 2026", not the emoji or the dot

#### Scenario: dark appearance

- **WHEN** with "Coffee run" of Food & Dining there, the app changes from light to dark
- **THEN** the dot is still `#D81B60`, and the emoji still has no background color

#### Scenario: text size

- **WHEN** on iOS the multiple of the phone's text size is 1, 1.5, 2 and 3
- **THEN** the emoji's text size is 24, 36, 48 and 48 pt respectively, and the dot's diameter is 12 pt each time

#### Scenario: Android's font size

- **WHEN** on Android 14 the phone's font size is 100%, 150% and 200%
- **THEN** the emoji is as large as 24 sp text the system enlarges, by Android 14's conversion 24, 28 and 36 dp respectively, not 24, 36 and 48 dp; the dot's diameter is 12 dp each time

#### Scenario: the category's color changed

- **WHEN** after an expense of Shopping is added, Shopping is changed to `#43A047` on Manage Categories
- **THEN** the dot on the card is `#43A047`

#### Scenario: the category archived

- **WHEN** with "Coffee run" of Shopping, 875 USD, dated `2026-10-30`, and "Lunch" of Food & Dining there, Shopping is archived
- **THEN** Coffee run's card shows, in order, "Coffee run", "$8.75" and "Shopping (Archived)", the screen reader reads these three and "Oct 30, 2026" in order, and the dot is still `#FBC02D`, not faded; the category on Lunch's card is still "Food & Dining"

#### Scenario: renamed and recolored, then archived

- **WHEN** after an expense of Shopping is added and Shopping is renamed "Groceries" and changed to `#43A047` on Manage Categories, Groceries is archived
- **THEN** the category on the card is "Groceries (Archived)", the dot is `#43A047`, and the emoji is 🛒

#### Scenario: restoring

- **WHEN** after an expense of Shopping is added and Shopping is archived, "Restore Shopping" is tapped on Manage Categories
- **THEN** the category on the card is "Shopping", without "(Archived)"

### Requirement: LEDGER-248.1 (manual) On a real Android phone, a card's emoji grows with the font size

WHERE Android, the mobile app SHALL, on a real phone, have the system enlarge a card's emoji (LEDGER-33.5) with the phone's font size like the other text on the card: on Android 14 or later, the emoji grows when the font size is turned up, but, like other large text, by less than the font size's multiple; the emoji is fully visible, not clipped, and does not cover the title, amount or category.

#### Scenario: the largest font size

- **WHEN** on a phone with Android 14 or later, with "Coffee run" of Food & Dining there, the font size in Settings is turned up from the default to the largest (200%)
- **THEN** the 🍽️ on the card grows, but stays smaller than 48 dp, two times its 24 dp at the default (LEDGER-33.5); the 🍽️ is fully visible and does not cover "Coffee run", "$8.75" or "Food & Dining"

#### Scenario: the default font size

- **WHEN** on a phone with Android 14 or later, with "Coffee run" of Food & Dining there, the font size is turned back from the largest (200%) to the default
- **THEN** the 🍽️ looks as large as the 24 pt 🍽️ on an iPhone at the default text size (LEDGER-33.5)

### Requirement: LEDGER-34.2 A card's title takes only one line

The mobile app SHALL show the title on a card in only one line, its end fading out with a gradient when it does not fit (SHELL-68.1); the screen reader still reads the full title.

#### Scenario: a very long title

- **WHEN** an expense whose title is 200 "a" letters is added
- **THEN** the title on the card takes only one line, the part that does not fit is not shown, and there is no "…"; the screen reader reads the full 200 "a" letters

### Requirement: LEDGER-35.6 The total above the expense list adds up the card amounts in the period by currency, and a tap opens Insights on the same period

The mobile app SHALL show the total above the list on the expense list below the period row and above the cards, but not while searching (LEDGER-126.2): one line 「<the sums of the card amounts in each currency the cards on the expense list use, sorted by currency code, separated by ", ">」, its end fading out with a gradient when it does not fit (SHELL-68.1), and "—" when there are no cards; when there is a filter (LEDGER-129.1), the cards are only those that pass the filter, and the total adds up only them; when the period is the whole period and there is no filter, nothing is added up, and the line is the count of cards, "<count> items", "1 item" when there is only one, and "0 items" when there are no cards, not "—"; the count is shown in the phone region's number format, that is, the format the same language and region that the currency format uses (LEDGER-40.2) use to show integers: 2,000 cards are "2,000 items" in the United States and "2.000 items" in Germany. This line is a button with a "›" on the right; the screen reader reads 「View expense insights. Spent in <period name> <each sum in the same order, separated by ", ">.」, "View expense insights. Nothing spent in <period name>." when there are no cards, and "View expense insights. <this line's count>." when the line is the count, never reading the "›", then reads the accessibility hint "Opens Insights"; a tap pushes, on the Expenses tab, the personal Insights opened on the same period (INSIGHTS-13.1, INSIGHTS-45.1): with `/insights?period=<that month's YYYY-MM>` when the period is a month, `/insights?period=<that year's YYYY>` when it is a year, `/insights?from=<period's first day>&to=<period's last day>` when it is the last three months or a custom range, and the same as this month when it is the whole period; tapped two times in a row, it still pushes only one; Insights does not follow the filter, and with a filter it still shows the whole period.

#### Scenario: one currency

- **WHEN** today is `2026-10-30`, and there are two expenses dated today, of 875 USD and 1250 USD
- **THEN** the period row is "October 2026", and below it, above the cards, there is only "$21.25"; the screen reader reads it as the button "View expense insights. Spent in October 2026 $21.25.", with the hint "Opens Insights"

#### Scenario: several currencies

- **WHEN** today is `2026-10-30`, and 30 AUD, 875 USD and 1200 JPY, all dated today, are added in that order
- **THEN** the cards, from top to bottom, are the JPY, USD and AUD expenses; the total is one line "A$0.30, ¥1,200, $8.75", and the screen reader reads "View expense insights. Spent in October 2026 A$0.30, ¥1,200, $8.75."

#### Scenario: only those in the period count

- **WHEN** today is `2026-10-30`, and there are 875 USD dated `2026-10-01`, 1250 USD dated `2026-09-30` and 300 USD dated `2025-10-15`
- **THEN** when the period is October 2026, the total is "$8.75"; changed to September 2026, "$12.50"; changed to this year, "$21.25"

#### Scenario: no expenses in the period

- **WHEN** today is `2026-10-30`, there are only expenses dated `2026-09-30`, and the period is October 2026
- **THEN** the total is "—", and the screen reader reads "View expense insights. Nothing spent in October 2026."

#### Scenario: the start of the month, still last month in UTC

- **WHEN** the phone's time zone is `Asia/Taipei`, it is 0:30 in the morning of `2026-11-01` locally (still October 31 in UTC), there are 875 USD and 300 USD dated `2026-10-31` and `2026-11-01`, and the app is opened
- **THEN** the period row is "November 2026", and the total is "$3.00"

#### Scenario: the whole period

- **WHEN** there are three expenses, and the period is changed to the whole period
- **THEN** the line is "3 items", with no amount, and the screen reader reads "View expense insights. 3 items."; with only one expense, it is "1 item"

#### Scenario: the whole period with no expenses

- **WHEN** the app launches for the first time, and the period is changed to the whole period
- **THEN** the line is "0 items", and the screen reader reads "View expense insights. 0 items."

#### Scenario: thousands separators in the count

- **WHEN** there are 1,000 personal expenses, and the period is changed to the whole period
- **THEN** when the phone's first preferred language and region are English (United States), the line is "1,000 items", and the screen reader reads "View expense insights. 1,000 items."; when the region set on the phone is Germany, it is "1.000 items"

#### Scenario: a tap

- **WHEN** today is `2026-10-30`, there is today's expense of 875 USD, and "$8.75" is tapped while the period is October 2026
- **THEN** Expenses is still selected on the tab bar, the Expenses tab's stack, from bottom to top, is the "Expenses" root screen and "Insights", and the URL is `/insights`; the period selected on Insights is "October 2026"

#### Scenario: last month

- **WHEN** today is `2026-10-30`, there are expenses on `2026-10-01` and `2026-09-30`, and the total is tapped after the period is changed to September 2026
- **THEN** the period selected on Insights is "September 2026", not the latest, "October 2026"

#### Scenario: this year

- **WHEN** today is `2026-10-30`, and the total is tapped after the period is changed to this year
- **THEN** Insights is in year mode, and the selected period is "2026"

#### Scenario: the last three months and a custom range

- **WHEN** today is `2026-10-30`, and the total is tapped after the period is changed to the last three months; or the period is changed to a custom range, with From `2026-09-10` and To `2026-10-05`, and the total is tapped
- **THEN** Insights is in custom mode, with From and To "Aug 1, 2026" and "Oct 30, 2026", or "Sep 10, 2026" and "Oct 5, 2026"

#### Scenario: opening on this month for the whole period

- **WHEN** today is `2026-10-30`, there are expenses on `2026-10-01` and `2026-09-30`, and "2 items" is tapped after the period is changed to the whole period
- **THEN** the period selected on Insights is "October 2026"

#### Scenario: tapping two times in a row

- **WHEN** "$8.75" is tapped two times in a row
- **THEN** only one Insights is pushed; going back once returns to the expense list

#### Scenario: no expenses

- **WHEN** today is `2026-10-30`, and the app launches for the first time
- **THEN** the period row is "October 2026", the total is "—", and the screen reader reads "View expense insights. Nothing spent in October 2026."; a tap pushes Insights

#### Scenario: after an edit

- **WHEN** today is `2026-10-30`, the period is October 2026, today's expense of 875 USD is the only expense, and its amount is changed to "12.50"
- **THEN** when the expense list shows again, the total is "$12.50"

#### Scenario: a sum over the limit for one expense

- **WHEN** there are two expenses of 999,999,999,999 USD dated today
- **THEN** the total is "$19,999,999,999.98"

#### Scenario: while searching

- **WHEN** today is `2026-10-30`, there is today's "Coffee run" of 875 USD, "coffee" is searched for, then the search ends
- **THEN** while searching, there is no total above the cards and no button that opens Insights; after the search ends, the total is "$8.75"

#### Scenario: with a filter

- **WHEN** today is `2026-10-30`, there are today's 875 USD of Food & Dining and 1250 USD of Shopping, and "Shopping" is selected under Category in Filters
- **THEN** the total is "$12.50", and the screen reader reads "View expense insights. Spent in October 2026 $12.50."

#### Scenario: the whole period with a filter

- **WHEN** today is `2026-10-30`, there are today's 875 USD of Food & Dining and 1250 USD of Shopping, "Shopping" is selected under Category in Filters, and the period is changed to the whole period
- **THEN** the line is "$12.50", not a count, and the screen reader reads "View expense insights. Spent in All Time $12.50."; after the filter is cleared, it is "2 items"

#### Scenario: no cards after filtering

- **WHEN** there is only "Coffee run" of 875 USD, the period is the whole period, and the Min of Amount is "100"
- **THEN** the line is "—", and the screen reader reads "View expense insights. Nothing spent in All Time."

#### Scenario: a tap with a filter

- **WHEN** today is `2026-10-30`, there are today's 875 USD of Food & Dining and 1250 USD of Shopping, and "$12.50" is tapped while the period is October 2026 and the filter is Shopping under Category
- **THEN** the period selected on Insights is "October 2026", and the total is "$21.25"

### Requirement: LEDGER-36.1 Tapping a card pushes the details screen

WHEN the user taps a card, the mobile app SHALL push this expense's details screen on the Expenses tab, with the URL `/expenses/<expense's ID>` and the title "Expense", with Expenses still selected on the tab bar; tapped two times in a row, it still pushes only one details screen, and going back or pressing Android's back button returns to the expense list.

#### Scenario: tapping a card

- **WHEN** with "Coffee run" and "Lunch" there, Lunch's card is tapped
- **THEN** Expenses is still selected on the tab bar, the Expenses tab's stack, from bottom to top, is the "Expenses" root screen and "Expense", the details screen is Lunch's, and the URL is `/expenses/` followed by Lunch's ID

#### Scenario: opening by URL

- **WHEN** the app is opened with `/expenses/` followed by Lunch's ID
- **THEN** the Expenses tab is selected, the Expenses tab's stack, from bottom to top, is the "Expenses" root screen and "Expense", and the details screen is Lunch's

#### Scenario: tapping two times in a row

- **WHEN** Lunch's card is tapped two times in a row
- **THEN** only one details screen is pushed; going back once returns to the expense list

#### Scenario: going back

- **WHEN** the user goes back from the details screen, or presses the back button on Android
- **THEN** the expense list shows again, with Expenses still selected on the tab bar

### Requirement: LEDGER-37.3 The details screen's content

The mobile app SHALL show on the details screen, from top to bottom, the expense's title, the amount with the date in gray on the right of the same row, and the category's tag, then, when there is a note, the "NOTE" section and the note; the words "DETAILS", "Category" and "Date" are not shown; the category's tag is a rounded capsule whose background is the category's current color, faded, holding a dot of the same color and the category's current name, which is "<category's current name> (Archived)" when the category is archived, with the dot the same as when the category is not archived; the screen reader reads the tag as "Category, <name>", not reading the dot; the title and note are shown in full, not cut off.

#### Scenario: with a note

- **WHEN** the details screen of "Coffee run" is opened: 875 USD, Shopping, `2024-12-25`, the note "Morning treat"
- **THEN** it shows, in order, "Coffee run", "$8.75", "Dec 25, 2024", "Shopping", "NOTE" and "Morning treat", with no "DETAILS", "Category" or "Date"

#### Scenario: no note

- **WHEN** the details screen of an expense with no note is opened
- **THEN** there is no "NOTE" section

#### Scenario: the category renamed

- **WHEN** after "Coffee run" of Shopping is added and Shopping is renamed "Groceries", Coffee run's details screen is opened
- **THEN** the category is "Groceries"

#### Scenario: the dot

- **WHEN** the details screen of an expense of Shopping is opened
- **THEN** before "Shopping" is a `#FBC02D` dot; the screen reader reads the tag as "Category, Shopping", not reading this dot

#### Scenario: the category's color changed

- **WHEN** after "Coffee run" of Shopping is added and Shopping is changed to `#43A047`, Coffee run's details screen is opened
- **THEN** the dot is `#43A047`

#### Scenario: the category archived

- **WHEN** after Shopping is archived, the details screen of "Coffee run", an expense of Shopping dated `2024-12-25`, is opened
- **THEN** it shows, in order, "Dec 25, 2024" and "Shopping (Archived)", and the dot is still `#FBC02D`, not faded

#### Scenario: renamed and recolored, then archived

- **WHEN** after "Coffee run" of Shopping is added, Shopping is renamed "Groceries" and changed to `#43A047`, and Groceries is archived, Coffee run's details screen is opened
- **THEN** the category is "Groceries (Archived)", and the dot is `#43A047`

#### Scenario: archived and restored while the details screen is open

- **WHEN** while the details screen of an expense of Shopping is open, Shopping is archived on the Settings tab, then the Expenses tab is shown again
- **THEN** the details screen is still open, and the category is "Shopping (Archived)"; when "Restore Shopping" is then tapped on Manage Categories and the Expenses tab is shown again, the category is "Shopping", without "(Archived)"

#### Scenario: a very long title and note

- **WHEN** the details screen of an expense whose title is 200 "a" letters and whose note is 500 "b" letters is opened
- **THEN** the title and note are shown in full, not cut off

### Requirement: LEDGER-38.1 Edit on the details screen opens Edit Expense

The mobile app SHALL put an edit action named "Edit" on the details screen's header (SHELL-52.1), which, when tapped, opens this expense's Edit Expense (LEDGER-12.1), and tapped two times in a row still opens only one; after Edit Expense closes, the details screen shows this expense as stored.

#### Scenario: tapping Edit

- **WHEN** "Edit" is tapped on Coffee run's details screen
- **THEN** Coffee run's Edit Expense opens, with the URL `/expenses/<its ID>/edit`

#### Scenario: saving the changes

- **WHEN** after "Edit" is tapped on Coffee run's details screen, on Edit Expense the title is changed to "Lunch" and the amount to "12.50", and Save is tapped
- **THEN** the form closes and the details screen shows again, showing "Lunch" and "$12.50"

#### Scenario: tapping two times in a row

- **WHEN** "Edit" is tapped two times in a row
- **THEN** only one Edit Expense opens; tapping Cancel once returns to the details screen

### Requirement: LEDGER-39.1 Shows "Expense not found." when the expense cannot be found

IF the ID in the details screen's URL is not the ID of any expense, THEN the mobile app SHALL make the details screen's title "Expense", show only "Expense not found.", and have no "Edit" on the header; when an existing expense is opened, it SHALL not show "Expense not found." at any time from when the details screen is pushed until the expense has been read.

#### Scenario: an expense that does not exist

- **WHEN** the app is opened with `/expenses/00000000-0000-4000-8000-000000000000`
- **THEN** the Expenses tab is selected, the details screen's title is "Expense", it shows only "Expense not found.", and the header has no "Edit"

#### Scenario: an expense that exists

- **WHEN** Coffee run's card is tapped, or the app is opened with its URL
- **THEN** "Expense not found." does not show, either just after the details screen is pushed or after Coffee run has been read

### Requirement: LEDGER-40.2 Amounts and dates use the phone region's formats

The mobile app SHALL show amounts on the cards, in the total above the list and on the details screen in the phone region's currency format with the currency's decimal places (LEDGER-1.1), and show the expense's date above the cards (LEDGER-102.1) and on the details screen in the phone region's date format (LEDGER-30.2), the date not moved by the phone's time zone to the day before or the day after.

#### Scenario: English (United States)

- **WHEN** the phone's first preferred language and region are English (United States), and there are three expenses dated `2026-10-30`: 875 USD, 30 AUD and 1200 JPY
- **THEN** the amounts are "$8.75", "A$0.30" and "¥1,200" respectively, and the date is "Oct 30, 2026"

#### Scenario: Japanese (Japan)

- **WHEN** the phone's first preferred language and region are Japanese (Japan), and there is an expense of 1200 JPY dated `2026-10-30`
- **THEN** the amount is "¥1,200", and the date is "Oct 30, 2026"

#### Scenario: Traditional Chinese (Australia)

- **WHEN** the phone's first preferred language and region are Traditional Chinese (Australia), and there is an expense of 875 AUD dated `2026-10-30`
- **THEN** as on a phone in English (Australia), the amount is "$8.75", and the date is "30 Oct 2026"

#### Scenario: the phone reports no region

- **WHEN** the phone's first preferred language is Japanese, with no region, and there is an expense of 1200 JPY dated `2026-10-30`
- **THEN** the amount is "¥1,200", and the date is "Oct 30, 2026"

#### Scenario: the region in the language differs from the region set on the phone

- **WHEN** the phone's first preferred language is English (United States), the region set on the phone is Australia, and there is an expense of 875 AUD dated `2026-10-30`
- **THEN** the amount is "$8.75", and the date is "30 Oct 2026"

#### Scenario: decimal places differing from the region's custom

- **WHEN** the phone's first preferred language and region are English (United States), and there are expenses of 123456 IDR and 1234 IQD
- **THEN** the amounts are "IDR 1,234.56" and "IQD 1.234", with decimal places by LEDGER-1.1, not "IDR 1,235" or "IQD 1"

#### Scenario: the limit amount

- **WHEN** the phone's first preferred language and region are English (United States), and there is an expense of 999,999,999,999 USD
- **THEN** the amount on the card and on the details screen is "$9,999,999,999.99"

#### Scenario: a time zone west of UTC

- **WHEN** the phone's first preferred language and region are English (United States), the phone's time zone is `America/Los_Angeles`, and an expense dated `2026-10-25` is added
- **THEN** the date above the cards and on the details screen is "Oct 25, 2026", not the day before, "Oct 24, 2026"

### Requirement: LEDGER-41.3 (manual) Amount and date formats on a phone

WHERE an iPhone or an Android phone, the mobile app SHALL show amounts and dates on the cards, in the date above the cards, in the total above the list and on the details screen in English with the phone's region (LEDGER-40.2), and in a time zone east of UTC the date is not a day earlier either; the formats are up to each platform, and iPhone and Android may differ.

#### Scenario: English (United States)

- **WHEN** the phone's language and region are set to English (United States), today is `2026-10-30`, and an expense of 8.75 USD is added
- **THEN** the amount on the card and on the details screen is "$8.75", and the date is "Oct 30, 2026"; the total above the list is "$8.75"

#### Scenario: Traditional Chinese (Taiwan)

- **WHEN** the phone's language and region are set to Traditional Chinese (Taiwan), today is `2026-10-30`, and an expense of 8.75 TWD is added
- **THEN** the amount uses English (Taiwan)'s currency format on the platform, "$8.75" on iPhone and "NT$8.75" on Android; the date uses English (Taiwan)'s medium date format on the platform, "Oct 30, 2026"

#### Scenario: the platform has no English format for this region

- **WHEN** today is `2026-11-07`, and with an expense of 8.00 USD dated today, the language and region of an iPhone and an Android phone are set to Vietnamese (Vietnam) or Arabic (Egypt), and the app is opened
- **THEN** the amounts and dates on the cards, in the date above the cards, on the details screen and in the date field are all in English with Western digits, "$8.00" and "Nov 7, 2026", not "8,00 US$" or "٠٧‏/١١‏/٢٠٢٦"

#### Scenario: the region's default calendar is not the Gregorian calendar

- **WHEN** an iPhone's region is set to Thailand, with the region's default calendar, the Buddhist calendar, and today is `2026-11-07`; an Android phone is set to the same region
- **THEN** on the iPhone, the date field and the date above the cards are "7 Nov BE 2569", the same as elsewhere on this phone; Android has no English format for this region, so it is "Nov 7, 2026"; the stored dates are all `2026-11-07`

#### Scenario: only the language changed

- **WHEN** with an expense of 8.75 USD dated `2026-10-30`, the phone's language is changed from English to Traditional Chinese, the region still Australia, and the app is opened
- **THEN** the amount is still "USD 8.75" and the date still "30 Oct 2026", the same as before the change

#### Scenario: the region changed

- **WHEN** with an expense of 8.75 USD dated `2026-10-30`, the phone's region is changed from the United States to Australia, and the app is opened
- **THEN** the USD amount changes from "$8.75" to English (Australia)'s format, "USD 8.75", and the date changes from "Oct 30, 2026" to "30 Oct 2026"

#### Scenario: a time zone east of UTC

- **WHEN** the phone's time zone is set to `Asia/Tokyo`, and an expense dated `2026-10-25` is added
- **THEN** the date above the cards and on the details screen is October 25, 2026, not the day before

### Requirement: LEDGER-42.1 (manual) The + button does not cover the last card

WHERE an iPhone or an Android phone, WHEN the expense list is scrolled to the bottom, the mobile app SHALL show the whole of the last card above the + button.

#### Scenario: many expenses

- **WHEN** there are 20 expenses, and the expense list is scrolled to the bottom
- **THEN** the whole last card is above the + button, not covered

### Requirement: LEDGER-43.3 Does not look as if there are no expenses before the expenses have been read

WHILE the expense list has not finished reading the stored expenses, the mobile app SHALL not show LEDGER-32.2's message, LEDGER-116.3's message or the total above the list "—".

#### Scenario: opening the app

- **WHEN** today is `2026-10-30`, the app is opened with today's "Coffee run" of 875 USD there, and the expense list has not finished reading the stored expenses
- **THEN** the expense list has no "No expenses to display. Add a personal expense or get involved in a group expense.", "No Expenses in October 2026" or "—"; once reading finishes, it shows Coffee run's card and the total "$8.75"

### Requirement: LEDGER-44.2 The list is already up to date when going back from the details screen

WHEN Edit Expense opened from the details screen saves the expense, the mobile app SHALL make the expense list under the details screen show the stored cards and total above the list before the user goes back from the details screen, so that going back does not first show the content from before the edit.

#### Scenario: changing the amount, then going back

- **WHEN** "Edit" is tapped on the details screen of Coffee run of 875 USD, the amount is changed to "9.25" and Save is tapped, then the user goes back from the details screen
- **THEN** as soon as the expense list shows, its card and the total above the list are both "$9.25", without "$8.75" showing first

### Requirement: LEDGER-45.1 The "Split with others" switch

The mobile app SHALL put a switch with the accessibility label "Split with others" below the expense form's note field; it is off when New Expense is opened, except when it is opened with a group's URL (LEDGER-52.3), and it is also off when a personal expense's Edit Expense is opened.

#### Scenario: New Expense

- **WHEN** New Expense is opened after the first launch
- **THEN** below the note field is a switch with the accessibility label "Split with others", which is off; the form has no "Group", "Paid by" or "Split between"

#### Scenario: a personal expense's Edit Expense

- **WHEN** the Edit Expense of "Coffee run" is opened
- **THEN** "Split with others" is off

### Requirement: LEDGER-46.2 Choosing a group

WHEN the user taps "Group", the mobile app SHALL open the Select Group list, listing each unarchived group in the order they were created (GROUPS-2.2), with the group selected on the form marked as selected; tapping a group selects it and goes back to the form, and closing the list goes back to the form, with the selected group unchanged and the switch still on. WHERE iOS, turning on "Split with others" only shows "Group, not selected" (LEDGER-47.5) and does not open the list; when there are no groups, the list has only a disabled "No Groups". WHERE Android, turning on "Split with others" also opens this list; when there are no groups, the list is empty, with only "Cancel".

#### Scenario: listing the groups

- **WHEN** after Brisbane, Tokyo and Paris are created in that order and Tokyo is archived, on New Expense, "Split with others" is turned on, and then Select Group is opened
- **THEN** there are, in order, Brisbane and Paris, and no group is marked as selected

#### Scenario: turning on the switch on iOS

- **WHEN** on New Expense on iOS, "Split with others" is turned on
- **THEN** the switch is on, there is "Group, not selected", and no list is opened

#### Scenario: turning on the switch on Android

- **WHEN** on New Expense on Android, "Split with others" is turned on
- **THEN** "Select Group" opens

#### Scenario: choosing a group

- **WHEN** "Brisbane" is tapped
- **THEN** it goes back to the form, the switch is on, and there is "Group, Brisbane"; when "Group, Brisbane" is tapped, Brisbane is marked as selected in Select Group

#### Scenario: closing the list after a group is selected

- **WHEN** the name is "Taylor", and after Brisbane and the payer Taylor are selected, "Group, Brisbane" is tapped, and the list is closed without selecting
- **THEN** it is still "Group, Brisbane" and "Paid by, Taylor (You)"

#### Scenario: no groups yet

- **WHEN** Select Group is opened while there are no groups yet
- **THEN** there is no group to select; on iOS the list has only a disabled "No Groups", and on Android only "Cancel"

### Requirement: LEDGER-47.5 Group, Paid by, Split between and Split below the switch

WHILE "Split with others" is on, the mobile app SHALL put below the switch a button with the accessibility label "Group, <group name>", which is "Group, not selected" before a group is selected, and once a group is selected, then, in order, a button with the accessibility label "Paid by, <payers>", a button with the accessibility label "Split between, <people sharing>", and a button with the accessibility label "Split, <split>" (LEDGER-282.3). After "Paid by, " comes "not selected" when there is no payer, their name when there is one payer, the names of the two joined by " and ", in the order of the payers (LEDGER-48.3), when there are two, and "<count> people" when there are three or more. After "Split between, " comes "Everyone" when the people sharing are exactly each current member of the selected group, and otherwise "Choose people" when there are no people sharing, "1 person" for one, and "<count> people" for two or more. After "Split, " comes the split's name, "Equally", "By percentage", "By amount" or "By item", or "not selected" when the form has no split (LEDGER-55.5). The names are the members' current names, with " (You)" after your member, and a former member is the name stored for them; the counts of payers and of people sharing include former members, and when the people sharing include a former member it is not "Everyone"; a member removed from the group only while the form is open still counts as a member on this form, as LEDGER-412.1 says. While the switch is off, none of these four buttons is shown.

#### Scenario: no group selected yet

- **WHEN** on New Expense, the switch is turned on, and no group is selected
- **THEN** below the switch there is only "Group, not selected"

#### Scenario: a group selected

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and Brisbane is selected
- **THEN** below the switch are, in order, "Group, Brisbane", "Paid by, Taylor (You)", "Split between, Everyone" and "Split, Equally"

#### Scenario: removing people sharing

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, Brisbane is selected, and Blake is removed in Split Between; then Casey is removed; then Taylor is removed
- **THEN** it is, in order, "Split between, 2 people", "Split between, 1 person" and "Split between, Choose people"

#### Scenario: every member selected again

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, Brisbane is selected, and after Taylor and Casey are removed in Split Between, Casey and Taylor are selected again, in that order
- **THEN** it is "Split between, Everyone", even though the order is different

#### Scenario: a group whose only member is you

- **WHEN** Tokyo has only Taylor, and Tokyo is selected
- **THEN** it is "Split between, Everyone"

#### Scenario: two payers

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, Brisbane is selected, and while the payer is Taylor, Casey is also selected in Who Paid?
- **THEN** it is "Paid by, Taylor (You) and Casey"; when the payers are Casey and Taylor, in that order, it is "Paid by, Casey and Taylor (You)"

#### Scenario: three payers

- **WHEN** the payers are Taylor, Casey and Blake
- **THEN** it is "Paid by, 3 people"

#### Scenario: no payer

- **WHEN** the only payer, Taylor, is removed in Who Paid?
- **THEN** it is "Paid by, not selected"

#### Scenario: with former members

- **WHEN** after Casey and Blake are removed from Brisbane, the Edit Expense of Dinner, paid by Casey and split between Blake, Taylor and Casey in that order, is opened
- **THEN** it is "Paid by, Casey" and "Split between, 3 people"

#### Scenario: an expense split between every member on Edit Expense

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and the Edit Expense of Dinner, split between Blake, Taylor and Casey in that order, is opened; then Dana is added to Brisbane, and it is opened again
- **THEN** the earlier time it is "Split between, Everyone", and the later time "Split between, 3 people"

#### Scenario: the split

- **WHEN** By percentage is selected in the Split list; then By amount is selected; then By item is selected
- **THEN** it is, in order, "Split, By percentage", "Split, By amount" and "Split, By item"

#### Scenario: turning off the switch

- **WHEN** "Split with others" is turned off
- **THEN** there is no "Group", "Paid by", "Split between" or "Split"

### Requirement: LEDGER-48.3 Choosing the payers

WHEN the user taps "Paid by", the mobile app SHALL open the Who Paid? list, listing each member of the selected group in the order of GROUPS-24.5, your option being your member's name followed by " (You)" and someone else's being their current name, with the payers marked as selected; tapping a member who is not yet a payer adds them at the end of the order of the payers, and tapping a payer removes them, and the last one can be removed too, and in neither of the two cases does the list close; closing the list goes back to the form.

#### Scenario: listing the members

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and on New Expense, after Brisbane is selected, "Paid by, Taylor (You)" is tapped
- **THEN** Who Paid? opens with, in order, "Taylor (You)", "Casey" and "Blake", and only Taylor (You) is marked as selected

#### Scenario: selecting one more

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and on New Expense, after Brisbane is selected, "Paid by, Taylor (You)" is tapped, "Casey" is tapped in Who Paid?, and then the list is closed
- **THEN** after the tap the list is still open, Taylor (You) and Casey are marked as selected and Blake is not; back on the form it is "Paid by, Taylor (You) and Casey"

#### Scenario: tapping again removes

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and on New Expense, after Brisbane is selected and Casey is also selected in Who Paid?, Who Paid? is opened again, "Taylor (You)" is tapped, and then the list is closed
- **THEN** Taylor (You) is no longer marked as selected; it is "Paid by, Casey"

#### Scenario: removing the last one

- **WHEN** while Casey is the only payer, "Casey" is tapped in Who Paid?, and then the list is closed
- **THEN** no member is marked as selected; it is "Paid by, not selected"

#### Scenario: removing and selecting again

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, Brisbane is selected on New Expense, the payers are Taylor and Casey, in that order, Taylor is removed, and then Taylor is selected again
- **THEN** the order of the payers is Casey, Taylor, and it is "Paid by, Casey and Taylor (You)"

#### Scenario: former members are not listed

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and after Casey is removed from Brisbane, Brisbane is selected on New Expense and "Paid by, Taylor (You)" is tapped
- **THEN** there are, in order, "Taylor (You)" and "Blake"

### Requirement: LEDGER-49.2 Choosing the people sharing

WHEN the user taps "Split between", the mobile app SHALL open the Split Between list, listing each member of the selected group in the order of GROUPS-24.5, with the names as in LEDGER-48.3 and the people sharing marked as selected; tapping a member who is not yet a person sharing adds them at the end of the order of the people sharing, and tapping a person sharing removes them, and in neither of the two cases does the list close; closing the list goes back to the form.

#### Scenario: removing one

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and on New Expense, after Brisbane is selected, Split Between is opened, "Blake" is tapped, and then the list is closed
- **THEN** when it opens, all three are marked as selected; after the tap the list is still open, Taylor (You) and Casey are marked as selected and Blake is not; back on the form it is "Split between, 2 people", and the order of the people sharing is Taylor, Casey

#### Scenario: removing all and selecting two

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and on New Expense, after Brisbane is selected, in Split Between all three are removed, then "Casey" and "Taylor (You)" are tapped in that order, and then the list is closed
- **THEN** Casey and Taylor (You) are marked as selected and Blake is not; it is "Split between, 2 people", and the order of the people sharing is Casey, Taylor

#### Scenario: removing and selecting again

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, Brisbane is selected on New Expense, the order of the people sharing is Taylor, Casey, Blake, Casey is removed, and then Casey is selected again
- **THEN** the order of the people sharing is Taylor, Blake, Casey, and it is "Split between, Everyone"

#### Scenario: former members are not listed

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and after Casey is removed from Brisbane, Brisbane is selected on New Expense and "Split between, Everyone" is tapped
- **THEN** there are, in order, "Taylor (You)" and "Blake", each marked as selected

### Requirement: LEDGER-249.1 One amount field for each payer when there are two or more payers

WHILE the form has two or more payers, the mobile app SHALL put between "Paid by" and "Split between", in the order of the payers, one text field for each of them that uses a keyboard of digits and a decimal point, with the accessibility label "<name> paid", the name written as in LEDGER-48.3 and a former member's being the name stored for them; when a member has just become a payer, their field is empty; the field has an amount filled in only when its text, after LEDGER-19.1's conversion, is a valid amount in the form's currency, within the limit of LEDGER-4.1 as well, or is written in a way that meets each rule of LEDGER-3.1 with only its value being 0, such as "0", "0.0" and "0.00" in USD; "00", "-0", ".0", "0.000" in USD and "0.00" in JPY do not count; when the field is empty, the form's amount is a valid amount, and no payer's field has text that is not an amount filled in, its placeholder is the amount this payer pays at that moment (LEDGER-250.1), turned into text by LEDGER-5.2, and at other times it has no placeholder. With fewer than two payers there are none of these fields: when a payer is removed, their field and its text go away together; when one payer is left, the text in their field is also discarded, and when there is another payer after that, the two fields are empty.

#### Scenario: one payer

- **WHEN** the name is "Taylor", Brisbane is selected on New Expense, and the only payer is Taylor
- **THEN** the form has no field whose accessibility label ends with " paid"

#### Scenario: two payers

- **WHEN** the name is "Taylor", Brisbane is selected on New Expense, the only payer is Taylor, the form's currency is USD, the amount is "100.01", and Casey is also selected in Who Paid?
- **THEN** between "Paid by, Taylor (You) and Casey" and "Split between" are, in order, "Taylor (You) paid" and "Casey paid", which are empty, with the placeholders "50.01" and "50.00"

#### Scenario: the order of the payers

- **WHEN** the name is "Taylor", Brisbane is selected on New Expense, and the payers are Casey, Blake and Taylor, in that order
- **THEN** the fields are, in order, "Casey paid", "Blake paid" and "Taylor (You) paid"

#### Scenario: no amount filled in yet

- **WHEN** the amount is empty, and the payers are Taylor and Casey
- **THEN** neither of the two fields has a placeholder

#### Scenario: removing and selecting again

- **WHEN** the name is "Taylor", Brisbane is selected on New Expense, the payers are Taylor, Casey and Blake, "60" is filled in "Casey paid", and in Who Paid? Casey is removed and then selected again
- **THEN** the fields are, in order, "Taylor (You) paid", "Blake paid" and "Casey paid", and "Casey paid" is empty

#### Scenario: one left

- **WHEN** the name is "Taylor", Brisbane is selected on New Expense, the payers are Taylor and Casey, "60" is filled in "Taylor (You) paid", Casey is removed in Who Paid?, and then Casey is selected again
- **THEN** when Casey is removed, the form has no field whose accessibility label ends with " paid"; after Casey is selected again, "Taylor (You) paid" and "Casey paid" are empty

#### Scenario: full-width digits and a comma

- **WHEN** the name is "Taylor", Brisbane is selected on New Expense, the form's currency is USD, the amount is "100.01", the payers are Taylor and Casey, and "６０,５" is filled in "Casey paid"
- **THEN** the placeholder of "Taylor (You) paid" is "39.51"

#### Scenario: ways of writing 0

- **WHEN** the name is "Taylor", Brisbane is selected on New Expense, the form's currency is USD, the amount is "100.01", the payers are Taylor and Casey, and "0", "0.0", "0.00" or "０" is filled in "Casey paid"
- **THEN** for each of them, the placeholder of "Taylor (You) paid" is "100.01"

#### Scenario: not an amount in another field

- **WHEN** the name is "Taylor", Brisbane is selected on New Expense, the form's currency is USD, the amount is "100.01", the payers are Taylor and Casey, and "12abc" is filled in "Casey paid"
- **THEN** "Taylor (You) paid" has no placeholder; after "Casey paid" is cleared, the placeholder is "50.01" again

### Requirement: LEDGER-250.1 How much each payer pays

The mobile app SHALL calculate the amount each payer on the form pays like this: with only one payer, it is the form's amount; with two or more, a payer whose field has an amount filled in (LEDGER-249.1) pays that amount, and the payers whose fields are empty split the form's amount minus the sum of the amounts filled in evenly by LEDGER-6.1, in the order of the payers, and when the sum filled in is not less than the form's amount, they each pay 0; when the form's amount changes, the amounts filled in do not change, and the empty ones are recalculated from the new amount. When one payer's field has text that is not an amount filled in, no payer's amount can be calculated.

#### Scenario: all empty

- **WHEN** the form's currency is USD, the amount is "100.01", the payers are Taylor, Casey and Blake, in that order, and the fields are all empty
- **THEN** the placeholders are, in order, "33.34", "33.34" and "33.33"

#### Scenario: one filled in

- **WHEN** the name is "Taylor", the form's currency is USD, the amount is "100.01", the payers are Taylor, Casey and Blake, in that order, and "60" is filled in "Casey paid"
- **THEN** the placeholders of "Taylor (You) paid" and "Blake paid" are "20.01" and "20.00"

#### Scenario: the form's amount changed

- **WHEN** the name is "Taylor", the form's currency is USD, the amount is "100.01", the payers are Taylor, Casey and Blake, in that order, and after "60" is filled in "Casey paid", the amount is changed to "90"
- **THEN** "Casey paid" is still "60", and the placeholders of "Taylor (You) paid" and "Blake paid" are each "15.00"

#### Scenario: filled up

- **WHEN** the name is "Taylor", the form's currency is USD, the amount is "100.01", the payers are Taylor, Casey and Blake, in that order, and "100.01" is filled in "Casey paid"
- **THEN** the placeholders of "Taylor (You) paid" and "Blake paid" are each "0.00"

#### Scenario: more filled in than the amount

- **WHEN** the name is "Taylor", the form's currency is USD, the amount is "100.01", the payers are Taylor, Casey and Blake, in that order, and "120" is filled in "Casey paid"
- **THEN** the placeholders of "Taylor (You) paid" and "Blake paid" are each "0.00"

#### Scenario: a currency that does not divide evenly

- **WHEN** the form's currency is JPY, the amount is "1000", the payers are Casey, Taylor and Blake, in that order, and the fields are all empty
- **THEN** the placeholders are, in order, "334", "333" and "333"

### Requirement: LEDGER-251.2 Cannot be saved when the amounts the payers paid do not add up to the form's amount

IF the form has two or more payers, the form's amount is a valid amount, each payer's field is empty or has an amount filled in (LEDGER-249.1), and the amounts they pay (LEDGER-250.1) do not add up to the form's amount, THEN the mobile app SHALL show a sentence below the last payer's amount field and above "Split between", which is "The amounts paid are <difference> short." in the secondary text color when they add up to less, and "The amounts paid are <difference> over." in the error red when they add up to more, with the difference in the form's currency and the phone region's currency format (LEDGER-40.2), and disable Add or Save (SHELL-49.1); when they add up to the form's amount, there is no such sentence. Before the user starts filling in, there is no such sentence to begin with, as in LEDGER-285.3: when each payer's field is empty, the people whose fields are empty split the form's amount evenly (LEDGER-250.1), which adds up to the form's amount. IF one payer's field has text that is not an amount filled in, THEN the mobile app SHALL disable Add or Save and not show this sentence.

#### Scenario: adding up to less

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the title is "Dinner", Brisbane is selected with Blake sharing, the payers are Taylor and Casey, "40" is filled in "Taylor (You) paid", and "55" in "Casey paid"
- **THEN** below "Casey paid" is "The amounts paid are $5.01 short." in the secondary text color, and Add is disabled

#### Scenario: after making up the difference

- **WHEN** the form's currency is USD, the amount is "100.01", the title is "Dinner", Brisbane is selected with Blake sharing, the payers are Taylor and Casey, "40" is filled in "Taylor (You) paid" and "55" in "Casey paid", and then "Casey paid" is changed to "60.01"
- **THEN** there is no sentence starting with "The amounts paid are", and Add can be tapped

#### Scenario: adding up to more

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the title is "Dinner", Brisbane is selected with Blake sharing, the payers are Taylor and Casey, "120" is filled in "Taylor (You) paid", and "Casey paid" is empty
- **THEN** it is "The amounts paid are $19.99 over." in the error red, and Add is disabled

#### Scenario: someone's field still empty

- **WHEN** the form's currency is USD, the amount is "100.01", the title is "Dinner", Brisbane is selected with Blake sharing, the payers are Taylor and Casey, "40" is filled in "Taylor (You) paid", and "Casey paid" is empty
- **THEN** there is no sentence starting with "The amounts paid are", Add can be tapped, and the placeholder of "Casey paid" is "60.01"

#### Scenario: 0 filled in everywhere

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the title is "Dinner", Brisbane is selected with Blake sharing, the payers are Taylor and Casey, and "0" is filled in the two fields
- **THEN** it is "The amounts paid are $100.01 short." in the secondary text color, and Add is disabled

#### Scenario: not adding up after the form's amount changes

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, "40.01" is filled in "Taylor (You) paid" and "60" in "Casey paid", and then the amount is changed to "110"
- **THEN** the two fields are still "40.01" and "60", it is "The amounts paid are $9.99 short." in the secondary text color, and Add is disabled

#### Scenario: not an amount in a field

- **WHEN** the form's currency is USD, "40" is filled in "Taylor (You) paid", and "12abc", "10.999", "-1", "00", "-0", ".0", "0.000", or "10000000000.00", one cent over the limit, is filled in "Casey paid"
- **THEN** for each of them there is no sentence starting with "The amounts paid are", and Add is disabled

#### Scenario: the form's amount not filled in yet

- **WHEN** "40" is filled in "Taylor (You) paid" and "55" in "Casey paid", and then the amount is cleared, or changed to "0" or "12abc"
- **THEN** for each of them there is no sentence starting with "The amounts paid are", and Add is disabled

#### Scenario: Edit Expense

- **WHEN** on the Edit Expense of Dinner, 10001 USD, whose payments are Taylor's 4001 and Casey's 6000, in that order, "Casey paid" is changed to "50"
- **THEN** it is "The amounts paid are $10.00 short.", and Save is disabled

#### Scenario: yen

- **WHEN** the form's currency is JPY, the amount is "1000", "400" is filled in "Taylor (You) paid", and "500" in "Casey paid"
- **THEN** it is "The amounts paid are ¥100 short."

#### Scenario: yen takes no decimal 0

- **WHEN** the form's currency is JPY, the amount is "1000", "400" is filled in "Taylor (You) paid", and "0.00" in "Casey paid"
- **THEN** there is no sentence starting with "The amounts paid are", and Add is disabled

#### Scenario: the expense's currency differs from the phone region's

- **WHEN** the phone region's currency is USD, and on the Edit Expense of Dinner, 1000 JPY, whose payments are Taylor's 400 and Casey's 600, in that order, "Casey paid" is changed to "500"
- **THEN** it is "The amounts paid are ¥100 short."

### Requirement: LEDGER-282.3 Choosing the split

WHEN the user taps "Split", the mobile app SHALL open the Split list, listing "Equally", "By percentage", "By amount" and "By item", in that order, with the form's split marked as selected, and none of them marked when the form has no split (LEDGER-55.5); tapping an option selects it and goes back to the form, and closing the list goes back to the form, with the split unchanged. Changing the split does not touch the payers, their amount fields (LEDGER-249.1) or the people sharing, nor the text in each percentage field (LEDGER-283.2), the text in each share amount field (LEDGER-291.1), the items and whom each item is for (LEDGER-300.1, LEDGER-301.1), the Left over split (LEDGER-293.2), who shares the Left over (LEDGER-294.1), or the text in each Left over percentage field (LEDGER-295.1): each split keeps the numbers typed in its own fields. The Left over settings belong to no particular split: these three are one set that By amount and By item share, and when they are changed under one split, they are changed when switching to the other as well (LEDGER-293.2).

#### Scenario: listing the splits

- **WHEN** on New Expense, after Brisbane is selected, "Split, Equally" is tapped
- **THEN** there are, in order, "Equally", "By percentage", "By amount" and "By item", and only Equally is marked as selected

#### Scenario: selecting By percentage

- **WHEN** "By percentage" is tapped, and then "Split, By percentage" is tapped
- **THEN** after it is selected, it goes back to the form, and it is "Split, By percentage"; when the list is opened again, only By percentage is marked as selected

#### Scenario: closing the list

- **WHEN** while the split is By percentage, the Split list is opened and closed without selecting
- **THEN** it is still "Split, By percentage"

#### Scenario: numbers typed are still there when switching back

- **WHEN** the payers are Taylor and Casey, the people sharing are Taylor and Casey, the split is By percentage, "70" is filled in "Taylor (You) percentage" and "30" in "Casey percentage", Equally is selected, and then By percentage is selected again
- **THEN** when Equally is selected, these two fields are not there; when By percentage is selected again, the two fields are still "70" and "30", and it is still "Paid by, Taylor (You) and Casey" and "Split between, 2 people"

#### Scenario: numbers typed under By amount are still there too

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the people sharing are Taylor, Casey and Blake, the split is By amount, "20" is filled in "Taylor (You) amount", the Left over split is set to By percentage, "50", "30" and "20" are filled in the three Left over percentage fields, By percentage is selected, "100" is filled in "Taylor (You) percentage", and then By amount is selected again
- **THEN** when By percentage is selected, there is no field whose accessibility label ends with " amount" and no Left over row, and the three percentage fields are empty before they are filled in; when By amount is selected again, "Taylor (You) amount" is still "20", it is "Left over $80.01, By percentage", and the three Left over percentage fields are still "50", "30" and "20"; when By percentage is selected again, "Taylor (You) percentage" is still "100"

#### Scenario: By item's items are still there too

- **WHEN** the name is "Taylor", the amount is "100.01", the people sharing are Taylor, Casey and Blake, the split is By item, an item is added with the name "Wine" and the amount "30" filled in, Blake is removed in its Who Shares It?, By amount is selected, and then By item is selected again
- **THEN** when By amount is selected, there are no item fields and no "Add Item", and the three share amount fields are empty; when By item is selected again, "Item 1 name" is still "Wine", "Item 1 amount" is still "30", and it is still "For, Taylor (You) and Casey"

#### Scenario: By amount and By item share the Left over settings

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the people sharing are Taylor, Casey and Blake, the split is By item, an item is added with the name "Wine" and the amount "30" filled in, Blake is removed in its Who Shares It?, the Left over split is set to In proportion, and then By amount is selected
- **THEN** under By item it is "Left over $70.01, In proportion", and under By amount "Left over $100.01, In proportion"

#### Scenario: the people sharing the Left over and the percentages are shared too

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the people sharing are Taylor, Casey and Blake, the split is By item, an item with the amount "30" is added, Taylor is removed in Shared Between, and By amount is selected; then the Left over split is set to By percentage, "50", "30" and "20" are filled in the three Left over percentage fields, and By item is selected
- **THEN** when By amount is selected, it is "Left over $100.01, Shared equally" and "Between, 2 people", and Casey and Blake are marked as selected in Shared Between; when By item is selected, it is "Left over $70.01, By percentage", and the three Left over percentage fields are "50", "30" and "20"

#### Scenario: a form with no split

- **WHEN** on the Edit Expense of Dinner, 10001 USD, with no split stored and shares of Taylor 7001 and Casey 3000, in that order, "Split, not selected" is tapped, the list is closed without selecting, and then it is opened again and "Equally" is selected
- **THEN** none of the four options in the list is marked as selected; after it is closed, it is still "Split, not selected"; after the selection, it is "Split, Equally", the shares are, in order, "$50.01" and "$50.00", and Save can be tapped

### Requirement: LEDGER-283.2 One percentage field for each person sharing under By percentage

WHILE the form's split is By percentage, the mobile app SHALL put below "Split", in the order of the people sharing, one text field for each person sharing that uses a keyboard of digits, with the accessibility label "<name> percentage", the name written as in LEDGER-48.3 and a former member's being the name stored for them, with "%" shown beside the field and the placeholder "0" when it is empty; the field has a percentage filled in only when its text, after full-width digits are turned into half-width ones, is "0" or a number of at most three digits that does not start with "0", and the percentage is this number; an empty field's percentage is 0. When a member has just become a person sharing, their field is empty: when a person sharing is removed, the text in their field is discarded, and when they are selected again their field comes last and is empty, and while the split is not By percentage, removing them and selecting them again does the same. While the split is not By percentage, the form has none of these fields, and the text in the fields of those still sharing is kept (LEDGER-282.3).

#### Scenario: Equally and By amount

- **WHEN** on New Expense, Brisbane is selected and the split is Equally; then the split is set to By amount
- **THEN** neither of the two forms has a field whose accessibility label ends with " percentage"

#### Scenario: By percentage selected

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and after Brisbane is selected, the split is set to By percentage
- **THEN** below "Split, By percentage" are, in order, "Taylor (You) percentage", "Casey percentage" and "Blake percentage", which are empty, each with the placeholder "0", and each field has "%" beside it

#### Scenario: only the people sharing are listed

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and after Brisbane is selected and the split is set to By percentage, while the payer is Taylor, Taylor is removed in Split Between
- **THEN** the fields are only "Casey percentage" and "Blake percentage"

#### Scenario: removing and selecting again

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and after Brisbane is selected and the split is set to By percentage, "50", "30" and "20" are filled in the three fields, in that order, and in Split Between Taylor is removed and then selected again
- **THEN** the fields are, in order, "Casey percentage", "Blake percentage" and "Taylor (You) percentage", which are "30", "20" and empty

#### Scenario: removing and selecting again under Equally

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and after Brisbane is selected and the split is set to By percentage, "50", "30" and "20" are filled in the three fields, in that order, the split is set to Equally, in Split Between Casey is removed and then selected again, and then the split is set to By percentage
- **THEN** the fields are, in order, "Taylor (You) percentage", "Blake percentage" and "Casey percentage", which are "50", "20" and empty

#### Scenario: full-width digits

- **WHEN** the people sharing are Taylor and Casey, "７０" is filled in "Taylor (You) percentage" and "30" in "Casey percentage"
- **THEN** the percentages are 70 and 30, and there is no sentence starting with "The percentages add up to"

#### Scenario: ways of writing 0

- **WHEN** the people sharing are Taylor and Casey, "100" is filled in "Taylor (You) percentage", and "0" is filled in "Casey percentage" or it is left empty
- **THEN** in the two cases the percentages are 100 and 0, and there is no sentence starting with "The percentages add up to"

### Requirement: LEDGER-284.5 Each person sharing's share

The mobile app SHALL calculate each person sharing's share on the form like this: when the split is Equally, the form's amount is split evenly by LEDGER-6.1, in the order of the people sharing; when the split is By percentage, the form's amount is split by each one's percentage (LEDGER-283.2) by LEDGER-280.1, in the order of the people sharing; when the split is By amount, it is their share amount (LEDGER-291.1) plus what they get of the Left over. The Left over is the form's amount minus the sum of the assigned amounts, the assigned amounts being each person's share amount under By amount and each item's amount under By item (LEDGER-300.1). When By amount's Left over is greater than 0, it is split by the Left over split (LEDGER-293.2): Shared equally splits it evenly by LEDGER-6.1, in the order of the people sharing, among the people sharing the Left over (LEDGER-294.1), and those not sharing it get 0; By percentage splits it by each one's Left over percentage (LEDGER-295.1) by LEDGER-280.1, in the order of the people sharing; In proportion splits it by LEDGER-289.1, in the order of the people sharing, with each one's share amount as their weight, and when everyone's weight is 0, it splits it evenly by LEDGER-6.1, in the order of the people sharing, among every person sharing; when it is 0, what each one gets of the Left over is 0. When the split is By item, the odd units are worked out only once for the items and the Left over together: the form's amount is split among the people sharing in these parts by LEDGER-306.1, in the order of the people sharing. Each item is one part, whose amount is the item's amount, with a weight of 1 for each person it is for (LEDGER-301.1); those it is not for get 0 from it, and from an item whose amount is 0, everyone gets 0. When the Left over is greater than 0, if the Left over split is Shared equally, there is one more part, whose amount is the Left over, with a weight of 1 for each person sharing the Left over; if it is By percentage, there is one more part, whose amount is the Left over, with each one's Left over percentage as the weight; if it is In proportion, there is no such part, and the whole amount is split in the proportions of the exact shares each one gets from the items (the case in LEDGER-306.1 where the parts' amounts add up to less than the amount to split), so the Left over is split in these proportions too; when the items' amounts are all 0 and the Left over split is In proportion, the amount is split evenly by LEDGER-6.1, in the order of the people sharing, among every person sharing. When every item is for everyone and the Left over is also split evenly among everyone, By item's shares are the same as Equally's. The shares add up to the form's amount. When the form's amount changes, the text in the percentage fields, the share amount fields, the items and the Left over percentage fields does not change, and the shares are recalculated from the new amount. When the form has no split (LEDGER-55.5), each one's share is this expense's stored share when the form was opened. When the shares worked out as above from the split and numbers Edit Expense brings in (LEDGER-55.5) differ from the shares this expense stores, that is, when the split a shared ledger received cannot give the shares received with it (sync's SYNC-391.2), then for as long as the value of the form's amount, the people sharing and their order, the split, and the numbers saving would store along with the split (LEDGER-287.4) are all the same as those brought in when the form was opened, each one's share is this expense's stored share when the form was opened, and it is what RESULT (LEDGER-286.3) shows and what saving stores (LEDGER-56.8); when one of them differs, the shares are calculated from the form as above, and when they are all changed back to the values brought in, they are the stored shares again. The numbers stored along with the split are the ones LEDGER-59.5 compares, except that the items' names are not looked at: when the split is By percentage, each one's percentage; when the split is By amount, each one's share amount, and under By item, the number of items saving would store and each one's amount and whom it is for; under these two splits, also the Left over settings saving would store, that is, the Left over split, and who shares the Left over when it is Shared equally, or each one's Left over percentage when it is By percentage. Nothing that saving does not store counts: the text and items kept in the fields of the splits not selected, items added with no name and an amount of 0, the Left over settings kept while the Left over row is not shown, and the people and percentages kept for the Left over splits not selected. So when such an expense is opened and only the title, the payers or the items' names are changed before saving, its shares do not change: the shares received are recalculated only when the user changes the amount, the people sharing or the split's numbers (ADR-0058). There is only one exception for changing a name: clearing the name of an item whose amount is 0, or naming an item that has no name and an amount of 0, makes saving store one fewer item, or one extra item, so the number of items stored differs from the number brought in, and the shares are calculated from the form as above. The shares cannot be calculated when the form's amount is not a valid amount, when there are no people sharing, or when the split is By percentage and the percentages do not add up to 100 or a percentage field has text that is not a percentage filled in; nor can they when the split is By amount and a share amount field has text that is not an amount filled in or the share amounts add up to more than the form's amount (LEDGER-292.1), when the split is By item and an item's amount field has text that is not an amount filled in or the items' amounts add up to more than the form's amount (LEDGER-302.1), or when, under these two splits, the Left over is greater than 0, its split is By percentage, and the Left over percentages do not add up to 100 or a Left over percentage field has text that is not a percentage filled in (LEDGER-296.2).

#### Scenario: the split received cannot give the shares received

- **WHEN** Brisbane is a shared ledger, Lunch is 30.00 USD, paid by Casey, with the stored shares Taylor 1000 and Casey 2000, in that order, and its money unit carries the split By percentage, Taylor 50, Casey 50; Lunch's Edit Expense is opened
- **THEN** it is "Split, By percentage", the fields are "50" and "50", and the shares in RESULT are, in order, "$10.00" and "$20.00"; when only the title is changed to "Brunch" and Save is tapped, the stored shares are still 1000 and 2000, in order, and the event written carries only the title

#### Scenario: settings kept while the Left over row is not shown

- **WHEN** Brisbane is a shared ledger, Lunch is 30.00 USD, paid by Casey, its money unit carries By amount, Taylor 20.00, Casey 10.00, Left over Shared equally, and the stored shares are Taylor 1000 and Casey 2000, in that order; on its Edit Expense, the amount is changed to "40", the Left over split is set to In proportion, and then the amount is changed back to "30.00"
- **THEN** there is no Left over row, and the shares in RESULT are, in order, "$10.00" and "$20.00"; when only the title is changed to "Brunch" and Save is tapped, the stored shares are still 1000 and 2000, in order

#### Scenario: recalculated only when the percentages change

- **WHEN** Brisbane is a shared ledger, Lunch is 30.00 USD, paid by Casey, with the stored shares Taylor 1000 and Casey 2000, in that order, and its money unit carries the split By percentage, Taylor 50, Casey 50; on Lunch's Edit Expense, the percentages are changed to "60" and "40"; then changed back to "50" and "50"
- **THEN** the shares are first, in order, "$18.00" and "$12.00"; after the change back, they are "$10.00" and "$20.00" again

#### Scenario: changing the amount calculates from the form

- **WHEN** Brisbane is a shared ledger, Lunch is 30.00 USD, paid by Casey, with the stored shares Taylor 1000 and Casey 2000, in that order, and its money unit carries the split By percentage, Taylor 50, Casey 50; on Lunch's Edit Expense, only the amount is changed to "40", and Save is tapped
- **THEN** the shares in RESULT are, in order, "$20.00" and "$20.00", and the shares stored are 2000 and 2000, in order

#### Scenario: changes saving does not store do not recalculate

- **WHEN** Brisbane is a shared ledger, Lunch is 30.00 USD, paid by Casey, with the stored shares Taylor 1000 and Casey 2000, in that order, and its money unit carries the split By percentage, Taylor 50, Casey 50; on Lunch's Edit Expense, the split is set to By amount, "10" is filled in Taylor's field, and By percentage is selected again; then the split is set to By item, "Add Item" is tapped, and By percentage is selected again
- **THEN** after each step the shares are, in order, "$10.00" and "$20.00"; when only the title is changed to "Brunch" and Save is tapped, the stored shares are still 1000 and 2000, in order

#### Scenario: an empty item added

- **WHEN** Brisbane is a shared ledger, Lunch is 30.00 USD, paid by Casey, its money unit carries By item, with only one item, "Pizza", 30.00, for everyone, and the stored shares are Taylor 1000 and Casey 2000, in that order; Lunch's Edit Expense is opened, "Add Item" is tapped, and the new item is left empty
- **THEN** the shares in RESULT are, in order, "$10.00" and "$20.00", and Save is disabled; after "Wine" is filled in the new item's name field, saving would store this item, and the shares are, in order, "$15.00" and "$15.00"

#### Scenario: a Left over split changed and changed back

- **WHEN** Brisbane is a shared ledger, Lunch is 30.00 USD, paid by Casey, its money unit carries By amount, 10.00 for Taylor, the rest split evenly among everyone, and the stored shares are Taylor 1000 and Casey 2000, in that order; Lunch's Edit Expense is opened, the Left over split is set to By percentage with "50" and "50" filled in, and then Shared equally is selected again
- **THEN** once By percentage is selected and filled in, the shares are, in order, "$20.00" and "$10.00"; after Shared equally is selected again, they are "$10.00" and "$20.00" again

#### Scenario: Equally

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the name is "Taylor", the amount is "100.01", Brisbane is selected, the order of the people sharing is Taylor, Casey, Blake, and the split is Equally
- **THEN** the shares of the three in RESULT (LEDGER-286.3) are, in order, "$33.34", "$33.34" and "$33.33"

#### Scenario: By percentage

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the people sharing are Taylor and Casey, in that order, the split is By percentage, and "70" and "30" are filled in
- **THEN** the shares are, in order, "$70.01" and "$30.00"

#### Scenario: the extra goes to the largest remainder

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "1.11", the people sharing are Taylor and Casey, in that order, the split is By percentage, and "55" and "45" are filled in
- **THEN** the shares are, in order, "$0.61" and "$0.50": the one extra cent goes to Casey, who is neither the first nor the one with the largest percentage

#### Scenario: the form's amount changed

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the people sharing are Taylor and Casey, in that order, the split is By percentage, and after "70" and "30" are filled in, the amount is changed to "90"
- **THEN** the two fields are still "70" and "30", and the shares are, in order, "$63.00" and "$27.00"

#### Scenario: an empty field is 0

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the people sharing are Taylor and Casey, in that order, the split is By percentage, "100" is filled in "Taylor (You) percentage", and "Casey percentage" is empty
- **THEN** the shares are, in order, "$100.01" and "$0.00"

#### Scenario: yen

- **WHEN** the form's currency is JPY, the amount is "1000", the order of the people sharing is Taylor, Casey, Blake, the split is By percentage, and "33", "33" and "34" are filled in
- **THEN** the shares are, in order, "¥330", "¥330" and "¥340"

#### Scenario: By amount, the Left over split evenly

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the order of the people sharing is Taylor, Casey, Blake, the split is By amount, and "20.01" is filled in "Taylor (You) amount"
- **THEN** it is "Left over $80.00, Shared equally", and the shares are, in order, "$46.68", "$26.67" and "$26.66": 80.00 split evenly is 26.67, 26.67 and 26.66

#### Scenario: By amount, the odd units by the order of the people sharing

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", Blake, Taylor and Casey are selected in Split Between, in that order, the split is By amount, and "20.01" is filled in "Taylor (You) amount"
- **THEN** it is "Left over $80.00, Shared equally", and the shares are, in order, Blake "$26.67", Taylor "$46.68", Casey "$26.66": the odd units go to the people earlier in the order of the people sharing, not in Members' order

#### Scenario: By amount, in proportion with equal remainders

- **WHEN** the phone region's currency is JPY, the amount is "201", Casey and Taylor are selected in Split Between, in that order, the split is By amount, "100" is filled in the two share amount fields, and the Left over split is set to In proportion
- **THEN** it is "Left over ¥1, In proportion", and the shares are, in order, Casey "¥101", Taylor "¥100"

#### Scenario: By amount, nothing filled in

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the order of the people sharing is Taylor, Casey, Blake, the split is By amount, and the three share amount fields are all empty
- **THEN** the shares are, in order, "$33.34", "$33.34" and "$33.33", the same as Equally

#### Scenario: By amount, the Left over shared by only some

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the order of the people sharing is Taylor, Casey, Blake, the split is By amount, "20" is filled in "Taylor (You) amount", and Taylor is removed in Shared Between
- **THEN** the shares are, in order, "$20.00", "$40.01" and "$40.00"

#### Scenario: By amount, the Left over by percentage

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the people sharing are Taylor and Casey, in that order, the split is By amount, "98.90" is filled in "Taylor (You) amount", the Left over split is set to By percentage, and "55" and "45" are filled in
- **THEN** the shares are, in order, "$99.51" and "$0.50": the remaining 1.11 is split into 0.61 and 0.50 (LEDGER-280.1)

#### Scenario: By amount, the Left over in proportion

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the order of the people sharing is Taylor, Casey, Blake, the split is By amount, "20" is filled in "Taylor (You) amount" and "10" in "Casey amount", and the Left over split is set to In proportion
- **THEN** the shares are, in order, "$66.67", "$33.34" and "$0.00": the remaining 70.01 split 2000 to 1000 to 0 is 46.67, 23.34 and 0, and the one extra cent goes to Casey, whose remainder is larger

#### Scenario: By amount, in proportion with nothing filled in

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the order of the people sharing is Taylor, Casey, Blake, the split is By amount, and after "20" is filled in "Taylor (You) amount" and "10" in "Casey amount" and the Left over split is set to In proportion, the two fields are cleared
- **THEN** it is "Left over $100.01, In proportion", and the shares are, in order, "$33.34", "$33.34" and "$33.33": there are no amounts yet, so it is split evenly for now

#### Scenario: By amount, 0 filled in is the same as empty

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the order of the people sharing is Taylor, Casey, Blake, the split is By amount, the Left over split is In proportion, and "20" is filled in "Taylor (You) amount", "10" in "Casey amount" and "0" in "Blake amount"
- **THEN** the shares are still, in order, "$66.67", "$33.34" and "$0.00"

#### Scenario: By amount, filled up

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the people sharing are Taylor and Casey, in that order, the split is By amount, and "70.01" and "30" are filled in
- **THEN** there is no Left over row, and the shares are, in order, "$70.01" and "$30.00"

#### Scenario: By amount, the form's amount changed

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the order of the people sharing is Taylor, Casey, Blake, the split is By amount, and after "20" and "10" are filled in and the Left over split is In proportion, the amount is changed to "90"
- **THEN** the two fields are still "20" and "10", it is "Left over $60.00, In proportion", and the shares are, in order, "$60.00", "$30.00" and "$0.00"

#### Scenario: By amount, yen

- **WHEN** the form's currency is JPY, the amount is "1000", the order of the people sharing is Taylor, Casey, Blake, the split is By amount, "200" is filled in "Taylor (You) amount" and "100" in "Casey amount", and the Left over split is set to In proportion
- **THEN** it is "Left over ¥700, In proportion", and the shares are, in order, "¥667", "¥333" and "¥0"

#### Scenario: By item, an item split evenly among the people it is for

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the order of the people sharing is Taylor, Casey, Blake, the split is By item, an item's amount is "30.01", and Blake is removed in its Who Shares It?
- **THEN** it is "Left over $70.00, Shared equally", and the shares are, in order, "$38.34", "$38.34" and "$23.33": Taylor and Casey each get 15.005 from the item and 23.333… from the Left over, and Blake gets only 23.333… from the Left over; the odd units are worked out together, and the two extra cents go to Taylor and Casey, whose fractional parts are larger

#### Scenario: By item, an item's odd units by the order of the people sharing

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", Blake, Taylor and Casey are selected in Split Between, in that order, the split is By item, an item's amount is "100.01", and Casey is removed in its Who Shares It?
- **THEN** there is no Left over row, and the shares are, in order, Blake "$50.01", Taylor "$50.00", Casey "$0.00": the odd units go to Blake, earlier in the order of the people sharing, not to Taylor, earlier in Members' order

#### Scenario: By item, the odd units ignore the order of taps in the list

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", Blake, Taylor and Casey are selected in Split Between, in that order, the split is By item, an item's amount is "100.01", and in its Who Shares It?, Casey is removed, then Blake is also removed, and then Blake is selected again
- **THEN** it is "For, Blake and Taylor (You)", and the shares are still Blake "$50.01", Taylor "$50.00", Casey "$0.00"

#### Scenario: By item, the odd units are not worked out for each item

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "0.03", the people sharing are Taylor and Casey, in that order, the split is By item, and three items have the amount "0.01" each, each for everyone
- **THEN** the shares are, in order, "$0.02" and "$0.01", the same as Equally: the two each get 0.015 from the three items, and the one extra cent goes to Taylor, earlier in the order of the people sharing

#### Scenario: By item, the Left over in proportion

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the order of the people sharing is Taylor, Casey, Blake, the split is By item, with two items: "Wine", whose amount is "20", for Taylor and Casey, and "Steak", whose amount is "15", only for Taylor, and the Left over split is set to In proportion
- **THEN** it is "Left over $65.01, In proportion", and the shares are, in order, "$71.44", "$28.57" and "$0.00": Taylor gets 25.00 from the items and Casey 10.00, and 100.01 split 25 to 10 to 0 is 71.435…, 28.574… and 0; the weights are the items' amounts, not the number of items

#### Scenario: By item, in proportion with equal remainders

- **WHEN** the phone region's currency is JPY, the amount is "201", Casey and Taylor are selected in Split Between, in that order, the split is By item, the first item's amount is "100", only for Taylor, the second's is "100", only for Casey, and the Left over split is set to In proportion
- **THEN** it is "Left over ¥1, In proportion", and the shares are, in order, Casey "¥101", Taylor "¥100": by the order of the people sharing, not the items' order

#### Scenario: By item, in proportion with no items or every amount 0

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the order of the people sharing is Taylor, Casey, Blake, the split is By item, there are no items, and the Left over split is In proportion; then an item is added with the name "Bread", an empty amount, and only for Casey
- **THEN** in the two cases it is "Left over $100.01, In proportion", and the shares are, in order, "$33.34", "$33.34" and "$33.33": there are no amounts yet, so it is split evenly for now

#### Scenario: By item, in proportion with no items ignores the people sharing the Left over

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the order of the people sharing is Taylor, Casey, Blake, the split is By item, there are no items, Taylor is removed in Shared Between, and then the Left over split is set to In proportion
- **THEN** the shares are, in order, "$33.34", "$33.34" and "$33.33": split evenly among every person sharing, not among Casey and Blake, who are kept in Shared Between

#### Scenario: By item, the Left over shared by only some

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the order of the people sharing is Taylor, Casey, Blake, the split is By item, an item's amount is "20", only for Taylor, and Taylor is removed in Shared Between
- **THEN** the shares are, in order, "$20.00", "$40.01" and "$40.00"

#### Scenario: By item, the Left over by percentage

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the people sharing are Taylor and Casey, in that order, the split is By item, an item's amount is "98.90", only for Taylor, the Left over split is set to By percentage, and "55" and "45" are filled in
- **THEN** the shares are, in order, "$99.51" and "$0.50": the remaining 1.11 is split into 0.61 and 0.50 (LEDGER-280.1)

#### Scenario: By item, the items take exactly the whole amount

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the order of the people sharing is Taylor, Casey, Blake, the split is By item, with two items: the amount "70.01", for everyone, and the amount "30", only for Casey
- **THEN** there is no Left over row, and the shares are, in order, "$23.34", "$53.34" and "$23.33"

#### Scenario: By item, the form's amount changed

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the order of the people sharing is Taylor, Casey, Blake, the split is By item, and after "Wine" 20 is for Taylor and Casey, "Steak" 15 only for Taylor, and the Left over split is In proportion, the amount is changed to "90"
- **THEN** the two items are still "Wine", "20", for Taylor and Casey, and "Steak", "15", only for Taylor, it is "Left over $55.00, In proportion", and the shares are, in order, "$64.29", "$25.71" and "$0.00"

#### Scenario: By item, yen

- **WHEN** the form's currency is JPY, the amount is "1000", the order of the people sharing is Taylor, Casey, Blake, the split is By item, and an item's amount is "301", for Taylor and Casey
- **THEN** it is "Left over ¥699, Shared equally", and the shares are, in order, "¥384", "¥383" and "¥233"

#### Scenario: an expense with no split

- **WHEN** the shared ledger's Dinner, 10001 USD, has had another phone's event applied that changed its shares to Taylor's 7001 and Casey's 3000, in that order, this phone has no split stored for it, and its Edit Expense is opened
- **THEN** it is "Split, not selected", and the shares are, in order, "$70.01" and "$30.00"; when the amount is changed to "90", it is "Split, Equally", "$45.00" and "$45.00", and when it is changed back to "100.01", it is "Split, not selected", "$70.01" and "$30.00" again

#### Scenario: removing and selecting again with no split

- **WHEN** the shared ledger's Dinner, 10001 USD, has had another phone's event applied that changed its shares to Taylor's 7001 and Casey's 3000, in that order, and this phone has no split stored for it; on Dinner's Edit Expense, Taylor is removed in Split Between and then selected again
- **THEN** it is still "Split, not selected", RESULT has, in order, Casey's "$30.00" and Taylor's "$70.01", and Save is disabled

#### Scenario: with no split, By percentage selected and then Equally

- **WHEN** the shared ledger's Dinner, 10001 USD, has had another phone's event applied that changed its shares to Taylor's 7001 and Casey's 3000, in that order, and this phone has no split stored for it; on Dinner's Edit Expense, the split is set to By percentage, "60" and "40" are filled in, and then the split is set to Equally
- **THEN** it is "Split, Equally", the shares are, in order, "$50.01" and "$50.00", and Save can be tapped

#### Scenario: with no split, By amount selected

- **WHEN** the shared ledger's Dinner, 10001 USD, has had another phone's event applied that changed its shares to Taylor's 7001 and Casey's 3000, in that order, and this phone has no split stored for it; on Dinner's Edit Expense, the split is set to By amount
- **THEN** the two share amount fields are empty, it is "Left over $100.01, Shared equally", the shares are, in order, "$50.01" and "$50.00", and Save can be tapped

#### Scenario: with no split, By item selected

- **WHEN** the shared ledger's Dinner, 10001 USD, has had another phone's event applied that changed its shares to Taylor's 7001 and Casey's 3000, in that order, and this phone has no split stored for it; on Dinner's Edit Expense, the split is set to By item
- **THEN** there are no items, it is "Left over $100.01, Shared equally", the shares are, in order, "$50.01" and "$50.00", and Save can be tapped

### Requirement: LEDGER-285.3 Cannot be saved when the percentages do not add up to 100

IF the form's split is By percentage, there are people sharing, each percentage field is empty or has a percentage filled in (LEDGER-283.2), and the percentages do not add up to 100, THEN the mobile app SHALL disable Add or Save (SHELL-49.1) and show "The percentages add up to <sum>%, not 100%." below the last percentage field: this sentence is in the secondary text color when they add up to below 100, and in the error red when they add up to above 100. Before the user starts filling in, there is no such sentence, and Add or Save is disabled all the same: the user has not started filling in while each percentage field is empty and the user has not changed the text of any percentage field since the form was opened, or since LEDGER-50.5 last discarded the text of the percentage fields (when the group was changed, or "Split with others" was turned off); the percentages Edit Expense brings in leave the fields not all empty, so filling in has started. Once filling in has started, it has still started even when each field is cleared again, the fields whose text was changed are removed along with their people sharing (LEDGER-283.2), or the fields Edit Expense brought percentages into are all removed along with their people sharing, leaving only the empty fields of people sharing selected later, and a sentence such as "The percentages add up to 0%, not 100%." is shown as above. When they add up to 100, there is no such sentence, whether or not the form's amount is filled in. IF the form's split is By percentage, and a percentage field has text that is not a percentage filled in, THEN the mobile app SHALL disable Add or Save and not show this sentence. While the split is not By percentage, whatever text is kept in the percentage fields, it does not by itself show this sentence or disable Add or Save; for the Left over percentage fields' own sentence under By amount, see LEDGER-296.2.

#### Scenario: By percentage just selected

- **WHEN** the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, and the split is set to By percentage
- **THEN** there is no sentence starting with "The percentages add up to", and Add is disabled

#### Scenario: filling in started

- **WHEN** the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By percentage, and "70" is filled in "Taylor (You) percentage"
- **THEN** below "Casey percentage" is "The percentages add up to 70%, not 100%." in the secondary text color, and Add is disabled

#### Scenario: filled in and then cleared

- **WHEN** the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By percentage, "70" is filled in "Taylor (You) percentage", and then it is cleared
- **THEN** it is "The percentages add up to 0%, not 100%." in the secondary text color, and Add is disabled

#### Scenario: adding up to less

- **WHEN** the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By percentage, "70" is filled in "Taylor (You) percentage", and "20" in "Casey percentage"
- **THEN** it is "The percentages add up to 90%, not 100%." in the secondary text color, and Add is disabled

#### Scenario: after making up the difference

- **WHEN** the form's currency is USD, the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By percentage, "70" is filled in "Taylor (You) percentage" and "20" in "Casey percentage", and then "Casey percentage" is changed to "30"
- **THEN** there is no sentence starting with "The percentages add up to", and Add can be tapped

#### Scenario: adding up to more

- **WHEN** the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By percentage, "70" is filled in "Taylor (You) percentage" and "20" in "Casey percentage", and then "Casey percentage" is changed to "40"; or it is cleared and "Taylor (You) percentage" is changed to "150"
- **THEN** it is "The percentages add up to 110%, not 100%." and "The percentages add up to 150%, not 100%." respectively, each in the error red, and Add is disabled

#### Scenario: not a percentage in a field

- **WHEN** "70" is filled in "Taylor (You) percentage", and "7.5", "05", "00", "-1", "abc", "30%" or "1000" in "Casey percentage"
- **THEN** for each of them there is no sentence starting with "The percentages add up to", and Add is disabled

#### Scenario: the form's amount not filled in yet

- **WHEN** the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By percentage, the amount is empty, "70" is filled in "Taylor (You) percentage", and "20" in "Casey percentage"
- **THEN** it is still "The percentages add up to 90%, not 100%."

#### Scenario: removing a person sharing

- **WHEN** the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By percentage, and after "70" and "30" are filled in "Taylor (You) percentage" and "Casey percentage", Casey is removed in Split Between
- **THEN** below "Taylor (You) percentage" is "The percentages add up to 70%, not 100%." in the secondary text color, and Add is disabled

#### Scenario: one more person sharing before filling in starts

- **WHEN** the split has just been set to By percentage and nothing is filled in, and Blake is selected in Split Between
- **THEN** there is still no sentence starting with "The percentages add up to", and Add is disabled

#### Scenario: the person whose field was filled in is removed

- **WHEN** the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By percentage, "30" is filled in only "Casey percentage", and Casey is removed in Split Between
- **THEN** "Taylor (You) percentage" is empty, below it is "The percentages add up to 0%, not 100%." in the secondary text color, and Add is disabled

#### Scenario: after changing the group

- **WHEN** Tokyo has Taylor and Casey; after the split is set to By percentage on Brisbane and "100" is filled in "Taylor (You) percentage", Tokyo is selected instead, and then the split is set to By percentage
- **THEN** the two percentage fields are empty, there is no sentence starting with "The percentages add up to", and Add is disabled

#### Scenario: after turning the switch off and on again

- **WHEN** after the split is set to By percentage on Brisbane and "100" is filled in "Taylor (You) percentage", the switch is turned off and on again, Brisbane is selected, and then the split is set to By percentage
- **THEN** the percentage fields are empty, there is no sentence starting with "The percentages add up to", and Add is disabled

#### Scenario: no people sharing

- **WHEN** the split is By percentage, and every person is removed in Split Between
- **THEN** there are no percentage fields and no sentence starting with "The percentages add up to", and Add is disabled (LEDGER-53.1)

#### Scenario: switching to Equally or By amount

- **WHEN** the form's currency is USD, the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By percentage, and after "70" is filled in "Taylor (You) percentage" and "abc" in "Casey percentage", the split is set to Equally; or to By amount
- **THEN** in the two cases there is no sentence starting with "The percentages add up to", and Add can be tapped

#### Scenario: Edit Expense

- **WHEN** on the Edit Expense of Dinner, saved as By percentage, Taylor 70, Casey 30, "Casey percentage" is changed to "20"
- **THEN** it is "The percentages add up to 90%, not 100%." in the secondary text color, and Save is disabled

#### Scenario: percentages brought in on Edit Expense

- **WHEN** on the Edit Expense of Dinner, saved as By percentage, Taylor 70, Casey 30, with no percentage field changed, Casey is removed in Split Between
- **THEN** the field has the "70" brought in, so filling in has started: it is "The percentages add up to 70%, not 100%." in the secondary text color, and Save is disabled

#### Scenario: the percentages Edit Expense brought in all removed

- **WHEN** on the Edit Expense of Dinner, saved as By percentage, Taylor 70, Casey 30, with no percentage field changed, Blake is selected in Split Between, and then Taylor and Casey are removed
- **THEN** there is only an empty "Blake percentage", below it is "The percentages add up to 0%, not 100%." in the secondary text color, and Save is disabled

#### Scenario: By percentage selected for the first time on Edit Expense

- **WHEN** on the Edit Expense of Dinner, saved as Equally, the split is set to By percentage
- **THEN** there is no sentence starting with "The percentages add up to", and Save is disabled

### Requirement: LEDGER-291.1 One share amount field for each person sharing under By amount

WHILE the form's split is By amount, the mobile app SHALL put below "Split", in the order of the people sharing, one text field for each person sharing that uses a keyboard of digits and a decimal point, with the accessibility label "<name> amount", the name written as in LEDGER-48.3 and a former member's being the name stored for them, whose placeholder when it is empty is 0 turned into text in the form's currency by LEDGER-5.2, "0.00" in USD and "0" in JPY; whether the field's text is an amount filled in follows the rules of the payers' amount fields (LEDGER-249.1), and when it is, their share amount is that amount; an empty field's share amount is 0. When a member has just become a person sharing, their field is empty: when a person sharing is removed, the text in their field is discarded, and when they are selected again their field comes last and is empty, and while the split is not By amount, removing them and selecting them again does the same. While the split is not By amount, the form has none of these fields, and the text in the fields of those still sharing is kept (LEDGER-282.3). When the form's amount changes, the text in the fields does not change.

#### Scenario: Equally and By percentage

- **WHEN** on New Expense, Brisbane is selected and the split is Equally; then the split is set to By percentage
- **THEN** neither of the two forms has a field whose accessibility label ends with " amount"

#### Scenario: By amount selected

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, the form's currency is USD, and after Brisbane is selected, the split is set to By amount
- **THEN** below "Split, By amount" are, in order, "Taylor (You) amount", "Casey amount" and "Blake amount", which are empty, each with the placeholder "0.00"

#### Scenario: only the people sharing are listed

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and after Brisbane is selected and the split is set to By amount, while the payer is Taylor, Taylor is removed in Split Between
- **THEN** the fields are only "Casey amount" and "Blake amount"

#### Scenario: removing and selecting again

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and after Brisbane is selected and the split is set to By amount, "50", "30" and "20" are filled in the three fields, in that order, and in Split Between Taylor is removed and then selected again
- **THEN** the fields are, in order, "Casey amount", "Blake amount" and "Taylor (You) amount", which are "30", "20" and empty

#### Scenario: removing and selecting again under another split

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and after Brisbane is selected and the split is set to By amount, "50", "30" and "20" are filled in the three fields, in that order, the split is set to Equally, in Split Between Casey is removed and then selected again, and then the split is set to By amount
- **THEN** the fields are, in order, "Taylor (You) amount", "Blake amount" and "Casey amount", which are "50", "20" and empty

#### Scenario: full-width digits and a comma

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the people sharing are Taylor and Casey, and "２０,５" is filled in "Taylor (You) amount"
- **THEN** it is "Left over $79.51, Shared equally"

#### Scenario: ways of writing 0

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the people sharing are Taylor and Casey, and "0", "0.0", "0.00" or "０" is filled in "Taylor (You) amount"
- **THEN** for each of them it is "Left over $100.01, Shared equally"

#### Scenario: the form's amount changed

- **WHEN** the amount is "100.01", "20" is filled in "Taylor (You) amount", and then the amount is changed to "90"
- **THEN** "Taylor (You) amount" is still "20"

#### Scenario: yen

- **WHEN** the form's currency is JPY, and the split is set to By amount
- **THEN** the placeholder of each share amount field is "0"

### Requirement: LEDGER-292.1 Cannot be saved when the share amounts add up to more than the form's amount

IF the form's split is By amount, the form's amount is a valid amount, each share amount field is empty or has an amount filled in (LEDGER-291.1), and the share amounts add up to more than the form's amount, THEN the mobile app SHALL show "The split amounts are <difference> over." below the last share amount field, the difference being the sum minus the form's amount, in the form's currency and the phone region's currency format (LEDGER-40.2), and disable Add or Save (SHELL-49.1); when they do not add up to more than the form's amount, there is no such sentence. IF the form's split is By amount, and a share amount field has text that is not an amount filled in, THEN the mobile app SHALL disable Add or Save and not show this sentence. While the split is not By amount, whatever text is kept in the share amount fields, there is no such sentence, and it does not by itself disable Add or Save.

#### Scenario: over

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By amount, "80" is filled in "Taylor (You) amount" and "30" in "Casey amount"
- **THEN** below "Casey amount" is "The split amounts are $9.99 over.", there is no Left over row, and Add is disabled

#### Scenario: changed to exactly the amount

- **WHEN** the form's currency is USD, the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By amount, and after "80" is filled in "Taylor (You) amount" and "30" in "Casey amount", "Taylor (You) amount" is changed to "70.01"
- **THEN** there is no sentence starting with "The split amounts are" and no Left over row, and Add can be tapped

#### Scenario: one alone is over

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By amount, and after "80" is filled in "Taylor (You) amount" and "30" in "Casey amount", "Casey amount" is cleared, and "Taylor (You) amount" is changed to "100.02"
- **THEN** it is "The split amounts are $0.01 over.", and Add is disabled

#### Scenario: over after the form's amount changes

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By amount, and after "70.01" is filled in "Taylor (You) amount" and "30" in "Casey amount", the amount is changed to "90"
- **THEN** the two fields are still "70.01" and "30", it is "The split amounts are $10.01 over.", and Add is disabled

#### Scenario: not an amount in a field

- **WHEN** the form's currency is USD, the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By amount, "40" is filled in "Taylor (You) amount", and "12abc", "10.999", "-1", "00", "-0", ".0", "0.000", or "10000000000.00", one cent over the limit, is filled in "Casey amount"
- **THEN** for each of them there is no sentence starting with "The split amounts are" and no Left over row, and Add is disabled

#### Scenario: the form's amount not filled in yet

- **WHEN** "80" is filled in "Taylor (You) amount" and "30" in "Casey amount", and then the amount is cleared, or changed to "0" or "12abc"
- **THEN** for each of them there is no sentence starting with "The split amounts are" and no Left over row, and Add is disabled

#### Scenario: switching to Equally

- **WHEN** the form's currency is USD, the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By amount, and after "80" is filled in "Taylor (You) amount" and "12abc" in "Casey amount", the split is set to Equally
- **THEN** there is no sentence starting with "The split amounts are", and Add can be tapped

#### Scenario: Edit Expense

- **WHEN** on the Edit Expense of Dinner, 10001 USD, saved as By amount, Taylor 70.01, Casey 30, "Casey amount" is changed to "40"
- **THEN** it is "The split amounts are $10.00 over.", and Save is disabled

#### Scenario: yen

- **WHEN** the form's currency is JPY, the amount is "1000", "800" is filled in "Taylor (You) amount", and "300" in "Casey amount"
- **THEN** it is "The split amounts are ¥100 over."

### Requirement: LEDGER-300.1 One item per row under By item

WHILE the form's split is By item, the mobile app SHALL put below "Split", in the order of the items, for each item: a button with the accessibility label "Remove item <number>"; a text field with the accessibility label "Item <number> name", whose placeholder when it is empty is "Item <number>"; a text field that uses a keyboard of digits and a decimal point, with the accessibility label "Item <number> amount", whose placeholder when it is empty is 0 turned into text in the form's currency by LEDGER-5.2, "0.00" in USD and "0" in JPY; and the "For" row (LEDGER-301.1). The number is the item's place on the form, counting from 1, only shown, not stored. Below the last item is a button with the accessibility label "Add Item", which is right below "Split" when there are no items. WHEN the user taps "Add Item", the mobile app SHALL add an item at the end, with its two fields empty, for every person sharing, and give its name field focus and open the keyboard, so that the name can be typed right away; the other items' fields do not get focus because of this. Only tapping "Add Item" gives an item's field focus: when the items' fields appear for another reason, such as selecting By item again or opening Edit Expense, no field gets focus, and the keyboard does not open because of it; closing an item's Who Shares It? and tapping "Remove item <number>" do not give any field focus either. WHEN the user taps "Remove item <number>", the mobile app SHALL remove that item: the items after it move up, their numbers change with them, and the text in the fields and whom each item is for stay with their own items. An item's name is the name field's text, trimmed, and when it is empty the item has no name; there is no limit on the name's length; whether the amount field's text is an amount filled in follows the rules of the payers' amount fields (LEDGER-249.1), and when it is, the item's amount is that amount; an empty field's item amount is 0. Right after a group is selected, the form has no items (LEDGER-50.5). While the split is not By item, the form has no item fields or buttons, and no "Add Item", and the items are kept (LEDGER-282.3). When the form's amount changes, the items do not change: an expense's amount is the money actually paid, and the items do not change it.

#### Scenario: By item just selected

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and after Brisbane is selected, the split is set to By item
- **THEN** below "Split, By item" there are no items, only "Add Item"

#### Scenario: adding an item

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, the form's currency is USD, and after Brisbane is selected and the split is set to By item, "Add Item" is tapped
- **THEN** below "Split, By item" are, in order, "Remove item 1", "Item 1 name", "Item 1 amount", "For, Everyone" and "Add Item"; the two fields are empty, with the placeholders "Item 1" and "0.00"; "Item 1 name" has focus, and the keyboard is open

#### Scenario: adding another

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, the form's currency is USD, and after Brisbane is selected and the split is set to By item, an item is added, "Wine" is filled in "Item 1 name" and "30" in "Item 1 amount", and then "Add Item" is tapped
- **THEN** the first item is still "Wine" and "30"; below it is the second item, whose "Item 2 name" and "Item 2 amount" are empty, with the placeholders "Item 2" and "0.00", and which is "For, Everyone"; "Item 2 name" has focus

#### Scenario: selecting By item again

- **WHEN** after "Add Item" is tapped, the split is set to Equally, and then By item is selected again
- **THEN** "Item 1 name" and "Item 1 amount" are there, neither has focus, and the keyboard is not open

#### Scenario: removing an item in the middle

- **WHEN** the names of three items are, in order, "Wine", empty and "Cake", their amounts are "30", "5" and "12", the third is only for Casey, and "Remove item 2" is tapped
- **THEN** two items are left: the first is still "Wine" and "30"; the second's "Item 2 name" is "Cake" and its "Item 2 amount" is "12", and it is "For, Casey"; there is no "Remove item 3"

#### Scenario: removing the only item

- **WHEN** with only one item, "Remove item 1" is tapped
- **THEN** there are no items, and below "Split, By item" there is only "Add Item"

#### Scenario: other splits

- **WHEN** after an item is added, the split is set to Equally, By percentage or By amount
- **THEN** none of the three forms has a field whose accessibility label starts with "Item ", nor "Remove item 1", "For" or "Add Item"

#### Scenario: leading and trailing spaces in the name

- **WHEN** the form's currency is USD, the amount is "100.01", the title is "Dinner", "  Wine  " is filled in an item's name and "30" in its amount, three spaces are filled in another's name and "5" in its amount, and Add is tapped
- **THEN** on this expense's details screen, the items are, in order, "Wine" and "Item 2"

#### Scenario: full-width digits and a comma

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", and "２０,５" is filled in "Item 1 amount"
- **THEN** it is "Left over $79.51, Shared equally"

#### Scenario: ways of writing 0

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", and "0", "0.0", "0.00" or "０" is filled in "Item 1 amount"
- **THEN** for each of them it is "Left over $100.01, Shared equally"

#### Scenario: the form's amount changed

- **WHEN** the amount is "100.01", "Item 1 name" is "Wine" and "Item 1 amount" is "30", and the amount is changed to "90"
- **THEN** the two fields are still "Wine" and "30", and the amount field is "90"

#### Scenario: yen

- **WHEN** the form's currency is JPY, the split is set to By item, and an item is added
- **THEN** the placeholder of "Item 1 amount" is "0"

### Requirement: LEDGER-301.1 Choosing whom an item is for

WHILE the form's split is By item, the mobile app SHALL put below each item's fields a button with the accessibility label "For, <people this item is for>": it is "Everyone" when the item is for every person sharing, and otherwise, for one person, their name, for two, the names of the two joined by " and ", in the order of the people sharing, and for three or more, "<count> people"; the names are written as in LEDGER-48.3, and a former member's is the name stored for them. WHEN the user taps it, the mobile app SHALL open this item's Who Shares It? list, listing each person sharing in the order of the people sharing, with the names as in LEDGER-48.3 and the people this item is for marked as selected; tapping a person it is for removes them, and tapping a person it is not for makes it for them too, and in neither of the two cases does the list close; when the one removed is the only person it is for, it goes back to being for every person sharing: selecting no one is the same as everyone. Closing the list goes back to the form. An item is split evenly among the people it is for (LEDGER-284.5), with no percentages within an item. When a member becomes a person sharing, the items that are for every person sharing at that moment are also for them, and the other items are not; when a person sharing is removed, no item is for them any longer, and when they are selected again later, they are the same as a new person sharing; after a removal, an item that is for none of the remaining people sharing goes back to being for everyone. While the split is not By item, whom the items are for also follows the people sharing by these rules (LEDGER-282.3).

#### Scenario: everyone by default

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", Brisbane is selected, the split is set to By item, an item is added, and "For, Everyone" is tapped
- **THEN** Who Shares It? opens with, in order, "Taylor (You)", "Casey" and "Blake", and all three are marked as selected

#### Scenario: removing one

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", Brisbane is selected, the split is set to By item, an item is added, and in its Who Shares It?, "Blake" is tapped, and then the list is closed
- **THEN** after the tap the list is still open, Taylor (You) and Casey are marked as selected and Blake is not; back on the form it is "For, Taylor (You) and Casey"

#### Scenario: for only one

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", Brisbane is selected, the split is set to By item, an item is added, and after Blake is removed in its Who Shares It? and the list is closed, Who Shares It? is opened again, "Taylor (You)" is tapped, and then the list is closed
- **THEN** it is "For, Casey"

#### Scenario: removing the only one

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", Brisbane is selected, the split is set to By item, an item is added, and while the item is only for Casey, "Casey" is tapped in Who Shares It?, and then the list is closed
- **THEN** after the tap all three are marked as selected; it is "For, Everyone"

#### Scenario: selecting back

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", Brisbane is selected, the split is set to By item, an item is added, and while the item is for Taylor and Casey, "Blake" is tapped in Who Shares It?
- **THEN** all three are marked as selected, and it is "For, Everyone"

#### Scenario: for three or more

- **WHEN** Brisbane has Taylor, Casey, Blake and Dana, in that order, and while the item is for everyone, Dana is removed in Who Shares It?
- **THEN** it is "For, 3 people"

#### Scenario: in the order of the people sharing

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", Brisbane is selected, the order of the people sharing is Blake, Taylor, Casey, the split is set to By item, an item is added, its Who Shares It? is opened, and Casey is removed
- **THEN** the list has, in order, "Blake", "Taylor (You)" and "Casey"; it is "For, Blake and Taylor (You)"

#### Scenario: each item chosen on its own

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", Brisbane is selected, the split is set to By item, there are two items, and Blake is removed in the first one's Who Shares It?
- **THEN** the first is "For, Taylor (You) and Casey", and the second is still "For, Everyone"

#### Scenario: a new person sharing

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the people sharing are Taylor and Casey, the first item's amount is "30", for everyone, the second's is "30.01", only for Casey, and Blake is also selected in Split Between
- **THEN** the first is "For, Everyone", with all three marked as selected in its Who Shares It?; the second is still "For, Casey"; the shares are, in order, "$23.34", "$53.34" and "$23.33"

#### Scenario: removing a person sharing

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the people sharing are Taylor, Casey and Blake, the first item's amount is "20", for Taylor and Casey, the second's is "30.01", only for Casey, the third's is "10", for everyone, and Casey is removed in Split Between; then Casey is selected again
- **THEN** after the removal they are, in order, "For, Taylor (You)", "For, Everyone" and "For, Everyone", and the shares are, in order, Taylor "$60.01" and Blake "$40.00"; after Casey is selected again they are still "For, Taylor (You)", "For, Everyone" and "For, Everyone", Taylor (You), Blake and Casey are marked as selected in the Who Shares It? of the last two, and the shares are, in order, Taylor "$46.67", Blake "$26.67" and Casey "$26.67"

#### Scenario: after a removal, for exactly everyone left

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the people sharing are Taylor, Casey and Blake, the item's amount is "30.01", for Taylor and Casey, and Blake is removed in Split Between; then Blake is selected again
- **THEN** after the removal it is "For, Everyone", and the shares are, in order, "$50.01" and "$50.00"; after Blake is selected again it is still "For, Everyone", all three are marked as selected in Who Shares It?, and the shares are, in order, "$33.34", "$33.34" and "$33.33"

#### Scenario: removing a person sharing under another split

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the people sharing are Taylor, Casey and Blake, the item's amount is "30.01", for Taylor and Casey, the split is set to Equally, Casey is removed in Split Between, and then the split is set to By item
- **THEN** it is "For, Taylor (You)", and the shares are, in order, Taylor "$65.01" and Blake "$35.00"

### Requirement: LEDGER-302.1 Cannot be saved when the items' amounts add up to more than the form's amount

IF the form's split is By item, the form's amount is a valid amount, each item's amount field is empty or has an amount filled in (LEDGER-300.1), and the items' amounts add up to more than the form's amount, THEN the mobile app SHALL show "The items are <difference> over." below "Add Item", or below LEDGER-303.1's sentence when there are 100 items, the difference being the sum minus the form's amount, in the form's currency and the phone region's currency format (LEDGER-40.2), and disable Add or Save (SHELL-49.1); when they do not add up to more than the form's amount, there is no such sentence. IF the form's split is By item, and an item's amount field has text that is not an amount filled in, THEN the mobile app SHALL disable Add or Save and not show this sentence. While the split is not By item, whatever text is kept in the items' amount fields, there is no such sentence, and it does not by itself disable Add or Save.

#### Scenario: over

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the title is "Dinner", Brisbane is selected, the split is set to By item, and the amounts of two items are "80" and "30"
- **THEN** below "Add Item" is "The items are $9.99 over.", there is no Left over row, and Add is disabled

#### Scenario: changed to exactly the amount

- **WHEN** the form's currency is USD, the amount is "100.01", the title is "Dinner", Brisbane is selected, the split is set to By item, and after the amounts of two items are "80" and "30", "Item 1 amount" is changed to "70.01"
- **THEN** there is no sentence starting with "The items are" and no Left over row, and Add can be tapped

#### Scenario: removing an item

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the title is "Dinner", Brisbane is selected, the split is set to By item, and while the amounts of the two items are "80" and "30", "Remove item 2" is tapped
- **THEN** there is no sentence starting with "The items are", it is "Left over $20.01, Shared equally", and Add can be tapped

#### Scenario: over after the form's amount changes

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, and after the amounts of the two items are "70.01" and "30", the amount is changed to "90"
- **THEN** the two fields are still "70.01" and "30", the amount field is still "90", it is "The items are $10.01 over.", and Add is disabled

#### Scenario: not an amount in a field

- **WHEN** the form's currency is USD, "40" is filled in "Item 1 amount", and "12abc", "10.999", "-1", "00", "-0", ".0", "0.000", or "10000000000.00", one cent over the limit, is filled in "Item 2 amount"
- **THEN** for each of them there is no sentence starting with "The items are" and no Left over row, and Add is disabled

#### Scenario: the form's amount not filled in yet

- **WHEN** the amounts of the two items are "80" and "30", and then the amount is cleared, or changed to "0" or "12abc"
- **THEN** for each of them there is no sentence starting with "The items are" and no Left over row, and Add is disabled

#### Scenario: switching to Equally

- **WHEN** the form's currency is USD, the amount is "100.01", the title is "Dinner", Brisbane is selected, the split is set to By item, and after the amounts of the two items are "80" and "12abc", the split is set to Equally
- **THEN** there is no sentence starting with "The items are", and Add can be tapped

#### Scenario: Edit Expense

- **WHEN** on the Edit Expense of Dinner, 10001 USD, saved as By item, "Wine" 70.01, "Steak" 30, "Item 2 amount" is changed to "40"
- **THEN** it is "The items are $10.00 over.", and Save is disabled

#### Scenario: yen

- **WHEN** the form's currency is JPY, the amount is "1000", and the amounts of two items are "800" and "300"
- **THEN** it is "The items are ¥100 over."

### Requirement: LEDGER-303.1 At most 100 items in an expense

WHILE the form's split is By item and the form has 100 items, the mobile app SHALL not show "Add Item", and show "An expense can have up to 100 items." below the last item; with fewer than 100 items, "Add Item" shows as usual, and this sentence is not shown. What is counted is the items on the form, those not filled in included. A shared ledger expense's items are synced to the other members (LEDGER-287.4, sync's SYNC-435.1).

#### Scenario: the 100th

- **WHEN** the split is By item, and the form has 99 items; then "Add Item" is tapped
- **THEN** with 99 there is "Add Item" and no "An expense can have up to 100 items."; with 100 there is no "Add Item", and below the last of the "For" rows is "An expense can have up to 100 items."

#### Scenario: removing one

- **WHEN** with 100 items, "Remove item 100" is tapped
- **THEN** there is "Add Item" again, and no "An expense can have up to 100 items."

#### Scenario: saving 100

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", the title is "Dinner", Taylor pays, the order of the people sharing is Taylor, Casey, Blake, 100 items have the amount "1" each, no names, and are each for everyone, and Add is tapped; then this expense's details screen and Edit Expense are opened
- **THEN** the shares are, in order, Taylor 3334, Casey 3334, Blake 3333, the same as Equally splitting 100.01 evenly: the odd units are not worked out for each item (LEDGER-284.5); the details screen lists "Item 1" to "Item 100" and "Left over $0.01"; Edit Expense has 100 items and no "Add Item"

### Requirement: LEDGER-293.2 The Left over row and its split

WHILE the form's split is By amount or By item, there are people sharing, the form's amount is a valid amount, each field of an assigned amount is empty or has an amount filled in, and the assigned amounts add up to less than the form's amount, the mobile app SHALL put a button with the accessibility label "Left over <Left over amount>, <Left over split>": the fields of the assigned amounts are each share amount field (LEDGER-291.1) under By amount, and each item's amount field (LEDGER-300.1) under By item; this button is below the last share amount field under By amount, and below "Add Item" under By item, or below LEDGER-303.1's sentence when there are 100 items; the Left over amount is the form's amount minus the sum of the assigned amounts, in the form's currency and the phone region's currency format (LEDGER-40.2), and is recalculated when the form's amount or a field of an assigned amount changes, or an item is added or removed; the Left over split is "Shared equally", "By percentage" or "In proportion". WHEN the user taps this button, the mobile app SHALL open the Left Over list, listing "Shared equally", "By percentage" and "In proportion", in that order, with the Left over split marked as selected; tapping an option selects it and goes back to the form, and closing the list goes back to the form, with the Left over split unchanged. The Left over split is Shared equally when a group is selected (LEDGER-50.5), and after that it changes only when the user selects one in this list, or when Edit Expense is opened and brings in the stored one (LEDGER-55.5): it is kept while this row is not shown, and changing the split (LEDGER-282.3) does not touch it either. By amount and By item use the same Left over split, the same set of people sharing the Left over (LEDGER-294.1) and the same set of Left over percentages (LEDGER-295.1): when they are changed under one split, they are changed when switching to the other as well. At other times the form has no such row, nor does it when the assigned amounts add up to exactly the form's amount: that is when each person's share is their assigned amount, or the items take exactly the whole amount. This row is a button, and the Left over amount cannot be filled in directly.

#### Scenario: By amount just selected

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", Brisbane is selected, and the split is set to By amount
- **THEN** below the last share amount field, "Blake amount", is "Left over $100.01, Shared equally"

#### Scenario: amounts filled in

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", Brisbane is selected, the split is set to By amount, "20" is filled in "Taylor (You) amount", and then "10" in "Casey amount"
- **THEN** it is, in order, "Left over $80.01, Shared equally" and "Left over $70.01, Shared equally"

#### Scenario: listing the Left over splits

- **WHEN** "Left over $70.01, Shared equally" is tapped
- **THEN** the Left Over list opens with, in order, "Shared equally", "By percentage" and "In proportion", and only Shared equally is marked as selected

#### Scenario: selecting In proportion

- **WHEN** "In proportion" is tapped, and then "Left over $70.01, In proportion" is tapped
- **THEN** after it is selected, it goes back to the form, and it is "Left over $70.01, In proportion"; when the list is opened again, only In proportion is marked as selected

#### Scenario: closing the list

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", Brisbane is selected, the split is set to By amount, "20" is filled in "Taylor (You) amount" and "10" in "Casey amount", and while the Left over split is In proportion, the Left Over list is opened and closed without selecting
- **THEN** it is still "Left over $70.01, In proportion"

#### Scenario: filled up, then less again

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", Brisbane is selected, the split is set to By amount, "20" is filled in "Taylor (You) amount" and "10" in "Casey amount", the Left over split is In proportion, "Blake amount" is filled in with "70.01", and then it is cleared
- **THEN** when it is filled up, there is no Left over row; after it is cleared, it is "Left over $70.01, In proportion" again

#### Scenario: the form's amount changed

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", Brisbane is selected, the split is set to By amount, "Taylor (You) amount" is "20" and "Casey amount" is "10", the Left over split is In proportion, and the amount is changed to "90"
- **THEN** it is "Left over $60.00, In proportion", and "Taylor (You) amount" is still "20" and "Casey amount" still "10"

#### Scenario: the form's amount not filled in yet

- **WHEN** the amount is empty, and the split is By amount
- **THEN** there is no Left over row

#### Scenario: no people sharing

- **WHEN** the amount is "100.01", the split is By amount, and every person is removed in Split Between
- **THEN** there are no share amount fields and no Left over row, and Add is disabled (LEDGER-53.1)

#### Scenario: yen

- **WHEN** the form's currency is JPY, the amount is "1000", and "400" is filled in "Taylor (You) amount"
- **THEN** it is "Left over ¥600, Shared equally"

#### Scenario: the expense's currency differs from the phone region's

- **WHEN** the phone region's currency is USD, on the Edit Expense of Dinner, 1000 JPY, saved as By amount, Taylor 400, with the Left over Shared equally
- **THEN** it is "Left over ¥600, Shared equally"

#### Scenario: By item, no items

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", Brisbane is selected, and the split is set to By item
- **THEN** below "Add Item" is "Left over $100.01, Shared equally", and below that "Between, Everyone"

#### Scenario: By item, items added and removed

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", Brisbane is selected, the split is set to By item, "Add Item" is tapped and "30" is filled in "Item 1 amount"; then "Add Item" is tapped again and "70.01" is filled in "Item 2 amount"; then "Remove item 2" is tapped
- **THEN** it is, in order, "Left over $70.01, Shared equally", no Left over row, and "Left over $70.01, Shared equally" again

#### Scenario: By item, selecting the Left over split

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", Brisbane is selected, the split is set to By item, and with one item whose amount is "30", "Left over $70.01, Shared equally" is tapped, and then "By percentage"
- **THEN** the list has, in order, "Shared equally", "By percentage" and "In proportion"; after the selection it is "Left over $70.01, By percentage", below it are the Left over percentage fields of the three people sharing (LEDGER-295.1), and there is no "Between"

#### Scenario: By item, no people sharing

- **WHEN** the amount is "100.01", the split is By item, there is one item whose amount is "30", and every person is removed in Split Between
- **THEN** the item is still there, it is "For, Everyone", there is no Left over row, and Add is disabled (LEDGER-53.1)

### Requirement: LEDGER-294.1 Choosing who shares the Left over when it is Shared equally

WHILE the Left over row is shown (LEDGER-293.2) and the Left over split is Shared equally, the mobile app SHALL put below it a button with the accessibility label "Between, <people sharing the Left over>": it is "Everyone" when every person sharing shares the Left over, and otherwise "1 person" when one person shares it, and "<count> people" when two or more do. WHEN the user taps it, the mobile app SHALL open the Shared Between list, listing each person sharing in the order of the people sharing, with the names as in LEDGER-48.3 and the people sharing the Left over marked as selected; tapping a person sharing the Left over removes them, and tapping a person not sharing it makes them share it, and in neither of the two cases does the list close; when the one removed is the only person sharing the Left over, it goes back to being shared by every person sharing: no one selected means everyone. Closing the list goes back to the form. A member who has just become a person sharing shares the Left over, and so does a person sharing who is removed and then selected again; when, after a person sharing is removed, not one of the remaining people sharing shares the Left over, it goes back to everyone sharing it. Who shares the Left over is kept while this button is not shown, and neither changing the split (LEDGER-282.3) nor changing the Left over split (LEDGER-293.2) touches it. While the Left over split is not Shared equally, the form has no such button.

#### Scenario: everyone by default

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", Brisbane is selected, the split is set to By amount, and "Between, Everyone" is tapped
- **THEN** below "Left over $100.01, Shared equally" is "Between, Everyone"; Shared Between opens with, in order, "Taylor (You)", "Casey" and "Blake", and all three are marked as selected

#### Scenario: removing one

- **WHEN** the form's currency is USD, the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", Brisbane is selected, the split is set to By amount, "Between, Everyone" is tapped, "Taylor (You)" is tapped, and then the list is closed
- **THEN** after the tap the list is still open, Casey and Blake are marked as selected and Taylor (You) is not; back on the form it is "Between, 2 people"

#### Scenario: only one left

- **WHEN** the form's currency is USD, the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", Brisbane is selected, the split is set to By amount, and after Taylor is removed in Shared Between and the list is closed, Shared Between is opened again, "Blake" is tapped, and then the list is closed
- **THEN** it is "Between, 1 person"

#### Scenario: removing the only one

- **WHEN** the form's currency is USD, the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", Brisbane is selected, the split is set to By amount, and while only Casey shares the Left over, "Casey" is tapped in Shared Between, and then the list is closed
- **THEN** after the tap all three are marked as selected; it is "Between, Everyone"

#### Scenario: selecting back

- **WHEN** the form's currency is USD, the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", Brisbane is selected, the split is set to By amount, and while only Casey and Blake share the Left over, "Taylor (You)" is tapped in Shared Between
- **THEN** all three are marked as selected, and it is "Between, Everyone"

#### Scenario: someone removed before shares it once they are a person sharing again

- **WHEN** the form's currency is USD, the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", Brisbane is selected, the split is set to By amount, and after Taylor is removed in Shared Between, Taylor is removed in Split Between and then selected again
- **THEN** it is "Between, Everyone", and Shared Between lists Casey, Blake and Taylor (You), in that order, with all three marked as selected

#### Scenario: in the order of the people sharing

- **WHEN** the form's currency is USD, the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", Brisbane is selected, the order of the people sharing is Blake, Taylor, Casey, the split is set to By amount, and Shared Between is opened
- **THEN** there are, in order, "Blake", "Taylor (You)" and "Casey"

#### Scenario: a new person sharing shares it too

- **WHEN** the people sharing are Taylor and Casey, only Casey shares the Left over, and Blake is also selected in Split Between
- **THEN** it is "Between, 2 people", and Casey and Blake are marked as selected in Shared Between

#### Scenario: the person sharing removed was the only one sharing the Left over

- **WHEN** the name is "Taylor", the people sharing are Taylor, Casey and Blake, only Casey shares the Left over, and Casey is removed in Split Between
- **THEN** it is "Between, Everyone", and Taylor (You) and Blake are marked as selected in Shared Between

#### Scenario: changing the Left over split and changing it back

- **WHEN** while only Casey and Blake share the Left over, the Left over split is set to In proportion, and then Shared equally is selected again
- **THEN** under In proportion there is no "Between"; after the change back it is "Between, 2 people"

### Requirement: LEDGER-295.1 One percentage field for each person sharing when the Left over is By percentage

WHILE the Left over row is shown (LEDGER-293.2) and the Left over split is By percentage, the mobile app SHALL put below it, in the order of the people sharing, one text field for each person sharing that uses a keyboard of digits, with the accessibility label "<name> percentage of left over", the name written as in LEDGER-48.3 and a former member's being the name stored for them, with "%" shown beside the field and the placeholder "0" when it is empty; whether the field's text is a percentage filled in, and what the percentage is, follow LEDGER-283.2's rules, and an empty field's percentage is 0. These fields and the percentage fields of the split By percentage (LEDGER-283.2) are two sets, each with its own text. When a member has just become a person sharing, their field is empty: when a person sharing is removed, the text in their field is discarded, and when they are selected again their field comes last and is empty, and while the fields are not shown, removing them and selecting them again does the same. While these fields are not shown, the text in the fields of those still sharing is kept.

#### Scenario: By percentage selected

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", Brisbane is selected, the split is set to By amount, and then the Left over split is set to By percentage
- **THEN** below "Left over $100.01, By percentage" are, in order, "Taylor (You) percentage of left over", "Casey percentage of left over" and "Blake percentage of left over", which are empty, each with the placeholder "0", and each field has "%" beside it; there is no "Between"

#### Scenario: two sets apart from the split's percentage fields

- **WHEN** the form's currency is USD, the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", Brisbane is selected, the split is set to By amount, the Left over split is set to By percentage, "50", "30" and "20" are filled in the three Left over percentage fields, in that order, and then the split is set to By percentage
- **THEN** "Taylor (You) percentage", "Casey percentage" and "Blake percentage" are empty

#### Scenario: removing and selecting again

- **WHEN** the form's currency is USD, the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", Brisbane is selected, the split is set to By amount, the Left over split is set to By percentage, "50", "30" and "20" are filled in the three Left over percentage fields, in that order, and in Split Between Taylor is removed and then selected again
- **THEN** the fields are, in order, Casey's, Blake's and Taylor's, which are "30", "20" and empty

#### Scenario: kept while not shown

- **WHEN** "50", "30" and "20" are filled in the three fields, in that order, the Left over split is set to Shared equally, and then By percentage is selected again
- **THEN** the three fields are still "50", "30" and "20"

### Requirement: LEDGER-296.2 Cannot be saved when the Left over percentages do not add up to 100

IF the Left over row is shown (LEDGER-293.2), the Left over split is By percentage, each Left over percentage field is empty or has a percentage filled in (LEDGER-295.1), and these percentages do not add up to 100, THEN the mobile app SHALL disable Add or Save (SHELL-49.1) and show "The percentages add up to <sum>%, not 100%." below the last Left over percentage field: this sentence is in the secondary text color when they add up to below 100, and in the error red when they add up to above 100. Before the user starts filling in, there is no such sentence, and Add or Save is disabled all the same: the user has not started filling in while each Left over percentage field is empty and the user has not changed the text of any Left over percentage field since the form was opened, or since LEDGER-50.5 last discarded the text of the Left over percentage fields; the Left over percentages Edit Expense brings in leave the fields not all empty, so filling in has started; once filling in has started, it has still started when the fields are cleared again, when the fields whose text was changed are removed along with their people sharing, or when the fields Edit Expense brought Left over percentages into are all removed along with their people sharing, all as in LEDGER-285.3. Whether filling in has started is counted separately for the Left over percentage fields and for By percentage's percentage fields (LEDGER-283.2): when text was changed in only one of them, the other has still not started. The Left over settings are shared by By amount and By item (LEDGER-282.3), so when filling in has started under one split, it has also started when switching to the other. When they add up to 100, there is no such sentence. IF the Left over row is shown, the Left over split is By percentage, and a Left over percentage field has text that is not a percentage filled in, THEN the mobile app SHALL disable Add or Save and not show this sentence. At other times, whatever text is kept in the Left over percentage fields, there is no such sentence, and it does not by itself disable Add or Save: when the Left over row is not shown, and when the Left over split is not By percentage.

#### Scenario: By percentage just selected

- **WHEN** the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By amount, "20" is filled in "Taylor (You) amount", and the Left over split is set to By percentage
- **THEN** there is no sentence starting with "The percentages add up to", and Add is disabled

#### Scenario: filling in started

- **WHEN** the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By amount, "20" is filled in "Taylor (You) amount", the Left over split is set to By percentage, and "70" is filled in Taylor's Left over percentage field
- **THEN** below "Casey percentage of left over" is "The percentages add up to 70%, not 100%." in the secondary text color, and Add is disabled

#### Scenario: adding up to less

- **WHEN** the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By amount, "20" is filled in "Taylor (You) amount", the Left over split is set to By percentage, "70" is filled in Taylor's Left over percentage field, and "20" in Casey's
- **THEN** it is "The percentages add up to 90%, not 100%." in the secondary text color, and Add is disabled

#### Scenario: adding up to more

- **WHEN** the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By amount, "20" is filled in "Taylor (You) amount", the Left over split is set to By percentage, "70" is filled in Taylor's Left over percentage field, and "40" in Casey's
- **THEN** it is "The percentages add up to 110%, not 100%." in the error red, and Add is disabled

#### Scenario: after making up the difference

- **WHEN** the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By amount, "20" is filled in "Taylor (You) amount", the Left over split is set to By percentage, "70" is filled in Taylor's Left over percentage field and "20" in Casey's, and then Casey's is changed to "30"
- **THEN** there is no sentence starting with "The percentages add up to", and Add can be tapped

#### Scenario: the person whose field was filled in is removed

- **WHEN** the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By amount, "20" is filled in "Taylor (You) amount", the Left over split is set to By percentage, "30" is filled in only Casey's Left over percentage field, and Casey is removed in Split Between
- **THEN** Taylor's Left over percentage field is empty, below it is "The percentages add up to 0%, not 100%." in the secondary text color, and Add is disabled

#### Scenario: not a percentage in a field

- **WHEN** "70" is filled in Taylor's, and "7.5", "05", "-1", "abc" or "1000" in Casey's
- **THEN** for each of them there is no sentence starting with "The percentages add up to", and Add is disabled

#### Scenario: no block once filled up

- **WHEN** the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By amount, "20" is filled in "Taylor (You) amount", the Left over split is set to By percentage, and after "70" is filled in Taylor's Left over percentage field and "abc" in Casey's, "Casey amount" is filled in with "80.01"
- **THEN** there is no Left over row and none of its percentage fields, there is no sentence starting with "The percentages add up to", and Add can be tapped

#### Scenario: no block after changing the Left over split

- **WHEN** the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By amount, "20" is filled in "Taylor (You) amount", the Left over split is set to By percentage, and after "70" is filled in Taylor's Left over percentage field and "20" in Casey's, the Left over split is set to Shared equally
- **THEN** there is no sentence starting with "The percentages add up to", and Add can be tapped

#### Scenario: By item

- **WHEN** the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By item, an item with the amount "20" is added, the Left over split is set to By percentage, and "70" is filled in as Taylor's Left over percentage and "20" as Casey's; then another item with the amount "80.01" is added
- **THEN** first it is "The percentages add up to 90%, not 100%." in the secondary text color, and Add is disabled; after the second item is added, there is no Left over row, none of its percentage fields and no such sentence, and Add can be tapped

#### Scenario: filling in started under By amount, then switched to By item

- **WHEN** the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is By amount, "Taylor (You) amount" is "20", the Left over split is By percentage, "70" is filled in Taylor's Left over percentage field and then cleared, the split is set to By item, and an item with the amount "20" is added
- **THEN** it is "The percentages add up to 0%, not 100%." in the secondary text color, and Add is disabled

#### Scenario: filled in only under By percentage

- **WHEN** the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By percentage and "70" is filled in "Taylor (You) percentage", then the split is set to By amount and "20" is filled in "Taylor (You) amount", and the Left over split is set to By percentage
- **THEN** there is no sentence starting with "The percentages add up to", and Add is disabled

#### Scenario: after changing the group

- **WHEN** Tokyo has Taylor and Casey; after, on Brisbane, the split is set to By amount, "20" is filled in "Taylor (You) amount", the Left over split is set to By percentage and "70" is filled in Taylor's Left over percentage field, Tokyo is selected instead, then the split is set to By amount, "20" is filled in "Taylor (You) amount", and the Left over split is set to By percentage
- **THEN** the two Left over percentage fields are empty, there is no sentence starting with "The percentages add up to", and Add is disabled

#### Scenario: Left over percentages brought in on Edit Expense

- **WHEN** for Dinner, 10001 USD, saved as By amount, Taylor 20, Casey empty, with the Left over split By percentage, Taylor 70, Casey 30, on its Edit Expense, with no Left over percentage field changed, Casey is removed in Split Between
- **THEN** it is "The percentages add up to 70%, not 100%." in the secondary text color, and Save is disabled

#### Scenario: the Left over percentages Edit Expense brought in all removed

- **WHEN** on the Edit Expense of Dinner, 10001 USD, saved as By amount, Taylor 20, Casey empty, with the Left over split By percentage, Taylor 70, Casey 30, with no Left over percentage field changed, Blake is selected in Split Between, and then Taylor and Casey are removed
- **THEN** there is only Blake's empty Left over percentage field, below it is "The percentages add up to 0%, not 100%." in the secondary text color, and Save is disabled

### Requirement: LEDGER-286.3 The RESULT section at the bottom of the form

WHILE "Split with others" is on and a group is selected, the amount each payer pays (LEDGER-250.1) can be calculated and the amounts add up to the form's amount, and each person sharing's share (LEDGER-284.5) can be calculated too, the mobile app SHALL show a section titled "RESULT" at the bottom of the form, below "Split" and below the fields and buttons each split has below "Split": the percentage fields (LEDGER-283.2), or the share amount fields (LEDGER-291.1), the items and "Add Item" (LEDGER-300.1 to LEDGER-303.1), and the Left over row with the "Between" or the Left over percentage fields below it (LEDGER-293.2 to LEDGER-296.2): one row for each person sharing, in the order of the people sharing, then, in the order of the payers, one row for each payer who is not sharing and paid an amount other than 0; each row has, in order, their name (written as in LEDGER-48.3, and for a former member the name stored for them), their share (0 for someone not sharing), in the form's currency and the phone region's currency format (LEDGER-40.2), and the result of the amount they paid minus their share: "Is Owed <difference>" when it is greater than 0, "Owes <absolute difference>" when it is less than 0, and "Settled up" when it equals 0, written as on Balances (GROUPS-71.3), with the difference in the same format as the share; for someone who is not a payer, the amount paid is 0. At other times the form has no such section.

#### Scenario: one payer, split evenly

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the name is "Taylor", the amount is "100.01", Brisbane is selected, Taylor pays, the order of the people sharing is Taylor, Casey, Blake, and the split is Equally
- **THEN** at the bottom of the form are, in order, "RESULT", "Taylor (You)", "$33.34", "Is Owed $66.67", "Casey", "$33.34", "Owes $33.34", "Blake", "$33.33", "Owes $33.33"

#### Scenario: the payer not sharing

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", Brisbane is selected, Casey pays, the people sharing are Taylor and Blake, in that order, and the split is Equally
- **THEN** there are, in order, "Taylor (You)", "$50.01", "Owes $50.01", "Blake", "$50.00", "Owes $50.00", "Casey", "$0.00", "Is Owed $100.01"

#### Scenario: exactly settled

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", Brisbane is selected, Taylor pays, and only Taylor shares
- **THEN** it is "Taylor (You)", "$100.01", "Settled up"

#### Scenario: two payers, by percentage

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", Brisbane is selected, the payers are Taylor and Casey, in that order, "40.01" is filled in "Taylor (You) paid", the people sharing are Taylor and Casey, in that order, the split is By percentage, and "70" and "30" are filled in
- **THEN** it is "Taylor (You)", "$70.01", "Owes $30.00", "Casey", "$30.00", "Is Owed $30.00"

#### Scenario: By amount

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", Brisbane is selected, Casey pays, the order of the people sharing is Taylor, Casey, Blake, the split is By amount, "20" is filled in "Taylor (You) amount" and "10" in "Casey amount", and the Left over split is In proportion
- **THEN** at the bottom of the form, below the Left over row, are, in order, "RESULT", "Taylor (You)", "$66.67", "Owes $66.67", "Casey", "$33.34", "Is Owed $66.67", "Blake", "$0.00", "Settled up"

#### Scenario: when By amount cannot be calculated

- **WHEN** the split is By amount, and the share amounts add up to more than the form's amount; or a share amount field is "12abc"; or the Left over split is By percentage and the Left over percentages add up to 90
- **THEN** in each case the form has no "RESULT"

#### Scenario: By item

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", Brisbane is selected, Casey pays, the order of the people sharing is Taylor, Casey, Blake, the split is By item, "Wine"'s amount is "20", for Taylor and Casey, "Steak"'s amount is "15", only for Taylor, and the Left over split is In proportion
- **THEN** at the bottom of the form, below the items, "Add Item" and the Left over row, are, in order, "RESULT", "Taylor (You)", "$71.44", "Owes $71.44", "Casey", "$28.57", "Is Owed $71.44", "Blake", "$0.00", "Settled up"

#### Scenario: when By item cannot be calculated

- **WHEN** the split is By item, and the items' amounts add up to more than the form's amount; or an item's amount field is "12abc"
- **THEN** in the two cases the form has no "RESULT"

#### Scenario: a payer who pays 0

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", Brisbane is selected, the payers are Taylor and Casey, in that order, "0" is filled in "Casey paid", and only Blake shares
- **THEN** it is "Blake", "$100.01", "Owes $100.01", "Taylor (You)", "$0.00", "Is Owed $100.01", and there is no row for Casey

#### Scenario: when it cannot be calculated

- **WHEN** the amount is empty; or there is no payer; or there are no people sharing; or the amounts the payers pay do not add up to the form's amount (LEDGER-251.2); or the split is By percentage and the percentages add up to 90
- **THEN** in each case the form has no "RESULT"

#### Scenario: a personal expense

- **WHEN** "Split with others" is off, and the amount is "8.75"
- **THEN** the form has no "RESULT"

#### Scenario: yen

- **WHEN** the name is "Taylor", the form's currency is JPY, the amount is "1000", Brisbane is selected, Taylor pays, the order of the people sharing is Taylor, Casey, Blake, and the split is Equally
- **THEN** it is "Taylor (You)", "¥334", "Is Owed ¥666", "Casey", "¥333", "Owes ¥333", "Blake", "¥333", "Owes ¥333"

#### Scenario: Edit Expense with a former member

- **WHEN** the name is "Taylor", and after Blake is removed from Brisbane, the Edit Expense of Dinner, 10001 USD, paid by Casey and split between Blake, Taylor and Casey in that order, is opened
- **THEN** it is "Blake", "$33.34", "Owes $33.34", "Taylor (You)", "$33.34", "Owes $33.34", "Casey", "$33.33", "Is Owed $66.68"

### Requirement: LEDGER-50.5 Changing the group puts the payer back to you and the people sharing back to everyone, and turning the switch off clears them

WHEN the user selects in Select Group a group other than the one on the form, including when no group was selected before, the mobile app SHALL make the payers only your member in this group, make the people sharing each current member of this group, with the order of the people sharing being Members' order (GROUPS-24.5), put the split back to Equally, discard the text in each percentage field (LEDGER-283.2), the text in each share amount field (LEDGER-291.1) and each item (LEDGER-300.1), put the Left over split back to Shared equally (LEDGER-293.2), with every person sharing sharing the Left over (LEDGER-294.1), and discard the text in each Left over percentage field (LEDGER-295.1); WHEN the user turns off "Split with others", the mobile app SHALL clear the selected group, the payers and the people sharing, and discard the split, the text in these fields, the items and the Left over settings as well; when the same group as on the form is selected in Select Group, the payers, their amount fields (LEDGER-249.1), the people sharing and their order, the split, the percentage fields, the share amount fields, the items and the Left over settings are all unchanged.

#### Scenario: selecting a group for the first time

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and on New Expense the switch is turned on and Brisbane is selected
- **THEN** it is "Paid by, Taylor (You)", "Split between, Everyone" and "Split, Equally"; in Who Paid? only Taylor (You) is marked as selected, and in Split Between all three are marked as selected

#### Scenario: tapping Add right after selecting a group

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, the form's currency is USD, the amount "100.01" and the title "Dinner" are typed, Brisbane is selected, and Add is tapped without touching the other fields
- **THEN** the payment is Taylor's 10001, and the shares are, in order, Taylor 3334, Casey 3334, Blake 3333

#### Scenario: changing the group

- **WHEN** the name is "Taylor", and Tokyo has Taylor and Casey; after, in Brisbane, the payer is changed to Casey, only Casey is left among the people sharing, the split is set to By percentage, and "100" is filled in "Casey percentage", "Group, Brisbane" is tapped and Tokyo is selected instead
- **THEN** it is "Group, Tokyo", "Paid by, Taylor (You)", "Split between, Everyone" and "Split, Equally"; when the split is then set to By percentage, "Taylor (You) percentage" and "Casey percentage" are empty

#### Scenario: changing the group under By amount

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the name is "Taylor", and Tokyo has Taylor and Casey; the amount is "100.01"; after, in Brisbane, the split is set to By amount, "10" is filled in "Casey amount", the Left over split is set to By percentage, and "100" is filled in "Casey percentage of left over", "Group, Brisbane" is tapped and Tokyo is selected instead, and then the split is set to By amount
- **THEN** after Tokyo is selected, it is "Split, Equally"; when By amount is set, "Taylor (You) amount" and "Casey amount" are empty, and it is "Left over $100.01, Shared equally" and "Between, Everyone"; when the Left over split is then set to By percentage, the two Left over percentage fields are empty

#### Scenario: selecting the same group under By amount

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the name is "Taylor", Casey and Blake are added to Brisbane in that order, and the amount is "100.01"; after, in Brisbane, the split is set to By amount, "10" is filled in "Casey amount", and Blake is removed in Shared Between, "Group, Brisbane" is tapped and Brisbane is selected again
- **THEN** it is still "Split, By amount", "Casey amount" is still "10", and it is still "Left over $90.01, Shared equally" and "Between, 2 people"

#### Scenario: changing the group under By item

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, and Tokyo has Taylor and Casey; the amount is "100.01"; after, in Brisbane, the split is set to By item and an item named "Wine", with the amount "30", for Casey only, is added, "Group, Brisbane" is tapped and Tokyo is selected instead, and then the split is set to By item
- **THEN** after Tokyo is selected, it is "Split, Equally"; when By item is set, there are no items, and it is "Left over $100.01, Shared equally"

#### Scenario: selecting the same group under By item

- **WHEN** the amount is "100.01"; after, in Brisbane, the split is set to By item and an item named "Wine", with the amount "30", for Casey only, is added, "Group, Brisbane" is tapped and Brisbane is selected again
- **THEN** it is still "Split, By item", "Item 1 name" is still "Wine", "Item 1 amount" is still "30", and it is still "For, Casey"

#### Scenario: turning off the switch and on again under By item

- **WHEN** after that item is added in Brisbane in the same way, the switch is turned off and on again, Brisbane is selected, and the split is set to By item
- **THEN** there are no items

#### Scenario: selecting the same group

- **WHEN** the name is "Taylor", and after, in Brisbane, the payers are Taylor and Casey, in that order, "60" is filled in "Casey paid", the people sharing are Casey and Taylor, in that order, the split is By percentage, and "30" and "70" are filled in, "Group, Brisbane" is tapped and Brisbane is selected again
- **THEN** it is still "Paid by, Taylor (You) and Casey", "Split between, 2 people" and "Split, By percentage", "Casey paid" is still "60", and the percentage fields are still, in order, Casey's "30" and Taylor's "70"

#### Scenario: turning off the switch and on again

- **WHEN** the name is "Taylor", and after Brisbane, the payer Casey, Casey as the only person sharing and the split By percentage are selected, the switch is turned off and on again
- **THEN** no group is marked as selected in Select Group; after Brisbane is selected, it is "Paid by, Taylor (You)", "Split between, Everyone" and "Split, Equally"

#### Scenario: you are not the group's first member

- **WHEN** this phone has joined, as Casey, the shared ledger Brisbane that Taylor created, Members lists Taylor, Casey (You) and Blake, in that order, and Brisbane is selected on New Expense
- **THEN** it is "Paid by, Casey (You)"; in Who Paid? only Casey (You) is marked as selected; the order of the people sharing is Taylor, Casey, Blake

### Requirement: LEDGER-51.2 Changing the category when the form's space changes

WHEN the form's space changes, the mobile app SHALL change the category on the form to the unarchived category in the new space with the same name as it (CATEGORIES-4.1), or to the new space's Uncategorized when the new space has no such category; while the category still follows the title (LEDGER-245.1), what is changed this way is the category for when the title matches no merchant, and the category on the form is then decided again in the new space by LEDGER-245.1.

#### Scenario: the category came from the title, and the new space does not have it

- **WHEN** Brisbane's Entertainment is renamed "Fun"; on New Expense the title "Netflix" is typed, the category button is "Category, Entertainment", and then the switch is turned on and Brisbane is selected
- **THEN** the category button is "Category, Food & Dining", Brisbane's Food & Dining, not Uncategorized

#### Scenario: a category with the same name

- **WHEN** the amount "8.75" and the title "Socks" are typed and Shopping is selected on New Expense, and then the switch is turned on and Brisbane is selected
- **THEN** the category button is "Category, Shopping"; after the payers and the people sharing are selected and Add is tapped, the expense stores the ID of Brisbane's Shopping

#### Scenario: names differing in case

- **WHEN** the personal space has "Gym", Brisbane has "GYM", and Gym is selected, then Brisbane
- **THEN** the category button is "Category, GYM"

#### Scenario: no category with the same name

- **WHEN** the amount "8.75" and the title "Spin class" are typed, and after the personal space's Gym is selected, Brisbane is selected, and Brisbane has no Gym; then Add is tapped
- **THEN** the category button is "Category, Uncategorized", and the ID stored is that of Brisbane's Uncategorized

#### Scenario: the category with the same name archived

- **WHEN** after Brisbane's Shopping is archived, Shopping is selected on New Expense, and then Brisbane
- **THEN** the category button is "Category, Uncategorized"

#### Scenario: changing the group

- **WHEN** "Flights" is added to Brisbane and to Tokyo, the amount "420" and the title "Flight" are typed, and after Flights is selected in Brisbane, Tokyo is selected instead; then Add is tapped
- **THEN** the category button is "Category, Flights", and the ID stored is that of Tokyo's Flights

#### Scenario: turning off the switch

- **WHEN** the amount "420" and the title "Flight" are typed, and after Flights is selected in Brisbane, the switch is turned off, and the personal space has no Flights; then Add is tapped
- **THEN** the category button is "Category, Uncategorized", and the ID stored is that of the personal space's Uncategorized

### Requirement: LEDGER-52.3 Opening New Expense with a group's URL

WHEN New Expense is opened with `/expenses/new?groupId=<group ID>`, and this is the group ID of an unarchived group, the mobile app SHALL open it with "Split with others" on and this group selected, the payer your member in this group, the people sharing each current member of this group, and the split Equally (LEDGER-50.5); when this is no group's group ID, or the group is archived, it opens by LEDGER-14.3 and LEDGER-45.1, with the switch off.

#### Scenario: an unarchived group

- **WHEN** the name is "Taylor", and after Food & Dining is renamed "Meals" on Brisbane's Group Categories, it is opened with `/expenses/new?groupId=` followed by Brisbane's group ID
- **THEN** the switch is on, it is "Group, Brisbane", "Paid by, Taylor (You)", "Split between, Everyone" and "Split, Equally", and the category is "Meals"

#### Scenario: a group not found

- **WHEN** it is opened with `/expenses/new?groupId=00000000-0000-4000-8000-000000000000`
- **THEN** the switch is off, and the category is the personal space's "Food & Dining"

#### Scenario: an archived group

- **WHEN** after Brisbane is archived, it is opened with `/expenses/new?groupId=` followed by its group ID
- **THEN** the switch is off; after the switch is turned on and Select Group is opened, there is no Brisbane

#### Scenario: you are not the group's first member

- **WHEN** this phone has joined, as Casey, the shared ledger Brisbane that Taylor created, Members lists Taylor, Casey (You) and Blake, in that order, and it is opened with `/expenses/new?groupId=` followed by Brisbane's group ID
- **THEN** it is "Group, Brisbane" and "Paid by, Casey (You)"

### Requirement: LEDGER-53.1 Disables Add or Save while the sharing is not chosen yet

WHILE "Split with others" is on but no group is selected yet, there is no payer, or there is no person sharing, the mobile app SHALL disable Add or Save (SHELL-49.1).

#### Scenario: no group selected yet

- **WHEN** with the amount "8.75" and the title "Coffee", the switch is turned on, and no group is selected
- **THEN** Add is disabled

#### Scenario: no payer

- **WHEN** the name is "Taylor", the form's currency is USD, and with the amount "8.75" and the title "Coffee", Brisbane is selected, and Taylor, the only payer, is removed in Who Paid?
- **THEN** Add is disabled; after Taylor is then selected as a payer, Add can be tapped

#### Scenario: no people sharing

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, the form's currency is USD, and with the amount "8.75" and the title "Coffee", Brisbane is selected, and everyone is removed in Split Between
- **THEN** Add is disabled; after Casey is then selected, Add can be tapped

#### Scenario: Edit Expense

- **WHEN** on a group expense's Edit Expense, the title is changed, and then all the people sharing are removed
- **THEN** Save is disabled

#### Scenario: no payer on Edit Expense

- **WHEN** on the Edit Expense of Dinner, which Casey paid, the title is changed to "Supper", and then Casey is removed in Who Paid?
- **THEN** Save is disabled; after Casey is then selected, Save can be tapped

### Requirement: LEDGER-54.3 Tapping Add saves a group expense

WHEN the user taps Add on New Expense with "Split with others" on, the mobile app SHALL save a new expense belonging to the selected group and close the form: the title, note, amount, currency, category and date by LEDGER-21.2's rules; the payments the amount each payer pays (LEDGER-250.1), in the order of the payers, with a payer who pays 0 not recorded in the payments; the shares each person sharing's share (LEDGER-284.5), in the order of the people sharing, with a person whose share is 0 recorded too; all recorded under their member IDs; and the form's split stored (LEDGER-287.4); tapping Add again before saving finishes still saves only one.

#### Scenario: not evenly divisible

- **WHEN** the form's currency is USD, and Brisbane has Taylor, Casey and Blake; the amount "100.01" and the title "Dinner" are typed, Casey pays, Blake, Taylor and Casey are selected to share, in that order, and Add is tapped
- **THEN** the form closes; a "Dinner" whose space is Brisbane is saved, 10001 USD, the payment is Casey's 10001, and the shares are, in order, Blake 3334, Taylor 3334, Casey 3333

#### Scenario: the payer not sharing

- **WHEN** the form's currency is USD, and Brisbane has Taylor, Casey and Blake; the amount "100.01" and the title "Dinner" are typed, Taylor pays, Casey and Blake are selected to share, in that order, and Add is tapped
- **THEN** the payment is Taylor's 10001, and the shares are, in order, Casey 5001, Blake 5000

#### Scenario: you neither pay nor share

- **WHEN** the form's currency is USD, and Brisbane has Taylor, Casey and Blake; the amount "100.01" and the title "Dinner" are typed, Casey pays, only Blake is selected to share, and Add is tapped
- **THEN** the expense is saved, and neither the payments nor the shares have Taylor

#### Scenario: two payers, neither filled in

- **WHEN** the form's currency is USD, the amount is "100.01", the title is "Dinner", the payers are Taylor and Casey, in that order, the two amount fields are empty, Blake is selected to share, and Add is tapped
- **THEN** the payments are, in order, Taylor's 5001 and Casey's 5000

#### Scenario: two payers, one filled in

- **WHEN** the form's currency is USD, the amount is "100.01", the title is "Dinner", the payers are Taylor and Casey, in that order, "Taylor (You) paid" is empty, "60" is filled in "Casey paid", Blake is selected to share, and Add is tapped
- **THEN** the payments are, in order, Taylor's 4001 and Casey's 6000

#### Scenario: a payer who pays 0 not recorded

- **WHEN** the form's currency is USD, the amount is "100.01", the title is "Dinner", the payers are Taylor and Casey, in that order, "0" is filled in "Taylor (You) paid", "Casey paid" is empty, Blake is selected to share, and Add is tapped
- **THEN** the payments are only Casey's 10001

#### Scenario: another payer filling up the amount

- **WHEN** the form's currency is USD, the amount is "100.01", the title is "Dinner", the payers are Taylor and Casey, in that order, "100.01" is filled in "Taylor (You) paid", "Casey paid" is empty, Blake is selected to share, and Add is tapped
- **THEN** the payments are only Taylor's 10001

#### Scenario: by percentage

- **WHEN** the form's currency is USD, the amount is "100.01", the title is "Dinner", Casey pays, the people sharing are Taylor and Casey, in that order, the split is By percentage, "70" and "30" are filled in, and Add is tapped
- **THEN** the payment is Casey's 10001, and the shares are, in order, Taylor 7001, Casey 3000

#### Scenario: by percentage, the extra goes to the largest remainder

- **WHEN** the form's currency is USD, the amount is "1.11", the title is "Dinner", the people sharing are Taylor and Casey, in that order, the split is By percentage, "55" and "45" are filled in, and Add is tapped
- **THEN** the shares are, in order, Taylor 61, Casey 50

#### Scenario: a person at 0 percent recorded too

- **WHEN** the form's currency is USD, the amount is "100.01", the title is "Dinner", the people sharing are Taylor and Casey, in that order, the split is By percentage, "100" is filled in "Taylor (You) percentage", "Casey percentage" is empty, and Add is tapped
- **THEN** the shares are, in order, Taylor 10001, Casey 0

#### Scenario: By amount, the Left over split evenly

- **WHEN** the form's currency is USD, the amount is "100.01", the title is "Dinner", Casey pays, the order of the people sharing is Taylor, Casey, Blake, the split is By amount, "20.01" is filled in "Taylor (You) amount", and Add is tapped
- **THEN** the payment is Casey's 10001, and the shares are, in order, Taylor 4668, Casey 2667, Blake 2666

#### Scenario: By amount, the Left over in proportion, a person with no amount recorded too

- **WHEN** the form's currency is USD, the amount is "100.01", the title is "Dinner", Casey pays, the order of the people sharing is Taylor, Casey, Blake, the split is By amount, "20" is filled in "Taylor (You) amount" and "10" in "Casey amount", the Left over split is set to In proportion, and Add is tapped
- **THEN** the shares are, in order, Taylor 6667, Casey 3334, Blake 0

#### Scenario: By amount, filled up

- **WHEN** the form's currency is USD, the amount is "100.01", the title is "Dinner", the people sharing are Taylor and Casey, in that order, the split is By amount, "70.01" and "30" are filled in, and Add is tapped
- **THEN** the shares are, in order, Taylor 7001, Casey 3000

#### Scenario: By item

- **WHEN** the form's currency is USD, the amount is "100.01", the title is "Dinner", Casey pays, the order of the people sharing is Taylor, Casey, Blake, the split is By item, "Wine" has the amount "30.01" and is for Taylor and Casey, another item with no name has the amount "12" and is for everyone, and Add is tapped
- **THEN** the payment is Casey's 10001, and the shares are, in order, Taylor 3834, Casey 3834, Blake 2333

#### Scenario: By item, a person given nothing recorded too

- **WHEN** the form's currency is USD, the amount is "100.01", the title is "Dinner", the order of the people sharing is Taylor, Casey, Blake, the split is By item, one item has the amount "100.01" and is for Taylor and Casey, and Add is tapped
- **THEN** the shares are, in order, Taylor 5001, Casey 5000, Blake 0

#### Scenario: an amount smaller than the number of people

- **WHEN** the form's currency is USD, the amount is "0.01", the title is "Dinner", Casey and Blake are selected to share, in that order, and Add is tapped
- **THEN** the shares are, in order, Casey 1, Blake 0

#### Scenario: tapping two times in a row

- **WHEN** Add is tapped two times in a row, the second time before saving finishes
- **THEN** only one more expense is added

### Requirement: LEDGER-55.5 Opening a group expense's Edit Expense

WHEN a group expense's Edit Expense is opened, the mobile app SHALL bring in this expense by LEDGER-16.1, with "Split with others" on and its group selected: the payers are, in the stored order, the people in its payments whose amount is not 0; the people sharing are, in the stored order, the people in its shares; the split is its split (LEDGER-287.4); when the split is By percentage, each percentage field brings in the number of that person's stored percentage, "0" brought in for 0 too; when the split is By amount, the share amount field of each person sharing with a stored amount brings in their stored amount turned into text by LEDGER-5.2, and the other people sharing's fields are empty; when the split is By item, each item is brought in in the stored order (LEDGER-287.4): its name field is its stored name, empty when it has none, its amount field is its stored amount turned into text by LEDGER-5.2, empty when the amount is 0, and the people it is for are those stored, or every person sharing when none are stored; under these two splits, the Left over split, who shares the Left over and each person's Left over percentage are those stored (LEDGER-287.4), and the Left over percentage fields bring in the stored numbers, "0" brought in for 0 too; what the stored split does not carry is the same as just after a group is selected (LEDGER-50.5): the other splits' fields are empty, there are no items when the split is not By item, every person sharing shares the Left over when who shares it is not stored, those fields are empty when no Left over percentages are stored, and the Left over split is Shared equally when the split is neither By amount nor By item; and disable the switch and "Group", so the group cannot be changed, and the expense cannot be made a personal expense. When this expense has no split (LEDGER-287.4), until the user selects an option in the Split list (LEDGER-282.3): while the form's amount and people sharing (in any order) are the same as what it stored when the form was opened, the form has no split; when either one differs, the form's split is Equally. When there are two or more payers, and the stored payments, leaving out those whose amount is 0, are the same as those calculated with every amount field empty (LEDGER-250.1), the fields are all empty; when they differ, each field brings in that payer's stored amount turned into text by LEDGER-5.2.

#### Scenario: bringing in

- **WHEN** Brisbane has Taylor, Casey and Blake; the Edit Expense of Brisbane's "Dinner" is opened: Casey paid, Blake, Taylor and Casey share it, in that order, and it was saved as Equally
- **THEN** the switch is on and disabled, "Group, Brisbane" is disabled, and it is "Paid by, Casey", "Split between, Everyone" and "Split, Equally"; in Split Between all three are marked as selected

#### Scenario: a member renamed

- **WHEN** after Casey, who paid Dinner, is renamed "Cass", Dinner's Edit Expense is opened
- **THEN** it is "Paid by, Cass"

#### Scenario: two payers, split evenly

- **WHEN** the name is "Taylor", and the Edit Expense of an expense of 10001 USD whose payments are Casey's 5001 and Taylor's 5000, in that order, is opened
- **THEN** it is "Paid by, Casey and Taylor (You)"; "Casey paid" and "Taylor (You) paid" are empty, with the placeholders "50.01" and "50.00"

#### Scenario: two payers with assigned amounts

- **WHEN** the name is "Taylor", and the Edit Expense of an expense of 10001 USD whose payments are Taylor's 4001 and Casey's 6000, in that order, is opened
- **THEN** it is "Paid by, Taylor (You) and Casey"; "Taylor (You) paid" is "40.01", and "Casey paid" is "60.00"

#### Scenario: the category list

- **WHEN** the category list is opened on the Edit Expense of Brisbane's Dinner
- **THEN** it lists Brisbane's categories

#### Scenario: a stored payment of 0

- **WHEN** the shared ledger's Dinner has had another phone's event applied that changed its payments to Casey's 10001 and Taylor's 0, in that order, and its Edit Expense is opened
- **THEN** it is "Paid by, Casey", there are no payer amount fields, and Save is disabled

#### Scenario: a stored payment of 0 between two payers

- **WHEN** the name is "Taylor", and the shared ledger's Dinner, 10001 USD, has had another phone's event applied that changed its payments to Casey's 5001, Blake's 0 and Taylor's 5000, in that order, and its Edit Expense is opened
- **THEN** it is "Paid by, Casey and Taylor (You)", the two fields are empty, with the placeholders Casey's "50.01" and Taylor's "50.00", and Save is disabled

#### Scenario: an expense split by percentage

- **WHEN** the name is "Taylor", and the Edit Expense of Dinner, 10001 USD, saved as By percentage, Taylor 70, Casey 30, is opened
- **THEN** it is "Split between, 2 people" and "Split, By percentage", "Taylor (You) percentage" is "70", "Casey percentage" is "30", there is no sentence starting with "The percentages add up to", and Save is disabled

#### Scenario: a percentage of 0

- **WHEN** the name is "Taylor", and the Edit Expense of Dinner, saved as By percentage, Taylor 100, with Casey's field empty, is opened
- **THEN** "Taylor (You) percentage" is "100", "Casey percentage" is "0", and Save is disabled

#### Scenario: an expense split By amount

- **WHEN** the name is "Taylor", Brisbane has Taylor, Casey and Blake, and the Edit Expense of Dinner, 10001 USD, saved as By amount, Taylor 20, Casey 10, Blake with no amount, the Left over In proportion, is opened
- **THEN** it is "Split between, Everyone" and "Split, By amount", "Taylor (You) amount" is "20.00", "Casey amount" is "10.00", "Blake amount" is empty, it is "Left over $70.01, In proportion", there is no "Between", and Save is disabled; when the split is set to By percentage, the three percentage fields are empty

#### Scenario: an expense split By amount, the Left over shared by only some

- **WHEN** the name is "Taylor", and the Edit Expense of Dinner, 10001 USD, saved as By amount, Taylor 20, the Left over Shared equally between Casey and Blake, is opened
- **THEN** it is "Left over $80.01, Shared equally" and "Between, 2 people", Casey and Blake are marked as selected in Shared Between and Taylor (You) is not; Save is disabled

#### Scenario: an expense split By amount, the Left over by percentage

- **WHEN** the name is "Taylor", Brisbane has Taylor, Casey and Blake, and the Edit Expense of Dinner, 10001 USD, saved as By amount, Taylor 20, the Left over By percentage, Taylor 100, Casey 0, Blake 0, is opened
- **THEN** it is "Left over $80.01, By percentage", the three Left over percentage fields are, in order, "100", "0" and "0", there is no sentence starting with "The percentages add up to", and Save is disabled

#### Scenario: an expense split By amount, filled up

- **WHEN** the Edit Expense of Dinner, 10001 USD, saved as By amount, Taylor 70.01, Casey 30, is opened; then the amount is changed to "110"
- **THEN** when it opens, the two fields are "70.01" and "30.00", there is no Left over row, and Save is disabled; after the amount is changed, it is "Left over $9.99, Shared equally" and "Between, Everyone"

#### Scenario: an expense split By item

- **WHEN** the name is "Taylor", Brisbane has Taylor, Casey and Blake, and the Edit Expense of Dinner, 10001 USD, saved as By item, "Wine" 30.01 for Taylor and Casey, another item with no name, 12, for everyone, the Left over In proportion, is opened
- **THEN** it is "Split between, Everyone" and "Split, By item"; "Item 1 name" is "Wine", "Item 1 amount" is "30.01", and it is "For, Taylor (You) and Casey"; "Item 2 name" is empty, with the placeholder "Item 2", "Item 2 amount" is "12.00", and it is "For, Everyone"; it is "Left over $58.00, In proportion", there is no "Between", and Save is disabled; when the split is set to By amount, the three share amount fields are empty, and it is still "Left over $100.01, In proportion"

#### Scenario: an expense split By item, the Left over shared by only some

- **WHEN** the name is "Taylor", and the Edit Expense of Dinner, 10001 USD, saved as By item, "Wine" 20 for Taylor only, the Left over Shared equally between Casey and Blake, is opened
- **THEN** it is "For, Taylor (You)", "Left over $80.01, Shared equally" and "Between, 2 people", Casey and Blake are marked as selected in Shared Between and Taylor (You) is not; Save is disabled

#### Scenario: an expense split By item, a named item whose amount is 0

- **WHEN** the Edit Expense of Dinner, 10001 USD, saved as By item, "Bread" with no amount, "Wine" 20, is opened
- **THEN** "Item 1 name" is "Bread", and "Item 1 amount" is empty; "Item 2 amount" is "20.00"; Save is disabled

#### Scenario: an expense split By item, the items adding up to exactly the amount

- **WHEN** the Edit Expense of Dinner, 10001 USD, saved as By item, "Wine" 70.01, "Steak" 30, is opened; then the amount is changed to "110"
- **THEN** when it opens, the amounts of the two items are "70.01" and "30.00", there is no Left over row, and Save is disabled; after the amount is changed, it is "Left over $9.99, Shared equally" and "Between, Everyone"

#### Scenario: an expense with no split

- **WHEN** the shared ledger's Dinner, 10001 USD, has had another phone's event applied that changed its shares to Taylor's 7001 and Casey's 3000, in that order, this phone has no split stored for it, and its Edit Expense is opened
- **THEN** it is "Split, not selected", there are no percentage fields and no share amount fields, and Save is disabled

### Requirement: LEDGER-56.8 Tapping Save saves the changes to a group expense

WHEN the user taps Save on a group expense's Edit Expense, the mobile app SHALL update the title, note, amount, category and date by LEDGER-21.2's rules, keep its ID, currency and group, change the payments to the amount each payer paid and the shares to each person sharing's share (LEDGER-284.5), each written as in LEDGER-54.3, and then close the form. For an expense of a group that is not a shared ledger, when the form has a split, the stored split is replaced with the form's split (LEDGER-287.4), and when the form has no split (LEDGER-55.5), the stored split is unchanged. For an expense that was already a shared ledger's when the form was opened (sync), only the values the form is to save that differ from the values stored when the form was opened are updated, and the others keep their stored values (SYNC-23.5): the amount, payments, shares and split count as one, the money unit; payments are compared without the stored payments whose amount is 0, and splits are compared on what LEDGER-59.5 names (the split, and the percentages, share amounts, items and Left over settings saving stores with it), so when only the split or the numbers stored with it changed and every share is unchanged, the money unit also counts as different, and the whole unit is updated together and written into the event (SYNC-23.5). When the money unit is updated, the expense's split is the form's split, and when the form has no split, the expense has no split. When the money unit is not different, the amount, payments, shares and the expense's split all keep the stored ones, and the form's are not saved: when another phone changed the money unit to another value while the form was open, what stays is the unit it changed to and the split that unit gives (LEDGER-288.3); the same holds for an expense with no split (LEDGER-287.4): when the user did not change the money unit, saving does not add a split to it, nor recalculate its shares. When the money unit is updated, the currency is the form's currency (LEDGER-16.1), even when another phone changed the expense's currency while the form was open.

#### Scenario: only the amount changed

- **WHEN** on Dinner, 10001 USD, paid by Casey, with the shares Blake, Taylor, Casey, in that order, the amount is changed to "100.00", and then Save is tapped
- **THEN** the payment is Casey's 10000, and the shares are, in order, Blake 3334, Taylor 3333, Casey 3333

#### Scenario: changing the payer

- **WHEN** on Dinner, 10001 USD, paid by Casey, with the shares Blake 3334, Taylor 3334, Casey 3333, in that order, the payer is changed to Taylor, and then Save is tapped
- **THEN** the payment is Taylor's 10001, and the shares are still, in order, Blake 3334, Taylor 3334, Casey 3333

#### Scenario: one more payer

- **WHEN** on Dinner, 10001 USD, paid by Casey, with the shares Blake 3334, Taylor 3334, Casey 3333, in that order, Taylor is also selected in Who Paid?, and then Save is tapped
- **THEN** the payments are, in order, Casey's 5001 and Taylor's 5000, and the shares are still, in order, Blake 3334, Taylor 3334, Casey 3333

#### Scenario: only the amount changed on an expense two payers paid evenly

- **WHEN** on Dinner, 10001 USD, whose payments are, in order, Casey's 5001 and Taylor's 5000, the amount is changed to "90", and then Save is tapped
- **THEN** the payments are, in order, Casey's 4500 and Taylor's 4500

#### Scenario: one person's amount changed on an expense with assigned amounts

- **WHEN** on Dinner, 10001 USD, whose payments are, in order, Taylor's 4001 and Casey's 6000, "Taylor (You) paid" is changed to "45.01" and "Casey paid" to "55", and then Save is tapped
- **THEN** the payments are, in order, Taylor's 4501 and Casey's 5500

#### Scenario: a newly selected person goes last

- **WHEN** on an expense of 10001 USD with the shares Blake and Taylor, in that order, Casey is also selected, and then Save is tapped
- **THEN** the shares are, in order, Blake 3334, Taylor 3334, Casey 3333

#### Scenario: removing and selecting again

- **WHEN** on Dinner, 10001 USD, with the shares Blake, Taylor, Casey, in that order, Blake is removed and selected again, the title is changed to "Supper", and then Save is tapped
- **THEN** the shares are, in order, Taylor 3334, Casey 3334, Blake 3333

#### Scenario: a shared ledger expense changed by another phone while the form is open

- **WHEN** Brisbane is a shared ledger, and while the Edit Expense of Dinner, 100.01 USD, paid by Casey, is open, another phone's event is applied that changes the note to "Window seat" and the amount to 90.00; the title on the form is changed to "Supper", and then Save is tapped
- **THEN** the form closes; Dinner's title is "Supper", its note "Window seat", its amount 9000, and its payment Casey's 9000: the amount and the note the form did not change were not saved back

#### Scenario: another phone changed the currency while the form is open

- **WHEN** Brisbane is a shared ledger, and while the Edit Expense of Dinner, 100.01 USD, paid by Casey, is open, another phone's event is applied that changes the amount to 9000 JPY; the amount on the form is changed to "120.00", and then Save is tapped
- **THEN** the form closes; Dinner's amount is 12000 USD, and its payment Casey's 12000: what is saved is the currency the form showed

#### Scenario: a stored payment of 0, only the title changed

- **WHEN** a shared ledger's Dinner has had another phone's event applied that changes the payments to Casey's 10001 and Taylor's 0, in that order; on its Edit Expense, only the title is changed to "Supper", and then Save is tapped
- **THEN** the event written carries only the title, and the stored payments are still, in order, Casey's 10001 and Taylor's 0

#### Scenario: a stored payment of 0, only the people sharing changed

- **WHEN** on the same Dinner, with the shares Blake, Taylor and Casey, in that order, Blake is removed in Split Between on its Edit Expense, and Save is tapped; afterwards its Edit Expense is opened again, only the title is changed to "Supper", and Save is tapped
- **THEN** the first event written carries the money unit, with only Casey's payment of 10001 and the shares Taylor 5001, Casey 5000, in that order, and the stored payments are also only Casey's 10001; the second event written carries only the title

#### Scenario: changed to by percentage

- **WHEN** on Dinner, 10001 USD, with the shares Taylor 5001 and Casey 5000, in that order, the split is set to By percentage, "70" and "30" are filled in, and then Save is tapped
- **THEN** the shares are, in order, Taylor 7001, Casey 3000; when its Edit Expense is opened again, it is "Split, By percentage", and the fields are "70" and "30"

#### Scenario: only the amount changed on an expense split by percentage

- **WHEN** on Dinner, 10001 USD, saved as By percentage, Taylor 70, Casey 30, the amount is changed to "90", and then Save is tapped
- **THEN** the shares are, in order, Taylor 6300, Casey 2700; when it is opened again, the fields are still "70" and "30"

#### Scenario: back to Equally

- **WHEN** on Dinner, 10001 USD, saved as By percentage, Taylor 70, Casey 30, the split is set to Equally, and then Save is tapped
- **THEN** the shares are, in order, Taylor 5001, Casey 5000; when it is opened again, it is "Split, Equally", and when the split is set to By percentage, the two fields are both empty

#### Scenario: only the split changed, the shares unchanged

- **WHEN** Brisbane is a shared ledger; on Dinner, 10000 USD, with the shares Taylor 5000 and Casey 5000, in that order, the split is set to By percentage, "50" and "50" are filled in, and then Save is tapped
- **THEN** the form closes, and the event written carries only the money unit, with the shares still Taylor 5000 and Casey 5000, in that order, and the split By percentage, 50 and 50 (SYNC-23.5); when it is opened again, it is "Split, By percentage", and the fields are "50" and "50"

#### Scenario: changed to By amount

- **WHEN** on Dinner, 10001 USD, with the shares Taylor 5001 and Casey 5000, in that order, the split is set to By amount, "20.01" is filled in "Taylor (You) amount", and then Save is tapped
- **THEN** the shares are, in order, Taylor 6001, Casey 4000; when its Edit Expense is opened again, it is "Split, By amount", "Taylor (You) amount" is "20.01", "Casey amount" is empty, and it is "Left over $80.00, Shared equally"

#### Scenario: only the amount changed on an expense split By amount

- **WHEN** on Dinner, 10001 USD, saved as By amount, Taylor 20, Casey 10, Blake with no amount and the Left over In proportion, the amount is changed to "90", and then Save is tapped
- **THEN** the shares are, in order, Taylor 6000, Casey 3000, Blake 0; when it is opened again, the two fields are still "20.00" and "10.00", and it is "Left over $60.00, In proportion"

#### Scenario: only changed to By amount, the shares unchanged

- **WHEN** Brisbane is a shared ledger; on Dinner, 10000 USD, with the shares Taylor 5000 and Casey 5000, in that order, the split is set to By amount, "50" and "50" are filled in, and then Save is tapped
- **THEN** the form closes, and the event written carries only the money unit, with the shares still Taylor 5000 and Casey 5000, in that order, and the split By amount, its two rows 5000 and 5000; when it is opened again, it is "Split, By amount", and the fields are "50.00" and "50.00"

#### Scenario: only the Left over split changed, the shares unchanged

- **WHEN** Brisbane is a shared ledger; Dinner, 10000 USD, is saved as By amount, Taylor 20, Casey 20, the Left over Shared equally, with the shares Taylor 5000 and Casey 5000, in that order; the Left over split is set to In proportion, and then Save is tapped
- **THEN** Save can be tapped; the form closes, the event written carries only the money unit, the shares are still Taylor 5000 and Casey 5000, in that order, and the split's rest is in proportion; when it is opened again, it is "Left over $60.00, In proportion"

#### Scenario: changed to By item

- **WHEN** on Dinner, 10001 USD, with the shares Taylor 5001 and Casey 5000, in that order, the split is set to By item, an item with the name "Wine" and the amount "20.01", for Taylor only, is added, and then Save is tapped
- **THEN** the shares are, in order, Taylor 6001, Casey 4000; when its Edit Expense is opened again, it is "Split, By item", "Item 1 name" is "Wine", "Item 1 amount" is "20.01", and it is "For, Taylor (You)" and "Left over $80.00, Shared equally"

#### Scenario: only the amount changed on an expense split By item

- **WHEN** on Dinner, 10001 USD, saved as By item, with "Wine" 20 for Taylor and Casey, "Steak" 15 for Taylor only, and the Left over In proportion, shared by Taylor, Casey and Blake, the amount is changed to "90", and then Save is tapped
- **THEN** the shares are, in order, Taylor 6429, Casey 2571, Blake 0; when it is opened again, the two items are still "Wine" with "20.00" and "Steak" with "15.00", and it is "Left over $55.00, In proportion"

#### Scenario: only an item's name changed, the shares unchanged

- **WHEN** Brisbane is a shared ledger; Dinner, 10001 USD, is saved as By item, with "Wine" 20 for Taylor only; "Item 1 name" is changed to "Red wine", and then Save is tapped
- **THEN** Save can be tapped; the form closes, the event written carries only the money unit, the shares are unchanged, and the name of the split's row is "Red wine"; when it is opened again, "Item 1 name" is "Red wine", and the item on the details screen is also "Red wine"

#### Scenario: only one item split into two, the shares unchanged

- **WHEN** Brisbane is a shared ledger; Dinner, 10000 USD, is saved as By item, with one item whose amount is 40, shared between Taylor and Casey, and the shares Taylor 5000, Casey 5000, in that order; that item's amount is changed to "20", another item whose amount is "20", for everyone, is added, and then Save is tapped
- **THEN** the form closes, the event written carries only the money unit, the shares are still Taylor 5000 and Casey 5000, in that order, and the split has two rows, each 2000; when it is opened again, there are two items, each with the amount "20.00"

#### Scenario: stored shares not even, only the title changed

- **WHEN** a shared ledger's Dinner, 10001 USD, has had another phone's event applied that changes the shares to Taylor's 7001 and Casey's 3000, in that order, and this phone has no split stored for it; on its Edit Expense, only the title is changed to "Supper", and then Save is tapped
- **THEN** the event written carries only the title, and the stored shares are still, in order, Taylor's 7001 and Casey's 3000; when it is opened again, it is still "Split, not selected"

#### Scenario: stored shares not even, only the payer changed

- **WHEN** a shared ledger's Dinner, 10001 USD, has had another phone's event applied that changes the shares to Taylor's 7001 and Casey's 3000, in that order, and this phone has no split stored for it; on its Edit Expense, only the payer is changed to Taylor, and then Save is tapped
- **THEN** the event written carries the money unit, the payment is Taylor's 10001, and the shares are still, in order, Taylor's 7001 and Casey's 3000

#### Scenario: stored shares not even, the amount changed

- **WHEN** a shared ledger's Dinner, 10001 USD, has had another phone's event applied that changes the shares to Taylor's 7001 and Casey's 3000, in that order, and this phone has no split stored for it; on its Edit Expense, the amount is changed to "90", and then Save is tapped
- **THEN** the shares are, in order, Taylor 4500, Casey 4500; when it is opened again, it is "Split, Equally"

#### Scenario: only the percentages changed, the shares unchanged

- **WHEN** Brisbane is a shared ledger; on Dinner, 1 USD, saved as By percentage, Taylor 70, Casey 30, with the shares Taylor 1 and Casey 0, in that order, the two fields are changed to "80" and "20", and then Save is tapped
- **THEN** Save can be tapped; the form closes, the event written carries only the money unit, the shares are still Taylor 1 and Casey 0, in that order, and the split's percentages are 80 and 20; when it is opened again, the fields are "80" and "20"

#### Scenario: another phone changed the shares while the form is open, only the title changed

- **WHEN** Brisbane is a shared ledger, and while the Edit Expense of Dinner, 10001 USD, saved as By percentage, Taylor 70, Casey 30, is open, another phone's event is applied that changes the shares to Taylor's 5001 and Casey's 5000, in that order; the title on the form is changed to "Supper", and then Save is tapped
- **THEN** the event written carries only the title, and the shares are still, in order, Taylor 5001, Casey 5000; when it is opened again, it is "Split, Equally", and when the split is set to By percentage, the two fields are both empty

#### Scenario: another phone changed the amount while the form is open, the form has no split, only the title changed

- **WHEN** a shared ledger's Dinner, 10001 USD, has the stored shares Taylor's 7001 and Casey's 3000, in that order, and this phone has no split stored for it; while its Edit Expense is open, another phone's event is applied that changes the amount to 9000 and the shares to Taylor 4500 and Casey 4500, and then Manage Categories is opened and closed, and the form rereads this expense
- **THEN** the form is still "Split, not selected", the shares in RESULT are still $70.01 and $30.00, and Save cannot be tapped; after the title is changed to "Supper" and Save is tapped, the event written carries only the title, the stored amount is still 9000, and the shares are still, in order, Taylor 4500, Casey 4500

#### Scenario: another phone changed only the payer while the form is open, only the title changed

- **WHEN** Brisbane is a shared ledger, and while the Edit Expense of Dinner, 10001 USD, saved as By percentage, Taylor 70, Casey 30, paid by Casey, is open, another phone's event is applied that changes the money unit to 10001 USD, Taylor paying 10001, and the shares still Taylor 7001, Casey 3000, in that order; the title is changed to "Supper", and then Save is tapped
- **THEN** the event written carries only the title, the stored payer is Taylor, and the shares are still, in order, Taylor 7001, Casey 3000; when it is opened again, it is "Split, not selected"

#### Scenario: another phone removed the split while the form is open, only the title changed

- **WHEN** Brisbane is a shared ledger, and while the Edit Expense of Dinner, 10001 USD, saved as By percentage, Taylor 70, Casey 30, paid by Casey, is open, another phone's event is applied that changes the money unit to one whose amount, currency, payments and shares are all the same as the stored ones, carrying no split; the title is changed to "Supper", and then Save is tapped
- **THEN** the event written carries only the title, and the shares are still, in order, Taylor 7001, Casey 3000; when it is opened again, it is "Split, not selected"

#### Scenario: another phone changed the split while the form is open, only the title changed

- **WHEN** Brisbane is a shared ledger, and while the Edit Expense of Dinner, 10001 USD, saved as By percentage, Taylor 70, Casey 30, paid by Casey, is open, another phone's event is applied that changes the money unit to one whose amount, currency, payments and shares are all the same as the stored ones, carrying the split By amount, Taylor 70.01, Casey 30; the title is changed to "Supper", and then Save is tapped
- **THEN** the event written carries only the title, and the shares are still, in order, Taylor 7001, Casey 3000; when it is opened again, it is "Split, By amount", and the fields are "70.01" and "30.00"

#### Scenario: another phone changed the money unit while the form is open, and this save changes the amount

- **WHEN** Brisbane is a shared ledger, and while the Edit Expense of Dinner, 10001 USD, saved as By percentage, Taylor 70, Casey 30, paid by Casey, is open, another phone's event is applied that changes the money unit to 9000 USD, Casey paying 9000, and the shares Taylor 4500, Casey 4500, in that order; the amount on the form is changed to "120.00", and then Save is tapped
- **THEN** the event written carries the money unit: the amount is 12000, the payment is Casey's 12000, and the shares are, in order, Taylor 8400, Casey 3600; when it is opened again, it is "Split, By percentage", and the fields are "70" and "30"

#### Scenario: a group that is not a shared ledger, only the split changed

- **WHEN** Tokyo is not a shared ledger; on its Dinner, 10000 USD, with the shares Taylor 5000 and Dana 5000, in that order, the split is set to By percentage, "50" and "50" are filled in, and then Save is tapped
- **THEN** the form closes, no event is written, and the shares are still Taylor 5000 and Dana 5000, in that order; when it is opened again, it is "Split, By percentage", and the fields are "50" and "50"

### Requirement: LEDGER-57.2 Changing a personal expense into a group expense

WHEN the user turns on "Split with others" on a personal expense's Edit Expense, selects the group, payers, people sharing and split, and taps Save, the mobile app SHALL save this expense, by LEDGER-56.8's rules, as an expense belonging to the selected group, with each person sharing's share the form calculates as the shares (LEDGER-284.5), keep its ID and currency, and then close the form.

#### Scenario: changed into a group expense

- **WHEN** "Coffee run", 875 USD, in the personal space's Food & Dining, is changed into a Brisbane expense paid by Taylor, with the people sharing Taylor and Casey, in that order, and Save is tapped
- **THEN** there is still only this one expense, its ID is unchanged, its space is Brisbane, the payment is Taylor's 875, the shares are, in order, Taylor 438, Casey 437, and the category is Brisbane's Food & Dining

#### Scenario: by percentage

- **WHEN** "Coffee run", 875 USD, is changed into a Brisbane expense paid by Taylor, with the people sharing Taylor and Casey, in that order, the split is set to By percentage, "70" and "30" are filled in, and Save is tapped
- **THEN** the shares are, in order, Taylor 613, Casey 262; when it is opened again, it is "Split, By percentage"

#### Scenario: opened again

- **WHEN** afterwards its Edit Expense is opened again
- **THEN** "Split with others" is on and disabled

### Requirement: LEDGER-58.1 Stores the order of the people sharing

The mobile app SHALL keep in the local data the order of the people sharing a group expense, and after the app is relaunched, Edit Expense and the details screen still follow this order (LEDGER-55.5, 56.8, 66.6).

#### Scenario: reading back a stored expense

- **WHEN** Dinner, 10001 USD, is saved with the shares Blake, Taylor, Casey, in that order, and the app is relaunched
- **THEN** the stored Dinner's shares are, in order, Blake, Taylor, Casey

#### Scenario: changing the amount after relaunching

- **WHEN** after Dinner, 10001 USD, is saved with the shares Blake, Taylor, Casey, in that order, and the app is relaunched, Dinner's amount is changed to "100.00", and Save is tapped
- **THEN** the shares are, in order, Blake 3334, Taylor 3333, Casey 3333

### Requirement: LEDGER-287.4 Stores the split

The mobile app SHALL keep in the local data a group expense's split, storing only the kind selected on the form and the numbers that go with it: when the split is By percentage, with each person sharing's percentage; when the split is By amount, with the amounts of the people sharing whose share amount is greater than 0 (LEDGER-291.1) and the Left over settings; when the split is By item, with the items (LEDGER-300.1) and the Left over settings, the items in the form's order, each with its name, its amount and the people it is for (LEDGER-301.1), where an item with no name stores no name, an item for every person sharing stores no people of its own, and an item with no name whose amount is 0 is not stored. The Left over settings are the Left over split (LEDGER-293.2), with, when it is Shared equally, the people sharing the Left over (LEDGER-294.1), no people stored when every person sharing shares it, and, when it is By percentage, each person sharing's Left over percentage (LEDGER-295.1); when, at saving, the assigned amounts add up to the expense's amount and nothing is left over, the Left over split stored is Shared equally, shared by everyone, whatever the form still holds. What is not selected is not stored: an expense saved as Equally keeps no numbers typed in the percentage fields and share amount fields, and no items; one saved as By percentage keeps no share amounts, items or Left over settings; one saved as By amount keeps no By percentage percentages and no items; one saved as By item keeps no By percentage percentages and no share amounts; nor are the people and percentages of the Left over splits not selected kept; for a person sharing whose share amount is 0, "0" filled in is the same as left empty, and neither stores an amount. After the app is relaunched, Edit Expense (LEDGER-55.5) and the details screen (LEDGER-66.6) follow the stored split. A group expense with no stored split has the split Equally when its stored shares are the result of splitting its amount evenly by LEDGER-6.1 in the order of the people sharing; when they are not, it has no split: the details screen does not say how it was split (LEDGER-66.6), and Edit Expense follows LEDGER-55.5. For a group that is not a shared ledger, the split is stored only on this phone. A shared ledger expense's split is synced to the other members (sync): when this phone saves, it writes the split, with its percentages, share amounts, items and Left over settings, into the event's money unit (SYNC-22.3, SYNC-23.5, SYNC-435.1), and it also records it when the group becomes a shared ledger (SYNC-436.1), with Equally not written; on every phone, the expense's split is the one its money unit gives (SYNC-391.2), so the other members' phones show the same split and the same numbers on Edit Expense and the details screen, and the other members can go on changing it; when the money unit received carries no split, whether its shares are the result of an even split decides it, as above.

#### Scenario: relaunching

- **WHEN** Dinner is saved as By percentage, Taylor 70, Casey 30, the app is relaunched, and its Edit Expense is opened
- **THEN** it is "Split, By percentage", and the fields are "70" and "30"

#### Scenario: only the kind selected is stored

- **WHEN** on New Expense, the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, in that order, the split is set to By percentage, "70" and "30" are filled in, Equally is selected again, and Add is tapped; then this expense's Edit Expense is opened
- **THEN** the shares are, in order, Taylor 5001, Casey 5000; it is "Split, Equally", and when the split is set to By percentage, the two fields are both empty

#### Scenario: shared ledger

- **WHEN** Brisbane is a shared ledger, and Dinner, 10001 USD, By percentage, Taylor 70, Casey 30, paid by Casey, is added
- **THEN** in the event written, the shares are, in order, Taylor 7001, Casey 3000, and the money unit carries the split: the way By percentage, the people sharing Taylor and Casey, in that order, and the percentages 70 and 30 (SYNC-435.1)

#### Scenario: By amount, relaunching

- **WHEN** Dinner, 10001 USD, is saved as By amount, Taylor 20, Casey 10, Blake not filled in, and the Left over Shared equally, shared by Casey and Blake; the app is relaunched, and its Edit Expense is opened
- **THEN** it is "Split, By amount", the three fields are, in order, "20.00", "10.00" and empty, and it is "Left over $70.01, Shared equally" and "Between, 2 people"

#### Scenario: By amount, only the Left over split selected is stored

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the name is "Taylor", Casey and Blake are added to Brisbane in that order, and on New Expense, the amount is "100.01", the title is "Dinner", Brisbane is selected, the split is set to By amount, "20" is filled in "Taylor (You) amount", Blake is removed in Shared Between, the Left over split is set to By percentage with "50", "30" and "20" filled in, and then set to In proportion, and Add is tapped; then this expense's Edit Expense is opened
- **THEN** it is "Left over $80.01, In proportion"; when the Left over split is set to Shared equally, it is "Between, Everyone", and when it is set to By percentage, the three Left over percentage fields are all empty

#### Scenario: By amount, no Left over settings kept when filled up

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, the name is "Taylor", Casey and Blake are added to Brisbane in that order, the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, in that order, and the split is By amount; "70.01" is filled in "Taylor (You) amount", the Left over split is set to In proportion, then "30" is filled in "Casey amount", and Add is tapped; then this expense's Edit Expense is opened, and the amount is changed to "110"
- **THEN** it is "Left over $9.99, Shared equally" and "Between, Everyone"

#### Scenario: By amount, 0 filled in is the same as empty

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, the form's currency is USD, and on New Expense, the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By amount, "20" is filled in "Taylor (You) amount" and "0" in "Casey amount", and Add is tapped; then this expense's Edit Expense is opened
- **THEN** "Taylor (You) amount" is "20.00", and "Casey amount" is empty

#### Scenario: By amount, shared ledger

- **WHEN** Brisbane is a shared ledger, and Dinner, 10001 USD, By amount, Taylor 70.01, Casey 30, paid by Casey, is added
- **THEN** in the event written, the shares are, in order, Taylor 7001, Casey 3000, and the money unit carries the split: the way By amount, the rows, in order, 7001 for Taylor and 3000 for Casey, and the rest split evenly, with no one listed

#### Scenario: By item, relaunching

- **WHEN** the name is "Taylor", and Dinner, 10001 USD, is saved as By item, with "Wine" 30.01 for Taylor and Casey, another item with no name, 12, for everyone, and the Left over In proportion; the app is relaunched, and its Edit Expense is opened
- **THEN** it is "Split, By item"; the first item is "Wine", "30.01" and "For, Taylor (You) and Casey", and the second's name field is empty, its amount is "12.00", and it is "For, Everyone"; it is "Left over $58.00, In proportion"

#### Scenario: By item, items not filled in are not stored

- **WHEN** the form's currency is USD, Brisbane has Taylor, Casey and Blake, and on New Expense, the amount is "100.01", the title is "Dinner", Brisbane is selected, the split is set to By item, three items are added, "20" is filled in only the second's amount field, and Add is tapped; then this expense's Edit Expense is opened
- **THEN** there is only one item; "Item 1 name" is empty, and "Item 1 amount" is "20.00"

#### Scenario: By item, an item with a name and no amount is stored too

- **WHEN** Brisbane has Taylor, Casey and Blake, and on New Expense, the amount is "100.01", the title is "Dinner", Brisbane is selected, the split is set to By item, an item with the name "Bread" and the amount left empty is added, then an item with the amount "0" and no name, and Add is tapped; then this expense's Edit Expense is opened
- **THEN** there is only one item; "Item 1 name" is "Bread", and "Item 1 amount" is empty

#### Scenario: By item, only the kind selected is stored

- **WHEN** Brisbane has Taylor, Casey and Blake, and on New Expense, the amount is "100.01", the title is "Dinner", Brisbane is selected, the split is set to By item, an item whose amount is "30" is added, Equally is selected again, and Add is tapped; then this expense's Edit Expense is opened
- **THEN** it is "Split, Equally", and when the split is set to By item, there are no items

#### Scenario: By item, no Left over settings kept when the items use up the amount

- **WHEN** the phone's first preferred language and region are English (United States), the form's currency is USD, Brisbane has Taylor, Casey and Blake, the amount is "100.01", the title is "Dinner", Brisbane is selected, and the split is By item; an item whose amount is "70.01" is added, the Left over split is set to In proportion, then an item whose amount is "30" is added, and Add is tapped; then this expense's Edit Expense is opened, and the amount is changed to "110"
- **THEN** it is "Left over $9.99, Shared equally" and "Between, Everyone"

#### Scenario: By item, shared ledger

- **WHEN** Brisbane is a shared ledger, and Dinner, 10001 USD, By item, "Wine" 70.01 for Taylor only and "Steak" 30 for Casey only, paid by Casey, is added
- **THEN** in the event written, the shares are, in order, Taylor 7001, Casey 3000, and the money unit carries the split: the way By item, the rows, in order, 7001, for Taylor, "Wine", and 3000, for Casey, "Steak", and the rest split evenly, with no one listed

#### Scenario: Equally, shared ledger

- **WHEN** Brisbane is a shared ledger, and Dinner, 10001 USD, split evenly between Taylor and Casey, paid by Casey, is added
- **THEN** in the event written, the shares are, in order, Taylor 5001, Casey 5000, and the money unit carries no split; after another phone applies it, Dinner's Edit Expense is "Split, Equally"

### Requirement: LEDGER-288.3 When the money unit changes to another value, the split goes with it

WHEN a shared ledger expense's money unit (sync) changes to another value (any difference in the amount, currency, payments or shares, or these four the same and only the split the money unit carries different: added, removed or changed, SYNC-14.2), and not by the user saving the form on this phone (LEDGER-54.3, 56.8), but by applying another phone's event or a snapshot (SYNC-127.3), by rolling back this phone's own rejected change (SYNC-351.1), or by the user tapping Use Mine to save your unit back (LEDGER-154.1), the mobile app SHALL make the expense's split the one the unit it changed to gives (sync's SYNC-391.2): when that unit carries a split this app wrote (SYNC-435.1), Edit Expense (LEDGER-55.5) and the details screen (LEDGER-66.6) show that split and its numbers; when it carries none, or carries one this app did not write, the split is Equally when the shares are the result of an even split, and there is no split when they are not (LEDGER-287.4). The split this phone had stored for it is not kept, nor is one not sent yet (SYNC-437.1): a split belongs to the money unit it was saved with (ADR-0058), and the money unit changes as a whole, never leaving one phone's shares with another phone's split. Use Mine saves back your unit, with the split you wrote at that save, so that split comes back; when a rejected change is rolled back, what comes back is the unit received and its split. When the money unit's value does not change, the expense's split does not change: when the event applied changes something else only, when the event applied is one this phone wrote itself, or when another phone's money unit did not replace this phone's in the merge.

#### Scenario: another phone changed the amount

- **WHEN** Brisbane is a shared ledger; after this phone saves Dinner, 10001 USD, as By percentage, Taylor 70, Casey 30, another phone's event is applied that changes the money unit to 9000 USD, Casey paying 9000, and the shares Taylor 4500, Casey 4500, in that order, carrying no split
- **THEN** HOW IT WAS SPLIT on Dinner's details screen is "Split" and "Equally", with no percentages; its Edit Expense is "Split, Equally", and when the split is set to By percentage, the two fields are both empty

#### Scenario: another phone changed the amount and the split

- **WHEN** for the same Dinner, the event applied is another phone's that changes the money unit to 9000 USD, Casey paying 9000, and the shares Taylor 5400, Casey 3600, in that order, and it carries the split By percentage, Taylor 60, Casey 40
- **THEN** HOW IT WAS SPLIT on the details screen is "By percentage", "60%" and "40%"; Edit Expense is "Split, By percentage", and the fields are "60" and "40"

#### Scenario: another phone changed only the payer, carrying no split

- **WHEN** for the same Dinner, the event applied is another phone's that changes the money unit to 10001 USD, Taylor paying 10001, and the shares still Taylor 7001, Casey 3000, in that order, carrying no split
- **THEN** the details screen has no "HOW IT WAS SPLIT", and SPLIT is still "$70.01" and "$30.00"; Edit Expense is "Split, not selected", and the shares in RESULT are still "$70.01" and "$30.00" (LEDGER-284.5)

#### Scenario: another phone changed only the payer, carrying the same split

- **WHEN** Brisbane is a shared ledger; for Dinner, 10001 USD, which this phone saved as By percentage, Taylor 70, Casey 30, with the shares Taylor 7001, Casey 3000, in that order, the event applied is another phone's that changes the payer to Taylor, with the shares and the split the same as this phone wrote
- **THEN** HOW IT WAS SPLIT on the details screen is still "By percentage", "70%" and "30%"; Edit Expense is still "Split, By percentage", and the fields are "70" and "30"

#### Scenario: an expense split By amount, another phone changed only the payer, carrying no split

- **WHEN** Brisbane is a shared ledger; after this phone saves Dinner, 10001 USD, as By amount, Taylor 70.01, Casey 30, paid by Casey, another phone's event is applied that changes the money unit to 10001 USD, Taylor paying 10001, and the shares still Taylor 7001, Casey 3000, in that order, carrying no split
- **THEN** the details screen has no "HOW IT WAS SPLIT"; Edit Expense is "Split, not selected", with no share amount fields; when the split is set to By amount, the two fields are both empty

#### Scenario: an expense split By item, another phone changed the amount

- **WHEN** Brisbane is a shared ledger; after this phone saves Dinner, 10001 USD, as By item, "Wine" 70.01 for Taylor only and "Steak" 30 for Casey only, another phone's event is applied that changes the money unit to 9000 USD, Casey paying 9000, and the shares Taylor 4500, Casey 4500, in that order, carrying no split
- **THEN** HOW IT WAS SPLIT on the details screen is "Split" and "Equally", with no "Wine" or "Steak"; its Edit Expense is "Split, Equally", and when the split is set to By item, there are no items

#### Scenario: another phone changed only the split

- **WHEN** the name is "Taylor", and for that Dinner saved as By percentage, Taylor 70, Casey 30, the event applied is another phone's that changes the money unit to one whose amount, currency, payments and shares are all the same as the stored ones (10001 USD, Casey paying 10001, the shares Taylor 7001, Casey 3000, in that order), and the split it carries is the way By amount, the rows 7001 for Taylor and 3000 for Casey, and the rest split evenly, with no one listed
- **THEN** SPLIT on the details screen is still "$70.01" and "$30.00", and HOW IT WAS SPLIT is "Split", "By amount", "Taylor (You)", "$70.01", "Casey", "$30.00", with no percentages; Edit Expense is "Split, By amount", the fields are "70.01" and "30.00", and when the split is set to By percentage, the two fields are both empty

#### Scenario: another phone only removed the split

- **WHEN** for the same Dinner, the event applied is another phone's that changes the money unit to one whose amount, currency, payments and shares are all the same as the stored ones (10001 USD, Casey paying 10001, the shares Taylor 7001, Casey 3000, in that order), carrying no split
- **THEN** the details screen has no "HOW IT WAS SPLIT", and SPLIT is still "$70.01" and "$30.00"; Edit Expense is "Split, not selected"

#### Scenario: another phone changed only the title

- **WHEN** Brisbane is a shared ledger; for Dinner, 10001 USD, which this phone saved as By percentage, Taylor 70, Casey 30, with the shares Taylor 7001, Casey 3000, in that order, the event applied is another phone's that changes the title to "Supper"
- **THEN** HOW IT WAS SPLIT on the details screen is still By percentage, and Edit Expense is still "Split, By percentage", with the fields "70" and "30"

#### Scenario: this phone's own event

- **WHEN** Brisbane is a shared ledger; for Dinner, 10001 USD, which this phone saved as By percentage, Taylor 70, Casey 30, with the shares Taylor 7001, Casey 3000, in that order, after this phone writes its event and uploads it, it receives the same event back
- **THEN** Edit Expense is still "Split, By percentage", and the fields are "70" and "30"

#### Scenario: another phone's money unit is older

- **WHEN** Brisbane is a shared ledger; for Dinner, 10001 USD, which this phone saved as By percentage, Taylor 70, Casey 30, with the shares Taylor 7001, Casey 3000, in that order, an event another phone wrote before this phone saved, changing the amount to 90.00, is applied, and after the merge the money unit is still this phone's
- **THEN** the shares are still, in order, Taylor 7001, Casey 3000, and Edit Expense is still "Split, By percentage", with the fields "70" and "30"

#### Scenario: a snapshot

- **WHEN** for the same Dinner, this phone applies a snapshot in which its money unit is 9000 USD, written by another phone, with the shares Taylor 6000, Casey 3000, in that order; or the same unit also carries the split By amount, Taylor 60, Casey 30
- **THEN** in the former, the details screen has no "HOW IT WAS SPLIT", and Edit Expense is "Split, not selected"; in the latter, Edit Expense is "Split, By amount", and the fields are "60.00" and "30.00"

#### Scenario: rolling back a rejected change

- **WHEN** this phone saves Dinner, 10001 USD, as By percentage, Taylor 70, Casey 30, and the event has been uploaded; then the percentages are changed to "60" and "40" and saved, and this change is rejected and rolled back (SYNC-351.1)
- **THEN** the shares are again, in order, Taylor 7001, Casey 3000; HOW IT WAS SPLIT on the details screen is again "By percentage", "70%" and "30%", and Edit Expense is "Split, By percentage", with the fields "70" and "30"

#### Scenario: Use Mine

- **WHEN** you saved Dinner, 10001 USD, shared by Taylor and Casey, as By percentage, Taylor 70, Casey 30; afterwards an event from another phone that had not seen it, changing the amount to 90.00, is applied, and "Use Mine" is tapped on the details screen
- **THEN** before the tap, HOW IT WAS SPLIT on the details screen is "Split" and "Equally"; after the tap, the shares are again, in order, Taylor 7001, Casey 3000, HOW IT WAS SPLIT is "By percentage", "70%" and "30%", and Edit Expense is "Split, By percentage", with the fields "70" and "30"

#### Scenario: saved once while it needs review, then Use Mine

- **WHEN** you saved Dinner, 10001 USD, split evenly between Blake, Taylor and Casey, as By percentage, Blake 50, Taylor 25, Casey 25; afterwards an event from another phone that had not seen it, changing the amount to 90.00, 3000 each, is applied; on Edit Expense ("Split, Equally"), only the title is changed to "Supper" and Save is tapped, and then "Use Mine" is tapped on the details screen
- **THEN** the shares are again, in order, Blake 5001, Taylor 2500, Casey 2500, Edit Expense is "Split, By percentage", the fields are "50", "25" and "25", and the shares in RESULT are "$50.01", "$25.00" and "$25.00"

#### Scenario: a split this app did not write

- **WHEN** for that Dinner saved as By percentage, Taylor 70, Casey 30, the event applied is another phone's that changes the money unit to one whose amount, currency, payments and shares are all the same as the stored ones (10001 USD, Casey paying 10001, the shares Taylor 7001, Casey 3000, in that order), carrying a split with the way Equally
- **THEN** the details screen has no "HOW IT WAS SPLIT", Edit Expense is "Split, not selected", and the shares in RESULT are still "$70.01" and "$30.00"

### Requirement: LEDGER-59.5 The split fields are form fields too

The mobile app SHALL count the form as having changes (LEDGER-20.1, 23.1, 24.1) when any one of these differs from when the form was opened: "Split with others", the group, the payers (in any order), the amount any payer pays (LEDGER-250.1), the people sharing (in any order), the share of any person sharing (LEDGER-284.5), the split (no split and Equally count as different too), any person sharing's percentage when the split is By percentage (LEDGER-283.2), and, when the split is By amount or By item, anything saving stores with it (LEDGER-287.4: under By amount, anyone's share amount; under By item, how many items are stored and any item's name, amount or the people it is for; the Left over split; who shares the Left over when it is Shared equally; anyone's Left over percentage when it is By percentage); it also counts when a payer's field has text that is not an amount filled in (LEDGER-249.1), when the split is By percentage and a percentage field has text that is not a percentage filled in, and when the split is By amount and a share amount field has text that is not an amount filled in (LEDGER-291.1), the split is By item and an item's amount field has text that is not an amount filled in (LEDGER-300.1), or a Left over percentage field shown has text that is not a percentage filled in (LEDGER-295.1); and, while the expense is being saved, make the switch, "Group", "Paid by", the payers' amount fields (LEDGER-249.1), "Split between", "Split", the percentage fields, the share amount fields, each item's "Remove item", name field, amount field and "For", "Add Item", the Left over row, "Between" and the Left over percentage fields unusable, as the other fields are (LEDGER-25.1). When the split is not By percentage, text left in the percentage fields is not counted as a change; when the split is not By amount, text left in the share amount fields is not counted, when the split is not By item, items left are not counted, and when it is neither of the two, the Left over settings left are not counted either; when the split is By item, an item with no name whose amount is 0 is not stored by saving (LEDGER-287.4), and adding or removing such an item is not counted, nor is an item's name that differs only in leading and trailing spaces; the Left over settings left while the Left over row is not shown, and the people and percentages left for a Left over split not selected, are not stored by saving (LEDGER-287.4), and are not counted either.

#### Scenario: only the switch turned on

- **WHEN** on New Expense, only "Split with others" is turned on, with no group selected, and then the form's Cancel is tapped
- **THEN** "Discard Changes?" shows

#### Scenario: turned on and off again

- **WHEN** on New Expense, with nothing else changed, the switch is turned on, Brisbane is selected, the switch is turned off, and then Cancel is tapped
- **THEN** the form closes right away, with no alert

#### Scenario: only the payer changed

- **WHEN** on the Edit Expense of Dinner, which Casey paid, only the payer is changed to Taylor
- **THEN** Save can be tapped; after the payer is changed back to Casey, Save is disabled

#### Scenario: the order of the people sharing changed, each share unchanged

- **WHEN** on the Edit Expense of Dinner, 6000 USD, whose shares are, in order, Blake 2000, Taylor 2000, Casey 2000, the only change is that Blake is removed in Split Between and Blake is selected again
- **THEN** Save is disabled

#### Scenario: the order of the people sharing changed, the extra unit goes to someone else

- **WHEN** on the Edit Expense of Dinner, 10001 USD, whose shares are, in order, Blake 3334, Taylor 3334, Casey 3333, the only change is that Blake is removed in Split Between and Blake is selected again
- **THEN** RESULT shows, in order, Taylor's "$33.34", Casey's "$33.34" and Blake's "$33.33", and Save can be tapped

#### Scenario: only one more payer

- **WHEN** on the Edit Expense of Dinner, which Casey paid, the only change is that Taylor is also selected in Who Paid?
- **THEN** Save can be tapped; after Taylor is removed again, Save is disabled

#### Scenario: only the amount a payer pays changed

- **WHEN** on the Edit Expense of Dinner, 10001 USD, whose payments are Taylor's 4001 and Casey's 6000, in that order, "Casey paid" is changed to "50" and "Taylor (You) paid" to "50.01"
- **THEN** Save can be tapped; after the two fields are changed back to "60" and "40.01", Save is disabled

#### Scenario: the amount filled in is the same as when empty

- **WHEN** on the Edit Expense of Dinner, 10001 USD, whose payments are Casey's 5001 and Taylor's 5000, in that order, the only change is "50.01" filled in "Casey paid"
- **THEN** Save is disabled

#### Scenario: while saving

- **WHEN** after the amount "100.01" and the title "Dinner" are typed and a group, two payers and the people sharing are selected, Add is tapped, and saving has not finished
- **THEN** the switch, "Group", "Paid by", the two payers' amount fields, "Split between" and "Split" cannot be used; when the split is By percentage, the percentage fields cannot be used either

#### Scenario: the order of the payers changed, what each pays unchanged

- **WHEN** the name is "Taylor", and on the Edit Expense of Dinner, 10000 USD, whose payments are Casey's 5000 and Taylor's 5000, in that order, Casey is removed in Who Paid? and Casey is selected again
- **THEN** it is "Paid by, Taylor (You) and Casey", and Save is disabled

#### Scenario: the order of the payers changed, the extra unit goes to someone else

- **WHEN** on the Edit Expense of Dinner, 10001 USD, whose payments are Casey's 5001 and Taylor's 5000, in that order, Casey is removed in Who Paid? and Casey is selected again
- **THEN** the placeholders are Taylor's "50.01" and Casey's "50.00", and Save can be tapped

#### Scenario: not an amount in a field

- **WHEN** on the Edit Expense of Dinner, whose payments are Casey's 5001 and Taylor's 5000, in that order, the only change is "12abc" filled in "Casey paid", and Cancel is tapped
- **THEN** Save is disabled, and "Discard Changes?" shows

#### Scenario: only the split changed

- **WHEN** on the Edit Expense of Dinner, whose shares are, in order, Taylor 5001, Casey 5000, the split is set to By percentage, and "50" and "50" are filled in
- **THEN** Save can be tapped, and tapping Cancel shows "Discard Changes?"; after the split is set back to Equally, Save is disabled, and tapping Cancel closes the form right away

#### Scenario: only the percentages changed

- **WHEN** on the Edit Expense of Dinner, saved as By percentage, Taylor 70, Casey 30, the two fields are changed to "60" and "40"
- **THEN** Save can be tapped; after they are changed back to "70" and "30", Save is disabled

#### Scenario: a percentage written differently, the same number

- **WHEN** on the Edit Expense of Dinner, saved as By percentage, Taylor 100, Casey 0, "Casey percentage" is cleared
- **THEN** Save is disabled

#### Scenario: not a percentage in a percentage field

- **WHEN** on the Edit Expense of Dinner, saved as By percentage, Taylor 70, Casey 30, the only change is "abc" filled in "Casey percentage", and Cancel is tapped
- **THEN** Save is disabled, and "Discard Changes?" shows

#### Scenario: only a share amount changed

- **WHEN** on the Edit Expense of Dinner, 10001 USD, saved as By amount, Taylor 20, Casey 10, with the Left over Shared equally, "Casey amount" is changed to "15"
- **THEN** Save can be tapped; after it is changed back to "10", Save is disabled

#### Scenario: a share amount written differently, the same amount

- **WHEN** on the Edit Expense of Dinner, 10001 USD, shared by Taylor, Casey and Blake, saved as By amount, Taylor 20, Casey 10, with the Left over Shared equally, "Taylor (You) amount" is changed to "20", and "0" is filled in "Blake amount"
- **THEN** Save is disabled, and tapping Cancel closes the form right away

#### Scenario: only the Left over split or who shares it changed

- **WHEN** on the Edit Expense of Dinner, 10001 USD, shared by Taylor, Casey and Blake, saved as By amount, Taylor 20, Casey 10, with the Left over Shared equally, the Left over split is set to In proportion; or, with it left as it is, Blake is removed in Shared Between
- **THEN** in each of the two cases Save can be tapped; after Shared equally is selected again, or Blake is selected again, Save is disabled

#### Scenario: what a Left over split not selected leaves is not counted

- **WHEN** on the Edit Expense of Dinner, 10001 USD, shared by Taylor, Casey and Blake, saved as By amount, Taylor 20, Casey 10, with the Left over Shared equally, the Left over split is set to By percentage, "100" is filled in "Taylor (You) percentage of left over", and then Shared equally is selected again
- **THEN** once By percentage is selected and filled in, Save can be tapped; after Shared equally is selected again, Save is disabled

#### Scenario: not an amount in a share amount field

- **WHEN** on the Edit Expense of the same Dinner, the only change is "12abc" filled in "Blake amount", and Cancel is tapped
- **THEN** Save is disabled, and "Discard Changes?" shows

#### Scenario: only an item's name changed

- **WHEN** on the Edit Expense of Dinner, 10001 USD, saved as By item, "Wine" 30.01 for Taylor and Casey, with the Left over Shared equally, "Item 1 name" is changed to "Red wine"
- **THEN** Save can be tapped; after it is changed back to "Wine", or changed to " Wine ", Save is disabled

#### Scenario: only an item's amount or whom it is for changed

- **WHEN** on the Edit Expense of Dinner, 10001 USD, saved as By item, "Wine" 30.01 for Taylor and Casey, with the Left over Shared equally, "Item 1 amount" is changed to "30"; or, with it left as it is, Casey is removed in Who Shares It?
- **THEN** in each of the two cases Save can be tapped; after it is changed back to "30.01", or Casey is selected again, Save is disabled

#### Scenario: an item's amount written differently, the same amount

- **WHEN** on the Edit Expense of Dinner, 10001 USD, saved as By item, "Wine" 30.01 for Taylor and Casey, with the Left over Shared equally, "Item 1 amount" is changed to "３０.０１"
- **THEN** Save is disabled, and tapping Cancel closes the form right away

#### Scenario: only an item not filled in added

- **WHEN** on the Edit Expense of the same Dinner, "Add Item" is tapped, and the new item is not filled in
- **THEN** Save is disabled, and tapping Cancel closes the form right away; after "Bread" is filled in the new item's name field, Save can be tapped

#### Scenario: only an item removed

- **WHEN** on the Edit Expense of the same Dinner, "Remove item 1" is tapped
- **THEN** Save can be tapped, and tapping Cancel shows "Discard Changes?"

#### Scenario: not an amount in an item's amount field

- **WHEN** on the Edit Expense of the same Dinner, the only change is "12abc" filled in "Item 1 amount", and Cancel is tapped
- **THEN** Save is disabled, and "Discard Changes?" shows

#### Scenario: while saving under By item

- **WHEN** with the amount "100.01", the title "Dinner", the split By item and one item, Add is tapped, and saving has not finished
- **THEN** "Remove item 1", "Item 1 name", "Item 1 amount", "For", "Add Item", the Left over row and "Between" cannot be used

#### Scenario: while saving under By amount

- **WHEN** with the amount "100.01", the title "Dinner", the split By amount and the Left over split Shared equally, or By percentage, Add is tapped, and saving has not finished
- **THEN** the share amount fields, the Left over row and "Between" cannot be used; when the Left over split is By percentage, the Left over percentage fields cannot be used either

### Requirement: LEDGER-60.6 The amount and split cannot be changed when there is a former member

WHILE Edit Expense is open, and, when it was opened, the payers or people sharing of the group expense it edits included a former member, the mobile app SHALL disable the amount field, "Paid by", the payers' amount fields (LEDGER-249.1), "Split between", "Split", the percentage fields (LEDGER-283.2), the share amount fields (LEDGER-291.1), each item's "Remove item", name field, amount field and "For" (LEDGER-300.1, LEDGER-301.1), "Add Item", the Left over row (LEDGER-293.2), "Between" (LEDGER-294.1) and the Left over percentage fields (LEDGER-295.1), show "Someone in this expense was removed from this group, so its amount and split can't be changed here. Other details can still be saved." below the amount field, and, when Save is tapped, leave the payments, the shares and the stored split all unchanged; the title, category, date and note can be changed as usual. Whether they are disabled is decided when the form is opened, and does not change while the form is open: an event applied while the form is open (sync's SYNC-36.4) that brings a former member into this expense's payments or shares, or removes a member on the form from the group (LEDGER-412.1), disables none of these fields and does not show this sentence, also after the form rereads the local data, for example after the category list opened from the form is closed; tapping Save does what it does without this event (LEDGER-56.8, sync's SYNC-23.5): when the user has changed the amount, payers, people sharing or split on the form, so that the form's money unit differs from the one stored when the form was opened, the payments, shares and split on the form are saved, and a shared ledger's event carries the form's money unit, based on the version from when the form was opened; when the user has not, the money unit is not written, and the stored payments, shares and split remain those the event left. A form disabled when it was opened is still disabled after the event, also after the form rereads the local data, and tapping Save still leaves the payments, the shares and the stored split unchanged. When the payers or people sharing include an ID that is not a member's, LEDGER-411.1 applies.

#### Scenario: a person sharing removed

- **WHEN** after Blake is removed from Brisbane, the Edit Expense of Dinner, shared by Blake, Taylor and Casey, in that order, is opened
- **THEN** the amount field, "Paid by", "Split between" and "Split" are disabled, and below the amount field is "Someone in this expense was removed from this group, so its amount and split can't be changed here. Other details can still be saved."

#### Scenario: changing other fields

- **WHEN** after Blake is removed from Brisbane, on Dinner, 10001 USD, paid by Casey, with the shares Blake 3334, Taylor 3334, Casey 3333, in that order, the title is changed to "Supper", and Save is tapped
- **THEN** the title is "Supper", the payment is still Casey's 10001, the shares are still, in order, Blake 3334, Taylor 3334, Casey 3333, and Blake's share is still there

#### Scenario: a former member only once the form is open

- **WHEN** the shared ledger Brisbane has Taylor, Casey, Blake and Dana; after Dana is removed, there is Dinner, 100.01 USD, paid by Casey and shared by Blake, Taylor and Casey, in that order; its Edit Expense is opened, and the amount is changed to "90"; another phone's event changing Dinner's shares to Taylor's 5001 and Dana's 5000 is applied; the category list is opened and closed; Save is tapped
- **THEN** after the category list is closed, "Paid by" can still be used, and there is no "Someone in this expense was removed from this group, so its amount and split can't be changed here. Other details can still be saved."; after Save is tapped, the form closes; Dinner's amount is 9000, the payment is Casey's 9000, and the shares are, in order, Blake's 3000, Taylor's 3000 and Casey's 3000; the event written carries this money unit, based on the version from when the form was opened

#### Scenario: a payer removed

- **WHEN** after the payer Casey is removed from Brisbane, the Edit Expense of Dinner, 10001 USD, with the shares Blake 3334, Taylor 3334, Casey 3333, in that order, is opened, the title is changed to "Supper", and Save is tapped
- **THEN** when it opens, the amount field, "Paid by" and "Split between" are disabled, and "Someone in this expense was removed from this group, so its amount and split can't be changed here. Other details can still be saved." is there; once it is saved, the title is "Supper", the payment is still Casey's 10001, and the shares are still, in order, Blake 3334, Taylor 3334, Casey 3333

#### Scenario: added back

- **WHEN** after Blake is removed from Brisbane and then added back (GROUPS-34.4), the Edit Expense of Dinner, shared by Blake, Taylor and Casey, in that order, is opened
- **THEN** the amount field, "Paid by", "Split between" and "Split" can all be used, and there is no "Someone in this expense was removed from this group, so its amount and split can't be changed here. Other details can still be saved."

#### Scenario: one of two payers removed

- **WHEN** the name is "Taylor", and for Dinner, 10001 USD, whose payments are Taylor's 4001 and Casey's 6000, in that order, after Casey is removed from Brisbane, its Edit Expense is opened, the title is changed to "Supper", and Save is tapped
- **THEN** when it opens, it is "Paid by, Taylor (You) and Casey", "Taylor (You) paid" is "40.01" and "Casey paid" is "60.00", and the two fields are disabled; once it is saved, the payments are still, in order, Taylor's 4001 and Casey's 6000

#### Scenario: someone removed from an expense split by percentage

- **WHEN** the name is "Taylor", and for Dinner, 10001 USD, saved as By percentage, Taylor 70, Casey 30, after Casey is removed from Brisbane, its Edit Expense is opened, the title is changed to "Supper", and Save is tapped
- **THEN** when it opens, it is "Split, By percentage", disabled, "Taylor (You) percentage" is "70" and "Casey percentage" is "30", and the two fields are disabled; once it is saved, the shares are still, in order, Taylor 7001, Casey 3000, and when it is opened again it is still "Split, By percentage"

#### Scenario: someone removed from an expense split By amount

- **WHEN** the name is "Taylor", and for Dinner, 10001 USD, saved as By amount, Taylor 20, Blake 5, with the Left over Shared equally between Casey and Blake, after Blake is removed from Brisbane, its Edit Expense is opened, the title is changed to "Supper", and Save is tapped
- **THEN** when it opens, it is "Split, By amount", disabled, "Taylor (You) amount" is "20.00" and "Blake amount" is "5.00", and the three share amount fields, "Left over $75.01, Shared equally" and "Between, 2 people" are disabled; once it is saved, the shares are still, in order, Taylor 2000, Casey 3751, Blake 4250, and when it is opened again it is still "Split, By amount", the share amount fields are still "20.00", empty and "5.00", and it is still "Left over $75.01, Shared equally" and "Between, 2 people"

#### Scenario: someone removed from an expense split By amount, the Left over by percentage

- **WHEN** for Dinner, 10001 USD, saved as By amount, Taylor 20, with the Left over split By percentage, Taylor 50, Casey 30, Blake 20, after Blake is removed from Brisbane, its Edit Expense is opened
- **THEN** "Left over $80.01, By percentage" and the three Left over percentage fields are disabled, and the fields are "50", "30" and "20"

#### Scenario: someone removed from an expense split By item

- **WHEN** the name is "Taylor", and for Dinner, 10001 USD, saved as By item, "Wine" 30.01 for Taylor and Blake, with the Left over Shared equally between Taylor, Casey and Blake, after Blake is removed from Brisbane, its Edit Expense is opened, the title is changed to "Supper", and Save is tapped
- **THEN** when it opens, it is "Split, By item", disabled, "Item 1 name" is "Wine", "Item 1 amount" is "30.01", it is "For, Taylor (You) and Blake", and these two fields, "Remove item 1", "For", "Add Item", "Left over $70.00, Shared equally" and "Between, Everyone" are disabled; once it is saved, the shares are still, in order, Taylor 3834, Casey 2333, Blake 3834, and when it is opened again it is still "Split, By item", and the item is still "Wine", "30.01" and "For, Taylor (You) and Blake"

#### Scenario: the person removed has only a payment of 0 stored

- **WHEN** the shared ledger Brisbane has Taylor, Casey and Blake; its Dinner, 10001 USD, has had another phone's event applied that changed its payments to Casey's 10001 and Blake's 0, in that order, and its shares to Taylor and Casey, in that order; after Blake is removed from Brisbane, Dinner's Edit Expense is opened, the amount is changed to "90", and Save is tapped
- **THEN** when it opens, it is "Paid by, Casey" and "Split between, Everyone"; the amount field, "Paid by", "Split between" and "Split" can be used, and there is no "Someone in this expense was removed from this group, so its amount and split can't be changed here. Other details can still be saved.": Blake is not a payer (LEDGER-55.5), and does not share; once it is saved, the amount is 9000, the only payment is Casey's 9000, and the shares are, in order, Taylor 4500, Casey 4500 (LEDGER-56.8)

### Requirement: LEDGER-410.1 Shows the ID when a payer or a person sharing is not a member

WHILE a group expense's payments or shares are recorded under a member ID that is neither a member of its group nor a former member—which an expense a shared ledger receives can have (ADR-0021), for example while the units of their record have not all arrived (sync's SYNC-36.4)—the mobile app SHALL show that member ID everywhere their name is shown, as for repayments (LEDGER-389.1): the card's "Paid by <ID>" on the group's screen and the card's accessibility label (groups' GROUPS-61.7), the "PAID BY", "SPLIT" and "HOW IT WAS SPLIT" sections of the details screen and the read-only details screen (LEDGER-66.6, LEDGER-242.2), the mark's block (LEDGER-152.5, LEDGER-157.1), the block on Changes Not Applied (LEDGER-230.5), the Paid by options on Filters (LEDGER-130.1), and this expense's Edit Expense (LEDGER-411.1); they are not you, so it is not written "You", and " (You)" is not added. They still count in the number of payers and of people sharing. This expense still counts in the card amount, the total above the list, your net and Balances, and Balances lists a row for this ID (groups' GROUPS-204.1). New Expense's Who Paid? and Split Between list only members (LEDGER-48.3, LEDGER-49.2), and New Repayment's From and To do not list such an ID because of expenses either (LEDGER-341.2). When they later become a member or a former member of this group—their event arriving later than this expense's—their name is shown without the screen being reopened.

#### Scenario: the card and the details screen

- **WHEN** the name is "Taylor", today is `2026-10-30`, and the shared ledger Brisbane applies an expense of today, Lunch: 3000 USD, in Food & Dining, paid by `c0000000-0000-4000-8000-0000000000c9`, with the shares, in order, Taylor's 1500 and that ID's 1500; Brisbane has no member or former member with this ID
- **THEN** on Brisbane's screen, Lunch's card shows, in order, "Lunch", "$30.00", "Food & Dining" and "Paid by c0000000-0000-4000-8000-0000000000c9", and its accessibility label is "Lunch, $30.00, Food & Dining, Paid by c0000000-0000-4000-8000-0000000000c9, Oct 30, 2026"; on its details screen, below "PAID BY" are that ID and "$30.00", below "SPLIT" are, in order, "Taylor (You)" "$15.00" and that ID "$15.00", and "Your share" is "$15.00"

#### Scenario: Filters

- **WHEN** after the shared ledger Brisbane applies Lunch, paid by `c0000000-0000-4000-8000-0000000000c9`, an ID that is neither a member nor a former member of Brisbane, Filters is opened on Brisbane's screen
- **THEN** the Paid by options include that ID

#### Scenario: New Expense and New Repayment

- **WHEN** the shared ledger Brisbane has Taylor, Casey and Blake, and has applied Lunch, paid by `c0000000-0000-4000-8000-0000000000c9`, an ID that is neither a member nor a former member of Brisbane; New Expense is opened and Brisbane is selected, or Brisbane's New Repayment is opened
- **THEN** Who Paid? and Split Between, and From and To, have only Taylor, Casey and Blake, without that ID

#### Scenario: their event arriving later

- **WHEN** after the shared ledger Brisbane applies Lunch, paid by `c0000000-0000-4000-8000-0000000000c9`, an ID that is neither a member nor a former member of Brisbane, while Lunch's details screen is open, an event that makes that ID Brisbane's member "Dana" is applied
- **THEN** without reopening, below "PAID BY" on the details screen is "Dana", and back on Brisbane's screen, the card shows "Paid by Dana"

### Requirement: LEDGER-411.1 The amount and split cannot be changed either when there is an ID that is not a member's

WHILE Edit Expense is open, and, when it was opened, the payers or people sharing of the group expense it edits included a member ID that is neither a member of its group nor a former member (LEDGER-410.1), the mobile app SHALL treat it as when there is a former member (LEDGER-60.6): disable each field and button LEDGER-60.6 lists, show the same sentence below the amount field, leave the payments, the shares and the stored split all unchanged when Save is tapped, the event a shared ledger expense then writes not carrying the money unit (sync's SYNC-23.5); the title, category, date and note can be changed as usual. The payment of 0 among the stored payments does not make that ID a payer (LEDGER-55.5). After "Paid by, " and in the accessibility labels of the payers' amount fields, their name is that ID; the count after "Split between, " counts them, and it is not "Everyone". An Edit Expense opened after they become a member of this group no longer disables these fields because of them, and has no such sentence. As in LEDGER-60.6, whether they are disabled is decided when the form is opened and does not change while the form is open, also after the form rereads the local data. When an event applied while the form is open brings such an ID into this expense's payments or shares, the form does not disable these fields and does not show this sentence; tapping Save does what it does without this event (LEDGER-60.6, sync's SYNC-23.5): when the user has changed the amount, payers, people sharing or split, so that the form's money unit differs from the one stored when the form was opened, the payments, shares and split on the form are saved, and a shared ledger's event carries the form's money unit, based on the version from when the form was opened; when the user has not, the money unit is not written, and the stored payments, shares and split remain those the event left. When, on a form disabled when it was opened, they become a member while the form is open, the form is still disabled and still has this sentence; tapping Save still leaves the payments, the shares and the stored split unchanged, and the event does not carry the money unit.

#### Scenario: the payer not a member

- **WHEN** the shared ledger Brisbane has applied Lunch, 3000 USD, paid by `c0000000-0000-4000-8000-0000000000c9`, with the shares, in order, Taylor's 1500 and that ID's 1500, and Brisbane has no member or former member with this ID; Lunch's Edit Expense is opened
- **THEN** it is, in order, "Group, Brisbane", "Paid by, c0000000-0000-4000-8000-0000000000c9", "Split between, 2 people" and "Split, Equally"; the amount field, "Paid by", "Split between" and "Split" are disabled, and below the amount field is "Someone in this expense was removed from this group, so its amount and split can't be changed here. Other details can still be saved."

#### Scenario: changing other fields

- **WHEN** the shared ledger Brisbane has applied Lunch, 3000 USD, paid by `c0000000-0000-4000-8000-0000000000c9`, with the shares, in order, Taylor's 1500 and that ID's 1500, and Brisbane has no member or former member with this ID; on Lunch's Edit Expense, the title is changed to "Brunch", and Save is tapped
- **THEN** the form closes, and the title is "Brunch"; the stored payment is still that ID's 3000, and the shares are still, in order, Taylor's 1500 and that ID's 1500; the event written carries only the title

#### Scenario: after they become a member

- **WHEN** the shared ledger Brisbane has applied Lunch, 3000 USD, paid by `c0000000-0000-4000-8000-0000000000c9`, with the shares, in order, Taylor's 1500 and that ID's 1500, and Brisbane has no member or former member with this ID; after an event that makes that ID Brisbane's member "Dana" is applied, Lunch's Edit Expense is opened
- **THEN** it is "Paid by, Dana" and "Split between, 2 people", the amount field, "Paid by", "Split between" and "Split" can be used, and there is no "Someone in this expense was removed from this group, so its amount and split can't be changed here. Other details can still be saved."

#### Scenario: such an ID only once the form is open

- **WHEN** Brisbane has Dinner, 100.01 USD, paid by Casey and shared by Blake, Taylor and Casey, in that order; its Edit Expense is opened, and the amount is changed to "90"; another phone's event changing Dinner's shares to Taylor's 5001 and that ID's 5000 is applied; the category list is opened and closed; Save is tapped
- **THEN** after the category list is closed, "Paid by" can still be used, and there is no "Someone in this expense was removed from this group, so its amount and split can't be changed here. Other details can still be saved."; after Save is tapped, the form closes; Dinner's amount is 9000, the payment is Casey's 9000, and the shares are, in order, Blake's 3000, Taylor's 3000 and Casey's 3000; the event written carries this money unit, based on the version from when the form was opened

#### Scenario: such an ID only once the form is open, only the title changed

- **WHEN** Brisbane has Dinner, 100.01 USD, paid by Casey and shared by Blake, Taylor and Casey, in that order; its Edit Expense is opened, and the title is changed to "Supper"; another phone's event changing Dinner's shares to Taylor's 5001 and 5000 under `c0000000-0000-4000-8000-0000000000c9`, an ID that is neither a member nor a former member of Brisbane, is applied; the category list is opened and closed; Save is tapped
- **THEN** the form closes, with no alert; Supper's amount is 10001, the payment is Casey's 10001, and the shares are, in order, Taylor's 5001 and that ID's 5000; the event written carries only the title

#### Scenario: they become a member while the form is open

- **WHEN** the shared ledger Brisbane has applied Lunch, 3000 USD, paid by `c0000000-0000-4000-8000-0000000000c9`, with the shares, in order, Taylor's 1500 and that ID's 1500, and Brisbane has no member or former member with this ID; Lunch's Edit Expense is opened; an event that makes that ID Brisbane's member "Dana" is applied; the category list is opened and closed; the title is changed to "Brunch", and Save is tapped
- **THEN** after the category list is closed, "Paid by" is still disabled, and "Someone in this expense was removed from this group, so its amount and split can't be changed here. Other details can still be saved." is still there; after Save is tapped, the form closes, the title is "Brunch", the stored payment is still that ID's 3000, and the shares are still, in order, Taylor's 1500 and that ID's 1500; the event written carries only the title

### Requirement: LEDGER-412.1 A member removed from the group by another phone while an expense form is open

WHILE New Expense or Edit Expense is open with a group selected, the mobile app SHALL not change the form because an applied event (sync's SYNC-36.4) removes a member of the group selected on the form from the group, as the repayment forms do (LEDGER-390.1): until the form closes, or the user selects another group in Select Group (LEDGER-50.5), they still count as a member of this group on this form. When they are a payer or a person sharing, they still are, the text in their payer amount field (LEDGER-249.1), percentage field (LEDGER-283.2) and share amount field (LEDGER-291.1), the items for them (LEDGER-301.1), whether they share the Left over and their Left over percentage (LEDGER-294.1, LEDGER-295.1) are all unchanged, and nothing else on the form changes because of it: "Paid by, " is still followed by their name, people sharing that were "Everyone" are still "Everyone", and the amount calculated for each person is unchanged; Who Paid?, Split Between, Who Shares It? and Shared Between still list them in the same place, still selected where they were selected, so the user can remove them, and after they are removed the list still lists them, and they can be selected again. The same holds after the form rereads the local data, for example after the category list opened from the form is closed. Edit Expense does not disable the amount and split fields because of them (LEDGER-60.6). WHEN the user then taps Add or Save, the mobile app SHALL save the values on the form and close the form, with no alert, as if they had not been removed (LEDGER-54.3, LEDGER-56.8): when they are still a payer or a person sharing, their payments and shares are recorded under their member ID as usual, the split saved still includes them, and a shared ledger's event also carries their member ID as usual, so that other phones, once they apply it, store the same payments and shares. Once it is saved, they are a former member in this expense: the card and the details screen use the name stored for them (groups' GROUPS-61.7, LEDGER-66.6), Balances lists them among the former members (GROUPS-71.3), and an Edit Expense of this expense opened later follows LEDGER-60.6. When the user selects another group in Select Group and then this group again, the payers, the people sharing and the lists follow this group's members at that time (LEDGER-50.5), without them.

#### Scenario: a payer removed while New Expense is open

- **WHEN** the name is "Taylor", and the shared ledger Brisbane has Taylor, Casey and Blake; New Expense is opened, with the title "Lunch" and the amount "100.00", Brisbane is selected, Taylor and Blake are selected as payers, in that order, and "60" is typed in "Blake paid"; another phone's event removing Blake from the group is applied
- **THEN** the form is still "Paid by, Taylor (You) and Blake" and "Split between, Everyone", and "Blake paid" is still "60"; Who Paid? still has, from top to bottom, "Taylor (You)", "Casey" and "Blake", and Taylor and Blake are marked as selected

#### Scenario: tapping Add

- **WHEN** the form's currency is USD, the name is "Taylor", and the shared ledger Brisbane has Taylor, Casey and Blake; New Expense is opened, with the title "Lunch" and the amount "100.00", Brisbane is selected, Taylor and Blake are selected as payers, in that order, and "60" is typed in "Blake paid"; another phone's event removing Blake from the group is applied; Add is tapped
- **THEN** the form closes, with no alert; the saved Lunch's payments are, in order, Taylor's 4000 and Blake's 6000, and its shares are, in order, Taylor's 3334, Casey's 3333 and Blake's 3333, all recorded under their member IDs, and so is the money unit of the event written; on Brisbane's screen its card shows "Paid by You and Blake"

#### Scenario: the form reread, split by percentage

- **WHEN** the form's currency is USD, the name is "Taylor", and the shared ledger Brisbane has Taylor, Casey and Blake; New Expense has Brisbane selected, the title "Lunch", the amount "100.00", and the split By percentage, Taylor "20", Casey "30", Blake "50"; the event removing Blake from the group is applied; the category list is opened from the form and closed; Add is tapped
- **THEN** after the category list is closed, "Blake percentage" is still "50", it is still "Split between, Everyone", and Split Between still lists Blake, marked as selected; the shares saved are, in order, Taylor's 2000, Casey's 3000 and Blake's 5000, and the split is By percentage

#### Scenario: removing them

- **WHEN** the form's currency is USD, the name is "Taylor", and the shared ledger Brisbane has Taylor, Casey and Blake; New Expense has Brisbane selected, the title "Lunch", the amount "100.00", and the payers Taylor and Blake; the event removing Blake from the group is applied; Blake is tapped in Who Paid?, Blake is tapped in Split Between, and Add is tapped
- **THEN** after the taps, Who Paid? still lists Blake, not marked as selected, and the form is "Paid by, Taylor (You)" and "Split between, 2 people"; the only payment saved is Taylor's 10000, and the shares are, in order, Taylor's 5000 and Casey's 5000

#### Scenario: the one removed is not the last

- **WHEN** the name is "Taylor", and the shared ledger Brisbane has Taylor, Casey and Blake; New Expense has Brisbane selected, and Taylor and Casey are selected as payers, in that order; the event removing Casey from the group is applied; the category list is opened from the form and closed
- **THEN** it is still "Paid by, Taylor (You) and Casey" and "Split between, Everyone"; Who Paid? and Split Between still have, from top to bottom, "Taylor (You)", "Casey" and "Blake"

#### Scenario: joining while the form is open, then removed

- **WHEN** the name is "Taylor", and the shared ledger Brisbane has Taylor, Casey and Blake; New Expense has Brisbane selected, the title "Lunch" and the amount "100.00", and it is "Split between, Everyone"; an event in which Dana joins Brisbane is applied, the category list is opened and closed, and it is "Split between, 3 people"; Dana is selected in Split Between, and it is "Split between, Everyone"; then the event removing Dana from the group is applied, and the category list is opened and closed
- **THEN** it is still "Split between, Everyone", and Split Between has, from top to bottom, "Taylor (You)", "Casey", "Blake" and "Dana", all marked as selected; after Dana is tapped in Split Between, Dana is still listed, not marked as selected, and it is "Split between, 3 people"; after Add is tapped, the shares saved are, in order, Taylor's 3334, Casey's 3333 and Blake's 3333

#### Scenario: a person sharing removed while Edit Expense is open

- **WHEN** Brisbane has Dinner, 100.01 USD, paid by Casey and shared by Blake, Taylor and Casey, in that order, and its Edit Expense is open; the event removing Blake from the group is applied; the category list is opened from the form and closed; the amount is changed to "90", and Save is tapped
- **THEN** the amount field, "Paid by", "Split between" and "Split" can be used, and there is no "Someone in this expense was removed from this group, so its amount and split can't be changed here. Other details can still be saved."; once it is saved, the amount is 9000, the shares are, in order, Blake's 3000, Taylor's 3000 and Casey's 3000, and the money unit of the event written carries Blake's member ID; when its Edit Expense is opened again, these fields are disabled, and "Someone in this expense was removed from this group, so its amount and split can't be changed here. Other details can still be saved." is there

#### Scenario: changing the group and changing back

- **WHEN** the name is "Taylor", and the shared ledger Brisbane has Taylor, Casey and Blake; New Expense has Brisbane selected; the event removing Blake from the group is applied; Tokyo is selected in Select Group, and then Brisbane
- **THEN** Who Paid? has only "Taylor (You)" and "Casey", it is "Split between, Everyone", and the people sharing are Taylor and Casey

#### Scenario: removed before the group is selected, the read for selecting it superseded by later reads

- **WHEN** the name is "Taylor", and the shared ledger Brisbane has Taylor, Casey and Blake; after New Expense is opened, with the title "Lunch" and the amount "100.00", the event removing Blake from Brisbane is applied; Brisbane is selected, and the form reads the local data for this selection; before that read finishes, the category list is opened from the form and closed, and the form reads two more times; the read for the selection finishes first
- **THEN** it is "Split between, Everyone"; Who Paid? and Split Between have only "Taylor (You)" and "Casey", and Blake is never on this form; after Add is tapped, the shares saved are, in order, Taylor's 5000 and Casey's 5000

### Requirement: LEDGER-413.1 The Undo message is hidden when what it would restore is gone

WHEN the Undo message (LEDGER-73.3, LEDGER-378.1) is still showing and the expense or repayment it would restore no longer exists on this phone, or is no longer in the trash, whatever other than Undo made it so, the mobile app SHALL hide the message at once, without waiting for the Undo time (LEDGER-74.2) to pass, as when an applied event restores it or permanently deletes it (sync's SYNC-44.1, SYNC-389.3); a message that would restore another expense or repayment is not affected. For example, when "Delete" is tapped in "Delete This Copy?", the expenses and repayments of the read-only copy deleted are all deleted from the local data (groups' GROUPS-158.1, GROUPS-180.1), and the message would restore one of them; or when, as sync starts, a stored repayment's record is a tombstone, so that the stored one is deleted from the local data (sync's SYNC-440.1), and the message would restore this one; or when a phone that has this shared ledger imports a snapshot (sync's SYNC-127.3, SYNC-164.1) in which this one's record is a tombstone, or after whose merge it is not in the trash; or when, on being approved to join again, the imported snapshot replaces the read-only copy on this phone, and this one is not in the trash of the new copy (sharing's SHARING-289.6).

#### Scenario: deleting a read-only copy while the message for its repayment is still showing

- **WHEN** this phone records Taylor repaying Casey 20.00 USD in the shared ledger Brisbane and then deletes it; while the message is still showing, this phone is removed from Brisbane, and Brisbane becomes a read-only copy; "Delete Copy" is tapped on Brisbane's screen, and then "Delete"
- **THEN** after "Delete" is tapped, the message is hidden at once, in fewer than 5 seconds

#### Scenario: deleting a read-only copy while the message for its expense is still showing

- **WHEN** this phone moves Lunch, which another phone added in Brisbane, to the trash; while the message is still showing, Brisbane becomes a read-only copy; "Delete Copy" is tapped on Brisbane's screen, and then "Delete"
- **THEN** after "Delete" is tapped, the message is hidden at once, in fewer than 5 seconds

#### Scenario: the read-only copy deleted is not the group of the message's expense

- **WHEN** Brisbane is a read-only copy; the personal expense Coffee run is moved to the trash, and while the message is still showing, "Delete Copy" is tapped on Brisbane's screen, and then "Delete"
- **THEN** the message is still there, and after "Undo" is tapped, Coffee run is back on the expense list

#### Scenario: the read-only copy deleted is not the group of the message's expense, which belongs to another group

- **WHEN** Tokyo's expense Dinner is moved to the trash, or a Tokyo repayment is deleted; while the message is still showing, Brisbane becomes a read-only copy, "Delete Copy" is tapped on Brisbane's screen, and then "Delete"
- **THEN** the message is still there, and after "Undo" is tapped, Dinner or that repayment is back in Tokyo

#### Scenario: a stored repayment deleted by its tombstone as sync starts

- **WHEN** the shared ledger Brisbane stores a repayment whose record in the local data is nonetheless a tombstone, as the app before this build leaves (SYNC-440.1); with no network, this phone deletes this repayment, and the sync the deletion brings starts
- **THEN** the message has shown; as soon as that sync starts, the stored repayment is deleted from the local data, and the message is hidden at once, in fewer than 5 seconds

#### Scenario: a snapshot imported by the sync the deletion brings permanently deletes it

- **WHEN** the snapshot imported when joining Brisbane has Casey repaying Taylor 20.00 USD; afterwards another phone moves it to the trash and permanently deletes it, and the API clears the events this phone has not fetched yet, storing a new snapshot covering up to sequence number 5; this phone deletes this repayment, and the sync the deletion brings is told a snapshot is needed (SYNC-136.2) and imports the new snapshot
- **THEN** the message has shown; after the import, this repayment is not in the local data, and the message is hidden at once, in fewer than 5 seconds

#### Scenario: a snapshot replacing the read-only copy on joining again

- **WHEN** the snapshot imported when joining Brisbane has Lunch; with no network, this phone moves Lunch to the trash, and while the message is still showing, this phone is removed, and Brisbane becomes a read-only copy; this phone requests to join again and is approved, and in the snapshot Lunch is not in the trash
- **THEN** after the snapshot replaces the copy, Lunch is not in the trash, and the message is hidden at once, in fewer than 5 seconds

### Requirement: LEDGER-61.1 Blocks saving an archived group's expense

IF the user taps Save on the Edit Expense of an archived group's expense, THEN the mobile app SHALL not save, show an alert titled "Historical Shared Expense" with the message "Restore its group before editing this expense.", and keep the form open with its input.

#### Scenario: after archiving

- **WHEN** after Brisbane, which has the expense Dinner, is archived, the app is opened with `/expenses/<Dinner's ID>/edit`, the title is changed to "Supper", and Save is tapped
- **THEN** the alert titled "Historical Shared Expense" shows, with the message "Restore its group before editing this expense.", the form is still open, and the title is "Supper"; the stored expense's title is still "Dinner"

#### Scenario: after restoring

- **WHEN** after Brisbane, which has the expense Dinner, is archived and then restored, on Dinner's Edit Expense the title is changed to "Supper", and Save is tapped
- **THEN** the form closes, and Dinner's title is "Supper"

### Requirement: LEDGER-62.2 Adds a category from the category list

WHEN the user taps "+ Add New Category" in the category list, the mobile app SHALL close the category list and open New Category over the form (CATEGORIES-8.3, CATEGORIES-9.3), the new category belonging to the form's space; once Add has saved it, close New Category and go back to the form, with the category button showing the new category; when Cancel is tapped, the sheet is swiped down on iOS, or the back button is pressed on Android, close New Category and go back to the form, with the category unchanged; in each of the two cases the form's other input stays unchanged.

#### Scenario: the personal space

- **WHEN** on New Expense, "8.75" and "Coffee" are typed, the category list is opened, and "+ Add New Category" is tapped
- **THEN** a sheet titled "New Category" covers New Expense, its header has "Cancel" and "Add", and the URL is still `/expenses/new`

#### Scenario: after adding

- **WHEN** on New Expense, "8.75" and "Coffee" are typed, "+ Add New Category" is tapped in the category list, "Gym" is typed on New Category, and Add is tapped
- **THEN** it goes back to New Expense, the amount is "8.75", the title is "Coffee", and the category button is "Category, Gym"; when the category list is opened, Gym comes after Uncategorized and is marked as selected

#### Scenario: a group

- **WHEN** after Brisbane is selected, "Flights" is added from "+ Add New Category"
- **THEN** the category button is "Category, Flights", and it is a category of Brisbane: Manage Categories has no Flights, and Brisbane's Group Categories has it

#### Scenario: the same name

- **WHEN** "shopping" is typed from "+ Add New Category", and Add is tapped
- **THEN** New Category is still open, and below the name field is "A category with this name already exists." (CATEGORIES-12.3)

#### Scenario: canceling

- **WHEN** on New Expense, with "8.75" and "Coffee" typed and the category Food & Dining, "Gym" is typed from "+ Add New Category", and then Cancel is tapped, the sheet is swiped down on iOS, or the back button is pressed on Android
- **THEN** it goes back to the form, the category button is still "Category, Food & Dining", no Gym is added, and the input is all unchanged: the amount is still "8.75" and the title still "Coffee"

### Requirement: LEDGER-63.1 The category is deleted while the form is open

IF, while the form is open, the category on the form is deleted (CATEGORIES-34.1), THEN the mobile app SHALL replace the category on the form with the Uncategorized of the form's space.

#### Scenario: deleting the added category

- **WHEN** on New Expense, "Gym" is added from "+ Add New Category"; then, on Manage Categories opened with `/manage-categories`, Gym is removed and Delete is tapped, and then Manage Categories is closed
- **THEN** the category button is "Category, Uncategorized", and when the list is opened only Uncategorized is marked as selected; after an amount and a title are typed and Add is tapped, the expense stores the ID of the personal space's Uncategorized

#### Scenario: a group's category

- **WHEN** on New Expense with Brisbane selected, "Flights" is added from "+ Add New Category", and then Flights is deleted on Brisbane's Group Categories, opened by URL
- **THEN** the category button is "Category, Uncategorized", and it is Brisbane's Uncategorized; when the list is opened, only Uncategorized is marked as selected

### Requirement: LEDGER-64.5 The expense list also lists the group expenses in the period that pass the filter and involve you

The mobile app SHALL list on the expense list, together with the personal expenses and in the expense list's sort order (LEDGER-121.1), the card of each group expense that is not in the trash, whose date is in the expense list's period (LEDGER-107.2), that passes the expense list's filter (LEDGER-129.1) and that involves you, those of archived groups included; while searching, what it lists is the group expenses that match the search, pass the filter and involve you, whatever their date (LEDGER-125.2); group expenses that do not involve you are not listed, while searching either. When a group expense no longer passes the filter after an edit, its card leaves the expense list and the filter does not change, even when an option selected in the filter is then used by no expense (LEDGER-141.2).

#### Scenario: one you share

- **WHEN** the name is "Taylor", today is `2026-10-30`, and Brisbane has a "Dinner" dated `2026-10-30`, paid by Casey and shared by Taylor and Casey
- **THEN** the expense list has Dinner's card

#### Scenario: only you paid

- **WHEN** the name is "Taylor", today is `2026-10-30`, and Brisbane has an expense dated `2026-10-30` that Taylor pays and only Casey and Blake share
- **THEN** the expense list has this expense's card

#### Scenario: your share is 0

- **WHEN** the name is "Taylor", today is `2026-10-30`, and Brisbane has an expense dated `2026-10-30` that Casey pays, 0.01 USD, split between Casey and Taylor, in that order
- **THEN** the expense list has this expense's card

#### Scenario: one that does not involve you

- **WHEN** the name is "Taylor", and Brisbane has an expense that Casey pays and only Blake shares
- **THEN** the expense list has no card for this expense

#### Scenario: sorted with the personal expenses

- **WHEN** the name is "Taylor", today is `2026-10-30`, and the personal expense "Coffee run" dated `2026-10-02`, Brisbane's "Dinner" dated `2026-10-03` and Brisbane's "Taxi" dated `2026-10-01` are added, in that order, with Taylor sharing each of them
- **THEN** the cards, from top to bottom, are Dinner, Coffee run, Taxi

#### Scenario: an archived group

- **WHEN** the name is "Taylor", today is `2026-10-30`, and Brisbane, which has a "Dinner" dated `2026-10-30`, paid by Casey and shared by Taylor and Casey, is archived
- **THEN** Dinner's card is still there

#### Scenario: one in the trash

- **WHEN** Dinner is moved to the trash
- **THEN** the expense list has no card for Dinner

#### Scenario: one not in the period

- **WHEN** the name is "Taylor", today is `2026-10-30`, Brisbane has a "Dinner" dated `2026-09-30` that Taylor shares, and the expense list's period is October 2026
- **THEN** the expense list has no card for Dinner; it has one when the period is changed to September 2026

#### Scenario: while searching

- **WHEN** the name is "Taylor", today is `2026-10-30`, Brisbane has a "Dinner" dated `2026-09-30` that Taylor shares and a "Dinner for two" paid by Casey and shared only by Blake, and, while the expense list's period is October 2026, "dinner" is searched for
- **THEN** the expense list has only Dinner's card

#### Scenario: with a filter

- **WHEN** the name is "Taylor", today is `2026-10-30`, there are a personal expense "Coffee run" and Brisbane's "Dinner", which Taylor shares, both dated `2026-10-30`, and "Brisbane" is selected under Ledger in Filters
- **THEN** the expense list has only Dinner's card

#### Scenario: not passing the filter after an edit

- **WHEN** the name is "Taylor", Paid by Me is on, Brisbane has a "Dinner" paid by Taylor and shared by Taylor and Casey, and on Edit Expense the payer is changed to Casey and Save is tapped
- **THEN** the expense list has no card for Dinner, and Paid by Me is still on

#### Scenario: no expense using the selected ledger after an edit

- **WHEN** the name is "Taylor", there is a personal expense "Coffee run", Brisbane has only a "Dinner" paid by Taylor and shared by Taylor and Casey, Brisbane is selected under Ledger, and on Edit Expense Dinner is changed to be paid by Casey and shared only by Casey, and Save is tapped
- **THEN** Ledger on the capsule row is still "Brisbane", and the expense list has no cards and shows "No Matching Expenses"

### Requirement: LEDGER-65.4 A group expense's card

The mobile app SHALL show on a group expense's card the group's name on the right of the category line, "<group name> · Archived" when the group is archived, its end fading out with a gradient when it does not fit (SHELL-68.1), and read by the screen reader between the category and the date; the cards on a group's screen follow GROUPS-61.7; a group expense's card amount is your share, and 0 when you only paid and do not share, so the total above the list also counts only your share (LEDGER-35.6).

#### Scenario: the card

- **WHEN** the name is "Taylor", today is `2026-10-30`, and Brisbane has a "Dinner" dated `2026-10-30`, 10001 USD, Food & Dining, split between Blake, Taylor and Casey, in that order
- **THEN** the card shows, in order, "Dinner", "$33.34", "Food & Dining" and "Brisbane", with "Brisbane" on the right of "Food & Dining"; the screen reader reads one button: these four, in order, and "Oct 30, 2026"

#### Scenario: only you paid

- **WHEN** the name is "Taylor", today is `2026-10-30`, and Brisbane has a "Dinner" dated `2026-10-30`, 10001 USD, that Taylor pays and only Casey and Blake share
- **THEN** the card amount is "$0.00"

#### Scenario: the total above the list

- **WHEN** the name is "Taylor", today is `2026-10-30`, and besides Brisbane's "Dinner" dated `2026-10-30`, 10001 USD, split between Blake, Taylor and Casey, in that order, there is a personal expense of 875 USD dated `2026-10-30`
- **THEN** the total above the list is "$42.09"

#### Scenario: archiving and restoring

- **WHEN** Brisbane, which has the expense Dinner, is archived
- **THEN** Dinner's card shows "Brisbane · Archived"; after Brisbane is restored, "Brisbane"

#### Scenario: the group renamed

- **WHEN** Brisbane, which has the expense Dinner, is renamed "Sydney"
- **THEN** Dinner's card shows "Sydney"

### Requirement: LEDGER-66.6 A group expense's details screen

WHEN a group expense's details screen is opened, the mobile app SHALL show, in order, the title, the full amount with the date on the right of the same row, and the category's tag (LEDGER-37.3); in the "YOUR POSITION" section, "You paid" and what you paid, "Your share" and your share, and the absolute difference between the two, with "You are owed" when what you paid minus your share is greater than 0, "You owe" when it is less than 0, and "Settled up" when it is equal to 0; then the "PAID BY" and "SPLIT" sections, with one row for each payer or person sharing, in stored order, showing their current name (your member's followed by " (You)", and for a former member the name stored for them) and their amount; when it has a split (LEDGER-287.4), next the "HOW IT WAS SPLIT" section, whose first row is "Split" and the split's name, "Equally", "By percentage", "By amount" or "By item"; when the split is By percentage, next one row for each person sharing, in stored order, with their name (written as above) and their percentage followed by "%"; when the split is By amount, next one row for each person sharing who has a stored share amount, in stored order (LEDGER-287.4), with their name and this amount; when the split is By item, next one row for each item, in stored order (LEDGER-287.4), with, in order, its name, the people it is for and its amount, where an item with no name is named "Item <number>", the number being its place among the stored items, and the people it is for are "Everyone" when every person sharing shares it, and otherwise these people's names (written as above), in the order of the people sharing, separated by ", "; for these two splits, next, when this expense's amount minus the sum of these amounts is greater than 0, a row "Left over <this difference>" and the Left over split's name, "Shared equally", "By percentage" or "In proportion"; when the Left over split is Shared equally and the people sharing the Left over are stored, one more row, "Between" and these people's names (written as above), in the order of the people sharing, separated by ", "; when it is By percentage, next one row for each person sharing, in stored order, with their name and their Left over percentage followed by "%"; the amounts in this section all use this expense's currency and the phone region's currency format (LEDGER-40.2), and when the expense has no split there is no such section; next a section with no title, holding "Group" and the group's name, and, when there is a note, the "NOTE" section as LEDGER-37.3 shows it; the header is the same as on a personal expense's details screen, with "Edit" (LEDGER-38.1) and "Expense actions" on its right (LEDGER-72.2).

#### Scenario: you paid more than your share

- **WHEN** the name is "Taylor", and the details screen of Brisbane's "Dinner" is opened: `2026-10-30`, Food & Dining, 6000 USD, paid by Taylor, split between Taylor, Casey and Blake, in that order
- **THEN** it is, in order, "Dinner", "$60.00", "Oct 30, 2026", "Food & Dining", "YOUR POSITION", "You paid", "$60.00", "Your share", "$20.00", "You are owed", "$40.00", "PAID BY", "Taylor (You)", "$60.00", "SPLIT", "Taylor (You)", "$20.00", "Casey", "$20.00", "Blake", "$20.00", "HOW IT WAS SPLIT", "Split", "Equally", "Group" and "Brisbane"

#### Scenario: you paid less than your share

- **WHEN** the name is "Taylor", and Brisbane's "Dinner", 6000 USD, paid by Taylor and split between Taylor, Casey and Blake, in that order, is changed to be paid by Casey
- **THEN** it is "You paid" "$0.00", "Your share" "$20.00", "You owe" "$20.00", and PAID BY is "Casey" "$60.00"

#### Scenario: exactly settled

- **WHEN** an expense of 2000 USD is paid by Taylor and shared only by Taylor
- **THEN** it is "Settled up" "$0.00"

#### Scenario: not involving you

- **WHEN** the name is "Taylor", and from the group's screen, the details screen of an expense of 10001 USD paid by Casey and shared only by Blake is opened
- **THEN** it is "You paid" "$0.00", "Your share" "$0.00", "Settled up" "$0.00"

#### Scenario: the order of the people sharing and their names

- **WHEN** the name is "Taylor", and Brisbane's "Dinner" is split between Blake, Taylor and Casey, in that order; afterwards Casey is renamed "Cass", and Blake is removed from Brisbane
- **THEN** SPLIT is, in order, "Blake", "Taylor (You)", "Cass"

#### Scenario: two payers

- **WHEN** the name is "Taylor", and the details screen of a Dinner of 10001 USD is opened, whose payments are, in order, Casey's 6000 and Taylor's 4001, and which only Taylor and Blake share, in that order
- **THEN** it is "You paid" "$40.01", "Your share" "$50.01", "You owe" "$10.00"; PAID BY is, in order, "Casey" "$60.00" and "Taylor (You)" "$40.01"

#### Scenario: an expense split by percentage

- **WHEN** the name is "Taylor", and the details screen of a Brisbane Dinner of 10001 USD is opened, paid by Casey and saved as By percentage, Taylor 70, Casey 30
- **THEN** after "PAID BY" come, in order, "Casey", "$100.01", "SPLIT", "Taylor (You)", "$70.01", "Casey", "$30.00", "HOW IT WAS SPLIT", "Split", "By percentage", "Taylor (You)", "70%", "Casey", "30%", "Group" and "Brisbane"

#### Scenario: an expense split by percentage, members renamed or removed

- **WHEN** the name is "Taylor", and after a Dinner is saved as By percentage, Taylor 70, Casey 30, Casey is renamed "Cass" and then removed from Brisbane
- **THEN** HOW IT WAS SPLIT has, in order, "Taylor (You)", "70%", "Cass", "30%"

#### Scenario: an expense split By amount

- **WHEN** the name is "Taylor", and the details screen of a Brisbane Dinner of 10001 USD is opened, paid by Casey and saved as By amount, Taylor 20, Casey 10, Blake with no amount, the Left over Shared equally
- **THEN** after "SPLIT" come, in order, "Taylor (You)", "$43.34", "Casey", "$33.34", "Blake", "$23.33", "HOW IT WAS SPLIT", "Split", "By amount", "Taylor (You)", "$20.00", "Casey", "$10.00", "Left over $70.01", "Shared equally", "Group" and "Brisbane"

#### Scenario: an expense split By amount, the Left over shared by only some

- **WHEN** a Dinner of 10001 USD, saved as By amount, Taylor 20, Casey 10, Blake with no amount, with the Left over shared by Casey and Blake; afterwards Casey is renamed "Cass", and Blake is removed from Brisbane
- **THEN** after "Left over $70.01" and "Shared equally" come "Between" and "Casey, Blake", and then "Group"; after the rename and the removal it is "Cass, Blake"

#### Scenario: an expense split By amount, the Left over by percentage

- **WHEN** the name is "Taylor", and a Dinner of 10001 USD, saved as By amount, Taylor 20, Casey 10, Blake with no amount, with the Left over By percentage, Taylor 50, Casey 30, Blake 20
- **THEN** after "Left over $70.01" and "By percentage" come, in order, "Taylor (You)", "50%", "Casey", "30%", "Blake", "20%", and then "Group"

#### Scenario: an expense split By amount, the Left over in proportion

- **WHEN** a Dinner of 10001 USD, saved as By amount, Taylor 20, Casey 10, Blake with no amount, with the Left over In proportion
- **THEN** after "Casey" and "$10.00" come "Left over $70.01" and "In proportion", and then "Group"

#### Scenario: an expense split By amount, filled up

- **WHEN** the name is "Taylor", and the details screen of a Dinner of 10001 USD is opened, saved as By amount, Taylor 70.01, Casey 30
- **THEN** after "HOW IT WAS SPLIT" come, in order, "Split", "By amount", "Taylor (You)", "$70.01", "Casey", "$30.00", and then "Group", with no "Left over"

#### Scenario: an expense split By amount, yen

- **WHEN** the name is "Taylor", the phone region's currency is USD, and the details screen of a Dinner of 1000 JPY is opened, saved as By amount, Taylor 200, Casey 100, the Left over In proportion
- **THEN** after "HOW IT WAS SPLIT" come, in order, "Split", "By amount", "Taylor (You)", "¥200", "Casey", "¥100", "Left over ¥700" and "In proportion"

#### Scenario: an expense split By item

- **WHEN** the name is "Taylor", and the details screen of a Brisbane Dinner of 10001 USD is opened, paid by Casey, split between Taylor, Casey and Blake, and saved as By item: "Wine", 30.01, for Taylor and Casey, and another, with no name, 12, for everyone; the Left over Shared equally
- **THEN** after "SPLIT" come, in order, "Taylor (You)", "$38.34", "Casey", "$38.34", "Blake", "$23.33", "HOW IT WAS SPLIT", "Split", "By item", "Wine", "Taylor (You), Casey", "$30.01", "Item 2", "Everyone", "$12.00", "Left over $58.00", "Shared equally", "Group" and "Brisbane"

#### Scenario: an expense split By item, members renamed or removed

- **WHEN** the name is "Taylor", and after a Dinner is saved as By item, "Wine", 30.01, for Taylor and Casey, and another, with no name, 12, for everyone, Casey is renamed "Cass" and then removed from Brisbane
- **THEN** below "Wine" is "Taylor (You), Cass", and below "Item 2" is still "Everyone"

#### Scenario: an expense split By item, the people an item is for in the order of the people sharing

- **WHEN** the name is "Taylor", and the details screen of a Dinner is opened whose order of the people sharing is Blake, Taylor, Casey, saved as By item, "Wine", 30.01, for Taylor and Blake
- **THEN** below "Wine" is "Blake, Taylor (You)"

#### Scenario: an expense split By item, the Left over split

- **WHEN** the name is "Taylor", and a Dinner of 10001 USD also saved as By item, "Wine", 30.01, for Taylor and Casey, with the Left over shared by Casey and Blake; or with the Left over By percentage, Taylor 50, Casey 30, Blake 20; or with the Left over In proportion
- **THEN** after "Wine", "Taylor (You), Casey" and "$30.01" come, respectively, "Left over $70.00", "Shared equally", "Between", "Casey, Blake"; "Left over $70.00", "By percentage", "Taylor (You)", "50%", "Casey", "30%", "Blake", "20%"; "Left over $70.00", "In proportion"; and then, in each case, "Group"

#### Scenario: an expense split By item, the items adding up to exactly the amount

- **WHEN** the details screen of a Dinner of 10001 USD is opened, saved as By item, "Wine", 70.01, "Steak", 30, each for everyone
- **THEN** after "HOW IT WAS SPLIT" come, in order, "Split", "By item", "Wine", "Everyone", "$70.01", "Steak", "Everyone", "$30.00", and then "Group", with no "Left over"

#### Scenario: an expense split By item, no items

- **WHEN** the details screen of a Dinner of 10001 USD is opened, saved as By item with no items, the Left over Shared equally
- **THEN** after "HOW IT WAS SPLIT" come, in order, "Split", "By item", "Left over $100.01" and "Shared equally", and then "Group"

#### Scenario: an expense split By item, yen

- **WHEN** the name is "Taylor", the phone region's currency is USD, and the details screen of a Dinner of 1000 JPY is opened, saved as By item, "Sake", 301, for Taylor and Casey, the Left over Shared equally
- **THEN** after "HOW IT WAS SPLIT" come, in order, "Split", "By item", "Sake", "Taylor (You), Casey", "¥301", "Left over ¥699" and "Shared equally"

#### Scenario: an expense split equally

- **WHEN** the details screen of a Dinner whose split is Equally is opened
- **THEN** after the "SPLIT" section come, in order, "HOW IT WAS SPLIT", "Split" and "Equally", and then directly "Group", with no percentages

#### Scenario: a note

- **WHEN** the note of a Brisbane expense is "Birthday"
- **THEN** after "Group" "Brisbane" come "NOTE" and "Birthday"

#### Scenario: opening by URL

- **WHEN** the app is opened with `/expenses/` followed by Dinner's ID
- **THEN** Dinner's details screen is shown, without "Expense not found."

#### Scenario: the header

- **WHEN** Dinner's details screen is opened
- **THEN** the header is the same as on a personal expense's details screen, with "Edit" and "Expense actions" on its right

#### Scenario: an expense with no split

- **WHEN** the details screen of a Dinner of 10001 USD is opened that has no stored split and whose shares are, in order, Taylor 7001 and Casey 3000
- **THEN** there is no "HOW IT WAS SPLIT", and right after the "SPLIT" section comes "Group"

### Requirement: LEDGER-67.2 An archived group's expenses are view-only

WHILE an expense's group is archived, the mobile app SHALL show "Shared history" and "Payments and shares are preserved as read-only history. Restore this group before editing." below the amount on its details screen, add a row, "Status" and "Archived · Read-only", after "Group", and disable "Edit" and the "Delete" in "Expense actions" (SHELL-49.1); its card has no Delete: swiping it left reveals no "Delete", and it has no "Delete expense" accessibility action; after the group is restored, these are no longer shown, Edit and Delete can be used again, and the card has Delete again.

#### Scenario: after archiving

- **WHEN** after Brisbane, which has the expense Dinner, is archived, Dinner's details screen is opened
- **THEN** below the amount are "Shared history" and "Payments and shares are preserved as read-only history. Restore this group before editing.", after "Group" "Brisbane" come "Status" "Archived · Read-only", and Edit is disabled; on iOS the Expense actions menu still opens, and "Delete" in it is disabled; on Android, Expense actions' `more_vert` is disabled

#### Scenario: the card

- **WHEN** the name is "Taylor", today is `2026-10-30`, and Brisbane, which has a "Dinner" dated `2026-10-30` that Taylor shares, is archived
- **THEN** on the expense list and on Brisbane's screen alike, Dinner's card has no "Delete expense" accessibility action, and swiping it left reveals no "Delete"

#### Scenario: after restoring

- **WHEN** after Brisbane, which has the expense Dinner, is archived and then restored, Dinner's details screen is opened
- **THEN** there is no "Shared history" and no "Status", Edit can be tapped, and "Delete" in Expense actions can be chosen; Dinner's card has the "Delete expense" accessibility action

### Requirement: LEDGER-68.2 (e2e) On iOS, the lists and New Category opened from the form cover the form

WHERE iOS, WHEN Select Group, Who Paid?, Split Between or the category list is opened from the expense form, or New Category is opened from "+ Add New Category", the mobile app SHALL make it cover the form, and, after it is closed, go back to the form with the form's input all unchanged.

#### Scenario: adding from a group

- **WHEN** on iOS, "Add expense" is tapped on Brisbane's screen, the amount "100.01" and the title "Dinner" are typed, "Flights" is added from "+ Add New Category", "Group, Brisbane" is tapped and then Brisbane is tapped again in Select Group, payers are selected in Who Paid? and people sharing in Split Between, and then Add is tapped
- **THEN** each list and New Category covers the form, after each closes the form's input, the amount "100.01" and the title "Dinner" among it, is all still there, and the category is "Category, Flights"; after the form closes, it goes back to Brisbane's screen, which has this expense's card

### Requirement: LEDGER-70.2 (e2e) Swiping a card left reveals Delete

WHEN the user swipes left the card of a personal expense or of an unarchived group's expense on the expense list or a group's screen, the mobile app SHALL reveal on the right of the card a button showing "Delete", whose accessibility label is "Delete <title> expense"; tapping it moves this expense to the trash (LEDGER-71.3).

#### Scenario: swiping left

- **WHEN** Coffee run's card is swiped left on the expense list
- **THEN** "Delete" is revealed on the right of the card, with the accessibility label "Delete Coffee run expense"

#### Scenario: tapping Delete

- **WHEN** after Coffee run's card is swiped left on the expense list, the revealed "Delete" is tapped
- **THEN** Coffee run's card leaves the expense list, and "Moved to Trash" shows at the bottom of the screen

#### Scenario: a group's screen

- **WHEN** Dinner's card is swiped left on Brisbane's screen, and the revealed "Delete" is tapped
- **THEN** the revealed button's accessibility label is "Delete Dinner expense"; after the tap, Dinner's card leaves Brisbane's screen, and "Deleted from Brisbane" shows at the bottom of the screen (LEDGER-73.3)

### Requirement: LEDGER-71.3 Deleting an expense moves it to the trash

WHEN the user taps the "Delete" that a personal expense's or an unarchived group's expense's card reveals when swiped left, uses the accessibility action named "Delete expense" on these cards, or chooses "Delete" in Expense actions on their details screen (LEDGER-72.2), the mobile app SHALL move this expense to the trash without asking for another confirmation, and only once it is saved take its card off the expense list and the group's screen and stop counting it in the total above the list and in the group's amounts (GROUPS-75.3), showing LEDGER-32.2's message when the expense list has no other expenses it can list and GROUPS-20.2's message when the group has no other expenses that are not in the trash, the same after the app is relaunched; tapping again or using it again before saving finishes still moves it only once; after the app is relaunched it is still in the trash, and when its details screen is opened by URL, or it is moved to the trash on another screen while its details screen is open, the details screen shows only "Expense not found.", as in LEDGER-39.1, with no "Edit" and no "Expense actions" on the header.

#### Scenario: the card's accessibility action

- **WHEN** the name is "Taylor", today is `2026-10-30`, and there are Coffee run, Lunch and Brisbane's Dinner, which Taylor shares, all dated `2026-10-30`
- **THEN** the three cards on the expense list, and Dinner's card on Brisbane's screen, each have an accessibility action named "Delete expense"

#### Scenario: moving to the trash

- **WHEN** today is `2026-10-30`, there are Coffee run, 875 USD, and Lunch, 1250 USD, both dated `2026-10-30`, and "Delete expense" is used on Lunch's card
- **THEN** no alert shows; only Coffee run's card is left, and the total above the list is "$8.75"

#### Scenario: the last one

- **WHEN** with Coffee run the only expense, it is moved to the trash, and then the app is relaunched
- **THEN** after it is moved to the trash, and again after the relaunch, the expense list shows "No expenses to display. Add a personal expense or get involved in a group expense." and the total "—", with no cards

#### Scenario: before saving finishes

- **WHEN** Lunch is moved to the trash, and it has not been saved yet
- **THEN** Lunch's card is still on the expense list; it leaves only once it is saved

#### Scenario: using it again before saving finishes

- **WHEN** "Delete expense" is used on Lunch's card, and used again before saving finishes
- **THEN** Lunch is moved to the trash only once, and the screen reader reads out "Lunch moved to Trash. Undo available." only once

#### Scenario: relaunching

- **WHEN** today is `2026-10-30`, and with only Coffee run and Lunch, both dated `2026-10-30`, after Lunch is moved to the trash, the app is relaunched
- **THEN** the expense list has only Coffee run, and Trash has Lunch

#### Scenario: opening the details screen by URL

- **WHEN** while Lunch is in the trash, the app is opened with `/expenses/` followed by Lunch's ID
- **THEN** the details screen shows only "Expense not found.", with no "Edit" and no "Expense actions" on the header

#### Scenario: a group expense

- **WHEN** the name is "Taylor", and Brisbane has a Dinner that Taylor shares and a Taxi paid by Casey and shared only by Blake; "Delete expense" is used on Taxi's card on Brisbane's screen, and "Delete expense" on Dinner's card on the expense list
- **THEN** no alert shows; Brisbane's screen has no cards and shows "No expenses in this group yet."; the expense list has no card for Dinner; the same after the app is relaunched

#### Scenario: opening a group expense's details screen by URL

- **WHEN** while Dinner is in the trash, the app is opened with `/groups/expenses/` followed by Dinner's ID
- **THEN** the details screen shows only "Expense not found.", with no "Edit" and no "Expense actions" on the header

#### Scenario: deleted on another tab while the details screen is open

- **WHEN** the name is "Taylor", and the details screen of Dinner, which Taylor shares, is opened from Brisbane's screen, the Expenses tab is selected, "Delete expense" is used on Dinner's card, and then the Groups tab is selected again
- **THEN** the details screen on the Groups tab shows only "Expense not found.", with no "Edit" and no "Expense actions" on the header

#### Scenario: the category still counts as used

- **WHEN** while Gym's only expense is in the trash, Gym is removed on Manage Categories
- **THEN** "Archive “Gym”?" shows, and the message is "This category is used by 1 expense. Existing expenses will keep their category, but it will no longer appear for new expenses."

#### Scenario: moved away with Move Expenses…

- **WHEN** while Gym's only expense, Squat rack, is in the trash, Gym is removed on Manage Categories, "Move Expenses…" is chosen, and then Shopping
- **THEN** "Restore Gym" under "ARCHIVED" has a "Delete" action; after Squat rack is restored on Trash, its card's category is "Shopping"

### Requirement: LEDGER-72.2 The details screen's Expense actions menu

The mobile app SHALL put on the header of a personal expense's and a group expense's details screen, on the right of "Edit", a menu with the accessibility label "Expense actions" (SHELL-47.2, SHELL-48.3), holding only a destructive "Delete" (SHELL-53.1); when "Delete" is chosen, it SHALL move this expense to the trash (LEDGER-71.3) and, once it is saved, go back to the expense list or the group's screen that pushed the details screen; choosing it again before saving finishes still goes back only once.

#### Scenario: iOS

- **WHEN** Coffee run's details screen is opened on iOS
- **THEN** on the right of the header are, from right to left, the menu with the icon `ellipsis.circle` and the accessibility label "Expense actions", and a plain "Edit"; the menu holds only "Delete", in the destructive style

#### Scenario: Android

- **WHEN** Coffee run's details screen is opened on Android, and the `more_vert` with the accessibility label "Expense actions" is tapped
- **THEN** on the right of the header are, from left to right, `edit` and `more_vert`; a dialog titled "Expense actions" pops up, listing "Delete" and "Cancel", in order

#### Scenario: choosing Delete

- **WHEN** today is `2026-10-30`, and with Coffee run and Lunch, both dated `2026-10-30`, Lunch's card is tapped on the expense list, and "Delete" is chosen on its details screen
- **THEN** no confirmation shows; it goes back to the expense list, the Expenses tab's stack has only the "Expenses" root screen, only Coffee run's card is left, and "Moved to Trash" shows at the bottom of the screen

#### Scenario: before saving finishes

- **WHEN** Lunch's card is tapped on the expense list, "Delete" is chosen on its details screen, and it has not been saved yet
- **THEN** the details screen is still open, showing Lunch; it goes back to the expense list only once it is saved

#### Scenario: choosing it again before saving finishes

- **WHEN** Lunch's card is tapped on the expense list, and "Delete" is chosen on its details screen, and chosen again before saving finishes
- **THEN** once it is saved, it goes back only once: the tab bar still has Expenses selected, and the Expenses tab's stack has only the "Expenses" root screen; the screen reader reads out "Lunch moved to Trash. Undo available." only once

#### Scenario: an expense not found

- **WHEN** the app is opened with `/expenses/00000000-0000-4000-8000-000000000000`
- **THEN** the header has no "Expense actions"

#### Scenario: a details screen pushed from a group's screen

- **WHEN** Dinner's card is tapped on Brisbane's screen, and "Delete" is chosen on its details screen
- **THEN** no confirmation shows; it goes back to Brisbane's screen, the Groups tab's stack, from bottom to top, is the "Groups" root screen and "Brisbane", Brisbane's screen has no card for Dinner, and "Deleted from Brisbane" shows at the bottom of the screen (LEDGER-73.3)

### Requirement: LEDGER-73.3 Shows the Undo message after an expense is moved to the trash

WHEN the user moves an expense to the trash and the move is saved, the mobile app SHALL show the Undo message at the bottom of the screen (SHELL-67.5), holding, in order, a line of text and a button showing "Undo" whose accessibility label is "Undo deletion of <title>", and have the screen reader read out a sentence: for a personal expense the line is "Moved to Trash" and the sentence read out is "<title> moved to Trash. Undo available."; for a group expense the line is "Deleted from <group name>" and the sentence read out is "<title> deleted from <group name>. Undo available.", whether the expense was deleted on the expense list, on the group's screen or on the details screen, the group's name being the one it had when the move was saved. The line takes only one line, and when it does not fit, its end fades out with a gradient (SHELL-68.1), so what cannot be seen is the end of the group's name, and "Undo" always shows in full; the sentence the screen reader reads out is complete. The message covers the app's screens, and it stays when another tab is selected. When another expense is moved to the trash before the message is hidden, the message becomes that expense's, the Undo time starts again from when that move is saved, and the earlier expense no longer has Undo.

#### Scenario: moving to the trash

- **WHEN** Coffee run is moved to the trash
- **THEN** once the move is saved, "Moved to Trash" and "Undo" show, and "Undo" is a button with the accessibility label "Undo deletion of Coffee run"; the screen reader reads out "Coffee run moved to Trash. Undo available."

#### Scenario: a group expense

- **WHEN** Dinner is moved to the trash on Brisbane's screen; after Undo is tapped, it is moved to the trash again on the expense list
- **THEN** each of the two times, once the move is saved, "Deleted from Brisbane" and "Undo" show, with no "Moved to Trash", and "Undo" is a button with the accessibility label "Undo deletion of Dinner"; each of the two times, the screen reader reads out "Dinner deleted from Brisbane. Undo available."

#### Scenario: the group renamed while the message is still there

- **WHEN** Brisbane's Dinner is moved to the trash, and while the message is still there, Brisbane is renamed "Sydney"
- **THEN** the message is still "Deleted from Brisbane"

#### Scenario: a long group name

- **WHEN** a group's name is 200 "a" letters, and its Dinner is moved to the trash
- **THEN** the line is "Deleted from " followed by these 200 "a" letters, and it takes only one line; the sentence the screen reader reads out has all 200 "a" letters

#### Scenario: not saved yet

- **WHEN** Coffee run is moved to the trash, and the move has not been saved yet
- **THEN** no message shows, and the screen reader reads nothing out

#### Scenario: switching tabs

- **WHEN** the Groups tab is selected while the message for Coffee run, moved to the trash on the expense list, shows
- **THEN** the message is still there; tapping "Undo" still puts Coffee run's card back on the expense list

#### Scenario: deleting another one next

- **WHEN** while the screen reader is off, 3 seconds after Coffee run is moved to the trash, Lunch is moved to the trash
- **THEN** once Lunch's move is saved, the screen reader reads out "Lunch moved to Trash. Undo available.", and the message's button becomes "Undo deletion of Lunch", with no "Undo deletion of Coffee run"; the message is hidden only 5 seconds after Lunch's move is saved, and Coffee run stays in the trash all along

#### Scenario: a group expense deleted after a personal expense

- **WHEN** Coffee run is moved to the trash, and while the message is still there, Brisbane's Dinner is moved to the trash
- **THEN** the message's line changes from "Moved to Trash" to "Deleted from Brisbane", and the button becomes "Undo deletion of Dinner"

### Requirement: LEDGER-74.2 When the Undo message is hidden

The mobile app SHALL hide the Undo message once the Undo time has passed from when the expense's move was saved, the expense staying in the trash; when the screen reader is turned on or off while the message shows, the full Undo time of this expense starts again from that moment, by the screen reader's current state. When, before the message is hidden, the expense is restored on Trash or on its group's Deleted Expenses (LEDGER-79.6, LEDGER-243.1), or is permanently deleted on Trash, by itself or by emptying the trash, the mobile app SHALL hide the message at once (for an applied event that takes it out of the trash, see SYNC-44.1).

#### Scenario: 5 seconds

- **WHEN** Coffee run is moved to the trash while the screen reader is off
- **THEN** 4.9 seconds after the move is saved, the message still shows, and at 5 seconds it is hidden; Trash has Coffee run

#### Scenario: 15 seconds

- **WHEN** Coffee run is moved to the trash while the screen reader is on
- **THEN** 14.9 seconds after the move is saved, the message still shows, and at 15 seconds it is hidden

#### Scenario: turning the screen reader on

- **WHEN** the screen reader is off, and 2 seconds after the message shows, the screen reader is turned on
- **THEN** 14.9 seconds from then, the message still shows, and at 15 seconds it is hidden

#### Scenario: turning the screen reader off

- **WHEN** the screen reader is on, and 5 seconds after the message shows, the screen reader is turned off
- **THEN** 4.9 seconds from then, the message still shows, and at 5 seconds it is hidden

#### Scenario: restoring or permanently deleting on Trash

- **WHEN** Coffee run is moved to the trash, and while the message is still there, it is opened on Trash and "Restore" is tapped, or "Delete Permanently" is chosen and then "Delete" is tapped
- **THEN** once that is saved, the message is hidden

#### Scenario: restoring on Deleted Expenses

- **WHEN** Brisbane's Dinner is moved to the trash, and while the message is still there, it is opened on Brisbane's Deleted Expenses and "Restore" is tapped
- **THEN** once that is saved, the message is hidden

#### Scenario: emptying the trash

- **WHEN** Coffee run is moved to the trash, and while the message is still there, the trash is emptied on Trash
- **THEN** once that is saved, the message is hidden

#### Scenario: restoring another one

- **WHEN** Lunch is already in the trash, Coffee run is moved to the trash, and while the message is still there, Lunch is restored on Trash
- **THEN** Coffee run's message is still there

### Requirement: LEDGER-75.5 Restores the expense when Undo is tapped

WHEN the user taps "Undo" on the Undo message, the mobile app SHALL, without asking for another confirmation, restore this expense from the trash and, once that is saved, hide the message, put the expense's card back on the expense list and on the group's screen, by LEDGER-31.5, LEDGER-64.5 and GROUPS-61.7, where it belongs in that screen's sort order (LEDGER-121.1), count it again, by LEDGER-35.6, in the total above the list and in the group's amounts (GROUPS-75.3), and no longer show it on Trash or on its group's Deleted Expenses (LEDGER-77.4, LEDGER-241.2). Restoring also counts as writing this expense (LEDGER-120.1), so when the sort order is Recently Edited, it goes to the top. When its date is not in a screen's period, that screen's period changes to its month by LEDGER-117.2, so after restoring, every screen that can list it has its card; on a screen that is searching, the card is there only when the expense matches the search text (LEDGER-125.2). When this expense's group becomes a read-only copy after the message shows, LEDGER-392.3 applies.

#### Scenario: tapping Undo

- **WHEN** today is `2026-10-30`; Coffee run, 875 USD, and Lunch, 1250 USD, both dated `2026-10-30`, are added in that order; Lunch is moved to the trash, and then "Undo" is tapped
- **THEN** no alert shows, and the message is hidden; the cards, from top to bottom, are Lunch, Coffee run again, and the total above the list is "$21.25"; Trash shows only "No deleted expenses."

#### Scenario: the earlier position

- **WHEN** today is `2026-10-30`; "E", "F" and "D", all dated `2026-10-01`, are added in that order; F is moved to the trash, and then "Undo" is tapped
- **THEN** the cards, from top to bottom, are still D, F, E

#### Scenario: another sort order

- **WHEN** today is `2026-10-30`; "E", "F" and "D", all dated `2026-10-01`, are added in that order; the expense list's sort order is changed to Oldest First; F is moved to the trash, and then "Undo" is tapped
- **THEN** the cards, from top to bottom, are E, F, D

#### Scenario: the date not in the period

- **WHEN** today is `2026-10-30`; while the period is September 2026, Lunch, dated `2026-09-12`, is moved to the trash; "Next period" is tapped, and then "Undo"
- **THEN** the period row is "September 2026" again, there is Lunch's card, and the total above the list counts it again

#### Scenario: after deleting from the details screen

- **WHEN** "Delete" is chosen on Lunch's details screen, and once back on the expense list, "Undo" is tapped
- **THEN** Lunch's card is back on the expense list, and the Expenses tab's stack still has only the "Expenses" root screen

#### Scenario: relaunching

- **WHEN** today is `2026-10-30`; Coffee run and Lunch, both dated `2026-10-30`, are added in that order; Lunch is moved to the trash, "Undo" is tapped, and the app is relaunched
- **THEN** the cards, from top to bottom, are still Lunch, Coffee run

#### Scenario: a group expense

- **WHEN** the name is "Taylor", and Brisbane has Dinner, shared by Taylor, and Taxi, paid by Casey and shared only by Blake; on Brisbane's screen, Taxi is moved to the trash and then "Undo" is tapped, and then Dinner is moved to the trash and then "Undo" is tapped
- **THEN** Brisbane's screen has Taxi's and Dinner's cards again; the expense list has Dinner's card again, and not Taxi's

### Requirement: LEDGER-76.2 The Trash row in Settings shows the count of personal expenses

The mobile app SHALL show, to the right of the text of the "Trash" row on the Settings root screen, the count of personal expenses in the trash, "0" when there are none, the row's accessibility label being "Trash, <count>"; group expenses in the trash are not counted, as they are in their group's Deleted Expenses (LEDGER-241.2). Before the Settings root screen has finished reading the stored expenses, the mobile app SHALL show no count, and the row's accessibility label is "Trash".

#### Scenario: nothing deleted yet

- **WHEN** the app launches for the first time, and the Settings tab is selected
- **THEN** to the right of "Trash" is "0", and the row's accessibility label is "Trash, 0"

#### Scenario: deleting two

- **WHEN** after Coffee run and Lunch are moved to the trash, the Settings tab is selected
- **THEN** to the right of "Trash" is "2", and the row's accessibility label is "Trash, 2"

#### Scenario: restoring one

- **WHEN** after Coffee run and Lunch are moved to the trash, Lunch is restored on Trash, and then the user goes back to the Settings root screen
- **THEN** to the right of "Trash" is "1", and the row's accessibility label is "Trash, 1"

#### Scenario: before reading finishes

- **WHEN** with Lunch in the trash, the app is opened and the Settings tab is selected, and the Settings root screen has not finished reading the stored expenses
- **THEN** there is no count to the right of "Trash", and the row's accessibility label is "Trash"; once reading finishes, the count to the right is "1", and the accessibility label is "Trash, 1"

#### Scenario: group expenses are not counted

- **WHEN** after Coffee run and Brisbane's Dinner are moved to the trash, the Settings tab is selected
- **THEN** to the right of "Trash" is "1", and the row's accessibility label is "Trash, 1"

#### Scenario: only group expenses

- **WHEN** the Settings tab is selected while only Brisbane's Dinner is in the trash
- **THEN** to the right of "Trash" is "0", and the row's accessibility label is "Trash, 0"

### Requirement: LEDGER-77.4 Trash lists the personal expenses in the trash

The mobile app SHALL list on Trash, from top to bottom, the card of each personal expense in the trash, in the order they were moved to the trash, the last moved in at the top; group expenses are not listed here, whether they were deleted on the expense list, on the group's screen or on the details screen: they are in that group's Deleted Expenses (LEDGER-241.2). What a card shows and what the screen reader reads are the same as for a card on the expense list (LEDGER-33.5, LEDGER-34.2, LEDGER-40.2); no card can be swiped left, and no card has the "Delete expense" action. When there are no personal expenses in the trash, the mobile app SHALL show only "No deleted expenses.", but it does not show this sentence before it has finished reading the stored expenses.

#### Scenario: in the order they were moved in

- **WHEN** "A" dated `2025-01-03`, "B" dated `2025-01-01` and "C" dated `2025-01-02` are added in that order; A, C and B are then moved to the trash in that order, and Trash is opened
- **THEN** the cards, from top to bottom, are B, C, A

#### Scenario: moved in again

- **WHEN** "A" dated `2025-01-03`, "B" dated `2025-01-01` and "C" dated `2025-01-02` are added in that order; A, C and B are then moved to the trash in that order; A is restored on Trash, and then A is moved to the trash again
- **THEN** the cards, from top to bottom, are A, B, C

#### Scenario: the card's content

- **WHEN** Coffee run, 875 USD, Food & Dining, `2026-10-30`, with the note "Morning treat", is moved to the trash, and Trash is opened
- **THEN** the card shows, in order, "Coffee run", "$8.75" and "Food & Dining", without "Morning treat"; the screen reader reads it as one button, reading, in order, these three and "Oct 30, 2026"; the card has no "Delete expense" action

#### Scenario: only those in the trash

- **WHEN** there are Coffee run and Lunch, and only Lunch is moved to the trash
- **THEN** Trash has only Lunch's card

#### Scenario: the category archived

- **WHEN** while Squat rack, Gym's only expense, is in the trash, Gym is archived
- **THEN** on Trash, the category on Squat rack's card is "Gym (Archived)", and the screen reader reads "Gym (Archived)" too

#### Scenario: group expenses are not here

- **WHEN** Coffee run is moved to the trash, Brisbane's Dinner is moved to the trash on the expense list, Taxi, paid by Casey and shared only by Blake, is moved to the trash on Brisbane's screen, and Trash is opened
- **THEN** Trash has only Coffee run's card

#### Scenario: only group expenses

- **WHEN** Trash is opened while only Brisbane's Dinner is in the trash
- **THEN** it shows only "No deleted expenses.", with no cards

#### Scenario: while Trash is open

- **WHEN** while Trash is open, Lunch is moved to the trash from the Expenses tab, and then the Settings tab is selected
- **THEN** Trash has Lunch's card

#### Scenario: empty

- **WHEN** Trash is opened after the first launch
- **THEN** it shows only "No deleted expenses.", with no cards

#### Scenario: before reading finishes

- **WHEN** with Lunch in the trash, the app is opened and Trash is opened, and Trash has not finished reading the stored expenses
- **THEN** there is no "No deleted expenses."; once reading finishes, Lunch's card shows

### Requirement: LEDGER-78.5 Tapping a card on Trash pushes the read-only details screen

WHEN the user taps a card on Trash, the mobile app SHALL push this expense's read-only details screen on the Settings tab, with the URL `/settings/trash/<expense's ID>` and the title "Expense", showing at the top "This expense is in the Trash.", below it a button with the accessibility label "Restore", and below that the same content of the expense as the details screen (LEDGER-37.3); the header has no "Edit", only the menu with the accessibility label "Expense actions" (SHELL-47.2, SHELL-48.3), which holds only a destructive "Delete Permanently" (SHELL-53.1). Tapped two times in a row, it still pushes only one read-only details screen, and going back returns to Trash; from the push until the expense has been read, it does not show "Expense not found." at any time. The read-only details screen follows the stored expense: when the ID in the URL is not a personal expense in the trash (it is not an expense, it is not in the trash, or it is a group expense, whose read-only details screen follows LEDGER-242.2), or when, after it is opened, that expense leaves the trash through an action elsewhere (for example, Undo on the Undo message), the mobile app SHALL show only "Expense not found.", with no menu on the header.

#### Scenario: tapping a card

- **WHEN** Coffee run, 875 USD, Shopping, `2024-12-25`, with the note "Morning treat", is moved to the trash, and its card is tapped on Trash
- **THEN** Settings is still selected on the tab bar, the Settings tab's stack, from bottom to top, is the "Settings" root screen, "Trash" and "Expense", and the URL is `/settings/trash/` followed by Coffee run's ID; from top to bottom, it shows, in order, "This expense is in the Trash.", "Restore", "Coffee run", "$8.75", "Dec 25, 2024", "Shopping", "NOTE" and "Morning treat"

#### Scenario: iOS's header

- **WHEN** Coffee run's read-only details screen is opened on iOS
- **THEN** on the right of the header there is only the menu with the icon `ellipsis.circle` and the accessibility label "Expense actions", which holds only a destructive "Delete Permanently"; there is no "Edit"

#### Scenario: Android's header

- **WHEN** on Android, Coffee run's read-only details screen is opened, and the `more_vert` with the accessibility label "Expense actions" is tapped
- **THEN** on the right of the header there is only `more_vert`; a dialog titled "Expense actions" pops up, listing, in order, "Delete Permanently" and "Cancel"

#### Scenario: tapping two times in a row

- **WHEN** Coffee run's card on Trash is tapped two times in a row
- **THEN** only one read-only details screen is pushed; going back once returns to Trash

#### Scenario: going back

- **WHEN** the user goes back from the read-only details screen, or presses the back button on Android
- **THEN** it returns to Trash, and Settings is still selected on the tab bar

#### Scenario: before reading finishes

- **WHEN** Coffee run's card on Trash is tapped, and the read-only details screen has not finished reading the expense
- **THEN** "Expense not found." is not shown

#### Scenario: an expense not in the trash

- **WHEN** while Lunch is not in the trash, the app is opened with `/settings/trash/` followed by Lunch's ID
- **THEN** the title is "Expense", it shows only "Expense not found.", and the header has no "Expense actions"

#### Scenario: a group expense in the trash

- **WHEN** while Brisbane's Dinner is in the trash, the app is opened with `/settings/trash/` followed by Dinner's ID
- **THEN** the title is "Expense", it shows only "Expense not found.", with no "Restore", and the header has no "Expense actions"

#### Scenario: the category archived

- **WHEN** while Squat rack, Gym's only expense, is in the trash, Gym is archived, and then Squat rack's read-only details screen is opened
- **THEN** the category is "Gym (Archived)"

#### Scenario: restored by Undo after it is opened

- **WHEN** Coffee run is moved to the trash; while the message is still there, its read-only details screen is opened, and then "Undo" on the message is tapped
- **THEN** the read-only details screen shows only "Expense not found.", and the header has no "Expense actions"

### Requirement: LEDGER-79.6 Restores from the trash when Restore is tapped on Trash's read-only details screen

WHEN the user taps "Restore" on Trash's read-only details screen, the mobile app SHALL, without asking for another confirmation, restore this expense from the trash and, once that is saved, go back to Trash, no longer show the expense on Trash, put it back on the expense list, by LEDGER-31.5, where it belongs in the sort order (LEDGER-121.1), and count it again, by LEDGER-35.6, in the total above the list; tapped again before saving finishes, Restore still restores the expense only once and goes back only once. Restoring also counts as writing this expense (LEDGER-120.1), so when the sort order is Recently Edited, it goes to the top. When its date is not in the expense list's period, the period changes to its month by LEDGER-117.2, so after restoring, the expense list has its card; while searching, the card is there only when the expense matches the search text (LEDGER-125.2). A group expense is restored on its group's Deleted Expenses (LEDGER-243.1).

#### Scenario: restoring

- **WHEN** today is `2026-10-30`; "E", "F" and "D", all dated `2026-10-01`, are added in that order; F is moved to the trash, F is opened on Trash, and "Restore" is tapped
- **THEN** no alert shows; it is back on Trash, which shows only "No deleted expenses."; the expense list, from top to bottom, is D, F, E

#### Scenario: another sort order

- **WHEN** "A" and "B" are added in that order; the expense list's sort order is changed to Recently Edited; A is moved to the trash, and then "C" is added; then A is opened on Trash, and "Restore" is tapped
- **THEN** the expense list, from top to bottom, is A, C, B

#### Scenario: the date not in the period

- **WHEN** today is `2026-10-30`; while the period is September 2026, Lunch, dated `2026-09-12`, is moved to the trash; "Next period" is tapped, and then Lunch is restored from Trash
- **THEN** back on the Expenses tab, the expense list's period row is "September 2026", and there is Lunch's card

#### Scenario: the same as before it was moved to the trash

- **WHEN** Coffee run, 875 USD, Shopping, `2024-12-25`, with the note "Morning treat", is added, and the expense list's period changes to December 2024 (LEDGER-117.2); it is moved to the trash and then restored, and then its details screen is opened
- **THEN** the expense list has its card, and the total above the list is "$8.75" again; the details screen shows, in order, "Coffee run", "$8.75", "Dec 25, 2024", "Shopping", "NOTE" and "Morning treat"

#### Scenario: before saving finishes

- **WHEN** "Restore" is tapped, and the restore has not been saved yet
- **THEN** the read-only details screen is still open; only once it is saved does it go back to Trash

#### Scenario: tapping again before saving finishes

- **WHEN** "Restore" is tapped, and tapped again before saving finishes
- **THEN** once it is saved, it goes back only once: the Settings tab's stack, from bottom to top, is the "Settings" root screen and "Trash"

### Requirement: LEDGER-80.2 Confirms before permanently deleting a personal expense when Delete Permanently is chosen

WHEN the user chooses "Delete Permanently" in Expense actions on a personal expense's read-only details screen, the mobile app SHALL show an alert titled "Delete Expense?" with the message "This permanently deletes the expense.", whose options are "Cancel" and the destructive "Delete": tapping Delete permanently deletes the expense and, once that is saved, goes back to Trash, and the expense no longer appears on any screen and no longer counts as using its category; tapping Cancel changes nothing. A group expense cannot be permanently deleted, whether or not its group is a shared ledger (sync): it can only stay in the trash or be restored (LEDGER-242.2, LEDGER-243.1).

#### Scenario: permanently deleting

- **WHEN** with Coffee run and Lunch in the trash, "Delete Permanently" is chosen on Lunch's read-only details screen, and then "Delete" is tapped
- **THEN** it goes back to Trash, with only Coffee run's card left; after the app is relaunched, Trash still has only Coffee run, and the expense list has no Lunch either

#### Scenario: the alert

- **WHEN** "Delete Permanently" is chosen on the read-only details screen
- **THEN** "Delete Expense?" shows, with the message "This permanently deletes the expense.", and the options Cancel and the destructive Delete

#### Scenario: canceling

- **WHEN** with Coffee run and Lunch in the trash, "Delete Permanently" is chosen on Lunch's read-only details screen, and then "Cancel" is tapped
- **THEN** the read-only details screen is still open, and Lunch is still in Trash

#### Scenario: the category no longer in use

- **WHEN** Gym's only expense is in the trash; after it is permanently deleted, Gym is removed on Manage Categories
- **THEN** "Delete Category?" shows

#### Scenario: a group expense

- **WHEN** Brisbane's Dinner is in the trash, and its read-only details screen is opened on Brisbane's Deleted Expenses
- **THEN** the header has no "Expense actions", and so no "Delete Permanently"; Dinner can only be restored, by tapping "Restore"

### Requirement: LEDGER-81.3 Empty Trash confirms before emptying Trash

WHILE there are personal expenses in the trash, the mobile app SHALL show a button with the accessibility label "Empty Trash" above the cards on Trash; when it is tapped, show an alert titled "Empty Trash?" with the message "This permanently deletes the expenses in the Trash.", whose options are "Cancel" and the destructive "Empty Trash": tapping Empty Trash permanently deletes every personal expense in the trash, that is, each one Trash lists (LEDGER-77.4), and once that is saved Trash shows only "No deleted expenses."; the group expenses in the trash are all left as they are, still on their groups' Deleted Expenses (LEDGER-80.2, LEDGER-241.2); tapping Cancel changes nothing. When there are no personal expenses in the trash, it SHALL not show this button.

#### Scenario: emptying

- **WHEN** today is `2026-10-30`, and there is Tea, dated `2026-10-30`; Coffee run and Lunch are moved to the trash, "Empty Trash" is tapped on Trash, and then "Empty Trash" in the alert
- **THEN** Trash shows only "No deleted expenses.", with no "Empty Trash" button; Trash on the Settings root screen is "0"; the expense list has only Tea; and the same after the app is relaunched

#### Scenario: where the button is

- **WHEN** Trash is opened while Coffee run is in the trash
- **THEN** "Empty Trash" is above Coffee run's card

#### Scenario: the alert

- **WHEN** "Empty Trash" is tapped
- **THEN** "Empty Trash?" shows, with the message "This permanently deletes the expenses in the Trash.", and the options Cancel and the destructive Empty Trash

#### Scenario: canceling

- **WHEN** with Coffee run and Lunch in the trash, "Cancel" is tapped after "Empty Trash"
- **THEN** Trash still has Coffee run's and Lunch's cards

#### Scenario: empty

- **WHEN** Trash is opened after the first launch
- **THEN** there is no "Empty Trash" button

#### Scenario: the category no longer in use

- **WHEN** Gym's only expense is in the trash; after the trash is emptied, Gym is removed on Manage Categories
- **THEN** "Delete Category?" shows

#### Scenario: group expenses left as they are

- **WHEN** with Coffee run and Brisbane's Dinner in the trash, "Empty Trash" is tapped on Trash, and then "Empty Trash" in the alert
- **THEN** Trash shows only "No deleted expenses.", with no "Empty Trash" button; Brisbane's Deleted Expenses still has Dinner's card; the local data has no Coffee run, and Dinner and its payments and shares are all still there

#### Scenario: only group expenses

- **WHEN** Trash is opened while only Brisbane's Dinner is in the trash
- **THEN** it shows only "No deleted expenses.", with no "Empty Trash" button

### Requirement: LEDGER-82.2 Shows an alert when a change to the trash cannot be saved

IF moving to the trash, Undo, Restore, Delete Permanently or Empty Trash cannot be saved to the local data, THEN the mobile app SHALL show an alert titled "Unable to Update Trash" with the message "Your change could not be saved. Please try again.", leave the screen as it was, and leave the local data as it was before the action. Only one kind of Undo does not show this alert: when the expense's group has become a read-only copy after the Undo message was shown, only LEDGER-392.3's "Read-only Copy" shows, and the message is hidden as that requirement says; the copy is the cause, and trying again would not succeed either.

#### Scenario: moving to the trash

- **WHEN** while the database cannot be written, "Delete expense" is used on Coffee run's card
- **THEN** the alert titled "Unable to Update Trash" shows, with the message "Your change could not be saved. Please try again.", and no Undo message shows; Coffee run's card is still on the expense list, and in the local data Coffee run is still not in the trash and nothing else has changed

#### Scenario: deleting from the details screen

- **WHEN** while the database cannot be written, "Delete" is chosen on Coffee run's details screen
- **THEN** the alert titled "Unable to Update Trash" shows, with the message "Your change could not be saved. Please try again.", and the details screen is still open

#### Scenario: Undo

- **WHEN** after Coffee run is moved to the trash, the database cannot be written; "Undo" is tapped
- **THEN** the alert titled "Unable to Update Trash" shows, with the message "Your change could not be saved. Please try again.", the Undo message is still there, and Coffee run's card is still not on the expense list

#### Scenario: Undo after the group has become a read-only copy

- **WHEN** Lunch is moved to the trash on the screen of the shared ledger Brisbane; while the Undo message is still there, Brisbane becomes a read-only copy, and then the database cannot be written; "Undo" is tapped
- **THEN** only the "Read-only Copy" alert shows (LEDGER-392.3), not the alert titled "Unable to Update Trash"; the message is hidden, and Lunch is still in the trash

#### Scenario: Restore and Delete Permanently

- **WHEN** while the database cannot be written, "Restore" is tapped on Coffee run's read-only details screen, or "Delete Permanently" is chosen and then "Delete" tapped
- **THEN** the alert titled "Unable to Update Trash" shows, with the message "Your change could not be saved. Please try again.", the read-only details screen is still open, and Coffee run is still in Trash

#### Scenario: restoring on Deleted Expenses

- **WHEN** while the database cannot be written, Dinner's read-only details screen is opened on Brisbane's Deleted Expenses, and "Restore" is tapped
- **THEN** the alert titled "Unable to Update Trash" shows, with the message "Your change could not be saved. Please try again.", the read-only details screen is still open, and Dinner is still on Brisbane's Deleted Expenses

#### Scenario: Empty Trash

- **WHEN** while the database cannot be written, the trash holding Coffee run and Lunch is emptied
- **THEN** the alert titled "Unable to Update Trash" shows, with the message "Your change could not be saved. Please try again.", and Trash still has these two cards

#### Scenario: a write failing partway

- **WHEN** while an expense is moved to the trash or the trash is emptied, one write fails after every write before it succeeded, whichever write it is
- **THEN** the alert titled "Unable to Update Trash" shows, with the message "Your change could not be saved. Please try again.", and in the local data the expense is still not in the trash, or the trash still holds what it held, and nothing else has changed

#### Scenario: trying again

- **WHEN** after the failure, the database recovers, and Coffee run is moved to the trash again
- **THEN** Coffee run's card leaves the expense list, and the Undo message shows

#### Scenario: tapping Undo again after it could not be saved

- **WHEN** after Coffee run is moved to the trash, the database cannot be written; "Undo" is tapped, and this alert shows; after the database recovers, "Undo" is tapped again
- **THEN** this is a new Undo (LEDGER-75.5): Coffee run comes back to the expense list, the message is hidden, and no alert shows

### Requirement: LEDGER-241.2 A group's Deleted Expenses lists this group's expenses in the trash

The mobile app SHALL list, on a group's Deleted Expenses, that is, the screen titled "Deleted Expenses" pushed from Group actions on the group's screen (groups' GROUPS-174.2), a card for each of this group's expenses in the trash, from top to bottom in the order they were moved to the trash, the last moved in at the top: those that do not involve you are listed too, and other groups' expenses and personal expenses are not; an expense is listed whether it was deleted on the expense list, the group's screen or a details screen, and whether this phone deleted it or it came into the trash when another phone's event was applied (sync's SYNC-29.3), so every member of a shared ledger sees deleted expenses on their own phone; whether or not the group is a shared ledger, the expenses of archived groups and of read-only copies are listed as well. What a card shows and what the screen reader reads are the same as for the cards on the group's screen (GROUPS-61.7): the amount is the expense's full amount, and on the right of the category line is the payer; no card can be swiped left, and none has the "Delete expense" action; above each run of cards on the same day, the day's date is shown as LEDGER-102.1 says, as on Trash. This screen has no period row, total, search, filters, sorting or "Add expense" button, and no button to permanently delete or to empty (LEDGER-80.2): the list is not split by period, and lists every expense. This group's repayments in the trash are listed here too, as repayment rows among the cards (LEDGER-379.1). When this group has no expenses and no repayments in the trash, it SHALL show only "No deleted expenses.", but not show this sentence before the stored expenses and repayments have been read. The list follows the stored expenses: when, while it is open, an expense comes into or leaves this group's trash, it shows the new data without being reopened.

#### Scenario: in the order they were moved in

- **WHEN** Brisbane has Dinner, Taxi and Lunch; Dinner, Lunch and Taxi are moved to the trash in that order, Lunch being deleted on the expense list; Brisbane's Deleted Expenses is opened
- **THEN** the title is "Deleted Expenses", and the cards from top to bottom are Taxi, Lunch, Dinner; there is no period row, total or "Add expense" button

#### Scenario: the card's content

- **WHEN** Brisbane's Dinner (10001 USD, Food & Dining, `2026-10-30`, paid by Casey, split between Blake, Taylor and Casey in that order) is moved to the trash, and Brisbane's Deleted Expenses is opened
- **THEN** Dinner's card shows, in order, "Dinner", "$100.01", "Food & Dining", "Paid by Casey", and the screen reader reads it as one button, reading these four in order and "Oct 30, 2026"; the card has no "Delete expense" action

#### Scenario: dates

- **WHEN** Brisbane's Taxi of `2026-10-29` and Dinner of `2026-10-30` are moved to the trash in that order, and Brisbane's Deleted Expenses is opened
- **THEN** from top to bottom there are "Oct 30, 2026", Dinner's card, "Oct 29, 2026" and Taxi's card

#### Scenario: a group expense that does not involve you

- **WHEN** on Brisbane's screen, Taxi of 2500 USD, paid by Casey and shared only by Blake, is moved to the trash
- **THEN** Brisbane's Deleted Expenses has Taxi's card, with the amount "$25.00"

#### Scenario: only this group's

- **WHEN** the trash holds the personal expense Coffee run, Brisbane's Dinner and Tokyo's Ramen
- **THEN** Brisbane's Deleted Expenses has only Dinner's card, and Tokyo's only Ramen's

#### Scenario: after the last one is restored

- **WHEN** while only Dinner is in Brisbane's trash and Deleted Expenses is open, "Undo" is tapped in the Undo message
- **THEN** without being reopened, Deleted Expenses shows only "No deleted expenses.", with no cards

#### Scenario: while it is open

- **WHEN** while Brisbane's Deleted Expenses is open and lists Dinner, the user switches to the Expenses tab, moves Brisbane's Lunch to the trash, and switches back
- **THEN** the cards from top to bottom are Lunch, Dinner

#### Scenario: an archived group

- **WHEN** while Dinner is in the trash, Brisbane is archived; Brisbane's screen is opened from Archived Groups, and then its Deleted Expenses
- **THEN** Settings is still selected on the tab bar, and there is Dinner's card

#### Scenario: before reading finishes

- **WHEN** with Dinner in Brisbane's trash, its Deleted Expenses is opened, and the stored expenses have not all been read yet
- **THEN** there is no "No deleted expenses."; once reading finishes, Dinner's card shows

#### Scenario: only a repayment in the trash

- **WHEN** Brisbane's trash has no expenses, only one deleted repayment, and its Deleted Expenses is opened
- **THEN** there is that repayment's row, and no "No deleted expenses."

### Requirement: LEDGER-242.2 Tapping a card on Deleted Expenses pushes the read-only details screen

WHEN the user taps a card on Deleted Expenses, the mobile app SHALL push the expense's read-only details screen on the same tab, titled "Expense", with "This expense is in Deleted Expenses." at the top, a button with the accessibility label "Restore" below it, and below that the same expense content as on the details screen (LEDGER-66.6), with the "HOW IT WAS SPLIT" section too when the expense has a split, and with LEDGER-67.2's "Status" after "Group" when the group is archived, but without that requirement's "Shared history" and the description that goes with it; the header has no "Edit" and no "Expense actions": a group expense cannot be permanently deleted (LEDGER-80.2). Tapping two times in a row still pushes only one read-only details screen, and going back returns to Deleted Expenses; from the push until the expense has been read, "Expense not found." is not shown at any time. The read-only details screen follows the stored expense: when, after it is opened, the expense leaves the trash, by Undo in the Undo message or when another phone's event restoring it is applied (sync's SYNC-29.3), it SHALL show only "Expense not found.", with no "Restore".

#### Scenario: tapping a card

- **WHEN** Brisbane's Dinner (6000 USD, Food & Dining, `2026-10-30`, paid by Taylor, split between Taylor, Casey and Blake in that order) is moved to the trash, and its card is tapped on Brisbane's Deleted Expenses
- **THEN** Groups is still selected on the tab bar, and the Groups tab's stack, from bottom to top, is the "Groups" root screen, "Brisbane", "Deleted Expenses" and "Expense"; from top to bottom it shows, in order, "This expense is in Deleted Expenses.", "Restore", "Dinner", "$60.00", "Oct 30, 2026", "Food & Dining", "YOUR POSITION", "You paid", "$60.00", "Your share", "$20.00", "You are owed", "$40.00", "PAID BY", "Taylor (You)", "$60.00", "SPLIT", "Taylor (You)", "$20.00", "Casey", "$20.00", "Blake", "$20.00", "Group", "Brisbane"; the header has no "Edit" and no "Expense actions"

#### Scenario: tapping two times in a row

- **WHEN** Dinner's card on Deleted Expenses is tapped two times in a row
- **THEN** only one read-only details screen is pushed; going back once returns to Deleted Expenses

#### Scenario: before reading finishes

- **WHEN** Dinner's card on Deleted Expenses is tapped, and the read-only details screen has not finished reading the expense
- **THEN** "Expense not found." is not shown

#### Scenario: the group archived

- **WHEN** while Dinner is in the trash, Brisbane is archived; Brisbane's Deleted Expenses is opened from Archived Groups, and Dinner's card is tapped
- **THEN** the read-only details screen is pushed on the Settings tab; after "Group" "Brisbane" come "Status" "Archived · Read-only"; there is no "Shared history" and no "Payments and shares are preserved as read-only history. Restore this group before editing."

#### Scenario: restored by Undo after it is opened

- **WHEN** Dinner is moved to the trash; while the message is still there, its read-only details screen is opened, and then "Undo" is tapped in the message
- **THEN** the read-only details screen shows only "Expense not found.", with no "Restore"

#### Scenario: restored by another phone after it is opened

- **WHEN** Brisbane is a shared ledger, and another phone moved Dinner to the trash; after its read-only details screen is opened, the event of the other phone restoring it is applied
- **THEN** the read-only details screen shows only "Expense not found.", with no "Restore"

#### Scenario: an expense split by percentage

- **WHEN** the name is "Taylor", and Dinner, saved as By percentage, Taylor 70, Casey 30, is moved to the trash, and its card is tapped on Brisbane's Deleted Expenses
- **THEN** on the read-only details screen, after the "SPLIT" section come "HOW IT WAS SPLIT", "Split", "By percentage", "Taylor (You)", "70%", "Casey", "30%"

### Requirement: LEDGER-243.1 Tapping Restore on Deleted Expenses' read-only details screen restores the group expense

WHEN the user taps "Restore" on a read-only details screen of Deleted Expenses, the mobile app SHALL restore the expense from the trash without asking for another confirmation and, once that is saved, go back to Deleted Expenses, where it no longer appears, put it back on the expense list and the group's screen as LEDGER-64.5 and GROUPS-61.7 say, where it belongs in that screen's sort order (LEDGER-121.1), and count it, as LEDGER-35.6 says, in the total above the list and in the group's amounts (GROUPS-75.3). Any member's phone can restore it, not only the one that deleted it: in a shared ledger, the event a restore writes follows sync's SYNC-24.1, and the same holds for an expense another phone deleted. When the group is archived, it is restored all the same, and goes back onto the archived group's screen, view-only as LEDGER-67.2 says; a read-only copy's expense cannot be restored (LEDGER-222.2). Tapping again before saving finishes still restores only once and goes back only once. Restoring also counts as writing the expense (LEDGER-120.1), so when the sort order is Recently Edited, it goes to the top. When its date is not in a screen's period, that screen's period changes to its month as LEDGER-117.2 says, so after restoring, every screen that can list it has its card; on a screen that is searching, it has it only when the expense matches the search text (LEDGER-125.2); when a screen's filters keep it out, LEDGER-142.1 applies.

#### Scenario: restoring

- **WHEN** the name is "Taylor", and Brisbane has Lunch; Dinner, which Taylor shares, is moved to the trash, opened on Brisbane's Deleted Expenses, and "Restore" is tapped
- **THEN** no alert shows; it goes back to Deleted Expenses, which shows only "No deleted expenses."; Brisbane's screen and the expense list have Dinner's card again, and Brisbane's total counts it again

#### Scenario: a group expense that does not involve you

- **WHEN** the name is "Taylor", and on Brisbane's screen, Taxi, paid by Casey and shared only by Blake, is moved to the trash, opened on Brisbane's Deleted Expenses, and "Restore" is tapped
- **THEN** it goes back to Deleted Expenses, which shows only "No deleted expenses."; Brisbane's screen has Taxi's card again, and the expense list does not

#### Scenario: deleted by another phone

- **WHEN** Brisbane is a shared ledger, and the event of another phone moving Dinner to the trash is applied; Dinner is opened on Brisbane's Deleted Expenses, and "Restore" is tapped
- **THEN** Brisbane's screen has Dinner's card again; the events waiting to upload have one more, an event changing Dinner's "in the trash" unit to no

#### Scenario: tapping again before saving finishes

- **WHEN** Dinner is moved to the trash and opened on Brisbane's Deleted Expenses; "Restore" is tapped, and tapped again before saving finishes
- **THEN** once it is saved, it is restored only once and goes back only once: the Groups tab's stack, from bottom to top, is the "Groups" root screen, "Brisbane" and "Deleted Expenses"

#### Scenario: the group archived

- **WHEN** while Dinner is in the trash, Brisbane is archived; Brisbane's Deleted Expenses is opened from Archived Groups, Dinner is opened, and "Restore" is tapped
- **THEN** no alert shows; it goes back to Deleted Expenses, which shows only "No deleted expenses."; going back to Brisbane's screen, there is Dinner's card, and the card has no "Delete expense" action

#### Scenario: the date not in the period

- **WHEN** today is `2026-10-30`, Brisbane's screen's period is October 2026, and its Lunch of `2026-09-12` is in the trash; Lunch is restored on Deleted Expenses, and the user goes back to Brisbane's screen
- **THEN** Brisbane's screen's period row is "September 2026", and there is Lunch's card

### Requirement: LEDGER-244.3 Deleted Expenses collapses expenses and repayments with no write for more than 30 days under Older

WHILE a group's Deleted Expenses has expenses whose last modified time (LEDGER-120.1), or repayments whose last modified time (LEDGER-350.3), is earlier than the phone's clock by more than 30 days, that is, by more than 2,592,000,000 milliseconds, the mobile app SHALL put these expenses and repayments (LEDGER-379.1) in a collapsible "Older" section at the end of the list, and list the rest above "Older", the two parts each in the order of LEDGER-241.2; expenses with no last modified time are in "Older" too. The "Older" section's heading is a row, like the collapsible sections of iOS Notes and Reminders: "Older" on the left, and at the far right an arrow showing collapsed or expanded, on iOS the SF Symbol `chevron.right`, `chevron.down` when expanded, and on Android Material Symbols' `expand_more`, `expand_less` when expanded; this row has the role button, the accessibility label "Older", and the accessibility state collapsed or expanded. When it is expanded, the cards under it start their dates afresh: above the first card its date is shown as LEDGER-102.1 says, even when the last card above "Older" is on the same day, as each section of Notes has its own heading. Each time Deleted Expenses is opened, it is collapsed, showing only this row and none of the expense cards and repayment rows under it; one tap expands it, listing them in order; another tap collapses it. Expanding or collapsing is not remembered: after going back and opening Deleted Expenses again, it is collapsed again; while Deleted Expenses is open and shows new data (LEDGER-241.2), it stays expanded or collapsed as it was. When there are no such expenses and no such repayments, it SHALL not show "Older", and with only such repayments it shows it all the same; when every one is such, the "Older" row is at the top of the list. Moving to the trash counts as writing the expense: for one this phone deletes, the moment on the phone's clock is recorded, and when another phone's event moving it to the trash is applied, the milliseconds of that event's stamp (LEDGER-120.1), so an expense just deleted is above "Older"; moving to the trash also counts as writing a repayment (LEDGER-377.1), so a repayment just deleted is above "Older" too, however long ago it was recorded; what counts is the phone's clock when Deleted Expenses is opened and when it shows new data.

#### Scenario: 30 days

- **WHEN** Brisbane's Dinner is moved to the trash when the phone's clock is `2026-10-30T04:00:00Z`; Taxi is moved to the trash when the clock is `2026-11-28T04:00:00Z`; Brisbane's Deleted Expenses is opened when the clock is `2026-11-29T03:59:00Z`; the user goes back, opens it again when the clock is `2026-11-29T04:01:00Z`, and taps "Older"
- **THEN** the first time, from top to bottom, there are Taxi's and Dinner's cards, and no "Older": Dinner is 1 minute short of 30 days; the second time, from top to bottom, there are Taxi's card and the collapsed "Older", with no card of Dinner; after the tap "Older" is expanded, with Dinner's card under it

#### Scenario: the two parts each in their own order

- **WHEN** Brisbane's A and B are moved to the trash in that order, and 40 days later C and D in that order; Brisbane's Deleted Expenses is opened, and "Older" is tapped
- **THEN** before the tap, from top to bottom, there are D, C and the collapsed "Older"; after it, D, C, "Older", B, A

#### Scenario: collapsing and expanding

- **WHEN** Brisbane's Dinner is moved to the trash, and 40 days later Brisbane's Deleted Expenses is opened; "Older" is tapped; it is tapped again
- **THEN** when it opens, there is only the "Older" row, which is a button with the accessibility state collapsed; after the tap, Dinner's card is under it, and the state is expanded; after the next tap there is only this row again, and the state is collapsed

#### Scenario: the arrow

- **WHEN** on iOS, Deleted Expenses with "Older" is opened, and "Older" is tapped
- **THEN** before the tap the arrow is `chevron.right`, and after it `chevron.down`

#### Scenario: dates start afresh under Older

- **WHEN** Dinner and Taxi are of `2026-10-30`; Dinner was moved to the trash 40 days ago, and Taxi just now; Brisbane's Deleted Expenses is opened, and "Older" is tapped
- **THEN** from top to bottom: "Oct 30, 2026", Taxi, "Older", "Oct 30, 2026", Dinner

#### Scenario: not remembered

- **WHEN** Brisbane's Dinner is moved to the trash, and 40 days later Brisbane's Deleted Expenses is opened; after "Older" is expanded, the user goes back to Brisbane's screen and opens Deleted Expenses again
- **THEN** "Older" is collapsed, and there is no card of Dinner

#### Scenario: new data while it is open

- **WHEN** Brisbane's Dinner is moved to the trash, and 40 days later Brisbane's Deleted Expenses is opened and "Older" is expanded; while Deleted Expenses is open, the user goes to the Expenses tab, moves Brisbane's Lunch to the trash, and comes back
- **THEN** from top to bottom: Lunch's card, the expanded "Older" and Dinner's card

#### Scenario: deleted by another phone

- **WHEN** Brisbane is a shared ledger; when the phone's clock is T+3,000,000,000, the event moving Dinner to the trash is applied, its stamp being `T+120000/0/phone-b`; after that this phone moves Taxi to the trash, opens Brisbane's Deleted Expenses and taps "Older"
- **THEN** from top to bottom: Taxi, "Older" and Dinner

#### Scenario: no last modified time

- **WHEN** an export file that an app exported before expenses had a last modified time is imported, with Brisbane's Dinner in the trash; Brisbane's Deleted Expenses is opened, and "Older" is tapped
- **THEN** before the tap there is only the collapsed "Older"; after it, Dinner's card is under it

#### Scenario: deleted again after a restore

- **WHEN** Dinner is moved to the trash; 40 days later, "Older" is expanded on Deleted Expenses, Dinner is restored and moved to the trash again, and Brisbane's Deleted Expenses is opened
- **THEN** there is Dinner's card, and no "Older"

### Requirement: LEDGER-340.1 New Repayment's URL and presentation

The mobile app SHALL open a group's New Repayment with the URL `/repayments/new?groupId=<group ID>`: its navigation bar title is "New Repayment", its header has the cancel action "Cancel" and the confirm action "Add" (SHELL-47.2, SHELL-48.3), and, like the expense form, it rises from the bottom of the screen and covers the tab bar, as a sheet on iOS, and on Android as a full screen with its own header (LEDGER-12.1); when opened from Balances (groups' GROUPS-178.1), it covers Balances, and after the form closes, Balances shows again. IF the URL's group ID is not the group ID of any group, THEN the mobile app SHALL make New Repayment show only "Group not found.", with only "Cancel" in the header and no "Add".

#### Scenario: opened from Balances

- **WHEN** on iOS, "Record Repayment" is tapped on Brisbane's Balances
- **THEN** a sheet titled "New Repayment" rises from the bottom and covers the tab bar and Balances, the URL is `/repayments/new` with Brisbane's group ID added, and the header has "Cancel" on the left and "Add" on the right

#### Scenario: Android

- **WHEN** on Android, "Record Repayment" is tapped on Brisbane's Balances
- **THEN** New Repayment is a full screen with its own header, and the header has "Cancel" and "Add"

#### Scenario: after closing

- **WHEN** on the New Repayment opened from Brisbane's Balances, "Cancel" is tapped
- **THEN** the form closes, Balances is still open, and Groups is still the selected tab

#### Scenario: a group not found

- **WHEN** New Repayment is opened with `/repayments/new?groupId=00000000-0000-4000-8000-000000000000`
- **THEN** the title is "New Repayment", only "Group not found." is shown, and the header has only "Cancel"; tapping it closes the form

### Requirement: LEDGER-341.2 What New Repayment holds

The mobile app SHALL put on New Repayment, from top to bottom: a row with the accessibility label "From, <payer>", which is "From, not selected" before one is selected; a row with the accessibility label "To, <receiver>", which is "To, not selected" before one is selected; when the form has two or more currency options, a row with the accessibility label "Currency, <currency code>" (LEDGER-342.2); the form currency's code with the amount field to its right, whose accessibility label is "Amount in <form currency>" and which uses a keyboard of digits and a decimal point; and the date field with the accessibility label "Date", in the phone region's date format (LEDGER-30.2), on which today is the latest date that can be chosen (LEDGER-18.1). When the form opens, From is your member in this group, or not selected when you are not a member of this group; To is not selected; the amount is empty; the date is today; and no field has focus. The From and To lists are each ordered like a section of Balances (groups' GROUPS-71.3): first each member of this group in the order of GROUPS-24.5, then, in the order they were removed, the former members that any section of Balances has, that is, the former members in the payments or shares of this group's expenses that are not in the trash, or in its repayments that are not in the trash, listed even when their net is 0; other former members are not listed, nor are those who appear only in repayments in the trash. Your option is your member's name followed by " (You)", someone else's is their current name, and a former member's is the name stored for them, with the one selected marked as selected; tapping a person selects them and goes back to the form, and the row shows this same name. Like the expense form's lists, the From, To and Currency lists are a system menu on iOS (LEDGER-100.3), and on Android a sheet that rises from the bottom and covers the form (LEDGER-101.3), titled "From", "To" and "Currency" respectively, with "Cancel" in its header; tapping Cancel or pressing the back button closes the list, with the selection unchanged.

#### Scenario: when opened

- **WHEN** today is `2026-10-30`, the name is "Taylor", Casey and Blake are added to Brisbane in that order, and there are only USD expenses; Brisbane's New Repayment is opened
- **THEN** from top to bottom there are "From, Taylor (You)", "To, not selected", "USD" with an empty "Amount in USD", and "Date" with the date `2026-10-30`; there is no "Currency" row; no field has focus

#### Scenario: the lists

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order; on Brisbane's New Repayment the From list is opened, or the To list
- **THEN** the two lists are both, in order, "Taylor (You)", "Casey" and "Blake"; in the From list "Taylor (You)" is marked as selected, and in the To list no option is marked as selected

#### Scenario: choosing people

- **WHEN** "Casey" is chosen in From, and "Taylor (You)" is chosen in To
- **THEN** the two rows are "From, Casey" and "To, Taylor (You)"

#### Scenario: a former member and a renamed member

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and Brisbane has Dinner, split between Taylor, Casey and Blake; after Blake is removed from Brisbane and Casey is renamed "Cass", New Repayment is opened
- **THEN** the From and To lists are each, in order, "Taylor (You)", "Cass" and "Blake"; after "Blake" is chosen in From, that row is "From, Blake"

#### Scenario: in the order they were removed

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, Dinner is split between Taylor, Casey and Blake, Blake and Casey are removed from Brisbane in that order, and then Riley is added
- **THEN** the two lists are both, in order, "Taylor (You)", "Riley", "Blake" and "Casey"

#### Scenario: a former member with no expenses and no repayments

- **WHEN** Riley is removed from Brisbane right after being added, and no expense or repayment has Riley
- **THEN** neither of the two lists has "Riley"

#### Scenario: a former member who appears only in a repayment in the trash

- **WHEN** no expense has Blake, Blake repaying Casey 5.00 USD is recorded, Blake is removed from Brisbane, and then this repayment is deleted (LEDGER-377.1)
- **THEN** neither of the two lists has "Blake"; after this repayment is restored, they have Blake again

#### Scenario: the date

- **WHEN** today is `2026-10-30`, and `2026-10-28` is chosen in the date field
- **THEN** the form's date is `2026-10-28`; on the date field, `2026-10-30` is the latest date that can be chosen

#### Scenario: Android's lists

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order; on Android, on Brisbane's New Repayment, "To, not selected" is tapped, and then "Cancel" is tapped or the back button is pressed
- **THEN** first a sheet titled "To" covers the form, listing "Taylor (You)", "Casey" and "Blake", with "Cancel" in its header; then the sheet closes, the row is still "To, not selected", and the form is still open

### Requirement: LEDGER-342.2 New Repayment's currency

WHEN New Repayment is opened, the mobile app SHALL take as the form's currency options the currencies that this group's expenses that are not in the trash and its repayments that are not in the trash use, sorted by currency code: when there are none, the form's currency is the phone region's currency (LEDGER-15.1), and there is no Currency row; when there is only one, the form's currency is that one, and there is no Currency row, even when the phone region's currency is another; when there are two or more, the Currency row is shown, its list lists these currency codes in that order, with the one selected marked as selected, and when the form opens, the one selected is the phone region's currency, or the first one when the phone region's currency is not among the options. When a currency is chosen, the form's currency is that one, the code before the amount field and the field's accessibility label change with it, the amount text already typed stays as it is, and whether it is valid is judged in the new currency (LEDGER-343.1). A repayment has only one currency; the app does not convert, and does not set a repayment in one currency against a net in another.

#### Scenario: only one currency, other than the phone region's

- **WHEN** Brisbane has only USD expenses, then the phone region's currency changes to JPY, and Brisbane's New Repayment is opened
- **THEN** there is no "Currency" row, and the amount field is "Amount in USD"

#### Scenario: two currencies

- **WHEN** the phone region's currency is USD, Brisbane has Dinner in USD and Sushi in JPY, and New Repayment is opened
- **THEN** there is a "Currency, USD" row, its list is, in order, "JPY" and "USD", with "USD" marked as selected; the amount field is "Amount in USD"

#### Scenario: the phone region's currency is not among the options

- **WHEN** Brisbane has USD and JPY expenses, then the phone region's currency changes to AUD, and New Repayment is opened
- **THEN** the row is "Currency, JPY", and the amount field is "Amount in JPY"

#### Scenario: changing the currency

- **WHEN** "12.50" is typed in "Amount in USD", and then "JPY" is chosen in Currency
- **THEN** the row is "Currency, JPY", the amount field is "Amount in JPY" and still holds "12.50"; JPY has no decimals, so Add is disabled (LEDGER-343.1)

#### Scenario: a currency used only in a repayment

- **WHEN** Brisbane has Dinner in USD and Sushi in JPY, a repayment in JPY is recorded, then Sushi is moved to the trash, and New Repayment is opened again
- **THEN** the Currency list is still "JPY" and "USD"

#### Scenario: a currency used only in a repayment in the trash

- **WHEN** Brisbane has Dinner in USD and Sushi in JPY, a repayment in JPY is recorded, and Sushi is moved to the trash; then the JPY repayment is deleted (LEDGER-377.1), and New Repayment is opened again
- **THEN** there is no "Currency" row, and the amount field is "Amount in USD"; after that repayment is restored, the Currency list is "JPY" and "USD" again

#### Scenario: no expenses and no repayments

- **WHEN** the phone region's currency is USD, and Tokyo's New Repayment is opened with a URL with Tokyo's group ID, while Tokyo has no expenses or repayments yet
- **THEN** there is no "Currency" row, and the amount field is "Amount in USD"

### Requirement: LEDGER-343.1 When New Repayment's Add can be tapped

WHILE New Repayment's From or To is not selected yet, From and To are the same member, or the amount field's text, converted by LEDGER-19.1, is not a valid amount in the form's currency (LEDGER-2.1 to LEDGER-4.1), the mobile app SHALL disable Add (SHELL-49.1); so an amount that can be saved is always greater than 0, no more than 999,999,999,999 minor units, and has no more decimal places than the currency has. The app does not compare a repayment with the net: the amount can be more than what the payer owes, and someone whose net is 0 or who is owed money can also be the payer.

#### Scenario: just opened

- **WHEN** Brisbane's New Repayment is opened, To is not selected yet, and "20" is typed in the amount field
- **THEN** Add is disabled

#### Scenario: all selected

- **WHEN** From is "Taylor (You)", "Casey" is chosen in To, and the amount is "20"
- **THEN** Add can be tapped

#### Scenario: the payer and the receiver are the same person

- **WHEN** From is "Taylor (You)", "Taylor (You)" is chosen in To too, and the amount is "20"; then From is changed to "Casey"
- **THEN** first Add is disabled; after From is changed to Casey, Add can be tapped

#### Scenario: not a positive number

- **WHEN** From and To are selected, and the amount field is empty, or is "0", "0.00", "-5" or "abc"
- **THEN** in each case Add is disabled

#### Scenario: decimal places and the limit

- **WHEN** the form's currency is USD, From is "Taylor (You)", "Casey" is chosen in To, and the amount is "12.345", or "10000000000.00"; or it is "9999999999.99"
- **THEN** with the first two, Add is disabled; with "9999999999.99", Add can be tapped

#### Scenario: full-width digits

- **WHEN** the form's currency is USD, From and To are selected, the amount is "１２．５０", and Add is tapped
- **THEN** Add can be tapped, and the amount saved is 1250 USD

#### Scenario: more than is owed

- **WHEN** Casey owes 20.00 USD in Brisbane, From is "Casey", To is "Taylor (You)", and the amount is "25"
- **THEN** Add can be tapped

### Requirement: LEDGER-344.1 Tapping Add saves the repayment

WHEN the user taps Add on New Repayment, the mobile app SHALL save in the local data a new repayment that belongs to this group, and close the form: the payer is From's member ID, the receiver is To's member ID, the amount is the amount field's text turned into minor units of the form's currency by LEDGER-19.1 and LEDGER-2.1, the currency is the form's currency, and the date is the form's date; it has its own ID, and is still there after the app relaunches; tapping Add again before saving finishes still saves only one. Any member can record a repayment for any two people in the From and To lists, members with no phone and the former members in the lists included: neither the payer nor the receiver has to be you. Once it is saved, this group's amounts (groups) show the new nets without being opened again, and so does a Balances that is still open.

#### Scenario: someone else repays you

- **WHEN** today is `2026-10-30`, the form's currency is USD, and on Brisbane's New Repayment From "Casey" and To "Taylor (You)" are chosen, the amount is "20", and Add is tapped
- **THEN** the form closes; the local data has one more repayment of Brisbane's: the payer is Casey's member ID, the receiver is Taylor's member ID, the amount 2000, the currency USD, and the date `2026-10-30`

#### Scenario: recording for others

- **WHEN** the form's currency is USD, and Casey and Blake are members added from Members, with no phone; From "Blake" and To "Casey" are chosen, the amount is "12.50", the date `2026-10-28` is chosen, and Add is tapped
- **THEN** the repayment saved is Blake repaying Casey 1250 USD, dated `2026-10-28`

#### Scenario: a former member repays you

- **WHEN** Blake owes Taylor 20.00 USD; after Blake is removed from Brisbane, From "Blake" and To "Taylor (You)" are chosen, the amount is "20", and Add is tapped
- **THEN** in the repayment saved, the payer is Blake's member ID; on Balances, Blake's row is "Settled up"

#### Scenario: a currency without decimals

- **WHEN** Brisbane has Dinner in USD and Sushi in JPY; on New Repayment From is "Taylor (You)", "Casey" is chosen in To, "JPY" is chosen in Currency, the amount is "1500", and Add is tapped
- **THEN** the repayment saved has the amount 1500 and the currency JPY

#### Scenario: tapping two times in a row

- **WHEN** Add is tapped two times in a row before saving finishes
- **THEN** the local data has only one more repayment

#### Scenario: Balances is new at once

- **WHEN** Brisbane's only expense is Dinner, 40.00 USD, paid by Taylor and split between Taylor and Casey, so Casey owes Taylor 20.00 USD; New Repayment is opened from Balances, and Casey repaying Taylor 20.00 is recorded
- **THEN** after the form closes, on the Balances that is still open, Taylor and Casey are each "Settled up"

#### Scenario: relaunching

- **WHEN** the name is "Taylor", and after Casey repaying Taylor 20.00 USD is recorded in Brisbane, whose only expense is Dinner, 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, the app relaunches
- **THEN** this repayment is still there, Brisbane's screen has its row, and the nets are the same as before the relaunch: on Brisbane's screen your net is still "You're owed: $20.00"

### Requirement: LEDGER-345.1 Closes New Repayment at once when there are no changes

WHEN New Repayment has no changes and the user taps Cancel, swipes the form down to close it, or presses Android's back button, the mobile app SHALL close the form at once, without showing an alert, and save no repayment.

#### Scenario: cancelling right after opening

- **WHEN** after New Repayment is opened, Cancel is tapped, or the form is swiped down on iOS, or the back button is pressed on Android
- **THEN** the form closes, there is no alert, and the local data has no new repayment

#### Scenario: changed and changed back

- **WHEN** after New Repayment is opened and nothing else is changed, "20" is typed in the amount field and then cleared, and then Cancel is tapped
- **THEN** the form closes at once

### Requirement: LEDGER-346.1 Confirms before discarding when New Repayment has changes

IF New Repayment has changes and the user taps Cancel, swipes the form down to close it, or presses Android's back button, THEN the mobile app SHALL not close the form yet, and show an alert titled "Discard Changes?" with the message "Your changes will not be saved.", whose options are "Keep Editing" and the destructive "Discard": tapping Keep Editing stays on the form and keeps the input, and tapping Discard closes the form without saving.

#### Scenario: cancelling after choosing To

- **WHEN** after "Casey" is chosen in To, Cancel is tapped
- **THEN** "Discard Changes?" shows, and the form is still open

#### Scenario: Keep Editing

- **WHEN** after the amount "20" is typed, Cancel is tapped, and then "Keep Editing"
- **THEN** the form is still open, and the amount is still "20"

#### Scenario: Discard

- **WHEN** after the amount "20" is typed, the form is swiped down on iOS or the back button is pressed on Android, and then "Discard" is tapped
- **THEN** the form closes, and the local data has no new repayment

### Requirement: LEDGER-347.1 Locks New Repayment while saving is in progress

WHILE a repayment is being saved, the mobile app SHALL disable Cancel and Add, make From, To, Currency, the amount field and the date field all unusable, and not close the form on a swipe down or Android's back button either, until it is saved or cannot be saved.

#### Scenario: while saving

- **WHEN** after Add is tapped, the repayment has not been saved yet
- **THEN** Cancel and Add are disabled, and From, To, the amount field and the date field are all unusable; when the form is swiped down or the back button is pressed, the form is still open in each case, with no alert

#### Scenario: once saved

- **WHEN** the repayment is saved
- **THEN** the form closes, and the local data has only one more repayment

### Requirement: LEDGER-348.1 Shows an alert when a repayment cannot be saved

IF a repayment cannot be saved to the local data, THEN the mobile app SHALL show an alert titled "Unable to Save Repayment" with the message "Your repayment could not be saved. Please try again.", keep the form open with its input, and leave the local data with no new repayment and the group's amounts unchanged; tapping Add again after recovery saves only one.

#### Scenario: the write fails

- **WHEN** while the local data cannot be written, Add is tapped on a New Repayment with From, To and the amount chosen
- **THEN** "Unable to Save Repayment" shows, the form is still open, From, To and the amount are all still there, and the local data has no repayment

#### Scenario: saving again after recovery

- **WHEN** while the local data, which has no repayment, cannot be written, Add is tapped on a New Repayment with From, To and the amount chosen; after writing recovers, Add is tapped again
- **THEN** the form closes, and the local data has only one repayment

### Requirement: LEDGER-349.1 An archived group or a read-only copy cannot record repayments

IF the user taps Add on New Repayment, and this group is archived or is a read-only copy (sync's SYNC-302.1), THEN the mobile app SHALL not save, keep the form open with its input, and show an alert: for an archived group, titled "Archived Group" with the message "Restore this group before recording a repayment."; for a read-only copy, titled "Read-only Copy" with the message "This group is a read-only copy. Repayments can't be recorded.", even when the group is archived as well. A group that is archived or becomes a read-only copy only after the form opens is stopped by this requirement too.

#### Scenario: an archived group

- **WHEN** after Brisbane is archived, New Repayment is opened with a URL with its group ID, and Add is tapped after From, To and the amount are chosen
- **THEN** "Archived Group" and "Restore this group before recording a repayment." show, the form is still open, everything typed is still there, and the local data has no repayment

#### Scenario: a read-only copy

- **WHEN** after Brisbane becomes a read-only copy, New Repayment is opened with a URL with its group ID, and Add is tapped after From, To and the amount are chosen
- **THEN** "Read-only Copy" and "This group is a read-only copy. Repayments can't be recorded." show, and the local data has no repayment

#### Scenario: an archived read-only copy

- **WHEN** Brisbane is an archived read-only copy, New Repayment is opened with a URL with its group ID, and Add is tapped after everything is chosen
- **THEN** the alert that shows is "Read-only Copy", not "Archived Group"

#### Scenario: archived only after the form opens

- **WHEN** Brisbane's New Repayment is opened and From, To and the amount are chosen, and only then is Brisbane archived; then Add is tapped
- **THEN** "Archived Group" shows, the form is still open, and the local data has no repayment

#### Scenario: becoming a read-only copy only after the form opens

- **WHEN** the New Repayment of the shared ledger Brisbane is opened and everything is chosen, and only then does Brisbane become a read-only copy; then Add is tapped
- **THEN** "Read-only Copy" shows, and the local data has no repayment

### Requirement: LEDGER-350.3 The group's screen lists repayment rows

WHILE the group's screen is not searching (LEDGER-125.2) and has no filter (LEDGER-129.1), the mobile app SHALL show, in the list on the group's screen, one row for each of this group's repayments that is not in the trash and whose date is in the period (LEDGER-107.2), those that do not involve you included, ordered together with the expense cards in this screen's sort order (LEDGER-121.1): in sorting, a repayment's date is taken as the date, its amount as the number of the card amount, and its last modified time as the last modified time; on the same day, repayments and expenses are ordered together by the order in which they were stored, the one stored later first under Newest First (LEDGER-28.1), where the order in which a repayment was stored is the order in which it was recorded, and for a repayment another phone recorded, the order in which its units were all there on this phone (sync's SYNC-389.3); editing and restoring do not change it, and neither does an expense stored before or after it being moved to the trash or permanently deleted (LEDGER-81.3); where LEDGER-121.1 says how to order equal times or numbers, repayments and cards are also ordered together by this order. A repayment's last modified time follows the rule for expenses (LEDGER-120.1): it is the moment this phone last wrote this repayment. When the user records it on this phone (LEDGER-344.1), saves a change to it (LEDGER-374.2), moves it to the trash or restores it (LEDGER-377.1, LEDGER-378.1, LEDGER-381.1), or chooses Use Mine to save your unit again (LEDGER-386.1), it is the moment on the phone's clock, so for a repayment this phone recorded that has not since been edited or deleted, nor changed by a received event, it is the moment it was recorded. When applying a received event makes its units all there, or changes this stored repayment, it is the milliseconds of that event's stamp, unchanged when that is earlier than the time already kept (sync's SYNC-389.3); for a repayment stored from a snapshot, and for one received before this build and stored only when sync starts, it is the milliseconds of the latest stamp among its three units (SYNC-389.3, SYNC-427.2); a repayment kept on joining again follows LEDGER-354.4. What does not write this repayment does not change it: a member being renamed, the same event received again, Keep Current (LEDGER-386.1), writing the missing units of a repayment whose record is still missing units as events (SYNC-427.2), and its event being rolled back (SYNC-426.1) all do not count. Like an expense's, the last modified time stays only on this phone and is not written into the sync events. Above repayment rows the date shows as in LEDGER-102.1, and runs are counted as for cards: consecutive cards and repayment rows of the same day are one run, showing the date only once. A repayment row is a card with the same look as an expense card, with the role button, and tapping it pushes this repayment's details screen (LEDGER-370.1); it has no Delete, deleting being on its details screen (LEDGER-377.1): swiping it left is the same as for a card without Delete (LEDGER-84.2), revealing no "Delete" and not opening the details screen, swiping left or right does not change the period (LEDGER-114.2), and there is no "Delete expense" action either. At the far left, where a card has its emoji, is an icon, the SF Symbol `arrow.left.arrow.right` on iOS and the Material Symbols `swap_horiz` on Android, in the secondary text color; on the icon's right, the upper line is "<payer> paid <receiver>" with the amount on its right, the amount being the repayment's full amount in the phone region's currency format (LEDGER-40.2); the lower line is "Repayment". The names are the members' current names, and for a former member the name stored for them; when the payer is you it is "You paid <receiver>", and when the receiver is you it is "<payer> paid you"; when this line does not fit, its text's end fades out with a gradient (SHELL-68.1), and the amount shows in full. The screen reader reads this row as one button, with the accessibility label "<upper line's text>, <amount>, Repayment, <date>", the date in the phone region's date format (LEDGER-30.2), and does not read the icon. When the screen has expense cards, the sort button is on the line of the list's first date (LEDGER-122.5), which, when the list starts with a repayment row, is the date line above that row. When the screen has no expense cards, the repayment rows are below the explanation in the cards' place (groups' GROUPS-20.2, LEDGER-116.3), there is then no sort button (LEDGER-122.5), and the repayment rows are still ordered in this screen's sort order. The screens of an archived group and of a read-only copy list repayment rows just the same. The list follows the stored repayments: once a repayment is saved (LEDGER-344.1), it has its row without the group's screen being opened again; once an edit, deletion or restore of it is saved, the list also shows the new data.

#### Scenario: someone else repays you

- **WHEN** the name is "Taylor", today is `2026-10-30`, Brisbane has today's Dinner, Casey repaying Taylor 20.00 USD today is recorded, and the user goes back to Brisbane's screen
- **THEN** below "Oct 30, 2026" are, from top to bottom, the repayment row and Dinner's card, the date showing only once; the repayment row has, in order, "Casey paid you", "$20.00" and "Repayment", and its accessibility label is "Casey paid you, $20.00, Repayment, Oct 30, 2026"; it is one button with no other button inside, and has no "Delete expense" action

#### Scenario: you repay someone else, and a repayment between others

- **WHEN** the name is "Taylor", and in Brisbane, Taylor repaying Casey 5.00 USD and Blake repaying Casey 12.50 USD are recorded
- **THEN** the upper lines of the two rows are "You paid Casey" and "Blake paid Casey" respectively

#### Scenario: the icon

- **WHEN** a repayment row is looked at on iOS, or on Android
- **THEN** the icon at the far left is `arrow.left.arrow.right` on iOS and `swap_horiz` on Android, in the secondary text color; the screen reader does not read it

#### Scenario: a very long name

- **WHEN** after Casey is renamed to 200 "a" letters, the row of Casey repaying Taylor 20.00 USD is looked at
- **THEN** the upper line takes only one line, its end fading out with a gradient; "$20.00" shows in full; the accessibility label has all 200 "a" letters

#### Scenario: a former member and a renamed member

- **WHEN** after Blake repaying Casey 12.50 USD is recorded, Casey is renamed "Cass", and then Blake is removed from Brisbane
- **THEN** that row is "Blake paid Cass"

#### Scenario: by date and by the order stored

- **WHEN** the name is "Taylor", today is `2026-10-30`, and in Brisbane, in order, today's Dinner is added, Casey repaying Taylor 20.00 today is recorded, and then today's Taxi is added, and Blake repaying Taylor 5.00 on `2026-10-28` is also recorded
- **THEN** below "Oct 30, 2026" are, from top to bottom, Taxi, "Casey paid you" and Dinner; below them are "Oct 28, 2026" and "Blake paid you"

#### Scenario: another sort order

- **WHEN** the name is "Taylor", today is `2026-10-30`, and in Brisbane, in order, today's Dinner, 60.00, is added, Casey repaying Taylor 20.00 today is recorded, today's Taxi, 25.00, is added, and Blake repaying Taylor 5.00 on `2026-10-28` is recorded; the sort order of Brisbane's screen is changed to Oldest First; or to Highest Amount; or to Lowest Amount
- **THEN** under Oldest First, from top to bottom, are "Blake paid you", Dinner, "Casey paid you" and Taxi; under Highest Amount, Dinner, Taxi, "Casey paid you" and "Blake paid you"; under Lowest Amount, "Blake paid you", "Casey paid you", Taxi and Dinner

#### Scenario: equal amounts

- **WHEN** the name is "Taylor", today is `2026-10-30`, and in Brisbane, in order, today's Dinner of 20.00 is added, Casey repaying Taylor 20.00 today is recorded, and then Blake repaying Taylor 20.00 on `2026-10-28` is recorded, and the sort order is changed to Highest Amount, or to Lowest Amount
- **THEN** under each of the two sort orders, from top to bottom, are "Casey paid you", Dinner and "Blake paid you": those with equal amounts are in Newest First's order, the one stored later first on the same day

#### Scenario: Recently Edited

- **WHEN** the name is "Taylor", and in Brisbane, today's Dinner and today's Taxi are added, in order, then Casey repaying Taylor 20.00 on `2026-10-28` is recorded, and the sort order is changed to Recently Edited
- **THEN** from top to bottom are "Casey paid you", Taxi and Dinner: the repayment is ordered by the moment it was recorded, not by its date, and is not placed after the cards either

#### Scenario: Recently Edited, the same moment

- **WHEN** the name is "Taylor", the phone's clock stays at one moment, and in Brisbane, in order, Dinner is added, Casey repaying Taylor 20.00 is recorded, and then Taxi is added, and the sort order is changed to Recently Edited
- **THEN** from top to bottom are Taxi, "Casey paid you" and Dinner: of those with the same moment, the one stored later comes first

#### Scenario: a repayment in the trash

- **WHEN** the "Casey paid you" repayment is deleted (LEDGER-377.1)
- **THEN** the list has no row for it; after it is restored, the list has it again

#### Scenario: the sort button when a repayment row comes first

- **WHEN** today is `2026-10-30`, Brisbane has Dinner on `2026-10-28`, Casey repaying Taylor 20.00 today is recorded, and the sort order is Newest First
- **THEN** the sort button is on the "Oct 30, 2026" line, that is, above the repayment row; the "Oct 28, 2026" line has no sort button

#### Scenario: an expense stored before it permanently deleted

- **WHEN** the name is "Taylor", and today, in order, Brisbane's Dinner is added, the personal expense Coffee run is added, Casey repaying Taylor 20.00 is recorded, and then Brisbane's Taxi is added; Coffee run is moved to the trash, and the trash is emptied on Settings' Trash
- **THEN** before the emptying and after it, Brisbane's screen shows, from top to bottom, Taxi, "Casey paid you" and Dinner

#### Scenario: a repayment row between cards of the same day

- **WHEN** today is `2026-10-30`; today, in order, Dinner is added, Casey repaying Taylor 20.00 is recorded, and then Taxi is added
- **THEN** "Oct 30, 2026" shows only once, above Taxi

#### Scenario: the period

- **WHEN** the name is "Taylor", today is `2026-10-30`, Brisbane has today's Dinner, Casey's repayment of 20.00 to Taylor today and Blake's repayment of 5.00 to Taylor on `2026-09-30`, and the period is changed to this month
- **THEN** the list has Dinner and "Casey paid you", and not "Blake paid you"; when it is changed to last month, below "No Expenses in September 2026" are "Sep 30, 2026" and the "Blake paid you" row, with no sort button

#### Scenario: only a repayment left

- **WHEN** the name is "Taylor", today is `2026-10-30`, Brisbane's only expense, Dinner, is moved to the trash, and Brisbane has Casey's repayment of 20.00 to Taylor today
- **THEN** below "No expenses in this group yet." are "Oct 30, 2026" and the "Casey paid you" row

#### Scenario: an archived group

- **WHEN** the name is "Taylor", and after Brisbane, which has Casey's repayment of 20.00 to Taylor, is archived, its screen is opened from Archived Groups
- **THEN** the list still has the "Casey paid you" row

### Requirement: LEDGER-351.1 Lists no repayments while there is a filter or a search

WHILE the group's screen has a filter (LEDGER-129.1) or is searching (LEDGER-125.2), the mobile app SHALL show no repayment rows: filtering and searching look for expenses, and the count (LEDGER-126.2, LEDGER-137.1) counts only expenses too; once every filter is removed and searching has ended, the repayment rows come back as in LEDGER-350.3. Your net does not follow the filter (groups' GROUPS-69.6), so while there is a filter it still counts repayments.

#### Scenario: with a filter

- **WHEN** the name is "Taylor", Brisbane has Dinner 60.00 USD, paid by Taylor, and Casey's repayment of 20.00 USD to Taylor, and "You" is selected under Paid by in Filters
- **THEN** the list has only Dinner's card, the count on that line is "1 item", and there is no "Casey paid you"; your net still counts this repayment

#### Scenario: while searching

- **WHEN** "paid" is searched for on Brisbane's screen, or "casey" is
- **THEN** in each case there is no repayment row

#### Scenario: removing the filter

- **WHEN** the name is "Taylor", Brisbane has Dinner 60.00 USD, paid by Taylor, and Casey's repayment of 20.00 USD to Taylor, "You" is selected under Paid by in Filters, and then "Clear Filters" is tapped
- **THEN** the "Casey paid you" row is in the list again

### Requirement: LEDGER-352.1 Changes the period and removes the filter when a recorded repayment would not show

WHEN the user saves a repayment on New Repayment (LEDGER-344.1), and its date is not in the period of this group's screen, the mobile app SHALL change that screen's period to the month of this repayment's date (as LEDGER-117.2 does for an expense); when that screen has a filter, it SHALL remove its filter (LEDGER-139.1, as LEDGER-142.1 does for an expense the filter hides); the two can happen together, so that once the form and Balances have closed and the group's screen shows again, this repayment's row is there. When the date is in the period, the period does not change, and when there is no filter, nothing is removed. When that screen is searching, the period and the filter are handled just the same, and the search does not end: the row is there only after the search ends (LEDGER-351.1). The expense list's period and filter do not change.

#### Scenario: the date not in the period

- **WHEN** the name is "Taylor", today is `2026-10-30`, the period of Brisbane's screen is this month, and Casey repaying Taylor 20.00 on `2026-09-30` is recorded
- **THEN** when Brisbane's screen shows again, the period is "September 2026", and the list has the "Casey paid you" row

#### Scenario: the date in the period

- **WHEN** the period is the whole period, or this month, and a repayment dated today is recorded
- **THEN** the period does not change

#### Scenario: with a filter

- **WHEN** the name is "Taylor", Brisbane has Dinner, paid by Taylor, and Taxi, paid by Casey, the filter of Brisbane's screen is Casey under Paid by, and Casey repaying Taylor 20.00 today is recorded
- **THEN** when Brisbane's screen shows again, there is no capsule row, and the list has the "Casey paid you" row and Taxi's and Dinner's cards

### Requirement: LEDGER-353.2 Repayments count only toward the net

The mobile app SHALL make repayments change only the net (groups): a repayment is not an expense, and does not appear on the expense list, Trash, Insights or the category expenses screen; a repayment that has not been deleted does not appear on Deleted Expenses either (for repayments in the trash, see LEDGER-379.1); and it does not count toward the total above the list on the expense list and on the group's screen (LEDGER-35.6, groups' GROUPS-68.9), the count, your share, or Balances' paid and share, nor toward the expense count of the import's summary (backup's BACKUP-30.1).

#### Scenario: the total and Insights

- **WHEN** the name is "Taylor", today is `2026-10-30`, Brisbane has only today's Dinner 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, and Casey repaying Taylor 20.00 USD today is recorded
- **THEN** the total on Brisbane's screen is still "$60.00"; on the Insights opened by tapping the total, the total is still "$60.00"; on the personal Insights, this month's total is still "$20.00"

#### Scenario: what you repay someone else is not your expense either

- **WHEN** the name is "Taylor", today is `2026-10-30`, Brisbane has only today's Dinner 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, Casey repaying Taylor 20.00 USD today is recorded, and then Taylor repaying Casey 5.00 USD today is also recorded
- **THEN** the total on Brisbane's screen is still "$60.00", the total on its Insights is still "$60.00", and this month's total on the personal Insights is still "$20.00"; the expense list's total is still "$20.00", and there is no "You paid Casey"

#### Scenario: the expense list

- **WHEN** the name is "Taylor", today is `2026-10-30`, and after today's Dinner 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, is added in Brisbane, and Casey repaying Taylor 20.00 USD and Taylor repaying Casey 5.00 USD today are recorded, the Expenses tab is selected
- **THEN** the expense list has only Dinner's card, the total is "$20.00", and there is no "Casey paid you"; searching for "paid" gives no results either

#### Scenario: Insights' categories and count

- **WHEN** the name is "Taylor", Brisbane has only today's Dinner, 60.00 USD, in Food & Dining; after Casey repaying Taylor 20.00 USD and Taylor repaying Casey 5.00 USD are recorded, Brisbane's Insights is opened, and then the "Food & Dining" row is tapped
- **THEN** Insights has only one category, "Food & Dining", at "$60.00", and no category for repayments; the category expenses screen has only Dinner's card, with the count 1, and has no "Casey paid you" or "You paid Casey"

#### Scenario: Deleted Expenses

- **WHEN** no repayment has been deleted, and Brisbane's Deleted Expenses is opened
- **THEN** only "No deleted expenses." shows

### Requirement: LEDGER-354.4 A group's repayments stay on this phone when it is not a shared ledger, and sync to the other members when it is

The mobile app SHALL keep the repayments of a group that is not a shared ledger only in this phone's local data: recording, editing, deleting and restoring them write no sync events, the events waiting to upload do not change, and the local data keeps no record for them either. When the group becomes a shared ledger, its repayments become records of this shared ledger (sync's SYNC-420.1); in a shared ledger, recording, editing, deleting and restoring a repayment are all written as events (SYNC-421.1 to SYNC-423.1), and after syncing with the API, every member's phone stores the same repayments and calculates the same nets (SYNC-428.1). A repayment another phone recorded is a repayment of this group (SYNC-389.3): this spec's and groups' rules for repayments are the same for it, and any member can edit, delete and restore any one. A repayment that a shared ledger stores but whose synced record is still missing units (SYNC-427.2), such as one recorded before this build, is shown in the same way, counts toward the net in the same way, and can be edited, deleted and restored in the same way. WHEN the imported snapshot replaces the read-only copy on this phone (sharing's SHARING-289.6), the mobile app SHALL keep each of the copy's repayments, those in the trash too, without asking, and handle them by the snapshot in the same SQLite transaction. When the snapshot has no record of the repayment with this ID, this repayment stays as it is: its ID, content, whether it is in the trash, last modified time and its place in the list's order (LEDGER-393.1) all stay unchanged, and one in the trash is still listed in its former place on Deleted Expenses (LEDGER-379.1); it is a repayment recorded only on this phone, and once the later sync download is done, it is written as events and sent to the other members (SYNC-427.2). When the snapshot has a record of the repayment with this ID with all three units, the one stored is the result of the snapshot's merge (SYNC-389.3): its content and whether it is in the trash follow the snapshot. When the snapshot has only some of the units of the repayment with this ID and no tombstone for it, as when this phone recorded it and then uploaded only some of its units before being removed, this repayment is stored just the same, and is not deleted because the snapshot lacks units: the units the snapshot has follow the snapshot, the units the snapshot does not have keep the values the copy stored, and it is a repayment whose record is still missing units, shown just the same and counting toward the net just the same; once the later sync download is done, the units the snapshot does not have are written as events and sent to the other members (SYNC-427.2), and once the other members' phones receive them, all three units are there, and every phone stores the same repayment and calculates the same net. In these two cases, its order within its day does not change (LEDGER-393.1), and its last modified time is the later of these two: the time already kept, and the milliseconds of the latest stamp among its units in the snapshot; one that is in the trash by the snapshot counts as seen by this phone (groups' GROUPS-175.3). When the snapshot has only a tombstone for the repayment with this ID, that is, when the group has permanently deleted it, it is no longer stored, one in the trash included, the same as when applying a permanent deletion event (SYNC-389.3): kept, it would be only on this phone, since SYNC-427.2 writes no events for a repayment with a tombstone either, and other phones would never see it. So the copy's unsent edits, deletions and restores of repayments the group already has are gone, like the copy's other unsent changes; repayments that were never sent are themselves kept and sent later, and the alert before the request is sent does not count them as changes that will be lost (sharing's SHARING-226.4). WHEN the imported snapshot replaces this phone's own copy, that is, a group that is not a shared ledger (SHARING-226.4, SHARING-289.6), the mobile app SHALL not keep that copy's repayments: they are deleted along with that copy's other data, and after the replacement this group's repayments are the snapshot's repayments (SYNC-389.3), those in the trash too; repayments only that copy had are gone and are not sent to the other members, as "Replace Your Copy?" says.

#### Scenario: a group that is not a shared ledger

- **WHEN** the name is "Taylor", Brisbane is a shared ledger and Tokyo is not; a repayment is recorded in Tokyo, its amount is changed, it is deleted, and then "Undo" is tapped
- **THEN** after each step this phone has written no event, the events waiting to upload being the same as before the repayment was recorded, and the local data has kept no record for Tokyo

#### Scenario: a repayment another phone recorded can be edited

- **WHEN** the name is "Taylor", Brisbane is a shared ledger, and Taylor repaying Casey 50.00 USD, recorded by another phone, is applied; on Brisbane's screen the "You paid Casey" row is tapped, "Edit" is tapped, the amount is changed to "60.00", and Save is tapped
- **THEN** once it is saved, the details screen shows "$60.00", and this phone has written one event for this edit (SYNC-422.1)

#### Scenario: a repayment another phone recorded can be deleted

- **WHEN** the name is "Taylor", Brisbane is a shared ledger, and Taylor repaying Casey 50.00 USD, recorded by another phone, is applied; on Brisbane's screen the "You paid Casey" row is tapped, and "Delete" is chosen on the repayment's details screen
- **THEN** it moves to Brisbane's Deleted Expenses, there is an Undo message, and this phone has written one event for this deletion (SYNC-423.1)

#### Scenario: joining again, the group does not have this repayment

- **WHEN** Brisbane on this phone is a read-only copy that stores a repayment the group does not have; the phone requests with a new invite, is approved, and the imported snapshot replaces the copy
- **THEN** after the replacement this repayment is still there, its ID, payer, receiver, amount, currency and date all as before, and Brisbane's screen has its row; after the next sync, this phone's snapshot has its record, with all three units

#### Scenario: joining again, a repayment the group does not have is in the trash

- **WHEN** the name is "Dana", this phone's read-only copy of Brisbane stores a deleted repayment of 20.00 USD from Dana to Taylor that the group does not have; this phone joins again, and the imported snapshot replaces the copy
- **THEN** after the replacement Brisbane's screen has no "You paid Taylor" row, and your net does not count it; Brisbane's Deleted Expenses has the "You paid Taylor" row; after it is restored, your net counts the 20.00 again

#### Scenario: joining again, the group's repayment is different

- **WHEN** the copy stores a repayment of 20.00 USD from Dana to Taylor, and the repayment with the same ID in the snapshot is 30.00 USD
- **THEN** after the replacement this repayment is 30.00 USD, and there is only one

#### Scenario: joining again, the group's repayment is in the trash

- **WHEN** the read-only copy of Brisbane stores that 20.00 USD one, and the repayment with the same ID in the snapshot is in the trash
- **THEN** after the replacement it is not on Brisbane's screen, your net does not count it, it is listed on Deleted Expenses, and Group actions has no dot

#### Scenario: joining again, the snapshot has only part of this repayment

- **WHEN** the copy stores a repayment of 20.00 USD from Dana to Taylor, dated `2026-10-30`, and the local data has no record of it; the repayment with the same ID in the snapshot has only the money unit, a repayment of 25.00 USD from Dana to Taylor; this phone joins again, the imported snapshot replaces the copy, and then this phone and Taylor's phone sync, one after the other
- **THEN** after the replacement this repayment is still there, at 25.00 USD, its date still `2026-10-30`, not in the trash, and Brisbane's screen has its row; after the sync, Taylor's phone stores it too, on each of the two phones it is the same 25.00 USD, and the nets are the same

#### Scenario: joining again, the group has permanently deleted this repayment

- **WHEN** the read-only copy of Brisbane on this phone stores a repayment of 20.00 USD from Dana to Taylor, and the repayment with the same ID in the snapshot has only a tombstone; this phone joins again, the imported snapshot replaces the copy, and then this phone and Taylor's phone sync, one after the other
- **THEN** after the replacement it is not on Brisbane's screen, nor on Deleted Expenses; the later syncs write no event for it, and neither of the two phones has it

#### Scenario: this phone's own copy

- **WHEN** this phone has a Brisbane that is not a shared ledger, its own copy, which stores two repayments: Casey's 20.00 USD to Taylor, and Blake's 5.00 USD to Taylor, in the trash; it requests to join Brisbane, taps "Send Request" in "Replace Your Copy?", is approved, and the imported snapshot has no repayments
- **THEN** after the replacement Brisbane stores no repayments: the screen has no repayment rows, Deleted Expenses has no repayments, and the net does not count them; the later syncs write no events for them

#### Scenario: this phone's own copy, the snapshot has a repayment

- **WHEN** that copy stores Casey's 20.00 USD to Taylor, and the snapshot has Blake repaying Casey 10.00 USD, with another ID
- **THEN** after the replacement Brisbane stores only the snapshot's one

#### Scenario: this phone's own copy, the snapshot has a repayment with the same ID

- **WHEN** this phone's own copy of Brisbane has no expenses and stores one repayment; the snapshot has Dinner, Taxi created later, and the repayment with the same ID, created later than the two expenses, all on the same date; this phone joins, and the imported snapshot replaces that copy
- **THEN** Brisbane's only repayment is the snapshot's one, with the snapshot's content; Brisbane's screen shows, from top to bottom, its row, Taxi and Dinner: its place within the day follows the snapshot's (SYNC-389.3), not the place stored in that copy, and LEDGER-393.1 applies only to repayments a read-only copy keeps

### Requirement: LEDGER-370.1 Tapping a repayment's row pushes the repayment's details screen

WHEN the user taps a repayment's row on a group's screen (LEDGER-350.3), the mobile app SHALL push this repayment's details screen on the tab the group's screen is in, with the title "Repayment" and the URL `/groups/repayments/<repayment's ID>` on the Groups tab and `/settings/archived-groups/repayments/<repayment's ID>` on the Settings tab, and the tab bar still has the same tab selected; tapped two times in a row, it still pushes only one details screen, and going back or pressing Android's back button goes back to the group's screen. IF the ID in the URL is not the ID of any repayment, or that repayment is in the trash, THEN the mobile app SHALL make the details screen's title "Repayment", show only "Repayment not found.", and have no "Edit" and no "Repayment actions" on the header; when a repayment that exists and is not in the trash is opened, it SHALL not show "Repayment not found." at any time from when the details screen is pushed until the repayment has been read.

#### Scenario: the Groups tab

- **WHEN** the name is "Taylor", Brisbane has a repayment of 20.00 USD from Casey to Taylor, and the "Casey paid you" row is tapped on Brisbane's screen
- **THEN** the tab bar still has Groups selected, the Groups tab's stack, from bottom to top, is the "Groups" root screen, "Brisbane" and "Repayment", and the URL is `/groups/repayments/` followed by this repayment's ID; there is no "Repayment not found." at any time from the push until the repayment has been read

#### Scenario: the Settings tab

- **WHEN** after Brisbane is archived, its screen is opened from Archived Groups, and the "Casey paid you" row is tapped
- **THEN** the tab bar still has Settings selected, the Settings tab's stack, from bottom to top, is the "Settings" root screen, "Archived Groups", "Brisbane" and "Repayment", and the URL is `/settings/archived-groups/repayments/` followed by this repayment's ID

#### Scenario: tapping two times in a row

- **WHEN** on Brisbane's screen, the "Casey paid you" row is tapped two times in a row
- **THEN** only one details screen is pushed; going back once returns to Brisbane's screen

#### Scenario: going back

- **WHEN** the user goes back on the details screen pushed from Brisbane's screen, or presses the back button on Android
- **THEN** it returns to Brisbane's screen

#### Scenario: a repayment that does not exist

- **WHEN** the app is opened with `/groups/repayments/00000000-0000-4000-8000-000000000000`
- **THEN** the Groups tab is selected, the details screen's title is "Repayment", it shows only "Repayment not found.", and the header has no "Edit" and no "Repayment actions"

#### Scenario: a repayment in the trash

- **WHEN** after this repayment is deleted (LEDGER-377.1), the app is opened with `/groups/repayments/` followed by its ID
- **THEN** the details screen shows only "Repayment not found.", and the header has no "Edit" and no "Repayment actions"

### Requirement: LEDGER-371.1 A repayment's details screen's content

The mobile app SHALL show on a repayment's details screen, from top to bottom: "<payer> paid <receiver>", shown in full, not truncated, written the same way as the upper line of the repayment's row (LEDGER-350.3), that is, "You paid <receiver>" for a repayment you made and "<payer> paid you" for one made to you, where each name is the member's current name, and for a former member the name stored for them; the repayment's full amount with the date in gray on the right of the same row, in the phone region's formats (LEDGER-40.2); then a section with no title, holding "Group" and the group's name. The details screen has no category, no note, and no "YOUR POSITION", "PAID BY" or "SPLIT". The header is laid out as on an expense's details screen (LEDGER-72.2), with an edit action named "Edit" (SHELL-52.1, LEDGER-372.1) and, on its right, a menu with the accessibility label "Repayment actions" (SHELL-47.2, SHELL-48.3), which holds only a destructive "Delete" (SHELL-53.1, LEDGER-377.1).

#### Scenario: someone else repays you

- **WHEN** the name is "Taylor", and the details screen of Brisbane's repayment of 20.00 USD from Casey to Taylor on `2026-10-30` is opened
- **THEN** from top to bottom are "Casey paid you", "$20.00", "Oct 30, 2026", "Group" and "Brisbane", with no other text

#### Scenario: you repay someone else, and a repayment between others

- **WHEN** the name is "Taylor", and the details screen of a repayment of 5.00 USD from Taylor to Casey is opened; or that of one of 12.50 USD from Blake to Casey
- **THEN** the top line is "You paid Casey" and "Blake paid Casey" respectively

#### Scenario: a former member and a renamed member

- **WHEN** after a repayment of 12.50 USD from Blake to Casey is recorded, Casey is renamed "Cass", then Blake is removed from Brisbane, and its details screen is opened
- **THEN** the top line is "Blake paid Cass"

#### Scenario: iOS's header

- **WHEN** a repayment's details screen is opened on iOS
- **THEN** on the right of the header are, from right to left, the menu with the icon `ellipsis.circle` and the accessibility label "Repayment actions", and a plain "Edit"; the menu holds only "Delete", in the destructive style

#### Scenario: Android's header

- **WHEN** a repayment's details screen is opened on Android, and the `more_vert` with the accessibility label "Repayment actions" is tapped
- **THEN** on the right of the header are, from left to right, `edit` and `more_vert`; a dialog titled "Repayment actions" pops up, listing "Delete" and "Cancel", in order

### Requirement: LEDGER-372.1 Edit on the details screen opens Edit Repayment, bringing in this repayment

WHEN the user taps "Edit" on a repayment's details screen, the mobile app SHALL open this repayment's Edit Repayment with the URL `/repayments/<repayment's ID>/edit`, and tapped two times in a row it still opens only one: the navigation bar title is "Edit Repayment", the header has the cancel action "Cancel" and the confirm action "Save" (SHELL-47.2, SHELL-48.3), it is presented the same as New Repayment (LEDGER-340.1), over the details screen, and after it closes it returns to the details screen, which shows this repayment as stored. Edit Repayment's content, lists and currency options are all the same as New Repayment's (LEDGER-341.2, LEDGER-342.2), and only what it holds when opened differs: From is this repayment's payer and To its receiver, the form's currency is this repayment's currency, even when the phone region's currency is another, the amount field holds the amount turned back into text by LEDGER-5.2, and the date is its date; no field has focus. This repayment is not in the trash, so its currency is always among the currency options, and its payer and receiver are always in the From and To lists, even when they are former members. IF the ID in the URL is not the ID of any repayment, or that repayment is in the trash, THEN the mobile app SHALL make Edit Repayment show only "Repayment not found.", with only "Cancel" on the header and no "Save".

#### Scenario: tapping Edit

- **WHEN** the name is "Taylor", today is `2026-10-30`, Brisbane has only USD expenses and a repayment of 20.00 USD from Casey to Taylor on `2026-10-28`, and "Edit" is tapped on its details screen
- **THEN** on iOS it is a sheet titled "Edit Repayment", covering the tab bar and the details screen, with the URL `/repayments/<its ID>/edit`, "Cancel" on the left of the header and "Save" on the right; from top to bottom are "From, Casey", "To, Taylor (You)", "USD" and "Amount in USD" holding "20.00", and "Date" with the date `2026-10-28`; there is no "Currency" row; no field has focus

#### Scenario: Android

- **WHEN** `edit` on the details screen is tapped on Android
- **THEN** Edit Repayment is a full screen with its own header, which has "Cancel" and "Save"

#### Scenario: tapping two times in a row

- **WHEN** "Edit" is tapped two times in a row
- **THEN** only one Edit Repayment opens; tapping Cancel once returns to the details screen

#### Scenario: the lists

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order; on the Edit Repayment of a repayment of 20.00 USD from Casey to Taylor, the From list, or the To list, is opened
- **THEN** the two lists are both, in order, "Taylor (You)", "Casey" and "Blake"; in the From list "Casey" is marked as selected, and in the To list "Taylor (You)" is marked as selected

#### Scenario: the currency

- **WHEN** the phone region's currency is USD, Brisbane has Dinner in USD and Sushi in JPY, and the Edit Repayment of a repayment of 1500 JPY from Taylor to Casey is opened
- **THEN** it is "Currency, JPY", whose list is "JPY" and "USD", in order, with "JPY" marked as selected; the amount field is "Amount in JPY", holding "1500"

#### Scenario: a former member

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order; a repayment of 5.00 USD from Blake to Casey is recorded, and after Blake is removed from Brisbane, no expense has Blake; this repayment's Edit Repayment is opened
- **THEN** it is "From, Blake"; the From and To lists are, in order, "Taylor (You)", "Casey" and "Blake"

#### Scenario: a repayment not found

- **WHEN** Edit Repayment is opened with `/repayments/00000000-0000-4000-8000-000000000000/edit`; or with the ID of a repayment in the trash
- **THEN** the title is "Edit Repayment", it shows only "Repayment not found.", and the header has only "Cancel"; tapping it closes the form

### Requirement: LEDGER-373.1 When Edit Repayment's Save can be tapped

WHILE Edit Repayment has no changes, From and To are the same member, or the amount field's text is not a valid amount in the form's currency (LEDGER-343.1), the mobile app SHALL disable Save (SHELL-49.1); so a changed amount is also always greater than 0, no more than 999,999,999,999 minor units, and with no more decimal places than the currency has. As on New Repayment, the app does not compare a repayment with the net.

#### Scenario: just opened

- **WHEN** the Edit Repayment of a repayment of 20.00 USD from Casey to Taylor is opened
- **THEN** Save is disabled

#### Scenario: the amount changed

- **WHEN** on the Edit Repayment of a repayment of 20.00 USD from Casey to Taylor, the amount is changed to "15"; then back to "20.00"
- **THEN** while the amount is "15", Save can be tapped; after it is changed back, Save is disabled

#### Scenario: invalid amounts

- **WHEN** on the Edit Repayment of a repayment of 20.00 USD from Casey to Taylor, the amount is cleared, or changed to "0", "-5", "abc" or "12.345"
- **THEN** Save is disabled in each case

#### Scenario: the payer and the receiver are the same person

- **WHEN** "Taylor (You)" is chosen in From, with To still "Taylor (You)"; then "Casey" is chosen in To
- **THEN** first Save is disabled; after To changes to Casey, Save can be tapped

#### Scenario: an invalid amount after changing the currency

- **WHEN** Brisbane has expenses in USD and JPY, and on the Edit Repayment of a USD repayment whose amount is "12.50", Currency is changed to "JPY"
- **THEN** Save is disabled: JPY has no decimals

#### Scenario: changed to more than is owed

- **WHEN** the name is "Taylor", Brisbane has only Dinner, 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, Casey and Blake have each repaid Taylor 20.00 USD, and Balances shows "Everyone is settled up"; on the Edit Repayment of Casey's repayment, the amount is changed to "25", and Save is tapped
- **THEN** while the amount is "25", Save can be tapped; once it is saved, your net is "You owe: $5.00", Balances has no "Everyone is settled up", Taylor is "Owes $5.00", Casey is "Is Owed $5.00", and Blake is "Settled up"

### Requirement: LEDGER-374.2 Tapping Save saves the changes to a repayment

WHEN the user taps Save on Edit Repayment, the mobile app SHALL change this repayment's payer, receiver, amount, currency and date to the form's, converted the same as in LEDGER-344.1, and once it is saved, close the form and return to the details screen: its ID and group stay the same, the local data has no extra repayment, and after the app relaunches it is still as changed; tapping Save again before saving finishes still saves only once. When every value the form is to save is the same as what this repayment stored when the form was opened — the amount only written another way, for example "20.00" changed to "20", in which case Save can be tapped (LEDGER-373.1) — tapping Save does not write this repayment: the form closes as usual and returns to the details screen, the stored repayment and its last modified time are unchanged, and for a shared ledger no event is written either (sync's SYNC-422.1). As when recording a repayment, any member can change any repayment, and the payer and receiver can be changed to any two people in the lists, not necessarily you. An edit counts as writing this repayment, and its last modified time is the moment on the phone's clock (LEDGER-350.3); its place within its day still follows the order in which it was recorded, and does not change because of the edit; when the date is changed, it is placed in the new date by that order. Once it is saved, the group's amounts (groups' GROUPS-75.3) are calculated with the changed repayment without reopening, and its row on the group's screen shows the new content too. An edit does not change the period of the group's screen or remove its filter, the same as editing an expense (LEDGER-117.2, LEDGER-142.1): a repayment whose date is changed to outside the period leaves the list, and is seen only once the period is changed to include it, while the net still counts it.

#### Scenario: changing the amount

- **WHEN** the name is "Taylor", and Brisbane has only Dinner, 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, and a repayment of 20.00 USD from Casey to Taylor on `2026-10-30`; on Edit Repayment the amount is changed to "15", and Save is tapped
- **THEN** the form closes and the details screen shows again, showing "Casey paid you" and "$15.00"; the stored repayment's ID is the same as before, its amount is 1500, and everything else is unchanged: it is still Brisbane's, in USD, from Casey to Taylor and dated `2026-10-30`; the local data still has only one repayment; back on Brisbane's screen, that row is "Casey paid you" "$15.00", and your net is "You're owed: $25.00"

#### Scenario: changing the parties

- **WHEN** the name is "Taylor", and Brisbane has only Dinner, 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, and a repayment of 20.00 USD from Casey to Taylor; on Edit Repayment, From is changed to "Blake", and Save is tapped
- **THEN** the stored repayment's payer is Blake's member ID; that row is "Blake paid you"; on Balances, Casey is "Owes $20.00", with no "Repaid" line, and Blake is "Settled up" and "Repaid $20.00 · Received $0.00"

#### Scenario: the direction recorded backwards

- **WHEN** the name is "Taylor", and Brisbane has only Dinner, 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, and a repayment of 20.00 USD from Casey to Taylor; on Edit Repayment, From is changed to "Taylor (You)" and To to "Casey", and Save is tapped
- **THEN** that row is "You paid Casey"; your net is "You're owed: $60.00"

#### Scenario: changing the date

- **WHEN** today is `2026-10-30`, and Brisbane has Dinner and a repayment of 20.00 USD from Casey to Taylor, both dated today; the date of this repayment is changed to `2026-10-28`, and Save is tapped
- **THEN** the details screen's date is "Oct 28, 2026"; on Brisbane's screen it is under "Oct 28, 2026", and Dinner is under "Oct 30, 2026"

#### Scenario: the place within the day

- **WHEN** the name is "Taylor"; today, Dinner is added, a repayment of 20.00 from Casey to Taylor is recorded, and then Taxi is added, in that order, this repayment's amount is changed to "15", and the sort order is Newest First
- **THEN** from top to bottom are still Taxi, "Casey paid you" and Dinner

#### Scenario: Recently Edited

- **WHEN** the name is "Taylor"; today, Dinner is added, a repayment of 20.00 from Casey to Taylor is recorded, and then Taxi is added, in that order, this repayment's amount is changed to "15", and the sort order is changed to Recently Edited
- **THEN** "Casey paid you" is at the top: the edit is its last write

#### Scenario: the amount only written another way

- **WHEN** Brisbane is a shared ledger with a repayment of 50.00 USD from Taylor to Casey, whose last modified time is a minute ago; on Edit Repayment the amount "50.00" is changed to "50", and Save is tapped
- **THEN** the form closes and the details screen shows again, still showing "$50.00"; the stored repayment is still 5000 USD from Taylor to Casey, and its last modified time is still that of a minute ago, both the same as before the tap, and no event is written

#### Scenario: the amount only written another way, a group that is not a shared ledger

- **WHEN** the name is "Taylor", and Brisbane is not a shared ledger; today, Dinner is added, a repayment of 20.00 USD from Casey to Taylor is recorded, and then Taxi is added, in that order; on Edit Repayment the amount "20.00" is changed to "20", Save is tapped, and the sort order is changed to Recently Edited
- **THEN** the form closes and the details screen shows again, still showing "$20.00"; the stored repayment is still 2000 USD from Casey to Taylor, and its last modified time is still the moment it was recorded, both the same as before the tap; from top to bottom are still Taxi, "Casey paid you" and Dinner

#### Scenario: changing the currency

- **WHEN** the name is "Taylor", and Brisbane has Dinner, 60.00 USD, paid by Taylor and split equally among Taylor, Casey and Blake, and Sushi, 3000 JPY, paid by Casey and split equally between Taylor and Casey, and a repayment of 1500 JPY from Taylor to Casey is recorded; on Edit Repayment, Currency is changed to "USD" and the amount to "12.34", and Save is tapped
- **THEN** the stored repayment's amount is 1234, in the currency USD; your net, from top to bottom, is "You owe: ¥1,500" and "You're owed: $52.34"

#### Scenario: the date changed to outside the period

- **WHEN** the name is "Taylor", today is `2026-10-30`, Brisbane has a repayment of 20.00 USD from Casey to Taylor, dated today, and the period of Brisbane's screen is this month; the date of this repayment is changed to `2026-09-30`, Save is tapped, and the user goes back to Brisbane's screen
- **THEN** the period row is still "October 2026", and the list has no "Casey paid you"; your net still counts it

#### Scenario: tapping two times in a row

- **WHEN** Save is tapped two times in a row before saving finishes
- **THEN** it saves only once, the form closes only once, and the details screen shows again

#### Scenario: relaunching

- **WHEN** the name is "Taylor", and Brisbane has only Dinner, 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, and a repayment of 20.00 USD from Casey to Taylor; after its amount is changed to "15" on Edit Repayment and saved, the app is relaunched
- **THEN** this repayment's amount is still 15.00, and your net is the same as before the relaunch, "You're owed: $25.00"

### Requirement: LEDGER-375.1 Edit Repayment cancels, locks and fails to save the same as New Repayment

The mobile app SHALL make Edit Repayment close, lock and show alerts by New Repayment's rules: when it has no changes and Cancel is tapped, it is swiped down, or Android's back button is pressed, it closes at once, without an alert (LEDGER-345.1); when it has changes, "Discard Changes?" shows first, where "Keep Editing" stays on the form and keeps the input, and "Discard" closes it without saving (LEDGER-346.1); while saving is in progress, Cancel and Save are disabled, From, To, Currency, the amount field and the date field cannot be used, and swiping down or pressing the back button does not close it either (LEDGER-347.1); when it cannot be saved to the local data, an alert titled "Unable to Save Repayment" with the message "Your repayment could not be saved. Please try again." shows, and the form stays open with its input (LEDGER-348.1). In each case where it is not saved, the stored repayment and the group's amounts are the same as when the form was opened.

#### Scenario: cancelling right after opening

- **WHEN** after the Edit Repayment of a repayment of 20.00 USD from Casey to Taylor is opened, Cancel is tapped, or it is swiped down on iOS, or the back button is pressed on Android
- **THEN** the form closes, with no alert, the details screen shows again, and the stored repayment is unchanged, still 2000 USD from Casey to Taylor

#### Scenario: cancelling after a change

- **WHEN** on the Edit Repayment of a repayment of 20.00 USD from Casey to Taylor, after the amount is changed to "15", Cancel is tapped, then "Keep Editing"; then Cancel is tapped again, then "Discard"
- **THEN** first an alert titled "Discard Changes?" with the message "Your changes will not be saved." shows, whose options are "Keep Editing" and the destructive "Discard"; after Keep Editing is tapped, the form is still open, and the amount is still "15"; after Discard is tapped, the form closes, and the stored repayment's amount is still 2000

#### Scenario: while saving

- **WHEN** after the amount is changed to "15", Save is tapped, and the change has not been saved yet
- **THEN** Cancel and Save are disabled, and From, To, the amount field and the date field cannot be used; when the form is swiped down or the back button is pressed, the form is still open in each case, with no alert

#### Scenario: the write fails

- **WHEN** on the Edit Repayment of a repayment of 20.00 USD from Casey to Taylor, the only repayment stored, while the local data cannot be written, the amount is changed to "15" and Save is tapped; after writing recovers, Save is tapped again
- **THEN** first "Unable to Save Repayment" shows, the form is still open, the amount is still "15", and the stored repayment's amount is still 2000; after recovery, the form closes, the amount is 1500, and the local data still has only one repayment

### Requirement: LEDGER-376.1 An archived group's and a read-only copy's repayments are view-only

WHILE a repayment's group is archived or is a read-only copy (sync's SYNC-302.1), the mobile app SHALL add one more row, "Status", after "Group" on its details screen, which is "Archived · Read-only" for an archived group and "Read-only copy" for a read-only copy, even when the group is also archived, and disable "Edit" and the "Delete" in "Repayment actions" (SHELL-49.1), the same as on its expenses' details screens (LEDGER-67.2, LEDGER-220.1); after the group is restored, there is no "Status", and Edit and Delete can be used again. IF the user taps Save on the Edit Repayment of a repayment of such a group, THEN the mobile app SHALL not save, keep the form open with its input, and show an alert: for an archived group, titled "Archived Group" with the message "Restore this group before editing this repayment."; for a read-only copy, titled "Read-only Copy" with the message "This group is a read-only copy. Repayments can't be changed.", even when the group is also archived; a group that is archived or becomes a read-only copy only after the form is opened is stopped by this requirement too.

#### Scenario: an archived group's details screen

- **WHEN** after Brisbane is archived, its screen is opened from Archived Groups, and the "Casey paid you" row is tapped
- **THEN** after "Group" "Brisbane" come "Status" "Archived · Read-only", and Edit is disabled; on iOS the Repayment actions menu still opens, and "Delete" in it is disabled; on Android, Repayment actions' `more_vert` is disabled

#### Scenario: after restoring

- **WHEN** after Brisbane is restored, this repayment's details screen is opened
- **THEN** there is no "Status", Edit can be tapped, and "Delete" in Repayment actions can be chosen

#### Scenario: a read-only copy's details screen

- **WHEN** after Brisbane becomes a read-only copy, this repayment's details screen is opened
- **THEN** "Status" is "Read-only copy", Edit is disabled, and "Delete" in Repayment actions is disabled; after this read-only copy is archived, "Status" is still "Read-only copy"

#### Scenario: tapping Save on an archived group's repayment

- **WHEN** after Brisbane, which has a repayment of 20.00 USD from Casey to Taylor, is archived, Edit Repayment is opened with `/repayments/<repayment's ID>/edit`, the amount is changed to "15", and Save is tapped
- **THEN** "Archived Group" and "Restore this group before editing this repayment." show, the form is still open, and the amount is still "15"; the stored repayment has not changed, still 2000 USD from Casey to Taylor

#### Scenario: becoming a read-only copy only after the form opens

- **WHEN** while the Edit Repayment of the shared ledger Brisbane's repayment of 20.00 USD from Taylor to Casey is open, Brisbane becomes a read-only copy; the amount is changed to "15", and Save is tapped
- **THEN** "Read-only Copy" and "This group is a read-only copy. Repayments can't be changed." show, and the form is still open; the stored repayment has not changed, still 2000 USD from Taylor to Casey

### Requirement: LEDGER-377.1 Moves a repayment to the trash when it is deleted

WHEN the user chooses "Delete" in Repayment actions on a repayment's details screen, the mobile app SHALL, without asking for another confirmation, move this repayment to its group's trash and, once that is saved, go back to the group's screen that pushed the details screen: its row leaves the group's screen, and the group's amounts no longer count it (groups' GROUPS-75.3), the same after the app is relaunched; choosing it again before saving finishes still moves it only once and goes back only once. Moving to the trash counts as writing this repayment (LEDGER-350.3). It stays in the local data, its content unchanged, listed on this group's Deleted Expenses (LEDGER-379.1), and it can be restored (LEDGER-378.1, LEDGER-381.1); the app has no action that permanently deletes a repayment, Settings' Trash (LEDGER-77.4) does not list it, and Empty Trash (LEDGER-81.3) does not delete it either.

#### Scenario: choosing Delete

- **WHEN** the name is "Taylor", and Brisbane has only Dinner 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, and Casey repaying Taylor 20.00 USD; "Delete" is chosen on this repayment's details screen
- **THEN** no confirmation shows; it goes back to Brisbane's screen, and the Groups tab's stack, from bottom to top, is the "Groups" root screen and "Brisbane"; the list has no "Casey paid you" row, and your net changes from "You're owed: $20.00" to "You're owed: $40.00"

#### Scenario: before saving finishes

- **WHEN** "Delete" is chosen on the details screen of Brisbane's "Casey paid you", and it has not been saved yet
- **THEN** the details screen is still open; it goes back to Brisbane's screen only once it is saved

#### Scenario: choosing it again before saving finishes

- **WHEN** "Delete" is chosen on the details screen of Brisbane's "Casey paid you", and chosen again before saving finishes
- **THEN** once it is saved, it goes back only once, and the Groups tab's stack, from bottom to top, is the "Groups" root screen and "Brisbane"; the screen reader reads out "Repayment deleted from Brisbane. Undo available." only once

#### Scenario: relaunching

- **WHEN** the name is "Taylor", and Brisbane has only Dinner 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, and Casey repaying Taylor 20.00 USD; the app is relaunched after this repayment is deleted
- **THEN** Brisbane's screen still has no such row, and your net is still "You're owed: $40.00"; Brisbane's Deleted Expenses has the "Casey paid you" row

#### Scenario: Trash

- **WHEN** no personal expense is in the trash, and after Brisbane's "Casey paid you" is deleted, Settings' Trash is opened
- **THEN** the Trash row in Settings has not gone up by one because of it: to the right of "Trash" is "0"; and Trash shows only "No deleted expenses."

#### Scenario: Empty Trash

- **WHEN** after Brisbane's "Casey paid you" is deleted, the trash still has the personal expense Coffee run, and the trash is emptied on Trash
- **THEN** Brisbane's Deleted Expenses still has the "Casey paid you" row

### Requirement: LEDGER-378.1 Shows the Undo message after a repayment is deleted, and restores it when Undo is tapped

WHEN the user moves a repayment to the trash and the move is saved, the mobile app SHALL show LEDGER-73.3's Undo message: its line is "Deleted from <group name>", the button shows "Undo", the button's accessibility label is "Undo deletion of repayment", and the sentence the screen reader reads out is "Repayment deleted from <group name>. Undo available.", the group's name being the one it had when the move was saved. It is the same message as the expenses': when another expense or repayment is moved to the trash before the message is hidden, the message becomes that one's, and the earlier one no longer has Undo; how long the message shows follows LEDGER-74.2, and when that repayment is restored on Deleted Expenses (LEDGER-381.1), the message is hidden at once. WHEN the user taps "Undo" on this message, the mobile app SHALL, without asking for another confirmation, restore this repayment from the trash and, once that is saved, hide the message; from then on it is the same as restoring on Deleted Expenses (LEDGER-381.1): its row comes back on the group's screen, the group's amounts count it again, and it is no longer listed on Deleted Expenses.

#### Scenario: after deleting

- **WHEN** "Delete" is chosen on the details screen of Brisbane's "Casey paid you"
- **THEN** once the move is saved, "Deleted from Brisbane" and "Undo" show at the bottom of the screen, and "Undo" is a button with the accessibility label "Undo deletion of repayment"; the screen reader reads out "Repayment deleted from Brisbane. Undo available."

#### Scenario: 5 seconds

- **WHEN** a repayment is deleted in Brisbane while the screen reader is off
- **THEN** 4.9 seconds after the move is saved, the message still shows, and at 5 seconds it is hidden; this repayment is still on Brisbane's Deleted Expenses

#### Scenario: tapping Undo

- **WHEN** the name is "Taylor", and Brisbane has only Dinner 60.00 USD, paid by Taylor and split equally between the three, and Casey repaying Taylor 20.00 USD; this repayment is deleted, and then "Undo" is tapped
- **THEN** no alert shows, and the message is hidden; Brisbane's screen has the "Casey paid you" row again, and your net is "You're owed: $20.00" again; Brisbane's Deleted Expenses shows only "No deleted expenses."

#### Scenario: deleting an expense next

- **WHEN** a repayment is deleted, and while the message is still there, Brisbane's Dinner is moved to the trash
- **THEN** the message's button becomes "Undo deletion of Dinner", with no "Undo deletion of repayment"; this repayment stays in the trash

#### Scenario: a repayment deleted after an expense

- **WHEN** the personal expense Coffee run is moved to the trash, and while the message is still there, Brisbane's repayment is deleted
- **THEN** the message's line changes from "Moved to Trash" to "Deleted from Brisbane", and the button becomes "Undo deletion of repayment"

#### Scenario: restoring on Deleted Expenses

- **WHEN** a repayment is deleted, and while the message is still there, it is opened on Brisbane's Deleted Expenses and "Restore" is tapped
- **THEN** once that is saved, the message is hidden

### Requirement: LEDGER-379.1 Deleted Expenses lists the repayments in the trash

The mobile app SHALL show, on a group's Deleted Expenses (LEDGER-241.2), a repayment row for each of this group's repayments in the trash, what it shows and what the screen reader reads being the same as on the group's screen (LEDGER-350.3), with the role button, ordered together with the cards of the expenses in the trash: in the order they were moved to the trash, the last moved in at the top, with the dates splitting them into runs together with the cards as LEDGER-102.1 says; repayments whose last modified time is earlier than the phone's clock by more than 30 days are put under "Older" together with such expenses (LEDGER-244.3). Other groups' repayments and repayments not in the trash are not listed; those of archived groups and of read-only copies are listed all the same. The list follows the stored repayments: when, while it is open, a repayment comes into or leaves this group's trash, it shows the new data without being reopened. Repayments this phone deletes do not give Group actions a dot or a count (groups' GROUPS-175.3).

#### Scenario: listing

- **WHEN** the name is "Taylor"; Brisbane's repayment of `2026-10-30`, Casey repaying Taylor 20.00 USD, is deleted, and Brisbane's Deleted Expenses is opened
- **THEN** under "Oct 30, 2026" is the repayment row, showing, in order, "Casey paid you", "$20.00" and "Repayment", and the screen reader reads it as one button with the accessibility label "Casey paid you, $20.00, Repayment, Oct 30, 2026"; there is no "No deleted expenses."

#### Scenario: ordered together with the expenses

- **WHEN** today is `2026-10-30`; Brisbane's Dinner of today is moved to the trash, today's "Casey paid you" is deleted, and then today's Taxi is moved to the trash, in that order
- **THEN** Deleted Expenses, from top to bottom, has Taxi, "Casey paid you" and Dinner, and "Oct 30, 2026" shows only once

#### Scenario: only this group's

- **WHEN** Brisbane and Tokyo each have one repayment, and only Brisbane's is deleted
- **THEN** Tokyo's Deleted Expenses shows only "No deleted expenses."; Brisbane's has that row

#### Scenario: Older

- **WHEN** the name is "Taylor"; Brisbane's repayment of 20.00 USD from Casey to Taylor is deleted; 31 days later, Brisbane's Deleted Expenses is opened, and "Older" is tapped
- **THEN** before the tap there is only the collapsed "Older"; after the tap, under it is the "Casey paid you" row

#### Scenario: deleted long after it was recorded

- **WHEN** the name is "Taylor"; a repayment of 20.00 USD from Casey to Taylor is recorded in Brisbane, it is deleted 31 days later, and Brisbane's Deleted Expenses is opened
- **THEN** there is the "Casey paid you" row, and no "Older": what counts is the moment of the deletion, not the moment it was recorded

#### Scenario: no dot

- **WHEN** in the shared ledger Brisbane, a repayment this phone recorded is deleted
- **THEN** Group actions has no dot, its accessibility label is "Group actions", and "Deleted Expenses" in the menu has no count

#### Scenario: an archived group

- **WHEN** the name is "Taylor"; after Brisbane's repayment of 20.00 USD from Casey to Taylor is deleted, Brisbane is archived; its screen is opened from Archived Groups, and then its Deleted Expenses
- **THEN** there is the "Casey paid you" row

### Requirement: LEDGER-380.1 Tapping a repayment row on Deleted Expenses pushes the read-only details screen

WHEN the user taps a repayment row on Deleted Expenses, the mobile app SHALL push this repayment's read-only details screen on the same tab, titled "Repayment", with "This repayment is in Deleted Expenses." at the top, a button with the accessibility label "Restore" below it, and below that the same content as on the details screen (LEDGER-371.1), with LEDGER-376.1's "Status" after "Group" too when the group is archived or is a read-only copy; the header has no "Edit" and no "Repayment actions". Tapping two times in a row still pushes only one read-only details screen, and going back returns to Deleted Expenses; from the push until the repayment has been read, "Repayment not found." is not shown at any time. The read-only details screen follows the stored repayment: when, after it is opened, that repayment is restored by Undo in the Undo message, it SHALL show only "Repayment not found.", with no "Restore".

#### Scenario: tapping the row

- **WHEN** the name is "Taylor"; Brisbane's repayment of `2026-10-30`, Casey repaying Taylor 20.00 USD, is deleted, and its row is tapped on Brisbane's Deleted Expenses
- **THEN** Groups is still selected on the tab bar, and the Groups tab's stack, from bottom to top, is the "Groups" root screen, "Brisbane", "Deleted Expenses" and "Repayment"; from top to bottom it shows "This repayment is in Deleted Expenses.", "Restore", "Casey paid you", "$20.00", "Oct 30, 2026", "Group" and "Brisbane"; the header has no "Edit" and no "Repayment actions"

#### Scenario: tapping two times in a row

- **WHEN** the row is tapped two times in a row
- **THEN** only one read-only details screen is pushed; going back once returns to Deleted Expenses

#### Scenario: the group archived

- **WHEN** after a repayment is deleted, Brisbane is archived; Brisbane's Deleted Expenses is opened from Archived Groups, and its row is tapped
- **THEN** the read-only details screen is pushed on the Settings tab; after "Group" "Brisbane" come "Status" "Archived · Read-only"

#### Scenario: restored by Undo after it is opened

- **WHEN** a repayment is deleted; while the message is still there, its read-only details screen is opened, and then "Undo" is tapped in the message
- **THEN** the read-only details screen shows only "Repayment not found.", with no "Restore"

### Requirement: LEDGER-381.1 Restores the repayment when Restore is tapped on the read-only details screen

WHEN the user taps "Restore" on a repayment's read-only details screen, the mobile app SHALL, without asking for another confirmation, restore this repayment from the trash and, once that is saved, go back to Deleted Expenses: it is no longer listed there, its row comes back on the group's screen in the place where that screen's sort order puts it (LEDGER-350.3), within the same day still in the order it was recorded, and the group's amounts count it again (groups' GROUPS-75.3); its content is the same as before it was deleted. Tapping again before saving finishes still restores it only once and goes back only once. Restoring counts as writing this repayment (LEDGER-350.3), so when the sort order is Recently Edited, it goes to the top. When its date is not in the group's screen's period, that screen's period changes to its month, and when that screen has a filter, the filter is removed, as LEDGER-352.1 does for a newly recorded repayment; so does Undo in the Undo message. It is restored all the same when the group is archived. WHILE the group is a read-only copy, the mobile app SHALL disable "Restore" on the read-only details screen, as for its expenses (LEDGER-222.2).

#### Scenario: restoring

- **WHEN** the name is "Taylor", and Brisbane has only Dinner 60.00 USD, paid by Taylor and split equally between the three; after Casey repaying Taylor 20.00 USD is deleted, it is opened on Brisbane's Deleted Expenses, and "Restore" is tapped
- **THEN** no alert shows; it goes back to Deleted Expenses, which shows only "No deleted expenses."; Brisbane's screen has the "Casey paid you" "$20.00" row again, and your net is "You're owed: $20.00" again

#### Scenario: the earlier position

- **WHEN** the name is "Taylor"; in Brisbane, today, Dinner is added, Casey repaying Taylor 20.00 is recorded, and then Taxi is added, in that order; this repayment is deleted and then restored on Deleted Expenses, and the sort order is Newest First
- **THEN** Brisbane's screen, from top to bottom, is still Taxi, "Casey paid you" and Dinner

#### Scenario: Recently Edited

- **WHEN** the name is "Taylor"; today, Dinner is added, Casey repaying Taylor 20.00 is recorded, this repayment is deleted, and Taxi is added, in that order, one minute apart; one minute later, the repayment is restored on Deleted Expenses, and the sort order is changed to Recently Edited
- **THEN** from top to bottom are "Casey paid you", Taxi and Dinner: the restoring is later than the moment Taxi was saved, and the deleting earlier

#### Scenario: deleted and restored after an edit

- **WHEN** the name is "Taylor", and Brisbane has only Dinner 60.00 USD, paid by Taylor and split equally between the three, and Casey repaying Taylor 20.00 USD; this repayment's amount is changed to "15" and saved, it is deleted, and then it is restored by Undo in the Undo message or on Deleted Expenses
- **THEN** the two ways both end alike: Brisbane's screen has one "Casey paid you" "$15.00" row, and your net is "You're owed: $25.00"; there is still only one stored repayment, with the same ID as before the edit, and its amount is 15.00 USD

#### Scenario: tapping again before saving finishes

- **WHEN** the name is "Taylor", and Brisbane has only Dinner 60.00 USD, paid by Taylor and split equally between the three; after Casey repaying Taylor 20.00 USD is deleted, it is opened on Brisbane's Deleted Expenses, "Restore" is tapped, and it is tapped again before saving finishes
- **THEN** once it is saved, it is restored only once and goes back only once: the Groups tab's stack, from bottom to top, is the "Groups" root screen, "Brisbane" and "Deleted Expenses"; Brisbane's screen has only one "Casey paid you" row, and your net is "You're owed: $20.00"

#### Scenario: the date not in the period

- **WHEN** the name is "Taylor", and today is `2026-10-30`; after Brisbane's repayment of `2026-09-30`, Casey repaying Taylor 20.00 USD, is deleted, Brisbane's screen's period is changed to this month; it is restored on Deleted Expenses, and the user goes back to Brisbane's screen
- **THEN** the period row is "September 2026", and the list has the "Casey paid you" row

#### Scenario: with a filter

- **WHEN** the name is "Taylor", and Brisbane has Dinner, paid by Taylor, Taxi, paid by Casey, and Casey repaying Taylor 20.00 USD; after this repayment is deleted, Brisbane's screen's filter is Casey under Paid by; it is restored on Deleted Expenses, and the user goes back to Brisbane's screen
- **THEN** there is no capsule row, and the list has the "Casey paid you" row and Taxi's and Dinner's cards

#### Scenario: the group archived

- **WHEN** the name is "Taylor"; after Brisbane's repayment of 20.00 USD from Casey to Taylor is deleted, Brisbane is archived; Brisbane's Deleted Expenses is opened from Archived Groups, the repayment is opened, and "Restore" is tapped
- **THEN** no alert shows; it goes back to Deleted Expenses, which shows only "No deleted expenses."; going back to Brisbane's screen, there is the "Casey paid you" row

#### Scenario: a read-only copy

- **WHEN** after a repayment is deleted, Brisbane becomes a read-only copy; its row is tapped on Brisbane's Deleted Expenses
- **THEN** "Restore" on the read-only details screen is disabled; this repayment is still in the trash

### Requirement: LEDGER-382.2 Shows an alert when a repayment's change to the trash cannot be saved

IF moving a repayment to the trash, Undo or Restore cannot be saved to the local data, THEN the mobile app SHALL show LEDGER-82.2's alert, titled "Unable to Update Trash" with the message "Your change could not be saved. Please try again.", leave the screen as it was, and leave the local data and the group's amounts as they were before the action. Only one kind of Undo does not show this alert: when the repayment's group has become a read-only copy after the Undo message was shown, only LEDGER-391.3's "Read-only Copy" shows, and the message is hidden as that requirement says.

#### Scenario: deleting

- **WHEN** the name is "Taylor", and Brisbane has only Dinner 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, and Casey repaying Taylor 20.00 USD; while the database cannot be written, "Delete" is chosen on this repayment's details screen
- **THEN** the alert titled "Unable to Update Trash" shows, with the message "Your change could not be saved. Please try again."; the details screen is still open, and there is no Undo message; this repayment is still on Brisbane's screen, and your net is still "You're owed: $20.00"

#### Scenario: Undo

- **WHEN** after a repayment is deleted in Brisbane, the database cannot be written; "Undo" is tapped
- **THEN** the alert titled "Unable to Update Trash" shows, with the message "Your change could not be saved. Please try again."; the Undo message is still there, and this repayment is still not on Brisbane's screen

#### Scenario: Undo after the group has become a read-only copy

- **WHEN** a repayment is deleted in the shared ledger Brisbane; while the Undo message is still there, Brisbane becomes a read-only copy, and then the database cannot be written; "Undo" is tapped
- **THEN** only the "Read-only Copy" alert shows (LEDGER-391.3), not the alert titled "Unable to Update Trash"; the message is hidden, and that repayment is still in the trash

#### Scenario: tapping Undo again after it could not be saved

- **WHEN** after a repayment is deleted in Brisbane, the database cannot be written, "Undo" is tapped, and the alert titled "Unable to Update Trash" shows; then the database recovers, and "Undo" is tapped again
- **THEN** this is a new Undo (LEDGER-378.1): this repayment comes back to Brisbane's screen, the message is hidden, and no alert shows

#### Scenario: Restore

- **WHEN** while the database cannot be written, "Restore" is tapped on the read-only details screen of a repayment deleted in Brisbane
- **THEN** the alert titled "Unable to Update Trash" shows, with the message "Your change could not be saved. Please try again."; the read-only details screen is still open, and this repayment is still on Brisbane's Deleted Expenses

#### Scenario: trying again

- **WHEN** after "Delete" chosen on the details screen of a repayment of Brisbane could not be saved, the database recovers, and "Delete" is chosen on that details screen again
- **THEN** it goes back to Brisbane's screen, without that row, and the Undo message shows

### Requirement: LEDGER-384.1 The row of a repayment that needs review has one more line with the mark

WHILE a repayment needs review (sync's SYNC-424.1), the mobile app SHALL show one more line on its row on the group's screen, below the "Repayment" line, holding the mark: LEDGER-151.1's icon, followed by the text "Your change was replaced"; the rest of the row is unchanged (LEDGER-350.3), and the screen reader reads "Your change was replaced" after the date, not reading the icon. The row of a repayment that does not need review has no such line; a repayment in the trash does not count as needing review, so its row on Deleted Expenses has none either; a read-only copy's repayments have none (sync's SYNC-302.1).

#### Scenario: a repayment that needs review

- **WHEN** the name is "Taylor", and Brisbane is a shared ledger; this phone records Taylor repaying Casey 50.00 USD on `2026-10-30` and changes it to 60.00, and then another phone's event changing it to 90.00, which had not seen that 60.00, is applied
- **THEN** on Brisbane's screen, the amount of the "You paid Casey" row is "$90.00", and below "Repayment" are the warning icon and "Your change was replaced"; the screen reader reads this row as "You paid Casey, $90.00, Repayment, " followed by its date, "Oct 30, 2026", and then ", Your change was replaced"

#### Scenario: the icon

- **WHEN** the row is looked at on iOS and on Android
- **THEN** on iOS the icon is the SF Symbol `exclamationmark.triangle.fill`, and on Android the Material Symbol `warning`

#### Scenario: a repayment that does not need review

- **WHEN** the event applied is one that changed it after seeing that 60.00; or this repayment has never been changed
- **THEN** its row has no line with the mark

#### Scenario: in the trash

- **WHEN** the repayment that needs review is deleted
- **THEN** its row on Deleted Expenses has no line with the mark

### Requirement: LEDGER-385.2 The details screen of a repayment that needs review lists the current unit and your unit at the very top

WHILE a repayment needs review (sync's SYNC-424.1), the mobile app SHALL show the mark's block at the very top of its details screen, above "<payer> paid <receiver>", holding, from top to bottom: LEDGER-151.1's icon and "Your change was replaced"; "This repayment was changed on another phone before your change reached it. Choose which version to keep."; "CURRENT" and the current unit; the line that names who changed it, when LEDGER-415.1 gives one; "YOURS" and your unit; and two buttons with the role button and the accessibility labels "Keep Current" and "Use Mine" (LEDGER-386.1). Each unit has two lines, in order: the full amount, in that unit's currency and the phone region's currency format (LEDGER-40.2); and "<payer> paid <receiver>", written as the details screen's line is (LEDGER-371.1), so what you repaid is "You paid <receiver>", and what was repaid to you is "<payer> paid you", the names being the members' current names, and for a former member the name stored for them. Below the block is the details screen's own content, unchanged by it; when a repayment comes to need review while its details screen is open, the block appears without the screen being reopened. When the repayment does not need review, there is no such block; nor is there one on Deleted Expenses' read-only details screen (LEDGER-380.1).

#### Scenario: the amount overwritten

- **WHEN** the name is "Taylor", and Brisbane is a shared ledger; this phone records Taylor repaying Casey 50.00 USD and changes it to 60.00, and then another phone's event changing it to 90.00, which had not seen that 60.00, is applied; Brisbane's roster has no record of the phone that changed it to 90.00, and this repayment's row is tapped
- **THEN** at the very top of the details screen are, in order, the warning icon and "Your change was replaced", "This repayment was changed on another phone before your change reached it. Choose which version to keep.", "CURRENT" "$90.00" "You paid Casey", "YOURS" "$60.00" "You paid Casey", and the two buttons "Keep Current" and "Use Mine"; below is the details screen's own content: "You paid Casey" and "$90.00"

#### Scenario: the payer replaced

- **WHEN** the name is "Taylor", and Brisbane is a shared ledger; after this phone records Taylor repaying Casey 50.00 USD and changes its From to Blake, another phone's event changing the money unit to 5000 USD, Casey repaying Taylor, which had not seen this edit, is applied
- **THEN** under the block's "CURRENT" are "$50.00" "Casey paid you", and under "YOURS" "$50.00" "Blake paid Casey"

#### Scenario: overwritten while the details screen is open

- **WHEN** Brisbane is a shared ledger; after this phone records Taylor repaying Casey 50.00 USD and changes it to 60.00, its details screen stays open, and another phone's event changing it to 90.00, which had not seen that 60.00, is applied
- **THEN** without the screen being reopened, the mark's block is at the very top of the details screen

#### Scenario: not needing review

- **WHEN** the details screen of a repayment that does not need review is opened; or after the repayment that needs review is deleted, its read-only details screen is opened from Deleted Expenses
- **THEN** there is no "Your change was replaced", and no "Keep Current" or "Use Mine"

### Requirement: LEDGER-415.1 The block of a repayment that needs review names the member who changed the current unit

WHILE a repayment needs review (sync's SYNC-424.1), and the roster of its shared ledger has a record of the device that wrote the current unit that represents a member of this group, the mobile app SHALL show one more line in the mark's block on its details screen (LEDGER-385.2), below the two lines of the current unit and above "YOURS": "Changed by <name>", the name being that member's current name, and "Changed by you" when it is your member, as the block's other lines write "you". The device that wrote the current unit is the device ID in the stamp the local data holds for this repayment's money unit, and its record, the cases with no such line, whom the line names and how it follows the local data without the screen being reopened are all as for an expense (LEDGER-414.1). The line on the repayment's row (LEDGER-384.1) names nobody.

#### Scenario: the other phone's member

- **WHEN** the name is "Taylor", and Brisbane's roster has a record of `phone-b` that represents Casey; there is LEDGER-384.1's repayment that needs review, changed to 90.00 by `phone-b`, and its row is tapped
- **THEN** at the very top of the details screen are, in order, "Your change was replaced", "This repayment was changed on another phone before your change reached it. Choose which version to keep.", "CURRENT", "$90.00", "You paid Casey", "Changed by Casey", "YOURS", "$60.00", "You paid Casey", "Keep Current" and "Use Mine"; the repayment's row still has only "Your change was replaced"

#### Scenario: no record of that device, or one that represents nobody

- **WHEN** Brisbane's roster has no record of `phone-b`; or only a record of `phone-c` that represents Casey; or the record of `phone-b` represented Casey and a later event changed it to represent nobody; that repayment's details screen is opened
- **THEN** the block has no line that starts with "Changed by": below "You paid Casey" of the current unit is "YOURS"

#### Scenario: another phone of yours

- **WHEN** the record of `phone-b` represents Taylor, your member, and that repayment's details screen is opened
- **THEN** below the current unit is "Changed by you"

#### Scenario: the record applied, and the member renamed, while the details screen is open

- **WHEN** Brisbane's roster has no record of `phone-b`, and that repayment's details screen is open; the first event of the record of `phone-b`, which represents Blake, is applied; then an event that renames Blake "Blakey"; then an event that changes the record to represent nobody
- **THEN** without the screen being reopened, below the current unit is first "Changed by Blake", then "Changed by Blakey", and after the last event no such line

#### Scenario: the current unit is a third phone's

- **WHEN** the record of `phone-b` represents Casey and the record of `phone-c` represents Blake; that repayment's details screen is open, and `phone-c`'s change of the money unit to 8000 USD, Taylor repaying Casey, at `T+180000/0/phone-c`, which has seen your 60.00, is applied
- **THEN** before that event the line is "Changed by Casey"; after it, without the screen being reopened, the current unit is "$80.00" "You paid Casey" and the line is "Changed by Blake"

#### Scenario: a third phone writes the same money again

- **WHEN** the record of `phone-b` represents Casey and the record of `phone-c` represents Blake; that repayment's details screen is open and shows "Changed by Casey"; `phone-c`, which has seen your 60.00, writes the money unit again with the same values as `phone-b`'s, 9000 USD, Taylor repaying Casey, at `T+180000/0/phone-c`
- **THEN** without the screen being reopened, the line is "Changed by Blake", the current unit is still "$90.00" "You paid Casey", and the repayment still needs review

#### Scenario: an older change arrives afterwards

- **WHEN** the record of `phone-b` represents Casey and the record of `phone-c` represents Blake; after the repayment is changed to 60.00, `phone-c`'s 80.00 at `T+180000/0/phone-c`, which has not seen that, is applied, its details screen is opened, and then `phone-b`'s 90.00 at `T+120000/0/phone-b` is applied
- **THEN** the line is "Changed by Blake" before `phone-b`'s event, and still when the details screen is opened again after it, and the current unit is still "$80.00"

#### Scenario: another unit is changed afterwards

- **WHEN** the record of `phone-b` represents Casey and the record of `phone-c` represents Blake; after `phone-b`'s 90.00, `phone-c`'s event at `T+180000/0/phone-c` that changes only the date to 2026-10-29 is applied, and that repayment's details screen is opened
- **THEN** below the current unit is "Changed by Casey"

#### Scenario: a snapshot brought the current unit

- **WHEN** the record of `phone-b` represents Casey and the record of `phone-c` represents Blake; after the repayment is changed to 60.00, this phone takes in a snapshot in which the repayment's money unit is 9000 USD, Taylor repaying Casey, with the stamp `T+120000/0/phone-b`, and its details screen is opened
- **THEN** the repayment needs review (sync's SYNC-424.1), and the block is, in order, "Your change was replaced", "This repayment was changed on another phone before your change reached it. Choose which version to keep.", "CURRENT", "$90.00", "You paid Casey", "Changed by Casey", "YOURS", "$60.00", "You paid Casey", "Keep Current" and "Use Mine"

### Requirement: LEDGER-386.1 Tapping Keep Current or Use Mine resolves a repayment that needs review

WHEN the user taps "Keep Current" on the details screen of a repayment that needs review, the mobile app SHALL leave this repayment unchanged and make it no longer need review (sync's SYNC-425.1): once that is saved, the details screen is still open, the mark's block disappears, the rest of the content is unchanged, and its row has no line with the mark, the same after the app is relaunched. WHEN the user taps "Use Mine", the mobile app SHALL replace this repayment's amount, currency, payer and receiver with your unit, keeping the date, save it as a new edit (SYNC-425.1), and make it no longer need review: once that is saved, the details screen is still open, the mark's block disappears, and the details screen, its row and the group's amounts (groups' GROUPS-75.3) all show it by this unit; this is a write of this repayment, its last modified time is this moment (LEDGER-350.3), and its place within the same day is unchanged; it is saved all the same when your unit has a former member. Before saving finishes, tapping "Keep Current" or "Use Mine" again does nothing more; when it cannot be saved to the local data, LEDGER-348.1's alert shows, the repayment still needs review, and the local data is the same as before the tap. When the repayment's group is archived, "Keep Current" can still be tapped. WHILE the repayment's group is archived, the mobile app SHALL disable "Use Mine" (SHELL-49.1): it cannot be tapped, and a tap saves nothing either.

#### Scenario: Keep Current

- **WHEN** the name is "Taylor", and Brisbane is a shared ledger; this phone records Taylor repaying Casey 50.00 USD and changes it to 60.00, and then another phone's event changing it to 90.00, which had not seen that 60.00, is applied; "Keep Current" is tapped on this repayment's details screen
- **THEN** the details screen is still open, with no mark's block, and the amount is still "$90.00"; on Brisbane's screen its row has no "Your change was replaced"; after the app is relaunched, it has none either

#### Scenario: Use Mine

- **WHEN** the name is "Taylor", and the shared ledger Brisbane has only Dinner, 100.01 USD, paid by Casey and split between Blake, Taylor and Casey, in that order; this phone records Taylor repaying Casey 50.00 USD and changes it to 60.00, and then another phone's event changing it to 90.00, which had not seen that 60.00, is applied; "Use Mine" is tapped on this repayment's details screen
- **THEN** the details screen is still open, with no mark's block, and the amount is "$60.00"; on Brisbane's screen its row shows "$60.00", with no line with the mark; your net is calculated with 60.00: "You're owed: $26.66"

#### Scenario: tapping two times in a row

- **WHEN** before saving finishes, "Use Mine" is tapped two times in a row, or "Use Mine" is tapped and then "Keep Current"
- **THEN** it is saved only once, and only one event is written

#### Scenario: an archived group

- **WHEN** after that repayment comes to need review, Brisbane is archived, and its details screen is opened from Archived Groups
- **THEN** "Use Mine" is disabled, and tapping it saves nothing; after "Keep Current" is tapped, the mark's block disappears

### Requirement: LEDGER-387.1 The blocks of a repayment's changes not applied

The mobile app SHALL show on Changes Not Applied (groups' GROUPS-171.1) a change not applied (sync's SYNC-426.1) whose event refers to a repayment, and whose reason is not the structure, like this. When the event carries the repayment's three units, the block's title is "Repayment not added", and the content is "YOU ENTERED" and the values the event carries. Otherwise the block's title is "Repayment change not applied", and the content is first "REPAYMENT" and this repayment's current "<payer> paid <receiver>" as this phone stores it after the rollback, written as the upper line of its row is (LEDGER-350.3), one in the trash included, and when this phone does not have this repayment there are no such two lines; next, "YOU ENTERED" and the values the event carries. The values the event carries list only the units the event changes, in this order: the two lines of the money unit, written as a unit is in LEDGER-385.2, which are the full amount and "<payer> paid <receiver>"; the date, in the phone region's date format (LEDGER-30.2); whether it is in the trash, "Deleted" when it is and "Restored" when it is not, an event carrying the three units not listing this line. When the currency of the money unit the event carries is not supported (sync's SYNC-7.2), the two lines of the money unit are not listed. An event permanently deleting a repayment has no "YOU ENTERED" and no values below it. After a member is renamed, these lines use the current name. One whose reason is the structure follows groups' GROUPS-172.4.

#### Scenario: a recorded repayment not accepted

- **WHEN** the name is "Taylor", and the phone's first preferred language and region are English (United States); this phone records in the shared ledger Brisbane a repayment of 50.00 USD from Taylor to Casey on `2026-10-30`, its event is not applied because of the clock, and this phone receives this; Changes Not Applied is opened
- **THEN** the block's title is "Repayment not added", the explanation is the clock one (GROUPS-171.1), and the content is "YOU ENTERED", "$50.00", "You paid Casey" and "Oct 30, 2026", with no "REPAYMENT", and no "Deleted" or "Restored"

#### Scenario: a change of the amount not accepted

- **WHEN** the name is "Taylor", and the shared ledger Brisbane has a repayment of 50.00 USD from Taylor to Casey; an event changing it to 60.00 is not applied, and this phone receives this
- **THEN** the block's title is "Repayment change not applied", and the content is "REPAYMENT" "You paid Casey", "YOU ENTERED" "$60.00" "You paid Casey", with no date

#### Scenario: changing the date, deleting and restoring

- **WHEN** the phone's first preferred language and region are English (United States), and the one not applied is an event changing only the date, to `2026-10-29`; an event deleting it; or an event restoring it
- **THEN** below "YOU ENTERED" there is only one line in each case: "Oct 29, 2026"; "Deleted"; "Restored"

#### Scenario: this phone no longer has this repayment

- **WHEN** the name is "Taylor", and an event uploaded with the device ID `phone-a`, whose stamp is an hour later than its received time, changing the money unit of a repayment this phone does not have to 6000 USD from Taylor to Casey, is applied
- **THEN** the block has no "REPAYMENT" or the line below it, and still has "YOU ENTERED" "$60.00" "You paid Casey"

#### Scenario: an unsupported currency

- **WHEN** the phone's first preferred language and region are English (United States), and a repayment event uploaded with the device ID `phone-a`, carrying the three units, dated `2026-10-30` and with the currency `XYZ` in its money unit, is applied, and the reason is the currency
- **THEN** the block's title is "Repayment not added", and the explanation is the one for other reasons; below "YOU ENTERED" there is only the date, "Oct 30, 2026", without the two lines of the money unit

#### Scenario: permanently deleting

- **WHEN** the name is "Taylor", and the shared ledger Brisbane has a repayment of 50.00 USD from Taylor to Casey; an event uploaded with the device ID `phone-a`, whose stamp is an hour later than its received time, permanently deleting this repayment, is applied
- **THEN** the block, from top to bottom, is "Repayment change not applied", the clock explanation, "REPAYMENT" "You paid Casey" and "Dismiss"; that repayment is still stored

#### Scenario: a member renamed

- **WHEN** the name is "Taylor", and the phone's first preferred language and region are English (United States); after this phone records in the shared ledger Brisbane a repayment of 50.00 USD from Taylor to Casey on `2026-10-30` and its event is not accepted, Casey is renamed "Cass", and Changes Not Applied is opened
- **THEN** below "YOU ENTERED" are "$50.00", "You paid Cass" and "Oct 30, 2026"

### Requirement: LEDGER-388.1 The row of a repayment not uploaded yet shows a clock

WHILE a shared ledger's repayment has not been uploaded yet, that is, this phone has events waiting to upload that change this repayment—events recording it, editing it, deleting or restoring it (sync's SYNC-421.1 to SYNC-423.1), Use Mine's (SYNC-425.1), and events writing the missing units of a repayment whose record still lacks units (SYNC-427.2)—the mobile app SHALL show LEDGER-240.1's clock icon on its row, after "<payer> paid <receiver>" and before the amount: on iOS the SF Symbol `clock`, on Android the Material Symbol `schedule`; the rest of the row is unchanged (LEDGER-350.3), and the screen reader reads "Not sent yet" after the date and before the mark (LEDGER-384.1), not reading the icon. The rows on the group's screen and on Deleted Expenses are the same. When the API has confirmed the upload of its events and this phone no longer has events waiting to upload that change it (sync's SYNC-77.1), the icon goes away without the screen being reopened; after the app is relaunched, it still shows until it is uploaded. Events waiting to upload that change only other records do not make the repayment's row show it. Repayments of a group that is not a shared ledger and repayments of a read-only copy have no such icon, and no repayment has it when this build has no API URL set (sync's SYNC-93.1), as with expenses.

#### Scenario: a repayment just recorded

- **WHEN** the name is "Taylor", and a repayment of 50.00 USD from Taylor to Casey on `2026-10-30` is recorded in the shared ledger Brisbane, not yet synced
- **THEN** on Brisbane's screen its row has the clock icon after "You paid Casey" and before "$50.00"; the screen reader reads this row as "You paid Casey, $50.00, Repayment, Oct 30, 2026, Not sent yet"

#### Scenario: the icon

- **WHEN** the row of a repayment recorded in the shared ledger Brisbane and not yet synced is looked at on iOS and on Android
- **THEN** on iOS it is the SF Symbol `clock`, and on Android the Material Symbol `schedule`

#### Scenario: after uploading

- **WHEN** after a repayment is recorded in the shared ledger Brisbane, while Brisbane's screen is open, sync runs, and the API confirms the event that recorded it
- **THEN** without Brisbane's screen being reopened, the clock icon goes away, and the screen reader no longer reads "Not sent yet"

#### Scenario: editing and deleting

- **WHEN** after the event recording a repayment in the shared ledger Brisbane is uploaded, the repayment's amount is changed; or it is deleted, and Deleted Expenses is opened
- **THEN** its row has the clock icon again, and so does the one on Deleted Expenses

#### Scenario: a repayment another phone recorded

- **WHEN** a repayment another phone recorded is applied
- **THEN** its row has no clock icon

#### Scenario: a group that is not a shared ledger

- **WHEN** a repayment is recorded in Tokyo, which is not a shared ledger
- **THEN** its row has no clock icon

### Requirement: LEDGER-389.1 Shows the member ID when the payer or the receiver is not a member

WHILE a repayment's payer or receiver is neither a member nor a former member of its group—repayments a shared ledger receives can be like this (sync's SYNC-389.3)—the mobile app SHALL show that member ID in every place that shows their name: the repayment's row and its accessibility label (LEDGER-350.3), the details screen and the read-only details screen (LEDGER-371.1, LEDGER-380.1), the mark's block (LEDGER-385.2) and the block on Changes Not Applied (LEDGER-387.1). When this repayment's Edit Repayment opens, the From and To lists also list such IDs of this repayment at their ends, and the one selected is that ID; when Save is tapped, the one the user did not change is still stored as that ID. New Repayment's lists do not list such IDs. When they later become a member or a former member of this group—their events arriving later than the repayment's—their name shows without the screen being reopened. This repayment counts toward the net all the same (groups' GROUPS-196.1).

#### Scenario: the row and the details screen

- **WHEN** the name is "Taylor", and the shared ledger Brisbane applies a repayment: 5000 USD, the receiver Casey, the payer `c0000000-0000-4000-8000-0000000000c9`, and Brisbane has no member or former member with this ID
- **THEN** on Brisbane's screen its row is "c0000000-0000-4000-8000-0000000000c9 paid Casey"; when it is tapped, the first line of the details screen is this sentence too

#### Scenario: Edit Repayment

- **WHEN** the shared ledger Brisbane applies a repayment: 5000 USD, the receiver Casey, the payer `c0000000-0000-4000-8000-0000000000c9`, and Brisbane has no member or former member with this ID; "Edit" is tapped on this repayment's details screen, the amount is changed to "60.00", and Save is tapped
- **THEN** when the form opens, From shows that ID, and the last option of From's list is that ID; once it is saved, this repayment's payer is still that ID, and its amount is 6000

#### Scenario: Changes Not Applied

- **WHEN** the shared ledger Brisbane applies a repayment: 5000 USD, the receiver Casey, the payer `c0000000-0000-4000-8000-0000000000c9`, and Brisbane has no member or former member with this ID; on this repayment's Edit Repayment, the amount is changed to "60.00", Save is tapped, and this own event is not applied; Brisbane's Changes Not Applied is opened
- **THEN** the block is "Repayment change not applied": below "REPAYMENT" is "c0000000-0000-4000-8000-0000000000c9 paid Casey", and below "YOU ENTERED" are "$60.00" and the same sentence; the stored repayment is still 5000 USD, and its payer is still that ID

#### Scenario: New Repayment

- **WHEN** Brisbane's New Repayment is opened
- **THEN** neither the From list nor the To list has that ID

#### Scenario: their event arriving later

- **WHEN** the shared ledger Brisbane applies a repayment: 5000 USD, the receiver Casey, the payer `c0000000-0000-4000-8000-0000000000c9`, and Brisbane has no member or former member with this ID; while Brisbane's screen is open, an event making this ID Brisbane's member "Dana" is applied
- **THEN** without the screen being reopened, that row on Brisbane's screen is "Dana paid Casey"

### Requirement: LEDGER-390.1 Applies other phones' events while a repayment's screens are open

WHILE a repayment's details screen is open, the mobile app SHALL keep it following the stored repayment: when an applied event (sync's SYNC-389.3) changes this repayment, it shows the new content without being reopened; when this repayment is moved to the trash or permanently deleted, it shows only "Repayment not found.", with no "Edit" or "Repayment actions" in the header (LEDGER-370.1), and when it is later restored, it shows as usual again. When a repayment's read-only details screen is open and an applied event restores or permanently deletes this repayment, the mobile app SHALL show only "Repayment not found.", with no "Restore", as when it is restored by Undo (LEDGER-380.1). WHILE New Repayment or Edit Repayment is open, the mobile app SHALL not change the form because of applied events: what is filled in, the From and To lists and the people selected, and the currency options are all the same as before the events were applied. When Save is tapped, what is stored is the values on the form: a member another phone removed from the group while the form was open is still saved as the payer or the receiver, and is a former member (groups' GROUPS-179.1); when another phone moves this repayment to the trash while Edit Repayment is open, Save stores the units the user changed as usual (SYNC-422.1), it is still in the trash, and after the form closes, the details screen shows only "Repayment not found."; when this repayment is permanently deleted while Edit Repayment is open, Save does not save, writes no event and shows LEDGER-348.1's alert, and the form stays open and keeps the input.

#### Scenario: another phone changes the amount while the details screen is open

- **WHEN** the name is "Taylor", the shared ledger Brisbane has a repayment of 50.00 USD from Taylor to Casey that another phone recorded, and its details screen is open; an event from another phone changing its amount to 60.00 is applied
- **THEN** without the screen being reopened, the amount on the details screen is "$60.00"

#### Scenario: another phone deletes it while the details screen is open

- **WHEN** the name is "Taylor", and the details screen of the shared ledger Brisbane's repayment of 60.00 USD from Taylor to Casey is open; an event from another phone moving it to the trash is applied; and later an event restoring it is applied
- **THEN** first only "Repayment not found." shows, with no "Edit" or "Repayment actions"; after it is restored, its content shows again, starting with "You paid Casey" and "$60.00"

#### Scenario: another phone restores it while the read-only details screen is open

- **WHEN** that repayment is in the trash, and its read-only details screen is opened from Deleted Expenses; an event from another phone restoring it is applied
- **THEN** only "Repayment not found." shows, with no "Restore"

#### Scenario: another phone changes the amount while Edit Repayment is open

- **WHEN** the Edit Repayment of the shared ledger Brisbane's repayment of 50.00 USD from Taylor to Casey is open, and an event from another phone changing its amount to 60.00 is applied
- **THEN** the amount field is still "50.00", and Save is still disabled

#### Scenario: a member removed while New Repayment is open

- **WHEN** Brisbane's New Repayment is open, with Blake selected for From; an event from another phone removing Blake from the group is applied; Casey is selected for To, "10" is typed as the amount, and Add is tapped
- **THEN** From is still Blake; the stored repayment's payer is Blake's member ID, and its row on Brisbane's screen is "Blake paid Casey"

#### Scenario: another phone deletes it while Edit Repayment is open

- **WHEN** the Edit Repayment of the shared ledger Brisbane's repayment of 50.00 USD from Taylor to Casey is open, and an event from another phone moving it to the trash is applied; the amount is changed to "60.00", and Save is tapped
- **THEN** the form closes, and the details screen shows only "Repayment not found."; the stored repayment is 6000 USD, in the trash; the event written carries only the money unit

#### Scenario: it is permanently deleted while Edit Repayment is open

- **WHEN** the Edit Repayment of the shared ledger Brisbane's repayment of 50.00 USD from Taylor to Casey is open, and an event permanently deleting it is applied; the amount is changed to "60.00", and Save is tapped
- **THEN** "Unable to Save Repayment" shows, the form is still open, and the amount field is still "60.00"; no event is written, and the local data has no such repayment

### Requirement: LEDGER-391.3 After the group becomes a read-only copy, the Undo message's Undo does not restore a repayment

IF the user taps "Undo" on a repayment's Undo message (LEDGER-378.1), and its group has become a read-only copy (sync's SYNC-302.1) after the message showed, THEN the mobile app SHALL not restore this repayment, write no event, hide the message, and show LEDGER-376.1's alert: the title "Read-only Copy" and the message "This group is a read-only copy. Repayments can't be changed."; this repayment is still in the trash, listed on this copy's Deleted Expenses, and "Restore" on its read-only details screen is disabled (LEDGER-381.1). The same holds when the local data cannot be written at this point: only this alert shows, not LEDGER-382.2's "Unable to Update Trash", and the message is hidden as well. The alert shows only once: when "Undo" is tapped two times before the message is hidden, for example tapped two times in a row, there is still only one alert.

#### Scenario: the group becomes a read-only copy after the deletion

- **WHEN** the name is "Taylor", a repayment is deleted in the shared ledger Brisbane, and while the Undo message is still there, Brisbane becomes a read-only copy; "Undo" is tapped
- **THEN** "Read-only Copy" and "This group is a read-only copy. Repayments can't be changed." show, and the message is hidden; that repayment is still in the trash, and no event is written: the events waiting to upload are the same as before the tap

#### Scenario: the local data cannot be written

- **WHEN** a repayment is deleted in the shared ledger Brisbane, and while the Undo message is still there, Brisbane becomes a read-only copy, and then the database cannot be written; "Undo" is tapped
- **THEN** only the "Read-only Copy" alert shows, with no "Unable to Update Trash"; the message is hidden, and that repayment is still in the trash

#### Scenario: tapping Undo two times in a row

- **WHEN** a repayment is deleted in the shared ledger Brisbane, and while the Undo message is still there, Brisbane becomes a read-only copy; "Undo" is tapped, and tapped again before the first tap has finished
- **THEN** only one "Read-only Copy" alert shows, and the message is hidden; that repayment is still in the trash

#### Scenario: tapping again while the first tap is still checking the group

- **WHEN** a repayment is deleted in the shared ledger Brisbane, and while the Undo message is still there, Brisbane becomes a read-only copy; "Undo" is tapped, the first tap's write has finished, and it is still reading whether this group is a read-only copy, with the message still there; at this point "Undo" is tapped again
- **THEN** only one "Read-only Copy" alert shows, and the message is hidden; that repayment is still in the trash

#### Scenario: tapping again after the first tap's alert shows and before the message is hidden

- **WHEN** a repayment is deleted in the shared ledger Brisbane, and while the Undo message is still there, Brisbane becomes a read-only copy; "Undo" is tapped, the first tap has finished, the "Read-only Copy" alert has shown, and the message is still on the screen; at this point "Undo" is tapped again
- **THEN** there is only that one "Read-only Copy" alert, and the message is hidden; that repayment is still in the trash

### Requirement: LEDGER-392.3 After the group becomes a read-only copy, the Undo message's Undo does not restore an expense

IF the user taps "Undo" on an expense's Undo message (LEDGER-75.5), and this expense's group has become a read-only copy (sync's SYNC-302.1) after the message showed, THEN the mobile app SHALL not restore this expense, write no event, hide the message, and show LEDGER-221.1's alert: the title "Read-only Copy" and the message "This group is a read-only copy. Its expenses can't be changed."; this expense is still in the trash, listed on this copy's Deleted Expenses, and "Restore" on its read-only details screen is disabled (LEDGER-222.2), as with repayments (LEDGER-391.3). The same holds whether it was moved to the trash on the expense list or on the group's screen. The same holds when the local data cannot be written at this point: only this alert shows, not LEDGER-82.2's "Unable to Update Trash", and the message is hidden as well. The alert shows only once: when "Undo" is tapped two times before the message is hidden, for example tapped two times in a row, there is still only one alert. Undo for personal expenses and for other groups' expenses is not affected.

#### Scenario: the group becomes a read-only copy after the deletion

- **WHEN** the name is "Taylor", Lunch is moved to the trash on the screen of the shared ledger Brisbane, and while the Undo message is still there, Brisbane becomes a read-only copy; "Undo" is tapped
- **THEN** "Read-only Copy" and "This group is a read-only copy. Its expenses can't be changed." show, and the message is hidden; Lunch is still in the trash, listed on Brisbane's Deleted Expenses, and no event is written: the events waiting to upload are the same as before the tap

#### Scenario: the local data cannot be written

- **WHEN** Lunch is moved to the trash on the screen of the shared ledger Brisbane, and while the Undo message is still there, Brisbane becomes a read-only copy, and then the database cannot be written; "Undo" is tapped
- **THEN** only the "Read-only Copy" alert shows, with no "Unable to Update Trash"; the message is hidden, and Lunch is still in the trash

#### Scenario: deleted on the expense list

- **WHEN** Brisbane's Lunch is moved to the trash on the expense list, and while the Undo message is still there, Brisbane becomes a read-only copy; "Undo" is tapped
- **THEN** "Read-only Copy" and "This group is a read-only copy. Its expenses can't be changed." show, and the message is hidden; Lunch is still in the trash, and no event is written: the events waiting to upload are the same as before the tap

#### Scenario: tapping Undo two times in a row

- **WHEN** Lunch is moved to the trash on Brisbane's screen, and while the Undo message is still there, Brisbane becomes a read-only copy; "Undo" is tapped again before the first tap has finished
- **THEN** only one "Read-only Copy" alert shows, and the message is hidden; Lunch is still in the trash

#### Scenario: tapping again while the first tap is still checking the group

- **WHEN** Lunch is moved to the trash on Brisbane's screen, and while the Undo message is still there, Brisbane becomes a read-only copy; "Undo" is tapped, the first tap's write has finished, and it is still reading whether this group is a read-only copy, with the message still there; at this point "Undo" is tapped again
- **THEN** only one "Read-only Copy" alert shows, and the message is hidden; Lunch is still in the trash

#### Scenario: tapping again after the first tap's alert shows and before the message is hidden

- **WHEN** Lunch is moved to the trash on Brisbane's screen, and while the Undo message is still there, Brisbane becomes a read-only copy; "Undo" is tapped, the first tap has finished, the "Read-only Copy" alert has shown, and the message is still on the screen; at this point "Undo" is tapped again
- **THEN** there is only that one "Read-only Copy" alert, and the message is hidden; Lunch is still in the trash

#### Scenario: a personal expense is restored as usual

- **WHEN** after Brisbane becomes a read-only copy, the personal expense Coffee run is moved to the trash, and "Undo" is tapped
- **THEN** no alert shows, the message is hidden, and Coffee run is back on the expense list

### Requirement: LEDGER-393.1 Where a repayment kept on joining again goes within its day

WHEN an imported snapshot replaces the read-only copy on this phone (sharing's SHARING-289.6), the mobile app SHALL decide, for each repayment the copy keeps (LEDGER-354.4), which of this group's expenses it is stored after (in the order in which they were stored, which LEDGER-350.3 speaks of): only this group's expenses are looked at, those in the trash included, and other spaces' expenses are not, and it makes no difference whether what was stored before it is another space's expense. That expense is, before the replacement, the one stored last among this group's expenses stored earlier than this repayment that the snapshot also has with the same ID: when the expense this group stored last before it is only in the copy, with no expense of the same ID in the snapshot, for example because it was never sent, the search goes further back in this group. When none is found, that is, the snapshot has none of the expenses this group stored before it, or this group had stored no expense before it, it counts as stored before all of this group's expenses. After the replacement, in the order in which they were stored, it comes right after that expense and before the expenses stored later than that expense; several repayments after the same expense are in the order they were recorded. The order in which the snapshot's expenses are stored on this phone follows sync's SYNC-125.4, the one with the later creation stamp being stored later: so an expense in the copy stored later than this repayment that the snapshot also has is still stored after this repayment when it was created later than that expense, and for an expense the snapshot brings that the copy does not have, it also depends on whether it or that expense was created first. This order decides only the place within the same day; the kept repayment's date, last modified time and its order on Deleted Expenses follow LEDGER-354.4.

#### Scenario: the expense it follows, which the snapshot also has

- **WHEN** the name is "Dana"; this phone's Brisbane has the group's Breakfast and Dinner, created after it, each dated today; after a repayment of 20.00 USD from Dana to Taylor is recorded for today, Brisbane becomes a read-only copy; this phone joins again, and the imported snapshot has Breakfast, Dinner and Taxi, created later and also dated today
- **THEN** after the replacement, Brisbane's screen, from top to bottom, is Taxi, "You paid Taylor", Dinner and Breakfast: the repayment is still stored right after Dinner

#### Scenario: the expense it follows is only in the copy

- **WHEN** the name is "Dana"; this phone's Brisbane has the group's Dinner, dated today; while the phone has no network, today's Lunch is added, and then a repayment of 20.00 USD from Dana to Taylor is recorded for today, neither of the two is sent, and Brisbane becomes a read-only copy; this phone joins again, and the imported snapshot has Dinner and Taxi, created later and also dated today, but not Lunch
- **THEN** after the replacement, Brisbane's screen, from top to bottom, is Taxi, "You paid Taylor" and Dinner: Lunch is gone, and the repayment is now stored after Dinner, not placed before all the expenses

#### Scenario: a personal expense stored in between

- **WHEN** the name is "Dana"; this phone's Brisbane has the group's Dinner, dated today; today's personal expense Coffee is added, and then a repayment of 20.00 USD from Dana to Taylor is recorded for today, and Brisbane's screen, from top to bottom, is "You paid Taylor" and Dinner; Brisbane becomes a read-only copy, this phone joins again, and the imported snapshot has Dinner and Taxi, created later and also dated today
- **THEN** after the replacement, Brisbane's screen, from top to bottom, is Taxi, "You paid Taylor" and Dinner: the repayment is stored after Dinner, Coffee does not count, and the repayment has not been placed below Dinner

#### Scenario: an expense stored after the repayment, which the snapshot also has

- **WHEN** the name is "Dana"; this phone's Brisbane has the group's Dinner, dated today; after a repayment of 20.00 USD from Dana to Taylor is recorded for today, today's Supper is added, and its upload gets no response, yet the group received it; Brisbane becomes a read-only copy, this phone joins again, and the imported snapshot has Dinner and Supper, created later than it
- **THEN** after the replacement, Brisbane's screen, from top to bottom, is Supper, "You paid Taylor" and Dinner, the same as before the replacement: the repayment comes after Dinner, not after Supper

#### Scenario: no kept expense before it

- **WHEN** the name is "Dana"; this phone's Brisbane has no expenses; while the phone has no network, today's Lunch is added, and then a repayment of 20.00 USD from Dana to Taylor is recorded for today; Brisbane becomes a read-only copy, and on joining again, the imported snapshot has only today's Taxi
- **THEN** after the replacement, Brisbane's screen, from top to bottom, is Taxi and "You paid Taylor"

#### Scenario: the expense it follows is in the trash when the repayment is recorded

- **WHEN** the name is "Dana"; this phone's Brisbane has the group's Breakfast and Dinner, created after it, each dated today; while the phone has no network, Dinner is moved to the trash, and then a repayment of 20.00 USD from Dana to Taylor is recorded for today, neither of the two is sent, and Brisbane becomes a read-only copy; this phone joins again, and the imported snapshot has Breakfast, Dinner not in the trash, and Taxi, created later and also dated today
- **THEN** after the replacement, Brisbane's screen, from top to bottom, is Taxi, "You paid Taylor", Dinner and Breakfast: Dinner in the trash counts too, and the repayment is stored after it, not after Breakfast

### Requirement: LEDGER-83.1 (manual) The Undo message on phones

WHERE an iPhone or an Android phone, WHILE the Undo message shows, the mobile app SHALL keep it entirely above the + button and the tab bar, not covering them, and have VoiceOver and TalkBack read it out (LEDGER-73.3).

#### Scenario: the expense list

- **WHEN** an expense is moved to the trash on the expense list
- **THEN** the message is entirely above the + button; while the message shows, the + button and the tab bar can be tapped

#### Scenario: the Groups tab

- **WHEN** the Groups tab is selected while the message shows
- **THEN** the message is above the Add group + button, not covering it

#### Scenario: a group's screen

- **WHEN** Dinner is moved to the trash on Brisbane's screen
- **THEN** the message is above the Add expense + button, not covering it

#### Scenario: a long group name

- **WHEN** a group's name is so long that "Deleted from <group name>" does not fit in the message, and one of its expenses is moved to the trash
- **THEN** the message is still one line, "Undo" shows in full and can be tapped, and the group name's end fades out with a gradient (LEDGER-73.3, SHELL-68.1)

#### Scenario: screen reader

- **WHEN** with VoiceOver or TalkBack on, Coffee run is moved to the trash
- **THEN** "Coffee run moved to Trash. Undo available." is read out, and the message shows for 15 seconds

### Requirement: LEDGER-84.2 (e2e) Swiping left on a card without Delete does not open the details screen

WHEN the user swipes left on an expense card that has no Delete, that is, the card of an archived group's expense (LEDGER-67.2), a card on Trash (LEDGER-77.4) or a card on Deleted Expenses (LEDGER-241.2), the mobile app SHALL not open the details screen or the read-only details screen, and the card reveals no button either.

#### Scenario: a card on Trash

- **WHEN** Coffee run's card is swiped left on Trash
- **THEN** it is still Trash, Coffee run's read-only details screen has not opened, and no button is revealed beside the card

#### Scenario: a card on Deleted Expenses

- **WHEN** Dinner's card is swiped left on Brisbane's Deleted Expenses
- **THEN** it is still Deleted Expenses, Dinner's read-only details screen has not opened, and no button is revealed beside the card

#### Scenario: the card of an archived group's expense

- **WHEN** after Brisbane, which has the expense Dinner, is archived, Dinner's card is swiped left on the expense list
- **THEN** it is still the expense list, Dinner's details screen has not opened, and "Delete" is not revealed either

### Requirement: LEDGER-85.1 Edit Expense shows "Expense not found." when it cannot find the expense

IF the ID in Edit Expense's URL is not the ID of any expense, or is the ID of an expense in the trash, THEN the mobile app SHALL make Edit Expense show only "Expense not found.", with only "Cancel" in the header, and no expense form fields or "Save"; when Cancel is tapped, it is swiped down, or Android's back button is pressed, it closes at once, with no alert, saving nothing; when an expense that exists and is not in the trash is opened, the mobile app SHALL not show "Expense not found." at any time from opening until it has finished reading.

#### Scenario: an expense in the trash

- **WHEN** while Coffee run, 8.75 USD, is in the trash, Edit Expense is opened with `/expenses/<its ID>/edit`
- **THEN** the navigation bar title is "Edit Expense", only "Expense not found." shows, and the header has only "Cancel"; after Cancel is tapped, the form closes, with no alert, and the stored Coffee run is the same as before: still 8.75 USD, and still in the trash

#### Scenario: a group expense in the trash

- **WHEN** while Brisbane's Dinner is in the trash, its Edit Expense URL is opened
- **THEN** only "Expense not found." shows, with no "Split with others"; after it is swiped down and closed, Dinner is still in the trash, and its space is still Brisbane

#### Scenario: an expense that does not exist

- **WHEN** Edit Expense is opened with `/expenses/00000000-0000-4000-8000-000000000000/edit`
- **THEN** only "Expense not found." shows, and the header has only "Cancel"

#### Scenario: an expense that exists

- **WHEN** Coffee run's Edit Expense URL is opened, and Edit Expense has not finished reading the expense
- **THEN** "Expense not found." is not shown; after it has finished reading, the title field is "Coffee run"

### Requirement: LEDGER-86.3 (e2e) After choosing the payers, the people sharing can be chosen right away

WHEN, on New Expense or Edit Expense already scrolled to where Paid by and Split between are visible, the user opens Who Paid? and closes the list after changing the payers, or closes the list without changing them, and there is only one payer, the mobile app SHALL return to the form with Paid by and Split between still visible, so that the user can tap Split between without scrolling again or pulling the sheet higher, and keep the other draft input and the people sharing already selected.

#### Scenario: the payer chosen

- **WHEN** on Brisbane's New Expense, the title Dinner, the amount 12 and a note have been typed, it is scrolled to the section for choosing people, and in Who Paid? Taylor (You) is removed and Casey selected, and then the list is closed
- **THEN** after it closes, Paid by, Casey and Split between are visible; one tap on Split between opens Split Between, and the title, the amount and the note are still there

#### Scenario: closing the list

- **WHEN** on Edit Expense, the payer is Casey and the people sharing are Taylor and Casey; after it is scrolled to the section for choosing people, Who Paid? is opened and the list closed
- **THEN** Split Between can be opened without scrolling again, Taylor and Casey are still marked as selected, and the payer is still Casey

### Requirement: LEDGER-87.7 (manual) Keeps the expense form's position and height after a list or New Category closes

WHERE iOS, WHEN the category list, Select Group, Who Paid?, Split Between, the Split list, the Left Over list, Shared Between, Who Shares It? or New Category opened from New Expense or Edit Expense closes, or the user taps "Add Item" or "Remove item", the mobile app SHALL keep the expense form's expanded height and scroll position as they were, except that, when the content grows longer or shorter (the payers' amount fields, the percentage fields, the share amount fields, the items and "Add Item", the Left over row and the "Between" or the Left over percentage fields below it, or the RESULT section, appearing or disappearing counts too, LEDGER-249.1, 283.2, 291.1 to 295.1, 300.1 to 303.1, 286.3) or the keyboard changes the available space, it makes only the adjustment needed to keep a valid position, and it must not let Paid by, when it was visible, move out of reach because of the return; the same holds for Split between when it was visible, except only when the payers' amount fields appear or disappear: it is below these fields and moves down or up with their height, and when it moves down it may move out of the visible area. The choices for which LEDGER-400.2 moves the form down are an exception, and follow that requirement.

#### Scenario: changing the payer after expanding and scrolling

- **WHEN** with the keyboard dismissed, New Expense is expanded and scrolled to Paid by and Split between, the positions of the sheet's top edge and the two rows are noted, Who Paid? is opened, Taylor (You) is removed and Casey selected, and the list is closed
- **THEN** after going back, the positions of the sheet's top edge and the two rows stay as they were, without first going back to the initial height or scrolling to the top and jumping back; the same holds for Edit Expense

#### Scenario: other screens opened from the form

- **WHEN** the positions are noted the same way, and the category list, Select Group and Split Between are opened and closed in order, or New Category is opened from + Add New Category and Cancel is tapped
- **THEN** each return keeps the form's position and height; selections and unsaved fields are kept by their own rules

#### Scenario: the keyboard open

- **WHEN** while the note field is being typed in with the keyboard open, the form is scrolled to where the people are chosen, Who Paid? is opened, Taylor (You) is removed and Casey selected, and the list is closed
- **THEN** going back does not jump to the top of the form, and Paid by and Split between can each be used directly

#### Scenario: one more payer

- **WHEN** with the keyboard dismissed, New Expense, with a group selected and Taylor (You) the only payer, is expanded and scrolled to Paid by and Split between, with Paid by in the upper half of the visible area and room below it for two payers' amount fields, the positions of the sheet's top edge and Paid by are noted, Who Paid? is opened and Casey selected, and the list is closed
- **THEN** the positions of the sheet's top edge and Paid by stay as they were, Paid by now has two payers' amount fields below it, each of them visible, and Split between moves down; the form does not jump to the top (the added part is already visible in full, LEDGER-400.2)

#### Scenario: the payer field being typed in is removed

- **WHEN** the payers are Taylor and Casey, "Casey paid" is being typed in with the keyboard open, Who Paid? is opened and Casey removed, and the list is closed
- **THEN** the keyboard is dismissed, no field is being typed in, the form does not jump to the top, and Paid by can be used directly

#### Scenario: switching back to Equally

- **WHEN** with the keyboard dismissed and the split By percentage, New Expense is expanded and scrolled to Split between and Split, the positions of the sheet's top edge and the two rows are noted, and Equally is selected in the Split list
- **THEN** the positions of the sheet's top edge, Split between and Split stay as they were, and the percentage fields below Split are gone; the form does not jump to the top

#### Scenario: closing the Split list without changing the split

- **WHEN** the positions are noted the same way, the Split list is opened, and Equally, which is already selected, is selected, or the list is closed by tapping outside the menu
- **THEN** the positions of the sheet's top edge, Split between and Split stay as they were

#### Scenario: Shared Between

- **WHEN** with the keyboard dismissed, the amount "100.01", the split By amount and the Left over split Shared equally, the form is scrolled to the Left over row and "Between", the positions of the sheet's top edge and the two rows are noted, and one person is removed in Shared Between and the list closed
- **THEN** the positions of the sheet's top edge, the Left over row and "Between" stay as they were; the form does not jump to the top

#### Scenario: adding items, then removing one

- **WHEN** with the keyboard dismissed, the amount "100.01" and the split By item, the form is scrolled to Split, and the positions of the sheet's top edge and Split are noted; "Add Item" is tapped; the keyboard is dismissed, "Add Item" is tapped again and the keyboard dismissed, one person is removed in the first item's Who Shares It? and the list closed, and then "Remove item 2" is tapped
- **THEN** after Who Shares It? closes and after the item is removed, the positions of the sheet's top edge and Split each stay as they were, the items below Split are added one at a time and then go down by one, and "Add Item" and the Left over row move down or up with them; after "Add Item" is tapped, the new name field is being typed in and is visible above the keyboard, and the form scrolls only as far as needed to make it visible; the form never jumps to the top

#### Scenario: the item being typed in is removed

- **WHEN** "Item 2 name" is being typed in with the keyboard open, and "Remove item 2" is tapped
- **THEN** the keyboard is dismissed, no field is being typed in, and the form does not jump to the top

### Requirement: LEDGER-400.2 (manual) After a group is selected, payers are added or the split changes, the form moves down and reveals the rows and fields added below

WHEN the user makes a choice in a list of New Expense or Edit Expense that adds rows or fields to the form below that list's row, the mobile app SHALL, after the list closes, move the form down, bringing the added part into the visible area. These choices, each one's row and the added part are: selecting a group in Select Group while the form has no group yet, where the row is "Group" and the added part is the three rows below it, "Paid by", "Split between" and "Split" (LEDGER-47.5); Who Paid? closing with more payers' amount fields (LEDGER-249.1) than when it opened, that is, the payers going from one or fewer to two or more, or there being two or more to begin with and more at closing than at opening, where the row is "Paid by" and the added part is every field and sentence below it and above "Split between"; changing the split to By percentage, By amount or By item in the Split list, where the row is "Split" and the added part is every field, button and sentence below it and above the RESULT section (LEDGER-286.3), that is, the percentage fields (LEDGER-283.2), or the share amount fields (LEDGER-291.1), or the items and "Add Item" (LEDGER-300.1), and, for By amount and By item, the Left over row and the "Between" or the Left over percentage fields below it (LEDGER-293.2 to LEDGER-296.2); changing to a split other than In proportion in the Left Over list, where the row is the Left over row and the added part is the "Between" or the Left over percentage fields below it. On iOS, when the sheet is not yet at the full available height, it first grows with the content as SHELL-66.2 says; when it still cannot hold the content once at the full available height, or on Android, the form scrolls up. When the form scrolls up, it scrolls until the bottom of the added part is exactly at the bottom of the visible area, and no further; but the row always stays in the visible area: the form scrolls at most until the row is below the header, at the top of the visible area, and when the added part is taller than that, the user scrolls to the part below that does not fit. When the added part is already visible in full, the form does not move. When the user drags the form after the list closes and before the form starts moving, the form does not move by itself this time: it follows the finger and stops where the user dragged it, and the user scrolls to the part of the added part that is still not visible. The visible area does not include the keyboard: when the keyboard is open, it is the part above the keyboard. On iOS, when the field being typed in is still on the form after the list closes, the cursor and the keyboard stay (LEDGER-100.3), and the form moves down all the same, even when that field scrolls out of the visible area because of it; when the field being typed in is no longer on the form when the list closes (that payer was removed in Who Paid?, or the split changed), the keyboard is dismissed (LEDGER-100.3, LEDGER-297.1), and the form moves by the visible area after the keyboard is dismissed; on Android, when the keyboard is not open after the list closes, the form moves by the visible area without the keyboard. Selecting the group already selected in Select Group or changing to another group (the three rows are already on the form, and changing the group only leaves fewer fields below them, LEDGER-50.5), Who Paid? closing with no more payers' amount fields than when it opened (a payer removed, one selected and then removed, or the payers going from none to one), changing to Equally in the Split list, changing to In proportion in the Left Over list (no field is added below the Left over row), selecting the split already selected in the Split list or the Left Over list, closing a list without selecting, and Split Between, Shared Between, Who Shares It?, "Add Item" and "Remove item" all follow LEDGER-87.7, not this requirement; turning on "Split with others" adds only the "Group" row, and does not follow this requirement either; on Android, selecting a group in the Select Group that opens with the switch (LEDGER-46.2) is the first choice above, and follows this requirement. This requirement is about where the visible area is on the actual screen, so it is checked by hand.

#### Scenario: By percentage selected

- **WHEN** on iPhone 17, the text is made larger in "Settings" so that the sheet of New Expense with a group selected is at the full available height (at the default text size the sheet holds the content and cannot be dragged to the full available height), with the keyboard dismissed, Brisbane is selected on New Expense, the people sharing are Taylor, Casey and Blake, the form is scrolled until the "Split" row is the last visible row, and By percentage is selected in the Split list
- **THEN** the form scrolls up, and "Blake percentage" is visible in full and is the lowest field in the visible area; the "Split" row is still visible; the form does not jump to the top

#### Scenario: already visible

- **WHEN** on iPhone 17, with the text made larger in "Settings" so that the sheet of New Expense with a group selected is at the full available height, with the keyboard dismissed, Brisbane selected on New Expense and the people sharing Taylor, Casey and Blake, with the "Split" row in the upper half of the visible area and room below it for three percentage fields, By percentage is selected in the Split list
- **THEN** the form does not move, and the three percentage fields are all visible

#### Scenario: the user drags before the form moves

- **WHEN** on iPhone 17, with the text made larger in "Settings" so that the sheet of New Expense with a group selected is at the full available height, with the keyboard dismissed, Brisbane selected on New Expense and the people sharing Taylor, Casey and Blake, the form is scrolled until the "Split" row is the last visible row, By percentage is selected in the Split list, and as soon as the list closes, before the form scrolls up, the form is dragged down a little with a finger and released
- **THEN** the form only moves with the finger, and after the release it stays there, without scrolling up by itself; when "Blake percentage" is not visible yet, scrolling up shows it

#### Scenario: the sheet can still grow

- **WHEN** on iPhone 17, at the default text size, New Expense is opened and Brisbane selected, the people sharing are Taylor, Casey and Blake, the sheet is shorter than the full available height, and By percentage is selected in the Split list
- **THEN** the sheet grows, as when a group is selected, and the three percentage fields are all visible; when the sheet still cannot hold them once at the full available height, the form then scrolls up until "Blake percentage" is visible

#### Scenario: By amount selected

- **WHEN** on iPhone 17, with the text made larger in "Settings" so that the sheet of New Expense with a group selected is at the full available height, with the keyboard dismissed, Brisbane selected on New Expense and the people sharing Taylor, Casey and Blake, and with the amount "100.01" and the "Split" row the last visible row, By amount is selected in the Split list
- **THEN** the form scrolls up, and the three share amount fields, the Left over row and "Between" are all visible, with "Between" at the bottom

#### Scenario: By item selected

- **WHEN** on iPhone 17, with the text made larger in "Settings" so that the sheet of New Expense with a group selected is at the full available height, with the keyboard dismissed, Brisbane selected on New Expense and the people sharing Taylor, Casey and Blake, and with the amount "100.01" and the "Split" row the last visible row, By item is selected in the Split list
- **THEN** the form scrolls up, and "Add Item", the Left over row and "Between" are all visible, with "Between" at the bottom

#### Scenario: the added part taller than the visible area

- **WHEN** with the text at the system's largest accessibility text size, Brisbane selected on New Expense, the people sharing Taylor, Casey and Blake, and the "Split" row the last visible row, By amount is selected in the Split list
- **THEN** the form scrolls up until the "Split" row is below the header, as the first visible row, with the share amount fields below it; when the Left over row cannot be seen, scrolling up shows it

#### Scenario: changing the Left over split

- **WHEN** on iPhone 17, with the text made larger in "Settings" so that the sheet of New Expense with a group selected is at the full available height, with the keyboard dismissed, Brisbane selected on New Expense and the people sharing Taylor, Casey and Blake, and with the amount "100.01", the split By amount and the Left over row the last visible row, By percentage is selected in the Left Over list
- **THEN** the form scrolls up, and the three Left over percentage fields are all visible, with "Blake percentage of left over" at the bottom; the Left over row is still visible

#### Scenario: the keyboard open

- **WHEN** on iPhone 17, with the text made larger in "Settings" so that the sheet of New Expense with a group selected is at the full available height, Brisbane is selected on New Expense, and the people sharing are Taylor, Casey and Blake; while the note field is being typed in with the keyboard open, the form is scrolled until the "Split" row is above the keyboard, as the last visible row, and By percentage is selected in the Split list
- **THEN** the cursor is still in the note field and the keyboard is open; the form scrolls up, the three percentage fields are all visible above the keyboard, and the "Split" row is still visible

#### Scenario: the field being typed in no longer on the form

- **WHEN** on iPhone 17, with the text made larger in "Settings" so that the sheet of New Expense with a group selected is at the full available height, Brisbane is selected on New Expense, and the people sharing are Taylor, Casey and Blake; with the split By amount and "Casey amount" being typed in with the keyboard open, By percentage is selected in the Split list
- **THEN** the keyboard is dismissed, no field is being typed in, the three percentage fields are all visible, and the "Split" row is still visible

#### Scenario: Android

- **WHEN** on a 360×640 dp Android phone, Brisbane is selected on New Expense, the form is scrolled until the "Split" row is the last visible row, and By percentage is selected in the Split list; then By amount is selected
- **THEN** each time, after the sheet closes, the form scrolls up, the added fields are all visible, the lowest exactly at the bottom of the screen, and the "Split" row is still visible

#### Scenario: a group selected, the sheet can still grow

- **WHEN** on iPhone 17 at the default text size, New Expense is opened, "Split with others" is turned on, and Brisbane is selected in Select Group
- **THEN** the sheet grows, and "Paid by", "Split between" and "Split" are all visible; the form does not scroll up

#### Scenario: a group selected, the sheet at the full available height

- **WHEN** on iPhone 17, with the text at the system's largest accessibility text size and the keyboard dismissed, New Expense's "Split with others" is on with no group selected yet, the sheet is at the full available height, the form is scrolled until "Group, not selected" is the last visible row, it is tapped, and Brisbane is selected in Select Group
- **THEN** the form scrolls up, "Split" is the lowest row in the visible area, and "Group, Brisbane" is still visible; when the three rows together with "Group" do not fit, the form scrolls until "Group" is below the header, as the first visible row; the form does not jump to the top

#### Scenario: turning on the switch and selecting a group on Android

- **WHEN** on a 360×640 dp Android phone, with the keyboard dismissed, New Expense is scrolled until "Split with others" is the last visible row, it is turned on, and Brisbane is selected in the Select Group that opens with it (LEDGER-46.2)
- **THEN** after the sheet closes, the form scrolls up, "Group, Brisbane", "Paid by", "Split between" and "Split" are all visible, and "Split" is the lowest row in the visible area; the form does not jump to the top

#### Scenario: selecting a group on Android after closing the list

- **WHEN** on an Android phone, with the keyboard dismissed, New Expense's "Split with others" is on with no group selected yet (the Select Group that opened with it when it was turned on was closed without a selection), the form is scrolled until "Group, not selected" is the last visible row, it is tapped, and Brisbane is selected in Select Group
- **THEN** the form scrolls up, "Paid by", "Split between" and "Split" are all visible, and "Split" is the lowest row in the visible area; "Group, Brisbane" is still visible; the form does not jump to the top

#### Scenario: selecting one more payer

- **WHEN** on an Android phone, or on iPhone 17 with the text made larger as in "By percentage selected" and the sheet at the full available height, with the keyboard dismissed, the amount "100.01", Brisbane selected and Taylor (You) the only payer, the form is scrolled until the "Paid by" row is the last visible row, Casey is selected in Who Paid?, and the list is closed
- **THEN** the form scrolls up, "Taylor (You) paid" and "Casey paid" are each visible, and "Casey paid" is the lowest field in the visible area; the "Paid by" row is still visible; the form does not jump to the top

#### Scenario: the third payer

- **WHEN** on an Android phone, or on iPhone 17 with the text made larger as in "By percentage selected" and the sheet at the full available height, with the keyboard dismissed, the amount "100.01" and Brisbane selected, with the payers Taylor and Casey, the form is scrolled until "Casey paid" is the last visible field, Blake is selected in Who Paid?, and the list is closed
- **THEN** the form scrolls up, and "Blake paid" is visible in full and is the lowest field in the visible area; the "Paid by" row is still visible

#### Scenario: no more payer fields

- **WHEN** on the same form, with Taylor the only payer and the "Paid by" row the last visible row, Casey is selected in Who Paid? and then tapped to remove them, and the list is closed; then the payers are changed to Taylor and Casey, the form is scrolled until the "Paid by" row is the last visible row, Casey is removed in Who Paid?, and the list is closed
- **THEN** after each of the two closings of the list, the form does not scroll up

#### Scenario: selecting one more payer while a payer's amount is being typed in

- **WHEN** on iPhone 17, with the payers Taylor and Casey and "Casey paid" being typed in with the keyboard open, as the last visible field above the keyboard, Blake is selected in Who Paid?, and the list is closed
- **THEN** the cursor and the keyboard stay in "Casey paid", the form scrolls up, and "Blake paid" is visible in full above the keyboard

### Requirement: LEDGER-88.1 (e2e) Dragging diagonally right or scrolling the list closes a revealed Delete

WHILE an expense card reveals "Delete", WHEN the user drags right from this card or from the revealed "Delete" past half the revealed width, or swipes right quickly from either, or scrolls the expense list or a group's screen, the mobile app SHALL close this card and disable "Delete", without tapping "Delete", opening the details screen or going back to the screen before; when the finger starts moving with a horizontal offset greater than the vertical offset, it is a drag right, and the list does not scroll until the finger lifts; when it starts moving with a vertical offset greater than or equal to the horizontal offset, it is a scroll of the list, and once the direction is decided, it does not change until the finger lifts.

#### Scenario: dragging diagonally right and down

- **WHEN** the expense list has enough cards to scroll, one of them is swiped left to reveal "Delete", and then the user drags from this card about 120 pt right and about 80 pt down and lifts the finger
- **THEN** "Delete" closes and is disabled

#### Scenario: the list does not move with it

- **WHEN** the same card reveals "Delete" again, and the user drags from this card about 300 pt right and about 220 pt up and lifts the finger
- **THEN** "Delete" closes, the list does not scroll, and this card is still where it was

#### Scenario: a flatter drag

- **WHEN** the same card reveals "Delete" again, and the user drags from this card about 120 pt right and about 25 pt down, or about 130 pt horizontally right, and lifts the finger
- **THEN** "Delete" closes

#### Scenario: a short, slow drag

- **WHEN** the same card reveals "Delete" again, and the user drags slowly from this card about 20 pt right and lifts the finger
- **THEN** the card springs back, "Delete" is still revealed, and the list does not scroll

#### Scenario: dragging right from the revealed Delete

- **WHEN** the same card reveals "Delete", and the user drags from "Delete" about 90 pt right and lifts the finger
- **THEN** "Delete" closes, it was not tapped, and the expense has not been moved to the trash

#### Scenario: mostly dragging up or down

- **WHEN** the same card reveals "Delete", and the user drags from this card about 120 pt right and about 390 pt up and lifts the finger
- **THEN** the list scrolls, and "Delete" closes

#### Scenario: scrolling the list from this card

- **WHEN** a card reveals "Delete", and the user drags from this card about 390 pt up
- **THEN** the list scrolls, and "Delete" closes

#### Scenario: scrolling the list from another card

- **WHEN** while a card reveals "Delete", the user drags from another card about 390 pt up
- **THEN** the list scrolls, "Delete" closes, the details screen does not open, and the expense has not been moved to the trash

#### Scenario: a group's screen

- **WHEN** on an iPhone, while Dinner's card on Brisbane's screen reveals "Delete", the user drags up from this card
- **THEN** "Delete" closes, and the details screen does not open

#### Scenario: the group's screen does not go back

- **WHEN** on an iPhone, while Dinner's card on Brisbane's screen reveals "Delete", the user drags right from this card
- **THEN** "Delete" closes, and Brisbane's screen is still shown

#### Scenario: Android

- **WHEN** the drags right and up are repeated on the expense list on an Android phone
- **THEN** the results are the same, with pt counted as dp on Android

### Requirement: LEDGER-89.2 (e2e) The list does not scroll while an expense card is dragged left

WHEN the user starts a drag from an expense card that can reveal "Delete" and does not reveal it yet, and the finger starts moving with a horizontal offset greater than the vertical offset, the mobile app SHALL allow vertical drift of the finger, not scroll the list until the finger lifts, reveal "Delete" by LEDGER-70.2 when dragged left, and trigger it by SHELL-69.1 when dragged past the position there; when the finger starts moving with a vertical offset greater than or equal to the horizontal offset, it is a scroll of the list, which does not reveal "Delete", and once the direction is decided, it does not change until the finger lifts; on iOS 26 or later, a drag right on a group's screen is decided by GROUPS-80.1.

#### Scenario: dragging diagonally left

- **WHEN** the expense list has enough cards to scroll, and the user drags from one card about 200 pt left and about 150 pt up and lifts the finger
- **THEN** this card reveals "Delete", the list does not scroll, and this card is still where it was

#### Scenario: mostly dragging up or down

- **WHEN** the user drags from one card about 120 pt left and about 390 pt up and lifts the finger
- **THEN** the list scrolls, and "Delete" is not revealed

#### Scenario: Android

- **WHEN** the drags above are repeated on an Android phone, not going left past the position of SHELL-69.1
- **THEN** the results are the same, with pt counted as dp on Android

### Requirement: LEDGER-100.3 (e2e) On iOS, the form's lists are system menus

WHERE iOS, the mobile app SHALL make the category list, Select Group, Who Paid?, Split Between and the Split list system menus that pop up from their row on the form, the row's accessibility label being "<label>, <value>", and tapping a disabled row opens no menu. The single-choice lists (the category list, Select Group and the Split list) close when an option is tapped, and Who Paid? and Split Between do not close when an option is tapped; tapping outside the menu in the sheet only closes the list, and that tap triggers nothing else on the form; when a list is opened while a field is being typed in, the cursor is still in that field after the list closes; when that field is a payer's amount field (LEDGER-249.1) or a percentage field (LEDGER-283.2) and is no longer on the form when the list closes, no field is being typed in after it closes (for the manual check, see LEDGER-87.7). When there are no groups, Select Group has only a disabled "No Groups".

#### Scenario: the category

- **WHEN** on iOS, after the first launch, "Category, Food & Dining" is tapped on New Expense, and then "Shopping"
- **THEN** the menu lists each unarchived category, Food & Dining, Transportation, Shopping, Entertainment, Bills & Utilities, Health, Travel, Other and Uncategorized, and "+ Add New Category", closes once one is chosen, and the row is "Category, Shopping"

#### Scenario: a multiple-choice list does not close

- **WHEN** on iOS, after Brisbane is selected, "Split between, Everyone" is tapped, and then "Casey" and "Blake", in that order
- **THEN** the menu is still open after each of the two taps; after the menu is closed, the row is "Split between, 1 person"

#### Scenario: the split is a single choice

- **WHEN** on iOS, the name is "Taylor", and after Brisbane is selected, "Split, Equally" is tapped, and then "By percentage"
- **THEN** the menu lists "Equally", "By percentage" and "By amount", closes once one is chosen, and the row is "Split, By percentage", with "Taylor (You) percentage" below it

#### Scenario: the payers are multiple-choice too

- **WHEN** on iOS, the name is "Taylor", and after Brisbane is selected, "Paid by, Taylor (You)" is tapped, "Casey" is tapped, and "Casey" is tapped again
- **THEN** the menu is still open after each of the two taps: after the first, Taylor (You) and Casey are marked as selected, and after the second, only Taylor (You) is; after the menu is closed, the row is "Paid by, Taylor (You)"

#### Scenario: tapping outside the menu

- **WHEN** on iOS, after Brisbane is selected and the category Shopping is chosen, the category list is opened, and the part of the "Group, Brisbane" row that the menu does not cover is tapped
- **THEN** only the menu closes, Select Group does not open, and the category and the group are unchanged, the rows still "Category, Shopping" and "Group, Brisbane"; tapping the same place again opens Select Group

#### Scenario: opening while typing

- **WHEN** on iOS, while the title is being typed and is "Dinner", "Category, Food & Dining" is tapped, then outside the menu in the sheet, and then " out" is typed
- **THEN** the cursor is still in the title field, and what is typed next follows what is already there: the title is "Dinner out"

#### Scenario: no groups yet

- **WHEN** on iOS, while there are no groups yet, "Split with others" is turned on, and "Group, not selected" is tapped
- **THEN** the menu has only a disabled "No Groups"

#### Scenario: a disabled row

- **WHEN** on iOS, Edit Expense of Brisbane's expense Dinner is opened
- **THEN** "Group, Brisbane" is disabled

### Requirement: LEDGER-297.1 (e2e) On iOS, the Left Over list and Shared Between are system menus too

WHERE iOS, the mobile app SHALL make the Left Over list (LEDGER-293.2) and Shared Between (LEDGER-294.1), like the form's other lists (LEDGER-100.3), system menus that pop up from their row on the form, the row's accessibility label being "<label>, <value>", where the labels are "Left over <Left over amount>" and "Between", and tapping a disabled row (LEDGER-59.5, LEDGER-60.6) opens no menu. The Left Over list is single-choice and closes when an option is tapped; Shared Between does not close when an option is tapped; tapping outside the menu in the sheet only closes the list. When one of these two lists is opened while a field is being typed in, the cursor is still in that field after the list closes; when that field is a Left over percentage field (LEDGER-295.1) and is no longer on the form when the list closes, no field is being typed in after it closes. When a share amount field (LEDGER-291.1) or a Left over percentage field being typed in is no longer on the form because that person sharing was removed in Split Between or the split was changed in the Split list, no field is being typed in after the list closes either (for the manual check, see LEDGER-87.7).

#### Scenario: the Left Over list is single-choice

- **WHEN** on iOS, the amount is "100.01", and after Brisbane is selected, the split is set to By amount, "Left over $100.01, Shared equally" is tapped, and then "In proportion"
- **THEN** the menu lists "Shared equally", "By percentage" and "In proportion", closes once one is chosen, and the row is "Left over $100.01, In proportion"

#### Scenario: Shared Between is multiple-choice

- **WHEN** on iOS, Brisbane has Taylor and Casey, the amount is "100.01", and after Brisbane is selected, the split is set to By amount; while the Left over split is Shared equally, "Between, Everyone" is tapped, and then "Casey"
- **THEN** the menu is still open after the tap, and Casey is no longer marked as selected; after it is closed by tapping outside the menu, the row is "Between, 1 person"

#### Scenario: opening while typing

- **WHEN** on iOS, the name is "Taylor", the amount is "100.01", and after Brisbane is selected, the split is set to By amount; while "2" is being typed in "Taylor (You) amount", the "Left over" row is tapped, then outside the menu in the sheet, and then "0" is typed
- **THEN** the cursor is still in "Taylor (You) amount", which is "20"

### Requirement: LEDGER-304.1 (e2e) On iOS, Who Shares It? is a system menu too

WHERE iOS, the mobile app SHALL make each item's Who Shares It? (LEDGER-301.1), like the form's other lists (LEDGER-100.3), a system menu that pops up from that item's "For" row on the form, the row's accessibility label being "For, <value>", and tapping a disabled row (LEDGER-59.5, LEDGER-60.6) opens no menu; it does not close when an option is tapped, and tapping outside the menu in the sheet only closes the list. When it is opened while a field is being typed in, the cursor is still in that field after it closes. The accessibility labels of the item's fields, of "Remove item <number>" and of "Add Item" are as LEDGER-300.1 gives them; after the item being typed in is removed with "Remove item", no field is being typed in (for the manual check, see LEDGER-87.7).

#### Scenario: Who Shares It? is multiple-choice

- **WHEN** on iOS, the name is "Taylor", Brisbane has Taylor and Casey, the amount is "100.01", and after Brisbane is selected, the split is set to By item, "Add Item" is tapped, "For, Everyone" is tapped, and then "Casey"
- **THEN** the menu lists "Taylor (You)" and "Casey", each marked as selected; after the tap the menu is still open, and Casey is no longer marked as selected; after it is closed by tapping outside the menu, the row is "For, Taylor (You)"

#### Scenario: opening while typing

- **WHEN** on iOS, the amount is "100.01", and after Brisbane is selected, the split is set to By item and "Add Item" is tapped; while "2" is being typed in "Item 1 amount", the "For" row is tapped, then outside the menu in the sheet, and then "0" is typed
- **THEN** the cursor is still in "Item 1 amount", which is "20": there is "Left over $80.01, Shared equally"

#### Scenario: adding and removing an item

- **WHEN** on iOS, the amount is "100.01", and after Brisbane is selected, the split is set to By item and "Add Item" is tapped; while "Item 1 amount" is "20", "Add Item" is tapped, and then "Remove item 2"
- **THEN** after "Add Item" is tapped, there are "Item 2 name" and "Item 2 amount"; after the removal there are not, and there is "Left over $80.01, Shared equally"

### Requirement: LEDGER-101.3 On Android, the form's lists are sheets

WHERE Android, the mobile app SHALL make the category list, Select Group, Who Paid?, Split Between and the Split list sheets that rise from the bottom and cover the form, titled "Category", "Select Group", "Who Paid?", "Split Between" and "Split", in that order; the category list, Select Group and the Split list have "Cancel" in the header, and Who Paid? and Split Between have "Done"; pressing the back button also closes the list, and the choices already tapped in Who Paid? and Split Between are all kept.

#### Scenario: the category list

- **WHEN** on Android, "Category, Food & Dining" is tapped on New Expense
- **THEN** the sheet's title is "Category", with "Cancel" in the header; tapping "Cancel" goes back to the form, and the row is still "Category, Food & Dining"

#### Scenario: pressing the back button

- **WHEN** on Android, while the payer is Casey, "Paid by, Casey" is tapped, and then the back button is pressed
- **THEN** the app goes back to the form, and the row is still "Paid by, Casey"

#### Scenario: payers

- **WHEN** on Android, the name is "Taylor", and after Brisbane is selected, "Paid by, Taylor (You)" is tapped, Casey is chosen, and then "Done" is tapped
- **THEN** the sheet's title is "Who Paid?", with "Done" and no "Cancel" in the header, and the sheet is still open when Casey is chosen; tapping "Done" goes back to the form, and the row is "Paid by, Taylor (You) and Casey"

#### Scenario: pressing the back button after choosing

- **WHEN** on Android, the name is "Taylor", and after Brisbane is selected, "Paid by, Taylor (You)" is tapped, Casey is chosen in Who Paid?, and then the back button is pressed
- **THEN** the app goes back to the form, and the row is "Paid by, Taylor (You) and Casey"

#### Scenario: people sharing

- **WHEN** on Android, Brisbane has Taylor, Casey and Blake, and after Brisbane is selected, "Split between, Everyone" is tapped, Casey is tapped, and then "Done"
- **THEN** the sheet's title is "Split Between", and the sheet is still open when Casey is tapped; tapping "Done" goes back to the form, and the row is "Split between, 2 people"

#### Scenario: the split

- **WHEN** on Android, after Brisbane is selected, "Split, Equally" is tapped, and then "By percentage"
- **THEN** the sheet's title is "Split", with "Cancel" and no "Done" in the header, listing "Equally", "By percentage", "By amount" and "By item", with Equally marked as selected; tapping "By percentage" goes back to the form, and the row is "Split, By percentage"

#### Scenario: closing without choosing a split

- **WHEN** on Android, while the split is By percentage, "Split, By percentage" is tapped, and then "Cancel" is tapped or the back button is pressed
- **THEN** the app goes back to the form, and the row is still "Split, By percentage"

### Requirement: LEDGER-298.1 On Android, the Left Over list and Shared Between are sheets too

WHERE Android, the mobile app SHALL make the Left Over list (LEDGER-293.2) and Shared Between (LEDGER-294.1), like the form's other lists (LEDGER-101.3), sheets that rise from the bottom and cover the form, titled "Left Over" and "Shared Between"; the Left Over list has "Cancel" in the header, and Shared Between has "Done"; pressing the back button also closes the list, and the choices already tapped in Shared Between are all kept.

#### Scenario: the Left Over list

- **WHEN** on Android, the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", and after Brisbane is selected, the split is set to By amount, "Left over $100.01, Shared equally" is tapped, and then "In proportion"
- **THEN** the sheet's title is "Left Over", with "Cancel" and no "Done" in the header, listing "Shared equally", "By percentage" and "In proportion", with Shared equally marked as selected; tapping "In proportion" goes back to the form, and the row is "Left over $100.01, In proportion"

#### Scenario: closing without choosing

- **WHEN** on Android, the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", and after Brisbane is selected, the split is set to By amount; while the Left over split is In proportion, the Left over row is tapped, and then "Cancel" is tapped or the back button is pressed
- **THEN** the app goes back to the form, and the row is still "Left over $100.01, In proportion"

#### Scenario: Shared Between

- **WHEN** on Android, Brisbane has Taylor, Casey and Blake, the form's currency is USD, the amount is "100.01", and after Brisbane is selected, the split is set to By amount; while the Left over split is Shared equally, "Between, Everyone" is tapped, Casey is tapped, and then "Done"
- **THEN** the sheet's title is "Shared Between", with "Done" and no "Cancel" in the header, and the sheet is still open when Casey is tapped; tapping "Done" goes back to the form, and the row is "Between, 2 people"

#### Scenario: pressing the back button after choosing

- **WHEN** on Android, Brisbane has Taylor, Casey and Blake, the form's currency is USD, the amount is "100.01", and after Brisbane is selected, the split is set to By amount; after Casey is tapped in Shared Between, the back button is pressed
- **THEN** the app goes back to the form, and the row is "Between, 2 people"

### Requirement: LEDGER-305.1 On Android, Who Shares It? is a sheet too

WHERE Android, the mobile app SHALL make each item's Who Shares It? (LEDGER-301.1), like the form's other lists (LEDGER-101.3), a sheet that rises from the bottom and covers the form, titled "Who Shares It?", with "Done" in the header; pressing the back button also closes the list, and the choices already tapped are all kept. The item's fields and buttons (LEDGER-300.1) have the same accessibility labels on Android.

#### Scenario: Who Shares It?

- **WHEN** on Android, the name is "Taylor", Brisbane has Taylor, Casey and Blake, the amount is "100.01", and after Brisbane is selected, the split is set to By item, "Add Item" is tapped, "For, Everyone" is tapped, Blake is tapped, and then "Done"
- **THEN** the sheet's title is "Who Shares It?", with "Done" and no "Cancel" in the header, and the sheet is still open when Blake is tapped; tapping "Done" goes back to the form, and the row is "For, Taylor (You) and Casey"

#### Scenario: pressing the back button after choosing

- **WHEN** on Android, the name is "Taylor", Brisbane has Taylor, Casey and Blake, the amount is "100.01", and after Brisbane is selected, the split is set to By item, "Add Item" is tapped, "For, Everyone" is tapped, Blake is tapped, and then the back button is pressed
- **THEN** the app goes back to the form, and the row is "For, Taylor (You) and Casey"

#### Scenario: items

- **WHEN** on Android, the phone's first preferred language and region are English (United States), the form's currency is USD, the amount is "100.01", and after Brisbane is selected, the split is set to By item, "Add Item" is tapped, "Wine" is filled in "Item 1 name" and "30" in "Item 1 amount", "Add Item" is tapped again, and then "Remove item 1" is tapped
- **THEN** after the items are added, there are, in order, "Remove item 1", "Item 1 name", "Item 1 amount", "For, Everyone" and the second item's; after the removal only one item is left, its two fields both empty, and there is "Left over $100.01, Shared equally"

### Requirement: LEDGER-102.1 Dates separate the cards

The mobile app SHALL show, on the expense list, a group's screen and Trash, above each run of consecutive cards of the same day, the date of that day (in the format of LEDGER-30.2); on a group's screen, repayment rows count in a run the same as cards (LEDGER-350.3); the date has the role heading and shows once for each run; Trash is ordered by when the expenses were moved to the trash, and the sort order of the expense list and of a group's screen can also be other than by date (LEDGER-121.1), so one day can be split into several runs.

#### Scenario: the expense list

- **WHEN** today is `2026-10-30`, and there are "Coffee run" and "Lunch" on `2026-10-30`, and "Taxi" on `2026-10-29`
- **THEN** from top to bottom come, in order, "Oct 30, 2026", the two cards of October 30, "Oct 29, 2026" and Taxi's card; the dates are headings

#### Scenario: a group's screen

- **WHEN** today is `2026-10-30`, and Brisbane has "Dinner" on `2026-10-30` and "Taxi" on `2026-10-29`
- **THEN** Brisbane's screen shows, in order, "Oct 30, 2026", Dinner's card, "Oct 29, 2026" and Taxi's card

#### Scenario: Trash

- **WHEN** A on `2026-10-30`, B on `2026-10-29` and C on `2026-10-30` are moved to the trash, in that order
- **THEN** from top to bottom, Trash is, in order, "Oct 30, 2026", C, "Oct 29, 2026", B, "Oct 30, 2026", A

#### Scenario: not sorted by date

- **WHEN** today is `2026-10-30`, there are "A" of 5.00 USD on `2026-10-30`, "B" of 20.00 USD on `2026-10-29` and "C" of 50.00 USD on `2026-10-30`, and the expense list's sort order is changed to Lowest Amount
- **THEN** from top to bottom come, in order, "Oct 30, 2026", A, "Oct 29, 2026", B, "Oct 30, 2026", C

#### Scenario: oldest first

- **WHEN** today is `2026-10-30`, "A" of 5.00 USD on `2026-10-30`, "B" of 20.00 USD on `2026-10-29` and "C" of 50.00 USD on `2026-10-30` are added, in that order, and the expense list's sort order is changed to Oldest First
- **THEN** from top to bottom come, in order, "Oct 29, 2026", B, "Oct 30, 2026", A, C

### Requirement: LEDGER-103.1 (e2e) The tap that closes the calendar triggers nothing else on the form

WHERE iOS, WHEN the user taps outside the calendar while the expense form's calendar is open, the mobile app SHALL only close the calendar, and that tap opens no list and gives no field focus. In iOS's date field, the system button that opens the calendar has the accessibility label "Date Picker", and the calendar has a button with the accessibility label "Previous Month".

#### Scenario: tapping the category

- **WHEN** on iOS, the calendar is opened, and the "Category, Food & Dining" row is tapped directly
- **THEN** only the calendar closes, and the category list does not open; tapping the same place again opens it

#### Scenario: tapping the title

- **WHEN** on iOS, the calendar is opened, and "Expense title" is tapped directly
- **THEN** only the calendar closes, and the title field does not get focus; tapping the same place again gives it focus

### Requirement: LEDGER-104.1 (manual) The look of the form's menus on iOS

WHERE iOS, the mobile app SHALL make each row that opens a list show its label, the current value and up and down arrows, the value taking only one line, its end fading out with a gradient when it does not fit (SHELL-68.1); in the category list, the dot before each option is in the category's color; the menu floats above the form, and the form does not move; when a list is opened while a field is being typed in, the keyboard stays open, and the menu is above the keyboard.

#### Scenario: rows

- **WHEN** on iOS, New Expense is opened with Brisbane selected
- **THEN** "Category", "Group", "Paid by", "Split between" and "Split" each have the label on the left and the value and the up and down arrows on the right, with a dot before the category's value; a group with a very long name takes only one line, its end fading out with a gradient

#### Scenario: the dot

- **WHEN** on iOS, "Category, Food & Dining" is tapped
- **THEN** every category in the menu has a clear dot before it, in the same color as in Manage Categories

#### Scenario: opening while typing

- **WHEN** on iOS, the software keyboard is opened to type the title, and "Category, Food & Dining" is tapped
- **THEN** the keyboard is still there, and the menu shows in full above the keyboard

### Requirement: LEDGER-105.1 (manual) On iOS at large text sizes, the form's Date row is stacked

WHERE iOS, WHILE the phone's text size is an accessibility text size, the mobile app SHALL stack the expense form's Date row: "Date" above and the date below, each aligned left, and the two both shown in full; for tapping the date and closing the calendar, see LEDGER-106.1. At text sizes smaller than these, "Date" and the date are side by side.

#### Scenario: the largest accessibility text size

- **WHEN** on iOS, the text size is set to the largest accessibility text size, and New Expense is opened
- **THEN** "Date" shows in full on one line, not broken into one character per line; the date is on the line below it, shown in full, not running off the screen

#### Scenario: the largest standard text size

- **WHEN** on iOS, the text size is set to the largest text size that is not an accessibility text size, and New Expense is opened
- **THEN** "Date" and the date are on the same line

### Requirement: LEDGER-106.1 (e2e) On iOS at large text sizes, tapping the date and closing the calendar work as usual

WHERE iOS, WHILE the phone's text size is an accessibility text size, WHEN the user taps the expense form's date, the mobile app SHALL open the calendar; when the user taps outside the calendar while it is open, it only closes the calendar, and that tap gives no field focus and opens no list (LEDGER-103.1). In iOS's date field, the system button that opens the calendar has the accessibility label "Date Picker", and the calendar has a button with the accessibility label "Previous Month".

#### Scenario: opening and closing the calendar

- **WHEN** on iOS, the text size is set to the smallest accessibility text size, New Expense is opened, "Date Picker" is tapped, and then the user taps where "Expense note" is
- **THEN** the first tap opens the calendar; the second only closes the calendar, and the note field does not get focus; tapping the same place again gives it focus

### Requirement: LEDGER-107.2 The expense list and a group's screen show one period at a time

The mobile app SHALL make the expense list and a group's screen each show only one period at a time, with the cards and the total above the list counting only the expenses whose date is in the period (LEDGER-31.5, LEDGER-64.5, GROUPS-61.7): a month is that month's first day to its last day, a year is January 1 to December 31 of that year, the last three months are the first day of the second month before this month to today, a custom range is From to To (LEDGER-112.2), and the whole period is every date; a period includes its first day and its last day. The expense list is this month when the app launches, and also when an import finishes and goes back to how the app is after loading (BACKUP-14.1); a group's screen is the whole period each time it opens. The period is not stored in the local data and is not kept after the app is relaunched. While searching, this screen's cards do not depend on the period (LEDGER-125.2); the period is still kept: when an expense is added or restored while searching, it changes by LEDGER-117.2, when the user comes back to the app, it changes by LEDGER-146.2, and after the search ends, the screen shows it.

#### Scenario: launching

- **WHEN** today is `2026-10-30`, and the app is opened
- **THEN** the expense list's period is October 2026

#### Scenario: a month's first and last days

- **WHEN** there are expenses dated `2026-08-31`, `2026-09-01`, `2026-09-30` and `2026-10-01`, and the expense list's period is September 2026
- **THEN** there are cards only for the two dated `2026-09-01` and `2026-09-30`

#### Scenario: a year's first and last days

- **WHEN** there are expenses dated `2024-12-31`, `2025-01-01`, `2025-12-31` and `2026-01-01`, and the expense list's period is 2025
- **THEN** there are cards only for the two dated `2025-01-01` and `2025-12-31`

#### Scenario: the last three months

- **WHEN** today is `2026-10-30`, there are expenses dated `2026-07-31`, `2026-08-01` and `2026-10-30`, and the expense list's period is the last three months
- **THEN** there are cards only for the two dated `2026-08-01` and `2026-10-30`

#### Scenario: the last three months across a new year

- **WHEN** today is `2026-01-15`, there are expenses dated `2025-10-31` and `2025-11-01`, and the expense list's period is the last three months
- **THEN** there is a card only for the one dated `2025-11-01`

#### Scenario: each time a group's screen opens

- **WHEN** Brisbane's screen is opened, the period is changed to this month, the user goes back to the Groups root screen, and then Brisbane's screen is opened again
- **THEN** each of the two times it opens, the period is the whole period

#### Scenario: the two screens each have their own period

- **WHEN** the expense list's period is changed to September 2026, and then Brisbane's screen is opened
- **THEN** Brisbane's screen is the whole period; back on the Expenses tab, the expense list is still September 2026

#### Scenario: relaunching

- **WHEN** today is `2026-10-30`, and the app is relaunched after the expense list's period is changed to September 2026
- **THEN** the expense list's period is October 2026

#### Scenario: after an import

- **WHEN** today is `2026-11-18`, and after the expense list's period is changed to October 2026, an export file is imported from Settings
- **THEN** when the import finishes, the expense list's period is November 2026

#### Scenario: after searching

- **WHEN** today is `2026-10-30`, there are "Lunch" on `2026-09-12` and "Lunch box" on `2026-08-03`, the expense list's period is changed to September 2026, "lunch" is searched for, and then the search ends
- **THEN** while searching, the cards of the two are both there; after it ends, the period is September 2026, and there is only Lunch's card

### Requirement: LEDGER-108.2 The period row

The mobile app SHALL show the period row above the cards on the expense list, and also on a group's screen when it has expenses that are not in the trash or has repayments (GROUPS-68.9), but on neither while searching (LEDGER-126.2): in the middle is the period name, which for a month is "<English month> <year>" (as INSIGHTS-4.1), for a year is the year, for the last three months is "<first three letters of the first month's English month> – <first three letters of this month's English month> <this year>", with a year after the first month too when that month is in last year, for a custom range is "Custom Range", and for the whole period is "All Time" on the expense list and "Group Total" on a group's screen; the name takes only one line, its end fading out with a gradient when it does not fit (SHELL-68.1), and the screen reader reads it as "Choose period. <period name>". WHILE the period is a month or a year, the mobile app SHALL put a button with the accessibility label "Previous period" to the left of the name and a button with the accessibility label "Next period" to its right, a tap changing the period to the month or year before or after, even when that month or year has no expenses; when the period is this month or this year, or a month or year later than them, "Next period" is disabled, and tapping it does nothing. When the period is the last three months, a custom range or the whole period, there SHALL be neither of these two buttons. The period row and the total above the list are in the scrolling content and scroll with the cards, not fixed on the screen.

#### Scenario: this month

- **WHEN** today is `2026-10-30`, and the app is opened
- **THEN** above the cards on the expense list, from left to right, are "Previous period", "October 2026" and "Next period"; "Next period" is disabled

#### Scenario: back, then forward

- **WHEN** today is `2026-10-30`, "Previous period" is tapped on the expense list, and then "Next period" is tapped
- **THEN** after the first tap, the period row is "September 2026", and "Next period" can be tapped; after the second tap, it is "October 2026", and "Next period" is disabled

#### Scenario: across a new year

- **WHEN** today is `2026-01-15`, and "Previous period" is tapped
- **THEN** the period row is "December 2025"

#### Scenario: a month with no expenses

- **WHEN** today is `2026-10-30`, the only expense is dated `2026-10-01`, and "Previous period" is tapped two times
- **THEN** the period row is "September 2026", then "August 2026", and "Previous period" can be tapped each time

#### Scenario: a year

- **WHEN** today is `2026-10-30`, the period is changed to this year, and then "Previous period" is tapped
- **THEN** after the change to this year, the period row is "2026", and "Next period" is disabled; after the tap, it is "2025", and "Next period" can be tapped

#### Scenario: a month later than this month

- **WHEN** today is `2026-10-30`, and the trash has an expense dated `2026-12-05`, recorded by another phone or before the phone's date was set back; it is restored, the expense list changes to December 2026 (LEDGER-117.2), and then "Previous period" is tapped three times
- **THEN** while the period row is "December 2026", "Next period" is disabled; after the taps, it is "November 2026", "October 2026" and "September 2026" in order, and only at "September 2026" can "Next period" be tapped

#### Scenario: the last three months

- **WHEN** today is `2026-10-30`, and the period is changed to the last three months; or today is `2026-01-15`, and the period is changed to the last three months
- **THEN** the period row is "Aug – Oct 2026" and "Nov 2025 – Jan 2026" respectively, with no "Previous period" or "Next period" in either

#### Scenario: a custom range and the whole period

- **WHEN** the expense list's period is changed to a custom range, and then to the whole period
- **THEN** the period row is "Custom Range" and "All Time" respectively, with no "Previous period" or "Next period" in either

#### Scenario: a group's screen

- **WHEN** Brisbane's screen, which has expenses, is opened
- **THEN** the period row is "Group Total", with no "Previous period" or "Next period"

#### Scenario: while searching

- **WHEN** today is `2026-10-30`, there is "Coffee run" today, "coffee" is searched for on the expense list, and then the search ends
- **THEN** while searching, there is no period row, and no "Previous period" or "Next period" either; after it ends, the period row is "October 2026"

### Requirement: LEDGER-109.2 Choosing the period in Filters' Date

The mobile app SHALL put the filter action with the accessibility label "Filters" (SHELL-72.2) in the header of the expense list and of a group's screen, its accessibility label being "Filters, on" when this screen has a filter (LEDGER-132.1), and not put it there when the group is not found or the screen cannot read the local data (SHELL-60.1); a tap opens Filters, which rises from the bottom of the screen and covers this screen, with the title "Filters" and only the confirm action "Done" in the header (SHELL-47.2, SHELL-48.3), and tapping Done, swiping Filters down or pressing Android's back button closes it. Filters has a row with the accessibility label "Date, <value>": when this screen has no saved filters, it is the top row, and when it has some, the SAVED FILTERS section is at the top (LEDGER-144.1), with Date below that section; below Date are each condition's row (LEDGER-131.1), "Save Current Filter…" and "Clear Filters" (LEDGER-143.3, LEDGER-139.1). Date's value is this screen's current period: this month is "This Month", last month is "Last Month", the last three months are "Last 3 Months", this year is "This Year", the whole period is "All Time", a custom range is "Custom Range", and any other month or year is the period name (LEDGER-108.2); tapping this row opens a list titled "Date", listing these six options in order and marking only the one for the current period, and none when the current period is another month or year; choosing an option closes the list and at once changes this screen's period to it, with Filters still open. When the period is a custom range, below Date there are also two rows of date fields with the accessibility labels "From" and "To", the same dates as those below the period row (LEDGER-112.2). Date's list is like the expense form's lists: on iOS a system menu that pops up from that row, and on Android a sheet (LEDGER-100.3, LEDGER-101.3).

#### Scenario: opening

- **WHEN** today is `2026-10-30`, and "Filters" is tapped on the expense list
- **THEN** Filters rises from the bottom and covers the expense list, with the title "Filters" and only "Done" in the header; its first row is "Date, This Month"

#### Scenario: the six options

- **WHEN** "Date, This Month" is tapped
- **THEN** the list is, in order, "This Month", "Last Month", "Last 3 Months", "This Year", "All Time" and "Custom Range", and only This Month is marked as selected

#### Scenario: choosing last month

- **WHEN** today is `2026-10-30`, there are "Coffee run" on `2026-10-01` and "Lunch" on `2026-09-30`, and in the Date list of the expense list's Filters, "Last Month" is chosen, and then "Done" is tapped
- **THEN** after it is chosen, Filters is still open, and that row is "Date, Last Month"; after Done is tapped, the expense list's period row is "September 2026", and the cards are those of the expenses dated in September, only Lunch's

#### Scenario: another month

- **WHEN** today is `2026-10-30`, "Previous period" is tapped two times on the expense list, then "Filters" is tapped, and the "Date" row is tapped
- **THEN** that row is "Date, August 2026", and no option in the list is marked as selected

#### Scenario: a custom range

- **WHEN** "Custom Range" is chosen in Filters' Date
- **THEN** below "Date, Custom Range" are "From" and "To"; after From is chosen as `2026-09-10` and To as `2026-10-20` here and "Done" is tapped, From and To below the period row are also "Sep 10, 2026" and "Oct 20, 2026"

#### Scenario: swiping down or pressing the back button

- **WHEN** today is `2026-10-30`, and after "This Year" is chosen in the Date list of the expense list's Filters, Filters is swiped down on iOS, or the back button is pressed on Android
- **THEN** Filters closes, going back to the screen it covered, and the period is the one chosen in Filters: the period row is "2026"

#### Scenario: a group's screen

- **WHEN** today is `2026-10-30`, the expense list's period is changed to last month, "Filters" is tapped on Brisbane's screen, which has expenses, "This Month" is chosen in Date, and then "Done" is tapped
- **THEN** when Filters opens, that row is "Date, All Time"; after Done is tapped, the period row of Brisbane's screen is "October 2026", and the expense list's period is unchanged, still "September 2026"

#### Scenario: an archived group and a group not found

- **WHEN** the screen of the archived Brisbane is opened from Archived Groups; or the app is opened with `/groups/00000000-0000-4000-8000-000000000000`
- **THEN** the archived Brisbane's header has "Filters"; the header of the group not found does not

#### Scenario: with a filter

- **WHEN** "Paid by Me" is turned on in Filters, "Done" is tapped, and then "Filters, on" in the header is tapped
- **THEN** Filters opens, with "Paid by Me" on

### Requirement: LEDGER-110.1 (e2e) On iOS, the period name is a system menu

WHERE iOS, the mobile app SHALL make the period name on the period row a system menu, with a down arrow after the name: a tap pops up the menu from the name, listing LEDGER-109.2's six options in order and marking the current period as LEDGER-109.2 does, none when the current period is another month or year; choosing an option closes the menu and changes this screen's period to it, the same setting as choosing in Filters' Date. After the period has been changed with the arrows or by swiping, the menu is still where the name shows: tapping the name opens the menu as before, and the screen reader finds it there too.

#### Scenario: choosing last month

- **WHEN** on iOS there are expenses dated today and on day 15 of last month, the period name is tapped on the expense list, and "Last Month" is chosen
- **THEN** the menu lists, in order, "This Month", "Last Month", "Last 3 Months", "This Year", "All Time" and "Custom Range"; after it is chosen, the period name is last month, and the only card is the one of last month; when Filters is opened, it is "Date, Last Month"

#### Scenario: the whole period

- **WHEN** on iOS there are expenses dated today and on day 15 of last month; on the expense list the period name is tapped, and "All Time" is chosen
- **THEN** the period name is "All Time", the cards of the two expenses are both there, and above the list is "2 items"

#### Scenario: a custom range

- **WHEN** next, the period name is tapped, and "Custom Range" is chosen
- **THEN** the period name is "Custom Range", and the two dates From and To appear below it

#### Scenario: after the period has changed

- **WHEN** on iOS, while the period is this month, "Previous period" is tapped, and after last month slides in, the period name is tapped and "This Month" is chosen
- **THEN** the menu pops up from where the name is; after it is chosen, the period name is this month

### Requirement: LEDGER-111.2 (e2e android) On Android, the period name is a Material menu

WHERE Android, the mobile app SHALL make the period name on the period row a Material 3 dropdown menu, with a down arrow after the name: a tap pops up the menu below the name, without opening Filters; the menu lists LEDGER-109.2's six options in order and marks the current period as LEDGER-109.2 does, that option having a checkmark and a background different from the other options', and the screen reader reading it as checked, as in Settings' menus; none is marked when the current period is another month or year. Choosing an option closes the menu and changes this screen's period to it, the same setting as choosing in Filters' Date. Tapping outside the menu or pressing the back button closes the menu, with the period unchanged, and that tap or press triggers nothing underneath. After the period has been changed with the arrows or by swiping, tapping the name opens the menu as before.

#### Scenario: choosing last month

- **WHEN** on Android there are expenses dated today and on day 15 of last month, the period name is tapped on the expense list, and "Last Month" is chosen
- **THEN** the menu pops up below the name, listing, in order, "This Month", "Last Month", "Last 3 Months", "This Year", "All Time" and "Custom Range", with only This Month marked as checked, and Filters is not opened; after it is chosen, the menu closes, the period name is last month, and the only card is the one of last month; when Filters is opened, it is "Date, Last Month"

#### Scenario: pressing the back button

- **WHEN** on Android, while the period is this month, the period name is tapped on the expense list, and the back button is pressed while the menu is open
- **THEN** the menu closes, the period is still this month, and the screen is still the expense list

#### Scenario: after the period has changed

- **WHEN** on Android, while the period is this month, "Previous period" is tapped, and after last month slides in, the period name is tapped and "This Month" is chosen
- **THEN** the menu pops up below the name; after it is chosen, the period name is this month

### Requirement: LEDGER-112.2 A custom range's start and end dates

WHILE the period of the expense list or of a group's screen is a custom range, and that screen shows the period row (LEDGER-108.2), the mobile app SHALL show a row below the period row and above the total above the list: two date fields with the accessibility labels "From" and "To", with "–" between them, showing dates in the phone region's date format (LEDGER-30.2), on each of which today is the latest date that can be chosen; once a date is chosen, the cards and the total show the new range at once. The first time this screen changes to a custom range, From is the first day of this month and To is today; when it changes to a custom range again later, they are this screen's last From and To. From and To, like the period, are not stored in the local data (LEDGER-107.2): after the app is relaunched, or after a group's screen is opened again, changing to a custom range again gives the first day of this month to today once more. When From is later than To, the range is from the day of To to the day of From. When the period is not a custom range, or when that screen does not show the period row, there SHALL be no such row; while searching, the period row is not shown (LEDGER-126.2), so there is no such row either, and after the search ends, From and To are the same as before the search.

#### Scenario: the first time

- **WHEN** today is `2026-10-30`, there are "Coffee run" on `2026-10-01` and "Lunch" on `2026-09-30`, and the expense list's period is changed to a custom range
- **THEN** below the period row are From "Oct 1, 2026", "–" and To "Oct 30, 2026", and below them is the total; the cards are those of the expenses dated October 1 to 30, only Coffee run's

#### Scenario: the end days included

- **WHEN** there are expenses dated `2026-09-09`, `2026-09-10`, `2026-09-20` and `2026-09-21`, of 1.00, 2.00, 4.00 and 8.00 USD in that order, and From is chosen as `2026-09-10` and To as `2026-09-20`
- **THEN** there are cards only for the two dated `2026-09-10` and `2026-09-20`, and the total is the sum of these two, "$6.00"

#### Scenario: no day after today

- **WHEN** today is `2026-10-30`, and the date picker of From or To is opened
- **THEN** `2026-10-30` is the latest date that can be chosen

#### Scenario: From later than To

- **WHEN** there are expenses dated `2026-10-04`, `2026-10-05`, `2026-10-20` and `2026-10-21`, and From is chosen as `2026-10-20` and To as `2026-10-05`
- **THEN** there are cards only for the two dated `2026-10-05` and `2026-10-20`

#### Scenario: changing away and back

- **WHEN** while From is `2026-09-10` and To is `2026-09-20`, the period is changed to this year, and then to a custom range
- **THEN** after the change to this year, there is no row of From and To; after the change back to a custom range, From and To are still "Sep 10, 2026" and "Sep 20, 2026"

#### Scenario: a group's screen

- **WHEN** the period of Brisbane's screen, which has expenses, is changed to a custom range
- **THEN** below the period row "Custom Range" are From and To, and below them are the total and your net

#### Scenario: a group's screen opened again

- **WHEN** today is `2026-10-30`, the period on Brisbane's screen, which has expenses, is changed to a custom range and From is chosen as `2026-09-10`, the user goes back to the Groups root screen, then Brisbane's screen is opened again, and the period is changed to a custom range
- **THEN** From is "Oct 1, 2026", and To is "Oct 30, 2026"

#### Scenario: relaunching

- **WHEN** today is `2026-10-30`, the period on the expense list is changed to a custom range and From is chosen as `2026-09-10`, then the app is relaunched, and the period is changed to a custom range again
- **THEN** From is "Oct 1, 2026", and To is "Oct 30, 2026"

#### Scenario: a group with no expenses

- **WHEN** "Filters" is tapped on Brisbane's screen, which has no expenses yet, "Custom Range" is chosen in Date, and then "Done" is tapped
- **THEN** in Filters, below Date are From and To (LEDGER-109.2); after Done is tapped, Brisbane's screen has no period row, and no row of From and To either

#### Scenario: while searching

- **WHEN** while From is `2026-09-10` and To is `2026-09-20`, "coffee" is searched for, and then the search ends
- **THEN** while searching, there is no row of From and To; after it ends, From and To are still "Sep 10, 2026" and "Sep 20, 2026"

### Requirement: LEDGER-113.1 (manual) The custom range's row appears and disappears with an animation

WHERE an iPhone or an Android phone, WHEN the period changes to a custom range, or from a custom range to another period, the mobile app SHALL make the row of From and To fade in or out, and the total and cards below it move smoothly down or up to their new position, not jump there at once.

#### Scenario: appearing

- **WHEN** the period on the expense list is changed from this month to a custom range
- **THEN** From and To fade in, and the total and cards slide down to below them

#### Scenario: disappearing

- **WHEN** the period is changed from a custom range to this month
- **THEN** From and To fade out, and the total and cards slide back up to below the period row

### Requirement: LEDGER-114.2 (e2e) Swiping left or right on the period row or the total changes the period

WHILE the period of the expense list or of a group's screen is a month or a year, WHEN the user swipes right on the period row, the total above the list, your net on a group's screen (GROUPS-69.6), LEDGER-116.3's message, or, when there is a filter, LEDGER-138.1's message, the mobile app SHALL change the period to the month or year before; WHEN the user swipes left, the mobile app SHALL change it to the month or year after, and when "Next period" is disabled (LEDGER-108.2), swiping left has no effect; swiping up or down does not change the period. On a group's screen, swiping right like this only changes the period and does not go back to the screen before. When the period is the last three months, a custom range or the whole period, swiping left or right does not change the period, and the period row, the total, your net and these two messages do not hold on to this drag either: WHERE iOS 26 or later, dragging almost horizontally right from them on a group's screen goes back to the screen before, as from a closed card (GROUPS-80.1). Swiping left or right is not a tap: whether or not the period can change, swiping left or right on them does not count as tapping a button inside them, does not open Insights on the total above the list (LEDGER-35.6, GROUPS-68.9), does not open the menu on the period name (LEDGER-110.1, LEDGER-111.2), and does not open Balances on your net (GROUPS-70.1). Swiping left or right on a card does not change the period (LEDGER-70.2).

#### Scenario: swiping right, then left

- **WHEN** there are expenses dated today and on day 15 of last month, and on the expense list the user swipes right on the period name, then left
- **THEN** after swiping right, the period is last month, the card is the one of last month, and "Next period" can be tapped; after swiping left, it is this month again, and "Next period" is disabled

#### Scenario: swiping left on this month

- **WHEN** while the period is this month, the user swipes left on the period name
- **THEN** the period is still this month

#### Scenario: swiping on the total

- **WHEN** while the period is this month, the user swipes right on the total above the list
- **THEN** the period is last month, and Insights is not opened

#### Scenario: swiping on a card

- **WHEN** while the period is this month, a card is swiped left
- **THEN** the card reveals "Delete", and the period is still this month

#### Scenario: swiping on the message

- **WHEN** the only expenses are dated today and on day 15 of last month; while the period is last month, the user swipes right on the total above the list, then left on the title "No Expenses in"
- **THEN** after swiping right, it is the month before that, there are no cards, and "No Expenses in" shows; after swiping left, it is last month again

#### Scenario: a year

- **WHEN** while the period is this year, the user swipes right on the period name, then left on the total above the list
- **THEN** after swiping right, the period is last year, and "Next period" can be tapped; after swiping left, it is this year again

#### Scenario: the last three months, a custom range and the whole period

- **WHEN** while the expense list's period is the last three months, a custom range or the whole period, the user swipes right on the period name
- **THEN** the period is unchanged in each case, still the last three months, a custom range and the whole period respectively, and no menu opens

#### Scenario: swiping on the total when the period cannot change

- **WHEN** there are expenses dated today and on day 15 of last month, and while the expense list's period is the whole period, the user swipes right on the total above the list, then left
- **THEN** the period is still "All Time", the cards of the two expenses are both still there, and Insights is not opened

#### Scenario: a group's screen

- **WHEN** Brisbane has expenses dated today and on day 15 of last month, and while the period of Brisbane's screen is this month, the user swipes right on the period name, left on the total, and then right on the total
- **THEN** the period is last month, this month and last month in order, each time still on Brisbane's screen, without going back to the Groups root screen or opening Insights

#### Scenario: swiping on your net

- **WHEN** Brisbane has expenses dated today and on day 15 of last month, and while the period of Brisbane's screen is last month, the user swipes left on your net
- **THEN** the period is this month, still on Brisbane's screen, and Balances is not opened

#### Scenario: a group's screen at Group Total

- **WHEN** on iOS 26 or later, Brisbane's screen, which has expenses, is opened, and while the period is "Group Total", the user swipes left on the total, swipes left on your net, and then drags horizontally right from the period name
- **THEN** after each of the two swipes left, it is still on Brisbane's screen, the period is still "Group Total", and neither Insights nor Balances is opened; after the drag right, it goes back to the Groups root screen

#### Scenario: swiping on the no-match message

- **WHEN** on iOS there are only this month's expenses, the expense list's period is this month, Min and Max let no expense pass, and "No Matching Expenses" shows; the user swipes right on this title, then left
- **THEN** after swiping right, the period is last month, "Next period" can be tapped, and "No Matching Expenses" still shows; after swiping left, the period is this month, and "Next period" is disabled

### Requirement: LEDGER-115.1 (manual) The screen follows the finger when the period changes

WHERE an iPhone or an Android phone, the mobile app SHALL decide as soon as the finger starts moving whether it is changing the period or scrolling the list, and keep that decision; when changing the period, the period name, the total and the cards follow the finger, and after release the new period slides in from that side; when "Previous period" or "Next period" is tapped, the new period also slides in from that button's side.

#### Scenario: a diagonal swipe

- **WHEN** while the period is a month, the total above the list is swiped diagonally to the right, more horizontally than vertically
- **THEN** the period name, the total and the cards follow the finger, after release it changes to the previous month, and the list does not scroll

#### Scenario: a vertical swipe

- **WHEN** while the cards are longer than the screen, the user swipes up from the total above the list
- **THEN** the list scrolls, the period does not change, and the screen does not move left or right

#### Scenario: tapping an arrow

- **WHEN** while the period is a month, "Previous period" is tapped
- **THEN** the previous month slides in from the left

### Requirement: LEDGER-116.3 Says so when the period has no expenses, with a link to an earlier period that has expenses

WHILE the expense list or a group's screen is not searching (LEDGER-126.2), has no filter (LEDGER-129.1), its period is not the whole period and has no cards, and this screen has expenses it can list, the mobile app SHALL show, in place of the cards, that is, below the total above the list on the expense list and below your net (GROUPS-69.6) on a group's screen, the title "No Expenses in <period>", where <period> is the period name, or, for a custom range, "<first day of the range> – <last day of the range>", in the phone region's date format (LEDGER-30.2). When the expenses this screen can list include one dated earlier than the period's first day, the mobile app SHALL put below the title a button with the accessibility label "Show <name>": when the period is a year, <name> is the year of the latest-dated of those expenses, and otherwise the name of its month (LEDGER-108.2); a tap changes the period to that year or that month. When there is no earlier expense, there is no such button. When there is a filter, this title and button are not shown, and when there are no cards, LEDGER-138.1's message shows instead, with its own "Show <name>".

#### Scenario: no expenses this month

- **WHEN** today is `2026-10-30`, the expense list has expenses dated `2026-08-15` and `2026-06-01`, and the period is October 2026
- **THEN** below the total "—" are the title "No Expenses in October 2026" and the button "Show August 2026", with no cards

#### Scenario: tapping Show

- **WHEN** today is `2026-10-30`, the expense list has expenses dated `2026-08-15` and `2026-06-01`, the period is October 2026, and "Show August 2026" is tapped
- **THEN** the period row is "August 2026", the card is that of the `2026-08-15` expense, and there is no "No Expenses in"

#### Scenario: a year

- **WHEN** today is `2026-10-30`, there is only an expense dated `2024-03-05`, and the period is this year
- **THEN** it is "No Expenses in 2026" and "Show 2024"; after the tap, the period row is "2024"

#### Scenario: the last three months

- **WHEN** today is `2026-10-30`, there is only an expense dated `2026-05-20`, and the period is the last three months
- **THEN** it is "No Expenses in Aug – Oct 2026" and "Show May 2026"; after the tap, the period row is "May 2026"

#### Scenario: a custom range

- **WHEN** today is `2026-10-30`, there is only an expense dated `2026-09-30`, and the period is a custom range, with From `2026-10-01` and To `2026-10-30`
- **THEN** it is "No Expenses in Oct 1, 2026 – Oct 30, 2026" and "Show September 2026"

#### Scenario: only later expenses

- **WHEN** today is `2026-10-30`, there is only an expense dated `2026-10-01`, and the period is August 2026
- **THEN** it is "No Expenses in August 2026", with no "Show" button

#### Scenario: no expenses at all

- **WHEN** the app is launched for the first time
- **THEN** there is no "No Expenses in", and "No expenses to display. Add a personal expense or get involved in a group expense." shows (LEDGER-32.2)

#### Scenario: a group's screen

- **WHEN** today is `2026-10-30`, Brisbane has only "Dinner" on `2026-09-30`, and the period of Brisbane's screen is changed to this month
- **THEN** it is "No Expenses in October 2026" and "Show September 2026", with no "No expenses in this group yet."; after the tap, Dinner's card is there

#### Scenario: while searching

- **WHEN** today is `2026-10-30`, there is only "Lunch", dated `2026-08-15`; while the period is October 2026, "lunch" is searched for, and then the text is changed to "dinner"
- **THEN** while "lunch" is searched for, Lunch's card is there, with no "No Expenses in October 2026" or "Show August 2026"; after the change to "dinner", LEDGER-127.2's message, titled "No Results for “dinner”", shows, again with neither of these two

#### Scenario: with a filter

- **WHEN** today is `2026-10-30`, there is only an expense dated `2026-08-15`, and while the period is October 2026, "Paid by Me" is turned on in Filters
- **THEN** there is no title "No Expenses in October 2026", and LEDGER-138.1's message, titled "No Matching Expenses", shows; after the filter is cleared, this title comes back

### Requirement: LEDGER-117.2 Changes the period to its month when an added or restored expense is not in the period

WHEN, for an expense the expense list or a group's screen can list whose date is not in that screen's period, the user saves it on New Expense (LEDGER-21.2, LEDGER-54.3) or restores it from the trash by tapping "Undo" or "Restore" (LEDGER-75.5, LEDGER-79.6, LEDGER-243.1), the mobile app SHALL change that screen's period to the month the expense's date is in, so that once the form closes or the restore is saved, that screen has its card, the same for a screen not in view; when the date is in the period, the period does not change. When that screen is searching (LEDGER-125.2), the period changes all the same, and the search does not end: when the added or restored expense matches the search text, its card is there once the form closes or the restore is saved, and when it does not, only after the search ends. Only an add or a restore by the user on this phone changes the period: editing an expense (LEDGER-31.5) and applying received events (sync) do not, nor does a received event that adds or restores an expense.

#### Scenario: an expense last month

- **WHEN** today is `2026-10-30`, the expense list's period is October 2026, and "Lunch", dated `2026-09-12`, is added
- **THEN** after the form closes, the period row is "September 2026", and Lunch's card is there

#### Scenario: an expense in the period

- **WHEN** the expense list's period is October 2026, and "Lunch", dated `2026-10-05`, is added
- **THEN** the period row is still "October 2026", and Lunch's card is there

#### Scenario: from a year to a month

- **WHEN** today is `2026-10-30`, the expense list's period is this year, and "Lunch", dated `2025-12-20`, is added
- **THEN** the period row is "December 2025"

#### Scenario: the whole period

- **WHEN** the expense list's period is the whole period, and "Lunch", dated `2025-12-20`, is added
- **THEN** the period row is still "All Time", and Lunch's card is there

#### Scenario: a group's screen

- **WHEN** the name is "Taylor", today is `2026-10-30`, the period of Brisbane's screen is October 2026, "Add expense" is tapped on Brisbane's screen, and "Dinner", dated `2026-08-15`, that Taylor shares, is added
- **THEN** the period row of Brisbane's screen is "August 2026", with Dinner's card; back on the Expenses tab, the expense list's period row is also "August 2026", with Dinner's card

#### Scenario: a group expense that does not involve you

- **WHEN** the name is "Taylor", the expense list's period is October 2026, and "Taxi", dated `2026-08-15`, paid by Casey and shared only by Blake, is added in Brisbane
- **THEN** the expense list's period row is still "October 2026"

#### Scenario: adding while searching

- **WHEN** today is `2026-10-30`, the expense list's period is October 2026, there is today's "Coffee run", and while "coffee" is searched for, "Lunch", dated `2026-09-12`, is added
- **THEN** after the form closes, it is still searching, with only Coffee run's card and the count "1 item"; after the search ends, the period row is "September 2026", with Lunch's card and not Coffee run's

#### Scenario: tapping Undo

- **WHEN** today is `2026-10-30`; while the expense list's period is September 2026, the personal expense Lunch, dated `2026-09-12`, is moved to the trash, and after "Next period" is tapped, "Undo" is tapped in the Undo message
- **THEN** the period row is "September 2026" again, and Lunch's card is there

#### Scenario: restoring from Trash

- **WHEN** today is `2026-10-30`, Lunch, dated `2026-09-12`, is in the trash, the expense list's period is October 2026, Lunch is opened on Trash, and "Restore" is tapped
- **THEN** back on the Expenses tab, the expense list's period row is "September 2026", with Lunch's card

#### Scenario: a restored expense in the period

- **WHEN** today is `2026-10-30`, Lunch, dated `2026-09-12`, is in the trash, and while the expense list's period is this year or the whole period, Lunch is restored from Trash
- **THEN** the period row is still "2026" or "All Time", with Lunch's card

#### Scenario: restoring a group expense

- **WHEN** the name is "Taylor", today is `2026-10-30`, Brisbane's screen is open on the Groups tab with the period October 2026, the expense list's period is also October 2026, and "Dinner", dated `2026-08-15`, that Taylor shares, is restored on Brisbane's Deleted Expenses
- **THEN** back on the Groups tab, the period row of Brisbane's screen is "August 2026", with Dinner's card; the expense list's period row is also "August 2026", with Dinner's card

#### Scenario: tapping Undo on a group's screen

- **WHEN** the name is "Taylor", today is `2026-10-30`, and the expense list's period is October 2026; on Brisbane's screen, whose period is "Group Total", "Dinner", dated `2026-09-12`, that Taylor shares, is moved to the trash, and then "Undo" is tapped
- **THEN** the period row of Brisbane's screen is still "Group Total", with Dinner's card; back on the Expenses tab, the expense list's period row is "September 2026", with Dinner's card

#### Scenario: restoring a group expense that does not involve you

- **WHEN** the name is "Taylor", the expense list's period is October 2026, and "Taxi", dated `2026-08-15`, paid by Casey and shared only by Blake, is restored on Brisbane's Deleted Expenses
- **THEN** the expense list's period row is still "October 2026"

#### Scenario: a received event restores an expense

- **WHEN** the name is "Taylor", today is `2026-10-30`, the expense list's period is October 2026, "Lunch" in the shared ledger Brisbane, dated `2026-09-15`, that Taylor shares, is in the trash, and another phone's event restoring it is applied
- **THEN** the expense list's period row is still "October 2026", with no Lunch card; Lunch's card is there only after the change to September 2026

#### Scenario: restoring while searching

- **WHEN** today is `2026-10-30`, the expense list's period is October 2026, there is today's "Coffee run", Lunch, dated `2026-09-12`, is in the trash, and while "coffee" is searched for, Lunch is restored from Trash
- **THEN** back on the Expenses tab, the search is still there, with only Coffee run's card and the count "1 item"; after the search ends, the period row is "September 2026", with Lunch's card and not Coffee run's

### Requirement: LEDGER-118.2 The list draws only the cards in view and nearby

WHILE the expense list or a group's screen lists more expenses than fit on the screen and near it above and below, the mobile app SHALL draw only the cards of the expenses on the screen and nearby, and draw the others when they are scrolled near; the expenses listed are those in the period that pass the filter (LEDGER-129.1), and, while searching, those that match the search and also pass the filter (LEDGER-125.2). Expenses not drawn are still on the list: the order of the cards from top to bottom does not change (LEDGER-31.5, LEDGER-64.5, GROUPS-61.7), and the list can be scrolled all the way to the last card; the total above the list and the count of cards (LEDGER-35.6, GROUPS-68.9), your net (GROUPS-69.6), and whether the period has expenses (LEDGER-32.2, LEDGER-116.3) are each worked out from every expense they are to count, and the count while searching (LEDGER-126.2) from all the expenses listed, not only from the cards drawn.

#### Scenario: 300 expenses in a month

- **WHEN** today is `2026-11-18`, there are 300 personal expenses, "Expense 1" to "Expense 300", added in that order, all dated today, each 100 USD, and the app is opened
- **THEN** the expense list draws fewer than 300 cards, in order from Expense 300 at the top downward, with none skipped in between; the total above the list is "$300.00"

#### Scenario: the whole period

- **WHEN** today is `2026-11-18`, there are 300 personal expenses, "Expense 1" to "Expense 300", added in that order, all dated today, each 100 USD, the app is opened, and the period is changed to All Time
- **THEN** the cards drawn are still fewer than 300, in order from Expense 300 at the top downward; the total above the list is "300 items"

#### Scenario: a group's screen

- **WHEN** the name is "Taylor", Brisbane has Taylor and Casey, and 300 expenses, "Expense 1" to "Expense 300", added in that order, all dated today, each 100 USD, paid by Taylor and split equally between the two of them, and Brisbane's screen is opened
- **THEN** fewer than 300 cards are drawn, in order from Expense 300 at the top downward; the screen reader reads the total above the list as "Group Total: $300.00", and your net is "You're owed: $150.00"

#### Scenario: while searching

- **WHEN** today is `2026-11-18`, there are 300 personal expenses, "Expense 1" to "Expense 300", added in that order, Expense 300 dated today and each one day earlier than the next, and "expense" is searched for on the expense list
- **THEN** fewer than 300 cards are drawn, in order from Expense 300 at the top downward, with none skipped in between; the count is "300 items"

### Requirement: LEDGER-119.1 (manual) The list stays fast with many expenses

WHERE an iPhone or an Android phone, WHILE a screen has 2,000 expenses it can list, the mobile app SHALL show the top cards of the period within 1 second of a group's screen being opened or the period being changed; when the list is scrolled by dragging it with a finger, the place scrolled to already has cards; when the list is flicked, released and comes to a stop, the place where it stops already has cards; and when it is scrolled all the way to the last card, the app is never closed by the system for using too much memory.

#### Scenario: the whole period

- **WHEN** the region set on the phone is the United States, the phone has 2,000 personal expenses spread over two years, and the expense list's period is changed to All Time
- **THEN** the latest few cards show within 1 second, and the total above the list is "2,000 items"

#### Scenario: flicking

- **WHEN** the phone has 2,000 personal expenses spread over two years, the expense list's period is All Time, and the list is flicked up a few times, each time released to glide on its own
- **THEN** when the list stops, the place where it stops already has cards; a brief moment without cards while it glides does not count as failing

#### Scenario: scrolling to the last card

- **WHEN** the phone has 2,000 personal expenses spread over two years, the expense list's period is All Time, and the list is dragged with a finger all the way to its bottom
- **THEN** every place scrolled to already has cards; at the bottom is the earliest-dated expense, and the app is not closed by the system

#### Scenario: a group's screen

- **WHEN** a group has 2,000 expenses, and its screen is opened
- **THEN** the latest few cards show within 1 second; when the list is dragged all the way to its bottom, every place scrolled to already has cards, at the bottom is the earliest-dated expense, and the app is not closed by the system, the same as on the expense list

### Requirement: LEDGER-146.2 On coming back to the app, a list showing this month or this year follows the calendar

WHEN the app comes back from the background to the foreground, and the period of the expense list or a group's screen is a month that was this month at the moment the period was changed to it, but today is already in another month, the mobile app SHALL change that screen's period to the month today is in, and show the period row, the total and the cards for the new period, the same for a screen not in view; when the period is a year that was this year at the moment the period was changed to it, but today is already in another year, it SHALL likewise change it to the year today is in. "The moment the period was changed to it" includes the expense list opening on this month when the app launches (LEDGER-107.2). When the period is another month or year the user changed to, or the whole period, it SHALL not change; nor do a custom range's From and To (LEDGER-112.2); when the period is the last three months, it SHALL show by the new today after the app comes back to the foreground (LEDGER-107.2). When midnight passes while the app stays in the foreground, the period on the screen SHALL not change, and changes only the next time the app comes back from the background to the foreground. When that screen is searching (LEDGER-125.2), the period changes all the same, and the search does not end: the search's results and count do not change, there is no period row or total (LEDGER-126.2), and only after the search ends does the screen show by the new period.

#### Scenario: coming back in another month

- **WHEN** today is `2026-10-30`, the app is opened, and the expense list is October 2026; the app is left in the background, and the user comes back to it on `2026-11-02`
- **THEN** the expense list's period is November 2026, "Next period" is disabled, and October's cards are not on the list; Filters has "Date, This Month"

#### Scenario: coming back in the same month

- **WHEN** today is `2026-10-30`, and the expense list is October 2026; the app is left in the background, and the user comes back to it on `2026-10-31`
- **THEN** the period is still October 2026

#### Scenario: viewing another month

- **WHEN** today is `2026-10-30`, and "Previous period" is tapped to change the expense list to September 2026; the app is left in the background, and the user comes back to it on `2026-10-31`, then it is left in the background again, and the user comes back to it on `2026-11-02`
- **THEN** on each of the two returns, the period is still September 2026

#### Scenario: after changing back to this month

- **WHEN** today is `2026-10-30`, "Previous period" and then "Next period" are tapped, and the expense list is October 2026 again; the app is left in the background, and the user comes back to it on `2026-11-02`
- **THEN** the period is November 2026

#### Scenario: this year

- **WHEN** today is `2026-12-31`, and the expense list's period is changed to this year; the app is left in the background, and the user comes back to it on `2027-01-02`
- **THEN** the period is 2027, and "Next period" is disabled

#### Scenario: a group's screen

- **WHEN** today is `2026-10-30`, and the period is changed to this month on Brisbane's screen; the app is left in the background, and the user comes back to it on `2026-11-02`
- **THEN** the period of Brisbane's screen is November 2026; the expense list on the Expenses tab is November 2026 too; the screen of another group, whose period is "Group Total", is still "Group Total"

#### Scenario: the whole period

- **WHEN** the name is "Taylor", today is `2026-10-30`, Brisbane has "Dinner", dated `2026-10-29`, that Taylor shares, the expense list's period is changed to All Time, and then Brisbane's screen is opened, its period being "Group Total"; the app is left in the background, and the user comes back to it on `2026-11-02`
- **THEN** Brisbane's screen is still "Group Total"; the expense list on the Expenses tab is still "All Time", with Dinner's card still there

#### Scenario: the last three months

- **WHEN** today is `2026-10-30`, and the expense list's period is the last three months; the app is left in the background, and the user comes back to it on `2026-11-02`
- **THEN** the period row is "Sep – Nov 2026"

#### Scenario: a custom range

- **WHEN** today is `2026-10-30`, and the expense list's period is a custom range, with From `2026-10-01` and To `2026-10-30`; the app is left in the background, and the user comes back to it on `2026-11-02`
- **THEN** the period is still "Custom Range", and From and To are still "Oct 1, 2026" and "Oct 30, 2026"

#### Scenario: midnight passing while in use

- **WHEN** today is `2026-10-31`, and the expense list is October 2026; the app stays in the foreground the whole time, the phone's date becomes `2026-11-01`, and Filters is opened and closed; then the app is left in the background, and the user comes back to it
- **THEN** while the app stays in the foreground, the period is still October 2026, and Filters has "Date, Last Month"; after the app comes back from the background, the period is November 2026

#### Scenario: coming back while searching

- **WHEN** today is `2026-10-30`, there are "Coffee run" on `2026-10-01` and "Lunch" on `2026-10-02`, the expense list is October 2026, and "coffee" is searched for; the app is left in the background, the user comes back to it on `2026-11-02`, and then the search ends
- **THEN** on coming back, it is still searching, with only Coffee run's card and "1 item", and no period row or total; after the search ends, the period is November 2026, with no cards

### Requirement: LEDGER-147.4 (e2e) The list goes back to the top when the period or filter changes while the period row is out of view

WHEN, with its period row entirely out of view, the period of the expense list or a group's screen changes, or the From or To of its custom range changes, or the user changes its filter in Filters (changing a condition there, applying a saved filter or tapping "Clear Filters", LEDGER-131.1, LEDGER-144.1, LEDGER-139.1), the mobile app SHALL scroll that screen's list back to the top, as when the screen has just opened: the period row, the total above the list and the top card are in view, and, when there is a filter, the capsule row as well (LEDGER-133.2). The period row is entirely out of view when it is scrolled entirely off the screen, or is entirely under the header; as long as part of it still shows below the header, it counts as in view. IF the period row is still in view when the period or filter changes, even with only part of it showing, THEN the mobile app SHALL not scroll the list: when the period is changed by tapping "Previous period" or "Next period", swiping left or right on the period row or the total (LEDGER-114.2), using the period menu (LEDGER-110.1, LEDGER-111.2) or tapping "Show …" (LEDGER-116.3), the period row stays where it was, and when "Previous period" is tapped two times in a row at the same spot, the two taps both reach the button. When the user changes the filter on the capsule row (LEDGER-133.2: tapping the Paid by Me capsule, or changing it in a capsule's menu or the Amount popup), the capsule row is right in view, and whether the period row is in view or not, the mobile app SHALL not scroll the list (for the manual check, see LEDGER-145.2). A screen that is searching has no period row (LEDGER-126.2), so this requirement does not apply to it: when the period changes while searching (LEDGER-117.2, LEDGER-146.2), the search results are not required to scroll; when the search ends, the list is at the top by LEDGER-148.1.

#### Scenario: tapping an arrow in a row after scrolling a little

- **WHEN** this month, last month and the month before that each have enough expenses to be longer than the screen; the expense list is scrolled down a little, with the period row still in view, and "Previous period" is tapped two times in a row at the same spot
- **THEN** the two taps both reach the button, and the period is the month before last month

#### Scenario: changing the period in Filters after scrolling down

- **WHEN** this month, last month and the month before that each have enough expenses to be longer than the screen; the expense list is scrolled down until the period row is out of view, "Filters" is tapped, "Last Month" is chosen under Date, and then "Done" is tapped
- **THEN** the list goes back to the top, and the period row "<last month>" and the total above the list are in view

#### Scenario: a group's screen

- **WHEN** Brisbane has, this month and last month, each enough expenses to be longer than the screen; Brisbane's screen is opened and scrolled down until the period row is out of view, "Filters" is tapped, "This Month" is chosen under Date, and then "Done" is tapped
- **THEN** the list goes back to the top, and the period row "<this month>" and the total are in view

#### Scenario: changing the filter in Filters after scrolling down

- **WHEN** on iOS, this month has enough personal expenses to be longer than the screen; the expense list is scrolled down until the period row is out of view, "Filters" is tapped, "1" is typed in Lowest amount, and then "Done" is tapped
- **THEN** the list goes back to the top, and the period row "<this month>", the total above the list and the capsule row's "1 or more" are in view

#### Scenario: changing the filter on a group's screen

- **WHEN** on iOS, Brisbane has enough expenses to be longer than the screen; Brisbane's screen is opened and scrolled down until the period row is out of view, "Filters" is tapped, "1" is typed in Lowest amount, and then "Done" is tapped
- **THEN** the list goes back to the top, and the period row "Group Total" and the capsule row's "1 or more" are in view

### Requirement: LEDGER-120.1 Each expense keeps its last modified time

The mobile app SHALL keep in the local data a last modified time for each expense, that is, the moment this phone last wrote the expense: when it adds the expense (LEDGER-21.2, LEDGER-54.3), saves changes to it (LEDGER-22.2, LEDGER-56.8), moves it to the trash or restores it (LEDGER-71.3, LEDGER-75.5, LEDGER-79.6, LEDGER-243.1), moves it to another category (CATEGORIES-40.1), or stores your unit again when Use Mine is chosen (LEDGER-154.1), it is the moment on the phone's clock; when applying a received event brings the last of its units, or changes the stored expense (SYNC-29.3), it is the milliseconds of that event's stamp, and the time is not changed when those are earlier than the time already kept. What does not write the expense does not change it, for example a category's name or color changed, a member's name changed, or the same event received again (SYNC-28.3). The last modified time stays only on this phone and is not written into sync events; the export file carries it, and after an import it is the same as at the export (BACKUP-3.1, BACKUP-13.3). It was added to the local data by a new migration: expenses already stored before that have no last modified time, and neither do the expenses in an export file an earlier app exported, imported after being upgraded as BACKUP-18.1 says; they get one only at their next write. The user sees it through the Recently Edited sort order (LEDGER-121.1).

#### Scenario: adding

- **WHEN** "A" dated `2026-10-03`, "B" dated `2026-10-01` and "C" dated `2026-10-02` are added in that order, and the expense list's sort order is changed to Recently Edited
- **THEN** the cards from top to bottom are C, B, A

#### Scenario: editing

- **WHEN** "A" dated `2026-10-03`, "B" dated `2026-10-01` and "C" dated `2026-10-02` are added in that order, the expense list's sort order is changed to Recently Edited, and then A's title is changed to "A2" on Edit Expense, and Save is tapped
- **THEN** the cards from top to bottom are A2, C, B

#### Scenario: moving to the trash and restoring

- **WHEN** "A" dated `2026-10-03`, "B" dated `2026-10-01` and "C" dated `2026-10-02` are added in that order, the expense list's sort order is changed to Recently Edited, A's title is changed to "A2" on Edit Expense and saved, and then B is moved to the trash, and "Undo" is tapped in the Undo message
- **THEN** the cards from top to bottom are B, A2, C

#### Scenario: restoring from Trash

- **WHEN** today is `2026-10-30`; "A" and "B", each dated today, are added in that order, the sort order is changed to Recently Edited, "C", dated today, is added after A is moved to the trash, and then A is opened on Trash and "Restore" is tapped
- **THEN** the expense list from top to bottom is A, C, B: C was added only after A was moved to the trash, and A, once restored, is still above it

#### Scenario: a group expense added on this phone

- **WHEN** the name is "Taylor"; the personal expense "A", Brisbane's "Dinner", which Taylor shares, and the personal expense "B" are added in that order, all dated today, and the expense list's sort order is changed to Recently Edited
- **THEN** the cards from top to bottom are B, Dinner, A

#### Scenario: moving to another category

- **WHEN** Shopping's "A", Food & Dining's "B" and Shopping's "C" are added in that order, and after "D" is added, all four dated today, Shopping's expenses are moved to Other on Manage Categories
- **THEN** when the sort order is Recently Edited, the cards from top to bottom are C, A, D, B

#### Scenario: renaming a category does not count

- **WHEN** Shopping's "A" and Food & Dining's "B", both dated today, are added in that order, and then Shopping is renamed "Groceries"
- **THEN** when the sort order is Recently Edited, the cards from top to bottom are still B, A

#### Scenario: an expense another phone added

- **WHEN** Brisbane is a shared ledger (sync); after Brisbane's Dinner is added at the corrected time T+60000, the first event of Brisbane's Lunch is applied, whose stamp is `T+120000/0/phone-b`
- **THEN** when the sort order of Brisbane's screen is Recently Edited, the cards from top to bottom are Lunch, Dinner

#### Scenario: another phone's edit

- **WHEN** after Brisbane's Dinner and Taxi are added in that order at T+60000, an event whose stamp is `T+120000/0/phone-b`, changing Dinner's title to "Supper", is applied
- **THEN** when the sort order of Brisbane's screen is Recently Edited, the cards from top to bottom are Supper, Taxi

#### Scenario: an earlier edit arriving late

- **WHEN** Brisbane's Dinner and Taxi are added in that order at T+60000, Taxi's title is edited at T+180000, Dinner's title is edited at T+240000, and then an event whose stamp is `T+120000/0/phone-b`, changing Dinner's note to "Window seat", is applied
- **THEN** Dinner's note is "Window seat"; when the sort order is Recently Edited, Dinner is still above Taxi

#### Scenario: exporting and importing

- **WHEN** today is `2026-11-18`; "A" dated `2026-11-12`, "B" dated `2026-11-10` and "C" dated `2026-11-11` are added in that order, A's title is edited and then the data is exported, and this export file is imported on another phone
- **THEN** when the sort order of that phone's expense list is changed to Recently Edited, the cards from top to bottom are A, C, B

#### Scenario: an export file an earlier app exported

- **WHEN** today is `2026-11-18`; an export file that an app exported before expenses had a last modified time is imported, with "A" dated `2026-11-12`, "B" dated `2026-11-10` and "C" dated `2026-11-11` in it, added in that order; the expense list's sort order is changed to Recently Edited, and then B's title is edited
- **THEN** before the edit, the cards from top to bottom are C, B, A; after the edit, B is at the top, with C, A below it

### Requirement: LEDGER-121.1 The lists' five sort orders

The mobile app SHALL give the expense list and each group's screen a sort order of its own, by which the cards are arranged from top to bottom (LEDGER-31.5, LEDGER-64.5, GROUPS-61.7); it is one of the five below, and Newest First before one has been chosen. "Newest First" is the order of LEDGER-28.1; "Oldest First" is its exact reverse; "Recently Edited" puts the later last modified time (LEDGER-120.1) first, the one added later first when the times are the same, and expenses with no last modified time after those with one, the one added later first among them; "Highest Amount" puts the larger card amount number first, and "Lowest Amount" the smaller one, those whose numbers are the same all in the order of Newest First. A card amount number is the value of the amount on the card regardless of its currency, for example "$8.75" is 8.75 and "¥500" is 500; amounts in different currencies are compared by this number directly, with no conversion.

#### Scenario: not chosen yet

- **WHEN** the app is launched for the first time, and expenses are added
- **THEN** the expense list's sort order is Newest First; so is that of a newly created group's screen

#### Scenario: oldest first

- **WHEN** today is `2026-10-30`; "A" dated `2026-10-01`, "B" dated `2026-10-03`, "C" dated `2026-10-02` and "D" dated `2026-10-02` are added in that order, and the sort order is changed to Oldest First
- **THEN** when the sort order is Newest First, the cards from top to bottom are B, D, C, A; after it is changed to Oldest First, they are A, C, D, B

#### Scenario: amounts

- **WHEN** "A" of 12.00 USD, "B" of 3.50 USD, "C" of 12.00 USD and "D" of 100.00 USD, all dated today, are added in that order
- **THEN** when the sort order is Highest Amount, the cards from top to bottom are D, C, A, B; when it is Lowest Amount, they are B, C, A, D

#### Scenario: different currencies

- **WHEN** "A" of 30 AUD ("A$0.30"), "B" of 875 USD ("$8.75") and "C" of 500 JPY ("¥500"), all dated today, are added in that order
- **THEN** when the sort order is Highest Amount, the cards from top to bottom are C, B, A; when it is Lowest Amount, they are A, B, C

#### Scenario: the expense list by your share

- **WHEN** the name is "Taylor"; there are the personal expense "Lunch" of 25.00 USD, and Brisbane's "Dinner" of 60.00 USD, paid by Casey and split equally between Taylor, Casey and Blake, both dated today
- **THEN** when the expense list's sort order is Highest Amount, the cards from top to bottom are Lunch ("$25.00"), Dinner ("$20.00")

#### Scenario: a group's screen by the full amount

- **WHEN** Brisbane has "Dinner" of 60.00 USD, "Taxi" of 25.00 USD and "Hotel" of 90.00 USD, in that order, and the sort order of Brisbane's screen is changed to Lowest Amount
- **THEN** the cards from top to bottom are Taxi, Dinner, Hotel

#### Scenario: expenses with no last modified time

- **WHEN** the phone has "A" and "B", added in that order before expenses had a last modified time; then "C" is added, and the sort order is changed to Recently Edited
- **THEN** the cards from top to bottom are C, B, A

### Requirement: LEDGER-122.5 The sort button on the first date line

WHILE the expense list or a group's screen has cards, the mobile app SHALL show the sort button on the right of the line of the list's first date (LEDGER-102.1), that is, the date above the first card, or, when the list on a group's screen starts with a repayment's row, the date above that row (LEDGER-350.3); this line scrolls together with the cards; the date is on the left of this line, and to the left of the sort button is the list's count, shown only when LEDGER-126.2 and LEDGER-137.1 say so, while at other times there is nothing else between the date and the sort button. There is no separate line for the sort button above the date; the lines of the other dates have no sort button. The sort button's icon is two arrows, one up and one down: on iOS the SF Symbol `arrow.up.arrow.down`, and on Android the Material Symbols `swap_vert`; its accessibility label is "Sort By, <this screen's sort order>"; a tap opens a list of "Newest First", "Oldest First", "Recently Edited", "Highest Amount" and "Lowest Amount", in that order, marking only this screen's sort order; choosing one closes the list and arranges the cards by it at once. When the sort order is Newest First, the arrows are in the secondary text color, and when it is one of the other four, in the accent color. On iOS this list is a system menu titled "Sort By" that pops up from the sort button (LEDGER-123.1), and on Android a Material 3 dropdown menu that pops up from the sort button (LEDGER-149.1). When the screen has no cards, there SHALL be no sort button. The sort order is not a filter: Filters (LEDGER-109.2) does not have it.

#### Scenario: only the sort button

- **WHEN** today is `2026-10-30`, there is today's "Coffee run", and the app is opened
- **THEN** on the right of the "Oct 30, 2026" line there is only the sort button with the accessibility label "Sort By, Newest First", its arrows not in the accent color, and no count; between the total and "Oct 30, 2026" there is no other line for the sort button

#### Scenario: only on the first date

- **WHEN** today is `2026-10-30`, there are today's "Coffee run" and "Lunch" dated `2026-10-29`, and the app is opened
- **THEN** the sort button is only on the "Oct 30, 2026" line, not on the "Oct 29, 2026" line; after the sort order is changed to Oldest First, the sort button is on the "Oct 29, 2026" line, not on the "Oct 30, 2026" line

#### Scenario: the whole period

- **WHEN** there are two expenses, and the period is changed to the whole period
- **THEN** the total above the list is "2 items" (LEDGER-35.6); the first date line still has only the date and the sort button, with no other count

#### Scenario: opening the list

- **WHEN** the sort button is tapped
- **THEN** the list is "Newest First", "Oldest First", "Recently Edited", "Highest Amount" and "Lowest Amount", in that order, and only Newest First is marked as selected

#### Scenario: choosing one

- **WHEN** "A" of 12.00 USD, "B" of 3.50 USD, "C" of 12.00 USD and "D" of 100.00 USD, all dated today, are added in that order, the sort button is tapped on the expense list, and "Highest Amount" is chosen
- **THEN** the list closes, and the cards are arranged by amount from highest to lowest, D, C, A, B; the sort button's accessibility label is "Sort By, Highest Amount", its arrows are in the accent color, and when the list is opened again, only Highest Amount is marked as selected

#### Scenario: changing back to the default

- **WHEN** then "Newest First" is chosen
- **THEN** the sort button's accessibility label is "Sort By, Newest First", and its arrows are not in the accent color

#### Scenario: no cards

- **WHEN** the app is launched for the first time; or today is `2026-10-30`, there is only an expense dated `2026-09-30`, and the period is October 2026
- **THEN** there is no sort button in either case

#### Scenario: a group's screen

- **WHEN** Brisbane's screen is opened while Brisbane has expenses
- **THEN** below your net, on the right of the line of the first card's date, is the sort button "Sort By, Newest First"

#### Scenario: a group with no expenses

- **WHEN** Brisbane's screen is opened while Brisbane has no expenses yet
- **THEN** there is no sort button

#### Scenario: Filters

- **WHEN** while the sort order is Highest Amount, "Filters" is tapped on the expense list
- **THEN** Filters has no row for the sort order

#### Scenario: Android

- **WHEN** on Android, "Sort By, Newest First" is tapped, and "Oldest First" is chosen
- **THEN** the list is a menu that pops up from the sort button, with no title and no "Cancel"; after the choice, the menu closes, and the sort button's accessibility label is "Sort By, Oldest First"

### Requirement: LEDGER-123.1 (e2e) The sort button is a system menu on iOS

WHERE iOS, the mobile app SHALL make the sort button a system menu: a tap pops up the menu from the sort button, listing LEDGER-122.5's five sort orders in order, with a checkmark only on this screen's sort order; choosing one closes the menu and arranges the cards by it.

#### Scenario: choosing Lowest Amount

- **WHEN** on iOS, there are "Small" of 3.00 USD and "Large" of 9.00 USD, added in that order and each dated today; "Sort By, Newest First" is tapped on the expense list, and "Lowest Amount" is chosen
- **THEN** the menu lists "Newest First", "Oldest First", "Recently Edited", "Highest Amount" and "Lowest Amount"; before the choice, Large's card is above Small's, and after it, the menu closes, Small's card is above Large's, and the sort button's accessibility label is "Sort By, Lowest Amount"

#### Scenario: a group's screen

- **WHEN** on iOS, the expense list's sort order is Lowest Amount, and Brisbane has "Dinner" of 60.00 USD and "Taxi" of 25.00 USD, added in that order; "Sort By, Newest First" is tapped on Brisbane's screen, and "Highest Amount" is chosen
- **THEN** before the choice, Taxi's card is above Dinner's, and after it, Dinner is above; back on the Expenses tab, the expense list's sort button is still "Sort By, Lowest Amount"

### Requirement: LEDGER-149.1 (e2e android) The sort button is a Material menu on Android

WHERE Android, the mobile app SHALL make the sort button a Material 3 dropdown menu: a tap pops up the menu from the sort button, listing LEDGER-122.5's five sort orders in order, where only this screen's sort order has a checkmark and a background different from the other options', and the screen reader reads it as checked, as in Settings' menus; choosing one closes the menu and arranges the cards by it. Tapping outside the menu or pressing the back button closes the menu, the sort order unchanged, and that tap or press triggers nothing underneath.

#### Scenario: choosing Lowest Amount

- **WHEN** on Android, there are "Small" of 3.00 USD and "Large" of 9.00 USD, added in that order and each dated today; "Sort By, Newest First" is tapped on the expense list, and "Lowest Amount" is chosen
- **THEN** the menu pops up from the sort button, listing "Newest First", "Oldest First", "Recently Edited", "Highest Amount" and "Lowest Amount", with only Newest First marked as checked, and no "Cancel"; before the choice, Large's card is above Small's, and after it, the menu closes, Small's card is above Large's, and the sort button's accessibility label is "Sort By, Lowest Amount"

#### Scenario: pressing the back button

- **WHEN** on Android, "Sort By, Lowest Amount" is tapped on the expense list, and the back button is pressed while the menu is open
- **THEN** the menu closes, the sort order is still Lowest Amount, and the screen is still the expense list

#### Scenario: a group's screen

- **WHEN** on Android, the expense list's sort order is Lowest Amount, and Brisbane has "Dinner" of 60.00 USD and "Taxi" of 25.00 USD, added in that order; "Sort By, Newest First" is tapped on Brisbane's screen, and "Highest Amount" is chosen
- **THEN** before the choice, Taxi's card is above Dinner's, and after it, Dinner is above; back on the Expenses tab, the expense list's sort button is still "Sort By, Lowest Amount"

### Requirement: LEDGER-124.1 Remembers each list's sort order

The mobile app SHALL store the sort order of the expense list and that of each group's screen in the local data, each separately: after the app is relaunched or a group's screen is opened again, each list still has the sort order last chosen for it; changing the period, searching, and adding or editing expenses do not change the sort order. The sort order stays only on this phone, and is not written as sync events (SYNC-26.1); it is part of all the data (backup), and after an import each list uses the sort order in the export file; a list with no sort order in the export file, every list in an export file an earlier app exported (BACKUP-18.1) included, is Newest First after the import, whatever this phone had chosen before the import. IF the sort order cannot be saved to the local data, THEN the mobile app SHALL show an alert with the title "Unable to Save Settings" and the message "Your settings could not be saved. Please try again.", and the list and the sort button go back to the previous sort order, as when the appearance option cannot be saved (SHELL-33.1).

#### Scenario: relaunching

- **WHEN** today is `2026-10-30`, there are "A" dated `2026-10-01` and "B" dated `2026-10-03`, the expense list's sort order is changed to Oldest First, and then the app is relaunched
- **THEN** the sort button's accessibility label is "Sort By, Oldest First", and the cards are arranged starting from the oldest: A, B

#### Scenario: cannot be saved

- **WHEN** today is `2026-10-30`, there are "Coffee run" dated `2026-10-01` and "Lunch" dated `2026-10-02`, and while the local data cannot be written, the expense list's sort order is changed from Newest First to Oldest First
- **THEN** "Unable to Save Settings" shows; the sort button's accessibility label is still "Sort By, Newest First", and the cards are still arranged starting from the newest: Lunch, Coffee run; the same after the app is relaunched

#### Scenario: each stored separately

- **WHEN** there are the groups Brisbane and Tokyo, and the sort order of Brisbane's screen is changed to Highest Amount
- **THEN** the sort orders of the expense list and of Tokyo's screen are still Newest First

#### Scenario: opening a group's screen again

- **WHEN** the sort order of Brisbane's screen is changed to Highest Amount, the user goes back to the Groups root screen, and Brisbane's screen is opened again; or it is opened again after the app is relaunched
- **THEN** the sort order is Highest Amount in either case, and the period is the whole period

#### Scenario: changing the period

- **WHEN** while the expense list's sort order is Oldest First, "Previous period" is tapped
- **THEN** the sort order is still Oldest First

#### Scenario: shared ledger

- **WHEN** Brisbane is a shared ledger (sync), and the sort order of Brisbane's screen is changed to Oldest First
- **THEN** no sync event is written: the events waiting to upload have not grown in number

#### Scenario: importing

- **WHEN** on one phone, the expense list's sort order is changed to Oldest First and the data is exported, and then this export file is imported on another phone whose sort order is Highest Amount
- **THEN** when the import finishes, the sort order of that phone's expense list is Oldest First

#### Scenario: no sort order in the export file

- **WHEN** after the expense list's sort order is changed to Highest Amount, an export file that an app exported before lists had sort orders is imported
- **THEN** when the import finishes, the expense list's sort order is Newest First

### Requirement: LEDGER-125.2 Search lists the expenses that match the text and pass the filter, whatever the period

The mobile app SHALL provide search in the header of the expense list and of a group's screen (SHELL-73.2), the search field's placeholder being "Search"; there is none when the group cannot be found or the screen cannot read the local data (SHELL-60.1). WHILE the text in the search field is not empty once trimmed, the screen is searching, and the mobile app SHALL, whatever the period (LEDGER-107.2), list the card of each expense, among the expenses this screen can list, that matches this text and also passes this screen's filter (LEDGER-129.1), in this screen's sort order (LEDGER-121.1), listing them anew each time the user changes the text or the filter; when there is a filter, the capsule row shows as usual (LEDGER-133.2), so that the user can see that the search is limited by it. An expense matches when one of its title, its note, its category name and the name of the group it belongs to contains this text: the category name is the name on the card, without "(Archived)"; a personal expense has no group name. The comparison ignores case: the two sides are both turned into lowercase first and then compared, turning into lowercase does not depend on the device's language setting (JavaScript's `toLowerCase()`), and letters other than English ones are turned too, for example `É` into `é`; the text must appear whole and continuous, with every character exactly the same once turned into lowercase, and a letter with an accent differs from the one without; amounts, dates and payers are not compared, nor is the card's "Archived". Search does not end because an expense is added or restored: when an expense saved on New Expense while searching, or an expense restored from the trash by tapping "Undo" or "Restore" (LEDGER-75.5, LEDGER-79.6, LEDGER-243.1), matches this text, its card is there once the form closes or the restore is saved, the filter first removed as LEDGER-142.1 says when the filter blocks it; when it does not match, its card is not there, and appears only after the search ends; while searching, the screen's period changes as LEDGER-117.2 says. Search does not end either when the app comes back from the background to the foreground, and the period changes as LEDGER-146.2 says. After the search ends (SHELL-73.2) or the text is cleared, the screen shows by its period (LEDGER-107.2). The two screens each have their own search; after a card's details screen is opened and the user goes back, the search is still there; the search text is not saved, and after the app is relaunched or a group's screen is opened again, there is no search.

#### Scenario: the title

- **WHEN** today is `2026-10-30`, there are today's "Coffee run" and "Lunch", and "coffee" is searched for on the expense list
- **THEN** there is only Coffee run's card

#### Scenario: a note

- **WHEN** today is `2026-10-30`, there are today's "Coffee run" and "Lunch", Lunch's note is "Window seat", and "window" is searched for on the expense list
- **THEN** there is only Lunch's card

#### Scenario: the category name

- **WHEN** today is `2026-10-30`, there are today's "Coffee run" and "Lunch", Coffee run's category is Food & Dining, Lunch's category is Shopping, and "shop" is searched for on the expense list
- **THEN** there is only Lunch's card

#### Scenario: an archived category

- **WHEN** there is "Lunch" of Shopping; after Shopping is archived, "shopping" is searched for on the expense list, and then "archived"
- **THEN** when "shopping" is searched for, there is Lunch's card; when "archived" is searched for, there are no cards

#### Scenario: the group name

- **WHEN** the name is "Taylor"; there are the personal expense "Coffee run", and Brisbane's "Dinner" and "Taxi", both dated today and added in that order, Taylor sharing each of them; "bris" is searched for on the expense list
- **THEN** from top to bottom are the cards of Taxi and Dinner, with no Coffee run

#### Scenario: a group's screen

- **WHEN** Brisbane has "Dinner" and "Taxi"; "taxi" is searched for on Brisbane's screen, and then the text is changed to "brisbane"
- **THEN** when "taxi" is searched for, there is only Taxi's card; when it is changed to "brisbane", the cards of Dinner and Taxi are both there

#### Scenario: ignoring case

- **WHEN** there are "Coffee run" and "CAFÉ latte"; "COFFEE" is searched for, and then "café"
- **THEN** there is only Coffee run's card and only CAFÉ latte's card, respectively

#### Scenario: accents

- **WHEN** there is "CAFÉ latte", and "cafe" is searched for
- **THEN** there are no cards

#### Scenario: whole and continuous

- **WHEN** there is "Coffee run"; "coffee run" is searched for, and then "run coffee"
- **THEN** when "coffee run" is searched for, there is its card; when "run coffee" is searched for, there are no cards

#### Scenario: leading and trailing spaces

- **WHEN** today is `2026-10-30`, there are today's "Coffee run" and "Lunch", and "  coffee " is searched for on the expense list; or the search field has only three spaces
- **THEN** when "  coffee " is searched for, there is only Coffee run's card; with only spaces, the screen is not searching, and it is the same as with no search: the period row is "October 2026", the cards of Lunch and Coffee run are both there, and there is no count

#### Scenario: amounts not compared

- **WHEN** there are "Coffee run" of 8.75 USD and "Table 875" of 12.00 USD; "8.75" is searched for, and then "875"
- **THEN** when "8.75" is searched for, there are no cards; when "875" is searched for, there is only Table 875's card

#### Scenario: whatever the period

- **WHEN** today is `2026-10-30`; there are "Coffee run" dated `2026-10-01` and "Coffee beans" dated `2025-10-15`, and "coffee" is searched for while the period is October 2026
- **THEN** the cards from top to bottom are Coffee run, Coffee beans

#### Scenario: in the sort order

- **WHEN** there are "Coffee run" dated `2026-10-01` and "Coffee beans" dated `2025-10-15`, and while the expense list's sort order is Oldest First, "coffee" is searched for
- **THEN** the cards from top to bottom are Coffee beans, Coffee run

#### Scenario: a group expense that does not involve you

- **WHEN** the name is "Taylor", and Brisbane has "Taxi", paid by Casey and shared only by Blake; "taxi" is searched for on the expense list, and then "taxi" is searched for on Brisbane's screen
- **THEN** the expense list has no cards; Brisbane's screen has Taxi's card

#### Scenario: an expense in the trash

- **WHEN** after "Coffee run" is moved to the trash, "coffee" is searched for
- **THEN** there is no card of Coffee run

#### Scenario: ending the search

- **WHEN** today is `2026-10-30`, and there are today's "Coffee run" and "Lunch"; while the period is October 2026, "coffee" is searched for, and then the search ends; or the search field's text is cleared
- **THEN** in either case, only the cards of October 2026 are left, those of Lunch and Coffee run

#### Scenario: adding an expense while searching

- **WHEN** today is `2026-10-30`, and there is today's "Coffee run"; while "coffee" is searched for, "Coffee beans" dated `2025-12-20` and "Lunch" dated `2026-09-12` are added in that order
- **THEN** after Coffee beans is added, the cards from top to bottom are Coffee run, Coffee beans, and the count is "2 items"; after Lunch is added, the cards and the count are unchanged, Coffee run, Coffee beans and "2 items"; after the search ends, the period row is "September 2026", with only Lunch's card

#### Scenario: tapping Undo while searching

- **WHEN** today is `2026-10-30`, the period is October 2026, and there are today's "Coffee run" and "Coffee beans" dated `2025-12-20`; while "coffee" is searched for, Coffee beans is moved to the trash, and then "Undo" is tapped in the Undo message
- **THEN** after the move to the trash, there is only Coffee run's card, and the count is "1 item"; after Undo is tapped, the search is still there, the cards from top to bottom are Coffee run, Coffee beans, and the count is "2 items"; after the search ends, the period row is "December 2025", with only Coffee beans' card

#### Scenario: opening the details screen and going back

- **WHEN** today is `2026-10-30`, there are today's "Coffee run" and "Lunch", "coffee" is searched for on the expense list, Coffee run's card is tapped, and then the user goes back from the details screen
- **THEN** the expense list still has only the cards that match "coffee": Coffee run's

#### Scenario: each screen's own search

- **WHEN** "coffee" is searched for on the expense list, and then the user goes to Brisbane's screen
- **THEN** Brisbane's screen is not searching

#### Scenario: a group not found

- **WHEN** the app is opened with `/groups/00000000-0000-4000-8000-000000000000`
- **THEN** the header has no search

#### Scenario: applying a filter

- **WHEN** today is `2026-10-30`; there are today's "Coffee run" of Food & Dining, "Coffee beans" of Food & Dining dated `2025-10-15`, and today's "Coffee mug" of Shopping; while the filter is Food & Dining under Category, "coffee" is searched for
- **THEN** the cards from top to bottom are Coffee run, Coffee beans, with no Coffee mug; the capsule row is above the cards, and the Category capsule is "Food & Dining"

#### Scenario: changing the filter while searching

- **WHEN** today is `2026-10-30`; there are today's "Coffee run" of Food & Dining, "Coffee beans" of Food & Dining dated `2025-10-15`, and today's "Coffee mug" of Shopping; while the filter is Food & Dining under Category, "coffee" is searched for; then "Food & Dining" is tapped again under Category on Filters, deselecting it
- **THEN** the cards of the three expenses are all there, there is no capsule row, and the search text is unchanged, "coffee"

#### Scenario: a group's screen applying a filter

- **WHEN** Brisbane has "Dinner", paid by Taylor, and "Dinner for two", paid by Casey; while the filter is Casey under Paid by, "dinner" is searched for on Brisbane's screen
- **THEN** there is only Dinner for two's card

### Requirement: LEDGER-126.2 While searching, the period and the total make way, and that line shows the count

WHILE the expense list or a group's screen is searching (LEDGER-125.2), the mobile app SHALL not show the period row (LEDGER-108.2), the custom range's From and To (LEDGER-112.2), the total above the list (LEDGER-35.6, GROUPS-68.9), your net (GROUPS-69.6) or the message for a period with no expenses (LEDGER-116.3), and instead show the count of the expenses listed, "<count> items", or "1 item" when there is only one, on the first date line (LEDGER-122.5), to the left of the sort button; like the whole period's count of cards, the count is shown in the phone region's number format (LEDGER-35.6): 1,000 expenses are "1,000 items" in the United States and "1.000 items" in Germany; it counts every expense that matches the search and also passes the filter (LEDGER-125.2), the same when there are many results and the list draws only the cards on and near the screen (LEDGER-118.2). The capsule row does not make way: when there is a filter, it shows above that line as usual (LEDGER-133.2). On a group's screen, the large title, the archived group's message and "Restore Group" show as usual. After the search ends, all these show for this screen's period (LEDGER-107.2), and that line no longer has the search's count; when this screen has a filter, the count it shows is LEDGER-137.1's.

#### Scenario: the expense list

- **WHEN** today is `2026-10-30`, there are today's "Coffee run" and "Lunch", and "Coffee beans" on `2025-10-15`, and "coffee" is searched for on the expense list
- **THEN** there is no period row and no total; on the first card's date line, to the right of the date, from left to right, are "2 items" and the sort button

#### Scenario: one expense

- **WHEN** today is `2026-10-30`, there are today's "Coffee run" and "Lunch", and "Coffee beans" on `2025-10-15`, and "coffee" is searched for on the expense list; then the text is changed to "lunch"
- **THEN** that line is "1 item" and the sort button

#### Scenario: after the search ends

- **WHEN** today is `2026-10-30`, there are today's "Coffee run" of 8.75 USD and "Lunch" of 12.50 USD, and "Coffee beans" on `2025-10-15`, and "coffee" is searched for on the expense list; then the search ends
- **THEN** the period row is "October 2026", the total is the sum of today's two expenses, "$21.25", and the first date line has only the date and the sort button

#### Scenario: a custom range

- **WHEN** while the period is a custom range, "coffee" is searched for
- **THEN** there is no period row, and no From and To

#### Scenario: a group's screen

- **WHEN** the name is "Taylor", Brisbane has Taylor, Casey and Blake, and its expenses are "Dinner", 60.00 USD, paid by Taylor and split equally between the three of them, and "Taxi", 25.00 USD, paid by Casey and shared only by Blake, and "dinner" is searched for on Brisbane's screen
- **THEN** there is no period row "Group Total", no total "$85.00" and no "You're owed: $40.00"; that line is "1 item" and the sort button, with Dinner's card below it; after the search ends, these three all come back

#### Scenario: an archived group

- **WHEN** the screen of Brisbane, which has "Dinner" and "Taxi" and is archived, is opened from Archived Groups, and "dinner" is searched for
- **THEN** the read-only message and "Restore Group" are still there, below them are "1 item" and the sort button, and below that is Dinner's card

#### Scenario: many results

- **WHEN** today is `2026-11-18`, there are 300 personal expenses, "Expense 1" to "Expense 300", added in that order, Expense 300 dated today and each one day earlier than the next, and "expense" is searched for on the expense list
- **THEN** that line is "300 items"; fewer than 300 cards are drawn, in order downward from the top, with none skipped in between

#### Scenario: 1,000 or more

- **WHEN** there are 1,000 expenses whose titles all contain "expense", and "expense" is searched for
- **THEN** when the phone's first preferred language and region are English (United States), that line is "1,000 items"; when the region set on the phone is Germany, it is "1.000 items"

#### Scenario: with a filter

- **WHEN** today is `2026-10-30`, there are today's "Coffee run" of Food & Dining, "Coffee beans" of Food & Dining on `2025-10-15` and today's "Coffee mug" of Shopping, and "coffee" is searched for while the filter is Food & Dining under Category
- **THEN** from top to bottom are the capsule row, the first date line (with "2 items" and the sort button on its right) and the cards; there is no period row and no total

#### Scenario: ending the search with a filter

- **WHEN** today is `2026-10-30`, there are today's "Coffee run", "Coffee beans" and "Lunch" of Food & Dining, added in that order, and "Shoes" of Shopping, Food & Dining is selected under Category, "coffee" is searched for, and then the search ends
- **THEN** while searching, that line is "2 items"; after the search ends, it is "3 items", and the cards from top to bottom are Lunch, Coffee beans, Coffee run

### Requirement: LEDGER-127.2 Explains when a search has no results

WHILE the expense list or a group's screen is searching, and this screen has expenses it can list but not one of them is listed (LEDGER-125.2), the mobile app SHALL show, in the cards' place, the title "No Results for “<search text>”", where <search text> is the text in the search field, trimmed, in the case the user typed. Without a filter, below the title is "Check the spelling or try a new search."; with a filter, below the title is "Filters are on too. Check the spelling, or clear the filters to search every expense.", and below that a button with the accessibility label "Clear Filters", which, when tapped, removes this screen's filter (LEDGER-139.1), leaving the search unchanged. Then there are no cards and no first date line (LEDGER-122.5); with a filter, the capsule row is still there. When this screen has no expenses it can list at all, what shows while searching is still "No expenses to display. Add a personal expense or get involved in a group expense." (LEDGER-32.2) or "No expenses in this group yet." (GROUPS-20.2), not this message.

#### Scenario: no results

- **WHEN** there is "Coffee run", and "Pizza " is searched for on the expense list
- **THEN** the title is "No Results for “Pizza”", and below it is "Check the spelling or try a new search."; there are no cards, no sort button and no count, and no period row and no total

#### Scenario: results once the text is changed

- **WHEN** there is "Coffee run", and "Pizza " is searched for on the expense list; then the text is changed to "coffee"
- **THEN** the message disappears, and there is Coffee run's card

#### Scenario: a group's screen

- **WHEN** Brisbane has "Dinner", and "pizza" is searched for on Brisbane's screen
- **THEN** the title is "No Results for “pizza”", there are no cards, and there is no "No expenses in this group yet."

#### Scenario: no expenses at all

- **WHEN** on first launch, "pizza" is searched for on the expense list; or "pizza" is searched for on the screen of Brisbane, which has no expenses yet
- **THEN** the expense list shows "No expenses to display. Add a personal expense or get involved in a group expense.", Brisbane's screen shows "No expenses in this group yet.", and neither has "No Results for"

#### Scenario: with a filter

- **WHEN** there are "Coffee run" of Food & Dining and "Shoes" of Shopping, and "coffee" is searched for while the filter is Shopping under Category
- **THEN** below the capsule row are the title "No Results for “coffee”", "Filters are on too. Check the spelling, or clear the filters to search every expense." and the button "Clear Filters", and there is no "Check the spelling or try a new search."

#### Scenario: tapping Clear Filters

- **WHEN** there are "Coffee run" of Food & Dining and "Shoes" of Shopping, and "coffee" is searched for while the filter is Shopping under Category; then "Clear Filters" is tapped
- **THEN** the capsule row and the message disappear, there is Coffee run's card, and that line is "1 item"; the search text is still "coffee"

#### Scenario: with a filter, but the text is the problem

- **WHEN** there are "Coffee run" of Food & Dining and "Shoes" of Shopping, "pizza" is searched for while the filter is Shopping under Category, and "Clear Filters" is tapped
- **THEN** before the tap, below the title is "Filters are on too. Check the spelling, or clear the filters to search every expense."; after the tap, it is still "No Results for “pizza”", with "Check the spelling or try a new search." below it, and there is no "Clear Filters"

### Requirement: LEDGER-128.1 (e2e) Typing in the header's search field searches

WHERE iOS 26 or later, WHEN the user taps the search button with the accessibility label "Search" in the header of the expense list or a group's screen, the mobile app SHALL expand the system's search field in the header and bring up the keyboard, with the placeholder "Search"; with each character the user types, the list changes as LEDGER-125.2 to LEDGER-127.2 say; tapping the close button with the accessibility label "Close" beside the search field ends the search, the keyboard is dismissed, and the list shows this screen's period (LEDGER-107.2).

#### Scenario: typing

- **WHEN** on iOS, there are today's "Lunch" and "Coffee", and "Lunch box" on day 15 of last month, "Search" is tapped on the expense list, and "lunch" is typed
- **THEN** the list is "2 items", the sort button, and the cards of Lunch and Lunch box, with no card for Coffee and no period row or total

#### Scenario: no results

- **WHEN** on iOS, there are today's "Lunch" and "Coffee", and "Lunch box" on day 15 of last month, "Search" is tapped on the expense list, and "lunch" is typed; then "x" is typed too
- **THEN** "No Results for “lunchx”" and "Check the spelling or try a new search." show, with no cards and no sort button

#### Scenario: closing

- **WHEN** on iOS, there are today's "Lunch" and "Coffee", and "Lunch box" on day 15 of last month, "Search" is tapped on the expense list, and "lunch" is typed; then "Close" is tapped
- **THEN** the period row comes back, showing this month; there are the cards of Lunch and Coffee, and no card for Lunch box

#### Scenario: a group's screen

- **WHEN** on iOS, "Search" is tapped on the screen of Brisbane, which has "Dinner" and "Taxi", and "taxi" is typed
- **THEN** the list is "1 item" and Taxi's card, with no card for Dinner, no total of "Group Total", and not your net

### Requirement: LEDGER-148.1 (e2e) When the search text changes or the search ends, the list shows from the top

WHEN the expense list or a group's screen is searching (LEDGER-125.2) and the search text changes, including the first character typed when the search starts, the mobile app SHALL show the search results from the top, wherever the list was scrolled to before: the count on the first date line (LEDGER-126.2) and the first card are in view. WHEN the search ends or the text is cleared, the mobile app SHALL show this screen's period from the top, as when this screen has just been opened, wherever the search results were scrolled to, and whether or not the period changed while searching (LEDGER-117.2, LEDGER-146.2): the period row, the total above the list and the top card are in view.

#### Scenario: searching after scrolling down

- **WHEN** on iOS, this month, last month and the month before that each have 12 personal expenses with "Month" in their titles, and no other expense matches "month"; the expense list is scrolled down until the period row is out of view, "Search" is tapped, and "month" is typed
- **THEN** the search results show from the top, with "36 items" in view

#### Scenario: ending the search after scrolling the results

- **WHEN** on iOS, this month, last month and the month before that each have 12 personal expenses with "Month" in their titles, and no other expense matches "month"; the expense list is scrolled down until the period row is out of view, "Search" is tapped, and "month" is typed; then the search results are scrolled down until "36 items" is out of view, and "Close" is tapped
- **THEN** the list is at the top, with the period row "<this month>" and the total above the list in view

#### Scenario: a group's screen

- **WHEN** on iOS, Brisbane's 24 expenses all have "card" in their titles, 12 in each of this month and last month; Brisbane's screen is opened and scrolled down until the period row is out of view, "Search" is tapped, "card" is typed, the search results are scrolled down, and then "Close" is tapped
- **THEN** after typing, "24 items" is in view; after "Close" is tapped, the period row "Group Total" and the total are in view

### Requirement: LEDGER-129.1 The filter's conditions

The mobile app SHALL give the expense list and each group's screen a filter of its own, the cards being only the expenses that pass the filter (LEDGER-31.5, LEDGER-64.5, GROUPS-61.7): an expense passes only when it matches every condition that is on, and when several options of one condition are selected, matching one of them is enough. The conditions are the following. Category: on when one or more category names are selected; an expense matches when its category's current name is exactly the same as one of them; an archived category is compared by its name too, without "(Archived)"; on the expense list, categories with exactly the same name in different ledgers are one option. Ledger, only on the expense list: on when one or more ledgers are selected, a ledger being the personal space or a group; an expense matches when it belongs to one of them. Paid by, only on a group's screen: on when one or more payers are selected; an expense matches when its payments include one of them. Paid by Me, only on the expense list: a switch; when it is on, only expenses whose payments include one of your participants match, that is, personal expenses and the group expenses you paid. Amount: on when Min or Max has a number (LEDGER-131.1); only expenses whose card amount's number (LEDGER-121.1) is not less than Min and not greater than Max match, and when only one side has a number, only that side limits; only the numbers are compared, with no regard to currency and no conversion; when Min or Max has more decimal places than an expense's currency, the values are still compared, so Min "8.5" keeps 9 JPY and blocks 8 JPY, and Max "8.5" keeps 8 JPY and blocks 9 JPY; when Min is greater than Max, no expense matches. Currency: on when a currency is selected; an expense matches only when its currency is that one. Category, Ledger and Paid by can have several options selected; Currency can have only one. The filter and the period work together: when not searching, the cards are the expenses whose date is in the period and that pass the filter; for searching, see LEDGER-125.2. The sort order is not a filter (LEDGER-122.5).

#### Scenario: one category

- **WHEN** "Coffee run" of Food & Dining, "Shoes" of Shopping and "Train" of Travel, all dated today, are added in that order, and "Shopping" is selected under Category in the expense list's Filters
- **THEN** the only card is Shoes's

#### Scenario: two categories

- **WHEN** "Coffee run" of Food & Dining, "Shoes" of Shopping and "Train" of Travel, all dated today, are added in that order, and "Shopping" is selected under Category in the expense list's Filters; then "Travel" is also selected under Category
- **THEN** the cards from top to bottom are Train, Shoes, and there is no Coffee run

#### Scenario: categories with the same name in different ledgers

- **WHEN** the name is "Taylor", the personal "Coffee run" of Food & Dining, Brisbane's "Dinner" of Food & Dining and Brisbane's "Taxi" of Transportation, all dated today, are added in that order, with Taylor sharing each of them, and "Food & Dining" is selected under Category on the expense list
- **THEN** Category's list has only one Food & Dining option; the cards from top to bottom are Dinner, Coffee run

#### Scenario: an archived category

- **WHEN** there are "Shoes" of Shopping and "Coffee run" of Food & Dining, both dated today, and after Shopping is archived, "Shopping" is selected under Category
- **THEN** the only card is Shoes's, and the category on the card is "Shopping (Archived)"

#### Scenario: ledgers

- **WHEN** the name is "Taylor", the personal expense "Coffee run", Brisbane's "Dinner" and Tokyo's "Sushi", all dated today, are added in that order, with Taylor sharing each of them, and "Personal" and then "Tokyo" are selected under Ledger on the expense list
- **THEN** with only Personal selected, the only card is Coffee run's; with the two both selected, the cards from top to bottom are Sushi, Coffee run

#### Scenario: payers

- **WHEN** the name is "Taylor", Brisbane has, in this order, "Dinner" paid by Taylor, "Taxi" paid by Casey and "Hotel" paid by Blake, and "Casey" and then "You" are selected under Paid by on Brisbane's screen
- **THEN** with only Casey selected, the only card is Taxi's; with the two both selected, the cards from top to bottom are Taxi, Dinner

#### Scenario: Paid by Me

- **WHEN** the name is "Taylor", the personal expense "Coffee run", Brisbane's "Dinner", paid by Taylor, and "Taxi", paid by Casey with Taylor sharing, all dated today, are added in that order, and Paid by Me is turned on on the expense list
- **THEN** the cards from top to bottom are Dinner, Coffee run

#### Scenario: paying together with others counts too

- **WHEN** the name is "Taylor", "Hotel", paid by Casey and Taylor together, and "Taxi", paid by Blake with Taylor sharing, both dated today, are added to Brisbane in that order, and Paid by Me is turned on on the expense list
- **THEN** the only card is Hotel's; on Brisbane's screen, with "Casey" selected under Paid by in Filters, the only card is also Hotel's, with "You" selected, it is also only Hotel's, and with "Blake" selected, it is only Taxi's

#### Scenario: the amount, Min and Max included

- **WHEN** "A" of 8.75 USD, "B" of 10.00 USD, "C" of 50.00 USD and "D" of 50.01 USD, all dated today, are added in that order, and Min is "10" and Max is "50"
- **THEN** the cards from top to bottom are C, B

#### Scenario: only one side

- **WHEN** "A" of 8.75 USD, "B" of 10.00 USD, "C" of 50.00 USD and "D" of 50.01 USD, all dated today, are added in that order, and Min is "10" and Max is "50", and then Max is cleared; or Min is cleared and Max is changed to "10"
- **THEN** with only Min "10", the cards from top to bottom are D, C, B; with only Max "10", they are B, A

#### Scenario: regardless of currency

- **WHEN** there are "Ramen" of 500 JPY ("¥500"), "Coffee run" of 875 USD ("$8.75") and "Gum" of 30 AUD ("A$0.30"), all dated today, and Min is "100"
- **THEN** the only card is Ramen's

#### Scenario: more decimal places than the currency

- **WHEN** there are "A" of 8 JPY and "B" of 9 JPY, both dated today, and Min is "8.5"; then Min is cleared and Max is changed to "8.5"
- **THEN** while Min is "8.5", the only card is B's; while Max is "8.5", the only card is A's

#### Scenario: the expense list by your share

- **WHEN** the name is "Taylor", Brisbane has "Dinner" of 60.00 USD, paid by Casey and split equally between Taylor, Casey and Blake, and the expense list's Min is "50"; or the Min of Brisbane's screen is "50"
- **THEN** the expense list has no card for Dinner, whose card amount there is "$20.00"; Brisbane's screen has it, with the card amount "$60.00"

#### Scenario: Min greater than Max

- **WHEN** there are expenses of 8.75 USD and 50.00 USD, and Min is "50" and Max is "10"
- **THEN** there are no cards

#### Scenario: currency

- **WHEN** there are "Ramen" of 500 JPY and "Coffee run" of 875 USD, both dated today, and "JPY" is selected under Currency
- **THEN** the only card is Ramen's

#### Scenario: several conditions

- **WHEN** there are "Coffee run" of Food & Dining, 8.75 USD, "Dinner" of Food & Dining, 60.00 USD, and "Socks" of Shopping, 5.00 USD, all dated today, "Food & Dining" is selected under Category, and Max is "10"
- **THEN** the only card is Coffee run's

#### Scenario: with the period

- **WHEN** today is `2026-10-30`, there are "Shoes" of Shopping on `2026-10-01`, "Hat" of Shopping on `2026-09-30` and "Lunch" of Food & Dining on `2026-10-02`, the period is October 2026, and "Shopping" is selected under Category
- **THEN** the only card is Shoes's; when the period is changed to September 2026, the only card is Hat's, and Category is still Shopping

#### Scenario: the two screens each have a filter of their own

- **WHEN** "Shopping" is selected under Category on the expense list, and then Brisbane's screen is opened
- **THEN** Brisbane's screen has no filter; back on the Expenses tab, the expense list's Category is still Shopping

### Requirement: LEDGER-130.1 The conditions' options

The mobile app SHALL have the lists of Category, Ledger, Paid by and Currency list the options that the expenses this screen can list use, regardless of the period, the search and the other conditions, and in addition only the options selected in this screen's filter: Category's are the current names of these expenses' categories, each name listed once, sorted by name from A to Z, ignoring case; Ledger's are the ledgers these expenses belong to, the personal space being "Personal" and first, followed by the groups' current names, sorted by name from A to Z, archived groups listed too; Paid by's are these expenses' payers, you being "You" and first, followed by the others' current names, a former member being the name stored for them, sorted by name from A to Z; Currency's are these expenses' currency codes, sorted by code, with an extra option "All" at the very top, which, when selected, means no limit on currency. When a name has characters other than A to Z, it is sorted by the sorting rules of the language and region the app uses for display (English with the phone's region, LEDGER-40.2), ignoring case, with an accented letter sorted near its unaccented letter: for example, "Éclair" comes before "Eggs" and after "Dinner". For an option selected in this screen's filter that no expense the screen can list uses (LEDGER-141.2), the mobile app SHALL list it in its list in the same order, marked as selected, so that the user can deselect it: for Category, it is the selected name, for Ledger and Paid by, that group's and that person's current name, and for Currency, that code; once the user deselects it, the list does not have it the next time it is opened. WHILE the expenses this screen can list use fewer than two currencies, and no currency is selected under Currency, the mobile app SHALL have no Currency condition: Filters has no row for it, and the capsule row has no capsule for it; while a currency is selected under Currency, the condition is always there, and only after "All" is selected does the number of currencies used decide.

#### Scenario: categories

- **WHEN** there are "Shoes" of Shopping, "Coffee run" of Food & Dining and "Train" of Travel, and the expense list's Category list is opened
- **THEN** in order, it has "Food & Dining", "Shopping" and "Travel"; Health, which no expense uses, is not in it

#### Scenario: whatever the period

- **WHEN** today is `2026-10-30`, Travel's only expense is "Train" on `2026-09-12`, and the period is October 2026
- **THEN** Category's list has "Travel"

#### Scenario: the same name listed once

- **WHEN** the category of the personal "Coffee run" and that of Brisbane's "Dinner" are named Food & Dining
- **THEN** the expense list's Category list has only one "Food & Dining" option

#### Scenario: accented letters

- **WHEN** the categories expenses use are "Eggs", "Éclair" and "Dinner"
- **THEN** Category's list from top to bottom is Dinner, Éclair, Eggs

#### Scenario: ledgers

- **WHEN** the name is "Taylor", there are the personal expense "Coffee run", and Tokyo's "Sushi" and Brisbane's "Dinner", with Taylor sharing each of them, and Osaka has only "Bus", paid by Casey and shared by Blake
- **THEN** Ledger's list is, in order, "Personal", "Brisbane" and "Tokyo", without Osaka

#### Scenario: no personal expenses

- **WHEN** the name is "Taylor", and there is only Brisbane's "Dinner", with Taylor sharing it
- **THEN** Ledger's list has only "Brisbane"

#### Scenario: an archived group

- **WHEN** the name is "Taylor", there are the personal expense "Coffee run", and Tokyo's "Sushi" and Brisbane's "Dinner", with Taylor sharing each of them, and Osaka has only "Bus", paid by Casey and shared by Blake, and then Tokyo is archived
- **THEN** Ledger's list still has "Tokyo"

#### Scenario: payers

- **WHEN** the name is "Taylor", Brisbane has "Taxi", paid by Casey, and "Dinner", paid by Taylor, and Blake has paid for nothing
- **THEN** Paid by's list on Brisbane's screen is, in order, "You" and "Casey"

#### Scenario: everyone who paid together is listed

- **WHEN** the name is "Taylor", Brisbane has only one expense, Dinner, whose payments are Casey and Taylor, in that order, and Blake has paid for nothing
- **THEN** Paid by's list on Brisbane's screen is, in order, "You" and "Casey"

#### Scenario: a former member

- **WHEN** the name is "Taylor", Brisbane has "Taxi", paid by Casey, and "Dinner", paid by Taylor, and Blake has paid for nothing, and then Casey, who paid for Taxi, is removed from Brisbane
- **THEN** Paid by's list still has "Casey"

#### Scenario: currency

- **WHEN** there is one expense in each of USD, JPY and AUD, and Currency's list is opened
- **THEN** in order, it is "All", "AUD", "JPY" and "USD", and only All is marked as selected

#### Scenario: only one currency

- **WHEN** every expense is in USD, and Paid by Me is turned on
- **THEN** Filters has no Currency row, and the capsule row has no Currency capsule

#### Scenario: those in the trash do not count

- **WHEN** there are "Coffee run" in USD and "Ramen" in JPY, and Ramen is moved to the trash
- **THEN** Filters has no Currency row

#### Scenario: selected but used by no expense

- **WHEN** Shopping's only expense is "Shoes", there is also "Coffee run" of Food & Dining, Shopping is selected under Category, Shoes is moved to the trash, and Category's list in Filters is opened
- **THEN** the list is Food & Dining, Shopping, and only Shopping is marked as selected

#### Scenario: after deselecting

- **WHEN** Shopping's only expense is "Shoes", there is also "Coffee run" of Food & Dining, Shopping is selected under Category, Shoes is moved to the trash, and Category's list in Filters is opened; then "Shopping" is tapped to deselect it, and the list is closed and opened again
- **THEN** the list has only Food & Dining

#### Scenario: only one currency left, but selected

- **WHEN** there are "Ramen" in JPY and "Coffee run" in USD, USD is selected under Currency, and Coffee run is moved to the trash
- **THEN** Filters still has the row "Currency, USD", the capsule row's last capsule is still "USD", and its list is All, JPY, USD, with only USD marked as selected; after "All" is selected, Filters has no Currency row, and there is no capsule row

### Requirement: LEDGER-131.1 Setting the conditions on Filters

The mobile app SHALL put on Filters (LEDGER-109.2), below Date and a custom range's From and To, one row for each condition, in this order: a row with the accessibility label "Category, <value>"; on the expense list "Ledger, <value>", and on a group's screen "Paid by, <value>"; on the expense list, also a switch with the accessibility label "Paid by Me"; a row labeled "Amount", holding, from left to right, a number field with the accessibility label "Lowest amount" and the placeholder "Min", "–", and a number field with the accessibility label "Highest amount" and the placeholder "Max", each with a keyboard of digits and a decimal point; and, when there is the Currency condition (LEDGER-130.1), a row with the accessibility label "Currency, <value>". When nothing is chosen, <value> is, in that order, "Any", "All", "Anyone" and "All"; when one option is chosen, it is that option's name; when several are chosen, it is "<count> Categories", "<count> Ledgers" or "<count> Payers". Tapping the Category, Ledger, Paid by or Currency row opens a list titled the same as that row's label, listing this condition's options (LEDGER-130.1), with those chosen marked as selected: in the Category, Ledger and Paid by lists, tapping an option chooses it or deselects it, and the list does not close; in the Currency list, tapping an option chooses it and closes the list. These lists are like the expense form's lists: on iOS a system menu that pops up from that row, and on Android a sheet, which has "Done" in the header when several options can be chosen, and "Cancel" for Currency (LEDGER-100.3, LEDGER-101.3). Each time a condition changes, including each time an amount field's text changes, this screen at once shows what the new filter lets through, and Filters stays open. When an amount field's text, trimmed and converted as in LEDGER-19.1, consists only of digits and at most one "." and has at least one digit, it is that side's number; otherwise that side has no number. The remembered filter and saved filters (LEDGER-140.2, LEDGER-143.3) store the text so converted, the side with no number being empty: each time Filters opens, the amount fields hold the stored text.

#### Scenario: the expense list's Filters

- **WHEN** today is `2026-10-30`, there are personal expenses and Brisbane's expenses, all in USD, and "Filters" is tapped on the expense list
- **THEN** Filters has, from top to bottom, "Date, This Month", "Category, Any", "Ledger, All", the switch "Paid by Me", off, the two empty fields of Amount, "Lowest amount" and "Highest amount", "Save Current Filter…" and "Clear Filters"; there is no Currency, and no Paid by

#### Scenario: a group's screen's Filters

- **WHEN** "Filters" is tapped on Brisbane's screen, which has expenses, all in USD
- **THEN** Filters has, from top to bottom, "Date, All Time", "Category, Any", "Paid by, Anyone" and the two fields of Amount; there is no Ledger or Paid by Me

#### Scenario: choosing a category

- **WHEN** there are "Coffee run" of Food & Dining, "Shoes" of Shopping and "Train" of Travel, all dated today, and on Filters "Category, Any" is tapped, then "Shopping"
- **THEN** the list is still open, with Shopping marked as selected; the row is "Category, Shopping", and the expense list behind Filters has only Shoes's card

#### Scenario: choosing two, then deselecting one

- **WHEN** there are "Coffee run" of Food & Dining, "Shoes" of Shopping and "Train" of Travel, all dated today, and on Filters "Category, Any" is tapped, then "Shopping"; next, "Travel" is tapped, then "Shopping"
- **THEN** after Travel is tapped, the row is "Category, 2 Categories"; after Shopping is then tapped, it is "Category, Travel", and Shopping is no longer marked as selected

#### Scenario: ledgers and payers

- **WHEN** "Personal" and "Brisbane" are chosen in the expense list's Ledger; or "Casey" is chosen in Paid by on Brisbane's screen, then "You"
- **THEN** the rows are, respectively, "Ledger, 2 Ledgers"; and "Paid by, Casey", then "Paid by, 2 Payers"

#### Scenario: Paid by Me

- **WHEN** the name is "Taylor", there are the personal expense "Coffee run" and Brisbane's "Taxi", paid by Casey with Taylor sharing, both dated today, and "Paid by Me" is turned on in the expense list's Filters
- **THEN** the switch is on, and the expense list behind Filters has only the expenses you paid: there is Coffee run's card, and no Taxi

#### Scenario: each change of the amount

- **WHEN** there are "Coffee run" of 8.75 USD and "Dinner" of 60.00 USD, both dated today, and "1" and then "10" are typed in Lowest amount
- **THEN** while the text is "1", the cards of the two expenses are both there; when it is "10", only Dinner's is, and Filters is still open

#### Scenario: full-width digits and a comma

- **WHEN** there are "A" of 12.00 USD and "B" of 13.00 USD, both dated today, and the expense list's Lowest amount is "１２，５"
- **THEN** the only card is B's

#### Scenario: not a number

- **WHEN** Lowest amount is "1.2.3", "." or "abc"
- **THEN** this side has no number; when Highest amount has no number either, there is no filter

#### Scenario: opening Filters again

- **WHEN** "１２，５" is typed in Lowest amount and "abc" in Highest amount, "Done" is tapped, and Filters is opened again
- **THEN** Lowest amount is "12.5", and Highest amount is empty

#### Scenario: currency

- **WHEN** there are JPY and USD expenses, and "Currency, All" is tapped, then "JPY", then "Currency, JPY", then "All"
- **THEN** after JPY is tapped, the list closes, and the row is "Currency, JPY"; after All is tapped, it is "Currency, All"

#### Scenario: Android's lists

- **WHEN** on Android, "Category, Any" is tapped on Filters, "Shopping" is chosen, and then "Done" is tapped; or "Currency, All" is tapped, then "Cancel"
- **THEN** the Category list is a sheet titled "Category" with "Done" in the header, the sheet stays open after the choice, and Done goes back to Filters, which shows "Category, Shopping"; the Currency list is a sheet titled "Currency" with "Cancel" in the header, and after Cancel is tapped, the row is still "Currency, All"

### Requirement: LEDGER-132.1 The header's filter action is on when there is a filter

WHILE the expense list or a group's screen has a filter, the mobile app SHALL make the filter action in that screen's header on (SHELL-72.2): its icon is in the accent color, and its accessibility label is "Filters, on"; when there is no filter, the icon is not in the accent color, and the accessibility label is "Filters". The period, the sort order and searching do not turn it on.

#### Scenario: with a filter

- **WHEN** "Paid by Me" is turned on in the expense list's Filters, then "Done" is tapped
- **THEN** the header's filter action has the accessibility label "Filters, on", and its icon is in the accent color

#### Scenario: after clearing

- **WHEN** next, Filters is opened, "Clear Filters" is tapped, and then "Done"
- **THEN** the accessibility label is "Filters", and the icon is not in the accent color

#### Scenario: the period, the sort order and searching do not count

- **WHEN** the expense list's period is changed to last month and its sort order to Oldest First, and then "coffee" is searched for
- **THEN** the accessibility label is "Filters" each time, and the icon is not in the accent color

#### Scenario: each screen on its own

- **WHEN** while the expense list has a filter, Brisbane's screen, which has no filter, is opened
- **THEN** Brisbane's header has "Filters", and the icon is not in the accent color

### Requirement: LEDGER-133.2 Shows the capsule row when there is a filter

WHILE the expense list or a group's screen has a filter, the mobile app SHALL show the capsule row above the cards: it is below the total above the list (LEDGER-35.6), on a group's screen below your net (GROUPS-69.6), and above the first date line (LEDGER-122.5); while searching, the period row, the total and your net are not shown (LEDGER-126.2), and the capsule row is still above that line; it scrolls with the cards. The capsule row is a row of capsules, one for each condition, from left to right: Category; the expense list's Ledger and Paid by Me, or a group's screen's Paid by; Amount; and Currency, when there is the Currency condition (LEDGER-130.1). Each capsule is in this place whether its condition is on or off; when they do not fit, the row can be scrolled left and right. When a condition is off, the capsule's text and its accessibility label are both the condition's name: "Category", "Ledger", "Paid by", "Paid by Me", "Amount" or "Currency". When a condition is on, the capsule's text is its value: for Category, Ledger and Currency, the value of their row on Filters (LEDGER-131.1); for Paid by, "Paid by <that person's name>" when one person is chosen, and "<count> Payers" when several are; for Amount, "<Min> – <Max>" when the two sides both have a number, "<Min> or more" when only Min has one, and "<Max> or less" when only Max has one, the numbers being the fields' text as converted in LEDGER-131.1; Paid by Me is still "Paid by Me". On iOS, a capsule that is off has a gray background and the normal text color, and one that is on is filled with the accent color, with white text. On Android, the capsules are Material 3 filter chips, looking like the filter chips of Android's built-in Contacts: one that is off has a transparent background, an outline and the normal text color, and one that is on has no outline, a light tone of the accent color as its background (a dark tone in dark appearance), and a text color that goes with that background; the colors are the app's, as in LEDGER-145.2. A capsule that is on has the accessibility label "<condition's name>, <value of the row on Filters>", and Amount's is "Amount, <capsule's text>"; Paid by Me's accessibility label does not change, and when it is on, the screen reader reads it as selected, and on Android as checked (Material's filter chip is a checkbox). WHEN the user taps the Paid by Me capsule, the mobile app SHALL turn Paid by Me off when it is on, and on when it is off. Tapping another capsule changes that condition in place: for iOS see LEDGER-134.1 and LEDGER-135.1, and for Android LEDGER-136.2 and LEDGER-150.1. WHILE this screen has no filter, the mobile app SHALL not show the capsule row; the one exception is while the Amount popup is open, the popup being a popover on iOS and a sheet on Android: when the user clears the fields in it and there is no other condition, the capsule row stays until the popup closes, and disappears then, when there is no filter (LEDGER-135.1, LEDGER-150.1). When the last condition is deselected in a capsule's menu, the capsule row does not wait for the menu to close: it disappears at once, and the menu closes with it (LEDGER-134.1, LEDGER-136.2).

#### Scenario: no filter

- **WHEN** the app is launched while there are expenses
- **THEN** the expense list has no capsule row

#### Scenario: the expense list

- **WHEN** there are personal expenses and Brisbane's expenses, all in USD, and "Paid by Me" is turned on in Filters, then "Done" is tapped
- **THEN** below the total and above the first date line is the capsule row, from left to right "Category", "Ledger", "Paid by Me" and "Amount"; only Paid by Me is in the colors of a capsule that is on (on iOS the accent color, with white text), and the screen reader reads it as selected (on Android, as checked); the other three are in the colors of a capsule that is off (on iOS a gray background)

#### Scenario: the value of Category

- **WHEN** next, "Shopping" is chosen in Category on Filters, then "Travel"
- **THEN** when only Shopping is chosen, the first capsule is "Shopping", on, with the accessibility label "Category, Shopping"; when the two are both chosen, it is "2 Categories", with the accessibility label "Category, 2 Categories"; it is still the first capsule

#### Scenario: the value of Ledger

- **WHEN** "Brisbane" is chosen in Ledger, then "Personal"
- **THEN** the capsule is "Brisbane", then "2 Ledgers", with the accessibility labels "Ledger, Brisbane" and "Ledger, 2 Ledgers"

#### Scenario: the value of Amount

- **WHEN** Min is "10" and Max is "50"; or only Min is "10"; or only Max is "50"
- **THEN** Amount's capsule is, respectively, "10 – 50", "10 or more" and "50 or less", with the accessibility labels, respectively, "Amount, 10 – 50", "Amount, 10 or more" and "Amount, 50 or less"

#### Scenario: currency

- **WHEN** there are JPY and USD expenses, and "JPY" is chosen in Currency
- **THEN** the last capsule of the capsule row is "JPY", on, with the accessibility label "Currency, JPY"; when All is chosen again and there is no other filter, the capsule row disappears

#### Scenario: a group's screen

- **WHEN** the name is "Taylor", Brisbane has "Dinner", paid by Taylor, and "Taxi", paid by Casey, and on Brisbane's screen "Casey" is chosen in Paid by, then "You", and then Casey is deselected
- **THEN** the capsule row is below your net, from left to right "Category", Paid by's capsule and "Amount"; Paid by's capsule is "Paid by Casey", "2 Payers" and "Paid by You", in that order, with the accessibility labels "Paid by, Casey", "Paid by, 2 Payers" and "Paid by, You", in that order

#### Scenario: tapping the Paid by Me capsule

- **WHEN** the name is "Taylor", the personal "Shoes" of Shopping, Brisbane's "Hat" of Shopping, paid by Casey with Taylor sharing, and the personal "Coffee run" of Food & Dining, all dated today, are added in that order; while the filter is Paid by Me and Shopping under Category, the "Paid by Me" capsule is tapped, then tapped once more
- **THEN** after the first tap, it is in the colors of a capsule that is off, the cards are all the Shopping expenses, from top to bottom Hat, Shoes, and the capsule row is still there; after the second tap, it is in the colors of a capsule that is on again

#### Scenario: removing the last condition

- **WHEN** the name is "Taylor", the personal expense "Coffee run" and Brisbane's "Taxi", paid by Casey with Taylor sharing, both dated today, are added in that order; while the filter is only Paid by Me, the "Paid by Me" capsule is tapped
- **THEN** the capsule row disappears, and the cards are all the expenses in the period, from top to bottom Taxi, Coffee run

#### Scenario: with no cards

- **WHEN** there is an expense of 8.75 USD, and Min is "100"
- **THEN** the capsule row is still there, and Amount's capsule is "100 or more"

#### Scenario: while searching

- **WHEN** there are "Shoes" of Shopping and "Coffee run" of Food & Dining, and "shoes" is searched for while the filter is Shopping under Category
- **THEN** this screen has, from top to bottom, the capsule row, the first date line (with the count and the sort button on its right) and the cards

### Requirement: LEDGER-134.1 (e2e) On iOS, the Category, Ledger, Paid by and Currency capsules are system menus

WHERE iOS, the mobile app SHALL make the Category, Ledger, Paid by and Currency capsules each a system menu: a tap pops up the menu from the capsule, listing this condition's options (LEDGER-130.1), with a checkmark on those chosen; in the Category, Ledger and Paid by menus, tapping an option chooses it or deselects it, and the menu does not close, closing only when outside the menu is tapped; in the Currency menu, tapping an option chooses it and closes the menu. With each tap on an option, the cards, the total above the list, the count and the capsules all change at once. When this screen's last condition is deselected in the menu, the capsule row disappears at once, and the menu closes with it (LEDGER-133.2); to change to another choice, the new one is chosen first, and then the old one deselected.

#### Scenario: categories

- **WHEN** on iOS, there are today's "Coffee" of Food & Dining, "Shoes" of Shopping, 20.00 USD, and "Train" of Travel, 30.00 USD, and Brisbane's "Dinner" of 60.00 USD and "Taxi" of 25.00 USD, both of Food & Dining, dated today and split equally between Taylor and Casey; on Filters, Lowest amount is changed to "1" and "Done" is tapped; the "Category" capsule is tapped, "Shopping" and "Travel" are tapped in that order, and then outside the menu is tapped
- **THEN** the menu lists "Food & Dining", "Shopping" and "Travel"; after each of the two taps, the menu is still open, and the option tapped has a checkmark; after the menu closes, the cards are Train and Shoes, the line is "2 items", and the capsule's accessibility label is "Category, 2 Categories"

#### Scenario: deselecting one

- **WHEN** on iOS, there are today's "Coffee" of Food & Dining, "Shoes" of Shopping, 20.00 USD, and "Train" of Travel, 30.00 USD, and Brisbane's "Dinner" of 60.00 USD and "Taxi" of 25.00 USD, both of Food & Dining, dated today and split equally between Taylor and Casey; on Filters, Lowest amount is changed to "1" and "Done" is tapped; the "Category" capsule is tapped, "Shopping" and "Travel" are tapped in that order, and then outside the menu is tapped; next, the "Category, 2 Categories" capsule is tapped, "Travel" is tapped, and then outside the menu is tapped
- **THEN** the only card is Shoes's, and the capsule's accessibility label is "Category, Shopping"

#### Scenario: ledgers

- **WHEN** on iOS, there are today's "Coffee" of Food & Dining, "Shoes" of Shopping, 20.00 USD, and "Train" of Travel, 30.00 USD, and Brisbane's "Dinner" of 60.00 USD and "Taxi" of 25.00 USD, both of Food & Dining, dated today and split equally between Taylor and Casey; on Filters, Lowest amount is changed to "1" and "Done" is tapped; the "Category" capsule is tapped, "Shopping" and "Travel" are tapped in that order, and then outside the menu is tapped; next, the "Category, 2 Categories" capsule is tapped, "Travel" is tapped, and then outside the menu is tapped; after Shopping under Category is deselected too, the "Ledger" capsule is tapped, "Brisbane" is tapped, and then outside the menu is tapped
- **THEN** the menu lists "Personal" and "Brisbane", and is still open after Brisbane is tapped; after it closes, the cards are Dinner and Taxi, and the capsule's accessibility label is "Ledger, Brisbane"

#### Scenario: payers

- **WHEN** on iOS, Brisbane has "Dinner" of 60.00 USD, paid by you, and "Taxi" of 25.00 USD, paid by Casey; on Filters on Brisbane's screen, Lowest amount is changed to "1" and "Done" is tapped, the "Paid by" capsule is tapped, "Casey" is tapped, and then outside the menu is tapped
- **THEN** the menu lists "You" and "Casey"; after it closes, the only card is Taxi's, and the capsule's accessibility label is "Paid by, Casey"

#### Scenario: changing the payer

- **WHEN** on iOS, Brisbane has "Dinner" of 60.00 USD, paid by you, and "Taxi" of 25.00 USD, paid by Casey; on Filters on Brisbane's screen, Lowest amount is changed to "1" and "Done" is tapped, the "Paid by" capsule is tapped, "Casey" is tapped, and then outside the menu is tapped; next, the "Amount, 1 or more" capsule is tapped, Lowest amount's text is deleted, outside the popup is tapped, then the "Paid by, Casey" capsule is tapped, "You" is tapped, then "Casey", and then outside the menu is tapped
- **THEN** after each of the two taps, the menu is still open; after it closes, the only card is Dinner's, and the capsule's accessibility label is "Paid by, You"

#### Scenario: deselecting the last condition

- **WHEN** on iOS, Brisbane has "Dinner" of 60.00 USD, paid by you, and "Taxi" of 25.00 USD, paid by Casey; on Filters on Brisbane's screen, Lowest amount is changed to "1" and "Done" is tapped, the "Paid by" capsule is tapped, "Casey" is tapped, and then outside the menu is tapped; next, the "Amount, 1 or more" capsule is tapped, Lowest amount's text is deleted, outside the popup is tapped, then the "Paid by, Casey" capsule is tapped, "You" is tapped, then "Casey", and then outside the menu is tapped; next, the "Paid by, You" capsule is tapped, and "You" is tapped
- **THEN** the menu closes, the capsule row disappears, the cards of Dinner and Taxi are both there, and the header has "Filters"

#### Scenario: currency

- **WHEN** on iOS, there are "Ramen" in JPY and "Coffee" in USD, and while there is a filter, the "Currency" capsule is tapped, then "JPY"
- **THEN** the menu lists "All", "JPY" and "USD"; after the tap, the menu closes, the only card is Ramen's, and the capsule's accessibility label is "Currency, JPY"

### Requirement: LEDGER-135.1 (e2e) On iOS, the Amount capsule pops up the two number fields for the lowest and the highest amount

WHERE iOS, WHEN the user taps the Amount capsule, the mobile app SHALL pop up a small popup (a popover) from the capsule, holding only a number field with the accessibility label "Lowest amount" and the placeholder "Min", "–", and a number field with the accessibility label "Highest amount" and the placeholder "Max", with the current Min and Max in them, the cursor in Lowest amount, and a keyboard of digits and a decimal point; each time the user changes the text, the cards, the total above the list, the count and the capsules change at once (LEDGER-131.1); tapping outside the popup closes the popup and dismisses the keyboard, and that tap triggers nothing underneath, as with the expense form's lists (LEDGER-100.3; for the manual check, see LEDGER-145.2). When the fields are cleared and this screen has no other condition, the popup and the capsule row both stay, and typing can go on; the capsule row disappears only when the popup closes and there is then no filter (LEDGER-133.2).

#### Scenario: lowest

- **WHEN** on iOS, there are today's "Small" of 3.00 USD and "Large" of 9.00 USD, and Brisbane's "Dinner" of 60.00 USD and "Taxi" of 25.00 USD; on Filters, Lowest amount is changed to "1" and "Done" is tapped, the "Amount, 1 or more" capsule is tapped, Lowest amount's text is deleted, and "5" is typed
- **THEN** the popup holds the two fields "Lowest amount" and "Highest amount", and when it opens, the cursor is in Lowest amount, which holds "1"; when "1" is deleted, this screen has no filter, and the popup and the capsule row are both still there; after the typing, the popup is still open

#### Scenario: closing

- **WHEN** on iOS, there are today's "Small" of 3.00 USD and "Large" of 9.00 USD, and Brisbane's "Dinner" of 60.00 USD and "Taxi" of 25.00 USD, both dated today and split equally between Taylor and Casey; on Filters, Lowest amount is changed to "1" and "Done" is tapped, the "Amount, 1 or more" capsule is tapped, Lowest amount's text is deleted, and "5" is typed; next, outside the popup is tapped
- **THEN** the popup closes, and the keyboard is dismissed; the capsule's accessibility label is "Amount, 5 or more", the line is "3 items", and there is no card of Small

#### Scenario: highest

- **WHEN** on iOS, there are today's "Small" of 3.00 USD and "Large" of 9.00 USD, and Brisbane's "Dinner" of 60.00 USD and "Taxi" of 25.00 USD, both dated today and split equally between Taylor and Casey; the "Amount, 5 or more" capsule is tapped again, "Highest amount" is tapped, "10" is typed, and then outside the popup is tapped
- **THEN** the capsule's accessibility label is "Amount, 5 – 10", and the only card is Large's

#### Scenario: nothing matching

- **WHEN** on iOS, there are today's "Small" of 3.00 USD and "Large" of 9.00 USD, and Brisbane's "Dinner" of 60.00 USD and "Taxi" of 25.00 USD, both dated today and split equally between Taylor and Casey; the "Amount, 5 – 10" capsule is tapped again, Lowest amount is changed to "100", and then outside the popup is tapped
- **THEN** the capsule's accessibility label is "Amount, 100 – 10", and "No Matching Expenses" shows; after "Clear Filters" is tapped, the capsule row disappears, and the cards of Small and Large are both there

#### Scenario: closing after clearing

- **WHEN** then, on Filters, Lowest amount is changed to "1" and "Done" is tapped, the "Amount, 1 or more" capsule is tapped, Lowest amount's text is deleted, and then outside the popup is tapped
- **THEN** after the deletion, the popup is still open; after it closes, the capsule row disappears, and the header has "Filters"

#### Scenario: a group's screen

- **WHEN** on iOS, Brisbane has "Dinner" of 60.00 USD and "Taxi" of 25.00 USD; on Filters on Brisbane's screen, Lowest amount is changed to "1" and "Done" is tapped, the "Amount, 1 or more" capsule is tapped, Lowest amount is changed to "30", and then outside the popup is tapped
- **THEN** the capsule's accessibility label is "Amount, 30 or more", and the only card is Dinner's

### Requirement: LEDGER-136.2 (e2e android) On Android, the Category, Ledger, Paid by and Currency capsules are Material menus

WHERE Android, the mobile app SHALL make the Category, Ledger, Paid by and Currency capsules each a Material 3 dropdown menu: a tap pops up the menu below the capsule, without opening Filters; the menu lists this condition's options (LEDGER-130.1), and those chosen have a checkmark and a background different from the other options', and the screen reader reads them as checked, as in Settings' menus. In the Category, Ledger and Paid by menus, tapping an option chooses it or deselects it, and the menu does not close; in the Currency menu, tapping an option chooses it and closes the menu. Tapping outside the menu or pressing the back button closes the menu, and that tap or press triggers nothing underneath. With each tap on an option, the cards, the total above the list, the count and the capsules all change at once. When this screen's last condition is deselected in the menu, the capsule row disappears at once, and the menu closes with it (LEDGER-133.2). The Paid by Me capsule follows LEDGER-133.2: a tap turns it on or off.

#### Scenario: categories

- **WHEN** on Android, there are today's "Coffee" of Food & Dining, "Shoes" of Shopping, 20.00 USD, and "Train" of Travel, 30.00 USD, and Brisbane's "Dinner" of 60.00 USD and "Taxi" of 25.00 USD, both of Food & Dining, dated today and split equally between Taylor and Casey; on Filters, Lowest amount is changed to "1" and "Done" is tapped; the "Category" capsule is tapped, "Shopping" and "Travel" are tapped in that order, and then outside the menu is tapped
- **THEN** the menu pops up below the capsule, listing "Food & Dining", "Shopping" and "Travel", and Filters does not open; after each of the two taps, the menu is still open, and the option tapped is marked as checked; after the menu closes, the cards are Train and Shoes, the line is "2 items", and the capsule's accessibility label is "Category, 2 Categories"

#### Scenario: ledgers

- **WHEN** on Android, there are today's "Coffee" of Food & Dining, "Shoes" of Shopping, 20.00 USD, and "Train" of Travel, 30.00 USD, and Brisbane's "Dinner" of 60.00 USD and "Taxi" of 25.00 USD, both of Food & Dining, dated today and split equally between Taylor and Casey; on Filters, Lowest amount is changed to "1" and "Done" is tapped; the "Category" capsule is tapped, "Shopping" and "Travel" are tapped in that order, and then outside the menu is tapped; next, after the two options of Category are both deselected, the "Ledger" capsule is tapped, "Brisbane" is tapped, and then the back button is pressed
- **THEN** the menu lists "Personal" and "Brisbane", and is still open after Brisbane is tapped; pressing the back button only closes the menu, the cards are Dinner and Taxi, and the capsule's accessibility label is "Ledger, Brisbane"

#### Scenario: payers

- **WHEN** on Android, Brisbane has "Dinner" of 60.00 USD, paid by you, and "Taxi" of 25.00 USD, paid by Casey; on Filters on Brisbane's screen, Lowest amount is changed to "1" and "Done" is tapped, the "Paid by" capsule is tapped, "Casey" is tapped, and then outside the menu is tapped
- **THEN** the menu lists "You" and "Casey"; after it closes, the only card is Taxi's, and the capsule's accessibility label is "Paid by, Casey"

#### Scenario: deselecting the last condition

- **WHEN** next, in Amount's sheet, Lowest amount's text is deleted and the sheet is closed, then the "Paid by, Casey" capsule is tapped, and "Casey" is tapped
- **THEN** the menu closes, the capsule row disappears, the cards of Dinner and Taxi are both there, and the header has "Filters"

#### Scenario: currency

- **WHEN** on Android, there are "Ramen" in JPY and "Coffee" in USD, and while there is a filter, the "Currency" capsule is tapped, then "JPY"
- **THEN** the menu lists "All", "JPY" and "USD"; after the tap, the menu closes, the only card is Ramen's, and the capsule's accessibility label is "Currency, JPY"

### Requirement: LEDGER-150.1 (e2e android) On Android, the Amount capsule opens a bottom sheet

WHERE Android, WHEN the user taps the Amount capsule, the mobile app SHALL, without opening Filters, raise a Material 3 sheet from the bottom of the screen, over this screen, only as tall as its content needs: it holds only a number field with the accessibility label "Lowest amount" and the placeholder "Min", "–", and a number field with the accessibility label "Highest amount" and the placeholder "Max", with the current Min and Max in them. As soon as the sheet opens, the cursor is after the text of Lowest amount, and the keyboard is open, a keyboard of digits and a decimal point, with the sheet above it. Each time the user changes the text, the cards, the total above the list, the count and the capsules change at once (LEDGER-131.1). Tapping outside the sheet, pressing the back button or swiping the sheet down closes the sheet and dismisses the keyboard, and the tap outside triggers nothing underneath; while the keyboard is open, pressing the back button first dismisses the keyboard, as elsewhere on Android. When the fields are cleared and this screen has no other condition, the sheet and the capsule row both stay, and typing can go on; the capsule row disappears only when the sheet closes and there is then no filter (LEDGER-133.2).

#### Scenario: lowest

- **WHEN** on Android, there are today's "Small" of 3.00 USD and "Large" of 9.00 USD, and Brisbane's "Dinner" of 60.00 USD and "Taxi" of 25.00 USD; on Filters, Lowest amount is changed to "1" and "Done" is tapped, the "Amount, 1 or more" capsule is tapped, Lowest amount's text is deleted, and "5" is typed
- **THEN** the sheet that rises holds the two fields "Lowest amount" and "Highest amount", and Filters does not open; when it opens, the cursor is after the "1" in Lowest amount; when "1" is deleted, this screen has no filter, and the sheet and the capsule row are both still there; after the typing, the sheet is still open

#### Scenario: closing

- **WHEN** on Android, there are today's "Small" of 3.00 USD and "Large" of 9.00 USD, and Brisbane's "Dinner" of 60.00 USD and "Taxi" of 25.00 USD, both dated today and split equally between Taylor and Casey; on Filters, Lowest amount is changed to "1" and "Done" is tapped, the "Amount, 1 or more" capsule is tapped, Lowest amount's text is deleted, and "5" is typed; next, outside the sheet is tapped
- **THEN** the sheet closes, and the keyboard is dismissed; the capsule's accessibility label is "Amount, 5 or more", the line is "3 items", and there is no card of Small

#### Scenario: highest

- **WHEN** on Android, there are today's "Small" of 3.00 USD and "Large" of 9.00 USD, and Brisbane's "Dinner" of 60.00 USD and "Taxi" of 25.00 USD, both dated today and split equally between Taylor and Casey; the "Amount, 5 or more" capsule is tapped again, "Highest amount" is tapped, "10" is typed, and then outside the sheet is tapped
- **THEN** the capsule's accessibility label is "Amount, 5 – 10", and the only card is Large's

#### Scenario: closing after clearing

- **WHEN** then, on Filters, Lowest amount is changed to "1" and Highest amount is cleared, and "Done" is tapped; the "Amount, 1 or more" capsule is tapped, Lowest amount's text is deleted, and then outside the sheet is tapped
- **THEN** after the deletion, the sheet is still open; after it closes, the capsule row disappears, and the header has "Filters"

#### Scenario: pressing the back button

- **WHEN** while Min is "1", the "Amount, 1 or more" capsule is tapped, and the back button is pressed two times
- **THEN** after the first press, the keyboard is dismissed, and the sheet is still open; after the second press, the sheet closes, the screen is still the expense list, and the capsule's accessibility label is "Amount, 1 or more"

### Requirement: LEDGER-137.1 The first date line shows the count when there is a filter

WHILE the expense list or a group's screen has a filter, is not searching and has cards, the mobile app SHALL show, on the first date line (LEDGER-122.5), on the left of the sort button, the count of the expenses listed, written as in LEDGER-126.2: "<count> items", and "1 item" when there is only one, in the phone region's number format; it counts every expense whose date is in the period and that passes the filter, the same when the list draws only the cards on and near the screen (LEDGER-118.2). When there is no filter and the screen is not searching, the line has no count.

#### Scenario: with a filter

- **WHEN** today is `2026-10-30`, there are today's "Shoes" and "Hat" of Shopping and "Coffee run" of Food & Dining, and "Shopping" is selected under Category in Filters
- **THEN** below the capsule row, on the right of the date on the first date line are, from left to right, "2 items" and the sort button

#### Scenario: one expense

- **WHEN** today is `2026-10-30`, there are today's "Shoes" and "Hat" of Shopping and "Coffee run" of Food & Dining, and "Shopping" is selected under Category in Filters; then Hat is moved to the trash
- **THEN** the line has "1 item" and the sort button

#### Scenario: after clearing

- **WHEN** today is `2026-10-30`, there are today's "Shoes" and "Hat" of Shopping and "Coffee run" of Food & Dining, and "Shopping" is selected under Category in Filters; then Hat is moved to the trash, and "Clear Filters" is tapped in Filters
- **THEN** the first date line has only the date and the sort button

#### Scenario: only those in the period count

- **WHEN** today is `2026-10-30`, there is one Shopping expense of 8.75 USD each dated `2026-10-01` and `2026-09-30`, the period is October 2026, and "Shopping" is selected under Category
- **THEN** the line has "1 item"; when the period is changed to the whole period, it has "2 items", and the total above the list is the sum of the two expenses, "$17.50", not the card count

#### Scenario: a group's screen

- **WHEN** Brisbane has "Taxi" and "Hotel", paid by Casey, and "Dinner", paid by Taylor, and "Casey" is selected under Paid by
- **THEN** the line has "2 items" and the sort button

#### Scenario: many expenses

- **WHEN** today is `2026-11-18`, there are 300 personal expenses, "Expense 1" to "Expense 300", added in that order and all dated today, and Paid by Me is turned on
- **THEN** the line has "300 items"; fewer than 300 cards are drawn

#### Scenario: a thousand expenses

- **WHEN** the region set on the phone is Germany, there are 1,000 personal expenses of 1.00 USD, the period is the whole period, and Min is "1"
- **THEN** the line has "1.000 items"

### Requirement: LEDGER-138.1 Explains when no expenses are left after filtering

WHILE the expense list or a group's screen has a filter, is not searching and has no cards, and this screen has expenses it can list, the mobile app SHALL show, in the cards' place, that is, below the capsule row, the title "No Matching Expenses", below the title "Your expenses are still here. No expense matches the filters that are on.", and below that a button with the accessibility label "Clear Filters", which removes this screen's filter when tapped (LEDGER-139.1). When the period is not the whole period, and the expenses this screen can list include some that pass the filter and whose date is earlier than the period's first day, the mobile app SHALL also put a button with the accessibility label "Show <name>" below "Clear Filters", like LEDGER-116.3's button but looking only at the expenses that pass the filter: when the period is a year, <name> is the year of the one among them with the latest date, and otherwise the name of its month (LEDGER-108.2); tapping it changes the period to that year or month, with the filter unchanged, and there are cards that pass the filter there. When there are no earlier expenses that pass the filter, there is no such button. There is then no first date line (LEDGER-122.5), and no LEDGER-116.3 title "No Expenses in <period>", the same when the period had no expenses to begin with. Swiping left or right on this message changes the period as on LEDGER-116.3's message (LEDGER-114.2). When this screen has no expenses it can list at all, what shows is still "No expenses to display. Add a personal expense or get involved in a group expense." (LEDGER-32.2) or "No expenses in this group yet." (GROUPS-20.2), not this message. For no results while searching, see LEDGER-127.2.

#### Scenario: nothing matching

- **WHEN** today is `2026-10-30`, there is today's "Coffee run" of 8.75 USD, and Min is "100"
- **THEN** the total is "—", below it is the capsule row, and below that are the title "No Matching Expenses", "Your expenses are still here. No expense matches the filters that are on." and the button "Clear Filters"; there are no cards, sort button, count or "Show" button

#### Scenario: tapping Clear Filters

- **WHEN** today is `2026-10-30`, there is today's "Coffee run" of 8.75 USD, and Min is "100"; then "Clear Filters" is tapped
- **THEN** the message and the capsule row disappear, there is Coffee run's card, and the period row is still "October 2026"

#### Scenario: an earlier period has expenses that pass the filter

- **WHEN** today is `2026-10-30`, there is only "Lunch" of 8.75 USD, dated `2026-08-15`, the period is October 2026, and Min is "1"
- **THEN** from top to bottom are "No Matching Expenses", "Clear Filters" and "Show August 2026", and there is no "No Expenses in October 2026"

#### Scenario: tapping Show

- **WHEN** today is `2026-10-30`, there is only "Lunch" of 8.75 USD, dated `2026-08-15`, the period is October 2026, and Min is "1"; then "Show August 2026" is tapped
- **THEN** the period row is "August 2026", the capsule row's Amount is still "1 or more", and there is Lunch's card

#### Scenario: the earlier expenses must pass the filter

- **WHEN** today is `2026-10-30`, there are "Lunch" of Food & Dining, dated `2026-09-10`, and "Shoes" of Shopping, dated `2026-08-15`, the period is October 2026, and Shopping is selected under Category
- **THEN** the button is "Show August 2026", not September 2026

#### Scenario: no earlier expense passes the filter

- **WHEN** today is `2026-10-30`, there is only "Lunch" of 8.75 USD, dated `2026-08-15`, the period is October 2026, and Min is "100"
- **THEN** "No Matching Expenses" and "Clear Filters" show, with no "Show" button; after "Clear Filters" is tapped, there are "No Expenses in October 2026" and "Show August 2026"

#### Scenario: a year

- **WHEN** today is `2026-10-30`, there is only "Flight" of 8.75 USD, dated `2024-03-05`, the period is this year, and Min is "1"
- **THEN** the button is "Show 2024"; after it is tapped, the period row is "2024", and there is Flight's card

#### Scenario: swiping on the message

- **WHEN** today is `2026-10-30`; while the period is October 2026, Min is "100", Max is "10" and "No Matching Expenses" shows, this title is swiped right and then left
- **THEN** the period is September 2026, then October 2026, with the filter unchanged, Min "100" and Max "10"

#### Scenario: the whole period

- **WHEN** the period is the whole period, there is an expense of 8.75 USD, and Min is "100"
- **THEN** what shows is "No Matching Expenses", with no "Show" button

#### Scenario: a group's screen

- **WHEN** the name is "Taylor", Brisbane has Taylor, Casey and Blake, and its only expense is "Dinner" of 60.00 USD, paid by Taylor and split equally between the three of them, and Min is changed to "100" on Brisbane's screen
- **THEN** from top to bottom are the period row "Group Total", the total "—", "You're owed: $40.00", the capsule row and the "No Matching Expenses" message; there is no "No expenses in this group yet."

#### Scenario: no expenses at all

- **WHEN** the app is launched for the first time, and "Paid by Me" is turned on in Filters
- **THEN** the expense list shows "No expenses to display. Add a personal expense or get involved in a group expense.", and there is no "No Matching Expenses"

### Requirement: LEDGER-139.1 Clear Filters removes only the filter

The mobile app SHALL put a button with the accessibility label "Clear Filters" at the bottom of Filters, disabled when this screen has no filter. WHEN the user taps it, or taps the "Clear Filters" of LEDGER-138.1 or LEDGER-127.2, the mobile app SHALL remove every condition of this screen: Category, Ledger and Paid by have no selection, Paid by Me is off, Min and Max are empty, and Currency is All; this screen's period, the custom range's From and To, the sort order and the search are all unchanged, and so are the saved filters, and Filters stays open if it is open.

#### Scenario: no filter

- **WHEN** while there is no filter, Filters is opened
- **THEN** "Clear Filters" is disabled

#### Scenario: clearing

- **WHEN** today is `2026-10-30`, the expense list's period is September 2026 and its sort order is Oldest First, Shopping is selected under Category, Min is "10", Paid by Me is on, and "Clear Filters" is tapped in Filters
- **THEN** Filters stays open, with "Date, September 2026", "Category, Any", Paid by Me off and Lowest amount empty, and "Clear Filters" disabled; after Done is tapped, there is no capsule row, the period row is still "September 2026", and the sort button is still "Sort By, Oldest First"

#### Scenario: a custom range

- **WHEN** the period is a custom range, From is `2026-09-10` and To is `2026-09-20`, Paid by Me is on, and "Clear Filters" is tapped
- **THEN** the period is still a custom range, and From and To are still "Sep 10, 2026" and "Sep 20, 2026"

#### Scenario: a group's screen

- **WHEN** the expense list's Min is "1"; on Brisbane's screen, Casey is selected under Paid by and the sort order is Highest Amount, and "Clear Filters" is tapped in Filters
- **THEN** it is "Paid by, Anyone"; the sort order is still Highest Amount, and the expense list's filter is unchanged, Min "1"

### Requirement: LEDGER-140.2 Remembers each list's filter

The mobile app SHALL store the expense list's filter and the filter of each group's screen in the local data, each on its own: after the app is relaunched or a group's screen is opened again, each screen still has its last filter. The period is not stored (LEDGER-107.2), so after a relaunch the expense list shows this month, and the filter is still the last one. The filter stays only on this phone and is not written as a sync event (SYNC-26.1); it and the saved filters (LEDGER-143.3) are part of all the data (backup), and after an import each screen uses the filter and the saved filters in the export file, except one stored in a form the mobile app does not write, which the screen does not use (LEDGER-416.1, LEDGER-417.1). They are added to the local data by a new migration: when an export file exported by an earlier app is imported after an upgrade as BACKUP-18.1 says, each screen has no filter and there are no saved filters once the import finishes. IF the filter cannot be saved to the local data, THEN the mobile app SHALL show an alert with the title "Unable to Save Settings" and the message "Your settings could not be saved. Please try again.", and this screen's filter, capsule row and cards all go back to how they were before the change, as when the sort order cannot be saved (LEDGER-124.1, SHELL-33.1).

#### Scenario: relaunching

- **WHEN** there are "Hat" of Shopping, 30.00 USD, "Socks" of Shopping, 5.00 USD, and "Coffee run" of Food & Dining, 40.00 USD, all dated today, Shopping is selected under the expense list's Category and Min is "10", and the app is relaunched
- **THEN** the capsule row's Category is "Shopping" and its Amount is "10 or more", the cards are only those of the expenses that pass, Hat's alone, and the header has "Filters, on"

#### Scenario: cannot be saved

- **WHEN** there are "Shoes" of Shopping and "Coffee run" of Food & Dining, both dated today and added in that order, and while the local data cannot be written, "Shopping" is selected under Category in Filters
- **THEN** "Unable to Save Settings" shows; the expense list has no capsule row, and the cards are the same as before the change, from top to bottom Coffee run, Shoes; after the app is relaunched, there is no filter either

#### Scenario: dates not remembered

- **WHEN** today is `2026-10-30`, the expense list's period is changed to September 2026, Paid by Me is turned on, and the app is relaunched
- **THEN** the period row is "October 2026", and Paid by Me is still on

#### Scenario: each stored separately

- **WHEN** there are the groups Brisbane and Tokyo, and "Casey" is selected under Paid by on Brisbane's screen
- **THEN** neither the expense list nor Tokyo's screen has a filter

#### Scenario: opening a group's screen again

- **WHEN** "Casey" is selected under Paid by on Brisbane's screen, and the user goes back to the Groups root screen and opens Brisbane's screen again; or opens it again after the app is relaunched
- **THEN** in each case, the capsule row's Paid by is "Paid by Casey", and the period is the whole period

#### Scenario: shared ledger

- **WHEN** Brisbane is a shared ledger (sync), and "Casey" is selected under Paid by on Brisbane's screen
- **THEN** no sync event is written: the events waiting to upload have not grown in number

#### Scenario: importing

- **WHEN** on one phone, the expense list's Category is set to Shopping and then the data is exported, and this export file is imported on another phone, whose Paid by Me is on
- **THEN** once the import finishes, that phone's expense list's Category is Shopping, and Paid by Me is off

#### Scenario: an export file an earlier app exported

- **WHEN** on the phone, Paid by Me is on and there is the saved filter "Mine", and an export file the app exported before it had filters is imported
- **THEN** it is imported as usual; once the import finishes, the expense list has no filter, and Filters has no SAVED FILTERS; when Paid by Me is then turned on and the app relaunched, it is still on

### Requirement: LEDGER-141.2 Drops categories that no longer exist, and keeps every other selection

IF a name selected under Category in the filter of the expense list or a group's screen, or in one of its saved filters, no longer exists, THEN the mobile app SHALL drop that selection when this screen finishes reading the local data, with the other selections and conditions unchanged; once it is dropped, it does not come back into the filter by itself, even if the name exists again. A name does not exist when no category in this screen's ledgers has that name, archived categories counting too: the expense list's ledgers are the personal space and every group on this phone, archived groups counting too; a group's screen's ledger is that group. So when a category is renamed (CATEGORIES-31.1) or permanently deleted (CATEGORIES-34.1, SYNC-40.1), and no other category in this screen's ledgers has that name, the old name is dropped. When expenses no longer use a selection, the mobile app SHALL not drop it: after the expenses using it are moved to the trash or changed to another category, ledger, payer or currency, or after a category's expenses are moved away and it is archived (CATEGORIES-40.1), the selections are all still there, and tapping "Undo" or changing the expense back makes the screen the same as before; when no expense passes the filter, LEDGER-138.1's message shows, and the selected option is still listed in its list, for the user to deselect (LEDGER-130.1). Selections of Ledger, Paid by and Currency cannot stop existing, so they are not dropped: groups are only archived, a person removed from a group is still a former member, and currencies are codes; a selection of Ledger or Paid by is that group or that person, still the same selection after a rename, and the capsules and lists show the new name. Paid by Me and Amount have no options. A saved filter SHALL not be deleted because of this requirement: after all its conditions are dropped, it is still listed under SAVED FILTERS, and applying it leaves this screen with no filter (LEDGER-144.1). IF the filter or the saved filters after the dropping cannot be written to the local data (for example, the phone's storage is full), THEN the mobile app SHALL show this screen as usual, with the filter and the saved filters as they are after the dropping, so which one SAVED FILTERS marks, and whether the button is "Filter Saved", are also matched against the conditions after the dropping (LEDGER-143.3, LEDGER-144.1); it shows no alert (LEDGER-140.2's alert is for the user changing the filter), and not SHELL-60.1's error either; the local data stays as it was before the dropping, and each later time this screen finishes reading the local data, it drops again and writes again. So when the name exists again before this is written—for example, when, after space is freed and before this screen finishes reading the local data again, the category is renamed back to its old name—that selection comes back into the filter: this is the only exception to "once it is dropped, it does not come back into the filter by itself, even if the name exists again".

#### Scenario: the category renamed

- **WHEN** there are no groups on the phone, there are "Shoes" of Shopping and "Coffee run" of Food & Dining, both dated today, Shopping is selected under Category, Shopping is renamed "Groceries" on Manage Categories, and the user goes back to the expense list
- **THEN** there is no capsule row, and the cards of the two expenses are both there; Category's list has "Groceries" and no "Shopping", and nothing in it is marked as selected

#### Scenario: renamed back

- **WHEN** there are no groups on the phone, there are "Shoes" of Shopping and "Coffee run" of Food & Dining, both dated today, Shopping is selected under Category, Shopping is renamed "Groceries" on Manage Categories, and the user goes back to the expense list; then Groceries is renamed "Shopping", and the user goes back to the expense list
- **THEN** there is still no filter

#### Scenario: other conditions too

- **WHEN** there are no groups on the phone, Shopping is selected under Category, Min is "5", and Shopping is renamed "Groceries"
- **THEN** the capsule row's Category is "Category", off, and Amount is still "5 or more"

#### Scenario: two selected

- **WHEN** there are no groups on the phone, Shopping and Travel are selected under Category, and Shopping is renamed "Groceries"
- **THEN** the capsule row's Category is "Travel"

#### Scenario: another ledger still has a category with the same name

- **WHEN** the name is "Taylor", the category of the personal "Coffee run" and that of Brisbane's "Dinner", paid by Taylor, are each called Food & Dining, both expenses are dated today, Food & Dining is selected under the expense list's Category, and the personal Food & Dining is renamed "Meals" on Manage Categories
- **THEN** Category is still "Food & Dining", and the only card is Dinner's

#### Scenario: another ledger has a category with the same name that no expense uses

- **WHEN** the phone has the group Brisbane, which has the default category Shopping and no expenses; the only personal Shopping expense is "Shoes"; Shopping is selected under the expense list's Category, and the personal Shopping is renamed "Groceries" on Manage Categories
- **THEN** the capsule row's Category is still "Shopping", and "No Matching Expenses" shows

#### Scenario: the category permanently deleted

- **WHEN** there are no groups on the phone, the only Shopping expense is "Shoes", dated today, Shopping is selected under Category, Shoes' category is changed to Food & Dining on Edit Expense, then Shopping is permanently deleted on Manage Categories, and the user goes back to the expense list
- **THEN** after the category change, the capsule row's Category is still "Shopping"; after the deletion, there is no capsule row, and there is Shoes' card

#### Scenario: the expenses moved to another category

- **WHEN** the only Shopping expense is "Shoes", dated today, Shopping is selected under Category, Shopping's expenses are moved to Other on Manage Categories (CATEGORIES-40.1), and the user goes back to the expense list
- **THEN** the capsule row's Category is still "Shopping", and "No Matching Expenses" shows; after the filter is cleared, Shoes' card shows Other

#### Scenario: the last expense moved to the trash

- **WHEN** the only Shopping expense is "Shoes", dated today, there is also "Coffee run" of Food & Dining, Shopping is selected under Category, Shoes is moved to the trash, and then "Undo" is tapped on the Undo message
- **THEN** after the move to the trash, the capsule row's Category is still "Shopping", and "No Matching Expenses" shows; after Undo is tapped, the only card is Shoes', and Category is still "Shopping"

#### Scenario: editing the last expense

- **WHEN** the only Shopping expense is "Shoes", there is also "Train" of Travel, dated today, Shopping and Travel are selected under Category, and on Edit Expense, Shoes' category is changed to Food & Dining and Save is tapped
- **THEN** the capsule row's Category is still "2 Categories", and the only card is Train's

#### Scenario: one currency left

- **WHEN** there are "Ramen" in JPY and "Coffee run" in USD, both dated today, USD is selected under Currency, Coffee run is moved to the trash, and then "Undo" is tapped on the Undo message
- **THEN** after the move to the trash, the capsule row's Currency is still "USD", and "No Matching Expenses" shows; after Undo is tapped, the only card is Coffee run's

#### Scenario: a member and a group renamed

- **WHEN** the name is "Taylor", the personal expense "Coffee run", Brisbane's "Dinner", paid by Taylor, and "Taxi", paid by Casey with Taylor sharing, all dated today, are added in that order; Casey is selected under Paid by on Brisbane's screen, and Casey is renamed "Kay"; or Brisbane is selected under the expense list's Ledger, and Brisbane is renamed "Sydney"
- **THEN** the capsules are "Paid by Kay" and "Sydney" respectively, and the cards are the same as before the rename: only Taxi's on the group's screen, and from top to bottom Taxi, Dinner on the expense list

#### Scenario: saved filters

- **WHEN** there are no groups on the phone; the saved filter "Big shopping" is Shopping under Category and Min "10", and "Only shopping" is only Shopping under Category; Shopping is renamed "Groceries", and the user goes back to the expense list and opens Filters
- **THEN** SAVED FILTERS still has "Big shopping" and "Only shopping"; after Big shopping is applied, the filter is only Amount "10 or more"; after Only shopping is applied, there is no filter

#### Scenario: saved filters not changed by the trash

- **WHEN** the only Shopping expense is "Shoes", there is also "Coffee run" of Food & Dining, and the saved filter "Only shopping" is only Shopping under Category; after the filter is cleared, Shoes is moved to the trash, and then Only shopping is applied
- **THEN** the capsule row's Category is "Shopping", and "No Matching Expenses" shows

#### Scenario: cannot be written after the dropping

- **WHEN** the group Brisbane has "Shoes" of Shopping and "Dinner" of Food & Dining, and Shopping is selected under Category on Brisbane's screen; after the user goes back, Shopping is renamed "Groceries" on Brisbane's Group Categories, and while the local data cannot be written, Brisbane's screen is opened
- **THEN** no alert shows, and there is no "Unable to Load Local Data"; there is no capsule row, and the cards of Dinner and Shoes are both there

#### Scenario: reading again after space is freed

- **WHEN** the group Brisbane has "Shoes" of Shopping and "Dinner" of Food & Dining, and Shopping is selected under Category on Brisbane's screen; after the user goes back, Shopping is renamed "Groceries" on Brisbane's Group Categories, and while the local data cannot be written, Brisbane's screen is opened; then the user goes back; once the local data can be written, Brisbane's screen is opened and the user goes back again, Groceries is renamed back to "Shopping" on Group Categories, and Brisbane's screen is opened again
- **THEN** there is still no filter

#### Scenario: renamed back before reading again

- **WHEN** the group Brisbane has "Shoes" of Shopping and "Dinner" of Food & Dining, and Shopping is selected under Category on Brisbane's screen; after the user goes back, Shopping is renamed "Groceries" on Brisbane's Group Categories, and while the local data cannot be written, Brisbane's screen is opened, and then the user goes back; once the local data can be written, without Brisbane's screen being opened again, Groceries is renamed back to "Shopping" on Group Categories, and then Brisbane's screen is opened
- **THEN** the capsule row's Category is "Shopping", and the only card is Shoes'

#### Scenario: saved filters cannot be written

- **WHEN** Brisbane's screen has no filter, and the saved filter "Only shopping" is only Shopping under Category; after the user goes back, Shopping is renamed "Groceries" on Brisbane's Group Categories, and while the local data cannot be written, Brisbane's screen is opened, and then Filters
- **THEN** no alert shows, and there is no "Unable to Load Local Data"; SAVED FILTERS still has "Only shopping"; when it is applied once the local data can be written, there is no filter

#### Scenario: matching saved filters while they cannot be written

- **WHEN** the group Brisbane has "Shoes" of Shopping, and on Brisbane's screen Shopping is selected under Category and Min is "10", saved as "Big shopping"; after the user goes back, Shopping is renamed "Groceries" on Brisbane's Group Categories, and while the local data cannot be written, Brisbane's screen is opened, and then Filters
- **THEN** no alert shows, and there is no "Unable to Load Local Data"; the filter is only Amount "10 or more"; "Big shopping" under SAVED FILTERS is marked as selected, and the button is "Filter Saved", disabled

### Requirement: LEDGER-142.1 Clears the filter when it blocks an added or restored expense

WHEN, for an expense the expense list or a group's screen can list that does not pass that screen's filter, the user saves it on New Expense (LEDGER-21.2, LEDGER-54.3) or restores it from the trash by tapping "Undo" or "Restore" (LEDGER-75.5, LEDGER-79.6, LEDGER-243.1), the mobile app SHALL clear that screen's filter (LEDGER-139.1), so that once the form closes, or once the restore is saved, that screen has its card; when it passes the filter, the filter is unchanged. The period changes by LEDGER-117.2, and the two can happen together. Each screen that would list this expense goes by its own filter, whichever screen the user added or restored it from, and whether or not that screen is open: when a group's screen is not open, what is cleared is the filter it remembers (LEDGER-140.2), and it has no filter the next time it is opened; when "Undo" is tapped on a group's screen, the expense list's filter is cleared too if it blocks this expense, even if it already blocked it before the deletion. Only the user's adding and restoring on this phone clear the filter: an expense that does not pass the filter after an edit leaves the list (LEDGER-31.5, LEDGER-64.5, GROUPS-61.7), and applying received events (sync) does not clear it either, the same when a received event added or restored an expense. When that screen is searching, the filter is cleared all the same, and the search does not end (LEDGER-125.2): when the added or restored expense does not match the search text, its card shows only after the search ends.

#### Scenario: blocked by the category

- **WHEN** there is "Shoes" of Shopping, dated today, Shopping is selected under Category, and "Lunch" of Food & Dining, also dated today, is added
- **THEN** after the form closes, there is no capsule row, the header has "Filters", and from top to bottom the cards are Lunch and Shoes

#### Scenario: passing the filter

- **WHEN** there is "Shoes" of Shopping, dated today, Shopping is selected under Category, and "Hat" of Shopping, also dated today, is added
- **THEN** the capsule row's Category is still "Shopping", and from top to bottom the cards are Hat and Shoes

#### Scenario: blocked by the amount

- **WHEN** Min is "10", and "Tea" of 5.00 USD is added
- **THEN** there is no filter, and there is Tea's card

#### Scenario: the period and the filter together

- **WHEN** today is `2026-10-30`, the period is October 2026, Shopping is selected under Category, and "Lunch" of Food & Dining, dated `2026-09-12`, is added
- **THEN** the period row is "September 2026", there is no filter, and there is Lunch's card

#### Scenario: a group's screen

- **WHEN** the name is "Taylor", Casey is selected under Paid by on Brisbane's screen, Personal is selected under Ledger on the expense list, "Add expense" is tapped on Brisbane's screen, and "Dinner", paid by Taylor and shared by Taylor and Casey, is added
- **THEN** Brisbane's screen has no filter and has Dinner's card; back on the Expenses tab, the expense list has no filter either, and has Dinner's card

#### Scenario: a group's screen that is not open

- **WHEN** the name is "Taylor", Brisbane has "Taxi", paid by Casey and dated today, Casey is selected under Paid by on Brisbane's screen, the user goes back to the Groups root screen, a Brisbane expense "Dinner", paid by Taylor and shared by Taylor and Casey and also dated today, is added on the Expenses tab, and then Brisbane's screen is opened
- **THEN** Brisbane's screen has no filter, and from top to bottom the cards are Dinner and Taxi

#### Scenario: the filter of a screen that is not open does not block it

- **WHEN** Brisbane has "Taxi", paid by Casey and dated today, Casey is selected under Paid by on Brisbane's screen, the user goes back to the Groups root screen, a Brisbane expense "Hotel", paid by Casey and shared by Taylor and Casey and also dated today, is added on the Expenses tab, and then Brisbane's screen is opened
- **THEN** the capsule row's Paid by is still "Paid by Casey", and from top to bottom the cards are Hotel and Taxi

#### Scenario: a group expense that does not involve you

- **WHEN** the name is "Taylor", Personal is selected under Ledger on the expense list, and "Taxi", paid by Casey and shared only by Blake, is added in Brisbane
- **THEN** the expense list's Ledger is still Personal

#### Scenario: restoring from Trash

- **WHEN** today is `2026-10-30`, the period is October 2026, Shopping is selected under Category on the expense list, the trash has "Lunch" of Food & Dining, dated `2026-09-12`, and Lunch is restored on Trash
- **THEN** back on the Expenses tab, the period row is "September 2026", there is no filter, and there is Lunch's card

#### Scenario: the restored expense passes the filter

- **WHEN** the trash has "Hat" of Shopping, Shopping is selected under Category on the expense list, and Hat is restored on Trash
- **THEN** the capsule row's Category is still "Shopping", and there is Hat's card

#### Scenario: tapping Undo on a group's screen

- **WHEN** the name is "Taylor", Personal is selected under Ledger on the expense list, "Dinner", which Taylor shares, is moved to the trash on Brisbane's screen, and then the Undo message's "Undo" is tapped
- **THEN** Brisbane's screen has Dinner's card; back on the Expenses tab, the expense list has no filter, and has Dinner's card

#### Scenario: received events do not clear it

- **WHEN** the name is "Taylor", Brisbane is a shared ledger (sync), the expense list has "Dinner", dated today, with your share 33.34 USD, Min is "20", and an event from another phone adding "Lunch", with your share 15.00 USD, is applied
- **THEN** the capsule row's Amount is still "20 or more", and the only card is Dinner's

#### Scenario: a received event restores an expense

- **WHEN** the name is "Taylor", Brisbane is a shared ledger (sync), the expense list has "Dinner", dated today, with your share 33.34 USD, Min is "20", and an event from another phone adding "Lunch", with your share 15.00 USD, is applied; next, another phone's event moving Lunch to the trash is applied, and then the event restoring it
- **THEN** the capsule row's Amount is still "20 or more", and the only card is Dinner's

#### Scenario: while searching

- **WHEN** there is "Coffee run" of Food & Dining, Food & Dining is selected under Category, "Shoes" of Shopping is added while "coffee" is searched for, and then the search is ended
- **THEN** after adding, it is still searching, there is no capsule row, and the only card is Coffee run's; after the search ends, there is Shoes' card

### Requirement: LEDGER-143.3 Saves the current filter under a name

The mobile app SHALL put a button with the accessibility label "Save Current Filter…" on Filters, below the conditions and above "Clear Filters", disabled when this screen has no filter; when this screen's filter has the same conditions as one of its saved filters, this button is the disabled "Filter Saved"; when there is no filter, it is always the disabled "Save Current Filter…", even when a saved filter no longer has conditions (LEDGER-141.2). The same conditions means: Category, Ledger or Paid by has the same options selected, whatever the order they were selected in; Paid by Me is the same; Currency is the same; Min and Max each either have no number or have the same value, so "10" and "10.0" are the same. WHEN the user taps "Save Current Filter…", the mobile app SHALL ask the user for a name: on iOS, the system's alert, with the title "Save Filter", the message "Name this filter to use it again later.", one text field, and the options "Cancel" and "Save"; on Android, a Material 3 dialog covering Filters, with the title "Save Filter", inside it a field with the accessibility label "Filter name", and below it the two buttons "Cancel" and "Save", like the dialog for changing the device name in Android's built-in Settings: as soon as the dialog opens, the field has focus, the cursor is after the suggested name, and the keyboard is open (for the manual check, see LEDGER-145.2; for where the dialog and the keyboard are, see LEDGER-162.1); Save is disabled while the field is empty once trimmed; tapping outside the dialog or pressing the back button closes the dialog, the same as tapping Cancel, and while the keyboard is open, pressing the back button first dismisses the keyboard; the gap left below the dialog to keep it apart from the keyboard (LEDGER-163.1) does not count as outside the dialog, and tapping it has no effect. The field starts with the suggested name: the texts of the capsules on the capsule row that are on (LEDGER-133.2), from left to right, separated by ", ". WHEN the user taps Save and the name is not empty once trimmed, the mobile app SHALL save this screen's current conditions, under the trimmed name, as one of this screen's saved filters, in the local data (LEDGER-140.2); when this screen already has one with exactly the same name, it replaces it. Only the conditions are saved: Category, Ledger or Paid by, Paid by Me, Amount and Currency; the period, the sort order and the search are not saved. When the name is empty, nothing is saved, and tapping Cancel saves nothing either. IF the saved filter cannot be saved to the local data, THEN the mobile app SHALL show LEDGER-140.2's alert, SAVED FILTERS does not gain it, this screen's filter is unchanged, and the button is still "Save Current Filter…". The expense list and each group's screen have their own saved filters; saving and deleting them are not written as sync events (SYNC-26.1).

#### Scenario: no filter

- **WHEN** Filters is opened while there is no filter
- **THEN** "Save Current Filter…" is disabled

#### Scenario: the suggested name

- **WHEN** Shopping is selected under Category, Paid by Me is on, Min is "10", and "Save Current Filter…" is tapped on Filters
- **THEN** the user is asked for a name, with the title "Save Filter", and the field holds "Shopping, Paid by Me, 10 or more"

#### Scenario: saving

- **WHEN** Shopping is selected under Category, Min is "10", "Save Current Filter…" is tapped on Filters, the name is changed to " Big shopping ", and "Save" is tapped
- **THEN** SAVED FILTERS on Filters has "Big shopping"; "Save Current Filter…" becomes the disabled "Filter Saved"

#### Scenario: changing a condition again

- **WHEN** Shopping is selected under Category, Min is "10", "Save Current Filter…" is tapped on Filters, the name is changed to " Big shopping ", and "Save" is tapped; next, Min is changed to "20"
- **THEN** the button is again "Save Current Filter…", which can be tapped

#### Scenario: the same value

- **WHEN** after "Ten up", with Min "10", is saved, Lowest amount is changed to "10.0"
- **THEN** the button is still the disabled "Filter Saved", and "Apply saved filter Ten up" is still marked as selected

#### Scenario: the same name

- **WHEN** while there is already "Big shopping", Travel is selected under Category, "Save Current Filter…" is tapped, the name is changed to "Big shopping", and "Save" is tapped
- **THEN** SAVED FILTERS has only one "Big shopping", and after it is applied, Category is Travel

#### Scenario: an empty name and Cancel

- **WHEN** the name is cleared, or left with only spaces, and "Save" is tapped; or "Cancel" is tapped
- **THEN** in each case, no saved filter is added; on Android, "Save" is disabled while the name is empty

#### Scenario: cannot be saved

- **WHEN** while the local data cannot be written, with Shopping selected under Category, "Save Current Filter…" is tapped, "Shopping" is filled in as the name, and Save is tapped
- **THEN** "Unable to Save Settings" shows; Filters has no SAVED FILTERS section, the button is still "Save Current Filter…", which can be tapped, and the capsule row's Category is still "Shopping"

#### Scenario: each stored separately

- **WHEN** there are the groups Brisbane and Tokyo, and "Casey paid" is saved on Brisbane's screen
- **THEN** neither the expense list's Filters nor the Filters of Tokyo's screen has it

#### Scenario: shared ledger

- **WHEN** Brisbane is a shared ledger (sync), a filter is saved on Brisbane's screen, and then it is deleted
- **THEN** no sync event is written: the events waiting to upload have not grown in number

#### Scenario: Android

- **WHEN** on Android, Paid by Me is on, "Save Current Filter…" is tapped on Filters, "Filter name" is changed to "Mine", and "Save" is tapped
- **THEN** after the tap, a dialog with the title "Save Filter" shows, with Filters still behind it, the field holds "Paid by Me", and below it are "Cancel" and "Save"; after Save is tapped, the dialog closes, and SAVED FILTERS on Filters has "Mine"

### Requirement: LEDGER-162.1 (e2e android) On Android, the keyboard does not cover the filter name dialog

WHERE Android, WHILE the filter name dialog (LEDGER-143.3) and the keyboard are open, the mobile app SHALL keep the whole dialog between the status bar and the keyboard, with no part of it covered by the keyboard (for the gap and the system's text sizes, see LEDGER-163.1): the title "Save Filter", "Filter name", "Cancel" and "Save" can all be seen, and one tap on "Cancel" or "Save" takes effect by LEDGER-143.3, without dismissing the keyboard first. IF the whole dialog does not fit between the status bar and the keyboard, for example with the phone in landscape, THEN the mobile app SHALL instead keep "Filter name" and the text in it visible (for the manual check, see LEDGER-163.1); once the keyboard is dismissed, "Cancel" and "Save" can be seen and tapped.

#### Scenario: a small screen

- **WHEN** on a 360×640 dp Android phone, Min is "1", and "Save Current Filter…" is tapped on Filters
- **THEN** after the keyboard opens, "Save Filter", the "1 or more" in "Filter name", "Cancel" and "Save" are all above the keyboard and can be seen

#### Scenario: tapping Cancel with the keyboard open

- **WHEN** next, with the keyboard still open, "Cancel" is tapped once
- **THEN** the dialog closes, and Filters has no saved filter

#### Scenario: tapping Save with the keyboard open

- **WHEN** "Save Current Filter…" is tapped again, "Filter name" is changed to "Mine", and with the keyboard still open, "Save" is tapped once
- **THEN** the dialog closes, and SAVED FILTERS on Filters has "Mine"

#### Scenario: landscape

- **WHEN** a 360×640 dp Android phone is turned to landscape, Min is "1", "Save Current Filter…" is tapped on Filters, and then the back button is pressed to dismiss the keyboard
- **THEN** while the keyboard is open, the "1 or more" in "Filter name" can be seen; after the keyboard is dismissed, the dialog is still there, "Cancel" and "Save" can be seen, and one tap on "Cancel" closes the dialog

### Requirement: LEDGER-163.1 (manual) The filter name dialog and the keyboard on an Android phone

WHERE an Android phone, WHILE the filter name dialog (LEDGER-143.3) and the phone's own keyboard are open, and the whole dialog fits between the status bar and the keyboard, the mobile app SHALL keep the whole dialog between the status bar and the keyboard at every one of the system's text sizes (LEDGER-162.1), with no text cut off at the top or bottom; at the default text size, a gap SHALL be visible between the dialog's bottom edge and the keyboard, the dialog not touching the keyboard. IF the whole dialog does not fit, for example with the phone in landscape, THEN the mobile app SHALL keep the "Filter name" field and the text in it visible, the field not squashed, and the text not cut off at the top or bottom.

#### Scenario: the gap

- **WHEN** on an Android phone in portrait, Min is "1", "Save Current Filter…" is tapped on Filters, and then the gap between the dialog's bottom edge and the keyboard is tapped
- **THEN** after the keyboard opens, the dialog's four rounded corners can be seen, and there is a gap between its bottom edge and the keyboard; after the gap is tapped, the dialog is still open, and "Filter name" still holds "1 or more"

#### Scenario: the largest text size

- **WHEN** the system text size of a 360×640 dp Android phone in portrait is set to the largest, Min is "1", and "Save Current Filter…" is tapped on Filters
- **THEN** while the keyboard is open, "Save Filter", the "1 or more" in "Filter name", "Cancel" and "Save" can be seen, with no text cut off at the top or bottom

#### Scenario: landscape

- **WHEN** a 360×640 dp Android phone is turned to landscape, Min is "1", "Save Current Filter…" is tapped on Filters, then the back button is pressed to dismiss the keyboard, and "Save" is tapped
- **THEN** while the keyboard is open, the "Filter name" field and the "1 or more" in it can be seen, the field not squashed, and the text not cut off at the top or bottom; after "Save" is tapped, the dialog closes, and SAVED FILTERS on Filters has "1 or more"

### Requirement: LEDGER-144.1 Applies and deletes saved filters

WHILE the expense list or a group's screen has saved filters, the mobile app SHALL show at the top of Filters, above Date, a section with the heading "SAVED FILTERS", listing them from top to bottom in the order they were stored, one that was replaced going last; each has a row, with on the left a button with the accessibility label "Apply saved filter <name>", showing its name, its end fading out with a gradient when it does not fit (SHELL-68.1), and marked as selected when this screen's filter is the same as its conditions, except the one with no conditions (LEDGER-141.2), which is not marked; and on the right a button with the accessibility label "Delete saved filter <name>". WHEN the user taps "Apply saved filter <name>", the mobile app SHALL replace this screen's filter with its conditions, keeping none of the earlier conditions, leave the period, the sort order and the search unchanged, and close Filters. WHEN the user taps "Delete saved filter <name>", the mobile app SHALL show an alert with the title "Delete “<name>”?" and no message, with the options "Cancel" and a destructive "Delete": Delete deletes it from the local data, and this screen's filter is unchanged; Cancel does not delete it. IF the deletion cannot be saved to the local data, THEN the mobile app SHALL show LEDGER-140.2's alert, and this saved filter is still listed. The mobile app SHALL show no such section when this screen has no saved filters.

#### Scenario: listing

- **WHEN** "Big shopping" and "Mine" are saved on the expense list, in that order, and Filters is opened
- **THEN** at the top is "SAVED FILTERS", below it from top to bottom are the two rows "Big shopping" and "Mine", and only below them is Date

#### Scenario: no saved filters

- **WHEN** Filters is opened before any filter has been saved
- **THEN** there is no "SAVED FILTERS", and the first row is Date

#### Scenario: applying

- **WHEN** today is `2026-10-30`, "Big shopping" is Shopping under Category and Min "10", and while the period is September 2026, the sort order is Oldest First and there is no filter, "Apply saved filter Big shopping" is tapped on Filters
- **THEN** Filters closes; the capsule row's Category is "Shopping" and its Amount is "10 or more"; the period row is still "September 2026", and the sort button is still "Sort By, Oldest First"

#### Scenario: replacing the earlier conditions

- **WHEN** "Big shopping" is Shopping under Category and Min "10", and it is applied while Paid by Me is on and Travel is selected under Category
- **THEN** Paid by Me is off, and Category has only Shopping

#### Scenario: selected

- **WHEN** "Big shopping" is Shopping under Category and Min "10"; after "Big shopping" is applied, Filters is opened, and then Min is changed to "20"
- **THEN** when Filters opens, "Apply saved filter Big shopping" is marked as selected; after the change, it is not marked

#### Scenario: deleting

- **WHEN** "Big shopping" is Shopping under Category and Min "10"; while the filter is "Big shopping"'s conditions, "Delete saved filter Big shopping" is tapped, and "Delete" is tapped in the alert
- **THEN** the alert's title is "Delete “Big shopping”?", and its options are "Cancel" and "Delete"; after the tap, SAVED FILTERS does not have it, and the filter is still Shopping under Category and Min "10"

#### Scenario: Cancel

- **WHEN** "Delete saved filter Mine" is tapped, and "Cancel" is tapped in the alert
- **THEN** "Mine" is still there

#### Scenario: cannot be deleted

- **WHEN** while the local data cannot be written, "Delete saved filter Big shopping" is tapped, and then the alert's "Delete"
- **THEN** "Unable to Save Settings" shows; SAVED FILTERS still has "Big shopping"

#### Scenario: relaunching

- **WHEN** after "Big shopping" is saved, the app is relaunched, and Filters is opened
- **THEN** SAVED FILTERS has "Big shopping"

#### Scenario: importing

- **WHEN** after "Big shopping" is saved on one phone, the data is exported, and this export file is imported on another phone, on which "Mine" is saved
- **THEN** when the import finishes, that phone's SAVED FILTERS has only "Big shopping"

### Requirement: LEDGER-416.1 A stored filter in a form the app does not write is no filter

IF the filter that the local data holds for the expense list or for a group's screen has a condition in a form the mobile app does not write, THEN the mobile app SHALL show that screen with no filter and leave what is stored as it is: wherever a requirement speaks of this screen's filter, the screen has none (LEDGER-129.1, LEDGER-131.1, LEDGER-132.1, LEDGER-133.2, LEDGER-137.1, LEDGER-139.1, LEDGER-142.1, LEDGER-143.3, LEDGER-352.1, LEDGER-381.1). The form the mobile app writes is: Category's, Ledger's and Paid by's selection each a list of texts, none of them an empty text, and the list empty when nothing is selected; Paid by Me on or off; Min, Max and Currency each a text. Only that form counts: a text is in it whatever it says, an empty text under a selection aside, and so is a stored filter that holds something besides these conditions, so the screen uses both as stored (LEDGER-140.2). One condition in another form leaves the screen with none of the stored conditions, those in the right form included. The screen is shown so each time it reads the local data, also after a relaunch and while the local data cannot be written, with no alert and without SHELL-60.1's error. What is stored stays as it is until this screen's filter is next written: showing the screen writes nothing for it, nor does adding or restoring an expense or a repayment, which finds no filter to clear (LEDGER-142.1, LEDGER-352.1, LEDGER-381.1), and the user's next change of a condition starts from no filter and is stored as any other (LEDGER-140.2). Each screen goes by what is stored for it alone: the filter of another screen, and this screen's saved filters (LEDGER-417.1), are as they are stored.

#### Scenario: a condition written twice, the second time in another form

- **WHEN** the name is "Taylor"; the personal expenses "Shoes" of Shopping, 20.00 USD, and "Coffee run" of Food & Dining, 8.75 USD, and Brisbane's "Dinner" of 60.00 USD, paid by Taylor, and "Taxi" of 30.00 USD, paid by Casey, each shared by Taylor and Casey, are added in that order, on four days of this month, and the data is exported; in the export file, the text stored as the expense list's filter is edited to write Category's selection twice, first as a list holding "Shopping" and then as the number 7, with every other condition off; and this file is picked with Import Data on another phone
- **THEN** "Replace All Data?" shows as for any export file; after "Replace" is tapped, the expense list's header has "Filters", there is no capsule row, the first date line has no count, and the cards from top to bottom are Taxi, Dinner, Coffee run, Shoes; Filters has "Category, Any", "Ledger, All", Paid by Me off and the two amount fields empty, and "Save Current Filter…" and "Clear Filters" are disabled

#### Scenario: each condition

- **WHEN** in the first scenario's file, the expense list's stored filter instead writes a second time Category's selection as the text "Shopping", Ledger's selection as the number 7, Paid by Me as the text "yes" or the number 1, Min as the number 25, Max as the number 9, or Currency as the number 7, each after a first time in the form the app writes; or the filter stored for Brisbane's screen so writes Paid by's selection as the number 7, or Min as the number 50
- **THEN** in each case the import takes the file, and that screen has no filter: the expense list's cards are Taxi, Dinner, Coffee run, Shoes, and those of Brisbane's screen are Taxi, Dinner

#### Scenario: a choice that is not a text, or is an empty text

- **WHEN** the expense list's stored filter has, under Category, a list holding "Shopping" and the number 7, or "Shopping" and an empty text; or, under Ledger, a list holding the personal space and the number 7, the personal space and an empty text, or only an empty text; or the filter stored for Brisbane's screen has, under Paid by, a list holding Casey and a null, Casey and an empty text, or only an empty text
- **THEN** in each case that screen has no filter: the expense list's cards from top to bottom are Taxi, Dinner, Coffee run, Shoes, those of Brisbane's screen are Taxi, Dinner, and neither screen has a capsule row

#### Scenario: the conditions in the right form go too

- **WHEN** the expense list's stored filter has "Shopping" selected under Category and Max "9", and writes Min a second time as the number 10
- **THEN** the expense list has no capsule row, and the cards from top to bottom are Taxi, Dinner, Coffee run, Shoes

#### Scenario: another screen's filter

- **WHEN** the expense list's stored filter is that of the first scenario, and the filter stored for Brisbane's screen is Casey under Paid by; or the filter stored for Brisbane's screen writes Paid by's selection a second time as the number 7, and the expense list's is Shopping under Category
- **THEN** in the first case, the expense list has no filter, and on Brisbane's screen the capsule row's Paid by is "Paid by Casey", the only card is Taxi's, and the first date line has "1 item"; in the second, the expense list's capsule row has "Shopping", its only card is Shoes's, and Brisbane's screen has no filter

#### Scenario: adding and restoring an expense

- **WHEN** the filter stored for Brisbane's screen has Min "500" and writes Category's selection twice, first as a list holding "Shopping" and then as the number 7, and without Brisbane's screen being opened, a Brisbane expense "Hotel" of 90.00 USD, dated today, is added on the Expenses tab; or that text is stored as the expense list's filter, the personal expense "Lunch" of 12.00 USD, dated before Shoes, is in the trash, and Lunch is restored on Trash
- **THEN** the form closes with no alert, the expense list's cards from top to bottom are Hotel, Taxi, Dinner, Coffee run, Shoes, and those of Brisbane's screen are Hotel, Taxi, Dinner, with no filter on either; Lunch is restored with no alert, and the expense list's cards are Taxi, Dinner, Coffee run, Shoes, Lunch, with no filter; when the data is exported after either, the text stored as that screen's filter in the new export file is the one in the imported file

#### Scenario: recording and restoring a repayment

- **WHEN** with the first scenario's expenses, Casey repaying Taylor 10.00 USD and Taylor repaying Casey 5.00 USD are recorded in Brisbane, and the second is deleted, before the data is exported; in the export file, the filter stored for Brisbane's screen is edited to have Min "500" and to write Paid by's selection twice, first as a list holding Casey and then as the number 7; and after the import, Casey repaying Taylor 3.00 USD is recorded on New Repayment; or instead the "You paid Casey" repayment is restored on Brisbane's Deleted Expenses; or instead the "Casey paid you" repayment is deleted on its details screen and "Undo" is tapped on the message
- **THEN** in each case no alert shows, and Brisbane's screen has no capsule row, the cards Taxi, Dinner, and the repayment rows: two "Casey paid you" rows after the recording, "You paid Casey" above "Casey paid you" after the restore, and "Casey paid you" after the Undo; when the data is exported after any of the three, the text stored as the filter of Brisbane's screen in the new export file is the one in the imported file

#### Scenario: relaunching, then changing a condition

- **WHEN** the expense list's stored filter has Paid by Me on and writes Category's selection as in the first scenario; after the import, the app is relaunched; then "25" is typed in Lowest amount, and the app is relaunched again
- **THEN** after the first relaunch, the expense list has no filter, and its cards are Taxi, Dinner, Coffee run, Shoes; after "25" is typed, the capsule row has "Category", "Ledger" and "Paid by Me", all off, and "25 or more", and the only card is Dinner's, of which Taylor's share is 30.00 USD; after the second relaunch, the capsule row and the card are the same, and Filters has "Category, Any", Paid by Me off, and "25" in Lowest amount

#### Scenario: the local data cannot be written

- **WHEN** the filter stored for Brisbane's screen writes Paid by's selection twice, first as a list holding Casey and then as the number 7; and after the import, while the local data cannot be written, Brisbane's screen is opened
- **THEN** no alert shows, and there is no "Unable to Load Local Data"; Brisbane's screen has no capsule row, and its cards from top to bottom are Taxi, Dinner

#### Scenario: nothing is written for it

- **WHEN** the text of the first scenario is stored as the filter of both the expense list and Brisbane's screen; after the import, the expense list and its Filters are shown, then Brisbane's screen and its Filters, the app is relaunched, and the data is exported again
- **THEN** in the new export file, the text stored as the filter of each of the two is the one in the imported file

#### Scenario: a filter in the form the app writes is used as stored

- **WHEN** the expense list's stored filter writes Min twice, first as "5" and then as "25", with Max "40"; or has Currency "usd" and every other condition off; or has Min "25" and, after its seven conditions, a key "extra" holding the number 7
- **THEN** in the first case, the capsule row's Amount is "25 – 40", the only card is Dinner's, and the first date line has "1 item"; in the second, the header has "Filters, on", the capsule row has "Category", "Ledger", "Paid by Me", "Amount" and "usd", there is no card, and Filters has "Currency, usd"; in the third, the capsule row's Amount is "25 or more", and the only card is Dinner's

### Requirement: LEDGER-417.1 A saved filter stored in a form the app does not write is left out

IF one of the saved filters that the local data holds for the expense list or for a group's screen is in a form the mobile app does not write, THEN the mobile app SHALL leave that one out of this screen's saved filters and leave what is stored as it is: wherever a requirement speaks of this screen's saved filters, that one is not among them, and the others are, in the order they are stored, also when none is left (LEDGER-141.2, LEDGER-143.3, LEDGER-144.1). The form the mobile app writes is a name with its conditions: the name a text that is not empty and that trimming leaves unchanged (LEDGER-143.3), and the conditions every condition LEDGER-416.1 names, each in the form it gives there; as there, only that form counts, and a saved filter that holds something besides its name and these conditions is in it. The screen is shown so each time it reads the local data, also after a relaunch and while the local data cannot be written, with no alert and without SHELL-60.1's error. What is stored stays as it is until this screen's saved filters are next written, by a save (LEDGER-143.3), a delete (LEDGER-144.1) or the drop of a category that no longer exists (LEDGER-141.2): showing the screen writes nothing for the one left out, and what that next write stores is this screen's saved filters, so the one left out is no longer stored. This screen's filter is as it is stored, whatever its saved filters are (LEDGER-416.1).

#### Scenario: one in another form between two in the right form

- **WHEN** with the expenses of LEDGER-416.1's first scenario, the data is exported; in the export file, the expense list's saved filters are edited to be, in this order, "Big", with Min "25", the number 7, and "Small", with Max "9"; and this file is picked with Import Data on another phone
- **THEN** "Replace All Data?" shows as for any export file; after "Replace" is tapped, the expense list has no filter and the cards Taxi, Dinner, Coffee run, Shoes; SAVED FILTERS on Filters lists "Big" and "Small", in that order, neither marked as selected, with "Delete saved filter Big" and "Delete saved filter Small"; after "Apply saved filter Small" is tapped, the capsule row's Amount is "9 or less", the only card is Coffee run's, and in Filters "Small" is marked as selected and the button is "Filter Saved"

#### Scenario: each form that is left out

- **WHEN** in place of the number 7, the saved filters hold a text, a null, an empty list, conditions with no name around them, a name with no conditions, conditions with no name, "Bad" with conditions that are the number 7 or a null or hold nothing, "Bad" with the conditions Min "10" and no Max, "Bad" with conditions whose Category selection is the number 7, a list holding "Shopping" and the number 7, or a list holding "Shopping" and an empty text, whose Ledger selection is the number 7, a list holding the number 7, or a list holding an empty text, whose Paid by Me is the text "yes", whose Min is the number 10, whose Max is the number 9, or whose Currency is the number 7; or the conditions Min "10" under a name that is the number 7, a null, empty, two spaces, or " Pad ", with a space at each end; or, with the same three stored for Brisbane's screen, "Bad" there has conditions whose Paid by selection is the number 7, a null, a list holding the number 7, or a list holding an empty text
- **THEN** in each case SAVED FILTERS on that screen's Filters lists only "Big" and "Small", in that order

#### Scenario: none in the right form

- **WHEN** the expense list's saved filters are edited to hold only the number 7
- **THEN** the expense list shows the cards Taxi, Dinner, Coffee run, Shoes; Filters has no "SAVED FILTERS", and its first row is Date

#### Scenario: saving and deleting among them

- **WHEN** the expense list's saved filters are, in this order, "Big", the number 7, " Pad ", with Min "10", and "Small"; after the import, "5" is typed in Lowest amount and saved as "New"; then "Delete saved filter Big" is tapped, and "Delete" in the alert; and the app is relaunched
- **THEN** after the save, SAVED FILTERS lists "Big", "Small" and "New", with only New marked as selected; after the delete, it lists "Small" and "New", and no other alert has shown; after the relaunch, it lists the same two; when the data is then exported, the export file's saved filters of the expense list are "Small", with Max "9", and "New", with Min "5", and nothing else

#### Scenario: a category that no longer exists is dropped beside one left out

- **WHEN** the expense list's saved filters are, in this order, the number 7, "Gone", with "Nope" selected under Category, a name no category has, and Min "25", " Pad ", with Min "10", and "Small"; after the import, Filters is opened and "Apply saved filter Gone" is tapped; and the data is exported
- **THEN** SAVED FILTERS lists "Gone" and "Small"; after Gone is applied, the capsule row has "Category", off, and "25 or more", and the only card is Dinner's; the export file's saved filters of the expense list are "Gone", with Min "25" and nothing selected under Category, and "Small", with Max "9", and nothing else

#### Scenario: not counted as saved

- **WHEN** the expense list's stored filter is Min "25", and its saved filters hold only the conditions Min "25" under a name that is the number 7
- **THEN** the only card is Dinner's; Filters has no "SAVED FILTERS", and its button is "Save Current Filter…", which can be tapped

#### Scenario: the screen's own filter

- **WHEN** the expense list's stored filter is Min "25", and its saved filters hold only the number 7; or its stored filter is that of LEDGER-416.1's first scenario, and its saved filters hold only "Big"
- **THEN** in the first case, the capsule row's Amount is "25 or more", the only card is Dinner's, and Filters has no "SAVED FILTERS"; in the second, the expense list has no filter, SAVED FILTERS lists "Big", and after it is applied, the capsule row's Amount is "25 or more"

#### Scenario: a group's screen

- **WHEN** the saved filters stored for Brisbane's screen hold only the number 7, and the expense list's hold only "Big"
- **THEN** Brisbane's screen has the cards Taxi, Dinner, and its Filters has no "SAVED FILTERS"; the expense list's SAVED FILTERS lists "Big"

#### Scenario: the local data cannot be written, and nothing is written for it

- **WHEN** after the import of the first scenario, while the local data cannot be written, the user leaves the Expenses tab, comes back and opens Filters; then, once it can be written, the app is relaunched, Filters is opened again, and the data is exported again
- **THEN** each time, SAVED FILTERS lists "Big" and "Small", and no alert shows; in the new export file, the text stored as the expense list's saved filters is the one in the imported file

#### Scenario: a saved filter in the form the app writes is listed

- **WHEN** the expense list's saved filters are "None", with every condition off, and "Small"; or "Extra", with Min "25", which holds a key "extra" with the number 7 both beside its name and after its seven conditions, and "Small"
- **THEN** in the first case, SAVED FILTERS lists "None" and "Small", and after None is applied, the expense list has no capsule row and the cards Taxi, Dinner, Coffee run, Shoes; in the second, it lists "Extra" and "Small", and after Extra is applied, the capsule row's Amount is "25 or more" and the only card is Dinner's

### Requirement: LEDGER-145.2 (manual) The capsule row, the menus, the Amount popup and naming on a phone

WHERE an iPhone or an Android phone, the mobile app SHALL let the capsule row be scrolled left and right with a finger when it does not fit, a capsule going out of sight only at the left or right edge of the screen; capsules other than Paid by Me have a down arrow after their text; when the period changes (LEDGER-115.1), the capsule row stays where it is and does not slide away with the period; in dark appearance, capsules that are off and on can still be told apart. With the list scrolled so that the period row is just out of view while the capsule row is still in view, when the filter is changed on the capsule row, the list SHALL stay where it was (LEDGER-147.4). WHERE an iPhone, while the Amount popup (LEDGER-135.1) is open, the keyboard SHALL not cover its two fields, and the two fields SHALL hold the current Min and Max; tapping a card beneath while the Amount popup is open SHALL only close the popup, not open that card (LEDGER-135.1). WHERE an Android phone, the Amount sheet (LEDGER-150.1) SHALL be entirely above the keyboard, its two fields holding the current Min and Max, and swiping it down closes it; the Currency capsule's menu (LEDGER-136.2) SHALL close once an option is tapped; as soon as the filter name dialog (LEDGER-143.3) opens, the keyboard SHALL already be open, with the cursor after the suggested name in Filter name, and what is typed follows the name; the menus of the period name, the sort button and the capsules (LEDGER-111.2, LEDGER-149.1, LEDGER-136.2), the capsules, the Amount sheet and the filter name dialog SHALL, in light and dark appearance and at the system's largest text size, look the same as the same kind of component in Android's built-in apps: the menus like the "Most recent" menu on App notifications in Settings, the capsules like Contacts' filter chips, the Amount sheet like the sheet that rises when "All contacts" is tapped in Contacts, and the dialog like Settings' dialog for changing the device name, with the same shape, rounded corners, and checkmark and different background of the selected option, and their text growing with the text size as theirs does. Their colors do not follow the built-in apps: they SHALL use the app's colors on Android, the accent, background, text and divider colors being the same as the rest of the screen (SHELL-34.1), the whole screen in one set of colors. Whether they are light or dark SHALL follow the app's appearance option (SHELL-29.1), not the phone's appearance: when the appearance option is Dark and the phone is light, they are all dark; when the appearance option is Light and the phone is dark, they are all light.

#### Scenario: scrolling left and right

- **WHEN** the expense list has expenses in JPY and USD, two categories are selected under Category and two ledgers under Ledger, Min is "10", and Max is "5000"
- **THEN** the capsule row is wider than the screen, and dragging left with a finger shows the last capsule, Currency; capsules are cut off only at the edges of the screen

#### Scenario: arrows

- **WHEN** the expense list has expenses in JPY and USD, and has a filter
- **THEN** the capsules of Category, Ledger, Amount and Currency each have a down arrow after their text; Paid by Me's does not

#### Scenario: changing the period

- **WHEN** while there is a filter, the user swipes right on the period name
- **THEN** the period name, the total and the cards follow the finger, and the capsule row stays where it is

#### Scenario: dark appearance

- **WHEN** the appearance option is Dark, and Paid by Me is on
- **THEN** on an iPhone, the Paid by Me capsule is the accent color with white text, and the other capsules have a gray background lighter than the page's background; on Android, the Paid by Me capsule has a dark tone of the accent color as its background, and the other capsules have an outline that can be seen, as in Contacts in dark appearance

#### Scenario: the list does not move when the filter is changed on the capsule row

- **WHEN** this month has more expenses than fit on the screen, Paid by Me is on, and Min is "1"; the list is scrolled up until the period row is just out of view while the capsule row is still in view, and the Paid by Me capsule is tapped; on Android, the "Category" capsule is then tapped, a category is chosen, and the user taps outside the menu
- **THEN** Paid by Me is turned off, the Amount capsule is still "1 or more", the list stays where it was, and the capsule row does not move out from under the finger; on Android, the same after a category is chosen

#### Scenario: the Amount popup

- **WHEN** on an iPhone, the Amount capsule is tapped; on Android, the Amount capsule is tapped
- **THEN** on an iPhone, the popup and its two fields are all above the keyboard; on Android, the sheet and its two fields are all above the keyboard

#### Scenario: the popup holds the current numbers

- **WHEN** while Min is "5" and Max is "10", the "Amount, 5 – 10" capsule is tapped
- **THEN** in the iPhone's popup and in Android's sheet, Lowest amount is "5", and Highest amount is "10"

#### Scenario: tapping outside the popup

- **WHEN** on an iPhone, Min is "1", the Amount capsule is tapped, and while the popup is open, a card beneath is tapped
- **THEN** the popup closes, the keyboard is dismissed, and that card's details screen does not open

#### Scenario: Android's Currency and swiping down

- **WHEN** on an Android phone, the expense list has expenses in JPY and USD, Min is "1", the "Currency" capsule is tapped, and "JPY" is tapped; then the "Amount, 1 or more" capsule is tapped, and the sheet is swiped down
- **THEN** after JPY is tapped, the menu closes, and the capsule's accessibility label is "Currency, JPY"; after the swipe down, the sheet closes, the keyboard is dismissed, and the capsule is still "Amount, 1 or more"

#### Scenario: naming on Android

- **WHEN** on an Android phone, Min is "1", "Save Current Filter…" is tapped on Filters, and the user types without tapping the field
- **THEN** when the dialog opens, the keyboard is already open, with the cursor after the suggested name in Filter name; what is typed follows the name

#### Scenario: compared with Android's built-in apps

- **WHEN** on an Android phone, in light appearance, in dark appearance and at the system's largest text size, in that order, the menus of the period name, the sort button and the Category capsule, a capsule row with capsules that are on and off, the Amount sheet and the filter name dialog are opened, and so are the "Most recent" menu on App notifications in Settings, Contacts' filter chips, the sheet that rises when "All contacts" is tapped in Contacts, and Settings' dialog for changing the device name
- **THEN** the menus, capsules, sheet and dialog have the same shape, rounded corners and selected look as the same kind of component in the built-in apps, and their text grows with the text size as theirs does; the colors are the app's accent, background and text colors, looking like one set with the period row and the cards

#### Scenario: on Android, the app's appearance differs from the phone's

- **WHEN** the Android phone is in light appearance, the app's appearance option is Dark, and the menu of the period name, the Category capsule's menu, the Amount sheet and the filter name dialog are opened; then the phone is switched to dark appearance and the app's appearance option to Light, and the same is done once more
- **THEN** the first time, the capsules, menus, sheet and dialog are all dark, like the app's screens; the second time, they are all light

### Requirement: LEDGER-151.1 The card of an expense that needs review has one more line with the mark

WHILE an expense needs review (sync), the mobile app SHALL show one more line on each of its cards, below the category line, holding the mark: a warning icon, on iOS the SF Symbol `exclamationmark.triangle.fill` and on Android the Material Symbol `warning`, followed by the text "Your change was replaced"; the rest of the card is unchanged (LEDGER-33.5, LEDGER-65.4, GROUPS-61.7), and the screen reader reads "Your change was replaced" after the date, not reading the icon. The card of an expense that does not need review has no such line; an expense in the trash does not count as needing review, so the cards on Deleted Expenses have none either.

#### Scenario: a group's screen

- **WHEN** the name is "Taylor", and Brisbane is a shared ledger; you change Dinner's amount to 120.00, and then another phone's 90.00 is applied (sync)
- **THEN** on Brisbane's screen, Dinner's card shows, in order, "Dinner", "$90.00", "Food & Dining", "Paid by Casey" and "Your change was replaced"; the screen reader reads one button: "Dinner", "$90.00", "Food & Dining", "Paid by Casey", "Oct 30, 2026" and "Your change was replaced", in order

#### Scenario: the expense list

- **WHEN** in the same situation, the expense list is looked at
- **THEN** Dinner's card shows, in order, "Dinner", "$30.00", "Food & Dining", "Brisbane" and "Your change was replaced"

#### Scenario: the category expenses screen

- **WHEN** in the same situation, the Food & Dining row is tapped on Brisbane's Insights; or the Food & Dining row is tapped on personal Insights
- **THEN** on the category expenses screen (INSIGHTS-49.1), Dinner's card shows, for the former, in order, "Dinner", "$90.00", "Food & Dining", "Paid by Casey" and "Your change was replaced", and for the latter, in order, "Dinner", "$30.00", "Food & Dining", "Brisbane" and "Your change was replaced"

#### Scenario: the icon

- **WHEN** this card is looked at on iOS and on Android
- **THEN** the icon before "Your change was replaced" is `exclamationmark.triangle.fill` on iOS, and `warning` on Android

#### Scenario: an expense that does not need review

- **WHEN** the other phone's event changed only Dinner's title and note; or it changed the amount to 90.00 only after seeing your 120.00; Brisbane also has a Taxi that nobody has changed
- **THEN** none of these cards has "Your change was replaced"

#### Scenario: the current unit the same as yours again

- **WHEN** while Dinner needs review, another event is applied that has seen 90.00 and changes the money unit back to 12000 USD, Casey paying 12000, with shares of Blake 4000, Taylor 4000 and Casey 4000, in that order
- **THEN** Dinner's card has no "Your change was replaced"

#### Scenario: the trash

- **WHEN** while Dinner needs review, it is moved to the trash, Brisbane's Deleted Expenses is looked at, and then it is restored
- **THEN** Dinner's card on Deleted Expenses has no "Your change was replaced"; after it is restored, its card on the expense list has it again

#### Scenario: relaunching

- **WHEN** the app is relaunched while Dinner needs review
- **THEN** on the expense list and on Brisbane's screen, Dinner's card still has "Your change was replaced"

### Requirement: LEDGER-152.5 The details screen of an expense that needs review lists the current unit and your unit at the very top

WHILE an expense needs review (sync), the mobile app SHALL show the mark's block at the very top of its details screen, above the expense's title, holding, from top to bottom: LEDGER-151.1's icon and "Your change was replaced"; "This expense was changed on another phone before your change reached it. Choose which version to keep."; "CURRENT" and the current unit; the line that names who changed it, when LEDGER-414.1 gives one; "YOURS" and your unit; and two buttons with the role button and the accessibility labels "Keep Current" and "Use Mine" (LEDGER-153.1, LEDGER-154.1). Each unit has three lines, in order: the full amount, in that unit's currency and the phone region's currency format (LEDGER-40.2); "Paid by <payer>"; "Split between <people sharing>"; the people are in their order in that unit, separated by ", ", each by their current name, your member with " (You)" added, and a former member by the name stored for them (LEDGER-66.6). When a unit has two or more payments, each person's name on the "Paid by" line is followed by a space and the amount they paid, in the same format as the full amount, so the two units can be told apart even when they differ only in how much each person paid. When a unit's shares are not the result of splitting the full amount evenly in that unit's order by LEDGER-6.1, each person's name on the "Split between" line is also followed by a space and their share, in the same format as the full amount, so the two units can be told apart even when they differ only in how much each person shares; when they are the result of splitting evenly, only the names are written. When a unit carries a split this app writes (sync's SYNC-435.1), one more line below these three says its split: "Split by percentage" for By percentage, "Split by amount" for By amount, "Split by item" for By item; when it carries no split, or the split it carries is not one this app writes, there is no such line, and the same holds for a unit split Equally. When every line of the two units is the same, that is, the two units differ only in the numbers or items of the split or in the Left over settings (LEDGER-414.1's line is not a line of a unit, and is not compared), one more line, "Only the details of the split differ.", is below the "YOURS" unit and above the two buttons; when any line differs, there is no such line. Below the block is the details screen's own content, shown by the current unit, "HOW IT WAS SPLIT" too (LEDGER-288.3); when an expense comes to need review while its details screen is open, the block appears without the screen being reopened, and when it no longer needs review, the block disappears without the screen being reopened, the same when the event applied changed only the split the money unit carries. When the expense does not need review, there is no such block; nor is there one on the read-only details screens of Trash and Deleted Expenses (LEDGER-78.5, LEDGER-242.2).

#### Scenario: different amounts

- **WHEN** the name is "Taylor", and Brisbane's roster has no record of the other phone; you change Dinner's amount to 120.00, then that phone's 90.00 is applied, and Dinner's details screen is opened
- **THEN** from top to bottom are, in order, "Your change was replaced", "This expense was changed on another phone before your change reached it. Choose which version to keep.", "CURRENT", "$90.00", "Paid by Casey", "Split between Blake, Taylor (You), Casey", "YOURS", "$120.00", "Paid by Casey", "Split between Blake, Taylor (You), Casey", "Keep Current", "Use Mine", and then "Dinner", "$90.00" and the rest of the details screen's content

#### Scenario: the same amount, different payers and shares

- **WHEN** you change Dinner's payer to Taylor (the amount still 10001), and then another phone's event is applied that has not seen this and changes the money unit to 10001 USD, Casey paying 10001, with shares of Blake 5001 and Casey 5000, in that order
- **THEN** under "CURRENT" are "$100.01", "Paid by Casey" and "Split between Blake, Casey"; under "YOURS" are "$100.01", "Paid by Taylor (You)" and "Split between Blake, Taylor (You), Casey"

#### Scenario: different currencies

- **WHEN** you change Dinner's amount to 120.00, and then another phone's event is applied that has not seen this and changes the money unit to 9000 JPY, Casey paying 9000, with shares of Blake 3000, Taylor 3000 and Casey 3000, in that order
- **THEN** the full amount under "CURRENT" is "¥9,000", and the one under "YOURS" is "$120.00"

#### Scenario: a member renamed or removed

- **WHEN** after Dinner comes to need review, Casey is renamed "Cass", and Blake is removed from Brisbane
- **THEN** each of the two units has "Paid by Cass" and "Split between Blake, Taylor (You), Cass"

#### Scenario: overwritten while the details screen is open

- **WHEN** you change Dinner's amount to 120.00, and another phone's 90.00 is applied while Dinner's details screen is open
- **THEN** without the screen being reopened, this block is at the very top of the details screen, and the amount below it is "$90.00"

#### Scenario: opened from a group's screen

- **WHEN** while Dinner needs review, its card is tapped on Brisbane's screen
- **THEN** this block is at the very top of the details screen

#### Scenario: an expense that does not need review

- **WHEN** the details screen of Taxi, which has never been overwritten, is opened
- **THEN** there is no such block, and at the very top is "Taxi"

#### Scenario: the read-only details screen

- **WHEN** while Dinner needs review, it is moved to the trash, and its card is tapped on Brisbane's Deleted Expenses
- **THEN** at the very top of the read-only details screen is "This expense is in Deleted Expenses.", with no such block, and no "Keep Current" or "Use Mine"

#### Scenario: two payers, differing only in how much each person paid

- **WHEN** you change Dinner's payments to Taylor's 4001 and Casey's 6000, in that order (the amount still 10001), and then another phone's event is applied that has not seen this and changes the payments to Taylor's 6000 and Casey's 4001, in that order
- **THEN** under "CURRENT" are "$100.01", "Paid by Taylor (You) $60.00, Casey $40.01" and "Split between Blake, Taylor (You), Casey"; under "YOURS" are "$100.01", "Paid by Taylor (You) $40.01, Casey $60.00" and "Split between Blake, Taylor (You), Casey"

#### Scenario: differing only in how much each person shares

- **WHEN** you change Dinner's split to By percentage, Blake 50, Taylor 25, Casey 25 (the amount still 10001), and then another phone's event is applied that has not seen this and changes the money unit to 10001 USD, Taylor paying 10001, with shares of Blake 3334, Taylor 3334 and Casey 3333, in that order
- **THEN** under "CURRENT" are "$100.01", "Paid by Taylor (You)" and "Split between Blake, Taylor (You), Casey", with no fourth line; under "YOURS" are "$100.01", "Paid by Casey", "Split between Blake $50.01, Taylor (You) $25.00, Casey $25.00" and "Split by percentage"; there is no "Only the details of the split differ."

#### Scenario: differing only in the split

- **WHEN** you change the split of Lunch, 10000 USD split evenly between Taylor and Casey, to By percentage, Taylor 50, Casey 50, and then another phone's event is applied that has not seen this and changes the money unit to one with the same amount, currency, payments and shares, carrying the split By amount, Taylor 50, Casey 50
- **THEN** under "CURRENT" are "$100.00", "Paid by Casey", "Split between Taylor (You), Casey" and "Split by amount"; under "YOURS" the first three lines are the same, and the fourth line is "Split by percentage"; there is no "Only the details of the split differ."

#### Scenario: differing only in an item's name

- **WHEN** for Dinner, 10001 USD By item, with "Wine" 70.01 only for Taylor and "Steak" 30 only for Casey, you change "Wine" to "Red wine", and then another phone's event is applied that has not seen this and changes "Steak" to "Ribeye", its amount, currency, payments and shares all the same
- **THEN** each of the two units is "$100.01", "Paid by Casey", "Split between Taylor (You) $70.01, Casey $30.00" and "Split by item"; below the "YOURS" unit is "Only the details of the split differ.", and then "Keep Current" and "Use Mine"; HOW IT WAS SPLIT on the details screen below is "Wine" and "Ribeye"

#### Scenario: one unit Equally, one with no split

- **WHEN** you change Dinner's amount to 120.00, and then another phone's event is applied that has not seen this and changes the money unit to 9000 USD, Casey paying 9000, with shares of Blake 2000, Taylor 3000 and Casey 4000, in that order, carrying no split
- **THEN** each of the two units has only three lines, with no line saying the split

#### Scenario: no longer needing review while the details screen is open

- **WHEN** the same Lunch, differing only in the split, needs review, and its details screen is open; then a later event of the other phone is applied that changes the money unit back to exactly your unit, carrying the split By percentage, 50 and 50
- **THEN** without the screen being reopened, the mark's block disappears, with no "Keep Current" or "Use Mine"; HOW IT WAS SPLIT on the details screen is "By percentage"

### Requirement: LEDGER-414.1 The block of an expense that needs review names the member who changed the current unit

WHILE an expense needs review (sync), and the roster of its shared ledger has a record of the device that wrote the current unit that represents a member of this group, the mobile app SHALL show one more line in the mark's block on its details screen (LEDGER-152.5), below the last line of the current unit and above "YOURS": "Changed by <name>", the name written as the people on the block's other lines are, by their current name, your member with " (You)" added. The device that wrote the current unit is the device ID in the stamp the local data holds for this expense's money unit (sync's SYNC-1.1), and its record is the roster record whose ID is that device ID (sync's SYNC-250.2); a member a record represents is a member of the group on this phone whatever their "removed" unit says (sync's SYNC-36.4), so the line never names a former member. The block has no such line, and is otherwise as LEDGER-152.5 says, when the roster has no record of that device (an approval, a takeover and a phone move write them: sharing's SHARING-196.2, SHARING-323.1 and SHARING-353.1); when the record represents nobody, because that phone left the shared ledger (sharing's SHARING-271.1); and when the member ID it represents is not a member of this group on this phone. The line names whoever the record represents now, also when that is your member (another phone of yours, or this phone), and also when the device wrote the unit while its record represented another member or nobody. Only the stamp of the money unit says which device wrote it, whichever way the unit reached this phone: in an event, whichever events of the expense were applied after it, or in a snapshot (sync's SYNC-168.1), whichever phone sent it. It follows the local data without the screen being reopened: it appears when the record is applied or when the member it represents becomes a member of the group, shows the new name when that member is renamed, names the other member when the current unit is replaced by one another device wrote, and disappears when the record comes to represent nobody. The line on the card (LEDGER-151.1) names nobody.

#### Scenario: the other phone's member

- **WHEN** the name is "Taylor", and Brisbane's roster has a record of `phone-b` that represents Casey; you change Dinner's amount to 120.00, then `phone-b`'s 90.00 is applied, and Dinner's details screen is opened
- **THEN** from top to bottom are, in order, "Your change was replaced", "This expense was changed on another phone before your change reached it. Choose which version to keep.", "CURRENT", "$90.00", "Paid by Casey", "Split between Blake, Taylor (You), Casey", "Changed by Casey", "YOURS", "$120.00", "Paid by Casey", "Split between Blake, Taylor (You), Casey", "Keep Current", "Use Mine", and then "Dinner"; Dinner's card still has only "Your change was replaced"

#### Scenario: no record of that device

- **WHEN** Brisbane's roster has no record of `phone-b`, or only a record of `phone-c` that represents Casey; you change Dinner's amount to 120.00, then `phone-b`'s 90.00 is applied, and Dinner's details screen is opened
- **THEN** the block has no line that starts with "Changed by": below "Split between Blake, Taylor (You), Casey" of the current unit is "YOURS"

#### Scenario: the record represents nobody

- **WHEN** the record of `phone-b` represented Casey, and a later event changed it to represent nobody; you change Dinner's amount to 120.00, then `phone-b`'s 90.00 is applied, and Dinner's details screen is opened
- **THEN** the block has no line that starts with "Changed by"

#### Scenario: the record is applied while the details screen is open

- **WHEN** Dinner needs review after `phone-b`'s 90.00, Brisbane's roster has no record of `phone-b`, and Dinner's details screen is open; the first event of the record of `phone-b`, which represents Casey, is applied; then an event that changes it to represent nobody
- **THEN** without the screen being reopened, "Changed by Casey" appears below the current unit, above "YOURS"; after the second event it is gone, and the rest of the block is unchanged

#### Scenario: a member renamed while the details screen is open

- **WHEN** the block shows "Changed by Casey", and an event that renames Casey "Cass" is applied while the details screen is open
- **THEN** without the screen being reopened, the line is "Changed by Cass"

#### Scenario: another phone of yours

- **WHEN** the record of `phone-b` represents Taylor, your member; you change Dinner's amount to 120.00, then `phone-b`'s 90.00 is applied, and Dinner's details screen is opened
- **THEN** below the current unit is "Changed by Taylor (You)"

#### Scenario: the record represents someone who is not a member of the group

- **WHEN** the record of `phone-b` represents the member ID `5d2c0e4f-8b1a-4c3d-9e7f-6a5b4c3d2e1f`, which Brisbane has no member for; Dinner needs review after `phone-b`'s 90.00, and its details screen is open; then the first event of the member with that ID, named "Dana", is applied
- **THEN** at first the block has no line that starts with "Changed by", and that ID is nowhere in it; after the event, without the screen being reopened, below the current unit is "Changed by Dana"

#### Scenario: the record represents a member of another group

- **WHEN** this phone also has the group Tokyo, with the member Dana; the record of `phone-b` represents Dana's member ID, which Brisbane has no member for; you change Dinner's amount to 120.00, then `phone-b`'s 90.00 is applied, and Dinner's details screen is opened
- **THEN** the block has no line that starts with "Changed by", and "Dana" is nowhere in it: the member is looked for only in Brisbane; once a later event changes the record to represent Casey, without the screen being reopened, below the current unit is "Changed by Casey"

#### Scenario: the current unit is a third phone's

- **WHEN** the record of `phone-b` represents Casey and the record of `phone-c` represents Blake; you change Dinner's amount to 120.00; `phone-c`, which has seen it, changes the money unit to 8000 USD, Casey paying 8000, with shares of Blake 2667, Taylor 2667 and Casey 2666, in that order, at `T+180000/0/phone-c`; `phone-b`'s 90.00, which has not seen yours, is applied, and then `phone-c`'s event, while Dinner's details screen is open
- **THEN** after `phone-b`'s event the line is "Changed by Casey"; after `phone-c`'s, without the screen being reopened, the current unit is the "$80.00" one and the line is "Changed by Blake": Dinner still needs review (sync's SYNC-130.1), and the line names who wrote the unit it has now

#### Scenario: a third phone writes the same amount again

- **WHEN** the record of `phone-b` represents Casey and the record of `phone-c` represents Blake; the block shows "Changed by Casey" after `phone-b`'s 90.00, and Dinner's details screen is open; `phone-c`, which has seen your change, writes the money unit again with the same amount, currency, payments and shares as `phone-b`'s, at `T+180000/0/phone-c`
- **THEN** without the screen being reopened, the line is "Changed by Blake", the current unit is still the "$90.00" one, and Dinner still needs review: the line follows the stamp of the money unit even when the values it holds do not change

#### Scenario: an older change arrives afterwards

- **WHEN** the record of `phone-b` represents Casey and the record of `phone-c` represents Blake; you change Dinner's amount to 120.00, and Dinner's details screen is open; `phone-c`'s change of the money unit to 8000 USD at `T+180000/0/phone-c`, which has not seen yours, is applied, and then `phone-b`'s 90.00 at `T+120000/0/phone-b`
- **THEN** the line is "Changed by Blake" after the first event and still after the second, and the current unit is still the "$80.00" one

#### Scenario: another unit is changed afterwards

- **WHEN** the record of `phone-b` represents Casey and the record of `phone-c` represents Blake; the block shows "Changed by Casey" after `phone-b`'s 90.00, and `phone-c`'s event at `T+180000/0/phone-c` that changes only the title to "Supper" is applied while the details screen is open
- **THEN** the title is "Supper", and the line is still "Changed by Casey"

#### Scenario: a snapshot brought the current unit

- **WHEN** the record of `phone-b` represents Casey and the record of `phone-c` represents Blake; you change Dinner's amount to 120.00; this phone takes in a snapshot in which Dinner's money unit is 9000 USD with the stamp `T+120000/0/phone-b`, and Dinner's details screen is opened
- **THEN** Dinner needs review (sync's SYNC-168.1), and below the current unit, "$90.00", is "Changed by Casey"

#### Scenario: the device's record comes to represent another member

- **WHEN** the record of `phone-b` represented Casey when `phone-b`'s 90.00, at `T+120000/0/phone-b`, overrode your 120.00, and Dinner's details screen is open; an event at `T+150000` changes the record to represent nobody, because that phone left, and an event at `T+180000` changes it to represent Blake, because that phone was approved again as Blake
- **THEN** the line is first "Changed by Casey", and after the two events, without the screen being reopened, "Changed by Blake": the line names whom the record represents now, not whom it represented when the unit was written

#### Scenario: a unit with a line for its split

- **WHEN** the record of `phone-b` represents Casey; you change the split of Lunch, 10000 USD split evenly between Taylor and Casey, to By percentage, Taylor 50, Casey 50, and then `phone-b`'s event is applied that has not seen this and changes the money unit to one with the same amount, currency, payments and shares, carrying the split By amount, Taylor 50, Casey 50
- **THEN** under "CURRENT" are, in order, "$100.00", "Paid by Casey", "Split between Taylor (You), Casey", "Split by amount" and "Changed by Casey", and then "YOURS"

#### Scenario: only the details of the split differ

- **WHEN** the record of `phone-b` represents Casey; for Dinner, 10001 USD By item, with "Wine" 70.01 only for Taylor and "Steak" 30 only for Casey, you change "Wine" to "Red wine", and then `phone-b`'s event is applied that has not seen this and changes "Steak" to "Ribeye", its amount, currency, payments and shares all the same
- **THEN** below the current unit is "Changed by Casey", and below the "YOURS" unit is still "Only the details of the split differ."

### Requirement: LEDGER-153.1 Tapping Keep Current keeps the current unit

WHEN the user taps "Keep Current" on the details screen of an expense that needs review, the mobile app SHALL leave this expense unchanged and make it no longer need review (SYNC-131.1): once that is saved, the details screen is still open, the mark's block disappears, the rest of the content is unchanged, and its cards on every screen have no line with the mark, the same after the app is relaunched; before saving finishes, tapping "Keep Current" or "Use Mine" again does nothing more; when it cannot be saved to the local data, an alert titled "Unable to Save Expense" with the message "Your expense could not be saved. Please try again." shows, the expense still needs review, and the local data is the same as before the tap. When the expense's group is archived, Keep Current can still be tapped all the same.

#### Scenario: tapping it

- **WHEN** while Dinner needs review (the current unit being the $90.00 one, and yours the $120.00 one), "Keep Current" is tapped on its details screen
- **THEN** the details screen is still open, with "Dinner" and "$90.00" at the very top and no mark's block; after going back, Dinner's cards on the expense list and on Brisbane's screen have no "Your change was replaced", and the card amounts are unchanged

#### Scenario: relaunching

- **WHEN** after "Keep Current" is tapped, the app is relaunched
- **THEN** neither Dinner's card nor its details screen has the mark

#### Scenario: cannot be saved

- **WHEN** "Keep Current" is tapped while the database cannot be written
- **THEN** "Unable to Save Expense" and "Your expense could not be saved. Please try again." show; the details screen still has the mark's block, and each of the two buttons can be tapped again; after recovery, tapping again makes the block disappear

#### Scenario: an archived group

- **WHEN** while Dinner needs review, Brisbane is archived, and "Keep Current" is tapped on Dinner's details screen
- **THEN** the block disappears, and Dinner is still $90.00

### Requirement: LEDGER-154.1 Tapping Use Mine saves your unit again

WHEN the user taps "Use Mine" on the details screen of an expense that needs review, the mobile app SHALL replace this expense's amount, currency, payments and shares with your unit, leaving everything else unchanged (the split this phone stores follows LEDGER-288.3), save it as a new edit (SYNC-132.1), and make it no longer need review: once that is saved, the details screen is still open, the mark's block disappears, and the details screen, the cards, the total above the list and the group's amounts all show it by this unit; this is a write of this expense, and its last modified time is this moment (LEDGER-120.1); it is saved all the same when your unit has a former member (GROUPS-66.1); before saving finishes, tapping "Use Mine" or "Keep Current" again does nothing more, so it is saved only once; when it cannot be saved to the local data, LEDGER-26.1's alert shows, the expense still needs review, and the local data is the same as before the tap. WHILE the expense's group is archived, the mobile app SHALL disable "Use Mine": it cannot be tapped, and a tap saves nothing either (LEDGER-67.2).

#### Scenario: tapping it

- **WHEN** the name is "Taylor"; while Dinner needs review (the current unit being the $90.00 one, and yours the $120.00 one), "Use Mine" is tapped on its details screen
- **THEN** the details screen is still open, with no mark's block, showing, in order, "Dinner" and "$120.00", with "Your share" "$40.00", PAID BY "Casey" "$120.00", and SPLIT "Blake" "$40.00", "Taylor (You)" "$40.00", "Casey" "$40.00"; after going back, Dinner's card amount on Brisbane's screen is "$120.00", the total is "$120.00", and the card has no "Your change was replaced"

#### Scenario: tapping two times in a row

- **WHEN** "Use Mine" is tapped two times in a row, the second time before saving finishes
- **THEN** there is only one more event waiting to upload

#### Scenario: the last modified time

- **WHEN** after Dinner comes to need review, Taxi is added in Brisbane when the phone's clock is T+180000, and the sort order of Brisbane's screen is Recently Edited; at T+240000, "Use Mine" is tapped on Dinner's details screen
- **THEN** before the tap, the cards from top to bottom are Taxi, Dinner; after it, Dinner, Taxi

#### Scenario: a former member in your unit

- **WHEN** after Dinner comes to need review, Blake is removed from Brisbane, and then "Use Mine" is tapped on Dinner's details screen
- **THEN** your unit is saved, and SPLIT is, in order, "Blake" "$40.00", "Taylor (You)" "$40.00", "Casey" "$40.00"

#### Scenario: cannot be saved

- **WHEN** "Use Mine" is tapped while the database cannot be written
- **THEN** "Unable to Save Expense" and "Your expense could not be saved. Please try again." show; the details screen still has the mark's block, and the amount is still "$90.00"; after recovery, tapping again makes the amount "$120.00", and the block disappears

#### Scenario: an archived group

- **WHEN** while Dinner needs review, Brisbane is archived, and Dinner's details screen is opened
- **THEN** the mark's block is still there, "Use Mine" is disabled, tapping it does nothing, and Dinner is still $90.00; "Keep Current" can be tapped. After Brisbane is restored, "Use Mine" can be tapped

### Requirement: LEDGER-155.1 (manual) The mark on a phone

The mobile app SHALL make the mark clear to see and readable on a phone: the icon is in the warning color and the text in the normal text color, so the meaning can be read without relying on color, in light and dark appearance alike; at the largest system text size, the line on the card and every line in the details screen's block show the full text, wrapping, neither truncated nor overlapping, and each of the two buttons can be tapped; VoiceOver and TalkBack read the card as one button and read "Your change was replaced", and on the details screen read, in order, every line of the block and the two buttons.

#### Scenario: the two appearances

- **WHEN** Dinner needs review, and Brisbane's screen, the expense list and Dinner's details screen are looked at in light and then dark appearance
- **THEN** the icon and "Your change was replaced" are both clear to see, and the icon and the text differ in color; after the phone is set to grayscale, it can still be read as the mark

#### Scenario: the largest text size

- **WHEN** the system text size is set to the largest, and Dinner's card and details screen are looked at
- **THEN** "Your change was replaced" on the card shows in full, wrapping; every line in the details screen's block is complete, and "Keep Current" and "Use Mine" are on the screen and can each be tapped

#### Scenario: screen reader

- **WHEN** with VoiceOver or TalkBack on, the user swipes over Dinner's card, and then opens its details screen and swipes item by item
- **THEN** the card is read as one button, ending with "Your change was replaced"; the details screen reads, in order, "Your change was replaced", the explanation, "CURRENT" and its three lines, "YOURS" and its three lines, and the two buttons "Keep Current" and "Use Mine"

### Requirement: LEDGER-156.1 The card of a possible duplicate has one more line with the mark

WHILE an expense is a possible duplicate (sync), the mobile app SHALL show one more line on each of its cards, below the category line, holding the mark: LEDGER-151.1's icon, followed by the text "Possible duplicate"; the rest of the card is unchanged (LEDGER-33.5, LEDGER-65.4, GROUPS-61.7), and the screen reader reads "Possible duplicate" after the date, not reading the icon. When this expense also needs review (LEDGER-151.1), the two lines show, the "Your change was replaced" line above, and the screen reader reads them in this order too. The card of the expense it may duplicate does not get this line because of it; the card of an expense that is not a possible duplicate has no such line; an expense in the trash is not a possible duplicate, so the cards on Deleted Expenses have none either.

#### Scenario: a group's screen

- **WHEN** the name is "Taylor", and Brisbane is a shared ledger; after Dinner is added, the first event of another phone's Supper is applied (sync)
- **THEN** on Brisbane's screen, Supper's card shows, in order, "Supper", "$100.01", "Food & Dining", "Paid by Blake" and "Possible duplicate"; the screen reader reads one button: "Supper", "$100.01", "Food & Dining", "Paid by Blake", "Oct 30, 2026" and "Possible duplicate", in order. Dinner's card has no "Possible duplicate"

#### Scenario: the expense list

- **WHEN** in the same situation, the expense list is looked at
- **THEN** Supper's card shows, in order, "Supper", "$50.00", "Food & Dining", "Brisbane" and "Possible duplicate"

#### Scenario: the category expenses screen

- **WHEN** in the same situation, the Food & Dining row is tapped on Brisbane's Insights; or the Food & Dining row is tapped on personal Insights
- **THEN** on the category expenses screen (INSIGHTS-49.1), Supper's card shows, for the former, in order, "Supper", "$100.01", "Food & Dining", "Paid by Blake" and "Possible duplicate", and for the latter, in order, "Supper", "$50.00", "Food & Dining", "Brisbane" and "Possible duplicate"

#### Scenario: the icon

- **WHEN** this card is looked at on iOS and on Android
- **THEN** the icon before "Possible duplicate" is `exclamationmark.triangle.fill` on iOS, and `warning` on Android; Dinner's card has no icon

#### Scenario: the expense you recorded is the later one

- **WHEN** after Dinner is added, the first event of an earlier Supper is applied
- **THEN** Dinner's card has "Possible duplicate", and Supper's card does not

#### Scenario: also needing review

- **WHEN** Dinner is added, its amount is changed to 120.00, the first event of an earlier Supper is applied, which is 9000 USD (Blake paying 9000, with shares of Blake 4500 and Taylor 4500, in that order), and then another phone's 90.00 is applied
- **THEN** on Brisbane's screen, Dinner's card shows, in order, "Dinner", "$90.00", "Food & Dining", "Paid by Casey", "Your change was replaced" and "Possible duplicate"; after "Oct 30, 2026", the screen reader reads, in order, "Your change was replaced" and "Possible duplicate"

#### Scenario: the trash

- **WHEN** while Supper is a possible duplicate, it is moved to the trash, Brisbane's Deleted Expenses is looked at, and then it is restored
- **THEN** Supper's card on Deleted Expenses has no "Possible duplicate"; after it is restored, its card on the expense list has it again

#### Scenario: relaunching

- **WHEN** the app is relaunched while Supper is a possible duplicate
- **THEN** on the expense list and on Brisbane's screen, Supper's card still has "Possible duplicate"

### Requirement: LEDGER-157.1 The details screen of a possible duplicate lists the expense it may duplicate at the very top

WHILE an expense is a possible duplicate (sync), the mobile app SHALL show the possible duplicate block at the very top of its details screen, above the expense's title, holding, from top to bottom: LEDGER-151.1's icon and "Possible duplicate"; "Another expense in this group has the same amount and date. If they are the same expense, delete one of them."; "OTHER EXPENSE" and the three lines of the expense it may duplicate, in order, that expense's title, "Paid by <payer>" and "Split between <people sharing>", the people written as in LEDGER-152.5, with no amount after the names; and three buttons with the role button, in order, "View Other Expense" (LEDGER-158.1), "Not a Duplicate" (LEDGER-159.1) and "Delete This Expense" (LEDGER-160.1). When this expense also needs review, LEDGER-152.5's block is at the very top, and this block is below it, above the expense's title. Below the block is the details screen's own content, unchanged by it. When, while the details screen is open, this expense becomes a possible duplicate or is no longer one, or the expense it may duplicate is replaced by another or its content changes, the block appears, disappears or is updated without the screen being reopened. The details screen of an expense that is not a possible duplicate has no such block, and the details screen of the expense it may duplicate does not get one because of this; nor do the read-only details screens of Trash and Deleted Expenses (LEDGER-78.5, LEDGER-242.2).

#### Scenario: the block

- **WHEN** the name is "Taylor"; after Dinner is added, the first event of another phone's Supper is applied, and Supper's details screen is opened
- **THEN** from top to bottom are, in order, "Possible duplicate", "Another expense in this group has the same amount and date. If they are the same expense, delete one of them.", "OTHER EXPENSE", "Dinner", "Paid by Casey", "Split between Blake, Taylor (You), Casey", "View Other Expense", "Not a Duplicate", "Delete This Expense", then "Supper", "$100.01" and the rest of the details screen's content; "Possible duplicate" is preceded by LEDGER-151.1's icon

#### Scenario: the details screen of the expense it may duplicate

- **WHEN** Dinner's details screen is opened in the same situation
- **THEN** there is no such block, and at the very top is "Dinner"

#### Scenario: the expense you recorded is the later one

- **WHEN** after Dinner is added, the first event of an earlier Supper is applied, and Dinner's details screen is opened
- **THEN** below the block's "OTHER EXPENSE" are "Supper", "Paid by Blake", "Split between Blake, Taylor (You)"

#### Scenario: the expense it may duplicate changed, or a member renamed

- **WHEN** while Supper's details screen is open, Casey is renamed "Cass", and then another phone's event changing Dinner's title to "Team dinner" is applied
- **THEN** without the screen being reopened, below "OTHER EXPENSE" are "Team dinner", "Paid by Cass", "Split between Blake, Taylor (You), Cass"

#### Scenario: becoming a possible duplicate while the details screen is open

- **WHEN** after Dinner is added, the first event of another phone's Supper is applied, which is 9000 USD (Blake paying 9000, with shares of Blake 4500 and Taylor 4500, in that order), and Supper's details screen is opened; then the event `T+150000/0/phone-b` changing Dinner's money unit to 9000 (the other phone's 90.00) is applied
- **THEN** at first there is no such block; after the event is applied, it is there without the screen being reopened, with "Dinner" below "OTHER EXPENSE"

#### Scenario: no longer a possible duplicate while the details screen is open

- **WHEN** while Supper's details screen is open, an event saying Dinner and Supper are not duplicates (sync) is applied; or an event permanently deleting Dinner is applied
- **THEN** the block disappears, and at the very top is "Supper"

#### Scenario: more than one expense it may duplicate

- **WHEN** Dinner is added, then an identical expense Brunch is added, the first event of another phone's Supper is applied, and Supper's details screen is opened
- **THEN** there is only one block, with "Dinner" below "OTHER EXPENSE"

#### Scenario: also needing review

- **WHEN** Dinner needs review and is a possible duplicate at the same time (LEDGER-156.1's scenario), and its details screen is opened
- **THEN** from top to bottom are the "Your change was replaced" block (up to "Use Mine"), the "Possible duplicate" block (up to "Delete This Expense"), then "Dinner"

#### Scenario: the read-only details screen

- **WHEN** while Supper is a possible duplicate, it is moved to the trash, and its card is tapped on Brisbane's Deleted Expenses
- **THEN** at the very top of the read-only details screen is "This expense is in Deleted Expenses.", with no such block, and none of those three buttons

### Requirement: LEDGER-158.1 Tapping View Other Expense pushes the details screen of the expense it may duplicate

WHEN the user taps "View Other Expense" in the possible duplicate block, the mobile app SHALL push the details screen of the expense it may duplicate (LEDGER-66.6) on the same tab, on top of this details screen, titled "Expense", with a URL of the same kind as this details screen's, the ID of the expense it may duplicate taking the place of this expense's: on the Expenses tab `/expenses/<ID of the expense it may duplicate>`, on the Groups tab `/groups/expenses/<ID of the expense it may duplicate>`, and on the Settings tab `/settings/archived-groups/expenses/<ID of the expense it may duplicate>`; tapping it two times in a row still pushes only one, and going back or pressing Android's back button returns to the original details screen. This button changes no data, and it can be tapped while the group is archived too. The details screen of the expense it may duplicate is the same as one opened elsewhere: it has "Edit" and "Expense actions", and it has no block when it is not itself a possible duplicate; when "Delete" is chosen there (LEDGER-72.2), once that is saved it goes back to the original details screen, where the block has already disappeared.

#### Scenario: the Groups tab

- **WHEN** Supper's card is tapped on Brisbane's screen, and "View Other Expense" is tapped on its details screen
- **THEN** the Groups tab is still selected, the Groups tab's stack, from bottom to top, is "Groups", "Brisbane", "Expense" and "Expense", the details screen on top is Dinner's, the URL is `/groups/expenses/` followed by Dinner's ID, there is no possible duplicate block, and the header has "Edit" and "Expense actions"

#### Scenario: the Expenses tab

- **WHEN** Supper's card is tapped on the expense list, and "View Other Expense" is tapped on its details screen
- **THEN** the Expenses tab is still selected, the details screen on top is Dinner's, and the URL is `/expenses/` followed by Dinner's ID

#### Scenario: going back

- **WHEN** the user goes back from Dinner's details screen
- **THEN** Supper's details screen is back, with the block still there; going back again returns to Brisbane's screen

#### Scenario: tapping two times in a row

- **WHEN** "View Other Expense" is tapped two times in a row
- **THEN** only one details screen is pushed; going back once returns to Supper's details screen

#### Scenario: deleting the expense it may duplicate

- **WHEN** on Dinner's details screen opened this way, "Delete" is chosen from Expense actions
- **THEN** no confirmation shows; Dinner is moved to the trash, it goes back to Supper's details screen, and "Deleted from Brisbane" shows at the bottom of the screen; Supper's details screen has no possible duplicate block, and Supper is still a stored expense, not in the trash

#### Scenario: an archived group

- **WHEN** while Supper is a possible duplicate, Brisbane is archived; Brisbane's screen is opened from Archived Groups, Supper's card is tapped, and "View Other Expense" is tapped
- **THEN** `/settings/archived-groups/expenses/` followed by Dinner's ID is pushed on the Settings tab, and the details screen is read-only, as LEDGER-67.2 says

### Requirement: LEDGER-159.1 Tapping Not a Duplicate records that these two expenses are not duplicates

WHEN the user taps "Not a Duplicate" on the details screen of a possible duplicate, the mobile app SHALL record that this expense and the expense it may duplicate that the block shows are not duplicates (SYNC-203.1), changing neither of the two expenses and moving neither to the trash: once that is saved, the details screen is still open, with the rest of its content unchanged; when this expense has no other expense it may duplicate, the block disappears, and its cards on every screen have no "Possible duplicate" line, the same after the app is relaunched; when it has another, the block stays, and below "OTHER EXPENSE" the next expense it may duplicate takes its place. Before saving finishes, tapping "Not a Duplicate" or "Delete This Expense" again does nothing more, so it is recorded only once; when it cannot be saved to the local data, LEDGER-26.1's alert shows, the block is still there, and the local data is the same as before the tap. WHILE the expense's group is archived, the mobile app SHALL disable "Not a Duplicate": it cannot be tapped, and a tap saves nothing either (LEDGER-67.2); after the group is restored, it can be tapped.

#### Scenario: tapping it

- **WHEN** while Supper is a possible duplicate and the expense it may duplicate is Dinner, "Not a Duplicate" is tapped on Supper's details screen
- **THEN** the details screen is still open, with "Supper" and "$100.01" at the very top and no possible duplicate block; after going back, Supper's cards on the expense list and on Brisbane's screen have no "Possible duplicate", Dinner's and Supper's cards are still there, and their amounts are unchanged

#### Scenario: relaunching

- **WHEN** the app is relaunched after "Not a Duplicate" is tapped
- **THEN** neither Supper's cards nor its details screen has a mark

#### Scenario: another expense it may duplicate remains

- **WHEN** Dinner is added, then an identical expense Brunch is added, the first event of another phone's Supper is applied, and "Not a Duplicate" is tapped on Supper's details screen; after that, it is tapped again
- **THEN** after the first tap, the block is still there, with "Brunch" below "OTHER EXPENSE", and Supper's card still has "Possible duplicate"; after the second, the block disappears

#### Scenario: tapping two times in a row

- **WHEN** "Not a Duplicate" is tapped two times in a row, the second time before saving finishes
- **THEN** there is only one more event waiting to upload

#### Scenario: Not a Duplicate first, then Delete This Expense before saving finishes

- **WHEN** "Not a Duplicate" is tapped, and then "Delete This Expense" before saving finishes
- **THEN** Supper is not moved to the trash, the details screen is still open, and the block disappears

#### Scenario: cannot be saved

- **WHEN** "Not a Duplicate" is tapped while the database cannot be written
- **THEN** "Unable to Save Expense" and "Your expense could not be saved. Please try again." show; the details screen still has the possible duplicate block, and the three buttons can all be tapped again; after recovery, when it is tapped again, the block disappears

#### Scenario: an archived group

- **WHEN** while Supper is a possible duplicate, Brisbane is archived, and Supper's details screen is opened
- **THEN** the block is still there, "Not a Duplicate" and "Delete This Expense" are disabled, tapping them does nothing, no event waiting to upload is added, and Supper is still not in the trash; "View Other Expense" can be tapped. After Brisbane is restored, the two can both be tapped

### Requirement: LEDGER-160.1 Tapping Delete This Expense moves this expense to the trash

WHEN the user taps "Delete This Expense" on the details screen of a possible duplicate, the mobile app SHALL do the same as choosing "Delete" in this details screen's Expense actions (LEDGER-72.2), for this details screen's expense only: move it to the trash without asking for another confirmation (LEDGER-71.3), once that is saved go back to the screen that pushed this details screen, and show the Undo message (LEDGER-73.3); the expense it may duplicate and other expenses are left as they are. Before saving finishes, tapping it again or choosing "Delete" in Expense actions still moves it only once and goes back only once; tapping "Not a Duplicate" before saving finishes records nothing (SYNC-203.1). When it cannot be saved to the local data, LEDGER-82.2's alert shows, the details screen is still open, the block is still there, this expense is not in the trash, and the local data is the same as before the tap. After it is restored with Undo, it is a possible duplicate again. WHILE the expense's group is archived, the mobile app SHALL disable "Delete This Expense" (LEDGER-67.2).

#### Scenario: tapping it

- **WHEN** while Supper is a possible duplicate and the expense it may duplicate is Dinner, Supper's card is tapped on Brisbane's screen, and "Delete This Expense" is tapped on its details screen
- **THEN** no confirmation shows; it goes back to Brisbane's screen, the Groups tab's stack, from bottom to top, is the "Groups" root screen and "Brisbane", and "Deleted from Brisbane" shows at the bottom of the screen; Brisbane's screen has only Dinner's card, which has no "Possible duplicate", and the screen shows no count of expenses that need review; Brisbane's Deleted Expenses has only Supper

#### Scenario: deleting only this expense

- **WHEN** Dinner is added, then an identical expense Brunch is added, the first event of another phone's Supper and the event `T+150000/0/phone-c` adding an identical expense Snack are applied, and "Delete This Expense" is tapped on Supper's details screen
- **THEN** only Supper is moved to the trash; Dinner, Brunch and Snack are all still on Brisbane's screen, and Snack still has "Possible duplicate"

#### Scenario: Undo

- **WHEN** "Undo" is tapped after "Delete This Expense" is tapped
- **THEN** Supper is back on Brisbane's screen, and its card has "Possible duplicate" again

#### Scenario: tapping two times in a row

- **WHEN** "Delete This Expense" is tapped two times in a row, the second time before saving finishes
- **THEN** it goes back only once, Supper is moved to the trash only once, and the screen reader reads out "Supper deleted from Brisbane. Undo available." only once

#### Scenario: the event written

- **WHEN** "Delete This Expense" is tapped
- **THEN** there is only one more event waiting to upload: Supper's, carrying only "in the trash" (SYNC-24.1)

#### Scenario: Delete This Expense first, then Not a Duplicate before saving finishes

- **WHEN** "Delete This Expense" is tapped, and then "Not a Duplicate" before saving finishes
- **THEN** once it is saved, it goes back to Brisbane's screen, and Supper is in the trash; there is only one more event waiting to upload, the one moving Supper to the trash; no alert shows

#### Scenario: cannot be saved

- **WHEN** "Delete This Expense" is tapped while the database cannot be written
- **THEN** "Unable to Update Trash" and "Your change could not be saved. Please try again." show; the details screen is still open, the possible duplicate block is still there, there is no Undo message, Supper is not in the trash, the events waiting to upload have not grown in number, and the local data is the same as before the tap; after recovery, when it is tapped again, Supper is only then moved to the trash, and it goes back to Brisbane's screen

### Requirement: LEDGER-161.1 (manual) The possible duplicate mark on a phone

The mobile app SHALL make the possible duplicate mark clear to see and readable on a phone: the icon is in the warning color and the text in the normal text color, so the meaning can be read without relying on color, in light and dark appearance alike; at the largest system text size, the line on the card and every line in the details screen's block show their full text, wrapping when a line does not fit, neither truncated nor overlapping, and the three buttons can all be tapped; "Delete This Expense" has the destructive style, and is set apart from the other two buttons not by color alone: its text says what it does; VoiceOver and TalkBack read the card as one button and read "Possible duplicate", and on the details screen read, in order, every line of the block and the three buttons.

#### Scenario: the two appearances

- **WHEN** Supper is a possible duplicate, and Brisbane's screen, the expense list and Supper's details screen are looked at in light and then dark appearance
- **THEN** the icon and "Possible duplicate" are each clear to see, and the icon and the text differ in color; after the phone is set to grayscale, it can still be read as a mark, and the three buttons can still be told apart

#### Scenario: the largest text size

- **WHEN** the system text size is set to the largest, and Supper's card and details screen are looked at
- **THEN** "Possible duplicate" shows in full on the card, wrapping onto two lines when it does not fit on one line; every line in the details screen's block is complete, and "View Other Expense", "Not a Duplicate" and "Delete This Expense" are all on the screen and can be tapped

#### Scenario: screen reader

- **WHEN** with VoiceOver or TalkBack on, the user swipes over Supper's card, and then opens its details screen and swipes item by item
- **THEN** the card is read as one button, ending with "Possible duplicate"; the details screen reads, in order, "Possible duplicate", the explanation, "OTHER EXPENSE" and its three lines, and the three buttons

#### Scenario: having the two kinds of mark

- **WHEN** an expense needs review and is a possible duplicate at the same time, the system text size is set to the largest, and its card and details screen are looked at
- **THEN** the two lines of marks on the card are complete; the two blocks on the details screen are complete, the five buttons can all be tapped, and after scrolling, the details screen's own content can be seen

### Requirement: LEDGER-220.1 A read-only copy's expenses are view-only

WHILE an expense's group is a read-only copy (sync's SYNC-302.1), the mobile app SHALL show it as an archived group's expense is shown, whether or not the group is archived (LEDGER-67.2), with only the text different: below the amount on the details screen are "Shared history" and "Payments and shares are preserved as read-only history.", and the "Status" after "Group" is "Read-only copy"; "Edit" and the "Delete" in "Expense actions" are disabled, and its card has no Delete: swiping it left reveals no "Delete", and it has no "Delete expense" accessibility action. It appears as usual on the expense list, groups' screens, Insights and search results.

#### Scenario: the details screen

- **WHEN** after Brisbane becomes a read-only copy, Dinner's details screen is opened
- **THEN** below the amount are "Shared history" and "Payments and shares are preserved as read-only history.", after "Group" "Brisbane" are "Status" "Read-only copy", and Edit is disabled; on iOS the "Delete" in Expense actions is disabled, and on Android Expense actions' `more_vert` is disabled

#### Scenario: the card

- **WHEN** Brisbane becomes a read-only copy
- **THEN** the expense list and Brisbane's screen still have Dinner's card, and on neither does it have a "Delete expense" accessibility action

#### Scenario: an archived read-only copy

- **WHEN** after the read-only copy Brisbane is archived, Dinner's details screen is opened
- **THEN** "Status" is still "Read-only copy", and that sentence does not include "Restore this group before editing."

### Requirement: LEDGER-221.1 Blocks changing a read-only copy's expense

IF the user taps Save on the Edit Expense of a read-only copy's expense, THEN the mobile app SHALL not save, show an alert titled "Read-only Copy" with the message "This group is a read-only copy. Its expenses can't be changed.", and keep the form open with its input; the same holds when the group is also archived, and it is not LEDGER-61.1's alert.

#### Scenario: becoming a read-only copy while the form is open

- **WHEN** while Dinner's Edit Expense is open, Brisbane becomes a read-only copy; the title is changed to "Supper", and Save is tapped
- **THEN** this alert shows, the form is still open, and the title is "Supper"; the stored Dinner is unchanged, and no event waiting to upload is added

#### Scenario: opening by URL

- **WHEN** after Brisbane becomes a read-only copy, `/expenses/<Dinner's ID>/edit` is opened, the amount is changed to "120.00", and Save is tapped
- **THEN** this alert shows; the stored Dinner is unchanged

### Requirement: LEDGER-222.2 A read-only copy cannot be chosen for recording expenses, and its expenses in the trash cannot be restored

WHILE a group is a read-only copy, the mobile app SHALL not let it appear on Select Group (LEDGER-46.2); handle the group ID as an archived group's group ID when New Expense is opened with `/expenses/new?groupId=<its group ID>` (LEDGER-52.3); and disable "Restore" on the read-only details screen of its expenses in the trash (LEDGER-243.1), while its Deleted Expenses still lists such an expense (LEDGER-241.2).

#### Scenario: Select Group

- **WHEN** Brisbane, Tokyo and Paris are created in that order, and Tokyo becomes a read-only copy; Select Group is opened on New Expense
- **THEN** the list has only Brisbane and Paris

#### Scenario: opening New Expense by URL

- **WHEN** New Expense is opened with `/expenses/new?groupId=` followed by the group ID of the read-only copy Tokyo
- **THEN** the form is the same as when the same URL is opened after Tokyo is archived, with Tokyo not selected

#### Scenario: the trash

- **WHEN** while Dinner is in the trash, Brisbane becomes a read-only copy; Dinner's card is tapped on Brisbane's Deleted Expenses
- **THEN** "Restore" is disabled on the read-only details screen; Dinner is still in the trash, and no event waiting to upload is added

### Requirement: LEDGER-230.5 The blocks of an expense's changes not applied

The mobile app SHALL show on Changes Not Applied (GROUPS-171.1) a change not applied (sync) whose event refers to an expense, and whose reason is not the structure, like this. When the event carries the expense's six units other than the store, whether or not it also carries the store, the block's title is "Expense not added", and the content is "YOU ENTERED" and the values the event carries. Otherwise the block's title is "Expense change not applied", and the content is first "EXPENSE" and this expense's current title as this phone stores it after the rollback (SYNC-351.1), one in the trash included, and when this phone does not have this expense there are no such two lines; next, "YOU ENTERED" and the values the event carries. The values the event carries list only the units the event changes, in this order: the title; the three lines of the money unit, written as a unit is in LEDGER-152.5, each name also followed by the amount that person paid when there are two or more payments, and each name also followed by that person's share when the shares are not the result of an even split; the date, in the phone region's date format (LEDGER-30.2); the category, which is the name the event carries; the store, which is the store name the event carries, without the address, and "No store" when the event changes the store to no store; the note, "No note" when there is no note; whether it is in the trash, "Deleted" when it is and "Restored" when it is not, an event adding an expense (the kind described above) not listing this line: changes not applied all belong to shared ledgers, and moving their expenses to the trash puts them in the group's Deleted Expenses (LEDGER-241.2), not Trash. When the currency of the money unit the event carries is not supported (SYNC-7.2) or its sum is wrong (SYNC-8.2), the three lines of the money unit are not listed: so it is when the reason is the currency or the sum, and the same holds when the reason is the device or the clock and that unit also has one of these two problems (SYNC-10.2). An event permanently deleting an expense has no "YOU ENTERED" and no values below it. After a member is renamed, "Paid by" and "Split between" use the current name.

#### Scenario: an added expense

- **WHEN** the name is "Taylor", Brisbane is a shared ledger, Dinner is added, its own event is not applied (sync), and Brisbane's Changes Not Applied is opened
- **THEN** the block, from top to bottom, is "Expense not added", the clock explanation (GROUPS-171.1), "YOU ENTERED", "Dinner", "$100.01", "Paid by Casey", "Split between Blake, Taylor (You), Casey", "Oct 30, 2026", "Food & Dining", "No note" and "Dismiss"

#### Scenario: the amount changed

- **WHEN** there is Lunch; Lunch's amount is changed to "45.00", and its own event is not applied
- **THEN** the block, from top to bottom, is "Expense change not applied", the clock explanation, "EXPENSE", "Lunch", "YOU ENTERED", "$45.00", "Paid by Casey", "Split between Taylor (You), Casey" and "Dismiss"

#### Scenario: the title and the note changed

- **WHEN** there is Lunch; on Edit Expense, the title is changed to "Brunch" and the note to "Window seat", Save is tapped, and its own event is not applied
- **THEN** below "EXPENSE" is "Lunch"; below "YOU ENTERED" are, in order, "Brunch" and "Window seat"

#### Scenario: the date and the category changed

- **WHEN** there is Lunch; on Edit Expense, the date is changed to `2026-10-29` and the category to Shopping, Save is tapped, and its own event is not applied
- **THEN** below "YOU ENTERED" are, in order, "Oct 29, 2026" and "Shopping"

#### Scenario: clearing the note

- **WHEN** there is Lunch, whose note is "Window seat"; on Edit Expense, the note is cleared, Save is tapped, and its own event is not applied
- **THEN** below "YOU ENTERED" is "No note"

#### Scenario: the store changed

- **WHEN** there is Lunch; on Edit Expense, the category is changed to Shopping, the store chosen is Starbucks Taipei 101 (with an address and a location), and the note is changed to "Window seat", Save is tapped, and its own event is not applied
- **THEN** below "YOU ENTERED" are, in order, "Shopping", "Starbucks Taipei 101" and "Window seat", with no address

#### Scenario: removing the store

- **WHEN** there is Lunch, for which another phone chose the store Starbucks Taipei 101; on Edit Expense, "No Store" is chosen, Save is tapped, and its own event is not applied
- **THEN** the block, from top to bottom, is "Expense change not applied", the clock explanation, "EXPENSE", "Lunch", "YOU ENTERED", "No store" and "Dismiss"

#### Scenario: adding an expense with a store

- **WHEN** Dinner is added with the store Night market stall chosen, and its own event is not applied
- **THEN** below "YOU ENTERED" are, in order, "Dinner", "$100.01", "Paid by Casey", "Split between Blake, Taylor (You), Casey", "Oct 30, 2026", "Food & Dining", "Night market stall" and "No note"

#### Scenario: moving to the trash and restoring

- **WHEN** there is Lunch; Lunch is moved to the trash, and its own event is not applied; or Lunch is already in the trash (moved by another phone), it is restored on Brisbane's Deleted Expenses, and its own event is not applied
- **THEN** below "EXPENSE" is "Lunch" in each case; below "YOU ENTERED" are "Deleted" and "Restored" respectively

#### Scenario: a member renamed

- **WHEN** after Dinner is added and its own event is not applied, Casey is renamed "Cass", and Changes Not Applied is opened
- **THEN** the block has "Paid by Cass" and "Split between Blake, Taylor (You), Cass"

#### Scenario: the reason is the currency or the sum

- **WHEN** there is Lunch; two events uploaded with the device ID `phone-a`, which this phone has not written, changing Lunch's title and money unit, are applied: one with the title "Brunch" and the currency `XYZ`, the other with the title "Late lunch" and the amount 3100 while the shares still sum to 3000
- **THEN** below "YOU ENTERED", the two blocks have only "Brunch" and only "Late lunch" respectively, with no amount, "Paid by" or "Split between"; each explanation is the one for other reasons

#### Scenario: the reason is the clock or the device, the money unit having another problem too

- **WHEN** there is Lunch; two events uploaded with the device ID `phone-a`, which this phone has not written, changing Lunch's title and money unit, are applied: one with the title "Brunch", the currency `XYZ` and a stamp an hour later than its received time, with the reason the clock; the other with the title "Late lunch", the amount 3100 while the shares still sum to 3000, and a stamp with the device ID `phone-b`, with the reason the device
- **THEN** below "YOU ENTERED", the two blocks have only "Brunch" and only "Late lunch" respectively, with no amount, "Paid by" or "Split between"; the former's explanation is the clock one, and the latter's is the one for other reasons

#### Scenario: this phone does not have this expense

- **WHEN** an event uploaded with the device ID `phone-a`, whose stamp is an hour later than its received time, changing only the title of an expense this phone does not have to "Brunch", is applied
- **THEN** the block, from top to bottom, is "Expense change not applied", the clock explanation, "YOU ENTERED", "Brunch" and "Dismiss", with no "EXPENSE"

#### Scenario: an event permanently deleting an expense

- **WHEN** there is Lunch; an event uploaded with the device ID `phone-a`, whose stamp is an hour later than its received time, permanently deleting Lunch, is applied
- **THEN** the block, from top to bottom, is "Expense change not applied", the clock explanation, "EXPENSE", "Lunch" and "Dismiss"; Lunch is still on the expense list

#### Scenario: two payers

- **WHEN** there is Lunch; on Edit Expense, the amount is changed to "100.01" and the payers to Taylor and Casey, "40.01" is filled in "Taylor (You) paid" and "60" in "Casey paid", Save is tapped, and its own event is not applied
- **THEN** below "YOU ENTERED" are, in order, "$100.01", "Paid by Taylor (You) $40.01, Casey $60.00" and "Split between Taylor (You), Casey"

#### Scenario: shares not even

- **WHEN** the change not applied is an event changing Lunch's money unit to 10001 USD, with Casey paying 10001 and the shares, in order, Taylor 7001 and Casey 3000
- **THEN** below "YOU ENTERED" are, in order, "$100.01", "Paid by Casey" and "Split between Taylor (You) $70.01, Casey $30.00"

### Requirement: LEDGER-240.1 The cards of an expense not uploaded yet show a clock

WHILE a shared ledger's expense has not been uploaded yet, that is, this phone has events waiting to upload that change this expense (sync's SYNC-21.1)—events adding it, editing it, moving it to another category (SYNC-25.1), moving it to the trash or restoring it—the mobile app SHALL show a clock icon on each of its cards, after the title and before the card amount: on iOS the SF Symbol `clock`, on Android the Material Symbol `schedule`; the rest of the card is unchanged (LEDGER-33.5, LEDGER-65.4, GROUPS-61.7), and the screen reader reads "Not sent yet" after the date and before the marks (LEDGER-151.1, LEDGER-156.1), not reading the icon. The cards on the expense list, a group's screen, the category expenses screen (INSIGHTS-49.1) and Deleted Expenses are all the same. When the API has confirmed the upload of its events and this phone no longer has events waiting to upload that change it (sync's SYNC-77.1), the icon goes away without the screen being reopened; after the app is relaunched, it still shows until it is uploaded. Events waiting to upload that change only other records (categories', groups' and members') do not make the expense's cards show it. Personal expenses, expenses of a group that is not a shared ledger and expenses of a read-only copy (LEDGER-220.1) have no such icon: a read-only copy's changes not sent are written on its banner (GROUPS-155.5). There is none either when this build has no API URL set (sync's SYNC-93.1): it is not that its events have not been sent yet; they are never sent.

#### Scenario: a group's screen and the expense list

- **WHEN** the name is "Taylor", and Brisbane is a shared ledger; Dinner is added with no network
- **THEN** on Brisbane's screen, Dinner's card shows, in order, "Dinner", the clock, "$100.01", "Food & Dining" and "Paid by Casey", and the screen reader reads one button, in order "Dinner", "$100.01", "Food & Dining", "Paid by Casey", "Oct 30, 2026" and "Not sent yet"; on the expense list, its card shows, in order, "Dinner", the clock, "$33.34", "Food & Dining" and "Brisbane", and the screen reader reads "Not sent yet" after "Oct 30, 2026"

#### Scenario: the icon

- **WHEN** this card is looked at on iOS and on Android
- **THEN** the icon between the title and the card amount is `clock` on iOS and `schedule` on Android; what the screen reader reads has no name of the icon in it

#### Scenario: after uploading

- **WHEN** Brisbane's screen is open, Dinner is added, and the API has not answered its upload yet; then the API answers
- **THEN** before the answer, Dinner's card has the clock; after the answer, the clock goes away without the screen being reopened, and the screen reader no longer reads "Not sent yet"

#### Scenario: editing

- **WHEN** Dinner has been uploaded, and its card has no clock; its title is changed to "Supper" with no network; then the network comes back, and the app is left in the background and then returned to
- **THEN** after the change, the card has the clock; after the return, it does not

#### Scenario: the trash

- **WHEN** Dinner has been uploaded; with no network, it is moved to the trash, and Brisbane's Deleted Expenses is looked at; then it is restored, and the expense list is looked at
- **THEN** Dinner's card on Deleted Expenses has the clock; after the restore, its card on the expense list has it too

#### Scenario: the category expenses screen

- **WHEN** Dinner is added with no network; the Food & Dining row is tapped on Brisbane's Insights, or the Food & Dining row is tapped on personal Insights
- **THEN** in each case, Dinner's card on the category expenses screen has the clock, and the screen reader reads "Not sent yet"

#### Scenario: together with a mark

- **WHEN** Supper is a possible duplicate (LEDGER-156.1) and has been uploaded; a note is added to it with no network
- **THEN** the card has the clock and the "Possible duplicate" line; after "Oct 30, 2026", the screen reader reads, in order, "Not sent yet" and "Possible duplicate"

#### Scenario: another record's events

- **WHEN** Dinner has been uploaded; with no network, Brisbane is renamed "Brissie", and Dana is added on its Members
- **THEN** Dinner's card has no clock

#### Scenario: personal expenses and a group that is not a shared ledger

- **WHEN** with no network, the personal expense Coffee run is added, and Sushi is added in Tokyo, which is not a shared ledger
- **THEN** neither of the two cards has a clock, and the screen reader reads "Not sent yet" for neither

#### Scenario: no API URL set

- **WHEN** the build has no API URL set, Brisbane is a shared ledger, and Dinner is added
- **THEN** Dinner's events are waiting to upload; its card has no clock, and the screen reader does not read "Not sent yet"

#### Scenario: a read-only copy

- **WHEN** Casey's phone adds Lunch with no network; then Brisbane becomes a read-only copy
- **THEN** Lunch's card has no clock; Brisbane's screen says "1 change made on this phone was never sent to the group."

#### Scenario: relaunching

- **WHEN** Dinner is added with no network, and the app is relaunched
- **THEN** on the expense list and on Brisbane's screen, Dinner's card still has the clock

### Requirement: LEDGER-245.1 New Expense's category follows the title

WHILE New Expense's category still follows the title, that is, no category has been chosen on this form yet as LEDGER-246.1 says, the mobile app SHALL decide the category on the form each time the title changes: when the title matches a merchant (CATEGORIES-62.3), and the form's space has an unarchived category with the same name as that merchant's default category (compared as in CATEGORIES-4.1), it is that category; otherwise it is the category for when the title matches no merchant, that is, the category the form had when it was opened (LEDGER-14.3), or, when the form's space has changed, the one changed to as LEDGER-51.2 says, and when that one is deleted while the form is open (CATEGORIES-34.1), it is the form's space's Uncategorized, and when it is archived, it is still that one (LEDGER-17.5); Edit Expense's category does not follow the title.

#### Scenario: matching a merchant

- **WHEN** after the first launch, the title "Netflix" is typed on New Expense
- **THEN** the category button is "Category, Entertainment"; after the amount "15.99" is typed and Add is tapped, the expense stores the ID of the personal space's Entertainment

#### Scenario: typing one character at a time

- **WHEN** the title is, in order, "U", "Ub", "Ube", "Uber", "Uber ", "Uber E" and "Uber Eats"
- **THEN** the category button is, in order, Food & Dining, Food & Dining, Food & Dining, Transportation, Transportation, Transportation and Food & Dining

#### Scenario: the title changed to one that matches nothing

- **WHEN** after "Netflix" is typed, the title is changed to "Lunch", or cleared
- **THEN** the category button goes back to "Category, Food & Dining"

#### Scenario: a title that matches nothing

- **WHEN** the title "Parents dinner" is typed
- **THEN** the category button is still "Category, Food & Dining"

#### Scenario: the default category renamed

- **WHEN** Entertainment is renamed "Fun" on Manage Categories, and then "Netflix" is typed on New Expense
- **THEN** the category button is still "Category, Food & Dining"

#### Scenario: the default category archived or deleted

- **WHEN** Entertainment, which an expense uses, is archived, or Entertainment, which no expense uses, is deleted, and then "Netflix" is typed on New Expense
- **THEN** the category button is still "Category, Food & Dining"

#### Scenario: names differing in case

- **WHEN** Entertainment is renamed "ENTERTAINMENT", and then "Netflix" is typed on New Expense
- **THEN** the category button is "Category, ENTERTAINMENT"

#### Scenario: a group's categories

- **WHEN** "Add expense" is tapped on Brisbane's screen, and the title "Uber" is typed
- **THEN** the category button is "Category, Transportation", and what is stored is the ID of Brisbane's Transportation

#### Scenario: the space changed

- **WHEN** Brisbane's Entertainment has been renamed "Fun"; "Netflix" is typed on New Expense, the switch is turned on and Brisbane selected, and then the switch is turned off
- **THEN** the category button is, in order, the personal space's Entertainment, Brisbane's Food & Dining and the personal space's Entertainment

#### Scenario: the category the form opened with deleted

- **WHEN** "Netflix" is typed on New Expense, and the category button is "Category, Entertainment"; Food & Dining is deleted on Manage Categories, opened by the URL `/manage-categories`, which is then closed, and then the title is changed to "Lunch"
- **THEN** after the deletion, the category button is still "Category, Entertainment"; after the title is changed to "Lunch", it is "Category, Uncategorized"

#### Scenario: the category the form opened with archived

- **WHEN** there is an expense in Food & Dining; "Netflix" is typed on New Expense, Food & Dining is archived on Manage Categories, opened by URL, which is then closed, and then the title is changed to "Lunch"
- **THEN** the category button goes back to "Category, Food & Dining", and after saving, the expense uses the archived Food & Dining

#### Scenario: Edit Expense

- **WHEN** Edit Expense of "Coffee run", in Food & Dining, is opened, and the title is changed to "Netflix"
- **THEN** the category button is still "Category, Food & Dining"; after Save is tapped, the expense's category is still Food & Dining

### Requirement: LEDGER-246.1 After a category is chosen, the category no longer follows the title

WHEN the user chooses a category on New Expense's category list other than the one on the form, or adds a category from the list (LEDGER-62.2), or the category on the form is deleted and replaced with Uncategorized (LEDGER-63.1), the mobile app SHALL make this form's category no longer follow the title from then on, also after the form's space changes; opening the list and closing it without choosing, choosing the one already selected on the form, or tapping Cancel on New Category does not count as having chosen a category.

#### Scenario: changing the title after choosing

- **WHEN** on New Expense, Shopping is chosen from the list, and then the title "Netflix" is typed
- **THEN** the category button is still "Category, Shopping"

#### Scenario: changing the category that came from the title

- **WHEN** "Uber" is typed, the category button is "Category, Transportation", Travel is chosen from the list, then the title is changed to "Uber Eats", and then the title is cleared
- **THEN** the category button is "Category, Travel" all along

#### Scenario: adding a category from the list

- **WHEN** "Gym" is added from "+ Add New Category", and then the title "Netflix" is typed
- **THEN** the category button is still "Category, Gym"

#### Scenario: changing the space after choosing

- **WHEN** Shopping is chosen from the list, "Netflix" is typed, and then the switch is turned on and Brisbane is selected
- **THEN** the category button is "Category, Shopping", Brisbane's Shopping (LEDGER-51.2)

#### Scenario: the category that came from the title is deleted

- **WHEN** on New Expense, "Netflix" is typed, the category button is "Category, Entertainment", Entertainment is deleted on Manage Categories, opened by the URL `/manage-categories`, which is then closed, then the title is changed to "Uber", and then to "Lunch"
- **THEN** after the deletion, the category button is "Category, Uncategorized" (LEDGER-63.1), and it stays so from then on; the screen reader does not read "Category set to Uncategorized"

#### Scenario: changing the space after the category that came from the title is deleted

- **WHEN** on New Expense, "Netflix" is typed, the category button is "Category, Entertainment", Entertainment is deleted from the category list and the list is then closed, the switch is turned on and Brisbane is selected, then the title is changed to "Uber", and after the amount, the payers and the people sharing are filled in, Add is tapped
- **THEN** after Brisbane is selected, the category button is "Category, Uncategorized", Brisbane's Uncategorized (LEDGER-51.2), and it still is after the title is changed to "Uber"; the screen reader does not read "Category set to Transportation"; the expense stores the ID of Brisbane's Uncategorized

#### Scenario: closing the list without choosing

- **WHEN** on Android, the category list is opened and closed without choosing, and then "Netflix" is typed
- **THEN** the category button is "Category, Entertainment"

#### Scenario: choosing the one already selected

- **WHEN** Food & Dining, already selected on the form, is chosen on the list, and then "Netflix" is typed
- **THEN** the category button is "Category, Entertainment"

#### Scenario: canceling while adding a category

- **WHEN** "Gym" is typed from "+ Add New Category", then Cancel is tapped, and then "Netflix" is typed
- **THEN** the category button is "Category, Entertainment"

### Requirement: LEDGER-247.1 Tells the screen reader when the category changes with the title

WHEN the category on the form changes to another category because the title changed (LEDGER-245.1), the mobile app SHALL ask the screen reader to read "Category set to <category name>", the same when it changes back to the category for when the title matches no merchant; when the title changes and the category does not, nothing is read.

#### Scenario: a category comes from the title

- **WHEN** on New Expense, the title "Netflix" is typed
- **THEN** the screen reader reads "Category set to Entertainment" once

#### Scenario: changing back

- **WHEN** next, the title is changed to "Lunch"
- **THEN** the screen reader reads "Category set to Food & Dining"

#### Scenario: the category does not change

- **WHEN** the title "Coffee run" is typed, or text is added after "Netflix" to make "Netflix Premium"
- **THEN** the screen reader reads nothing more starting with "Category set to"

#### Scenario: after a category is chosen

- **WHEN** "Netflix" is typed after Shopping is chosen from the list
- **THEN** the screen reader reads nothing starting with "Category set to"

### Requirement: LEDGER-252.2 On iOS, the expense form's Store row

A store is where an expense was spent: a store name, and optionally an address and a location, a location being a latitude and a longitude; a store is optional, and expenses with no store and the other fields work as usual. WHERE iOS, the mobile app SHALL place a row labeled "Store" below the expense form's amount field, in the same section, which, like the form's other lists, is a row that opens a system menu (LEDGER-100.3): on its right is the store name of the store on the form, or "None" when there is no store, and its accessibility label is "Store, <store name>" or "Store, None"; when the store on the form has an address, below this row is the address in gray, at most two lines. When New Expense opens, the form has no store. For the Store row on Android, see LEDGER-273.1.

#### Scenario: New Expense

- **WHEN** New Expense is opened on iOS
- **THEN** below the amount field, in the same section, is "Store, None"; there is no address

#### Scenario: with a store

- **WHEN** a store with the store name "Starbucks" and the address "No. 68, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110" is chosen
- **THEN** this row is "Store, Starbucks", with the address in gray below it

#### Scenario: only a store name

- **WHEN** the store has only the store name "Night market stall"
- **THEN** this row is "Store, Night market stall", with no address below it

### Requirement: LEDGER-253.3 The Store menu lists the recent stores

WHEN the user taps the Store row, the mobile app SHALL open its menu, a system menu on iOS and a sheet on Android (LEDGER-274.1), with, from top to bottom: the store on the form, only when the form has a store and the first 8 of the recent stores the menu lists have none with the same name; the first 8 of the recent stores; "No Store" when the form has a store; and last "Search Stores…". A store's option shows the store name, and the one with the same name as the store on the form is marked as selected. The recent stores are the stores of the expenses this phone stores that are not in the trash, personal expenses and each group's expenses all counting: these expenses are put in Recently Edited order (LEDGER-121.1), stores with exactly the same store name count as one store, which appears only once, at the place where that store name first appears; its address and location are those of the first expense with this store name whose store has a location, or, when none has a location, those of the first expense with this store name. Choosing a recent store chooses it, with its address and location, as the store on the form, also when it is the one with the same name marked as selected (LEDGER-261.1); choosing the first option, that is, the store on the form, which is there only when the first 8 have none with the same name, leaves the store unchanged.

#### Scenario: recent stores

- **WHEN** "Lunch" with the store Din Tai Fung, "Coffee" with the store Starbucks, "Snack" with the store Night market stall, and "Dinner", again with the store Din Tai Fung, are added in that order, and then New Expense is opened and the Store row tapped
- **THEN** the menu is, in order, Din Tai Fung, Night market stall, Starbucks, "Search Stores…", with no "No Store" and nothing marked as selected

#### Scenario: group expenses' stores count too

- **WHEN** Night market stall is chosen when Brisbane's Dinner is added, and then New Expense is opened for a personal expense and the Store row tapped
- **THEN** the menu has Night market stall

#### Scenario: stores with the same name

- **WHEN** "Coffee" with the store Starbucks on Xinyi Road (with a location), "Latte" with the store Starbucks on Nanjing East Road (with a location), and "Tea" with a store that has only the store name "Starbucks" are added in that order, and then Starbucks is chosen on New Expense
- **THEN** the menu has only one Starbucks; the store on the form is the Starbucks on Nanjing East Road, with its address and location

#### Scenario: editing an expense counts as using its store too

- **WHEN** "Coffee" with the store Starbucks and "Lunch" with the store Din Tai Fung are added in that order, and then Coffee's title is edited
- **THEN** the menu is, in order, Starbucks, Din Tai Fung

#### Scenario: expenses in the trash do not count

- **WHEN** the only expense with the store Starbucks is moved to the trash
- **THEN** the menu has no Starbucks

#### Scenario: at most 8

- **WHEN** there are expenses with 9 different stores, and New Expense is opened and the Store row tapped
- **THEN** the menu has only the 8 most recent

#### Scenario: the store on the form

- **WHEN** Edit Expense of "Coffee", whose store is Starbucks, is opened, and the Store row tapped
- **THEN** Starbucks is marked as selected, and the second-to-last option is "No Store"; when the store on the form is "Night market stall", which the recent stores do not have, it is the first option, marked as selected

#### Scenario: the store on the form comes after the 8

- **WHEN** "Sandwich" with the store Corner Deli and 8 expenses each with a different store are added in that order, and then Sandwich's Edit Expense is opened and the Store row tapped
- **THEN** the first option is Corner Deli, marked as selected, followed by the 8 most recent, then "No Store" and "Search Stores…"

### Requirement: LEDGER-254.1 Finding a store with Search Stores

WHEN the user chooses "Search Stores…" in the Store menu, the mobile app SHALL open a sheet titled "Store" over the expense form, with "Cancel" on the left of the header and "Done" on the right; below it is a text field whose accessibility label and placeholder are both "Search stores", which is empty when it opens and has focus, with the keyboard showing. When the field's text is empty once trimmed, Done is disabled, and below the field, from top to bottom, the first 12 of the recent stores (LEDGER-253.3) are listed, one row each, each a button showing the store name, with the address in gray below it when there is an address, and with the accessibility label "<store name>" or "<store name>, <address>". Tapping a row chooses that store, with its address and location, as the store on the form, closes Store and goes back to the form. Tapping Done or pressing the return key on the keyboard chooses as the store on the form a store whose store name is the field's text trimmed, with no address and no location, and closes Store; pressing the return key when the text is empty is the same as tapping Cancel. Tapping Cancel or, on iOS, swiping down closes Store and goes back to the form, with the store on the form unchanged.

#### Scenario: opening Store

- **WHEN** on iOS, the Store row is tapped on New Expense, and "Search Stores…" is chosen
- **THEN** a sheet titled "Store" opens, with "Cancel" on the left and a disabled "Done" on the right; "Search stores" has focus

#### Scenario: at most 12

- **WHEN** there are expenses with 13 different stores, and Store is opened
- **THEN** only the 12 most recent are listed

#### Scenario: choosing a recent store

- **WHEN** the Din Tai Fung row is tapped
- **THEN** Store closes; the Store row is "Store, Din Tai Fung", with its address below it; after saving, the expense's store is Din Tai Fung, with its address and location

#### Scenario: Done and the return key

- **WHEN** " Night market stall " is typed and Done is tapped; or after it is typed, the return key on the keyboard is pressed
- **THEN** Store closes; the Store row is "Store, Night market stall", with no address; after saving, the expense's store has only the store name, no address and no location

#### Scenario: pressing the return key when empty

- **WHEN** the store on the form is Starbucks, and after Store is opened, the return key is pressed with nothing typed
- **THEN** Store closes, and the store is still Starbucks

#### Scenario: Cancel and swiping down

- **WHEN** the store on the form is Starbucks, Store is opened, "Din" is typed, and Cancel is tapped; or Store is opened and then swiped down
- **THEN** back on the form, the store is still Starbucks

### Requirement: LEDGER-255.2 While text is typed, lists the matching recent stores, the map search results and the text typed

WHILE the Store field's text is not empty once trimmed, the mobile app SHALL list these buttons below the field, from top to bottom: the recent stores whose store name contains this text (ignoring case), the first 3 taken in the order of LEDGER-253.3 among all the recent stores, not only among the first 12; the map search results (LEDGER-256.2), in the order the map gives, at most 6, one row each, showing its name, with the address in gray below it when there is an address, and with the accessibility label "<name>" or "<name>, <address>"; and last a row with the accessibility label "Use “<text>”", the text being the trimmed text, except that there is no such row when this text is the same (ignoring case) as a store name or a map result's name listed above it. The names and addresses of the map results, both as listed and as chosen, are the text with the characters sync's SYNC-468.1 does not accept removed, newlines and tabs removed too, and the other characters and their order unchanged, the same as text the user pastes (shell's SHELL-76.1): when the address is empty after the removal, the result is treated as having no address; when the name is empty once trimmed after the removal, it is the same as when the map's place has no name, and the name is the text searched for. Tapping one of the map results chooses as the store on the form a store whose store name, address and location are all that result's, and when the result has no address, the store has only a store name and a location; tapping "Use “<text>”" is the same as tapping Done (LEDGER-254.1); tapping a matching recent store works as LEDGER-254.1 says. After any of these is chosen, Store closes and goes back to the form.

#### Scenario: typing text

- **WHEN** there are expenses at Starbucks and at Din Tai Fung, " star " is typed in Store, and the map finds Starbucks Taipei 101 and Starbucks Xinyi A11
- **THEN** in order, there are Starbucks (a recent store), Starbucks Taipei 101, Starbucks Xinyi A11 and "Use “star”"; there is no Din Tai Fung

#### Scenario: the text typed is a listed store name

- **WHEN** there is an expense at Starbucks, and "starbucks" is typed
- **THEN** only Starbucks is listed, with no "Use “starbucks”"

#### Scenario: using the text typed

- **WHEN** "Night market stall" is typed, and "Use “Night market stall”" is tapped
- **THEN** it is the same as tapping Done after typing it

#### Scenario: choosing a map result

- **WHEN** the map result Starbucks Taipei 101 is tapped, with the address "No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110" and the location latitude 25.033964, longitude 121.564468
- **THEN** Store closes; the Store row is "Store, Starbucks Taipei 101", with this address below it; after saving, the expense's store has this store name, address and location

#### Scenario: a map result with no address

- **WHEN** the map result Elephant Mountain is tapped, which has no address and the location latitude 25.027222, longitude 121.576944
- **THEN** that row shows only the name; there is no address below the Store row; after saving, the expense's store has this store name and location, and no address

#### Scenario: a map result carrying control characters

- **WHEN** "star" is typed in Store, and the map finds a result whose name is `Star` followed by NUL and then `bucks`, and whose address is `No. 7` followed by a newline and then `Xinyi Road`; that result is tapped, and the expense is saved
- **THEN** that row is "Starbucks", with "No. 7Xinyi Road" below it; the saved expense's store name is "Starbucks", and its address is "No. 7Xinyi Road"

#### Scenario: empty after the removal

- **WHEN** "star" is typed in Store, and the map finds a result whose name is `Starbucks` followed by a tab and whose address is only a newline; or whose name is only a NUL and a tab and whose address is "Xinyi Road"; that result is tapped, and the expense is saved
- **THEN** in the former case, the saved store name is "Starbucks", with no address; in the latter, that row is "star", there is no "Use “star”", and the saved store name is "star", with the address "Xinyi Road"

#### Scenario: many matching recent stores

- **WHEN** there are expenses at Starbucks, Star Bakery, Starlight Cafe and Five Stars, and "star" is typed
- **THEN** the 3 most recent are listed, with "Use “star”" last

#### Scenario: matching a store after the 12

- **WHEN** there are expenses at Corner Deli and at 12 other stores, in that order, Corner Deli is not among the 12 listed while the field is empty, and "deli" is typed
- **THEN** Corner Deli is listed

#### Scenario: the map finds many

- **WHEN** the map finds 8 results
- **THEN** only the first 6 are listed

#### Scenario: clearing the text

- **WHEN** after "star" is typed, the field is cleared, or only spaces are left
- **THEN** it goes back to LEDGER-254.1's recent stores, with no "Use “”", and Done is disabled

### Requirement: LEDGER-256.2 On iOS, the moment the map is searched, where the search is centered, and which search's results are listed

WHERE iOS, WHEN the text of the Store field has stopped changing for 0.35 seconds and has at least 2 characters once trimmed, the mobile app SHALL search Apple Maps for places with the trimmed text, once: the search is centered on the store's location of the first expense not in the trash, in LEDGER-253.3's Recently Edited order, whose store has a location, and is given no center when there is no such expense. A search's results are listed only when the field's text has not changed again since the search was sent; until the next results to be listed come back, the results listed last are still listed; when the text has fewer than 2 characters once trimmed, no map results are listed.

#### Scenario: no search while typing

- **WHEN** "S", "St", "Sta" and "Star" are typed in order, fewer than 0.35 seconds apart, and 0.35 seconds pass after the last one
- **THEN** only "Star" is searched for, once

#### Scenario: only one character

- **WHEN** "S" is typed, and 1 second passes
- **THEN** there is no search, and there are only "Use “S”" and the matching recent stores

#### Scenario: the search's center

- **WHEN** "Lunch", whose store is Din Tai Fung (with a location, latitude 25.033493, longitude 121.529961), and "Snack", whose store is Night market stall (with only a store name), are added in order, and then "coffee" is typed in Store
- **THEN** "coffee" is searched for, centered on latitude 25.033493, longitude 121.529961

#### Scenario: an expense in the trash

- **WHEN** "Lunch", whose store is Din Tai Fung (latitude 25.033493, longitude 121.529961), and "Coffee", whose store is the Starbucks on Xinyi Road (latitude 25.032726, longitude 121.568524), are added in order, Coffee is moved to the trash, and then "coffee" is typed in Store
- **THEN** "coffee" is searched for, centered on latitude 25.033493, longitude 121.529961

#### Scenario: no store with a location

- **WHEN** after the first launch, "coffee" is typed in Store
- **THEN** "coffee" is searched for, with no center

#### Scenario: coming back after the text changed

- **WHEN** the results of "Sta" list Starbucks Xinyi A11; "Star" is typed and its search is sent, and then the text is changed to "Starbucks"; the results of "Star" come back before the search for "Starbucks" is sent, and the results of "Starbucks" only come back after that
- **THEN** the results of "Star" are never listed: until the results of "Starbucks" come back, Starbucks Xinyi A11 is listed, and after that the results of "Starbucks" are

#### Scenario: sent earlier, back later

- **WHEN** "Star" is typed and its search is sent, and then the text is changed to "Starbucks" and its search is sent; the results of "Starbucks" come back first, and the results of "Star" only after that
- **THEN** the results listed throughout are those of "Starbucks"

### Requirement: LEDGER-257.1 A store is chosen as usual when the map search fails

IF the map search fails, no network included, THEN the mobile app SHALL show no alert; when the field's text has not changed again since the search was sent, no map results are listed any longer, those listed before included; the matching recent stores and "Use “<text>”" are listed as usual and can be chosen as usual, and Done can be tapped as usual.

#### Scenario: no network

- **WHEN** there is an expense whose store is Starbucks, the phone has no network, "star" is typed in Store, and the search fails
- **THEN** Starbucks and "Use “star”" are listed, with no alert; tapping Starbucks chooses it as usual

#### Scenario: results listed before

- **WHEN** the results of "coffee" list Starbucks Taipei 101, and after the text is changed to "coffee shop", the search fails
- **THEN** only "Use “coffee shop”" is listed, without Starbucks Taipei 101

### Requirement: LEDGER-258.1 Choosing a store asks for no location permission

The mobile app SHALL NOT ask for location permission in order to choose a store: searching the map does not use the phone's location, the app bundles no location library, and it does not declare that it uses location.

#### Scenario: the app's configuration

- **WHEN** the app's configuration and the packages it depends on are read
- **THEN** there is no iOS location usage description, and no location library

#### Scenario: Android's permissions

- **WHEN** the permissions the app's configuration declares for Android are read
- **THEN** there is no `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION` or `ACCESS_BACKGROUND_LOCATION`

### Requirement: LEDGER-259.1 Choosing No Store removes the store

WHEN the user chooses "No Store" in the Store menu, the mobile app SHALL remove the store on the form, and the Store row goes back to "Store, None", with no address under it; once saved, this expense has no store: no store name, and no address or location, for personal and group expenses alike.

#### Scenario: removing

- **WHEN** Edit Expense of "Coffee", whose store is Starbucks Taipei 101, is opened, "No Store" is chosen, and then Save is tapped
- **THEN** once it is chosen, the Store row is "Store, None", and the menu has no "No Store"; Coffee's details screen has no store, and the stored expense has no store name, address or location

#### Scenario: a group expense

- **WHEN** the store Starbucks Taipei 101 of Brisbane's Dinner is removed in the same way
- **THEN** the stored Dinner has no store name, address or location

### Requirement: LEDGER-260.1 Choosing a store does not change the title or the category

WHEN the user chooses a store or removes the store, the mobile app SHALL leave the title and the category on the form unchanged; the store and the title are two separate fields, and New Expense's category still follows the title (LEDGER-245.1), not the store name, after a store is chosen too.

#### Scenario: an empty title

- **WHEN** the map result Starbucks Taipei 101 is chosen on New Expense
- **THEN** the title is still empty, and the category is still "Category, Food & Dining"

#### Scenario: a store name matched to a merchant

- **WHEN** the title "Lunch" is typed on New Expense, and then "Netflix", with only a store name, is chosen
- **THEN** the title is still "Lunch", the category is still "Category, Food & Dining", and the screen reader has read nothing starting with "Category set to"

#### Scenario: choosing a store before typing the title

- **WHEN** "Night market stall", with only a store name, is chosen first on New Expense, and then the title "Netflix" is typed
- **THEN** the category follows the title and changes to the category Netflix matches (LEDGER-245.1)

### Requirement: LEDGER-261.1 The store is a field of the form too

The mobile app SHALL count a store on the form that differs from the one when the form was opened, that is, a store on one side and none on the other, or a difference in any of the store name, address and location, as the form having changes (LEDGER-20.1, LEDGER-23.1, LEDGER-24.1); when Discard is tapped to give up, the store the expense has stored is unchanged; while the expense is being saved, the Store row is disabled (LEDGER-25.1).

#### Scenario: only the store changed

- **WHEN** Edit Expense of "Coffee" is opened, and only the store Starbucks is chosen
- **THEN** Save can be tapped; tapping Cancel shows "Discard Changes?"; after Discard is tapped, Coffee's details screen has no store

#### Scenario: removing and choosing the same store again

- **WHEN** Edit Expense of "Coffee", whose store is Starbucks, is opened, "No Store" is chosen, and then the same Starbucks is chosen again from the menu
- **THEN** Save is disabled; tapping Cancel closes the form at once

#### Scenario: only the location differs

- **WHEN** the stores of "Coffee" and of "Latte", edited later, are each Starbucks, with the same address and different locations; Edit Expense of Coffee is opened, and Starbucks is chosen from the menu
- **THEN** the store on the form changes to Latte's location, and Save can be tapped

#### Scenario: while saving

- **WHEN** Add is tapped after a store is chosen, and saving has not finished
- **THEN** the Store row is disabled

### Requirement: LEDGER-262.2 Saving the expense's store

WHEN the user taps Add or Save, the mobile app SHALL save the store on the form in the local data together with the expense, on iOS and Android and for personal and group expenses alike, still there after the app relaunches; when Edit Expense is opened, the Store row is the store this expense has stored (LEDGER-252.2, LEDGER-273.1).

#### Scenario: adding

- **WHEN** "Coffee" and "5.00" are typed on New Expense, the map result Starbucks Taipei 101 is chosen, Add is tapped, and then the app is relaunched
- **THEN** on opening Coffee's Edit Expense, the Store row is "Store, Starbucks Taipei 101", with its address under it

#### Scenario: a group expense

- **WHEN** "Night market stall", with only a store name, was chosen when Brisbane's Dinner was added
- **THEN** on opening Dinner's Edit Expense, the Store row is "Store, Night market stall"

#### Scenario: only another field changed

- **WHEN** Edit Expense of "Coffee", whose store is Starbucks, is opened, only the amount is changed to "6.00", and then Save is tapped
- **THEN** Coffee's store is still Starbucks, and neither its address nor its location has changed

#### Scenario: Android

- **WHEN** on Android, "Coffee" and "5.00" are typed on New Expense, "Night market stall", with only a store name, is chosen, Add is tapped, and then the app is relaunched
- **THEN** on opening Coffee's Edit Expense, the Store row is "Store, Night market stall"

#### Scenario: only another field changed on Android

- **WHEN** on Android, Edit Expense of "Coffee run", whose store is Starbucks Taipei 101 from an iPhone (with an address and a location), is opened, only the amount is changed, and then Save is tapped
- **THEN** none of Coffee run's store name, address and location has changed

### Requirement: LEDGER-263.1 The details screen shows the store

WHERE iOS, the mobile app SHALL put the store card under the category's tag on the details screen of an expense that has a store: a row with "Store" on the left and "<store name> ›" in the accent color on the right, and, when there is an address, the address in gray under this row; "<store name> ›" is a link, which the screen reader reads as "Open <store name> in Maps". A group expense's details screen is the same, with the card between the category's tag and "YOUR POSITION"; the read-only details screens of Trash and Deleted Expenses (LEDGER-78.5, LEDGER-242.2) have it too, and the link can be tapped there all the same. The details screen of an expense with no store has no such card.

#### Scenario: with an address

- **WHEN** the details screen of "Coffee", whose store is Starbucks Taipei 101, is opened; its category is Food & Dining, and its note is "Oat milk"
- **THEN** it shows, in order, "Coffee", "$5.00", the date, "Food & Dining", "Store", "Starbucks Taipei 101 ›", "No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110", "NOTE" and "Oat milk"; "Starbucks Taipei 101 ›" is the link "Open Starbucks Taipei 101 in Maps"

#### Scenario: only a store name

- **WHEN** the details screen of an expense whose store has only the store name "Night market stall" is opened
- **THEN** under the category's tag are "Store" and "Night market stall ›", with no address

#### Scenario: a group expense

- **WHEN** the details screen of Brisbane's Dinner, whose store is Night market stall, is opened
- **THEN** between "Food & Dining" and "YOUR POSITION" are "Store" and "Night market stall ›"

#### Scenario: the read-only details screen

- **WHEN** "Coffee", whose store is Starbucks Taipei 101, is moved to the trash and opened on Trash
- **THEN** the read-only details screen has the same card, and the link can be tapped all the same (LEDGER-264.4, LEDGER-269.2)

#### Scenario: no store

- **WHEN** the details screen of an expense with no store is opened
- **THEN** there is no store card, and no "Store"

### Requirement: LEDGER-264.4 Opening the Maps app on iOS when no place card is shown

WHERE iOS, WHEN the user taps the store's link or the store map (LEDGER-267.1) on the details screen, and this time no place card is shown (LEDGER-269.2), the mobile app SHALL open an Apple Maps URL once: when the store has a location, `https://maps.apple.com/?q=<store name>&ll=<latitude>,<longitude>`, which goes to that location; when it has none, `https://maps.apple.com/?q=<store name>`, which searches for the store name. The store name is encoded by the rules of URLs, and the latitude and longitude are the stored numbers. No place card is shown when the store has no location, or this iPhone cannot show place cards (before iOS 18), and in these two cases the map is not searched and the URL is opened right away; or when the store has a location, and the search for the card fails (no network included), the places it finds are all more than 150 meters from the store's location, or the system does not show the card. When the search for the card comes back, if the details screen is no longer the screen on top, or the store this expense has stored is no longer the one it was at the tap, nothing is done, as LEDGER-269.2 says, and the URL is not opened either: the same holds when the search fails or the places found are all too far. For tapping the store on the details screen on Android, see LEDGER-277.1.

#### Scenario: with a location

- **WHEN** the store is tapped on the details screen of an expense whose store is Starbucks Taipei 101 (latitude 25.033964, longitude 121.564468), and the map finds no Starbucks Taipei 101 near there
- **THEN** `https://maps.apple.com/?q=Starbucks%20Taipei%20101&ll=25.033964,121.564468` is opened

#### Scenario: without a location

- **WHEN** the store is tapped on the details screen of an expense whose store has only the store name "Ben & Jerry's"
- **THEN** the map is not searched, and `https://maps.apple.com/?q=Ben%20%26%20Jerry's` is opened

#### Scenario: before iOS 18

- **WHEN** on an iPhone with iOS 17, the store or the store map is tapped on Starbucks Taipei 101's details screen
- **THEN** the map is not searched, and `https://maps.apple.com/?q=Starbucks%20Taipei%20101&ll=25.033964,121.564468` is opened

#### Scenario: no network

- **WHEN** the phone has no network, the store is tapped on Starbucks Taipei 101's details screen, and the search for the card fails
- **THEN** `https://maps.apple.com/?q=Starbucks%20Taipei%20101&ll=25.033964,121.564468` is opened, with no alert

#### Scenario: the card does not appear

- **WHEN** the map finds Starbucks Taipei 101 at the store's location, but the system does not show its card
- **THEN** `https://maps.apple.com/?q=Starbucks%20Taipei%20101&ll=25.033964,121.564468` is opened

### Requirement: LEDGER-265.2 A shared ledger expense's store is synced to the other members

WHILE an expense belongs to a shared ledger (sync), the mobile app SHALL sync its store to the shared ledger's other members like its other fields, on iOS and Android alike: the store chosen when it is added is written to the expense's first event (sync's SYNC-22.3), a store changed or removed when it is edited is written to that save's event (SYNC-23.5), a store the expense already had before its group became a shared ledger is recorded when the group becomes one (SYNC-410.1), and this phone's snapshots all carry it; the store name, address and location are in the event's contents, encrypted together with the other contents before they are uploaded (SYNC-67.1), and the API cannot see them. Once the other members' phones receive it, the expense's details screen (LEDGER-263.1, LEDGER-276.1), the Store row of Edit Expense (LEDGER-252.2, LEDGER-273.1) and the recent stores (LEDGER-253.3) show it (SYNC-390.3), and once another phone removes the store, there is no store. When two phones each change the same expense's store, what each phone keeps is the one changed later, with its store name, address and location (SYNC-386.1), and there is no message. The stores, and the edits removing a store, that an app which did not yet sync expenses' stores recorded and has not sent yet are sent, when syncing, before uploading, together with the stamp of that time, and compared with other phones' stores for which is later, the later one staying (SYNC-411.1). The store of a personal expense, or of an expense of a group that is not a shared ledger, exists only on this phone, and no event is written for it.

#### Scenario: adding a group expense with a store

- **WHEN** Brisbane is a shared ledger, and the store Night market stall is chosen when Dinner is added
- **THEN** the first event written carries seven units, with the store Night market stall; Dinner's details screen has Night market stall

#### Scenario: an expense another member added

- **WHEN** on iOS, the first event of Lunch, added by another phone, is applied, and it carries the store Starbucks Taipei 101, with its address and location
- **THEN** Lunch's details screen has "Store", "Starbucks Taipei 101 ›" and "No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110" between "Food & Dining" and "YOUR POSITION"

#### Scenario: a store another member chose, on Android

- **WHEN** there is Dinner on Android; an event from another phone changing Dinner's store to Starbucks Taipei 101 (with an address and a location) is applied
- **THEN** Dinner's details screen has the store card, with "Store", "Starbucks Taipei 101" and its address, and tapping it opens `geo:25.033964,121.564468?q=25.033964,121.564468(Starbucks%20Taipei%20101)`; Dinner's Edit Expense shows "Store, Starbucks Taipei 101", with its address below

#### Scenario: changing and removing the store on Android

- **WHEN** on Android, on Dinner's Edit Expense, the store is changed to Night market stall, with only a store name, and Save is tapped, then Edit Expense is opened again, "No Store" is chosen and Save is tapped
- **THEN** the event written the first time carries only the store, with the value Night market stall; the event written the second time carries only the store, with the value no store

#### Scenario: another member removing the store

- **WHEN** Dinner's store is Starbucks Taipei 101; a later event from another phone, changing Dinner's store to no store, is applied
- **THEN** Dinner's details screen has no store card, and its Edit Expense shows "Store, None"

#### Scenario: a personal expense

- **WHEN** Brisbane is a shared ledger; the store Starbucks Taipei 101 is chosen when the personal expense "Coffee" is added, and later changed to Night market stall
- **THEN** no event is written in either of the two times

### Requirement: LEDGER-266.2 (manual) Choosing a store and opening the map on a phone

WHILE the user chooses a store and opens the map on an iPhone, the mobile app SHALL work as LEDGER-252.2 to LEDGER-264.4 say: the Store menu is a system menu, the search finds nearby stores, no location permission alert shows, the typed text can be used as usual without a network, the store's link on the details screen fades while held down, and tapping it shows that store's place card on iOS 18 or later (LEDGER-269.2), and opens the Maps app at that store on earlier iOS versions (LEDGER-264.4).

#### Scenario: all in one go

- **WHEN** on an iPhone that has never given the app location permission, the Store row is tapped on New Expense and "Search Stores…" is chosen, a nearby chain store is typed, one of the map results is chosen and the expense is saved, then the details screen is opened and the store's link is held down and let go; the network is turned off and a store is searched for again
- **THEN** the search has results, and there is no location permission alert; the link fades while held down; on iOS 18 or later the place card of that branch shows, and on earlier iOS the Maps app opens at that branch; when the Store row is tapped again, the menu has that store; without a network there are no map results and no alert, and "Use “…”" can be chosen as usual

### Requirement: LEDGER-267.1 The store map on the details screen

WHERE iOS, WHEN the user opens the details screen of an expense whose store has a location, the mobile app SHALL put a store map in the store card, above the "Store" row: as wide as the card, 160 points high, centered on the store's location, with a square 300 meters on a side all in the picture (at least 300 meters visible up and down, and left and right), and a pin at the store's location; when the appearance the app applies (SHELL-26.1, SHELL-29.1, SHELL-30.1) is light, it is a light map, when it is dark, a dark map, and when the appearance changes, the map is replaced by the other kind. Each time the details screen opens, the map is drawn again by Apple Maps, and the map is not stored on the phone; until it is drawn, the map is a blank space of the same size, not showing a picture drawn before; this blank space is the map: the screen reader reads it all the same (LEDGER-271.1), tapping it is the same as tapping the map (LEDGER-269.2, LEDGER-264.4), and it fades and is disabled in the same way (LEDGER-270.2). The details screen shows only a map drawn for the store's current location, the app's current appearance and the map's current width: when, while the details screen is open, the store is changed on Edit Expense to another store with a location, the map is drawn again for the new location; when it is changed to a store with no location, or the store is removed, the map is removed; an answer that a map was drawn or could not be drawn is ignored when the location, appearance or width it was drawn for is no longer the current one, and it neither replaces nor removes the map on the details screen. Personal expenses, group expenses and the read-only details screen (LEDGER-263.1) are all the same; when the store has no location, there is no map, and none is drawn.

#### Scenario: light

- **WHEN** the app's appearance is light, and the details screen of "Coffee", whose store is Starbucks Taipei 101 (latitude 25.033964, longitude 121.564468), is opened, with the card 361 points wide
- **THEN** above the "Store" row is a light map of the area 300 meters on a side centered on latitude 25.033964, longitude 121.564468, 361 points wide and 160 points high

#### Scenario: dark, and the appearance changing

- **WHEN** Coffee's details screen is opened while the app's appearance is dark; later the phone switches to light
- **THEN** first there is a dark map; until the light map is drawn there is a blank space, with no dark picture; then there is the light map

#### Scenario: an old map coming back late

- **WHEN** Coffee's details screen is opened while the app's appearance is dark, and the phone switches to light before the dark map is drawn; the light map is drawn first, and only after it is the dark one drawn, or does it fail to be drawn
- **THEN** it is the light map all along

#### Scenario: the store changed while the details screen is open

- **WHEN** while Coffee's details screen is open and the map has not been drawn yet, the store is changed to Elephant Mountain on Edit Expense and Save is tapped; only after Elephant Mountain's map is drawn is the drawing for Starbucks Taipei 101 done; then the store is changed to Night market stall, with only a store name
- **THEN** the map is drawn again for Elephant Mountain's location, and Elephant Mountain's map shows, not replaced by Starbucks Taipei 101's; after the change to Night market stall there is no map

#### Scenario: before it is drawn

- **WHEN** the map is still being drawn
- **THEN** above the "Store" row is the map's blank space, 160 points high, with no picture; the screen reader reads it as a button "Map of Starbucks Taipei 101, …"

#### Scenario: drawn again each time

- **WHEN** Coffee's details screen is opened, and the map is drawn; after going back to the list, the phone has no network, and the details screen is opened again
- **THEN** the second time, the map is drawn again; until it is drawn there is a blank space, with no picture from the first time; it cannot be drawn, and there is no map (LEDGER-268.1)

#### Scenario: a group expense and the read-only details screen

- **WHEN** the details screen of Brisbane's Dinner, whose store is Starbucks Taipei 101, is opened; Coffee is moved to the trash and then opened on Trash
- **THEN** the two details screens each have the store map of Starbucks Taipei 101

#### Scenario: without a location

- **WHEN** the details screen of an expense whose store has only the store name "Night market stall" is opened
- **THEN** there is no map, and no map was drawn

### Requirement: LEDGER-268.1 The store shows as usual when the store map cannot be drawn

IF the store map on the details screen cannot be drawn, no network included, THEN the mobile app SHALL remove the map and its blank space, leaving no empty space 160 points high in the card, and the store card is the "Store" row and the address as usual, with no alert shown; a map not drawn yet, or one that cannot be drawn, does not block the details screen: the store name's link and the other buttons on the details screen can be tapped as usual.

#### Scenario: no network

- **WHEN** the phone has no network, the details screen of Starbucks Taipei 101's "Coffee" is opened, and the map cannot be drawn
- **THEN** there is no map; in order there are "Store", "Starbucks Taipei 101 ›" and the address; there is no alert; tapping the store name opens it as usual (LEDGER-269.2, LEDGER-264.4)

#### Scenario: taking a long time to draw

- **WHEN** the store name is tapped while Coffee's map has still not been drawn
- **THEN** Starbucks Taipei 101's place card shows as usual

#### Scenario: other buttons

- **WHEN** while Coffee's map has still not been drawn, or it cannot be drawn, Edit on the details screen is tapped
- **THEN** Coffee's Edit Expense opens

### Requirement: LEDGER-269.2 Tapping the store or the store map shows the place card

WHERE this phone can show Apple Maps' place cards (iOS 18 or later), WHEN the user taps the link of a store with a location, or the store map, on the details screen, the mobile app SHALL search Apple Maps for places by the store name once, asking the map to look in the area 500 meters on a side centered on the store's location: this area is only a hint to the map, which may also give places outside it; 150 meters is the limit. Among the places found, it takes the nearest one within 150 meters (inclusive) of the store's location, without comparing its name with the store name, and shows in the app, over the details screen, the card Apple Maps provides for this place, with the opening hours, phone number and directions all on the card; closing the card goes back to the details screen. The distance is the distance on the ground between the two locations. Personal expenses, group expenses and the read-only details screen are all the same. When no such place is found, or the card does not appear, the Maps app is opened as LEDGER-264.4 says. When the search comes back, if the details screen is no longer the screen on top, for example after going back to the list or opening Edit Expense, this tap does nothing: it shows no card, and does not open the Maps app. When the search comes back, if the store the expense has stored is no longer the one at the time of the tap, that is, any one of its store name, address or location differs, or it no longer has a store, this tap also does nothing, whether the search found a place, found none or failed: for example, after the tap the store is changed on Edit Expense and saved and the user goes back to the details screen, and only then does the search for the tapped store come back, or an applied event changed the store (sync's SYNC-390.3); the details screen shows the current store, and the original store's card cannot be shown over it, nor the Maps app opened for the original store.

#### Scenario: finding that store

- **WHEN** the store name on the details screen of Starbucks Taipei 101's (latitude 25.033964, longitude 121.564468) "Coffee" is tapped, and the map finds Starbucks Taipei 101 at that location
- **THEN** "Starbucks Taipei 101" is searched for once in the area 500 meters on a side centered on latitude 25.033964, longitude 121.564468; this place's card shows, and the Maps app is not opened

#### Scenario: the nearest one

- **WHEN** the map finds three Starbucks Taipei 101, 120 meters, 40 meters and 300 meters from the store's location, in that order
- **THEN** the card of the one 40 meters away shows

#### Scenario: a different name

- **WHEN** the place the map finds at the store's location is called "星巴克 台北101"
- **THEN** its card shows

#### Scenario: 150 meters

- **WHEN** the map finds only one place, 145 meters due east of the store's location; or only one place, 155 meters due east of it
- **THEN** for the one at 145 meters, its card shows; for the one at 155 meters, no card shows, and the Maps app opens (LEDGER-264.4)

#### Scenario: tapping the store map

- **WHEN** the store map on Coffee's details screen is tapped
- **THEN** as when the store name is tapped, Starbucks Taipei 101's card shows

#### Scenario: a group expense and the read-only details screen

- **WHEN** the store name on the details screen of Brisbane's Dinner is tapped; Coffee is opened on Trash, and its store name is tapped
- **THEN** Starbucks Taipei 101's card shows each time

#### Scenario: leaving the details screen before the search comes back

- **WHEN** Coffee's store name is tapped, and before the search for the card comes back, the user goes back to the list, or taps Edit to open Edit Expense; then the search comes back, having found Starbucks Taipei 101 at the store's location, or it fails
- **THEN** no card shows, and the Maps app is not opened

#### Scenario: the store changed before the search comes back

- **WHEN** Coffee's store name Starbucks Taipei 101 is tapped, and before the search for the card comes back, Edit is tapped, the store is changed to Elephant Mountain, which has a location, and saved, and the user goes back to the details screen; then the search for Starbucks Taipei 101 comes back, having found a place at its location, or found no place within 150 meters, or it fails
- **THEN** in none of the three cases does a card show or the Maps app open; the details screen shows "Elephant Mountain ›"

#### Scenario: changing to a store with the same name and a different location

- **WHEN** Coffee's store name Starbucks Taipei 101 is tapped, and before the search for the card comes back, Edit is tapped, the store is changed to another one with the same store name and address and a location 300 meters to the north, and saved, and the user goes back to the details screen; then the search for the original location comes back, having found a place at the original location, or it fails
- **THEN** in each case no card shows, and the Maps app is not opened: with the same store name and a different location, it is not the one at the time of the tap

#### Scenario: changing to a store with the same name, the same location and a different address

- **WHEN** Coffee's store name Starbucks Taipei 101 is tapped, and before the search for the card comes back, Edit is tapped, the store is changed to another one with the same store name and location and the address "No. 45, City Hall Rd, Xinyi District, Taipei", and saved, and the user goes back to the details screen; then the original search comes back, having found a place at that location, or with every place found beyond 150 meters, or it fails
- **THEN** in each case no card shows, and the Maps app is not opened: with the same store name and location and a different address, it is not the one at the time of the tap either

#### Scenario: leaving the details screen and coming back, with the store unchanged

- **WHEN** Coffee's store name is tapped, and before the search for the card comes back, Edit is tapped to open Edit Expense, and Cancel is tapped to go back to the details screen; then the search comes back, having found Starbucks Taipei 101 at the store's location
- **THEN** its card shows, and the Maps app is not opened: only whether the details screen is the screen on top at the moment the search comes back counts

#### Scenario: the store removed before the search comes back

- **WHEN** Coffee's store name is tapped, and before the search for the card comes back, Edit is tapped, the store is removed and saved, and the user goes back to the details screen; then the search comes back
- **THEN** no card shows, and the Maps app is not opened

### Requirement: LEDGER-270.2 The store fades while the place card is being looked for

WHERE iOS, WHILE the user has tapped the store's link or the store map on the details screen, and the place card has not appeared yet and the app has not yet asked to open the Maps app either, the mobile app SHALL make the store name's link and the store map fade and be disabled, with the screen reader reading them as disabled: tapping the link or the map again does nothing, searching no more and opening neither the card nor the Maps app again; once the card appears, or once the app has asked to open the Maps app, or, when this tap does nothing because, when the search came back, the details screen was no longer the screen on top, or the stored store was no longer the one tapped (LEDGER-269.2), once the search comes back, the two return to normal, and when the store has changed, what returns to normal is the current store's link and store map, and tapping again looks for the current store: the same holds when the search fails, when no place within 150 meters is found and when the system does not show the card, whether or not the Maps app actually opens. Only the store name's link and the store map fade; "Store" and the address do not change.

#### Scenario: the search has not come back yet

- **WHEN** Coffee's store name is tapped, the search for the card has not come back yet, and the store name and the store map are tapped again
- **THEN** the store name and the map fade and are disabled; the search ran only once; after the search comes back and finds nothing, the Maps app is opened only once, and the store name and the map return to normal

#### Scenario: the search fails or the card does not appear

- **WHEN** Coffee's store name is tapped, and the search for the card fails; or it finds Starbucks Taipei 101, but the system does not show its card
- **THEN** after the Maps app is opened, the store name and the map return to normal

#### Scenario: Edit Expense is open when the search comes back

- **WHEN** Coffee's store name is tapped, and while the search for the card has not come back yet, Edit is tapped to open Edit Expense; after the search comes back, Cancel is tapped
- **THEN** back on the details screen, there is no card, and the store name and the map are not faded and not disabled

#### Scenario: the card has not appeared yet

- **WHEN** Coffee's store map is tapped, Starbucks Taipei 101 is found, and the card has not appeared yet
- **THEN** the store name and the map are still faded and disabled; after the card appears, they return to normal

#### Scenario: the store has already changed when the search comes back

- **WHEN** Coffee's store name Starbucks Taipei 101 is tapped, and while the search for the card has not come back yet, Edit is tapped, the store is changed to Elephant Mountain and saved, and the details screen is back; after the search for Starbucks Taipei 101 comes back, "Elephant Mountain ›" is tapped
- **THEN** after the search comes back, "Elephant Mountain ›" and its store map are not faded and not disabled; after the tap, it searches only once, with "Elephant Mountain", and shows its card

### Requirement: LEDGER-271.1 The screen reader reads the store map

The mobile app SHALL make the screen reader read the store map on the details screen as a button with the accessibility label "Map of <store name>, <address>", or "Map of <store name>" when the store has no address, also while the map has not been drawn yet; activating it is the same as tapping the store map (LEDGER-269.2, LEDGER-264.4).

#### Scenario: with an address

- **WHEN** the screen reader reaches Starbucks Taipei 101's store map
- **THEN** it is read as the button "Map of Starbucks Taipei 101, No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110"; activating it shows Starbucks Taipei 101's card

#### Scenario: without an address

- **WHEN** the screen reader reaches the store map of the map result Elephant Mountain (with no address)
- **THEN** it is read as the button "Map of Elephant Mountain"

### Requirement: LEDGER-272.1 (manual) The store map and the place card on a phone

WHILE the user opens, on an iPhone, the details screen of an expense whose store has a location, the mobile app SHALL work as LEDGER-264.4 and LEDGER-267.1 to LEDGER-271.1 say: the store map draws the streets near the store, with the pin at the store's location, and is a dark map in the dark appearance; on iOS 18 or later, tapping the store name or the map makes the store name and the map fade briefly, then shows this branch's place card, with its opening hours, phone number and directions, shows no location permission alert, and goes back to the details screen once closed; with no network there is no map, and tapping the store name opens the Maps app; VoiceOver reads the map's store name and address, and tapping it two times shows the place card.

#### Scenario: all in one go

- **WHEN** on an iPhone with iOS 18 or later, the details screen of an expense whose store is a nearby branch from the map results is opened, and the map is looked at in the light, then the dark appearance; the store name is tapped and the card closed, then the map is tapped and the card closed again; with VoiceOver on, focus is moved to the map and it is tapped two times; after the network is turned off, the details screen is opened again and the store name tapped
- **THEN** the map's pin is at that branch's location, and the map is dark in the dark appearance; each of the two times shows that branch's place card, with its opening hours, phone number and directions, with no location permission alert, and goes back to the details screen once closed; VoiceOver reads "Map of", the store name and the address, and tapping it two times shows the card; with no network there is no map and no alert, and tapping the store name opens the Maps app at that branch

#### Scenario: before iOS 18

- **WHEN** an iPhone before iOS 18 is checked: this scenario is not run on a device or simulator; instead, LEDGER-264.4's tests are read, and the place in the code that decides whether this phone can show the place card
- **THEN** before iOS 18, it is decided that the phone cannot show the place card, and tapping the store name or the store map searches nothing and opens the Maps app at that branch; the store map is drawn as usual

### Requirement: LEDGER-273.1 On Android, the expense form's Store row

WHERE Android, the mobile app SHALL put a row below the expense form's amount field, in the same section, which, like the form's other lists, is a row that opens a sheet (LEDGER-101.3): "Store" on the left, and on the right the store name of the store on the form (LEDGER-252.2), or "None" when there is no store, with the accessibility label "Store, <store name>" or "Store, None"; when the store on the form has an address, below this row is the address in gray, at most two lines. When New Expense is opened, the form has no store.

#### Scenario: New Expense

- **WHEN** New Expense is opened on Android
- **THEN** below the amount field, in the same section, is "Store, None"; there is no address

#### Scenario: a store from an iPhone

- **WHEN** on Android, the Edit Expense of "Coffee run", whose store is Starbucks Taipei 101 with the address "No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110", is opened
- **THEN** the row is "Store, Starbucks Taipei 101", with the address in gray below it

#### Scenario: only a store name

- **WHEN** on Android, "Night market stall", which has only a store name, is chosen on New Expense
- **THEN** the row is "Store, Night market stall", with no address below it

### Requirement: LEDGER-274.1 On Android, the Store menu is a sheet

WHERE Android, WHEN the user taps the Store row, the mobile app SHALL open a sheet that rises from the bottom and covers the form, titled "Store", with "Cancel" in the header and no "Done": the stores, "No Store" and "Search Stores…" in it from top to bottom, and the option marked as selected, are all as in LEDGER-253.3; tapping a store or "No Store" changes the store on the form as LEDGER-253.3 and LEDGER-259.1 say, and closes the sheet; tapping "Search Stores…" closes this sheet and opens the Store sheet (LEDGER-254.1). Tapping "Cancel" or pressing the back button closes the sheet, and the store on the form does not change. On the Store sheet, pressing the back button is the same as tapping "Cancel", but while the keyboard is shown (when the Store sheet opens, its field gets focus and the keyboard appears), the first press of the back button only dismisses the keyboard, and the sheet does not close; only after the keyboard is dismissed is pressing the back button again the same as tapping "Cancel".

#### Scenario: opening

- **WHEN** on Android, "Lunch", whose store is Din Tai Fung, and "Snack", whose store is Night market stall, are added in that order, then New Expense is opened and "Store, None" tapped
- **THEN** the sheet is titled "Store", with "Cancel" in the header; in order are Night market stall, Din Tai Fung and "Search Stores…", with no "No Store"

#### Scenario: choosing a store

- **WHEN** Din Tai Fung is tapped, then Add
- **THEN** back on the form, the row is "Store, Din Tai Fung", with its address below it; the saved expense's store has Din Tai Fung's address and location

#### Scenario: the form has a store

- **WHEN** while the store on the form is Din Tai Fung, "Store, Din Tai Fung" is tapped
- **THEN** in order are Night market stall, Din Tai Fung marked as selected, "No Store" and "Search Stores…"; tapping "No Store" goes back to the form, with "Store, None"

#### Scenario: removing the stored store

- **WHEN** on Android, the Edit Expense of "Coffee run", whose store is Starbucks Taipei 101, is opened, and "No Store" is tapped, then Save
- **THEN** the stored Coffee run has no store name, address or location (LEDGER-259.1)

#### Scenario: Cancel and the back button

- **WHEN** the store on the form is Din Tai Fung, and "Store, Din Tai Fung" is tapped, then "Cancel"; or the back button is pressed
- **THEN** back on the form, the row is still "Store, Din Tai Fung"

#### Scenario: Search Stores…

- **WHEN** "Search Stores…" is tapped
- **THEN** this sheet closes, and a sheet titled "Store" with a "Search stores" field opens

#### Scenario: the back button on the Store sheet

- **WHEN** on Android, the store on the form is Starbucks, the Store sheet is opened, "Din" is typed and the back button pressed, then the back button is pressed again
- **THEN** the first press only dismisses the keyboard, and the sheet is still open, with the field still "Din"; the second goes back to the form, still "Store, Starbucks"

### Requirement: LEDGER-275.1 Does not search the map on Android

WHERE Android, the mobile app SHALL NOT search the map: the Store sheet (LEDGER-254.1) has no map search results, and when the field's text, trimmed, is not empty, it lists only the matching recent stores and "Use “<text>”", by LEDGER-255.2's rules and order, and choosing one is also as in LEDGER-254.1 and LEDGER-255.2; so a store chosen on Android has only a store name, with no address or location, unless the one chosen is a recent store with an address or a location. The text typed does not leave this phone: the mobile app SHALL NOT send any network request for it.

#### Scenario: typing text

- **WHEN** on Android, there are expenses whose stores are Starbucks Taipei 101 and Din Tai Fung, " star " is typed on the Store sheet, and 1 second passes
- **THEN** in order are Starbucks Taipei 101 and "Use “star”"; no map search is sent, nor any other network request, and there is no alert

#### Scenario: typing a store name

- **WHEN** on Android, "Night market stall" is typed on the Store sheet and "Done" tapped, then Add
- **THEN** the saved expense's store has only the store name Night market stall, with no address or location

#### Scenario: replacing a store with a location

- **WHEN** on Android, the Edit Expense of "Coffee run", whose store is Starbucks Taipei 101 (with an address and a location), is opened, "Night market stall" is typed on the Store sheet and "Done" tapped, then Save
- **THEN** the stored store has only the store name Night market stall, without Starbucks Taipei 101's address and location

### Requirement: LEDGER-276.1 On Android, the details screen shows the store

WHERE Android, the mobile app SHALL put the store card on the details screen of an expense with a store, in the same place as LEDGER-263.1's: below the category's tag, and for a group expense between the category's tag and "YOUR POSITION"; the read-only details screens of Trash and Deleted Expenses have it too. The card, from top to bottom, is "Store" in gray, the store name in the normal text color, and the address in gray when the store has an address, with no "›", like a place row in Android's built-in apps; the whole card is a link, which the screen reader reads as "Open <store name> in Maps", and it can be tapped on the read-only details screen too. The details screen of an expense with no store has no such card.

#### Scenario: with an address

- **WHEN** on Android, the details screen of "Coffee run", whose store is Starbucks Taipei 101, is opened
- **THEN** below "Food & Dining" are, in order, "Store", "Starbucks Taipei 101" and "No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110", the three lines all in the link "Open Starbucks Taipei 101 in Maps"; there is no "›"

#### Scenario: only a store name

- **WHEN** on Android, the details screen of an expense whose store has only the store name "Night market stall" is opened
- **THEN** below the category's tag are "Store" and "Night market stall", with no address

#### Scenario: a group expense

- **WHEN** on Android, the details screen of Brisbane's Dinner, whose store is Night market stall, is opened
- **THEN** between "Food & Dining" and "YOUR POSITION" are "Store" and "Night market stall"

#### Scenario: the read-only details screen

- **WHEN** on Android, "Coffee run", whose store is Starbucks Taipei 101, is moved to the trash and opened on Trash
- **THEN** the read-only details screen has the same card, and tapping it opens the map app (LEDGER-277.1)

#### Scenario: no store

- **WHEN** on Android, the details screen of an expense with no store is opened
- **THEN** there is no store card, and no "Store"

### Requirement: LEDGER-277.1 On Android, tapping the store on the details screen opens the map app

WHERE Android, WHEN the user taps the store card on the details screen, the mobile app SHALL open a `geo:` link, which the app on the phone that handles maps opens: `geo:<latitude>,<longitude>?q=<latitude>,<longitude>(<store name>)` when the store has a location, at that location with the store name marked; `geo:0,0?q=<store name>` when it has none, searching by the store name. The store name is encoded by URL rules (JavaScript's `encodeURIComponent`), and the latitude and longitude are the stored numbers. IF no app on the phone can open it, THEN the mobile app SHALL show no alert, and the details screen does not change.

#### Scenario: with a location

- **WHEN** on Android, the card on the details screen of an expense whose store is Starbucks Taipei 101 (latitude 25.033964, longitude 121.564468) is tapped
- **THEN** `geo:25.033964,121.564468?q=25.033964,121.564468(Starbucks%20Taipei%20101)` is opened

#### Scenario: without a location

- **WHEN** on Android, the card on the details screen of an expense whose store has only the store name "Ben & Jerry's" is tapped
- **THEN** `geo:0,0?q=Ben%20%26%20Jerry's` is opened

#### Scenario: no map app

- **WHEN** on Android, the phone cannot open a `geo:` link, and the store card is tapped
- **THEN** there is no alert, and the details screen shows as usual

### Requirement: LEDGER-278.1 (manual) Choosing a store and opening the map on an Android phone

WHILE the user chooses a store and opens the map on an Android phone, the mobile app SHALL work as LEDGER-273.1 to LEDGER-277.1 say: the Store menu and the Store sheet rise from the bottom, the back button closes them (dismissing the keyboard first while it is shown), and no location permission alert shows; the store card on the details screen has Material's ripple effect while held down, and tapping it opens the phone's map app: a store with a location at that location, with the full store name marked, also when the store name has parentheses or is not English, and a store with only a store name searched for by the store name.

#### Scenario: all in one go

- **WHEN** on an Android phone with Google Maps installed that has never given the app location permission, a ledger an iPhone exported is imported, with three expenses in it whose stores all have a location: Starbucks Taipei 101, "Din Tai Fung (Taipei 101)" and "鼎泰豐 信義店"; the details screens of these three are opened in order and the store card tapped, going back to the app each time; on New Expense, the Store row is tapped and "Search Stores…" chosen, "Night market stall" is typed and "Done" tapped, then the expense is saved, and its details screen opened and the store card tapped; last, the back button is pressed on the Store menu, and on the Store sheet, while the keyboard is shown, the back button is pressed two times
- **THEN** while a card is held down, it has the ripple effect; the first three times, Google Maps opens at the location of Taipei 101, with the marker's names, in order, the full "Starbucks Taipei 101", "Din Tai Fung (Taipei 101)" and "鼎泰豐 信義店", no parenthesis or Chinese character missing or turned into another character; the fourth time, it searches for "Night market stall"; there is no location permission alert throughout; pressing the back button on the Store menu goes back to the form; on the Store sheet, the first press of the back button only dismisses the keyboard, and the second goes back to the form
