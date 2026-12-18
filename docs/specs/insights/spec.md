# Insights

## Purpose

Spending analysis: the calculation rules, and Insights, which shows it in the mobile app. The calculation rules are which expenses count in a personal or group context and how much each counts, building periods by month and year, also working out one period for a date range, totaling by currency and category, comparing with the previous period, and which chart each currency draws; these rules live in `packages/domain` (ADR-0002). Amounts are all integers in minor units (ADR-0004), and expense dates are `YYYY-MM-DD` (LEDGER-8.1). The domain only calculates over the expenses and the category list passed to it: it does not decide whether an expense is in the trash, and does not look at whether a group or a category is archived. Two category names are the same when the two are the same after both are trimmed and lowercased, compared as in CATEGORIES-4.1.

Insights is the mobile app's screen that analyzes expenses: personal Insights analyzes the personal context (INSIGHTS-1.1), a group's Insights analyzes one group (INSIGHTS-2.1), and the two screens are the same. Counted expenses are the expenses the domain counts (INSIGHTS-3.1). Insights looks at one kind of period at a time: month mode looks at month periods, year mode at year periods (INSIGHTS-4.1), and custom mode at the dates from From to To (INSIGHTS-46.1); the selected period is the period Insights shows now, the previous period is the closest period of the same kind before it, the next period is the closest period of the same kind after it, and the earliest and latest periods are the earliest and latest of the current kind; the period name is the name from INSIGHTS-4.1. In custom mode, the selected period is the period worked out from the counted expenses in the range from From to To (INSIGHTS-44.1), and there is no selected period when the range has no counted expenses; it has no previous or next period, and no period name. The period picker is where a period is chosen, opened by tapping the period name. The category expenses screen is the screen that opens when a category's row on Insights is tapped (INSIGHTS-47.1); its period, currency and category are the period Insights showed when the row was tapped, the currency the row is under, and the row's category. The chart type is Auto, Donut or Bar (INSIGHTS-10.1), stored in the local data, and personal and group Insights use the same one. For the phone region's currency format, see LEDGER-40.3; the phone region's number format and percent format are the formats in which the same language and region that the currency format uses show numbers and percentages. The screen reader is VoiceOver on iOS or TalkBack on Android.

## Requirements

### Requirement: INSIGHTS-1.1 The personal context counts the personal space's full amounts and the user's own shares

WHILE analyzing personal expenses, the domain package SHALL count the full amount of each expense in the personal space, and for other expenses the sum of the shares of the user's participants in that expense, whoever paid. The user's participants are the personal participant and the participants whose `userId` is the user.

#### Scenario: an expense in the personal space

- **WHEN** the personal space has an expense of 1200 whose share is recorded under another participant
- **THEN** 1200 is counted

#### Scenario: a group expense counts only the user's own share

- **WHEN** a group expense of 10000 has a share of 2000 for the personal participant and 8000 for others
- **THEN** 2000 is counted

#### Scenario: a participant linked by userId

- **WHEN** a group expense of 900 has a share of 300 for the personal participant, 200 for the participant whose `userId` is the user, and 400 for a participant whose `userId` is someone else
- **THEN** 500 is counted

#### Scenario: someone else's expense

- **WHEN** the month of the personal space's expense of 1200, the month of the group expense of 10000 and the month of the group expense of 900 each also have a group expense of 700, shared entirely by participants with no `userId`
- **THEN** it is not counted: the month's total is still 1200, 2000 and 500 respectively

### Requirement: INSIGHTS-2.1 The group context counts the full amount of the group's expenses

WHILE analyzing a group, the domain package SHALL count the full amount of every expense of that group, whoever shares it, and not count the expenses of other groups or of the personal space.

#### Scenario: only this group

- **WHEN** the group has two expenses of 3000 and 1000 in the same month, another group has 500, and the personal space has 700
- **THEN** the month's total is 4000

### Requirement: INSIGHTS-3.1 Does not count expenses with an invalid date or a counted amount out of range

IF an expense's date is not a valid expense date (LEDGER-9.1), or its counted amount (INSIGHTS-1.1, INSIGHTS-2.1) is not an integer between 1 and 9,007,199,254,740,991, THEN the domain package SHALL not count the expense: it goes into no total, and no period is built for it.

#### Scenario: invalid date

- **WHEN** the expense's date is `2025-02-30`, `2025/01/05` or an empty string
- **THEN** none of them is counted, and there are no periods

#### Scenario: amount out of range

- **WHEN** a group expense's amount is 0, -100, 9,007,199,254,740,992, or 12.5 minor units
- **THEN** none of them is counted, and there are no periods

#### Scenario: the user's own share is 0

- **WHEN** in the personal context, the personal participant's share of a group expense is 0, for example because it only paid
- **THEN** the expense is not counted, and there are no periods

#### Scenario: mixed with counted expenses

- **WHEN** January 2025 has two expenses of 1000 and 0, and there are also one of 500 dated `2025-02-30` and one of -5 in March
- **THEN** there are only the one month period `2025-01` and the one year period `2025`, each with a total of 1000

### Requirement: INSIGHTS-4.1 Builds periods only for the months and years with counted expenses

The domain package SHALL build one period for each month and one for each year with counted expenses, by the dates of the counted expenses, with months and years each ordered from oldest to newest. A month period is identified by `YYYY-MM` and named with the English month and the year; a year period is identified by `YYYY` and named with just the year.

#### Scenario: skipping months with no expenses

- **WHEN** the expenses' dates are `2025-03-10`, `2024-12-31`, `2025-01-02`, `2025-01-20`
- **THEN** the month periods are, in order, `2024-12` "December 2024", `2025-01` "January 2025", `2025-03` "March 2025"; the year periods are, in order, `2024` "2024", `2025` "2025"

#### Scenario: month names

- **WHEN** every month of 2025 has one expense
- **THEN** the month periods' names are, in order, "January 2025", "February 2025", "March 2025", "April 2025", "May 2025", "June 2025", "July 2025", "August 2025", "September 2025", "October 2025", "November 2025", "December 2025"

#### Scenario: no counted expenses

- **WHEN** there are no counted expenses
- **THEN** there are no month periods and no year periods

### Requirement: INSIGHTS-5.1 Totals each period by currency

The domain package SHALL list for each period, ordered by currency code, each currency with counted expenses in that period and its total, without converting and without adding across currencies; a currency with expenses only in other periods is not listed.

#### Scenario: three currencies

- **WHEN** January 2025 has 1200 USD, 2000 JPY, 450 AUD and 300 USD
- **THEN** the order is AUD 450, JPY 2000, USD 1500

#### Scenario: year totals

- **WHEN** December 2024 has 200 USD, and in 2025 January has 1000 USD and March has 500 USD
- **THEN** 2024 is USD 200, and 2025 is USD 1500

#### Scenario: a currency only the previous period has

- **WHEN** December 2024 has 2000 JPY and 500 USD, and January 2025 has only 800 USD
- **THEN** January 2025 lists only USD

### Requirement: INSIGHTS-6.2 Merges expenses by category name within each currency

The domain package SHALL, within each currency, merge expenses whose matched categories have the same name into one category, counted under the first of the categories with that name in the category list: an expense with a `categoryId` matches the category with the same ID in the list, and an expense with no `categoryId` matches the first category in the list whose name is the same as the expense's stored category name. Expenses that match no category are merged by `categoryId` when they have a `categoryId`, and by the stored category name when they do not, and those with the same name become one.

#### Scenario: the same categoryId

- **WHEN** two expenses of 400 and 600 have the `categoryId` `food`, with the stored category names "Food" and "Old food name" respectively, and one of 500 has `travel`
- **THEN** the categories are Food 1000 and Travel 500

#### Scenario: an expense with no categoryId matches a category by name

- **WHEN** an expense of 300 has no `categoryId` and the stored category name " food ", and one of 200 has the `categoryId` `food`
- **THEN** there is only one category, Food 500

#### Scenario: same-named categories of two spaces

- **WHEN** the category list has, in order, `my-food` "Food & Dining", `#D81B60` and `trip-food` "food & dining", `#1E88E5`; the expenses are 300 for `my-food` and 200 for `trip-food`
- **THEN** there is only one category, Food & Dining, `#D81B60`, 500

#### Scenario: the first category in the list is used

- **WHEN** the category list has, in order, `snacks-1` "Snacks", `#111111` and `snacks-2` "SNACKS", `#222222`; the only expense is 100 for `snacks-2`
- **THEN** the category is Snacks, `#111111`, 100

#### Scenario: names that match no category

- **WHEN** expenses with no `categoryId` and names not in the category list either, "Gifts" 100, "gifts" 200 and "Books" 50, are on the same date
- **THEN** the categories are Gifts 300 and Books 50

#### Scenario: the same category in different currencies

- **WHEN** `food` has one expense of 400 USD and one of 1000 JPY
- **THEN** USD and JPY each have a Food, of 400 and 1000 respectively

### Requirement: INSIGHTS-7.1 Category names and colors

The domain package SHALL use the current name and color of the matched category; an expense whose `categoryId` is not in the category list is not matched by name instead. A row that matches no category uses the category snapshot of the latest-dated expense with a snapshot among the merged expenses; when none has a snapshot, it uses the stored category name of the latest-dated expense and gray `#808080`. When several on the same day could be chosen, the first by name, then by color, in Unicode code point order, is taken.

#### Scenario: a renamed category

- **WHEN** `food` is now called "Meals" with the color `#222222`, and the expense's snapshot is "Food", `#111111`
- **THEN** the category's name and color are Meals, `#222222`

#### Scenario: a categoryId not in the list

- **WHEN** the expense's `categoryId` is `gone`, which is not in the list, its stored category name is "Food", which is in the list, and its snapshot is "Road Trip", `#5678C8`
- **THEN** the category's name and color are Road Trip, `#5678C8`

#### Scenario: the name matches nothing but there is a snapshot

- **WHEN** the expense has no `categoryId`, its stored category name "Misc" is not in the list, and its snapshot is "Snacks", `#333333`
- **THEN** the category's name and color are Snacks, `#333333`

#### Scenario: no snapshot

- **WHEN** the expense's `categoryId` is `gone`, which is not in the list, its stored category name is "Food", and it has no snapshot; or the expense has no `categoryId`, its stored category name "Misc" is not in the list, and it has no snapshot either
- **THEN** they are Food, `#808080` and Misc, `#808080` respectively

#### Scenario: merged expenses with different snapshots

- **WHEN** three expenses have the `categoryId` `gone`, which is not in the list: 100 on 2025-01-05 with the snapshot "Snacks", `#111111`, 200 on 2025-01-20 with the snapshot "Treats", `#222222`, and 300 on 2025-02-10 with the snapshot "Sweets", `#333333`
- **THEN** January 2025 is Treats, `#222222` 300, February is Sweets, `#333333` 300, and 2025 is Sweets, `#333333` 600

#### Scenario: the later expense has no snapshot

- **WHEN** two expenses have the `categoryId` `gone`: the one on 2025-01-05 has the snapshot "Snacks", `#111111`, and the one on 2025-01-20 has no snapshot and the stored category name "Old name"
- **THEN** the category's name and color are Snacks, `#111111`

#### Scenario: different snapshots on the same day

- **WHEN** two expenses have the `categoryId` `gone` and the same date, with the snapshots "Treats", `#222222` and "Snacks", `#111111`; or "Snacks", `#222222` and "Snacks", `#111111`
- **THEN** each case gives Snacks, `#111111`

#### Scenario: no snapshots, and different stored names

- **WHEN** three expenses have the `categoryId` `gone` and no snapshot: the stored category name on 2025-01-05 is "Alpha", and the two on 2025-01-20 are "Zeta" and "Yak"
- **THEN** the category's name and color are Yak, `#808080`

### Requirement: INSIGHTS-8.1 Category percentages and order

The domain package SHALL take a category's amount as a percentage of the currency's total as the category's percentage, without rounding, and order the categories by amount from largest to smallest. When amounts are the same, they are ordered by the Unicode code point order of the lowercased names; when the lowercased names are the same, by the code point order of the names themselves; when the names are also the same, by the code point order of the colors.

#### Scenario: out of the currency's total

- **WHEN** January 2025 has Travel 2000 USD, Food 6000 USD and Food 5000 JPY
- **THEN** USD is, in order, Food 75 and Travel 25; JPY is Food 100

#### Scenario: not dividing evenly

- **WHEN** Food 100 and Travel 200
- **THEN** the order is Travel 66.666… and Food 33.333…, not rounded

#### Scenario: by name when amounts are the same

- **WHEN** "Coffee" is 900, and "Banana", "apple", "Fig", "Éclair", "餐飲", "交通", "😀" and "ｆ" are all 500
- **THEN** the order is Coffee, apple, Banana, Fig, Éclair, 交通, 餐飲, ｆ, 😀, the same on every device

#### Scenario: names that differ only in case or are identical

- **WHEN** two expenses have the `categoryId` `gone-1` and `gone-2` respectively, neither in the list, both with the snapshot "Tea", in the colors `#FF0000` and `#00FF00`; they and an expense with the stored category name "tea" that matches no category and has no snapshot are each 500
- **THEN** the order is Tea `#00FF00`, Tea `#FF0000`, tea `#808080`

### Requirement: INSIGHTS-9.1 Compares with the previous period

WHEN a period has an earlier period of the same kind (month or year), the domain package SHALL compare each of its currencies with the closest previous period: the difference is this period's total minus the previous period's total in that currency, and the percentage is the difference as a percentage of the previous period's total, not rounded; when the previous period does not have that currency, the previous period's total is 0 and the percentage is null. The earliest period has no comparison.

#### Scenario: increase, decrease and no change

- **WHEN** last month and this month are 800 and 1200, 1200 and 900, or 1000 and 1000
- **THEN** the difference and the percentage are 400 and 50, -300 and -25, and 0 and 0 respectively

#### Scenario: skipping months with no expenses

- **WHEN** October 2024 has 1000, November and December have no expenses, and January 2025 has 2000
- **THEN** January 2025 is compared with October 2024: previous period 1000, difference 1000, percentage 100

#### Scenario: the previous period does not have this currency

- **WHEN** December 2024 has only 500 USD, and January 2025 has 1000 USD and 2000 JPY
- **THEN** January 2025's JPY has previous period 0, difference 2000, percentage null; USD has previous period 500, difference 500, percentage 100

#### Scenario: not dividing evenly

- **WHEN** last month is 300, and this month 400
- **THEN** the percentage is 33.333…, not rounded

#### Scenario: years

- **WHEN** 2022 has 1000, 2023 has no expenses, and 2024 has 1500
- **THEN** 2024 is compared with 2022: previous period 1000, difference 500, percentage 50

#### Scenario: the earliest period

- **WHEN** the period is the earliest month or year
- **THEN** none of its currencies has a comparison

### Requirement: INSIGHTS-10.1 Chooses the chart by the chart preference

The domain package SHALL decide which chart each currency draws by the chart preference: with Auto, 1 category is a progress bar, 2 to 5 are a donut chart, and 6 or more are a bar chart; Donut is always a donut chart; Bar is always a bar chart. Except for a donut chart with more than 5 categories (INSIGHTS-11.1), the chart draws all of the currency's categories.

#### Scenario: Auto

- **WHEN** the preference is Auto, with 1, 2, 5 or 6 categories
- **THEN** they are a progress bar, a donut chart, a donut chart and a bar chart respectively

#### Scenario: Donut and Bar

- **WHEN** the preference is Donut or Bar, with 1 or 7 categories
- **THEN** Donut is always a donut chart, and Bar always a bar chart

#### Scenario: all categories are drawn

- **WHEN** Auto has 1, 5 or 6 categories, Donut has 5, and Bar has 7
- **THEN** the chart draws 1, 5, 6, 5 and 7 categories respectively, each time every one of the currency's categories

### Requirement: INSIGHTS-11.1 Merges into Others when a donut chart has more than 5 categories

IF a donut chart has more than 5 categories, THEN the domain package SHALL draw only the 5 categories with the largest amounts and merge the rest into one category named "Others", in gray `#808080`, whose amount is the sum of the rest and whose percentage is out of the currency's total; the currency's categories are still all the categories, without Others.

#### Scenario: 7 categories

- **WHEN** the preference is Donut, and the 7 categories' amounts are 70, 60, 50, 40, 30, 20, 10
- **THEN** the chart is the 5 categories with the largest amounts plus Others 30, `#808080`, percentage 10.714…; the currency's categories are all 7, without Others

#### Scenario: 6 categories

- **WHEN** the preference is Donut, and the 6 categories' amounts are 60, 50, 40, 30, 20, 10
- **THEN** the chart is the 5 categories with the largest amounts plus Others 10

### Requirement: INSIGHTS-12.1 Refuses to calculate when a total exceeds the largest safe integer

IF a currency's total in any period is more than 9,007,199,254,740,991, THEN the domain package SHALL refuse to calculate and return no periods.

#### Scenario: exactly at the limit

- **WHEN** January 2025 has 9,007,199,254,740,990 USD and 500 JPY, and February has 1 USD
- **THEN** it calculates as usual: 2025's USD total is 9,007,199,254,740,991, and its JPY total is 500

#### Scenario: a year's total exceeds the limit

- **WHEN** January 2025 has 9,007,199,254,740,990 USD and February has 2 USD, and neither of the two months exceeds the limit on its own
- **THEN** it refuses to calculate and returns no periods

### Requirement: INSIGHTS-13.1 Personal Insights opens in the Expenses tab

WHEN the app is opened with the URL `/insights` or that URL is pushed, the mobile app SHALL push personal Insights, titled "Insights", in the Expenses tab, with Expenses still selected in the tab bar; going back or pressing Android's back button returns to the screen below.

#### Scenario: opened with the URL

- **WHEN** the app is opened with `/insights`
- **THEN** the Expenses tab is selected, and the Expenses tab's stack, from bottom to top, is the "Expenses" root screen and "Insights"

#### Scenario: going back

- **WHEN** Insights is opened from the expense list and the user then goes back, or presses the back button on Android
- **THEN** the expense list shows again, with Expenses still selected in the tab bar

### Requirement: INSIGHTS-14.1 A group's Insights opens in the Groups or Settings tab

WHEN the app is opened with the URL `/groups/insights?groupId=<group ID>` or `/settings/archived-groups/insights?groupId=<group ID>` or that URL is pushed, the mobile app SHALL push this group's Insights in the Groups or Settings tab, titled "Insights", with the same tab selected in the tab bar, for an archived group too; going back or pressing Android's back button returns to the screen below.

#### Scenario: the Groups tab

- **WHEN** Brisbane has expenses of 6900 USD, and the app is opened with `/groups/insights?groupId=` followed by Brisbane's group ID
- **THEN** the Groups tab is selected, the Groups tab's stack, from bottom to top, is the "Groups" root screen and "Insights", and the total is "$69.00"

#### Scenario: the Settings tab

- **WHEN** Brisbane has expenses of 6900 USD, and after Brisbane is archived, the app is opened with `/settings/archived-groups/insights?groupId=` followed by its group ID
- **THEN** the Settings tab is selected, the Settings tab's stack, from bottom to top, is the "Settings" root screen and "Insights", and the total is "$69.00"

### Requirement: INSIGHTS-15.1 Shows "Group not found." when the group cannot be found

IF a group's Insights URL has no group ID, or the ID is not the group ID of any group, THEN the mobile app SHALL give this screen the title "Insights", show only "Group not found.", and have no "Chart visualization" menu in the header; when an existing group is opened, it SHALL not show "Group not found." at any time from pushing the screen until the expenses are read.

#### Scenario: a group that does not exist

- **WHEN** the app is opened with `/groups/insights?groupId=00000000-0000-4000-8000-000000000000`
- **THEN** the Groups tab is selected, the title is "Insights", only "Group not found." shows, there is no "No expenses yet", and the header has no "Chart visualization"

#### Scenario: no group ID

- **WHEN** the app is opened with `/groups/insights`
- **THEN** only "Group not found." shows

#### Scenario: an existing group

- **WHEN** while Brisbane has "Dinner" of 6000 USD, the app is opened with `/groups/insights?groupId=` followed by Brisbane's group ID, and the expenses are not read yet
- **THEN** "Group not found." does not show; after they are read, the total is "$60.00"

### Requirement: INSIGHTS-16.1 Insights analyzes the stored expenses that are not in the trash

The mobile app SHALL have personal Insights analyze, by INSIGHTS-1.1, all expenses not in the trash, archived groups' expenses included, and have a group's Insights analyze, by INSIGHTS-2.1, all of this group's expenses not in the trash; expenses in the trash go into no Insights. After an expense is added, edited, moved to the trash or restored and Insights is shown again, or after the app is relaunched, Insights matches the stored expenses.

#### Scenario: personal Insights counts your share

- **WHEN** the name "Taylor" was saved, and October 2026 has the personal expense "Coffee run" of 875 USD and Brisbane's "Dinner" of 6000 USD, paid by Casey and split between Taylor, Casey and Blake, in that order
- **THEN** personal Insights' total is "$28.75", the same as the total "$28.75" at the top of the expense list

#### Scenario: a group expense that has nothing to do with you

- **WHEN** the name "Taylor" was saved, and October 2026 has the personal expense "Coffee run" of 875 USD, Brisbane's "Dinner" of 6000 USD, paid by Casey and split between Taylor, Casey and Blake, and Brisbane's "Taxi" of 900 USD, paid by Casey and shared only by Blake
- **THEN** personal Insights' total is still "$28.75"; Brisbane's Insights' total is "$69.00"

#### Scenario: another group

- **WHEN** the name "Taylor" was saved, and October 2026 has the personal expense "Coffee run" of 875 USD, Brisbane's "Dinner" of 6000 USD, paid by Casey and split between Taylor, Casey and Blake, Brisbane's "Taxi" of 900 USD, paid by Casey and shared only by Blake, and Tokyo's "Sushi" of 500 USD, paid and shared by Taylor
- **THEN** Brisbane's Insights' total is still "$69.00", Tokyo's is "$5.00", and the personal one's is "$33.75"

#### Scenario: an archived group

- **WHEN** the name "Taylor" was saved, and October 2026 has the personal expense "Coffee run" of 875 USD, Brisbane's "Dinner" of 6000 USD, paid by Casey and split between Taylor, Casey and Blake, and Brisbane's "Taxi" of 900 USD, paid by Casey and shared only by Blake; Brisbane is archived while there is no Tokyo
- **THEN** personal Insights' total is still "$28.75", and Brisbane's Insights is still "$69.00"

#### Scenario: an expense in the trash

- **WHEN** the name "Taylor" was saved, and October 2026 has the personal expense "Coffee run" of 875 USD and Brisbane's "Dinner" of 6000 USD, paid by Casey and split between Taylor, Casey and Blake, and Coffee run is moved to the trash
- **THEN** personal Insights' total is "$20.00"; after Coffee run is restored in Trash, it is "$28.75" again

#### Scenario: an expense changed while Insights is open

- **WHEN** the name "Taylor" was saved, and October 2026 has the personal expense "Coffee run" of 875 USD and Brisbane's "Dinner" of 6000 USD, paid by Casey and split between Taylor, Casey and Blake, and while personal Insights is open, Dinner's amount is changed to "90.00" on Edit Expense and Save is tapped
- **THEN** back on Insights, the total is "$38.75"

#### Scenario: relaunch

- **WHEN** the name "Taylor" was saved, and October 2026 has the personal expense "Coffee run" of 875 USD and Brisbane's "Dinner" of 6000 USD, paid by Casey and split between Taylor, Casey and Blake, and personal Insights is opened after the app is relaunched
- **THEN** the total is "$28.75"

### Requirement: INSIGHTS-17.1 Personal Insights merges same-named categories of different spaces

WHILE analyzing personal expenses, the mobile app SHALL count categories with the same name as one category (INSIGHTS-6.2), with the current name and color of the personal space's category; when the personal space has no category with that name, with those of the category of the earliest-created group among the groups that have one. A group's Insights uses the current names and colors of this group's categories. Archived categories and archived groups' categories follow this rule too, with no "(Archived)" after the name.

#### Scenario: personal and group Food & Dining

- **WHEN** the name "Taylor" was saved, and Brisbane's Food & Dining was changed to `#43A047`; there are the personal expense "Coffee run" of 875 USD and Brisbane's "Dinner" of 6000 USD, split between Taylor, Casey and Blake in that order, and both expenses are Food & Dining
- **THEN** personal Insights has only one row, Food & Dining, with a `#D81B60` dot and the amount "$28.75"; Brisbane's Insights has Food & Dining, with a `#43A047` dot and the amount "$60.00"

#### Scenario: the personal space has no category with that name

- **WHEN** the name "Taylor" was saved; Tokyo and Brisbane are created in that order, "flights" is added on Tokyo's Group Categories and "Flights" on Brisbane's, Tokyo has an expense of 200 USD in flights and Brisbane one of 300 USD in Flights, each paid by Taylor and shared by Taylor alone
- **THEN** personal Insights has only one row, "flights" (the name of Tokyo, created earliest, not of Brisbane, whose name comes first, nor "Flights"), and its amount is "$5.00"

#### Scenario: the personal category renamed

- **WHEN** the name "Taylor" was saved; there are the personal expense "Coffee run" of 875 USD and Brisbane's "Dinner" of 6000 USD, split between Taylor, Casey and Blake, both expenses are Food & Dining, and Food & Dining is renamed "Meals" on Manage Categories
- **THEN** personal Insights has two rows, Meals (Coffee run) and Food & Dining (Dinner's share); Brisbane's Insights still has Food & Dining

#### Scenario: an archived category

- **WHEN** Shopping is archived while there is a Shopping expense of 875 USD
- **THEN** personal Insights still has one row, "Shopping", with a `#FBC02D` dot and no "(Archived)"

### Requirement: INSIGHTS-18.1 Shows a message when there are no counted expenses

WHILE there are no counted expenses, the mobile app SHALL show on Insights only the heading "No expenses yet" and "Add an expense to see spending insights.", with no period controls, total or categories, and no "Chart visualization" menu in the header.

#### Scenario: first launch

- **WHEN** personal Insights is opened after the app launches for the first time
- **THEN** only "No expenses yet" and "Add an expense to see spending insights." show, and "No expenses yet" is a heading; the header has no "Chart visualization"

#### Scenario: only expenses in the trash

- **WHEN** the only expense, Coffee run, is in the trash, and personal Insights is opened
- **THEN** only "No expenses yet" and "Add an expense to see spending insights." show

#### Scenario: a share of 0

- **WHEN** there is only Brisbane's "Taxi" of 900 USD, paid by Taylor and shared only by Casey
- **THEN** personal Insights shows only "No expenses yet" and "Add an expense to see spending insights."; Brisbane's Insights' total is "$9.00"

#### Scenario: a new group

- **WHEN** Brisbane's Insights is opened after Brisbane is created
- **THEN** only "No expenses yet" and "Add an expense to see spending insights." show

### Requirement: INSIGHTS-19.2 Does not show what no expenses look like before the expenses are read

WHILE Insights has not finished reading the stored expenses, the mobile app SHALL not show the two lines of INSIGHTS-18.1 or the message of INSIGHTS-20.1, nor custom mode's "No Expenses in These Dates", "Choose other dates to see spending insights." and "Totals Too Large" (INSIGHTS-46.1).

#### Scenario: opening the app

- **WHEN** while Coffee run of 875 USD exists, the app is opened with `/insights`, and the stored expenses are not read yet
- **THEN** there is no "No expenses yet" or "Add an expense to see spending insights."; after they are read, the total is "$8.75"

#### Scenario: opening the app with start and end dates

- **WHEN** today is `2026-10-30`, and while today's Coffee run of 875 USD exists, the app is opened with `/insights?from=2026-10-01&to=2026-10-30`, and the stored expenses are not read yet
- **THEN** there is no "No Expenses in These Dates" or "Choose other dates to see spending insights."; after they are read, the total is "$8.75"

### Requirement: INSIGHTS-20.1 Shows a message when the domain refuses to calculate

IF the domain refuses to calculate because a total exceeds the limit (INSIGHTS-12.1), THEN the mobile app SHALL show on Insights only the heading "Totals Too Large" and "These totals are too large to show.", with no period controls, total or categories, and no "Chart visualization" menu in the header.

#### Scenario: a year's total exceeds the limit

- **WHEN** 2026's USD expenses add up to more than 9,007,199,254,740,991, for example 9,008 expenses of 999,999,999,999 USD
- **THEN** only "Totals Too Large" and "These totals are too large to show." show, and the header has no "Chart visualization"

### Requirement: INSIGHTS-21.2 Selects the latest month on opening

WHEN Insights opens and the URL specifies no period (INSIGHTS-45.1), the mobile app SHALL use month mode and select the latest month period.

#### Scenario: several months

- **WHEN** the expenses' dates are `2024-12-31`, `2025-01-20` and `2025-03-10`, and Insights is opened with `/insights`
- **THEN** the selected period is "March 2025"

#### Scenario: opening again

- **WHEN** the expenses' dates are `2024-12-31`, `2025-01-20` and `2025-03-10`, "January 2025" is selected on Insights, then the user goes back and opens Insights again
- **THEN** the selected period is "March 2025" again

### Requirement: INSIGHTS-22.3 The total card

The mobile app SHALL show a total card on Insights: at the top, "TOTAL SPENT" once, and below it, for each currency of the selected period, ordered by currency code, the total in the phone region's currency format (INSIGHTS-5.1), on a group's Insights a line "Your share: <your share of the expenses in this currency and this period that are not in the trash>", and, when the selected period has a previous period, the comparison (INSIGHTS-9.1): "No spending in <previous period's name>." when the previous period does not have this currency, "Same as <previous period's name>." when the difference is 0, and otherwise "<absolute difference> more than <previous period's name>, <percentage> percent.", with "more" replaced by "less" when the difference is less than 0; the absolute difference is in the phone region's currency format, and the percentage is the absolute value of INSIGHTS-9.1's percentage, shown in the phone region's number format to one decimal place, rounded. The screen reader reads each currency as one item, "Total spent <total>.", followed, when there is your share, by a space and "Your share <share>.", and, when there is a comparison, by a space and the comparison.

#### Scenario: more than the previous period

- **WHEN** December 2024 has 800 USD, January 2025 has 1200 USD, and January 2025 is selected
- **THEN** the total card is, in order, "TOTAL SPENT", "$12.00" and "$4.00 more than December 2024, 50.0 percent."; the screen reader reads "Total spent $12.00. $4.00 more than December 2024, 50.0 percent."

#### Scenario: less than the previous period, and the same

- **WHEN** December 2024 and January 2025, which is selected, have 1200 USD and 900 USD respectively, or 1000 USD each
- **THEN** the comparisons are "$3.00 less than December 2024, 25.0 percent." and "Same as December 2024." respectively

#### Scenario: the previous period does not have this currency

- **WHEN** December 2024 has only 500 USD, January 2025 has 1000 USD and 2000 JPY, and January 2025 is selected
- **THEN** one card is, in order, "TOTAL SPENT", "¥2,000", "No spending in December 2024.", "$10.00", "$5.00 more than December 2024, 100.0 percent.", with only one "TOTAL SPENT"

#### Scenario: the earliest period

- **WHEN** December 2024 is selected; it is the earliest period, with 800 USD
- **THEN** the total card has only "TOTAL SPENT" and "$8.00"; the screen reader reads "Total spent $8.00."

#### Scenario: skipping months with no expenses

- **WHEN** October 2024 has 1000 USD, November and December have no expenses, January 2025 has 2000 USD, and January 2025 is selected
- **THEN** the comparison is "$10.00 more than October 2024, 100.0 percent."

#### Scenario: rounding and number format

- **WHEN** the phone's first preferred language and region is English (United States), and the previous period and the selected period are 300 USD and 500 USD, or 1 USD and 1235 USD
- **THEN** the percentages are "66.7" and "123,400.0" respectively

#### Scenario: the phone's language is not English

- **WHEN** the phone's first preferred language and region is French (Australia), December 2024 has 800 AUD, and January 2025, with 1200 AUD, is selected
- **THEN** the total is "$12.00", and the comparison is "$4.00 more than December 2024, 50.0 percent.", not "12,00 $AU"

#### Scenario: a group's Insights

- **WHEN** the name is "Taylor", Brisbane has only Dinner of 60.00 USD in January 2025, paid by Casey and split between Taylor, Casey and Blake, and Brisbane's Insights is opened
- **THEN** the total card is, in order, "TOTAL SPENT", "$60.00", "Your share: $20.00"; the screen reader reads "Total spent $60.00. Your share $20.00."

#### Scenario: only the selected period counts

- **WHEN** Brisbane has Dinner of 30.00 USD in December 2024 and Dinner of 60.00 USD in January 2025, each paid by Casey and split between Taylor, Casey and Blake, and in January 2025 also Taxi of 9.00 USD, paid by Casey, split to Taylor alone and moved to the trash; Brisbane's Insights is opened
- **THEN** the total card is, in order, "TOTAL SPENT", "$60.00", "Your share: $20.00" and "$30.00 more than December 2024, 100.0 percent."; the screen reader reads "Total spent $60.00. Your share $20.00. $30.00 more than December 2024, 100.0 percent."

#### Scenario: a currency that has nothing to do with you

- **WHEN** the name is "Taylor", and in one period Brisbane has Dinner of 60.00 USD, paid by Casey and split between Taylor, Casey and Blake, and Taxi of 3000 JPY, paid by Casey and shared only by Blake; Brisbane's Insights is opened
- **THEN** under the yen total is "Your share: ¥0"

#### Scenario: personal Insights

- **WHEN** the Expenses tab's Insights is opened
- **THEN** there is no "Your share"

### Requirement: INSIGHTS-23.4 Each currency's categories

The mobile app SHALL show below the total card, for each currency of the selected period, ordered by currency code, the heading "<currency code> categories", this currency's chart (INSIGHTS-24.1), and this currency's categories (INSIGHTS-6.2 to INSIGHTS-8.1, without INSIGHTS-11.1's Others), one row per category from top to bottom in INSIGHTS-8.1's order: a dot in the category's color, the category's name, and "<amount> · <percentage>", the amount in the phone region's currency format and the percentage in the phone region's percent format to one decimal place, rounded, for example "75.0%" for English (United States); the name takes only one line, and when it does not fit, its end fades out (SHELL-68.1); each row is a button with "›" on the right, and tapping it opens the category expenses screen of this category (INSIGHTS-47.1). The screen reader reads each currency's heading as a heading and each row as a button "<full name>, <amount>, <percentage number> percent", then reads the accessibility hint "Shows these expenses", and does not read the dot or "›".

#### Scenario: one currency

- **WHEN** January 2025 has 600 USD of Food & Dining and 200 USD of Transportation
- **THEN** below the total card are, in order, "USD categories", Food & Dining and "$6.00 · 75.0%", and Transportation and "$2.00 · 25.0%"; the dots are `#D81B60` and `#1E88E5` respectively, before the names; each row has "›" on the right

#### Scenario: screen reader

- **WHEN** January 2025 has 600 USD of Food & Dining and 200 USD of Transportation, and the screen reader reads the two category rows
- **THEN** "USD categories" is a heading, the two rows are read as the buttons "Food & Dining, $6.00, 75.0 percent" and "Transportation, $2.00, 25.0 percent", each with the hint "Shows these expenses", and the dots and "›" are not read

#### Scenario: two currencies

- **WHEN** January 2025 has 600 USD of Food & Dining and 2000 JPY of Travel
- **THEN** in order come "JPY categories" and Travel "¥2,000 · 100.0%", then "USD categories" and Food & Dining "$6.00 · 100.0%"

#### Scenario: the phone's language is not English

- **WHEN** the phone's first preferred language and region is French (Australia), and January 2025 has 600 AUD of Food & Dining and 200 AUD of Transportation
- **THEN** the two rows are "$6.00 · 75.0%" and "$2.00 · 25.0%", not "6,00 $AU · 75,0 %"

#### Scenario: without Others

- **WHEN** the chart type is Donut, and January 2025 has 700 USD of Food & Dining, 600 USD of Transportation, 500 USD of Shopping, 400 USD of Entertainment, 300 USD of Bills & Utilities, 200 USD of Health and 100 USD of Travel
- **THEN** the rows are, in order, Food & Dining, Transportation, Shopping, Entertainment, Bills & Utilities, Health and Travel, with no "Others"

#### Scenario: rounding

- **WHEN** January 2025 has 100 USD each of Food & Dining, Transportation and Shopping
- **THEN** all three rows are "$1.00 · 33.3%"

#### Scenario: a long name

- **WHEN** the category's name is 50 "a" characters
- **THEN** the row's name takes only one line, the part that does not fit does not show, and there is no "…"; the screen reader reads all 50 "a" characters

### Requirement: INSIGHTS-24.1 Each currency's chart

The mobile app SHALL draw, between each currency's heading and its categories, the chart the domain decided for this currency by the chart type (INSIGHTS-10.1, INSIGHTS-11.1): the kind of chart, and the name, color, amount and percentage of each category on it, are the same as the domain decided; the screen reader skips the whole chart.

#### Scenario: Auto

- **WHEN** the chart type is Auto, and in the selected period USD has 1 category, JPY 2 and AUD 7
- **THEN** AUD is a bar chart drawing 7 categories, JPY is a donut chart, and USD is a progress bar

#### Scenario: Donut merges into Others

- **WHEN** the chart type is Donut, and USD has 7 categories with the amounts 70, 60, 50, 40, 30, 20, 10
- **THEN** USD's chart is a donut chart of the 5 categories with the largest amounts plus Others 30, `#808080`

#### Scenario: screen reader

- **WHEN** the screen reader reads Insights
- **THEN** it skips every chart and reads only the headings, the total card and the categories

### Requirement: INSIGHTS-25.1 (manual) Charts on phones

WHERE an iPhone or an Android phone, the mobile app SHALL draw each currency's chart in the categories' colors: a progress bar is one long bar, filled for that category's percentage; a donut chart is a ring hollow in the middle, with one segment per category in the categories' order, each segment's length proportional to its amount; a bar chart has one row per category, from top to bottom in the categories' order, each bar's length proportional to its amount, the largest amount the longest.

#### Scenario: progress bar

- **WHEN** the chart type is Auto, and the selected period has only Food & Dining expenses
- **THEN** the chart is one filled `#D81B60` bar

#### Scenario: donut chart

- **WHEN** the chart type is Auto, with Food & Dining 500, Transportation 300 and Shopping 200
- **THEN** the chart is a ring hollow in the middle with, in order, `#D81B60` taking half, `#1E88E5` taking 30% and `#FBC02D` taking 20%

#### Scenario: bar chart

- **WHEN** the chart type is Bar, with Food & Dining 600 and Transportation 300
- **THEN** from top to bottom are a `#D81B60` bar and a `#1E88E5` bar, the latter half as long as the former

### Requirement: INSIGHTS-26.1 The chart type menu

WHILE Insights has a selected period, the mobile app SHALL put in the header an options menu named "Chart visualization" and titled "Visualization" (SHELL-54.1, SHELL-55.1), with the icon `chart.bar.xaxis` on iOS and `bar_chart` on Android, and the options "Auto", "Donut", "Bar" in that order, marking the current chart type, which is Auto before one is chosen; when the user chooses an option, it SHALL immediately redraw each currency's chart with it, mark it, and save it as the chart type, so personal and group Insights both use it, and it is still the chart type after the app is relaunched.

#### Scenario: iOS

- **WHEN** Insights with expenses is opened for the first time on iOS
- **THEN** on the right of the header is a menu with the icon `chart.bar.xaxis`, the name "Chart visualization" and the title "Visualization", listing "Auto", "Donut", "Bar" in order, and only Auto has a checkmark

#### Scenario: Android

- **WHEN** Insights with expenses is opened for the first time on Android, and the `bar_chart` named "Chart visualization, Auto selected" is tapped
- **THEN** a dialog titled "Chart visualization" pops up, listing "Auto, selected", "Donut" and "Bar" in order

#### Scenario: choosing Donut

- **WHEN** "Donut" is chosen while USD has the 7 categories Food & Dining, Transportation, Shopping, Entertainment, Bills & Utilities, Health and Travel, with the amounts 700, 600, 500, 400, 300, 200 and 100
- **THEN** USD's chart immediately becomes a donut chart of Food & Dining, Transportation, Shopping, Entertainment, Bills & Utilities and Others, and Donut has a checkmark

#### Scenario: relaunch

- **WHEN** after "Bar" is chosen, the app is relaunched and Insights is opened again
- **THEN** Bar has a checkmark, and every currency's chart is a bar chart

#### Scenario: personal and group

- **WHEN** "Donut" is chosen on personal Insights, and Brisbane's Insights is opened next
- **THEN** Brisbane's Insights also has a checkmark on Donut

### Requirement: INSIGHTS-27.1 Shows an alert when the chart type cannot be saved

IF the chart type cannot be saved in the local data, THEN the mobile app SHALL show an alert titled "Unable to Save Settings" with the message "Your settings could not be saved. Please try again.", and the chart and the marked option both go back to the previous chart type.

#### Scenario: the write fails

- **WHEN** "Bar" is chosen while the chart type is Auto, USD has 2 categories, and the database cannot be written
- **THEN** "Unable to Save Settings" shows once with the message "Your settings could not be saved. Please try again.", Auto has a checkmark, and the chart is still a donut chart; after the app is relaunched it is still Auto

#### Scenario: trying again

- **WHEN** after the failed write the database recovers, and "Bar" is chosen again
- **THEN** Bar has a checkmark, and the chart is a bar chart; after the app is relaunched it is still Bar

### Requirement: INSIGHTS-28.2 The period controls

WHILE Insights has a selected period, or is in custom mode while Insights has counted expenses (also when the range from From to To has none), the mobile app SHALL show above the total card, from top to bottom, a radio group named "Period aggregation" with "Month", "Year" and "Custom" in that order, marking the current mode; in month and year modes, below it is a row with, from left to right, a button named "Previous period", the period name and a button named "Next period", and in custom mode this row is replaced by From and To (INSIGHTS-46.1). When there are two or more periods, the period name is followed by an arrow, and tapping it opens the period picker (INSIGHTS-35.1); except for iOS's year menu (INSIGHTS-37.1), the period name is then a button named "Choose period. <period name>".

#### Scenario: several months

- **WHEN** the expenses' dates are `2025-01-20` and `2025-03-10`, and Insights is opened
- **THEN** above the total card are "Period aggregation" with Month marked, holding "Month", "Year" and "Custom" in order, and, from left to right, "Previous period", "March 2025" and "Next period"; "March 2025" is a button named "Choose period. March 2025"

#### Scenario: custom mode

- **WHEN** then "Custom" is chosen
- **THEN** Custom is marked; below "Period aggregation" are From and To, and there is no "Previous period", period name or "Next period"

### Requirement: INSIGHTS-29.1 Switches between month and year

WHEN the user chooses "Year" in month mode, the mobile app SHALL switch to year mode and select the year of the month that was selected; WHEN the user chooses "Month" in year mode, the mobile app SHALL switch to month mode and select the latest month period of that year.

#### Scenario: switching to year

- **WHEN** the expenses' dates are `2024-11-10`, `2025-01-20` and `2025-03-10`, and "Year" is chosen while January 2025 is selected
- **THEN** Year is marked, and the selected period is "2025"

#### Scenario: switching back to month

- **WHEN** the expenses' dates are `2024-11-10`, `2025-01-20` and `2025-03-10`, "Year" is chosen while January 2025 is selected, and then "Month" is chosen
- **THEN** Month is marked, and the selected period is "March 2025"

#### Scenario: switching back to month from an earlier year

- **WHEN** the expenses' dates are `2024-11-10`, `2025-01-20` and `2025-03-10`, and "Month" is chosen while year mode has 2024 selected
- **THEN** the selected period is "November 2024"

#### Scenario: a year comparison

- **WHEN** 2024 has 1000 USD, 2025 has 1500 USD, and year mode has 2025 selected
- **THEN** the comparison is "$5.00 more than 2024, 50.0 percent."

### Requirement: INSIGHTS-30.2 (e2e) Month, Year and Custom on iOS

WHERE iOS, the mobile app SHALL show the Month, Year and Custom radio group as the system's segmented control, where tapping an option selects that mode.

#### Scenario: switching to year and back to month

- **WHEN** Insights with expenses this month and last month is opened on iOS, "Year" is tapped, and then "Month"
- **THEN** after "Year" is tapped the period name is this year, and after "Month" is tapped it is this month

#### Scenario: switching to custom

- **WHEN** on iOS, on Insights with expenses this month and last month, while month mode has this month selected, "Custom" is tapped, and then "Month"
- **THEN** after "Custom" is tapped there is no period name, and the two dates From and To appear; after "Month" is tapped the period name is this month again

### Requirement: INSIGHTS-31.2 Month, Year and Custom on Android

WHERE Android, the mobile app SHALL show the Month, Year and Custom radio group as the three buttons "Month", "Year" and "Custom" side by side, and the screen reader reads the current mode as checked.

#### Scenario: opening Insights

- **WHEN** Insights with expenses is opened on Android
- **THEN** in "Period aggregation" are "Month", "Year" and "Custom" side by side, and Month is checked

### Requirement: INSIGHTS-32.1 The previous and next periods

WHEN the user taps "Previous period" or "Next period", the mobile app SHALL select the previous or the next period, skipping months or years with no counted expenses; when the selected period is the earliest period, it SHALL disable "Previous period", and when the selected period is the latest period, it SHALL disable "Next period".

#### Scenario: skipping months with no expenses

- **WHEN** there are 1000 USD of Food & Dining on `2024-10-05` and 2000 USD of Food & Dining on `2025-01-20`, and "Previous period" is tapped while January 2025 is selected
- **THEN** the selected period is "October 2024", the total is "$10.00", and the only category row is Food & Dining, "$10.00 · 100.0%"; tapping "Next period" makes it "January 2025" again, with the total "$20.00"

#### Scenario: disabled

- **WHEN** the expenses' dates are `2024-10-05` and `2025-01-20`, so October 2024 is the earliest period and January 2025 the latest, and January 2025 is selected
- **THEN** "Next period" is disabled and tapping it does nothing, while "Previous period" can be tapped; when October 2024 is selected, "Previous period" is disabled

### Requirement: INSIGHTS-33.2 (e2e) Swiping on the period name or the content

WHEN the user swipes right on the period name or the content below it, the mobile app SHALL select the previous period; WHEN the user swipes left, the mobile app SHALL select the next period; when there is no period in that direction, the swipe has no effect; swiping up does not change the selected period.

#### Scenario: swiping right, then left

- **WHEN** on iOS, with expenses this month and last month, while this month, the latest, is selected, the period name is swiped right and then left
- **THEN** after the right swipe last month is selected and "Next period" can be tapped; after the left swipe it is this month again, and "Next period" is disabled

#### Scenario: swiping on the content

- **WHEN** on iOS, with expenses this month and last month, while this month, the latest, is selected, the total card is swiped right
- **THEN** last month is selected

#### Scenario: swiping left on the latest period

- **WHEN** while the latest month is selected, the period name is swiped left
- **THEN** the selected period does not change

#### Scenario: swiping up and down

- **WHEN** the content is swiped up
- **THEN** the selected period does not change

### Requirement: INSIGHTS-34.1 When there is only one period

WHILE in month or year mode and this mode has only one period, the mobile app SHALL show the period name as text only: there is no "Previous period" or "Next period", the period name is not a button and has no arrow after it, and tapping or swiping on it has no effect. Custom mode has no period name (INSIGHTS-28.2).

#### Scenario: only one month

- **WHEN** there are only expenses dated `2025-01-20`
- **THEN** "January 2025" is text, not a button; there is no "Previous period" or "Next period"

#### Scenario: several months, only one year

- **WHEN** the expenses are in January and March 2025, and year mode is switched to
- **THEN** "2025" is text, not a button; there is no "Previous period" or "Next period"

### Requirement: INSIGHTS-35.1 The period picker

WHEN the user taps the period name, the mobile app SHALL open the period picker, listing only the periods of the current kind (INSIGHTS-4.1); choosing a period in the period picker selects it. For each platform's period picker, see INSIGHTS-36.2 to INSIGHTS-39.1.

#### Scenario: only months with expenses are listed

- **WHEN** the expenses' dates are `2024-11-10`, `2025-01-20` and `2025-03-10`, and "Choose period. March 2025" is tapped in month mode
- **THEN** the period picker's 2025 has only January and March, and its 2024 only November, with no other months

### Requirement: INSIGHTS-36.2 (e2e) The month picker on iOS

WHERE iOS, WHEN the user taps the period name in month mode, the mobile app SHALL raise a sheet titled "Period" from the bottom, with a button named "Cancel" on the left, a button named "Done" on the right, and in the middle the two rows "Year" and "Month", each with a system menu: Year lists the years with counted expenses from newest to oldest, and Month lists the month periods of the year chosen in Year, in month order, showing the selected period at first; when another year is chosen in Year, Month changes to the same month of that year, or to that year's latest month when that year does not have that month. Tapping "Done" selects the month on the sheet and closes the sheet; tapping "Cancel" or swiping down closes the sheet, and the selected period does not change.

#### Scenario: choosing a month

- **WHEN** on iOS, while March 2025 is selected, the period name is tapped, "January" is chosen in Month, and "Done" is tapped
- **THEN** the sheet closes, and the selected period is "January 2025"

#### Scenario: changing the year

- **WHEN** on iOS, the expenses' dates are `2024-11-10`, `2025-01-20` and `2025-03-10`, and while March 2025 is selected, the period name is tapped, "2024" is chosen in the sheet's Year, and "Done" is tapped
- **THEN** the selected period is "November 2024"

#### Scenario: cancel

- **WHEN** on iOS, while March 2025 is selected, the period name is tapped, and after "January" is chosen in Month, "Cancel" is tapped
- **THEN** the sheet closes, and the selected period is still "March 2025"

### Requirement: INSIGHTS-37.1 (e2e) The year menu on iOS

WHERE iOS, WHILE year mode has 2 to 8 periods, the mobile app SHALL make the period name a system menu listing these years from newest to oldest, with a checkmark on the selected year; choosing a year selects it.

#### Scenario: choosing last year

- **WHEN** on iOS there are expenses this year and last year, and while year mode has this year selected, the period name is tapped and last year is chosen
- **THEN** the selected period is last year

### Requirement: INSIGHTS-38.2 (manual) The picker on iOS when there are many years

WHERE iOS, WHILE year mode has 9 or more periods, WHEN the user taps the period name, the mobile app SHALL raise a sheet titled "Period" from the bottom: with 9 to 24 periods, the sheet holds a wheel of years from oldest to newest, showing the selected year at first, with ✕ named "Cancel" on the left and ✓ named "Done" on the right; tapping "Done" selects the year on the wheel, and tapping "Cancel" or swiping down leaves the selected period unchanged; with 25 or more, the sheet holds "AVAILABLE PERIODS" and a list of years from newest to oldest, with a checkmark on the selected year and ✕ named "Close" on the left; tapping a year selects it and closes the sheet, and tapping "Close" or swiping down leaves the selected period unchanged.

#### Scenario: wheel

- **WHEN** on an iPhone with one expense each year from 2001 to 2012, while year mode has 2012 selected, "Choose period. 2012" is tapped, the wheel is turned to 2005, and "Done" is tapped
- **THEN** the sheet shows 2012 at first; after Done is tapped, the selected period is "2005"

#### Scenario: list

- **WHEN** with one expense each year from 1991 to 2025, "Choose period. 2025" is tapped in year mode, and "2000" is tapped
- **THEN** the list runs from 2025 at the top to 1991, with a checkmark on 2025; after the tap the sheet closes, and the selected period is "2000"

### Requirement: INSIGHTS-39.1 The period picker on Android

WHERE Android, WHEN the user taps the period name, the mobile app SHALL pop up a dialog: in month mode its title is "Select Month", and when there are two or more years, at the top are "YEAR" and year buttons from newest to oldest, named "Year <year>", with the year being viewed marked as selected, and below are "MONTH", the year being viewed, and that year's month periods from newest to oldest, each month a button that shows the month and is named with the period name; the year being viewed is at first the year of the selected period, and tapping a year button changes only the months listed below. In year mode the title is "Select Year", and below it are "YEAR" and the years from newest to oldest, each year a button named with that year. The selected period has a checkmark and is marked as selected; tapping a month or a year selects it and closes the dialog; tapping the button named "Close <title>", pressing the back button or tapping outside the dialog closes the dialog, and the selected period does not change.

#### Scenario: Select Month

- **WHEN** on Android, the expenses' dates are `2024-11-10`, `2025-01-20` and `2025-03-10`, and "Choose period. March 2025" is tapped while March 2025 is selected
- **THEN** "Select Month" pops up with, in order, "YEAR", "Year 2025" (selected) and "Year 2024", then "MONTH", "2025", "March" (checkmark, selected) and "January", and the months are named "March 2025" and "January 2025"

#### Scenario: viewing another year

- **WHEN** on Android, the expenses' dates are `2024-11-10`, `2025-01-20` and `2025-03-10`, "Choose period. March 2025" is tapped while March 2025 is selected, and "Year 2024" is tapped
- **THEN** the dialog stays open, "Year 2024" is selected, and under "MONTH" are "2024" and "November"; the selected period is still "March 2025"

#### Scenario: choosing a month

- **WHEN** on Android, the expenses' dates are `2024-11-10`, `2025-01-20` and `2025-03-10`, "Choose period. March 2025" is tapped while March 2025 is selected, "Year 2024" is tapped, and then "November" is tapped
- **THEN** the dialog closes, and the selected period is "November 2024"

#### Scenario: only one year

- **WHEN** the expenses are only in January and March 2025, and "Choose period. March 2025" is tapped
- **THEN** the dialog has no "YEAR" or year buttons, only "MONTH", "2025", "March" and "January"

#### Scenario: Select Year

- **WHEN** on Android, the expenses' dates are `2024-11-10`, `2025-01-20` and `2025-03-10`, "Choose period. 2025" is tapped while year mode has 2025 selected, and then "2024" is tapped
- **THEN** "Select Year" pops up with, in order, "YEAR", "2025" (checkmark, selected) and "2024"; after the tap the dialog closes, and the selected period is "2024"

#### Scenario: closing

- **WHEN** while the dialog is open, "Close Select Month" is tapped, the back button is pressed, or outside the dialog is tapped
- **THEN** the dialog closes, and the selected period does not change

### Requirement: INSIGHTS-40.1 The selected period no longer has expenses

IF the period selected in month or year mode is no longer a period because expenses changed, THEN the mobile app SHALL select instead the latest period of the same kind in the same year, or the latest period when the same year has none; when there are no periods at all, it shows the message of INSIGHTS-18.1. Custom mode does not select another period, and From and To do not change (INSIGHTS-46.1).

#### Scenario: the same year still has months

- **WHEN** the name "Taylor" was saved, there are personal expenses in November 2024 and January 2025 and Brisbane's "Dinner" in March 2025, in which Taylor has a share; while personal Insights has March 2025 selected, Dinner's date is changed to `2024-11-15` on Edit Expense and Save is tapped
- **THEN** back on Insights, the selected period is "January 2025"

#### Scenario: the same year has none left

- **WHEN** there are a personal expense in November 2024 and Dinner in March 2025, and Dinner's date is changed to `2024-08-15` while March 2025 is selected
- **THEN** the selected period is "November 2024"

#### Scenario: none left

- **WHEN** there is only Dinner, and while personal Insights is open, Dinner is changed so that only Casey shares it
- **THEN** personal Insights shows only "No expenses yet" and "Add an expense to see spending insights."

### Requirement: INSIGHTS-41.1 On iOS, goes back only on a swipe from the screen's edge

WHERE iOS, WHILE Insights is open, the mobile app SHALL let the user go back only by swiping right from the left edge of the screen; swiping right anywhere else on the screen does not go back.

#### Scenario: swiping right from the middle

- **WHEN** on iOS, Insights is swiped right from the middle of the screen
- **THEN** Insights stays open

#### Scenario: swiping right from the left edge

- **WHEN** the screen is swiped right from its left edge
- **THEN** it returns to the screen below

### Requirement: INSIGHTS-42.1 (manual) How swiping between periods feels

The mobile app SHALL decide as soon as the finger starts moving whether it is changing the period or scrolling the content, and keep that decision; when changing the period, the screen follows the finger, and after release the new period slides in.

#### Scenario: a diagonal swipe

- **WHEN** the total card is swiped diagonally to the right, more horizontally than vertically
- **THEN** the screen follows the finger, after release it changes to the previous period, and the content does not scroll

#### Scenario: swiping up and down

- **WHEN** while the content is longer than the screen, the content is swiped up
- **THEN** the content scrolls, the selected period does not change, and the screen does not move sideways

### Requirement: INSIGHTS-43.1 (manual) The Period sheet on iOS uses ✕ and ✓

WHERE iOS, the mobile app SHALL make the Period sheet's Cancel and Close the ✕ icon and its Done the prominent ✓ icon, the same as the header's buttons (SHELL-47.2).

#### Scenario: month picker

- **WHEN** on iOS, the period name is tapped in month mode
- **THEN** the sheet has ✕ on the left and a prominent ✓ on the right, in the system's colors

### Requirement: INSIGHTS-44.1 A date range's period

WHEN given start and end dates, the domain package SHALL take the counted expenses (INSIGHTS-1.1 to INSIGHTS-3.1) dated from the start date to the end date (the two days included) as one period, and work out each currency's total, categories and chart by INSIGHTS-5.1 to INSIGHTS-8.1, INSIGHTS-10.1 and INSIGHTS-11.1; this period has no comparison (INSIGHTS-9.1), and it has no currencies when the range has no counted expenses. IF a currency's total in the range is more than 9,007,199,254,740,991, THEN the domain package SHALL refuse to calculate this range.

#### Scenario: the two end days included

- **WHEN** the expenses' dates are `2025-01-09`, `2025-01-10`, `2025-01-20` and `2025-01-21`, their amounts are 100, 200, 400 and 800 USD, and the range is `2025-01-10` to `2025-01-20`
- **THEN** USD's total is 600

#### Scenario: across months and years

- **WHEN** `2024-12-31` has 200 USD, `2025-01-02` has 300 USD, `2025-02-01` has 500 USD, and the range is `2024-12-15` to `2025-01-15`
- **THEN** USD's total is 500, with no comparison

#### Scenario: a single day

- **WHEN** `2025-01-10` has 200 USD and 2000 JPY, `2025-01-11` has 400 USD, and the range is `2025-01-10` to `2025-01-10`
- **THEN** the order is JPY 2000 and USD 200

#### Scenario: categories and chart

- **WHEN** the range has 600 USD of Food and 200 USD of Travel, outside the range there is also 5000 USD of Travel, and the preference is Auto
- **THEN** USD's categories are, in order, Food 600, 75% and Travel 200, 25%, and the chart is a donut chart drawing these two categories

#### Scenario: with no matching category, the latest-dated snapshot in the range is used

- **WHEN** three expenses have the `categoryId` `gone`, which is not in the list: the one on `2025-01-05` has the snapshot "Snacks", the one on `2025-01-20` "Treats", and the one on `2025-02-10` "Sweets"; the range is `2025-01-01` to `2025-01-31`
- **THEN** the category's name is Treats

#### Scenario: no counted expenses in the range

- **WHEN** there are only expenses on `2025-03-10`, and the range is `2025-01-01` to `2025-01-31`; or the range has only expenses with an amount of 0
- **THEN** there are no currencies, and it is not a refusal to calculate

#### Scenario: personal context

- **WHEN** in the personal context, the range has 1200 in the personal space and a group expense of 10000 in which the personal participant's share is 2000
- **THEN** the total is 3200

#### Scenario: exactly at the limit

- **WHEN** `2024-12-31` has 9,007,199,254,740,990 USD, `2025-01-01` has 1 USD, and the range is `2024-12-31` to `2025-01-01`
- **THEN** USD's total is 9,007,199,254,740,991

#### Scenario: the range's total exceeds the limit

- **WHEN** `2024-12-31` has 9,007,199,254,740,990 USD, `2025-01-01` has 2 USD, neither of the two years exceeds the limit on its own, and the range is `2024-12-31` to `2025-01-01`
- **THEN** it refuses to calculate this range

### Requirement: INSIGHTS-45.1 A period specified by the URL

WHEN the URL of personal or group Insights (INSIGHTS-13.1, INSIGHTS-14.1) has `period=<YYYY-MM>`, the mobile app SHALL open in month mode with that month selected; when it has `period=<YYYY>`, it SHALL open in year mode with that year selected. When the specified month or year is not a period, it SHALL select instead the latest period of the same kind in the same year, or the latest period of the same kind when the same year has none (as in INSIGHTS-40.1). When it has `from=<YYYY-MM-DD>` and `to=<YYYY-MM-DD>`, it SHALL open in custom mode with From and To set to these two dates, a date later than today changed to today, and `period` is then ignored. IF `from` and `to` are not both given, or one of them is not a valid expense date (LEDGER-9.1), THEN the mobile app SHALL treat the URL as having no `from` and `to` and open by `period`; IF `period` is not a valid month or year, THEN the mobile app SHALL treat the URL as having no `period`. When it has neither of the two kinds, the URL specifies no period (INSIGHTS-21.2).

#### Scenario: month

- **WHEN** the expenses' dates are `2024-12-31`, `2025-01-20` and `2025-03-10`, and the app is opened with `/insights?period=2025-01`
- **THEN** Month is marked, and the selected period is "January 2025", not the latest, "March 2025"

#### Scenario: year

- **WHEN** the expenses' dates are `2024-12-31`, `2025-01-20` and `2025-03-10`, and the app is opened with `/insights?period=2024`
- **THEN** Year is marked, and the selected period is "2024"

#### Scenario: the month has no expenses

- **WHEN** the expenses' dates are `2024-12-31`, `2025-01-20` and `2025-03-10`, and the app is opened with `/insights?period=2025-02`; or the app is opened with `/insights?period=2026-10`
- **THEN** the selected period is, respectively, "March 2025", the latest in the same year, and "March 2025", the latest when the same year has no month periods

#### Scenario: the year has no expenses

- **WHEN** the expenses' dates are `2024-12-31`, `2025-01-20` and `2025-03-10`, and the app is opened with `/insights?period=2023`
- **THEN** Year is marked, and the selected period is the latest, "2025"

#### Scenario: a date range

- **WHEN** today is `2026-10-30`, there are 100 USD on `2024-12-31`, 200 USD on `2025-01-20` and 300 USD on `2025-03-10`, and the app is opened with `/insights?from=2025-01-01&to=2025-01-31`
- **THEN** Custom is marked, From and To are "Jan 1, 2025" and "Jan 31, 2025", and the total is "$2.00"

#### Scenario: later than today

- **WHEN** today is `2026-10-30`, and the app is opened with `/insights?from=2026-10-01&to=2026-10-31`
- **THEN** From is "Oct 1, 2026", and To is "Oct 30, 2026"

#### Scenario: the two kinds together

- **WHEN** the expenses' dates are `2024-12-31`, `2025-01-20` and `2025-03-10`, and the app is opened with `/insights?period=2024-12&from=2025-01-01&to=2025-01-31`
- **THEN** Custom is marked, and From and To are "Jan 1, 2025" and "Jan 31, 2025"

#### Scenario: an invalid period

- **WHEN** the expenses' dates are `2024-12-31`, `2025-01-20` and `2025-03-10`, and the app is opened with `/insights?period=2025-13`, `/insights?period=abc`, `/insights?from=2025-01-01`, or `/insights?from=2025-02-30&to=2025-03-10`
- **THEN** each time Month is marked, and the selected period is the latest, "March 2025"

#### Scenario: period is used when the start and end dates are invalid

- **WHEN** the expenses' dates are `2024-12-31`, `2025-01-20` and `2025-03-10`, and the app is opened with `/insights?period=2025-01&from=2025-02-30&to=2025-03-10`, or `/insights?period=2025-01&from=2025-01-05`
- **THEN** each time Month is marked, and the selected period is "January 2025"

#### Scenario: a group's Insights

- **WHEN** Brisbane has expenses of 2500 USD on `2026-09-30` and 6000 USD on `2026-10-29`, and the app is opened with `/groups/insights?groupId=<Brisbane's group ID>&period=2026-09`
- **THEN** the selected period is "September 2026", and the total is "$25.00"

### Requirement: INSIGHTS-46.1 Custom mode

WHEN the user chooses "Custom" in month or year mode, the mobile app SHALL switch to custom mode, with From the first day of the selected period and To its last day, or today when that is later than today. WHILE Insights is in custom mode, the mobile app SHALL show a row below "Period aggregation": two date fields named "From" and "To", with "–" between them, showing dates in the phone region's date format (LEDGER-30.3), on both of which today is the latest date that can be chosen; the total card and each currency's categories and chart are all worked out for the range from From to To by INSIGHTS-44.1, from To to From when From is later than To, and the total card has no comparison; choosing a date immediately shows the new range, and swiping on the content does not change the period. When expenses change because they are edited, moved to the trash, or changed by an applied received event, custom mode does not select another period by INSIGHTS-40.1: it stays in custom mode, From and To do not change, and it shows the changed expenses. When there are counted expenses but none in the range, it SHALL show below From and To only the heading "No Expenses in These Dates" and "Choose other dates to see spending insights.", with no "Chart visualization" menu in the header; when there are no counted expenses at all, INSIGHTS-18.1 applies, with no "Period aggregation" and no From and To; when the domain refuses to calculate this range (INSIGHTS-44.1), it SHALL show below From and To only the heading and the sentence of INSIGHTS-20.1, and the header has no such menu either; when the domain refuses to calculate the month and year periods (INSIGHTS-12.1), custom mode too shows only those two lines by INSIGHTS-20.1, with no "Period aggregation" and no From and To, even when the totals in the range do not exceed the limit. WHEN the user chooses "Month" or "Year" in custom mode, the mobile app SHALL switch to that mode and select the month or year of the range's last day, selecting another by INSIGHTS-45.1 when that is not a period.

#### Scenario: from month to custom

- **WHEN** today is `2026-10-30`, there are 100 USD on `2025-01-20` and 200 USD on `2025-03-10`, and "Custom" is chosen while March 2025 is selected
- **THEN** Custom is marked, From is "Mar 1, 2025", To is "Mar 31, 2025", the total is "$2.00", and there is no comparison

#### Scenario: this month and this year

- **WHEN** today is `2026-10-30`, and "Custom" is chosen while October 2026 is selected; or "Custom" is chosen while year mode has 2026 selected
- **THEN** From is "Oct 1, 2026" and "Jan 1, 2026" respectively, and To is "Oct 30, 2026" each time

#### Scenario: changing the dates

- **WHEN** the chart type is Auto, there are 800 USD of Food & Dining on `2025-01-20` and 1200 USD of Transportation on `2025-03-10`, and From is set to `2025-01-01` and To to `2025-03-31`
- **THEN** the total card is, in order, "TOTAL SPENT" and "$20.00", with no comparison; the category rows are, in order, Transportation "$12.00 · 60.0%" and Food & Dining "$8.00 · 40.0%", and the chart is a donut chart

#### Scenario: no date after today

- **WHEN** today is `2026-10-30`, and the date picker of From or To is opened
- **THEN** `2026-10-30` is the latest date that can be chosen

#### Scenario: From later than To

- **WHEN** there are 800 USD on `2025-01-20` and 1200 USD on `2025-03-10`, and From is set to `2025-03-31` and To to `2025-01-01`
- **THEN** the total is still "$20.00"

#### Scenario: no expenses in the range

- **WHEN** the expenses' dates are `2025-01-20` and `2025-03-10`, and From is set to `2025-02-01` and To to `2025-02-28`
- **THEN** below From and To there are only the heading "No Expenses in These Dates" and "Choose other dates to see spending insights.", with no total card, and the header has no "Chart visualization"; "Period aggregation", From and To are all still there

#### Scenario: no expenses at all

- **WHEN** personal Insights is opened with `/insights?from=2026-10-01&to=2026-10-30` after the app launches for the first time
- **THEN** only "No expenses yet" and "Add an expense to see spending insights." show, with no "Period aggregation", From or To

#### Scenario: an expense in the range moved out of it

- **WHEN** there are an expense on `2024-11-10` and "Coffee run" on `2025-03-10`, and while From is `2025-03-01` and To is `2025-03-31`, Coffee run's date is changed to `2024-11-15` on Edit Expense and Save is tapped
- **THEN** back on Insights, Custom is still marked, From and To are still "Mar 1, 2025" and "Mar 31, 2025", below them are only "No Expenses in These Dates" and "Choose other dates to see spending insights.", and it has not changed to November 2024

#### Scenario: month and year totals exceed the limit

- **WHEN** 2026's USD expenses add up to more than 9,007,199,254,740,991, `2025-01-20` also has an expense of 8.75 USD, and personal Insights is opened with `/insights?from=2025-01-01&to=2025-01-31`
- **THEN** only "Totals Too Large" and "These totals are too large to show." show, with no "Period aggregation", From or To

#### Scenario: a group's Insights

- **WHEN** the name is "Taylor", Brisbane has Dinner of 60.00 USD on `2025-01-20`, paid by Casey and split between Taylor, Casey and Blake, "Custom" is chosen on Brisbane's Insights, and From is set to `2025-01-01` and To to `2025-01-31`
- **THEN** the total card is, in order, "TOTAL SPENT", "$60.00" and "Your share: $20.00"

#### Scenario: back to month and year

- **WHEN** the expenses' dates are `2024-12-31`, `2025-01-20` and `2025-03-10`, and "Month" is chosen while From is `2025-01-01` and To is `2025-03-31`; or "Year" is chosen
- **THEN** the selected period is "March 2025" and "2025" respectively

#### Scenario: the month has no expenses when switching back to month

- **WHEN** the expenses' dates are `2024-12-31`, `2025-01-20` and `2025-03-10`, and "Month" is chosen while From is `2025-01-01` and To is `2025-02-28`
- **THEN** the selected period is the latest in the same year, "March 2025"

#### Scenario: the range's total exceeds the limit

- **WHEN** neither 2025's nor 2026's USD expenses add up to more than 9,007,199,254,740,991 on their own, but together they do, and From and To include these two years
- **THEN** below From and To are only "Totals Too Large" and "These totals are too large to show."; after the range is narrowed to 2026, 2026's total shows

### Requirement: INSIGHTS-47.1 Tapping a category's row opens the category expenses screen

WHEN the user taps a category's row on personal, group or archived group Insights, the mobile app SHALL push this category's category expenses screen in the tab Insights is in, on top of Insights, titled with the row's category name, with the same tab still selected in the tab bar; tapping two times in a row pushes only one. Going back or pressing Android's back button returns to Insights, with its mode, selected period, From and To all the same as before the tap; when expenses changed in between, Insights shows the changed expenses: a period selected in month or year mode that is no longer a period is replaced by INSIGHTS-40.1, and custom mode's From and To do not change (INSIGHTS-46.1).

#### Scenario: personal Insights

- **WHEN** January 2025 has 600 USD of Food & Dining and 200 USD of Transportation, and the Food & Dining row is tapped on personal Insights
- **THEN** Expenses is still selected in the tab bar, and the Expenses tab's stack, from bottom to top, is the "Expenses" root screen, "Insights" and "Food & Dining"

#### Scenario: a group's Insights

- **WHEN** Brisbane has Dinner in Food & Dining, and the Food & Dining row is tapped on Brisbane's Insights
- **THEN** Groups is still selected in the tab bar, and the top two of the Groups tab's stack are "Insights" and "Food & Dining" above it

#### Scenario: an archived group's Insights

- **WHEN** after Brisbane is archived, the Food & Dining row is tapped on Brisbane's Insights in the Settings tab
- **THEN** Settings is still selected in the tab bar, and the top two of the Settings tab's stack are "Insights" and "Food & Dining" above it

#### Scenario: tapping two times in a row

- **WHEN** the Food & Dining row is tapped two times in a row
- **THEN** only one "Food & Dining" is pushed; going back once returns to Insights

#### Scenario: going back

- **WHEN** there are expenses in 2024 and 2025, the Food & Dining row is tapped while year mode has 2024 selected, and then the user goes back, or presses the back button on Android
- **THEN** back on Insights, Year is still marked, and the selected period is still "2024"

#### Scenario: opening from custom mode and going back

- **WHEN** the Food & Dining row is tapped while From is `2025-01-01` and To is `2025-01-31`, and then the user goes back
- **THEN** Custom is still marked, and From and To are still these two dates

#### Scenario: the selected month has no expenses left in between

- **WHEN** there are Transportation's "Bus" on `2026-09-15` and Food & Dining's "Coffee run" on `2026-10-29`; while October 2026 is selected, the Food & Dining row is tapped, Coffee run is moved to the trash from its details screen, and then the user goes back
- **THEN** before going back, the top of the category expenses screen is still "October 2026", "$0.00" and "0 expenses" (INSIGHTS-52.2); back on Insights, the selected period is "September 2026", with only the Transportation row

### Requirement: INSIGHTS-48.1 The period, amount and count at the top of the category expenses screen

The mobile app SHALL show three lines at the top of the category expenses screen, from top to bottom: its period, amount and count. The period is the period name in month and year modes, and "<first day of the range> – <last day of the range>" in custom mode, the two dates in the phone region's date format (LEDGER-30.3), with To as the first day when From is later than To; the amount is the sum of the card amounts of the cards below (INSIGHTS-49.1), which is the amount of that row on Insights, in the phone region's currency format; the count is the number of expenses below, "<count> expenses", or "1 expense" when there is only one, written as digits only, with no thousands separators; before the stored expenses are read, neither the amount nor the count shows. The screen reader reads these three lines as one item, "Spent in <period> <amount>. <count>.", written the same way as the total at the top of the expense list (LEDGER-35.6); it is read this way also when there are none, for example "Spent in October 2026 $0.00. 0 expenses.", not replaced by LEDGER-35.6's "Nothing spent in …" for no cards; before reading finishes, this item reads only the period.

#### Scenario: month

- **WHEN** January 2025 has two Food & Dining expenses of 600 USD and 250 USD, and 200 USD of Transportation, and the Food & Dining row is tapped while January 2025 is selected
- **THEN** the top is, in order, "January 2025", "$8.50" and "2 expenses"; the screen reader reads them as one item, "Spent in January 2025 $8.50. 2 expenses."

#### Scenario: year

- **WHEN** January and March 2025 each have a Food & Dining expense of 600 USD, and the Food & Dining row is tapped while year mode has 2025 selected
- **THEN** the top is, in order, "2025", "$12.00" and "2 expenses"

#### Scenario: a custom range

- **WHEN** From is `2025-01-01`, To is `2025-01-31`, the range has only one Food & Dining expense of 600 USD, and the Food & Dining row is tapped
- **THEN** the top is, in order, "Jan 1, 2025 – Jan 31, 2025", "$6.00" and "1 expense"; the screen reader reads "Spent in Jan 1, 2025 – Jan 31, 2025 $6.00. 1 expense."

#### Scenario: From later than To

- **WHEN** the Food & Dining row is tapped while From is `2025-03-31` and To is `2025-01-01`
- **THEN** the period is "Jan 1, 2025 – Mar 31, 2025"

#### Scenario: a single day

- **WHEN** the Food & Dining row is tapped while From and To are both `2025-01-10`
- **THEN** the period is "Jan 10, 2025 – Jan 10, 2025"

#### Scenario: the phone's region is not the United States

- **WHEN** the phone's first preferred language and region is French (Australia), From is `2025-01-01`, To is `2025-01-31`, the range has 600 AUD of Food & Dining, and the Food & Dining row is tapped
- **THEN** the top is, in order, "1 Jan 2025 – 31 Jan 2025", "$6.00" and "1 expense"

#### Scenario: before reading finishes

- **WHEN** January 2025 has two Food & Dining expenses of 600 USD and 250 USD, and 200 USD of Transportation, the Food & Dining row is tapped while January 2025 is selected, and the category expenses screen has not finished reading the stored expenses
- **THEN** there is no amount or count, and no "0 expenses", and the screen reader cannot read an amount or a count either; after reading, "$8.50" and "2 expenses" show

### Requirement: INSIGHTS-49.1 The category expenses screen lists the expenses Insights counts in that row

The mobile app SHALL list below those three lines of the category expenses screen, from top to bottom in LEDGER-28.1's order, a card for each expense Insights counts in that row in its period and its currency, that is, those of the counted expenses (INSIGHTS-16.1) dated in the period, in the same currency and merged into this category (INSIGHTS-6.2, INSIGHTS-17.1), as listed for that row by the domain (INSIGHTS-55.1), with the date shown above each run of cards of the same day by LEDGER-102.1; expenses that are not counted are not listed, for example a group expense you have no share in. The category expenses screen has no sort order or filter of its own: when the expense list or the group's screen has another sort order chosen (LEDGER-121.1), its cards still follow LEDGER-28.1's order; when those two screens have a filter (LEDGER-129.1), it still lists all these expenses, and, like Insights, does not follow the filter (LEDGER-35.6). Opened from personal Insights, the cards are the same as on the expense list (LEDGER-33.5, LEDGER-65.4), and the card amount is the amount Insights counts (INSIGHTS-1.1); opened from a group's Insights, the cards are the same as on the group's screen (GROUPS-61.7), their card amount too. When there are more of these expenses than fit on the screen and near it above and below, it SHALL draw only the cards on and near the screen, as in LEDGER-118.2, and the amount and count are still worked out from all the expenses.

#### Scenario: personal Insights shows your share

- **WHEN** the name is "Taylor", and there are the personal expense "Coffee run" of 875 USD on `2026-10-29` and Brisbane's "Dinner" of 6000 USD on `2026-10-30`, paid by Casey and split between Taylor, Casey and Blake in that order, both expenses in Food & Dining; the Food & Dining row is tapped while personal Insights has October 2026 selected
- **THEN** the top is "October 2026", "$28.75" and "2 expenses"; below are, in order, "Oct 30, 2026", Dinner's card, "Oct 29, 2026" and Coffee run's card, and the dates are headings; Dinner's card shows, in order, "Dinner", "$20.00", "Food & Dining", "Brisbane", and Coffee run's shows, in order, "Coffee run", "$8.75", "Food & Dining"

#### Scenario: a group's Insights shows the full amount

- **WHEN** the name is "Taylor", there are the personal expense "Coffee run" of 875 USD on `2026-10-29` and Brisbane's "Dinner" of 6000 USD on `2026-10-30`, paid by Casey and split between Taylor, Casey and Blake, both expenses in Food & Dining, and the Food & Dining row is tapped while Brisbane's Insights has October 2026 selected
- **THEN** the top is "October 2026", "$60.00" and "1 expense"; Dinner's card shows, in order, "Dinner", "$60.00", "Food & Dining", "Paid by Casey"

#### Scenario: a group expense that has nothing to do with you

- **WHEN** the name is "Taylor", there are the personal expense "Coffee run" of 875 USD on `2026-10-29` and Brisbane's "Dinner" of 6000 USD on `2026-10-30`, paid by Casey and split between Taylor, Casey and Blake, both expenses in Food & Dining, and Brisbane also has "Taxi" of 900 USD on `2026-10-30` in Food & Dining, paid by Casey and shared only by Blake
- **THEN** the Food & Dining opened from personal Insights is still "$28.75" and "2 expenses", with no Taxi card; the one opened from Brisbane's Insights is "$69.00" and "2 expenses", with a Taxi card

#### Scenario: you only paid

- **WHEN** the name is "Taylor", there are the personal expense "Coffee run" of 875 USD on `2026-10-29` and Brisbane's "Dinner" of 6000 USD on `2026-10-30`, paid by Casey and split between Taylor, Casey and Blake, both expenses in Food & Dining, and Brisbane also has "Snacks" of 1200 USD in Food & Dining, paid by Taylor and shared only by Casey and Blake
- **THEN** the Food & Dining opened from personal Insights has no Snacks card, although the expense list has it

#### Scenario: other categories and other periods

- **WHEN** there are Food & Dining's "Lunch" on `2025-01-10`, Transportation's "Bus" on `2025-01-11` and Food & Dining's "Brunch" on `2025-03-10`, and the Food & Dining row is tapped while January 2025 is selected
- **THEN** there is only Lunch's card

#### Scenario: other currencies

- **WHEN** January 2025 has Food & Dining's "Lunch" of 600 USD and "Ramen" of 2000 JPY, and the Food & Dining under "USD categories" is tapped; or the one under "JPY categories"
- **THEN** they are "$6.00", "1 expense" and Lunch's card, and "¥2,000", "1 expense" and Ramen's card, respectively

#### Scenario: a custom range includes the two end days

- **WHEN** Food & Dining's expenses are dated `2025-01-09`, `2025-01-10`, `2025-01-20` and `2025-01-21`, and the Food & Dining row is tapped while From is `2025-01-10` and To is `2025-01-20`
- **THEN** there are only the cards of the two expenses on `2025-01-20` and `2025-01-10`, from top to bottom

#### Scenario: order on the same day

- **WHEN** "E", "F" and "D", all dated `2025-01-10` and in Food & Dining, are added in that order, and the Food & Dining row is tapped
- **THEN** "Jan 10, 2025" shows only once, and the cards below it are, from top to bottom, D, F, E

#### Scenario: the list's sort order changed

- **WHEN** the name is "Taylor", there are the personal expense "Coffee run" of 875 USD on `2026-10-29` and Brisbane's "Dinner" of 6000 USD on `2026-10-30`, paid by Casey and split between Taylor, Casey and Blake, both expenses in Food & Dining, and Brisbane also has Food & Dining's "Lunch" of 3000 USD on `2026-10-30`, added after Dinner, paid by Casey and shared by Taylor and Casey; the sort order of both the expense list and Brisbane's screen is changed to Oldest First, and then Food & Dining is opened from personal Insights and from Brisbane's Insights
- **THEN** the expense list is, from top to bottom, Coffee run, Dinner, Lunch, and Brisbane's screen is Dinner, Lunch; the Food & Dining opened from personal Insights is still, from top to bottom, Lunch, Dinner, Coffee run, and the one opened from Brisbane's Insights is still Lunch, Dinner

#### Scenario: the list has a filter

- **WHEN** the name is "Taylor", there are the personal expense "Coffee run" of 875 USD on `2026-10-29` and Brisbane's "Dinner" of 6000 USD on `2026-10-30`, paid by Casey and split between Taylor, Casey and Blake, both expenses in Food & Dining, the expense list's filter is Ledger's Personal, Brisbane's screen's filter is Amount's Min "100", and then Food & Dining is opened from personal Insights and from Brisbane's Insights
- **THEN** the expense list has only Coffee run, and Brisbane's screen has no cards; the Food & Dining opened from personal Insights is still "$28.75", Dinner and Coffee run, and the one opened from Brisbane's Insights is still "$60.00" and Dinner

#### Scenario: a renamed category

- **WHEN** the name is "Taylor", there are the personal expense "Coffee run" of 875 USD on `2026-10-29` and Brisbane's "Dinner" of 6000 USD on `2026-10-30`, paid by Casey and split between Taylor, Casey and Blake, both expenses in Food & Dining, the personal space's Food & Dining is renamed "Meals" on Manage Categories, and personal Insights has the two rows Meals and Food & Dining
- **THEN** tapping the Meals row gives the title "Meals" and only Coffee run's card; tapping the Food & Dining row gives only Dinner's card

#### Scenario: categories whose names differ only in case

- **WHEN** Tokyo and Brisbane are created in that order, Tokyo's category is "flights" and Brisbane's is "Flights"; Brisbane's "To Brisbane" of 300 USD is added first, then Tokyo's "To Tokyo" of 200 USD, each paid by Taylor and shared by Taylor alone; personal Insights has only one row, "flights" (INSIGHTS-17.1), and that row is tapped
- **THEN** the title is "flights", the top is "$5.00" and "2 expenses", and the cards, from top to bottom, are To Tokyo and To Brisbane; the category on To Brisbane's card is still its own "Flights"

#### Scenario: an archived category

- **WHEN** Shopping is archived while Shopping has "Shoes" of 875 USD, and the Shopping row is tapped
- **THEN** the title is "Shopping", with no "(Archived)"; the category on Shoes' card is "Shopping (Archived)"

#### Scenario: an archived group

- **WHEN** the name is "Taylor", Brisbane has "Dinner" of 6000 USD on `2026-10-30` in Food & Dining, paid by Casey and split between Taylor, Casey and Blake, and after Brisbane is archived, the Food & Dining row is tapped on Brisbane's Insights in the Settings tab
- **THEN** Dinner's card shows, in order, "Dinner", "$60.00", "Food & Dining", "Paid by Casey"

#### Scenario: 300 expenses

- **WHEN** there are 300 personal expenses, "Expense 1" to "Expense 300", added in that order, all dated `2026-11-18`, each 100 USD and all in Food & Dining, and the Food & Dining row is tapped while November 2026 is selected
- **THEN** fewer than 300 cards are drawn, in order downward from Expense 300 at the top, with none skipped in between; the top is "$300.00" and "300 expenses"

### Requirement: INSIGHTS-50.1 Tapping a card on the category expenses screen pushes its details screen

WHEN the user taps a card on the category expenses screen, the mobile app SHALL push this expense's details screen (LEDGER-37.3, LEDGER-66.6) in the same tab, the same as when opened from the expense list or the group's screen, with the title and the URL LEDGER-36.1 and GROUPS-63.1 give for that tab, and with the same tab still selected in the tab bar; tapping two times in a row also pushes only one details screen, and going back or pressing Android's back button returns to the category expenses screen.

#### Scenario: personal Insights

- **WHEN** the name is "Taylor", there are the personal expense "Coffee run" of 875 USD on `2026-10-29` and Brisbane's "Dinner" of 6000 USD on `2026-10-30`, paid by Casey and split between Taylor, Casey and Blake, both expenses in Food & Dining, and Dinner's card is tapped on the Food & Dining opened from personal Insights
- **THEN** Expenses is still selected in the tab bar, the top three of the Expenses tab's stack are "Insights", "Food & Dining" and "Expense", the details screen is Dinner's, the URL is `/expenses/` followed by Dinner's ID, and the header has "Edit" and "Expense actions"

#### Scenario: a group's Insights

- **WHEN** the name is "Taylor", there are the personal expense "Coffee run" of 875 USD on `2026-10-29` and Brisbane's "Dinner" of 6000 USD on `2026-10-30`, paid by Casey and split between Taylor, Casey and Blake, both expenses in Food & Dining, and Dinner's card is tapped on the Food & Dining opened from Brisbane's Insights
- **THEN** Groups is still selected in the tab bar, and the URL is `/groups/expenses/` followed by Dinner's ID

#### Scenario: an archived group's Insights

- **WHEN** the name is "Taylor", there are the personal expense "Coffee run" of 875 USD on `2026-10-29` and Brisbane's "Dinner" of 6000 USD on `2026-10-30`, paid by Casey and split between Taylor, Casey and Blake, both expenses in Food & Dining, and after Brisbane is archived, Dinner's card is tapped on the Food & Dining opened from Brisbane's Insights in the Settings tab
- **THEN** Settings is still selected in the tab bar, and the URL is `/settings/archived-groups/expenses/` followed by Dinner's ID; the details screen is read-only by LEDGER-67.2

#### Scenario: tapping two times in a row

- **WHEN** the name is "Taylor", there are the personal expense "Coffee run" of 875 USD on `2026-10-29` and Brisbane's "Dinner" of 6000 USD on `2026-10-30`, paid by Casey and split between Taylor, Casey and Blake, both expenses in Food & Dining, and on the Food & Dining opened from personal Insights, Dinner's card is tapped two times in a row
- **THEN** only one details screen is pushed; going back once returns to Food & Dining

#### Scenario: going back

- **WHEN** the name is "Taylor", there are the personal expense "Coffee run" of 875 USD on `2026-10-29` and Brisbane's "Dinner" of 6000 USD on `2026-10-30`, paid by Casey and split between Taylor, Casey and Blake, both expenses in Food & Dining, a card is tapped on the Food & Dining opened from personal Insights, and the user goes back on the details screen, or presses the back button on Android
- **THEN** it returns to Food & Dining, which still shows, in order, "October 2026", "$28.75", "2 expenses", "Oct 30, 2026", Dinner's card with "Dinner", "$20.00", "Food & Dining" and "Brisbane", "Oct 29, 2026", and Coffee run's card with "Coffee run", "$8.75" and "Food & Dining"

### Requirement: INSIGHTS-51.1 The category expenses screen is view-only

The mobile app SHALL make the category expenses screen view-only: the cards have no accessibility action named "Delete expense", the screen has no + button and no sort button (LEDGER-122.5), and the header has no actions other than back, no filter action (SHELL-72.2) and no search field (SHELL-73.2); the cards of personal expenses, unarchived groups' expenses and archived groups' expenses are all the same in this.

#### Scenario: personal Insights

- **WHEN** the Food & Dining opened from personal Insights has the cards of Coffee run and Brisbane's Dinner
- **THEN** neither of the two cards has the "Delete expense" accessibility action, although they have it on the expense list; the screen has no "Add expense", and no sort button like the one on the expense list; the header has no actions on the right, and no filter action or search field like those in the expense list's header

#### Scenario: a group's Insights

- **WHEN** Brisbane has "Dinner" of 6000 USD in Food & Dining, paid by Casey and split between Taylor, Casey and Blake, and Food & Dining is opened from Brisbane's Insights
- **THEN** Dinner's card has no "Delete expense" accessibility action, the screen has no "Add expense" or sort button, and the header has no search field

### Requirement: INSIGHTS-52.2 The category expenses screen follows the stored expenses

The mobile app SHALL keep the category expenses screen's amount, count and cards consistent with the stored expenses, while its period, currency, category and title keep their values at opening, including the category name's translation status at opening (INSIGHTS-58.1). A language change renders those same values in the new language. The choice stays the same after an expense is added, edited, moved to the trash or restored and the category expenses screen is shown again, whether that was done on the details screen opened from it, in another tab or in Trash; when a received event is applied while the category expenses screen is open (SYNC-29.3), it also shows the new data without a relaunch. An expense that only now counts in that row appears in its place by LEDGER-28.1, an expense that no longer counts in that row leaves this screen, and an expense whose amount or title changed shows the new one; an expense dated outside the period does not appear, and, unlike in LEDGER-117.2, the period does not change to its month. When there are none, the amount is 0 in this currency, the count is "0 expenses", and below there are no cards and no other message. When "Delete" is chosen in the details screen's Expense actions, it SHALL save, return to the category expenses screen by LEDGER-72.2, and show the Undo message by LEDGER-73.3; after "Undo" is tapped, this expense's card returns to the category expenses screen.

#### Scenario: a changed amount

- **WHEN** the Food & Dining opened from personal Insights has Coffee run of 875 USD and Dinner's share of 2000 USD; Coffee run's card is tapped, its amount is changed to "10.00" on Edit Expense, Save is tapped, and then the user goes back
- **THEN** the top is "$30.00" and "2 expenses", and Coffee run's card amount is "$10.00"

#### Scenario: a changed category

- **WHEN** the Food & Dining opened from personal Insights has Coffee run of 875 USD and Dinner's share of 2000 USD; Coffee run's card is tapped, its category is changed to Transportation on Edit Expense, Save is tapped, and then the user goes back
- **THEN** the title is still "Food & Dining", the top is "$20.00" and "1 expense", and there is only Dinner's card

#### Scenario: a date changed to outside the period

- **WHEN** the Food & Dining opened from personal Insights has Coffee run of 875 USD and Dinner's share of 2000 USD; while the period is October 2026, Coffee run's date is changed to `2026-09-15`, Save is tapped, and then the user goes back
- **THEN** the period is still "October 2026", and there is only Dinner's card

#### Scenario: moved to the trash from the details screen

- **WHEN** the Food & Dining opened from personal Insights has Coffee run of 875 USD and Dinner's share of 2000 USD; Coffee run's card is tapped, and "Delete" is chosen in the details screen's Expense actions
- **THEN** after saving, it returns to Food & Dining, not to Insights or the expense list; the top is "$20.00" and "1 expense", there is only Dinner's card, and "Moved to Trash" shows at the bottom of the screen

#### Scenario: tapping Undo

- **WHEN** the Food & Dining opened from personal Insights has Coffee run of 875 USD and Dinner's share of 2000 USD; after Coffee run was moved to the trash from its details screen and "Moved to Trash" shows, "Undo" is tapped
- **THEN** Coffee run's card returns to Food & Dining, and the top is "$28.75" and "2 expenses"

#### Scenario: adding in another tab

- **WHEN** today is `2026-10-30`, and the Food & Dining opened from personal Insights while October 2026 is selected is open in the Expenses tab, with Coffee run of 875 USD on `2026-10-29` and Dinner's share of 2000 USD on `2026-10-30`; in the Groups tab, Food & Dining's "Lunch" of 3000 USD, dated today, is added on Brisbane's screen, paid by Casey and shared by Taylor and Casey, and then the Expenses tab is shown again
- **THEN** the top is "October 2026", "$43.75" and "3 expenses", and the cards, from top to bottom, are Lunch, Dinner, Coffee run

#### Scenario: applying another phone's events while it is open

- **WHEN** Brisbane is a shared ledger with Dinner of 10001 USD, paid by Casey and split between Blake, Taylor and Casey in that order; while the Food & Dining opened from personal Insights is open, the first events of two Food & Dining expenses added on another phone are applied in order, each 3000 USD, paid by Casey and shared by Taylor and Casey: "Brunch" dated `2026-09-15` and "Lunch" dated `2026-10-30`
- **THEN** without a relaunch, the top is "October 2026", "$48.34" and "2 expenses", and the cards, from top to bottom, are Lunch, Dinner, with no Brunch

#### Scenario: none left

- **WHEN** October 2026 has only Food & Dining's Coffee run and Transportation's "Bus", Food & Dining is opened on personal Insights, and Coffee run is moved to the trash from its details screen
- **THEN** back on Food & Dining, the top is, in order, "October 2026", "$0.00" and "0 expenses", the screen reader reads "Spent in October 2026 $0.00. 0 expenses." (INSIGHTS-48.1), and below there are no cards and no message such as "No expenses yet"

#### Scenario: back to Insights

- **WHEN** October 2026 has only Food & Dining's Coffee run and Transportation's "Bus" of 200 USD, and after Coffee run was moved to the trash from its details screen on the Food & Dining opened from personal Insights, the user goes back to Insights
- **THEN** Insights has only the Transportation row, "$2.00 · 100.0%", with no Food & Dining

### Requirement: INSIGHTS-53.1 (e2e) Changes the period, and does not open the category expenses screen, when a swipe starts on a category's row

WHEN the user swipes right or left starting from a category's row, the mobile app SHALL select the previous or next period by INSIGHTS-33.2, and not open the category expenses screen; only a tap on the row opens it.

#### Scenario: swiping right on a category's row

- **WHEN** on iOS there are expenses this month and last month, and while this month is selected, a right swipe starts from the Food & Dining row
- **THEN** last month is selected, Insights is still showing, and "Food & Dining" has not opened

#### Scenario: a tap

- **WHEN** on iOS there are Food & Dining's "Coffee run" of 875 USD this month, and Food & Dining's "Old lunch" of 600 USD and Transportation's "Old bus" of 200 USD last month, and after a right swipe from the Food & Dining row has selected last month, the Food & Dining row is tapped
- **THEN** last month's "Food & Dining" opens, with "$6.00", "1 expense" and Old lunch's card, without Old bus

### Requirement: INSIGHTS-54.1 (e2e) Does not reveal Delete when a card on the category expenses screen is swiped left

WHEN the user swipes a card on the category expenses screen to the left, the mobile app SHALL not reveal "Delete" or any button, and not open the details screen.

#### Scenario: a personal expense's card

- **WHEN** on iOS, last month's Food & Dining is opened on personal Insights, and the card of "Old lunch" in it is swiped left
- **THEN** it is still Food & Dining, no "Delete" is revealed beside the card, and Old lunch's details screen has not opened; only a tap on the card opens the details screen

### Requirement: INSIGHTS-55.1 Which expenses each row counts

WHEN given a month, a year (INSIGHTS-4.1) or start and end dates (INSIGHTS-44.1), the domain package SHALL list for each currency of this period, ordered by currency code (INSIGHTS-5.1) and then by the order of its categories (INSIGHTS-8.1), the expenses each category counts: the very objects among the given expenses that count in this category, in the order given. Each counted expense (INSIGHTS-1.1 to INSIGHTS-3.1) is only in the one category of its currency it was merged into (INSIGHTS-6.2), an expense that is not counted is in no category, and this category's amount is the sum of these expenses' counted amounts. Each category also has a key that depends only on the basis of INSIGHTS-6.2's merging: the name the matched category was merged into, or, with no match, the `categoryId` or the stored category name; the same basis gives the same key, whatever the amounts and the other expenses, and a different basis gives a different key, so the same category is found even after expenses change or the order of the categories changes. When the period has no counted expenses, there are no currencies. IF a currency's total in this period is more than 9,007,199,254,740,991, THEN the domain package SHALL refuse to calculate this period.

#### Scenario: currency and category order

- **WHEN** January 2025 has, in this order, 600 USD of Food, 300 USD of Travel, 2000 JPY of Food, and 200 USD of Food dated earlier than the 600 USD expense
- **THEN** the order is JPY's Food: the 2000 JPY expense; USD's Food: the two expenses of 600 and 200 USD, in the order given, not by date; USD's Travel: the 300 USD expense

#### Scenario: categories with the same amount

- **WHEN** there are, in order, 500 USD of Travel and 500 USD of Food
- **THEN** as with Insights' categories, Food comes before Travel (INSIGHTS-8.1), not in the order given

#### Scenario: month, year and range

- **WHEN** January 10, January 31 and March 10, 2025 each have a Food expense
- **THEN** 2025-01 is the first two, 2025 is all three, and `2025-01-31` to `2025-03-10` is the last two

#### Scenario: merged into one category

- **WHEN** the category list is, in order, Food, another space's food, and `meals`, whose current name is Meals; the expenses are, in order, one whose `categoryId` is Food's, one whose is food's, one with no `categoryId` and the stored name "FOOD", one whose `categoryId` is `meals` with the stored name "Food", and one whose `categoryId` is `gone`, which is not in the list, with the snapshot "Food"
- **THEN** one category is the first three, Meals is the fourth, another category also named Food is the fifth, and the three categories' keys are all different

#### Scenario: personal context

- **WHEN** in the personal context, there are a Food expense of the personal space, a group Food expense you have a share in, and a group Food expense you only paid, with no share
- **THEN** Food is the first two; the one you only paid is in no category

#### Scenario: the key follows the category

- **WHEN** there are 500 USD of the category Tea and 300 USD whose `categoryId` is `gone` with the snapshot "Tea"; later the `gone` expense is changed to 900 USD; later still the category Tea and that snapshot both change color
- **THEN** each time there are two categories named Tea, the second time in swapped order, but the keys of the Tea expense and the `gone` expense are each the same as the first time

#### Scenario: over the limit

- **WHEN** January 2025 has two USD expenses that together are more than 9,007,199,254,740,991
- **THEN** calculation is refused for 2025-01 and for a range holding these two expenses alike

### Requirement: INSIGHTS-56.1 (manual) On Android, changes the period when a swipe starts on a category's row

WHERE an Android phone, WHEN the user swipes right or left starting from a category's row, the mobile app SHALL, as in INSIGHTS-53.1, select the previous or next period by INSIGHTS-33.2, and not open the category expenses screen; only a tap on the row opens it.

#### Scenario: swiping right on a category's row

- **WHEN** on an Android phone there are Food & Dining expenses this month and last month, and while this month is selected, a right swipe starts from the Food & Dining row, and then the row is tapped
- **THEN** after the swipe, last month is selected, Insights is still showing, and "Food & Dining" has not opened; after the tap, last month's "Food & Dining" opens

### Requirement: INSIGHTS-57.1 Totals exceed the limit while the category expenses screen is open

IF expenses change while the category expenses screen is open, and the domain refuses to calculate its period because a total exceeds the limit (INSIGHTS-55.1), THEN the mobile app SHALL show on the category expenses screen only the heading and the sentence Insights shows when it refuses to calculate (INSIGHTS-20.1): with no period, amount, count or cards, and with the screen's title still the category's name.

#### Scenario: a refusal to calculate after a delete

- **WHEN** October 2026's Food & Dining is opened, holding Coffee run and Lunch; Lunch is deleted from its details screen, and the domain then refuses to calculate this period
- **THEN** back on Food & Dining, the screen shows only "Totals Too Large" and "These totals are too large to show.", with no cards; the title is still "Food & Dining"

### Requirement: INSIGHTS-58.1 Displaying the representative category

The mobile app SHALL display each category total and its spoken label using the display name of the representative chosen by INSIGHTS-6.2, without changing the stored-name grouping, tie order or drill-down key. A name taken only from an expense's saved data stays as saved. The drill-down title uses the representative at opening (INSIGHTS-52.2).

#### Scenario: an aggregate uses the personal representative

- **WHEN** the interface is Traditional Chinese, the personal default Shopping has a 3.00 USD personal expense and a custom Shopping in Trips has a 2.00 USD expense entirely paid and borne by the user in the same month
- **THEN** personal Insights shows one "購物" row for 5.00 USD and opening it shows both expenses under "購物"

### Requirement: INSIGHTS-59.1 Period names in the interface

The mobile app SHALL render the calendar periods of INSIGHTS-4.1 in the interface language on Insights, in its pickers, comparisons and category expenses, including their spoken names. The English names are those of INSIGHTS-4.1. Traditional Chinese uses the month and year forms of LEDGER-430.1, with just the month number and 月 where only a month is shown.

#### Scenario: two consecutive months

- **WHEN** September and October 2026 have spending and October is selected in Traditional Chinese
- **THEN** the heading shows "2026年10月" and the comparison names "2026年9月"

#### Scenario: the years of Select Month on Android

- **WHEN** on Android, November 2024, January 2025 and March 2025 have spending, March 2025 is selected, the interface is Traditional Chinese and Select Month is opened
- **THEN** the dialog shows "選擇月份", "年份", the year rows "2025年" and "2024年", "月份", the year "2025年" and the months "3月" and "1月"; the year rows are read as "2025年" and "2024年", and no year is shown without 年
