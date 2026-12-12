# Ledger

## Purpose

Bookkeeping: the amount rules (each currency's decimal places, how amount text is parsed and turned back into text, the amount limit, splitting evenly, splitting by percentage, splitting in proportion, and expense dates), and, in the mobile app, the expense form that adds and edits expenses, splitting with a group, stored expenses, the expense list on the Expenses tab, and an expense's details screen. The amount rules live in `packages/domain`, and every client applies the same ones (ADR-0002, ADR-0004); the mobile app stores expenses in the local data (ADR-0006). The expense forms are New Expense, which adds an expense, and Edit Expense, which edits one. A personal expense is an expense that belongs to the local identity's personal space and whose payments and shares are all the personal participant's (SHELL-2.1). A group expense is an expense that belongs to a group's space, with its payments and shares all recorded under the member IDs of this group's members; for members, your member, former members and a member's current name, see groups. Your participants are the personal participant and your member in each group; what you paid in an expense is the sum of the amounts of your participants in its payments, and your share is the sum of the amounts of your participants in its shares. A group expense that involves you is a group expense with one of your participants in its payments or shares, even when that share is 0. The form's space is the group while "Split with others" is on and a group is selected, and the personal space at other times; the split fields are "Split with others", the group, the payers, the amount each payer paid (LEDGER-250.1), the people sharing, the split, each person sharing's percentage (LEDGER-283.2), each person sharing's share amount when the split is By amount (LEDGER-291.1), the items and whom each item is for when the split is By item (LEDGER-300.1, LEDGER-301.1), and, under these two splits, the Left over split (LEDGER-293.2), who shares the Left over (LEDGER-294.1) and each person sharing's Left over percentage (LEDGER-295.1); the split is how the people sharing split this amount, and is Equally, By percentage, By amount or By item (LEDGER-282.3); a share amount is the amount a person sharing bears first under By amount; an item is a row under By item, with a name, an amount and the people it is for, who split it equally, and an item's number ("Item 1") is its place in the list, only shown, not stored; the assigned amounts are each person's share amount under By amount and each item's amount under By item, and the Left over is the amount left after the assigned amounts are subtracted from the form's amount; for the split a group expense stores, see LEDGER-287.4, and every split this spec speaks of is that one; the split a shared ledger's event carries in its money unit (sync's SYNC-381.1) is written here as "the split the money unit carries": the mobile app writes a shared ledger expense's split as it (SYNC-435.1), and that expense's split on every phone is the one its money unit gives (SYNC-391.2, LEDGER-288.3); the form's lists are the category list, Select Group, Who Paid?, Split Between, the Split list that chooses the split, the Left Over list that chooses the Left over split, Shared Between, which chooses who shares the Left over, and Who Shares It?, which chooses whom an item is for: on iOS they are system menus (LEDGER-100.3, LEDGER-297.1, LEDGER-304.1), on Android sheets (LEDGER-101.3, LEDGER-298.1, LEDGER-305.1); closing a list is leaving the list and going back to the form, which neither selects nor removes any option, by tapping outside the menu in the sheet on iOS, and on Android by tapping Cancel or Done, or pressing the back button. The order of the people sharing is the order in which they were selected (LEDGER-49.2), Members' order right after a group is selected (LEDGER-50.5), and the stored order once saved (LEDGER-58.1). The phone region's currency is the currency used by the phone's first preferred language and region. The form's currency is, on New Expense, the new expense's currency (LEDGER-15.1), and on Edit Expense, this expense's currency when the form was opened (LEDGER-16.1); the text in the amount field is a valid amount when, after LEDGER-19.1's conversion, it can be turned into minor units of the form's currency by LEDGER-2.1 to LEDGER-4.1. The form has changes when any of the amount, title, category, date, note or split fields (LEDGER-59.5) differs from when the form was opened; the amount, title and note are compared ignoring leading and trailing spaces. The device's time zone is the time zone the JavaScript runtime reports, and today is today in the device's time zone (LEDGER-8.1). The expense list is the Expenses tab's root screen, with the period row (LEDGER-108.2) and the total above the list (LEDGER-35.6) at the top, and below them the cards of the expenses in the period; the details screen is the screen pushed when a card is tapped, which shows one expense. The period is the dates the expense list or a group's screen shows now: a month, a year, the last three months, a custom range or the whole period (LEDGER-107.2), and each of the two screens has its own period; this month is the month today is in, last month is the month before it, and this year is the year today is in; the period name is the name shown on the period row (LEDGER-108.2). The expenses a screen can list are the expenses it would list regardless of the period: on the expense list, the personal expenses not in the trash and the group expenses not in the trash that involve you; on a group's screen, this group's expenses not in the trash. The total above the list is the line below the period row: for the expense list's, see LEDGER-35.6, and for a group's screen's, GROUPS-68.9. Filters is the screen opened from the expense list or a group's screen that sets which expenses that screen shows (LEDGER-109.2). A filter is the conditions, other than the period and search, that narrow the cards on the expense list or a group's screen: Category, Ledger (the expense list) or Paid by (a group's screen), the expense list's Paid by Me, Amount and Currency (LEDGER-129.1), and each of the two screens has its own filter; a condition is on when it has a selection, its switch is on or it has a number, having a filter means at least one condition is on, and an expense passes the filter when it matches every condition that is on; neither the period nor the sort order counts as a filter. A ledger is the personal space or a group. The capsule row is the row of conditions above the cards when there is a filter (LEDGER-133.2). A saved filter is a set of conditions the user named and saved (LEDGER-143.3), and the expense list and each group's screen have their own. The phone's language does not affect the amounts and dates the app shows: the phone region's currency format is the format English with the phone's region uses to show an amount in a currency, and only English when the phone reports no region or the platform has no English format for this region; the phone's region is the region set on the phone, not the region in the language tag; for the phone region's date format, see LEDGER-30.2. Deleting an expense is moving it to the trash: the local data marks it as in the trash and none of its other data changes, so an expense in the trash is still a stored expense and still counts as using its category (CATEGORIES-34.1, 35.1, 40.1); restoring removes this mark, and deleting permanently removes the expense and its payments and shares from the local data; only personal expenses can be deleted permanently (LEDGER-80.2, LEDGER-81.3). The Undo message is the message shown at the bottom of the screen after an expense is moved to the trash, on which Undo can be tapped; the Undo time is 5 seconds, or 15 seconds while the screen reader is on, and the screen reader is VoiceOver on iOS or TalkBack on Android. Trash is the screen on the Settings tab that lists the personal expenses in the trash; Deleted Expenses is the screen pushed from a group's screen that lists this group's expenses in the trash (groups' GROUPS-174.2); the read-only details screen is the screen pushed when a card is tapped on Trash or Deleted Expenses, which shows an expense in the trash. An expense that needs review, and its current unit and your unit, are as sync defines them (SYNC-129.1 to SYNC-133.1); the mark is the extra line on the card of an expense that needs review (LEDGER-151.1) and the block at the top of its details screen (LEDGER-152.4).

A repayment is a record of one member of a group paying money back to another: it belongs to a group and has a payer and a receiver, both member IDs, and an amount, a currency and a date, with no title, category or note (ADR-0058); once saved, it can be edited (LEDGER-374.2), deleted (LEDGER-377.1) and restored (LEDGER-378.1, LEDGER-381.1): deleting moves it to its group's trash, and a repayment in the trash stays in the local data, listed on that group's Deleted Expenses (LEDGER-379.1); the app does not delete repayments permanently, and only an import (backup's BACKUP-13.3), deleting a read-only copy (groups' GROUPS-180.1) and the results of a shared ledger's sync (sync's SYNC-389.3, SYNC-426.1) make one disappear from the local data; for rejoining a shared ledger, see LEDGER-354.4. The repayments this spec, groups and backup speak of are the repayments a group stores: those recorded on this phone's New Repayment, those an import brings in, and those a shared ledger received from other phones (sync's SYNC-389.3), all under the same rules. The repayments of a group that is not a shared ledger do not leave this phone; a shared ledger's repayments, and their edits, deletions and restorations, are synced to the other members (LEDGER-354.4, ADR-0058). A repayment that needs review (sync's SYNC-424.1) has a mark on its row and its details screen (LEDGER-384.1, LEDGER-385.1); when a repayment event this phone wrote is not accepted by the other phones, it is listed on Changes Not Applied (LEDGER-387.1). New Repayment is the form that records a repayment (LEDGER-340.1), opened from a group's Balances (groups' GROUPS-178.1); Edit Repayment is the form that edits a repayment (LEDGER-372.1), opened from the repayment's details screen; the lists of the two forms are From, To and Currency (LEDGER-341.2). New Repayment or Edit Repayment has changes when any of From, To, the form's currency, the amount or the date differs from when the form was opened; the amount is compared ignoring leading and trailing spaces. Wherever a group's repayments count in amounts, use currencies or mention members, only repayments not in the trash count; a group has repayments when the local data has repayments that belong to this group and are not in the trash. A repayment's details screen is the screen shown for a repayment not in the trash (LEDGER-370.1, LEDGER-371.1), and a repayment's read-only details screen is the one shown for a repayment in the trash (LEDGER-380.1). A repayment's last modified time is the moment this phone last wrote this repayment (LEDGER-350.3); when another phone's event is applied, it follows sync's SYNC-389.3. A repayment's row is the row shown for a repayment on a group's screen or on Deleted Expenses (LEDGER-350.3, LEDGER-379.1); it is not a card: where this spec and groups speak of cards, counts of expenses, the expenses a screen can list and the total above the list, they mean expenses, not repayments. For how repayments count in the net, see groups.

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

- **WHEN** New Expense is opened after the first launch
- **THEN** the amount, title and note are empty, the category is "Food & Dining", and the date is today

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
- **THEN** the list is, in order, the nine default categories and "+ Add New Category", with only Food & Dining marked as selected; the dots on the category button and before Food & Dining in the list are `#D81B60`

#### Scenario: an added category

- **WHEN** after "Gym" is added on Manage Categories, the list is opened on New Expense
- **THEN** Gym comes after Uncategorized

#### Scenario: a group's categories

- **WHEN** after "Brisbane" is created, "Flights" is added on its Group Categories and Shopping is renamed "Groceries" there, the list is opened on New Expense
- **THEN** the list is, in order, the personal space's nine default categories, each name only once; there is no Flights and no Groceries

#### Scenario: a group selected

- **WHEN** after Flights is added in Brisbane and Shopping renamed "Groceries" the same way, Brisbane is selected on New Expense (LEDGER-46.2), then the list is opened
- **THEN** the list is, in order, Food & Dining, Transportation, Groceries, Entertainment, Bills & Utilities, Health, Travel, Other, Uncategorized, Flights and "+ Add New Category"

#### Scenario: choosing a category

- **WHEN** "Shopping" is tapped in the list
- **THEN** the form shows again, and the category button is "Category, Shopping"; when the list is opened again, Shopping is marked as selected

#### Scenario: closing the list

- **WHEN** the list is opened and closed without a choice
- **THEN** the form shows again, and the category button is still "Category, Food & Dining"

#### Scenario: an archived category

- **WHEN** after Gym, which an expense uses, is archived, the list is opened on New Expense
- **THEN** the list is, in order, the nine default categories, with no Gym

#### Scenario: the expense's category archived

- **WHEN** after Gym is archived, the Edit Expense of an expense of Gym is opened, then the list
- **THEN** the category button is "Category, Gym"; the list has no Gym and no category marked as selected; after the list is closed, the category button is still "Category, Gym"

#### Scenario: an archived group's expense

- **WHEN** after Brisbane is archived, `/expenses/<Dinner's ID>/edit` is opened, then the list
- **THEN** the list lists Brisbane's unarchived categories, with no "+ Add New Category"

#### Scenario: saving without another choice

- **WHEN** on this expense's Edit Expense, the title is changed to "Spin class" and Save is tapped
- **THEN** the category the expense stores is still Gym's ID, name and color

#### Scenario: archived while the form is open

- **WHEN** on the Edit Expense of an expense of Gym, Gym is removed on Manage Categories, opened by the URL `/manage-categories`, with Archive chosen, Manage Categories is closed, then the title is changed to "Spin class" and Save is tapped
- **THEN** back on the form, the category button is still "Category, Gym"; the category the expense stores is still Gym's ID

#### Scenario: moving the expenses away, then archiving

- **WHEN** instead, Move Expenses… is chosen for Gym there and Shopping is tapped, Manage Categories is closed, then the title is changed to "Spin class" and Save is tapped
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

- **WHEN** the amount is "12,5"
- **THEN** it is saved as 1250

#### Scenario: a full-width decimal point and comma

- **WHEN** the amount is "１２．３４" or "１２，５"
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

- **WHEN** the amount is "8.75" and the title is "   "
- **THEN** Add is disabled; once the title is changed to "Coffee", Add can be tapped

#### Scenario: invalid amounts

- **WHEN** the title is "Coffee" and the amount is "10.999", "12abc", "-1" or "10000000000.00"
- **THEN** Add is disabled; when the amount is "9999999999.99", Add can be tapped

#### Scenario: Edit Expense just opened

- **WHEN** the Edit Expense of "Coffee run" is opened
- **THEN** Save is disabled

#### Scenario: changed and changed back

- **WHEN** the title is changed to "Lunch"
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

- **WHEN** the note is "   "
- **THEN** the saved expense has no note

#### Scenario: tapping two times in a row

- **WHEN** Add is tapped two times in a row, the second time before saving finishes
- **THEN** only one more expense is saved

#### Scenario: turned on, then off

- **WHEN** "Split with others" is turned on and Brisbane selected, then it is turned off, and "8.75" and "Coffee run" are typed and Add is tapped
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

- **WHEN** on Edit Expense, the title is changed to "Lunch" and back to "Coffee run", then Cancel is tapped
- **THEN** the form closes, with no alert

#### Scenario: swiping down

- **WHEN** the form is swiped down on iOS with no changes
- **THEN** the form closes, with no alert

#### Scenario: Android's back button

- **WHEN** the back button is pressed on Android with no changes
- **THEN** the form closes, and Expenses shows again

### Requirement: LEDGER-24.1 Confirms before discarding when there are changes

IF the form has changes and the user taps Cancel, swipes the form down to close it, or presses Android's back button, THEN the mobile app SHALL not close the form yet, and show an alert titled "Discard Changes?" with the message "Your changes will not be saved.", whose options are "Keep Editing" and the destructive "Discard": tapping Keep Editing stays on the form and keeps what was typed, and tapping Discard closes the form without saving.

#### Scenario: keep editing

- **WHEN** the title "Coffee" is typed on New Expense, then Cancel is tapped, then Keep Editing
- **THEN** the form is still open, and the title is "Coffee"

#### Scenario: discarding

- **WHEN** the title "Coffee" is typed, then Cancel is tapped, then Discard
- **THEN** the form closes, and no expense is saved

#### Scenario: only the category changed

- **WHEN** on New Expense only the category is changed to Shopping, then Cancel is tapped
- **THEN** this alert shows

#### Scenario: discarding the changes to an expense

- **WHEN** on Edit Expense the title is changed to "Lunch", then Cancel is tapped, then Discard
- **THEN** the expense's title is still "Coffee run"

#### Scenario: swiping down

- **WHEN** the form is swiped down on iOS with changes
- **THEN** the form does not close, and this alert shows

#### Scenario: Android's back button

- **WHEN** the back button is pressed on Android with changes
- **THEN** the form does not close, and this alert shows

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

IF an expense cannot be saved to the local data, THEN the mobile app SHALL show an alert titled "Unable to Save Expense" with the message "Your expense could not be saved. Please try again.", keep the form open with what was typed, and leave the stored expenses as they were before Add or Save was tapped; tapping Add or Save again after recovery saves only one.

#### Scenario: adding fails

- **WHEN** while the database cannot be written, "Coffee run" and "8.75" are typed and Add is tapped
- **THEN** this alert shows, the form is still open, the title is "Coffee run", and Add can be tapped; after Cancel and then Discard are tapped, no expense is saved

#### Scenario: trying again

- **WHEN** after adding fails, the database recovers and Add is tapped again
- **THEN** the form closes, and only one expense is saved

#### Scenario: editing fails

- **WHEN** while the database cannot be written, the amount of "Coffee run" is changed to "12.50" and Save is tapped
- **THEN** this alert shows; after Cancel and then Discard are tapped, the expense is still 875 USD

#### Scenario: failing partway through writing

- **WHEN** of the writes that save an expense, the earlier ones succeed and a later one fails, whichever write it fails at
- **THEN** the stored expenses are the same as before Add or Save was tapped, with no half-saved expense; after recovery, tapping again saves one whole expense

#### Scenario: another phone deletes this expense permanently while the form is open

- **WHEN** the Edit Expense of shared ledger Brisbane's Dinner is opened and the title changed to "Supper"; the event of another phone deleting Dinner permanently is applied; Save is tapped. The same holds when Dinner's shares include the former member Blake, with the amount and split disabled from when the form opened (LEDGER-60.6)
- **THEN** this alert shows, the form is still open, and the title is "Supper"; neither Dinner nor Supper is saved, and no event is written

### Requirement: LEDGER-27.2 The expenses the local data keeps

The mobile app SHALL keep in the local data each expense's ID, title, amount, currency, date, category (the category's ID, and the category's name and color at the last save; a shared ledger expense stores the merged category, whose name and color change only when the expense changes category, and stay the same when it is saved again after the category's name or color changes, see SYNC-23.5 and SYNC-29.3), its note if it has one, the space it belongs to (the personal space or a group), and its payments and shares, all still there after the app relaunches.

#### Scenario: relaunching

- **WHEN** two expenses are added, one of them is edited, and the app is relaunched
- **THEN** the two expenses are both the same as before the relaunch

#### Scenario: the category renamed

- **WHEN** after an expense of Shopping is saved, Shopping is renamed "Groceries" and changed to `#43A047` on Manage Categories
- **THEN** the category the expense stores is still Shopping's ID, with the name and color still "Shopping" and `#FBC02D`

#### Scenario: saving again

- **WHEN** after the category is renamed, this expense's title is edited and Save is tapped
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

- **WHEN** D's title is edited
- **THEN** the order is still E, D

#### Scenario: changing the date

- **WHEN** D's date is changed to `2025-01-02`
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

- **WHEN** the language and region of an iPhone and of an Android phone are each set to Traditional Chinese (Australia), and New Expense is opened
- **THEN** the date fields on the two phones both use English (Australia), each showing today in its platform's medium date format, for example "30 Oct 2026"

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

- **WHEN** `2024-12-25` is chosen in the date field
- **THEN** the date field shows "Dec 25, 2024"

### Requirement: LEDGER-31.5 The expense list lists, in its sort order, the personal expenses in the period that pass the filter

The mobile app SHALL list on the expense list, from top to bottom in the expense list's sort order (LEDGER-121.1), the card of each personal expense that is not in the trash, whose date is in the expense list's period (LEDGER-107.2), and that passes the expense list's filter (LEDGER-129.1), in LEDGER-28.1's order while no sort order has been chosen yet; while searching, it lists the personal expenses that match the search and pass the filter, whatever their dates (LEDGER-125.2); when the expense list shows again after an expense is added, edited, moved to the trash or restored, or after the app relaunches, the cards match the stored expenses. The card of an expense whose date is not in the period after an edit leaves the expense list, and the period does not change; the card of an expense that does not pass the filter after an edit also leaves the expense list, and the filter does not change, even when an option selected in the filter is then used by no expense (LEDGER-141.2).

#### Scenario: different dates

- **WHEN** today is `2026-10-30`, and "A" dated `2026-10-01`, "B" dated `2026-10-03` and "C" dated `2026-10-02` are added in that order
- **THEN** the cards, from top to bottom, are B, C, A

#### Scenario: the same day

- **WHEN** "E", "F" and "D", all dated `2026-10-01`, are added in that order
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

- **WHEN** there is also "Hat" of Shopping, and while the filter is Shopping under Category, Shoes' category is changed to Food & Dining on Edit Expense and Save is tapped
- **THEN** after the form closes, the expense list has only Hat's card, and the capsule row's Category is still "Shopping"; after the filter is cleared, there is a card for Shoes

#### Scenario: no expense uses the selected category after an edit

- **WHEN** "Shoes" is the only expense of Shopping, there is also "Coffee run" of Food & Dining, and while the filter is Shopping under Category, Shoes' category is changed to Food & Dining on Edit Expense and Save is tapped
- **THEN** after the form closes, the capsule row's Category is still "Shopping", there are no cards, and "No Matching Expenses" shows; after the filter is cleared, the cards of Coffee run and Shoes are there

#### Scenario: after adding

- **WHEN** with "Coffee run" there, "Lunch" dated today is added on New Expense
- **THEN** after the form closes, the cards, from top to bottom, are Lunch, Coffee run

#### Scenario: after editing

- **WHEN** on Edit Expense, the title of "Coffee run" is changed to "Lunch" and the amount to "12.50", and Save is tapped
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
- **THEN** the expense list shows this sentence, with no cards

#### Scenario: adding the first expense

- **WHEN** "Coffee run" is added
- **THEN** this sentence goes away, and there is only Coffee run's card

#### Scenario: only group expenses that do not involve you

- **WHEN** there is only one expense of Brisbane, paid by Casey and shared only by Blake
- **THEN** the expense list shows this sentence, with no cards

#### Scenario: a group expense you share

- **WHEN** there is only one expense of Brisbane, paid by Casey and shared by Casey and Taylor
- **THEN** there is no such sentence, only its card

#### Scenario: only expenses of other periods

- **WHEN** today is `2026-10-30`, there are only expenses dated `2026-09-30`, and the period is October 2026
- **THEN** there is no such sentence; the message shown is LEDGER-116.3's

### Requirement: LEDGER-33.5 A card's content

The mobile app SHALL make each card a button, with the category's emoji at the far left (CATEGORIES-63.3); to the right of the emoji, the upper line is the expense's title with the card amount on its right, and the lower line is a round dot in the category's current color followed by the category's current name, which is "<category's current name> (Archived)" when the category is archived; it does not show the date (LEDGER-102.1), the payer or the note; the emoji has no background color; on iOS its text size is 24 pt times the multiple of the phone's text size, at most 48 pt; on Android it is 24 sp text, which the system enlarges with the phone's font size like the other text on the card, at most 48 dp, and from Android 14 the system enlarges large text by less than small text, so it is not 24 times the multiple; the dot is a circle 12 pt in diameter, not changing with the text size, filled with the category's current color, the same whether the category is archived or not, and the card has no other category color; the screen reader reads the card as one button, reading in order the title, the card amount, the name of the category on the card and the date, not the emoji or the dot. A personal expense's card amount is its full amount.

#### Scenario: one expense

- **WHEN** after the name "Tom" is saved, "Coffee run" is added: 875 USD, Food & Dining, `2026-10-30`, the note "Morning treat"
- **THEN** the card shows, in order, "Coffee run", "$8.75" and "Food & Dining"; the card has no "Oct 30, 2026", "Morning treat", "Tom" or wording about payment

#### Scenario: screen reader

- **WHEN** the screen reader reads this card
- **THEN** it reads one button, with, in order, "Coffee run", "$8.75", "Food & Dining" and "Oct 30, 2026"

#### Scenario: the category renamed

- **WHEN** after an expense of Shopping is added, Shopping is renamed "Groceries" on Manage Categories
- **THEN** the category on the card is "Groceries"

#### Scenario: the emoji and the dot

- **WHEN** "Coffee run" of Food & Dining is added
- **THEN** on the card, before "Coffee run" is 🍽️ with no background color, and before "Food & Dining" a `#D81B60` dot, and the card has no other `#D81B60`; the screen reader reads only "Coffee run", "$8.75", "Food & Dining" and "Oct 30, 2026", not the emoji or the dot

#### Scenario: dark appearance

- **WHEN** the app changes from light to dark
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

- **WHEN** with "Coffee run" of Shopping and "Lunch" of Food & Dining there, Shopping is archived
- **THEN** Coffee run's card shows, in order, "Coffee run", "$8.75" and "Shopping (Archived)", the screen reader reads these three and "Oct 30, 2026" in order, and the dot is still `#FBC02D`, not faded; the category on Lunch's card is still "Food & Dining"

#### Scenario: renamed and recolored, then archived

- **WHEN** after Shopping is renamed "Groceries" and changed to `#43A047`, Groceries is archived
- **THEN** the category on the card is "Groceries (Archived)", the dot is `#43A047`, and the emoji is 🛒

#### Scenario: restoring

- **WHEN** after Shopping is archived, "Restore Shopping" is tapped on Manage Categories
- **THEN** the category on the card is "Shopping", without "(Archived)"

### Requirement: LEDGER-248.1 (manual) On a real Android phone, a card's emoji grows with the font size

WHERE Android, the mobile app SHALL, on a real phone, have the system enlarge a card's emoji (LEDGER-33.5) with the phone's font size like the other text on the card: on Android 14 or later, the emoji grows when the font size is turned up, but, like other large text, by less than the font size's multiple; the emoji is fully visible, not clipped, and does not cover the title, amount or category.

#### Scenario: the largest font size

- **WHEN** on a phone with Android 14 or later, with "Coffee run" of Food & Dining there, the font size in Settings is turned up from the default to the largest (200%)
- **THEN** the 🍽️ on the card grows, but stays smaller than two times its size at the default; the 🍽️ is fully visible and does not cover "Coffee run", "$8.75" or "Food & Dining"

#### Scenario: the default font size

- **WHEN** the font size is turned back to the default
- **THEN** the 🍽️ looks as large as on an iPhone at the default text size

### Requirement: LEDGER-34.2 A card's title takes only one line

The mobile app SHALL show the title on a card in only one line, fading out at its end when it does not fit (SHELL-68.1); the screen reader still reads the full title.

#### Scenario: a very long title

- **WHEN** an expense whose title is 200 "a" letters is added
- **THEN** the title on the card takes only one line, the part that does not fit is not shown, and there is no "…"; the screen reader reads the full 200 "a" letters

### Requirement: LEDGER-35.6 The total above the expense list adds up the card amounts in the period by currency, and a tap opens Insights on the same period

The mobile app SHALL show the total above the list on the expense list below the period row and above the cards, but not while searching (LEDGER-126.2): one line 「<the sums of the card amounts in each currency the cards on the expense list use, sorted by currency code, separated by ", ">」, its end fading out when it does not fit (SHELL-68.1), and "—" when there are no cards; when there is a filter (LEDGER-129.1), the cards are only those that pass the filter, and the total adds up only them; when the period is the whole period and there is no filter, nothing is added up, and the line is the count of cards, "<count> items", "1 item" when there is only one, and "0 items" when there are no cards, not "—"; the count is shown in the phone region's number format, that is, the format the same language and region that the currency format uses (LEDGER-40.2) use to show integers: 2,000 cards are "2,000 items" in the United States and "2.000 items" in Germany. This line is a button with a "›" on the right; the screen reader reads 「View expense insights. Spent in <period name> <each sum in the same order, separated by ", ">.」, "View expense insights. Nothing spent in <period name>." when there are no cards, and "View expense insights. <this line's count>." when the line is the count, never reading the "›", then reads the accessibility hint "Opens Insights"; a tap pushes, on the Expenses tab, the personal Insights opened on the same period (INSIGHTS-13.1, INSIGHTS-45.1): with `/insights?period=<that month's YYYY-MM>` when the period is a month, `/insights?period=<that year's YYYY>` when it is a year, `/insights?from=<period's first day>&to=<period's last day>` when it is the last three months or a custom range, and the same as this month when it is the whole period; tapped two times in a row, it still pushes only one; Insights does not follow the filter, and with a filter it still shows the whole period.

#### Scenario: one currency

- **WHEN** today is `2026-10-30`, and there are two expenses dated today, of 875 USD and 1250 USD
- **THEN** the period row is "October 2026", and below it, above the cards, there is only "$21.25"; the screen reader reads it as the button "View expense insights. Spent in October 2026 $21.25.", with the hint "Opens Insights"

#### Scenario: several currencies

- **WHEN** 30 AUD, 875 USD and 1200 JPY, all dated today, are added in that order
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

- **WHEN** the total is tapped after the period is changed to this year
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

- **WHEN** the amount of the expense of 875 USD is changed to "12.50"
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

- **WHEN** next, the period is changed to the whole period
- **THEN** the line is "$12.50", not a count, and the screen reader reads "View expense insights. Spent in All Time $12.50."; after the filter is cleared, it is "2 items"

#### Scenario: no cards after filtering

- **WHEN** the period is the whole period, and the Min of Amount is "100"
- **THEN** the line is "—", and the screen reader reads "View expense insights. Nothing spent in All Time."

#### Scenario: a tap with a filter

- **WHEN** today is `2026-10-30`, and "$12.50" is tapped while the period is October 2026 and the filter is Shopping under Category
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

The mobile app SHALL show on the details screen, from top to bottom, the expense's title, the amount with the date in gray on the right of the same row, and the category's tag, then, when there is a note, the "NOTE" section and the note, without the words "DETAILS", "Category" and "Date"; the category's tag is a rounded capsule whose background is the category's current color, lightened, holding a dot of the same color and the category's current name, which is "<category's current name> (Archived)" when the category is archived, with the dot the same as when the category is not archived; the screen reader reads the tag as "Category, <name>", not reading the dot; the title and note are shown in full, not cut off.

#### Scenario: with a note

- **WHEN** the details screen of "Coffee run" is opened: 875 USD, Shopping, `2024-12-25`, the note "Morning treat"
- **THEN** it shows, in order, "Coffee run", "$8.75", "Dec 25, 2024", "Shopping", "NOTE" and "Morning treat", with no "DETAILS", "Category" or "Date"

#### Scenario: no note

- **WHEN** the details screen of an expense with no note is opened
- **THEN** there is no "NOTE" section

#### Scenario: the category renamed

- **WHEN** after Shopping is renamed "Groceries", this expense's details screen is opened
- **THEN** the category is "Groceries"

#### Scenario: the dot

- **WHEN** the details screen of an expense of Shopping is opened
- **THEN** before "Shopping" is a `#FBC02D` dot; the screen reader reads the tag as "Category, Shopping", not reading this dot

#### Scenario: the category's color changed

- **WHEN** after Shopping is changed to `#43A047`, this expense's details screen is opened
- **THEN** the dot is `#43A047`

#### Scenario: the category archived

- **WHEN** after Shopping is archived, the details screen of an expense of Shopping is opened
- **THEN** it shows, in order, "Dec 25, 2024" and "Shopping (Archived)", and the dot is still `#FBC02D`, not faded

#### Scenario: renamed and recolored, then archived

- **WHEN** after Shopping is renamed "Groceries" and changed to `#43A047`, Groceries is archived, then this expense's details screen is opened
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

- **WHEN** on Edit Expense, the title is changed to "Lunch" and the amount to "12.50", and Save is tapped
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

- **WHEN** there is an expense of 999,999,999,999 USD
- **THEN** the amount on the card and on the details screen is "$9,999,999,999.99"

#### Scenario: a time zone west of UTC

- **WHEN** the phone's time zone is `America/Los_Angeles`, and an expense dated `2026-10-25` is added
- **THEN** the date above the cards and on the details screen is "Oct 25, 2026", not the day before, "Oct 24, 2026"

### Requirement: LEDGER-41.3 (manual) Amount and date formats on a phone

WHERE an iPhone or an Android phone, the mobile app SHALL show amounts and dates on the cards, in the date above the cards, in the total above the list and on the details screen in English with the phone's region (LEDGER-40.2), and in a time zone east of UTC the date is not a day earlier either; the formats are up to each platform, and iPhone and Android may differ.

#### Scenario: English (United States)

- **WHEN** the phone's language and region are set to English (United States), and an expense of 8.75 USD is added
- **THEN** the amount on the card and on the details screen is "$8.75", and the date is today, for example "Oct 30, 2026"; the total above the list is "$8.75"

#### Scenario: Traditional Chinese (Taiwan)

- **WHEN** the phone's language and region are set to Traditional Chinese (Taiwan), and an expense of 8.75 TWD is added
- **THEN** the amount uses English (Taiwan)'s currency format on the platform, for example "$8.75" on iPhone and "NT$8.75" on Android; the date uses English (Taiwan)'s medium date format on the platform, for example "Oct 30, 2026"

#### Scenario: the platform has no English format for this region

- **WHEN** with an expense of 8.00 USD, the language and region of an iPhone and an Android phone are set to Vietnamese (Vietnam) or Arabic (Egypt), and the app is opened
- **THEN** the amounts and dates on the cards, in the date above the cards, on the details screen and in the date field are all in English with Western digits, for example "$8.00" and "Nov 7, 2026", not "8,00 US$" or "٠٧‏/١١‏/٢٠٢٦"

#### Scenario: the region's default calendar is not the Gregorian calendar

- **WHEN** an iPhone's region is set to Thailand, with the region's default calendar, the Buddhist calendar, and today is `2026-11-07`; an Android phone is set to the same region
- **THEN** on the iPhone, the date field and the date above the cards are "7 Nov BE 2569", the same as elsewhere on this phone; Android has no English format for this region, so it is "Nov 7, 2026"; the stored dates are all `2026-11-07`

#### Scenario: only the language changed

- **WHEN** with a USD expense, the phone's language is changed from English to Traditional Chinese, the region still Australia, and the app is opened
- **THEN** the amounts and dates are the same as before

#### Scenario: the region changed

- **WHEN** with a USD expense, the phone's region is changed from the United States to Australia, and the app is opened
- **THEN** USD amounts change to English (Australia)'s format, for example "USD 8.75", and dates change to a format like "30 Oct 2026"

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

- **WHEN** the app is opened with Coffee run there, and the expense list has not finished reading the stored expenses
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

- **WHEN** after Brisbane and the payer Taylor are selected, "Group, Brisbane" is tapped, and the list is closed without selecting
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

- **WHEN** Blake is removed in Split Between; then Casey is removed; then Taylor is removed
- **THEN** it is, in order, "Split between, 2 people", "Split between, 1 person" and "Split between, Choose people"

#### Scenario: every member selected again

- **WHEN** after Taylor and Casey are removed, Casey and Taylor are selected again, in that order
- **THEN** it is "Split between, Everyone", even though the order is different

#### Scenario: a group whose only member is you

- **WHEN** Tokyo has only Taylor, and Tokyo is selected
- **THEN** it is "Split between, Everyone"

#### Scenario: two payers

- **WHEN** while the payer is Taylor, Casey is also selected in Who Paid?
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

- **WHEN** the Edit Expense of Dinner, split between Blake, Taylor and Casey in that order, is opened; then Dana is added to Brisbane, and it is opened again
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

- **WHEN** "Casey" is tapped, and then the list is closed
- **THEN** after the tap the list is still open, Taylor (You) and Casey are marked as selected and Blake is not; back on the form it is "Paid by, Taylor (You) and Casey"

#### Scenario: tapping again removes

- **WHEN** Who Paid? is opened again, "Taylor (You)" is tapped, and then the list is closed
- **THEN** Taylor (You) is no longer marked as selected; it is "Paid by, Casey"

#### Scenario: removing the last one

- **WHEN** while Casey is the only payer, "Casey" is tapped in Who Paid?, and then the list is closed
- **THEN** no member is marked as selected; it is "Paid by, not selected"

#### Scenario: removing and selecting again

- **WHEN** the payers are Taylor and Casey, in that order, Taylor is removed, and then Taylor is selected again
- **THEN** the order of the payers is Casey, Taylor, and it is "Paid by, Casey and Taylor (You)"

#### Scenario: former members are not listed

- **WHEN** after Casey is removed from Brisbane, Brisbane is selected on New Expense and "Paid by, Taylor (You)" is tapped
- **THEN** there are, in order, "Taylor (You)" and "Blake"

### Requirement: LEDGER-49.2 Choosing the people sharing

WHEN the user taps "Split between", the mobile app SHALL open the Split Between list, listing each member of the selected group in the order of GROUPS-24.5, with the names as in LEDGER-48.3 and the people sharing marked as selected; tapping a member who is not yet a person sharing adds them at the end of the order of the people sharing, and tapping a person sharing removes them, and in neither of the two cases does the list close; closing the list goes back to the form.

#### Scenario: removing one

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and on New Expense, after Brisbane is selected, Split Between is opened, "Blake" is tapped, and then the list is closed
- **THEN** when it opens, all three are marked as selected; after the tap the list is still open, Taylor (You) and Casey are marked as selected and Blake is not; back on the form it is "Split between, 2 people", and the order of the people sharing is Taylor, Casey

#### Scenario: removing all and selecting two

- **WHEN** in Split Between, all three are removed, then "Casey" and "Taylor (You)" are tapped in that order, and then the list is closed
- **THEN** Casey and Taylor (You) are marked as selected and Blake is not; it is "Split between, 2 people", and the order of the people sharing is Casey, Taylor

#### Scenario: removing and selecting again

- **WHEN** the order of the people sharing is Taylor, Casey, Blake, Casey is removed, and then Casey is selected again
- **THEN** the order of the people sharing is Taylor, Blake, Casey, and it is "Split between, Everyone"

#### Scenario: former members are not listed

- **WHEN** after Casey is removed from Brisbane, Brisbane is selected on New Expense and "Split between, Everyone" is tapped
- **THEN** there are, in order, "Taylor (You)" and "Blake", each marked as selected

### Requirement: LEDGER-249.1 One amount field for each payer when there are two or more payers

WHILE the form has two or more payers, the mobile app SHALL put between "Paid by" and "Split between", in the order of the payers, one text field for each of them that uses a keyboard of digits and a decimal point, with the accessibility label "<name> paid", the name written as in LEDGER-48.3 and a former member's being the name stored for them; when a member has just become a payer, their field is empty; the field has an amount filled in only when its text, after LEDGER-19.1's conversion, is a valid amount in the form's currency, within the limit of LEDGER-4.1 as well, or is written in a way that meets each rule of LEDGER-3.1 with only its value being 0, such as "0", "0.0" and "0.00" in USD; "00", "-0", ".0", "0.000" in USD and "0.00" in JPY do not count; when the field is empty, the form's amount is a valid amount, and no payer's field has text that is not an amount filled in, its placeholder is the amount this payer pays at that moment (LEDGER-250.1), turned into text by LEDGER-5.2, and at other times it has no placeholder. With fewer than two payers there are none of these fields: when a payer is removed, their field and its text go away together; when one payer is left, the text in their field is also discarded, and when there is another payer after that, the two fields are empty.

#### Scenario: one payer

- **WHEN** the name is "Taylor", Brisbane is selected on New Expense, and the only payer is Taylor
- **THEN** the form has no field whose accessibility label ends with " paid"

#### Scenario: two payers

- **WHEN** the amount is "100.01", and Casey is also selected in Who Paid?
- **THEN** between "Paid by, Taylor (You) and Casey" and "Split between" are, in order, "Taylor (You) paid" and "Casey paid", which are empty, with the placeholders "50.01" and "50.00"

#### Scenario: the order of the payers

- **WHEN** the payers are Casey, Blake and Taylor, in that order
- **THEN** the fields are, in order, "Casey paid", "Blake paid" and "Taylor (You) paid"

#### Scenario: no amount filled in yet

- **WHEN** the amount is empty, and the payers are Taylor and Casey
- **THEN** neither of the two fields has a placeholder

#### Scenario: removing and selecting again

- **WHEN** the payers are Taylor, Casey and Blake, "60" is filled in "Casey paid", and in Who Paid? Casey is removed and then selected again
- **THEN** the fields are, in order, "Taylor (You) paid", "Blake paid" and "Casey paid", and "Casey paid" is empty

#### Scenario: one left

- **WHEN** the payers are Taylor and Casey, "60" is filled in "Taylor (You) paid", Casey is removed in Who Paid?, and then Casey is selected again
- **THEN** when Casey is removed, the form has no field whose accessibility label ends with " paid"; after Casey is selected again, "Taylor (You) paid" and "Casey paid" are empty

#### Scenario: full-width digits and a comma

- **WHEN** the amount is "100.01", the payers are Taylor and Casey, and "６０,５" is filled in "Casey paid"
- **THEN** the placeholder of "Taylor (You) paid" is "39.51"

#### Scenario: ways of writing 0

- **WHEN** the amount is "100.01", the payers are Taylor and Casey, and "0", "0.0", "0.00" or "０" is filled in "Casey paid"
- **THEN** for each of them, the placeholder of "Taylor (You) paid" is "100.01"

#### Scenario: not an amount in another field

- **WHEN** the amount is "100.01", the payers are Taylor and Casey, and "12abc" is filled in "Casey paid"
- **THEN** "Taylor (You) paid" has no placeholder; after "Casey paid" is cleared, the placeholder is "50.01" again

### Requirement: LEDGER-250.1 How much each payer pays

The mobile app SHALL calculate the amount each payer on the form pays like this: with only one payer, it is the form's amount; with two or more, a payer whose field has an amount filled in (LEDGER-249.1) pays that amount, and the payers whose fields are empty split the form's amount minus the sum of the amounts filled in evenly by LEDGER-6.1, in the order of the payers, and when the sum filled in is not less than the form's amount, they each pay 0; when the form's amount changes, the amounts filled in do not change, and the empty ones are recalculated from the new amount. When one payer's field has text that is not an amount filled in, no payer's amount can be calculated.

#### Scenario: all empty

- **WHEN** the amount is "100.01", the payers are Taylor, Casey and Blake, in that order, and the fields are all empty
- **THEN** the placeholders are, in order, "33.34", "33.34" and "33.33"

#### Scenario: one filled in

- **WHEN** "60" is filled in "Casey paid"
- **THEN** the placeholders of "Taylor (You) paid" and "Blake paid" are "20.01" and "20.00"

#### Scenario: the form's amount changed

- **WHEN** the amount is then changed to "90"
- **THEN** "Casey paid" is still "60", and the placeholders of "Taylor (You) paid" and "Blake paid" are each "15.00"

#### Scenario: filled up

- **WHEN** the amount is "100.01", and "100.01" is filled in "Casey paid"
- **THEN** the placeholders of "Taylor (You) paid" and "Blake paid" are each "0.00"

#### Scenario: more filled in than the amount

- **WHEN** the amount is "100.01", and "120" is filled in "Casey paid"
- **THEN** the placeholders of "Taylor (You) paid" and "Blake paid" are each "0.00"

#### Scenario: a currency that does not divide evenly

- **WHEN** the form's currency is JPY, the amount is "1000", the payers are Casey, Taylor and Blake, in that order, and the fields are all empty
- **THEN** the placeholders are, in order, "334", "333" and "333"

### Requirement: LEDGER-251.2 Cannot be saved when the amounts the payers paid do not add up to the form's amount

IF the form has two or more payers, the form's amount is a valid amount, each payer's field is empty or has an amount filled in (LEDGER-249.1), and the amounts they pay (LEDGER-250.1) do not add up to the form's amount, THEN the mobile app SHALL show a sentence below the last payer's amount field and above "Split between", which is "The amounts paid are <difference> short." in the secondary text color when they add up to less, and "The amounts paid are <difference> over." in the error red when they add up to more, with the difference in the form's currency and the phone region's currency format (LEDGER-40.2), and disable Add or Save (SHELL-49.1); when they add up to the form's amount, there is no such sentence. Before the user starts filling in, there is no such sentence to begin with, as in LEDGER-285.3: when each payer's field is empty, the people whose fields are empty split the form's amount evenly (LEDGER-250.1), which adds up to the form's amount. IF one payer's field has text that is not an amount filled in, THEN the mobile app SHALL disable Add or Save and not show this sentence.

#### Scenario: adding up to less

- **WHEN** the amount is "100.01", the title is "Dinner", Brisbane is selected with Blake sharing, the payers are Taylor and Casey, "40" is filled in "Taylor (You) paid", and "55" in "Casey paid"
- **THEN** below "Casey paid" is "The amounts paid are $5.01 short." in the secondary text color, and Add is disabled

#### Scenario: after making up the difference

- **WHEN** "Casey paid" is changed to "60.01"
- **THEN** there is no such sentence, and Add can be tapped

#### Scenario: adding up to more

- **WHEN** "120" is filled in "Taylor (You) paid", and "Casey paid" is empty
- **THEN** it is "The amounts paid are $19.99 over." in the error red, and Add is disabled

#### Scenario: someone's field still empty

- **WHEN** "40" is filled in "Taylor (You) paid", and "Casey paid" is empty
- **THEN** there is no such sentence, Add can be tapped, and the placeholder of "Casey paid" is "60.01"

#### Scenario: 0 filled in everywhere

- **WHEN** "0" is filled in the two fields
- **THEN** it is "The amounts paid are $100.01 short." in the secondary text color, and Add is disabled

#### Scenario: not adding up after the form's amount changes

- **WHEN** "40.01" is filled in "Taylor (You) paid" and "60" in "Casey paid", and then the amount is changed to "110"
- **THEN** the two fields are still "40.01" and "60", it is "The amounts paid are $9.99 short." in the secondary text color, and Add is disabled

#### Scenario: not an amount in a field

- **WHEN** "40" is filled in "Taylor (You) paid", and "12abc", "10.999", "-1", "00", "-0", ".0", "0.000", or "10000000000.00", one cent over the limit, is filled in "Casey paid"
- **THEN** for each of them there is no such sentence, and Add is disabled

#### Scenario: the form's amount not filled in yet

- **WHEN** "40" is filled in "Taylor (You) paid" and "55" in "Casey paid", and then the amount is cleared, or changed to "0" or "12abc"
- **THEN** for each of them there is no such sentence, and Add is disabled

#### Scenario: Edit Expense

- **WHEN** on the Edit Expense of Dinner, 10001 USD, whose payments are Taylor's 4001 and Casey's 6000, in that order, "Casey paid" is changed to "50"
- **THEN** it is "The amounts paid are $10.00 short.", and Save is disabled

#### Scenario: yen

- **WHEN** the form's currency is JPY, the amount is "1000", "400" is filled in "Taylor (You) paid", and "500" in "Casey paid"
- **THEN** it is "The amounts paid are ¥100 short."

#### Scenario: yen takes no decimal 0

- **WHEN** the form's currency is JPY, the amount is "1000", "400" is filled in "Taylor (You) paid", and "0.00" in "Casey paid"
- **THEN** there is no such sentence, and Add is disabled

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

- **WHEN** the people sharing are Taylor and Casey, the split is By percentage, "70" is filled in "Taylor (You) percentage" and "30" in "Casey percentage", Equally is selected, and then By percentage is selected again
- **THEN** when Equally is selected, these two fields are not there; when By percentage is selected again, the two fields are still "70" and "30", and the payers and the people sharing are unchanged

#### Scenario: numbers typed under By amount are still there too

- **WHEN** the amount is "100.01", the people sharing are Taylor, Casey and Blake, the split is By amount, "20" is filled in "Taylor (You) amount", the Left over split is set to By percentage, "50", "30" and "20" are filled in the three Left over percentage fields, By percentage is selected, "100" is filled in "Taylor (You) percentage", and then By amount is selected again
- **THEN** when By percentage is selected, there is no field whose accessibility label ends with " amount" and no Left over row, and the three percentage fields are empty before they are filled in; when By amount is selected again, "Taylor (You) amount" is still "20", it is "Left over $80.01, By percentage", and the three Left over percentage fields are still "50", "30" and "20"; when By percentage is selected again, "Taylor (You) percentage" is still "100"

#### Scenario: By item's items are still there too

- **WHEN** the amount is "100.01", the people sharing are Taylor, Casey and Blake, the split is By item, an item is added with the name "Wine" and the amount "30" filled in, Blake is removed in its Who Shares It?, By amount is selected, and then By item is selected again
- **THEN** when By amount is selected, there are no item fields and no "Add Item", and the three share amount fields are empty; when By item is selected again, "Item 1 name" is still "Wine", "Item 1 amount" is still "30", and it is still "For, Taylor (You) and Casey"

#### Scenario: By amount and By item share the Left over settings

- **WHEN** on the same form, while the split is By item, the Left over split is set to In proportion, and then By amount is selected
- **THEN** under By item it is "Left over $70.01, In proportion", and under By amount "Left over $100.01, In proportion"

#### Scenario: the people sharing the Left over and the percentages are shared too

- **WHEN** the amount is "100.01", the people sharing are Taylor, Casey and Blake, the split is By item, an item with the amount "30" is added, Taylor is removed in Shared Between, and By amount is selected; then the Left over split is set to By percentage, "50", "30" and "20" are filled in the three Left over percentage fields, and By item is selected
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

- **WHEN** the payer is Taylor, and Taylor is removed in Split Between
- **THEN** the fields are only "Casey percentage" and "Blake percentage"

#### Scenario: removing and selecting again

- **WHEN** "50", "30" and "20" are filled in the three fields, in that order, and in Split Between Taylor is removed and then selected again
- **THEN** the fields are, in order, "Casey percentage", "Blake percentage" and "Taylor (You) percentage", which are "30", "20" and empty

#### Scenario: removing and selecting again under Equally

- **WHEN** "50", "30" and "20" are filled in the three fields, in that order, the split is set to Equally, in Split Between Casey is removed and then selected again, and then the split is set to By percentage
- **THEN** the fields are, in order, "Taylor (You) percentage", "Blake percentage" and "Casey percentage", which are "50", "20" and empty

#### Scenario: full-width digits

- **WHEN** the people sharing are Taylor and Casey, "７０" is filled in "Taylor (You) percentage" and "30" in "Casey percentage"
- **THEN** the percentages are 70 and 30, and there is no sentence of LEDGER-285.3

#### Scenario: ways of writing 0

- **WHEN** the people sharing are Taylor and Casey, "100" is filled in "Taylor (You) percentage", and "0" is filled in "Casey percentage" or it is left empty
- **THEN** in the two cases the percentages are 100 and 0, and there is no sentence of LEDGER-285.3

### Requirement: LEDGER-284.5 Each person sharing's share

The mobile app SHALL calculate each person sharing's share on the form like this: when the split is Equally, the form's amount is split evenly by LEDGER-6.1, in the order of the people sharing; when the split is By percentage, the form's amount is split by each one's percentage (LEDGER-283.2) by LEDGER-280.1, in the order of the people sharing; when the split is By amount, it is their share amount (LEDGER-291.1) plus what they get of the Left over. The Left over is the form's amount minus the sum of the assigned amounts, the assigned amounts being each person's share amount under By amount and each item's amount under By item (LEDGER-300.1). When By amount's Left over is greater than 0, it is split by the Left over split (LEDGER-293.2): Shared equally splits it evenly by LEDGER-6.1, in the order of the people sharing, among the people sharing the Left over (LEDGER-294.1), and those not sharing it get 0; By percentage splits it by each one's Left over percentage (LEDGER-295.1) by LEDGER-280.1, in the order of the people sharing; In proportion splits it by LEDGER-289.1, in the order of the people sharing, with each one's share amount as their weight, and when everyone's weight is 0, it splits it evenly by LEDGER-6.1, in the order of the people sharing, among every person sharing; when it is 0, what each one gets of the Left over is 0. When the split is By item, the odd units are worked out only once for the items and the Left over together: the form's amount is split among the people sharing in these parts by LEDGER-306.1, in the order of the people sharing. Each item is one part, whose amount is the item's amount, with a weight of 1 for each person it is for (LEDGER-301.1); those it is not for get 0 from it, and from an item whose amount is 0, everyone gets 0. When the Left over is greater than 0, if the Left over split is Shared equally, there is one more part, whose amount is the Left over, with a weight of 1 for each person sharing the Left over; if it is By percentage, there is one more part, whose amount is the Left over, with each one's Left over percentage as the weight; if it is In proportion, there is no such part, and the whole amount is split in the proportions of the exact shares each one gets from the items (the case in LEDGER-306.1 where the parts' amounts add up to less than the amount to split), so the Left over is split in these proportions too; when the items' amounts are all 0 and the Left over split is In proportion, the amount is split evenly by LEDGER-6.1, in the order of the people sharing, among every person sharing. When every item is for everyone and the Left over is also split evenly among everyone, By item's shares are the same as Equally's. The shares add up to the form's amount. When the form's amount changes, the text in the percentage fields, the share amount fields, the items and the Left over percentage fields does not change, and the shares are recalculated from the new amount. When the form has no split (LEDGER-55.5), each one's share is this expense's stored share when the form was opened. When the shares worked out as above from the split and numbers Edit Expense brings in (LEDGER-55.5) differ from the shares this expense stores, that is, when the split a shared ledger received cannot give the shares received with it (sync's SYNC-391.2), then for as long as the value of the form's amount, the people sharing and their order, the split, and the numbers saving would store along with the split (LEDGER-287.4) are all the same as those brought in when the form was opened, each one's share is this expense's stored share when the form was opened, and it is what RESULT (LEDGER-286.3) shows and what saving stores (LEDGER-56.8); when one of them differs, the shares are calculated from the form as above, and when they are all changed back to the values brought in, they are the stored shares again. The numbers stored along with the split are the ones LEDGER-59.5 compares, except that the items' names are not looked at: when the split is By percentage, each one's percentage; when the split is By amount, each one's share amount, and under By item, the number of items saving would store and each one's amount and whom it is for; under these two splits, also the Left over settings saving would store, that is, the Left over split, and who shares the Left over when it is Shared equally, or each one's Left over percentage when it is By percentage. Nothing that saving does not store counts: the text and items kept in the fields of the splits not selected, items added with no name and an amount of 0, the Left over settings kept while the Left over row is not shown, and the people and percentages kept for the Left over splits not selected. So when such an expense is opened and only the title, the payers or the items' names are changed before saving, its shares do not change: the shares received are recalculated only when the user changes the amount, the people sharing or the split's numbers (ADR-0058). There is only one exception for changing a name: clearing the name of an item whose amount is 0, or naming an item that has no name and an amount of 0, makes saving store one fewer item, or one extra item, so the number of items stored differs from the number brought in, and the shares are calculated from the form as above. The shares cannot be calculated when the form's amount is not a valid amount, when there are no people sharing, or when the split is By percentage and the percentages do not add up to 100 or a percentage field has text that is not a percentage filled in; nor can they when the split is By amount and a share amount field has text that is not an amount filled in or the share amounts add up to more than the form's amount (LEDGER-292.1), when the split is By item and an item's amount field has text that is not an amount filled in or the items' amounts add up to more than the form's amount (LEDGER-302.1), or when, under these two splits, the Left over is greater than 0, its split is By percentage, and the Left over percentages do not add up to 100 or a Left over percentage field has text that is not a percentage filled in (LEDGER-296.2).

#### Scenario: the split received cannot give the shares received

- **WHEN** Brisbane is a shared ledger, Lunch is 30.00 USD, paid by Casey, with the stored shares Taylor 1000 and Casey 2000, in that order, and its money unit carries the split By percentage, Taylor 50, Casey 50; Lunch's Edit Expense is opened
- **THEN** it is "Split, By percentage", the fields are "50" and "50", and the shares in RESULT are, in order, "$10.00" and "$20.00"; when only the title is changed to "Brunch" and Save is tapped, the stored shares are still 1000 and 2000, in order, and the event written carries only the title

#### Scenario: settings kept while the Left over row is not shown

- **WHEN** for the same Lunch, its money unit carries By amount, Taylor 20.00, Casey 10.00, Left over Shared equally, and the stored shares are Taylor 1000 and Casey 2000, in that order; on its Edit Expense, the amount is changed to "40", the Left over split is set to In proportion, and then the amount is changed back to "30.00"
- **THEN** there is no Left over row, and the shares in RESULT are, in order, "$10.00" and "$20.00"; when only the title is changed to "Brunch" and Save is tapped, the stored shares are still 1000 and 2000, in order

#### Scenario: recalculated only when the percentages change

- **WHEN** on the same Lunch's Edit Expense, the percentages are changed to "60" and "40"; then changed back to "50" and "50"
- **THEN** the shares are first, in order, "$18.00" and "$12.00"; after the change back, they are "$10.00" and "$20.00" again

#### Scenario: changing the amount calculates from the form

- **WHEN** on the same Lunch's Edit Expense, only the amount is changed to "40", and Save is tapped
- **THEN** the shares in RESULT are, in order, "$20.00" and "$20.00", and the shares stored are 2000 and 2000, in order

#### Scenario: changes saving does not store do not recalculate

- **WHEN** on the same Lunch's Edit Expense, the split is set to By amount, "10" is filled in Taylor's field, and By percentage is selected again; then the split is set to By item, "Add Item" is tapped, and By percentage is selected again
- **THEN** after each step the shares are, in order, "$10.00" and "$20.00"; when only the title is changed to "Brunch" and Save is tapped, the stored shares are still 1000 and 2000, in order

#### Scenario: an empty item added

- **WHEN** Lunch's money unit carries By item, with only one item, "Pizza", 30.00, for everyone, and the stored shares are Taylor 1000 and Casey 2000, in that order; Lunch's Edit Expense is opened, "Add Item" is tapped, and the new item is left empty
- **THEN** the shares in RESULT are, in order, "$10.00" and "$20.00", and Save is disabled; after "Wine" is filled in the new item's name field, saving would store this item, and the shares are, in order, "$15.00" and "$15.00"

#### Scenario: a Left over split changed and changed back

- **WHEN** Lunch's money unit carries By amount, 10.00 for Taylor, the rest split evenly among everyone, and the stored shares are Taylor 1000 and Casey 2000, in that order; Lunch's Edit Expense is opened, the Left over split is set to By percentage with "50" and "50" filled in, and then Shared equally is selected again
- **THEN** once By percentage is selected and filled in, the shares are, in order, "$20.00" and "$10.00"; after Shared equally is selected again, they are "$10.00" and "$20.00" again

#### Scenario: Equally

- **WHEN** the name is "Taylor", the amount is "100.01", Brisbane is selected, the order of the people sharing is Taylor, Casey, Blake, and the split is Equally
- **THEN** the shares of the three in RESULT (LEDGER-286.3) are, in order, "$33.34", "$33.34" and "$33.33"

#### Scenario: By percentage

- **WHEN** the amount is "100.01", the people sharing are Taylor and Casey, in that order, the split is By percentage, and "70" and "30" are filled in
- **THEN** the shares are, in order, "$70.01" and "$30.00"

#### Scenario: the extra goes to the largest remainder

- **WHEN** the amount is "1.11", the people sharing are Taylor and Casey, in that order, and "55" and "45" are filled in
- **THEN** the shares are, in order, "$0.61" and "$0.50": the one extra cent goes to Casey, who is neither the first nor the one with the largest percentage

#### Scenario: the form's amount changed

- **WHEN** after "70" and "30" are filled in, the amount is changed to "90"
- **THEN** the two fields are still "70" and "30", and the shares are, in order, "$63.00" and "$27.00"

#### Scenario: an empty field is 0

- **WHEN** the amount is "100.01", "100" is filled in "Taylor (You) percentage", and "Casey percentage" is empty
- **THEN** the shares are, in order, "$100.01" and "$0.00"

#### Scenario: yen

- **WHEN** the form's currency is JPY, the amount is "1000", the order of the people sharing is Taylor, Casey, Blake, and "33", "33" and "34" are filled in
- **THEN** the shares are, in order, "¥330", "¥330" and "¥340"

#### Scenario: By amount, the Left over split evenly

- **WHEN** the amount is "100.01", the order of the people sharing is Taylor, Casey, Blake, the split is By amount, and "20.01" is filled in "Taylor (You) amount"
- **THEN** it is "Left over $80.00, Shared equally", and the shares are, in order, "$46.68", "$26.67" and "$26.66": 80.00 split evenly is 26.67, 26.67 and 26.66

#### Scenario: By amount, the odd units by the order of the people sharing

- **WHEN** the amount is "100.01", Blake, Taylor and Casey are selected in Split Between, in that order, the split is By amount, and "20.01" is filled in "Taylor (You) amount"
- **THEN** it is "Left over $80.00, Shared equally", and the shares are, in order, Blake "$26.67", Taylor "$46.68", Casey "$26.66": the odd units go to the people earlier in the order of the people sharing, not in Members' order

#### Scenario: By amount, in proportion with equal remainders

- **WHEN** the phone region's currency is JPY, the amount is "201", Casey and Taylor are selected in Split Between, in that order, the split is By amount, "100" is filled in the two share amount fields, and the Left over split is set to In proportion
- **THEN** it is "Left over ¥1, In proportion", and the shares are, in order, Casey "¥101", Taylor "¥100"

#### Scenario: By amount, nothing filled in

- **WHEN** on the same form, the three share amount fields are all empty
- **THEN** the shares are, in order, "$33.34", "$33.34" and "$33.33", the same as Equally

#### Scenario: By amount, the Left over shared by only some

- **WHEN** on the same form, "20" is filled in "Taylor (You) amount", and Taylor is removed in Shared Between
- **THEN** the shares are, in order, "$20.00", "$40.01" and "$40.00"

#### Scenario: By amount, the Left over by percentage

- **WHEN** the amount is "100.01", the people sharing are Taylor and Casey, in that order, the split is By amount, "98.90" is filled in "Taylor (You) amount", the Left over split is set to By percentage, and "55" and "45" are filled in
- **THEN** the shares are, in order, "$99.51" and "$0.50": the remaining 1.11 is split into 0.61 and 0.50 (LEDGER-280.1)

#### Scenario: By amount, the Left over in proportion

- **WHEN** the amount is "100.01", the order of the people sharing is Taylor, Casey, Blake, the split is By amount, "20" is filled in "Taylor (You) amount" and "10" in "Casey amount", and the Left over split is set to In proportion
- **THEN** the shares are, in order, "$66.67", "$33.34" and "$0.00": the remaining 70.01 split 2000 to 1000 to 0 is 46.67, 23.34 and 0, and the one extra cent goes to Casey, whose remainder is larger

#### Scenario: By amount, in proportion with nothing filled in

- **WHEN** on the same form, the two fields are cleared
- **THEN** it is "Left over $100.01, In proportion", and the shares are, in order, "$33.34", "$33.34" and "$33.33": there are no amounts yet, so it is split evenly for now

#### Scenario: By amount, 0 filled in is the same as empty

- **WHEN** on the same form, "20" is filled in "Taylor (You) amount", "10" in "Casey amount" and "0" in "Blake amount"
- **THEN** the shares are still, in order, "$66.67", "$33.34" and "$0.00"

#### Scenario: By amount, filled up

- **WHEN** the amount is "100.01", the people sharing are Taylor and Casey, in that order, the split is By amount, and "70.01" and "30" are filled in
- **THEN** there is no Left over row, and the shares are, in order, "$70.01" and "$30.00"

#### Scenario: By amount, the form's amount changed

- **WHEN** the amount is "100.01", the order of the people sharing is Taylor, Casey, Blake, the split is By amount, and after "20" and "10" are filled in and the Left over split is In proportion, the amount is changed to "90"
- **THEN** the two fields are still "20" and "10", it is "Left over $60.00, In proportion", and the shares are, in order, "$60.00", "$30.00" and "$0.00"

#### Scenario: By amount, yen

- **WHEN** the form's currency is JPY, the amount is "1000", the order of the people sharing is Taylor, Casey, Blake, the split is By amount, "200" is filled in "Taylor (You) amount" and "100" in "Casey amount", and the Left over split is set to In proportion
- **THEN** it is "Left over ¥700, In proportion", and the shares are, in order, "¥667", "¥333" and "¥0"

#### Scenario: By item, an item split evenly among the people it is for

- **WHEN** the amount is "100.01", the order of the people sharing is Taylor, Casey, Blake, the split is By item, an item's amount is "30.01", and Blake is removed in its Who Shares It?
- **THEN** it is "Left over $70.00, Shared equally", and the shares are, in order, "$38.34", "$38.34" and "$23.33": Taylor and Casey each get 15.005 from the item and 23.333… from the Left over, and Blake gets only 23.333… from the Left over; the odd units are worked out together, and the two extra cents go to Taylor and Casey, whose fractional parts are larger

#### Scenario: By item, an item's odd units by the order of the people sharing

- **WHEN** the amount is "100.01", Blake, Taylor and Casey are selected in Split Between, in that order, the split is By item, an item's amount is "100.01", and Casey is removed in its Who Shares It?
- **THEN** there is no Left over row, and the shares are, in order, Blake "$50.01", Taylor "$50.00", Casey "$0.00": the odd units go to Blake, earlier in the order of the people sharing, not to Taylor, earlier in Members' order

#### Scenario: By item, the odd units ignore the order of taps in the list

- **WHEN** on the same form, Blake is also removed in its Who Shares It?, and then Blake is selected again
- **THEN** it is "For, Blake and Taylor (You)", and the shares are still Blake "$50.01", Taylor "$50.00", Casey "$0.00"

#### Scenario: By item, the odd units are not worked out for each item

- **WHEN** the amount is "0.03", the people sharing are Taylor and Casey, in that order, the split is By item, and three items have the amount "0.01" each, each for everyone
- **THEN** the shares are, in order, "$0.02" and "$0.01", the same as Equally: the two each get 0.015 from the three items, and the one extra cent goes to Taylor, earlier in the order of the people sharing

#### Scenario: By item, the Left over in proportion

- **WHEN** the amount is "100.01", the order of the people sharing is Taylor, Casey, Blake, the split is By item, with two items: "Wine", whose amount is "20", for Taylor and Casey, and "Steak", whose amount is "15", only for Taylor, and the Left over split is set to In proportion
- **THEN** it is "Left over $65.01, In proportion", and the shares are, in order, "$71.44", "$28.57" and "$0.00": Taylor gets 25.00 from the items and Casey 10.00, and 100.01 split 25 to 10 to 0 is 71.435…, 28.574… and 0; the weights are the items' amounts, not the number of items

#### Scenario: By item, in proportion with equal remainders

- **WHEN** the phone region's currency is JPY, the amount is "201", Casey and Taylor are selected in Split Between, in that order, the split is By item, the first item's amount is "100", only for Taylor, the second's is "100", only for Casey, and the Left over split is set to In proportion
- **THEN** it is "Left over ¥1, In proportion", and the shares are, in order, Casey "¥101", Taylor "¥100": by the order of the people sharing, not the items' order

#### Scenario: By item, in proportion with no items or every amount 0

- **WHEN** the amount is "100.01", the order of the people sharing is Taylor, Casey, Blake, the split is By item, there are no items, and the Left over split is In proportion; then an item is added with the name "Bread", an empty amount, and only for Casey
- **THEN** in the two cases it is "Left over $100.01, In proportion", and the shares are, in order, "$33.34", "$33.34" and "$33.33": there are no amounts yet, so it is split evenly for now

#### Scenario: By item, in proportion with no items ignores the people sharing the Left over

- **WHEN** the amount is "100.01", the order of the people sharing is Taylor, Casey, Blake, the split is By item, there are no items, Taylor is removed in Shared Between, and then the Left over split is set to In proportion
- **THEN** the shares are, in order, "$33.34", "$33.34" and "$33.33": split evenly among every person sharing, not among Casey and Blake, who are kept in Shared Between

#### Scenario: By item, the Left over shared by only some

- **WHEN** the amount is "100.01", the order of the people sharing is Taylor, Casey, Blake, the split is By item, an item's amount is "20", only for Taylor, and Taylor is removed in Shared Between
- **THEN** the shares are, in order, "$20.00", "$40.01" and "$40.00"

#### Scenario: By item, the Left over by percentage

- **WHEN** the amount is "100.01", the people sharing are Taylor and Casey, in that order, the split is By item, an item's amount is "98.90", only for Taylor, the Left over split is set to By percentage, and "55" and "45" are filled in
- **THEN** the shares are, in order, "$99.51" and "$0.50": the remaining 1.11 is split into 0.61 and 0.50 (LEDGER-280.1)

#### Scenario: By item, the items take exactly the whole amount

- **WHEN** the amount is "100.01", the order of the people sharing is Taylor, Casey, Blake, the split is By item, with two items: the amount "70.01", for everyone, and the amount "30", only for Casey
- **THEN** there is no Left over row, and the shares are, in order, "$23.34", "$53.34" and "$23.33"

#### Scenario: By item, the form's amount changed

- **WHEN** after "Wine" 20 is for Taylor and Casey, "Steak" 15 only for Taylor, and the Left over split is In proportion, the amount is changed to "90"
- **THEN** the two items are unchanged, it is "Left over $55.00, In proportion", and the shares are, in order, "$64.29", "$25.71" and "$0.00"

#### Scenario: By item, yen

- **WHEN** the form's currency is JPY, the amount is "1000", the order of the people sharing is Taylor, Casey, Blake, the split is By item, and an item's amount is "301", for Taylor and Casey
- **THEN** it is "Left over ¥699, Shared equally", and the shares are, in order, "¥384", "¥383" and "¥233"

#### Scenario: an expense with no split

- **WHEN** the shared ledger's Dinner, 10001 USD, has had another phone's event applied that changed its shares to Taylor's 7001 and Casey's 3000, in that order, this phone has no split stored for it, and its Edit Expense is opened
- **THEN** it is "Split, not selected", and the shares are, in order, "$70.01" and "$30.00"; when the amount is changed to "90", it is "Split, Equally", "$45.00" and "$45.00", and when it is changed back to "100.01", it is "Split, not selected", "$70.01" and "$30.00" again

#### Scenario: removing and selecting again with no split

- **WHEN** on the same Dinner's Edit Expense, Taylor is removed in Split Between and then selected again
- **THEN** it is still "Split, not selected", RESULT has, in order, Casey's "$30.00" and Taylor's "$70.01", and Save is disabled

#### Scenario: with no split, By percentage selected and then Equally

- **WHEN** on the same Dinner's Edit Expense, the split is set to By percentage, "60" and "40" are filled in, and then the split is set to Equally
- **THEN** it is "Split, Equally", the shares are, in order, "$50.01" and "$50.00", and Save can be tapped

#### Scenario: with no split, By amount selected

- **WHEN** on the same Dinner's Edit Expense, the split is set to By amount
- **THEN** the two share amount fields are empty, it is "Left over $100.01, Shared equally", the shares are, in order, "$50.01" and "$50.00", and Save can be tapped

#### Scenario: with no split, By item selected

- **WHEN** on the same Dinner's Edit Expense, the split is set to By item
- **THEN** there are no items, it is "Left over $100.01, Shared equally", the shares are, in order, "$50.01" and "$50.00", and Save can be tapped

### Requirement: LEDGER-285.3 Cannot be saved when the percentages do not add up to 100

IF the form's split is By percentage, there are people sharing, each percentage field is empty or has a percentage filled in (LEDGER-283.2), and the percentages do not add up to 100, THEN the mobile app SHALL disable Add or Save (SHELL-49.1) and show "The percentages add up to <sum>%, not 100%." below the last percentage field: this sentence is in the secondary text color when they add up to below 100, and in the error red when they add up to above 100. Before the user starts filling in, there is no such sentence, and Add or Save is disabled all the same: the user has not started filling in while each percentage field is empty and the user has not changed the text of any percentage field since the form was opened, or since LEDGER-50.5 last discarded the text of the percentage fields (when the group was changed, or "Split with others" was turned off); the percentages Edit Expense brings in leave the fields not all empty, so filling in has started. Once filling in has started, it has still started even when each field is cleared again, the fields whose text was changed are removed along with their people sharing (LEDGER-283.2), or the fields Edit Expense brought percentages into are all removed along with their people sharing, leaving only the empty fields of people sharing selected later, and a sentence such as "The percentages add up to 0%, not 100%." is shown as above. When they add up to 100, there is no such sentence, whether or not the form's amount is filled in. IF the form's split is By percentage, and a percentage field has text that is not a percentage filled in, THEN the mobile app SHALL disable Add or Save and not show this sentence. While the split is not By percentage, whatever text is kept in the percentage fields, it does not by itself show this sentence or disable Add or Save; for the Left over percentage fields' own sentence under By amount, see LEDGER-296.2.

#### Scenario: By percentage just selected

- **WHEN** the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, and the split is set to By percentage
- **THEN** there is no such sentence, and Add is disabled

#### Scenario: filling in started

- **WHEN** "70" is filled in "Taylor (You) percentage"
- **THEN** below "Casey percentage" is "The percentages add up to 70%, not 100%." in the secondary text color, and Add is disabled

#### Scenario: filled in and then cleared

- **WHEN** "70" is filled in "Taylor (You) percentage", and then it is cleared
- **THEN** it is "The percentages add up to 0%, not 100%." in the secondary text color, and Add is disabled

#### Scenario: adding up to less

- **WHEN** "70" is filled in "Taylor (You) percentage", and "20" in "Casey percentage"
- **THEN** it is "The percentages add up to 90%, not 100%." in the secondary text color, and Add is disabled

#### Scenario: after making up the difference

- **WHEN** "Casey percentage" is changed to "30"
- **THEN** there is no such sentence, and Add can be tapped

#### Scenario: adding up to more

- **WHEN** "Casey percentage" is changed to "40"; or it is cleared and "Taylor (You) percentage" is changed to "150"
- **THEN** it is "The percentages add up to 110%, not 100%." and "The percentages add up to 150%, not 100%." respectively, each in the error red, and Add is disabled

#### Scenario: not a percentage in a field

- **WHEN** "70" is filled in "Taylor (You) percentage", and "7.5", "05", "00", "-1", "abc", "30%" or "1000" in "Casey percentage"
- **THEN** for each of them there is no such sentence, and Add is disabled

#### Scenario: the form's amount not filled in yet

- **WHEN** the amount is empty, "70" is filled in "Taylor (You) percentage", and "20" in "Casey percentage"
- **THEN** it is still "The percentages add up to 90%, not 100%."

#### Scenario: removing a person sharing

- **WHEN** after "70" and "30" are filled in, Casey is removed in Split Between
- **THEN** below "Taylor (You) percentage" is "The percentages add up to 70%, not 100%." in the secondary text color, and Add is disabled

#### Scenario: one more person sharing before filling in starts

- **WHEN** the split has just been set to By percentage and nothing is filled in, and Blake is selected in Split Between
- **THEN** there is still no such sentence, and Add is disabled

#### Scenario: the person whose field was filled in is removed

- **WHEN** "30" is filled in only "Casey percentage", and Casey is removed in Split Between
- **THEN** "Taylor (You) percentage" is empty, below it is "The percentages add up to 0%, not 100%." in the secondary text color, and Add is disabled

#### Scenario: after changing the group

- **WHEN** Tokyo has Taylor and Casey; after the split is set to By percentage on Brisbane and "100" is filled in "Taylor (You) percentage", Tokyo is selected instead, and then the split is set to By percentage
- **THEN** the two percentage fields are empty, there is no such sentence, and Add is disabled

#### Scenario: after turning the switch off and on again

- **WHEN** after the split is set to By percentage on Brisbane and "100" is filled in "Taylor (You) percentage", the switch is turned off and on again, Brisbane is selected, and then the split is set to By percentage
- **THEN** the percentage fields are empty, there is no such sentence, and Add is disabled

#### Scenario: no people sharing

- **WHEN** the split is By percentage, and every person is removed in Split Between
- **THEN** there are no percentage fields and no such sentence, and Add is disabled (LEDGER-53.1)

#### Scenario: switching to Equally or By amount

- **WHEN** after "70" is filled in "Taylor (You) percentage" and "abc" in "Casey percentage", the split is set to Equally; or to By amount
- **THEN** in the two cases there is no such sentence, and Add can be tapped

#### Scenario: Edit Expense

- **WHEN** on the Edit Expense of Dinner, saved as By percentage, Taylor 70, Casey 30, "Casey percentage" is changed to "20"
- **THEN** it is "The percentages add up to 90%, not 100%." in the secondary text color, and Save is disabled

#### Scenario: percentages brought in on Edit Expense

- **WHEN** on the same Dinner's Edit Expense, with no percentage field changed, Casey is removed in Split Between
- **THEN** the field has the "70" brought in, so filling in has started: it is "The percentages add up to 70%, not 100%." in the secondary text color, and Save is disabled

#### Scenario: the percentages Edit Expense brought in all removed

- **WHEN** on the same Dinner's Edit Expense, with no percentage field changed, Blake is selected in Split Between, and then Taylor and Casey are removed
- **THEN** there is only an empty "Blake percentage", below it is "The percentages add up to 0%, not 100%." in the secondary text color, and Save is disabled

#### Scenario: By percentage selected for the first time on Edit Expense

- **WHEN** on the Edit Expense of Dinner, saved as Equally, the split is set to By percentage
- **THEN** there is no such sentence, and Save is disabled

### Requirement: LEDGER-291.1 One share amount field for each person sharing under By amount

WHILE the form's split is By amount, the mobile app SHALL put below "Split", in the order of the people sharing, one text field for each person sharing that uses a keyboard of digits and a decimal point, with the accessibility label "<name> amount", the name written as in LEDGER-48.3 and a former member's being the name stored for them, whose placeholder when it is empty is 0 turned into text in the form's currency by LEDGER-5.2, "0.00" in USD and "0" in JPY; whether the field's text is an amount filled in follows the rules of the payers' amount fields (LEDGER-249.1), and when it is, their share amount is that amount; an empty field's share amount is 0. When a member has just become a person sharing, their field is empty: when a person sharing is removed, the text in their field is discarded, and when they are selected again their field comes last and is empty, and while the split is not By amount, removing them and selecting them again does the same. While the split is not By amount, the form has none of these fields, and the text in the fields of those still sharing is kept (LEDGER-282.3). When the form's amount changes, the text in the fields does not change.

#### Scenario: Equally and By percentage

- **WHEN** on New Expense, Brisbane is selected and the split is Equally; then the split is set to By percentage
- **THEN** neither of the two forms has a field whose accessibility label ends with " amount"

#### Scenario: By amount selected

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and after Brisbane is selected, the split is set to By amount
- **THEN** below "Split, By amount" are, in order, "Taylor (You) amount", "Casey amount" and "Blake amount", which are empty, each with the placeholder "0.00"

#### Scenario: only the people sharing are listed

- **WHEN** the payer is Taylor, and Taylor is removed in Split Between
- **THEN** the fields are only "Casey amount" and "Blake amount"

#### Scenario: removing and selecting again

- **WHEN** "50", "30" and "20" are filled in the three fields, in that order, and in Split Between Taylor is removed and then selected again
- **THEN** the fields are, in order, "Casey amount", "Blake amount" and "Taylor (You) amount", which are "30", "20" and empty

#### Scenario: removing and selecting again under another split

- **WHEN** "50", "30" and "20" are filled in the three fields, in that order, the split is set to Equally, in Split Between Casey is removed and then selected again, and then the split is set to By amount
- **THEN** the fields are, in order, "Taylor (You) amount", "Blake amount" and "Casey amount", which are "50", "20" and empty

#### Scenario: full-width digits and a comma

- **WHEN** the amount is "100.01", the people sharing are Taylor and Casey, and "２０,５" is filled in "Taylor (You) amount"
- **THEN** it is "Left over $79.51, Shared equally"

#### Scenario: ways of writing 0

- **WHEN** the amount is "100.01", the people sharing are Taylor and Casey, and "0", "0.0", "0.00" or "０" is filled in "Taylor (You) amount"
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

- **WHEN** the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By amount, "80" is filled in "Taylor (You) amount" and "30" in "Casey amount"
- **THEN** below "Casey amount" is "The split amounts are $9.99 over.", there is no Left over row, and Add is disabled

#### Scenario: changed to exactly the amount

- **WHEN** "Taylor (You) amount" is changed to "70.01"
- **THEN** there is no such sentence and no Left over row, and Add can be tapped

#### Scenario: one alone is over

- **WHEN** "Casey amount" is cleared, and "Taylor (You) amount" is changed to "100.02"
- **THEN** it is "The split amounts are $0.01 over.", and Add is disabled

#### Scenario: over after the form's amount changes

- **WHEN** after "70.01" and "30" are filled in, the amount is changed to "90"
- **THEN** the two fields are still "70.01" and "30", it is "The split amounts are $10.01 over.", and Add is disabled

#### Scenario: not an amount in a field

- **WHEN** "40" is filled in "Taylor (You) amount", and "12abc", "10.999", "-1", "00", "-0", ".0", "0.000", or "10000000000.00", one cent over the limit, is filled in "Casey amount"
- **THEN** for each of them there is no such sentence and no Left over row, and Add is disabled

#### Scenario: the form's amount not filled in yet

- **WHEN** "80" is filled in "Taylor (You) amount" and "30" in "Casey amount", and then the amount is cleared, or changed to "0" or "12abc"
- **THEN** for each of them there is no such sentence and no Left over row, and Add is disabled

#### Scenario: switching to Equally

- **WHEN** the amount is "100.01", and after "80" is filled in "Taylor (You) amount" and "12abc" in "Casey amount", the split is set to Equally
- **THEN** there is no such sentence, and Add can be tapped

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

- **WHEN** "Add Item" is tapped
- **THEN** below "Split, By item" are, in order, "Remove item 1", "Item 1 name", "Item 1 amount", "For, Everyone" and "Add Item"; the two fields are empty, with the placeholders "Item 1" and "0.00"; "Item 1 name" has focus, and the keyboard is open

#### Scenario: adding another

- **WHEN** "Wine" is filled in "Item 1 name" and "30" in "Item 1 amount", and then "Add Item" is tapped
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

- **WHEN** the amount is "100.01", "  Wine  " is filled in an item's name and "30" in its amount, three spaces are filled in another's name and "5" in its amount, and Add is tapped
- **THEN** on this expense's details screen, the items are, in order, "Wine" and "Item 2"

#### Scenario: full-width digits and a comma

- **WHEN** the amount is "100.01", and "２０,５" is filled in "Item 1 amount"
- **THEN** it is "Left over $79.51, Shared equally"

#### Scenario: ways of writing 0

- **WHEN** the amount is "100.01", and "0", "0.0", "0.00" or "０" is filled in "Item 1 amount"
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

- **WHEN** the amount is "100.01", Brisbane is selected, the split is set to By item, an item is added, and "For, Everyone" is tapped
- **THEN** Who Shares It? opens with, in order, "Taylor (You)", "Casey" and "Blake", and all three are marked as selected

#### Scenario: removing one

- **WHEN** "Blake" is tapped, and then the list is closed
- **THEN** after the tap the list is still open, Taylor (You) and Casey are marked as selected and Blake is not; back on the form it is "For, Taylor (You) and Casey"

#### Scenario: for only one

- **WHEN** Who Shares It? is opened again, "Taylor (You)" is tapped, and then the list is closed
- **THEN** it is "For, Casey"

#### Scenario: removing the only one

- **WHEN** while the item is only for Casey, "Casey" is tapped in Who Shares It?, and then the list is closed
- **THEN** after the tap all three are marked as selected; it is "For, Everyone"

#### Scenario: selecting back

- **WHEN** while the item is for Taylor and Casey, "Blake" is tapped in Who Shares It?
- **THEN** all three are marked as selected, and it is "For, Everyone"

#### Scenario: for three or more

- **WHEN** Brisbane has Taylor, Casey, Blake and Dana, in that order, and while the item is for everyone, Dana is removed in Who Shares It?
- **THEN** it is "For, 3 people"

#### Scenario: in the order of the people sharing

- **WHEN** the order of the people sharing is Blake, Taylor, Casey, the item's Who Shares It? is opened, and Casey is removed
- **THEN** the list has, in order, "Blake", "Taylor (You)" and "Casey"; it is "For, Blake and Taylor (You)"

#### Scenario: each item chosen on its own

- **WHEN** there are two items, and Blake is removed in the first one's Who Shares It?
- **THEN** the first is "For, Taylor (You) and Casey", and the second is still "For, Everyone"

#### Scenario: a new person sharing

- **WHEN** the amount is "100.01", the people sharing are Taylor and Casey, the first item's amount is "30", for everyone, the second's is "30.01", only for Casey, and Blake is also selected in Split Between
- **THEN** the first is "For, Everyone", with all three marked as selected in its Who Shares It?; the second is still "For, Casey"; the shares are, in order, "$23.34", "$53.34" and "$23.33"

#### Scenario: removing a person sharing

- **WHEN** the amount is "100.01", the people sharing are Taylor, Casey and Blake, the first item's amount is "20", for Taylor and Casey, the second's is "30.01", only for Casey, the third's is "10", for everyone, and Casey is removed in Split Between; then Casey is selected again
- **THEN** after the removal they are, in order, "For, Taylor (You)", "For, Everyone" and "For, Everyone", and the shares are, in order, Taylor "$60.01" and Blake "$40.00"; after Casey is selected again they are still "For, Taylor (You)", "For, Everyone" and "For, Everyone", Taylor (You), Blake and Casey are marked as selected in the Who Shares It? of the last two, and the shares are, in order, Taylor "$46.67", Blake "$26.67" and Casey "$26.67"

#### Scenario: after a removal, for exactly everyone left

- **WHEN** the amount is "100.01", the people sharing are Taylor, Casey and Blake, the item's amount is "30.01", for Taylor and Casey, and Blake is removed in Split Between; then Blake is selected again
- **THEN** after the removal it is "For, Everyone", and the shares are, in order, "$50.01" and "$50.00"; after Blake is selected again it is still "For, Everyone", all three are marked as selected in Who Shares It?, and the shares are, in order, "$33.34", "$33.34" and "$33.33"

#### Scenario: removing a person sharing under another split

- **WHEN** the amount is "100.01", the item's amount is "30.01", for Taylor and Casey, the split is set to Equally, Casey is removed in Split Between, and then the split is set to By item
- **THEN** it is "For, Taylor (You)", and the shares are, in order, Taylor "$65.01" and Blake "$35.00"

### Requirement: LEDGER-302.1 Cannot be saved when the items' amounts add up to more than the form's amount

IF the form's split is By item, the form's amount is a valid amount, each item's amount field is empty or has an amount filled in (LEDGER-300.1), and the items' amounts add up to more than the form's amount, THEN the mobile app SHALL show "The items are <difference> over." below "Add Item", or below LEDGER-303.1's sentence when there are 100 items, the difference being the sum minus the form's amount, in the form's currency and the phone region's currency format (LEDGER-40.2), and disable Add or Save (SHELL-49.1); when they do not add up to more than the form's amount, there is no such sentence. IF the form's split is By item, and an item's amount field has text that is not an amount filled in, THEN the mobile app SHALL disable Add or Save and not show this sentence. While the split is not By item, whatever text is kept in the items' amount fields, there is no such sentence, and it does not by itself disable Add or Save.

#### Scenario: over

- **WHEN** the amount is "100.01", the title is "Dinner", Brisbane is selected, the split is set to By item, and the amounts of two items are "80" and "30"
- **THEN** below "Add Item" is "The items are $9.99 over.", there is no Left over row, and Add is disabled

#### Scenario: changed to exactly the amount

- **WHEN** "Item 1 amount" is changed to "70.01"
- **THEN** there is no such sentence and no Left over row, and Add can be tapped

#### Scenario: removing an item

- **WHEN** while the amounts of the two items are "80" and "30", "Remove item 2" is tapped
- **THEN** there is no such sentence, it is "Left over $20.01, Shared equally", and Add can be tapped

#### Scenario: over after the form's amount changes

- **WHEN** after the amounts of the two items are "70.01" and "30", the amount is changed to "90"
- **THEN** the two fields are still "70.01" and "30", the amount field is still "90", it is "The items are $10.01 over.", and Add is disabled

#### Scenario: not an amount in a field

- **WHEN** "40" is filled in "Item 1 amount", and "12abc", "10.999", "-1", "00", "-0", ".0", "0.000", or "10000000000.00", one cent over the limit, is filled in "Item 2 amount"
- **THEN** for each of them there is no such sentence and no Left over row, and Add is disabled

#### Scenario: the form's amount not filled in yet

- **WHEN** the amounts of the two items are "80" and "30", and then the amount is cleared, or changed to "0" or "12abc"
- **THEN** for each of them there is no such sentence and no Left over row, and Add is disabled

#### Scenario: switching to Equally

- **WHEN** the amount is "100.01", and after the amounts of the two items are "80" and "12abc", the split is set to Equally
- **THEN** there is no such sentence, and Add can be tapped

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
- **THEN** with 99 there is "Add Item" and no such sentence; with 100 there is no "Add Item", and below the last of the "For" rows is "An expense can have up to 100 items."

#### Scenario: removing one

- **WHEN** with 100 items, "Remove item 100" is tapped
- **THEN** there is "Add Item" again, and no such sentence

#### Scenario: saving 100

- **WHEN** the amount is "100.01", Taylor pays, the order of the people sharing is Taylor, Casey, Blake, 100 items have the amount "1" each, no names, and are each for everyone, and Add is tapped; then this expense's details screen and Edit Expense are opened
- **THEN** the shares are, in order, Taylor 3334, Casey 3334, Blake 3333, the same as Equally splitting 100.01 evenly: the odd units are not worked out for each item (LEDGER-284.5); the details screen lists "Item 1" to "Item 100" and "Left over $0.01"; Edit Expense has 100 items and no "Add Item"

### Requirement: LEDGER-293.2 The Left over row and its split

WHILE the form's split is By amount or By item, there are people sharing, the form's amount is a valid amount, each field of an assigned amount is empty or has an amount filled in, and the assigned amounts add up to less than the form's amount, the mobile app SHALL put a button with the accessibility label "Left over <Left over amount>, <Left over split>": the fields of the assigned amounts are each share amount field (LEDGER-291.1) under By amount, and each item's amount field (LEDGER-300.1) under By item; this button is below the last share amount field under By amount, and below "Add Item" under By item, or below LEDGER-303.1's sentence when there are 100 items; the Left over amount is the form's amount minus the sum of the assigned amounts, in the form's currency and the phone region's currency format (LEDGER-40.2), and is recalculated when the form's amount or a field of an assigned amount changes, or an item is added or removed; the Left over split is "Shared equally", "By percentage" or "In proportion". WHEN the user taps this button, the mobile app SHALL open the Left Over list, listing "Shared equally", "By percentage" and "In proportion", in that order, with the Left over split marked as selected; tapping an option selects it and goes back to the form, and closing the list goes back to the form, with the Left over split unchanged. The Left over split is Shared equally when a group is selected (LEDGER-50.5), and after that it changes only when the user selects one in this list, or when Edit Expense is opened and brings in the stored one (LEDGER-55.5): it is kept while this row is not shown, and changing the split (LEDGER-282.3) does not touch it either. By amount and By item use the same Left over split, the same set of people sharing the Left over (LEDGER-294.1) and the same set of Left over percentages (LEDGER-295.1): when they are changed under one split, they are changed when switching to the other as well. At other times the form has no such row, nor does it when the assigned amounts add up to exactly the form's amount: that is when each person pays their assigned amount, or the items take exactly the whole amount. This row is a button, and the Left over amount cannot be filled in directly.

#### Scenario: By amount just selected

- **WHEN** the amount is "100.01", Brisbane is selected, and the split is set to By amount
- **THEN** below the last share amount field, "Blake amount", is "Left over $100.01, Shared equally"

#### Scenario: amounts filled in

- **WHEN** "20" is filled in "Taylor (You) amount", and then "10" in "Casey amount"
- **THEN** it is, in order, "Left over $80.01, Shared equally" and "Left over $70.01, Shared equally"

#### Scenario: listing the Left over splits

- **WHEN** "Left over $70.01, Shared equally" is tapped
- **THEN** the Left Over list opens with, in order, "Shared equally", "By percentage" and "In proportion", and only Shared equally is marked as selected

#### Scenario: selecting In proportion

- **WHEN** "In proportion" is tapped, and then "Left over $70.01, In proportion" is tapped
- **THEN** after it is selected, it goes back to the form, and it is "Left over $70.01, In proportion"; when the list is opened again, only In proportion is marked as selected

#### Scenario: closing the list

- **WHEN** while the Left over split is In proportion, the Left Over list is opened and closed without selecting
- **THEN** it is still "Left over $70.01, In proportion"

#### Scenario: filled up, then less again

- **WHEN** the Left over split is In proportion, "Blake amount" is filled in with "70.01", and then it is cleared
- **THEN** when it is filled up, there is no Left over row; after it is cleared, it is "Left over $70.01, In proportion" again

#### Scenario: the form's amount changed

- **WHEN** "Taylor (You) amount" is "20" and "Casey amount" is "10", and the amount is changed to "90"
- **THEN** it is "Left over $60.00, In proportion", and the two fields are unchanged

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

- **WHEN** the amount is "100.01", Brisbane is selected, and the split is set to By item
- **THEN** below "Add Item" is "Left over $100.01, Shared equally", and below that "Between, Everyone"

#### Scenario: By item, items added and removed

- **WHEN** "Add Item" is tapped and "30" is filled in "Item 1 amount"; then "Add Item" is tapped again and "70.01" is filled in "Item 2 amount"; then "Remove item 2" is tapped
- **THEN** it is, in order, "Left over $70.01, Shared equally", no Left over row, and "Left over $70.01, Shared equally" again

#### Scenario: By item, selecting the Left over split

- **WHEN** with one item whose amount is "30", "Left over $70.01, Shared equally" is tapped, and then "By percentage"
- **THEN** the list has, in order, "Shared equally", "By percentage" and "In proportion"; after the selection it is "Left over $70.01, By percentage", below it are the Left over percentage fields of the three people sharing (LEDGER-295.1), and there is no "Between"

#### Scenario: By item, no people sharing

- **WHEN** the amount is "100.01", the split is By item, there is one item whose amount is "30", and every person is removed in Split Between
- **THEN** the item is still there, it is "For, Everyone", there is no Left over row, and Add is disabled (LEDGER-53.1)

### Requirement: LEDGER-294.1 Choosing who shares the Left over when it is Shared equally

WHILE the Left over row is shown (LEDGER-293.2) and the Left over split is Shared equally, the mobile app SHALL put below it a button with the accessibility label "Between, <people sharing the Left over>": it is "Everyone" when every person sharing shares the Left over, and otherwise "1 person" when one person shares it, and "<count> people" when two or more do. WHEN the user taps it, the mobile app SHALL open the Shared Between list, listing each person sharing in the order of the people sharing, with the names as in LEDGER-48.3 and the people sharing the Left over marked as selected; tapping a person sharing the Left over removes them, and tapping a person not sharing it makes them share it, and in neither of the two cases does the list close; when the one removed is the only person sharing the Left over, it goes back to being shared by every person sharing: no one selected means everyone. Closing the list goes back to the form. A member who has just become a person sharing shares the Left over, and so does a person sharing who is removed and then selected again; when, after a person sharing is removed, not one of the remaining people sharing shares the Left over, it goes back to everyone sharing it. Who shares the Left over is kept while this button is not shown, and neither changing the split (LEDGER-282.3) nor changing the Left over split (LEDGER-293.2) touches it. While the Left over split is not Shared equally, the form has no such button.

#### Scenario: everyone by default

- **WHEN** the amount is "100.01", Brisbane is selected, the split is set to By amount, and "Between, Everyone" is tapped
- **THEN** below "Left over $100.01, Shared equally" is "Between, Everyone"; Shared Between opens with, in order, "Taylor (You)", "Casey" and "Blake", and all three are marked as selected

#### Scenario: removing one

- **WHEN** "Taylor (You)" is tapped, and then the list is closed
- **THEN** after the tap the list is still open, Casey and Blake are marked as selected and Taylor (You) is not; back on the form it is "Between, 2 people"

#### Scenario: only one left

- **WHEN** Shared Between is opened again, "Blake" is tapped, and then the list is closed
- **THEN** it is "Between, 1 person"

#### Scenario: removing the only one

- **WHEN** while only Casey shares the Left over, "Casey" is tapped in Shared Between, and then the list is closed
- **THEN** after the tap all three are marked as selected; it is "Between, Everyone"

#### Scenario: selecting back

- **WHEN** while only Casey and Blake share the Left over, "Taylor (You)" is tapped in Shared Between
- **THEN** all three are marked as selected, and it is "Between, Everyone"

#### Scenario: someone removed before shares it once they are a person sharing again

- **WHEN** after Taylor is removed in Shared Between, Taylor is removed in Split Between and then selected again
- **THEN** it is "Between, Everyone", and Shared Between lists Casey, Blake and Taylor (You), in that order, with all three marked as selected

#### Scenario: in the order of the people sharing

- **WHEN** the order of the people sharing is Blake, Taylor, Casey, and Shared Between is opened
- **THEN** there are, in order, "Blake", "Taylor (You)" and "Casey"

#### Scenario: a new person sharing shares it too

- **WHEN** the people sharing are Taylor and Casey, only Casey shares the Left over, and Blake is also selected in Split Between
- **THEN** it is "Between, 2 people", and Casey and Blake are marked as selected in Shared Between

#### Scenario: the person sharing removed was the only one sharing the Left over

- **WHEN** the people sharing are Taylor, Casey and Blake, only Casey shares the Left over, and Casey is removed in Split Between
- **THEN** it is "Between, Everyone", and Taylor (You) and Blake are marked as selected in Shared Between

#### Scenario: changing the Left over split and changing it back

- **WHEN** while only Casey and Blake share the Left over, the Left over split is set to In proportion, and then Shared equally is selected again
- **THEN** under In proportion there is no "Between"; after the change back it is "Between, 2 people"

### Requirement: LEDGER-295.1 One percentage field for each person sharing when the Left over is By percentage

WHILE the Left over row is shown (LEDGER-293.2) and the Left over split is By percentage, the mobile app SHALL put below it, in the order of the people sharing, one text field for each person sharing that uses a keyboard of digits, with the accessibility label "<name> percentage of left over", the name written as in LEDGER-48.3 and a former member's being the name stored for them, with "%" shown beside the field and the placeholder "0" when it is empty; whether the field's text is a percentage filled in, and what the percentage is, follow LEDGER-283.2's rules, and an empty field's percentage is 0. These fields and the percentage fields of the split By percentage (LEDGER-283.2) are two sets, each with its own text. When a member has just become a person sharing, their field is empty: when a person sharing is removed, the text in their field is discarded, and when they are selected again their field comes last and is empty, and while the fields are not shown, removing them and selecting them again does the same. While these fields are not shown, the text in the fields of those still sharing is kept.

#### Scenario: By percentage selected

- **WHEN** the amount is "100.01", Brisbane is selected, the split is set to By amount, and then the Left over split is set to By percentage
- **THEN** below "Left over $100.01, By percentage" are, in order, "Taylor (You) percentage of left over", "Casey percentage of left over" and "Blake percentage of left over", which are empty, each with the placeholder "0", and each field has "%" beside it; there is no "Between"

#### Scenario: two sets apart from the split's percentage fields

- **WHEN** "50", "30" and "20" are filled in the three fields, in that order, and then the split is set to By percentage
- **THEN** "Taylor (You) percentage", "Casey percentage" and "Blake percentage" are empty

#### Scenario: removing and selecting again

- **WHEN** "50", "30" and "20" are filled in the three Left over percentage fields, in that order, and in Split Between Taylor is removed and then selected again
- **THEN** the fields are, in order, Casey's, Blake's and Taylor's, which are "30", "20" and empty

#### Scenario: kept while not shown

- **WHEN** "50", "30" and "20" are filled in the three fields, in that order, the Left over split is set to Shared equally, and then By percentage is selected again
- **THEN** the three fields are still "50", "30" and "20"

### Requirement: LEDGER-296.2 Cannot be saved when the Left over percentages do not add up to 100

IF the Left over row is shown (LEDGER-293.2), the Left over split is By percentage, each Left over percentage field is empty or has a percentage filled in (LEDGER-295.1), and these percentages do not add up to 100, THEN the mobile app SHALL disable Add or Save (SHELL-49.1) and show "The percentages add up to <sum>%, not 100%." below the last Left over percentage field: this sentence is in the secondary text color when they add up to below 100, and in the error red when they add up to above 100. Before the user starts filling in, there is no such sentence, and Add or Save is disabled all the same: the user has not started filling in while each Left over percentage field is empty and the user has not changed the text of any Left over percentage field since the form was opened, or since LEDGER-50.5 last discarded the text of the Left over percentage fields; the Left over percentages Edit Expense brings in leave the fields not all empty, so filling in has started; once filling in has started, it has still started when the fields are cleared again, when the fields whose text was changed are removed along with their people sharing, or when the fields Edit Expense brought Left over percentages into are all removed along with their people sharing, all as in LEDGER-285.3. Whether filling in has started is counted separately for the Left over percentage fields and for By percentage's percentage fields (LEDGER-283.2): when text was changed in only one of them, the other has still not started. The Left over settings are shared by By amount and By item (LEDGER-282.3), so when filling in has started under one split, it has also started when switching to the other. When they add up to 100, there is no such sentence. IF the Left over row is shown, the Left over split is By percentage, and a Left over percentage field has text that is not a percentage filled in, THEN the mobile app SHALL disable Add or Save and not show this sentence. At other times, whatever text is kept in the Left over percentage fields, there is no such sentence, and it does not by itself disable Add or Save: when the Left over row is not shown, and when the Left over split is not By percentage.

#### Scenario: By percentage just selected

- **WHEN** the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By amount, "20" is filled in "Taylor (You) amount", and the Left over split is set to By percentage
- **THEN** there is no such sentence, and Add is disabled

#### Scenario: filling in started

- **WHEN** "70" is filled in Taylor's Left over percentage field
- **THEN** below "Casey percentage of left over" is "The percentages add up to 70%, not 100%." in the secondary text color, and Add is disabled

#### Scenario: adding up to less

- **WHEN** "70" is filled in Taylor's Left over percentage field, and "20" in Casey's
- **THEN** it is "The percentages add up to 90%, not 100%." in the secondary text color, and Add is disabled

#### Scenario: adding up to more

- **WHEN** "70" is filled in Taylor's Left over percentage field, and "40" in Casey's
- **THEN** it is "The percentages add up to 110%, not 100%." in the error red, and Add is disabled

#### Scenario: after making up the difference

- **WHEN** Casey's is changed to "30"
- **THEN** there is no such sentence, and Add can be tapped

#### Scenario: the person whose field was filled in is removed

- **WHEN** "30" is filled in only Casey's Left over percentage field, and Casey is removed in Split Between
- **THEN** Taylor's Left over percentage field is empty, below it is "The percentages add up to 0%, not 100%." in the secondary text color, and Add is disabled

#### Scenario: not a percentage in a field

- **WHEN** "70" is filled in Taylor's, and "7.5", "05", "-1", "abc" or "1000" in Casey's
- **THEN** for each of them there is no such sentence, and Add is disabled

#### Scenario: no block once filled up

- **WHEN** after "70" is filled in Taylor's and "abc" in Casey's, "Casey amount" is filled in with "80.01"
- **THEN** there is no Left over row and none of its percentage fields, there is no such sentence, and Add can be tapped

#### Scenario: no block after changing the Left over split

- **WHEN** after "70" is filled in Taylor's and "20" in Casey's, the Left over split is set to Shared equally
- **THEN** there is no such sentence, and Add can be tapped

#### Scenario: By item

- **WHEN** the amount is "100.01", the title is "Dinner", Brisbane is selected, the people sharing are Taylor and Casey, the split is set to By item, an item with the amount "20" is added, the Left over split is set to By percentage, and "70" is filled in as Taylor's Left over percentage and "20" as Casey's; then another item with the amount "80.01" is added
- **THEN** first it is "The percentages add up to 90%, not 100%." in the secondary text color, and Add is disabled; after the second item is added, there is no Left over row, none of its percentage fields and no such sentence, and Add can be tapped

#### Scenario: filling in started under By amount, then switched to By item

- **WHEN** the split is By amount, "Taylor (You) amount" is "20", the Left over split is By percentage, "70" is filled in Taylor's Left over percentage field and then cleared, the split is set to By item, and an item with the amount "20" is added
- **THEN** it is "The percentages add up to 0%, not 100%." in the secondary text color, and Add is disabled

#### Scenario: filled in only under By percentage

- **WHEN** the split is set to By percentage and "70" is filled in "Taylor (You) percentage", then the split is set to By amount and "20" is filled in "Taylor (You) amount", and the Left over split is set to By percentage
- **THEN** there is no such sentence, and Add is disabled

#### Scenario: after changing the group

- **WHEN** Tokyo has Taylor and Casey; after, on Brisbane, the split is set to By amount, "20" is filled in "Taylor (You) amount", the Left over split is set to By percentage and "70" is filled in Taylor's Left over percentage field, Tokyo is selected instead, then the split is set to By amount, "20" is filled in "Taylor (You) amount", and the Left over split is set to By percentage
- **THEN** the two Left over percentage fields are empty, there is no such sentence, and Add is disabled

#### Scenario: Left over percentages brought in on Edit Expense

- **WHEN** for Dinner, saved as By amount, Taylor 20, Casey empty, with the Left over split By percentage, Taylor 70, Casey 30, on its Edit Expense, with no Left over percentage field changed, Casey is removed in Split Between
- **THEN** it is "The percentages add up to 70%, not 100%." in the secondary text color, and Save is disabled

#### Scenario: the Left over percentages Edit Expense brought in all removed

- **WHEN** on the same Dinner's Edit Expense, with no Left over percentage field changed, Blake is selected in Split Between, and then Taylor and Casey are removed
- **THEN** there is only Blake's empty Left over percentage field, below it is "The percentages add up to 0%, not 100%." in the secondary text color, and Save is disabled

### Requirement: LEDGER-286.3 The RESULT section at the bottom of the form

WHILE "Split with others" is on and a group is selected, the amount each payer pays (LEDGER-250.1) can be calculated and the amounts add up to the form's amount, and each person sharing's share (LEDGER-284.5) can be calculated too, the mobile app SHALL show a section titled "RESULT" at the bottom of the form, below "Split" and below the fields and buttons each split has below "Split": the percentage fields (LEDGER-283.2), or the share amount fields (LEDGER-291.1), the items and "Add Item" (LEDGER-300.1 to LEDGER-303.1), and the Left over row with the "Between" or the Left over percentage fields below it (LEDGER-293.2 to LEDGER-296.2): one row for each person sharing, in the order of the people sharing, then, in the order of the payers, one row for each payer who is not sharing and paid an amount other than 0; each row has, in order, their name (written as in LEDGER-48.3, and for a former member the name stored for them), their share (0 for someone not sharing), in the form's currency and the phone region's currency format (LEDGER-40.2), and the result of the amount they paid minus their share: "Is Owed <difference>" when it is greater than 0, "Owes <absolute difference>" when it is less than 0, and "Settled up" when it equals 0, written as on Balances (GROUPS-71.3), with the difference in the same format as the share; for someone who is not a payer, the amount paid is 0. At other times the form has no such section.

#### Scenario: one payer, split evenly

- **WHEN** the name is "Taylor", the amount is "100.01", Brisbane is selected, Taylor pays, the order of the people sharing is Taylor, Casey, Blake, and the split is Equally
- **THEN** at the bottom of the form are, in order, "RESULT", "Taylor (You)", "$33.34", "Is Owed $66.67", "Casey", "$33.34", "Owes $33.34", "Blake", "$33.33", "Owes $33.33"

#### Scenario: the payer not sharing

- **WHEN** Casey pays, and the people sharing are Taylor and Blake, in that order
- **THEN** there are, in order, "Taylor (You)", "$50.01", "Owes $50.01", "Blake", "$50.00", "Owes $50.00", "Casey", "$0.00", "Is Owed $100.01"

#### Scenario: exactly settled

- **WHEN** Taylor pays, and only Taylor shares
- **THEN** it is "Taylor (You)", "$100.01", "Settled up"

#### Scenario: two payers, by percentage

- **WHEN** the payers are Taylor and Casey, in that order, "40.01" is filled in "Taylor (You) paid", the people sharing are Taylor and Casey, in that order, the split is By percentage, and "70" and "30" are filled in
- **THEN** it is "Taylor (You)", "$70.01", "Owes $30.00", "Casey", "$30.00", "Is Owed $30.00"

#### Scenario: By amount

- **WHEN** Casey pays, the order of the people sharing is Taylor, Casey, Blake, the split is By amount, "20" is filled in "Taylor (You) amount" and "10" in "Casey amount", and the Left over split is In proportion
- **THEN** at the bottom of the form, below the Left over row, are, in order, "RESULT", "Taylor (You)", "$66.67", "Owes $66.67", "Casey", "$33.34", "Is Owed $66.67", "Blake", "$0.00", "Settled up"

#### Scenario: when By amount cannot be calculated

- **WHEN** the split is By amount, and the share amounts add up to more than the form's amount; or a share amount field is "12abc"; or the Left over split is By percentage and the Left over percentages add up to 90
- **THEN** in each case the form has no "RESULT"

#### Scenario: By item

- **WHEN** Casey pays, the order of the people sharing is Taylor, Casey, Blake, the split is By item, "Wine"'s amount is "20", for Taylor and Casey, "Steak"'s amount is "15", only for Taylor, and the Left over split is In proportion
- **THEN** at the bottom of the form, below the items, "Add Item" and the Left over row, are, in order, "RESULT", "Taylor (You)", "$71.44", "Owes $71.44", "Casey", "$28.57", "Is Owed $71.44", "Blake", "$0.00", "Settled up"

#### Scenario: when By item cannot be calculated

- **WHEN** the split is By item, and the items' amounts add up to more than the form's amount; or an item's amount field is "12abc"
- **THEN** in the two cases the form has no "RESULT"

#### Scenario: a payer who pays 0

- **WHEN** the payers are Taylor and Casey, in that order, "0" is filled in "Casey paid", and only Blake shares
- **THEN** it is "Blake", "$100.01", "Owes $100.01", "Taylor (You)", "$0.00", "Is Owed $100.01", and there is no row for Casey

#### Scenario: when it cannot be calculated

- **WHEN** the amount is empty; or there is no payer; or there are no people sharing; or the amounts the payers pay do not add up to the form's amount (LEDGER-251.2); or the split is By percentage and the percentages add up to 90
- **THEN** in each case the form has no "RESULT"

#### Scenario: a personal expense

- **WHEN** "Split with others" is off, and the amount is "8.75"
- **THEN** the form has no "RESULT"

#### Scenario: yen

- **WHEN** the form's currency is JPY, the amount is "1000", Taylor pays, and the order of the people sharing is Taylor, Casey, Blake
- **THEN** it is "Taylor (You)", "¥334", "Is Owed ¥666", "Casey", "¥333", "Owes ¥333", "Blake", "¥333", "Owes ¥333"

#### Scenario: Edit Expense with a former member

- **WHEN** after Blake is removed from Brisbane, the Edit Expense of Dinner, 10001 USD, paid by Casey and split between Blake, Taylor and Casey in that order, is opened
- **THEN** it is "Blake", "$33.34", "Owes $33.34", "Taylor (You)", "$33.34", "Owes $33.34", "Casey", "$33.33", "Is Owed $66.68"

### Requirement: LEDGER-50.5 Changing the group puts the payer back to you and the people sharing back to everyone, and turning the switch off clears them

WHEN the user selects in Select Group a group other than the one on the form, including when no group was selected before, the mobile app SHALL make the payers only your member in this group, make the people sharing each current member of this group, with the order of the people sharing being Members' order (GROUPS-24.5), put the split back to Equally, discard the text in each percentage field (LEDGER-283.2), the text in each share amount field (LEDGER-291.1) and each item (LEDGER-300.1), put the Left over split back to Shared equally (LEDGER-293.2), with every person sharing sharing the Left over (LEDGER-294.1), and discard the text in each Left over percentage field (LEDGER-295.1); WHEN the user turns off "Split with others", the mobile app SHALL clear the selected group, the payers and the people sharing, and discard the split, the text in these fields, the items and the Left over settings as well; when the same group as on the form is selected in Select Group, the payers, their amount fields (LEDGER-249.1), the people sharing and their order, the split, the percentage fields, the share amount fields, the items and the Left over settings are all unchanged.

#### Scenario: selecting a group for the first time

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and on New Expense the switch is turned on and Brisbane is selected
- **THEN** it is "Paid by, Taylor (You)", "Split between, Everyone" and "Split, Equally"; in Who Paid? only Taylor (You) is marked as selected, and in Split Between all three are marked as selected

#### Scenario: tapping Add right after selecting a group

- **WHEN** the amount "100.01" and the title "Dinner" are entered, Brisbane is selected, and Add is tapped without touching the other fields
- **THEN** the payment is Taylor's 10001, and the shares are, in order, Taylor 3334, Casey 3334, Blake 3333

#### Scenario: changing the group

- **WHEN** Tokyo has Taylor and Casey; after, in Brisbane, the payer is changed to Casey, only Casey is left among the people sharing, the split is set to By percentage, and "100" is filled in "Casey percentage", "Group, Brisbane" is tapped and Tokyo is selected instead
- **THEN** it is "Group, Tokyo", "Paid by, Taylor (You)", "Split between, Everyone" and "Split, Equally"; when the split is then set to By percentage, "Taylor (You) percentage" and "Casey percentage" are empty

#### Scenario: changing the group under By amount

- **WHEN** Tokyo has Taylor and Casey; the amount is "100.01"; after, in Brisbane, the split is set to By amount, "10" is filled in "Casey amount", the Left over split is set to By percentage, and "100" is filled in "Casey percentage of left over", "Group, Brisbane" is tapped and Tokyo is selected instead, and then the split is set to By amount
- **THEN** after Tokyo is selected, it is "Split, Equally"; when By amount is set, "Taylor (You) amount" and "Casey amount" are empty, and it is "Left over $100.01, Shared equally" and "Between, Everyone"; when the Left over split is then set to By percentage, the two Left over percentage fields are empty

#### Scenario: selecting the same group under By amount

- **WHEN** the amount is "100.01"; after, in Brisbane, the split is set to By amount, "10" is filled in "Casey amount", and Blake is removed in Shared Between, "Group, Brisbane" is tapped and Brisbane is selected again
- **THEN** it is still "Split, By amount", "Casey amount" is still "10", and it is still "Left over $90.01, Shared equally" and "Between, 2 people"

#### Scenario: changing the group under By item

- **WHEN** Tokyo has Taylor and Casey; the amount is "100.01"; after, in Brisbane, the split is set to By item and an item named "Wine", with the amount "30", for Casey only, is added, "Group, Brisbane" is tapped and Tokyo is selected instead, and then the split is set to By item
- **THEN** after Tokyo is selected, it is "Split, Equally"; when By item is set, there are no items, and it is "Left over $100.01, Shared equally"

#### Scenario: selecting the same group under By item

- **WHEN** after that item is added in Brisbane in the same way, "Group, Brisbane" is tapped and Brisbane is selected again
- **THEN** it is still "Split, By item", "Item 1 name" is still "Wine", "Item 1 amount" is still "30", and it is still "For, Casey"

#### Scenario: turning off the switch and on again under By item

- **WHEN** after that item is added in Brisbane in the same way, the switch is turned off and on again, Brisbane is selected, and the split is set to By item
- **THEN** there are no items

#### Scenario: selecting the same group

- **WHEN** after, in Brisbane, the payers are Taylor and Casey, in that order, "60" is filled in "Casey paid", the people sharing are Casey and Taylor, in that order, the split is By percentage, and "30" and "70" are filled in, "Group, Brisbane" is tapped and Brisbane is selected again
- **THEN** it is still "Paid by, Taylor (You) and Casey", "Split between, 2 people" and "Split, By percentage", "Casey paid" is still "60", and the percentage fields are still, in order, Casey's "30" and Taylor's "70"

#### Scenario: turning off the switch and on again

- **WHEN** after Brisbane, the payer Casey, Casey as the only person sharing and the split By percentage are selected, the switch is turned off and on again
- **THEN** no group is marked as selected in Select Group; after Brisbane is selected, it is "Paid by, Taylor (You)", "Split between, Everyone" and "Split, Equally"

#### Scenario: you are not the group's first member

- **WHEN** this phone has joined, as Casey, the shared ledger Brisbane that Taylor created, Members lists Taylor, Casey (You) and Blake, in that order, and Brisbane is selected on New Expense
- **THEN** it is "Paid by, Casey (You)"; in Who Paid? only Casey (You) is marked as selected; the order of the people sharing is Taylor, Casey, Blake

### Requirement: LEDGER-51.2 Changing the category when the form's space changes

WHEN the form's space changes, the mobile app SHALL change the category on the form to the unarchived category in the new space with the same name as it (CATEGORIES-4.1), or to the new space's Uncategorized when the new space has no such category; while the category still follows the title (LEDGER-245.1), what is changed this way is the category for when the title matches no merchant, and the category on the form is then decided again in the new space by LEDGER-245.1.

#### Scenario: the category came from the title, and the new space does not have it

- **WHEN** Brisbane's Entertainment is renamed "Fun"; on New Expense the title "Netflix" is entered, the category button is "Category, Entertainment", and then the switch is turned on and Brisbane is selected
- **THEN** the category button is "Category, Food & Dining", Brisbane's Food & Dining, not Uncategorized

#### Scenario: a category with the same name

- **WHEN** Shopping is selected on New Expense, and then the switch is turned on and Brisbane is selected
- **THEN** the category button is "Category, Shopping"; after the payers and the people sharing are selected and Add is tapped, the expense stores the ID of Brisbane's Shopping

#### Scenario: names differing in case

- **WHEN** the personal space has "Gym", Brisbane has "GYM", and Gym is selected, then Brisbane
- **THEN** the category button is "Category, GYM"

#### Scenario: no category with the same name

- **WHEN** after the personal space's Gym is selected, Brisbane is selected, and Brisbane has no Gym
- **THEN** the category button is "Category, Uncategorized", and the ID stored is that of Brisbane's Uncategorized

#### Scenario: the category with the same name archived

- **WHEN** after Brisbane's Shopping is archived, Shopping is selected on New Expense, and then Brisbane
- **THEN** the category button is "Category, Uncategorized"

#### Scenario: changing the group

- **WHEN** "Flights" is added to Brisbane and to Tokyo, and after Flights is selected in Brisbane, Tokyo is selected instead
- **THEN** the category button is "Category, Flights", and the ID stored is that of Tokyo's Flights

#### Scenario: turning off the switch

- **WHEN** after Flights is selected in Brisbane, the switch is turned off, and the personal space has no Flights
- **THEN** the category button is "Category, Uncategorized", and the ID stored is that of the personal space's Uncategorized

### Requirement: LEDGER-52.3 Opening New Expense with a group's URL

WHEN New Expense is opened with `/expenses/new?groupId=<group ID>`, and this is the group ID of an unarchived group, the mobile app SHALL open it with "Split with others" on and this group selected, the payer your member in this group, the people sharing each current member of this group, and the split Equally (LEDGER-50.5); when this is no group's group ID, or the group is archived, it opens by LEDGER-14.3 and LEDGER-45.1, with the switch off.

#### Scenario: an unarchived group

- **WHEN** after Food & Dining is renamed "Meals" on Brisbane's Group Categories, it is opened with `/expenses/new?groupId=` followed by Brisbane's group ID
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

- **WHEN** Brisbane is selected, and Taylor is removed in Who Paid?
- **THEN** Add is disabled; after Taylor is then selected as a payer, Add can be tapped

#### Scenario: no people sharing

- **WHEN** Brisbane is selected, and everyone is removed in Split Between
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

- **WHEN** Brisbane has Taylor, Casey and Blake; the amount "100.01" and the title "Dinner" are entered, Casey pays, Blake, Taylor and Casey are selected to share, in that order, and Add is tapped
- **THEN** the form closes; a "Dinner" whose space is Brisbane is saved, 10001 USD, the payment is Casey's 10001, and the shares are, in order, Blake 3334, Taylor 3334, Casey 3333

#### Scenario: the payer not sharing

- **WHEN** Taylor pays, and Casey and Blake are selected to share, in that order
- **THEN** the payment is Taylor's 10001, and the shares are, in order, Casey 5001, Blake 5000

#### Scenario: you neither pay nor share

- **WHEN** Casey pays, and only Blake is selected to share
- **THEN** the expense is saved, and neither the payments nor the shares have Taylor

#### Scenario: two payers, neither filled in

- **WHEN** the amount is "100.01", the payers are Taylor and Casey, in that order, the two amount fields are empty, Blake is selected to share, and Add is tapped
- **THEN** the payments are, in order, Taylor's 5001 and Casey's 5000

#### Scenario: two payers, one filled in

- **WHEN** on the same form, "60" is filled in "Casey paid"
- **THEN** the payments are, in order, Taylor's 4001 and Casey's 6000

#### Scenario: a payer who pays 0 not recorded

- **WHEN** on the same form, "0" is filled in "Taylor (You) paid", and "Casey paid" is empty
- **THEN** the payments are only Casey's 10001

#### Scenario: another payer filling up the amount

- **WHEN** on the same form, "100.01" is filled in "Taylor (You) paid", and "Casey paid" is empty
- **THEN** the payments are only Taylor's 10001

#### Scenario: by percentage

- **WHEN** the amount is "100.01", Casey pays, the people sharing are Taylor and Casey, in that order, the split is By percentage, "70" and "30" are filled in, and Add is tapped
- **THEN** the payment is Casey's 10001, and the shares are, in order, Taylor 7001, Casey 3000

#### Scenario: by percentage, the extra goes to the largest remainder

- **WHEN** the amount is "1.11", the people sharing are Taylor and Casey, in that order, and "55" and "45" are filled in
- **THEN** the shares are, in order, Taylor 61, Casey 50

#### Scenario: a person at 0 percent recorded too

- **WHEN** the amount is "100.01", the people sharing are Taylor and Casey, in that order, "100" is filled in "Taylor (You) percentage", and "Casey percentage" is empty
- **THEN** the shares are, in order, Taylor 10001, Casey 0

#### Scenario: By amount, the Left over split evenly

- **WHEN** the amount is "100.01", Casey pays, the order of the people sharing is Taylor, Casey, Blake, the split is By amount, "20.01" is filled in "Taylor (You) amount", and Add is tapped
- **THEN** the payment is Casey's 10001, and the shares are, in order, Taylor 4668, Casey 2667, Blake 2666

#### Scenario: By amount, the Left over in proportion, a person with no amount recorded too

- **WHEN** on the same form, "20" is filled in "Taylor (You) amount" and "10" in "Casey amount", the Left over split is set to In proportion, and Add is tapped
- **THEN** the shares are, in order, Taylor 6667, Casey 3334, Blake 0

#### Scenario: By amount, filled up

- **WHEN** the amount is "100.01", the people sharing are Taylor and Casey, in that order, the split is By amount, "70.01" and "30" are filled in, and Add is tapped
- **THEN** the shares are, in order, Taylor 7001, Casey 3000

#### Scenario: By item

- **WHEN** the amount is "100.01", Casey pays, the order of the people sharing is Taylor, Casey, Blake, the split is By item, "Wine" has the amount "30.01" and is for Taylor and Casey, another item with no name has the amount "12" and is for everyone, and Add is tapped
- **THEN** the payment is Casey's 10001, and the shares are, in order, Taylor 3834, Casey 3834, Blake 2333

#### Scenario: By item, a person given nothing recorded too

- **WHEN** the amount is "100.01", the order of the people sharing is Taylor, Casey, Blake, the split is By item, one item has the amount "100.01" and is for Taylor and Casey, and Add is tapped
- **THEN** the shares are, in order, Taylor 5001, Casey 5000, Blake 0

#### Scenario: an amount smaller than the number of people

- **WHEN** the amount is "0.01", and Casey and Blake are selected to share, in that order
- **THEN** the shares are, in order, Casey 1, Blake 0

#### Scenario: tapping two times in a row

- **WHEN** Add is tapped two times in a row, the second time before saving finishes
- **THEN** only one more expense is added

### Requirement: LEDGER-55.5 Opening a group expense's Edit Expense

WHEN a group expense's Edit Expense is opened, the mobile app SHALL bring in this expense by LEDGER-16.1, with "Split with others" on and its group selected: the payers are, in the stored order, the people in its payments whose amount is not 0; the people sharing are, in the stored order, the people in its shares; the split is its split (LEDGER-287.4); when the split is By percentage, each percentage field brings in the number of that person's stored percentage, "0" brought in for 0 too; when the split is By amount, the share amount field of each person sharing with a stored amount brings in their stored amount turned into text by LEDGER-5.2, and the other people sharing's fields are empty; when the split is By item, each item is brought in in the stored order (LEDGER-287.4): its name field is its stored name, empty when it has none, its amount field is its stored amount turned into text by LEDGER-5.2, empty when the amount is 0, and the people it is for are those stored, or every person sharing when none are stored; under these two splits, the Left over split, who shares the Left over and each person's Left over percentage are those stored (LEDGER-287.4), and the Left over percentage fields bring in the stored numbers, "0" brought in for 0 too; what the stored split does not carry is the same as just after a group is selected (LEDGER-50.5): the other splits' fields are empty, there are no items when the split is not By item, every person sharing shares the Left over when who shares it is not stored, those fields are empty when no Left over percentages are stored, and the Left over split is Shared equally when the split is neither By amount nor By item; and disable the switch and "Group", so the group cannot be changed, and the expense cannot be made a personal expense. When this expense has no split (LEDGER-287.4), until the user selects an option in the Split list (LEDGER-282.3): while the form's amount and people sharing (in any order) are the same as what it stored when the form was opened, the form has no split; when either one differs, the form's split is Equally. When there are two or more payers, and the stored payments, leaving out those whose amount is 0, are the same as those calculated with every amount field empty (LEDGER-250.1), the fields are all empty; when they differ, each field brings in that payer's stored amount turned into text by LEDGER-5.2.

#### Scenario: bringing in

- **WHEN** the Edit Expense of Brisbane's "Dinner" is opened: Casey paid, and Blake, Taylor and Casey share it, in that order
- **THEN** the switch is on and disabled, "Group, Brisbane" is disabled, and it is "Paid by, Casey", "Split between, Everyone" and "Split, Equally"; in Split Between all three are marked as selected

#### Scenario: a member renamed

- **WHEN** after Casey is renamed "Cass", Dinner's Edit Expense is opened
- **THEN** it is "Paid by, Cass"

#### Scenario: two payers, split evenly

- **WHEN** the Edit Expense of an expense of 10001 USD whose payments are Casey's 5001 and Taylor's 5000, in that order, is opened
- **THEN** it is "Paid by, Casey and Taylor (You)"; "Casey paid" and "Taylor (You) paid" are empty, with the placeholders "50.01" and "50.00"

#### Scenario: two payers with assigned amounts

- **WHEN** the Edit Expense of an expense of 10001 USD whose payments are Taylor's 4001 and Casey's 6000, in that order, is opened
- **THEN** it is "Paid by, Taylor (You) and Casey"; "Taylor (You) paid" is "40.01", and "Casey paid" is "60.00"

#### Scenario: the category list

- **WHEN** the category list is opened on Dinner's Edit Expense
- **THEN** it lists Brisbane's categories

#### Scenario: a stored payment of 0

- **WHEN** the shared ledger's Dinner has had another phone's event applied that changed its payments to Casey's 10001 and Taylor's 0, in that order, and its Edit Expense is opened
- **THEN** it is "Paid by, Casey", there are no payer amount fields, and Save is disabled

#### Scenario: a stored payment of 0 between two payers

- **WHEN** the shared ledger's Dinner, 10001 USD, has had another phone's event applied that changed its payments to Casey's 5001, Blake's 0 and Taylor's 5000, in that order, and its Edit Expense is opened
- **THEN** it is "Paid by, Casey and Taylor (You)", the two fields are empty, with the placeholders Casey's "50.01" and Taylor's "50.00", and Save is disabled

#### Scenario: an expense split by percentage

- **WHEN** the Edit Expense of Dinner, 10001 USD, stored as By percentage, Taylor 70, Casey 30, is opened
- **THEN** it is "Split between, 2 people" and "Split, By percentage", "Taylor (You) percentage" is "70", "Casey percentage" is "30", there is no sentence of LEDGER-285.3, and Save is disabled

#### Scenario: a percentage of 0

- **WHEN** the Edit Expense of Dinner, stored as By percentage, Taylor 100, with Casey's field empty, is opened
- **THEN** "Taylor (You) percentage" is "100", "Casey percentage" is "0", and Save is disabled

#### Scenario: an expense split By amount

- **WHEN** the Edit Expense of Dinner, 10001 USD, stored as By amount, Taylor 20, Casey 10, Blake with no amount, the Left over In proportion, is opened
- **THEN** it is "Split between, Everyone" and "Split, By amount", "Taylor (You) amount" is "20.00", "Casey amount" is "10.00", "Blake amount" is empty, it is "Left over $70.01, In proportion", there is no "Between", and Save is disabled; when the split is set to By percentage, the three percentage fields are empty

#### Scenario: an expense split By amount, the Left over shared by only some

- **WHEN** the Edit Expense of Dinner, stored as By amount, Taylor 20, the Left over Shared equally between Casey and Blake, is opened
- **THEN** it is "Left over $80.01, Shared equally" and "Between, 2 people", Casey and Blake are marked as selected in Shared Between and Taylor (You) is not; Save is disabled

#### Scenario: an expense split By amount, the Left over by percentage

- **WHEN** the Edit Expense of Dinner, stored as By amount, Taylor 20, the Left over By percentage, Taylor 100, Casey 0, Blake 0, is opened
- **THEN** it is "Left over $80.01, By percentage", the three Left over percentage fields are, in order, "100", "0" and "0", there is no sentence of LEDGER-296.2, and Save is disabled

#### Scenario: an expense split By amount, filled up

- **WHEN** the Edit Expense of Dinner, 10001 USD, stored as By amount, Taylor 70.01, Casey 30, is opened; then the amount is changed to "110"
- **THEN** when it opens, the two fields are "70.01" and "30.00", there is no Left over row, and Save is disabled; after the amount is changed, it is "Left over $9.99, Shared equally" and "Between, Everyone"

#### Scenario: an expense split By item

- **WHEN** the Edit Expense of Dinner, 10001 USD, stored as By item, "Wine" 30.01 for Taylor and Casey, another item with no name, 12, for everyone, the Left over In proportion, is opened
- **THEN** it is "Split between, Everyone" and "Split, By item"; "Item 1 name" is "Wine", "Item 1 amount" is "30.01", and it is "For, Taylor (You) and Casey"; "Item 2 name" is empty, with the placeholder "Item 2", "Item 2 amount" is "12.00", and it is "For, Everyone"; it is "Left over $58.00, In proportion", there is no "Between", and Save is disabled; when the split is set to By amount, the three share amount fields are empty, and it is still "Left over $100.01, In proportion"

#### Scenario: an expense split By item, the Left over shared by only some

- **WHEN** the Edit Expense of Dinner, stored as By item, "Wine" 20 for Taylor only, the Left over Shared equally between Casey and Blake, is opened
- **THEN** it is "For, Taylor (You)", "Left over $80.01, Shared equally" and "Between, 2 people", Casey and Blake are marked as selected in Shared Between and Taylor (You) is not; Save is disabled

#### Scenario: an expense split By item, a named item whose amount is 0

- **WHEN** the Edit Expense of Dinner, stored as By item, "Bread" with no amount, "Wine" 20, is opened
- **THEN** "Item 1 name" is "Bread", and "Item 1 amount" is empty; "Item 2 amount" is "20.00"; Save is disabled

#### Scenario: an expense split By item, the items adding up to exactly the amount

- **WHEN** the Edit Expense of Dinner, 10001 USD, stored as By item, "Wine" 70.01, "Steak" 30, is opened; then the amount is changed to "110"
- **THEN** when it opens, the amounts of the two items are "70.01" and "30.00", there is no Left over row, and Save is disabled; after the amount is changed, it is "Left over $9.99, Shared equally" and "Between, Everyone"

#### Scenario: an expense with no split

- **WHEN** the shared ledger's Dinner, 10001 USD, has had another phone's event applied that changed its shares to Taylor's 7001 and Casey's 3000, in that order, this phone has no stored split for it, and its Edit Expense is opened
- **THEN** it is "Split, not selected", there are no percentage fields and no share amount fields, and Save is disabled

### Requirement: LEDGER-56.8 Tapping Save saves the changes to a group expense

WHEN the user taps Save on a group expense's Edit Expense, the mobile app SHALL update the title, note, amount, category and date by LEDGER-21.2's rules, keep its ID, currency and group, change the payments to the amount each payer paid and the shares to each person sharing's share (LEDGER-284.5), each written as in LEDGER-54.3, and then close the form. For an expense of a group that is not a shared ledger, when the form has a split, the stored split is replaced with the form's split (LEDGER-287.4), and when the form has no split (LEDGER-55.5), the stored split is unchanged. For an expense that was already a shared ledger's when the form was opened (sync), only the values the form is to save that differ from the values stored when the form was opened are updated, and the others keep their stored values (SYNC-23.5): the amount, payments, shares and split count as one, the money unit; payments are compared without the stored payments whose amount is 0, and splits are compared on what LEDGER-59.5 names (the split, and the percentages, share amounts, items and Left over settings saving stores with it), so when only the split or the numbers stored with it changed and every share is unchanged, the money unit also counts as different, and the whole unit is updated together and written into the event (SYNC-23.5). When the money unit is updated, the expense's split is the form's split, and when the form has no split, the expense has no split. When the money unit is not different, the amount, payments, shares and the expense's split all keep the stored ones, and the form's are not saved: when another phone changed the money unit to another value while the form was open, what stays is the unit it changed to and the split that unit gives (LEDGER-288.3); the same holds for an expense with no split (LEDGER-287.4): when the user did not change the money unit, saving does not add a split to it, nor recalculate its shares. When the money unit is updated, the currency is the form's currency (LEDGER-16.1), even when another phone changed the expense's currency while the form was open.

#### Scenario: only the amount changed

- **WHEN** on Dinner, 10001 USD, paid by Casey, with the shares Blake, Taylor, Casey, in that order, the amount is changed to "100.00", and then Save is tapped
- **THEN** the payment is Casey's 10000, and the shares are, in order, Blake 3334, Taylor 3333, Casey 3333

#### Scenario: changing the payer

- **WHEN** the payer is changed to Taylor, and then Save is tapped
- **THEN** the payment is Taylor's 10001, and the shares are unchanged

#### Scenario: one more payer

- **WHEN** on Dinner, 10001 USD, paid by Casey, Taylor is also selected in Who Paid?, and then Save is tapped
- **THEN** the payments are, in order, Casey's 5001 and Taylor's 5000, and the shares are unchanged

#### Scenario: only the amount changed on an expense two payers paid evenly

- **WHEN** on Dinner, whose payments are, in order, Casey's 5001 and Taylor's 5000, the amount is changed to "90", and then Save is tapped
- **THEN** the payments are, in order, Casey's 4500 and Taylor's 4500

#### Scenario: one person's amount changed on an expense with assigned amounts

- **WHEN** on Dinner, whose payments are, in order, Taylor's 4001 and Casey's 6000, "Taylor (You) paid" is changed to "45.01" and "Casey paid" to "55", and then Save is tapped
- **THEN** the payments are, in order, Taylor's 4501 and Casey's 5500

#### Scenario: a newly selected person goes last

- **WHEN** on an expense of 10001 USD with the shares Blake and Taylor, in that order, Casey is also selected, and then Save is tapped
- **THEN** the shares are, in order, Blake 3334, Taylor 3334, Casey 3333

#### Scenario: removing and selecting again

- **WHEN** with the shares Blake, Taylor, Casey, in that order, Blake is removed and selected again, the title is changed to "Supper", and then Save is tapped
- **THEN** the shares are, in order, Taylor 3334, Casey 3334, Blake 3333

#### Scenario: a shared ledger expense changed by another phone while the form is open

- **WHEN** Brisbane is a shared ledger, and while Dinner's Edit Expense is open, another phone's event is applied that changes the note to "Window seat" and the amount to 90.00; the title on the form is changed to "Supper", and then Save is tapped
- **THEN** the form closes; Dinner's title is "Supper", its note "Window seat", its amount 9000, and its payment Casey's 9000: the amount and the note the form did not change were not saved back

#### Scenario: another phone changed the currency while the form is open

- **WHEN** Brisbane is a shared ledger, and while the Edit Expense of Dinner, 100.01 USD, is open, another phone's event is applied that changes the amount to 9000 JPY; the amount on the form is changed to "120.00", and then Save is tapped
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
- **THEN** the form closes, and the event written carries only the money unit, with the shares unchanged and the split By percentage, 50 and 50 (SYNC-23.5); when it is opened again, it is "Split, By percentage", and the fields are "50" and "50"

#### Scenario: changed to By amount

- **WHEN** on Dinner, 10001 USD, with the shares Taylor 5001 and Casey 5000, in that order, the split is set to By amount, "20.01" is filled in "Taylor (You) amount", and then Save is tapped
- **THEN** the shares are, in order, Taylor 6001, Casey 4000; when its Edit Expense is opened again, it is "Split, By amount", "Taylor (You) amount" is "20.01", "Casey amount" is empty, and it is "Left over $80.00, Shared equally"

#### Scenario: only the amount changed on an expense split By amount

- **WHEN** on Dinner, 10001 USD, saved as By amount, Taylor 20, Casey 10, Blake with no amount and the Left over In proportion, the amount is changed to "90", and then Save is tapped
- **THEN** the shares are, in order, Taylor 6000, Casey 3000, Blake 0; when it is opened again, the two fields are still "20.00" and "10.00", and it is "Left over $60.00, In proportion"

#### Scenario: only changed to By amount, the shares unchanged

- **WHEN** Brisbane is a shared ledger; on Dinner, 10000 USD, with the shares Taylor 5000 and Casey 5000, in that order, the split is set to By amount, "50" and "50" are filled in, and then Save is tapped
- **THEN** the form closes, and the event written carries only the money unit, with the shares unchanged and the split By amount, its two rows 5000 and 5000; when it is opened again, it is "Split, By amount", and the fields are "50.00" and "50.00"

#### Scenario: only the Left over split changed, the shares unchanged

- **WHEN** Brisbane is a shared ledger; Dinner, 10000 USD, is saved as By amount, Taylor 20, Casey 20, the Left over Shared equally, with the shares Taylor 5000 and Casey 5000, in that order; the Left over split is set to In proportion, and then Save is tapped
- **THEN** Save can be tapped; the form closes, the event written carries only the money unit, the shares are unchanged, and the split's rest is in proportion; when it is opened again, it is "Left over $60.00, In proportion"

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
- **THEN** the form closes, the event written carries only the money unit, the shares are unchanged, and the split has two rows, each 2000; when it is opened again, there are two items, each with the amount "20.00"

#### Scenario: stored shares not even, only the title changed

- **WHEN** a shared ledger's Dinner, 10001 USD, has had another phone's event applied that changes the shares to Taylor's 7001 and Casey's 3000, in that order, and this phone has not stored its split; on its Edit Expense, only the title is changed to "Supper", and then Save is tapped
- **THEN** the event written carries only the title, and the stored shares are still, in order, Taylor's 7001 and Casey's 3000; when it is opened again, it is still "Split, not selected"

#### Scenario: stored shares not even, only the payer changed

- **WHEN** on the same Dinner, only the payer is changed to Taylor on Edit Expense, and then Save is tapped
- **THEN** the event written carries the money unit, the payment is Taylor's 10001, and the shares are still, in order, Taylor's 7001 and Casey's 3000

#### Scenario: stored shares not even, the amount changed

- **WHEN** on the same Dinner, the amount is changed to "90" on Edit Expense, and then Save is tapped
- **THEN** the shares are, in order, Taylor 4500, Casey 4500; when it is opened again, it is "Split, Equally"

#### Scenario: only the percentages changed, the shares unchanged

- **WHEN** Brisbane is a shared ledger; on Dinner, 1 USD, saved as By percentage, Taylor 70, Casey 30, with the shares Taylor 1 and Casey 0, in that order, the two fields are changed to "80" and "20", and then Save is tapped
- **THEN** Save can be tapped; the form closes, the event written carries only the money unit, the shares are unchanged, and the split's percentages are 80 and 20; when it is opened again, the fields are "80" and "20"

#### Scenario: another phone changed the shares while the form is open, only the title changed

- **WHEN** Brisbane is a shared ledger, and while the Edit Expense of Dinner, 10001 USD, saved as By percentage, Taylor 70, Casey 30, is open, another phone's event is applied that changes the shares to Taylor's 5001 and Casey's 5000, in that order; the title on the form is changed to "Supper", and then Save is tapped
- **THEN** the event written carries only the title, and the shares are still, in order, Taylor 5001, Casey 5000; when it is opened again, it is "Split, Equally", and when the split is set to By percentage, the two fields are both empty

#### Scenario: another phone changed the amount while the form is open, the form has no split, only the title changed

- **WHEN** a shared ledger's Dinner, 10001 USD, has the stored shares Taylor's 7001 and Casey's 3000, in that order, and this phone has not stored its split; while its Edit Expense is open, another phone's event is applied that changes the amount to 9000 and the shares to Taylor 4500 and Casey 4500, and then Manage Categories is opened and closed, and the form rereads this expense
- **THEN** the form is still "Split, not selected", the shares in RESULT are still $70.01 and $30.00, and Save cannot be tapped; after the title is changed to "Supper" and Save is tapped, the event written carries only the title, the stored amount is still 9000, and the shares are still, in order, Taylor 4500, Casey 4500

#### Scenario: another phone changed only the payer while the form is open, only the title changed

- **WHEN** Brisbane is a shared ledger, and while the Edit Expense of Dinner, 10001 USD, saved as By percentage, Taylor 70, Casey 30, paid by Casey, is open, another phone's event is applied that changes the money unit to 10001 USD, Taylor paying 10001, and the shares still Taylor 7001, Casey 3000, in that order; the title is changed to "Supper", and then Save is tapped
- **THEN** the event written carries only the title, the stored payer is Taylor, and the shares are still, in order, Taylor 7001, Casey 3000; when it is opened again, it is "Split, not selected"

#### Scenario: another phone removed the split while the form is open, only the title changed

- **WHEN** while the same Dinner's Edit Expense is open, another phone's event is applied that changes the money unit to one whose amount, currency, payments and shares are all the same as the stored ones, carrying no split; the title is changed to "Supper", and then Save is tapped
- **THEN** the event written carries only the title, and the shares are still, in order, Taylor 7001, Casey 3000; when it is opened again, it is "Split, not selected"

#### Scenario: another phone changed the split while the form is open, only the title changed

- **WHEN** while the same Dinner's Edit Expense is open, another phone's event is applied that changes the money unit to one whose amount, currency, payments and shares are all the same as the stored ones, carrying the split By amount, Taylor 70.01, Casey 30; the title is changed to "Supper", and then Save is tapped
- **THEN** the event written carries only the title, and the shares are still, in order, Taylor 7001, Casey 3000; when it is opened again, it is "Split, By amount", and the fields are "70.01" and "30.00"

#### Scenario: another phone changed the money unit while the form is open, and this save changes the amount

- **WHEN** while the same Dinner's Edit Expense is open, another phone's event is applied that changes the money unit to 9000 USD, Casey paying 9000, and the shares Taylor 4500, Casey 4500, in that order; the amount on the form is changed to "120.00", and then Save is tapped
- **THEN** the event written carries the money unit: the amount is 12000, the payment is Casey's 12000, and the shares are, in order, Taylor 8400, Casey 3600; when it is opened again, it is "Split, By percentage", and the fields are "70" and "30"

#### Scenario: a group that is not a shared ledger, only the split changed

- **WHEN** Tokyo is not a shared ledger; on its Dinner, 10000 USD, with the shares Taylor 5000 and Dana 5000, in that order, the split is set to By percentage, "50" and "50" are filled in, and then Save is tapped
- **THEN** the form closes, no event is written, and the shares are unchanged; when it is opened again, it is "Split, By percentage", and the fields are "50" and "50"

### Requirement: LEDGER-57.2 Changing a personal expense into a group expense

WHEN the user turns on "Split with others" on a personal expense's Edit Expense, selects the group, payers, people sharing and split, and taps Save, the mobile app SHALL save this expense, by LEDGER-56.8's rules, as an expense belonging to the selected group, with each person sharing's share the form calculates as the shares (LEDGER-284.5), keep its ID and currency, and then close the form.

#### Scenario: changed into a group expense

- **WHEN** "Coffee run", 875 USD, is changed into a Brisbane expense paid by Taylor, with the people sharing Taylor and Casey, in that order, and Save is tapped
- **THEN** there is still only this one expense, its ID is unchanged, its space is Brisbane, the payment is Taylor's 875, the shares are, in order, Taylor 438, Casey 437, and the category is Brisbane's Food & Dining

#### Scenario: by percentage

- **WHEN** on the same form, the split is set to By percentage, "70" and "30" are filled in, and Save is tapped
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

- **WHEN** after relaunching, Dinner's amount is changed to "100.00", and Save is tapped
- **THEN** the shares are, in order, Blake 3334, Taylor 3333, Casey 3333

### Requirement: LEDGER-287.4 Stores the split

The mobile app SHALL keep in the local data a group expense's split, storing only the kind selected on the form and the numbers that go with it: when the split is By percentage, with each person sharing's percentage; when the split is By amount, with the amounts of the people sharing whose share amount is greater than 0 (LEDGER-291.1) and the Left over settings; when the split is By item, with the items (LEDGER-300.1) and the Left over settings, the items in the form's order, each with its name, its amount and the people it is for (LEDGER-301.1), where an item with no name stores no name, an item for every person sharing stores no people of its own, and an item with no name whose amount is 0 is not stored. The Left over settings are the Left over split (LEDGER-293.2), with, when it is Shared equally, the people sharing the Left over (LEDGER-294.1), no people stored when every person sharing shares it, and, when it is By percentage, each person sharing's Left over percentage (LEDGER-295.1); when, at saving, the assigned amounts add up to the expense's amount and nothing is left over, the Left over split stored is Shared equally, shared by everyone, whatever the form still holds. What is not selected is not stored: an expense saved as Equally keeps no numbers typed in the percentage fields and share amount fields, and no items; one saved as By percentage keeps no share amounts, items or Left over settings; one saved as By amount keeps no By percentage percentages and no items; one saved as By item keeps no By percentage percentages and no share amounts; nor are the people and percentages of the Left over splits not selected kept; for a person sharing whose share amount is 0, "0" filled in is the same as left empty, and neither stores an amount. After the app is relaunched, Edit Expense (LEDGER-55.5) and the details screen (LEDGER-66.6) follow the stored split. A group expense with no stored split has the split Equally when its stored shares are the result of splitting its amount evenly by LEDGER-6.1 in the order of the people sharing; when they are not, it has no split: the details screen does not say how it was split (LEDGER-66.6), and Edit Expense follows LEDGER-55.5. For a group that is not a shared ledger, the split is stored only on this phone. A shared ledger expense's split is synced to the other members (sync): when this phone saves, it writes the split, with its percentages, share amounts, items and Left over settings, into the event's money unit (SYNC-22.3, SYNC-23.5, SYNC-435.1), and it also records it when the group becomes a shared ledger (SYNC-436.1), with Equally not written; on every phone, the expense's split is the one its money unit gives (SYNC-391.2), so the other members' phones show the same split and the same numbers on Edit Expense and the details screen, and the other members can go on changing it; when the money unit received carries no split, whether its shares are the result of an even split decides it, as above.

#### Scenario: relaunching

- **WHEN** Dinner is saved as By percentage, Taylor 70, Casey 30, the app is relaunched, and its Edit Expense is opened
- **THEN** it is "Split, By percentage", and the fields are "70" and "30"

#### Scenario: only the kind selected is stored

- **WHEN** on New Expense, the split is set to By percentage, "70" and "30" are filled in, Equally is selected again, and Add is tapped; then this expense's Edit Expense is opened
- **THEN** the shares are, in order, Taylor 5001, Casey 5000; it is "Split, Equally", and when the split is set to By percentage, the two fields are both empty

#### Scenario: shared ledger

- **WHEN** Brisbane is a shared ledger, and Dinner, 10001 USD, By percentage, Taylor 70, Casey 30, paid by Casey, is added
- **THEN** in the event written, the shares are, in order, Taylor 7001, Casey 3000, and the money unit carries the split: the way By percentage, the people sharing Taylor and Casey, in that order, and the percentages 70 and 30 (SYNC-435.1)

#### Scenario: By amount, relaunching

- **WHEN** Dinner, 10001 USD, is saved as By amount, Taylor 20, Casey 10, Blake not filled in, and the Left over Shared equally, shared by Casey and Blake; the app is relaunched, and its Edit Expense is opened
- **THEN** it is "Split, By amount", the three fields are, in order, "20.00", "10.00" and empty, and it is "Left over $70.01, Shared equally" and "Between, 2 people"

#### Scenario: By amount, only the Left over split selected is stored

- **WHEN** on New Expense, the split is set to By amount, "20" is filled in "Taylor (You) amount", Blake is removed in Shared Between, the Left over split is set to By percentage with "50", "30" and "20" filled in, and then set to In proportion, and Add is tapped; then this expense's Edit Expense is opened
- **THEN** it is "Left over $80.01, In proportion"; when the Left over split is set to Shared equally, it is "Between, Everyone", and when it is set to By percentage, the three Left over percentage fields are all empty

#### Scenario: By amount, no Left over settings kept when filled up

- **WHEN** the amount is "100.01", the people sharing are Taylor and Casey, in that order, and the split is By amount; "70.01" is filled in "Taylor (You) amount", the Left over split is set to In proportion, then "30" is filled in "Casey amount", and Add is tapped; then this expense's Edit Expense is opened, and the amount is changed to "110"
- **THEN** it is "Left over $9.99, Shared equally" and "Between, Everyone"

#### Scenario: By amount, 0 filled in is the same as empty

- **WHEN** on New Expense, the split is set to By amount, "20" is filled in "Taylor (You) amount" and "0" in "Casey amount", and Add is tapped; then this expense's Edit Expense is opened
- **THEN** "Taylor (You) amount" is "20.00", and "Casey amount" is empty

#### Scenario: By amount, shared ledger

- **WHEN** Brisbane is a shared ledger, and Dinner, 10001 USD, By amount, Taylor 70.01, Casey 30, paid by Casey, is added
- **THEN** in the event written, the shares are, in order, Taylor 7001, Casey 3000, and the money unit carries the split: the way By amount, the rows, in order, 7001 for Taylor and 3000 for Casey, and the rest split evenly, with no one listed

#### Scenario: By item, relaunching

- **WHEN** Dinner, 10001 USD, is saved as By item, with "Wine" 30.01 for Taylor and Casey, another item with no name, 12, for everyone, and the Left over In proportion; the app is relaunched, and its Edit Expense is opened
- **THEN** it is "Split, By item"; the first item is "Wine", "30.01" and "For, Taylor (You) and Casey", and the second's name field is empty, its amount is "12.00", and it is "For, Everyone"; it is "Left over $58.00, In proportion"

#### Scenario: By item, items not filled in are not stored

- **WHEN** on New Expense, the split is set to By item, three items are added, "20" is filled in only the second's amount field, and Add is tapped; then this expense's Edit Expense is opened
- **THEN** there is only one item; "Item 1 name" is empty, and "Item 1 amount" is "20.00"

#### Scenario: By item, an item with a name and no amount is stored too

- **WHEN** on New Expense, the split is set to By item, an item with the name "Bread" and the amount left empty is added, then an item with the amount "0" and no name, and Add is tapped; then this expense's Edit Expense is opened
- **THEN** there is only one item; "Item 1 name" is "Bread", and "Item 1 amount" is empty

#### Scenario: By item, only the kind selected is stored

- **WHEN** on New Expense, the split is set to By item, an item whose amount is "30" is added, Equally is selected again, and Add is tapped; then this expense's Edit Expense is opened
- **THEN** it is "Split, Equally", and when the split is set to By item, there are no items

#### Scenario: By item, no Left over settings kept when the items use up the amount

- **WHEN** the amount is "100.01", and the split is By item; an item whose amount is "70.01" is added, the Left over split is set to In proportion, then an item whose amount is "30" is added, and Add is tapped; then this expense's Edit Expense is opened, and the amount is changed to "110"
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

- **WHEN** for the same Dinner, the event applied is another phone's that changes the payer to Taylor, with the shares and the split the same as this phone wrote
- **THEN** HOW IT WAS SPLIT on the details screen is still "By percentage", "70%" and "30%"; Edit Expense is still "Split, By percentage", and the fields are "70" and "30"

#### Scenario: an expense split By amount, another phone changed only the payer, carrying no split

- **WHEN** Brisbane is a shared ledger; after this phone saves Dinner, 10001 USD, as By amount, Taylor 70.01, Casey 30, paid by Casey, another phone's event is applied that changes the money unit to 10001 USD, Taylor paying 10001, and the shares still Taylor 7001, Casey 3000, in that order, carrying no split
- **THEN** the details screen has no "HOW IT WAS SPLIT"; Edit Expense is "Split, not selected", with no share amount fields; when the split is set to By amount, the two fields are both empty

#### Scenario: an expense split By item, another phone changed the amount

- **WHEN** Brisbane is a shared ledger; after this phone saves Dinner, 10001 USD, as By item, "Wine" 70.01 for Taylor only and "Steak" 30 for Casey only, another phone's event is applied that changes the money unit to 9000 USD, Casey paying 9000, and the shares Taylor 4500, Casey 4500, in that order, carrying no split
- **THEN** HOW IT WAS SPLIT on the details screen is "Split" and "Equally", with no "Wine" or "Steak"; its Edit Expense is "Split, Equally", and when the split is set to By item, there are no items

#### Scenario: another phone changed only the split

- **WHEN** for that Dinner saved as By percentage, Taylor 70, Casey 30, the event applied is another phone's that changes the money unit to one whose amount, currency, payments and shares are all the same as the stored ones (10001 USD, Casey paying 10001, the shares Taylor 7001, Casey 3000, in that order), and the split it carries is the way By amount, the rows 7001 for Taylor and 3000 for Casey, and the rest split evenly, with no one listed
- **THEN** SPLIT on the details screen is still "$70.01" and "$30.00", and HOW IT WAS SPLIT is "Split", "By amount", "Taylor (You)", "$70.01", "Casey", "$30.00", with no percentages; Edit Expense is "Split, By amount", the fields are "70.01" and "30.00", and when the split is set to By percentage, the two fields are both empty

#### Scenario: another phone only removed the split

- **WHEN** for the same Dinner, the event applied is another phone's that changes the money unit to one whose amount, currency, payments and shares are all the same as the stored ones, carrying no split
- **THEN** the details screen has no "HOW IT WAS SPLIT", and SPLIT is still "$70.01" and "$30.00"; Edit Expense is "Split, not selected"

#### Scenario: another phone changed only the title

- **WHEN** for the same Dinner, the event applied is another phone's that changes the title to "Supper"
- **THEN** HOW IT WAS SPLIT on the details screen is still By percentage, and Edit Expense is still "Split, By percentage", with the fields "70" and "30"

#### Scenario: this phone's own event

- **WHEN** for the same Dinner, after this phone writes its event and uploads it, it receives the same event back
- **THEN** Edit Expense is still "Split, By percentage", and the fields are "70" and "30"

#### Scenario: another phone's money unit is older

- **WHEN** for the same Dinner, an event another phone wrote before this phone saved, changing the amount to 90.00, is applied, and after the merge the money unit is still this phone's
- **THEN** the shares are still, in order, Taylor 7001, Casey 3000, and Edit Expense is still "Split, By percentage", with the fields "70" and "30"

#### Scenario: a snapshot

- **WHEN** for the same Dinner, this phone applies a snapshot in which its money unit is 9000 USD, written by another phone, with the shares Taylor 6000, Casey 3000, in that order; or the same unit also carries the split By amount, Taylor 60, Casey 30
- **THEN** in the former, the details screen has no "HOW IT WAS SPLIT", and Edit Expense is "Split, not selected"; in the latter, Edit Expense is "Split, By amount", and the fields are "60.00" and "30.00"

#### Scenario: rolling back a rejected change

- **WHEN** this phone saves Dinner, 10001 USD, as By percentage, Taylor 70, Casey 30, and the event has been uploaded; then the percentages are changed to "60" and "40" and saved, and this change is rejected and rolled back (SYNC-351.1)
- **THEN** the shares are again, in order, Taylor 7001, Casey 3000; HOW IT WAS SPLIT on the details screen is again "By percentage", "70%" and "30%", and Edit Expense is "Split, By percentage", with the fields "70" and "30"

#### Scenario: Use Mine

- **WHEN** you saved Dinner as By percentage, Taylor 70, Casey 30; afterwards an event from another phone that had not seen it, changing the amount to 90.00, is applied, and "Use Mine" is tapped on the details screen
- **THEN** before the tap, HOW IT WAS SPLIT on the details screen is "Split" and "Equally"; after the tap, the shares are again, in order, Taylor 7001, Casey 3000, HOW IT WAS SPLIT is "By percentage", "70%" and "30%", and Edit Expense is "Split, By percentage", with the fields "70" and "30"

#### Scenario: saved once while it needs review, then Use Mine

- **WHEN** you saved Dinner, 10001 USD, split evenly between Blake, Taylor and Casey, as By percentage, Blake 50, Taylor 25, Casey 25; afterwards an event from another phone that had not seen it, changing the amount to 90.00, 3000 each, is applied; on Edit Expense ("Split, Equally"), only the title is changed to "Supper" and Save is tapped, and then "Use Mine" is tapped on the details screen
- **THEN** the shares are again, in order, Blake 5001, Taylor 2500, Casey 2500, Edit Expense is "Split, By percentage", the fields are "50", "25" and "25", and the shares in RESULT are "$50.01", "$25.00" and "$25.00"

#### Scenario: a split this app did not write

- **WHEN** for that Dinner saved as By percentage, Taylor 70, Casey 30, the event applied is another phone's that changes the money unit to one whose amount, currency, payments and shares are all the same as the stored ones, carrying a split with the way Equally
- **THEN** the details screen has no "HOW IT WAS SPLIT", Edit Expense is "Split, not selected", and the shares in RESULT are still "$70.01" and "$30.00"

### Requirement: LEDGER-59.5 The split fields are form fields too

The mobile app SHALL count the form as having changes (LEDGER-20.1, 23.1, 24.1) when any one of these differs from when the form was opened: "Split with others", the group, the payers (in any order), the amount any payer pays (LEDGER-250.1), the people sharing (in any order), the share of any person sharing (LEDGER-284.5), the split (no split and Equally count as different too), any person sharing's percentage when the split is By percentage (LEDGER-283.2), and, when the split is By amount or By item, anything saving stores with it (LEDGER-287.4: under By amount, anyone's share amount; under By item, how many items are stored and any item's name, amount or the people it is for; the Left over split; who shares the Left over when it is Shared equally; anyone's Left over percentage when it is By percentage); it also counts when a payer's field has text that is not an amount filled in (LEDGER-249.1), when the split is By percentage and a percentage field has text that is not a percentage filled in, and when the split is By amount and a share amount field has text that is not an amount filled in (LEDGER-291.1), the split is By item and an item's amount field has text that is not an amount filled in (LEDGER-300.1), or a Left over percentage field shown has text that is not a percentage filled in (LEDGER-295.1); and, while the expense is being saved, make the switch, "Group", "Paid by", the payers' amount fields (LEDGER-249.1), "Split between", "Split", the percentage fields, the share amount fields, each item's "Remove item", name field, amount field and "For", "Add Item", the Left over row, "Between" and the Left over percentage fields unusable, as the other fields are (LEDGER-25.1). When the split is not By percentage, text left in the percentage fields is not counted as a change; when the split is not By amount, text left in the share amount fields is not counted, when the split is not By item, items left are not counted, and when it is neither of the two, the Left over settings left are not counted either; when the split is By item, an item with no name whose amount is 0 is not stored by saving (LEDGER-287.4), and adding or removing such an item is not counted, nor is an item's name that differs only in leading and trailing spaces; the Left over settings left while the Left over row is not shown, and the people and percentages left for a Left over split not selected, are not stored by saving (LEDGER-287.4), and are not counted either.

#### Scenario: only the switch turned on

- **WHEN** on New Expense, only "Split with others" is turned on, with no group selected, and then the form's Cancel is tapped
- **THEN** "Discard Changes?" shows

#### Scenario: turned on and off again

- **WHEN** the switch is turned on, Brisbane is selected, the switch is turned off, and then Cancel is tapped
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

- **WHEN** after a group, two payers and the people sharing are selected, Add is tapped, and saving has not finished
- **THEN** the switch, "Group", "Paid by", the two payers' amount fields, "Split between" and "Split" cannot be used; when the split is By percentage, the percentage fields cannot be used either

#### Scenario: the order of the payers changed, what each pays unchanged

- **WHEN** on the Edit Expense of Dinner, 10000 USD, whose payments are Casey's 5000 and Taylor's 5000, in that order, Casey is removed in Who Paid? and Casey is selected again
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

- **WHEN** on the Edit Expense of the same Dinner, "Taylor (You) amount" is changed to "20", and "0" is filled in "Blake amount"
- **THEN** Save is disabled, and tapping Cancel closes the form right away

#### Scenario: only the Left over split or who shares it changed

- **WHEN** on the Edit Expense of the same Dinner, the Left over split is set to In proportion; or, with it left as it is, Blake is removed in Shared Between
- **THEN** in each of the two cases Save can be tapped; after Shared equally is selected again, or Blake is selected again, Save is disabled

#### Scenario: what a Left over split not selected leaves is not counted

- **WHEN** on the Edit Expense of the same Dinner, the Left over split is set to By percentage, "100" is filled in "Taylor (You) percentage of left over", and then Shared equally is selected again
- **THEN** once By percentage is selected and filled in, Save can be tapped; after Shared equally is selected again, Save is disabled

#### Scenario: not an amount in a share amount field

- **WHEN** on the Edit Expense of the same Dinner, the only change is "12abc" filled in "Blake amount", and Cancel is tapped
- **THEN** Save is disabled, and "Discard Changes?" shows

#### Scenario: only an item's name changed

- **WHEN** on the Edit Expense of Dinner, 10001 USD, saved as By item, "Wine" 30.01 for Taylor and Casey, with the Left over Shared equally, "Item 1 name" is changed to "Red wine"
- **THEN** Save can be tapped; after it is changed back to "Wine", or changed to " Wine ", Save is disabled

#### Scenario: only an item's amount or whom it is for changed

- **WHEN** on the Edit Expense of the same Dinner, "Item 1 amount" is changed to "30"; or, with it left as it is, Casey is removed in Who Shares It?
- **THEN** in each of the two cases Save can be tapped; after it is changed back to "30.01", or Casey is selected again, Save is disabled

#### Scenario: an item's amount written differently, the same amount

- **WHEN** on the Edit Expense of the same Dinner, "Item 1 amount" is changed to "３０.０１"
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

- **WHEN** with the split By item and one item, Add is tapped, and saving has not finished
- **THEN** "Remove item 1", "Item 1 name", "Item 1 amount", "For", "Add Item", the Left over row and "Between" cannot be used

#### Scenario: while saving under By amount

- **WHEN** with the split By amount and the Left over split Shared equally, or By percentage, Add is tapped, and saving has not finished
- **THEN** the share amount fields, the Left over row and "Between" cannot be used; when the Left over split is By percentage, the Left over percentage fields cannot be used either

### Requirement: LEDGER-60.6 The amount and split cannot be changed when there is a former member

WHILE Edit Expense is open, and, when it was opened, the payers or people sharing of the group expense it edits included a former member, the mobile app SHALL disable the amount field, "Paid by", the payers' amount fields (LEDGER-249.1), "Split between", "Split", the percentage fields (LEDGER-283.2), the share amount fields (LEDGER-291.1), each item's "Remove item", name field, amount field and "For" (LEDGER-300.1, LEDGER-301.1), "Add Item", the Left over row (LEDGER-293.2), "Between" (LEDGER-294.1) and the Left over percentage fields (LEDGER-295.1), show "Someone in this expense was removed from this group, so its amount and split can't be changed here. Other details can still be saved." below the amount field, and, when Save is tapped, leave the payments, the shares and the stored split all unchanged; the title, category, date and note can be changed as usual. Whether they are disabled is decided when the form is opened, and does not change while the form is open: an event applied while the form is open (sync's SYNC-36.4) that brings a former member into this expense's payments or shares, or removes a member on the form from the group (LEDGER-412.1), disables none of these fields and does not show this sentence, also after the form rereads the local data, for example after the category list opened from the form is closed; tapping Save does what it does without this event (LEDGER-56.8, sync's SYNC-23.5): when the user has changed the amount, payers, people sharing or split on the form, so that the form's money unit differs from the one stored when the form was opened, the payments, shares and split on the form are saved, and a shared ledger's event carries the form's money unit, based on the version from when the form was opened; when the user has not, the money unit is not written, and the stored payments, shares and split remain those the event left. A form disabled when it was opened is still disabled after the event, also after the form rereads the local data, and tapping Save still leaves the payments, the shares and the stored split unchanged. When the payers or people sharing include an ID that is not a member's, LEDGER-411.1 applies.

#### Scenario: a person sharing removed

- **WHEN** after Blake is removed from Brisbane, the Edit Expense of Dinner, shared by Blake, Taylor and Casey, in that order, is opened
- **THEN** the amount field, "Paid by", "Split between" and "Split" are disabled, and below the amount field is this sentence

#### Scenario: changing other fields

- **WHEN** the title is changed to "Supper", and Save is tapped
- **THEN** the title is "Supper", the payments and shares are the same as before, and Blake's share is still there

#### Scenario: a former member only once the form is open

- **WHEN** the shared ledger Brisbane has Taylor, Casey, Blake and Dana; after Dana is removed, there is Dinner, 100.01 USD, paid by Casey and shared by Blake, Taylor and Casey, in that order; its Edit Expense is opened, and the amount is changed to "90"; another phone's event changing Dinner's shares to Taylor's 5001 and Dana's 5000 is applied; the category list is opened and closed; Save is tapped
- **THEN** after the category list is closed, "Paid by" can still be used, and there is no such sentence; after Save is tapped, the form closes; Dinner's amount is 9000, the payment is Casey's 9000, and the shares are, in order, Blake's 3000, Taylor's 3000 and Casey's 3000; the event written carries this money unit, based on the version from when the form was opened

#### Scenario: a payer removed

- **WHEN** after the payer Casey is removed from Brisbane, Dinner's Edit Expense is opened, the title is changed to "Supper", and Save is tapped
- **THEN** when it opens, the amount field, "Paid by" and "Split between" are disabled, and this sentence is there; once it is saved, the title is "Supper", and the payments and shares are the same as before

#### Scenario: added back

- **WHEN** after Blake is added back to Brisbane (GROUPS-34.4), Dinner's Edit Expense is opened
- **THEN** they can all be used, and there is no such sentence

#### Scenario: one of two payers removed

- **WHEN** for Dinner, whose payments are Taylor's 4001 and Casey's 6000, in that order, after Casey is removed from Brisbane, its Edit Expense is opened, the title is changed to "Supper", and Save is tapped
- **THEN** when it opens, it is "Paid by, Taylor (You) and Casey", "Taylor (You) paid" is "40.01" and "Casey paid" is "60.00", and the two fields are disabled; once it is saved, the payments are the same as before

#### Scenario: someone removed from an expense split by percentage

- **WHEN** for Dinner, saved as By percentage, Taylor 70, Casey 30, after Casey is removed from Brisbane, its Edit Expense is opened, the title is changed to "Supper", and Save is tapped
- **THEN** when it opens, it is "Split, By percentage", disabled, "Taylor (You) percentage" is "70" and "Casey percentage" is "30", and the two fields are disabled; once it is saved, the shares are still, in order, Taylor 7001, Casey 3000, and when it is opened again it is still "Split, By percentage"

#### Scenario: someone removed from an expense split By amount

- **WHEN** for Dinner, 10001 USD, saved as By amount, Taylor 20, Blake 5, with the Left over Shared equally between Casey and Blake, after Blake is removed from Brisbane, its Edit Expense is opened, the title is changed to "Supper", and Save is tapped
- **THEN** when it opens, it is "Split, By amount", disabled, "Taylor (You) amount" is "20.00" and "Blake amount" is "5.00", and the three share amount fields, "Left over $75.01, Shared equally" and "Between, 2 people" are disabled; once it is saved, the shares are still, in order, Taylor 2000, Casey 3751, Blake 4250, and when it is opened again it is still "Split, By amount", the share amount fields are still "20.00", empty and "5.00", and it is still "Left over $75.01, Shared equally" and "Between, 2 people"

#### Scenario: someone removed from an expense split By amount, the Left over by percentage

- **WHEN** for Dinner, saved as By amount, Taylor 20, with the Left over split By percentage, Taylor 50, Casey 30, Blake 20, after Blake is removed from Brisbane, its Edit Expense is opened
- **THEN** "Left over $80.01, By percentage" and the three Left over percentage fields are disabled, and the fields are "50", "30" and "20"

#### Scenario: someone removed from an expense split By item

- **WHEN** for Dinner, 10001 USD, saved as By item, "Wine" 30.01 for Taylor and Blake, with the Left over Shared equally between Taylor, Casey and Blake, after Blake is removed from Brisbane, its Edit Expense is opened, the title is changed to "Supper", and Save is tapped
- **THEN** when it opens, it is "Split, By item", disabled, "Item 1 name" is "Wine", "Item 1 amount" is "30.01", it is "For, Taylor (You) and Blake", and these two fields, "Remove item 1", "For", "Add Item", "Left over $70.00, Shared equally" and "Between, Everyone" are disabled; once it is saved, the shares are still, in order, Taylor 3834, Casey 2333, Blake 3834, and when it is opened again it is still "Split, By item", and the item is still "Wine", "30.01" and "For, Taylor (You) and Blake"

#### Scenario: the person removed has only a payment of 0 stored

- **WHEN** a shared ledger's Dinner has had another phone's event applied that changed its payments to Casey's 10001 and Blake's 0, in that order, and its shares to Taylor and Casey, in that order; after Blake is removed from Brisbane, its Edit Expense is opened, the amount is changed to "90", and Save is tapped
- **THEN** when it opens, it is "Paid by, Casey" and "Split between, Everyone"; the amount field, "Paid by", "Split between" and "Split" can be used, and there is no such sentence: Blake is not a payer (LEDGER-55.5), and does not share; once it is saved, the amount is 9000, the only payment is Casey's 9000, and the shares are, in order, Taylor 4500, Casey 4500 (LEDGER-56.8)

### Requirement: LEDGER-410.1 Shows the ID when a payer or a person sharing is not a member

WHILE a group expense's payments or shares are recorded under a member ID that is neither a member of its group nor a former member—which an expense a shared ledger receives can have (ADR-0021), for example while the units of their record have not all arrived (sync's SYNC-36.4)—the mobile app SHALL show that member ID everywhere their name is shown, as for repayments (LEDGER-389.1): the card's "Paid by <ID>" on the group's screen and the card's accessibility label (groups' GROUPS-61.7), the "PAID BY", "SPLIT" and "HOW IT WAS SPLIT" sections of the details screen and the read-only details screen (LEDGER-66.6, LEDGER-242.2), the mark's block (LEDGER-152.4, LEDGER-157.1), the block on Changes Not Applied (LEDGER-230.5), the Paid by options on Filters (LEDGER-130.1), and this expense's Edit Expense (LEDGER-411.1); they are not you, so it is not written "You", and " (You)" is not added. They still count in the number of payers and of people sharing. This expense still counts in the card amount, the total above the list, your net and Balances, and Balances lists a row for this ID (groups' GROUPS-204.1). New Expense's Who Paid? and Split Between list only members (LEDGER-48.3, LEDGER-49.2), and New Repayment's From and To do not list such an ID because of expenses either (LEDGER-341.2). When they later become a member or a former member of this group—their event arriving later than this expense's—their name is shown without the screen being reopened.

#### Scenario: the card and the details screen

- **WHEN** the name is "Taylor", today is `2026-10-30`, and the shared ledger Brisbane applies an expense of today, Lunch: 3000 USD, in Food & Dining, paid by `c0000000-0000-4000-8000-0000000000c9`, with the shares, in order, Taylor's 1500 and that ID's 1500; Brisbane has no member or former member with this ID
- **THEN** on Brisbane's screen, Lunch's card shows, in order, "Lunch", "$30.00", "Food & Dining" and "Paid by c0000000-0000-4000-8000-0000000000c9", and its accessibility label is "Lunch, $30.00, Food & Dining, Paid by c0000000-0000-4000-8000-0000000000c9, Oct 30, 2026"; on its details screen, below "PAID BY" are that ID and "$30.00", below "SPLIT" are, in order, "Taylor (You)" "$15.00" and that ID "$15.00", and "Your share" is "$15.00"

#### Scenario: Filters

- **WHEN** Filters is opened on Brisbane's screen
- **THEN** the Paid by options include that ID

#### Scenario: New Expense and New Repayment

- **WHEN** New Expense is opened and Brisbane is selected, or Brisbane's New Repayment is opened
- **THEN** Who Paid? and Split Between, and From and To, have only Taylor, Casey and Blake, without that ID

#### Scenario: their event arriving later

- **WHEN** while Lunch's details screen is open, an event that makes that ID Brisbane's member "Dana" is applied
- **THEN** without reopening, below "PAID BY" on the details screen is "Dana", and back on Brisbane's screen, the card shows "Paid by Dana"

### Requirement: LEDGER-411.1 The amount and split cannot be changed when there is an ID that is not a member's either

WHILE Edit Expense is open, and, when it was opened, the payers or people sharing of the group expense it edits included a member ID that is neither a member of its group nor a former member (LEDGER-410.1), the mobile app SHALL treat it as when there is a former member (LEDGER-60.6): disable each field and button LEDGER-60.6 lists, show the same sentence below the amount field, leave the payments, the shares and the stored split all unchanged when Save is tapped, and, for a shared ledger expense, write an event that does not carry the money unit (sync's SYNC-23.5); the title, category, date and note can be changed as usual. The payment of 0 among the stored payments does not make that ID a payer (LEDGER-55.5). After "Paid by, " and in the accessibility labels of the payers' amount fields, their name is that ID; the count after "Split between, " counts them, and it is not "Everyone". An Edit Expense opened after they become a member of this group no longer disables these fields because of them, and has no such sentence. As in LEDGER-60.6, whether they are disabled is decided when the form is opened and does not change while the form is open, also after the form rereads the local data. When an event applied while the form is open brings such an ID into this expense's payments or shares, the form does not disable these fields and does not show this sentence; tapping Save does what it does without this event (LEDGER-60.6, sync's SYNC-23.5): when the user has changed the amount, payers, people sharing or split, so that the form's money unit differs from the one stored when the form was opened, the payments, shares and split on the form are saved, and a shared ledger's event carries the form's money unit, based on the version from when the form was opened; when the user has not, the money unit is not written, and the stored payments, shares and split remain those the event left. When, on a form disabled when it was opened, they become a member while the form is open, the form is still disabled and still has this sentence; tapping Save still leaves the payments, the shares and the stored split unchanged, and the event does not carry the money unit.

#### Scenario: the payer not a member

- **WHEN** the Edit Expense of LEDGER-410.1's Lunch is opened
- **THEN** it is, in order, "Group, Brisbane", "Paid by, c0000000-0000-4000-8000-0000000000c9", "Split between, 2 people" and "Split, Equally"; the amount field, "Paid by", "Split between" and "Split" are disabled, and below the amount field is "Someone in this expense was removed from this group, so its amount and split can't be changed here. Other details can still be saved."

#### Scenario: changing other fields

- **WHEN** the title is changed to "Brunch", and Save is tapped
- **THEN** the form closes, and the title is "Brunch"; the stored payment is still that ID's 3000, and the shares are still, in order, Taylor's 1500 and that ID's 1500; the event written carries only the title

#### Scenario: after they become a member

- **WHEN** after an event that makes that ID Brisbane's member "Dana" is applied, Lunch's Edit Expense is opened
- **THEN** it is "Paid by, Dana" and "Split between, 2 people", the amount field, "Paid by", "Split between" and "Split" can be used, and there is no such sentence

#### Scenario: such an ID only once the form is open

- **WHEN** Brisbane has Dinner, 100.01 USD, paid by Casey and shared by Blake, Taylor and Casey, in that order; its Edit Expense is opened, and the amount is changed to "90"; another phone's event changing Dinner's shares to Taylor's 5001 and that ID's 5000 is applied; the category list is opened and closed; Save is tapped
- **THEN** after the category list is closed, "Paid by" can still be used, and there is no such sentence; after Save is tapped, the form closes; Dinner's amount is 9000, the payment is Casey's 9000, and the shares are, in order, Blake's 3000, Taylor's 3000 and Casey's 3000; the event written carries this money unit, based on the version from when the form was opened

#### Scenario: such an ID only once the form is open, only the title changed

- **WHEN** the Edit Expense of the same Dinner is opened, and the title is changed to "Supper"; the same event changing the shares to Taylor's 5001 and that ID's 5000 is applied; the category list is opened and closed; Save is tapped
- **THEN** the form closes, with no alert; Supper's amount is 10001, the payment is Casey's 10001, and the shares are, in order, Taylor's 5001 and that ID's 5000; the event written carries only the title

#### Scenario: they become a member while the form is open

- **WHEN** the Edit Expense of LEDGER-410.1's Lunch is opened; an event that makes that ID Brisbane's member "Dana" is applied; the category list is opened and closed; the title is changed to "Brunch", and Save is tapped
- **THEN** after the category list is closed, "Paid by" is still disabled, and this sentence is still there; after Save is tapped, the form closes, the title is "Brunch", the stored payment is still that ID's 3000, and the shares are still, in order, Taylor's 1500 and that ID's 1500; the event written carries only the title

### Requirement: LEDGER-412.1 A member removed from the group by another phone while an expense form is open

WHILE New Expense or Edit Expense is open with a group selected, the mobile app SHALL not change the form because an applied event (sync's SYNC-36.4) removes a member of the group selected on the form from the group, as the repayment forms do (LEDGER-390.1): until the form closes, or the user selects another group in Select Group (LEDGER-50.5), they still count as a member of this group on this form. When they are a payer or a person sharing, they still are, the text in their payer amount field (LEDGER-249.1), percentage field (LEDGER-283.2) and share amount field (LEDGER-291.1), the items for them (LEDGER-301.1), whether they share the Left over and their Left over percentage (LEDGER-294.1, LEDGER-295.1) are all unchanged, and nothing else on the form changes because of it: "Paid by, " is still followed by their name, people sharing that were "Everyone" are still "Everyone", and the amount calculated for each person is unchanged; Who Paid?, Split Between, Who Shares It? and Shared Between still list them in the same place, still selected where they were selected, so the user can remove them, and after they are removed the list still lists them, and they can be selected again. The same holds after the form rereads the local data, for example after the category list opened from the form is closed. Edit Expense does not disable the amount and split fields because of them (LEDGER-60.6). WHEN the user then taps Add or Save, the mobile app SHALL save the values on the form and close the form, with no alert, as if they had not been removed (LEDGER-54.3, LEDGER-56.8): when they are still a payer or a person sharing, their payments and shares are recorded under their member ID as usual, the split saved still includes them, and a shared ledger's event also carries their member ID as usual, so that other phones, once they apply it, store the same payments and shares. Once it is saved, they are a former member in this expense: the card and the details screen use the name stored for them (groups' GROUPS-61.7, LEDGER-66.6), Balances lists them among the former members (GROUPS-71.3), and an Edit Expense of this expense opened later follows LEDGER-60.6. When the user selects another group in Select Group and then this group again, the payers, the people sharing and the lists follow this group's members at that time (LEDGER-50.5), without them.

#### Scenario: a payer removed while New Expense is open

- **WHEN** the name is "Taylor", and the shared ledger Brisbane has Taylor, Casey and Blake; New Expense is opened, with the title "Lunch" and the amount "100.00", Brisbane is selected, Taylor and Blake are selected as payers, in that order, and "60" is entered in "Blake paid"; another phone's event removing Blake from the group is applied
- **THEN** the form is still "Paid by, Taylor (You) and Blake" and "Split between, Everyone", and "Blake paid" is still "60"; Who Paid? still has, from top to bottom, "Taylor (You)", "Casey" and "Blake", and Taylor and Blake are marked as selected

#### Scenario: tapping Add

- **WHEN** Add is tapped next
- **THEN** the form closes, with no alert; the saved Lunch's payments are, in order, Taylor's 4000 and Blake's 6000, and its shares are, in order, Taylor's 3334, Casey's 3333 and Blake's 3333, all recorded under their member IDs, and so is the money unit of the event written; on Brisbane's screen its card shows "Paid by You and Blake"

#### Scenario: the form reread, split by percentage

- **WHEN** New Expense has Brisbane selected, the amount "100.00", and the split By percentage, Taylor "20", Casey "30", Blake "50"; the event removing Blake from the group is applied; the category list is opened from the form and closed; Add is tapped
- **THEN** after the category list is closed, "Blake percentage" is still "50", it is still "Split between, Everyone", and Split Between still lists Blake, marked as selected; the shares saved are, in order, Taylor's 2000, Casey's 3000 and Blake's 5000, and the split is By percentage

#### Scenario: removing them

- **WHEN** New Expense has Brisbane selected, the amount "100.00", and the payers Taylor and Blake; the event removing Blake from the group is applied; Blake is tapped in Who Paid?, Blake is tapped in Split Between, and Add is tapped
- **THEN** after the taps, Who Paid? still lists Blake, not marked as selected, and the form is "Paid by, Taylor (You)" and "Split between, 2 people"; the only payment saved is Taylor's 10000, and the shares are, in order, Taylor's 5000 and Casey's 5000

#### Scenario: the one removed is not the last

- **WHEN** New Expense has Brisbane selected, and Taylor and Casey are selected as payers, in that order; the event removing Casey from the group is applied; the category list is opened from the form and closed
- **THEN** it is still "Paid by, Taylor (You) and Casey" and "Split between, Everyone"; Who Paid? and Split Between still have, from top to bottom, "Taylor (You)", "Casey" and "Blake"

#### Scenario: joining while the form is open, then removed

- **WHEN** New Expense has Brisbane selected, and it is "Split between, Everyone"; an event in which Dana joins Brisbane is applied, the category list is opened and closed, and it is "Split between, 3 people"; Dana is selected in Split Between, and it is "Split between, Everyone"; then the event removing Dana from the group is applied, and the category list is opened and closed
- **THEN** it is still "Split between, Everyone", and Split Between has, from top to bottom, "Taylor (You)", "Casey", "Blake" and "Dana", all marked as selected; after Dana is tapped in Split Between, Dana is still listed, not marked as selected, and it is "Split between, 3 people"; after Add is tapped, the shares saved are, in order, Taylor's 3334, Casey's 3333 and Blake's 3333

#### Scenario: a person sharing removed while Edit Expense is open

- **WHEN** Brisbane has Dinner, 100.01 USD, paid by Casey and shared by Blake, Taylor and Casey, in that order, and its Edit Expense is open; the event removing Blake from the group is applied; the category list is opened from the form and closed; the amount is changed to "90", and Save is tapped
- **THEN** the amount field, "Paid by", "Split between" and "Split" can be used, and there is no sentence of LEDGER-60.6; once it is saved, the amount is 9000, the shares are, in order, Blake's 3000, Taylor's 3000 and Casey's 3000, and the money unit of the event written carries Blake's member ID; when its Edit Expense is opened again, these fields are disabled, and the sentence is there

#### Scenario: changing the group and changing back

- **WHEN** New Expense has Brisbane selected; the event removing Blake from the group is applied; Tokyo is selected in Select Group, and then Brisbane
- **THEN** Who Paid? has only "Taylor (You)" and "Casey", it is "Split between, Everyone", and the people sharing are Taylor and Casey

#### Scenario: removed before the group is selected, the read for selecting it superseded by later reads

- **WHEN** after New Expense is opened, the event removing Blake from Brisbane is applied; Brisbane is selected, and the form reads the local data for this selection; before that read finishes, the category list is opened from the form and closed, and the form reads two more times; the read for the selection finishes first
- **THEN** it is "Split between, Everyone"; Who Paid? and Split Between have only "Taylor (You)" and "Casey", and Blake is never on this form; after Add is tapped, the shares saved are, in order, Taylor's 5000 and Casey's 5000

### Requirement: LEDGER-413.1 The Undo message goes away when what it would restore is gone

WHEN the Undo message (LEDGER-73.3, LEDGER-378.1) is still showing and the expense or repayment it would restore no longer exists on this phone, or is no longer in the trash, whatever other than Undo made it so, the mobile app SHALL make the message go away at once, without waiting for the Undo time (LEDGER-74.2) to pass, as when an applied event restores it or permanently deletes it (sync's SYNC-44.1, SYNC-389.3); a message that would restore another expense or repayment is not affected. For example, when "Delete" is tapped in "Delete This Copy?", the expenses and repayments of the read-only copy deleted are all deleted from the local data (groups' GROUPS-158.1, GROUPS-180.1), and the message would restore one of them; or when, as sync starts, a stored repayment's record is a tombstone, so that the stored one is deleted from the local data (sync's SYNC-440.1), and the message would restore this one; or when a phone that has this shared ledger imports a snapshot (sync's SYNC-127.3, SYNC-164.1) in which this one's record is a tombstone, or after whose merge it is not in the trash; or when, on being approved to join again, the imported snapshot replaces the read-only copy on this phone, and this one is not in the trash of the new copy (sharing's SHARING-289.6).

#### Scenario: deleting a read-only copy while the message for its repayment is still showing

- **WHEN** this phone records Taylor repaying Casey 20.00 USD in the shared ledger Brisbane and then deletes it; while the message is still showing, this phone is removed from Brisbane, and Brisbane becomes a read-only copy; "Delete Copy" is tapped on Brisbane's screen, and then "Delete"
- **THEN** after "Delete" is tapped, the message goes away at once, in fewer than 5 seconds

#### Scenario: deleting a read-only copy while the message for its expense is still showing

- **WHEN** this phone moves Lunch, which another phone added in Brisbane, to the trash; while the message is still showing, Brisbane becomes a read-only copy; "Delete Copy" is tapped on Brisbane's screen, and then "Delete"
- **THEN** after "Delete" is tapped, the message goes away at once, in fewer than 5 seconds

#### Scenario: the read-only copy deleted is not the group of the message's expense

- **WHEN** Brisbane is a read-only copy; the personal expense Coffee run is moved to the trash, and while the message is still showing, "Delete Copy" is tapped on Brisbane's screen, and then "Delete"
- **THEN** the message is still there, and after "Undo" is tapped, Coffee run is back on the expense list

#### Scenario: the read-only copy deleted is not the group of the message's expense, which belongs to another group

- **WHEN** Tokyo's expense Dinner is moved to the trash, or a Tokyo repayment is deleted; while the message is still showing, Brisbane becomes a read-only copy, "Delete Copy" is tapped on Brisbane's screen, and then "Delete"
- **THEN** the message is still there, and after "Undo" is tapped, Dinner or that repayment is back in Tokyo

#### Scenario: a stored repayment deleted by its tombstone as sync starts

- **WHEN** the shared ledger Brisbane stores a repayment whose record in the local data is nonetheless a tombstone, as the app before this build leaves (SYNC-440.1); with no network, this phone deletes this repayment, and the sync the deletion brings starts
- **THEN** the message has shown; as soon as that sync starts, the stored repayment is deleted from the local data, and the message goes away at once, in fewer than 5 seconds

#### Scenario: a snapshot imported by the sync the deletion brings permanently deletes it

- **WHEN** the snapshot imported when joining Brisbane has Casey repaying Taylor 20.00 USD; afterwards another phone moves it to the trash and permanently deletes it, and the API clears the events this phone has not fetched yet, storing a new snapshot covering up to sequence number 5; this phone deletes this repayment, and the sync the deletion brings is told a snapshot is needed (SYNC-136.2) and imports the new snapshot
- **THEN** the message has shown; after the import, this repayment is not in the local data, and the message goes away at once, in fewer than 5 seconds

#### Scenario: a snapshot replacing the read-only copy on joining again

- **WHEN** the snapshot imported when joining Brisbane has Lunch; with no network, this phone moves Lunch to the trash, and while the message is still showing, this phone is removed, and Brisbane becomes a read-only copy; this phone requests to join again and is approved, and in the snapshot Lunch is not in the trash
- **THEN** after the snapshot replaces the copy, Lunch is not in the trash, and the message goes away at once, in fewer than 5 seconds

### Requirement: LEDGER-61.1 Blocks saving an archived group's expense

IF the user taps Save on the Edit Expense of an archived group's expense, THEN the mobile app SHALL not save, show an alert titled "Historical Shared Expense" with the message "Restore its group before editing this expense.", and keep the form open with what was entered.

#### Scenario: after archiving

- **WHEN** after Brisbane is archived, the app is opened with `/expenses/<Dinner's ID>/edit`, the title is changed to "Supper", and Save is tapped
- **THEN** this alert shows, the form is still open, and the title is "Supper"; the stored Dinner is unchanged

#### Scenario: after restoring

- **WHEN** after Brisbane is restored, Dinner's title is changed to "Supper" again, and Save is tapped
- **THEN** the form closes, and Dinner's title is "Supper"

### Requirement: LEDGER-62.2 Adds a category from the category list

WHEN the user taps "+ Add New Category" in the category list, the mobile app SHALL close the category list and open New Category over the form (CATEGORIES-8.3, CATEGORIES-9.3), the new category belonging to the form's space; once Add has saved it, close New Category and go back to the form, with the category button showing the new category; when Cancel is tapped, the sheet is swiped down on iOS, or the back button is pressed on Android, close New Category and go back to the form, with the category unchanged; in each of the two cases the form's other input stays unchanged.

#### Scenario: the personal space

- **WHEN** on New Expense, "8.75" and "Coffee" are entered, the category list is opened, and "+ Add New Category" is tapped
- **THEN** a sheet titled "New Category" covers New Expense, its header has "Cancel" and "Add", and the URL is still `/expenses/new`

#### Scenario: after adding

- **WHEN** "Gym" is entered here, and Add is tapped
- **THEN** it goes back to New Expense, the amount is "8.75", the title is "Coffee", and the category button is "Category, Gym"; when the category list is opened, Gym comes after Uncategorized and is marked as selected

#### Scenario: a group

- **WHEN** after Brisbane is selected, "Flights" is added from "+ Add New Category"
- **THEN** the category button is "Category, Flights", and it is a category of Brisbane: Manage Categories has no Flights, and Brisbane's Group Categories has it

#### Scenario: the same name

- **WHEN** "shopping" is entered from "+ Add New Category", and Add is tapped
- **THEN** New Category is still open, and below the name field is "A category with this name already exists." (CATEGORIES-12.2)

#### Scenario: canceling

- **WHEN** "Gym" is entered from "+ Add New Category", and then Cancel is tapped, the sheet is swiped down on iOS, or the back button is pressed on Android
- **THEN** it goes back to the form, the category button is still "Category, Food & Dining", no Gym is added, and the input is all unchanged

### Requirement: LEDGER-63.1 The category is deleted while the form is open

IF, while the form is open, the category on the form is deleted (CATEGORIES-34.1), THEN the mobile app SHALL replace the category on the form with the Uncategorized of the form's space.

#### Scenario: deleting the added category

- **WHEN** on New Expense, "Gym" is added from "+ Add New Category"; then, on Manage Categories opened with `/manage-categories`, Gym is removed and Delete is tapped, and then Manage Categories is closed
- **THEN** the category button is "Category, Uncategorized", and when the list is opened only Uncategorized is marked as selected; after an amount and a title are entered and Add is tapped, the expense stores the ID of the personal space's Uncategorized

#### Scenario: a group's category

- **WHEN** on New Expense with Brisbane selected, "Flights" is added from "+ Add New Category", and then Flights is deleted on Brisbane's Group Categories, opened by URL
- **THEN** the category button is "Category, Uncategorized", and it is Brisbane's Uncategorized; when the list is opened, only Uncategorized is marked as selected

### Requirement: LEDGER-64.5 The expense list also lists the group expenses in the period that pass the filter and involve you

The mobile app SHALL list on the expense list, together with the personal expenses and in the expense list's sort (LEDGER-121.1), the card of each group expense that is not in the trash, whose date is in the expense list's period (LEDGER-107.2), that passes the expense list's filter (LEDGER-129.1) and that involves you, those of archived groups included; while searching, what it lists is the group expenses that match the search, pass the filter and involve you, whatever their date (LEDGER-125.2); group expenses that do not involve you are not listed, while searching either. When a group expense no longer passes the filter after an edit, its card leaves the expense list and the filter does not change, even when an option selected in the filter is then used by no expense (LEDGER-141.2).

#### Scenario: one you share

- **WHEN** Brisbane has a "Dinner" paid by Casey and shared by Taylor and Casey
- **THEN** the expense list has Dinner's card

#### Scenario: only you paid

- **WHEN** Taylor pays, and only Casey and Blake share
- **THEN** the expense list has this expense's card

#### Scenario: your share is 0

- **WHEN** Casey pays, and 0.01 USD is split between Casey and Taylor, in that order
- **THEN** the expense list has this expense's card

#### Scenario: one that does not involve you

- **WHEN** Casey pays, and only Blake shares
- **THEN** the expense list has no card for this expense

#### Scenario: sorted with the personal expenses

- **WHEN** today is `2026-10-30`, and the personal expense "Coffee run" dated `2026-10-02`, Brisbane's "Dinner" dated `2026-10-03` and Brisbane's "Taxi" dated `2026-10-01` are added, in that order, with Taylor sharing each of them
- **THEN** the cards, from top to bottom, are Dinner, Coffee run, Taxi

#### Scenario: an archived group

- **WHEN** Brisbane is archived
- **THEN** Dinner's card is still there

#### Scenario: one in the trash

- **WHEN** Dinner is moved to the trash
- **THEN** the expense list has no card for Dinner

#### Scenario: one not in the period

- **WHEN** today is `2026-10-30`, Brisbane has a "Dinner" dated `2026-09-30` that Taylor shares, and the expense list's period is October 2026
- **THEN** the expense list has no card for Dinner; it has one when the period is changed to September 2026

#### Scenario: while searching

- **WHEN** today is `2026-10-30`, Brisbane has a "Dinner" dated `2026-09-30` that Taylor shares and a "Dinner for two" paid by Casey and shared only by Blake, and, while the expense list's period is October 2026, "dinner" is searched for
- **THEN** the expense list has only Dinner's card

#### Scenario: with a filter

- **WHEN** the name is "Taylor", there are a personal expense "Coffee run" and Brisbane's "Dinner", which Taylor shares, and "Brisbane" is selected under Ledger in Filters
- **THEN** the expense list has only Dinner's card

#### Scenario: not passing the filter after an edit

- **WHEN** Paid by Me is on, Brisbane has a "Dinner" paid by Taylor and shared by Taylor and Casey, and on Edit Expense the payer is changed to Casey and Save is tapped
- **THEN** the expense list has no card for Dinner, and Paid by Me is still on

#### Scenario: no expense using the selected ledger after an edit

- **WHEN** the name is "Taylor", there is a personal expense "Coffee run", Brisbane has only a "Dinner" paid by Taylor and shared by Taylor and Casey, Brisbane is selected under Ledger, and on Edit Expense Dinner is changed to be paid by Casey and shared only by Casey, and Save is tapped
- **THEN** Ledger on the capsule row is still "Brisbane", and the expense list has no cards and shows "No Matching Expenses"

### Requirement: LEDGER-65.4 A group expense's card

The mobile app SHALL show on a group expense's card the group's name on the right of the category line, "<group name> · Archived" when the group is archived, its end fading out with a gradient when it does not fit (SHELL-68.1), and read by the screen reader between the category and the date; the cards on a group's screen follow GROUPS-61.7; a group expense's card amount is your share, and 0 when you only paid and do not share, so the total above the list also counts only your share (LEDGER-35.6).

#### Scenario: the card

- **WHEN** Brisbane has a "Dinner" dated `2026-10-30`, 10001 USD, Food & Dining, split between Blake, Taylor and Casey, in that order
- **THEN** the card shows, in order, "Dinner", "$33.34", "Food & Dining" and "Brisbane", with "Brisbane" on the right of "Food & Dining"; the screen reader reads one button: these four, in order, and "Oct 30, 2026"

#### Scenario: only you paid

- **WHEN** Taylor pays, and only Casey and Blake share
- **THEN** the card amount is "$0.00"

#### Scenario: the total above the list

- **WHEN** besides Dinner, there is a personal expense of 875 USD dated `2026-10-30`
- **THEN** the total above the list is "$42.09"

#### Scenario: archiving and restoring

- **WHEN** Brisbane is archived
- **THEN** the card shows "Brisbane · Archived"; after Brisbane is restored, "Brisbane"

#### Scenario: the group renamed

- **WHEN** Brisbane is renamed "Sydney"
- **THEN** the card shows "Sydney"

### Requirement: LEDGER-66.6 A group expense's details screen

WHEN a group expense's details screen is opened, the mobile app SHALL show, in order, the title, the full amount with the date on the right of the same row, and the category's tag (LEDGER-37.3); in the "YOUR POSITION" section, "You paid" and what you paid, "Your share" and your share, and, when what you paid minus your share is greater than 0, "You are owed", when it is less than 0, "You owe", and when it is equal to 0, "Settled up", with the absolute difference between the two; then the "PAID BY" and "SPLIT" sections, with one row for each payer or person sharing, in stored order, showing their current name (your member's followed by " (You)", and for a former member the name stored for them) and their amount; when it has a split (LEDGER-287.4), next the "HOW IT WAS SPLIT" section, whose first row is "Split" and the split's name, "Equally", "By percentage", "By amount" or "By item"; when the split is By percentage, next one row for each person sharing, in stored order, with their name (written as above) and their percentage followed by "%"; when the split is By amount, next one row for each person sharing who has a stored share amount, in stored order (LEDGER-287.4), with their name and this amount; when the split is By item, next one row for each item, in stored order (LEDGER-287.4), with, in order, its name, the people it is for and its amount, where an item with no name is named "Item <number>", the number being its place among the stored items, and the people it is for are "Everyone" when every person sharing shares it, and otherwise these people's names (written as above), in the order of the people sharing, separated by ", "; for these two splits, next, when this expense's amount minus the sum of these amounts is greater than 0, a row "Left over <this difference>" and the Left over split's name, "Shared equally", "By percentage" or "In proportion"; when the Left over split is Shared equally and the people sharing the Left over are stored, one more row, "Between" and these people's names (written as above), in the order of the people sharing, separated by ", "; when it is By percentage, next one row for each person sharing, in stored order, with their name and their Left over percentage followed by "%"; the amounts in this section all use this expense's currency and the phone region's currency format (LEDGER-40.2), and when the expense has no split there is no such section; next a section with no title, holding "Group" and the group's name, and, when there is a note, the "NOTE" section as LEDGER-37.3 shows it; the header is the same as on a personal expense's details screen, with "Edit" (LEDGER-38.1) and "Expense actions" on its right (LEDGER-72.2).

#### Scenario: you paid more than your share

- **WHEN** the details screen of Brisbane's "Dinner" is opened: `2026-10-30`, Food & Dining, 6000 USD, paid by Taylor, split between Taylor, Casey and Blake, in that order
- **THEN** it is, in order, "Dinner", "$60.00", "Oct 30, 2026", "Food & Dining", "YOUR POSITION", "You paid", "$60.00", "Your share", "$20.00", "You are owed", "$40.00", "PAID BY", "Taylor (You)", "$60.00", "SPLIT", "Taylor (You)", "$20.00", "Casey", "$20.00", "Blake", "$20.00", "HOW IT WAS SPLIT", "Split", "Equally", "Group" and "Brisbane"

#### Scenario: you paid less than your share

- **WHEN** it is changed to be paid by Casey
- **THEN** it is "You paid" "$0.00", "Your share" "$20.00", "You owe" "$20.00", and PAID BY is "Casey" "$60.00"

#### Scenario: exactly settled

- **WHEN** an expense of 2000 USD is paid by Taylor and shared only by Taylor
- **THEN** it is "Settled up" "$0.00"

#### Scenario: not involving you

- **WHEN** from the group's screen, the details screen of an expense paid by Casey and shared only by Blake is opened
- **THEN** it is "You paid" "$0.00", "Your share" "$0.00", "Settled up" "$0.00"

#### Scenario: the order of the people sharing and their names

- **WHEN** it is split between Blake, Taylor and Casey, in that order; afterwards Casey is renamed "Cass", and Blake is removed from Brisbane
- **THEN** SPLIT is, in order, "Blake", "Taylor (You)", "Cass"

#### Scenario: two payers

- **WHEN** the details screen of a Dinner of 10001 USD is opened, whose payments are, in order, Casey's 6000 and Taylor's 4001, and which only Taylor and Blake share
- **THEN** it is "You paid" "$40.01", "Your share" "$50.01", "You owe" "$10.00"; PAID BY is, in order, "Casey" "$60.00" and "Taylor (You)" "$40.01"

#### Scenario: an expense split by percentage

- **WHEN** the details screen of a Dinner of 10001 USD is opened, paid by Casey and stored as By percentage, Taylor 70, Casey 30
- **THEN** after "PAID BY" come, in order, "Casey", "$100.01", "SPLIT", "Taylor (You)", "$70.01", "Casey", "$30.00", "HOW IT WAS SPLIT", "Split", "By percentage", "Taylor (You)", "70%", "Casey", "30%", "Group" and "Brisbane"

#### Scenario: an expense split by percentage, members renamed or removed

- **WHEN** afterwards Casey is renamed "Cass" and then removed from Brisbane
- **THEN** HOW IT WAS SPLIT has, in order, "Taylor (You)", "70%", "Cass", "30%"

#### Scenario: an expense split By amount

- **WHEN** the details screen of a Dinner of 10001 USD is opened, paid by Casey and stored as By amount, Taylor 20, Casey 10, Blake with no amount, the Left over Shared equally
- **THEN** after "SPLIT" come, in order, "Taylor (You)", "$43.34", "Casey", "$33.34", "Blake", "$23.33", "HOW IT WAS SPLIT", "Split", "By amount", "Taylor (You)", "$20.00", "Casey", "$10.00", "Left over $70.01", "Shared equally", "Group" and "Brisbane"

#### Scenario: an expense split By amount, the Left over shared by only some

- **WHEN** the same Dinner, with the Left over shared by Casey and Blake; afterwards Casey is renamed "Cass", and Blake is removed from Brisbane
- **THEN** after "Left over $70.01" and "Shared equally" come "Between" and "Casey, Blake", and then "Group"; after the rename and the removal it is "Cass, Blake"

#### Scenario: an expense split By amount, the Left over by percentage

- **WHEN** the same Dinner, with the Left over By percentage, Taylor 50, Casey 30, Blake 20
- **THEN** after "Left over $70.01" and "By percentage" come, in order, "Taylor (You)", "50%", "Casey", "30%", "Blake", "20%", and then "Group"

#### Scenario: an expense split By amount, the Left over in proportion

- **WHEN** the same Dinner, with the Left over In proportion
- **THEN** after "Casey" and "$10.00" come "Left over $70.01" and "In proportion", and then "Group"

#### Scenario: an expense split By amount, filled up

- **WHEN** the details screen of a Dinner of 10001 USD is opened, stored as By amount, Taylor 70.01, Casey 30
- **THEN** after "HOW IT WAS SPLIT" come, in order, "Split", "By amount", "Taylor (You)", "$70.01", "Casey", "$30.00", and then "Group", with no "Left over"

#### Scenario: an expense split By amount, yen

- **WHEN** the phone region's currency is USD, and the details screen of a Dinner of 1000 JPY is opened, stored as By amount, Taylor 200, Casey 100, the Left over In proportion
- **THEN** after "HOW IT WAS SPLIT" come, in order, "Split", "By amount", "Taylor (You)", "¥200", "Casey", "¥100", "Left over ¥700" and "In proportion"

#### Scenario: an expense split By item

- **WHEN** the details screen of a Dinner of 10001 USD is opened, paid by Casey, split between Taylor, Casey and Blake, and stored as By item: "Wine", 30.01, for Taylor and Casey, and another, with no name, 12, for everyone; the Left over Shared equally
- **THEN** after "SPLIT" come, in order, "Taylor (You)", "$38.34", "Casey", "$38.34", "Blake", "$23.33", "HOW IT WAS SPLIT", "Split", "By item", "Wine", "Taylor (You), Casey", "$30.01", "Item 2", "Everyone", "$12.00", "Left over $58.00", "Shared equally", "Group" and "Brisbane"

#### Scenario: an expense split By item, members renamed or removed

- **WHEN** afterwards Casey is renamed "Cass" and then removed from Brisbane
- **THEN** below "Wine" is "Taylor (You), Cass", and below "Item 2" is still "Everyone"

#### Scenario: an expense split By item, the people an item is for in the order of the people sharing

- **WHEN** the details screen of a Dinner is opened whose order of the people sharing is Blake, Taylor, Casey, stored as By item, "Wine", 30.01, for Taylor and Blake
- **THEN** below "Wine" is "Blake, Taylor (You)"

#### Scenario: an expense split By item, the Left over split

- **WHEN** a Dinner also stored as By item, "Wine", 30.01, for Taylor and Casey, with the Left over shared by Casey and Blake; or with the Left over By percentage, Taylor 50, Casey 30, Blake 20; or with the Left over In proportion
- **THEN** after "Wine", "Taylor (You), Casey" and "$30.01" come, respectively, "Left over $70.00", "Shared equally", "Between", "Casey, Blake"; "Left over $70.00", "By percentage", "Taylor (You)", "50%", "Casey", "30%", "Blake", "20%"; "Left over $70.00", "In proportion"; and then, in each case, "Group"

#### Scenario: an expense split By item, the items adding up to exactly the amount

- **WHEN** the details screen of a Dinner of 10001 USD is opened, stored as By item, "Wine", 70.01, "Steak", 30, each for everyone
- **THEN** after "HOW IT WAS SPLIT" come, in order, "Split", "By item", "Wine", "Everyone", "$70.01", "Steak", "Everyone", "$30.00", and then "Group", with no "Left over"

#### Scenario: an expense split By item, no items

- **WHEN** the details screen of a Dinner of 10001 USD is opened, stored as By item with no items, the Left over Shared equally
- **THEN** after "HOW IT WAS SPLIT" come, in order, "Split", "By item", "Left over $100.01" and "Shared equally", and then "Group"

#### Scenario: an expense split By item, yen

- **WHEN** the phone region's currency is USD, and the details screen of a Dinner of 1000 JPY is opened, stored as By item, "Sake", 301, for Taylor and Casey, the Left over Shared equally
- **THEN** after "HOW IT WAS SPLIT" come, in order, "Split", "By item", "Sake", "Taylor (You), Casey", "¥301", "Left over ¥699" and "Shared equally"

#### Scenario: an expense split equally

- **WHEN** the details screen of a Dinner whose split is Equally is opened
- **THEN** after the "SPLIT" section come, in order, "HOW IT WAS SPLIT", "Split" and "Equally", and then directly "Group", with no percentages

#### Scenario: a note

- **WHEN** the note is "Birthday"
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

WHILE an expense's group is archived, the mobile app SHALL show "Shared history" and "Payments and shares are preserved as read-only history. Restore this group before editing." below the amount on its details screen, add a row, "Status" and "Archived · Read-only", after "Group", and disable "Edit" and "Delete" in "Expense actions" (SHELL-49.1); its card has no Delete: swiping it left reveals no "Delete", and it has no "Delete expense" accessibility action; after the group is restored, these are no longer shown, Edit and Delete can be used again, and the card has Delete again.

#### Scenario: after archiving

- **WHEN** after Brisbane is archived, Dinner's details screen is opened
- **THEN** below the amount are "Shared history" and this sentence, after "Group" "Brisbane" come "Status" "Archived · Read-only", and Edit is disabled; on iOS the Expense actions menu still opens, and "Delete" in it is disabled; on Android, Expense actions' `more_vert` is disabled

#### Scenario: the card

- **WHEN** Brisbane is archived
- **THEN** on the expense list and on Brisbane's screen alike, Dinner's card has no "Delete expense" accessibility action, and swiping it left reveals no "Delete"

#### Scenario: after restoring

- **WHEN** after Brisbane is restored, Dinner's details screen is opened
- **THEN** there is no "Shared history" and no "Status", Edit can be tapped, and "Delete" in Expense actions can be chosen; Dinner's card has the "Delete expense" accessibility action

### Requirement: LEDGER-68.2 (e2e) On iOS, the lists and New Category opened from the form cover the form

WHERE iOS, WHEN Select Group, Who Paid?, Split Between or the category list is opened from the expense form, or New Category is opened from "+ Add New Category", the mobile app SHALL make it cover the form, and, after it is closed, go back to the form with the form's input all unchanged.

#### Scenario: adding from a group

- **WHEN** on iOS, "Add expense" is tapped on Brisbane's screen, an amount and a title are entered, "Flights" is added from "+ Add New Category", "Group, Brisbane" is tapped and then Brisbane is tapped again in Select Group, payers are selected in Who Paid? and people sharing in Split Between, and then Add is tapped
- **THEN** each list and New Category covers the form, after each closes the form's input is all still there, and the category is "Category, Flights"; after the form closes, it goes back to Brisbane's screen, which has this expense's card

### Requirement: LEDGER-70.2 (e2e) Swiping a card left reveals Delete

WHEN the user swipes left the card of a personal expense or of an unarchived group's expense on the expense list or a group's screen, the mobile app SHALL reveal on the right of the card a button showing "Delete", whose accessibility label is "Delete <title> expense"; tapping it moves this expense to the trash (LEDGER-71.3).

#### Scenario: swiping left

- **WHEN** Coffee run's card is swiped left on the expense list
- **THEN** "Delete" is revealed on the right of the card, with the accessibility label "Delete Coffee run expense"

#### Scenario: tapping Delete

- **WHEN** the revealed "Delete" is tapped
- **THEN** Coffee run's card leaves the expense list, and "Moved to Trash" shows at the bottom of the screen

#### Scenario: a group's screen

- **WHEN** Dinner's card is swiped left on Brisbane's screen, and the revealed "Delete" is tapped
- **THEN** the revealed button's accessibility label is "Delete Dinner expense"; after the tap, Dinner's card leaves Brisbane's screen, and "Deleted from Brisbane" shows at the bottom of the screen (LEDGER-73.3)

### Requirement: LEDGER-71.3 Deleting an expense moves it to the trash

WHEN the user taps the "Delete" that a personal expense's or an unarchived group's expense's card reveals when swiped left, uses the accessibility action named "Delete expense" on these cards, or chooses "Delete" in Expense actions on their details screen (LEDGER-72.2), the mobile app SHALL move this expense to the trash without asking for another confirmation, and only once it is saved take its card off the expense list and the group's screen and stop counting it in the total above the list and in the group's amounts (GROUPS-75.3), showing LEDGER-32.2's message when the expense list has no other expenses it can list and GROUPS-20.2's message when the group has no other expenses that are not in the trash, the same after the app is relaunched; tapping again or using it again before saving finishes still moves it only once; after the app is relaunched it is still in the trash, and when its details screen is opened by URL, or it is moved to the trash on another screen while its details screen is open, the details screen shows only "Expense not found.", as in LEDGER-39.1, with no "Edit" and no "Expense actions" on the header.

#### Scenario: the card's accessibility action

- **WHEN** there are Coffee run, Lunch and Brisbane's Dinner
- **THEN** the three cards on the expense list, and Dinner's card on Brisbane's screen, each have an accessibility action named "Delete expense"

#### Scenario: moving to the trash

- **WHEN** there are Coffee run, 875 USD, and Lunch, 1250 USD, and "Delete expense" is used on Lunch's card
- **THEN** no alert shows; only Coffee run's card is left, and the total above the list is "$8.75"

#### Scenario: the last one

- **WHEN** with Coffee run the only expense, it is moved to the trash, and then the app is relaunched
- **THEN** after it is moved to the trash, and again after the relaunch, the expense list shows "No expenses to display. Add a personal expense or get involved in a group expense." and the total "—", with no cards

#### Scenario: before saving finishes

- **WHEN** Lunch is moved to the trash, and it has not been saved yet
- **THEN** Lunch's card is still on the expense list; it leaves only once it is saved

#### Scenario: using it again before saving finishes

- **WHEN** "Delete expense" is used on Lunch's card, and used again before saving finishes
- **THEN** Lunch is moved to the trash only once, and the screen reader reads "Lunch moved to Trash. Undo available." only once

#### Scenario: relaunching

- **WHEN** after Lunch is moved to the trash, the app is relaunched
- **THEN** the expense list has only Coffee run, and Trash has Lunch

#### Scenario: opening the details screen by URL

- **WHEN** while Lunch is in the trash, the app is opened with `/expenses/` followed by Lunch's ID
- **THEN** the details screen shows only "Expense not found.", with no "Edit" and no "Expense actions" on the header

#### Scenario: a group expense

- **WHEN** Brisbane has a Dinner that Taylor shares and a Taxi paid by Casey and shared only by Blake; "Delete expense" is used on Taxi's card on Brisbane's screen, and "Delete expense" on Dinner's card on the expense list
- **THEN** no alert shows; Brisbane's screen has no cards and shows "No expenses in this group yet."; the expense list has no card for Dinner; the same after the app is relaunched

#### Scenario: opening a group expense's details screen by URL

- **WHEN** while Dinner is in the trash, the app is opened with `/groups/expenses/` followed by Dinner's ID
- **THEN** the details screen shows only "Expense not found.", with no "Edit" and no "Expense actions" on the header

#### Scenario: deleted on another tab while the details screen is open

- **WHEN** Dinner's details screen is opened from Brisbane's screen, the Expenses tab is selected, "Delete expense" is used on Dinner's card, and then the Groups tab is selected again
- **THEN** the details screen on the Groups tab shows only "Expense not found.", with no "Edit" and no "Expense actions" on the header

#### Scenario: the category still counts as used

- **WHEN** while Gym's only expense is in the trash, Gym is removed on Manage Categories
- **THEN** "Archive “Gym”?" shows, and the message is "This category is used by 1 expense. Existing expenses will keep their category, but it will no longer appear for new expenses."

#### Scenario: moved away with Move Expenses…

- **WHEN** while Gym's only expense, Squat rack, is in the trash, Gym is removed on Manage Categories, "Move Expenses…" is chosen, and then Shopping
- **THEN** "Restore Gym" under "ARCHIVED" has a "Delete" action; after Squat rack is restored on Trash, its card's category is "Shopping"

### Requirement: LEDGER-72.2 The details screen's Expense actions menu

The mobile app SHALL put on the header of a personal expense's and a group expense's details screen, on the right of "Edit", a menu named "Expense actions" (SHELL-47.2, SHELL-48.3), holding only a destructive "Delete" (SHELL-53.1); when "Delete" is chosen, it SHALL move this expense to the trash (LEDGER-71.3) and, once it is saved, go back to the expense list or the group's screen that pushed the details screen; choosing it again before saving finishes still goes back only once.

#### Scenario: iOS

- **WHEN** Coffee run's details screen is opened on iOS
- **THEN** on the right of the header are, from right to left, the menu with the icon `ellipsis.circle` and the accessibility label "Expense actions", and a plain "Edit"; the menu holds only "Delete", in the destructive style

#### Scenario: Android

- **WHEN** Coffee run's details screen is opened on Android, and the `more_vert` with the accessibility label "Expense actions" is tapped
- **THEN** on the right of the header are, from left to right, `edit` and `more_vert`; a dialog titled "Expense actions" pops up, listing "Delete" and "Cancel", in order

#### Scenario: choosing Delete

- **WHEN** with Coffee run and Lunch, "Delete" is chosen on Lunch's details screen
- **THEN** no confirmation shows; it goes back to the expense list, the Expenses tab's stack has only the "Expenses" root screen, only Coffee run's card is left, and "Moved to Trash" shows at the bottom of the screen

#### Scenario: before saving finishes

- **WHEN** "Delete" is chosen on Lunch's details screen, and it has not been saved yet
- **THEN** the details screen is still open, showing Lunch; it goes back to the expense list only once it is saved

#### Scenario: choosing it again before saving finishes

- **WHEN** "Delete" is chosen on Lunch's details screen, and chosen again before saving finishes
- **THEN** once it is saved, it goes back only once: the tab bar still has Expenses selected, and the Expenses tab's stack has only the "Expenses" root screen; the screen reader reads "Lunch moved to Trash. Undo available." only once

#### Scenario: an expense not found

- **WHEN** the app is opened with `/expenses/00000000-0000-4000-8000-000000000000`
- **THEN** the header has no "Expense actions"

#### Scenario: a details screen pushed from a group's screen

- **WHEN** Dinner's card is tapped on Brisbane's screen, and "Delete" is chosen on its details screen
- **THEN** no confirmation shows; it goes back to Brisbane's screen, the Groups tab's stack, from bottom to top, is the "Groups" root screen and "Brisbane", Brisbane's screen has no card for Dinner, and "Deleted from Brisbane" shows at the bottom of the screen (LEDGER-73.3)

### Requirement: LEDGER-73.3 Shows the Undo message after an expense is moved to the trash

WHEN the user moves an expense to the trash and the move is saved, the mobile app SHALL show the Undo message at the bottom of the screen (SHELL-67.5), holding, in order, a line of text and a button showing "Undo" whose accessibility label is "Undo deletion of <title>", and have the screen reader announce a sentence: for a personal expense the line is "Moved to Trash" and the sentence announced is "<title> moved to Trash. Undo available."; for a group expense the line is "Deleted from <group name>" and the sentence announced is "<title> deleted from <group name>. Undo available.", whether the expense was deleted on the expense list, on the group's screen or on the details screen, the group's name being the one it had when the move was saved. The line takes only one line, and when it does not fit, its end fades out with a gradient (SHELL-68.1), so what cannot be seen is the end of the group's name, and "Undo" always shows in full; the sentence the screen reader announces is complete. The message covers the app's screens, and it stays when another tab is selected. When another expense is moved to the trash before the message goes away, the message becomes that expense's, the Undo time starts again from when that move is saved, and the earlier expense no longer has Undo.

#### Scenario: moving to the trash

- **WHEN** Coffee run is moved to the trash
- **THEN** once the move is saved, "Moved to Trash" and "Undo" show, and "Undo" is a button with the accessibility label "Undo deletion of Coffee run"; the screen reader announces "Coffee run moved to Trash. Undo available."

#### Scenario: a group expense

- **WHEN** Dinner is moved to the trash on Brisbane's screen; after Undo is tapped, it is moved to the trash again on the expense list
- **THEN** each of the two times, once the move is saved, "Deleted from Brisbane" and "Undo" show, with no "Moved to Trash", and "Undo" is a button with the accessibility label "Undo deletion of Dinner"; each of the two times, the screen reader announces "Dinner deleted from Brisbane. Undo available."

#### Scenario: the group renamed while the message is still there

- **WHEN** Brisbane's Dinner is moved to the trash, and while the message is still there, Brisbane is renamed "Sydney"
- **THEN** the message is still "Deleted from Brisbane"

#### Scenario: a long group name

- **WHEN** a group's name is 200 "a" letters, and its Dinner is moved to the trash
- **THEN** the line is "Deleted from " followed by these 200 "a" letters, and it takes only one line; the sentence the screen reader announces has all 200 "a" letters

#### Scenario: not saved yet

- **WHEN** Coffee run is moved to the trash, and the move has not been saved yet
- **THEN** no message shows, and the screen reader announces nothing

#### Scenario: switching tabs

- **WHEN** the Groups tab is selected while the message shows
- **THEN** the message is still there; tapping "Undo" still puts Coffee run back

#### Scenario: deleting another one next

- **WHEN** 3 seconds after Coffee run is moved to the trash, Lunch is moved to the trash
- **THEN** once Lunch's move is saved, the screen reader announces "Lunch moved to Trash. Undo available.", and the message's button becomes "Undo deletion of Lunch", with no "Undo deletion of Coffee run"; the message goes away only 5 seconds after Lunch's move is saved, and Coffee run stays in the trash all along

#### Scenario: a group expense deleted after a personal expense

- **WHEN** Coffee run is moved to the trash, and while the message is still there, Brisbane's Dinner is moved to the trash
- **THEN** the message's line changes from "Moved to Trash" to "Deleted from Brisbane", and the button becomes "Undo deletion of Dinner"

### Requirement: LEDGER-74.2 When the Undo message goes away

The mobile app SHALL make the Undo message go away once the Undo time has passed from when the expense's move was saved, the expense staying in the trash; when the screen reader is turned on or off while the message shows, the full Undo time of this expense starts again from that moment, by the screen reader's current state. When, before the message goes away, the expense is restored on Trash or on its group's Deleted Expenses (LEDGER-79.6, LEDGER-243.1), or is permanently deleted on Trash, or the trash is emptied there, the mobile app SHALL make the message go away at once (for an applied event that takes it out of the trash, see SYNC-44.1).

#### Scenario: 5 seconds

- **WHEN** Coffee run is moved to the trash while the screen reader is off
- **THEN** 4.9 seconds after the move is saved, the message still shows, and at 5 seconds it goes away; Trash has Coffee run

#### Scenario: 15 seconds

- **WHEN** Coffee run is moved to the trash while the screen reader is on
- **THEN** 14.9 seconds after the move is saved, the message still shows, and at 15 seconds it goes away

#### Scenario: turning the screen reader on

- **WHEN** the screen reader is off, and 2 seconds after the message shows, the screen reader is turned on
- **THEN** 14.9 seconds from then, the message still shows, and at 15 seconds it goes away

#### Scenario: turning the screen reader off

- **WHEN** the screen reader is on, and 5 seconds after the message shows, the screen reader is turned off
- **THEN** 4.9 seconds from then, the message still shows, and at 5 seconds it goes away

#### Scenario: restoring or permanently deleting on Trash

- **WHEN** Coffee run is moved to the trash, and while the message is still there, it is opened on Trash and "Restore" is tapped, or "Delete Permanently" is chosen and then "Delete" is tapped
- **THEN** once that is saved, the message goes away

#### Scenario: restoring on Deleted Expenses

- **WHEN** Brisbane's Dinner is moved to the trash, and while the message is still there, it is opened on Brisbane's Deleted Expenses and "Restore" is tapped
- **THEN** once that is saved, the message goes away

#### Scenario: emptying the trash

- **WHEN** Coffee run is moved to the trash, and while the message is still there, the trash is emptied on Trash
- **THEN** once that is saved, the message goes away

#### Scenario: restoring another one

- **WHEN** Lunch is already in the trash, Coffee run is moved to the trash, and while the message is still there, Lunch is restored on Trash
- **THEN** Coffee run's message is still there

### Requirement: LEDGER-75.5 Restores the expense when Undo is tapped

WHEN the user taps "Undo" on the Undo message, the mobile app SHALL, without asking for another confirmation, restore this expense from the trash, make the message go away once that is saved, put the expense's card back on the expense list and on the group's screen, by LEDGER-31.5, LEDGER-64.5 and GROUPS-61.7, where it belongs in that screen's sort order (LEDGER-121.1), count it again, by LEDGER-35.6, in the total above the list and in the group's amounts (GROUPS-75.3), and no longer show it on Trash or on its group's Deleted Expenses (LEDGER-77.4, LEDGER-241.2). Restoring also counts as writing this expense (LEDGER-120.1), so when the sort order is Recently Edited, it goes to the top. When its date is not in a screen's period, that screen's period changes to its month by LEDGER-117.2, so after restoring, every screen that can list it has its card; on a screen that is searching, the card is there only when the expense matches the search text (LEDGER-125.2). When this expense's group becomes a read-only copy after the message shows, LEDGER-392.3 applies.

#### Scenario: tapping Undo

- **WHEN** there are Coffee run, 875 USD, and Lunch, 1250 USD; Lunch is moved to the trash, and then "Undo" is tapped
- **THEN** no alert shows, and the message goes away; the cards, from top to bottom, are Lunch, Coffee run again, and the total above the list is "$21.25"; Trash shows only "No deleted expenses."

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

- **WHEN** the app is relaunched after "Undo" is tapped
- **THEN** the cards, from top to bottom, are still Lunch, Coffee run

#### Scenario: a group expense

- **WHEN** Brisbane has Dinner, shared by Taylor, and Taxi, paid by Casey and shared only by Blake; on Brisbane's screen, Taxi is moved to the trash and then "Undo" is tapped, and then Dinner is moved to the trash and then "Undo" is tapped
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

- **WHEN** Lunch is restored on Trash, and then the user goes back to the Settings root screen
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

- **WHEN** next, A is restored on Trash, and then A is moved to the trash again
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

WHEN the user taps "Restore" on Trash's read-only details screen, the mobile app SHALL, without asking for another confirmation, restore this expense from the trash, go back to Trash once that is saved, no longer show the expense on Trash, put it back on the expense list, by LEDGER-31.5, where it belongs in the sort order (LEDGER-121.1), and count it again, by LEDGER-35.6, in the total above the list; tapped again before saving finishes, Restore still restores the expense only once and goes back only once. Restoring also counts as writing this expense (LEDGER-120.1), so when the sort order is Recently Edited, it goes to the top. When its date is not in the expense list's period, the period changes to its month by LEDGER-117.2, so after restoring, the expense list has its card; while searching, the card is there only when the expense matches the search text (LEDGER-125.2). A group expense is restored on its group's Deleted Expenses (LEDGER-243.1).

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

- **WHEN** "Cancel" is tapped after "Delete Permanently" is chosen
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

- **WHEN** there is Tea; Coffee run and Lunch are moved to the trash, "Empty Trash" is tapped on Trash, and then "Empty Trash" in the alert
- **THEN** Trash shows only "No deleted expenses.", with no "Empty Trash" button; Trash on the Settings root screen is "0"; the expense list has only Tea; and the same after the app is relaunched

#### Scenario: where the button is

- **WHEN** Trash is opened while Coffee run is in the trash
- **THEN** "Empty Trash" is above Coffee run's card

#### Scenario: the alert

- **WHEN** "Empty Trash" is tapped
- **THEN** "Empty Trash?" shows, with the message "This permanently deletes the expenses in the Trash.", and the options Cancel and the destructive Empty Trash

#### Scenario: canceling

- **WHEN** "Cancel" is tapped after "Empty Trash"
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

- **WHEN** Trash is opened while the only expense in the trash is Brisbane's Dinner
- **THEN** it shows only "No deleted expenses.", with no "Empty Trash" button

### Requirement: LEDGER-82.2 Shows an alert when a change to the trash cannot be saved

IF moving to the trash, Undo, Restore, Delete Permanently or Empty Trash cannot be saved to the local data, THEN the mobile app SHALL show an alert titled "Unable to Update Trash" with the message "Your change could not be saved. Please try again.", leave the screen as it was, and leave the local data as it was before the action. Only one kind of Undo does not show this alert: when the expense's group has become a read-only copy after the Undo message was shown, only LEDGER-392.3's "Read-only Copy" shows, and the message goes away as that requirement says; the copy is the cause, and trying again would not succeed either.

#### Scenario: moving to the trash

- **WHEN** while the database cannot be written, "Delete expense" is used on Coffee run's card
- **THEN** this alert shows, with no Undo message; Coffee run's card is still on the expense list, and the local data is the same as before

#### Scenario: deleting from the details screen

- **WHEN** while the database cannot be written, "Delete" is chosen on Coffee run's details screen
- **THEN** this alert shows, and the details screen is still open

#### Scenario: Undo

- **WHEN** after Coffee run is moved to the trash, the database cannot be written; "Undo" is tapped
- **THEN** this alert shows, the Undo message is still there, and Coffee run's card is still not on the expense list

#### Scenario: Undo after the group has become a read-only copy

- **WHEN** Lunch is moved to the trash on the screen of the shared ledger Brisbane; while the Undo message is still there, Brisbane becomes a read-only copy, and then the database cannot be written; "Undo" is tapped
- **THEN** only the "Read-only Copy" alert shows (LEDGER-392.3), not this alert; the message goes away, and Lunch is still in the trash

#### Scenario: Restore and Delete Permanently

- **WHEN** while the database cannot be written, "Restore" is tapped on Coffee run's read-only details screen, or "Delete Permanently" is chosen and then "Delete" tapped
- **THEN** this alert shows, the read-only details screen is still open, and Coffee run is still in Trash

#### Scenario: restoring on Deleted Expenses

- **WHEN** while the database cannot be written, Dinner's read-only details screen is opened on Brisbane's Deleted Expenses, and "Restore" is tapped
- **THEN** this alert shows, the read-only details screen is still open, and Dinner is still on Brisbane's Deleted Expenses

#### Scenario: Empty Trash

- **WHEN** while the database cannot be written, the trash holding Coffee run and Lunch is emptied
- **THEN** this alert shows, and Trash still has these two cards

#### Scenario: a write failing partway

- **WHEN** while an expense is moved to the trash or the trash is emptied, one write fails after every write before it succeeded, whichever write it is
- **THEN** this alert shows, and the local data is the same as before the action

#### Scenario: trying again

- **WHEN** after the failure, the database recovers, and Coffee run is moved to the trash again
- **THEN** Coffee run's card leaves the expense list, and the Undo message shows

#### Scenario: tapping Undo again after it could not be saved

- **WHEN** after Coffee run is moved to the trash, the database cannot be written; "Undo" is tapped, and this alert shows; after the database recovers, "Undo" is tapped again
- **THEN** this is a new Undo (LEDGER-75.5): Coffee run comes back to the expense list, the message goes away, and no alert shows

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

- **WHEN** while Dinner is the only expense in Brisbane's trash and Deleted Expenses is open, "Undo" is tapped in the Undo message
- **THEN** without being reopened, Deleted Expenses shows only "No deleted expenses.", with no cards

#### Scenario: while it is open

- **WHEN** while Brisbane's Deleted Expenses is open and lists Dinner, the user switches to the Expenses tab, moves Brisbane's Lunch to the trash, and switches back
- **THEN** the cards from top to bottom are Lunch, Dinner

#### Scenario: an archived group

- **WHEN** while Dinner is in the trash, Brisbane is archived; Brisbane's screen is opened from Archived Groups, and then its Deleted Expenses
- **THEN** Settings is still selected on the tab bar, and there is Dinner's card

#### Scenario: before reading finishes

- **WHEN** with Dinner in Brisbane's trash, its Deleted Expenses is opened, and the stored expenses have not been read yet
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
- **THEN** the read-only details screen is pushed on the Settings tab; after "Group" "Brisbane" come "Status" "Archived · Read-only"; there is no "Shared history" and no description with it

#### Scenario: restored by Undo after it is opened

- **WHEN** Dinner is moved to the trash; while the message is still there, its read-only details screen is opened, and then "Undo" is tapped in the message
- **THEN** the read-only details screen shows only "Expense not found.", with no "Restore"

#### Scenario: restored by another phone after it is opened

- **WHEN** Brisbane is a shared ledger, and another phone moved Dinner to the trash; after its read-only details screen is opened, the event of the other phone restoring it is applied
- **THEN** the read-only details screen shows only "Expense not found.", with no "Restore"

#### Scenario: an expense split by percentage

- **WHEN** Dinner, stored as By percentage, Taylor 70, Casey 30, is moved to the trash, and its card is tapped on Brisbane's Deleted Expenses
- **THEN** on the read-only details screen, after the "SPLIT" section come "HOW IT WAS SPLIT", "Split", "By percentage", "Taylor (You)", "70%", "Casey", "30%"

### Requirement: LEDGER-243.1 Tapping Restore on Deleted Expenses' read-only details screen restores the group expense

WHEN the user taps "Restore" on a read-only details screen of Deleted Expenses, the mobile app SHALL restore the expense from the trash without asking for another confirmation and, once that is saved, go back to Deleted Expenses, where it no longer appears, put it back on the expense list and the group's screen as LEDGER-64.5 and GROUPS-61.7 say, in the place each screen's sort puts it (LEDGER-121.1), and count it, as LEDGER-35.6 says, in the total above the list and in the group's amounts (GROUPS-75.3). Any member's phone can restore it, not only the one that deleted it: in a shared ledger, the event a restore writes follows sync's SYNC-24.1, and the same holds for an expense another phone deleted. When the group is archived, it is restored all the same, and goes back onto the archived group's screen, view-only as LEDGER-67.2 says; a read-only copy's expense cannot be restored (LEDGER-222.2). Tapping again before saving finishes still restores only once and goes back only once. Restoring also counts as writing the expense (LEDGER-120.1), so under the sort Recently Edited it goes to the top. When its date is not in a screen's period, that screen's period changes to its month as LEDGER-117.2 says, so after restoring, every screen that can list it has its card; on a screen that is searching, it has it only when the expense matches the search text (LEDGER-125.2); when a screen's filters keep it out, LEDGER-142.1 applies.

#### Scenario: restoring

- **WHEN** Brisbane has Lunch; Dinner, which Taylor shares, is moved to the trash, opened on Brisbane's Deleted Expenses, and "Restore" is tapped
- **THEN** no alert shows; it goes back to Deleted Expenses, which shows only "No deleted expenses."; Brisbane's screen and the expense list have Dinner's card again, and Brisbane's total counts it again

#### Scenario: a group expense that does not involve you

- **WHEN** on Brisbane's screen, Taxi, paid by Casey and shared only by Blake, is moved to the trash, opened on Brisbane's Deleted Expenses, and "Restore" is tapped
- **THEN** it goes back to Deleted Expenses, which shows only "No deleted expenses."; Brisbane's screen has Taxi's card again, and the expense list does not

#### Scenario: deleted by another phone

- **WHEN** Brisbane is a shared ledger, and the event of another phone moving Dinner to the trash is applied; Dinner is opened on Brisbane's Deleted Expenses, and "Restore" is tapped
- **THEN** Brisbane's screen has Dinner's card again; the events waiting to upload have one more, an event changing Dinner's "whether it is in the trash" to no

#### Scenario: tapping again before saving finishes

- **WHEN** "Restore" is tapped, and tapped again before saving finishes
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

- **WHEN** after "Older" is expanded, the user goes back to Brisbane's screen and opens Deleted Expenses again
- **THEN** "Older" is collapsed, and there is no card of Dinner

#### Scenario: new data while it is open

- **WHEN** "Older" is expanded; while Deleted Expenses is open, the user goes to the Expenses tab, moves Brisbane's Lunch to the trash, and comes back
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

The mobile app SHALL open a group's New Repayment with the URL `/repayments/new?groupId=<group ID>`: its navigation bar title is "New Repayment", its header has the cancel "Cancel" and the confirm "Add" (SHELL-47.2, SHELL-48.3), and, like the expense form, it rises from the bottom of the screen and covers the tab bar, as a sheet on iOS, and on Android as a full screen with its own header (LEDGER-12.1); when opened from Balances (groups' GROUPS-178.1), it covers Balances, and after the form closes, Balances shows again. IF the URL's group ID is not the group ID of any group, THEN the mobile app SHALL make New Repayment show only "Group not found.", with only "Cancel" in the header and no "Add".

#### Scenario: opened from Balances

- **WHEN** on iOS, "Record Repayment" is tapped on Brisbane's Balances
- **THEN** a sheet titled "New Repayment" rises from the bottom and covers the tab bar and Balances, the URL is `/repayments/new` with Brisbane's group ID added, and the header has "Cancel" on the left and "Add" on the right

#### Scenario: Android

- **WHEN** on Android, "Record Repayment" is tapped on Brisbane's Balances
- **THEN** New Repayment is a full screen with its own header, and the header has "Cancel" and "Add"

#### Scenario: after closing

- **WHEN** "Cancel" is tapped on New Repayment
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

- **WHEN** the From list is opened, or the To list
- **THEN** the two lists are both, in order, "Taylor (You)", "Casey" and "Blake"; in the From list "Taylor (You)" is marked as selected, and in the To list no option is marked as selected

#### Scenario: choosing people

- **WHEN** "Casey" is chosen in From, and "Taylor (You)" is chosen in To
- **THEN** the two rows are "From, Casey" and "To, Taylor (You)"

#### Scenario: a former member and a renamed member

- **WHEN** Brisbane has Dinner, split between Taylor, Casey and Blake; after Blake is removed from Brisbane and Casey is renamed "Cass", New Repayment is opened
- **THEN** the From and To lists are each, in order, "Taylor (You)", "Cass" and "Blake"; after "Blake" is chosen in From, that row is "From, Blake"

#### Scenario: in the order they were removed

- **WHEN** Dinner is split between Taylor, Casey and Blake, Blake and Casey are removed from Brisbane in that order, and then Riley is added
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

- **WHEN** on Android, "To, not selected" is tapped, and then "Cancel" is tapped or the back button is pressed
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

- **WHEN** next that JPY repayment is deleted (LEDGER-377.1), and New Repayment is opened again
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

- **WHEN** the form's currency is USD, and the amount is "12.345", or "10000000000.00"; or it is "9999999999.99"
- **THEN** with the first two, Add is disabled; with "9999999999.99", Add can be tapped

#### Scenario: full-width digits

- **WHEN** From and To are selected, and the amount is "１２．５０"
- **THEN** Add can be tapped, and the amount saved is 1250 USD

#### Scenario: more than is owed

- **WHEN** Casey owes 20.00 USD in Brisbane, From is "Casey", To is "Taylor (You)", and the amount is "25"
- **THEN** Add can be tapped

### Requirement: LEDGER-344.1 Tapping Add saves the repayment

WHEN the user taps Add on New Repayment, the mobile app SHALL save in the local data a new repayment that belongs to this group, and close the form: the payer is From's member ID, the receiver is To's member ID, the amount is the amount field's text turned into minor units of the form's currency by LEDGER-19.1 and LEDGER-2.1, the currency is the form's currency, and the date is the form's date; it has its own ID, and is still there after the app relaunches; tapping Add again before saving finishes still saves only one. Any member can record a repayment for any two people in the From and To lists, members with no phone and the former members in the lists included: neither the payer nor the receiver has to be you. Once it is saved, this group's amounts (groups) show the new nets without being opened again, and so does a Balances that is still open.

#### Scenario: someone else repays you

- **WHEN** today is `2026-10-30`, and on Brisbane's New Repayment From "Casey" and To "Taylor (You)" are chosen, the amount is "20", and Add is tapped
- **THEN** the form closes; the local data has one more repayment of Brisbane's: the payer is Casey's member ID, the receiver is Taylor's member ID, the amount 2000, the currency USD, and the date `2026-10-30`

#### Scenario: recording for others

- **WHEN** Casey and Blake are members added from Members, with no phone; From "Blake" and To "Casey" are chosen, the amount is "12.50", the date `2026-10-28` is chosen, and Add is tapped
- **THEN** the repayment saved is Blake repaying Casey 1250 USD, dated `2026-10-28`

#### Scenario: a former member repays you

- **WHEN** Blake owes Taylor 20.00 USD; after Blake is removed from Brisbane, From "Blake" and To "Taylor (You)" are chosen, the amount is "20", and Add is tapped
- **THEN** in the repayment saved, the payer is Blake's member ID; on Balances, Blake's row is "Settled up"

#### Scenario: a currency without decimals

- **WHEN** "JPY" is chosen in Currency, the amount is "1500", and Add is tapped
- **THEN** the repayment saved has the amount 1500 and the currency JPY

#### Scenario: tapping two times in a row

- **WHEN** Add is tapped two times in a row before saving finishes
- **THEN** the local data has only one more repayment

#### Scenario: Balances is new at once

- **WHEN** Casey owes Taylor 20.00 USD, New Repayment is opened from Balances, and Casey repaying Taylor 20.00 is recorded
- **THEN** after the form closes, on the Balances that is still open, Taylor and Casey are each "Settled up"

#### Scenario: relaunching

- **WHEN** after a repayment is recorded, the app relaunches
- **THEN** this repayment is still there, Brisbane's screen has its row, and the nets are the same as before the relaunch

### Requirement: LEDGER-345.1 Closes New Repayment at once when there are no changes

WHEN New Repayment has no changes and the user taps Cancel, swipes the form down to close it, or presses Android's back button, the mobile app SHALL close the form at once, without showing an alert, and save no repayment.

#### Scenario: cancelling right after opening

- **WHEN** after New Repayment is opened, Cancel is tapped, or the form is swiped down on iOS, or the back button is pressed on Android
- **THEN** the form closes, there is no alert, and the local data has no new repayment

#### Scenario: changed and changed back

- **WHEN** "20" is typed in the amount field and then cleared, and then Cancel is tapped
- **THEN** the form closes at once

### Requirement: LEDGER-346.1 Confirms before discarding when New Repayment has changes

IF New Repayment has changes and the user taps Cancel, swipes the form down to close it, or presses Android's back button, THEN the mobile app SHALL not close the form yet, and show an alert titled "Discard Changes?" with the message "Your changes will not be saved.", whose options are "Keep Editing" and the destructive "Discard": tapping Keep Editing stays on the form and keeps what was typed, and tapping Discard closes the form without saving.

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

IF a repayment cannot be saved to the local data, THEN the mobile app SHALL show an alert titled "Unable to Save Repayment" with the message "Your repayment could not be saved. Please try again.", keep the form open with what was typed, and leave the local data with no new repayment and the group's amounts unchanged; tapping Add again after recovery saves only one.

#### Scenario: the write fails

- **WHEN** while the local data cannot be written, Add is tapped on a New Repayment with From, To and the amount chosen
- **THEN** "Unable to Save Repayment" shows, the form is still open, From, To and the amount are all still there, and the local data has no repayment

#### Scenario: saving again after recovery

- **WHEN** after writing recovers, Add is tapped again
- **THEN** the form closes, and the local data has only one repayment

### Requirement: LEDGER-349.1 An archived group or a read-only copy cannot record repayments

IF the user taps Add on New Repayment, and this group is archived or is a read-only copy (sync's SYNC-302.1), THEN the mobile app SHALL not save, keep the form open with what was typed, and show an alert: for an archived group, titled "Archived Group" with the message "Restore this group before recording a repayment."; for a read-only copy, titled "Read-only Copy" with the message "This group is a read-only copy. Repayments can't be recorded.", even when the group is archived as well. A group that is archived or becomes a read-only copy only after the form opens is stopped by this requirement too.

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

WHILE the group's screen is not searching (LEDGER-125.2) and has no filter (LEDGER-129.1), the mobile app SHALL show, in the list on the group's screen, one row for each of this group's repayments that is not in the trash and whose date is in the period (LEDGER-107.2), those that do not involve you included, ordered together with the expense cards in this screen's sort order (LEDGER-121.1): in sorting, a repayment's date is taken as the date, its amount as the number of the card amount, and its last modified time as the last modified time; on the same day, repayments and expenses are ordered together by the order in which they were stored, the one stored later first under Newest First (LEDGER-28.1), where the order in which a repayment was stored is the order in which it was recorded, and for a repayment another phone recorded, the order in which its units were all there on this phone (sync's SYNC-389.3); editing and restoring do not change it, and neither does an expense stored before or after it being moved to the trash or permanently deleted (LEDGER-81.3); where LEDGER-121.1 says how to order equal times or numbers, repayments and cards are also ordered together by this order. A repayment's last modified time follows the rule for expenses (LEDGER-120.1): it is the moment this phone last wrote this repayment. When the user records it on this phone (LEDGER-344.1), saves a change to it (LEDGER-374.2), moves it to the trash or restores it (LEDGER-377.1, LEDGER-378.1, LEDGER-381.1), or chooses Use Mine to save your unit again (LEDGER-386.1), it is the current moment of the phone's clock, so for a repayment this phone recorded that has not since been edited or deleted, nor changed by a received event, it is the moment it was recorded. When applying a received event makes its units all there, or changes this stored repayment, it is the milliseconds of that event's stamp, unchanged when that is earlier than the one recorded (sync's SYNC-389.3); for a repayment stored from a snapshot, and for one received before this build and stored only when sync starts, it is the milliseconds of the latest stamp among its three units (SYNC-389.3, SYNC-427.2); a repayment kept on joining again follows LEDGER-354.4. What does not write this repayment does not change it: a member being renamed, the same event received again, Keep Current (LEDGER-386.1), writing the missing units of a repayment whose record is still missing units as events (SYNC-427.2), and its event being rolled back (SYNC-426.1) all do not count. Like an expense's, the last modified time stays only on this phone and is not written into the sync events. Above repayment rows the date shows as in LEDGER-102.1, and sections are counted as for cards: consecutive cards and repayment rows of the same day are one section, showing the date only once. A repayment row is a card with the same look as an expense card, with the role button, and tapping it pushes this repayment's details screen (LEDGER-370.1); it has no Delete, deleting being on its details screen (LEDGER-377.1): swiping it left is the same as for a card without Delete (LEDGER-84.2), revealing no "Delete" and not opening the details screen, swiping left or right does not change the period (LEDGER-114.2), and there is no "Delete expense" action either. At the far left, where a card has its emoji, is an icon, the SF Symbol `arrow.left.arrow.right` on iOS and the Material Symbols `swap_horiz` on Android, in the secondary text color; on the icon's right, the top line is "<payer> paid <receiver>" with the amount on its right, the amount being the repayment's full amount in the phone region's currency format (LEDGER-40.2); the bottom line is "Repayment". The names are the members' current names, and for a former member the name stored for them; when the payer is you it is "You paid <receiver>", and when the receiver is you it is "<payer> paid you"; when this line does not fit, its text's end fades out with a gradient (SHELL-68.1), and the amount shows in full. The screen reader reads this row as one button, with the accessibility label "<top line's text>, <amount>, Repayment, <date>", the date in the phone region's date format (LEDGER-30.2), and does not read the icon. When the screen has expense cards, the sort button is on the line of the list's first date (LEDGER-122.5), which, when the list starts with a repayment row, is the date line above that row. When the screen has no expense cards, the repayment rows are below the explanation in the cards' place (groups' GROUPS-20.2, LEDGER-116.3), there is then no sort button (LEDGER-122.5), and the repayment rows are still ordered in this screen's sort order. The screens of an archived group and of a read-only copy list repayment rows just the same. The list follows the stored repayments: once a repayment is saved (LEDGER-344.1), it has its row without the group's screen being opened again; once an edit, deletion or restore of it is saved, the list also shows the new data.

#### Scenario: someone else repays you

- **WHEN** the name is "Taylor", today is `2026-10-30`, Brisbane has today's Dinner, Casey repaying Taylor 20.00 USD today is recorded, and the user goes back to Brisbane's screen
- **THEN** below "Oct 30, 2026" are, from top to bottom, the repayment row and Dinner's card, the date showing only once; the repayment row has, in order, "Casey paid you", "$20.00" and "Repayment", and its accessibility label is "Casey paid you, $20.00, Repayment, Oct 30, 2026"; it is one button with no other button inside, and has no "Delete expense" action

#### Scenario: you repay someone else, and a repayment between others

- **WHEN** Taylor repaying Casey 5.00 USD and Blake repaying Casey 12.50 USD are recorded
- **THEN** the top lines of the two rows are "You paid Casey" and "Blake paid Casey" respectively

#### Scenario: the icon

- **WHEN** a repayment row is looked at on iOS, or on Android
- **THEN** the icon at the far left is `arrow.left.arrow.right` on iOS and `swap_horiz` on Android, in the secondary text color; the screen reader does not read it

#### Scenario: a very long name

- **WHEN** after Casey is renamed to 200 "a" letters, the row of Casey repaying Taylor 20.00 USD is looked at
- **THEN** the top line takes only one line, its end fading out with a gradient; "$20.00" shows in full; the accessibility label has all 200 "a" letters

#### Scenario: a former member and a renamed member

- **WHEN** after Blake repaying Casey 12.50 USD is recorded, Casey is renamed "Cass", and then Blake is removed from Brisbane
- **THEN** that row is "Blake paid Cass"

#### Scenario: by date and by the order stored

- **WHEN** today is `2026-10-30`, and in Brisbane, in order, today's Dinner is added, Casey repaying Taylor 20.00 today is recorded, and then today's Taxi is added, and Blake repaying Taylor 5.00 on `2026-10-28` is also recorded
- **THEN** below "Oct 30, 2026" are, from top to bottom, Taxi, "Casey paid you" and Dinner; below them are "Oct 28, 2026" and "Blake paid you"

#### Scenario: another sort order

- **WHEN** the sort order of Brisbane's screen is changed to Oldest First; or to Highest Amount, with Dinner 60.00, Taxi 25.00, and the two repayments 20.00 and 5.00
- **THEN** under Oldest First, from top to bottom, are "Blake paid you", Dinner, "Casey paid you" and Taxi; under Highest Amount, Dinner, Taxi, "Casey paid you" and "Blake paid you"; under Lowest Amount, "Blake paid you", "Casey paid you", Taxi and Dinner

#### Scenario: equal amounts

- **WHEN** today is `2026-10-30`, and in Brisbane, in order, today's Dinner of 20.00 is added, Casey repaying Taylor 20.00 today is recorded, and then Blake repaying Taylor 20.00 on `2026-10-28` is recorded, and the sort order is changed to Highest Amount, or to Lowest Amount
- **THEN** under each of the two sort orders, from top to bottom, are "Casey paid you", Dinner and "Blake paid you": those with equal amounts are in Newest First's order, the one stored later first on the same day

#### Scenario: Recently Edited

- **WHEN** in Brisbane, today's Dinner and today's Taxi are added, in order, then Casey repaying Taylor 20.00 on `2026-10-28` is recorded, and the sort order is changed to Recently Edited
- **THEN** from top to bottom are "Casey paid you", Taxi and Dinner: the repayment is ordered by the moment it was recorded, not by its date, and is not placed after the cards either

#### Scenario: Recently Edited, the same moment

- **WHEN** the phone's clock stays at one moment, and in Brisbane, in order, Dinner is added, Casey repaying Taylor 20.00 is recorded, and then Taxi is added, and the sort order is changed to Recently Edited
- **THEN** from top to bottom are Taxi, "Casey paid you" and Dinner: of those with the same moment, the one stored later comes first

#### Scenario: a repayment in the trash

- **WHEN** the "Casey paid you" repayment is deleted (LEDGER-377.1)
- **THEN** the list has no row for it; after it is restored, the list has it again

#### Scenario: the sort button when a repayment row comes first

- **WHEN** today is `2026-10-30`, Brisbane has Dinner on `2026-10-28`, Casey repaying Taylor 20.00 today is recorded, and the sort order is Newest First
- **THEN** the sort button is on the "Oct 30, 2026" line, that is, above the repayment row; the "Oct 28, 2026" line has no sort button

#### Scenario: an expense stored before it permanently deleted

- **WHEN** today, in order, Brisbane's Dinner is added, the personal expense Coffee run is added, Casey repaying Taylor 20.00 is recorded, and then Brisbane's Taxi is added; Coffee run is moved to the trash, and the trash is emptied on Settings' Trash
- **THEN** before the emptying and after it, Brisbane's screen shows, from top to bottom, Taxi, "Casey paid you" and Dinner

#### Scenario: a repayment row between cards of the same day

- **WHEN** today, in order, Dinner is added, Casey repaying Taylor 20.00 is recorded, and then Taxi is added
- **THEN** "Oct 30, 2026" shows only once, above Taxi

#### Scenario: the period

- **WHEN** today is `2026-10-30`, Brisbane has today's Dinner, Casey's repayment of 20.00 to Taylor today and Blake's repayment of 5.00 to Taylor on `2026-09-30`, and the period is changed to this month
- **THEN** the list has Dinner and "Casey paid you", and not "Blake paid you"; when it is changed to last month, below "No Expenses in September 2026" are "Sep 30, 2026" and the "Blake paid you" row, with no sort button

#### Scenario: only a repayment left

- **WHEN** Brisbane's only expense, Dinner, is moved to the trash, and Brisbane has Casey's repayment of 20.00 to Taylor
- **THEN** below "No expenses in this group yet." are the date and the "Casey paid you" row

#### Scenario: an archived group

- **WHEN** after Brisbane is archived, its screen is opened from Archived Groups
- **THEN** the list still has the "Casey paid you" row

### Requirement: LEDGER-351.1 Lists no repayments while there is a filter or a search

WHILE the group's screen has a filter (LEDGER-129.1) or is searching (LEDGER-125.2), the mobile app SHALL show no repayment rows: filtering and searching look for expenses, and the count (LEDGER-126.2, LEDGER-137.1) counts only expenses too; once every filter is removed and searching has ended, the repayment rows come back as in LEDGER-350.3. Your net does not follow the filter (groups' GROUPS-69.6), so while there is a filter it still counts repayments.

#### Scenario: with a filter

- **WHEN** Brisbane has Dinner 60.00 USD, paid by Taylor, and Casey's repayment of 20.00 USD to Taylor, and "You" is selected under Paid by in Filters
- **THEN** the list has only Dinner's card, the count on that line is "1 item", and there is no "Casey paid you"; your net still counts this repayment

#### Scenario: while searching

- **WHEN** "paid" is searched for on Brisbane's screen, or "casey" is
- **THEN** in each case there is no repayment row

#### Scenario: removing the filter

- **WHEN** "Clear Filters" is tapped
- **THEN** the "Casey paid you" row is in the list again

### Requirement: LEDGER-352.1 Changes the period and removes the filter when a recorded repayment would not show

WHEN the user saves a repayment on New Repayment (LEDGER-344.1), and its date is not in the period of this group's screen, the mobile app SHALL change that screen's period to the month of this repayment's date (as LEDGER-117.2 does for an expense); when that screen has a filter, it SHALL remove its filter (LEDGER-139.1, as LEDGER-142.1 does for an expense the filter hides); the two can happen together, so that once the form and Balances have closed and the group's screen shows again, this repayment's row is there. When the date is in the period, the period does not change, and when there is no filter, nothing is removed. When that screen is searching, the period and the filter are handled just the same, and the search does not end: the row is there only after the search ends (LEDGER-351.1). The expense list's period and filter do not change.

#### Scenario: the date not in the period

- **WHEN** today is `2026-10-30`, the period of Brisbane's screen is this month, and Casey repaying Taylor 20.00 on `2026-09-30` is recorded
- **THEN** when Brisbane's screen shows again, the period is "September 2026", and the list has the "Casey paid you" row

#### Scenario: the date in the period

- **WHEN** the period is the whole period, or this month, and a repayment dated today is recorded
- **THEN** the period does not change

#### Scenario: with a filter

- **WHEN** the filter of Brisbane's screen is Casey under Paid by, and Casey repaying Taylor 20.00 today is recorded
- **THEN** when Brisbane's screen shows again, there is no capsule row, and the list has the "Casey paid you" row and all the expenses

### Requirement: LEDGER-353.2 Repayments count only toward the net

The mobile app SHALL make repayments change only the net (groups): a repayment is not an expense, and does not appear on the expense list, Trash, Insights or the category expenses screen; a repayment that has not been deleted does not appear on Deleted Expenses either (for repayments in the trash, see LEDGER-379.1); and it does not count toward the total above the list on the expense list and on the group's screen (LEDGER-35.6, groups' GROUPS-68.9), the count, your share, or Balances' paid and share, nor toward the expense count of the import's summary (backup's BACKUP-30.1).

#### Scenario: the total and Insights

- **WHEN** the name is "Taylor", today is `2026-10-30`, Brisbane has only today's Dinner 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, and Casey repaying Taylor 20.00 USD today is recorded
- **THEN** the total on Brisbane's screen is still "$60.00"; on the Insights opened by tapping the total, the total is still "$60.00"; on the personal Insights, this month's total is still "$20.00"

#### Scenario: what you repay someone else is not your expense either

- **WHEN** Taylor repaying Casey 5.00 USD today is also recorded
- **THEN** none of these three totals changes; the expense list's total is still "$20.00", and there is no "You paid Casey"

#### Scenario: the expense list

- **WHEN** the Expenses tab is then selected
- **THEN** the expense list has only Dinner's card, the total is "$20.00", and there is no "Casey paid you"; searching for "paid" gives no results either

#### Scenario: Insights' categories and count

- **WHEN** Dinner's category is Food & Dining, and after those two repayments are recorded, Brisbane's Insights is opened, and then the "Food & Dining" row is tapped
- **THEN** Insights has only one category, "Food & Dining", at "$60.00", and no category for repayments; the category expenses screen has only Dinner's card, with the count 1, and has no "Casey paid you" or "You paid Casey"

#### Scenario: Deleted Expenses

- **WHEN** no repayment has been deleted, and Brisbane's Deleted Expenses is opened
- **THEN** only "No deleted expenses." shows

### Requirement: LEDGER-354.4 A group's repayments stay on this phone when it is not a shared ledger, and sync to the other members when it is

The mobile app SHALL keep the repayments of a group that is not a shared ledger only in this phone's local data: recording, editing, deleting and restoring them write no sync events, the events waiting to upload do not change, and the local data keeps no record for them either. When the group becomes a shared ledger, its repayments become records of this shared ledger (sync's SYNC-420.1); in a shared ledger, recording, editing, deleting and restoring a repayment are all written as events (SYNC-421.1 to SYNC-423.1), and after syncing with the API, every member's phone stores the same repayments and calculates the same nets (SYNC-428.1). A repayment another phone recorded is a repayment of this group (SYNC-389.3): this spec's and groups' rules for repayments are the same for it, and any member can edit, delete and restore any one. A repayment that a shared ledger stores but whose synced record is still missing units (SYNC-427.2), such as one recorded before this build, is shown in the same way, counts toward the net in the same way, and can be edited, deleted and restored in the same way. WHEN the imported snapshot replaces the read-only copy on this phone (sharing's SHARING-289.6), the mobile app SHALL keep each of the copy's repayments, those in the trash too, without asking, and handle them by the snapshot in the same SQLite transaction. When the snapshot has no record of the repayment with this ID, this repayment stays as it is: its ID, content, whether it is in the trash, last modified time and its place in the list's order (LEDGER-393.1) all stay unchanged, and one in the trash is still listed in its former place on Deleted Expenses (LEDGER-379.1); it is a repayment recorded only on this phone, and once the later sync download is done, it is written as events and sent to the other members (SYNC-427.2). When the snapshot has a record of the repayment with this ID with all three units, the one stored is the result of the snapshot's merge (SYNC-389.3): its content and whether it is in the trash follow the snapshot. When the snapshot has only some of the units of the repayment with this ID and no tombstone for it, as when this phone recorded it and then uploaded only some of its units before being removed, this repayment is stored just the same, and is not deleted because the snapshot lacks units: the units the snapshot has follow the snapshot, the units the snapshot does not have keep the values the copy stored, and it is a repayment whose record is still missing units, shown just the same and counting toward the net just the same; once the later sync download is done, the units the snapshot does not have are written as events and sent to the other members (SYNC-427.2), and once the other members' phones receive them, all three units are there, and every phone stores the same repayment and calculates the same net. In these two cases, its order within its day does not change (LEDGER-393.1), and its last modified time is the later of these two: the one recorded before, and the milliseconds of the latest stamp among its units in the snapshot; one that is in the trash by the snapshot counts as seen by this phone (groups' GROUPS-175.3). When the snapshot has only a tombstone for the repayment with this ID, that is, when the group has permanently deleted it, it is no longer stored, one in the trash included, the same as when applying a permanent deletion event (SYNC-389.3): kept, it would be only on this phone, since SYNC-427.2 writes no events for a repayment with a tombstone either, and other phones would never see it. So the copy's unsent edits, deletions and restores of repayments the group already has are gone, like the copy's other unsent changes; repayments that were never sent are themselves kept and sent later, and the alert before the request is sent does not count them as changes that will be lost (sharing's SHARING-226.4). WHEN the imported snapshot replaces this phone's own copy, that is, a group that is not a shared ledger (SHARING-226.4, SHARING-289.6), the mobile app SHALL not keep that copy's repayments: they are deleted along with that copy's other data, and after the replacement this group's repayments are the snapshot's repayments (SYNC-389.3), those in the trash too; repayments only that copy had are gone and are not sent to the other members, as "Replace Your Copy?" says.

#### Scenario: a group that is not a shared ledger

- **WHEN** the name is "Taylor", Brisbane is a shared ledger and Tokyo is not; a repayment is recorded in Tokyo, its amount is changed, it is deleted, and then "Undo" is tapped
- **THEN** after each step the events waiting to upload are the same as before, and the local data has kept no record for Tokyo

#### Scenario: a repayment another phone recorded can be edited

- **WHEN** Brisbane is a shared ledger, and Taylor repaying Casey 50.00 USD, recorded by another phone, is applied; on Brisbane's screen the "You paid Casey" row is tapped, "Edit" is tapped, the amount is changed to "60.00", and Save is tapped
- **THEN** once it is saved, the details screen shows "$60.00", and this phone has written one event for this edit (SYNC-422.1)

#### Scenario: a repayment another phone recorded can be deleted

- **WHEN** "Delete" is chosen on that repayment's details screen
- **THEN** it moves to Brisbane's Deleted Expenses, there is an Undo message, and this phone has written one event for this deletion (SYNC-423.1)

#### Scenario: joining again, the group does not have this repayment

- **WHEN** Brisbane on this phone is a read-only copy that stores a repayment the group does not have; the phone requests with a new invite, is approved, and the imported snapshot replaces the copy
- **THEN** after the replacement this repayment is still there, its ID, payer, receiver, amount, currency and date all as before, and Brisbane's screen has its row; after the next sync, this phone's snapshot has its record, with all three units

#### Scenario: joining again, a repayment the group does not have is in the trash

- **WHEN** the name is "Dana", this phone's copy stores a deleted repayment of 20.00 USD from Dana to Taylor that the group does not have; this phone joins again, and the imported snapshot replaces the copy
- **THEN** after the replacement Brisbane's screen has no "You paid Taylor" row, and your net does not count it; Brisbane's Deleted Expenses has the "You paid Taylor" row; after it is restored, your net counts the 20.00 again

#### Scenario: joining again, the group's repayment is different

- **WHEN** the copy stores a repayment of 20.00 USD from Dana to Taylor, and the repayment with the same ID in the snapshot is 30.00 USD
- **THEN** after the replacement this repayment is 30.00 USD, and there is only one

#### Scenario: joining again, the group's repayment is in the trash

- **WHEN** the copy stores that 20.00 USD one, and the repayment with the same ID in the snapshot is in the trash
- **THEN** after the replacement it is not on Brisbane's screen, your net does not count it, it is listed on Deleted Expenses, and Group actions has no dot

#### Scenario: joining again, the snapshot has only part of this repayment

- **WHEN** the copy stores a repayment of 20.00 USD from Dana to Taylor, and the local data has no record of it; the repayment with the same ID in the snapshot has only the money unit, a repayment of 25.00 USD from Dana to Taylor; this phone joins again, the imported snapshot replaces the copy, and then this phone and Taylor's phone sync, one after the other
- **THEN** after the replacement this repayment is still there, at 25.00 USD, its date as before, not in the trash, and Brisbane's screen has its row; after the sync, Taylor's phone stores it too, on each of the two phones it is the same 25.00 USD, and the nets are the same

#### Scenario: joining again, the group has permanently deleted this repayment

- **WHEN** the copy stores that 20.00 USD one, and the repayment with the same ID in the snapshot has only a tombstone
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

- **WHEN** the "Casey paid you" row is tapped two times in a row
- **THEN** only one details screen is pushed; going back once returns to Brisbane's screen

#### Scenario: going back

- **WHEN** the user goes back on the details screen, or presses the back button on Android
- **THEN** it returns to Brisbane's screen

#### Scenario: a repayment that does not exist

- **WHEN** the app is opened with `/groups/repayments/00000000-0000-4000-8000-000000000000`
- **THEN** the Groups tab is selected, the details screen's title is "Repayment", it shows only "Repayment not found.", and the header has no "Edit" and no "Repayment actions"

#### Scenario: a repayment in the trash

- **WHEN** after this repayment is deleted (LEDGER-377.1), the app is opened with `/groups/repayments/` followed by its ID
- **THEN** the details screen shows only "Repayment not found.", and the header has no "Edit" and no "Repayment actions"

### Requirement: LEDGER-371.1 A repayment's details screen's content

The mobile app SHALL show on a repayment's details screen, from top to bottom: "<payer> paid <receiver>", written the same way as the top line of the repayment's row (LEDGER-350.3), that is, "You paid <receiver>" for a repayment you made and "<payer> paid you" for one made to you, where each name is the member's current name, and for a former member the name stored for them, shown in full, not truncated; the repayment's full amount with the date in gray on the right of the same row, in the phone region's formats (LEDGER-40.2); then a section with no title, holding "Group" and the group's name. The details screen has no category, no note, and no "YOUR POSITION", "PAID BY" or "SPLIT". The header is laid out as on an expense's details screen (LEDGER-72.2), with an edit action named "Edit" (SHELL-52.1, LEDGER-372.1) and, on its right, a menu named "Repayment actions" (SHELL-47.2, SHELL-48.3), which holds only a destructive "Delete" (SHELL-53.1, LEDGER-377.1).

#### Scenario: someone else repays you

- **WHEN** the name is "Taylor", and the details screen of Brisbane's repayment of 20.00 USD from Casey to Taylor on `2026-10-30` is opened
- **THEN** from top to bottom are "Casey paid you", "$20.00", "Oct 30, 2026", "Group" and "Brisbane", with no other text

#### Scenario: you repay someone else, and a repayment between others

- **WHEN** the details screen of a repayment of 5.00 USD from Taylor to Casey is opened; or that of one of 12.50 USD from Blake to Casey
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

- **WHEN** the From list, or the To list, is opened
- **THEN** the two lists are both, in order, "Taylor (You)", "Casey" and "Blake"; in the From list "Casey" is marked as selected, and in the To list "Taylor (You)" is marked as selected

#### Scenario: the currency

- **WHEN** the phone region's currency is USD, Brisbane has Dinner in USD and Sushi in JPY, and the Edit Repayment of a repayment of 1500 JPY from Taylor to Casey is opened
- **THEN** it is "Currency, JPY", whose list is "JPY" and "USD", in order, with "JPY" marked as selected; the amount field is "Amount in JPY", holding "1500"

#### Scenario: a former member

- **WHEN** a repayment of 5.00 USD from Blake to Casey is recorded, and after Blake is removed from Brisbane, no expense has Blake; this repayment's Edit Repayment is opened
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

- **WHEN** the amount is changed to "15"; then back to "20.00"
- **THEN** while the amount is "15", Save can be tapped; after it is changed back, Save is disabled

#### Scenario: invalid amounts

- **WHEN** the amount is cleared, or changed to "0", "-5", "abc" or "12.345"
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

WHEN the user taps Save on Edit Repayment, the mobile app SHALL change this repayment's payer, receiver, amount, currency and date to the form's, converted the same as in LEDGER-344.1, and once it is saved, close the form and return to the details screen: its ID and group stay the same, the local data has no extra repayment, and after the app relaunches it is still as changed; tapping Save again before saving finishes still saves only once. When every value the form is to save is the same as what this repayment stored when the form was opened — the amount only written another way, for example "20.00" changed to "20", in which case Save can be tapped (LEDGER-373.1) — tapping Save does not write this repayment: the form closes as usual and returns to the details screen, the stored repayment and its last modified time are unchanged, and for a shared ledger no event is written either (sync's SYNC-422.1). As when recording a repayment, any member can change any repayment, and the payer and receiver can be changed to any two people in the lists, not necessarily you. An edit counts as writing this repayment, and its last modified time is the time on the phone's clock at that moment (LEDGER-350.3); its place within its day still follows the order in which it was recorded, and does not change because of the edit; when the date is changed, it is placed in the new date by that order. Once it is saved, the group's amounts (groups' GROUPS-75.3) are calculated with the changed repayment without reopening, and its row on the group's screen shows the new content too. An edit does not change the period of the group's screen or remove its filter, the same as editing an expense (LEDGER-117.2, LEDGER-142.1): a repayment whose date is changed to outside the period leaves the list, and is seen only once the period is changed to include it, while the net still counts it.

#### Scenario: changing the amount

- **WHEN** the name is "Taylor", and Brisbane has only Dinner, 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, and a repayment of 20.00 USD from Casey to Taylor; on Edit Repayment the amount is changed to "15", and Save is tapped
- **THEN** the form closes and the details screen shows again, showing "Casey paid you" and "$15.00"; the stored repayment's ID is the same as before, its amount is 1500, everything else is unchanged, and the local data still has only one repayment; back on Brisbane's screen, that row is "Casey paid you" "$15.00", and your net is "You're owed: $25.00"

#### Scenario: changing the parties

- **WHEN** on Edit Repayment, From is changed to "Blake", and Save is tapped
- **THEN** the stored repayment's payer is Blake's member ID; that row is "Blake paid you"; on Balances, Casey is "Owes $20.00", with no "Repaid" line, and Blake is "Settled up" and "Repaid $20.00 · Received $0.00"

#### Scenario: the direction recorded backwards

- **WHEN** on Edit Repayment, From is changed to "Taylor (You)" and To to "Casey", and Save is tapped
- **THEN** that row is "You paid Casey"; your net is "You're owed: $60.00"

#### Scenario: changing the date

- **WHEN** today is `2026-10-30`, the date of this repayment, dated today, is changed to `2026-10-28`, and Save is tapped
- **THEN** the details screen's date is "Oct 28, 2026"; on Brisbane's screen it is under "Oct 28, 2026", and Dinner is under "Oct 30, 2026"

#### Scenario: the place within the day

- **WHEN** today, Dinner is added, a repayment of 20.00 from Casey to Taylor is recorded, and then Taxi is added, in that order, this repayment's amount is changed to "15", and the sort order is Newest First
- **THEN** from top to bottom are still Taxi, "Casey paid you" and Dinner

#### Scenario: Recently Edited

- **WHEN** the sort order is then changed to Recently Edited
- **THEN** "Casey paid you" is at the top: the edit is its last write

#### Scenario: the amount only written another way

- **WHEN** Brisbane is a shared ledger with a repayment of 50.00 USD from Taylor to Casey, whose last modified time is a minute ago; on Edit Repayment the amount "50.00" is changed to "50", and Save is tapped
- **THEN** the form closes and the details screen shows again, still showing "$50.00"; the stored repayment and its last modified time are the same as before the tap, and no event is written

#### Scenario: the amount only written another way, a group that is not a shared ledger

- **WHEN** Brisbane is not a shared ledger; today, Dinner is added, a repayment of 20.00 from Casey to Taylor is recorded, and then Taxi is added, in that order; on Edit Repayment the amount "20.00" is changed to "20", Save is tapped, and the sort order is changed to Recently Edited
- **THEN** the form closes and the details screen shows again, still showing "$20.00"; the stored repayment and its last modified time are the same as before the tap; from top to bottom are still Taxi, "Casey paid you" and Dinner

#### Scenario: changing the currency

- **WHEN** Brisbane has Dinner, 60.00 USD, paid by Taylor and split equally among the three, and Sushi, 3000 JPY, paid by Casey and split equally between Taylor and Casey, and a repayment of 1500 JPY from Taylor to Casey is recorded; on Edit Repayment, Currency is changed to "USD" and the amount to "12.34", and Save is tapped
- **THEN** the stored repayment's amount is 1234, in the currency USD; your net, from top to bottom, is "You owe: ¥1,500" and "You're owed: $52.34"

#### Scenario: the date changed to outside the period

- **WHEN** today is `2026-10-30`, the period of Brisbane's screen is this month, the date of this repayment, dated today, is changed to `2026-09-30`, Save is tapped, and the user goes back to Brisbane's screen
- **THEN** the period row is still "October 2026", and the list has no "Casey paid you"; your net still counts it

#### Scenario: tapping two times in a row

- **WHEN** Save is tapped two times in a row before saving finishes
- **THEN** it saves only once, the form closes only once, and the details screen shows again

#### Scenario: relaunching

- **WHEN** after the amount is changed to "15" and saved, the app is relaunched
- **THEN** this repayment's amount is still 15.00, and your net is the same as before the relaunch

### Requirement: LEDGER-375.1 Edit Repayment cancels, locks and fails to save the same as New Repayment

The mobile app SHALL make Edit Repayment close, lock and show alerts by New Repayment's rules: when it has no changes and Cancel is tapped, it is swiped down, or Android's back button is pressed, it closes at once, without an alert (LEDGER-345.1); when it has changes, "Discard Changes?" shows first, where "Keep Editing" stays on the form and keeps what was typed, and "Discard" closes it without saving (LEDGER-346.1); while saving is in progress, Cancel and Save are disabled, From, To, Currency, the amount field and the date field cannot be used, and swiping down or pressing the back button does not close it either (LEDGER-347.1); when it cannot be saved to the local data, an alert titled "Unable to Save Repayment" with the message "Your repayment could not be saved. Please try again." shows, and the form stays open with what was typed (LEDGER-348.1). In each case where it is not saved, the stored repayment and the group's amounts are the same as when the form was opened.

#### Scenario: cancelling right after opening

- **WHEN** after Edit Repayment is opened, Cancel is tapped, or it is swiped down on iOS, or the back button is pressed on Android
- **THEN** the form closes, with no alert, the details screen shows again, and the stored repayment is unchanged

#### Scenario: cancelling after a change

- **WHEN** after the amount is changed to "15", Cancel is tapped, then "Keep Editing"; then Cancel is tapped again, then "Discard"
- **THEN** first an alert titled "Discard Changes?" with the message "Your changes will not be saved." shows, whose options are "Keep Editing" and the destructive "Discard"; after Keep Editing is tapped, the form is still open, and the amount is still "15"; after Discard is tapped, the form closes, and the stored repayment's amount is still 2000

#### Scenario: while saving

- **WHEN** after the amount is changed to "15", Save is tapped, and the change has not been saved yet
- **THEN** Cancel and Save are disabled, and From, To, the amount field and the date field cannot be used; when the form is swiped down or the back button is pressed, the form is still open in each case, with no alert

#### Scenario: the write fails

- **WHEN** while the local data cannot be written, the amount is changed to "15" and Save is tapped; after writing recovers, Save is tapped again
- **THEN** first "Unable to Save Repayment" shows, the form is still open, the amount is still "15", and the stored repayment's amount is still 2000; after recovery, the form closes, the amount is 1500, and the local data still has only one repayment

### Requirement: LEDGER-376.1 An archived group's and a read-only copy's repayments are view-only

WHILE a repayment's group is archived or is a read-only copy (sync's SYNC-302.1), the mobile app SHALL add one more row, "Status", after "Group" on its details screen, which is "Archived · Read-only" for an archived group and "Read-only copy" for a read-only copy, even when the group is also archived, and disable "Edit" and "Delete" in "Repayment actions" (SHELL-49.1), the same as on its expenses' details screens (LEDGER-67.2, LEDGER-220.1); after the group is restored, there is no "Status", and Edit and Delete can be used again. IF the user taps Save on the Edit Repayment of a repayment of such a group, THEN the mobile app SHALL not save, keep the form open with what was typed, and show an alert: for an archived group, titled "Archived Group" with the message "Restore this group before editing this repayment."; for a read-only copy, titled "Read-only Copy" with the message "This group is a read-only copy. Repayments can't be changed.", even when the group is also archived; a group that is archived or becomes a read-only copy only after the form is opened is blocked by this rule too.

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

- **WHEN** after Brisbane is archived, Edit Repayment is opened with `/repayments/<repayment's ID>/edit`, the amount is changed to "15", and Save is tapped
- **THEN** "Archived Group" and "Restore this group before editing this repayment." show, the form is still open, and the amount is still "15"; the stored repayment has not changed

#### Scenario: becoming a read-only copy only after the form opens

- **WHEN** while the Edit Repayment of a repayment of the shared ledger Brisbane is open, Brisbane becomes a read-only copy; the amount is changed to "15", and Save is tapped
- **THEN** "Read-only Copy" and "This group is a read-only copy. Repayments can't be changed." show, and the form is still open; the stored repayment has not changed

### Requirement: LEDGER-377.1 Moves a repayment to the trash when it is deleted

WHEN the user chooses "Delete" in Repayment actions on a repayment's details screen, the mobile app SHALL, without asking for another confirmation, move this repayment to its group's trash and, once that is saved, go back to the group's screen that pushed the details screen: its row leaves the group's screen, and the group's amounts no longer count it (groups' GROUPS-75.3), the same after the app is relaunched; choosing it again before saving finishes still moves it only once and goes back only once. Moving to the trash counts as writing this repayment (LEDGER-350.3). It stays in the local data, its content unchanged, listed on this group's Deleted Expenses (LEDGER-379.1), and it can be restored (LEDGER-378.1, LEDGER-381.1); the app has no action that permanently deletes a repayment, Settings' Trash (LEDGER-77.4) does not list it, and Empty Trash (LEDGER-81.3) does not delete it either.

#### Scenario: choosing Delete

- **WHEN** the name is "Taylor", and Brisbane has only Dinner 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, and Casey repaying Taylor 20.00 USD; "Delete" is chosen on this repayment's details screen
- **THEN** no confirmation shows; it goes back to Brisbane's screen, and the Groups tab's stack, from bottom to top, is the "Groups" root screen and "Brisbane"; the list has no "Casey paid you" row, and your net changes from "You're owed: $20.00" to "You're owed: $40.00"

#### Scenario: before saving finishes

- **WHEN** "Delete" is chosen on the details screen, and it has not been saved yet
- **THEN** the details screen is still open; it goes back to Brisbane's screen only once it is saved

#### Scenario: choosing it again before saving finishes

- **WHEN** "Delete" is chosen on the details screen, and chosen again before saving finishes
- **THEN** once it is saved, it goes back only once, and the Groups tab's stack, from bottom to top, is the "Groups" root screen and "Brisbane"; the screen reader announces "Repayment deleted from Brisbane. Undo available." only once

#### Scenario: relaunching

- **WHEN** the app is relaunched after the deletion
- **THEN** Brisbane's screen still has no such row, and your net is still "You're owed: $40.00"; Brisbane's Deleted Expenses has the "Casey paid you" row

#### Scenario: Trash

- **WHEN** Settings' Trash is opened after the deletion
- **THEN** the Trash row in Settings has not gone up by one because of it, and Trash shows only "No deleted expenses."

#### Scenario: Empty Trash

- **WHEN** the trash still has the personal expense Coffee run, and the trash is emptied on Trash
- **THEN** Brisbane's Deleted Expenses still has the "Casey paid you" row

### Requirement: LEDGER-378.1 Shows the Undo message after a repayment is deleted, and restores it when Undo is tapped

WHEN the user moves a repayment to the trash and the move is saved, the mobile app SHALL show LEDGER-73.3's Undo message: its line is "Deleted from <group name>", the button shows "Undo", the button's accessibility label is "Undo deletion of repayment", and the sentence the screen reader announces is "Repayment deleted from <group name>. Undo available.", the group's name being the one it had when the move was saved. It is the same message as the expenses': when another expense or repayment is moved to the trash before the message goes away, the message becomes that one's, and the earlier one no longer has Undo; how long the message shows follows LEDGER-74.2, and when that repayment is restored on Deleted Expenses (LEDGER-381.1), the message goes away at once. WHEN the user taps "Undo" on this message, the mobile app SHALL, without asking for another confirmation, restore this repayment from the trash and make the message go away once that is saved, and from then on it is the same as restoring on Deleted Expenses (LEDGER-381.1): its row comes back on the group's screen, the group's amounts count it again, and it is no longer listed on Deleted Expenses.

#### Scenario: after deleting

- **WHEN** "Delete" is chosen on the details screen of Brisbane's "Casey paid you"
- **THEN** once the move is saved, "Deleted from Brisbane" and "Undo" show at the bottom of the screen, and "Undo" is a button with the accessibility label "Undo deletion of repayment"; the screen reader announces "Repayment deleted from Brisbane. Undo available."

#### Scenario: 5 seconds

- **WHEN** a repayment is deleted while the screen reader is off
- **THEN** 4.9 seconds after the move is saved, the message still shows, and at 5 seconds it goes away; this repayment is still on Brisbane's Deleted Expenses

#### Scenario: tapping Undo

- **WHEN** Brisbane has only Dinner 60.00 USD, paid by Taylor and split equally between the three, and Casey repaying Taylor 20.00 USD; this repayment is deleted, and then "Undo" is tapped
- **THEN** no alert shows, and the message goes away; Brisbane's screen has the "Casey paid you" row again, and your net is "You're owed: $20.00" again; Brisbane's Deleted Expenses shows only "No deleted expenses."

#### Scenario: deleting an expense next

- **WHEN** a repayment is deleted, and while the message is still there, Brisbane's Dinner is moved to the trash
- **THEN** the message's button becomes "Undo deletion of Dinner", with no "Undo deletion of repayment"; this repayment stays in the trash

#### Scenario: a repayment deleted after an expense

- **WHEN** the personal expense Coffee run is moved to the trash, and while the message is still there, Brisbane's repayment is deleted
- **THEN** the message's line changes from "Moved to Trash" to "Deleted from Brisbane", and the button becomes "Undo deletion of repayment"

#### Scenario: restoring on Deleted Expenses

- **WHEN** a repayment is deleted, and while the message is still there, it is opened on Brisbane's Deleted Expenses and "Restore" is tapped
- **THEN** once that is saved, the message goes away

### Requirement: LEDGER-379.1 Deleted Expenses lists the repayments in the trash

The mobile app SHALL show, on a group's Deleted Expenses (LEDGER-241.2), a repayment row for each of this group's repayments in the trash, what it shows and what the screen reader reads being the same as on the group's screen (LEDGER-350.3), with the role button, ordered together with the cards of the expenses in the trash: in the order they were moved to the trash, the last moved in at the top, with the dates splitting them into runs together with the cards as LEDGER-102.1 says; repayments whose last modified time is earlier than the phone's clock by more than 30 days are put under "Older" together with such expenses (LEDGER-244.3). Other groups' repayments and repayments not in the trash are not listed; those of archived groups and of read-only copies are listed all the same. The list follows the stored repayments: when, while it is open, a repayment comes into or leaves this group's trash, it shows the new data without being reopened. Repayments this phone deletes do not give Group actions a dot or a count (groups' GROUPS-175.3).

#### Scenario: listing

- **WHEN** the name is "Taylor"; Brisbane's repayment of `2026-10-30`, Casey repaying Taylor 20.00 USD, is deleted, and Brisbane's Deleted Expenses is opened
- **THEN** under "Oct 30, 2026" is the repayment row, showing, in order, "Casey paid you", "$20.00" and "Repayment", and the screen reader reads it as one button with the accessibility label "Casey paid you, $20.00, Repayment, Oct 30, 2026"; there is no "No deleted expenses."

#### Scenario: ordered together with the expenses

- **WHEN** Brisbane's Dinner of today is moved to the trash, today's "Casey paid you" is deleted, and then today's Taxi is moved to the trash, in that order
- **THEN** Deleted Expenses, from top to bottom, has Taxi, "Casey paid you" and Dinner, and "Oct 30, 2026" shows only once

#### Scenario: only this group's

- **WHEN** Brisbane and Tokyo each have one repayment, and only Brisbane's is deleted
- **THEN** Tokyo's Deleted Expenses shows only "No deleted expenses."; Brisbane's has that row

#### Scenario: Older

- **WHEN** a repayment is deleted; 31 days later, Brisbane's Deleted Expenses is opened, and "Older" is tapped
- **THEN** before the tap there is only the collapsed "Older"; after the tap, under it is the "Casey paid you" row

#### Scenario: deleted long after it was recorded

- **WHEN** a repayment is recorded, it is deleted 31 days later, and Brisbane's Deleted Expenses is opened
- **THEN** there is the "Casey paid you" row, and no "Older": what counts is the moment of the deletion, not the moment it was recorded

#### Scenario: no dot

- **WHEN** in the shared ledger Brisbane, a repayment this phone recorded is deleted
- **THEN** Group actions has no dot, its accessibility label is "Group actions", and "Deleted Expenses" in the menu has no count

#### Scenario: an archived group

- **WHEN** after a repayment is deleted, Brisbane is archived; its screen is opened from Archived Groups, and then its Deleted Expenses
- **THEN** there is the "Casey paid you" row

### Requirement: LEDGER-380.1 Tapping a repayment row on Deleted Expenses pushes the read-only details screen

WHEN the user taps a repayment row on Deleted Expenses, the mobile app SHALL push this repayment's read-only details screen on the same tab, titled "Repayment", with "This repayment is in Deleted Expenses." at the top, a button with the accessibility label "Restore" below it, and below that the same content as on the details screen (LEDGER-371.1), with LEDGER-376.1's "Status" after "Group" too when the group is archived or is a read-only copy; the header has no "Edit" and no "Repayment actions". Tapping two times in a row still pushes only one read-only details screen, and going back returns to Deleted Expenses; from the push until the repayment has been read, "Repayment not found." is not shown at any time. The read-only details screen follows the stored repayment: when, after it is opened, that repayment is restored by Undo in the Undo message, it SHALL show only "Repayment not found.", with no "Restore".

#### Scenario: tapping the row

- **WHEN** Brisbane's repayment of `2026-10-30`, Casey repaying Taylor 20.00 USD, is deleted, and its row is tapped on Brisbane's Deleted Expenses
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

- **WHEN** Brisbane has only Dinner 60.00 USD, paid by Taylor and split equally between the three; after Casey repaying Taylor 20.00 USD is deleted, it is opened on Brisbane's Deleted Expenses, and "Restore" is tapped
- **THEN** no alert shows; it goes back to Deleted Expenses, which shows only "No deleted expenses."; Brisbane's screen has the "Casey paid you" "$20.00" row again, and your net is "You're owed: $20.00" again

#### Scenario: the earlier position

- **WHEN** today, Dinner is added, Casey repaying Taylor 20.00 is recorded, and then Taxi is added, in that order; this repayment is deleted and then restored on Deleted Expenses, and the sort order is Newest First
- **THEN** Brisbane's screen, from top to bottom, is still Taxi, "Casey paid you" and Dinner

#### Scenario: Recently Edited

- **WHEN** today, Dinner is added, Casey repaying Taylor 20.00 is recorded, this repayment is deleted, and Taxi is added, in that order, one minute apart; one minute later, the repayment is restored on Deleted Expenses, and the sort order is changed to Recently Edited
- **THEN** from top to bottom are "Casey paid you", Taxi and Dinner: the restoring is later than the moment Taxi was saved, and the deleting earlier

#### Scenario: deleted and restored after an edit

- **WHEN** Brisbane has only Dinner 60.00 USD, paid by Taylor and split equally between the three, and Casey repaying Taylor 20.00 USD; this repayment's amount is changed to "15" and saved, it is deleted, and then it is restored by Undo in the Undo message or on Deleted Expenses
- **THEN** the two ways both end alike: Brisbane's screen has one "Casey paid you" "$15.00" row, and your net is "You're owed: $25.00"; there is still only one stored repayment, with the same ID as before the edit, and its amount is 15.00 USD

#### Scenario: tapping again before saving finishes

- **WHEN** "Restore" is tapped, and tapped again before saving finishes
- **THEN** once it is saved, it is restored only once and goes back only once: the Groups tab's stack, from bottom to top, is the "Groups" root screen, "Brisbane" and "Deleted Expenses"; Brisbane's screen has only one "Casey paid you" row, and your net is "You're owed: $20.00"

#### Scenario: the date not in the period

- **WHEN** today is `2026-10-30`; after the repayment of `2026-09-30` is deleted, Brisbane's screen's period is changed to this month; it is restored on Deleted Expenses, and the user goes back to Brisbane's screen
- **THEN** the period row is "September 2026", and the list has the "Casey paid you" row

#### Scenario: with a filter

- **WHEN** after a repayment is deleted, Brisbane's screen's filter is Casey under Paid by; it is restored on Deleted Expenses, and the user goes back to Brisbane's screen
- **THEN** there is no capsule row, and the list has the "Casey paid you" row and all the expenses

#### Scenario: the group archived

- **WHEN** after a repayment is deleted, Brisbane is archived; Brisbane's Deleted Expenses is opened from Archived Groups, the repayment is opened, and "Restore" is tapped
- **THEN** no alert shows; it goes back to Deleted Expenses, which shows only "No deleted expenses."; going back to Brisbane's screen, there is the "Casey paid you" row

#### Scenario: a read-only copy

- **WHEN** after a repayment is deleted, Brisbane becomes a read-only copy; its row is tapped on Brisbane's Deleted Expenses
- **THEN** "Restore" on the read-only details screen is disabled; this repayment is still in the trash

### Requirement: LEDGER-382.2 Shows an alert when a repayment's change to the trash cannot be saved

IF moving a repayment to the trash, Undo or Restore cannot be saved to the local data, THEN the mobile app SHALL show LEDGER-82.2's alert, titled "Unable to Update Trash" with the message "Your change could not be saved. Please try again.", leave the screen as it was, and leave the local data and the group's amounts as they were before the action. Only one kind of Undo does not show this alert: when the repayment's group has become a read-only copy after the Undo message was shown, only LEDGER-391.3's "Read-only Copy" shows, and the message goes away as that requirement says.

#### Scenario: deleting

- **WHEN** while the database cannot be written, "Delete" is chosen on a repayment's details screen
- **THEN** this alert shows, the details screen is still open, and there is no Undo message; this repayment is still on Brisbane's screen, and your net is unchanged

#### Scenario: Undo

- **WHEN** after a repayment is deleted, the database cannot be written; "Undo" is tapped
- **THEN** this alert shows, the Undo message is still there, and this repayment is still not on Brisbane's screen

#### Scenario: Undo after the group has become a read-only copy

- **WHEN** a repayment is deleted in the shared ledger Brisbane; while the Undo message is still there, Brisbane becomes a read-only copy, and then the database cannot be written; "Undo" is tapped
- **THEN** only the "Read-only Copy" alert shows (LEDGER-391.3), not this alert; the message goes away, and that repayment is still in the trash

#### Scenario: tapping Undo again after it could not be saved

- **WHEN** as above, after this alert shows, the database recovers, and "Undo" is tapped again
- **THEN** this is a new Undo (LEDGER-378.1): this repayment comes back to Brisbane's screen, the message goes away, and no alert shows

#### Scenario: Restore

- **WHEN** while the database cannot be written, "Restore" is tapped on a repayment's read-only details screen
- **THEN** this alert shows, the read-only details screen is still open, and this repayment is still on Brisbane's Deleted Expenses

#### Scenario: trying again

- **WHEN** after the failure, the database recovers, and "Delete" is chosen on the details screen again
- **THEN** it goes back to Brisbane's screen, without that row, and the Undo message shows

### Requirement: LEDGER-384.1 Adds a line with the mark to the row of a repayment that needs review

WHILE a repayment needs review (sync's SYNC-424.1), the mobile app SHALL show one more line on its row on the group's screen, below the "Repayment" line, holding the mark: LEDGER-151.1's icon, followed by the text "Your change was replaced"; the rest of the row is unchanged (LEDGER-350.3), and the screen reader reads "Your change was replaced" after the date, not reading the icon. The row of a repayment that does not need review has no such line; a repayment in the trash does not count as needing review, so its row on Deleted Expenses has none either; a read-only copy's repayments have none (sync's SYNC-302.1).

#### Scenario: a repayment that needs review

- **WHEN** the name is "Taylor", and Brisbane is a shared ledger; this phone records Taylor repaying Casey 50.00 USD and changes it to 60.00, and then another phone's event changing it to 90.00, which had not seen that 60.00, is applied
- **THEN** on Brisbane's screen, the amount of the "You paid Casey" row is "$90.00", and below "Repayment" are the warning icon and "Your change was replaced"; the screen reader reads this row as "You paid Casey, $90.00, Repayment, " followed by its date, and then ", Your change was replaced"

#### Scenario: the icon

- **WHEN** the row is looked at on iOS and on Android
- **THEN** on iOS the icon is the SF Symbol `exclamationmark.triangle.fill`, and on Android the Material Symbol `warning`

#### Scenario: a repayment that does not need review

- **WHEN** the event applied is one that changed it after seeing that 60.00; or this repayment has never been changed
- **THEN** its row has no line with the mark

#### Scenario: in the trash

- **WHEN** the repayment that needs review is deleted
- **THEN** its row on Deleted Expenses has no line with the mark

### Requirement: LEDGER-385.1 Lists the current unit and your unit at the top of the details screen of a repayment that needs review

WHILE a repayment needs review (sync's SYNC-424.1), the mobile app SHALL show the mark's block at the very top of its details screen, above "<payer> paid <receiver>", holding, from top to bottom: LEDGER-151.1's icon and "Your change was replaced"; "This repayment was changed on another phone before your change reached it. Choose which version to keep."; "CURRENT" and the current unit; "YOURS" and your unit; and two buttons with the role button and the accessibility labels "Keep Current" and "Use Mine" (LEDGER-386.1). Each unit has two lines, in order: the full amount, in that unit's currency and the phone region's currency format (LEDGER-40.2); and "<payer> paid <receiver>", written as the details screen's line is (LEDGER-371.1), so what you repaid is "You paid <receiver>", and what was repaid to you is "<payer> paid you", the names being the members' current names, and for a former member the name stored for them. Below the block is the details screen's own content, unchanged by it; when a repayment comes to need review while its details screen is open, the block appears without the screen being reopened. When the repayment does not need review, there is no such block; nor is there one on Deleted Expenses' read-only details screen (LEDGER-380.1).

#### Scenario: the amount overwritten

- **WHEN** there is LEDGER-384.1's repayment that needs review, and its row is tapped
- **THEN** at the very top of the details screen are, in order, the warning icon and "Your change was replaced", "This repayment was changed on another phone before your change reached it. Choose which version to keep.", "CURRENT" "$90.00" "You paid Casey", "YOURS" "$60.00" "You paid Casey", and the two buttons "Keep Current" and "Use Mine"; below is the details screen's own content: "You paid Casey" and "$90.00"

#### Scenario: the payer replaced

- **WHEN** after this phone changes that repayment's From to Blake, another phone's event changing the money unit to 5000 USD, Casey repaying Taylor, which had not seen this edit, is applied
- **THEN** under the block's "CURRENT" are "$50.00" "Casey paid you", and under "YOURS" "$50.00" "Blake paid Casey"

#### Scenario: overwritten while the details screen is open

- **WHEN** after the repayment is changed to 60.00, its details screen stays open, and the other phone's 90.00 is applied
- **THEN** without the screen being reopened, the mark's block is at the very top of the details screen

#### Scenario: not needing review

- **WHEN** the details screen of a repayment that does not need review is opened; or after the repayment that needs review is deleted, its read-only details screen is opened from Deleted Expenses
- **THEN** there is no "Your change was replaced", and no "Keep Current" or "Use Mine"

### Requirement: LEDGER-386.1 Tapping Keep Current or Use Mine resolves a repayment that needs review

WHEN the user taps "Keep Current" on the details screen of a repayment that needs review, the mobile app SHALL leave this repayment unchanged and make it no longer need review (sync's SYNC-425.1): once that is saved, the details screen is still open, the mark's block disappears, the rest of the content is unchanged, and its row has no line with the mark, the same after the app is relaunched. WHEN the user taps "Use Mine", the mobile app SHALL replace this repayment's amount, currency, payer and receiver with your unit, keeping the date, save it as a new edit (SYNC-425.1), and make it no longer need review: once that is saved, the details screen is still open, the mark's block disappears, and the details screen, its row and the group's amounts (groups' GROUPS-75.3) all show it by this unit; this is a write of this repayment, its last modified time is this moment (LEDGER-350.3), and its place within the same day is unchanged; it is saved all the same when your unit has a former member. Before saving finishes, tapping "Keep Current" or "Use Mine" again does nothing more; when it cannot be saved to the local data, LEDGER-348.1's alert shows, the repayment still needs review, and the local data is the same as before the tap. When the repayment's group is archived, "Keep Current" can still be tapped. WHILE the repayment's group is archived, the mobile app SHALL disable "Use Mine" (SHELL-49.1): it cannot be tapped, and a tap saves nothing either.

#### Scenario: Keep Current

- **WHEN** "Keep Current" is tapped on the details screen of LEDGER-385.1's repayment
- **THEN** the details screen is still open, with no mark's block, and the amount is still "$90.00"; on Brisbane's screen its row has no "Your change was replaced"; after the app is relaunched, it has none either

#### Scenario: Use Mine

- **WHEN** "Use Mine" is tapped on that repayment's details screen
- **THEN** the details screen is still open, with no mark's block, and the amount is "$60.00"; on Brisbane's screen its row shows "$60.00", with no line with the mark; your net is calculated with 60.00

#### Scenario: tapping two times in a row

- **WHEN** before saving finishes, "Use Mine" is tapped two times in a row, or "Use Mine" is tapped and then "Keep Current"
- **THEN** it is saved only once, and only one event is written

#### Scenario: an archived group

- **WHEN** after that repayment comes to need review, Brisbane is archived, and its details screen is opened from Archived Groups
- **THEN** "Use Mine" is disabled, and tapping it saves nothing; after "Keep Current" is tapped, the mark's block disappears

### Requirement: LEDGER-387.1 The blocks of a repayment's changes not applied

The mobile app SHALL show on Changes Not Applied (groups' GROUPS-171.1) a change not applied (sync's SYNC-426.1) whose event refers to a repayment, and whose reason is not the structure, like this. When the event carries the repayment's three units, the block's title is "Repayment not added", and the content is "YOU ENTERED" and the values the event carries. Otherwise the block's title is "Repayment change not applied", and the content is first "REPAYMENT" and this repayment's current "<payer> paid <receiver>" as this phone stores it after the rollback, written as the upper line of its row is (LEDGER-350.3), one in the trash included, and when this phone does not have this repayment there are no such two lines; next, "YOU ENTERED" and the values the event carries. The values the event carries list only the units the event changes, in this order: the two lines of the money unit, written as a unit is in LEDGER-385.1, which are the full amount and "<payer> paid <receiver>"; the date, in the phone region's date format (LEDGER-30.2); whether it is in the trash, "Deleted" when it is and "Restored" when it is not, an event carrying the three units not listing this line. When the currency of the money unit the event carries is not supported (sync's SYNC-7.2), the two lines of the money unit are not listed. An event permanently deleting a repayment has no "YOU ENTERED" and no values below it. After a member is renamed, these lines use the current name. One whose reason is the structure follows groups' GROUPS-172.4.

#### Scenario: a recorded repayment not accepted

- **WHEN** the name is "Taylor"; this phone records in the shared ledger Brisbane a repayment of 50.00 USD from Taylor to Casey on `2026-10-30`, its event is not applied because of the clock, and this phone receives this; Changes Not Applied is opened
- **THEN** the block's title is "Repayment not added", the explanation is the clock one (GROUPS-171.1), and the content is "YOU ENTERED", "$50.00", "You paid Casey" and that day's date, with no "REPAYMENT", and no "Deleted" or "Restored"

#### Scenario: a change of the amount not accepted

- **WHEN** an event changing that repayment to 60.00 is not applied, and this phone receives this
- **THEN** the block's title is "Repayment change not applied", and the content is "REPAYMENT" "You paid Casey", "YOU ENTERED" "$60.00" "You paid Casey", with no date

#### Scenario: changing the date, deleting and restoring

- **WHEN** the one not applied is an event changing only the date; an event deleting it; or an event restoring it
- **THEN** below "YOU ENTERED" there is only one line in each case: that date; "Deleted"; "Restored"

#### Scenario: this phone no longer has this repayment

- **WHEN** an event uploaded with the device ID `phone-a`, whose stamp is an hour later than its received time, changing the money unit of a repayment this phone does not have to 6000 USD from Taylor to Casey, is applied
- **THEN** the block has no "REPAYMENT" or the line below it, and still has "YOU ENTERED" "$60.00" "You paid Casey"

#### Scenario: an unsupported currency

- **WHEN** a repayment event uploaded with the device ID `phone-a`, carrying the three units, with the currency `XYZ` in its money unit, is applied, and the reason is the currency
- **THEN** the block's title is "Repayment not added", and the explanation is the one for other reasons; below "YOU ENTERED" there is only the date, without the two lines of the money unit

#### Scenario: permanently deleting

- **WHEN** an event uploaded with the device ID `phone-a`, whose stamp is an hour later than its received time, permanently deleting that repayment, is applied
- **THEN** the block, from top to bottom, is "Repayment change not applied", the clock explanation, "REPAYMENT" "You paid Casey" and "Dismiss"; that repayment is still stored

#### Scenario: a member renamed

- **WHEN** after a recorded repayment is not accepted, Casey is renamed "Cass", and Changes Not Applied is opened
- **THEN** below "YOU ENTERED" are "$50.00", "You paid Cass" and that day's date

### Requirement: LEDGER-388.1 A repayment not uploaded yet shows a clock on its row

WHILE a shared ledger's repayment has not been uploaded yet, that is, this phone has events waiting to upload that change this repayment—events recording it, editing it, deleting or restoring it (sync's SYNC-421.1 to SYNC-423.1), Use Mine's (SYNC-425.1), and events writing the missing units of a repayment whose record still lacks units (SYNC-427.2)—the mobile app SHALL show LEDGER-240.1's clock icon on its row, after "<payer> paid <receiver>" and before the amount: on iOS the SF Symbol `clock`, on Android the Material Symbol `schedule`; the rest of the row is unchanged (LEDGER-350.3), and the screen reader reads "Not sent yet" after the date and before the mark (LEDGER-384.1), not reading the icon. The rows on the group's screen and on Deleted Expenses are the same. When the API has confirmed the upload of its events and this phone no longer has events waiting to upload that change it (sync's SYNC-77.1), the icon goes away without the screen being reopened; after the app is relaunched, it still shows until it is uploaded. Events waiting to upload that change only other records do not make the repayment's row show it. Repayments of a group that is not a shared ledger and repayments of a read-only copy have no such icon, and no repayment has it when this build has no API URL set (sync's SYNC-93.1), as with expenses.

#### Scenario: a repayment just recorded

- **WHEN** the name is "Taylor", and a repayment of 50.00 USD from Taylor to Casey is recorded in the shared ledger Brisbane, not yet synced
- **THEN** on Brisbane's screen its row has the clock icon after "You paid Casey" and before "$50.00"; the screen reader reads this row as "You paid Casey, $50.00, Repayment, " followed by its date, and then ", Not sent yet"

#### Scenario: the icon

- **WHEN** that row is looked at on iOS and on Android
- **THEN** on iOS it is the SF Symbol `clock`, and on Android the Material Symbol `schedule`

#### Scenario: after uploading

- **WHEN** sync runs, and the API confirms this event
- **THEN** without Brisbane's screen being reopened, the clock icon goes away, and the screen reader no longer reads "Not sent yet"

#### Scenario: editing and deleting

- **WHEN** after the upload, its amount is changed; or it is deleted, and Deleted Expenses is opened
- **THEN** its row has the clock icon again, and so does the one on Deleted Expenses

#### Scenario: a repayment another phone recorded

- **WHEN** a repayment another phone recorded is applied
- **THEN** its row has no clock icon

#### Scenario: a group that is not a shared ledger

- **WHEN** a repayment is recorded in Tokyo, which is not a shared ledger
- **THEN** its row has no clock icon

### Requirement: LEDGER-389.1 Shows the member ID when the payer or the receiver is not a member

WHILE a repayment's payer or receiver is neither a member nor a former member of its group—repayments a shared ledger receives can be like this (sync's SYNC-389.3)—the mobile app SHALL show that member ID in every place that shows their name: the repayment's row and its accessibility label (LEDGER-350.3), the details screen and the read-only details screen (LEDGER-371.1, LEDGER-380.1), the mark's block (LEDGER-385.1) and the block on Changes Not Applied (LEDGER-387.1). When this repayment's Edit Repayment opens, the From and To lists also list such IDs of this repayment at their ends, and the one selected is that ID; when Save is tapped, the one the user did not change is still stored as that ID. New Repayment's lists do not list such IDs. When they later become a member or a former member of this group—their events arriving later than the repayment's—their name shows without the screen being reopened. This repayment counts toward the net all the same (groups' GROUPS-196.1).

#### Scenario: the row and the details screen

- **WHEN** the name is "Taylor", and the shared ledger Brisbane applies a repayment: 5000 USD, the receiver Casey, the payer `c0000000-0000-4000-8000-0000000000c9`, and Brisbane has no member or former member with this ID
- **THEN** on Brisbane's screen its row is "c0000000-0000-4000-8000-0000000000c9 paid Casey"; when it is tapped, the first line of the details screen is this sentence too

#### Scenario: Edit Repayment

- **WHEN** "Edit" is tapped on that repayment's details screen, the amount is changed to "60.00", and Save is tapped
- **THEN** when the form opens, From shows that ID, and the last option of From's list is that ID; once it is saved, this repayment's payer is still that ID, and its amount is 6000

#### Scenario: Changes Not Applied

- **WHEN** on that repayment's Edit Repayment, the amount is changed to "60.00", Save is tapped, and this own event is not applied; Brisbane's Changes Not Applied is opened
- **THEN** the block is "Repayment change not applied": below "REPAYMENT" is "c0000000-0000-4000-8000-0000000000c9 paid Casey", and below "YOU ENTERED" are "$60.00" and the same sentence; the stored repayment is still 5000 USD, and its payer is still that ID

#### Scenario: New Repayment

- **WHEN** Brisbane's New Repayment is opened
- **THEN** neither the From list nor the To list has that ID

#### Scenario: their event arriving later

- **WHEN** next, an event making that ID Brisbane's member "Dana" is applied
- **THEN** without the screen being reopened, that row on Brisbane's screen is "Dana paid Casey"

### Requirement: LEDGER-390.1 Applies other phones' events while a repayment's screens are open

WHILE a repayment's details screen is open, the mobile app SHALL keep it following the stored repayment: when an applied event (sync's SYNC-389.3) changes this repayment, it shows the new content without being reopened; when this repayment is moved to the trash or permanently deleted, it shows only "Repayment not found.", with no "Edit" or "Repayment actions" in the header (LEDGER-370.1), and when it is later restored, it shows as usual again. When a repayment's read-only details screen is open and an applied event restores or permanently deletes this repayment, the mobile app SHALL show only "Repayment not found.", with no "Restore", as when it is restored by Undo (LEDGER-380.1). WHILE New Repayment or Edit Repayment is open, the mobile app SHALL not change the form because of applied events: what is filled in, the From and To lists and the people selected, and the currency options are all the same as before the events were applied. When Save is tapped, what is stored is the values on the form: a member another phone removed from the group while the form was open is still stored as the payer or the receiver, and is a former member (groups' GROUPS-179.1); when another phone moves this repayment to the trash while Edit Repayment is open, Save stores the units the user changed as usual (SYNC-422.1), it is still in the trash, and after the form closes, the details screen shows only "Repayment not found."; when this repayment is permanently deleted while Edit Repayment is open, Save does not save, writes no event and shows LEDGER-348.1's alert, and the form stays open and keeps the input.

#### Scenario: another phone changes the amount while the details screen is open

- **WHEN** the name is "Taylor", the shared ledger Brisbane has a repayment of 50.00 USD from Taylor to Casey that another phone recorded, and its details screen is open; an event from another phone changing its amount to 60.00 is applied
- **THEN** without the screen being reopened, the amount on the details screen is "$60.00"

#### Scenario: another phone deletes it while the details screen is open

- **WHEN** while the details screen is open, an event from another phone moving it to the trash is applied; and later an event restoring it is applied
- **THEN** first only "Repayment not found." shows, with no "Edit" or "Repayment actions"; after it is restored, its content shows again

#### Scenario: another phone restores it while the read-only details screen is open

- **WHEN** that repayment is in the trash, and its read-only details screen is opened from Deleted Expenses; an event from another phone restoring it is applied
- **THEN** only "Repayment not found." shows, with no "Restore"

#### Scenario: another phone changes the amount while Edit Repayment is open

- **WHEN** that repayment's Edit Repayment is open, and an event from another phone changing its amount to 60.00 is applied
- **THEN** the amount field is still "50.00", and Save is still disabled

#### Scenario: a member removed while New Repayment is open

- **WHEN** Brisbane's New Repayment is open, with Blake selected for From; an event from another phone removing Blake from the group is applied; Casey is selected for To, "10" is entered as the amount, and Add is tapped
- **THEN** From is still Blake; the stored repayment's payer is Blake's member ID, and its row on Brisbane's screen is "Blake paid Casey"

#### Scenario: another phone deletes it while Edit Repayment is open

- **WHEN** that repayment's Edit Repayment is open, and an event from another phone moving it to the trash is applied; the amount is changed to "60.00", and Save is tapped
- **THEN** the form closes, and the details screen shows only "Repayment not found."; the stored repayment is 6000 USD, in the trash; the event written carries only the money unit

#### Scenario: it is permanently deleted while Edit Repayment is open

- **WHEN** that repayment's Edit Repayment is open, and an event permanently deleting it is applied; the amount is changed to "60.00", and Save is tapped
- **THEN** "Unable to Save Repayment" shows, the form is still open, and the amount field is still "60.00"; no event is written, and the local data has no such repayment

### Requirement: LEDGER-391.3 After the group becomes a read-only copy, the Undo message's Undo does not restore a repayment

IF the user taps "Undo" on a repayment's Undo message (LEDGER-378.1), and its group has become a read-only copy (sync's SYNC-302.1) after the message showed, THEN the mobile app SHALL not restore this repayment, write no event, make the message go away, and show LEDGER-376.1's alert: the title "Read-only Copy" and the message "This group is a read-only copy. Repayments can't be changed."; this repayment is still in the trash, listed on this copy's Deleted Expenses, and "Restore" on its read-only details screen is disabled (LEDGER-381.1). The same holds when the local data cannot be written at this point: only this alert shows, not LEDGER-382.2's "Unable to Update Trash", and the message goes away as well. The alert shows only once: when "Undo" is tapped two times before the message goes away, for example tapped two times in a row, there is still only one alert.

#### Scenario: the group becomes a read-only copy after the deletion

- **WHEN** the name is "Taylor", a repayment is deleted in the shared ledger Brisbane, and while the Undo message is still there, Brisbane becomes a read-only copy; "Undo" is tapped
- **THEN** "Read-only Copy" and "This group is a read-only copy. Repayments can't be changed." show, and the message goes away; that repayment is still in the trash, and the events waiting to upload are the same as before the tap

#### Scenario: the local data cannot be written

- **WHEN** as above, and after Brisbane becomes a read-only copy, the database cannot be written; "Undo" is tapped
- **THEN** only the "Read-only Copy" alert shows, with no "Unable to Update Trash"; the message goes away, and that repayment is still in the trash

#### Scenario: tapping Undo two times in a row

- **WHEN** while that message is still there and Brisbane is already a read-only copy, "Undo" is tapped again before the first tap has finished
- **THEN** only one "Read-only Copy" alert shows, and the message goes away; that repayment is still in the trash

#### Scenario: tapping again while the first tap is still checking the group

- **WHEN** as above, the first tap's write has finished, and it is still reading whether this group is a read-only copy, with the message still there; at this point "Undo" is tapped again
- **THEN** only one "Read-only Copy" alert shows, and the message goes away; that repayment is still in the trash

#### Scenario: tapping again after the first tap's alert shows and before the message goes away

- **WHEN** as above, the first tap has finished, the "Read-only Copy" alert has shown, and the message is still on the screen; at this point "Undo" is tapped again
- **THEN** there is only that one "Read-only Copy" alert, and the message goes away; that repayment is still in the trash

### Requirement: LEDGER-392.3 After the group becomes a read-only copy, the Undo message's Undo does not restore an expense

IF the user taps "Undo" on an expense's Undo message (LEDGER-75.5), and this expense's group has become a read-only copy (sync's SYNC-302.1) after the message showed, THEN the mobile app SHALL not restore this expense, write no event, make the message go away, and show LEDGER-221.1's alert: the title "Read-only Copy" and the message "This group is a read-only copy. Its expenses can't be changed."; this expense is still in the trash, listed on this copy's Deleted Expenses, and "Restore" on its read-only details screen is disabled (LEDGER-222.2), as with repayments (LEDGER-391.3). The same holds whether it was moved to the trash on the expense list or on the group's screen. The same holds when the local data cannot be written at this point: only this alert shows, not LEDGER-82.2's "Unable to Update Trash", and the message goes away as well. The alert shows only once: when "Undo" is tapped two times before the message goes away, for example tapped two times in a row, there is still only one alert. Undo for personal expenses and for other groups' expenses is not affected.

#### Scenario: the group becomes a read-only copy after the deletion

- **WHEN** the name is "Taylor", Lunch is moved to the trash on the screen of the shared ledger Brisbane, and while the Undo message is still there, Brisbane becomes a read-only copy; "Undo" is tapped
- **THEN** "Read-only Copy" and "This group is a read-only copy. Its expenses can't be changed." show, and the message goes away; Lunch is still in the trash, listed on Brisbane's Deleted Expenses, and the events waiting to upload are the same as before the tap

#### Scenario: the local data cannot be written

- **WHEN** as above, and after Brisbane becomes a read-only copy, the database cannot be written; "Undo" is tapped
- **THEN** only the "Read-only Copy" alert shows, with no "Unable to Update Trash"; the message goes away, and Lunch is still in the trash

#### Scenario: deleted on the expense list

- **WHEN** Brisbane's Lunch is moved to the trash on the expense list, and while the Undo message is still there, Brisbane becomes a read-only copy; "Undo" is tapped
- **THEN** the same alert shows, and the message goes away; Lunch is still in the trash, and the events waiting to upload are the same as before the tap

#### Scenario: tapping Undo two times in a row

- **WHEN** Lunch is moved to the trash on Brisbane's screen, and while the Undo message is still there, Brisbane becomes a read-only copy; "Undo" is tapped again before the first tap has finished
- **THEN** only one "Read-only Copy" alert shows, and the message goes away; Lunch is still in the trash

#### Scenario: tapping again while the first tap is still checking the group

- **WHEN** as above, the first tap's write has finished, and it is still reading whether this group is a read-only copy, with the message still there; at this point "Undo" is tapped again
- **THEN** only one "Read-only Copy" alert shows, and the message goes away; Lunch is still in the trash

#### Scenario: tapping again after the first tap's alert shows and before the message goes away

- **WHEN** as above, the first tap has finished, the "Read-only Copy" alert has shown, and the message is still on the screen; at this point "Undo" is tapped again
- **THEN** there is only that one "Read-only Copy" alert, and the message goes away; Lunch is still in the trash

#### Scenario: a personal expense is restored as usual

- **WHEN** after Brisbane becomes a read-only copy, the personal expense Coffee run is moved to the trash, and "Undo" is tapped
- **THEN** no alert shows, the message goes away, and Coffee run is back on the expense list

### Requirement: LEDGER-393.1 Where a repayment kept on joining again goes within its day

WHEN an imported snapshot replaces the read-only copy on this phone (sharing's SHARING-289.6), the mobile app SHALL decide, for each repayment the copy keeps (LEDGER-354.4), which of this group's expenses it is stored after (in the order in which they were stored, which LEDGER-350.3 speaks of): only this group's expenses are looked at, those in the trash included, and other spaces' expenses are not, and it makes no difference whether what was saved before it is another space's expense. That expense is, before the replacement, the one saved last among this group's expenses saved earlier than this repayment that the snapshot also has with the same ID: when the expense this group saved last before it is only in the copy, with no expense of the same ID in the snapshot, for example because it was never sent, the search goes further back in this group. When none is found, that is, the snapshot has none of the expenses this group saved before it, or this group had saved no expense before it, it counts as saved before all of this group's expenses. After the replacement, in the order in which they were stored, it comes right after that expense and before the expenses saved later than that expense; several repayments after the same expense are in the order they were recorded. The order in which the snapshot's expenses are saved on this phone follows sync's SYNC-125.4, the one with the later creation stamp being saved later: so an expense in the copy saved later than this repayment that the snapshot also has is still saved after this repayment when it was created later than that expense, and for an expense the snapshot brings that the copy does not have, it also depends on whether it or that expense was created first. This order decides only the place within the same day; the kept repayment's date, last modified time and its order on Deleted Expenses follow LEDGER-354.4.

#### Scenario: the expense it follows, which the snapshot also has

- **WHEN** the name is "Dana"; this phone's Brisbane has the group's Breakfast and Dinner, created after it, each dated today; after a repayment of 20.00 USD from Dana to Taylor is recorded for today, Brisbane becomes a read-only copy; this phone joins again, and the imported snapshot has Breakfast, Dinner and Taxi, created later and also dated today
- **THEN** after the replacement, Brisbane's screen, from top to bottom, is Taxi, "You paid Taylor", Dinner and Breakfast: the repayment is still stored right after Dinner

#### Scenario: the expense it follows is only in the copy

- **WHEN** this phone's Brisbane has the group's Dinner; while the phone has no network, today's Lunch is added, and then a repayment of 20.00 USD from Dana to Taylor is recorded for today, neither of the two is sent, and Brisbane becomes a read-only copy; this phone joins again, and the imported snapshot has Dinner and Taxi, created later, but not Lunch
- **THEN** after the replacement, Brisbane's screen, from top to bottom, is Taxi, "You paid Taylor" and Dinner: Lunch is gone, and the repayment is now stored after Dinner, not placed before all the expenses

#### Scenario: a personal expense saved in between

- **WHEN** this phone's Brisbane has the group's Dinner; today's personal expense Coffee is added, and then a repayment of 20.00 USD from Dana to Taylor is recorded for today, and Brisbane's screen, from top to bottom, is "You paid Taylor" and Dinner; Brisbane becomes a read-only copy, this phone joins again, and the imported snapshot has Dinner and Taxi, created later
- **THEN** after the replacement, Brisbane's screen, from top to bottom, is Taxi, "You paid Taylor" and Dinner: the repayment is stored after Dinner, Coffee does not count, and the repayment has not been placed below Dinner

#### Scenario: an expense saved after the repayment, which the snapshot also has

- **WHEN** this phone's Brisbane has the group's Dinner; after a repayment of 20.00 USD from Dana to Taylor is recorded for today, today's Supper is added, and its upload gets no response, yet the group received it; Brisbane becomes a read-only copy, this phone joins again, and the imported snapshot has Dinner and Supper, created later than it
- **THEN** after the replacement, Brisbane's screen, from top to bottom, is Supper, "You paid Taylor" and Dinner, the same as before the replacement: the repayment comes after Dinner, not after Supper

#### Scenario: no kept expense before it

- **WHEN** this phone's Brisbane has no expenses; while the phone has no network, today's Lunch is added, and then a repayment of 20.00 USD from Dana to Taylor is recorded for today; Brisbane becomes a read-only copy, and on joining again, the imported snapshot has only today's Taxi
- **THEN** after the replacement, Brisbane's screen, from top to bottom, is Taxi and "You paid Taylor"

#### Scenario: the expense it follows is in the trash when the repayment is recorded

- **WHEN** this phone's Brisbane has the group's Breakfast and Dinner, created after it, each dated today; while the phone has no network, Dinner is moved to the trash, and then a repayment of 20.00 USD from Dana to Taylor is recorded for today, neither of the two is sent, and Brisbane becomes a read-only copy; this phone joins again, and the imported snapshot has Breakfast, Dinner not in the trash, and Taxi, created later
- **THEN** after the replacement, Brisbane's screen, from top to bottom, is Taxi, "You paid Taylor", Dinner and Breakfast: Dinner in the trash counts too, and the repayment is stored after it, not after Breakfast

### Requirement: LEDGER-83.1 (manual) The Undo message on phones

WHERE an iPhone or an Android phone, WHILE the Undo message shows, the mobile app SHALL keep it entirely above the + button and the tab bar, not covering them, and have VoiceOver and TalkBack announce it (LEDGER-73.3).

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
- **THEN** "Coffee run moved to Trash. Undo available." is announced, and the message shows for 15 seconds

### Requirement: LEDGER-84.2 (e2e) Swiping left on a card without Delete does not open the details screen

WHEN the user swipes left on an expense card that has no Delete, that is, the card of an archived group's expense (LEDGER-67.2), a card on Trash (LEDGER-77.4) or a card on Deleted Expenses (LEDGER-241.2), the mobile app SHALL not open the details screen or the read-only details screen, and the card reveals no button either.

#### Scenario: a card on Trash

- **WHEN** Coffee run's card is swiped left on Trash
- **THEN** it is still Trash, Coffee run's read-only details screen has not opened, and no button is revealed beside the card

#### Scenario: a card on Deleted Expenses

- **WHEN** Dinner's card is swiped left on Brisbane's Deleted Expenses
- **THEN** it is still Deleted Expenses, Dinner's read-only details screen has not opened, and no button is revealed beside the card

#### Scenario: the card of an archived group's expense

- **WHEN** after Brisbane is archived, Dinner's card is swiped left on the expense list
- **THEN** it is still the expense list, Dinner's details screen has not opened, and "Delete" is not revealed either

### Requirement: LEDGER-85.1 Edit Expense shows "Expense not found." when it cannot find the expense

IF the ID in Edit Expense's URL is not the ID of any expense, or is the ID of an expense in the trash, THEN the mobile app SHALL make Edit Expense show only "Expense not found.", with only "Cancel" in the header, and no expense form fields or "Save"; when Cancel is tapped, it is swiped down, or Android's back button is pressed, it closes at once, with no alert, saving nothing; when an expense that exists and is not in the trash is opened, the mobile app SHALL not show "Expense not found." at any time from opening until it has finished reading.

#### Scenario: an expense in the trash

- **WHEN** while Coffee run is in the trash, Edit Expense is opened with `/expenses/<its ID>/edit`
- **THEN** the navigation bar title is "Edit Expense", only "Expense not found." shows, and the header has only "Cancel"; after Cancel is tapped, the form closes, with no alert, and Coffee run is still in the trash, the same as before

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

- **WHEN** on Brisbane's New Expense, the title Dinner, the amount 12 and a note have been entered, it is scrolled to the section for choosing people, and in Who Paid? Taylor (You) is removed and Casey selected, and then the list is closed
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

- **WHEN** with the keyboard dismissed, New Expense is expanded and scrolled to Paid by and Split between, with Paid by in the upper half of the visible area and room below it for two payers' amount fields, the positions of the sheet's top edge and Paid by are noted, Who Paid? is opened and Casey selected, and the list is closed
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

- **WHEN** on the same form, with the "Split" row in the upper half of the visible area and room below it for three percentage fields, By percentage is selected in the Split list
- **THEN** the form does not move, and the three percentage fields are all visible

#### Scenario: the user drags before the form moves

- **WHEN** on the form of "By percentage selected", By percentage is selected in the Split list, and as soon as the list closes, before the form scrolls up, the form is dragged down a little with a finger and released
- **THEN** the form only moves with the finger, and after the release it stays there, without scrolling up by itself; when "Blake percentage" is not visible yet, scrolling up shows it

#### Scenario: the sheet can still grow

- **WHEN** on iPhone 17, at the default text size, New Expense is opened and Brisbane selected, the sheet is shorter than the full available height, and By percentage is selected in the Split list
- **THEN** the sheet grows, as when a group is selected, and the three percentage fields are all visible; when the sheet still cannot hold them once at the full available height, the form then scrolls up until "Blake percentage" is visible

#### Scenario: By amount selected

- **WHEN** with the amount "100.01" and the "Split" row the last visible row, By amount is selected in the Split list
- **THEN** the form scrolls up, and the three share amount fields, the Left over row and "Between" are all visible, with "Between" at the bottom

#### Scenario: By item selected

- **WHEN** with the amount "100.01" and the "Split" row the last visible row, By item is selected in the Split list
- **THEN** the form scrolls up, and "Add Item", the Left over row and "Between" are all visible, with "Between" at the bottom

#### Scenario: the added part taller than the visible area

- **WHEN** with the text at the system's largest accessibility text size and the "Split" row the last visible row, By amount is selected in the Split list
- **THEN** the form scrolls up until the "Split" row is below the header, as the first visible row, with the share amount fields below it; when the Left over row cannot be seen, scrolling up shows it

#### Scenario: changing the Left over split

- **WHEN** with the amount "100.01", the split By amount and the Left over row the last visible row, By percentage is selected in the Left Over list
- **THEN** the form scrolls up, and the three Left over percentage fields are all visible, with "Blake percentage of left over" at the bottom; the Left over row is still visible

#### Scenario: the keyboard open

- **WHEN** while the note field is being typed in with the keyboard open, the form is scrolled until the "Split" row is above the keyboard, as the last visible row, and By percentage is selected in the Split list
- **THEN** the cursor is still in the note field and the keyboard is open; the form scrolls up, the three percentage fields are all visible above the keyboard, and the "Split" row is still visible

#### Scenario: the field being typed in no longer on the form

- **WHEN** with the split By amount and "Casey amount" being typed in with the keyboard open, By percentage is selected in the Split list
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

- **WHEN** on an Android phone, or on iPhone 17 with the text made larger as in "By percentage selected" and the sheet at the full available height, with the keyboard dismissed, the amount "100.01" and Brisbane selected, the form is scrolled until the "Paid by" row is the last visible row, Casey is selected in Who Paid?, and the list is closed
- **THEN** the form scrolls up, "Taylor (You) paid" and "Casey paid" are each visible, and "Casey paid" is the lowest field in the visible area; the "Paid by" row is still visible; the form does not jump to the top

#### Scenario: the third payer

- **WHEN** on the same form, with the payers Taylor and Casey, the form is scrolled until "Casey paid" is the last visible field, Blake is selected in Who Paid?, and the list is closed
- **THEN** the form scrolls up, and "Blake paid" is visible in full and is the lowest field in the visible area; the "Paid by" row is still visible

#### Scenario: no more payer fields

- **WHEN** on the same form, with Taylor the only payer and the "Paid by" row the last visible row, Casey is selected in Who Paid? and then tapped to remove them, and the list is closed; then the payers are changed to Taylor and Casey, the form is scrolled until the "Paid by" row is the last visible row, Casey is removed in Who Paid?, and the list is closed
- **THEN** after each of the two closings of the list, the form does not scroll up

#### Scenario: selecting one more payer while a payer's amount is being typed in

- **WHEN** on iPhone 17, with the payers Taylor and Casey and "Casey paid" being typed in with the keyboard open, as the last visible field above the keyboard, Blake is selected in Who Paid?, and the list is closed
- **THEN** the cursor and the keyboard stay in "Casey paid", the form scrolls up, and "Blake paid" is visible in full above the keyboard

### Requirement: LEDGER-88.1 (e2e) Dragging diagonally right or scrolling the list closes a revealed Delete

WHILE an expense card reveals "Delete", WHEN the user drags right from this card or from the revealed "Delete" past half the revealed width, or swipes right quickly, or scrolls the expense list or a group's screen, the mobile app SHALL close this card and disable "Delete", without tapping "Delete", opening the details screen or going back to the screen before; when the finger starts moving with a horizontal offset greater than the vertical offset, it is a drag right, and the list does not scroll until the finger lifts; when it starts moving with a vertical offset greater than or equal to the horizontal offset, it is a scroll of the list, and once the direction is decided, it does not change until the finger lifts.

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

- **WHEN** on iOS, "Category, Food & Dining" is tapped on New Expense, and then "Shopping"
- **THEN** the menu lists each unarchived category and "+ Add New Category", closes once one is chosen, and the row is "Category, Shopping"

#### Scenario: a multiple-choice list does not close

- **WHEN** on iOS, after Brisbane is selected, "Split between, Everyone" is tapped, and then "Casey" and "Blake", in that order
- **THEN** the menu is still open after each of the two taps; after the menu is closed, the row is "Split between, 1 person"

#### Scenario: the split is a single choice

- **WHEN** on iOS, after Brisbane is selected, "Split, Equally" is tapped, and then "By percentage"
- **THEN** the menu lists "Equally", "By percentage" and "By amount", closes once one is chosen, and the row is "Split, By percentage", with "Taylor (You) percentage" below it

#### Scenario: the payers are multiple-choice too

- **WHEN** on iOS, the name is "Taylor", and after Brisbane is selected, "Paid by, Taylor (You)" is tapped, "Casey" is tapped, and "Casey" is tapped again
- **THEN** the menu is still open after each of the two taps: after the first, Taylor (You) and Casey are marked as selected, and after the second, only Taylor (You) is; after the menu is closed, the row is "Paid by, Taylor (You)"

#### Scenario: tapping outside the menu

- **WHEN** on iOS, after Brisbane is selected, the category list is opened, and the part of the "Group, Brisbane" row that the menu does not cover is tapped
- **THEN** only the menu closes, Select Group does not open, and the category and the group are unchanged; tapping the same place again opens Select Group

#### Scenario: opening while typing

- **WHEN** on iOS, while the title is being typed, "Category, Food & Dining" is tapped, and then outside the menu in the sheet
- **THEN** the cursor is still in the title field, and what is typed next follows what is already there

#### Scenario: no groups yet

- **WHEN** on iOS, while there are no groups yet, "Split with others" is turned on, and "Group, not selected" is tapped
- **THEN** the menu has only a disabled "No Groups"

#### Scenario: a disabled row

- **WHEN** on iOS, Edit Expense of a group expense is opened
- **THEN** "Group, Brisbane" is disabled

### Requirement: LEDGER-297.1 (e2e) On iOS, the Left Over list and Shared Between are system menus too

WHERE iOS, the mobile app SHALL make the Left Over list (LEDGER-293.2) and Shared Between (LEDGER-294.1), like the form's other lists (LEDGER-100.3), system menus that pop up from their row on the form, the row's accessibility label being "<label>, <value>", where the labels are "Left over <Left over amount>" and "Between", and tapping a disabled row (LEDGER-59.5, LEDGER-60.6) opens no menu. The Left Over list is single-choice and closes when an option is tapped; Shared Between does not close when an option is tapped; tapping outside the menu in the sheet only closes the list. When one of these two lists is opened while a field is being typed in, the cursor is still in that field after the list closes; when that field is a Left over percentage field (LEDGER-295.1) and is no longer on the form when the list closes, no field is being typed in after it closes. When a share amount field (LEDGER-291.1) or a Left over percentage field being typed in is no longer on the form because that person sharing was removed in Split Between or the split was changed in the Split list, no field is being typed in after the list closes either (for the manual check, see LEDGER-87.7).

#### Scenario: the Left Over list is single-choice

- **WHEN** on iOS, the amount is "100.01", and after Brisbane is selected, the split is set to By amount, "Left over $100.01, Shared equally" is tapped, and then "In proportion"
- **THEN** the menu lists "Shared equally", "By percentage" and "In proportion", closes once one is chosen, and the row is "Left over $100.01, In proportion"

#### Scenario: Shared Between is multiple-choice

- **WHEN** on iOS, while the Left over split is Shared equally, "Between, Everyone" is tapped, and then "Casey"
- **THEN** the menu is still open after the tap, and Casey is no longer marked as selected; after it is closed by tapping outside the menu, the row is "Between, 1 person"

#### Scenario: opening while typing

- **WHEN** on iOS, while "2" is being typed in "Taylor (You) amount", the "Left over" row is tapped, then outside the menu in the sheet, and then "0" is typed
- **THEN** the cursor is still in "Taylor (You) amount", which is "20"

### Requirement: LEDGER-304.1 (e2e) On iOS, Who Shares It? is a system menu too

WHERE iOS, the mobile app SHALL make each item's Who Shares It? (LEDGER-301.1), like the form's other lists (LEDGER-100.3), a system menu that pops up from that item's "For" row on the form, the row's accessibility label being "For, <value>", and tapping a disabled row (LEDGER-59.5, LEDGER-60.6) opens no menu; it does not close when an option is tapped, and tapping outside the menu in the sheet only closes the list. When it is opened while a field is being typed in, the cursor is still in that field after it closes. The accessibility labels of the item's fields, of "Remove item <number>" and of "Add Item" are as LEDGER-300.1 gives them; after the item being typed in is removed with "Remove item", no field is being typed in (for the manual check, see LEDGER-87.7).

#### Scenario: Who Shares It? is multiple-choice

- **WHEN** on iOS, the amount is "100.01", and after Brisbane is selected, the split is set to By item, "Add Item" is tapped, "For, Everyone" is tapped, and then "Casey"
- **THEN** the menu lists "Taylor (You)" and "Casey", each marked as selected; after the tap the menu is still open, and Casey is no longer marked as selected; after it is closed by tapping outside the menu, the row is "For, Taylor (You)"

#### Scenario: opening while typing

- **WHEN** on iOS, while "2" is being typed in "Item 1 amount", the "For" row is tapped, then outside the menu in the sheet, and then "0" is typed
- **THEN** the cursor is still in "Item 1 amount", which is "20": there is "Left over $80.01, Shared equally"

#### Scenario: adding and removing an item

- **WHEN** on iOS, while "Item 1 amount" is "20", "Add Item" is tapped, and then "Remove item 2"
- **THEN** after "Add Item" is tapped, there are "Item 2 name" and "Item 2 amount"; after the removal there are not, and there is "Left over $80.01, Shared equally"

### Requirement: LEDGER-101.3 On Android, the form's lists are sheets

WHERE Android, the mobile app SHALL make the category list, Select Group, Who Paid?, Split Between and the Split list sheets that rise from the bottom and cover the form, titled "Category", "Select Group", "Who Paid?", "Split Between" and "Split", in that order; the category list, Select Group and the Split list have "Cancel" in the header, and Who Paid? and Split Between have "Done"; pressing the back button also closes the list, and the choices already tapped in Who Paid? and Split Between are all kept.

#### Scenario: the category list

- **WHEN** on Android, "Category, Food & Dining" is tapped on New Expense
- **THEN** the sheet's title is "Category", with "Cancel" in the header; tapping "Cancel" goes back to the form, with the category unchanged

#### Scenario: pressing the back button

- **WHEN** on Android, while the payer is Casey, "Paid by, Casey" is tapped, and then the back button is pressed
- **THEN** the app goes back to the form, and the row is still "Paid by, Casey"

#### Scenario: payers

- **WHEN** on Android, the name is "Taylor", and after Brisbane is selected, "Paid by, Taylor (You)" is tapped, Casey is chosen, and then "Done" is tapped
- **THEN** the sheet's title is "Who Paid?", with "Done" and no "Cancel" in the header, and the sheet is still open when Casey is chosen; tapping "Done" goes back to the form, and the row is "Paid by, Taylor (You) and Casey"

#### Scenario: pressing the back button after choosing

- **WHEN** on Android, after Casey is chosen in Who Paid?, the back button is pressed
- **THEN** the app goes back to the form, and the row is "Paid by, Taylor (You) and Casey"

#### Scenario: people sharing

- **WHEN** on Android, after Brisbane is selected, "Split between, Everyone" is tapped, Casey is tapped, and then "Done"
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

- **WHEN** on Android, the amount is "100.01", and after Brisbane is selected, the split is set to By amount, "Left over $100.01, Shared equally" is tapped, and then "In proportion"
- **THEN** the sheet's title is "Left Over", with "Cancel" and no "Done" in the header, listing "Shared equally", "By percentage" and "In proportion", with Shared equally marked as selected; tapping "In proportion" goes back to the form, and the row is "Left over $100.01, In proportion"

#### Scenario: closing without choosing

- **WHEN** on Android, while the Left over split is In proportion, the Left over row is tapped, and then "Cancel" is tapped or the back button is pressed
- **THEN** the app goes back to the form, and the row is still "Left over $100.01, In proportion"

#### Scenario: Shared Between

- **WHEN** on Android, while the Left over split is Shared equally, "Between, Everyone" is tapped, Casey is tapped, and then "Done"
- **THEN** the sheet's title is "Shared Between", with "Done" and no "Cancel" in the header, and the sheet is still open when Casey is tapped; tapping "Done" goes back to the form, and the row is "Between, 2 people"

#### Scenario: pressing the back button after choosing

- **WHEN** on Android, after Casey is tapped in Shared Between, the back button is pressed
- **THEN** the app goes back to the form, and the row is "Between, 2 people"

### Requirement: LEDGER-305.1 On Android, Who Shares It? is a sheet too

WHERE Android, the mobile app SHALL make each item's Who Shares It? (LEDGER-301.1), like the form's other lists (LEDGER-101.3), a sheet that rises from the bottom and covers the form, titled "Who Shares It?", with "Done" in the header; pressing the back button also closes the list, and the choices already tapped are all kept. The item's fields and buttons (LEDGER-300.1) have the same accessibility labels on Android.

#### Scenario: Who Shares It?

- **WHEN** on Android, the amount is "100.01", and after Brisbane is selected, the split is set to By item, "Add Item" is tapped, "For, Everyone" is tapped, Blake is tapped, and then "Done"
- **THEN** the sheet's title is "Who Shares It?", with "Done" and no "Cancel" in the header, and the sheet is still open when Blake is tapped; tapping "Done" goes back to the form, and the row is "For, Taylor (You) and Casey"

#### Scenario: pressing the back button after choosing

- **WHEN** on Android, after Blake is tapped in Who Shares It?, the back button is pressed
- **THEN** the app goes back to the form, and the row is "For, Taylor (You) and Casey"

#### Scenario: items

- **WHEN** on Android, the split is set to By item, "Add Item" is tapped, "Wine" is filled in "Item 1 name" and "30" in "Item 1 amount", "Add Item" is tapped again, and then "Remove item 1" is tapped
- **THEN** after the items are added, there are, in order, "Remove item 1", "Item 1 name", "Item 1 amount", "For, Everyone" and the second item's; after the removal only one item is left, its two fields both empty, and there is "Left over $100.01, Shared equally"

### Requirement: LEDGER-102.1 Dates separate the cards

The mobile app SHALL show, on the expense list, a group's screen and Trash, above each run of consecutive cards of the same day, the date of that day (in the format of LEDGER-30.2); on a group's screen, repayment rows count in a run the same as cards (LEDGER-350.3); the date has the role heading and shows once for each run; Trash is ordered by when the expenses were moved to the trash, and the sort order of the expense list and of a group's screen can also be other than by date (LEDGER-121.1), so one day can be split into several runs.

#### Scenario: the expense list

- **WHEN** there are "Coffee run" and "Lunch" on `2026-10-30`, and "Taxi" on `2026-10-29`
- **THEN** from top to bottom come, in order, "Oct 30, 2026", the two cards of October 30, "Oct 29, 2026" and Taxi's card; the dates are headings

#### Scenario: a group's screen

- **WHEN** Brisbane has "Dinner" on `2026-10-30` and "Taxi" on `2026-10-29`
- **THEN** Brisbane's screen shows, in order, "Oct 30, 2026", Dinner's card, "Oct 29, 2026" and Taxi's card

#### Scenario: Trash

- **WHEN** A on `2026-10-30`, B on `2026-10-29` and C on `2026-10-30` are moved to the trash, in that order
- **THEN** from top to bottom, Trash is, in order, "Oct 30, 2026", C, "Oct 29, 2026", B, "Oct 30, 2026", A

#### Scenario: not sorted by date

- **WHEN** there are "A" of 5.00 USD on `2026-10-30`, "B" of 20.00 USD on `2026-10-29` and "C" of 50.00 USD on `2026-10-30`, and the expense list's sort order is changed to Lowest Amount
- **THEN** from top to bottom come, in order, "Oct 30, 2026", A, "Oct 29, 2026", B, "Oct 30, 2026", C

#### Scenario: oldest first

- **WHEN** with the same three expenses, the sort order is changed to Oldest First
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

### Requirement: LEDGER-107.2 支出清單和群組的畫面一次顯示一個期間

The mobile app SHALL 讓支出清單和群組的畫面各自一次只顯示一個期間，卡片和清單上方的總額都只算日期在期間裡的支出（LEDGER-31.5、LEDGER-64.5、GROUPS-61.7）：某個月是那個月的第一天到最後一天，某一年是那一年的 1 月 1 日到 12 月 31 日，最近三個月是這個月往前數第二個月的第一天到今天，自訂範圍是 From 到 To（LEDGER-112.2），全部期間是所有的日期；期間包含它的第一天和最後一天。支出清單在 app 啟動時是這個月，匯入完成、回到 app 載入後的樣子時也是（BACKUP-14.1）；群組的畫面每次打開時是全部期間。期間不存進本機資料，重新啟動 app 之後不留著。搜尋中這個畫面的卡片不管期間（LEDGER-125.2）；期間仍記著，搜尋中新增或還原支出時照 LEDGER-117.2 換，回到 app 時照 LEDGER-146.2 換，搜尋結束之後照它顯示。

#### Scenario: 啟動

- **WHEN** 今天是 `2026-10-30`，開啟 app
- **THEN** 支出清單的期間是 October 2026

#### Scenario: 月的頭尾

- **WHEN** 有日期是 `2026-08-31`、`2026-09-01`、`2026-09-30` 和 `2026-10-01` 的支出，支出清單的期間是 September 2026
- **THEN** 只有 `2026-09-01` 和 `2026-09-30` 那兩筆的卡片

#### Scenario: 年的頭尾

- **WHEN** 有日期是 `2024-12-31`、`2025-01-01`、`2025-12-31` 和 `2026-01-01` 的支出，支出清單的期間是 2025
- **THEN** 只有 `2025-01-01` 和 `2025-12-31` 那兩筆的卡片

#### Scenario: 最近三個月

- **WHEN** 今天是 `2026-10-30`，有日期是 `2026-07-31`、`2026-08-01` 和 `2026-10-30` 的支出，支出清單的期間是最近三個月
- **THEN** 只有 `2026-08-01` 和 `2026-10-30` 那兩筆的卡片

#### Scenario: 跨年的最近三個月

- **WHEN** 今天是 `2026-01-15`，有日期是 `2025-10-31` 和 `2025-11-01` 的支出，支出清單的期間是最近三個月
- **THEN** 只有 `2025-11-01` 那一筆的卡片

#### Scenario: 群組的畫面每次打開

- **WHEN** 打開 Brisbane 的畫面，把期間換成這個月，返回 Groups 根畫面，再打開 Brisbane 的畫面
- **THEN** 兩次打開時期間都是全部期間

#### Scenario: 兩個畫面各有自己的期間

- **WHEN** 把支出清單的期間換成 September 2026，再打開 Brisbane 的畫面
- **THEN** Brisbane 的畫面是全部期間；回到 Expenses 分頁，支出清單仍是 September 2026

#### Scenario: 重新啟動

- **WHEN** 今天是 `2026-10-30`，把支出清單的期間換成 September 2026 之後重新啟動 app
- **THEN** 支出清單的期間是 October 2026

#### Scenario: 匯入之後

- **WHEN** 今天是 `2026-11-18`，把支出清單的期間換成 October 2026 之後，從 Settings 匯入一個匯出檔
- **THEN** 匯入完成時支出清單的期間是 November 2026

#### Scenario: 搜尋之後

- **WHEN** 今天是 `2026-10-30`，有 `2026-09-12` 的「Lunch」和 `2026-08-03` 的「Lunch box」，把支出清單的期間換成 September 2026，搜尋「lunch」，再結束搜尋
- **THEN** 搜尋中兩筆的卡片都在；結束之後期間是 September 2026，只有 Lunch 的卡片

### Requirement: LEDGER-108.2 期間列

The mobile app SHALL 在支出清單的卡片上方顯示期間列，群組的畫面有不在垃圾桶裡的支出或有還款時也顯示（GROUPS-68.9），搜尋中都不顯示（LEDGER-126.2）：中間是期間的名稱，某個月是「<英文月份> <年份>」（同 INSIGHTS-4.1），某一年是年份，最近三個月是「<第一個月英文月份的前三個字母> – <這個月英文月份的前三個字母> <今年的年份>」，第一個月在去年時它後面也有年份，自訂範圍是「Custom Range」，全部期間在支出清單是「All Time」、在群組的畫面是「Group Total」；名稱只佔一行，放不下時尾端漸層消失（SHELL-68.1），螢幕閱讀器把它讀成「Choose period. <期間的名稱>」。WHILE 期間是某個月或某一年，the mobile app SHALL 在名稱左邊放名稱是「Previous period」的按鈕、右邊放名稱是「Next period」的按鈕，按一下就把期間換成前一個或後一個月或年，那個月或那一年沒有支出也一樣；期間是這個月或今年，或是比它們晚的月或年時，「Next period」停用，按了沒有反應。期間是最近三個月、自訂範圍或全部期間時，SHALL 沒有這兩個按鈕。期間列和清單上方的總額在捲動的內容裡，跟著卡片一起捲動，不固定在畫面上。

#### Scenario: 這個月

- **WHEN** 今天是 `2026-10-30`，開啟 app
- **THEN** 支出清單的卡片上方由左而右是「Previous period」、「October 2026」和「Next period」；「Next period」停用

#### Scenario: 往前再往後

- **WHEN** 按「Previous period」，再按「Next period」
- **THEN** 第一次按完期間列是「September 2026」，「Next period」可以按；第二次按完是「October 2026」，「Next period」停用

#### Scenario: 跨年

- **WHEN** 今天是 `2026-01-15`，按「Previous period」
- **THEN** 期間列是「December 2025」

#### Scenario: 沒有支出的月份

- **WHEN** 今天是 `2026-10-30`，只有日期是 `2026-10-01` 的支出，按兩次「Previous period」
- **THEN** 期間列依序是「September 2026」和「August 2026」，「Previous period」都可以按

#### Scenario: 年

- **WHEN** 今天是 `2026-10-30`，把期間換成今年，再按「Previous period」
- **THEN** 換成今年時期間列是「2026」，「Next period」停用；按完是「2025」，「Next period」可以按

#### Scenario: 比這個月晚的月份

- **WHEN** 今天是 `2026-10-30`，垃圾桶裡有一筆日期是 `2026-12-05` 的支出，是別支手機記的，或是手機的日期改回來之前記的；把它還原，支出清單換成 December 2026（LEDGER-117.2），再按三次「Previous period」
- **THEN** 期間列是「December 2026」時「Next period」停用；按完依序是「November 2026」、「October 2026」和「September 2026」，到「September 2026」時「Next period」才可以按

#### Scenario: 最近三個月

- **WHEN** 今天是 `2026-10-30`，把期間換成最近三個月；或今天是 `2026-01-15`，把期間換成最近三個月
- **THEN** 期間列分別是「Aug – Oct 2026」和「Nov 2025 – Jan 2026」，都沒有「Previous period」和「Next period」

#### Scenario: 自訂範圍和全部期間

- **WHEN** 把支出清單的期間換成自訂範圍，再換成全部期間
- **THEN** 期間列分別是「Custom Range」和「All Time」，都沒有「Previous period」和「Next period」

#### Scenario: 群組的畫面

- **WHEN** 打開有支出的 Brisbane 的畫面
- **THEN** 期間列是「Group Total」，沒有「Previous period」和「Next period」

#### Scenario: 搜尋中

- **WHEN** 今天是 `2026-10-30`，有今天的「Coffee run」，在支出清單搜尋「coffee」，再結束搜尋
- **THEN** 搜尋中沒有期間列，也沒有「Previous period」和「Next period」；結束之後期間列是「October 2026」

### Requirement: LEDGER-109.2 在 Filters 的 Date 選期間

The mobile app SHALL 在支出清單和群組的畫面的標題列放名稱是「Filters」的篩選動作（SHELL-72.2），這個畫面有篩選時它的名稱是「Filters, on」（LEDGER-132.1），找不到群組或畫面讀不出本機資料（SHELL-60.1）時沒有；按一下就開啟從畫面底部升起、蓋在這個畫面上的 Filters，標題是「Filters」，標題列只有確認「Done」（SHELL-47.2、SHELL-48.3），按 Done、把 Filters 往下滑或按 Android 的返回鍵就關閉。Filters 裡有一列名稱是「Date, <值>」：這個畫面沒有存起來的篩選時它是最上面的一列，有的時候最上面是 SAVED FILTERS 那一區（LEDGER-144.1），Date 在那一區的下面；Date 下面是每個條件的列（LEDGER-131.1）、「Save Current Filter…」和「Clear Filters」（LEDGER-143.3、LEDGER-139.1）。Date 的值是這個畫面現在的期間：這個月是「This Month」，上個月是「Last Month」，最近三個月是「Last 3 Months」，今年是「This Year」，全部期間是「All Time」，自訂範圍是「Custom Range」，其他的月或年是期間的名稱（LEDGER-108.2）；按這一列就打開標題是「Date」的清單，依序列出這六個選項，只標出現在的期間那一個，現在的期間是其他的月或年時都不標出；選一個選項就關閉清單，立即把這個畫面的期間換成它，Filters 仍開著。期間是自訂範圍時，Date 下面再有名稱是「From」和「To」的兩列日期欄位，和期間列下面的是同一組日期（LEDGER-112.2）。Date 的清單和支出表單的清單一樣，iOS 上是從那一列彈出的系統選單，Android 上是 sheet（LEDGER-100.3、LEDGER-101.3）。

#### Scenario: 開啟

- **WHEN** 今天是 `2026-10-30`，在支出清單按「Filters」
- **THEN** Filters 從底部升起，蓋在支出清單上，標題是「Filters」，標題列只有「Done」；裡面第一列是「Date, This Month」

#### Scenario: 六個選項

- **WHEN** 按「Date, This Month」
- **THEN** 清單依序是「This Month」、「Last Month」、「Last 3 Months」、「This Year」、「All Time」和「Custom Range」，只有 This Month 標示為已選取

#### Scenario: 選上個月

- **WHEN** 選「Last Month」，再按「Done」
- **THEN** 選了之後 Filters 仍開著，那一列是「Date, Last Month」；按 Done 之後支出清單的期間列是「September 2026」，卡片是日期在 9 月的支出

#### Scenario: 其他的月

- **WHEN** 在支出清單按兩次「Previous period」，再按「Filters」，按「Date」那一列
- **THEN** 那一列是「Date, August 2026」，清單裡沒有選項標示為已選取

#### Scenario: 自訂範圍

- **WHEN** 在 Filters 的 Date 選「Custom Range」
- **THEN** 「Date, Custom Range」下面是「From」和「To」；在這裡把 From 選成 `2026-09-10`、To 選成 `2026-10-20` 之後按「Done」，期間列下面的 From 和 To 也是「Sep 10, 2026」和「Oct 20, 2026」

#### Scenario: 往下滑或按返回鍵

- **WHEN** 在 iOS 上把 Filters 往下滑，或在 Android 上按返回鍵
- **THEN** Filters 關閉，回到原來的畫面，期間是在 Filters 選的那一個

#### Scenario: 群組的畫面

- **WHEN** 在有支出的 Brisbane 的畫面按「Filters」，在 Date 選「This Month」，再按「Done」
- **THEN** 打開時那一列是「Date, All Time」；按 Done 之後 Brisbane 的畫面的期間列是「October 2026」，支出清單的期間不變

#### Scenario: 封存的群組和找不到的群組

- **WHEN** 從 Archived Groups 打開封存的 Brisbane 的畫面；或以 `/groups/00000000-0000-4000-8000-000000000000` 開啟 app
- **THEN** 封存的 Brisbane 的標題列有「Filters」；找不到的群組的標題列沒有

#### Scenario: 有篩選時

- **WHEN** 在 Filters 打開「Paid by Me」，按「Done」，再按標題列的「Filters, on」
- **THEN** 開啟 Filters，「Paid by Me」開著

### Requirement: LEDGER-110.1 (e2e) iOS 上期間的名稱是系統選單

WHERE iOS，the mobile app SHALL 讓期間列上期間的名稱是一個系統選單，名稱後面有向下的箭頭：按一下就從名稱彈出選單，依序列出 LEDGER-109.2 的六個選項，照 LEDGER-109.2 標出現在的期間，現在的期間是其他的月或年時都不標出；選一個選項就關閉選單，把這個畫面的期間換成它，和在 Filters 的 Date 選是同一個設定。用箭頭或滑動換了期間之後，選單仍在名稱顯示的位置：按名稱照樣打開選單，螢幕閱讀器也在那裡找到它。

#### Scenario: 選上個月

- **WHEN** iOS 上有今天和上個月 15 日的支出，在支出清單按期間的名稱，選「Last Month」
- **THEN** 選單依序列出「This Month」、「Last Month」、「Last 3 Months」、「This Year」、「All Time」和「Custom Range」；選了之後期間的名稱是上個月，卡片只有上個月那一筆；打開 Filters 時是「Date, Last Month」

#### Scenario: 全部期間

- **WHEN** 接著按期間的名稱，選「All Time」
- **THEN** 期間的名稱是「All Time」，兩筆支出的卡片都在，清單上方是「2 items」

#### Scenario: 自訂範圍

- **WHEN** 接著按期間的名稱，選「Custom Range」
- **THEN** 期間的名稱是「Custom Range」，它下面出現 From 和 To 兩個日期

#### Scenario: 換了期間之後

- **WHEN** iOS 上期間是這個月時按「Previous period」，等上個月滑進來，再按期間的名稱，選「This Month」
- **THEN** 選單從名稱的位置彈出；選了之後期間的名稱是這個月

### Requirement: LEDGER-111.2 (e2e android) Android 上期間的名稱是 Material 的選單

WHERE Android，the mobile app SHALL 讓期間列上期間的名稱是一個 Material 3 的下拉選單，名稱後面有向下的箭頭：按一下就從名稱下面彈出選單，不開啟 Filters；選單依序列出 LEDGER-109.2 的六個選項，照 LEDGER-109.2 標出現在的期間，那一項有勾號、底色和其他項不同，螢幕閱讀器把它讀成已勾選，和 Settings 的選單一樣；現在的期間是其他的月或年時都不標出。選一個選項就關閉選單，把這個畫面的期間換成它，和在 Filters 的 Date 選是同一個設定。按選單外面或按返回鍵就關閉選單，期間不變，那一下不觸發底下的東西。用箭頭或滑動換了期間之後，按名稱照樣打開選單。

#### Scenario: 選上個月

- **WHEN** Android 上有今天和上個月 15 日的支出，在支出清單按期間的名稱，選「Last Month」
- **THEN** 選單從名稱下面彈出，依序列出「This Month」、「Last Month」、「Last 3 Months」、「This Year」、「All Time」和「Custom Range」，只有 This Month 標示為已勾選，沒有開啟 Filters；選了之後選單關閉，期間的名稱是上個月，卡片只有上個月那一筆；打開 Filters 時是「Date, Last Month」

#### Scenario: 按返回鍵

- **WHEN** Android 上按期間的名稱，選單打開時按返回鍵
- **THEN** 選單關閉，期間不變，畫面仍是支出清單

#### Scenario: 換了期間之後

- **WHEN** Android 上期間是這個月時按「Previous period」，等上個月滑進來，再按期間的名稱，選「This Month」
- **THEN** 選單從名稱下面彈出；選了之後期間的名稱是這個月

### Requirement: LEDGER-112.2 自訂範圍的起訖日期

WHILE 支出清單或群組的畫面的期間是自訂範圍，而那個畫面顯示期間列（LEDGER-108.2），the mobile app SHALL 在期間列下面、清單上方的總額上面顯示一列：名稱是「From」和「To」的兩個日期欄位，中間是「–」，用手機地區的日期格式顯示日期（LEDGER-30.2），都最晚只能選今天；選了日期就立即照新的範圍顯示卡片和總額。這個畫面第一次換成自訂範圍時，From 是這個月的第一天，To 是今天；之後再換成自訂範圍，是這個畫面上次的 From 和 To。From 和 To 和期間一樣不存進本機資料（LEDGER-107.2）：app 重新啟動之後，或群組的畫面重新打開之後，再換成自訂範圍時又是這個月的第一天到今天。From 晚於 To 時，範圍是 To 那一天到 From 那一天。期間不是自訂範圍時，或那個畫面不顯示期間列時，SHALL 沒有這一列；搜尋中不顯示期間列（LEDGER-126.2），也就沒有這一列，搜尋結束之後 From 和 To 和搜尋之前一樣。

#### Scenario: 第一次

- **WHEN** 今天是 `2026-10-30`，把支出清單的期間換成自訂範圍
- **THEN** 期間列下面是 From「Oct 1, 2026」、「–」和 To「Oct 30, 2026」，再下面是總額；卡片是日期在 10 月 1 日到 30 日的支出

#### Scenario: 含頭尾

- **WHEN** 有日期是 `2026-09-09`、`2026-09-10`、`2026-09-20` 和 `2026-09-21` 的支出，把 From 選成 `2026-09-10`、To 選成 `2026-09-20`
- **THEN** 只有 `2026-09-10` 和 `2026-09-20` 那兩筆的卡片，總額是這兩筆的

#### Scenario: 不能選今天之後

- **WHEN** 今天是 `2026-10-30`，打開 From 或 To 的日期選擇器
- **THEN** 最晚只能選 `2026-10-30`

#### Scenario: From 晚於 To

- **WHEN** 有日期是 `2026-10-04`、`2026-10-05`、`2026-10-20` 和 `2026-10-21` 的支出，把 From 選成 `2026-10-20`、To 選成 `2026-10-05`
- **THEN** 只有 `2026-10-05` 和 `2026-10-20` 那兩筆的卡片

#### Scenario: 換走再換回

- **WHEN** From 是 `2026-09-10`、To 是 `2026-09-20` 時把期間換成今年，再換成自訂範圍
- **THEN** 換成今年時沒有 From 和 To 那一列；換回自訂範圍時 From 和 To 仍是「Sep 10, 2026」和「Sep 20, 2026」

#### Scenario: 群組的畫面

- **WHEN** 把 Brisbane 的畫面的期間換成自訂範圍
- **THEN** 期間列「Custom Range」下面是 From 和 To，再下面是總額和你的淨額

#### Scenario: 群組的畫面重新打開

- **WHEN** 今天是 `2026-10-30`，在 Brisbane 的畫面把期間換成自訂範圍、From 選成 `2026-09-10`，返回 Groups 根畫面，再打開 Brisbane 的畫面，把期間換成自訂範圍
- **THEN** From 是「Oct 1, 2026」，To 是「Oct 30, 2026」

#### Scenario: 重新啟動

- **WHEN** 今天是 `2026-10-30`，在支出清單把期間換成自訂範圍、From 選成 `2026-09-10` 之後重新啟動 app，再把期間換成自訂範圍
- **THEN** From 是「Oct 1, 2026」，To 是「Oct 30, 2026」

#### Scenario: 沒有支出的群組

- **WHEN** 在還沒有支出的 Brisbane 的畫面按「Filters」，在 Date 選「Custom Range」，再按「Done」
- **THEN** Filters 裡 Date 下面有 From 和 To（LEDGER-109.2）；按 Done 之後 Brisbane 的畫面沒有期間列，也沒有 From 和 To 那一列

#### Scenario: 搜尋中

- **WHEN** From 是 `2026-09-10`、To 是 `2026-09-20` 時搜尋「coffee」，再結束搜尋
- **THEN** 搜尋中沒有 From 和 To 那一列；結束之後 From 和 To 仍是「Sep 10, 2026」和「Sep 20, 2026」

### Requirement: LEDGER-113.1 (manual) 自訂範圍那一列出現和消失有動畫

WHERE iPhone 或 Android 手機，WHEN 期間換成自訂範圍或從自訂範圍換成別的期間，the mobile app SHALL 讓 From 和 To 那一列淡入或淡出，它下面的總額和卡片平順地往下或往上移到新的位置，不是一下跳過去。

#### Scenario: 出現

- **WHEN** 在支出清單把期間從這個月換成自訂範圍
- **THEN** From 和 To 淡入，總額和卡片往下滑到它們下面

#### Scenario: 消失

- **WHEN** 把期間從自訂範圍換成這個月
- **THEN** From 和 To 淡出，總額和卡片往上滑回期間列下面

### Requirement: LEDGER-114.2 (e2e) 在期間列或總額上左右滑動換期間

WHILE 支出清單或群組的畫面的期間是某個月或某一年，WHEN 使用者在期間列、清單上方的總額、群組的畫面上你的淨額（GROUPS-69.6）、LEDGER-116.3 的提示或有篩選時 LEDGER-138.1 的提示上往右滑，the mobile app SHALL 把期間換成前一個月或年；WHEN 使用者往左滑，the mobile app SHALL 換成後一個月或年，「Next period」停用時（LEDGER-108.2）往左滑沒有作用；往上或往下滑時期間不變。在群組的畫面上這樣往右滑只換期間，不返回上一頁。期間是最近三個月、自訂範圍或全部期間時，左右滑動不換期間，期間列、總額、你的淨額和這兩個提示也不留住這個拖曳：WHERE iOS 26 以上，在群組的畫面上從它們幾乎水平地往右拖曳就返回上一頁，和從收起的卡片一樣（GROUPS-80.1）。左右滑動不算按一下：不管期間能不能換，在它們上面左右滑動都不算按了裡面的按鈕，在清單上方的總額上不打開 Insights（LEDGER-35.6、GROUPS-68.9），在期間的名稱上不打開選單（LEDGER-110.1、LEDGER-111.2），在你的淨額上不打開 Balances（GROUPS-70.1）。在卡片上左右滑動不換期間（LEDGER-70.2）。

#### Scenario: 往右滑再往左滑

- **WHEN** 有今天和上個月 15 日的支出，在支出清單的期間的名稱上往右滑，再往左滑
- **THEN** 往右滑之後期間是上個月，卡片是上個月那一筆，「Next period」可以按；往左滑之後又是這個月，「Next period」停用

#### Scenario: 這個月往左滑

- **WHEN** 期間是這個月時在期間的名稱上往左滑
- **THEN** 期間不變

#### Scenario: 在總額上滑

- **WHEN** 期間是這個月時，在清單上方的總額上往右滑
- **THEN** 期間是上個月，沒有打開 Insights

#### Scenario: 在卡片上滑

- **WHEN** 把一張卡片往左滑
- **THEN** 卡片露出「Delete」，期間不變

#### Scenario: 在提示上滑

- **WHEN** 期間是上個月時在清單上方的總額上往右滑，再在標題「No Expenses in」上往左滑
- **THEN** 往右滑之後是再前一個月，沒有卡片，顯示「No Expenses in」；往左滑之後又是上個月

#### Scenario: 年

- **WHEN** 期間是今年時在期間的名稱上往右滑，再在清單上方的總額上往左滑
- **THEN** 往右滑之後期間是去年，「Next period」可以按；往左滑之後又是今年

#### Scenario: 最近三個月、自訂範圍和全部期間

- **WHEN** 支出清單的期間是最近三個月、自訂範圍或全部期間時，在期間的名稱上往右滑
- **THEN** 期間都不變，沒有打開選單

#### Scenario: 期間不能換時在總額上滑

- **WHEN** 支出清單的期間是全部期間時，在清單上方的總額上往右滑，再往左滑
- **THEN** 期間仍是「All Time」，卡片都還在，沒有打開 Insights

#### Scenario: 群組的畫面

- **WHEN** Brisbane 有今天和上個月 15 日的支出，Brisbane 的畫面的期間是這個月時在期間的名稱上往右滑，在總額上往左滑，再在總額上往右滑
- **THEN** 期間依序是上個月、這個月和上個月，每次都仍在 Brisbane 的畫面，沒有返回 Groups 根畫面，也沒有打開 Insights

#### Scenario: 在你的淨額上滑

- **WHEN** Brisbane 有今天和上個月 15 日的支出，Brisbane 的畫面的期間是上個月時，在你的淨額上往左滑
- **THEN** 期間是這個月，仍在 Brisbane 的畫面，沒有打開 Balances

#### Scenario: 群組的畫面是 Group Total

- **WHEN** iOS 26 以上，打開 Brisbane 的畫面，期間是「Group Total」時在總額上往左滑，在你的淨額上往左滑，再從期間的名稱水平往右拖曳
- **THEN** 兩次往左滑之後都仍在 Brisbane 的畫面，期間仍是「Group Total」，沒有打開 Insights，也沒有打開 Balances；往右拖曳之後回到 Groups 根畫面

#### Scenario: 在沒有符合的提示上滑

- **WHEN** iOS 上只有這個月的支出，支出清單的期間是這個月，Min 和 Max 讓每一筆都不通過，顯示「No Matching Expenses」；在這個標題上往右滑，再往左滑
- **THEN** 往右滑之後期間是上個月，「Next period」可以按，仍顯示「No Matching Expenses」；往左滑之後期間是這個月，「Next period」停用

### Requirement: LEDGER-115.1 (manual) 換期間時畫面跟著手指走

WHERE iPhone 或 Android 手機，the mobile app SHALL 在手指開始移動時就決定是換期間還是捲動清單，之後不變；換期間時期間的名稱、總額和卡片跟著手指走，放開後新的期間從那一邊滑進來；按「Previous period」或「Next period」時，新的期間也從那個按鈕的那一邊滑進來。

#### Scenario: 斜著滑

- **WHEN** 在清單上方的總額上斜著往右滑，水平比垂直多
- **THEN** 期間的名稱、總額和卡片跟著手指走，放開後換成前一個月，清單沒有捲動

#### Scenario: 上下滑

- **WHEN** 卡片比畫面長時，從清單上方的總額往上滑
- **THEN** 清單捲動，期間不變，畫面沒有左右移動

#### Scenario: 按箭頭

- **WHEN** 按「Previous period」
- **THEN** 前一個月從左邊滑進來

### Requirement: LEDGER-116.3 期間裡沒有支出時說明，並連到更早有支出的期間

WHILE 支出清單或群組的畫面不在搜尋中（LEDGER-126.2）、沒有篩選（LEDGER-129.1）、期間不是全部期間、期間裡沒有卡片，而這個畫面有可列的支出，the mobile app SHALL 在卡片的位置，也就是支出清單上清單上方的總額的下面、群組的畫面上你的淨額（GROUPS-69.6）的下面，顯示標題「No Expenses in <期間>」，<期間> 是期間的名稱，自訂範圍時是「<範圍的第一天> – <範圍的最後一天>」，用手機地區的日期格式（LEDGER-30.2）。這個畫面可列的支出裡有日期比期間的第一天早的時，the mobile app SHALL 在標題下面放名稱是「Show <名稱>」的按鈕：期間是某一年時，<名稱> 是其中日期最晚的那一筆所在的年份，其他時候是它所在的月份的名稱（LEDGER-108.2）；按一下就把期間換成那一年或那個月。沒有更早的支出時沒有這個按鈕。有篩選時不顯示這個標題和按鈕，沒有卡片時顯示的是 LEDGER-138.1 的提示，它有自己的「Show <名稱>」。

#### Scenario: 這個月沒有支出

- **WHEN** 今天是 `2026-10-30`，支出清單有日期是 `2026-08-15` 和 `2026-06-01` 的支出，期間是 October 2026
- **THEN** 總額「—」下面是標題「No Expenses in October 2026」和按鈕「Show August 2026」，沒有卡片

#### Scenario: 按 Show

- **WHEN** 按「Show August 2026」
- **THEN** 期間列是「August 2026」，卡片是 `2026-08-15` 那一筆，沒有「No Expenses in」

#### Scenario: 年

- **WHEN** 今天是 `2026-10-30`，只有日期是 `2024-03-05` 的支出，期間是今年
- **THEN** 是「No Expenses in 2026」和「Show 2024」；按了之後期間列是「2024」

#### Scenario: 最近三個月

- **WHEN** 今天是 `2026-10-30`，只有日期是 `2026-05-20` 的支出，期間是最近三個月
- **THEN** 是「No Expenses in Aug – Oct 2026」和「Show May 2026」；按了之後期間列是「May 2026」

#### Scenario: 自訂範圍

- **WHEN** 今天是 `2026-10-30`，只有日期是 `2026-09-30` 的支出，期間是自訂範圍，From 是 `2026-10-01`、To 是 `2026-10-30`
- **THEN** 是「No Expenses in Oct 1, 2026 – Oct 30, 2026」和「Show September 2026」

#### Scenario: 只有比較晚的支出

- **WHEN** 今天是 `2026-10-30`，只有日期是 `2026-10-01` 的支出，期間是 August 2026
- **THEN** 是「No Expenses in August 2026」，沒有「Show」的按鈕

#### Scenario: 沒有任何支出

- **WHEN** 第一次啟動 app
- **THEN** 沒有「No Expenses in」，顯示的是 LEDGER-32.2 的提示

#### Scenario: 群組的畫面

- **WHEN** 今天是 `2026-10-30`，Brisbane 只有 `2026-09-30` 的「Dinner」，把 Brisbane 的畫面的期間換成這個月
- **THEN** 是「No Expenses in October 2026」和「Show September 2026」，沒有「No expenses in this group yet.」；按了之後有 Dinner 的卡片

#### Scenario: 搜尋中

- **WHEN** 今天是 `2026-10-30`，只有日期是 `2026-08-15` 的「Lunch」，期間是 October 2026 時搜尋「lunch」，再把文字改成「dinner」
- **THEN** 搜尋「lunch」時有 Lunch 的卡片，沒有「No Expenses in October 2026」和「Show August 2026」；改成「dinner」時顯示的是 LEDGER-127.2 的提示，也沒有這兩樣

#### Scenario: 有篩選

- **WHEN** 今天是 `2026-10-30`，只有日期是 `2026-08-15` 的支出，期間是 October 2026 時在 Filters 打開「Paid by Me」
- **THEN** 沒有標題「No Expenses in October 2026」，顯示的是 LEDGER-138.1 的提示；清除篩選之後這個標題回來

### Requirement: LEDGER-117.2 新增或還原的支出不在期間裡時，把期間換成它的月份

WHEN 使用者在 New Expense 存下一筆支出（LEDGER-21.2、LEDGER-54.3），或按「Undo」或「Restore」把一筆支出從垃圾桶還原（LEDGER-75.5、LEDGER-79.6、LEDGER-243.1），而它是支出清單或群組的畫面可列的支出、日期卻不在那個畫面的期間裡，the mobile app SHALL 把那個畫面的期間換成這筆支出的日期所在的月份，表單關閉或還原存好之後那個畫面就有它的卡片，不在眼前的畫面也一樣；日期在期間裡時期間不變。那個畫面在搜尋中（LEDGER-125.2）時期間照樣換，搜尋不結束：新增或還原的支出符合搜尋的文字時，表單關閉或還原存好之後就有它的卡片，不符合時搜尋結束之後才有。只有使用者在這支手機上新增和還原會換期間：修改支出（LEDGER-31.5）和套用收到的事件（sync）都不換，收到的事件新增或還原了支出時也不換。

#### Scenario: 上個月的支出

- **WHEN** 今天是 `2026-10-30`，支出清單的期間是 October 2026，新增日期是 `2026-09-12` 的「Lunch」
- **THEN** 表單關閉後期間列是「September 2026」，有 Lunch 的卡片

#### Scenario: 期間裡的支出

- **WHEN** 期間是 October 2026，新增日期是 `2026-10-05` 的「Lunch」
- **THEN** 期間列仍是「October 2026」，有 Lunch 的卡片

#### Scenario: 從一年換成月份

- **WHEN** 今天是 `2026-10-30`，支出清單的期間是今年，新增日期是 `2025-12-20` 的「Lunch」
- **THEN** 期間列是「December 2025」

#### Scenario: 全部期間

- **WHEN** 支出清單的期間是全部期間，新增日期是 `2025-12-20` 的「Lunch」
- **THEN** 期間列仍是「All Time」，有 Lunch 的卡片

#### Scenario: 群組的畫面

- **WHEN** 今天是 `2026-10-30`，Brisbane 的畫面的期間是 October 2026，在 Brisbane 的畫面按「Add expense」，新增日期是 `2026-08-15`、Taylor 有分攤的「Dinner」
- **THEN** Brisbane 的畫面的期間列是「August 2026」，有 Dinner 的卡片；回到 Expenses 分頁時，支出清單的期間列也是「August 2026」，有 Dinner 的卡片

#### Scenario: 和你無關的群組支出

- **WHEN** 支出清單的期間是 October 2026，在 Brisbane 新增日期是 `2026-08-15`、Casey 付款、只有 Blake 分攤的「Taxi」
- **THEN** 支出清單的期間列仍是「October 2026」

#### Scenario: 搜尋中新增

- **WHEN** 今天是 `2026-10-30`，支出清單的期間是 October 2026，有今天的「Coffee run」，搜尋「coffee」時新增日期是 `2026-09-12` 的「Lunch」
- **THEN** 表單關閉後仍在搜尋中，只有 Coffee run 的卡片，筆數是「1 item」；結束搜尋之後期間列是「September 2026」，有 Lunch 的卡片，沒有 Coffee run 的

#### Scenario: 按 Undo

- **WHEN** 今天是 `2026-10-30`，期間是 September 2026 時把 `2026-09-12` 的 Lunch 移到垃圾桶，按「Next period」之後按 Undo 提示的「Undo」
- **THEN** 期間列又是「September 2026」，有 Lunch 的卡片

#### Scenario: 從 Trash 還原

- **WHEN** 今天是 `2026-10-30`，`2026-09-12` 的 Lunch 在垃圾桶裡，支出清單的期間是 October 2026，在 Trash 打開 Lunch，按「Restore」
- **THEN** 回到 Expenses 分頁時，支出清單的期間列是「September 2026」，有 Lunch 的卡片

#### Scenario: 還原的支出在期間裡

- **WHEN** 今天是 `2026-10-30`，`2026-09-12` 的 Lunch 在垃圾桶裡，支出清單的期間是今年或全部期間時從 Trash 還原 Lunch
- **THEN** 期間列仍是「2026」或「All Time」，有 Lunch 的卡片

#### Scenario: 還原群組支出

- **WHEN** 今天是 `2026-10-30`，Brisbane 的畫面開在 Groups 分頁、期間是 October 2026，支出清單的期間也是 October 2026，從 Brisbane 的 Deleted Expenses 還原日期是 `2026-08-15`、Taylor 有分攤的「Dinner」
- **THEN** 回到 Groups 分頁時，Brisbane 的畫面的期間列是「August 2026」，有 Dinner 的卡片；支出清單的期間列也是「August 2026」，有 Dinner 的卡片

#### Scenario: 在群組的畫面按 Undo

- **WHEN** 今天是 `2026-10-30`，支出清單的期間是 October 2026，在期間是「Group Total」的 Brisbane 的畫面把日期是 `2026-09-12`、Taylor 有分攤的「Dinner」移到垃圾桶，再按「Undo」
- **THEN** Brisbane 的畫面的期間列仍是「Group Total」，有 Dinner 的卡片；回到 Expenses 分頁時，支出清單的期間列是「September 2026」，有 Dinner 的卡片

#### Scenario: 還原和你無關的群組支出

- **WHEN** 支出清單的期間是 October 2026，從 Brisbane 的 Deleted Expenses 還原日期是 `2026-08-15`、Casey 付款、只有 Blake 分攤的「Taxi」
- **THEN** 支出清單的期間列仍是「October 2026」

#### Scenario: 收到的事件還原了支出

- **WHEN** 今天是 `2026-10-30`，支出清單的期間是 October 2026，共同帳本 Brisbane 裡日期是 `2026-09-15`、Taylor 有分攤的「Lunch」在垃圾桶裡，套用另一支手機把它還原的事件
- **THEN** 支出清單的期間列仍是「October 2026」，沒有 Lunch 的卡片；換到 September 2026 才有

#### Scenario: 搜尋中還原

- **WHEN** 今天是 `2026-10-30`，支出清單的期間是 October 2026，有今天的「Coffee run」，`2026-09-12` 的 Lunch 在垃圾桶裡，搜尋「coffee」時從 Trash 還原 Lunch
- **THEN** 回到 Expenses 分頁時搜尋還在，只有 Coffee run 的卡片，筆數是「1 item」；結束搜尋之後期間列是「September 2026」，有 Lunch 的卡片，沒有 Coffee run 的

### Requirement: LEDGER-118.2 清單只畫出看得到和附近的卡片

WHILE 支出清單或群組的畫面列出的支出比螢幕上和它上下附近放得下的多，the mobile app SHALL 只畫出螢幕上和附近的那些支出的卡片，其他的捲到附近時才畫出來；列出的支出是期間裡通過篩選的支出（LEDGER-129.1），搜尋中是符合搜尋、也通過篩選的支出（LEDGER-125.2）。沒有畫出來的支出仍然在清單上：卡片由上而下的順序不變（LEDGER-31.5、LEDGER-64.5、GROUPS-61.7），可以一路捲到最後一張；清單上方的總額和張數（LEDGER-35.6、GROUPS-68.9）、你的淨額（GROUPS-69.6），以及期間裡有沒有支出（LEDGER-32.2、LEDGER-116.3），都照它們各自該算的每一筆支出算，搜尋中的筆數（LEDGER-126.2）照列出的全部支出算，不是只算畫出來的卡片。

#### Scenario: 一個月有 300 筆

- **WHEN** 今天是 `2026-11-18`，有依序新增、日期都是今天、每筆 100 USD 的 300 筆個人支出「Expense 1」到「Expense 300」，開啟 app
- **THEN** 支出清單畫出的卡片不到 300 張，從最上面的 Expense 300 起依序往下，中間沒有跳過；清單上方的總額是「$300.00」

#### Scenario: 全部期間

- **WHEN** 接著把期間換成 All Time
- **THEN** 畫出的卡片仍不到 300 張，從最上面的 Expense 300 起依序往下；清單上方的總額是「300 items」

#### Scenario: 群組的畫面

- **WHEN** 名字是「Taylor」，Brisbane 有 Taylor 和 Casey，以及依序新增、日期都是今天、每筆 100 USD、Taylor 付款、兩人分攤的 300 筆支出「Expense 1」到「Expense 300」，打開 Brisbane 的畫面
- **THEN** 畫出的卡片不到 300 張，從最上面的 Expense 300 起依序往下；清單上方的總額讀成「Group Total: $300.00」，你的淨額是「You're owed: $150.00」

#### Scenario: 搜尋中

- **WHEN** 今天是 `2026-11-18`，有依序新增的 300 筆個人支出「Expense 1」到「Expense 300」，Expense 300 的日期是今天，每一筆都比後一筆早一天，在支出清單搜尋「expense」
- **THEN** 畫出的卡片不到 300 張，從最上面的 Expense 300 起依序往下，中間沒有跳過；筆數是「300 items」

### Requirement: LEDGER-119.1 (manual) 支出很多時清單一樣快

WHERE iPhone 或 Android 手機，WHILE 一個畫面可列的支出有 2,000 筆，the mobile app SHALL 在打開群組的畫面或換期間之後 1 秒內顯示期間裡最上面的卡片；用手指拖著捲動時，捲到的地方已經有卡片；快速滑動後放開、清單停下來時，停的地方已經有卡片；一路捲到最後一張，app 都沒有因為用掉太多記憶體而被系統關掉。

#### Scenario: 全部期間

- **WHEN** 手機設定的地區是美國，手機上有分散在兩年裡的 2,000 筆個人支出，在支出清單把期間換成 All Time
- **THEN** 1 秒內顯示最新的那幾張卡片，清單上方的總額是「2,000 items」

#### Scenario: 快速滑動

- **WHEN** 接著在清單上快速往上滑幾次，每次都放開讓清單自己滑
- **THEN** 清單停下來時，停的地方已經有卡片；滑動途中短暫沒有卡片不算不符合

#### Scenario: 捲到最後一張

- **WHEN** 接著用手指拖著，一直捲到清單的最下面
- **THEN** 捲到的地方都已經有卡片；最下面是日期最早的那一筆，app 沒有被系統關掉

#### Scenario: 群組的畫面

- **WHEN** 一個群組有 2,000 筆支出，打開它的畫面
- **THEN** 1 秒內顯示最新的那幾張卡片；捲到最下面時和支出清單一樣

### Requirement: LEDGER-146.2 回到 app 時，開在這個月或今年的清單跟著日曆換

WHEN app 從背景回到前景，而支出清單或群組的畫面的期間是某個月，這個月份在期間換成它的那一刻是當時的這個月，今天卻已經在另一個月，the mobile app SHALL 把那個畫面的期間換成今天所在的月份，期間列、總額和卡片都照新的期間顯示，不在眼前的畫面也一樣；期間是某一年，它在期間換成它的那一刻是當時的今年、今天卻已經在另一年時，SHALL 一樣換成今天所在的年份。「期間換成它的那一刻」包括 app 啟動時支出清單開在這個月（LEDGER-107.2）。期間是使用者換到的其他月份或年份，或是全部期間時，SHALL 不變；自訂範圍的 From 和 To 也不變（LEDGER-112.2）；期間是最近三個月時，回到前景之後 SHALL 照新的今天顯示（LEDGER-107.2）。app 留在前景時跨過午夜，畫面上的期間 SHALL 不變，到下一次從背景回到前景才換。那個畫面在搜尋中（LEDGER-125.2）時期間照樣換，搜尋不結束：搜尋的結果和筆數不變，沒有期間列和總額（LEDGER-126.2），搜尋結束之後才照新的期間顯示。

#### Scenario: 隔了一個月回來

- **WHEN** 今天是 `2026-10-30`，開啟 app，支出清單是 October 2026；把 app 留在背景，`2026-11-02` 回到 app
- **THEN** 支出清單的期間是 November 2026，「Next period」停用，10 月的卡片不在清單上；Filters 裡是「Date, This Month」

#### Scenario: 同一個月裡回來

- **WHEN** 今天是 `2026-10-30`，支出清單是 October 2026；把 app 留在背景，`2026-10-31` 回到 app
- **THEN** 期間仍是 October 2026

#### Scenario: 看著別的月份

- **WHEN** 今天是 `2026-10-30`，按「Previous period」把支出清單換成 September 2026；把 app 留在背景，`2026-10-31` 回到 app，再留在背景，`2026-11-02` 回到 app
- **THEN** 兩次回來，期間都仍是 September 2026

#### Scenario: 換回這個月之後

- **WHEN** 今天是 `2026-10-30`，按「Previous period」再按「Next period」，支出清單又是 October 2026；把 app 留在背景，`2026-11-02` 回到 app
- **THEN** 期間是 November 2026

#### Scenario: 今年

- **WHEN** 今天是 `2026-12-31`，把支出清單的期間換成今年；把 app 留在背景，`2027-01-02` 回到 app
- **THEN** 期間是 2027，「Next period」停用

#### Scenario: 群組的畫面

- **WHEN** 今天是 `2026-10-30`，在 Brisbane 的畫面把期間換成這個月；把 app 留在背景，`2026-11-02` 回到 app
- **THEN** Brisbane 的畫面的期間是 November 2026；Expenses 分頁的支出清單也是 November 2026；另一個期間是「Group Total」的群組畫面仍是「Group Total」

#### Scenario: 全部期間

- **WHEN** 今天是 `2026-10-30`，把支出清單的期間換成 All Time，再打開 Brisbane 的畫面，它的期間是「Group Total」；把 app 留在背景，`2026-11-02` 回到 app
- **THEN** Brisbane 的畫面仍是「Group Total」；Expenses 分頁的支出清單仍是「All Time」，10 月的卡片還在

#### Scenario: 最近三個月

- **WHEN** 今天是 `2026-10-30`，支出清單的期間是最近三個月；把 app 留在背景，`2026-11-02` 回到 app
- **THEN** 期間列是「Sep – Nov 2026」

#### Scenario: 自訂範圍

- **WHEN** 今天是 `2026-10-30`，支出清單的期間是自訂範圍，From 是 `2026-10-01`、To 是 `2026-10-30`；把 app 留在背景，`2026-11-02` 回到 app
- **THEN** 期間仍是「Custom Range」，From 和 To 仍是「Oct 1, 2026」和「Oct 30, 2026」

#### Scenario: 使用中跨過午夜

- **WHEN** 今天是 `2026-10-31`，支出清單是 October 2026；app 一直留在前景，手機的日期變成 `2026-11-01`，打開 Filters 再關掉；之後把 app 留在背景再回來
- **THEN** 留在前景時期間仍是 October 2026，Filters 裡是「Date, Last Month」；從背景回來之後期間是 November 2026

#### Scenario: 搜尋中回來

- **WHEN** 今天是 `2026-10-30`，有 `2026-10-01` 的「Coffee run」和 `2026-10-02` 的「Lunch」，支出清單是 October 2026，搜尋「coffee」；把 app 留在背景，`2026-11-02` 回到 app，再結束搜尋
- **THEN** 回來時仍在搜尋中，只有 Coffee run 的卡片和「1 item」，沒有期間列和總額；結束搜尋之後期間是 November 2026，沒有卡片

### Requirement: LEDGER-147.4 (e2e) 期間或篩選換了而看不到期間列時，清單回到最上面

WHEN 支出清單或群組的畫面的期間換了，或它的自訂範圍的 From 或 To 換了，或使用者在 Filters 裡換了它的篩選（在那裡改條件、套用存起來的篩選或按「Clear Filters」，LEDGER-131.1、LEDGER-144.1、LEDGER-139.1），而那個畫面的期間列已經整個看不到，the mobile app SHALL 把那個畫面的清單捲回最上面，和剛打開這個畫面時一樣：看得到期間列、清單上方的總額和最上面的卡片，有篩選時也看得到膠囊列（LEDGER-133.2）。期間列整個看不到，是指它整個被捲出畫面，或整個在標題列底下；只要還有一部分露在標題列下方，就算看得到。IF 期間或篩選換的時候期間列還看得到，只露出一部分也一樣，THEN the mobile app SHALL 不捲動清單：按「Previous period」或「Next period」、在期間列或總額上左右滑動（LEDGER-114.2）、用期間的選單（LEDGER-110.1、LEDGER-111.2）或按「Show …」（LEDGER-116.3）換期間時，期間列留在原來的位置，在同一個位置連按兩次「Previous period」，兩次都按得到。使用者在膠囊列上改篩選（LEDGER-133.2：按 Paid by Me 的膠囊，或在膠囊的選單、Amount 的小視窗裡改）時膠囊列就在眼前，不管期間列看不看得到，the mobile app SHALL 不捲動清單（手動檢查見 LEDGER-145.2）。搜尋中的畫面沒有期間列（LEDGER-126.2），這一條不適用：期間在搜尋中換了（LEDGER-117.2、LEDGER-146.2）時，不要求捲動搜尋的結果；搜尋結束時清單照 LEDGER-148.1 在最上面。

#### Scenario: 稍微捲過之後連按箭頭

- **WHEN** 這個月、上個月和再前一個月各有比畫面長的支出；在支出清單往下捲一小段，期間列還看得到，在同一個位置連按兩次「Previous period」
- **THEN** 兩次都按到，期間是再前一個月

#### Scenario: 捲下去之後在 Filters 換期間

- **WHEN** 接著往下捲到看不到期間列，按「Filters」，在 Date 選「Last Month」，再按「Done」
- **THEN** 清單回到最上面，看得到期間列「<上個月>」和清單上方的總額

#### Scenario: 群組的畫面

- **WHEN** Brisbane 這個月和上個月各有比畫面長的支出；打開 Brisbane 的畫面，往下捲到看不到期間列，按「Filters」，在 Date 選「This Month」，再按「Done」
- **THEN** 清單回到最上面，看得到期間列「<這個月>」和總額

#### Scenario: 捲下去之後在 Filters 改篩選

- **WHEN** iOS 上這個月有比畫面長的個人支出；在支出清單往下捲到看不到期間列，按「Filters」，在 Lowest amount 輸入「1」，再按「Done」
- **THEN** 清單回到最上面，看得到期間列「<這個月>」、清單上方的總額和膠囊列的「1 or more」

#### Scenario: 群組的畫面改篩選

- **WHEN** iOS 上 Brisbane 有比畫面長的支出；打開 Brisbane 的畫面，往下捲到看不到期間列，按「Filters」，在 Lowest amount 輸入「1」，再按「Done」
- **THEN** 清單回到最上面，看得到期間列「Group Total」和膠囊列的「1 or more」

### Requirement: LEDGER-120.1 每筆支出記著最後修改時間

The mobile app SHALL 在本機資料替每筆支出記著最後修改時間，也就是這支手機最後一次寫入這筆支出的時刻：新增它（LEDGER-21.2、LEDGER-54.3）、存下它的修改（LEDGER-22.2、LEDGER-56.8）、把它移到垃圾桶或還原（LEDGER-71.3、LEDGER-75.5、LEDGER-79.6、LEDGER-243.1）、把它搬到另一個分類（CATEGORIES-40.1）、選 Use Mine 把你的那一組再存一次（LEDGER-154.1）時，是手機的時鐘當下的時刻；套用收到的事件讓它的單位到齊，或改了存著的這筆支出時（SYNC-29.3），是那個事件的時間戳記的毫秒，比原本記著的早時不改。沒有寫入這筆支出的事不改它，例如分類改了名稱或顏色、成員改了名字，或同一個事件再收到（SYNC-28.3）。最後修改時間只留在這支手機，不寫進同步的事件；匯出檔帶著它，匯入之後和匯出時一樣（BACKUP-3.1、BACKUP-13.3）。它是用一個新的 migration 加進本機資料的：在那之前就存著的支出沒有最後修改時間，之前的 app 匯出的匯出檔照 BACKUP-18.1 升級之後匯入，裡面的支出也沒有，到下一次寫入才有。使用者從 Recently Edited 的排序（LEDGER-121.1）看到它。

#### Scenario: 新增

- **WHEN** 依序新增日期是 `2026-10-03` 的「A」、`2026-10-01` 的「B」和 `2026-10-02` 的「C」，把支出清單的排序換成 Recently Edited
- **THEN** 卡片由上而下是 C、B、A

#### Scenario: 修改

- **WHEN** 接著在 Edit Expense 把 A 的標題改成「A2」後按 Save
- **THEN** 卡片由上而下是 A2、C、B

#### Scenario: 移到垃圾桶再還原

- **WHEN** 接著把 B 移到垃圾桶，再按 Undo 提示的「Undo」
- **THEN** 卡片由上而下是 B、A2、C

#### Scenario: 從 Trash 還原

- **WHEN** 依序新增「A」和「B」，把排序換成 Recently Edited，把 A 移到垃圾桶之後新增「C」，再在 Trash 打開 A，按「Restore」
- **THEN** 支出清單由上而下是 A、C、B：C 是 A 移到垃圾桶之後才新增的，A 還原之後仍排在它上面

#### Scenario: 這支手機新增的群組支出

- **WHEN** 名字是「Taylor」，依序新增個人支出「A」、Brisbane 的 Taylor 有分攤的「Dinner」和個人支出「B」，把支出清單的排序換成 Recently Edited
- **THEN** 卡片由上而下是 B、Dinner、A

#### Scenario: 搬到另一個分類

- **WHEN** 依序新增 Shopping 的「A」、Food & Dining 的「B」和 Shopping 的「C」，再新增「D」之後，在 Manage Categories 把 Shopping 的支出搬到 Other
- **THEN** 排序是 Recently Edited 時，卡片由上而下是 C、A、D、B

#### Scenario: 分類改名不算

- **WHEN** 依序新增 Shopping 的「A」和 Food & Dining 的「B」，再把 Shopping 改名為「Groceries」
- **THEN** 排序是 Recently Edited 時，卡片由上而下仍是 B、A

#### Scenario: 別支手機新增的支出

- **WHEN** Brisbane 是共同帳本（sync），在校正後的時間 T+60000 新增 Dinner 之後，套用 Lunch 的第一個事件，它的時間戳記是 `T+120000/0/phone-b`
- **THEN** Brisbane 的畫面的排序是 Recently Edited 時，卡片由上而下是 Lunch、Dinner

#### Scenario: 別支手機的修改

- **WHEN** 在 T+60000 依序新增 Brisbane 的 Dinner 和 Taxi 之後，套用時間戳記是 `T+120000/0/phone-b`、把 Dinner 的標題改成「Supper」的事件
- **THEN** Brisbane 的畫面的排序是 Recently Edited 時，卡片由上而下是 Supper、Taxi

#### Scenario: 比較早的修改晚到

- **WHEN** 在 T+60000 依序新增 Brisbane 的 Dinner 和 Taxi，在 T+180000 修改 Taxi 的標題，在 T+240000 修改 Dinner 的標題，再套用時間戳記是 `T+120000/0/phone-b`、把 Dinner 的備註改成「Window seat」的事件
- **THEN** Dinner 的備註是「Window seat」；排序是 Recently Edited 時，Dinner 仍在 Taxi 上面

#### Scenario: 匯出再匯入

- **WHEN** 依序新增「A」、「B」和「C」，修改 A 的標題之後匯出，再把這個匯出檔匯入另一支手機
- **THEN** 那支手機的支出清單的排序換成 Recently Edited 時，卡片由上而下是 A、C、B

#### Scenario: 之前的 app 匯出的匯出檔

- **WHEN** 匯入一個 app 在支出有最後修改時間之前所匯出的匯出檔，裡面有依序新增的「A」、「B」和「C」，把支出清單的排序換成 Recently Edited，再修改 B 的標題
- **THEN** 修改之前卡片由上而下是 C、B、A；修改之後 B 在最上面，下面是 C、A

### Requirement: LEDGER-121.1 清單的五種排序

The mobile app SHALL 讓支出清單和每個群組的畫面各有自己的排序，卡片照它由上而下排列（LEDGER-31.5、LEDGER-64.5、GROUPS-61.7），是下面五種之一，還沒選過時是 Newest First。「Newest First」是 LEDGER-28.1 的順序；「Oldest First」和它完全相反；「Recently Edited」是最後修改時間（LEDGER-120.1）晚的在前，時間相同的後新增的在前，沒有最後修改時間的排在有的後面，彼此之間後新增的在前；「Highest Amount」是卡片金額的數字大的在前，「Lowest Amount」是小的在前，數字相同的都照 Newest First 的順序。卡片金額的數字是卡片上的金額不看幣別的數值，例如「$8.75」是 8.75、「¥500」是 500；不同幣別的金額直接比這個數字，不換算。

#### Scenario: 還沒選過

- **WHEN** 第一次啟動 app，新增支出
- **THEN** 支出清單的排序是 Newest First；新建的群組的畫面也是

#### Scenario: 最舊在前

- **WHEN** 今天是 `2026-10-30`，依序新增日期是 `2026-10-01` 的「A」、`2026-10-03` 的「B」、`2026-10-02` 的「C」和 `2026-10-02` 的「D」，把排序換成 Oldest First
- **THEN** 排序是 Newest First 時卡片由上而下是 B、D、C、A；換成 Oldest First 之後是 A、C、D、B

#### Scenario: 金額

- **WHEN** 依序新增日期都是今天的 12.00 USD 的「A」、3.50 USD 的「B」、12.00 USD 的「C」和 100.00 USD 的「D」
- **THEN** 排序是 Highest Amount 時卡片由上而下是 D、C、A、B；是 Lowest Amount 時是 B、C、A、D

#### Scenario: 不同幣別

- **WHEN** 依序新增日期都是今天的 30 AUD（「A$0.30」）的「A」、875 USD（「$8.75」）的「B」和 500 JPY（「¥500」）的「C」
- **THEN** 排序是 Highest Amount 時卡片由上而下是 C、B、A；是 Lowest Amount 時是 A、B、C

#### Scenario: 支出清單照你的份額

- **WHEN** 名字是「Taylor」，有 25.00 USD 的個人支出「Lunch」，以及 Brisbane 的 60.00 USD 的「Dinner」，Casey 付款，Taylor、Casey 和 Blake 分攤
- **THEN** 支出清單的排序是 Highest Amount 時，卡片由上而下是 Lunch（「$25.00」）、Dinner（「$20.00」）

#### Scenario: 群組的畫面照全額

- **WHEN** Brisbane 依序有 60.00 USD 的「Dinner」、25.00 USD 的「Taxi」和 90.00 USD 的「Hotel」，把 Brisbane 的畫面的排序換成 Lowest Amount
- **THEN** 卡片由上而下是 Taxi、Dinner、Hotel

#### Scenario: 沒有最後修改時間的支出

- **WHEN** 手機上有在支出有最後修改時間之前依序新增的「A」和「B」，之後新增「C」，把排序換成 Recently Edited
- **THEN** 卡片由上而下是 C、B、A

### Requirement: LEDGER-122.5 第一個日期那一行的排序鈕

WHILE 支出清單或群組的畫面有卡片，the mobile app SHALL 在清單第一個日期（LEDGER-102.1）那一行的右邊顯示排序鈕，也就是第一張卡片上方的日期，群組的畫面的清單由還款的列開頭時是那一列上方的日期（LEDGER-350.3），這一行跟著卡片一起捲動；日期在這一行的左邊，排序鈕的左邊是清單的筆數，只在 LEDGER-126.2 和 LEDGER-137.1 說的時候顯示，其他時候日期和排序鈕之間沒有別的東西。日期上面沒有另外一行給排序鈕；其他日期那一行沒有排序鈕。排序鈕的圖示是上下兩個箭頭，iOS 上是 SF Symbol `arrow.up.arrow.down`，Android 上是 Material Symbols `swap_vert`，名稱是「Sort By, <這個畫面的排序>」；按一下就打開清單，依序列出「Newest First」、「Oldest First」、「Recently Edited」、「Highest Amount」和「Lowest Amount」，只標出這個畫面的排序；選一個就關閉清單，立即照它排列卡片。排序是 Newest First 時箭頭是次要文字的顏色，是其他四種時是強調色。這個清單 iOS 上是從排序鈕彈出、標題是「Sort By」的系統選單（LEDGER-123.1），Android 上是從排序鈕彈出的 Material 3 下拉選單（LEDGER-149.1）。畫面沒有卡片時 SHALL 沒有排序鈕。排序不是篩選：Filters（LEDGER-109.2）裡沒有它。

#### Scenario: 只有排序鈕

- **WHEN** 今天是 `2026-10-30`，有今天的「Coffee run」，開啟 app
- **THEN** 「Oct 30, 2026」那一行的右邊只有名稱是「Sort By, Newest First」的排序鈕，箭頭不是強調色，沒有筆數；總額和「Oct 30, 2026」之間沒有排序鈕的另一行

#### Scenario: 只在第一個日期

- **WHEN** 今天是 `2026-10-30`，有今天的「Coffee run」和 `2026-10-29` 的「Lunch」，開啟 app
- **THEN** 排序鈕只在「Oct 30, 2026」那一行，「Oct 29, 2026」那一行沒有；把排序換成 Oldest First 之後，排序鈕在「Oct 29, 2026」那一行，「Oct 30, 2026」那一行沒有

#### Scenario: 全部期間

- **WHEN** 有兩筆支出，把期間換成全部期間
- **THEN** 清單上方的總額是「2 items」（LEDGER-35.6）；第一個日期那一行仍只有日期和排序鈕，沒有另一個筆數

#### Scenario: 打開清單

- **WHEN** 按排序鈕
- **THEN** 清單依序是「Newest First」、「Oldest First」、「Recently Edited」、「Highest Amount」和「Lowest Amount」，只有 Newest First 標示為已選取

#### Scenario: 選一個

- **WHEN** 選「Highest Amount」
- **THEN** 清單關閉，卡片照金額從高到低排列；排序鈕的名稱是「Sort By, Highest Amount」，箭頭是強調色，再打開清單時只有 Highest Amount 標示為已選取

#### Scenario: 換回預設

- **WHEN** 接著選「Newest First」
- **THEN** 排序鈕的名稱是「Sort By, Newest First」，箭頭不是強調色

#### Scenario: 沒有卡片

- **WHEN** 第一次啟動 app；或今天是 `2026-10-30`，只有 `2026-09-30` 的支出，期間是 October 2026
- **THEN** 都沒有排序鈕

#### Scenario: 群組的畫面

- **WHEN** 打開有支出的 Brisbane 的畫面
- **THEN** 你的淨額下面，第一張卡片的日期那一行的右邊是排序鈕「Sort By, Newest First」

#### Scenario: 沒有支出的群組

- **WHEN** 打開還沒有支出的 Brisbane 的畫面
- **THEN** 沒有排序鈕

#### Scenario: Filters

- **WHEN** 排序是 Highest Amount 時在支出清單按「Filters」
- **THEN** Filters 裡沒有排序的列

#### Scenario: Android

- **WHEN** Android 上按「Sort By, Newest First」，選「Oldest First」
- **THEN** 清單是從排序鈕彈出的選單，沒有標題，也沒有「Cancel」；選了之後選單關閉，排序鈕的名稱是「Sort By, Oldest First」

### Requirement: LEDGER-123.1 (e2e) iOS 上排序鈕是系統選單

WHERE iOS，the mobile app SHALL 讓排序鈕是一個系統選單：按一下就從排序鈕彈出選單，依序列出 LEDGER-122.5 的五種排序，只有這個畫面的排序打勾；選一個就關閉選單，照它排列卡片。

#### Scenario: 選金額最低

- **WHEN** iOS 上有依序新增、日期都是今天的 3.00 USD 的「Small」和 9.00 USD 的「Large」，在支出清單按「Sort By, Newest First」，選「Lowest Amount」
- **THEN** 選單列出「Newest First」、「Oldest First」、「Recently Edited」、「Highest Amount」和「Lowest Amount」；選之前 Large 的卡片在 Small 的上面，選了之後選單關閉，Small 的卡片在 Large 的上面，排序鈕的名稱是「Sort By, Lowest Amount」

#### Scenario: 群組的畫面

- **WHEN** iOS 上 Brisbane 有依序新增的 60.00 USD 的「Dinner」和 25.00 USD 的「Taxi」，在 Brisbane 的畫面按「Sort By, Newest First」，選「Highest Amount」
- **THEN** 選之前 Taxi 的卡片在 Dinner 的上面，選了之後 Dinner 在上面；回到 Expenses 分頁，支出清單的排序鈕仍是「Sort By, Lowest Amount」

### Requirement: LEDGER-149.1 (e2e android) Android 上排序鈕是 Material 的選單

WHERE Android，the mobile app SHALL 讓排序鈕是一個 Material 3 的下拉選單：按一下就從排序鈕彈出選單，依序列出 LEDGER-122.5 的五種排序，只有這個畫面的排序有勾號、底色和其他項不同，螢幕閱讀器把它讀成已勾選，和 Settings 的選單一樣；選一個就關閉選單，照它排列卡片。按選單外面或按返回鍵就關閉選單，排序不變，那一下不觸發底下的東西。

#### Scenario: 選金額最低

- **WHEN** Android 上有依序新增、日期都是今天的 3.00 USD 的「Small」和 9.00 USD 的「Large」，在支出清單按「Sort By, Newest First」，選「Lowest Amount」
- **THEN** 選單從排序鈕彈出，列出「Newest First」、「Oldest First」、「Recently Edited」、「Highest Amount」和「Lowest Amount」，只有 Newest First 標示為已勾選，沒有「Cancel」；選之前 Large 的卡片在 Small 的上面，選了之後選單關閉，Small 的卡片在 Large 的上面，排序鈕的名稱是「Sort By, Lowest Amount」

#### Scenario: 按返回鍵

- **WHEN** Android 上按「Sort By, Lowest Amount」，選單打開時按返回鍵
- **THEN** 選單關閉，排序仍是 Lowest Amount，畫面仍是支出清單

#### Scenario: 群組的畫面

- **WHEN** Android 上 Brisbane 有依序新增的 60.00 USD 的「Dinner」和 25.00 USD 的「Taxi」，在 Brisbane 的畫面按「Sort By, Newest First」，選「Highest Amount」
- **THEN** 選之前 Taxi 的卡片在 Dinner 的上面，選了之後 Dinner 在上面；回到 Expenses 分頁，支出清單的排序鈕仍是「Sort By, Lowest Amount」

### Requirement: LEDGER-124.1 記住每個清單的排序

The mobile app SHALL 把支出清單的排序和每個群組的畫面的排序存在本機資料，各存各的：重新啟動 app 或重新打開群組的畫面之後，每個清單仍是它上次選的排序；換期間、搜尋、新增或修改支出都不改排序。排序只留在這支手機，不寫成同步的事件（SYNC-26.1）；它是全部資料的一部分（backup），匯入之後每個清單用的是匯出檔裡的排序；匯出檔裡沒有排序的清單，包括之前的 app 匯出的匯出檔（BACKUP-18.1）裡的每個清單，匯入之後是 Newest First，不管匯入之前這支手機上選的是什麼。IF 排序存不進本機資料，THEN the mobile app SHALL 跳出標題「Unable to Save Settings」、內容「Your settings could not be saved. Please try again.」的提示框，清單和排序鈕都回到原本的排序，和外觀選項存不進去時一樣（SHELL-33.1）。

#### Scenario: 重新啟動

- **WHEN** 把支出清單的排序換成 Oldest First 之後重新啟動 app
- **THEN** 排序鈕的名稱是「Sort By, Oldest First」，卡片從最舊的排起

#### Scenario: 存不進去

- **WHEN** 本機資料寫不進去時，把 Newest First 的支出清單換成 Oldest First
- **THEN** 跳出「Unable to Save Settings」；排序鈕的名稱仍是「Sort By, Newest First」，卡片仍從最新的排起；重新啟動 app 之後也一樣

#### Scenario: 各存各的

- **WHEN** 把 Brisbane 的畫面的排序換成 Highest Amount
- **THEN** 支出清單和 Tokyo 的畫面的排序仍是 Newest First

#### Scenario: 重新打開群組的畫面

- **WHEN** 把 Brisbane 的畫面的排序換成 Highest Amount，返回 Groups 根畫面，再打開 Brisbane 的畫面；或重新啟動 app 之後再打開
- **THEN** 排序都是 Highest Amount，期間是全部期間

#### Scenario: 換期間

- **WHEN** 支出清單的排序是 Oldest First 時按「Previous period」
- **THEN** 排序仍是 Oldest First

#### Scenario: 共同帳本

- **WHEN** Brisbane 是共同帳本（sync），把 Brisbane 的畫面的排序換成 Oldest First
- **THEN** 待上傳的事件沒有變多

#### Scenario: 匯入

- **WHEN** 在一支手機上把支出清單的排序換成 Oldest First 之後匯出，再把這個匯出檔匯入排序是 Highest Amount 的另一支手機
- **THEN** 匯入完成時那支手機的支出清單的排序是 Oldest First

#### Scenario: 匯出檔裡沒有排序

- **WHEN** 把支出清單的排序換成 Highest Amount 之後，匯入一個 app 在清單有排序之前所匯出的匯出檔
- **THEN** 匯入完成時支出清單的排序是 Newest First

### Requirement: LEDGER-125.2 搜尋列出符合文字、通過篩選的支出，不管期間

The mobile app SHALL 在支出清單和群組的畫面的標題列提供搜尋（SHELL-73.2），搜尋欄位的提示文字是「Search」，找不到群組或畫面讀不出本機資料（SHELL-60.1）時沒有。WHILE 搜尋欄位裡的文字去掉頭尾的空白之後不是空的，這個畫面就在搜尋中，the mobile app SHALL 不管期間（LEDGER-107.2），列出這個畫面可列的支出裡每一筆符合這段文字、也通過這個畫面的篩選（LEDGER-129.1）的卡片，照這個畫面的排序排列（LEDGER-121.1），使用者每改一次文字或篩選就照新的列出；有篩選時膠囊列照常顯示（LEDGER-133.2），讓使用者看得出搜尋受它限制。一筆支出的標題、備註、分類的名稱或所屬群組的名稱裡，有一項包含這段文字，它就符合：分類的名稱是卡片上的那個名稱，不含「(Archived)」；個人支出沒有群組的名稱。比對時不分大小寫：兩邊都先轉成小寫再比，轉小寫不依裝置的語言設定（JavaScript 的 `toLowerCase()`），英文以外的字母也轉，例如 `É` 轉成 `é`；這段文字要整段連續出現，轉成小寫之後每個字元要一模一樣，帶重音的字母和不帶的不同；不比對金額、日期、付款人，也不比對卡片上的「Archived」。搜尋不因為新增或還原支出而結束：搜尋中在 New Expense 存下的支出，以及按「Undo」或「Restore」從垃圾桶還原的支出（LEDGER-75.5、LEDGER-79.6、LEDGER-243.1），符合這段文字時，表單關閉或還原存好之後就有它的卡片，篩選擋住它時先照 LEDGER-142.1 拿掉篩選；不符合時沒有，搜尋結束之後才有；這個畫面的期間在搜尋中照 LEDGER-117.2 換。app 從背景回到前景時搜尋也不結束，期間照 LEDGER-146.2 換。搜尋結束（SHELL-73.2）或文字清空之後，畫面照它的期間顯示（LEDGER-107.2）。兩個畫面各有自己的搜尋；打開卡片的明細再返回，搜尋還在；搜尋的文字不存下來，重新啟動 app 或重新打開群組的畫面之後沒有搜尋。

#### Scenario: 標題

- **WHEN** 今天是 `2026-10-30`，有今天的「Coffee run」和「Lunch」，在支出清單搜尋「coffee」
- **THEN** 只有 Coffee run 的卡片

#### Scenario: 備註

- **WHEN** Lunch 的備註是「Window seat」，搜尋「window」
- **THEN** 只有 Lunch 的卡片

#### Scenario: 分類的名稱

- **WHEN** Coffee run 的分類是 Food & Dining，Lunch 的分類是 Shopping，搜尋「shop」
- **THEN** 只有 Lunch 的卡片

#### Scenario: 封存的分類

- **WHEN** 封存 Shopping 之後搜尋「shopping」，再搜尋「archived」
- **THEN** 搜尋「shopping」時有 Lunch 的卡片；搜尋「archived」時沒有卡片

#### Scenario: 群組的名稱

- **WHEN** 名字是「Taylor」，有個人支出「Coffee run」，以及 Brisbane 的「Dinner」和「Taxi」，Taylor 都有分攤，在支出清單搜尋「bris」
- **THEN** 由上而下是 Taxi 和 Dinner 的卡片，沒有 Coffee run

#### Scenario: 群組的畫面

- **WHEN** 在 Brisbane 的畫面搜尋「taxi」，再把文字改成「brisbane」
- **THEN** 搜尋「taxi」時只有 Taxi 的卡片；改成「brisbane」時 Dinner 和 Taxi 的卡片都在

#### Scenario: 不分大小寫

- **WHEN** 有「Coffee run」和「CAFÉ latte」，搜尋「COFFEE」，再搜尋「café」
- **THEN** 分別只有 Coffee run 和 CAFÉ latte 的卡片

#### Scenario: 重音

- **WHEN** 有「CAFÉ latte」，搜尋「cafe」
- **THEN** 沒有卡片

#### Scenario: 整段連續

- **WHEN** 有「Coffee run」，搜尋「coffee run」，再搜尋「run coffee」
- **THEN** 搜尋「coffee run」時有它的卡片；搜尋「run coffee」時沒有卡片

#### Scenario: 頭尾的空白

- **WHEN** 搜尋「  coffee 」；或搜尋欄位裡只有三個空白
- **THEN** 搜尋「  coffee 」時只有 Coffee run 的卡片；只有空白時不算在搜尋中，畫面和沒有搜尋時一樣

#### Scenario: 不比對金額

- **WHEN** 有 8.75 USD 的「Coffee run」和 12.00 USD 的「Table 875」，搜尋「8.75」，再搜尋「875」
- **THEN** 搜尋「8.75」時沒有卡片；搜尋「875」時只有 Table 875 的卡片

#### Scenario: 不管期間

- **WHEN** 今天是 `2026-10-30`，有 `2026-10-01` 的「Coffee run」和 `2025-10-15` 的「Coffee beans」，期間是 October 2026 時搜尋「coffee」
- **THEN** 卡片由上而下是 Coffee run、Coffee beans

#### Scenario: 照排序

- **WHEN** 支出清單的排序是 Oldest First 時搜尋「coffee」
- **THEN** 卡片由上而下是 Coffee beans、Coffee run

#### Scenario: 和你無關的群組支出

- **WHEN** Brisbane 有 Casey 付款、只有 Blake 分攤的「Taxi」，在支出清單搜尋「taxi」，再到 Brisbane 的畫面搜尋「taxi」
- **THEN** 支出清單沒有卡片；Brisbane 的畫面有 Taxi 的卡片

#### Scenario: 垃圾桶裡的支出

- **WHEN** 把「Coffee run」移到垃圾桶之後搜尋「coffee」
- **THEN** 沒有 Coffee run 的卡片

#### Scenario: 結束搜尋

- **WHEN** 今天是 `2026-10-30`，期間是 October 2026 時搜尋「coffee」，再結束搜尋；或把搜尋欄位的文字清空
- **THEN** 都只剩 October 2026 的卡片

#### Scenario: 搜尋中新增支出

- **WHEN** 今天是 `2026-10-30`，有今天的「Coffee run」，搜尋「coffee」時依序新增日期是 `2025-12-20` 的「Coffee beans」和 `2026-09-12` 的「Lunch」
- **THEN** 新增 Coffee beans 之後卡片由上而下是 Coffee run、Coffee beans，筆數是「2 items」；新增 Lunch 之後卡片和筆數都不變；結束搜尋之後期間列是「September 2026」，只有 Lunch 的卡片

#### Scenario: 搜尋中按 Undo

- **WHEN** 今天是 `2026-10-30`，期間是 October 2026，有今天的「Coffee run」和 `2025-12-20` 的「Coffee beans」，搜尋「coffee」時把 Coffee beans 移到垃圾桶，再按 Undo 提示的「Undo」
- **THEN** 移到垃圾桶之後只有 Coffee run 的卡片，筆數是「1 item」；按 Undo 之後搜尋還在，卡片由上而下是 Coffee run、Coffee beans，筆數是「2 items」；結束搜尋之後期間列是「December 2025」，只有 Coffee beans 的卡片

#### Scenario: 打開明細再返回

- **WHEN** 搜尋「coffee」，點 Coffee beans 的卡片，再從明細返回
- **THEN** 支出清單仍只有符合「coffee」的卡片

#### Scenario: 各自的搜尋

- **WHEN** 在支出清單搜尋「coffee」，再到 Brisbane 的畫面
- **THEN** Brisbane 的畫面不在搜尋中

#### Scenario: 找不到的群組

- **WHEN** 以 `/groups/00000000-0000-4000-8000-000000000000` 開啟 app
- **THEN** 標題列沒有搜尋

#### Scenario: 套用篩選

- **WHEN** 今天是 `2026-10-30`，有今天的 Food & Dining 的「Coffee run」、`2025-10-15` 的 Food & Dining 的「Coffee beans」和今天的 Shopping 的「Coffee mug」，篩選是 Category 的 Food & Dining 時搜尋「coffee」
- **THEN** 卡片由上而下是 Coffee run、Coffee beans，沒有 Coffee mug；膠囊列在卡片上方，Category 的膠囊是「Food & Dining」

#### Scenario: 搜尋中改篩選

- **WHEN** 接著在 Filters 的 Category 再按一次「Food & Dining」，把它取消
- **THEN** 三筆的卡片都在，沒有膠囊列，搜尋的文字不變

#### Scenario: 群組的畫面套用篩選

- **WHEN** Brisbane 有 Taylor 付的「Dinner」和 Casey 付的「Dinner for two」，篩選是 Paid by 的 Casey 時在 Brisbane 的畫面搜尋「dinner」
- **THEN** 只有 Dinner for two 的卡片

### Requirement: LEDGER-126.2 搜尋中期間和總額讓位，那一行顯示筆數

WHILE 支出清單或群組的畫面在搜尋中（LEDGER-125.2），the mobile app SHALL 不顯示期間列（LEDGER-108.2）、自訂範圍的 From 和 To（LEDGER-112.2）、清單上方的總額（LEDGER-35.6、GROUPS-68.9）、你的淨額（GROUPS-69.6）和期間裡沒有支出的提示（LEDGER-116.3），並在第一個日期那一行（LEDGER-122.5）排序鈕的左邊顯示列出的支出的筆數「<筆數> items」，只有一筆時是「1 item」；筆數和全部期間的張數一樣用手機地區的數字格式顯示（LEDGER-35.6），1,000 筆在美國是「1,000 items」，在德國是「1.000 items」，算的是符合搜尋、也通過篩選的每一筆（LEDGER-125.2），結果很多、清單只畫出螢幕上和附近的卡片時（LEDGER-118.2）也一樣。膠囊列不讓位：有篩選時它照常顯示在那一行的上面（LEDGER-133.2）。群組的畫面上的大標題、封存群組的提示和「Restore Group」照常顯示。搜尋結束之後，這些都照這個畫面的期間顯示（LEDGER-107.2），那一行不再有搜尋的筆數；這個畫面有篩選時，它顯示的是 LEDGER-137.1 的筆數。

#### Scenario: 支出清單

- **WHEN** 今天是 `2026-10-30`，有今天的「Coffee run」和「Lunch」，以及 `2025-10-15` 的「Coffee beans」，在支出清單搜尋「coffee」
- **THEN** 沒有期間列和總額；第一張卡片的日期那一行，日期右邊由左而右是「2 items」和排序鈕

#### Scenario: 一筆

- **WHEN** 把文字改成「lunch」
- **THEN** 那一行是「1 item」和排序鈕

#### Scenario: 結束之後

- **WHEN** 結束搜尋
- **THEN** 期間列是「October 2026」，總額是今天兩筆的總和，第一個日期那一行只有日期和排序鈕

#### Scenario: 自訂範圍

- **WHEN** 期間是自訂範圍時搜尋「coffee」
- **THEN** 沒有期間列，也沒有 From 和 To

#### Scenario: 群組的畫面

- **WHEN** 名字是「Taylor」，Brisbane 有 Taylor 付款、三人分攤的 60.00 USD 的「Dinner」，以及 Casey 付款、只有 Blake 分攤的 25.00 USD 的「Taxi」，在 Brisbane 的畫面搜尋「dinner」
- **THEN** 沒有期間列「Group Total」、總額「$85.00」和「You're owed: $40.00」；那一行是「1 item」和排序鈕，下面是 Dinner 的卡片；結束搜尋之後這三樣都回來

#### Scenario: 封存的群組

- **WHEN** 從 Archived Groups 打開封存的 Brisbane 的畫面，搜尋「dinner」
- **THEN** 唯讀的提示和「Restore Group」還在，它們下面是「1 item」和排序鈕，再下面是 Dinner 的卡片

#### Scenario: 結果很多

- **WHEN** 今天是 `2026-11-18`，有依序新增的 300 筆個人支出「Expense 1」到「Expense 300」，Expense 300 的日期是今天，每一筆都比後一筆早一天，在支出清單搜尋「expense」
- **THEN** 那一行是「300 items」；畫出的卡片不到 300 張，從最上面起依序往下，中間沒有跳過

#### Scenario: 一千筆以上

- **WHEN** 有 1,000 筆支出的標題都包含「expense」，搜尋「expense」
- **THEN** 手機第一個偏好的語言和地區是英文（美國）時，那一行是「1,000 items」；手機設定的地區是德國時是「1.000 items」

#### Scenario: 有篩選

- **WHEN** 今天是 `2026-10-30`，有今天的 Food & Dining 的「Coffee run」、`2025-10-15` 的 Food & Dining 的「Coffee beans」和今天的 Shopping 的「Coffee mug」，篩選是 Category 的 Food & Dining 時搜尋「coffee」
- **THEN** 由上而下是膠囊列、第一個日期那一行（右邊是「2 items」和排序鈕）、卡片；沒有期間列和總額

#### Scenario: 有篩選時結束搜尋

- **WHEN** 今天是 `2026-10-30`，有今天的 Food & Dining 的「Coffee run」、「Coffee beans」和「Lunch」，以及 Shopping 的「Shoes」，Category 選了 Food & Dining，搜尋「coffee」，再結束搜尋
- **THEN** 搜尋中那一行是「2 items」；結束之後是「3 items」，卡片由上而下是 Lunch、Coffee beans、Coffee run

### Requirement: LEDGER-127.2 搜尋沒有結果時說明

WHILE 支出清單或群組的畫面在搜尋中、這個畫面有可列的支出而沒有一筆列得出來（LEDGER-125.2），the mobile app SHALL 在卡片的位置顯示標題「No Results for “<搜尋的文字>”」，<搜尋的文字> 是搜尋欄位裡的文字去掉頭尾的空白，大小寫照使用者打的。沒有篩選時，標題下面是「Check the spelling or try a new search.」；有篩選時，標題下面是「Filters are on too. Check the spelling, or clear the filters to search every expense.」，再下面是名稱是「Clear Filters」的按鈕，按一下就拿掉這個畫面的篩選（LEDGER-139.1），搜尋不變。這時沒有卡片，也沒有第一個日期那一行（LEDGER-122.5）；有篩選時膠囊列仍在。這個畫面沒有任何可列的支出時，搜尋中顯示的仍是「No expenses to display. Add a personal expense or get involved in a group expense.」（LEDGER-32.2）或「No expenses in this group yet.」（GROUPS-20.2），不是這個提示。

#### Scenario: 沒有結果

- **WHEN** 有「Coffee run」，在支出清單搜尋「Pizza 」
- **THEN** 標題是「No Results for “Pizza”」，下面是「Check the spelling or try a new search.」；沒有卡片、排序鈕和筆數，也沒有期間列和總額

#### Scenario: 改了文字就有結果

- **WHEN** 接著把文字改成「coffee」
- **THEN** 提示消失，有 Coffee run 的卡片

#### Scenario: 群組的畫面

- **WHEN** Brisbane 有「Dinner」，在 Brisbane 的畫面搜尋「pizza」
- **THEN** 標題是「No Results for “pizza”」，沒有卡片，也沒有「No expenses in this group yet.」

#### Scenario: 沒有任何支出

- **WHEN** 第一次啟動 app，在支出清單搜尋「pizza」；或在還沒有支出的 Brisbane 的畫面搜尋「pizza」
- **THEN** 支出清單顯示「No expenses to display. Add a personal expense or get involved in a group expense.」，Brisbane 的畫面顯示「No expenses in this group yet.」，都沒有「No Results for」

#### Scenario: 有篩選

- **WHEN** 有 Food & Dining 的「Coffee run」和 Shopping 的「Shoes」，篩選是 Category 的 Shopping 時搜尋「coffee」
- **THEN** 膠囊列下面是標題「No Results for “coffee”」、「Filters are on too. Check the spelling, or clear the filters to search every expense.」和按鈕「Clear Filters」，沒有「Check the spelling or try a new search.」

#### Scenario: 按 Clear Filters

- **WHEN** 接著按「Clear Filters」
- **THEN** 膠囊列和提示都消失，有 Coffee run 的卡片，那一行是「1 item」；搜尋的文字仍是「coffee」

#### Scenario: 有篩選但問題在文字

- **WHEN** 篩選是 Category 的 Shopping 時搜尋「pizza」，按「Clear Filters」
- **THEN** 按之前標題下面是有「Filters are on too.」的那一句；按了之後仍是「No Results for “pizza”」，下面是「Check the spelling or try a new search.」，沒有「Clear Filters」

### Requirement: LEDGER-128.1 (e2e) 在標題列的搜尋欄位打字就搜尋

WHERE iOS 26 以上，WHEN 使用者按支出清單或群組的畫面標題列上名稱是「Search」的搜尋鈕，the mobile app SHALL 在標題列展開系統的搜尋欄位並帶出鍵盤，提示文字是「Search」；使用者每打一個字，清單就照 LEDGER-125.2 到 LEDGER-127.2 改變；按搜尋欄位旁名稱是「Close」的關閉鈕就結束搜尋，鍵盤收起，清單照這個畫面的期間顯示（LEDGER-107.2）。

#### Scenario: 打字

- **WHEN** iOS 上有今天的「Lunch」和「Coffee」，以及上個月 15 日的「Lunch box」，在支出清單按「Search」，輸入「lunch」
- **THEN** 清單是「2 items」、排序鈕、Lunch 和 Lunch box 的卡片，沒有 Coffee 的卡片，也沒有期間列和總額

#### Scenario: 沒有結果

- **WHEN** 接著再輸入「x」
- **THEN** 顯示「No Results for “lunchx”」和「Check the spelling or try a new search.」，沒有卡片和排序鈕

#### Scenario: 關閉

- **WHEN** 按「Close」
- **THEN** 期間列回來，是這個月；有 Lunch 和 Coffee 的卡片，沒有 Lunch box 的卡片

#### Scenario: 群組的畫面

- **WHEN** iOS 上在有「Dinner」和「Taxi」的 Brisbane 的畫面按「Search」，輸入「taxi」
- **THEN** 清單是「1 item」和 Taxi 的卡片，沒有 Dinner 的卡片、「Group Total」的總額和你的淨額

### Requirement: LEDGER-148.1 (e2e) 搜尋的文字換了或搜尋結束時，清單從最上面顯示

WHEN 支出清單或群組的畫面在搜尋中（LEDGER-125.2）而搜尋的文字換了，包括開始搜尋時打的第一個字，the mobile app SHALL 從最上面顯示搜尋的結果，不管之前清單捲到哪裡：看得到第一個日期那一行的筆數（LEDGER-126.2）和第一張卡片。WHEN 搜尋結束或文字清空，the mobile app SHALL 從最上面顯示這個畫面的期間，和剛打開這個畫面時一樣，不管搜尋的結果捲到哪裡，也不管期間在搜尋中換了沒有（LEDGER-117.2、LEDGER-146.2）：看得到期間列、清單上方的總額和最上面的卡片。

#### Scenario: 捲下去之後搜尋

- **WHEN** iOS 上這個月、上個月和再前一個月各有 12 筆標題裡有「Month」的個人支出，沒有別的支出符合「month」；在支出清單往下捲到看不到期間列，按「Search」，輸入「month」
- **THEN** 搜尋的結果從最上面顯示，看得到「36 items」

#### Scenario: 捲過搜尋的結果之後結束搜尋

- **WHEN** 接著把搜尋的結果往下捲到看不到「36 items」，按「Close」
- **THEN** 清單在最上面，看得到期間列「<這個月>」和清單上方的總額

#### Scenario: 群組的畫面

- **WHEN** iOS 上 Brisbane 的 24 筆支出標題裡都有「card」，這個月和上個月各 12 筆；打開 Brisbane 的畫面，往下捲到看不到期間列，按「Search」，輸入「card」，把搜尋的結果往下捲，再按「Close」
- **THEN** 輸入之後看得到「24 items」；按「Close」之後看得到期間列「Group Total」和總額

### Requirement: LEDGER-129.1 篩選的條件

The mobile app SHALL 讓支出清單和每個群組的畫面各有自己的篩選，卡片只有通過篩選的支出（LEDGER-31.5、LEDGER-64.5、GROUPS-61.7）：一筆支出要符合每一個開著的條件才通過，同一個條件選了幾項時符合其中一項就算。條件是下面這些。Category：選了一個以上的分類名稱時開著，支出的分類現在的名稱和其中一個一模一樣就符合；分類封存了也照它的名稱比，不含「(Archived)」；支出清單上，不同帳本裡名稱一模一樣的分類是同一項。Ledger，只在支出清單：選了一個以上的帳本時開著，帳本是個人空間或一個群組，支出屬於其中一個就符合。Paid by，只在群組的畫面：選了一位以上的付款人時開著，支出的付款裡有其中一位就符合。Paid by Me，只在支出清單：是一個開關，開著時付款裡有你的 participant 的支出才符合，也就是個人支出和你付款的群組支出。Amount：Min 或 Max 有數字時開著（LEDGER-131.1），卡片金額的數字（LEDGER-121.1）不小於 Min 也不大於 Max 的支出才符合，只有一邊有數字時只限那一邊；只比數字，不看幣別，不換算；Min 或 Max 的小數位數比一筆支出的幣別多時照樣比數值，所以 Min「8.5」留下 9 JPY、擋住 8 JPY，Max「8.5」留下 8 JPY、擋住 9 JPY；Min 大於 Max 時沒有支出符合。Currency：選了一個幣別時開著，支出的幣別是它才符合。Category、Ledger 和 Paid by 可以選好幾項，Currency 只能選一個。篩選和期間一起算：不在搜尋中時，卡片是日期在期間裡又通過篩選的支出；搜尋中見 LEDGER-125.2。排序不是篩選（LEDGER-122.5）。

#### Scenario: 一個分類

- **WHEN** 依序新增日期都是今天的 Food & Dining 的「Coffee run」、Shopping 的「Shoes」和 Travel 的「Train」，在支出清單的 Filters 的 Category 選「Shopping」
- **THEN** 卡片只有 Shoes

#### Scenario: 兩個分類

- **WHEN** 接著在 Category 再選「Travel」
- **THEN** 卡片由上而下是 Train、Shoes，沒有 Coffee run

#### Scenario: 不同帳本裡同名的分類

- **WHEN** 名字是「Taylor」，依序新增個人的 Food & Dining 的「Coffee run」、Brisbane 的 Food & Dining 的「Dinner」和 Brisbane 的 Transportation 的「Taxi」，Taylor 都有分攤，在支出清單的 Category 選「Food & Dining」
- **THEN** Category 的清單裡 Food & Dining 只有一項；卡片由上而下是 Dinner、Coffee run

#### Scenario: 封存的分類

- **WHEN** 有 Shopping 的「Shoes」和 Food & Dining 的「Coffee run」，封存 Shopping 之後在 Category 選「Shopping」
- **THEN** 卡片只有 Shoes，卡片上的分類是「Shopping (Archived)」

#### Scenario: 帳本

- **WHEN** 名字是「Taylor」，依序新增個人支出「Coffee run」、Brisbane 的「Dinner」和 Tokyo 的「Sushi」，Taylor 都有分攤，在支出清單的 Ledger 選「Personal」，再選「Tokyo」
- **THEN** 只選 Personal 時卡片只有 Coffee run；兩個都選時由上而下是 Sushi、Coffee run

#### Scenario: 付款人

- **WHEN** 名字是「Taylor」，Brisbane 依序有 Taylor 付的「Dinner」、Casey 付的「Taxi」和 Blake 付的「Hotel」，在 Brisbane 的畫面的 Paid by 選「Casey」，再選「You」
- **THEN** 只選 Casey 時卡片只有 Taxi；兩位都選時由上而下是 Taxi、Dinner

#### Scenario: Paid by Me

- **WHEN** 名字是「Taylor」，依序新增個人支出「Coffee run」、Brisbane 的 Taylor 付的「Dinner」和 Casey 付、Taylor 有分攤的「Taxi」，在支出清單打開 Paid by Me
- **THEN** 卡片由上而下是 Dinner、Coffee run

#### Scenario: 和別人一起付的也算

- **WHEN** 名字是「Taylor」，Brisbane 依序新增 Casey 和 Taylor 一起付的「Hotel」和 Blake 付、Taylor 有分攤的「Taxi」，在支出清單打開 Paid by Me
- **THEN** 卡片只有 Hotel；在 Brisbane 的畫面的 Filters 的 Paid by 選「Casey」時卡片也只有 Hotel，選「You」時也只有 Hotel，選「Blake」時只有 Taxi

#### Scenario: 金額含頭尾

- **WHEN** 依序新增日期都是今天的 8.75 USD 的「A」、10.00 USD 的「B」、50.00 USD 的「C」和 50.01 USD 的「D」，Min 是「10」、Max 是「50」
- **THEN** 卡片由上而下是 C、B

#### Scenario: 只有一邊

- **WHEN** 接著把 Max 清空；或把 Min 清空、Max 改成「10」
- **THEN** 只有 Min「10」時卡片由上而下是 D、C、B；只有 Max「10」時是 B、A

#### Scenario: 不看幣別

- **WHEN** 有 500 JPY（「¥500」）的「Ramen」、875 USD（「$8.75」）的「Coffee run」和 30 AUD（「A$0.30」）的「Gum」，Min 是「100」
- **THEN** 卡片只有 Ramen

#### Scenario: 小數位數比幣別多

- **WHEN** 有 8 JPY 的「A」和 9 JPY 的「B」，Min 是「8.5」；再把 Min 清空、Max 改成「8.5」
- **THEN** Min 是「8.5」時卡片只有 B；Max 是「8.5」時卡片只有 A

#### Scenario: 支出清單照你的份額

- **WHEN** 名字是「Taylor」，Brisbane 有 60.00 USD 的「Dinner」，Casey 付款，Taylor、Casey 和 Blake 分攤，支出清單的 Min 是「50」；或 Brisbane 的畫面的 Min 是「50」
- **THEN** 支出清單沒有 Dinner 的卡片，它的卡片金額是「$20.00」；Brisbane 的畫面有，卡片金額是「$60.00」

#### Scenario: Min 大於 Max

- **WHEN** 有 8.75 USD 和 50.00 USD 的支出，Min 是「50」、Max 是「10」
- **THEN** 沒有卡片

#### Scenario: 幣別

- **WHEN** 有 500 JPY 的「Ramen」和 875 USD 的「Coffee run」，在 Currency 選「JPY」
- **THEN** 卡片只有 Ramen

#### Scenario: 幾個條件

- **WHEN** 有 Food & Dining 的 8.75 USD 的「Coffee run」、Food & Dining 的 60.00 USD 的「Dinner」和 Shopping 的 5.00 USD 的「Socks」，Category 選「Food & Dining」，Max 是「10」
- **THEN** 卡片只有 Coffee run

#### Scenario: 和期間一起

- **WHEN** 今天是 `2026-10-30`，有 `2026-10-01` 的 Shopping 的「Shoes」、`2026-09-30` 的 Shopping 的「Hat」和 `2026-10-02` 的 Food & Dining 的「Lunch」，期間是 October 2026，Category 選「Shopping」
- **THEN** 卡片只有 Shoes；把期間換成 September 2026 時只有 Hat，Category 仍是 Shopping

#### Scenario: 兩個畫面各有自己的篩選

- **WHEN** 在支出清單的 Category 選「Shopping」，再打開 Brisbane 的畫面
- **THEN** Brisbane 的畫面沒有篩選；回到 Expenses 分頁，支出清單的 Category 仍是 Shopping

### Requirement: LEDGER-130.1 條件的選項

The mobile app SHALL 讓 Category、Ledger、Paid by 和 Currency 的清單列出這個畫面可列的支出用到的選項，不管期間、搜尋和其他條件，另外只多列這個畫面的篩選裡選著的那幾項：Category 是這些支出的分類現在的名稱，一個名稱只列一次，依名稱由 A 到 Z 排列，不分大小寫；Ledger 是這些支出所屬的帳本，個人空間的名稱是「Personal」、排第一，後面是群組現在的名稱，依名稱由 A 到 Z 排列，封存的群組也列出；Paid by 是這些支出的付款人，你是「You」、排第一，後面是其他人現在的名稱，前成員是他存著的名稱，依名稱由 A 到 Z 排列；Currency 是這些支出的幣別代碼，依代碼排列，最前面另有一項「All」，選它就是不限幣別。名稱裡有 A 到 Z 以外的字時，照 app 顯示用的語言和地區（英文加上手機的地區，LEDGER-40.2）的排序規則排，不分大小寫，帶重音的字母排在它不帶重音的字母附近，例如「Éclair」排在「Eggs」前面、「Dinner」後面。這個畫面的篩選裡選著、卻沒有可列的支出用到的一項（LEDGER-141.2），the mobile app SHALL 照同樣的順序列在它的清單裡，標示為已選取，讓使用者取消它：Category 是選著的那個名稱，Ledger 和 Paid by 是那個群組和那個人現在的名稱，Currency 是那個代碼；使用者取消它之後，這個清單下次打開時沒有它。WHILE 這個畫面可列的支出用到的幣別不到兩種，而且 Currency 沒有選著幣別，the mobile app SHALL 沒有 Currency 這個條件：Filters 裡沒有它那一列，膠囊列沒有它的膠囊；Currency 選著一個幣別時這個條件都在，選「All」之後才照用到的幣別有幾種來定。

#### Scenario: 分類

- **WHEN** 有 Shopping 的「Shoes」、Food & Dining 的「Coffee run」和 Travel 的「Train」，打開支出清單的 Category 的清單
- **THEN** 依序是「Food & Dining」、「Shopping」和「Travel」；沒有支出在用的 Health 不在裡面

#### Scenario: 不管期間

- **WHEN** 今天是 `2026-10-30`，Travel 的支出只有 `2026-09-12` 的「Train」，期間是 October 2026
- **THEN** Category 的清單裡有「Travel」

#### Scenario: 同名只列一次

- **WHEN** 個人的「Coffee run」和 Brisbane 的「Dinner」的分類都叫 Food & Dining
- **THEN** 支出清單的 Category 的清單裡「Food & Dining」只有一項

#### Scenario: 帶重音的字母

- **WHEN** 支出用到的分類是「Eggs」、「Éclair」和「Dinner」
- **THEN** Category 的清單由上而下是 Dinner、Éclair、Eggs

#### Scenario: 帳本

- **WHEN** 名字是「Taylor」，有個人支出「Coffee run」，Tokyo 的「Sushi」和 Brisbane 的「Dinner」，Taylor 都有分攤，另外 Osaka 只有 Casey 付款、Blake 分攤的「Bus」
- **THEN** Ledger 的清單依序是「Personal」、「Brisbane」和「Tokyo」，沒有 Osaka

#### Scenario: 沒有個人支出

- **WHEN** 只有 Brisbane 的「Dinner」，Taylor 有分攤
- **THEN** Ledger 的清單只有「Brisbane」

#### Scenario: 封存的群組

- **WHEN** 封存 Tokyo
- **THEN** Ledger 的清單裡仍有「Tokyo」

#### Scenario: 付款人

- **WHEN** 名字是「Taylor」，Brisbane 有 Casey 付的「Taxi」和 Taylor 付的「Dinner」，Blake 沒有付過
- **THEN** Brisbane 的畫面的 Paid by 的清單依序是「You」和「Casey」

#### Scenario: 一起付的每一位都列出

- **WHEN** 名字是「Taylor」，Brisbane 只有一筆 Dinner，付款依序是 Casey 和 Taylor，Blake 沒有付過
- **THEN** Brisbane 的畫面的 Paid by 的清單依序是「You」和「Casey」

#### Scenario: 前成員

- **WHEN** 把付了 Taxi 的 Casey 移出 Brisbane
- **THEN** Paid by 的清單裡仍有「Casey」

#### Scenario: 幣別

- **WHEN** 有 USD、JPY 和 AUD 的支出各一筆，打開 Currency 的清單
- **THEN** 依序是「All」、「AUD」、「JPY」和「USD」，只有 All 標示為已選取

#### Scenario: 只有一種幣別

- **WHEN** 每一筆支出都是 USD，打開 Paid by Me
- **THEN** Filters 裡沒有 Currency 那一列，膠囊列沒有 Currency 的膠囊

#### Scenario: 垃圾桶裡的不算

- **WHEN** 有 USD 的「Coffee run」和 JPY 的「Ramen」，把 Ramen 移到垃圾桶
- **THEN** Filters 裡沒有 Currency 那一列

#### Scenario: 選著而沒有支出用到

- **WHEN** Shopping 的支出只有「Shoes」，另有 Food & Dining 的「Coffee run」，Category 選了 Shopping，把 Shoes 移到垃圾桶，打開 Filters 的 Category 的清單
- **THEN** 清單是 Food & Dining、Shopping，只有 Shopping 標示為已選取

#### Scenario: 取消之後

- **WHEN** 接著按「Shopping」取消它，關閉清單再打開
- **THEN** 清單只有 Food & Dining

#### Scenario: 只剩一種幣別但選著

- **WHEN** 有 JPY 的「Ramen」和 USD 的「Coffee run」，Currency 選了 USD，把 Coffee run 移到垃圾桶
- **THEN** Filters 裡仍有「Currency, USD」那一列，膠囊列最後一顆仍是「USD」，它的清單是 All、JPY、USD，只有 USD 標示為已選取；選「All」之後 Filters 沒有 Currency 那一列，沒有膠囊列

### Requirement: LEDGER-131.1 在 Filters 設定條件

The mobile app SHALL 在 Filters（LEDGER-109.2）的 Date 和自訂範圍的 From、To 下面，依序放每個條件的一列：名稱是「Category, <值>」的一列；支出清單是「Ledger, <值>」，群組的畫面是「Paid by, <值>」；支出清單再有名稱是「Paid by Me」的開關；標籤是「Amount」的一列，裡面由左而右是名稱「Lowest amount」、提示文字「Min」的數字欄位、「–」和名稱「Highest amount」、提示文字「Max」的數字欄位，鍵盤是有小數點的數字鍵盤；有 Currency 這個條件時（LEDGER-130.1）再有名稱是「Currency, <值>」的一列。沒有選擇時 <值> 依序是「Any」、「All」、「Anyone」和「All」；選了一項時是那一項的名稱；選了幾項時是「<項數> Categories」、「<項數> Ledgers」或「<項數> Payers」。按 Category、Ledger、Paid by 或 Currency 那一列就打開標題和它的標籤相同的清單，列出這個條件的選項（LEDGER-130.1），選了的標示為已選取：Category、Ledger 和 Paid by 的清單按一項就選它或取消它，清單不關閉；Currency 的清單按一項就選它並關閉清單。這些清單和支出表單的清單一樣，iOS 上是從那一列彈出的系統選單，Android 上是 sheet，可以選好幾項的標題列有「Done」，Currency 的有「Cancel」（LEDGER-100.3、LEDGER-101.3）。每改一次條件，包括金額欄位每改一次文字，這個畫面就立即照新的篩選顯示，Filters 仍開著。金額欄位的文字去掉頭尾空白、照 LEDGER-19.1 換過之後，只由數字和最多一個「.」組成而且至少有一個數字時，就是這一邊的數字；其他時候這一邊沒有數字。記住的篩選和存起來的篩選（LEDGER-140.1、LEDGER-143.3）存的是這樣換過的文字，沒有數字的一邊是空的：Filters 每次打開時，金額欄位裡是存著的文字。

#### Scenario: 支出清單的 Filters

- **WHEN** 今天是 `2026-10-30`，有個人支出和 Brisbane 的支出，都是 USD，在支出清單按「Filters」
- **THEN** Filters 由上而下是「Date, This Month」、「Category, Any」、「Ledger, All」、關著的開關「Paid by Me」、Amount 的兩個空的欄位「Lowest amount」和「Highest amount」、「Save Current Filter…」和「Clear Filters」；沒有 Currency，也沒有 Paid by

#### Scenario: 群組的畫面的 Filters

- **WHEN** 在有支出的 Brisbane 的畫面按「Filters」
- **THEN** Filters 由上而下是「Date, All Time」、「Category, Any」、「Paid by, Anyone」和 Amount 的兩個欄位；沒有 Ledger 和 Paid by Me

#### Scenario: 選一個分類

- **WHEN** 有 Food & Dining 的「Coffee run」、Shopping 的「Shoes」和 Travel 的「Train」，在 Filters 按「Category, Any」，按「Shopping」
- **THEN** 清單仍開著，Shopping 標示為已選取；那一列是「Category, Shopping」，Filters 後面的支出清單只有 Shoes 的卡片

#### Scenario: 選兩個再取消一個

- **WHEN** 接著按「Travel」，再按「Shopping」
- **THEN** 按了 Travel 之後那一列是「Category, 2 Categories」；再按 Shopping 之後是「Category, Travel」，Shopping 不再標示為已選取

#### Scenario: 帳本和付款人

- **WHEN** 在支出清單的 Ledger 選「Personal」和「Brisbane」；或在 Brisbane 的畫面的 Paid by 選「Casey」，再選「You」
- **THEN** 分別是「Ledger, 2 Ledgers」；「Paid by, Casey」和「Paid by, 2 Payers」

#### Scenario: Paid by Me

- **WHEN** 在支出清單的 Filters 打開「Paid by Me」
- **THEN** 開關開著，Filters 後面的支出清單只有你付的支出

#### Scenario: 金額每改一次

- **WHEN** 有 8.75 USD 的「Coffee run」和 60.00 USD 的「Dinner」，在 Lowest amount 依序輸入「1」和「10」
- **THEN** 文字是「1」時兩筆的卡片都在；是「10」時只有 Dinner，Filters 仍開著

#### Scenario: 全形數字和逗號

- **WHEN** 有 12.00 USD 的「A」和 13.00 USD 的「B」，Lowest amount 是「１２，５」
- **THEN** 卡片只有 B

#### Scenario: 不是數字

- **WHEN** Lowest amount 是「1.2.3」、「.」或「abc」
- **THEN** 這一邊沒有數字；Highest amount 也沒有數字時，沒有篩選

#### Scenario: 再打開 Filters

- **WHEN** 在 Lowest amount 輸入「１２，５」，在 Highest amount 輸入「abc」，按「Done」，再打開 Filters
- **THEN** Lowest amount 是「12.5」，Highest amount 是空的

#### Scenario: 幣別

- **WHEN** 有 JPY 和 USD 的支出，按「Currency, All」，按「JPY」，再按「Currency, JPY」，按「All」
- **THEN** 按了 JPY 之後清單關閉，那一列是「Currency, JPY」；按了 All 之後是「Currency, All」

#### Scenario: Android 上的清單

- **WHEN** Android 上在 Filters 按「Category, Any」，選「Shopping」，再按「Done」；或按「Currency, All」之後按「Cancel」
- **THEN** Category 的清單是標題「Category」的 sheet，標題列有「Done」，選了之後 sheet 還開著，按 Done 回到 Filters，是「Category, Shopping」；Currency 的清單是標題「Currency」的 sheet，標題列有「Cancel」，按了之後仍是「Currency, All」

### Requirement: LEDGER-132.1 有篩選時標題列的篩選動作是開著的

WHILE 支出清單或群組的畫面有篩選，the mobile app SHALL 讓那個畫面標題列的篩選動作是開著的（SHELL-72.2）：圖示是強調色，名稱是「Filters, on」；沒有篩選時圖示不是強調色，名稱是「Filters」。期間、排序和搜尋都不讓它開著。

#### Scenario: 有篩選

- **WHEN** 在支出清單的 Filters 打開「Paid by Me」，再按「Done」
- **THEN** 標題列的篩選動作名稱是「Filters, on」，圖示是強調色

#### Scenario: 清除之後

- **WHEN** 接著打開 Filters，按「Clear Filters」，再按「Done」
- **THEN** 名稱是「Filters」，圖示不是強調色

#### Scenario: 期間、排序和搜尋不算

- **WHEN** 把支出清單的期間換成上個月、排序換成 Oldest First，再搜尋「coffee」
- **THEN** 名稱都是「Filters」，圖示不是強調色

#### Scenario: 各看各的

- **WHEN** 支出清單有篩選時打開沒有篩選的 Brisbane 的畫面
- **THEN** Brisbane 的標題列是「Filters」，圖示不是強調色

### Requirement: LEDGER-133.2 有篩選時顯示膠囊列

WHILE 支出清單或群組的畫面有篩選，the mobile app SHALL 在卡片上方顯示膠囊列：它在清單上方的總額（LEDGER-35.6）的下面，群組的畫面上在你的淨額（GROUPS-69.6）的下面，第一個日期那一行（LEDGER-122.5）的上面；搜尋中期間列、總額和你的淨額都不顯示（LEDGER-126.2），膠囊列仍在那一行的上面；它跟著卡片一起捲動。膠囊列是一列膠囊，每個條件一顆，由左而右依序是 Category；支出清單的 Ledger 和 Paid by Me，或群組的畫面的 Paid by；Amount；有 Currency 這個條件時的 Currency（LEDGER-130.1）。每一顆不論條件開著或關著都在這個位置；放不下時這一列可以左右捲動。條件關著時，膠囊上面的文字和它的名稱都是條件的名稱：「Category」、「Ledger」、「Paid by」、「Paid by Me」、「Amount」或「Currency」。條件開著時，膠囊上面的文字是它的值：Category、Ledger 和 Currency 是 Filters 那一列的值（LEDGER-131.1）；Paid by 選了一位時是「Paid by <那一位的名稱>」，選了幾位時是「<人數> Payers」；Amount 兩邊都有數字時是「<Min> – <Max>」，只有 Min 時是「<Min> or more」，只有 Max 時是「<Max> or less」，數字是欄位裡的文字照 LEDGER-131.1 換過的樣子；Paid by Me 仍是「Paid by Me」。iOS 上關著的膠囊是灰底、一般文字的顏色，開著的是實心的強調色、白字。Android 上膠囊是 Material 3 的篩選膠囊（filter chip），樣子和 Android 內建的 Contacts 的篩選膠囊一樣：關著的是透明底、有外框、一般文字的顏色，開著的沒有外框，底色是強調色的淺色調（深色外觀下是深色調），文字的顏色和那個底色相配；顏色照 LEDGER-145.2 用 app 的配色。開著的膠囊的名稱是「<條件的名稱>, <Filters 那一列的值>」，Amount 的是「Amount, <膠囊上的文字>」；Paid by Me 的名稱不變，開著時螢幕閱讀器把它讀成已選取，Android 上讀成已勾選（Material 的篩選膠囊是勾選框）。WHEN 使用者按 Paid by Me 的膠囊，the mobile app SHALL 把 Paid by Me 開著的關掉、關著的打開。按其他的膠囊就在原地改那個條件：iOS 見 LEDGER-134.1 和 LEDGER-135.1，Android 見 LEDGER-136.2 和 LEDGER-150.1。WHILE 這個畫面沒有篩選，the mobile app SHALL 不顯示膠囊列；只有 Amount 的小視窗開著時例外，小視窗在 iOS 上是 popover，在 Android 上是 sheet：使用者在裡面把欄位清空而沒有其他條件時，膠囊列仍留到小視窗關閉，那時沒有篩選才消失（LEDGER-135.1、LEDGER-150.1）。在膠囊的選單裡取消最後一個條件時不等選單關閉：膠囊列立即消失，選單跟著關閉（LEDGER-134.1、LEDGER-136.2）。

#### Scenario: 沒有篩選

- **WHEN** 有支出時開啟 app
- **THEN** 支出清單沒有膠囊列

#### Scenario: 支出清單

- **WHEN** 有個人支出和 Brisbane 的支出，都是 USD，在 Filters 打開「Paid by Me」，再按「Done」
- **THEN** 總額下面、第一個日期那一行上面是膠囊列，由左而右是「Category」、「Ledger」、「Paid by Me」和「Amount」；只有 Paid by Me 是開著的顏色（iOS 上是強調色、白字），螢幕閱讀器把它讀成已選取（Android 上是已勾選），其他三顆是關著的顏色（iOS 上是灰底）

#### Scenario: 分類的值

- **WHEN** 接著在 Filters 的 Category 選「Shopping」，再選「Travel」
- **THEN** 只選 Shopping 時第一顆膠囊是開著的「Shopping」，名稱是「Category, Shopping」；兩個都選時是「2 Categories」，名稱是「Category, 2 Categories」；它仍是第一顆

#### Scenario: 帳本的值

- **WHEN** 在 Ledger 選「Brisbane」，再選「Personal」
- **THEN** 膠囊依序是「Brisbane」和「2 Ledgers」，名稱是「Ledger, Brisbane」和「Ledger, 2 Ledgers」

#### Scenario: 金額的值

- **WHEN** Min 是「10」、Max 是「50」；或只有 Min「10」；或只有 Max「50」
- **THEN** Amount 的膠囊分別是「10 – 50」、「10 or more」和「50 or less」，名稱分別是「Amount, 10 – 50」、「Amount, 10 or more」和「Amount, 50 or less」

#### Scenario: 幣別

- **WHEN** 有 JPY 和 USD 的支出，在 Currency 選「JPY」
- **THEN** 膠囊列最後一顆是開著的「JPY」，名稱是「Currency, JPY」；選回 All 而且沒有其他篩選時，膠囊列消失

#### Scenario: 群組的畫面

- **WHEN** 名字是「Taylor」，Brisbane 有 Taylor 付的「Dinner」和 Casey 付的「Taxi」，在 Brisbane 的畫面的 Paid by 選「Casey」，再選「You」，再取消 Casey
- **THEN** 膠囊列在你的淨額下面，由左而右是「Category」、Paid by 的膠囊和「Amount」；Paid by 的膠囊依序是「Paid by Casey」、「2 Payers」和「Paid by You」，名稱依序是「Paid by, Casey」、「Paid by, 2 Payers」和「Paid by, You」

#### Scenario: 按 Paid by Me 的膠囊

- **WHEN** 篩選是 Paid by Me 和 Category 的 Shopping 時按「Paid by Me」的膠囊，再按一次
- **THEN** 第一次按完它是關著的顏色，卡片是全部 Shopping 的支出，膠囊列還在；第二次按完它又是開著的顏色

#### Scenario: 拿掉最後一個條件

- **WHEN** 篩選只有 Paid by Me 時按「Paid by Me」的膠囊
- **THEN** 膠囊列消失，卡片是期間裡全部的支出

#### Scenario: 沒有卡片時

- **WHEN** 有 8.75 USD 的支出，Min 是「100」
- **THEN** 膠囊列還在，Amount 的膠囊是「100 or more」

#### Scenario: 搜尋中

- **WHEN** 篩選是 Category 的 Shopping 時搜尋「shoes」
- **THEN** 這個畫面由上而下是膠囊列、第一個日期那一行（右邊是筆數和排序鈕）、卡片

### Requirement: LEDGER-134.1 (e2e) iOS 上分類、帳本、付款人和幣別的膠囊是系統選單

WHERE iOS，the mobile app SHALL 讓 Category、Ledger、Paid by 和 Currency 的膠囊各是一個系統選單：按一下就從膠囊彈出選單，列出這個條件的選項（LEDGER-130.1），選了的打勾；Category、Ledger 和 Paid by 的選單按一項就選它或取消它，選單不關閉，按選單外面才關閉；Currency 的選單按一項就選它並關閉。每按一項，卡片、清單上方的總額、筆數和膠囊都立即跟著改。在選單裡取消了這個畫面最後一個條件時，膠囊列立即消失，選單跟著關閉（LEDGER-133.2）；要換成別的選擇，先選新的再取消舊的。

#### Scenario: 分類

- **WHEN** iOS 上有今天的 Food & Dining 的「Coffee」、Shopping 的「Shoes」和 Travel 的「Train」，以及 Brisbane 的「Dinner」和「Taxi」，Taylor 都有分攤，在 Filters 把 Lowest amount 改成「1」並按「Done」，按「Category」的膠囊，依序按「Shopping」和「Travel」，再按選單外面
- **THEN** 選單列出「Food & Dining」、「Shopping」和「Travel」；兩次按完選單都還開著，按過的那一項打勾；關閉之後卡片是 Train 和 Shoes，那一行是「2 items」，膠囊的名稱是「Category, 2 Categories」

#### Scenario: 取消一項

- **WHEN** 接著按「Category, 2 Categories」的膠囊，按「Travel」，再按選單外面
- **THEN** 卡片只有 Shoes，膠囊的名稱是「Category, Shopping」

#### Scenario: 帳本

- **WHEN** 把 Category 的 Shopping 也取消之後，按「Ledger」的膠囊，按「Brisbane」，再按選單外面
- **THEN** 選單列出「Personal」和「Brisbane」，按了 Brisbane 之後選單還開著；關閉之後卡片是 Dinner 和 Taxi，膠囊的名稱是「Ledger, Brisbane」

#### Scenario: 付款人

- **WHEN** iOS 上 Brisbane 有你付的「Dinner」和 Casey 付的「Taxi」，在 Brisbane 的畫面的 Filters 把 Lowest amount 改成「1」並按「Done」，按「Paid by」的膠囊，按「Casey」，再按選單外面
- **THEN** 選單列出「You」和「Casey」；關閉之後卡片只有 Taxi，膠囊的名稱是「Paid by, Casey」

#### Scenario: 換一個付款人

- **WHEN** 接著按「Amount, 1 or more」的膠囊，把 Lowest amount 的文字刪掉，按小視窗外面，再按「Paid by, Casey」的膠囊，按「You」，再按「Casey」，再按選單外面
- **THEN** 兩次按完選單都還開著；關閉之後卡片只有 Dinner，膠囊的名稱是「Paid by, You」

#### Scenario: 取消最後一個條件

- **WHEN** 接著按「Paid by, You」的膠囊，按「You」
- **THEN** 選單關閉，膠囊列消失，Dinner 和 Taxi 的卡片都在，標題列是「Filters」

#### Scenario: 幣別

- **WHEN** iOS 上有 JPY 的「Ramen」和 USD 的「Coffee」，有篩選時按「Currency」的膠囊，按「JPY」
- **THEN** 選單列出「All」、「JPY」和「USD」；按了之後選單關閉，卡片只有 Ramen，膠囊的名稱是「Currency, JPY」

### Requirement: LEDGER-135.1 (e2e) iOS 上金額的膠囊彈出最小和最大兩個數字欄位

WHERE iOS，WHEN 使用者按 Amount 的膠囊，the mobile app SHALL 從膠囊彈出一個小視窗（popover），裡面只有名稱是「Lowest amount」、提示文字「Min」的數字欄位、「–」和名稱是「Highest amount」、提示文字「Max」的數字欄位，帶著現在的 Min 和 Max，游標在 Lowest amount，鍵盤是有小數點的數字鍵盤；使用者每改一次文字，卡片、清單上方的總額、筆數和膠囊就立即跟著改（LEDGER-131.1）；按小視窗外面就關閉小視窗、收起鍵盤，那一下不觸發底下的東西，和支出表單的清單一樣（LEDGER-100.3；手動檢查見 LEDGER-145.2）。欄位清空而這個畫面沒有其他條件時，小視窗和膠囊列都還在，可以接著輸入；小視窗關閉時沒有篩選，膠囊列才消失（LEDGER-133.2）。

#### Scenario: 最小

- **WHEN** iOS 上有今天的 3.00 USD 的「Small」和 9.00 USD 的「Large」，以及 Brisbane 的 60.00 USD 的「Dinner」和 25.00 USD 的「Taxi」，在 Filters 把 Lowest amount 改成「1」並按「Done」，按「Amount, 1 or more」的膠囊，把 Lowest amount 的文字刪掉，輸入「5」
- **THEN** 小視窗裡是「Lowest amount」和「Highest amount」兩個欄位，打開時游標在 Lowest amount，它帶著「1」；把「1」刪掉時這個畫面沒有篩選，小視窗和膠囊列都還在；輸入之後小視窗還開著

#### Scenario: 關閉

- **WHEN** 接著按小視窗外面
- **THEN** 小視窗關閉，鍵盤收起；膠囊的名稱是「Amount, 5 or more」，那一行是「3 items」，沒有 Small 的卡片

#### Scenario: 最大

- **WHEN** 再按「Amount, 5 or more」的膠囊，按「Highest amount」，輸入「10」，再按小視窗外面
- **THEN** 膠囊的名稱是「Amount, 5 – 10」，卡片只有 Large

#### Scenario: 沒有符合的

- **WHEN** 再按「Amount, 5 – 10」的膠囊，把 Lowest amount 改成「100」，再按小視窗外面
- **THEN** 膠囊的名稱是「Amount, 100 – 10」，顯示「No Matching Expenses」；按「Clear Filters」之後膠囊列消失，Small 和 Large 的卡片都在

#### Scenario: 清空之後關閉

- **WHEN** 再在 Filters 把 Lowest amount 改成「1」並按「Done」，按「Amount, 1 or more」的膠囊，把 Lowest amount 的文字刪掉，再按小視窗外面
- **THEN** 刪掉之後小視窗還開著；關閉之後膠囊列消失，標題列是「Filters」

#### Scenario: 群組的畫面

- **WHEN** 在 Brisbane 的畫面的 Filters 把 Lowest amount 改成「1」並按「Done」，按「Amount, 1 or more」的膠囊，把 Lowest amount 改成「30」，再按小視窗外面
- **THEN** 膠囊的名稱是「Amount, 30 or more」，卡片只有 Dinner

### Requirement: LEDGER-136.2 (e2e android) Android 上分類、帳本、付款人和幣別的膠囊是 Material 的選單

WHERE Android，the mobile app SHALL 讓 Category、Ledger、Paid by 和 Currency 的膠囊各是一個 Material 3 的下拉選單：按一下就從膠囊下面彈出選單，不開啟 Filters；選單列出這個條件的選項（LEDGER-130.1），選了的有勾號、底色和其他項不同，螢幕閱讀器把它讀成已勾選，和 Settings 的選單一樣。Category、Ledger 和 Paid by 的選單按一項就選它或取消它，選單不關閉；Currency 的選單按一項就選它並關閉。按選單外面或按返回鍵就關閉選單，那一下不觸發底下的東西。每按一項，卡片、清單上方的總額、筆數和膠囊都立即跟著改。在選單裡取消了這個畫面最後一個條件時，膠囊列立即消失，選單跟著關閉（LEDGER-133.2）。Paid by Me 的膠囊照 LEDGER-133.2，按了就開或關。

#### Scenario: 分類

- **WHEN** Android 上有今天的 Food & Dining 的「Coffee」、Shopping 的「Shoes」和 Travel 的「Train」，以及 Brisbane 的「Dinner」和「Taxi」，Taylor 都有分攤，在 Filters 把 Lowest amount 改成「1」並按「Done」，按「Category」的膠囊，依序按「Shopping」和「Travel」，再按選單外面
- **THEN** 選單從膠囊下面彈出，列出「Food & Dining」、「Shopping」和「Travel」，沒有開啟 Filters；兩次按完選單都還開著，按過的那一項標示為已勾選；關閉之後卡片是 Train 和 Shoes，那一行是「2 items」，膠囊的名稱是「Category, 2 Categories」

#### Scenario: 帳本

- **WHEN** 接著把 Category 的兩項都取消之後，按「Ledger」的膠囊，按「Brisbane」，再按返回鍵
- **THEN** 選單列出「Personal」和「Brisbane」，按了 Brisbane 之後選單還開著；按返回鍵只關閉選單，卡片是 Dinner 和 Taxi，膠囊的名稱是「Ledger, Brisbane」

#### Scenario: 付款人

- **WHEN** Android 上 Brisbane 有你付的「Dinner」和 Casey 付的「Taxi」，在 Brisbane 的畫面的 Filters 把 Lowest amount 改成「1」並按「Done」，按「Paid by」的膠囊，按「Casey」，再按選單外面
- **THEN** 選單列出「You」和「Casey」；關閉之後卡片只有 Taxi，膠囊的名稱是「Paid by, Casey」

#### Scenario: 取消最後一個條件

- **WHEN** 接著在金額的 sheet 把 Lowest amount 的文字刪掉並關閉 sheet，再按「Paid by, Casey」的膠囊，按「Casey」
- **THEN** 選單關閉，膠囊列消失，Dinner 和 Taxi 的卡片都在，標題列是「Filters」

#### Scenario: 幣別

- **WHEN** Android 上有 JPY 的「Ramen」和 USD 的「Coffee」，有篩選時按「Currency」的膠囊，按「JPY」
- **THEN** 選單列出「All」、「JPY」和「USD」；按了之後選單關閉，卡片只有 Ramen，膠囊的名稱是「Currency, JPY」

### Requirement: LEDGER-150.1 (e2e android) Android 上金額的膠囊打開從底部升起的 sheet

WHERE Android，WHEN 使用者按 Amount 的膠囊，the mobile app SHALL 不開啟 Filters，從畫面底部升起一個 Material 3 的 sheet，蓋在這個畫面上，高度只到裝得下它的內容：裡面只有名稱是「Lowest amount」、提示文字「Min」的數字欄位、「–」和名稱是「Highest amount」、提示文字「Max」的數字欄位，帶著現在的 Min 和 Max。Sheet 一打開，游標就在 Lowest amount 的文字後面，鍵盤打開，是有小數點的數字鍵盤，sheet 在鍵盤上方。使用者每改一次文字，卡片、清單上方的總額、筆數和膠囊就立即跟著改（LEDGER-131.1）。按 sheet 外面、按返回鍵或把 sheet 往下滑，就關閉 sheet、收起鍵盤，按外面那一下不觸發底下的東西；鍵盤開著時按返回鍵先收起鍵盤，和 Android 其他地方一樣。欄位清空而這個畫面沒有其他條件時，sheet 和膠囊列都還在，可以接著輸入；sheet 關閉時沒有篩選，膠囊列才消失（LEDGER-133.2）。

#### Scenario: 最小

- **WHEN** Android 上有今天的 3.00 USD 的「Small」和 9.00 USD 的「Large」，以及 Brisbane 的 60.00 USD 的「Dinner」和 25.00 USD 的「Taxi」，在 Filters 把 Lowest amount 改成「1」並按「Done」，按「Amount, 1 or more」的膠囊，把 Lowest amount 的文字刪掉，輸入「5」
- **THEN** 升起的 sheet 裡是「Lowest amount」和「Highest amount」兩個欄位，沒有開啟 Filters；打開時游標在 Lowest amount 的「1」後面；把「1」刪掉時這個畫面沒有篩選，sheet 和膠囊列都還在；輸入之後 sheet 還開著

#### Scenario: 關閉

- **WHEN** 接著按 sheet 外面
- **THEN** sheet 關閉，鍵盤收起；膠囊的名稱是「Amount, 5 or more」，那一行是「3 items」，沒有 Small 的卡片

#### Scenario: 最大

- **WHEN** 再按「Amount, 5 or more」的膠囊，按「Highest amount」，輸入「10」，再按 sheet 外面
- **THEN** 膠囊的名稱是「Amount, 5 – 10」，卡片只有 Large

#### Scenario: 清空之後關閉

- **WHEN** 再在 Filters 把 Lowest amount 改成「1」、Highest amount 清空並按「Done」，按「Amount, 1 or more」的膠囊，把 Lowest amount 的文字刪掉，再按 sheet 外面
- **THEN** 刪掉之後 sheet 還開著；關閉之後膠囊列消失，標題列是「Filters」

#### Scenario: 按返回鍵

- **WHEN** Min 是「1」時按「Amount, 1 or more」的膠囊，按兩次返回鍵
- **THEN** 第一次按完鍵盤收起，sheet 還開著；第二次按完 sheet 關閉，畫面仍是支出清單，膠囊的名稱是「Amount, 1 or more」

### Requirement: LEDGER-137.1 有篩選時那一行顯示筆數

WHILE 支出清單或群組的畫面有篩選、不在搜尋中而且有卡片，the mobile app SHALL 在第一個日期那一行（LEDGER-122.5）排序鈕的左邊顯示列出的支出的筆數，寫法和 LEDGER-126.2 一樣：「<筆數> items」，只有一筆時是「1 item」，用手機地區的數字格式顯示；算的是日期在期間裡又通過篩選的每一筆，清單只畫出螢幕上和附近的卡片時（LEDGER-118.2）也一樣。沒有篩選也不在搜尋中時，那一行沒有筆數。

#### Scenario: 有篩選

- **WHEN** 今天是 `2026-10-30`，有今天的 Shopping 的「Shoes」和「Hat」，以及 Food & Dining 的「Coffee run」，在 Filters 的 Category 選「Shopping」
- **THEN** 膠囊列下面，第一個日期那一行的日期右邊由左而右是「2 items」和排序鈕

#### Scenario: 一筆

- **WHEN** 接著把 Hat 移到垃圾桶
- **THEN** 那一行是「1 item」和排序鈕

#### Scenario: 清除之後

- **WHEN** 按 Filters 的「Clear Filters」
- **THEN** 第一個日期那一行只有日期和排序鈕

#### Scenario: 只算期間裡的

- **WHEN** 今天是 `2026-10-30`，有 `2026-10-01` 和 `2026-09-30` 的 Shopping 的支出各一筆，期間是 October 2026，Category 選「Shopping」
- **THEN** 那一行是「1 item」；把期間換成全部期間時是「2 items」，清單上方的總額是兩筆的總和，不是張數

#### Scenario: 群組的畫面

- **WHEN** Brisbane 有 Casey 付的「Taxi」和「Hotel」，以及 Taylor 付的「Dinner」，Paid by 選「Casey」
- **THEN** 那一行是「2 items」和排序鈕

#### Scenario: 很多

- **WHEN** 今天是 `2026-11-18`，有依序新增、日期都是今天的 300 筆個人支出「Expense 1」到「Expense 300」，打開 Paid by Me
- **THEN** 那一行是「300 items」；畫出的卡片不到 300 張

#### Scenario: 一千筆

- **WHEN** 手機設定的地區是德國，有 1,000 筆 1.00 USD 的個人支出，期間是全部期間，Min 是「1」
- **THEN** 那一行是「1.000 items」

### Requirement: LEDGER-138.1 篩選之後沒有支出時說明

WHILE 支出清單或群組的畫面有篩選、不在搜尋中、沒有卡片，而這個畫面有可列的支出，the mobile app SHALL 在卡片的位置，也就是膠囊列的下面，顯示標題「No Matching Expenses」，標題下面是「Your expenses are still here. No expense matches the filters that are on.」，再下面是名稱是「Clear Filters」的按鈕，按一下就拿掉這個畫面的篩選（LEDGER-139.1）。期間不是全部期間，而這個畫面可列的支出裡有通過篩選、日期比期間的第一天早的時，the mobile app SHALL 在「Clear Filters」下面再放名稱是「Show <名稱>」的按鈕，和 LEDGER-116.3 的按鈕一樣，但只看通過篩選的支出：期間是某一年時，<名稱> 是其中日期最晚的那一筆所在的年份，其他時候是它所在的月份的名稱（LEDGER-108.2）；按一下就把期間換成那一年或那個月，篩選不變，那裡有通過篩選的卡片。沒有更早、通過篩選的支出時沒有這個按鈕。這時沒有第一個日期那一行（LEDGER-122.5），也沒有 LEDGER-116.3 的標題「No Expenses in <期間>」，期間裡本來就沒有支出時也一樣。在這個提示上左右滑動，和在 LEDGER-116.3 的提示上一樣換期間（LEDGER-114.2）。這個畫面沒有任何可列的支出時，顯示的仍是「No expenses to display. Add a personal expense or get involved in a group expense.」（LEDGER-32.2）或「No expenses in this group yet.」（GROUPS-20.2），不是這個提示。搜尋中沒有結果時見 LEDGER-127.2。

#### Scenario: 沒有符合的

- **WHEN** 今天是 `2026-10-30`，有今天的 8.75 USD 的「Coffee run」，Min 是「100」
- **THEN** 總額是「—」，它下面是膠囊列，再下面是標題「No Matching Expenses」、「Your expenses are still here. No expense matches the filters that are on.」和按鈕「Clear Filters」；沒有卡片、排序鈕、筆數和「Show」的按鈕

#### Scenario: 按 Clear Filters

- **WHEN** 接著按「Clear Filters」
- **THEN** 提示和膠囊列都消失，有 Coffee run 的卡片，期間列仍是「October 2026」

#### Scenario: 更早的期間有通過篩選的支出

- **WHEN** 今天是 `2026-10-30`，只有日期是 `2026-08-15` 的 8.75 USD 的「Lunch」，期間是 October 2026，Min 是「1」
- **THEN** 由上而下是「No Matching Expenses」、「Clear Filters」和「Show August 2026」，沒有「No Expenses in October 2026」

#### Scenario: 按 Show

- **WHEN** 接著按「Show August 2026」
- **THEN** 期間列是「August 2026」，膠囊列的 Amount 仍是「1 or more」，有 Lunch 的卡片

#### Scenario: 更早的支出要通過篩選

- **WHEN** 今天是 `2026-10-30`，有 `2026-09-10` 的 Food & Dining 的「Lunch」和 `2026-08-15` 的 Shopping 的「Shoes」，期間是 October 2026，Category 選了 Shopping
- **THEN** 按鈕是「Show August 2026」，不是 September 2026

#### Scenario: 更早的支出都沒有通過篩選

- **WHEN** 今天是 `2026-10-30`，只有日期是 `2026-08-15` 的 8.75 USD 的「Lunch」，期間是 October 2026，Min 是「100」
- **THEN** 顯示「No Matching Expenses」和「Clear Filters」，沒有「Show」的按鈕；按「Clear Filters」之後是「No Expenses in October 2026」和「Show August 2026」

#### Scenario: 年

- **WHEN** 今天是 `2026-10-30`，只有日期是 `2024-03-05` 的 8.75 USD 的「Flight」，期間是今年，Min 是「1」
- **THEN** 按鈕是「Show 2024」；按了之後期間列是「2024」，有 Flight 的卡片

#### Scenario: 在提示上滑

- **WHEN** 今天是 `2026-10-30`，期間是 October 2026、顯示「No Matching Expenses」時，在這個標題上往右滑，再往左滑
- **THEN** 期間依序是 September 2026 和 October 2026，篩選不變

#### Scenario: 全部期間

- **WHEN** 期間是全部期間，有 8.75 USD 的支出，Min 是「100」
- **THEN** 顯示的是「No Matching Expenses」，沒有「Show」的按鈕

#### Scenario: 群組的畫面

- **WHEN** 名字是「Taylor」，Brisbane 只有 Taylor 付、三人分攤的 60.00 USD 的「Dinner」，在 Brisbane 的畫面把 Min 改成「100」
- **THEN** 由上而下是期間列「Group Total」、總額「—」、「You're owed: $40.00」、膠囊列和「No Matching Expenses」的提示；沒有「No expenses in this group yet.」

#### Scenario: 沒有任何支出

- **WHEN** 第一次啟動 app，在 Filters 打開「Paid by Me」
- **THEN** 支出清單顯示「No expenses to display. Add a personal expense or get involved in a group expense.」，沒有「No Matching Expenses」

### Requirement: LEDGER-139.1 Clear Filters 只拿掉篩選

The mobile app SHALL 在 Filters 最下面放名稱是「Clear Filters」的按鈕，這個畫面沒有篩選時停用。WHEN 使用者按它，或按 LEDGER-138.1、LEDGER-127.2 的「Clear Filters」，the mobile app SHALL 拿掉這個畫面的每一個條件：Category、Ledger 和 Paid by 沒有選擇，Paid by Me 關著，Min 和 Max 是空的，Currency 是 All；這個畫面的期間、自訂範圍的 From 和 To、排序和搜尋都不變，存起來的篩選也不變，Filters 開著的話仍開著。

#### Scenario: 沒有篩選

- **WHEN** 沒有篩選時打開 Filters
- **THEN** 「Clear Filters」是停用的

#### Scenario: 清除

- **WHEN** 今天是 `2026-10-30`，支出清單的期間是 September 2026、排序是 Oldest First，Category 選了 Shopping，Min 是「10」，Paid by Me 開著，在 Filters 按「Clear Filters」
- **THEN** Filters 仍開著，是「Date, September 2026」、「Category, Any」、關著的 Paid by Me 和空的 Lowest amount，「Clear Filters」停用；按 Done 之後沒有膠囊列，期間列仍是「September 2026」，排序鈕仍是「Sort By, Oldest First」

#### Scenario: 自訂範圍

- **WHEN** 期間是自訂範圍，From 是 `2026-09-10`、To 是 `2026-09-20`，Paid by Me 開著，按「Clear Filters」
- **THEN** 期間仍是自訂範圍，From 和 To 仍是「Sep 10, 2026」和「Sep 20, 2026」

#### Scenario: 群組的畫面

- **WHEN** Brisbane 的畫面的 Paid by 選了 Casey、排序是 Highest Amount，在 Filters 按「Clear Filters」
- **THEN** 是「Paid by, Anyone」；排序仍是 Highest Amount，支出清單的篩選不變

### Requirement: LEDGER-140.1 記住每個清單的篩選

The mobile app SHALL 把支出清單的篩選和每個群組的畫面的篩選存在本機資料，各存各的：重新啟動 app 或重新打開群組的畫面之後，每個畫面仍是它上次的篩選。期間不存（LEDGER-107.2），所以重新啟動之後支出清單是這個月，篩選仍是上次的。篩選只留在這支手機，不寫成同步的事件（SYNC-26.1）；它和存起來的篩選（LEDGER-143.3）都是全部資料的一部分（backup），匯入之後每個畫面用的是匯出檔裡的篩選和存起來的篩選。它們是用新的 migration 加進本機資料的：之前的 app 匯出的匯出檔照 BACKUP-18.1 升級之後匯入，匯入完成時每個畫面都沒有篩選，也沒有存起來的篩選。IF 篩選存不進本機資料，THEN the mobile app SHALL 跳出標題「Unable to Save Settings」、內容「Your settings could not be saved. Please try again.」的提示框，這個畫面的篩選、膠囊列和卡片都回到改之前的樣子，和排序存不進去時一樣（LEDGER-124.1、SHELL-33.1）。

#### Scenario: 重新啟動

- **WHEN** 支出清單的 Category 選了 Shopping、Min 是「10」，重新啟動 app
- **THEN** 膠囊列的 Category 是「Shopping」、Amount 是「10 or more」，卡片只有通過的支出，標題列是「Filters, on」

#### Scenario: 存不進去

- **WHEN** 本機資料寫不進去時，在 Filters 的 Category 選「Shopping」
- **THEN** 跳出「Unable to Save Settings」；支出清單沒有膠囊列，卡片和改之前一樣；重新啟動 app 之後也沒有篩選

#### Scenario: 不記日期

- **WHEN** 今天是 `2026-10-30`，把支出清單的期間換成 September 2026，打開 Paid by Me，重新啟動 app
- **THEN** 期間列是「October 2026」，Paid by Me 仍開著

#### Scenario: 各存各的

- **WHEN** 在 Brisbane 的畫面的 Paid by 選「Casey」
- **THEN** 支出清單和 Tokyo 的畫面都沒有篩選

#### Scenario: 重新打開群組的畫面

- **WHEN** 在 Brisbane 的畫面的 Paid by 選「Casey」，返回 Groups 根畫面，再打開 Brisbane 的畫面；或重新啟動 app 之後再打開
- **THEN** 膠囊列的 Paid by 都是「Paid by Casey」，期間是全部期間

#### Scenario: 共同帳本

- **WHEN** Brisbane 是共同帳本（sync），在 Brisbane 的畫面的 Paid by 選「Casey」
- **THEN** 待上傳的事件沒有變多

#### Scenario: 匯入

- **WHEN** 在一支手機上把支出清單的 Category 選成 Shopping 之後匯出，再把這個匯出檔匯入 Paid by Me 開著的另一支手機
- **THEN** 匯入完成時那支手機的支出清單的 Category 是 Shopping，Paid by Me 關著

#### Scenario: 之前的 app 匯出的匯出檔

- **WHEN** 手機上 Paid by Me 開著、有存起來的篩選「Mine」，匯入一個 app 在有篩選之前所匯出的匯出檔
- **THEN** 照常匯入；匯入完成時支出清單沒有篩選，Filters 裡沒有 SAVED FILTERS；之後打開 Paid by Me 再重新啟動，它仍開著

### Requirement: LEDGER-141.2 丟掉已經不存在的分類，其他的選擇都留著

IF 支出清單或群組的畫面的篩選裡，或它的一個存起來的篩選裡，Category 選著的一個名稱已經不存在，THEN the mobile app SHALL 在這個畫面讀完本機資料時把那個選擇丟掉，其他的選擇和條件不變；丟掉之後這個名稱再出現，也不會自己回到篩選裡。一個名稱不存在，是指這個畫面的帳本裡沒有任何分類叫這個名稱，封存的分類也算有：支出清單的帳本是個人空間和這支手機上的每個群組，封存的群組也算；群組的畫面的帳本是那個群組。所以分類改了名（CATEGORIES-31.1）或被永久刪除（CATEGORIES-34.1、SYNC-40.1），而這個畫面的帳本裡沒有別的分類叫這個名稱時，舊的名稱被丟掉。支出不再用到一個選擇時，the mobile app SHALL 不丟掉它：把用到它的支出移到垃圾桶、改成別的分類、帳本、付款人或幣別，或把分類的支出搬走再封存（CATEGORIES-40.1）之後，選擇都還在，按「Undo」或把支出改回來，畫面就和之前一樣；沒有支出通過篩選時顯示 LEDGER-138.1 的提示，選著的那一項仍列在它的清單裡讓使用者取消（LEDGER-130.1）。Ledger、Paid by 和 Currency 的選擇不會不存在，所以不丟掉：群組只會封存，被移出群組的人仍是前成員，幣別是代碼；Ledger 和 Paid by 的選擇是那個群組和那個人，改了名稱仍是同一個選擇，膠囊和清單顯示新的名稱。Paid by Me 和 Amount 沒有選項。存起來的篩選 SHALL 不因為這一條而被刪掉：它的條件都被丟掉之後仍列在 SAVED FILTERS，套用它之後這個畫面沒有篩選（LEDGER-144.1）。IF 丟掉之後的篩選或存起來的篩選寫不進本機資料（例如手機的儲存空間滿了），THEN the mobile app SHALL 照樣顯示這個畫面，篩選和存起來的篩選都是丟掉之後的樣子，所以 SAVED FILTERS 標示的那一個和按鈕是不是「Filter Saved」也照丟掉之後的條件比對（LEDGER-143.3、LEDGER-144.1）；不跳出提示框（LEDGER-140.1 的提示框是使用者改篩選時的），也不顯示 SHELL-60.1 的錯誤；本機資料保持丟掉之前的樣子，這個畫面之後每一次讀完本機資料時再丟掉、再寫一次。所以寫進去之前這個名稱又出現時——例如空間空出來之後、這個畫面再讀完本機資料之前，就把分類改回原來的名稱——那個選擇回到篩選裡：這是「丟掉之後這個名稱再出現，也不會自己回到篩選裡」唯一的例外。

#### Scenario: 分類改了名

- **WHEN** 手機上沒有群組，有 Shopping 的「Shoes」和 Food & Dining 的「Coffee run」，Category 選了 Shopping，在 Manage Categories 把 Shopping 改名為「Groceries」，回到支出清單
- **THEN** 沒有膠囊列，兩筆的卡片都在；Category 的清單裡有「Groceries」、沒有「Shopping」，沒有標示為已選取的

#### Scenario: 改回來

- **WHEN** 接著把 Groceries 改名為「Shopping」，回到支出清單
- **THEN** 仍沒有篩選

#### Scenario: 還有其他條件

- **WHEN** 手機上沒有群組，Category 選了 Shopping、Min 是「5」，把 Shopping 改名為「Groceries」
- **THEN** 膠囊列的 Category 是關著的「Category」，Amount 仍是「5 or more」

#### Scenario: 選了兩個

- **WHEN** 手機上沒有群組，Category 選了 Shopping 和 Travel，把 Shopping 改名為「Groceries」
- **THEN** 膠囊列的 Category 是「Travel」

#### Scenario: 另一個帳本還有同名的分類

- **WHEN** 名字是「Taylor」，個人的「Coffee run」和 Brisbane 的「Dinner」的分類都叫 Food & Dining，支出清單的 Category 選了 Food & Dining，在 Manage Categories 把個人的 Food & Dining 改名為「Meals」
- **THEN** Category 仍是「Food & Dining」，卡片只有 Dinner

#### Scenario: 另一個帳本有同名的分類但沒有支出用到

- **WHEN** 手機上有群組 Brisbane，它有預設分類 Shopping、沒有支出，個人的 Shopping 的支出只有「Shoes」，支出清單的 Category 選了 Shopping，在 Manage Categories 把個人的 Shopping 改名為「Groceries」
- **THEN** 膠囊列的 Category 仍是「Shopping」，顯示「No Matching Expenses」

#### Scenario: 永久刪除分類

- **WHEN** 手機上沒有群組，Shopping 的支出只有「Shoes」，Category 選了 Shopping，在 Edit Expense 把 Shoes 的分類改成 Food & Dining，再在 Manage Categories 把 Shopping 永久刪除，回到支出清單
- **THEN** 改分類之後膠囊列的 Category 仍是「Shopping」；刪除之後沒有膠囊列，有 Shoes 的卡片

#### Scenario: 支出搬到別的分類

- **WHEN** Shopping 的支出只有「Shoes」，Category 選了 Shopping，在 Manage Categories 把 Shopping 的支出搬到 Other（CATEGORIES-40.1），回到支出清單
- **THEN** 膠囊列的 Category 仍是「Shopping」，顯示「No Matching Expenses」；清除篩選之後 Shoes 的卡片上是 Other

#### Scenario: 最後一筆移到垃圾桶

- **WHEN** Shopping 的支出只有「Shoes」，Category 選了 Shopping，把 Shoes 移到垃圾桶，再按 Undo 提示的「Undo」
- **THEN** 移到垃圾桶之後膠囊列的 Category 仍是「Shopping」，顯示「No Matching Expenses」；按 Undo 之後卡片只有 Shoes，Category 仍是「Shopping」

#### Scenario: 修改最後一筆

- **WHEN** Shopping 的支出只有「Shoes」，另有 Travel 的「Train」，Category 選了 Shopping 和 Travel，在 Edit Expense 把 Shoes 的分類改成 Food & Dining 後按 Save
- **THEN** 膠囊列的 Category 仍是「2 Categories」，卡片只有 Train

#### Scenario: 幣別剩一種

- **WHEN** 有 JPY 的「Ramen」和 USD 的「Coffee run」，Currency 選了 USD，把 Coffee run 移到垃圾桶，再按 Undo 提示的「Undo」
- **THEN** 移到垃圾桶之後膠囊列的 Currency 仍是「USD」，顯示「No Matching Expenses」；按 Undo 之後卡片只有 Coffee run

#### Scenario: 成員和群組改了名

- **WHEN** Brisbane 的畫面的 Paid by 選了 Casey，把 Casey 改名為「Kay」；或支出清單的 Ledger 選了 Brisbane，把 Brisbane 改名為「Sydney」
- **THEN** 膠囊分別是「Paid by Kay」和「Sydney」，卡片和改名之前一樣

#### Scenario: 存起來的篩選

- **WHEN** 手機上沒有群組，存起來的篩選「Big shopping」是 Category 的 Shopping 和 Min「10」，「Only shopping」只有 Category 的 Shopping，把 Shopping 改名為「Groceries」，回到支出清單，打開 Filters
- **THEN** SAVED FILTERS 仍有「Big shopping」和「Only shopping」；套用 Big shopping 之後篩選只有 Amount「10 or more」；套用 Only shopping 之後沒有篩選

#### Scenario: 存起來的篩選不因為垃圾桶而變

- **WHEN** Shopping 的支出只有「Shoes」，存起來的篩選「Only shopping」只有 Category 的 Shopping，清除篩選之後把 Shoes 移到垃圾桶，再套用 Only shopping
- **THEN** 膠囊列的 Category 是「Shopping」，顯示「No Matching Expenses」

#### Scenario: 丟掉之後寫不進去

- **WHEN** 群組 Brisbane 有 Shopping 的「Shoes」和 Food & Dining 的「Dinner」，Brisbane 的畫面的 Category 選了 Shopping；返回之後在 Brisbane 的 Group Categories 把 Shopping 改名為「Groceries」，本機資料寫不進去時打開 Brisbane 的畫面
- **THEN** 沒有跳出提示框，也沒有「Unable to Load Local Data」；沒有膠囊列，Dinner 和 Shoes 的卡片都在

#### Scenario: 空間空出來之後再讀

- **WHEN** 接著返回，本機資料寫得進去之後打開 Brisbane 的畫面再返回，在 Group Categories 把 Groceries 改回「Shopping」，再打開 Brisbane 的畫面
- **THEN** 仍沒有篩選

#### Scenario: 再讀之前就改回來

- **WHEN** 和「丟掉之後寫不進去」一樣打開 Brisbane 的畫面之後返回；本機資料寫得進去之後，沒有再打開 Brisbane 的畫面，就在 Group Categories 把 Groceries 改回「Shopping」，再打開 Brisbane 的畫面
- **THEN** 膠囊列的 Category 是「Shopping」，卡片只有 Shoes

#### Scenario: 存起來的篩選寫不進去

- **WHEN** Brisbane 的畫面沒有篩選，存起來的篩選「Only shopping」只有 Category 的 Shopping；返回之後在 Brisbane 的 Group Categories 把 Shopping 改名為「Groceries」，本機資料寫不進去時打開 Brisbane 的畫面，打開 Filters
- **THEN** 沒有跳出提示框，也沒有「Unable to Load Local Data」；SAVED FILTERS 仍有「Only shopping」；本機資料寫得進去之後套用它，沒有篩選

#### Scenario: 寫不進去時比對存起來的篩選

- **WHEN** 群組 Brisbane 有 Shopping 的「Shoes」，Brisbane 的畫面的 Category 選了 Shopping、Min 是「10」，存成「Big shopping」；返回之後在 Brisbane 的 Group Categories 把 Shopping 改名為「Groceries」，本機資料寫不進去時打開 Brisbane 的畫面，打開 Filters
- **THEN** 沒有跳出提示框，也沒有「Unable to Load Local Data」；篩選只有 Amount「10 or more」；SAVED FILTERS 的「Big shopping」標示為已選取，按鈕是停用的「Filter Saved」

### Requirement: LEDGER-142.1 新增或還原的支出被篩選擋住時拿掉篩選

WHEN 使用者在 New Expense 存下一筆支出（LEDGER-21.2、LEDGER-54.3），或按「Undo」或「Restore」把一筆支出從垃圾桶還原（LEDGER-75.5、LEDGER-79.6、LEDGER-243.1），而它是支出清單或群組的畫面可列的支出、卻沒有通過那個畫面的篩選，the mobile app SHALL 拿掉那個畫面的篩選（LEDGER-139.1），表單關閉或還原存好之後那個畫面就有它的卡片；它通過篩選時篩選不變。期間照 LEDGER-117.2 換，兩件事可以一起發生。會列出這筆支出的畫面各看各的篩選，不論使用者是從哪個畫面新增或還原的，也不論那個畫面開著沒有：群組的畫面沒開著時，拿掉的是它記住的篩選（LEDGER-140.1），下次打開它時沒有篩選；在群組的畫面按「Undo」時，支出清單的篩選擋住這筆支出的話也拿掉，就算刪除之前它就擋著。只有使用者在這支手機上新增和還原會拿掉篩選：修改之後沒有通過篩選的支出離開清單（LEDGER-31.5、LEDGER-64.5、GROUPS-61.7），套用收到的事件（sync）也不拿掉，收到的事件新增或還原了支出也一樣。那個畫面在搜尋中時篩選照樣拿掉，搜尋不結束（LEDGER-125.2）：新增或還原的支出不符合搜尋的文字時，搜尋結束之後才有它的卡片。

#### Scenario: 被分類擋住

- **WHEN** 有 Shopping 的「Shoes」，Category 選了 Shopping，新增 Food & Dining 的「Lunch」
- **THEN** 表單關閉後沒有膠囊列，標題列是「Filters」，卡片由上而下是 Lunch、Shoes

#### Scenario: 通過篩選

- **WHEN** Category 選了 Shopping，新增 Shopping 的「Hat」
- **THEN** 膠囊列的 Category 仍是「Shopping」，卡片由上而下是 Hat、Shoes

#### Scenario: 被金額擋住

- **WHEN** Min 是「10」，新增 5.00 USD 的「Tea」
- **THEN** 沒有篩選，有 Tea 的卡片

#### Scenario: 期間和篩選一起

- **WHEN** 今天是 `2026-10-30`，期間是 October 2026，Category 選了 Shopping，新增日期是 `2026-09-12` 的 Food & Dining 的「Lunch」
- **THEN** 期間列是「September 2026」，沒有篩選，有 Lunch 的卡片

#### Scenario: 群組的畫面

- **WHEN** 名字是「Taylor」，Brisbane 的畫面的 Paid by 選了 Casey，支出清單的 Ledger 選了 Personal，在 Brisbane 的畫面按「Add expense」，新增 Taylor 付、Taylor 和 Casey 分攤的「Dinner」
- **THEN** Brisbane 的畫面沒有篩選，有 Dinner 的卡片；回到 Expenses 分頁時，支出清單也沒有篩選，有 Dinner 的卡片

#### Scenario: 沒開著的群組的畫面

- **WHEN** 名字是「Taylor」，Brisbane 有 Casey 付的「Taxi」，Brisbane 的畫面的 Paid by 選了 Casey，返回 Groups 根畫面，在 Expenses 分頁新增 Brisbane 的 Taylor 付、Taylor 和 Casey 分攤的「Dinner」，再打開 Brisbane 的畫面
- **THEN** Brisbane 的畫面沒有篩選，卡片由上而下是 Dinner、Taxi

#### Scenario: 沒開著的畫面的篩選沒有擋住它

- **WHEN** Brisbane 有 Casey 付的「Taxi」，Brisbane 的畫面的 Paid by 選了 Casey，返回 Groups 根畫面，在 Expenses 分頁新增 Brisbane 的 Casey 付、Taylor 和 Casey 分攤的「Hotel」，再打開 Brisbane 的畫面
- **THEN** 膠囊列的 Paid by 仍是「Paid by Casey」，卡片由上而下是 Hotel、Taxi

#### Scenario: 和你無關的群組支出

- **WHEN** 支出清單的 Ledger 選了 Personal，在 Brisbane 新增 Casey 付款、只有 Blake 分攤的「Taxi」
- **THEN** 支出清單的 Ledger 仍是 Personal

#### Scenario: 從 Trash 還原

- **WHEN** 今天是 `2026-10-30`，期間是 October 2026，支出清單的 Category 選了 Shopping，垃圾桶裡有 `2026-09-12` 的 Food & Dining 的「Lunch」，在 Trash 把 Lunch 還原
- **THEN** 回到 Expenses 分頁時期間列是「September 2026」，沒有篩選，有 Lunch 的卡片

#### Scenario: 還原的支出通過篩選

- **WHEN** 垃圾桶裡有 Shopping 的「Hat」，支出清單的 Category 選了 Shopping，在 Trash 把 Hat 還原
- **THEN** 膠囊列的 Category 仍是「Shopping」，有 Hat 的卡片

#### Scenario: 在群組的畫面按 Undo

- **WHEN** 名字是「Taylor」，支出清單的 Ledger 選了 Personal，在 Brisbane 的畫面把 Taylor 有分攤的「Dinner」移到垃圾桶，再按 Undo 提示的「Undo」
- **THEN** Brisbane 的畫面有 Dinner 的卡片；回到 Expenses 分頁時，支出清單沒有篩選，有 Dinner 的卡片

#### Scenario: 收到的事件不拿掉

- **WHEN** 名字是「Taylor」，Brisbane 是共同帳本（sync），支出清單有你的份額是 33.34 USD 的「Dinner」，Min 是「20」，套用另一支手機新增、你的份額是 15.00 USD 的「Lunch」的事件
- **THEN** 膠囊列的 Amount 仍是「20 or more」，卡片只有 Dinner

#### Scenario: 收到的事件還原了支出

- **WHEN** 接著套用另一支手機把 Lunch 移到垃圾桶的事件，再套用把它還原的事件
- **THEN** 膠囊列的 Amount 仍是「20 or more」，卡片只有 Dinner

#### Scenario: 搜尋中

- **WHEN** 有 Food & Dining 的「Coffee run」，Category 選了 Food & Dining，搜尋「coffee」時新增 Shopping 的「Shoes」，再結束搜尋
- **THEN** 新增之後仍在搜尋中，沒有膠囊列，卡片只有 Coffee run；結束搜尋之後有 Shoes 的卡片

### Requirement: LEDGER-143.3 把目前的篩選取名存起來

The mobile app SHALL 在 Filters 的條件下面、「Clear Filters」上面放名稱是「Save Current Filter…」的按鈕，這個畫面沒有篩選時停用；這個畫面的篩選和它的一個存起來的篩選條件一樣時，這個按鈕是停用的「Filter Saved」；沒有篩選時它都是停用的「Save Current Filter…」，就算有一個存起來的篩選已經沒有條件（LEDGER-141.2）。條件一樣是指：Category、Ledger 或 Paid by 選的是同樣的幾項，不看選的先後；Paid by Me 一樣；Currency 一樣；Min 和 Max 各自都沒有數字，或是同一個數值，所以「10」和「10.0」一樣。WHEN 使用者按「Save Current Filter…」，the mobile app SHALL 請使用者取名稱：iOS 上是系統的提示框，標題「Save Filter」、內容「Name this filter to use it again later.」，有一個文字欄位，選項是「Cancel」和「Save」；Android 上是蓋在 Filters 上的 Material 3 對話框，標題「Save Filter」，裡面是名稱是「Filter name」的欄位，下面是「Cancel」和「Save」兩個按鈕，和 Android 內建的 Settings 改裝置名稱的對話框一樣：對話框一打開，欄位就取得焦點，游標在建議的名稱後面，鍵盤打開（手動檢查見 LEDGER-145.2；對話框和鍵盤的位置見 LEDGER-162.1）；欄位去掉頭尾空白後是空的時 Save 停用；按對話框外面或按返回鍵就關閉對話框，和按 Cancel 一樣，鍵盤開著時按返回鍵先收起鍵盤；為了和鍵盤分開而在對話框下面留的空隙（LEDGER-163.1）不算對話框外面，按了沒有作用。欄位裡先帶著建議的名稱：膠囊列上開著的膠囊的文字（LEDGER-133.2），由左而右以「, 」隔開。WHEN 使用者按 Save 而名稱去掉頭尾空白後不是空的，the mobile app SHALL 把這個畫面現在的條件用去掉頭尾空白的名稱存成這個畫面的一個存起來的篩選，存在本機資料（LEDGER-140.1）；這個畫面已經有名稱一模一樣的，就取代它。存的只有條件：Category、Ledger 或 Paid by、Paid by Me、Amount 和 Currency；期間、排序和搜尋都不存。名稱是空的時不存，按 Cancel 也不存。IF 存起來的篩選存不進本機資料，THEN the mobile app SHALL 跳出 LEDGER-140.1 的那個提示框，SAVED FILTERS 沒有多出它，這個畫面的篩選不變，按鈕仍是「Save Current Filter…」。支出清單和每個群組的畫面各有自己的存起來的篩選；存和刪都不寫成同步的事件（SYNC-26.1）。

#### Scenario: 沒有篩選

- **WHEN** 沒有篩選時打開 Filters
- **THEN** 「Save Current Filter…」是停用的

#### Scenario: 建議的名稱

- **WHEN** Category 選了 Shopping，Paid by Me 開著，Min 是「10」，在 Filters 按「Save Current Filter…」
- **THEN** 請使用者取名稱，標題是「Save Filter」，欄位裡是「Shopping, Paid by Me, 10 or more」

#### Scenario: 存

- **WHEN** 把名稱改成「 Big shopping 」，按「Save」
- **THEN** Filters 的 SAVED FILTERS 有「Big shopping」；「Save Current Filter…」變成停用的「Filter Saved」

#### Scenario: 再改條件

- **WHEN** 接著把 Min 改成「20」
- **THEN** 按鈕又是可以按的「Save Current Filter…」

#### Scenario: 同一個數值

- **WHEN** 存了 Min 是「10」的「Ten up」之後，把 Lowest amount 改成「10.0」
- **THEN** 按鈕仍是停用的「Filter Saved」，「Apply saved filter Ten up」仍標示為已選取

#### Scenario: 同名

- **WHEN** 已經有「Big shopping」時，Category 選 Travel，按「Save Current Filter…」，把名稱改成「Big shopping」，按「Save」
- **THEN** SAVED FILTERS 只有一個「Big shopping」，套用它之後 Category 是 Travel

#### Scenario: 空的名稱和 Cancel

- **WHEN** 把名稱清空或只留空白後按「Save」；或按「Cancel」
- **THEN** 都沒有多出存起來的篩選；Android 上名稱是空的時「Save」停用

#### Scenario: 存不進去

- **WHEN** 本機資料寫不進去時，Category 選著 Shopping，按「Save Current Filter…」，名稱填「Shopping」後按 Save
- **THEN** 跳出「Unable to Save Settings」；Filters 沒有 SAVED FILTERS 那一區，按鈕仍是可以按的「Save Current Filter…」，膠囊列的 Category 仍是「Shopping」

#### Scenario: 各存各的

- **WHEN** 在 Brisbane 的畫面存了「Casey paid」
- **THEN** 支出清單和 Tokyo 的畫面的 Filters 都沒有它

#### Scenario: 共同帳本

- **WHEN** Brisbane 是共同帳本（sync），在 Brisbane 的畫面存一個篩選，再把它刪掉
- **THEN** 待上傳的事件沒有變多

#### Scenario: Android

- **WHEN** Android 上 Paid by Me 開著，在 Filters 按「Save Current Filter…」，把「Filter name」改成「Mine」，按「Save」
- **THEN** 按了之後跳出標題「Save Filter」的對話框，Filters 仍在它後面，欄位裡是「Paid by Me」，下面是「Cancel」和「Save」；按 Save 之後對話框關閉，Filters 的 SAVED FILTERS 有「Mine」

### Requirement: LEDGER-162.1 (e2e android) Android 上鍵盤不擋住取名的對話框

WHERE Android，WHILE 取名的對話框（LEDGER-143.3）和鍵盤都開著，the mobile app SHALL 讓整個對話框在狀態列和鍵盤之間，沒有一部分被鍵盤擋住（空隙和系統的字級見 LEDGER-163.1）：標題「Save Filter」、「Filter name」、「Cancel」和「Save」都看得到，按一次「Cancel」或「Save」就照 LEDGER-143.3 有作用，不用先收起鍵盤。IF 狀態列和鍵盤之間放不下整個對話框，例如手機橫放，THEN the mobile app SHALL 改成讓「Filter name」和裡面的文字看得到（手動檢查見 LEDGER-163.1）；收起鍵盤之後，「Cancel」和「Save」看得到、按得到。

#### Scenario: 小螢幕

- **WHEN** 在 360×640 dp 的 Android 手機上 Min 是「1」，在 Filters 按「Save Current Filter…」
- **THEN** 鍵盤打開之後，「Save Filter」、「Filter name」裡的「1 or more」、「Cancel」和「Save」都在鍵盤上方，看得到

#### Scenario: 鍵盤開著時按 Cancel

- **WHEN** 接著鍵盤還開著，按一次「Cancel」
- **THEN** 對話框關閉，Filters 沒有存起來的篩選

#### Scenario: 鍵盤開著時按 Save

- **WHEN** 再按「Save Current Filter…」，把「Filter name」改成「Mine」，鍵盤還開著，按一次「Save」
- **THEN** 對話框關閉，Filters 的 SAVED FILTERS 有「Mine」

#### Scenario: 橫放

- **WHEN** 把 360×640 dp 的 Android 手機橫放，Min 是「1」，在 Filters 按「Save Current Filter…」，再按返回鍵收起鍵盤
- **THEN** 鍵盤開著時看得到「Filter name」裡的「1 or more」；鍵盤收起之後對話框還在，看得到「Cancel」和「Save」，按一次「Cancel」對話框就關閉

### Requirement: LEDGER-163.1 (manual) Android 手機上取名的對話框和鍵盤

WHERE Android 手機，WHILE 取名的對話框（LEDGER-143.3）和手機自己的鍵盤都開著，狀態列和鍵盤之間放得下整個對話框時，the mobile app SHALL 在系統的每一種字級下都讓整個對話框在狀態列和鍵盤之間（LEDGER-162.1），文字的上下沒有被切掉；預設的字級下，對話框的下緣和鍵盤之間 SHALL 看得到空隙，不貼在一起。IF 放不下整個對話框，例如手機橫放，THEN the mobile app SHALL 讓「Filter name」的欄位和裡面的文字看得到，欄位沒有被壓扁，文字的上下沒有被切掉。

#### Scenario: 空隙

- **WHEN** 在直放的 Android 手機上 Min 是「1」，在 Filters 按「Save Current Filter…」，再按對話框的下緣和鍵盤之間的空隙
- **THEN** 鍵盤打開之後，看得到對話框的四個圓角，它的下緣和鍵盤之間有空隙；按了空隙之後對話框還開著，「Filter name」裡仍是「1 or more」

#### Scenario: 最大的字級

- **WHEN** 把直放的 360×640 dp 的 Android 手機的系統字級調到最大，Min 是「1」，在 Filters 按「Save Current Filter…」
- **THEN** 鍵盤開著時看得到「Save Filter」、「Filter name」裡的「1 or more」、「Cancel」和「Save」，文字的上下沒有被切掉

#### Scenario: 橫放

- **WHEN** 把 360×640 dp 的 Android 手機橫放，Min 是「1」，在 Filters 按「Save Current Filter…」，再按返回鍵收起鍵盤，按「Save」
- **THEN** 鍵盤開著時看得到「Filter name」的欄位和裡面的「1 or more」，欄位沒有被壓扁，文字的上下沒有被切掉；按「Save」之後對話框關閉，Filters 的 SAVED FILTERS 有「1 or more」

### Requirement: LEDGER-144.1 套用和刪除存起來的篩選

WHILE 支出清單或群組的畫面有存起來的篩選，the mobile app SHALL 在 Filters 最上面、Date 的上面顯示標題是「SAVED FILTERS」的一區，依存下的先後由上而下列出它們，被取代的排到最後；每個一列，左邊是名稱是「Apply saved filter <名稱>」的按鈕，上面是它的名稱，放不下時尾端漸層消失（SHELL-68.1），這個畫面的篩選和它的條件一樣時標示為已選取，沒有條件的那一個（LEDGER-141.2）不標示；右邊是名稱是「Delete saved filter <名稱>」的按鈕。WHEN 使用者按「Apply saved filter <名稱>」，the mobile app SHALL 把這個畫面的篩選換成它的條件，原本的條件都不留，期間、排序和搜尋不變，並關閉 Filters。WHEN 使用者按「Delete saved filter <名稱>」，the mobile app SHALL 跳出標題「Delete “<名稱>”?」、沒有內容的提示框，選項是「Cancel」和破壞性的「Delete」：按 Delete 就把它從本機資料刪掉，這個畫面的篩選不變；按 Cancel 不刪。IF 刪除時存不進本機資料，THEN the mobile app SHALL 跳出 LEDGER-140.1 的那個提示框，這個存起來的篩選仍列著。這個畫面沒有存起來的篩選時，SHALL 沒有這一區。

#### Scenario: 列出

- **WHEN** 在支出清單依序存了「Big shopping」和「Mine」，打開 Filters
- **THEN** 最上面是「SAVED FILTERS」，下面由上而下是「Big shopping」和「Mine」兩列，再下面才是 Date

#### Scenario: 沒有存起來的篩選

- **WHEN** 還沒存過篩選時打開 Filters
- **THEN** 沒有「SAVED FILTERS」，第一列是 Date

#### Scenario: 套用

- **WHEN** 今天是 `2026-10-30`，「Big shopping」是 Category 的 Shopping 和 Min「10」，期間是 September 2026、排序是 Oldest First、沒有篩選時，在 Filters 按「Apply saved filter Big shopping」
- **THEN** Filters 關閉；膠囊列的 Category 是「Shopping」、Amount 是「10 or more」；期間列仍是「September 2026」，排序鈕仍是「Sort By, Oldest First」

#### Scenario: 換掉原本的條件

- **WHEN** Paid by Me 開著、Category 選了 Travel 時套用「Big shopping」
- **THEN** Paid by Me 關著，Category 只有 Shopping

#### Scenario: 已選取

- **WHEN** 套用「Big shopping」之後打開 Filters，再把 Min 改成「20」
- **THEN** 打開時「Apply saved filter Big shopping」標示為已選取；改了之後沒有標示

#### Scenario: 刪除

- **WHEN** 篩選是「Big shopping」的條件時按「Delete saved filter Big shopping」，在提示框按「Delete」
- **THEN** 提示框的標題是「Delete “Big shopping”?」，選項是「Cancel」和「Delete」；按了之後 SAVED FILTERS 沒有它，篩選仍是 Category 的 Shopping 和 Min「10」

#### Scenario: Cancel

- **WHEN** 按「Delete saved filter Mine」，在提示框按「Cancel」
- **THEN** 「Mine」還在

#### Scenario: 刪不掉

- **WHEN** 本機資料寫不進去時，按「Delete saved filter Big shopping」，再按提示框的「Delete」
- **THEN** 跳出「Unable to Save Settings」；SAVED FILTERS 仍有「Big shopping」

#### Scenario: 重新啟動

- **WHEN** 存了「Big shopping」之後重新啟動 app，打開 Filters
- **THEN** SAVED FILTERS 有「Big shopping」

#### Scenario: 匯入

- **WHEN** 在一支手機上存了「Big shopping」之後匯出，再把這個匯出檔匯入存了「Mine」的另一支手機
- **THEN** 匯入完成時那支手機的 SAVED FILTERS 只有「Big shopping」

### Requirement: LEDGER-145.2 (manual) 手機上的膠囊列、選單、金額的小視窗和取名

WHERE iPhone 或 Android 手機，the mobile app SHALL 讓膠囊列放不下時可以用手指左右捲動，膠囊捲到畫面的左右邊緣才看不見；Paid by Me 以外的膠囊，文字後面有向下的箭頭；換期間時（LEDGER-115.1）膠囊列留在原位，不跟著期間滑走；深色外觀下關著和開著的膠囊仍看得出不同。清單捲到期間列剛好看不到、膠囊列還看得到時，在膠囊列上改篩選，清單 SHALL 留在原來的位置（LEDGER-147.4）。WHERE iPhone，Amount 的小視窗（LEDGER-135.1）開著時，鍵盤 SHALL 不擋住它的兩個欄位，兩個欄位裡 SHALL 是現在的 Min 和 Max；Amount 的小視窗開著時按底下的一張卡片，SHALL 只關閉小視窗，不打開那張卡片（LEDGER-135.1）。WHERE Android 手機，Amount 的 sheet（LEDGER-150.1）SHALL 整個在鍵盤上方，兩個欄位裡是現在的 Min 和 Max，把它往下滑就關閉；Currency 的膠囊的選單（LEDGER-136.2）SHALL 在按一項之後就關閉；取名的對話框（LEDGER-143.3）一打開，鍵盤 SHALL 已經打開，游標在 Filter name 裡建議的名稱後面，打的字接在名稱後面；期間的名稱、排序鈕和膠囊的選單（LEDGER-111.2、LEDGER-149.1、LEDGER-136.2）、膠囊、Amount 的 sheet 和取名的對話框，在淺色和深色外觀下、在系統最大的字級下，SHALL 和 Android 內建的 app 裡同一種元件的樣子一樣：選單和 Settings 的 App notifications 上「Most recent」的選單一樣，膠囊和 Contacts 的篩選膠囊一樣，Amount 的 sheet 和 Contacts 按「All contacts」升起的 sheet 一樣，對話框和 Settings 改裝置名稱的對話框一樣，形狀、圓角、選了的那一項的勾號和不同的底色都相同，文字和它們一樣跟著字級放大。它們的顏色不照內建 app，SHALL 用 app 在 Android 上的配色：強調色、背景、文字和分隔線的顏色和畫面的其他部分一樣（SHELL-34.1），整個畫面是同一套顏色。它們是淺色還是深色 SHALL 跟著 app 的外觀選項（SHELL-29.1），不是手機的外觀：外觀選項是 Dark 而手機是淺色時，它們都是深色的；外觀選項是 Light 而手機是深色時，都是淺色的。

#### Scenario: 左右捲動

- **WHEN** 支出清單有 JPY 和 USD 的支出，Category 選了兩個分類，Ledger 選了兩個帳本，Min 是「10」、Max 是「5000」
- **THEN** 膠囊列比畫面寬，用手指往左拖可以看到最後一顆 Currency；膠囊在畫面的邊緣才被切掉

#### Scenario: 箭頭

- **WHEN** 支出清單有篩選
- **THEN** Category、Ledger、Amount 和 Currency 的膠囊，文字後面都有向下的箭頭；Paid by Me 的沒有

#### Scenario: 換期間

- **WHEN** 有篩選時在期間的名稱上往右滑
- **THEN** 期間的名稱、總額和卡片跟著手指走，膠囊列留在原位

#### Scenario: 深色外觀

- **WHEN** 外觀選項是 Dark，Paid by Me 開著
- **THEN** iPhone 上 Paid by Me 的膠囊是強調色配白字，其他膠囊是比背景亮的灰底；Android 上 Paid by Me 的膠囊是強調色的深色調底，其他膠囊有看得出來的外框，和 Contacts 在深色外觀下的樣子一樣

#### Scenario: 在膠囊列上改篩選時清單不動

- **WHEN** 這個月有比畫面長的支出，Paid by Me 開著，Min 是「1」；把清單往上捲到期間列剛好看不到、膠囊列還看得到，按 Paid by Me 的膠囊；Android 上再按「Category」的膠囊，選一個分類，按選單外面
- **THEN** Paid by Me 關掉，Amount 的膠囊仍是「1 or more」，清單留在原來的位置，膠囊列沒有從手指底下移開；Android 上選了分類之後也一樣

#### Scenario: 金額的小視窗

- **WHEN** iPhone 上按 Amount 的膠囊；Android 上按 Amount 的膠囊
- **THEN** iPhone 上小視窗和它的兩個欄位都在鍵盤上方；Android 上 sheet 和它的兩個欄位都在鍵盤上方

#### Scenario: 小視窗帶著現在的數字

- **WHEN** Min 是「5」、Max 是「10」時按「Amount, 5 – 10」的膠囊
- **THEN** iPhone 的小視窗和 Android 的 sheet 裡，Lowest amount 是「5」，Highest amount 是「10」

#### Scenario: 按小視窗外面

- **WHEN** iPhone 上 Min 是「1」，按 Amount 的膠囊，小視窗開著時按底下的一張卡片
- **THEN** 小視窗關閉，鍵盤收起，沒有打開那張卡片的明細

#### Scenario: Android 上的 Currency 和往下滑

- **WHEN** Android 手機上支出清單有 JPY 和 USD 的支出，Min 是「1」，按「Currency」的膠囊，按「JPY」；再按「Amount, 1 or more」的膠囊，把 sheet 往下滑
- **THEN** 按了 JPY 之後選單關閉，膠囊的名稱是「Currency, JPY」；往下滑之後 sheet 關閉，鍵盤收起，膠囊仍是「Amount, 1 or more」

#### Scenario: Android 上取名

- **WHEN** Android 手機上 Min 是「1」，在 Filters 按「Save Current Filter…」，不按欄位就打字
- **THEN** 對話框打開時鍵盤已經打開，游標在 Filter name 裡建議的名稱後面；打的字接在名稱後面

#### Scenario: Android 上和內建的 app 比

- **WHEN** Android 手機上依序在淺色外觀、深色外觀和系統最大的字級下，打開期間的名稱、排序鈕和 Category 的膠囊的選單、有開著和關著的膠囊的膠囊列、Amount 的 sheet 和取名的對話框，並打開 Settings 的 App notifications 上「Most recent」的選單、Contacts 的篩選膠囊、Contacts 按「All contacts」升起的 sheet 和 Settings 改裝置名稱的對話框
- **THEN** 選單、膠囊、sheet 和對話框和內建 app 的同一種元件形狀、圓角和選了的樣子都相同，文字和它們一樣跟著字級放大；顏色是 app 的強調色、背景和文字的顏色，和期間列、卡片看起來是同一套

#### Scenario: Android 上 app 的外觀和手機不同

- **WHEN** Android 手機是淺色外觀，app 的外觀選項是 Dark，打開期間的名稱的選單、Category 的膠囊的選單、Amount 的 sheet 和取名的對話框；再把手機換成深色外觀、app 的外觀選項換成 Light，做一次
- **THEN** 第一次膠囊、選單、sheet 和對話框都是深色的，和 app 的畫面一樣；第二次都是淺色的

### Requirement: LEDGER-151.1 需要確認的支出的卡片多一行標記

WHILE 一筆支出需要確認（sync），the mobile app SHALL 在它的每一張卡片上、分類那一行的下面多顯示一行標記：一個警示圖示，iOS 上是 SF Symbol `exclamationmark.triangle.fill`，Android 上是 Material Symbol `warning`，後面是文字「Your change was replaced」；卡片的其他內容不變（LEDGER-33.5、LEDGER-65.4、GROUPS-61.7），螢幕閱讀器在日期之後讀出「Your change was replaced」，不讀圖示。不需要確認的支出的卡片沒有這一行；垃圾桶裡的支出不算需要確認，所以 Deleted Expenses 的卡片也沒有。

#### Scenario: 群組的畫面

- **WHEN** 名字是「Taylor」，Brisbane 是共同帳本，你把 Dinner 的金額改成 120.00，之後套用別支手機的 90.00（sync）
- **THEN** Brisbane 的畫面上 Dinner 的卡片依序顯示「Dinner」、「$90.00」、「Food & Dining」、「Paid by Casey」、「Your change was replaced」；螢幕閱讀器讀出一個按鈕，依序是「Dinner」、「$90.00」、「Food & Dining」、「Paid by Casey」、「Oct 30, 2026」和「Your change was replaced」

#### Scenario: 支出清單

- **WHEN** 同樣的情況下看支出清單
- **THEN** Dinner 的卡片依序顯示「Dinner」、「$30.00」、「Food & Dining」、「Brisbane」、「Your change was replaced」

#### Scenario: 類別的支出

- **WHEN** 同樣的情況下，在 Brisbane 的 Insights 按 Food & Dining 那一列；或在個人的 Insights 按 Food & Dining 那一列
- **THEN** 類別的支出（INSIGHTS-49.1）上 Dinner 的卡片，前者依序顯示「Dinner」、「$90.00」、「Food & Dining」、「Paid by Casey」、「Your change was replaced」，後者依序顯示「Dinner」、「$30.00」、「Food & Dining」、「Brisbane」、「Your change was replaced」

#### Scenario: 圖示

- **WHEN** 在 iOS 和 Android 上看這張卡片
- **THEN** 「Your change was replaced」前面的圖示，iOS 上是 `exclamationmark.triangle.fill`，Android 上是 `warning`

#### Scenario: 不需要確認的支出

- **WHEN** 別支手機的事件只改了 Dinner 的標題和備註；或它看過你的 120.00 才把金額改成 90.00；Brisbane 另有一筆沒有人改過的 Taxi
- **THEN** 這些卡片都沒有「Your change was replaced」

#### Scenario: 現在的那一組又和你的相同

- **WHEN** Dinner 需要確認時，套用另一個看過 90.00、把金額那一組改回 12000 USD、Casey 付 12000、分攤依序是 Blake 4000、Taylor 4000、Casey 4000 的事件
- **THEN** Dinner 的卡片沒有「Your change was replaced」

#### Scenario: 垃圾桶

- **WHEN** Dinner 需要確認時把它移到垃圾桶，看 Brisbane 的 Deleted Expenses，再把它還原
- **THEN** Deleted Expenses 上 Dinner 的卡片沒有「Your change was replaced」；還原之後支出清單上它的卡片又有

#### Scenario: 重新啟動

- **WHEN** Dinner 需要確認時重新啟動 app
- **THEN** 支出清單和 Brisbane 的畫面上，Dinner 的卡片仍有「Your change was replaced」

### Requirement: LEDGER-152.4 需要確認的支出的明細最上面列出現在的和你的那一組

WHILE 一筆支出需要確認（sync），the mobile app SHALL 在它的明細最上面、支出的標題上方顯示標記的區塊，由上而下是：LEDGER-151.1 的圖示和「Your change was replaced」；「This expense was changed on another phone before your change reached it. Choose which version to keep.」；「CURRENT」和現在的那一組；「YOURS」和你的那一組；以及角色為 button、名稱為「Keep Current」和「Use Mine」的兩個按鈕（LEDGER-153.1、LEDGER-154.1）。每一組依序三行：全額，用那一組的幣別和手機地區的貨幣格式（LEDGER-40.2）；「Paid by <付款的人>」；「Split between <分攤的人>」；人依那一組裡的順序以「, 」隔開，是他現在的名稱，你的成員加上「 (You)」，前成員是他存著的名稱（LEDGER-66.6）。一組有兩筆以上的付款時，「Paid by」那一行每個人的名稱後面再接一個空格和他付的金額，格式和全額一樣，所以兩組只差在每個人付多少時也分得出來。一組的分攤不是照 LEDGER-6.1 依那一組的順序平分全額的結果時，「Split between」那一行每個人的名稱後面也接一個空格和他的份額，格式和全額一樣，所以兩組只差在每個人分多少時也分得出來；是平分的結果時只寫名稱。一組帶著這個 app 寫的分法時（sync 的 SYNC-435.1），這三行下面再一行說它的分法：By percentage 是「Split by percentage」，By amount 是「Split by amount」，By item 是「Split by item」；不帶分法，或帶著的不是這個 app 寫的分法時，沒有這一行，Equally 的一組也是這樣。兩組的每一行都相同時，也就是兩組只差在分法裡的數字、品項或 Left over 的設定，「YOURS」那一組下面、兩個按鈕上面再一行「Only the details of the split differ.」；有任何一行不同時沒有這一行。區塊下面是明細原本的內容，照現在的那一組顯示，「HOW IT WAS SPLIT」也是（LEDGER-288.3）；明細開著時支出變成需要確認，區塊不必重新打開就出現，不再需要確認時也不必重新打開就消失，套用的事件只換了金額那一組帶著的分法也一樣。支出不需要確認時沒有這個區塊；Trash 和 Deleted Expenses 的唯讀明細（LEDGER-78.5、LEDGER-242.2）也沒有。

#### Scenario: 金額不同

- **WHEN** 名字是「Taylor」，你把 Dinner 的金額改成 120.00，之後套用別支手機的 90.00，打開 Dinner 的明細
- **THEN** 由上而下依序是「Your change was replaced」、「This expense was changed on another phone before your change reached it. Choose which version to keep.」、「CURRENT」、「$90.00」、「Paid by Casey」、「Split between Blake, Taylor (You), Casey」、「YOURS」、「$120.00」、「Paid by Casey」、「Split between Blake, Taylor (You), Casey」、「Keep Current」、「Use Mine」，再來是「Dinner」、「$90.00」和明細其他的內容

#### Scenario: 金額相同，付款人和分攤不同

- **WHEN** 你把 Dinner 的付款人改成 Taylor（金額仍是 10001），之後套用別支手機沒看過它、把金額那一組改成 10001 USD、Casey 付 10001、分攤依序是 Blake 5001、Casey 5000 的事件
- **THEN** 「CURRENT」下面是「$100.01」、「Paid by Casey」、「Split between Blake, Casey」；「YOURS」下面是「$100.01」、「Paid by Taylor (You)」、「Split between Blake, Taylor (You), Casey」

#### Scenario: 幣別不同

- **WHEN** 你把 Dinner 的金額改成 120.00，之後套用別支手機沒看過它、把金額那一組改成 9000 JPY、Casey 付 9000、分攤依序是 Blake 3000、Taylor 3000、Casey 3000 的事件
- **THEN** 「CURRENT」下面的全額是「¥9,000」，「YOURS」下面的是「$120.00」

#### Scenario: 成員改了名或被移出

- **WHEN** Dinner 需要確認之後，把 Casey 改名為「Cass」，把 Blake 移出 Brisbane
- **THEN** 兩組都是「Paid by Cass」和「Split between Blake, Taylor (You), Cass」

#### Scenario: 明細開著時被蓋掉

- **WHEN** 你把 Dinner 的金額改成 120.00，Dinner 的明細開著時套用別支手機的 90.00
- **THEN** 不必重新打開，明細最上面就有這個區塊，下面的金額是「$90.00」

#### Scenario: 從群組的畫面打開

- **WHEN** Dinner 需要確認時，在 Brisbane 的畫面點它的卡片
- **THEN** 明細最上面有這個區塊

#### Scenario: 不需要確認的支出

- **WHEN** 打開沒有被蓋掉過的 Taxi 的明細
- **THEN** 沒有這個區塊，最上面是「Taxi」

#### Scenario: 唯讀明細

- **WHEN** Dinner 需要確認時把它移到垃圾桶，在 Brisbane 的 Deleted Expenses 點它的卡片
- **THEN** 唯讀明細最上面是「This expense is in Deleted Expenses.」，沒有這個區塊，也沒有「Keep Current」和「Use Mine」

#### Scenario: 兩位付款人，只差在每個人付多少

- **WHEN** 你把 Dinner 的付款改成依序是 Taylor 的 4001 和 Casey 的 6000（金額仍是 10001），之後套用別支手機沒看過它、把付款改成依序是 Taylor 的 6000 和 Casey 的 4001 的事件
- **THEN** 「CURRENT」下面是「$100.01」、「Paid by Taylor (You) $60.00, Casey $40.01」、「Split between Blake, Taylor (You), Casey」；「YOURS」下面是「$100.01」、「Paid by Taylor (You) $40.01, Casey $60.00」、「Split between Blake, Taylor (You), Casey」

#### Scenario: 只差在每個人分多少

- **WHEN** 你把 Dinner 的分法改成 By percentage，Blake 50、Taylor 25、Casey 25（金額仍是 10001），之後套用別支手機沒看過它、把金額那一組改成 10001 USD、Taylor 付 10001、分攤依序是 Blake 3334、Taylor 3334、Casey 3333 的事件
- **THEN** 「CURRENT」下面是「$100.01」、「Paid by Taylor (You)」、「Split between Blake, Taylor (You), Casey」，沒有第四行；「YOURS」下面是「$100.01」、「Paid by Casey」、「Split between Blake $50.01, Taylor (You) $25.00, Casey $25.00」、「Split by percentage」；沒有「Only the details of the split differ.」

#### Scenario: 只差在分法

- **WHEN** 你把平分給 Taylor 和 Casey 的 10000 USD 的 Lunch 的分法改成 By percentage，Taylor 50、Casey 50，之後套用別支手機沒看過它、把金額那一組改成金額、幣別、付款和分攤都一樣、帶著 By amount、Taylor 50、Casey 50 的分法的事件
- **THEN** 「CURRENT」下面是「$100.00」、「Paid by Casey」、「Split between Taylor (You), Casey」、「Split by amount」；「YOURS」下面的前三行相同，第四行是「Split by percentage」；沒有「Only the details of the split differ.」

#### Scenario: 只差在品項的名稱

- **WHEN** 你把 By item、「Wine」70.01 只給 Taylor、「Steak」30 只給 Casey 的 10001 USD 的 Dinner 的「Wine」改成「Red wine」，之後套用別支手機沒看過它、把「Steak」改成「Ribeye」的事件，它的金額、幣別、付款和分攤都一樣
- **THEN** 兩組都是「$100.01」、「Paid by Casey」、「Split between Taylor (You) $70.01, Casey $30.00」、「Split by item」；「YOURS」那一組下面是「Only the details of the split differ.」，再來是「Keep Current」和「Use Mine」；下面明細的 HOW IT WAS SPLIT 是「Wine」和「Ribeye」

#### Scenario: 一組是 Equally，一組沒有分法

- **WHEN** 你把 Dinner 的金額改成 120.00，之後套用別支手機沒看過它、把金額那一組改成 9000 USD、Casey 付 9000、分攤依序是 Blake 2000、Taylor 3000、Casey 4000、不帶分法的事件
- **THEN** 兩組都只有三行，沒有說分法的那一行

#### Scenario: 明細開著時不再需要確認

- **WHEN** 同樣只差在分法的 Lunch 需要確認，它的明細開著；這時套用別支手機之後把金額那一組改回和你的那一組一模一樣、帶著 By percentage、50 和 50 的分法的事件
- **THEN** 不必重新打開，標記的區塊就消失，沒有「Keep Current」和「Use Mine」；明細的 HOW IT WAS SPLIT 是「By percentage」

### Requirement: LEDGER-153.1 按 Keep Current 留下現在的那一組

WHEN 使用者在需要確認的支出的明細按「Keep Current」，the mobile app SHALL 不改這筆支出，讓它不再需要確認（SYNC-131.1）：存好之後明細仍開著，標記的區塊消失，其他內容不變，它在每個畫面的卡片都沒有標記那一行，重新啟動 app 之後也一樣；存好之前再按「Keep Current」或「Use Mine」都不再做一次；存不進本機資料時，跳出標題「Unable to Save Expense」、內容「Your expense could not be saved. Please try again.」的提示框，支出仍需要確認，本機資料和按之前一樣。支出的群組已封存時也照樣可以按。

#### Scenario: 按下

- **WHEN** Dinner 需要確認（現在的那一組是 $90.00 的，你的是 $120.00 的）時，在它的明細按「Keep Current」
- **THEN** 明細仍開著，最上面是「Dinner」和「$90.00」，沒有標記的區塊；返回之後，支出清單和 Brisbane 的畫面上 Dinner 的卡片都沒有「Your change was replaced」，卡片金額不變

#### Scenario: 重新啟動

- **WHEN** 按了「Keep Current」之後重新啟動 app
- **THEN** Dinner 的卡片和明細都沒有標記

#### Scenario: 存不進去

- **WHEN** 資料庫無法寫入時按「Keep Current」
- **THEN** 跳出「Unable to Save Expense」和「Your expense could not be saved. Please try again.」；明細仍有標記的區塊，兩個按鈕都可以再按；恢復後再按一次，區塊消失

#### Scenario: 封存的群組

- **WHEN** Dinner 需要確認時封存 Brisbane，在 Dinner 的明細按「Keep Current」
- **THEN** 區塊消失，Dinner 仍是 $90.00

### Requirement: LEDGER-154.1 按 Use Mine 把你的那一組再存一次

WHEN 使用者在需要確認的支出的明細按「Use Mine」，the mobile app SHALL 把這筆支出的金額、幣別、付款和分攤換成你的那一組，其他都不變（這支手機存著的分法照 LEDGER-288.3），當成一次新的修改存下（SYNC-132.1），讓它不再需要確認：存好之後明細仍開著，標記的區塊消失，明細、卡片、清單上方的總額和群組的金額都照這一組顯示；這是對這筆支出的一次寫入，最後修改時間是這時（LEDGER-120.1）；你的那一組裡有前成員時也照樣存下（GROUPS-66.1）；存好之前再按「Use Mine」或「Keep Current」都不再做一次，所以只存一次；存不進本機資料時，跳出 LEDGER-26.1 的提示框，支出仍需要確認，本機資料和按之前一樣。WHILE 支出的群組已封存，the mobile app SHALL 停用「Use Mine」，它不能按，按了也不儲存（LEDGER-67.2）。

#### Scenario: 按下

- **WHEN** 名字是「Taylor」，Dinner 需要確認（現在的那一組是 $90.00 的，你的是 $120.00 的）時，在它的明細按「Use Mine」
- **THEN** 明細仍開著，沒有標記的區塊，依序顯示「Dinner」、「$120.00」，「Your share」是「$40.00」，PAID BY 是「Casey」「$120.00」，SPLIT 是「Blake」「$40.00」、「Taylor (You)」「$40.00」、「Casey」「$40.00」；返回之後 Brisbane 的畫面上 Dinner 的卡片金額是「$120.00」，總額是「$120.00」，卡片沒有「Your change was replaced」

#### Scenario: 連按兩次

- **WHEN** 連按兩次「Use Mine」，第二次在存好之前
- **THEN** 只多一個待上傳的事件

#### Scenario: 最後修改時間

- **WHEN** Dinner 需要確認之後，手機的時鐘是 T+180000 時在 Brisbane 新增 Taxi，Brisbane 的畫面的排序是 Recently Edited；到了 T+240000，在 Dinner 的明細按「Use Mine」
- **THEN** 按之前卡片由上而下是 Taxi、Dinner；按之後是 Dinner、Taxi

#### Scenario: 你的那一組裡有前成員

- **WHEN** Dinner 需要確認之後，把 Blake 移出 Brisbane，再在 Dinner 的明細按「Use Mine」
- **THEN** 存下你的那一組，SPLIT 依序是「Blake」「$40.00」、「Taylor (You)」「$40.00」、「Casey」「$40.00」

#### Scenario: 存不進去

- **WHEN** 資料庫無法寫入時按「Use Mine」
- **THEN** 跳出「Unable to Save Expense」和「Your expense could not be saved. Please try again.」；明細仍有標記的區塊，金額仍是「$90.00」；恢復後再按一次，金額是「$120.00」，區塊消失

#### Scenario: 封存的群組

- **WHEN** Dinner 需要確認時封存 Brisbane，打開 Dinner 的明細
- **THEN** 標記的區塊仍在，「Use Mine」停用，按了沒有反應，Dinner 仍是 $90.00；「Keep Current」可以按。還原 Brisbane 之後「Use Mine」可以按

### Requirement: LEDGER-155.1 (manual) 手機上的標記

The mobile app SHALL 讓標記在手機上看得清楚、讀得出來：圖示是警示的顏色，文字是一般文字的顏色，所以不靠顏色也讀得出意思，淺色和深色外觀都一樣；系統字級最大時，卡片上的那一行和明細的區塊裡每一行都換行顯示完整的文字，不截斷也不重疊，兩個按鈕都按得到；VoiceOver 和 TalkBack 把卡片讀成一個按鈕並讀出「Your change was replaced」，在明細依序讀出區塊的每一行和兩個按鈕。

#### Scenario: 兩種外觀

- **WHEN** Dinner 需要確認，依序在淺色和深色外觀看 Brisbane 的畫面、支出清單和 Dinner 的明細
- **THEN** 圖示和「Your change was replaced」都看得清楚，圖示和文字的顏色不同；把手機調成灰階之後仍讀得出這是標記

#### Scenario: 最大的字級

- **WHEN** 把系統字級調到最大，看 Dinner 的卡片和明細
- **THEN** 卡片上「Your change was replaced」換行顯示完整；明細的區塊裡每一行都完整，「Keep Current」和「Use Mine」都在畫面上按得到

#### Scenario: 螢幕閱讀器

- **WHEN** 開著 VoiceOver 或 TalkBack 滑過 Dinner 的卡片，再打開它的明細一項一項滑
- **THEN** 卡片讀成一個按鈕，最後讀出「Your change was replaced」；明細依序讀出「Your change was replaced」、那句說明、「CURRENT」和它的三行、「YOURS」和它的三行，以及「Keep Current」和「Use Mine」兩個按鈕

### Requirement: LEDGER-156.1 可能重複的支出的卡片多一行標記

WHILE 一筆支出是可能重複的支出（sync），the mobile app SHALL 在它的每一張卡片上、分類那一行的下面多顯示一行標記：LEDGER-151.1 的圖示，後面是文字「Possible duplicate」；卡片的其他內容不變（LEDGER-33.5、LEDGER-65.4、GROUPS-61.7），螢幕閱讀器在日期之後讀出「Possible duplicate」，不讀圖示。這筆支出同時需要確認時（LEDGER-151.1），兩行都顯示，「Your change was replaced」那一行在上，螢幕閱讀器也依這個順序讀。它的對象的卡片不因此多這一行；不是可能重複的支出的卡片沒有這一行；垃圾桶裡的支出不是可能重複的支出，所以 Deleted Expenses 的卡片也沒有。

#### Scenario: 群組的畫面

- **WHEN** 名字是「Taylor」，Brisbane 是共同帳本，新增 Dinner 之後套用別支手機的 Supper 的第一個事件（sync）
- **THEN** Brisbane 的畫面上 Supper 的卡片依序顯示「Supper」、「$100.01」、「Food & Dining」、「Paid by Blake」、「Possible duplicate」；螢幕閱讀器讀出一個按鈕，依序是「Supper」、「$100.01」、「Food & Dining」、「Paid by Blake」、「Oct 30, 2026」和「Possible duplicate」。Dinner 的卡片沒有「Possible duplicate」

#### Scenario: 支出清單

- **WHEN** 同樣的情況下看支出清單
- **THEN** Supper 的卡片依序顯示「Supper」、「$50.00」、「Food & Dining」、「Brisbane」、「Possible duplicate」

#### Scenario: 類別的支出

- **WHEN** 同樣的情況下，在 Brisbane 的 Insights 按 Food & Dining 那一列；或在個人的 Insights 按 Food & Dining 那一列
- **THEN** 類別的支出（INSIGHTS-49.1）上 Supper 的卡片，前者依序顯示「Supper」、「$100.01」、「Food & Dining」、「Paid by Blake」、「Possible duplicate」，後者依序顯示「Supper」、「$50.00」、「Food & Dining」、「Brisbane」、「Possible duplicate」

#### Scenario: 圖示

- **WHEN** 在 iOS 和 Android 上看這張卡片
- **THEN** 「Possible duplicate」前面的圖示，iOS 上是 `exclamationmark.triangle.fill`，Android 上是 `warning`；Dinner 的卡片沒有圖示

#### Scenario: 自己記的那一筆比較晚

- **WHEN** 新增 Dinner 之後套用比較早的 Supper 的第一個事件
- **THEN** Dinner 的卡片有「Possible duplicate」，Supper 的卡片沒有

#### Scenario: 同時需要確認

- **WHEN** 新增 Dinner，把金額改成 120.00，套用比較早的 Supper 的第一個事件，它是 9000 USD（Blake 付 9000，分攤依序是 Blake 4500、Taylor 4500），再套用別支手機的 90.00
- **THEN** Brisbane 的畫面上 Dinner 的卡片依序顯示「Dinner」、「$90.00」、「Food & Dining」、「Paid by Casey」、「Your change was replaced」、「Possible duplicate」；螢幕閱讀器在「Oct 30, 2026」之後依序讀出「Your change was replaced」和「Possible duplicate」

#### Scenario: 垃圾桶

- **WHEN** Supper 是可能重複的支出時把它移到垃圾桶，看 Brisbane 的 Deleted Expenses，再把它還原
- **THEN** Deleted Expenses 上 Supper 的卡片沒有「Possible duplicate」；還原之後支出清單上它的卡片又有

#### Scenario: 重新啟動

- **WHEN** Supper 是可能重複的支出時重新啟動 app
- **THEN** 支出清單和 Brisbane 的畫面上，Supper 的卡片仍有「Possible duplicate」

### Requirement: LEDGER-157.1 可能重複的支出的明細最上面列出它的對象

WHILE 一筆支出是可能重複的支出（sync），the mobile app SHALL 在它的明細最上面、支出的標題上方顯示可能重複的區塊，由上而下是：LEDGER-151.1 的圖示和「Possible duplicate」；「Another expense in this group has the same amount and date. If they are the same expense, delete one of them.」；「OTHER EXPENSE」和對象的三行，依序是對象的標題、「Paid by <付款的人>」和「Split between <分攤的人>」，人的寫法和 LEDGER-152.4 一樣，名稱後面不接金額；以及角色為 button 的三個按鈕，依序是「View Other Expense」（LEDGER-158.1）、「Not a Duplicate」（LEDGER-159.1）和「Delete This Expense」（LEDGER-160.1）。這筆支出同時需要確認時，LEDGER-152.4 的區塊在最上面，這個區塊在它下面、支出的標題上方。區塊下面是明細原本的內容，不因此改變。明細開著時這筆支出變成可能重複的支出、不再是，或它的對象換成另一筆、對象的內容改了，區塊不必重新打開就跟著出現、消失或更新。不是可能重複的支出的明細沒有這個區塊，對象的明細不因此有；Trash 和 Deleted Expenses 的唯讀明細（LEDGER-78.5、LEDGER-242.2）也沒有。

#### Scenario: 區塊

- **WHEN** 名字是「Taylor」，新增 Dinner 之後套用別支手機的 Supper 的第一個事件，打開 Supper 的明細
- **THEN** 由上而下依序是「Possible duplicate」、「Another expense in this group has the same amount and date. If they are the same expense, delete one of them.」、「OTHER EXPENSE」、「Dinner」、「Paid by Casey」、「Split between Blake, Taylor (You), Casey」、「View Other Expense」、「Not a Duplicate」、「Delete This Expense」，再來是「Supper」、「$100.01」和明細其他的內容；「Possible duplicate」前面是 LEDGER-151.1 的圖示

#### Scenario: 對象的明細

- **WHEN** 同樣的情況下打開 Dinner 的明細
- **THEN** 沒有這個區塊，最上面是「Dinner」

#### Scenario: 自己記的那一筆比較晚

- **WHEN** 新增 Dinner 之後套用比較早的 Supper 的第一個事件，打開 Dinner 的明細
- **THEN** 區塊的「OTHER EXPENSE」下面是「Supper」、「Paid by Blake」、「Split between Blake, Taylor (You)」

#### Scenario: 對象改了，或成員改了名

- **WHEN** Supper 的明細開著時，把 Casey 改名為「Cass」，再套用別支手機把 Dinner 的標題改成「Team dinner」的事件
- **THEN** 不必重新打開，「OTHER EXPENSE」下面是「Team dinner」、「Paid by Cass」、「Split between Blake, Taylor (You), Cass」

#### Scenario: 明細開著時變成可能重複的支出

- **WHEN** 新增 Dinner 之後，套用別支手機的 Supper 的第一個事件，它是 9000 USD（Blake 付 9000，分攤依序是 Blake 4500、Taylor 4500），打開 Supper 的明細；這時套用 `T+150000/0/phone-b` 把 Dinner 的金額那一組改成 9000 的事件（別支手機的 90.00）
- **THEN** 原本沒有這個區塊；套用之後不必重新打開就有，「OTHER EXPENSE」下面是「Dinner」

#### Scenario: 明細開著時不再是可能重複的支出

- **WHEN** Supper 的明細開著時，套用說 Dinner 和 Supper 不是重複的事件（sync）；或套用永久刪除 Dinner 的事件
- **THEN** 區塊消失，最上面是「Supper」

#### Scenario: 不只一個對象

- **WHEN** 新增 Dinner，再新增一筆相同的 Brunch，套用別支手機的 Supper 的第一個事件，打開 Supper 的明細
- **THEN** 區塊只有一個，「OTHER EXPENSE」下面是「Dinner」

#### Scenario: 同時需要確認

- **WHEN** Dinner 同時需要確認，也是可能重複的支出（LEDGER-156.1 的情境），打開它的明細
- **THEN** 由上而下是「Your change was replaced」的區塊（到「Use Mine」為止）、「Possible duplicate」的區塊（到「Delete This Expense」為止），再來是「Dinner」

#### Scenario: 唯讀明細

- **WHEN** Supper 是可能重複的支出時把它移到垃圾桶，在 Brisbane 的 Deleted Expenses 點它的卡片
- **THEN** 唯讀明細最上面是「This expense is in Deleted Expenses.」，沒有這個區塊，也沒有那三個按鈕

### Requirement: LEDGER-158.1 按 View Other Expense 推入對象的明細

WHEN 使用者在可能重複的區塊按「View Other Expense」，the mobile app SHALL 在同一個分頁、這個明細的上面推入對象的明細（LEDGER-66.6），標題是「Expense」，網址和這個明細是同一種，換成對象的 ID：Expenses 分頁是 `/expenses/<對象的 ID>`，Groups 分頁是 `/groups/expenses/<對象的 ID>`，Settings 分頁是 `/settings/archived-groups/expenses/<對象的 ID>`；連按兩次也只推入一個，返回或按 Android 的返回鍵就回到原本的明細。這個按鈕不改任何資料，群組封存時也可以按。對象的明細和從別處打開的一樣：有「Edit」和「Expense actions」，它自己不是可能重複的支出時沒有區塊；在那裡選「Delete」（LEDGER-72.2）時，存好後返回的是原本的明細，那裡的區塊已經消失。

#### Scenario: Groups 分頁

- **WHEN** 在 Brisbane 的畫面點 Supper 的卡片，在它的明細按「View Other Expense」
- **THEN** 仍選中 Groups 分頁，Groups 分頁的堆疊由下而上是「Groups」、「Brisbane」、「Expense」和「Expense」，最上面的明細是 Dinner 的，網址是 `/groups/expenses/` 加上 Dinner 的 ID，沒有可能重複的區塊，標題列有「Edit」和「Expense actions」

#### Scenario: Expenses 分頁

- **WHEN** 在支出清單點 Supper 的卡片，在它的明細按「View Other Expense」
- **THEN** 仍選中 Expenses 分頁，最上面的明細是 Dinner 的，網址是 `/expenses/` 加上 Dinner 的 ID

#### Scenario: 返回

- **WHEN** 在 Dinner 的明細返回
- **THEN** 回到 Supper 的明細，區塊仍在；再返回就回到 Brisbane 的畫面

#### Scenario: 連按兩次

- **WHEN** 連按兩次「View Other Expense」
- **THEN** 只推入一個明細；返回一次就回到 Supper 的明細

#### Scenario: 刪掉對象

- **WHEN** 在這樣打開的 Dinner 的明細，從 Expense actions 選「Delete」
- **THEN** 沒有跳出確認；Dinner 移到垃圾桶，返回 Supper 的明細，畫面底部顯示「Deleted from Brisbane」；Supper 的明細沒有可能重複的區塊，Supper 仍是存著的支出，不在垃圾桶裡

#### Scenario: 封存的群組

- **WHEN** Supper 是可能重複的支出時封存 Brisbane，從 Archived Groups 打開 Brisbane 的畫面，點 Supper 的卡片，按「View Other Expense」
- **THEN** 在 Settings 分頁推入 `/settings/archived-groups/expenses/` 加上 Dinner 的 ID，明細照 LEDGER-67.2 是唯讀的

### Requirement: LEDGER-159.1 按 Not a Duplicate 記下這兩筆不是重複

WHEN 使用者在可能重複的支出的明細按「Not a Duplicate」，the mobile app SHALL 記下這筆支出和區塊顯示的對象不是重複（SYNC-203.1），兩筆支出都不改，也都不移到垃圾桶：存好之後明細仍開著，其他內容不變；這筆支出沒有別的對象時，區塊消失，它在每個畫面的卡片都沒有「Possible duplicate」那一行，重新啟動 app 之後也一樣；還有別的對象時，區塊留著，「OTHER EXPENSE」下面換成下一個對象。存好之前再按「Not a Duplicate」或「Delete This Expense」都不再做一次，所以只記一次；存不進本機資料時，跳出 LEDGER-26.1 的提示框，區塊仍在，本機資料和按之前一樣。WHILE 支出的群組已封存，the mobile app SHALL 停用「Not a Duplicate」，它不能按，按了也不儲存（LEDGER-67.2）；群組還原後可以按。

#### Scenario: 按下

- **WHEN** Supper 是可能重複的支出、對象是 Dinner 時，在 Supper 的明細按「Not a Duplicate」
- **THEN** 明細仍開著，最上面是「Supper」和「$100.01」，沒有可能重複的區塊；返回之後，支出清單和 Brisbane 的畫面上 Supper 的卡片都沒有「Possible duplicate」，Dinner 和 Supper 的卡片都還在，金額不變

#### Scenario: 重新啟動

- **WHEN** 按了「Not a Duplicate」之後重新啟動 app
- **THEN** Supper 的卡片和明細都沒有標記

#### Scenario: 還有別的對象

- **WHEN** 新增 Dinner，再新增一筆相同的 Brunch，套用別支手機的 Supper 的第一個事件，在 Supper 的明細按「Not a Duplicate」；之後再按一次
- **THEN** 第一次之後區塊仍在，「OTHER EXPENSE」下面是「Brunch」，Supper 的卡片仍有「Possible duplicate」；第二次之後區塊消失

#### Scenario: 連按兩次

- **WHEN** 連按兩次「Not a Duplicate」，第二次在存好之前
- **THEN** 只多一個待上傳的事件

#### Scenario: 先按 Not a Duplicate，存好之前按 Delete This Expense

- **WHEN** 按「Not a Duplicate」，存好之前再按「Delete This Expense」
- **THEN** Supper 沒有移到垃圾桶，明細仍開著，區塊消失

#### Scenario: 存不進去

- **WHEN** 資料庫無法寫入時按「Not a Duplicate」
- **THEN** 跳出「Unable to Save Expense」和「Your expense could not be saved. Please try again.」；明細仍有可能重複的區塊，三個按鈕都可以再按；恢復後再按一次，區塊消失

#### Scenario: 封存的群組

- **WHEN** Supper 是可能重複的支出時封存 Brisbane，打開 Supper 的明細
- **THEN** 區塊仍在，「Not a Duplicate」和「Delete This Expense」都停用，按了沒有反應，沒有多出待上傳的事件，Supper 仍不在垃圾桶裡；「View Other Expense」可以按。還原 Brisbane 之後兩個都可以按

### Requirement: LEDGER-160.1 按 Delete This Expense 把這筆支出移到垃圾桶

WHEN 使用者在可能重複的支出的明細按「Delete This Expense」，the mobile app SHALL 做和在這個明細的 Expense actions 選「Delete」一樣的事（LEDGER-72.2），只對這個明細的這筆支出：不另外確認，把它移到垃圾桶（LEDGER-71.3），存好後返回推入這個明細的畫面，顯示 Undo 提示（LEDGER-73.3）；它的對象和別的支出都不動。存好之前再按一次，或在 Expense actions 選「Delete」，都只移一次、只返回一次；存好之前按「Not a Duplicate」不記下任何東西（SYNC-203.1）。存不進本機資料時，跳出 LEDGER-82.2 的提示框，明細仍開著，區塊仍在，這筆支出不在垃圾桶裡，本機資料和按之前一樣。按 Undo 還原之後，它又是可能重複的支出。WHILE 支出的群組已封存，the mobile app SHALL 停用「Delete This Expense」（LEDGER-67.2）。

#### Scenario: 按下

- **WHEN** Supper 是可能重複的支出、對象是 Dinner 時，在 Brisbane 的畫面點 Supper 的卡片，在它的明細按「Delete This Expense」
- **THEN** 沒有跳出確認；返回 Brisbane 的畫面，Groups 分頁的堆疊由下而上是「Groups」根畫面和「Brisbane」，畫面底部顯示「Deleted from Brisbane」；Brisbane 的畫面只有 Dinner 的卡片，它沒有「Possible duplicate」，畫面上沒有需要確認的筆數；Brisbane 的 Deleted Expenses 只有 Supper

#### Scenario: 只刪這一筆

- **WHEN** 新增 Dinner，再新增一筆相同的 Brunch，套用別支手機的 Supper 的第一個事件和 `T+150000/0/phone-c` 新增一筆相同的 Snack 的事件，在 Supper 的明細按「Delete This Expense」
- **THEN** 移到垃圾桶的只有 Supper；Dinner、Brunch 和 Snack 都還在 Brisbane 的畫面上，Snack 仍有「Possible duplicate」

#### Scenario: Undo

- **WHEN** 按了「Delete This Expense」之後按「Undo」
- **THEN** Supper 回到 Brisbane 的畫面，卡片又有「Possible duplicate」

#### Scenario: 連按兩次

- **WHEN** 連按兩次「Delete This Expense」，第二次在存好之前
- **THEN** 只返回一次，Supper 只移到垃圾桶一次，螢幕閱讀器只念一次「Supper deleted from Brisbane. Undo available.」

#### Scenario: 寫出的事件

- **WHEN** 按「Delete This Expense」
- **THEN** 只多一個待上傳的事件：Supper 的，只帶「在不在垃圾桶裡」（SYNC-24.1）

#### Scenario: 先按 Delete This Expense，存好之前按 Not a Duplicate

- **WHEN** 按「Delete This Expense」，存好之前再按「Not a Duplicate」
- **THEN** 存好後返回 Brisbane 的畫面，Supper 在垃圾桶裡；只多一個待上傳的事件，是把 Supper 移到垃圾桶的那一個；沒有跳出提示框

#### Scenario: 存不進去

- **WHEN** 資料庫無法寫入時按「Delete This Expense」
- **THEN** 跳出「Unable to Update Trash」和「Your change could not be saved. Please try again.」；明細仍開著，可能重複的區塊仍在，沒有 Undo 提示，Supper 不在垃圾桶裡，待上傳的事件沒有變多，本機資料和按之前一樣；恢復後再按一次，Supper 才移到垃圾桶，返回 Brisbane 的畫面

### Requirement: LEDGER-161.1 (manual) 手機上可能重複的標記

The mobile app SHALL 讓可能重複的標記在手機上看得清楚、讀得出來：圖示是警示的顏色，文字是一般文字的顏色，所以不靠顏色也讀得出意思，淺色和深色外觀都一樣；系統字級最大時，卡片上的那一行和明細的區塊裡每一行都顯示完整的文字，一行放不下時換行，不截斷也不重疊，三個按鈕都按得到；「Delete This Expense」是破壞性動作的樣式，不只靠顏色和另外兩個按鈕分開：它的文字說了它做什麼；VoiceOver 和 TalkBack 把卡片讀成一個按鈕並讀出「Possible duplicate」，在明細依序讀出區塊的每一行和三個按鈕。

#### Scenario: 兩種外觀

- **WHEN** Supper 是可能重複的支出，依序在淺色和深色外觀看 Brisbane 的畫面、支出清單和 Supper 的明細
- **THEN** 圖示和「Possible duplicate」都看得清楚，圖示和文字的顏色不同；把手機調成灰階之後仍讀得出這是標記，也分得出三個按鈕

#### Scenario: 最大的字級

- **WHEN** 把系統字級調到最大，看 Supper 的卡片和明細
- **THEN** 卡片上「Possible duplicate」顯示完整，一行放不下時換成兩行；明細的區塊裡每一行都完整，「View Other Expense」、「Not a Duplicate」和「Delete This Expense」都在畫面上按得到

#### Scenario: 螢幕閱讀器

- **WHEN** 開著 VoiceOver 或 TalkBack 滑過 Supper 的卡片，再打開它的明細一項一項滑
- **THEN** 卡片讀成一個按鈕，最後讀出「Possible duplicate」；明細依序讀出「Possible duplicate」、那句說明、「OTHER EXPENSE」和它的三行，以及三個按鈕

#### Scenario: 兩種標記都有

- **WHEN** 一筆支出同時需要確認，也是可能重複的支出，把系統字級調到最大看它的卡片和明細
- **THEN** 卡片上兩行標記都完整；明細的兩個區塊都完整，五個按鈕都按得到，捲動之後看得到明細原本的內容

### Requirement: LEDGER-220.1 唯讀副本的支出只能看

WHILE 支出的群組是唯讀副本（sync 的 SYNC-302.1），the mobile app SHALL 不管群組有沒有封存，都照封存群組的支出顯示它（LEDGER-67.2），只有文字不同：明細的金額下面是「Shared history」和「Payments and shares are preserved as read-only history.」，「Group」後面的「Status」是「Read-only copy」；「Edit」和「Expense actions」裡的「Delete」停用，它的卡片沒有 Delete：往左滑不露出「Delete」，也沒有「Delete expense」的輔助功能動作。它照常出現在支出清單、群組的畫面、Insights 和搜尋的結果裡。

#### Scenario: 明細

- **WHEN** Brisbane 成為唯讀副本之後，打開 Dinner 的明細
- **THEN** 金額下面是「Shared history」和「Payments and shares are preserved as read-only history.」，「Group」「Brisbane」後面是「Status」「Read-only copy」，Edit 停用；iOS 上 Expense actions 的「Delete」是停用的，Android 上 Expense actions 的 `more_vert` 停用

#### Scenario: 卡片

- **WHEN** Brisbane 成為唯讀副本
- **THEN** 支出清單和 Brisbane 的畫面上仍有 Dinner 的卡片，都沒有「Delete expense」的輔助功能動作

#### Scenario: 封存的唯讀副本

- **WHEN** 封存唯讀副本 Brisbane 之後，打開 Dinner 的明細
- **THEN** 「Status」仍是「Read-only copy」，那句話裡沒有「Restore this group before editing.」

### Requirement: LEDGER-221.1 修改唯讀副本的支出時擋下

IF 使用者在唯讀副本的支出的 Edit Expense 按 Save，THEN the mobile app SHALL 不儲存，跳出標題「Read-only Copy」、內容「This group is a read-only copy. Its expenses can't be changed.」的提示框，表單保持開啟並保留輸入；群組同時是封存的也一樣，不是 LEDGER-61.1 的那個提示框。

#### Scenario: 表單開著時成為唯讀副本

- **WHEN** Dinner 的 Edit Expense 開著時，Brisbane 成為唯讀副本；把標題改成「Supper」後按 Save
- **THEN** 跳出這個提示框，表單仍開著，標題是「Supper」；存著的 Dinner 沒有改變，沒有多的待上傳的事件

#### Scenario: 以網址打開

- **WHEN** Brisbane 成為唯讀副本之後，以 `/expenses/<Dinner 的 ID>/edit` 打開，把金額改成「120.00」後按 Save
- **THEN** 跳出這個提示框；存著的 Dinner 沒有改變

### Requirement: LEDGER-222.2 唯讀副本不能選來記帳，它在垃圾桶裡的支出不能還原

WHILE 群組是唯讀副本，the mobile app SHALL 不讓它出現在 Select Group（LEDGER-46.2）；以 `/expenses/new?groupId=<它的群組 ID>` 打開 New Expense 時，照封存群組的群組 ID 處理（LEDGER-52.3）；垃圾桶裡它的支出的唯讀明細上「Restore」停用（LEDGER-243.1），它的 Deleted Expenses 仍列出那筆支出（LEDGER-241.2）。

#### Scenario: Select Group

- **WHEN** 依序建立 Brisbane、Tokyo 和 Paris，Tokyo 成為唯讀副本；在 New Expense 打開 Select Group
- **THEN** 清單只有 Brisbane 和 Paris

#### Scenario: 以網址打開 New Expense

- **WHEN** 以 `/expenses/new?groupId=` 加上唯讀副本 Tokyo 的群組 ID 打開
- **THEN** 表單和封存 Tokyo 之後用同一個網址打開時一樣，沒有選著 Tokyo

#### Scenario: 垃圾桶

- **WHEN** Dinner 在垃圾桶裡時 Brisbane 成為唯讀副本；在 Brisbane 的 Deleted Expenses 點 Dinner 的卡片
- **THEN** 唯讀明細上「Restore」是停用的；Dinner 仍在垃圾桶裡，沒有多的待上傳的事件

### Requirement: LEDGER-230.5 支出的沒有套用的變更的區塊

The mobile app SHALL 在 Changes Not Applied（GROUPS-171.1）替事件指的是支出、原因不是結構的沒有套用的變更（sync）這樣顯示。事件帶著支出除了店家以外的六個單位時，不論有沒有另外帶店家，區塊的標題是「Expense not added」，內容是「YOU ENTERED」和事件帶的值。其他時候區塊的標題是「Expense change not applied」，內容先是「EXPENSE」和退回之後（SYNC-351.1）這支手機存著的這筆支出現在的標題，垃圾桶裡的也算，這支手機沒有這筆支出時沒有這兩行；再是「YOU ENTERED」和事件帶的值。事件帶的值只列事件改的單位，依這個順序：標題；金額那一組的三行，寫法和 LEDGER-152.4 的一組一樣，有兩筆以上的付款時名稱後面也接他付的金額，分攤不是平分的結果時名稱後面也接他的份額；日期，用手機地區的日期格式（LEDGER-30.2）；分類，是事件帶著的名稱；店家，是事件帶著的店名，不列地址，事件把店家改成沒有店家時是「No store」；備註，沒有備註時是「No note」；在不在垃圾桶裡，是的時候是「Deleted」，否的時候是「Restored」，新增支出的事件（上面說的那一種）不列這一行：沒有套用的變更都是共同帳本的，它的支出移到垃圾桶是進群組的 Deleted Expenses（LEDGER-241.2），不是 Trash。事件帶的金額那一組的幣別不支援（SYNC-7.2）或加總不對（SYNC-8.2）時，不列金額那一組的三行：原因是幣別或加總時是這樣，原因是裝置或時鐘、而那一組另外有這兩種問題時也一樣（SYNC-10.2）。永久刪除支出的事件沒有「YOU ENTERED」和它下面的值。成員改了名之後，「Paid by」和「Split between」跟著用現在的名稱。

#### Scenario: 新增的支出

- **WHEN** 名字是「Taylor」，Brisbane 是共同帳本，新增 Dinner，自己的事件不套用（sync），打開 Brisbane 的 Changes Not Applied
- **THEN** 區塊由上而下是「Expense not added」、時鐘的說明（GROUPS-171.1）、「YOU ENTERED」、「Dinner」、「$100.01」、「Paid by Casey」、「Split between Blake, Taylor (You), Casey」、「Oct 30, 2026」、「Food & Dining」、「No note」和「Dismiss」

#### Scenario: 改了金額

- **WHEN** 有 Lunch；把 Lunch 的金額改成「45.00」，自己的事件不套用
- **THEN** 區塊由上而下是「Expense change not applied」、時鐘的說明、「EXPENSE」、「Lunch」、「YOU ENTERED」、「$45.00」、「Paid by Casey」、「Split between Taylor (You), Casey」和「Dismiss」

#### Scenario: 改了標題和備註

- **WHEN** 有 Lunch；在 Edit Expense 把標題改成「Brunch」、備註改成「Window seat」，按 Save，自己的事件不套用
- **THEN** 「EXPENSE」下面是「Lunch」；「YOU ENTERED」下面依序是「Brunch」和「Window seat」

#### Scenario: 改了日期和分類

- **WHEN** 有 Lunch；在 Edit Expense 把日期改成 `2026-10-29`、分類改成 Shopping，按 Save，自己的事件不套用
- **THEN** 「YOU ENTERED」下面依序是「Oct 29, 2026」和「Shopping」

#### Scenario: 清掉備註

- **WHEN** 有 Lunch，它的備註是「Window seat」；在 Edit Expense 清掉備註，按 Save，自己的事件不套用
- **THEN** 「YOU ENTERED」下面是「No note」

#### Scenario: 改了店家

- **WHEN** 有 Lunch；在 Edit Expense 把分類改成 Shopping、店家選成 Starbucks Taipei 101（有地址和位置）、備註改成「Window seat」，按 Save，自己的事件不套用
- **THEN** 「YOU ENTERED」下面依序是「Shopping」、「Starbucks Taipei 101」和「Window seat」，沒有地址

#### Scenario: 拿掉店家

- **WHEN** 有 Lunch，別支手機替它選了店家 Starbucks Taipei 101；在 Edit Expense 選「No Store」，按 Save，自己的事件不套用
- **THEN** 區塊由上而下是「Expense change not applied」、時鐘的說明、「EXPENSE」、「Lunch」、「YOU ENTERED」、「No store」和「Dismiss」

#### Scenario: 新增有店家的支出

- **WHEN** 新增 Dinner 時選了店家 Night market stall，自己的事件不套用
- **THEN** 「YOU ENTERED」下面依序是「Dinner」、「$100.01」、「Paid by Casey」、「Split between Blake, Taylor (You), Casey」、「Oct 30, 2026」、「Food & Dining」、「Night market stall」和「No note」

#### Scenario: 移到垃圾桶和還原

- **WHEN** 有 Lunch；把 Lunch 移到垃圾桶，自己的事件不套用；或 Lunch 已經在垃圾桶裡（別支手機移的），在 Brisbane 的 Deleted Expenses 還原它，自己的事件不套用
- **THEN** 「EXPENSE」下面都是「Lunch」；「YOU ENTERED」下面分別是「Deleted」和「Restored」

#### Scenario: 成員改了名

- **WHEN** 新增 Dinner，自己的事件不套用之後，把 Casey 改名為「Cass」，打開 Changes Not Applied
- **THEN** 區塊裡是「Paid by Cass」和「Split between Blake, Taylor (You), Cass」

#### Scenario: 原因是幣別或加總

- **WHEN** 有 Lunch；套用兩個上傳的裝置 ID 是 `phone-a`、這支手機沒有寫過、改 Lunch 的標題和金額那一組的事件：一個標題是「Brunch」、幣別是 `XYZ`，另一個標題是「Late lunch」、金額是 3100 而分攤加總仍是 3000
- **THEN** 兩個區塊的「YOU ENTERED」下面各只有「Brunch」和「Late lunch」，沒有金額、「Paid by」和「Split between」；說明都是其他原因的那一句

#### Scenario: 原因是時鐘或裝置，金額那一組另外有問題

- **WHEN** 有 Lunch；套用兩個上傳的裝置 ID 是 `phone-a`、這支手機沒有寫過、改 Lunch 的標題和金額那一組的事件：一個標題是「Brunch」、幣別是 `XYZ`、時間戳記比收到時間晚一小時，原因是時鐘；另一個標題是「Late lunch」、金額是 3100 而分攤加總仍是 3000、時間戳記的裝置 ID 是 `phone-b`，原因是裝置
- **THEN** 兩個區塊的「YOU ENTERED」下面各只有「Brunch」和「Late lunch」，沒有金額、「Paid by」和「Split between」；前一個的說明是時鐘的那一句，後一個是其他原因的那一句

#### Scenario: 這支手機沒有這筆支出

- **WHEN** 套用一個上傳的裝置 ID 是 `phone-a`、時間戳記比收到時間晚一小時、只把一筆這支手機沒有的支出的標題改成「Brunch」的事件
- **THEN** 區塊由上而下是「Expense change not applied」、時鐘的說明、「YOU ENTERED」、「Brunch」和「Dismiss」，沒有「EXPENSE」

#### Scenario: 永久刪除支出的事件

- **WHEN** 有 Lunch；套用一個上傳的裝置 ID 是 `phone-a`、時間戳記比收到時間晚一小時、永久刪除 Lunch 的事件
- **THEN** 區塊由上而下是「Expense change not applied」、時鐘的說明、「EXPENSE」、「Lunch」和「Dismiss」；Lunch 還在支出清單

#### Scenario: 兩位付款人

- **WHEN** 有 Lunch；在 Edit Expense 把金額改成「100.01」，付款人改成 Taylor 和 Casey，「Taylor (You) paid」填「40.01」、「Casey paid」填「60」，按 Save，自己的事件不套用
- **THEN** 「YOU ENTERED」下面依序是「$100.01」、「Paid by Taylor (You) $40.01, Casey $60.00」和「Split between Taylor (You), Casey」

#### Scenario: 分攤不是平分

- **WHEN** 沒有套用的變更是把 Lunch 的金額那一組改成 10001 USD、Casey 付 10001、分攤依序是 Taylor 7001、Casey 3000 的事件
- **THEN** 「YOU ENTERED」下面依序是「$100.01」、「Paid by Casey」和「Split between Taylor (You) $70.01, Casey $30.00」

### Requirement: LEDGER-240.1 還沒上傳的支出的卡片顯示時鐘

WHILE 一筆共同帳本的支出還沒上傳，也就是這支手機有改這筆支出的待上傳的事件（sync 的 SYNC-21.1）——新增它、修改它、把它搬到別的分類（SYNC-25.1）、移到垃圾桶或還原它的事件——the mobile app SHALL 在它的每一張卡片上、標題的後面、卡片金額的前面顯示一個時鐘圖示：iOS 上是 SF Symbol `clock`，Android 上是 Material Symbol `schedule`；卡片的其他內容不變（LEDGER-33.5、LEDGER-65.4、GROUPS-61.7），螢幕閱讀器在日期之後、標記（LEDGER-151.1、LEDGER-156.1）之前讀出「Not sent yet」，不讀圖示。支出清單、群組的畫面、類別的支出（INSIGHTS-49.1）和 Deleted Expenses 的卡片都一樣。它的事件上傳得到 API 確認、這支手機不再有改它的待上傳的事件時（sync 的 SYNC-77.1），不必重新打開畫面，圖示就消失；重新啟動 app 之後、還沒上傳之前仍顯示。只改別的紀錄的待上傳的事件——分類、群組、成員的——不讓支出的卡片顯示它。個人支出、不是共同帳本的群組的支出和唯讀副本的支出（LEDGER-220.1）都沒有這個圖示：唯讀副本沒送出的變更寫在它的橫幅上（GROUPS-155.5）。這個 build 沒有設定 API 的網址時（sync 的 SYNC-93.1）也沒有：它的事件不是還沒送出，是從不送出。

#### Scenario: 群組的畫面和支出清單

- **WHEN** 名字是「Taylor」，Brisbane 是共同帳本；沒有網路時新增 Dinner
- **THEN** Brisbane 的畫面上 Dinner 的卡片依序顯示「Dinner」、時鐘、「$100.01」、「Food & Dining」、「Paid by Casey」，螢幕閱讀器讀出一個按鈕，依序是「Dinner」、「$100.01」、「Food & Dining」、「Paid by Casey」、「Oct 30, 2026」和「Not sent yet」；支出清單上它的卡片依序顯示「Dinner」、時鐘、「$33.34」、「Food & Dining」、「Brisbane」，螢幕閱讀器在「Oct 30, 2026」之後讀出「Not sent yet」

#### Scenario: 圖示

- **WHEN** 在 iOS 和 Android 上看這張卡片
- **THEN** 標題和卡片金額之間的圖示，iOS 上是 `clock`，Android 上是 `schedule`；螢幕閱讀器讀出的內容裡沒有圖示的名稱

#### Scenario: 上傳之後

- **WHEN** Brisbane 的畫面開著，新增 Dinner，API 還沒有回答它的上傳；之後 API 回答
- **THEN** 回答之前 Dinner 的卡片有時鐘；回答之後不必重新打開，時鐘就消失，螢幕閱讀器不再讀出「Not sent yet」

#### Scenario: 修改

- **WHEN** Dinner 已經上傳，卡片沒有時鐘；沒有網路時把它的標題改成「Supper」；之後網路恢復，把 app 留在背景再回來
- **THEN** 改了之後卡片有時鐘；回來之後沒有

#### Scenario: 垃圾桶

- **WHEN** Dinner 已經上傳；沒有網路時把它移到垃圾桶，看 Brisbane 的 Deleted Expenses；再把它還原，看支出清單
- **THEN** Deleted Expenses 上 Dinner 的卡片有時鐘；還原之後支出清單上它的卡片也有

#### Scenario: 類別的支出

- **WHEN** 沒有網路時新增 Dinner；在 Brisbane 的 Insights 按 Food & Dining 那一列，或在個人的 Insights 按 Food & Dining 那一列
- **THEN** 類別的支出上 Dinner 的卡片都有時鐘，螢幕閱讀器都讀出「Not sent yet」

#### Scenario: 和標記一起

- **WHEN** Supper 是可能重複的支出（LEDGER-156.1），已經上傳；沒有網路時替它加上備註
- **THEN** 卡片有時鐘和「Possible duplicate」那一行；螢幕閱讀器在「Oct 30, 2026」之後依序讀出「Not sent yet」和「Possible duplicate」

#### Scenario: 別的紀錄的事件

- **WHEN** Dinner 已經上傳；沒有網路時把 Brisbane 改名為「Brissie」，在它的 Members 加入 Dana
- **THEN** Dinner 的卡片沒有時鐘

#### Scenario: 個人支出和不是共同帳本的群組

- **WHEN** 沒有網路時新增個人支出 Coffee run，在不是共同帳本的 Tokyo 新增 Sushi
- **THEN** 兩張卡片都沒有時鐘，螢幕閱讀器都不讀出「Not sent yet」

#### Scenario: 沒有設定 API 的網址

- **WHEN** build 沒有設定 API 的網址，Brisbane 是共同帳本，新增 Dinner
- **THEN** Dinner 的事件待上傳；它的卡片沒有時鐘，螢幕閱讀器不讀出「Not sent yet」

#### Scenario: 唯讀副本

- **WHEN** Casey 的手機沒有網路時新增 Lunch；之後 Brisbane 成為唯讀副本
- **THEN** Lunch 的卡片沒有時鐘；Brisbane 的畫面寫著「1 change made on this phone was never sent to the group.」

#### Scenario: 重新啟動

- **WHEN** 沒有網路時新增 Dinner，重新啟動 app
- **THEN** 支出清單和 Brisbane 的畫面上，Dinner 的卡片仍有時鐘

### Requirement: LEDGER-245.1 New Expense 的分類跟著標題

WHILE New Expense 的分類還跟著標題，也就是這張表單還沒有照 LEDGER-246.1 選過分類，the mobile app SHALL 在標題每次改變時決定表單上的分類：標題對到商家（CATEGORIES-62.3），而且表單的空間有名稱和那個商家的預設分類相同（CATEGORIES-4.1 的比法）的未封存分類時，是那個分類；否則是標題沒有對到商家時的分類，也就是打開表單時的分類（LEDGER-14.3），表單的空間改變過時是照 LEDGER-51.2 換過的那一個，它在表單開著時被刪除（CATEGORIES-34.1）的話是表單的空間的 Uncategorized，被封存的話仍是它（LEDGER-17.5）；Edit Expense 的分類不跟著標題。

#### Scenario: 對到商家

- **WHEN** 第一次啟動後，在 New Expense 輸入標題「Netflix」
- **THEN** 分類按鈕是「Category, Entertainment」；輸入金額「15.99」後按 Add，支出存的是個人空間的 Entertainment 的 ID

#### Scenario: 一個字一個字打

- **WHEN** 標題依序是「U」、「Ub」、「Ube」、「Uber」、「Uber 」、「Uber E」、「Uber Eats」
- **THEN** 分類按鈕依序是 Food & Dining、Food & Dining、Food & Dining、Transportation、Transportation、Transportation、Food & Dining

#### Scenario: 標題改成對不到

- **WHEN** 輸入「Netflix」之後，把標題改成「Lunch」，或清空標題
- **THEN** 分類按鈕回到「Category, Food & Dining」

#### Scenario: 對不到的標題

- **WHEN** 輸入標題「Parents dinner」
- **THEN** 分類按鈕仍是「Category, Food & Dining」

#### Scenario: 預設分類改了名

- **WHEN** 在 Manage Categories 把 Entertainment 改名為「Fun」，再在 New Expense 輸入「Netflix」
- **THEN** 分類按鈕仍是「Category, Food & Dining」

#### Scenario: 預設分類封存或刪除了

- **WHEN** 封存有支出使用的 Entertainment，或刪除沒有支出使用的 Entertainment，再在 New Expense 輸入「Netflix」
- **THEN** 分類按鈕仍是「Category, Food & Dining」

#### Scenario: 名稱的大小寫不同

- **WHEN** 把 Entertainment 改名為「ENTERTAINMENT」，再在 New Expense 輸入「Netflix」
- **THEN** 分類按鈕是「Category, ENTERTAINMENT」

#### Scenario: 群組的分類

- **WHEN** 在 Brisbane 的畫面按「Add expense」，輸入標題「Uber」
- **THEN** 分類按鈕是「Category, Transportation」，存的是 Brisbane 的 Transportation 的 ID

#### Scenario: 換了空間

- **WHEN** Brisbane 的 Entertainment 改名為「Fun」；在 New Expense 輸入「Netflix」，打開開關選 Brisbane，再關掉開關
- **THEN** 分類按鈕依序是個人空間的 Entertainment、Brisbane 的 Food & Dining、個人空間的 Entertainment

#### Scenario: 打開表單時的分類被刪除

- **WHEN** 在 New Expense 輸入「Netflix」，分類按鈕是「Category, Entertainment」，從以網址 `/manage-categories` 打開的 Manage Categories 刪除 Food & Dining 後關閉它，再把標題改成「Lunch」
- **THEN** 刪除之後分類按鈕仍是「Category, Entertainment」；標題改成「Lunch」之後是「Category, Uncategorized」

#### Scenario: 打開表單時的分類被封存

- **WHEN** 有 Food & Dining 的支出；在 New Expense 輸入「Netflix」，從以網址打開的 Manage Categories 封存 Food & Dining 後關閉它，再把標題改成「Lunch」
- **THEN** 分類按鈕回到「Category, Food & Dining」，存檔後支出用的是已封存的 Food & Dining

#### Scenario: Edit Expense

- **WHEN** 打開 Food & Dining 的「Coffee run」的 Edit Expense，把標題改成「Netflix」
- **THEN** 分類按鈕仍是「Category, Food & Dining」；按 Save 後支出的分類仍是 Food & Dining

### Requirement: LEDGER-246.1 選過分類之後不再跟著標題

WHEN 使用者在 New Expense 的分類清單選了和表單上不同的分類，或從清單新增了分類（LEDGER-62.2），或表單上的分類被刪除而換成 Uncategorized（LEDGER-63.1），the mobile app SHALL 讓這張表單的分類從此不再跟著標題，表單的空間改變之後也一樣；打開清單後不選就關閉、選的是表單上已經選著的那一個，或在 New Category 按 Cancel，都不算選過。

#### Scenario: 選過之後改標題

- **WHEN** 在 New Expense 從清單選 Shopping，再輸入標題「Netflix」
- **THEN** 分類按鈕仍是「Category, Shopping」

#### Scenario: 改掉照標題帶的分類

- **WHEN** 輸入「Uber」，分類按鈕是「Category, Transportation」，從清單選 Travel，再把標題改成「Uber Eats」，然後清空標題
- **THEN** 分類按鈕一直是「Category, Travel」

#### Scenario: 從清單新增分類

- **WHEN** 從「+ Add New Category」新增「Gym」，再輸入標題「Netflix」
- **THEN** 分類按鈕仍是「Category, Gym」

#### Scenario: 選過之後換空間

- **WHEN** 從清單選 Shopping，輸入「Netflix」，再打開開關選 Brisbane
- **THEN** 分類按鈕是「Category, Shopping」，是 Brisbane 的 Shopping（LEDGER-51.2）

#### Scenario: 照標題帶的分類被刪除

- **WHEN** 在 New Expense 輸入「Netflix」，分類按鈕是「Category, Entertainment」，從以網址 `/manage-categories` 打開的 Manage Categories 刪除 Entertainment 後關閉它，再把標題改成「Uber」，然後改成「Lunch」
- **THEN** 刪除之後分類按鈕是「Category, Uncategorized」（LEDGER-63.1），之後一直是它；螢幕閱讀器沒有讀出「Category set to Uncategorized」

#### Scenario: 照標題帶的分類被刪除後換空間

- **WHEN** 在 New Expense 輸入「Netflix」，分類按鈕是「Category, Entertainment」，從分類清單刪除 Entertainment 後關閉清單，打開開關選 Brisbane，再把標題改成「Uber」，填好金額、付款人和分攤的人之後按 Add
- **THEN** 選了 Brisbane 之後分類按鈕是「Category, Uncategorized」，是 Brisbane 的 Uncategorized（LEDGER-51.2），標題改成「Uber」之後仍是它；螢幕閱讀器沒有讀出「Category set to Transportation」；支出存的是 Brisbane 的 Uncategorized 的 ID

#### Scenario: 沒有選就關閉清單

- **WHEN** 在 Android 上打開分類清單後不選就關閉它，再輸入「Netflix」
- **THEN** 分類按鈕是「Category, Entertainment」

#### Scenario: 選的是已經選著的那一個

- **WHEN** 在清單選表單上已經選著的 Food & Dining，再輸入「Netflix」
- **THEN** 分類按鈕是「Category, Entertainment」

#### Scenario: 新增分類時取消

- **WHEN** 從「+ Add New Category」輸入「Gym」後按 Cancel，再輸入「Netflix」
- **THEN** 分類按鈕是「Category, Entertainment」

### Requirement: LEDGER-247.1 跟著標題換分類時告訴螢幕閱讀器

WHEN 表單上的分類因為標題改變而換成另一個分類（LEDGER-245.1），the mobile app SHALL 請螢幕閱讀器讀出「Category set to <分類名稱>」，換回標題沒有對到商家時的分類時也一樣；標題改變而分類沒有換時不讀。

#### Scenario: 帶了分類

- **WHEN** 在 New Expense 輸入標題「Netflix」
- **THEN** 螢幕閱讀器讀出「Category set to Entertainment」一次

#### Scenario: 換回去

- **WHEN** 接著把標題改成「Lunch」
- **THEN** 螢幕閱讀器讀出「Category set to Food & Dining」

#### Scenario: 分類沒有換

- **WHEN** 輸入標題「Coffee run」，或在「Netflix」後面加字變成「Netflix Premium」
- **THEN** 螢幕閱讀器沒有再讀出「Category set to」開頭的話

#### Scenario: 選過分類之後

- **WHEN** 從清單選 Shopping 之後輸入「Netflix」
- **THEN** 螢幕閱讀器沒有讀出「Category set to」開頭的話

### Requirement: LEDGER-252.2 iOS 上支出表單的 Store 列

店家是一筆支出在哪家店花的：一個店名，可以再有地址和位置，位置是緯度和經度；店家是選填，沒有店家的支出和其他欄位都照舊。WHERE iOS，the mobile app SHALL 在支出表單金額欄位的下面、同一個區塊裡放標籤是「Store」的一列，它和表單的其他清單一樣是打開系統選單的一列（LEDGER-100.3）：右邊是表單上的店家的店名，沒有店家時是「None」，名稱是「Store, <店名>」或「Store, None」；表單上的店家有地址時，這一列下面是灰色的地址，最多兩行。打開 New Expense 時表單上沒有店家。Android 上的 Store 列見 LEDGER-273.1。

#### Scenario: New Expense

- **WHEN** iOS 上打開 New Expense
- **THEN** 金額欄位下面、同一個區塊裡是「Store, None」；沒有地址

#### Scenario: 有店家

- **WHEN** 選了店名「Starbucks」、地址「No. 68, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110」的店家
- **THEN** 這一列是「Store, Starbucks」，下面是灰色的地址

#### Scenario: 只有店名

- **WHEN** 店家只有店名「Night market stall」
- **THEN** 這一列是「Store, Night market stall」，下面沒有地址

### Requirement: LEDGER-253.3 Store 的選單列出最近用過的店家

WHEN 使用者按 Store 列，the mobile app SHALL 打開它的選單，iOS 上是系統選單，Android 上是 sheet（LEDGER-274.1），由上而下是：表單上的店家，只在它有店家、而選單列出的最近用過的店家的前 8 個裡沒有同名的時候；最近用過的店家的前 8 個；表單上有店家時是「No Store」；最後是「Search Stores…」。店家的選項顯示店名，和表單上的店家同名的那一項標成已選取。最近用過的店家，是這支手機存著、不在垃圾桶裡的支出的店家，個人支出和每個群組的支出都算：把這些支出照 Recently Edited 的順序（LEDGER-121.1）排，店名完全相同的算同一家，只出現一次，排在那個店名第一次出現的地方；它的地址和位置是這個店名的支出裡排在最前面、店家有位置的那一筆的，都沒有位置時是排在最前面那一筆的。選一個最近用過的店家，就把它連同地址和位置選為表單上的店家，標成已選取的同名的那一項也一樣（LEDGER-261.1）；選第一項，也就是只在前 8 個裡沒有同名時才有的表單上的店家，店家不變。

#### Scenario: 最近用過的店家

- **WHEN** 依序新增店家是 Din Tai Fung 的「Lunch」、Starbucks 的「Coffee」、Night market stall 的「Snack」，和店家又是 Din Tai Fung 的「Dinner」，再打開 New Expense 按 Store 列
- **THEN** 選單依序是 Din Tai Fung、Night market stall、Starbucks、「Search Stores…」，沒有「No Store」，沒有標成已選取的

#### Scenario: 群組支出的店家也算

- **WHEN** 新增 Brisbane 的 Dinner 時選了 Night market stall，再打開個人支出的 New Expense 按 Store 列
- **THEN** 選單有 Night market stall

#### Scenario: 同名的店家

- **WHEN** 依序新增店家是信義路的 Starbucks（有位置）的「Coffee」、店家是南京東路的 Starbucks（有位置）的「Latte」，和店家是只有店名「Starbucks」的「Tea」，再在 New Expense 選 Starbucks
- **THEN** 選單只有一個 Starbucks；表單上的店家是南京東路的 Starbucks，帶著它的地址和位置

#### Scenario: 改了支出也算用過

- **WHEN** 依序新增店家是 Starbucks 的「Coffee」和 Din Tai Fung 的「Lunch」，再修改 Coffee 的標題
- **THEN** 選單依序是 Starbucks、Din Tai Fung

#### Scenario: 垃圾桶裡的支出不算

- **WHEN** 把店家是 Starbucks 的唯一一筆支出移到垃圾桶
- **THEN** 選單沒有 Starbucks

#### Scenario: 最多 8 個

- **WHEN** 有 9 家不同店家的支出，打開 New Expense 按 Store 列
- **THEN** 選單只有最近的 8 家

#### Scenario: 表單上的店家

- **WHEN** 打開店家是 Starbucks 的「Coffee」的 Edit Expense，按 Store 列
- **THEN** Starbucks 標成已選取，倒數第二項是「No Store」；表單上的店家是最近用過的店家裡沒有的「Night market stall」時，它排在第一項，標成已選取

#### Scenario: 表單上的店家排在 8 個之後

- **WHEN** 依序新增店家是 Corner Deli 的「Sandwich」和 8 筆店家各不相同的支出，再打開 Sandwich 的 Edit Expense，按 Store 列
- **THEN** 第一項是 Corner Deli，標成已選取，接著是最近的 8 家，然後是「No Store」和「Search Stores…」

### Requirement: LEDGER-254.1 用 Search Stores 找店家

WHEN 使用者在 Store 的選單選「Search Stores…」，the mobile app SHALL 在支出表單上面打開標題是「Store」的 sheet，標題列左邊是「Cancel」，右邊是「Done」；下面是名稱和提示文字都是「Search stores」的文字欄位，打開時是空的，取得焦點、鍵盤出現。欄位的文字去掉頭尾空白後是空的時，Done 停用，欄位下面由上而下列出最近用過的店家（LEDGER-253.3）的前 12 個，每個一列，是按鈕，顯示店名，有地址時下面是灰色的地址，名稱是「<店名>」或「<店名>, <地址>」。按一列就把那個店家連同地址和位置選為表單上的店家，關閉 Store，回到表單。按 Done 或鍵盤上的 return 鍵，就把店名是欄位文字去掉頭尾空白、沒有地址也沒有位置的店家選為表單上的店家，關閉 Store；文字是空的時按 return 鍵和按 Cancel 一樣。按 Cancel 或 iOS 上往下滑關閉 Store，回到表單，表單上的店家不變。

#### Scenario: 打開 Store

- **WHEN** iOS 上在 New Expense 按 Store 列，選「Search Stores…」
- **THEN** 打開標題「Store」的 sheet，左邊是「Cancel」，右邊是停用的「Done」；「Search stores」取得焦點

#### Scenario: 最多 12 個

- **WHEN** 有 13 家不同店家的支出，打開 Store
- **THEN** 只列出最近的 12 家

#### Scenario: 選最近用過的店家

- **WHEN** 按 Din Tai Fung 那一列
- **THEN** Store 關閉；Store 列是「Store, Din Tai Fung」，下面是它的地址；存檔後支出的店家是 Din Tai Fung，帶著它的地址和位置

#### Scenario: Done 和 return 鍵

- **WHEN** 輸入「 Night market stall 」後按 Done；或輸入後按鍵盤上的 return 鍵
- **THEN** Store 關閉；Store 列是「Store, Night market stall」，沒有地址；存檔後支出的店家只有店名，沒有地址和位置

#### Scenario: 空的時候按 return 鍵

- **WHEN** 表單上的店家是 Starbucks，打開 Store 後什麼都沒輸入就按 return 鍵
- **THEN** Store 關閉，店家仍是 Starbucks

#### Scenario: Cancel 和往下滑

- **WHEN** 表單上的店家是 Starbucks，打開 Store 輸入「Din」後按 Cancel；或打開 Store 後往下滑
- **THEN** 回到表單，店家仍是 Starbucks

### Requirement: LEDGER-255.2 輸入文字時列出對到的最近用過的店家、地圖的搜尋結果和輸入的文字

WHILE Store 的欄位的文字去掉頭尾空白後不是空的，the mobile app SHALL 在欄位下面由上而下列出這些按鈕：店名包含這段文字（不分大小寫）的最近用過的店家，在所有最近用過的店家裡照 LEDGER-253.3 的順序取前 3 個，不只看前 12 個；地圖的搜尋結果（LEDGER-256.2），照地圖給的順序，最多 6 個，每個一列，顯示它的名稱，有地址時下面是灰色的地址，名稱是「<名稱>」或「<名稱>, <地址>」；最後是名稱是「Use “<文字>”」的一列，文字是去掉頭尾空白之後的，但這段文字和上面列出的某個店名或地圖結果的名稱相同（不分大小寫）時沒有這一列。地圖的結果的名稱和地址，列出的和選的都是拿掉 sync 的 SYNC-468.1 不收的字元之後的文字，換行和 tab 也拿掉，其他字元和它們的順序不變，和使用者貼上的文字一樣（shell 的 SHELL-76.1）：拿掉之後地址是空的，就當那個結果沒有地址；拿掉之後名稱去掉頭尾空白是空的，就和地圖給的地點沒有名稱時一樣，名稱是拿去搜尋的文字。按地圖的一個結果，就把店名、地址和位置都是那個結果的店家選為表單上的店家，結果沒有地址時店家只有店名和位置；按「Use “<文字>”」和按 Done 一樣（LEDGER-254.1）；按對到的最近用過的店家照 LEDGER-254.1。選了之後都關閉 Store，回到表單。

#### Scenario: 輸入文字

- **WHEN** 有 Starbucks 和 Din Tai Fung 的支出，在 Store 輸入「 star 」，地圖找到 Starbucks Taipei 101 和 Starbucks Xinyi A11
- **THEN** 依序是 Starbucks（最近用過的）、Starbucks Taipei 101、Starbucks Xinyi A11、「Use “star”」；沒有 Din Tai Fung

#### Scenario: 輸入的文字就是列出的店名

- **WHEN** 有 Starbucks 的支出，輸入「starbucks」
- **THEN** 只列出 Starbucks，沒有「Use “starbucks”」

#### Scenario: 用輸入的文字

- **WHEN** 輸入「Night market stall」後按「Use “Night market stall”」
- **THEN** 和輸入後按 Done 一樣

#### Scenario: 選地圖的結果

- **WHEN** 按地圖的結果 Starbucks Taipei 101，地址「No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110」，位置是緯度 25.033964、經度 121.564468
- **THEN** Store 關閉；Store 列是「Store, Starbucks Taipei 101」，下面是這個地址；存檔後支出的店家有這個店名、地址和位置

#### Scenario: 地圖的結果沒有地址

- **WHEN** 按地圖的結果 Elephant Mountain，沒有地址，位置是緯度 25.027222、經度 121.576944
- **THEN** 那一列只顯示名稱；Store 列下面沒有地址；存檔後支出的店家有這個店名和位置，沒有地址

#### Scenario: 地圖的結果帶著控制字元

- **WHEN** 在 Store 輸入「star」，地圖找到的結果名稱是 `Star` 接 NUL 再接 `bucks`、地址是 `No. 7` 接換行再接 `Xinyi Road`；按那個結果，存下支出
- **THEN** 那一列是「Starbucks」，下面是「No. 7Xinyi Road」；存下的支出的店名是「Starbucks」，地址是「No. 7Xinyi Road」

#### Scenario: 拿掉之後是空的

- **WHEN** 在 Store 輸入「star」，地圖找到的結果名稱是 `Starbucks` 接 tab、地址只有一個換行；或名稱只有一個 NUL 和一個 tab，地址是「Xinyi Road」；按那個結果，存下支出
- **THEN** 前一種，存下的店名是「Starbucks」，沒有地址；後一種，那一列是「star」，沒有「Use “star”」，存下的店名是「star」，地址是「Xinyi Road」

#### Scenario: 對到很多最近用過的店家

- **WHEN** 有 Starbucks、Star Bakery、Starlight Cafe 和 Five Stars 的支出，輸入「star」
- **THEN** 列出最近的 3 家，最後是「Use “star”」

#### Scenario: 對到排在 12 個之後的店家

- **WHEN** 依序有 Corner Deli 和 12 家其他店家的支出，Corner Deli 不在欄位空著時列出的 12 家裡，輸入「deli」
- **THEN** 列出 Corner Deli

#### Scenario: 地圖找到很多

- **WHEN** 地圖找到 8 個結果
- **THEN** 只列出前 6 個

#### Scenario: 清空文字

- **WHEN** 輸入「star」之後清空欄位，或只留下空白
- **THEN** 回到 LEDGER-254.1 的最近用過的店家，沒有「Use “”」，Done 停用

### Requirement: LEDGER-256.2 iOS 上什麼時候搜尋地圖，以哪裡為中心，列出哪一次的結果

WHERE iOS，WHEN Store 的欄位的文字停止改變 0.35 秒，而且去掉頭尾空白後至少有 2 個字，the mobile app SHALL 用去掉頭尾空白之後的文字搜尋 Apple 地圖上的地點一次：照 LEDGER-253.3 的 Recently Edited 順序，不在垃圾桶裡的支出中第一筆店家有位置的，以它的店家的位置為搜尋的中心，沒有這樣的支出就不給中心。一次搜尋的結果，只在它送出之後欄位的文字沒有再改過時才列出；在下一次列出的結果回來之前，仍列出上一次列出的結果；文字去掉頭尾空白後少於 2 個字時不列出任何地圖的結果。

#### Scenario: 打字中不搜尋

- **WHEN** 依序輸入「S」、「St」、「Sta」、「Star」，每次之間不到 0.35 秒，最後一次之後過了 0.35 秒
- **THEN** 只用「Star」搜尋一次

#### Scenario: 只有一個字

- **WHEN** 輸入「S」，過了 1 秒
- **THEN** 沒有搜尋，只有「Use “S”」和對到的最近用過的店家

#### Scenario: 搜尋的中心

- **WHEN** 依序新增店家是 Din Tai Fung（有位置，緯度 25.033493、經度 121.529961）的「Lunch」和店家是 Night market stall（只有店名）的「Snack」，再在 Store 輸入「coffee」
- **THEN** 以緯度 25.033493、經度 121.529961 為中心搜尋「coffee」

#### Scenario: 垃圾桶裡的支出

- **WHEN** 依序新增店家是 Din Tai Fung（緯度 25.033493、經度 121.529961）的「Lunch」和店家是信義路的 Starbucks（緯度 25.032726、經度 121.568524）的「Coffee」，把 Coffee 移到垃圾桶，再在 Store 輸入「coffee」
- **THEN** 以緯度 25.033493、經度 121.529961 為中心搜尋「coffee」

#### Scenario: 沒有有位置的店家

- **WHEN** 第一次啟動後，在 Store 輸入「coffee」
- **THEN** 搜尋「coffee」，不給中心

#### Scenario: 文字改了之後才回來

- **WHEN** 「Sta」的結果列著 Starbucks Xinyi A11；輸入「Star」等搜尋送出，再改成「Starbucks」；「Star」的結果在「Starbucks」的搜尋送出之前回來，「Starbucks」的結果之後才回來
- **THEN** 「Star」的結果一直沒有列出：「Starbucks」的結果回來之前列著 Starbucks Xinyi A11，之後列著「Starbucks」的結果

#### Scenario: 早送出的晚回來

- **WHEN** 輸入「Star」等搜尋送出，再改成「Starbucks」等搜尋送出；「Starbucks」的結果先回來，「Star」的結果之後才回來
- **THEN** 一直列出的是「Starbucks」的結果

### Requirement: LEDGER-257.1 地圖搜尋失敗時照常選店家

IF 地圖的搜尋失敗，包括沒有網路，THEN the mobile app SHALL 不跳出提示框；搜尋送出之後欄位的文字沒有再改過時，不再列出任何地圖的結果，之前列出的也不列；對到的最近用過的店家和「Use “<文字>”」照常列出，照常可以選，Done 照常可以按。

#### Scenario: 沒有網路

- **WHEN** 有 Starbucks 的支出，手機沒有網路，在 Store 輸入「star」，搜尋失敗
- **THEN** 列出 Starbucks 和「Use “star”」，沒有提示框；按 Starbucks 照常選它

#### Scenario: 之前列著結果

- **WHEN** 「coffee」的結果列著 Starbucks Taipei 101，改成「coffee shop」後搜尋失敗
- **THEN** 只列出「Use “coffee shop”」，沒有 Starbucks Taipei 101

### Requirement: LEDGER-258.1 選店家不要求定位權限

The mobile app SHALL NOT 為了選店家要求定位權限：搜尋地圖不用手機的位置，app 不帶定位的程式庫，也不宣告要用定位。

#### Scenario: app 的設定

- **WHEN** 讀 app 的設定和相依的套件
- **THEN** 沒有 iOS 的定位用途說明，也沒有定位的程式庫

#### Scenario: Android 的權限

- **WHEN** 讀 app 的設定裡 Android 宣告要用的權限
- **THEN** 沒有 `ACCESS_FINE_LOCATION`、`ACCESS_COARSE_LOCATION` 和 `ACCESS_BACKGROUND_LOCATION`

### Requirement: LEDGER-259.1 選 No Store 拿掉店家

WHEN 使用者在 Store 的選單選「No Store」，the mobile app SHALL 拿掉表單上的店家，Store 列回到「Store, None」，下面沒有地址；存檔後這筆支出沒有店家：沒有店名，也沒有地址和位置，個人支出和群組支出都一樣。

#### Scenario: 拿掉

- **WHEN** 打開店家是 Starbucks Taipei 101 的「Coffee」的 Edit Expense，選「No Store」後按 Save
- **THEN** 選了之後 Store 列是「Store, None」，選單沒有「No Store」；Coffee 的明細沒有店家，存著的支出沒有店名、地址和位置

#### Scenario: 群組支出

- **WHEN** 同樣拿掉 Brisbane 的 Dinner 的店家 Starbucks Taipei 101
- **THEN** 存著的 Dinner 沒有店名、地址和位置

### Requirement: LEDGER-260.1 選店家不改標題和分類

WHEN 使用者選了店家或拿掉店家，the mobile app SHALL 不改表單上的標題和分類；店家和標題是兩個各自獨立的欄位，New Expense 的分類照舊跟著標題（LEDGER-245.1），不跟著店名，選了店家之後也一樣。

#### Scenario: 標題是空的

- **WHEN** 在 New Expense 選了地圖的結果 Starbucks Taipei 101
- **THEN** 標題仍是空的，分類仍是「Category, Food & Dining」

#### Scenario: 店名對到商家

- **WHEN** 在 New Expense 輸入標題「Lunch」，再選只有店名的「Netflix」
- **THEN** 標題仍是「Lunch」，分類仍是「Category, Food & Dining」，螢幕閱讀器沒有讀出「Category set to」開頭的話

#### Scenario: 先選店家再輸入標題

- **WHEN** 在 New Expense 先選了只有店名的「Night market stall」，再輸入標題「Netflix」
- **THEN** 分類跟著標題變成 Netflix 對到的分類（LEDGER-245.1）

### Requirement: LEDGER-261.1 店家也是表單的欄位

The mobile app SHALL 讓表單上的店家和打開表單時不同，也就是有和沒有不同，或店名、地址、位置任何一個不同，都算表單有變更（LEDGER-20.1、LEDGER-23.1、LEDGER-24.1）；按 Discard 放棄時支出存著的店家不變；支出儲存中 Store 列停用（LEDGER-25.1）。

#### Scenario: 只改了店家

- **WHEN** 打開「Coffee」的 Edit Expense，只選了店家 Starbucks
- **THEN** Save 可以按；按 Cancel 時跳出「Discard Changes?」；按 Discard 之後 Coffee 的明細沒有店家

#### Scenario: 拿掉再選回同一家

- **WHEN** 打開店家是 Starbucks 的「Coffee」的 Edit Expense，選「No Store」，再從選單選回同一家 Starbucks
- **THEN** Save 停用；按 Cancel 時表單直接關閉

#### Scenario: 只有位置不同

- **WHEN** 「Coffee」和較晚改過的「Latte」的店家都是 Starbucks、地址相同、位置不同；打開 Coffee 的 Edit Expense，從選單選 Starbucks
- **THEN** 表單上的店家換成 Latte 的位置，Save 可以按

#### Scenario: 儲存中

- **WHEN** 選了店家後按 Add，儲存還沒完成
- **THEN** Store 列停用

### Requirement: LEDGER-262.2 存下支出的店家

WHEN 使用者按 Add 或 Save，the mobile app SHALL 把表單上的店家和支出一起存在本機資料，iOS 和 Android、個人支出和群組支出都一樣，重新啟動 app 後還在；打開 Edit Expense 時，Store 列是這筆支出存著的店家（LEDGER-252.2、LEDGER-273.1）。

#### Scenario: 新增

- **WHEN** 在 New Expense 輸入「Coffee」和「5.00」，選地圖的結果 Starbucks Taipei 101 後按 Add，再重新啟動 app
- **THEN** 打開 Coffee 的 Edit Expense，Store 列是「Store, Starbucks Taipei 101」，下面是它的地址

#### Scenario: 群組支出

- **WHEN** 新增 Brisbane 的 Dinner 時選了只有店名的「Night market stall」
- **THEN** 打開 Dinner 的 Edit Expense，Store 列是「Store, Night market stall」

#### Scenario: 只改別的欄位

- **WHEN** 打開店家是 Starbucks 的「Coffee」的 Edit Expense，只把金額改成「6.00」後按 Save
- **THEN** Coffee 的店家仍是 Starbucks，地址和位置都不變

#### Scenario: Android

- **WHEN** Android 上在 New Expense 輸入「Coffee」和「5.00」，選只有店名的「Night market stall」後按 Add，再重新啟動 app
- **THEN** 打開 Coffee 的 Edit Expense，Store 列是「Store, Night market stall」

#### Scenario: Android 上只改別的欄位

- **WHEN** Android 上打開店家是從 iPhone 來的 Starbucks Taipei 101（有地址和位置）的「Coffee run」的 Edit Expense，只改金額後按 Save
- **THEN** Coffee run 的店名、地址和位置都不變

### Requirement: LEDGER-263.1 明細顯示店家

WHERE iOS，the mobile app SHALL 在有店家的支出的明細上，分類的標籤下面放店家的卡片：一列左邊是「Store」，右邊是強調色的「<店名> ›」，有地址時這一列下面是灰色的地址；「<店名> ›」是連結，螢幕閱讀器讀成「Open <店名> in Maps」。群組支出的明細也一樣，卡片在分類的標籤和「YOUR POSITION」之間；Trash 和 Deleted Expenses 的唯讀明細（LEDGER-78.5、LEDGER-242.2）也有，連結一樣能按。沒有店家的支出的明細沒有這張卡片。

#### Scenario: 有地址

- **WHEN** 打開店家是 Starbucks Taipei 101 的「Coffee」的明細，分類是 Food & Dining，備註是「Oat milk」
- **THEN** 依序顯示「Coffee」、「$5.00」、日期、「Food & Dining」、「Store」、「Starbucks Taipei 101 ›」、「No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110」、「NOTE」、「Oat milk」；「Starbucks Taipei 101 ›」是連結「Open Starbucks Taipei 101 in Maps」

#### Scenario: 只有店名

- **WHEN** 打開店家只有店名「Night market stall」的支出的明細
- **THEN** 分類的標籤下面是「Store」和「Night market stall ›」，沒有地址

#### Scenario: 群組支出

- **WHEN** 打開店家是 Night market stall 的 Brisbane 的 Dinner 的明細
- **THEN** 「Food & Dining」和「YOUR POSITION」之間是「Store」和「Night market stall ›」

#### Scenario: 唯讀明細

- **WHEN** 把店家是 Starbucks Taipei 101 的「Coffee」移到垃圾桶，在 Trash 打開它
- **THEN** 唯讀明細有同樣的卡片，連結一樣能按（LEDGER-264.4、LEDGER-269.2）

#### Scenario: 沒有店家

- **WHEN** 打開沒有店家的支出的明細
- **THEN** 沒有店家的卡片，沒有「Store」

### Requirement: LEDGER-264.4 iOS 上不顯示地點卡片時打開地圖 App

WHERE iOS，WHEN 使用者按明細上店家的連結或小地圖（LEDGER-267.1），而這一次不顯示地點卡片（LEDGER-269.2），the mobile app SHALL 打開 Apple 地圖的網址一次：店家有位置時是 `https://maps.apple.com/?q=<店名>&ll=<緯度>,<經度>`，到那個位置；沒有位置時是 `https://maps.apple.com/?q=<店名>`，用店名搜尋。店名照 URL 的規則編碼，緯度和經度是存著的數字。不顯示地點卡片的時候是：店家沒有位置，或這支 iPhone 不能顯示地點卡片（iOS 18 之前），這兩種都不搜尋地圖，直接打開網址；店家有位置，而找卡片的搜尋失敗（包括沒有網路）、找到的地點都離店家的位置超過 150 公尺，或系統沒有顯示卡片。找卡片的搜尋回來時，要是明細已經不是最上面的畫面，或這筆支出存著的店家已經不是按的時候的那一個，照 LEDGER-269.2 什麼都不做，也不打開網址：搜尋失敗、找到的地點都太遠時也一樣。Android 上按明細上的店家見 LEDGER-277.1。

#### Scenario: 有位置

- **WHEN** 按店家是 Starbucks Taipei 101（緯度 25.033964、經度 121.564468）的支出的明細上的店家，地圖在那附近找不到 Starbucks Taipei 101
- **THEN** 打開 `https://maps.apple.com/?q=Starbucks%20Taipei%20101&ll=25.033964,121.564468`

#### Scenario: 沒有位置

- **WHEN** 按店家只有店名「Ben & Jerry's」的支出的明細上的店家
- **THEN** 不搜尋地圖，打開 `https://maps.apple.com/?q=Ben%20%26%20Jerry's`

#### Scenario: iOS 18 之前

- **WHEN** 在 iOS 17 的 iPhone 上按 Starbucks Taipei 101 的明細上的店家或小地圖
- **THEN** 不搜尋地圖，打開 `https://maps.apple.com/?q=Starbucks%20Taipei%20101&ll=25.033964,121.564468`

#### Scenario: 沒有網路

- **WHEN** 手機沒有網路，按 Starbucks Taipei 101 的明細上的店家，找卡片的搜尋失敗
- **THEN** 打開 `https://maps.apple.com/?q=Starbucks%20Taipei%20101&ll=25.033964,121.564468`，沒有提示框

#### Scenario: 卡片沒有出現

- **WHEN** 地圖在店家的位置找到 Starbucks Taipei 101，系統卻沒有顯示它的卡片
- **THEN** 打開 `https://maps.apple.com/?q=Starbucks%20Taipei%20101&ll=25.033964,121.564468`

### Requirement: LEDGER-265.2 共同帳本的支出的店家同步給其他成員

WHILE 支出屬於共同帳本（sync），the mobile app SHALL 讓它的店家和它的其他欄位一樣同步給這個共同帳本的其他成員，iOS 和 Android 都一樣：新增時選的店家寫進這筆支出的第一個事件（sync 的 SYNC-22.3），修改時換了或拿掉了店家就寫進那次存檔的事件（SYNC-23.5），群組變成共同帳本之前就有的店家在它變成共同帳本時記下（SYNC-410.1），這支手機的快照都帶著；店名、地址和位置在事件的內容裡，和其他內容一起加密之後才上傳（SYNC-67.1），API 看不到。其他成員的手機收到之後，這筆支出的明細（LEDGER-263.1、LEDGER-276.1）、Edit Expense 的 Store 列（LEDGER-252.2、LEDGER-273.1）和最近用過的店家（LEDGER-253.3）顯示的就是它（SYNC-390.3），別支手機拿掉店家之後就沒有店家。兩支手機各自改了同一筆支出的店家時，每支手機留下的都是比較晚改的那一個，店名、地址和位置都是它的（SYNC-386.1），沒有提示。支出的店家還不同步的 app 記下、還沒送出的店家和拿掉店家的修改，同步時在上傳之前連同當時的時間戳記送出，和別支手機的店家比先後，比較晚的留下（SYNC-411.1）。個人支出和不是共同帳本的群組的支出，店家只存在這支手機，不寫事件。

#### Scenario: 新增有店家的群組支出

- **WHEN** Brisbane 是共同帳本，新增 Dinner 時選了店家 Night market stall
- **THEN** 寫出的第一個事件帶著七個單位，店家是 Night market stall；Dinner 的明細有 Night market stall

#### Scenario: 其他成員新增的支出

- **WHEN** iOS 上套用別支手機新增的 Lunch 的第一個事件，它帶著店家 Starbucks Taipei 101，連同地址和位置
- **THEN** Lunch 的明細在「Food & Dining」和「YOUR POSITION」之間有「Store」、「Starbucks Taipei 101 ›」和「No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110」

#### Scenario: Android 上其他成員選的店家

- **WHEN** Android 上有 Dinner；套用別支手機把 Dinner 的店家改成 Starbucks Taipei 101（有地址和位置）的事件
- **THEN** Dinner 的明細有店家的卡片，是「Store」、「Starbucks Taipei 101」和它的地址，按了打開 `geo:25.033964,121.564468?q=25.033964,121.564468(Starbucks%20Taipei%20101)`；Dinner 的 Edit Expense 是「Store, Starbucks Taipei 101」，下面是它的地址

#### Scenario: Android 上換掉和拿掉店家

- **WHEN** Android 上在 Dinner 的 Edit Expense 把店家換成只有店名的 Night market stall 後按 Save，再打開一次選「No Store」後按 Save
- **THEN** 第一次寫出的事件只帶店家，值是 Night market stall；第二次寫出的事件只帶店家，值是沒有店家

#### Scenario: 其他成員拿掉店家

- **WHEN** Dinner 的店家是 Starbucks Taipei 101；套用別支手機比較晚、把 Dinner 的店家改成沒有店家的事件
- **THEN** Dinner 的明細沒有店家的卡片，它的 Edit Expense 是「Store, None」

#### Scenario: 個人支出

- **WHEN** Brisbane 是共同帳本；新增個人支出「Coffee」時選了店家 Starbucks Taipei 101，之後換成 Night market stall
- **THEN** 兩次都沒有寫出事件

### Requirement: LEDGER-266.2 (manual) 手機上選店家和打開地圖

WHILE 使用者在 iPhone 上選店家和打開地圖，the mobile app SHALL 照 LEDGER-252.2 到 LEDGER-264.4 運作：Store 的選單是系統選單，搜尋找得到附近的店家，不跳出定位權限的提示框，沒有網路時照常可以用輸入的文字，明細上店家的連結按著時變淡，按了在 iOS 18 以上顯示那家店的地點卡片（LEDGER-269.2），在之前的 iOS 打開地圖 App 到那家店（LEDGER-264.4）。

#### Scenario: 一次走完

- **WHEN** 在 iPhone 上從沒給過 app 定位權限，在 New Expense 按 Store 列選「Search Stores…」，輸入一家附近的連鎖店，選地圖的一個結果後存檔，再打開明細按著店家的連結再放開；關掉網路後再找一次店家
- **THEN** 搜尋有結果，沒有定位權限的提示框；按著時連結變淡；iOS 18 以上顯示那家分店的地點卡片，之前的 iOS 是地圖 App 打開到那家分店；再按 Store 列時選單有那家店；沒有網路時沒有地圖的結果、沒有提示框，「Use “…”」照常可以選

### Requirement: LEDGER-267.1 明細上的小地圖

WHERE iOS，WHEN 使用者打開店家有位置的支出的明細，the mobile app SHALL 在店家的卡片裡、「Store」那一列的上面放一張小地圖：寬度和卡片一樣，高 160 點，以店家的位置為中心，邊長 300 公尺的正方形都在圖裡（上下和左右都至少看得到 300 公尺），店家的位置有一個圖釘；app 套用的外觀（SHELL-26.1、SHELL-29.1、SHELL-30.1）是淺色時是淺色的地圖，深色時是深色的地圖，外觀改變時換成另一種的地圖。每次打開明細都向 Apple 地圖重新畫一次，地圖不存在手機上；畫好之前，地圖是同樣大小的空白，不顯示之前畫的圖；這片空白就是地圖：螢幕閱讀器照樣讀它（LEDGER-271.1），按它和按地圖一樣（LEDGER-269.2、LEDGER-264.4），也一樣變淡和停用（LEDGER-270.2）。明細上只顯示照店家現在的位置、app 現在的外觀和地圖現在的寬度畫的地圖：明細打開著時店家在 Edit Expense 被改成另一個有位置的店家，就照新的位置重畫；改成沒有位置的店家或拿掉店家，就拿掉地圖；畫好或畫不出來的回答，要是它畫的位置、外觀或寬度已經不是現在的，就不理它，不換掉也不拿掉明細上的地圖。個人支出、群組支出和唯讀明細（LEDGER-263.1）都一樣；店家沒有位置時沒有地圖，也不畫。

#### Scenario: 淺色

- **WHEN** app 的外觀是淺色，打開店家是 Starbucks Taipei 101（緯度 25.033964、經度 121.564468）的「Coffee」的明細，卡片寬 361 點
- **THEN** 「Store」那一列上面是以緯度 25.033964、經度 121.564468 為中心、邊長 300 公尺的範圍、寬 361 點、高 160 點的淺色地圖

#### Scenario: 深色和外觀改變

- **WHEN** app 的外觀是深色時打開 Coffee 的明細；之後手機換成淺色
- **THEN** 先是深色的地圖；淺色的地圖畫好之前是空白，沒有深色的圖；之後是淺色的地圖

#### Scenario: 舊的地圖晚回來

- **WHEN** app 的外觀是深色時打開 Coffee 的明細，深色的地圖還沒畫好時手機換成淺色；淺色的地圖先畫好，之後深色的那一次才畫好，或才畫不出來
- **THEN** 一直是淺色的地圖

#### Scenario: 明細打開著時改了店家

- **WHEN** Coffee 的明細打開著、地圖還沒畫好時，在 Edit Expense 把店家改成 Elephant Mountain 後按 Save；Elephant Mountain 的地圖畫好之後，Starbucks Taipei 101 的那一次才畫好；再把店家改成只有店名的 Night market stall
- **THEN** 照 Elephant Mountain 的位置重畫，顯示 Elephant Mountain 的地圖，不換成 Starbucks Taipei 101 的；改成 Night market stall 之後沒有地圖

#### Scenario: 畫好之前

- **WHEN** 地圖還在畫
- **THEN** 「Store」那一列上面是 160 點高的地圖的空白，沒有圖片；螢幕閱讀器讀成「Map of Starbucks Taipei 101, …」的按鈕

#### Scenario: 每次重新畫

- **WHEN** 打開 Coffee 的明細，地圖畫好了；回到清單後手機沒有網路，再打開一次
- **THEN** 第二次又畫了一次；畫好之前是空白，沒有第一次的圖；畫不出來，沒有地圖（LEDGER-268.1）

#### Scenario: 群組支出和唯讀明細

- **WHEN** 打開店家是 Starbucks Taipei 101 的 Brisbane 的 Dinner 的明細；把 Coffee 移到垃圾桶後在 Trash 打開它
- **THEN** 兩個明細都有 Starbucks Taipei 101 的小地圖

#### Scenario: 沒有位置

- **WHEN** 打開店家只有店名「Night market stall」的支出的明細
- **THEN** 沒有地圖，也沒有畫地圖

### Requirement: LEDGER-268.1 小地圖畫不出來時照常顯示店家

IF 明細上的小地圖畫不出來，包括沒有網路，THEN the mobile app SHALL 拿掉地圖和它的空白，卡片裡不留 160 點高的空位，店家的卡片照常是「Store」那一列和地址，不跳出提示框；地圖還沒畫好或畫不出來，都不擋住明細：店名的連結和明細上的其他按鈕照常可以按。

#### Scenario: 沒有網路

- **WHEN** 手機沒有網路，打開 Starbucks Taipei 101 的「Coffee」的明細，地圖畫不出來
- **THEN** 沒有地圖；依序是「Store」、「Starbucks Taipei 101 ›」和地址；沒有提示框；按店名照常打開（LEDGER-269.2、LEDGER-264.4）

#### Scenario: 畫很久

- **WHEN** Coffee 的地圖一直沒畫好時按店名
- **THEN** 照常顯示 Starbucks Taipei 101 的地點卡片

#### Scenario: 其他按鈕

- **WHEN** Coffee 的地圖一直沒畫好，或畫不出來，按明細上的 Edit
- **THEN** 打開 Coffee 的 Edit Expense

### Requirement: LEDGER-269.2 按店家或小地圖顯示地點卡片

WHERE 這支手機能顯示 Apple 地圖的地點卡片（iOS 18 以上），WHEN 使用者按明細上有位置的店家的連結或小地圖，the mobile app SHALL 用店名搜尋 Apple 地圖上的地點一次，請地圖找以店家的位置為中心、邊長 500 公尺的範圍：這個範圍只是給地圖的提示，地圖也可能給範圍外的地點，150 公尺才是限制。在找到的地點裡，取離店家的位置 150 公尺以內（含）最近的一個，不比對它的名稱和店名，在 app 裡、明細上面顯示 Apple 地圖提供的這個地點的卡片，營業時間、電話和路線都是卡片上的，關閉卡片回到明細。距離是兩個位置在地面上的距離。個人支出、群組支出和唯讀明細都一樣。找不到這樣的地點，或卡片沒有出現時，照 LEDGER-264.4 打開地圖 App。搜尋回來時，要是明細已經不是最上面的畫面，例如回到了清單或打開了 Edit Expense，這一次按就什麼都不做：不顯示卡片，也不打開地圖 App。搜尋回來時，要是這筆支出存著的店家已經不是按的時候的那一個，也就是店名、地址或位置有一樣不同，或它沒有店家了，這一次按也什麼都不做，不論搜尋找到了地點、找不到還是失敗：例如按了之後在 Edit Expense 換了店家存下、回到明細，按的那個店家的搜尋才回來，或套用的事件換了店家（sync 的 SYNC-390.3）；明細顯示的是現在的店家，不能在它上面顯示原本那個店家的卡片，也不能替原本那個店家打開地圖 App。

#### Scenario: 找到那家店

- **WHEN** 按 Starbucks Taipei 101（緯度 25.033964、經度 121.564468）的「Coffee」的明細上的店名，地圖找到在那個位置的 Starbucks Taipei 101
- **THEN** 以緯度 25.033964、經度 121.564468 為中心、邊長 500 公尺的範圍搜尋「Starbucks Taipei 101」一次；顯示這個地點的卡片，沒有打開地圖 App

#### Scenario: 最近的一個

- **WHEN** 地圖找到三個 Starbucks Taipei 101，離店家的位置依序是 120 公尺、40 公尺和 300 公尺
- **THEN** 顯示 40 公尺的那一個的卡片

#### Scenario: 名稱不同

- **WHEN** 地圖在店家的位置找到的地點叫「星巴克 台北101」
- **THEN** 顯示它的卡片

#### Scenario: 150 公尺

- **WHEN** 地圖只找到在店家的位置正東方 145 公尺的一個；或只找到正東方 155 公尺的一個
- **THEN** 145 公尺的顯示它的卡片；155 公尺的不顯示卡片，打開地圖 App（LEDGER-264.4）

#### Scenario: 按小地圖

- **WHEN** 按 Coffee 的明細上的小地圖
- **THEN** 和按店名一樣，顯示 Starbucks Taipei 101 的卡片

#### Scenario: 群組支出和唯讀明細

- **WHEN** 按 Brisbane 的 Dinner 的明細上的店名；在 Trash 打開 Coffee，按它的店名
- **THEN** 都顯示 Starbucks Taipei 101 的卡片

#### Scenario: 搜尋回來前離開明細

- **WHEN** 按 Coffee 的店名，找卡片的搜尋還沒回來時回到清單，或按 Edit 打開 Edit Expense；之後搜尋回來，找到在店家的位置的 Starbucks Taipei 101，或搜尋失敗
- **THEN** 不顯示卡片，也不打開地圖 App

#### Scenario: 搜尋回來前換了店家

- **WHEN** 按 Coffee 的店名 Starbucks Taipei 101，找卡片的搜尋還沒回來時按 Edit，把店家換成有位置的 Elephant Mountain 存下，回到明細；之後 Starbucks Taipei 101 的搜尋回來，找到在它的位置的地點，或找不到 150 公尺以內的地點，或搜尋失敗
- **THEN** 三種都不顯示卡片，也不打開地圖 App；明細上是「Elephant Mountain ›」

#### Scenario: 換成同名、位置不同的店家

- **WHEN** 按 Coffee 的店名 Starbucks Taipei 101，找卡片的搜尋還沒回來時按 Edit，把店家換成店名和地址相同、位置在北邊 300 公尺的另一家存下，回到明細；之後原本那個位置的搜尋回來，找到在原本位置的地點，或搜尋失敗
- **THEN** 都不顯示卡片，也不打開地圖 App：店名相同，位置不同，就不是按的時候的那一個

#### Scenario: 換成同名、同位置、地址不同的店家

- **WHEN** 按 Coffee 的店名 Starbucks Taipei 101，找卡片的搜尋還沒回來時按 Edit，把店家換成店名和位置相同、地址是「No. 45, City Hall Rd, Xinyi District, Taipei」的另一家存下，回到明細；之後原本的搜尋回來，找到在那個位置的地點，找到的地點都在 150 公尺以外，或搜尋失敗
- **THEN** 都不顯示卡片，也不打開地圖 App：店名和位置相同，地址不同，也不是按的時候的那一個

#### Scenario: 離開明細又回來，店家沒變

- **WHEN** 按 Coffee 的店名，找卡片的搜尋還沒回來時按 Edit 打開 Edit Expense，按 Cancel 回到明細；之後搜尋回來，找到在店家的位置的 Starbucks Taipei 101
- **THEN** 顯示它的卡片，沒有打開地圖 App：只看搜尋回來的那一刻明細是不是最上面的畫面

#### Scenario: 搜尋回來前拿掉了店家

- **WHEN** 按 Coffee 的店名，找卡片的搜尋還沒回來時按 Edit，拿掉店家存下，回到明細；之後搜尋回來
- **THEN** 不顯示卡片，也不打開地圖 App

### Requirement: LEDGER-270.2 找地點卡片時店家變淡

WHERE iOS，WHILE 使用者按了明細上店家的連結或小地圖，而地點卡片還沒出現、app 也還沒要求打開地圖 App，the mobile app SHALL 讓店名的連結和小地圖都變淡、停用，螢幕閱讀器讀成停用：再按連結或地圖都沒有反應，不再搜尋，也不再打開卡片或地圖 App；卡片出現，或 app 已經要求打開地圖 App 之後，或這一次按因為搜尋回來時明細已經不是最上面的畫面、或存著的店家已經不是按的那一個而什麼都不做（LEDGER-269.2），搜尋回來之後，兩個都恢復，換了店家時恢復的是現在這個店家的連結和小地圖，再按就找現在這個店家：搜尋失敗、找不到 150 公尺以內的地點和系統沒有顯示卡片都一樣，不論地圖 App 有沒有真的打開。只有店名的連結和小地圖變淡，「Store」和地址不變。

#### Scenario: 搜尋還沒回來

- **WHEN** 按 Coffee 的店名，找卡片的搜尋還沒回來，再按店名和小地圖
- **THEN** 店名和地圖都變淡、停用；只搜尋了一次；搜尋回來、找不到之後只打開一次地圖 App，店名和地圖恢復

#### Scenario: 搜尋失敗或卡片沒有出現

- **WHEN** 按 Coffee 的店名，找卡片的搜尋失敗；或找到了 Starbucks Taipei 101，系統卻沒有顯示它的卡片
- **THEN** 打開地圖 App 之後，店名和地圖恢復

#### Scenario: 搜尋回來時打開著 Edit Expense

- **WHEN** 按 Coffee 的店名，找卡片的搜尋還沒回來時按 Edit 打開 Edit Expense；搜尋回來之後按 Cancel
- **THEN** 回到明細，沒有卡片，店名和地圖沒有變淡、沒有停用

#### Scenario: 卡片還沒出現

- **WHEN** 按 Coffee 的小地圖，找到了 Starbucks Taipei 101，卡片還沒出現
- **THEN** 店名和地圖仍是變淡、停用；卡片出現之後恢復

#### Scenario: 搜尋回來時店家已經換了

- **WHEN** 按 Coffee 的店名 Starbucks Taipei 101，找卡片的搜尋還沒回來時按 Edit，把店家換成 Elephant Mountain 存下，回到明細；Starbucks Taipei 101 的搜尋回來之後，按「Elephant Mountain ›」
- **THEN** 搜尋回來之後「Elephant Mountain ›」和它的小地圖沒有變淡、沒有停用；按了之後只用「Elephant Mountain」搜尋一次，顯示它的卡片

### Requirement: LEDGER-271.1 螢幕閱讀器讀小地圖

The mobile app SHALL 讓螢幕閱讀器把明細上的小地圖讀成一個按鈕，名稱是「Map of <店名>, <地址>」，店家沒有地址時是「Map of <店名>」，地圖還沒畫好時也一樣；啟用它和按小地圖一樣（LEDGER-269.2、LEDGER-264.4）。

#### Scenario: 有地址

- **WHEN** 螢幕閱讀器讀到 Starbucks Taipei 101 的小地圖
- **THEN** 讀成按鈕「Map of Starbucks Taipei 101, No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110」；啟用它顯示 Starbucks Taipei 101 的卡片

#### Scenario: 沒有地址

- **WHEN** 螢幕閱讀器讀到地圖結果 Elephant Mountain（沒有地址）的小地圖
- **THEN** 讀成按鈕「Map of Elephant Mountain」

### Requirement: LEDGER-272.1 (manual) 手機上的小地圖和地點卡片

WHILE 使用者在 iPhone 上打開店家有位置的支出的明細，the mobile app SHALL 照 LEDGER-264.4 和 LEDGER-267.1 到 LEDGER-271.1 運作：小地圖畫的是店家附近的街道，圖釘在店家的位置，深色外觀時是深色的地圖；iOS 18 以上按店名或地圖，店名和地圖變淡一下，然後顯示這家分店的地點卡片，有營業時間、電話和路線，不跳出定位權限的提示框，關閉後回到明細；沒有網路時沒有地圖，按店名打開地圖 App；VoiceOver 讀出地圖的店名和地址，按兩下顯示地點卡片。

#### Scenario: 一次走完

- **WHEN** 在 iOS 18 以上的 iPhone 上，打開店家是地圖結果裡一家附近分店的支出的明細，先在淺色、再在深色外觀看地圖；按店名，關閉卡片，再按地圖，再關閉卡片；開 VoiceOver 移到地圖上按兩下；關掉網路後重新打開明細，按店名
- **THEN** 地圖的圖釘在那家分店的位置，深色外觀時是深色的地圖；兩次都顯示那家分店的地點卡片，有營業時間、電話和路線，沒有定位權限的提示框，關閉後回到明細；VoiceOver 讀出「Map of」、店名和地址，按兩下顯示卡片；沒有網路時沒有地圖、沒有提示框，按店名打開地圖 App 到那家分店

#### Scenario: iOS 18 之前

- **WHEN** 檢查 iOS 18 之前的 iPhone：這個情境不在裝置或模擬器上跑，改讀 LEDGER-264.4 的測試，和程式碼裡判斷這支手機能不能顯示地點卡片的地方
- **THEN** iOS 18 之前判斷成不能顯示地點卡片，按店名或小地圖不搜尋，打開地圖 App 到那家分店；小地圖照樣畫

### Requirement: LEDGER-273.1 Android 上支出表單的 Store 列

WHERE Android，the mobile app SHALL 在支出表單金額欄位的下面、同一個區塊裡放一列，它和表單的其他清單一樣是打開 sheet 的一列（LEDGER-101.3）：左邊是「Store」，右邊是表單上的店家（LEDGER-252.2）的店名，沒有店家時是「None」，名稱是「Store, <店名>」或「Store, None」；表單上的店家有地址時，這一列下面是灰色的地址，最多兩行。打開 New Expense 時表單上沒有店家。

#### Scenario: New Expense

- **WHEN** Android 上打開 New Expense
- **THEN** 金額欄位下面、同一個區塊裡是「Store, None」；沒有地址

#### Scenario: 從 iPhone 來的店家

- **WHEN** Android 上打開店家是 Starbucks Taipei 101、地址「No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110」的「Coffee run」的 Edit Expense
- **THEN** 是「Store, Starbucks Taipei 101」，下面是灰色的地址

#### Scenario: 只有店名

- **WHEN** Android 上在 New Expense 選了只有店名的「Night market stall」
- **THEN** 是「Store, Night market stall」，下面沒有地址

### Requirement: LEDGER-274.1 Android 上 Store 的選單是 sheet

WHERE Android，WHEN 使用者按 Store 列，the mobile app SHALL 打開從底部升起、蓋在表單上的 sheet，標題是「Store」，標題列有「Cancel」，沒有「Done」：裡面由上而下的店家、「No Store」和「Search Stores…」，以及標成已選取的那一項，都照 LEDGER-253.3；按一個店家或「No Store」，照 LEDGER-253.3 和 LEDGER-259.1 改表單上的店家，並關閉 sheet；按「Search Stores…」關閉這個 sheet，打開 Store 的 sheet（LEDGER-254.1）。按「Cancel」或返回鍵關閉 sheet，表單上的店家不變。在 Store 的 sheet 按返回鍵和按「Cancel」一樣，但鍵盤出現時（Store 的 sheet 打開時欄位取得焦點、鍵盤出現），第一次按返回鍵只收起鍵盤，sheet 不關；鍵盤收起之後再按返回鍵，才和按「Cancel」一樣。

#### Scenario: 打開

- **WHEN** Android 上依序新增店家是 Din Tai Fung 的「Lunch」和店家是 Night market stall 的「Snack」，再打開 New Expense 按「Store, None」
- **THEN** sheet 的標題是「Store」，標題列有「Cancel」；依序是 Night market stall、Din Tai Fung、「Search Stores…」，沒有「No Store」

#### Scenario: 選一個店家

- **WHEN** 按 Din Tai Fung，再按 Add
- **THEN** 回到表單，是「Store, Din Tai Fung」，下面是它的地址；存下的支出的店家有 Din Tai Fung 的地址和位置

#### Scenario: 表單上有店家

- **WHEN** 表單上的店家是 Din Tai Fung 時按「Store, Din Tai Fung」
- **THEN** 依序是 Night market stall、標成已選取的 Din Tai Fung、「No Store」和「Search Stores…」；按「No Store」回到表單，是「Store, None」

#### Scenario: 拿掉存著的店家

- **WHEN** Android 上打開店家是 Starbucks Taipei 101 的「Coffee run」的 Edit Expense，按「No Store」後按 Save
- **THEN** 存著的 Coffee run 沒有店名、地址和位置（LEDGER-259.1）

#### Scenario: Cancel 和返回鍵

- **WHEN** 表單上的店家是 Din Tai Fung，按「Store, Din Tai Fung」後按「Cancel」；或按返回鍵
- **THEN** 回到表單，仍是「Store, Din Tai Fung」

#### Scenario: Search Stores…

- **WHEN** 按「Search Stores…」
- **THEN** 這個 sheet 關閉，打開標題是「Store」、有「Search stores」欄位的 sheet

#### Scenario: Store 的 sheet 上的返回鍵

- **WHEN** Android 上表單上的店家是 Starbucks，打開 Store 的 sheet 輸入「Din」後按返回鍵，再按一次返回鍵
- **THEN** 第一次只收起鍵盤，sheet 仍打開、欄位仍是「Din」；第二次回到表單，仍是「Store, Starbucks」

### Requirement: LEDGER-275.1 Android 上不搜尋地圖

WHERE Android，the mobile app SHALL NOT 搜尋地圖：Store 的 sheet（LEDGER-254.1）裡沒有地圖的搜尋結果，欄位的文字去掉頭尾空白後不是空的時，只列出對到的最近用過的店家和「Use “<文字>”」，照 LEDGER-255.2 的規則和順序，選了也照 LEDGER-254.1 和 LEDGER-255.2；所以在 Android 上選的店家只有店名，沒有地址和位置，除非選的是最近用過、有地址或位置的店家。輸入的文字不離開這支手機：the mobile app SHALL NOT 為了它送出任何網路請求。

#### Scenario: 輸入文字

- **WHEN** Android 上有店家是 Starbucks Taipei 101 和 Din Tai Fung 的支出，在 Store 的 sheet 輸入「 star 」，過了 1 秒
- **THEN** 依序是 Starbucks Taipei 101、「Use “star”」；沒有送出地圖的搜尋，也沒有其他網路請求，沒有提示框

#### Scenario: 輸入店名

- **WHEN** Android 上在 Store 的 sheet 輸入「Night market stall」後按「Done」，再按 Add
- **THEN** 存下的支出的店家只有店名 Night market stall，沒有地址和位置

#### Scenario: 換掉有位置的店家

- **WHEN** Android 上打開店家是 Starbucks Taipei 101（有地址和位置）的「Coffee run」的 Edit Expense，在 Store 的 sheet 輸入「Night market stall」後按「Done」，再按 Save
- **THEN** 存著的店家只有店名 Night market stall，沒有 Starbucks Taipei 101 的地址和位置

### Requirement: LEDGER-276.1 Android 上明細顯示店家

WHERE Android，the mobile app SHALL 在有店家的支出的明細上放店家的卡片，位置和 LEDGER-263.1 的一樣：分類的標籤下面，群組支出在分類的標籤和「YOUR POSITION」之間，Trash 和 Deleted Expenses 的唯讀明細也有。卡片由上而下是灰色的「Store」、一般文字顏色的店名，店家有地址時是灰色的地址，沒有「›」，和 Android 內建 App 裡的地點一列一樣；整張卡片是一個連結，螢幕閱讀器讀成「Open <店名> in Maps」，唯讀明細上一樣能按。沒有店家的支出的明細沒有這張卡片。

#### Scenario: 有地址

- **WHEN** Android 上打開店家是 Starbucks Taipei 101 的「Coffee run」的明細
- **THEN** 「Food & Dining」下面依序是「Store」、「Starbucks Taipei 101」、「No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110」，三行都在連結「Open Starbucks Taipei 101 in Maps」裡；沒有「›」

#### Scenario: 只有店名

- **WHEN** Android 上打開店家只有店名「Night market stall」的支出的明細
- **THEN** 分類的標籤下面是「Store」和「Night market stall」，沒有地址

#### Scenario: 群組支出

- **WHEN** Android 上打開店家是 Night market stall 的 Brisbane 的 Dinner 的明細
- **THEN** 「Food & Dining」和「YOUR POSITION」之間是「Store」和「Night market stall」

#### Scenario: 唯讀明細

- **WHEN** Android 上把店家是 Starbucks Taipei 101 的「Coffee run」移到垃圾桶，在 Trash 打開它
- **THEN** 唯讀明細有同樣的卡片，按了打開地圖 App（LEDGER-277.1）

#### Scenario: 沒有店家

- **WHEN** Android 上打開沒有店家的支出的明細
- **THEN** 沒有店家的卡片，沒有「Store」

### Requirement: LEDGER-277.1 Android 上按明細上的店家打開地圖 App

WHERE Android，WHEN 使用者按明細上店家的卡片，the mobile app SHALL 打開 `geo:` 連結，由手機上處理地圖的 App 打開：店家有位置時是 `geo:<緯度>,<經度>?q=<緯度>,<經度>(<店名>)`，到那個位置並標出店名；沒有位置時是 `geo:0,0?q=<店名>`，用店名搜尋。店名照 URL 的規則編碼（JavaScript 的 `encodeURIComponent`），緯度和經度是存著的數字。IF 手機上沒有能打開它的 App，THEN the mobile app SHALL 不跳出提示框，明細不變。

#### Scenario: 有位置

- **WHEN** Android 上按店家是 Starbucks Taipei 101（緯度 25.033964、經度 121.564468）的支出的明細上的卡片
- **THEN** 打開 `geo:25.033964,121.564468?q=25.033964,121.564468(Starbucks%20Taipei%20101)`

#### Scenario: 沒有位置

- **WHEN** Android 上按店家只有店名「Ben & Jerry's」的支出的明細上的卡片
- **THEN** 打開 `geo:0,0?q=Ben%20%26%20Jerry's`

#### Scenario: 沒有地圖 App

- **WHEN** Android 上手機打不開 `geo:` 連結，按店家的卡片
- **THEN** 沒有提示框，明細照常顯示

### Requirement: LEDGER-278.1 (manual) Android 手機上選店家和打開地圖

WHILE 使用者在 Android 手機上選店家和打開地圖，the mobile app SHALL 照 LEDGER-273.1 到 LEDGER-277.1 運作：Store 的選單和 Store 的 sheet 從底部升起，返回鍵關閉它們（鍵盤出現時先收起鍵盤），不跳出定位權限的提示框；明細上店家的卡片按著時有 Material 的漣漪效果，按了打開手機上的地圖 App：有位置的店家到那個位置、標出完整的店名，店名有括號或不是英文時也一樣，只有店名的店家用店名搜尋。

#### Scenario: 一次走完

- **WHEN** 在裝了 Google 地圖、從沒給過 app 定位權限的 Android 手機上，匯入一份 iPhone 匯出的帳本，裡面有三筆支出的店家都有位置：Starbucks Taipei 101、「Din Tai Fung (Taipei 101)」和「鼎泰豐 信義店」；依序打開這三筆的明細按店家的卡片，每次再回到 app；在 New Expense 按 Store 列選「Search Stores…」，輸入「Night market stall」按「Done」後存檔，再打開它的明細按店家的卡片；最後在 Store 的選單按返回鍵，在 Store 的 sheet 鍵盤出現時按兩次返回鍵
- **THEN** 按著卡片時有漣漪效果；前三次 Google 地圖打開到台北 101 的位置，標記的名稱依序是完整的「Starbucks Taipei 101」、「Din Tai Fung (Taipei 101)」和「鼎泰豐 信義店」，括號和中文都沒有少或變成別的字；第四次用「Night market stall」搜尋；整個過程沒有定位權限的提示框；Store 的選單按返回鍵回到表單；Store 的 sheet 第一次按返回鍵只收起鍵盤，第二次回到表單
