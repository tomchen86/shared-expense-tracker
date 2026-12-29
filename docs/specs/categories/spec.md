# Categories

## Purpose

Categories for expenses: the palette, the default categories, the rules for category names and colors, category scopes, the icon a category can be given, and adding, renaming and recoloring on Manage Categories and Group Categories. The palette, the default categories, and the name and color rules live in `packages/domain`, and every client applies the same set (ADR-0002); the domain compares only with the other categories passed to it. The mobile app keeps categories in its local data (ADR-0006). Every category has a name and a color from the palette, and belongs to exactly one scope. A category's chosen icon is the icon saved for it in the local data (CATEGORIES-68.2): one of the icons the app offers (CATEGORIES-64.1), or one that another phone or an export file gave it (CATEGORIES-65.1); a category that was never given one has no chosen icon, and its emoji is the one its name gives (CATEGORIES-63.4). A scope is a space: the personal scope is your personal space, and a group scope is a group (ADR-0011). Every scope starts with its own set of default categories (CATEGORIES-6.2, 30.1), and categories added in that scope later belong to it too; a personal category is a category that belongs to the personal scope, and a group category is a category that belongs to a group's scope. The screen that manages categories is Manage Categories when opened with the personal scope and Group Categories when opened with a group scope (CATEGORIES-22.2, 23.4); the two differ only in which scope's categories they manage. An archived group's Group Categories is Group Categories opened with the scope of an archived group (groups), on which categories cannot be added, edited, removed, restored or deleted (CATEGORIES-38.2, 43.1, 44.1, 45.1). The category form is the form that opens when a category is added or edited on this screen. The scope's other categories are the categories in the local data that belong to the same scope as a category, archived ones included, and, when editing, not the one being edited. A category can be archived: archived categories are listed under "Archived" and are no longer offered for new expenses, but they still belong to their scope, the expenses that used them stay as they were (CATEGORIES-36.1), and tapping one restores it (CATEGORIES-38.2). The expenses that use a category are the expenses in the local data that store the category's ID (LEDGER-27.2). Removing a category is swiping its row under "Categories" left and tapping "Remove", or doing the screen reader's "Remove" action (CATEGORIES-32.3, 33.3). The number of characters is the number of UTF-16 code units, that is, the length of a JavaScript string, so an emoji such as 😀 counts as two characters.

## Requirements

### Requirement: CATEGORIES-1.2 A palette of 27 colors

The domain package SHALL use a fixed palette of 27 colors for categories, in this order: `#D81B60`, `#1E88E5`, `#FBC02D`, `#00897B`, `#8E24AA`, `#F4511E`, `#3949AB`, `#6D4C41`, `#757575`, `#43A047`, `#00ACC1`, `#C62828`, `#9E9D24`, `#A66F5B`, `#D99E77`, `#A66A11`, `#6C733F`, `#8BD916`, `#0B733C`, `#36D9B8`, `#1D6273`, `#85BFF2`, `#8861F2`, `#DC85F2`, `#F218B8`, `#8C4D6F`, `#F2858D`; the CIEDE2000 color difference (sRGB color codes, D65 white point) between any two colors is at least 15.5, and every color's contrast ratio (WCAG 2) with `#FFFFFF` is at least 1.65, and with `#1C1C1E` at least 2.19.

#### Scenario: the palette

- **WHEN** the palette is read
- **THEN** it is, in order, `#D81B60`, `#1E88E5`, `#FBC02D`, `#00897B`, `#8E24AA`, `#F4511E`, `#3949AB`, `#6D4C41`, `#757575`, `#43A047`, `#00ACC1`, `#C62828`, `#9E9D24`, `#A66F5B`, `#D99E77`, `#A66A11`, `#6C733F`, `#8BD916`, `#0B733C`, `#36D9B8`, `#1D6273`, `#85BFF2`, `#8861F2`, `#DC85F2`, `#F218B8`, `#8C4D6F`, `#F2858D`

#### Scenario: every two colors are told apart

- **WHEN** any two colors of the palette are compared
- **THEN** the CIEDE2000 color difference is at least 15.5 for each; the closest are `#D81B60` and `#C62828`

#### Scenario: visible on light and dark backgrounds

- **WHEN** every color is placed on `#FFFFFF` and on `#1C1C1E`
- **THEN** the contrast ratios are at least 1.65 and 2.19 respectively

### Requirement: CATEGORIES-2.1 Nine default categories

The domain package SHALL provide nine default categories, in this order: Food & Dining, Transportation, Shopping, Entertainment, Bills & Utilities, Health, Travel, Other, Uncategorized, whose colors are the palette's first nine colors, in order.

#### Scenario: the default categories

- **WHEN** the default categories are read
- **THEN** they are, in order, Food & Dining `#D81B60`, Transportation `#1E88E5`, Shopping `#FBC02D`, Entertainment `#00897B`, Bills & Utilities `#8E24AA`, Health `#F4511E`, Travel `#3949AB`, Other `#6D4C41`, Uncategorized `#757575`

### Requirement: CATEGORIES-3.1 A name has 1 to 50 characters

IF a category name, once trimmed, is empty or has more than 50 characters, THEN the domain package SHALL rule the name out, with the reason that the name is empty or that the name is too long respectively. Its counterpart in the category form: CATEGORIES-10.1.

#### Scenario: an empty name

- **WHEN** the name is the empty string or "   "
- **THEN** it cannot be used, because the name is empty

#### Scenario: exactly 50 characters

- **WHEN** the name is 50 "a" characters, or the same with one more space added at each end
- **THEN** it can be used

#### Scenario: more than 50 characters

- **WHEN** the name is 51 "a" characters
- **THEN** it cannot be used, because the name is too long

#### Scenario: emoji

- **WHEN** the name is 25 😀, or 26 😀
- **THEN** 25 can be used; 26 are 52 characters, and cannot be used because the name is too long

### Requirement: CATEGORIES-4.1 A name cannot be a duplicate of another category's

IF a category name and another category's name are the same once the two are trimmed and lowercased, THEN the domain package SHALL rule the name a duplicate that cannot be used. Lowercasing does not depend on the device's language setting (JavaScript's `toLowerCase()`), and lowercases letters other than English ones too, for example `É` to `é`.

#### Scenario: only case or spaces differ

- **WHEN** the other categories are the nine default categories, and the name is "food & dining" or " FOOD & DINING "
- **THEN** it is a duplicate

#### Scenario: letters other than English

- **WHEN** the other categories include "Café", and the name is "CAFÉ"
- **THEN** it is a duplicate

#### Scenario: another category's name has spaces

- **WHEN** the other categories include " Gym ", and the name is "gym"
- **THEN** it is a duplicate

#### Scenario: a different name

- **WHEN** the other categories are the nine default categories and the name is "Food"; or there are no other categories and the name is "Food & Dining"
- **THEN** it can be used

### Requirement: CATEGORIES-5.2 Available colors

The domain package SHALL treat the palette colors that no other category uses as the available colors, in palette order; color codes are compared ignoring case.

#### Scenario: no other categories

- **WHEN** there are no other categories
- **THEN** all 27 colors are available

#### Scenario: the default categories use the first nine colors

- **WHEN** the other categories are the nine default categories
- **THEN** the available colors are, in order, `#43A047`, `#00ACC1`, `#C62828`, `#9E9D24`, `#A66F5B`, `#D99E77`, `#A66A11`, `#6C733F`, `#8BD916`, `#0B733C`, `#36D9B8`, `#1D6273`, `#85BFF2`, `#8861F2`, `#DC85F2`, `#F218B8`, `#8C4D6F`, `#F2858D`

#### Scenario: a color in the middle is used

- **WHEN** the other categories are the nine default categories plus one category that uses `#00ACC1`
- **THEN** the available colors are, in order, `#43A047`, `#C62828`, `#9E9D24`, `#A66F5B`, `#D99E77`, `#A66A11`, `#6C733F`, `#8BD916`, `#0B733C`, `#36D9B8`, `#1D6273`, `#85BFF2`, `#8861F2`, `#DC85F2`, `#F218B8`, `#8C4D6F`, `#F2858D`

#### Scenario: a lowercase color code

- **WHEN** the only other category is one that uses `#43a047`
- **THEN** apart from `#43A047`, the other 26 colors are all available

#### Scenario: all 27 colors are used

- **WHEN** the other categories use all 27 colors
- **THEN** no color is available

### Requirement: CATEGORIES-6.2 The default categories are created when the personal scope has no categories yet

WHEN the app opens its local data and the personal scope has no categories yet, the mobile app SHALL create the nine default categories for the personal scope, in order (CATEGORIES-2.1).

#### Scenario: first launch

- **WHEN** the app launches for the first time, and Manage Categories is opened
- **THEN** it lists, in order, Food & Dining `#D81B60`, Transportation `#1E88E5`, Shopping `#FBC02D`, Entertainment `#00897B`, Bills & Utilities `#8E24AA`, Health `#F4511E`, Travel `#3949AB`, Other `#6D4C41`, Uncategorized `#757575`; the space of each is your personal space ID

#### Scenario: relaunch

- **WHEN** the app is relaunched after the first launch, and Manage Categories is opened
- **THEN** it lists only, in order, Food & Dining, Transportation, Shopping, Entertainment, Bills & Utilities, Health, Travel, Other, Uncategorized: none is created again

### Requirement: CATEGORIES-7.6 The scope's categories are listed in stored order

The mobile app SHALL list the scope's unarchived categories under "Categories" on Manage Categories and Group Categories in stored order (CATEGORIES-22.2, 23.4), each row with a dot in the category's color and the category's name, and put a "+" button with the accessibility label "Add category" in the navigation bar, which on iOS has the plain style and no color of its own, like the toolbar icons of system apps; an archived group's Group Categories has no such button (CATEGORIES-43.2). The stored order is the order of creation: the scope's default categories come first, and the categories added in the scope later follow in the order they were created; renaming, recoloring, archiving or restoring does not change a category's position.

#### Scenario: opening Manage Categories

- **WHEN** "Manage Categories" is tapped in Settings
- **THEN** under "Categories" are the nine default categories, each row with a dot and a name; the navigation bar has the "Add category" button

#### Scenario: an added category

- **WHEN** "Gym" is added
- **THEN** "Gym" comes after Uncategorized

#### Scenario: a renamed category

- **WHEN** Shopping is renamed "Groceries"
- **THEN** "Groceries" is still the third row

#### Scenario: categories of different scopes

- **WHEN** "Gym" is added on Manage Categories, "Flights" on Brisbane's Group Categories, and "Pets" on Manage Categories, in that order
- **THEN** after Uncategorized, Manage Categories has Gym, then Pets; after Uncategorized, Brisbane's Group Categories has only Flights

#### Scenario: an archived category

- **WHEN** Health, which expenses use, is archived
- **THEN** under "Categories" are, in order, Food & Dining, Transportation, Shopping, Entertainment, Bills & Utilities, Travel, Other, Uncategorized, without Health

### Requirement: CATEGORIES-8.4 Opening the category form

WHEN the user taps "Add category" or a category other than Uncategorized, the mobile app SHALL open the category form, except on an archived group's Group Categories (CATEGORIES-43.2): for "Add category" the title is "New Category", the name is empty, and the first available color after comparing with the scope's other categories (CATEGORIES-5.2) is selected; for a category the title is "Edit Category", and the form is filled in with the category's display name (CATEGORIES-73.2) and color.

#### Scenario: add

- **WHEN** "Add category" is tapped after the first launch
- **THEN** "New Category" opens, the name is empty, and `#43A047` is selected

#### Scenario: add another

- **WHEN** "Add category" is tapped again after "Gym" was added with `#43A047`
- **THEN** `#00ACC1` is selected

#### Scenario: edit

- **WHEN** "Shopping" is tapped
- **THEN** "Edit Category" opens, the name is "Shopping", and `#FBC02D` is selected

#### Scenario: a color another scope uses

- **WHEN** "Add category" is tapped on Brisbane's Group Categories after "Gym" was added with `#43A047` on Manage Categories
- **THEN** `#43A047` is selected

#### Scenario: a color an archived category uses

- **WHEN** "Add category" is tapped after "Gym", which uses `#43A047`, was used by expenses and archived
- **THEN** `#00ACC1` is selected

### Requirement: CATEGORIES-9.4 What the category form holds

The mobile app SHALL give the category form a "Cancel" button, a button that is "Add" when adding and "Save" when editing, a name field with the accessibility label "Category name" under "Name", and 27 color buttons in palette order under "Color": the colors the scope's other categories use are disabled, with the accessibility label "Color <color code> already in use"; the other colors have the accessibility label "Select color <color code>", and tapping one selects that color instead; the selected color is marked as selected.

#### Scenario: New Category

- **WHEN** "New Category" is opened after the first launch
- **THEN** there are "Cancel" and "Add", and "Name" comes before "Color"; `#D81B60`, `#1E88E5`, `#FBC02D`, `#00897B`, `#8E24AA`, `#F4511E`, `#3949AB`, `#6D4C41` and `#757575` are disabled, for example "Color #D81B60 already in use"; the other 18 colors are "Select color #43A047", "Select color #00ACC1", "Select color #C62828", "Select color #9E9D24", "Select color #A66F5B", "Select color #D99E77", "Select color #A66A11", "Select color #6C733F", "Select color #8BD916", "Select color #0B733C", "Select color #36D9B8", "Select color #1D6273", "Select color #85BFF2", "Select color #8861F2", "Select color #DC85F2", "Select color #F218B8", "Select color #8C4D6F" and "Select color #F2858D", and only `#43A047` is marked as selected

#### Scenario: Edit Category

- **WHEN** Shopping's "Edit Category" is opened
- **THEN** there is "Save"; `#FBC02D` is not disabled and is selected, and `#D81B60`, `#1E88E5`, `#00897B`, `#8E24AA`, `#F4511E`, `#3949AB`, `#6D4C41` and `#757575` are disabled

#### Scenario: selecting another color

- **WHEN** "Select color #C62828" is tapped on "New Category", and then "Color #D81B60 already in use"
- **THEN** the selected color is `#C62828`

#### Scenario: a color a category of another scope uses

- **WHEN** "New Category" is opened on Manage Categories after "Flights" was added with `#C62828` on Brisbane's Group Categories
- **THEN** the only disabled colors are `#D81B60`, `#1E88E5`, `#FBC02D`, `#00897B`, `#8E24AA`, `#F4511E`, `#3949AB`, `#6D4C41` and `#757575`; `#C62828` is "Select color #C62828", and can be selected

#### Scenario: a color a category of another scope uses, when editing

- **WHEN** after "Gym" was added with `#43A047` on Manage Categories, Shopping's "Edit Category" is opened on Brisbane's Group Categories, and "Select color #43A047" is tapped
- **THEN** the selected color is `#43A047`; the only disabled colors are `#D81B60`, `#1E88E5`, `#00897B`, `#8E24AA`, `#F4511E`, `#3949AB`, `#6D4C41` and `#757575`

#### Scenario: a color an archived category uses is disabled

- **WHEN** "New Category" is opened after "Gym", which uses `#43A047`, was archived
- **THEN** `#D81B60`, `#1E88E5`, `#FBC02D`, `#00897B`, `#8E24AA`, `#F4511E`, `#3949AB`, `#6D4C41`, `#757575` and "Color #43A047 already in use" are disabled, and `#00ACC1` is selected

#### Scenario: a color an archived category uses is disabled when editing

- **WHEN** Shopping's "Edit Category" is opened after "Gym", which uses `#43A047`, was archived
- **THEN** `#FBC02D` is not disabled and is selected; `#D81B60`, `#1E88E5`, `#00897B`, `#8E24AA`, `#F4511E`, `#3949AB`, `#6D4C41`, `#757575` and "Color #43A047 already in use" are disabled

### Requirement: CATEGORIES-10.1 The name field takes at most 50 characters and cannot be saved blank

The mobile app SHALL let the name field accept at most 50 characters, and disable Add or Save while the name is empty once trimmed. Its counterpart in the domain package: CATEGORIES-3.1.

#### Scenario: no name typed yet

- **WHEN** the name on "New Category" is empty, or only "   "
- **THEN** Add is disabled; after "Gym" is typed, Add can be tapped

#### Scenario: the name is cleared

- **WHEN** the name is cleared on Shopping's "Edit Category"
- **THEN** Save is disabled

#### Scenario: typing 51 characters

- **WHEN** 51 "a" characters are typed into the name field one at a time
- **THEN** the field holds only 50 "a" characters

### Requirement: CATEGORIES-11.4 Add or Save saves the category

WHEN the user taps Add or Save and CATEGORIES-12.4 does not point out the name as a duplicate, the mobile app SHALL save the trimmed name (keeping the stored name when the field is unchanged by CATEGORIES-74.2) and the selected color in the local data, close the form, and show the category as saved in the list; tapping Add or Save again before saving finishes does not save again. In a shared ledger, Save saves the name and color as sync's SYNC-476.2 says.

#### Scenario: add

- **WHEN** " Gym " is typed on "New Category", "Select color #C62828" is tapped, and Add is tapped
- **THEN** the form closes, and the list's last row is "Gym" with a `#C62828` dot

#### Scenario: renaming and recoloring a default category

- **WHEN** Shopping is renamed "Groceries", `#43A047` is selected, and Save is tapped
- **THEN** the form closes, the third row is "Groceries" with a `#43A047` dot, and there is no "Shopping"

#### Scenario: only the case changes

- **WHEN** Shopping is renamed "SHOPPING", and Save is tapped
- **THEN** it is saved as "SHOPPING", not counted as a duplicate

#### Scenario: tapping two times in a row

- **WHEN** Add is tapped two times in a row after "Gym" is typed, the second time before saving finishes
- **THEN** only one "Gym" is added

#### Scenario: another scope has a category of the same name

- **WHEN** "flights" is added on Tokyo's Group Categories or on Manage Categories while Brisbane's Group Categories has "Flights"
- **THEN** the form closes, and the scope's last row is "flights"

#### Scenario: renamed to the name of a category of another scope

- **WHEN** Shopping is renamed "gym" on Brisbane's Group Categories, and Save is tapped, while Manage Categories has "Gym"
- **THEN** the form closes, and the third row is "gym", not counted as a duplicate

#### Scenario: another phone renames the category while Edit Category is open

- **WHEN** Brisbane is a shared ledger, Shopping's "Edit Category" is open on Brisbane's Group Categories, this phone applies another phone's event that renames Shopping "Groceries", and then "Select color #43A047" is tapped and Save is tapped
- **THEN** the form closes, and the third row is "Groceries" with a `#43A047` dot

### Requirement: CATEGORIES-12.4 A duplicate name is pointed out under the name field

IF the name is a duplicate of the name of one of the scope's other categories (CATEGORIES-4.1) when Add is tapped, or when Save is tapped and the user changed the name from what Edit Category opened with, THEN the mobile app SHALL not save, not close the form and show no alert, but show "A category with this name already exists." under the name field and have the screen reader read it out, until the name is changed. The comparison uses the stored names of the other categories, even when one is displayed in translation. CATEGORIES-74.2 determines whether the user changed the field. A name left as Edit Category opened with is not checked: in a shared ledger, another phone's event can give another category that name while the form is open (sync's SYNC-39.2), and Save does not save the name (sync's SYNC-476.2).

#### Scenario: adding a category of the same name

- **WHEN** "food & dining" is typed on "New Category", and Add is tapped
- **THEN** the form stays open, "A category with this name already exists." shows under the name field, the screen reader reads it out, and there is no alert; after Cancel there is only one Food & Dining

#### Scenario: changing to another category's name

- **WHEN** Shopping is renamed " travel ", and Save is tapped
- **THEN** the form stays open and shows "A category with this name already exists."; after Cancel Shopping has not changed

#### Scenario: changing the name

- **WHEN** after "food & dining" was typed on "New Category", Add was tapped and "A category with this name already exists." shows, the name is changed to "food"
- **THEN** "A category with this name already exists." disappears

#### Scenario: the name of an archived category

- **WHEN** after "Gym" was archived, "gym" is typed on "New Category", and Add is tapped
- **THEN** the form stays open and shows "A category with this name already exists."; after Cancel there is no gym under "Categories", and Gym is still under "Archived"

#### Scenario: changing to an archived category's name

- **WHEN** after "Gym" was archived, Shopping is renamed "gym", and Save is tapped
- **THEN** the form stays open and shows "A category with this name already exists."; after Cancel Shopping has not changed, and Gym is still under "Archived"

#### Scenario: a change of case alone, to a name another phone gave another category

- **WHEN** Brisbane is a shared ledger, Shopping's "Edit Category" is open on Brisbane's Group Categories, this phone applies another phone's event that renames Travel "shopping", and then Shopping is renamed "SHOPPING" and Save is tapped
- **THEN** the form stays open and shows "A category with this name already exists.", and nothing is saved

#### Scenario: another phone gives another category the name Edit Category opened with

- **WHEN** Brisbane is a shared ledger, Shopping's "Edit Category" is open on Brisbane's Group Categories, this phone applies another phone's event that renames Travel "SHOPPING", and then "Select color #43A047" is tapped and Save is tapped
- **THEN** the form closes, the third row is "Shopping" with a `#43A047` dot, and Travel's row is "SHOPPING"

#### Scenario: the name Edit Category opened with has spaces around it

- **WHEN** Brisbane is a shared ledger, this phone has applied another phone's event that renames Shopping " Shopping ", Shopping's "Edit Category" is open on Brisbane's Group Categories, this phone applies another phone's event that renames Travel "SHOPPING", and then "Select color #43A047" is tapped and Save is tapped
- **THEN** the form closes without showing "A category with this name already exists.", the third row is " Shopping " with a `#43A047` dot, and Travel's row is "SHOPPING"

### Requirement: CATEGORIES-13.4 No adding once every palette color is used

WHEN "New Category" opens while all 27 palette colors are used by the scope's other categories, the mobile app SHALL select no color on it, disable Add until a color is selected, and show "All category colors are already in use." while no color is selected and all 27 stay used. The sentence shows on no other form: not on "Edit Category", and not on a "New Category" with a color selected, whatever colors the scope's other categories use (CATEGORIES-71.1).

#### Scenario: all 27 colors used up

- **WHEN** 18 categories are added that use up the last 18 colors, and "New Category" is opened again
- **THEN** all 27 colors are disabled, no color is selected, and "All category colors are already in use." shows; after "Garden" is typed, Add is still disabled

#### Scenario: editing when all are used up

- **WHEN** all 27 colors are used, and Travel's "Edit Category" is opened
- **THEN** `#3949AB` is not disabled and is selected, Save can be tapped, and "All category colors are already in use." does not show

#### Scenario: editing a color another category has too, when the others use all 27

- **WHEN** Brisbane is a shared ledger, this phone has applied another phone's events that give Travel `#FBC02D` and add 19 categories with `#3949AB` and the last 18 colors, Shopping's "Edit Category" is opened on Brisbane's Group Categories, and Save is tapped
- **THEN** all 27 colors are disabled, "Color #FBC02D already in use" is the only one marked as selected (CATEGORIES-9.4), and "All category colors are already in use." does not show; after Save the third row is still "Shopping" with a `#FBC02D` dot

#### Scenario: a color becomes free while New Category is open with no color selected

- **WHEN** Brisbane is a shared ledger, this phone has applied another phone's events that add 18 categories with the last 18 colors, the first of them Extra 1 with `#43A047`, "New Category" is open on Brisbane's Group Categories, this phone applies another phone's event that gives Extra 1 `#FBC02D`, and then "Gym" is typed
- **THEN** "All category colors are already in use." no longer shows, "Select color #43A047" is not disabled, no color is marked as selected, and Add is disabled; after "Select color #43A047" is tapped, it is the only color marked as selected and Add can be tapped

#### Scenario: another scope uses up all 27 colors

- **WHEN** after 18 categories that use up the last 18 colors were added on Manage Categories, "New Category" is opened on Brisbane's Group Categories
- **THEN** `#43A047` is selected, and "All category colors are already in use." does not show; after "Garden" is typed, Add can be tapped

#### Scenario: archived categories count

- **WHEN** 18 categories are added that use up the last 18 colors, "Gym", one of them that expenses use, is archived, and "New Category" is opened again
- **THEN** all 27 colors are disabled, no color is selected, and "All category colors are already in use." shows

### Requirement: CATEGORIES-14.2 Uncategorized cannot be edited

IF the category is the default category Uncategorized, THEN the mobile app SHALL make its row not a button that can be tapped, and tapping it opens no category form; every other default category can be tapped to edit it, except on an archived group's Group Categories (CATEGORIES-43.2).

#### Scenario: tapping Uncategorized

- **WHEN** the "Uncategorized" row is tapped
- **THEN** no category form opens

#### Scenario: the other default categories

- **WHEN** Food & Dining, Transportation, Shopping, Entertainment, Bills & Utilities, Health, Travel or Other is tapped
- **THEN** that category's "Edit Category" opens

#### Scenario: tapping Uncategorized on Group Categories

- **WHEN** the "Uncategorized" row is tapped on Brisbane's Group Categories
- **THEN** no category form opens

### Requirement: CATEGORIES-15.1 Cancel does not save

WHEN the user taps Cancel on the category form, the mobile app SHALL close the form without saving any change made in it.

#### Scenario: canceling an add

- **WHEN** "Gym" is typed on "New Category", and then Cancel is tapped
- **THEN** the form closes, and there is no "Gym"; when "New Category" is opened again, the name is empty

#### Scenario: canceling an edit

- **WHEN** Shopping is renamed "Groceries" and `#43A047` is selected, and then Cancel is tapped
- **THEN** the third row is still "Shopping", with a `#FBC02D` dot

### Requirement: CATEGORIES-16.1 An alert when the category cannot be saved

IF a category cannot be saved in the local data, THEN the mobile app SHALL show an alert with the title "Unable to Save Category" and the message "Your category could not be saved. Please try again.", keep the form open with what was entered, and leave the category as it was.

#### Scenario: adding fails

- **WHEN** while the database cannot be written, "Gym" is typed on "New Category", and Add is tapped
- **THEN** "Unable to Save Category" shows with the message "Your category could not be saved. Please try again.", the form stays open, the name field is "Gym", and Add can be tapped again; after Cancel there is no "Gym"

#### Scenario: trying again

- **WHEN** after "Gym" was typed on "New Category" and Add failed while the database could not be written, the database recovers, and Add is tapped once more
- **THEN** the form closes, and "Gym" has been added

#### Scenario: editing fails

- **WHEN** while the database cannot be written, Shopping is renamed "Groceries", and Save is tapped
- **THEN** "Unable to Save Category" shows with the message "Your category could not be saved. Please try again."; after Cancel it is still "Shopping"

### Requirement: CATEGORIES-17.2 Changes to categories are kept after a relaunch

WHEN the app is relaunched, the mobile app SHALL keep added categories, categories' new names and colors, and archiving, restoring and deleting.

#### Scenario: relaunch

- **WHEN** "Gym" is added with `#C62828`, Shopping is renamed "Groceries" and changed to `#43A047`, and then the app is relaunched
- **THEN** Manage Categories is, in order, Food & Dining `#D81B60`, Transportation `#1E88E5`, Groceries `#43A047`, Entertainment `#00897B`, Bills & Utilities `#8E24AA`, Health `#F4511E`, Travel `#3949AB`, Other `#6D4C41`, Uncategorized `#757575`, Gym `#C62828`

#### Scenario: relaunch after archiving, restoring and deleting

- **WHEN** Other is deleted, Gym and Health, which expenses use, are archived, Health is restored, and then the app is relaunched
- **THEN** "Categories" is, in order, Food & Dining, Transportation, Shopping, Entertainment, Bills & Utilities, Health, Travel, Uncategorized; under "Archived" there is only Gym

### Requirement: CATEGORIES-18.1 The form cannot be closed while saving

WHILE a category is being saved, the mobile app SHALL disable Cancel, and Add or Save, until it is saved or cannot be saved.

#### Scenario: while adding

- **WHEN** "Gym" is typed and Add is tapped, and saving has not finished
- **THEN** Cancel and Add are both disabled, and the form stays open; once saved, the form closes, and "Gym" has been added

#### Scenario: while editing

- **WHEN** Shopping is renamed "Groceries" and Save is tapped, and saving has not finished
- **THEN** Cancel and Save are both disabled; once saved, the form closes, and the third row is "Groceries"

#### Scenario: after it cannot be saved

- **WHEN** Add is tapped while the database cannot be written
- **THEN** once it cannot be saved, Cancel and Add can both be tapped again

### Requirement: CATEGORIES-19.1 Failing to create the default categories is treated as local data that cannot be opened

IF creating the default categories (CATEGORIES-6.2) fails, THEN the mobile app SHALL do as when the local data cannot be opened (SHELL-4.1), and keep none of the default categories.

#### Scenario: categories cannot be written at first launch

- **WHEN** at first launch, writing the last default category, Uncategorized, fails
- **THEN** "Unable to Load Local Data" and "Your data was not changed." show, and the contents of the local data's file are exactly as they were before it was opened

#### Scenario: launching again after recovery

- **WHEN** after writing recovers, the app is launched again
- **THEN** the nine default categories are all there, in order

### Requirement: CATEGORIES-20.1 (manual) Swiping down or pressing the back button does not close the form while saving

WHILE a category is being saved, the mobile app SHALL not let the category form close because it is swiped down or Android's back button is pressed.

#### Scenario: swiping down or pressing back

- **WHEN** before saving finishes, the form is swiped down, or the back button is pressed on Android
- **THEN** the form does not close; it closes only once saved

### Requirement: CATEGORIES-21.1 The name and color are locked while saving

WHILE a category is being saved, the mobile app SHALL make the name field not editable, and tapping a color does not select it, until it is saved or cannot be saved.

#### Scenario: while adding

- **WHEN** "Gym" is typed and Add is tapped, and saving has not finished
- **THEN** the name field cannot be edited; after "Select color #C62828" is tapped, the selected color is still `#43A047`; once saved, the form closes, and "Gym" has been added with `#43A047`

#### Scenario: after it cannot be saved

- **WHEN** Add is tapped while the database cannot be written
- **THEN** once it cannot be saved, the name field can be edited again, and tapping "Select color #C62828" selects it

### Requirement: CATEGORIES-22.2 Without a group, it is the personal scope

WHEN Manage Categories opens with no `scopeKind=group` in its URL, for example opened from Settings or with `/manage-categories`, the mobile app SHALL open it with the personal scope, titled "Manage Categories", listing only personal categories; opened with `/manage-categories`, it covers the current screen, and "Close" goes back to the screen before.

#### Scenario: opened from Settings

- **WHEN** after "Gym" was added on Manage Categories and "Flights" on Brisbane's Group Categories, Manage Categories is opened from Settings
- **THEN** the title is "Manage Categories", and it lists the nine default categories and Gym, without Flights

#### Scenario: covering the current screen

- **WHEN** after "Gym" was added on Manage Categories, it is opened with `/manage-categories` on the Expenses tab, and then "Close" is tapped
- **THEN** the title is "Manage Categories", and it lists the nine default categories and Gym; after Close it is back on the Expenses tab

#### Scenario: a URL with only a group ID

- **WHEN** after "Gym" was added on Manage Categories and "Flights" on Brisbane's Group Categories, it is opened with `/settings/manage-categories?spaceId=<Brisbane's group ID>`
- **THEN** it is the personal scope all the same: the title is "Manage Categories", and it lists the nine default categories and Gym, without Flights

#### Scenario: adding at a URL with only a group ID

- **WHEN** after it was opened with `/settings/manage-categories?spaceId=<Brisbane's group ID>`, "Pets" is added
- **THEN** Pets is a personal category: Manage Categories opened from Settings lists Pets

### Requirement: CATEGORIES-23.4 Opened with a group's ID, it is the group's scope

WHEN it is opened with `/settings/manage-categories?scopeKind=group&spaceId=<group ID>`, or with `/manage-categories?scopeKind=group&spaceId=<group ID>`, which Group actions opens (GROUPS-102.1), and that is the ID of a group in the local data, the mobile app SHALL open it with that group's scope, titled "Group Categories", listing only that group's categories.

#### Scenario: no group categories added yet

- **WHEN** after "Gym" was added on Manage Categories, it is opened with `scopeKind=group` and Brisbane's group ID
- **THEN** the title is "Group Categories", and it lists only Brisbane's nine default categories, without Gym

#### Scenario: another group's categories

- **WHEN** after "Flights" was added on Brisbane's Group Categories, Tokyo's Group Categories is opened
- **THEN** it lists only the nine default categories, without Flights

#### Scenario: the URL Group actions opens

- **WHEN** after "Flights" was added on Brisbane's Group Categories and "Gym" on Manage Categories, it is opened with `/manage-categories?scopeKind=group&spaceId=` followed by Brisbane's group ID
- **THEN** the title is "Group Categories", and it lists only Brisbane's nine default categories and Flights, without Gym

### Requirement: CATEGORIES-24.1 Without a group ID, it falls back to the personal scope

IF the URL has `scopeKind=group` but no `spaceId`, or an empty `spaceId`, THEN the mobile app SHALL open Manage Categories with the personal scope (CATEGORIES-22.2).

#### Scenario: no spaceId

- **WHEN** while there are a personal category Gym and a Brisbane category Flights, it is opened with `/settings/manage-categories?scopeKind=group` or `/settings/manage-categories?scopeKind=group&spaceId=`
- **THEN** the title is "Manage Categories", and it lists the nine default categories and Gym, without Flights

#### Scenario: adding here

- **WHEN** after it was opened with `/settings/manage-categories?scopeKind=group` or `/settings/manage-categories?scopeKind=group&spaceId=`, "Pets" is added
- **THEN** Pets is a personal category: Manage Categories opened from Settings lists Pets

### Requirement: CATEGORIES-25.1 Shows Group not found. when the group cannot be found

IF the URL has `scopeKind=group`, but `spaceId` is not the ID of any group in the local data, THEN the mobile app SHALL open no scope: titled "Group Categories", it shows only "Group not found.", with no "Categories" and no categories, and no "Add category" button in the navigation bar either.

#### Scenario: a group that does not exist

- **WHEN** while Brisbane exists, it is opened with `scopeKind=group` and a UUID that is not any group's ID
- **THEN** the title is "Group Categories", "Group not found." shows, and there is no "Categories", no category and no "Add category"

#### Scenario: an ID of another kind

- **WHEN** `spaceId` is your personal space ID, or Shopping's category ID
- **THEN** likewise only "Group not found." shows

### Requirement: CATEGORIES-26.1 A category added on Group Categories belongs to that group

WHEN the user adds a category on Group Categories, the mobile app SHALL assign it to that group: it is listed only on that group's Group Categories, not on Manage Categories or on another group's Group Categories, and the same holds after a relaunch.

#### Scenario: adding a group category

- **WHEN** "Flights" is added on Brisbane's Group Categories
- **THEN** the form closes, and the last row of Brisbane's Group Categories is Flights

#### Scenario: relaunch

- **WHEN** after "Flights" was added on Brisbane's Group Categories, with Tokyo also created, the app is relaunched
- **THEN** Brisbane's Group Categories still lists Flights; neither Manage Categories nor Tokyo's Group Categories has Flights

### Requirement: CATEGORIES-27.1 An added category records its creator and space

WHEN the user adds a category, the mobile app SHALL record your user ID as its creator, and record its space: your personal space ID for a personal category, and the group's ID for a group category.

#### Scenario: a personal category

- **WHEN** "Gym" is added on Manage Categories
- **THEN** Gym's creator is your user ID, and its space is your personal space ID

#### Scenario: a group category

- **WHEN** "Flights" is added on Brisbane's Group Categories
- **THEN** Flights' creator is your user ID, and its space is Brisbane's group ID

### Requirement: CATEGORIES-30.1 Creating a group creates the group's default categories

WHEN a group is created (GROUPS-8.1), the mobile app SHALL create the nine default categories for the group's scope, in order (CATEGORIES-2.1), in the same write that saves the group and its members, so if any of them cannot be saved, it is the same as when the group cannot be saved (GROUPS-12.1): none of this attempt's group, members or categories is left.

#### Scenario: creating a group

- **WHEN** "Brisbane" is created
- **THEN** Brisbane's Group Categories lists, in order, Food & Dining `#D81B60`, Transportation `#1E88E5`, Shopping `#FBC02D`, Entertainment `#00897B`, Bills & Utilities `#8E24AA`, Health `#F4511E`, Travel `#3949AB`, Other `#6D4C41`, Uncategorized `#757575`; the space of each is Brisbane's group ID, and their IDs all differ from those of the personal categories

#### Scenario: a category cannot be saved

- **WHEN** while "Brisbane" is created, writing its Uncategorized fails
- **THEN** the "Unable to Create Group" alert shows, and New Group stays open; the local data is as it was before Create was tapped, with no group, and no categories added either

### Requirement: CATEGORIES-31.1 Renaming and recoloring change only the scope's category

WHEN the user changes a category's name or color on Manage Categories or Group Categories, the mobile app SHALL change only this category of this scope, and the categories of other scopes all stay as they were, default categories of the same name included.

#### Scenario: changing on Group Categories

- **WHEN** Shopping is renamed "Groceries" and changed to `#43A047` on Brisbane's Group Categories
- **THEN** Brisbane's third row is "Groceries", with a `#43A047` dot; the third row of Manage Categories and of Tokyo's Group Categories is still "Shopping", with a `#FBC02D` dot

#### Scenario: changing on Manage Categories

- **WHEN** Health is renamed "Medical" and changed to `#00ACC1` on Manage Categories
- **THEN** the sixth row of Brisbane's Group Categories is still "Health", with a `#F4511E` dot

### Requirement: CATEGORIES-32.3 (e2e) Swiping left reveals Remove or Delete

WHEN the user swipes left the row of a category other than Uncategorized under "Categories" on Manage Categories or Group Categories, the mobile app SHALL reveal a "Remove" button on that row, which removes the category when tapped (CATEGORIES-34.1, 35.1); swiping left the row of a category under "Archived" that no expense uses reveals "Delete" instead, which deletes it when tapped (CATEGORIES-34.1). When the revealed button is tapped, the row closes. Uncategorized, archived categories that expenses use, and the categories on an archived group's Group Categories (CATEGORIES-44.1, 45.1) reveal no button when swiped left.

#### Scenario: swiping left to remove

- **WHEN** Other is swiped left on Manage Categories, and "Remove" is tapped
- **THEN** the Other row closes, and "Delete Category?" shows; after Delete there is no Other

#### Scenario: Uncategorized

- **WHEN** Uncategorized is swiped left
- **THEN** no "Remove" is revealed

#### Scenario: swiping left to delete an archived category

- **WHEN** after Travel's only expense was moved to Health (CATEGORIES-40.1), Travel under "Archived" is swiped left, "Delete" is tapped, and then Delete
- **THEN** there is no Travel, and no "Archived"

### Requirement: CATEGORIES-33.3 The screen reader's Remove and Delete actions

The mobile app SHALL give every row other than Uncategorized under "Categories" a screen reader "Remove" action, and every row under "Archived" that no expense uses a "Delete" action, and doing the action is the same as tapping the button that swiping left reveals (CATEGORIES-32.3); Uncategorized, archived categories that expenses use, and the categories on an archived group's Group Categories (CATEGORIES-43.2) have neither of these two actions.

#### Scenario: first launch

- **WHEN** after the first launch, Manage Categories or Brisbane's Group Categories is opened
- **THEN** the eight default categories other than Uncategorized have "Remove", and Uncategorized does not

#### Scenario: an archived category that expenses use

- **WHEN** after Gym, which expenses use, was archived
- **THEN** "Restore Gym" has no "Delete", and no "Remove" either

#### Scenario: an archived category no longer used by expenses

- **WHEN** after Gym was archived, while Manage Categories is open, its only expense is changed to Shopping from the Expenses tab
- **THEN** "Restore Gym" has "Delete"

#### Scenario: an archived group

- **WHEN** after Brisbane's Gym was archived and is no longer used by expenses, Brisbane is archived, and its Group Categories is opened
- **THEN** Gym under "Archived" has no "Delete"; after Brisbane is restored, "Restore Gym" has "Delete"

### Requirement: CATEGORIES-34.1 Deleting a category that no expense uses

WHEN the user removes a category that no expense uses, or deletes a category under "Archived" that no expense uses, the mobile app SHALL show an alert with the title "Delete Category?" and the message "This permanently removes the category.", with the options "Cancel" and a destructive "Delete": Delete permanently deletes the category from the local data, default categories included, and it no longer appears on any screen; Cancel changes nothing. Whether expenses use it is decided by the expenses in the local data at the moment Remove or Delete is tapped.

#### Scenario: deleting an added category

- **WHEN** "Gym" is added with `#43A047`, Gym is removed, and Delete is tapped
- **THEN** the list has no Gym; when "New Category" is opened again, `#43A047` is selected, and "Gym" can be added again

#### Scenario: deleting a default category

- **WHEN** Other is removed, and Delete is tapped
- **THEN** "Categories" is, in order, Food & Dining, Transportation, Shopping, Entertainment, Bills & Utilities, Health, Travel, Uncategorized; New Expense's category list has no Other either

#### Scenario: cancel

- **WHEN** Other is removed, and Cancel is tapped
- **THEN** Other is still the eighth row

#### Scenario: deleting on Group Categories

- **WHEN** Shopping is removed on Brisbane's Group Categories, and Delete is tapped
- **THEN** Brisbane's Group Categories has no Shopping; Manage Categories and Tokyo's Group Categories still have Shopping

#### Scenario: an expense changes category while Manage Categories is open

- **WHEN** while Manage Categories is open, the only Gym expense is changed to Shopping from the Expenses tab, and then Gym is removed
- **THEN** "Delete Category?" shows

#### Scenario: deleting an archived category

- **WHEN** the archived Gym is no longer used by expenses, "Delete" is done on "Restore Gym", and Delete is tapped
- **THEN** there is no Gym, and no "Archived"

### Requirement: CATEGORIES-35.1 Removing a category that expenses use asks to archive it

WHEN the user removes a category that expenses use, the mobile app SHALL show an alert with the title "Archive “<name>”?" and the message "This category is used by <count> expenses. Existing expenses will keep their category, but it will no longer appear for new expenses.", which says "1 expense" when the count is 1, with the options "Cancel", "Move Expenses…" and "Archive"; the count is the number of expenses in the local data that use the category at the moment Remove is tapped. Cancel changes nothing.

#### Scenario: one expense

- **WHEN** Gym is removed while there is one Gym expense
- **THEN** "Archive “Gym”?" shows, the message is "This category is used by 1 expense. Existing expenses will keep their category, but it will no longer appear for new expenses.", and the options are Cancel, Move Expenses… and Archive

#### Scenario: two expenses

- **WHEN** Gym is removed while there are two Gym expenses
- **THEN** the message is "This category is used by 2 expenses. Existing expenses will keep their category, but it will no longer appear for new expenses."

#### Scenario: an expense added while Manage Categories is open

- **WHEN** while Manage Categories is open, a Gym expense is added from the Expenses tab, and then Gym is removed
- **THEN** "Archive “Gym”?" shows, and the message is "This category is used by 1 expense. Existing expenses will keep their category, but it will no longer appear for new expenses."

#### Scenario: the category was renamed

- **WHEN** while there is one Gym expense, Gym is renamed "Fitness", and then Fitness is removed
- **THEN** "Archive “Fitness”?" shows, and the message is "This category is used by 1 expense. Existing expenses will keep their category, but it will no longer appear for new expenses."

#### Scenario: cancel

- **WHEN** Gym is removed while there is one Gym expense, and Cancel is tapped
- **THEN** Gym is still under "Categories", and no expense has changed

### Requirement: CATEGORIES-36.1 Archive archives the category

WHEN the user chooses Archive on "Archive “<name>”?", the mobile app SHALL archive the category: it moves from "Categories" to under "Archived" (CATEGORIES-37.3), is no longer offered for new expenses (LEDGER-14.4, 17.5), and the expenses that use it all stay as they were.

#### Scenario: archive

- **WHEN** Gym is removed while there are two Gym expenses, and Archive is chosen
- **THEN** there is no Gym under "Categories", and under "Archived" is "Restore Gym"; the category the two expenses store is still Gym's ID, name and color

### Requirement: CATEGORIES-37.3 "Archived" lists the scope's archived categories

WHILE the scope has archived categories, the mobile app SHALL show "Archived" below the categories of "Categories", listing the scope's archived categories in stored order, each row with a dot in the category's color, the category's name and "Restore", with the accessibility label "Restore <name>"; on an archived group's Group Categories these rows have only the dot and the category's name, are not buttons, and have the category's name as their accessibility label; below the last row, "Archived categories remain on historical expenses and in Insights." shows. When the scope has no archived categories, neither "Archived" nor this sentence shows.

#### Scenario: no archived categories

- **WHEN** after the first launch, Manage Categories is opened
- **THEN** there is no "Archived", and no "Archived categories remain on historical expenses and in Insights."

#### Scenario: archiving two categories

- **WHEN** Gym and Health, which expenses use, are archived in that order
- **THEN** after the categories of "Categories" comes "Archived", with "Restore Health" and "Restore Gym" in that order, each row with a dot, a name and "Restore"; last comes "Archived categories remain on historical expenses and in Insights."

#### Scenario: another scope

- **WHEN** after the personal category Gym was archived, Brisbane's Group Categories is opened
- **THEN** there is no "Archived"

#### Scenario: an archived group

- **WHEN** after Brisbane's Gym was archived, Brisbane is archived, and its Group Categories is opened
- **THEN** under "Archived" is "Gym" with a dot, with no "Restore", and not a button; below the last row is still "Archived categories remain on historical expenses and in Insights."

### Requirement: CATEGORIES-38.2 Tapping an archived category restores it

WHEN the user taps a category under "Archived", the mobile app SHALL restore it without opening the category form: it goes back to its place in stored order under "Categories" (CATEGORIES-7.6), is offered for new expenses again, and the expenses that use it all stay as they were; tapped on an archived group's Group Categories, it changes nothing.

#### Scenario: restore

- **WHEN** after Health, which expenses use, was archived, "Restore Health" is tapped
- **THEN** no category form opens; Health is back as the sixth row, and there is no "Archived"; New Expense's category list has Health again; no expense has changed

#### Scenario: an archived group

- **WHEN** after Brisbane's Gym was archived, Brisbane is archived, and Gym under "Archived" is tapped on its Group Categories
- **THEN** Gym is still under "Archived", and no category form opens; after Brisbane is restored, tapping "Restore Gym" restores Gym

### Requirement: CATEGORIES-39.1 Move Expenses… lists the categories the expenses can move to

WHEN the user chooses Move Expenses… on "Archive “<name>”?", the mobile app SHALL open a list titled "Move <name> Expenses", listing the scope's other unarchived categories in stored order, Uncategorized included, with no category marked as selected, and with a "Cancel" button; Cancel closes the list and changes nothing.

#### Scenario: opening the list

- **WHEN** Gym is removed while there are Gym expenses, and Move Expenses… is chosen
- **THEN** "Move Gym Expenses" opens, with the nine default categories in order, without Gym, and none marked as selected

#### Scenario: another scope's categories

- **WHEN** after "Brisbane" was created, Gym is removed while there are Gym expenses, and Move Expenses… is chosen
- **THEN** the list has only the personal scope's nine default categories, in order, and none of Brisbane's categories

#### Scenario: archived categories are not listed

- **WHEN** after Health was archived, Move Expenses… is chosen for Gym
- **THEN** the list has no Health

#### Scenario: cancel

- **WHEN** Gym is removed while there is one Gym expense, Move Expenses… is chosen, and after "Move Gym Expenses" opens, Cancel is tapped
- **THEN** the list closes, Gym is still under "Categories", and no expense has changed

### Requirement: CATEGORIES-40.1 Choosing a category moves the expenses to it, then archives

WHEN the user taps a category on "Move <name> Expenses", the mobile app SHALL, in one write, change every expense that uses the category to use the tapped category (storing its ID and its current name and color) and archive the category (CATEGORIES-36.1), and then close the list; the expenses' other fields and the other expenses stay as they were, and tapping once more before saving finishes still moves them only once.

#### Scenario: moving to Shopping

- **WHEN** while there are two Gym expenses and one Health expense, Gym's expenses are moved to Shopping
- **THEN** the list closes; the category the two Gym expenses store is Shopping's ID, "Shopping" and `#FBC02D`, and their other fields have not changed; the Health expense has not changed; "Restore Gym" has "Delete"

#### Scenario: moving to a renamed category

- **WHEN** after Shopping was renamed "Groceries" and changed to `#00ACC1`, Gym's expenses are moved to Groceries
- **THEN** the category name and color the expenses store are "Groceries" and `#00ACC1`

#### Scenario: tapping two times in a row

- **WHEN** while there is one Gym expense, Shopping is tapped two times in a row on "Move Gym Expenses" before saving finishes
- **THEN** no alert shows; the Gym expense changes to Shopping, and Gym is archived

### Requirement: CATEGORIES-41.1 An alert when archiving, restoring, deleting or moving cannot be saved

IF archiving, restoring, deleting or moving expenses cannot be saved in the local data, THEN the mobile app SHALL show an alert with the title "Unable to Update Category" and the message "Your change could not be saved. Please try again.", and the categories and expenses stay as they were; when moving, whichever expense cannot be saved, not one expense changes and the category is not archived, and "Move <name> Expenses" stays open.

#### Scenario: deleting fails

- **WHEN** while the database cannot be written, Other is removed, and Delete is tapped
- **THEN** "Unable to Update Category" shows with the message "Your change could not be saved. Please try again.", and Other is still the eighth row

#### Scenario: archiving fails

- **WHEN** while the database cannot be written, Gym, which expenses use, is removed, and Archive is chosen
- **THEN** "Unable to Update Category" shows with the message "Your change could not be saved. Please try again.", Gym is still under "Categories", and there is no "Archived"

#### Scenario: restoring fails

- **WHEN** while the database cannot be written, "Restore Gym" is tapped
- **THEN** "Unable to Update Category" shows with the message "Your change could not be saved. Please try again.", and Gym is still under "Archived"

#### Scenario: moving fails

- **WHEN** while two Gym expenses are moved to Shopping, writing either of them fails
- **THEN** "Unable to Update Category" shows with the message "Your change could not be saved. Please try again.", and "Move Gym Expenses" stays open; the local data is as it was before Shopping was tapped

#### Scenario: trying again

- **WHEN** after moving one Gym expense to Shopping failed while the database could not be written, the database recovers, and Shopping is tapped once more on "Move Gym Expenses"
- **THEN** the list closes, the Gym expense changes to Shopping, and Gym is archived

### Requirement: CATEGORIES-42.2 The About categories explanation

The mobile app SHALL put a button with the accessibility label "About categories" next to "Categories" on Manage Categories and Group Categories, which shows, when tapped, an alert with the title "About Categories" and the message "Tap a category to edit it. Swipe left to remove a category. Categories used by expenses can be archived or moved, so historical classifications stay intact. Uncategorized is reserved and cannot be renamed or removed."; an archived group's Group Categories has no such button (CATEGORIES-43.2).

#### Scenario: Manage Categories

- **WHEN** "About categories" is tapped on Manage Categories
- **THEN** "About Categories" shows with the message "Tap a category to edit it. Swipe left to remove a category. Categories used by expenses can be archived or moved, so historical classifications stay intact. Uncategorized is reserved and cannot be renamed or removed."; the button comes after "Categories" and before the first category

#### Scenario: Group Categories

- **WHEN** "About categories" is tapped on Brisbane's Group Categories
- **THEN** "About Categories" shows with the message "Tap a category to edit it. Swipe left to remove a category. Categories used by expenses can be archived or moved, so historical classifications stay intact. Uncategorized is reserved and cannot be renamed or removed."

#### Scenario: the group cannot be found

- **WHEN** Group Categories is opened with a UUID that is not any group's ID
- **THEN** there is no "About categories"

### Requirement: CATEGORIES-43.2 An archived group's Group Categories cannot add, edit or remove categories

WHILE a group is archived, the mobile app SHALL list the group's categories on its Group Categories as usual (CATEGORIES-7.6), show "Archived group. Categories are read-only." at the top, before "Categories", and show no "Add category" in the navigation bar and no "About categories" on the screen; the category rows under "Categories" are not buttons, tapping one opens no category form, and they have no screen reader "Remove" action (for swiping left, see CATEGORIES-44.1). Every time the screen appears, for example when switching back to the Settings tab, it shows according to whether the group is archived in the local data at that time.

#### Scenario: the archived Brisbane

- **WHEN** "Flights" is added on Brisbane's Group Categories, and after Brisbane is archived, its Group Categories is opened by URL
- **THEN** the title is "Group Categories", and from top to bottom come "Archived group. Categories are read-only.", "Categories", the nine default categories and Flights; the navigation bar has no "Add category", and the screen has no "About categories" either

#### Scenario: tapping a category

- **WHEN** after "Flights" was added on Brisbane's Group Categories and Brisbane was archived, Shopping, Flights or Uncategorized is tapped on its Group Categories
- **THEN** no category form opens; none of these rows is a button, not even a disabled one

#### Scenario: screen reader

- **WHEN** after "Flights" was added on Brisbane's Group Categories and Brisbane was archived, the categories on its Group Categories are read with the screen reader
- **THEN** no row has a "Remove" action

#### Scenario: archived while the screen is open

- **WHEN** while Brisbane's Group Categories is open on the Settings tab, Brisbane is archived on the Groups tab, and then the Settings tab is switched back to
- **THEN** Group Categories shows "Archived group. Categories are read-only.", the navigation bar has no "Add category", the screen has no "About categories", no row has a "Remove" action, and tapping Shopping opens no category form

#### Scenario: after restoring

- **WHEN** Brisbane is restored in Archived Groups, and its Group Categories is opened again by URL
- **THEN** there is no "Archived group. Categories are read-only."; the navigation bar has "Add category", the screen has "About categories", the categories other than Uncategorized all have "Remove", and tapping Shopping opens "Edit Category"

#### Scenario: restored while the screen is open

- **WHEN** while the archived Brisbane's Group Categories is open on the Settings tab, Brisbane's screen is opened by URL on the Groups tab, "Restore Group" is tapped, and then the Settings tab is switched back to
- **THEN** Group Categories no longer shows "Archived group. Categories are read-only.", the navigation bar has "Add category", the screen has "About categories", the categories other than Uncategorized all have "Remove", and tapping Shopping opens "Edit Category"

#### Scenario: other screens

- **WHEN** while Brisbane is archived, Manage Categories, or the unarchived Tokyo's Group Categories, is opened
- **THEN** there is no "Archived group. Categories are read-only.", and the navigation bar has "Add category"

### Requirement: CATEGORIES-44.1 (manual) An archived group's categories reveal no button when swiped left

WHILE a group is archived, the mobile app SHALL make the category rows under "Categories" on its Group Categories reveal no button when swiped left; a row that was already swiped open before the group was archived is also closed when the screen is returned to, and no longer reveals "Remove".

#### Scenario: swiping left

- **WHEN** after Brisbane is archived, its Group Categories is opened by URL, and the Shopping row is swiped left
- **THEN** no "Remove" or other button is revealed

#### Scenario: already swiped open before archiving

- **WHEN** while Brisbane's Group Categories is open on the Settings tab, the Shopping row is swiped left to reveal "Remove", then Brisbane is archived on the Groups tab, and then the Settings tab is switched back to
- **THEN** the Shopping row has already closed, with no "Remove"

### Requirement: CATEGORIES-45.1 (manual) An archived group's categories under "Archived" reveal no button when swiped left

WHILE a group is archived, the mobile app SHALL make the category rows under "Archived" on its Group Categories reveal no button when swiped left, categories that no expense uses included; a row that was already swiped open before the group was archived is also closed when the screen is returned to, and no longer reveals "Delete". After the group is restored, buttons are revealed as CATEGORIES-32.3 says.

#### Scenario: swiping left

- **WHEN** after Brisbane's Gym was archived and is no longer used by expenses, Brisbane is archived, its Group Categories is opened by URL, and Gym under "Archived" is swiped left
- **THEN** no "Delete" or other button is revealed

#### Scenario: already swiped open before archiving

- **WHEN** after Brisbane's Gym was archived and is no longer used by expenses, while Brisbane's Group Categories is open on the Settings tab, Gym under "Archived" is swiped left to reveal "Delete", then Brisbane is archived on the Groups tab, and then the Settings tab is switched back to
- **THEN** the Gym row has already closed, with no "Delete"

#### Scenario: after restoring

- **WHEN** after Brisbane's Gym was archived and is no longer used by expenses, Brisbane was archived, and Brisbane is restored, Gym under "Archived" is swiped left on its Group Categories
- **THEN** "Delete" is revealed

### Requirement: CATEGORIES-46.1 (manual) The About categories icon lines up with the heading

The mobile app SHALL place the About categories info icon right next to the right of the "Categories" heading on Manage Categories and on an unarchived group's Group Categories, with the icon's visible center vertically aligned with the visible center of the heading's text, and keep a tap target of at least 44 pt (iOS) or 48 dp (Android), the About categories accessibility label, and the explanation of CATEGORIES-42.2.

#### Scenario: default text size

- **WHEN** Manage Categories and Brisbane's Group Categories are opened on an iPhone and on an Android phone
- **THEN** the icon and "Categories" are on the same line and centered vertically, not shifted down by the heading's bottom spacing; tapping the icon opens About Categories

#### Scenario: larger text

- **WHEN** the text size is set to the system's largest accessibility size, and Manage Categories and Brisbane's Group Categories are opened again on an iPhone and on an Android phone
- **THEN** the heading and the icon are still in the same heading area and centered vertically, without overlapping or clipping, and the icon's tap target is not smaller because the icon itself is small

### Requirement: CATEGORIES-47.1 (e2e) Scrolling categories up and down does not trigger a row's action

WHEN the user starts a vertical drag on a category row of Manage Categories or Group Categories, the mobile app SHALL scroll the category list, without revealing Remove or Delete, opening Edit Category, or restoring an archived category; swiping right on a row whose actions are revealed only closes the actions, without doing the row's tap or removal, and without going back to the previous screen.

#### Scenario: scrolling up from a category row

- **WHEN** after Scroll 1 to Scroll 12 were added on Manage Categories, while Shopping at the top of the list is visible and Scroll 6 further down is not, a drag starts upward from the Shopping row
- **THEN** the list scrolls down, Scroll 6, which was not visible, becomes visible, and there is no Remove, Delete or Edit Category; once scrolling stops, Scroll 6 can be tapped, and only then does its Edit Category open

#### Scenario: closing Remove

- **WHEN** Shopping is swiped left to reveal Remove, and then swiped right
- **THEN** it stays on the same screen that manages categories, Remove disappears, Shopping is still there, there is no Edit Category or Delete Category?, and only a later tap on Shopping opens Edit Category

#### Scenario: an archived category

- **WHEN** after Scroll 1 to Scroll 12 were added on Manage Categories, Travel is archived with its expenses moved to Health, and, scrolled to the bottom, a drag starts downward from the Restore Travel row
- **THEN** the list scrolls up, and the categories hidden by the top edge show again; scrolled back to the bottom, there are still "Archived" and Restore Travel, the unarchived list has no Travel, no form opens, and no Delete is revealed

#### Scenario: group categories

- **WHEN** Scroll 1 to Scroll 12 are added and Travel is archived with its expenses moved to Health on Brisbane's Group Categories, and the upward drag from the Shopping row at the top of the list and the downward drag from the Restore Travel row at the bottom are repeated
- **THEN** the list does scroll, no category is edited, removed or restored, and Travel stays archived in Brisbane

### Requirement: CATEGORIES-48.1 (manual) A left swipe on a category allows natural vertical drift

WHEN the user drags left from a category row, and at the start of the drag the horizontal movement is greater than the vertical movement, the mobile app SHALL allow the finger's vertical drift and reveal the row's actions as CATEGORIES-32.3 says, and once the horizontal drag is established, the list's vertical scrolling does not take it over until the finger lifts; when at the start of the drag the vertical movement is greater than or equal to the horizontal, it only scrolls the list, and once the direction is set it does not switch until the finger lifts; rows with no actions still reveal no button, and the drag is not treated as a tap.

#### Scenario: a left swipe angled slightly up

- **WHEN** on Manage Categories, one continuous gesture from the middle of the Shopping row goes about 80 pt left and about 60 pt up, and then lifts
- **THEN** Shopping's Remove is revealed, the list does not switch to vertical scrolling, and Edit Category does not open; the same holds with a downward drift of 60 pt

#### Scenario: mostly vertical

- **WHEN** the drag from Shopping goes about 80 pt up and about 60 pt left, or about 80 pt in each of the two directions
- **THEN** it only scrolls the list, reveals no Remove, and opens no Edit Category

#### Scenario: other category states

- **WHEN** one continuous gesture that goes about 80 pt left and about 60 pt up is made on the row of the archived Travel that no expense uses
- **THEN** Delete is revealed; the same gesture on Uncategorized, on an archived category that expenses use, or on a category in an archived group reveals no button, opens no form, and restores no category

#### Scenario: group categories and Android

- **WHEN** the drags from the middle of the Shopping row, about 80 pt left with about 60 pt up or down, about 80 pt up with about 60 pt left, and about 80 pt in each of the two directions, are made on an unarchived group's Group Categories, or on Manage Categories on Android
- **THEN** about 80 pt left with about 60 pt up or down reveals Shopping's Remove, without the list switching to vertical scrolling or Edit Category opening; about 80 pt up with about 60 pt left, and about 80 pt in each of the two directions, only scroll the list, reveal no Remove and open no Edit Category; pt are counted as dp on Android

### Requirement: CATEGORIES-49.1 (e2e) With the keyboard open, the palette can be scrolled to and tapped

WHILE the keyboard is open on the category form, the mobile app SHALL let every palette color be scrolled to, and select a color that the scope's other categories do not use with one tap, keeping the keyboard open; after the keyboard is dismissed, the form leaves no blank space where the keyboard was.

#### Scenario: the last color

- **WHEN** on a 360×640 dp Android phone or an iPhone 17, New Category is opened, Cafe is typed in "Category name", and the form is scrolled up while the keyboard is open
- **THEN** "Select color #F2858D" scrolls to above the keyboard; one tap marks it as selected, the keyboard stays open, and Bar typed next follows the name, which becomes Cafe Bar

#### Scenario: scrolling back to the top

- **WHEN** after "Cafe" was typed on New Category and "Select color #F2858D" was tapped, while the keyboard is open, the form is scrolled down
- **THEN** "Category name" and "Color #D81B60 already in use" can both be scrolled back to; one tap on "Select color #43A047" marks it as selected

#### Scenario: dismissing the keyboard

- **WHEN** on a 360×640 dp Android phone, while New Category is open with the keyboard open, the keyboard is dismissed, and the form is scrolled back to its top
- **THEN** "Category name" and "Select color #F2858D" are both visible, without scrolling further

### Requirement: CATEGORIES-50.1 (e2e) Scrolling the list or tapping a category row closes revealed actions

WHILE a category row reveals "Remove" or "Delete", WHEN the user scrolls the category list of Manage Categories or Group Categories, or taps a category row to open Edit Category or to restore an archived category, the mobile app SHALL close every revealed action, without removing any category.

#### Scenario: scrolling the list from another row

- **WHEN** Scroll 1 to Scroll 8 are added on Manage Categories, Shopping is swiped left to reveal "Remove", and a drag starts upward from the Health row
- **THEN** the list scrolls, "Remove" closes, and there is no Edit Category or Delete Category?

#### Scenario: scrolling the list from this row

- **WHEN** after Scroll 1 to Scroll 8 were added on Manage Categories, with the list scrolled to the top, Shopping is swiped left to reveal "Remove", and a drag starts upward from the Shopping row
- **THEN** the list scrolls, "Remove" closes, and there is no Edit Category or Delete Category?

#### Scenario: tapping another row

- **WHEN** after Scroll 1 to Scroll 8 were added on Manage Categories, with the list scrolled to the top, Shopping is swiped left to reveal "Remove", and the Health row is tapped
- **THEN** Health's Edit Category opens; after Cancel there is no "Remove", and Shopping is still there

#### Scenario: tapping this row

- **WHEN** Shopping is swiped left to reveal "Remove", and the Shopping row is tapped
- **THEN** Shopping's Edit Category opens; after Cancel there is no "Remove", and Shopping is still there

### Requirement: CATEGORIES-60.2 A read-only copy's Group Categories is view-only

WHILE a group is a read-only copy (sync's SYNC-302.1), the mobile app SHALL show its categories as an archived group's Group Categories does (CATEGORIES-43.2 to CATEGORIES-45.1), whether or not it is archived, except for the sentence at the top: it is "Read-only copy. Categories are read-only."

#### Scenario: the read-only copy Brisbane

- **WHEN** after "Flights" was added on Brisbane's Group Categories and Brisbane became a read-only copy, "Categories" is opened from its Group actions
- **THEN** from top to bottom come "Read-only copy. Categories are read-only.", "Categories", the nine default categories and Flights; the navigation bar has no "Add category", and the screen has no "About categories" either; tapping Flights opens no category form, none of the category rows is a button, and they have no screen reader "Remove" action

#### Scenario: an archived read-only copy

- **WHEN** after the read-only copy Brisbane is archived, its Group Categories is opened
- **THEN** the top is still "Read-only copy. Categories are read-only.", not "Archived group. Categories are read-only."

### Requirement: CATEGORIES-61.2 Common merchants and their default categories

The domain package SHALL provide a list of common merchants, each with one or more aliases and the name of a default category (CATEGORIES-2.1): Food & Dining is McDonald's (aliases "McDonald's", "McDonalds", "麥當勞"), Starbucks ("Starbucks", "星巴克"), KFC ("KFC", "肯德基"), Burger King ("Burger King", "漢堡王"), Domino's ("Domino's", "Dominos", "達美樂"), Pizza Hut ("Pizza Hut", "必勝客"), Dunkin' ("Dunkin"), Uber Eats ("Uber Eats", "UberEats"), 7-Eleven ("7-Eleven", "7 Eleven", "7-11"); Transportation is Uber ("Uber"), Lyft ("Lyft"), DiDi ("DiDi", "滴滴"); Shopping is Amazon ("Amazon", "亞馬遜", "AMZN Mktp", "AMZN.COM/BILL"), IKEA ("IKEA", "宜家"), Uniqlo ("Uniqlo", "優衣庫"), Zara ("Zara"), H&M ("H&M"), Nike ("Nike"), Costco ("Costco", "好市多"), Walmart ("Walmart", "沃爾瑪"); Entertainment is Netflix ("Netflix"), Spotify ("Spotify"), YouTube ("YouTube"), Disney+ ("Disney+", "Disney Plus"), Steam ("Steam"), PlayStation ("PlayStation"), Nintendo ("Nintendo", "任天堂"); Travel is Airbnb ("Airbnb"), Booking.com ("Booking.com"), Expedia ("Expedia"); the list comes with the domain, and looking it up connects to no service.

#### Scenario: every alias

- **WHEN** every alias on the list is looked up as a title
- **THEN** "McDonald's", "McDonalds", "麥當勞", "Starbucks", "星巴克", "KFC", "肯德基", "Burger King", "漢堡王", "Domino's", "Dominos", "達美樂", "Pizza Hut", "必勝客", "Dunkin", "Uber Eats", "UberEats", "7-Eleven", "7 Eleven", "7-11" each give Food & Dining; "Uber", "Lyft", "DiDi", "滴滴" each give Transportation; "Amazon", "亞馬遜", "AMZN Mktp", "AMZN.COM/BILL", "IKEA", "宜家", "Uniqlo", "優衣庫", "Zara", "H&M", "Nike", "Costco", "好市多", "Walmart", "沃爾瑪" each give Shopping; "Netflix", "Spotify", "YouTube", "Disney+", "Disney Plus", "Steam", "PlayStation", "Nintendo", "任天堂" each give Entertainment; "Airbnb", "Booking.com", "Expedia" each give Travel

#### Scenario: Amazon's names on a bill

- **WHEN** the title is "AMZN Mktp US *A1B2C3D4E", "AMZN.COM/BILL WA", "AMZN", "AMZNXCOM/BILL"
- **THEN** the first two give Shopping, and the last two give none

#### Scenario: 30 merchants

- **WHEN** the merchants on the list are counted
- **THEN** there are 30: Food & Dining 9, Transportation 3, Shopping 8, Entertainment 7, Travel 3

### Requirement: CATEGORIES-62.4 A title matched to a merchant

WHEN an expense's title is looked up for a merchant, the domain package SHALL first apply Unicode's NFKC normalization to the title and to the aliases, lowercase them, and replace the curly apostrophe "’" with "'", then find the aliases that occur in the title (CATEGORIES-61.2), its asterisks taken as CATEGORIES-90.1 says: when an alias's first character is an ASCII letter or digit, the character right before it in the title cannot be an ASCII letter or digit, and when the alias's last character is an ASCII letter or digit, the character right after it cannot be one either; when an alias's first character is an ASCII digit, the character right before it also cannot be a hyphen "-" preceded by an ASCII digit, and when the alias's last character is an ASCII digit, the character right after it also cannot be a hyphen followed by an ASCII digit; an occurrence of "滴滴" in the title that is part of "點點滴滴", "点点滴滴" or "滴滴答答" does not count, and an occurrence of "亞馬遜" that is part of "亞馬遜雨林" or "亞馬遜河" does not count, while each other "滴滴" or "亞馬遜" in the title is still judged by these rules on its own; an occurrence that CATEGORIES-91.1 or CATEGORIES-92.1 rules out does not count; otherwise an occurrence anywhere in the title counts; when several aliases match, the longest is taken, where the length is the alias's number of characters, except that one Han character (Unicode's Han script) counts as two, and among equally long ones the one earliest in the title is taken, where the position is that of the alias's earliest occurrence that counts, occurrences that do not count being ignored; the answer is the name of the default category of that alias's merchant, and when no alias matches, the answer is none.

#### Scenario: case and the words around it

- **WHEN** the title is "netflix", "NETFLIX", "Netflix subscription", "Monthly Netflix", "Netflix, Oct"
- **THEN** each gives Entertainment

#### Scenario: full-width

- **WHEN** the title is "ＩＫＥＡ", "Ｈ＆Ｍ", "７－１１"
- **THEN** they give Shopping, Shopping, Food & Dining respectively

#### Scenario: apostrophes

- **WHEN** the title is "McDonald's", "McDonald’s", "mcdonalds", "Dominos pizza", "Dunkin", "Dunkin' Donuts"
- **THEN** each gives Food & Dining

#### Scenario: possessives

- **WHEN** the title is "Uber's ride", "Amazon’s order", "Nike's"
- **THEN** they give Transportation, Shopping, Shopping respectively

#### Scenario: the alias is only part of another word

- **WHEN** the title is "Parents", "Uberx", "Superuber", "Steamed buns", "Unikea", "17-11", "7-110", "Lyft2"
- **THEN** each gives none

#### Scenario: an English alias right next to Chinese

- **WHEN** the title is "Uber叫車", "去IKEA買櫃子"
- **THEN** they give Transportation, Shopping respectively

#### Scenario: a Chinese alias anywhere

- **WHEN** the title is "星巴克", "早上的星巴克咖啡", "在好市多買牛奶"
- **THEN** they give Food & Dining, Food & Dining, Shopping respectively

#### Scenario: 滴滴 and 亞馬遜 that are not the merchants

- **WHEN** the title is "滴滴", "滴滴 去機場", "滴滴打車", "叫滴滴", "搭滴滴", "滴滴回家", "亞馬遜", "亞馬遜Prime", "亞馬遜訂單", "日本亞馬遜", "在亞馬遜買書", "點點滴滴", "滴滴答答", "亞馬遜雨林", "亞馬遜河", "點點滴滴紀念冊", "亞馬遜河遊船"
- **THEN** the first six each give Transportation, the next five each give Shopping, and the last six each give none

#### Scenario: another 滴滴 or 亞馬遜 in the same title

- **WHEN** the title is "點點滴滴 滴滴", "滴滴答答 叫滴滴", "滴滴 點點滴滴", "亞馬遜雨林 亞馬遜", "亞馬遜河 亞馬遜", "亞馬遜 亞馬遜河"
- **THEN** the first three each give Transportation, and the last three each give Shopping

#### Scenario: simplified characters

- **WHEN** the title is "点点滴滴", "亚马逊", "亚马逊雨林", "亚马逊河", "点点滴滴纪念册", "点点滴滴 滴滴"
- **THEN** the first five each give none, and "点点滴滴 滴滴" gives Transportation

#### Scenario: 7-11 in a date

- **WHEN** the title is "7-11-2026", "2026-7-11", "2026-07-11", "７－１１－２０２６", "7-11 2026", "7-11-ATM", "ATM-7-11", "2026-7-11 7-11", "7-11 2026-7-11"
- **THEN** the first four each give none, and the last five each give Food & Dining

#### Scenario: 7-Eleven in a date

- **WHEN** the title is "2026-7-Eleven", "2026-7 Eleven", "7-Eleven-2026", "ATM-7-Eleven"
- **THEN** the first two each give none, and the last two each give Food & Dining

#### Scenario: an alias starting with a letter after a date

- **WHEN** the title is "2026-12-Uber"
- **THEN** it gives Transportation

#### Scenario: an alias that does not end in a letter or digit

- **WHEN** the title is "Disney+", "Disney+annual", "Disney"
- **THEN** the first two give Entertainment, and "Disney" gives none

#### Scenario: the longest is taken

- **WHEN** the title is "Uber Eats", "UberEats order", "Uber to Starbucks"
- **THEN** they give Food & Dining, Food & Dining, Food & Dining respectively

#### Scenario: one Han character counts as two

- **WHEN** the title is "麥當勞 Uber", "Uber 麥當勞", "宜家 Uber", "Uber 宜家", "麥當勞 Spotify"
- **THEN** they give Food & Dining, Food & Dining, Shopping, Transportation, Entertainment respectively

#### Scenario: among equally long ones, the earliest is taken

- **WHEN** the title is "Uber Zara", "Zara Uber", "IKEA 7-11"
- **THEN** they give Transportation, Shopping, Shopping respectively

#### Scenario: among equally long ones, the occurrence that counts decides

- **WHEN** the title is "2026-7-11 Uber 7-11", "點點滴滴 Zara 滴滴", "Uber Zara Uber"
- **THEN** they give Transportation, Shopping, Transportation respectively: the "7-11" in the date and the "滴滴" in "點點滴滴" do not count, and the "7-11" and the "滴滴" that count both come after Uber and Zara; the two "Uber" in "Uber Zara Uber" both count, and the earlier one decides, which comes before Zara

#### Scenario: no match

- **WHEN** the title is empty, only spaces, "Coffee run", "Booking", "Burger"
- **THEN** each gives none

### Requirement: CATEGORIES-90.1 Asterisks in a name, as a bill prints them

WHEN a title that is looked up for a merchant has, once normalized (CATEGORIES-62.4), an asterisk "*" in it, the domain package SHALL look for the aliases, and for the words and names of CATEGORIES-91.1 and CATEGORIES-92.1, with the asterisk and the spaces around it taken as one space, and so with several asterisks that have nothing but spaces between them. Several spaces in a row with no asterisk among them stay as they are. This is only for finding the merchant: the name to show for a store that names none (CATEGORIES-85.1) and the names that LEDGER-521.1 compares keep their asterisks.

#### Scenario: an asterisk inside a merchant's name

- **WHEN** the title, or the store's name, is "UBER *EATS", "UBER* EATS", "UBER*EATS", "UBER * EATS", "UBER   *EATS" with three spaces, "ＵＢＥＲ　＊ＥＡＴＳ", "UBER**EATS", "UBER *EATS SYDNEY AU", "午餐 UBER *EATS", "PAYPAL *UBER *EATS", "UBER *EATS *PENDING", "BURGER*KING", "BURGER * * KING"
- **THEN** each gives Food & Dining, and the name to show is "Uber Eats" for the first eleven and "Burger King" for the last two

#### Scenario: an asterisk before or after a merchant's name

- **WHEN** the title, or the store's name, is "UBER   *TRIP" with three spaces, "UBER*TRIP", "UBER *TRIP HELP.UBER.COM", "UBER *FEATS", "SQ *STARBUCKS*#02943", "GOOGLE *YouTube Videos"
- **THEN** the first four give Transportation, and the last two Food & Dining and Entertainment, and the names to show are "Uber" four times, "Starbucks", "YouTube" respectively

#### Scenario: several spaces with no asterisk among them

- **WHEN** the title, or the store's name, is "JOE'S BURGER  KING ST" or "SQ *JOE'S BURGER  KING ST", each with two spaces after "BURGER"
- **THEN** each gives none, and the name to show is the store's name as it came, with both spaces

#### Scenario: a longer name in the same title

- **WHEN** the title, or the store's name, is "PLAYSTATION UBER   *EATS" with three spaces before the asterisk
- **THEN** it gives Entertainment, and the name to show is "PlayStation", whose 11 characters are more than the 9 of "Uber Eats" (CATEGORIES-62.4)

#### Scenario: a line break before an asterisk

- **WHEN** the store's name is "UBER" and "*EATS" with a line break between them (CATEGORIES-86.1)
- **THEN** the name to show is "Uber Eats"

#### Scenario: a store that is not on the list

- **WHEN** the store's name is "SQ *ACME  CAFE" with two spaces between the last two words, and "SQ *ACME CAFE" and "SQ ACME CAFE" are looked up for the personal space, whose only expense is "Lunch" with the store "SQ *ACME CAFE" in Travel (LEDGER-520.1)
- **THEN** the name to show is "SQ *ACME  CAFE" with both spaces, and the answers are Travel and none (LEDGER-525.1): the two are not the same name

#### Scenario: the category of a store

- **WHEN** the personal space has "Ride" with the store "UBER *TRIP" in Travel, and "UBER *EATS" is looked up for it (LEDGER-520.1), then "Dinner" with the store "UBER *EATS SYDNEY" in Health is added, and "UBER *EATS" and "UBER *TRIP HELP.UBER.COM" are looked up
- **THEN** the answers are Food & Dining (LEDGER-524.1), then Health and Travel

### Requirement: CATEGORIES-91.1 "Steam" and "Zara" with a word of another store's name anywhere in the title

IF a title that is looked up for a merchant (CATEGORIES-62.4) has one of the words below anywhere in it, THEN the domain package SHALL count no occurrence of the aliases "Steam" and "Zara" in it. The words are "教育" and "課程", and these in English, each in any case and with or without an "s" at its end, where no ASCII letter or digit is right before or right after it: "academy", "bao", "bar", "bun", "cafe", "café", "camp", "class", "classes", "cleaning", "coffee", "dumpling", "education", "grill", "hotel", "house", "inn", "kitchen", "laundry", "museum", "noodle", "restaurant", "rice", "room", "salon", "spa" and "train".

#### Scenario: another store

- **WHEN** the title, or the store's name, is "Steam Dumpling House", "SQ *STEAM DUMPLING HOUSE 0123", "ＳＴＥＡＭ　ＨＯＵＳＥ", "Steam Rice Roll", "CARPET STEAM CLEANING SYDNEY", "STEAM教育中心", "Zara Indian Kitchen", "House of Zara", "ZARA HOUSE ZARA", "ZARA CAFE台北店", "ZARA CAFE_23"
- **THEN** each gives none, and the name to show is the store's name as it came

#### Scenario: every word

- **WHEN** the title is "Steam" or "Zara" with one of the 27 English and 2 Chinese words, or with "bars", "buns", "cafes", "cafés", "camps", "dumplings", "grills", "hotels", "houses", "inns", "kitchens", "museums", "noodles", "restaurants", "rooms", "salons", "spas" or "trains": the name, a space and the word; the name, " 台北", the word and "門市"; or the word, " Taipei " and the name
- **THEN** each gives none, and the name to show is the store's name as it came

#### Scenario: only part of another word

- **WHEN** the title, or the store's name, is "Steam Campaign", "Steam low price", "Steam 2house", "ZARA SPAIN", "Zara trainers", "Zara house2"
- **THEN** the first three give Entertainment and the last three Shopping, and the names to show are "Steam" three times and "Zara" three times

#### Scenario: no such word

- **WHEN** the title, or the store's name, is "Steam game", "Steam sale", "Steam Hades", "Steam Hearts of Iron", "Steam 遊戲", "STEAM PURCHASE", "Zara dress", "ZARA TAIPEI", "Zara Home"
- **THEN** the first six give Entertainment and the last three Shopping, and the names to show are "Steam" six times and "Zara" three times

#### Scenario: the other merchants

- **WHEN** the title is the name on the list of one of the other 28 merchants, or one of their 13 aliases in Han characters (CATEGORIES-61.2), with a space and "House" after it, and the title, or the store's name, is "Amazon kitchen towels", "亞馬遜課程", "NIKE HOUSE OF INNOVATION NYC", "H&M Home kitchen towels", "宜家親子課程", "Uber to the hotel", "DiDi to a restaurant", "STARBUCKS CAFE", "McDonald's Restaurant"
- **THEN** each of the 41 gives its merchant's default category; the nine others give Shopping five times, Transportation twice and Food & Dining twice, and the names to show are "Amazon", "亞馬遜", "Nike", "H&M", "宜家", "Uber", "DiDi", "Starbucks", "McDonald's" respectively

#### Scenario: another merchant in the same title

- **WHEN** the title, or the store's name, is "ZARA KITCHEN UBER", "UBER *EATS STEAM DUMPLING HOUSE", "STEAM ZARA CAFE"
- **THEN** the first gives Transportation and shows "Uber", the second gives Food & Dining and shows "Uber Eats", and the last gives none and shows the name as it came

#### Scenario: the category of a store

- **WHEN** the personal space has "Game" with the store "STEAM PURCHASE" in Travel, and "STEAM DUMPLING HOUSE" is looked up for it (LEDGER-520.1), then "Dinner" with the store "Steam Dumpling House" in Health is added, and "STEAM DUMPLING HOUSE" and "STEAM PURCHASE" are looked up
- **THEN** the answers are none (LEDGER-525.1), then Health and Travel

### Requirement: CATEGORIES-92.1 A merchant's name that is only part of another word or name

IF an occurrence of an alias in a title that is looked up for a merchant (CATEGORIES-62.4) is part of one of the words and names below, THEN the domain package SHALL not count that occurrence. Each other occurrence in the title is still judged on its own. The words and names are "嬌滴滴", "滴滴香濃", "便宜家", "適宜家", "宜室宜家" and "麥當勞道", and these, each in any case, where no ASCII letter or digit is right before or right after it: "Cafe Amazon", "Café Amazon", "Amazon River", "Amazon Rainforest", "DiDi's" and "Zara's".

#### Scenario: every word and name

- **WHEN** the title, or the store's name, is each of these 12 words and names: alone, with "Tour" and a space before it, with a space and "0123" after it, and with "台北" right before it and "門市" right after it
- **THEN** each gives none, and the name to show is the store's name as it came

#### Scenario: in the middle of a name

- **WHEN** the title, or the store's name, is "SQ *CAFE AMAZON", "CAFE AMAZON_23", "AMAZON RIVER CRUISE", "AMAZON*RIVER CRUISE", "Didi’s Dosa", "ZARA'S NAILS", "嬌滴滴美妝", "便宜家具", "適宜家庭旅遊", "麥當勞道停車場"
- **THEN** each gives none, and the name to show is the store's name as it came

#### Scenario: not one of these words and names

- **WHEN** the title, or the store's name, is "Amazon Riverside", "Amazon River2", "Nescafe Amazon", "7cafe Amazon", "DiDi ride", "Zara dress", "滴滴香港", "便宜宜家櫃子", "麥當勞 大道店"
- **THEN** the first four give Shopping, and the others Transportation, Shopping, Transportation, Shopping, Food & Dining, and the names to show are "Amazon" four times, "DiDi", "Zara", "滴滴", "宜家", "麥當勞" respectively

#### Scenario: another occurrence, or another merchant

- **WHEN** the title, or the store's name, is "便宜家具 宜家", "Amazon River book, Amazon", "AMAZON RIVER COSTCO AMAZON", "ZARA'S UBER", "KFC 麥當勞道"
- **THEN** they give Shopping, Shopping, Shopping, Transportation, Food & Dining, and the names to show are "宜家", "Amazon", "Costco", "Uber", "KFC" respectively

#### Scenario: a merchant's name in Chinese that does not count

- **WHEN** the store's name is "MCDONALD'S 麥當勞道", "IKEA 便宜家具"
- **THEN** the name to show is "McDonald's", "IKEA" respectively

#### Scenario: the category of a store

- **WHEN** the personal space has "Books" with the store "AMAZON.COM" in Travel, and "CAFE AMAZON" is looked up for it (LEDGER-520.1), then "Coffee" with the store "Cafe Amazon" in Health is added, and "CAFE AMAZON" and "AMAZON.COM" are looked up
- **THEN** the answers are none (LEDGER-525.1), then Health and Travel

### Requirement: CATEGORIES-85.1 The name to show for a store

WHEN a store's name, as a receipt or a bank prints it, is looked up for the name to show, the domain package SHALL give the name of the merchant it names as a title does (CATEGORIES-62.4), or, when it names no merchant, the store's name as it came apart from tabs and line breaks (CATEGORIES-86.1), without the spaces around it. A merchant's name is its alias in Han characters when the store's name has that alias where it counts by CATEGORIES-62.4, and otherwise its name on the list (CATEGORIES-61.2). No name is cut, however long.

#### Scenario: a merchant on the list

- **WHEN** the store's name is "MCDONALDS 0123", "DUNKIN DONUTS", "DOMINO’S PIZZA", "NETFLIX.COM", "DISNEY PLUS", "UberEats", "7-11 2241", "ＩＫＥＡ 新莊店", "KFC STARBUCKS", "NIKE ZARA"
- **THEN** the name to show is "McDonald's", "Dunkin'", "Domino's", "Netflix", "Disney+", "Uber Eats", "7-Eleven", "IKEA", "Starbucks", "Nike" respectively

#### Scenario: a merchant's name in Chinese

- **WHEN** the store's name is "麥當勞 忠孝店", "星巴克咖啡 信義門市", "STARBUCKS 星巴克 信義門市", "好市多 COSTCO 中和店"
- **THEN** the name to show is "麥當勞", "星巴克", "星巴克", "好市多" respectively

#### Scenario: Han characters that are not the merchant's name

- **WHEN** the store's name is "NETFLIX 宜家", "DiDi 點點滴滴"
- **THEN** the name to show is "Netflix", "DiDi" respectively

#### Scenario: a store that is not on the list

- **WHEN** the store's name is " Acme Cafe ", "ＡＣＭＥ  CAFE" with two spaces between the words, "阿明麵店", "Uberx", "7-11-2026", 300 letters "a"
- **THEN** the name to show is "Acme Cafe", "ＡＣＭＥ  CAFE" with both spaces, "阿明麵店", "Uberx", "7-11-2026", the same 300 letters respectively

#### Scenario: an empty name

- **WHEN** the store's name is empty, or only spaces
- **THEN** the name to show is empty

### Requirement: CATEGORIES-86.1 A tab or a line break in a store's name counts as a space

WHEN a store's name looked up for the name to show (CATEGORIES-85.1) or for a category (LEDGER-520.1) has a tab or a line break in it, the domain package and the mobile app SHALL take each as a space, both in the name they match and in the name to show.

#### Scenario: the name to show

- **WHEN** the store's name is "BURGER" and "KING" with a line break between them, "PIZZA" and "HUT" with a tab between them, "ACME" and "CAFE" with a line break between them, the same two with a tab between them, the same two with a tab and a line break between them, "Acme Cafe" with a tab before it and a line break after it
- **THEN** the name to show is "Burger King", "Pizza Hut", "ACME CAFE", "ACME CAFE", "ACME  CAFE" with two spaces, "Acme Cafe" respectively

#### Scenario: the category

- **WHEN** the personal space has "Acme Cafe" in Travel, and "ACME" and "CAFE" with a line break between them, the same two with a tab between them, "UBER" and "EATS" with a line break between them, "BURGER" and "KING" with a line break between them, and "PIZZA" and "HUT" with a tab between them are looked up for it
- **THEN** the answers are Travel twice and Food & Dining three times

### Requirement: CATEGORIES-63.4 A category's emoji

The mobile app SHALL decide a category's emoji from the category's current name, neither storing nor syncing it, the same on iOS and Android, except for a category whose emoji is its chosen icon (CATEGORIES-64.1): ignoring case, it takes the first row below, from top to bottom, with a keyword that matches, except that a Chinese keyword of only one Han character counts only when no English keyword and no Chinese keyword of two or more Han characters matches, and then too the first matching row from top to bottom is taken; when none matches, it is 🏷️; an English keyword must occur at the start of a word in the name, that is, the character right before it is not an English letter, and for an English keyword marked "as whole words", the character right after it cannot be an English letter either; a Chinese keyword counts anywhere in the name, except that for "家" the character right before it cannot be a Han character (Unicode's Han script); an emoji is shown as the characters written below, including the U+FE0F written in it, and they are, in order: ☕️: coffee, cafe, café, 咖啡; 🛒: grocer, supermarket, 買菜, 超市, 菜市; 🍽️: food, dining, restaurant, meal, lunch, dinner, breakfast, 餐, 食, 飯; ⛽️: fuel, petrol, parking, 加油, 停車; 🚗: transport, taxi, uber, commute, car and cars as whole words, 交通, 捷運, 計程車, 公車, 高鐵; ✈️: travel, trip, flight, hotel, vacation, holiday, 旅, 機票, 住宿, 飯店; 🏠: rent, home and homes as whole words, house, 房, 家; ⚡️: bill and bills as whole words, utilit, electric, internet, 帳單, 水電, 電費, 網路; 🛍️: shop, cloth, 購物, 衣; 🎟️: entertain, movie, cinema, game, music, 娛樂, 電影, 遊戲; 💊: health, medic, doctor, pharmac, 醫, 藥, 健康; 🏃: sport, gym, fitness, 運動, 健身; 🎁: gift, present, 禮; 🐾: pet, pets, dog, dogs, cat and cats, all as whole words, and 寵物; 📚: educat, school, book, course, tuition, 學, 書.

#### Scenario: the default categories

- **WHEN** one expense is added in each of the nine default categories
- **THEN** the emoji on the cards (LEDGER-33.6) are, in order, Food & Dining 🍽️, Transportation 🚗, Shopping 🛍️, Entertainment 🎟️, Bills & Utilities ⚡️, Health 💊, Travel ✈️, Other 🏷️, Uncategorized 🏷️

#### Scenario: Android

- **WHEN** one expense is added in each of the nine default categories on Android
- **THEN** the emoji on the cards (LEDGER-33.6) are, in order, Food & Dining 🍽️, Transportation 🚗, Shopping 🛍️, Entertainment 🎟️, Bills & Utilities ⚡️, Health 💊, Travel ✈️, Other 🏷️, Uncategorized 🏷️

#### Scenario: categories you added

- **WHEN** the category's name is "Gym", "My Pets", "買菜", "房租", "COFFEE", "Kids school", "Car", "Gifts", "每週買菜"
- **THEN** the emoji are 🏃, 🐾, 🛒, 🏠, ☕️, 📚, 🚗, 🎁, 🛒 respectively

#### Scenario: the keyword is only part of another word

- **WHEN** the category's name is "Parents", "Seafood", "Catering", "Cards", "Petrol"
- **THEN** the emoji are 🏷️, 🏷️, 🏷️, 🏷️, ⛽️ respectively

#### Scenario: the first row that matches

- **WHEN** the category's name is "Coffee shop", "Pet food", "Car rental", "School lunch"
- **THEN** the emoji are ☕️, 🍽️, 🚗, 🍽️ respectively

#### Scenario: a Chinese keyword of one Han character

- **WHEN** the category's name is "健身房", "飯店", "School 餐費", "午飯", "書房"
- **THEN** the emoji are 🏃, ✈️, 📚, 🍽️, 🏠 respectively

#### Scenario: "家" right after a Han character

- **WHEN** the category's name is "大家", "國家公園", "搬家", "全家", "回老家", "大家 家用", "家", "家用", "My 家", "「家」用品"
- **THEN** the emoji are 🏷️, 🏷️, 🏷️, 🏷️, 🏷️, 🏠, 🏠, 🏠, 🏠, 🏠 respectively: "「" is punctuation, not a Han character

#### Scenario: "家" right after a Han character outside the Basic Multilingual Plane

- **WHEN** the category's name is "𠮷家", "𪜶家", "去𪜶家", "😀家", "𠮷 家", "大😀家"
- **THEN** the emoji are 🏷️, 🏷️, 🏷️, 🏠, 🏠, 🏠 respectively: only the one character right before "家" counts, and Han characters further before it do not

#### Scenario: home and bill as whole words

- **WHEN** the category's name is "Homework", "Billiards", "Homeware", "Home", "Homes", "Bills", "Phone bill"
- **THEN** the emoji are 🏷️, 🏷️, 🏷️, 🏠, 🏠, ⚡️, ⚡️ respectively

#### Scenario: no match

- **WHEN** the category's name is "Misc"
- **THEN** the emoji is 🏷️

#### Scenario: renamed

- **WHEN** after a Shopping expense is added, Shopping is renamed "Groceries"
- **THEN** the emoji on the card changes from 🛍️ to 🛒

### Requirement: CATEGORIES-64.1 A chosen icon is the category's emoji

WHILE a category other than Uncategorized has a chosen icon that is one of the icons the app offers, the mobile app SHALL show that icon as the category's emoji (ledger's LEDGER-33.6) instead of the emoji its name gives (CATEGORIES-63.4), the same on iOS and Android, whatever the category's name is, and whether or not the category or its group is archived. The icons the app offers are these 40 emoji, in this order, each shown and saved as the characters written here, including the U+FE0F written in it: 🍽️ (U+1F37D U+FE0F), ☕️ (U+2615 U+FE0F), 🍺 (U+1F37A), 🛒 (U+1F6D2), 🛍️ (U+1F6CD U+FE0F), 👕 (U+1F455), 💄 (U+1F484), ✂️ (U+2702 U+FE0F), 🚗 (U+1F697), ⛽️ (U+26FD U+FE0F), 🚌 (U+1F68C), 🚆 (U+1F686), 🚲 (U+1F6B2), ✈️ (U+2708 U+FE0F), 🏨 (U+1F3E8), 🏠 (U+1F3E0), 🛋️ (U+1F6CB U+FE0F), 🔧 (U+1F527), ⚡️ (U+26A1 U+FE0F), 💧 (U+1F4A7), 📱 (U+1F4F1), 💻 (U+1F4BB), 🎟️ (U+1F39F U+FE0F), 🎮 (U+1F3AE), 🎵 (U+1F3B5), ⚽️ (U+26BD U+FE0F), 🏃 (U+1F3C3), 📚 (U+1F4DA), 🎓 (U+1F393), 💊 (U+1F48A), 🏥 (U+1F3E5), 👶 (U+1F476), 🐾 (U+1F43E), 🎁 (U+1F381), ❤️ (U+2764 U+FE0F), 💼 (U+1F4BC), 💰 (U+1F4B0), 💳 (U+1F4B3), 🛡️ (U+1F6E1 U+FE0F), 🏷️ (U+1F3F7 U+FE0F).

#### Scenario: a chosen icon

- **WHEN** "Gym" is added with 🎮 chosen, and one Gym expense is added
- **THEN** the emoji on the card is 🎮, not 🏃

#### Scenario: each of the 40 icons

- **WHEN** Gym's chosen icon is each of the 40 icons in turn
- **THEN** the emoji on the card of the Gym expense is that icon each time

#### Scenario: renamed

- **WHEN** Shopping's chosen icon is 🎁, one Shopping expense is added, and Shopping is renamed "Groceries"
- **THEN** the emoji on the card is still 🎁, not 🛒

#### Scenario: an archived category

- **WHEN** Gym, whose chosen icon is 🎮 and which one expense uses, is archived
- **THEN** the card's category is "Gym (Archived)", and its emoji is 🎮

#### Scenario: a group's category

- **WHEN** Shopping's chosen icon is 🎁 on Brisbane's Group Categories, and one Shopping expense is added in Brisbane and one in the personal space
- **THEN** the emoji on the Brisbane expense's card is 🎁, and on the personal expense's card 🛍️

#### Scenario: an archived group

- **WHEN** Brisbane, whose Shopping has the chosen icon 🎁 and one expense, is archived
- **THEN** the emoji on the card of that expense is still 🎁; tapping Shopping on Brisbane's Group Categories opens no category form (CATEGORIES-43.2)

#### Scenario: Android

- **WHEN** "Gym" is added with 🎮 chosen on Android, and one Gym expense is added
- **THEN** the emoji on the card is 🎮

#### Scenario: Uncategorized

- **WHEN** the local data holds the chosen icon 🎁 for the personal space's Uncategorized, which an imported export file can give it (backup's BACKUP-57.1), and one Uncategorized expense is added
- **THEN** the emoji on the card is 🏷️

### Requirement: CATEGORIES-65.1 An icon the app does not offer shows the emoji the name gives

IF a category's chosen icon is not one of the icons the app offers (CATEGORIES-64.1), THEN the mobile app SHALL show the emoji the category's name gives (CATEGORIES-63.4) as the category's emoji, and leave the chosen icon in the local data as it is. Only another phone's event or snapshot (sync's SYNC-474.2) or an export file (backup's BACKUP-57.1) gives a category such an icon; the icon is compared with the 40 character for character, so one written without its U+FE0F is not one of them.

#### Scenario: an icon this app does not offer

- **WHEN** this phone applies another phone's event that gives Brisbane's Shopping the icon 🦖, and Brisbane has one Shopping expense
- **THEN** the emoji on the card is 🛍️; after Shopping is renamed "Groceries" on this phone, it is 🛒

#### Scenario: text that is no emoji, and another spelling

- **WHEN** the icon the event gives Shopping is "abc"; or ☕ (U+2615), without the U+FE0F that ☕️ is written with
- **THEN** in each case, the emoji on the card is 🛍️

#### Scenario: the icon stays in the local data

- **WHEN** an export file in which the personal category Gym has the chosen icon 🦖 is imported, and the phone exports again
- **THEN** the emoji on the card of a Gym expense is 🏃, and in the new export file Gym's chosen icon is still 🦖

### Requirement: CATEGORIES-66.3 The icons on the category form

The mobile app SHALL put on the category form, under "Icon" below the colors, a button with the accessibility label "Automatic icon" and after it 40 icon buttons in the order of CATEGORIES-64.1, each showing its icon and with the accessibility label "Select icon <icon>"; tapping one of these 41 buttons selects it instead of the one selected before, and the selected one is marked as selected. "Automatic icon" stands for no chosen icon: it shows "Automatic" and the emoji of the stored name at opening for an unchanged translated field (CATEGORIES-74.2), otherwise the emoji of the text as it is typed (CATEGORIES-63.4). No icon button is disabled: categories of one scope may have the same icon.

#### Scenario: New Category

- **WHEN** "New Category" is opened after the first launch
- **THEN** "Icon" comes after "Color" and the 27 color buttons; under it are "Automatic icon" and then "Select icon 🍽️", "Select icon ☕️" and so on to "Select icon 🏷️", 40 of them, in the order of CATEGORIES-64.1; none of the 41 is disabled, and only "Automatic icon" is marked as selected

#### Scenario: selecting an icon

- **WHEN** "Select icon 🎮" is tapped on "New Category", then "Select icon 🎵", then "Automatic icon"
- **THEN** after each tap, the button tapped is the only one of the 41 marked as selected

#### Scenario: Automatic follows the name

- **WHEN** on "New Category" the name is empty, then "Coffee" is typed, then the name is changed to "Gym", then to "Misc"
- **THEN** "Automatic icon" shows "Automatic" with 🏷️, then ☕️, then 🏃, then 🏷️

#### Scenario: Automatic while an icon is selected

- **WHEN** "Select icon 🎮" is tapped on "New Category", and then "Coffee" is typed
- **THEN** "Automatic icon" shows ☕️, and "Select icon 🎮" is still the one marked as selected

#### Scenario: an icon another category has

- **WHEN** "New Category" is opened after "Gym" was added with 🎮 chosen
- **THEN** "Select icon 🎮" is not disabled, and tapping it selects it

#### Scenario: Edit Category

- **WHEN** Shopping's "Edit Category" is opened
- **THEN** it has "Icon" with the same 41 buttons, and "Automatic icon" shows 🛍️

### Requirement: CATEGORIES-67.1 The category form opens with the category's icon

WHEN the category form opens, the mobile app SHALL mark as selected the icon button of the category's chosen icon; "Automatic icon" when the category has no chosen icon, which is so for every "New Category"; and none of the 41 buttons (CATEGORIES-66.3) when the chosen icon is one the app does not offer (CATEGORIES-65.1).

#### Scenario: New Category

- **WHEN** "New Category" is opened, also after "Gym" was added with 🎮 chosen
- **THEN** "Automatic icon" is the only one marked as selected

#### Scenario: a category with a chosen icon

- **WHEN** the "Edit Category" of Gym, whose chosen icon is 🎮, is opened
- **THEN** "Select icon 🎮" is the only one marked as selected

#### Scenario: a category never given an icon

- **WHEN** Shopping's "Edit Category" is opened after the first launch
- **THEN** "Automatic icon" is the only one marked as selected

#### Scenario: an icon the app does not offer

- **WHEN** this phone applied another phone's event that gives Brisbane's Shopping the icon 🦖, and Shopping's "Edit Category" is opened on Brisbane's Group Categories
- **THEN** none of the 41 buttons is marked as selected

### Requirement: CATEGORIES-68.2 Add or Save saves the icon selected in the form, unless it is the one the form opened with

WHEN the user taps Add or Save and the category is saved (CATEGORIES-11.4), the mobile app SHALL save in the same write the icon selected in the form as the category's chosen icon, unless the selection is the one the form opened with (CATEGORIES-67.1): the icon of the selected icon button, or no chosen icon when "Automatic icon" is selected. When the selection is the one the form opened with, the save leaves the chosen icon as it is at that moment: a "New Category" left on "Automatic icon" is saved with no chosen icon; an icon the app does not offer, for which none of the 41 buttons is selected, stays; and so does an icon that another phone's event gave the category while the form was open (sync's SYNC-474.2), which the open form does not show. Only this category of this scope changes, as with its name and color (CATEGORIES-31.1), the chosen icon is kept after a relaunch, and neither Cancel (CATEGORIES-15.1) nor a save that fails (CATEGORIES-16.1) saves it.

#### Scenario: adding with an icon

- **WHEN** "Gym" is typed on "New Category", "Select icon 🎮" is tapped, and Add is tapped
- **THEN** the form closes; Gym's "Edit Category" has "Select icon 🎮" marked as selected, and the emoji on the card of a Gym expense is 🎮

#### Scenario: adding with Automatic

- **WHEN** "Gym" is typed on "New Category", and Add is tapped
- **THEN** Gym's "Edit Category" has "Automatic icon" marked as selected, and the emoji on the card of a Gym expense is 🏃

#### Scenario: choosing an icon for a default category

- **WHEN** "Select icon 🎁" is tapped on Shopping's "Edit Category", and Save is tapped
- **THEN** the third row is still "Shopping" with a `#FBC02D` dot; its "Edit Category" has "Select icon 🎁" marked as selected

#### Scenario: back to Automatic

- **WHEN** after Shopping was given 🎁, "Automatic icon" is tapped on its "Edit Category", and Save is tapped
- **THEN** the emoji on the card of a Shopping expense is 🛍️; after Shopping is renamed "Groceries", it is 🛒

#### Scenario: renaming and recoloring keep the icon

- **WHEN** after Shopping was given 🎁, it is renamed "Groceries" and `#43A047` is selected, without tapping anything under "Icon", and Save is tapped
- **THEN** Groceries' "Edit Category" has "Select icon 🎁" marked as selected

#### Scenario: an icon the app does not offer is left as it is

- **WHEN** Brisbane's Shopping has the icon 🦖 from another phone, and Shopping is renamed "Groceries" on Brisbane's Group Categories without tapping anything under "Icon"
- **THEN** Groceries' "Edit Category" again has none of the 41 buttons marked as selected, and the phone wrote no event that changes the icon (sync's SYNC-472.3); when "Automatic icon" is tapped before Save instead, Groceries' "Edit Category" has "Automatic icon" marked as selected

#### Scenario: another phone's icon arrives while the form is open

- **WHEN** Brisbane is a shared ledger with one Shopping expense, Shopping's "Edit Category" is open on Brisbane's Group Categories, this phone applies another phone's event that gives Shopping the icon 🎁, and then "Groceries" is typed and Save is tapped without tapping anything under "Icon"
- **THEN** until it closes, the form has "Automatic icon" marked as selected; afterwards Groceries' "Edit Category" has "Select icon 🎁" marked as selected, and the emoji on the expense's card is 🎁

#### Scenario: only this scope's category

- **WHEN** "Select icon 🎁" is tapped on the "Edit Category" of Brisbane's Shopping, and Save is tapped
- **THEN** on Manage Categories and on Tokyo's Group Categories, Shopping's "Edit Category" has "Automatic icon" marked as selected

#### Scenario: the same icon for two categories

- **WHEN** "Gym" is added with 🎮 chosen, and then "Games" is added with 🎮 chosen
- **THEN** both are saved, and the "Edit Category" of each has "Select icon 🎮" marked as selected

#### Scenario: from the expense form

- **WHEN** "New Category" is opened from New Expense's category list (ledger's LEDGER-62.2), "Gym" is typed, "Select icon 🎮" is tapped, Add is tapped, and the expense is added
- **THEN** the emoji on the expense's card is 🎮

#### Scenario: relaunch

- **WHEN** "Gym" is added with 🎮 chosen, Shopping is given 🎁, and then the app is relaunched
- **THEN** the "Edit Category" of Gym has "Select icon 🎮" marked as selected, and that of Shopping "Select icon 🎁"

#### Scenario: cancel

- **WHEN** "Select icon 🎁" is tapped on Shopping's "Edit Category", and then Cancel is tapped
- **THEN** when Shopping's "Edit Category" is opened again, "Automatic icon" is marked as selected

#### Scenario: saving fails

- **WHEN** while the database cannot be written, "Select icon 🎁" is tapped on Shopping's "Edit Category", and Save is tapped
- **THEN** the "Unable to Save Category" alert shows, and the form stays open with "Select icon 🎁" marked as selected; after Cancel, Shopping's "Edit Category" has "Automatic icon" marked as selected

### Requirement: CATEGORIES-69.1 The icon is locked while saving

WHILE a category is being saved, the mobile app SHALL not select "Automatic icon" or an icon button when it is tapped, until the category is saved or cannot be saved.

#### Scenario: while adding

- **WHEN** "Gym" is typed and Add is tapped, and before saving finishes "Select icon 🎮" is tapped
- **THEN** "Automatic icon" is still the one marked as selected; once saved, the form closes, and Gym has no chosen icon

#### Scenario: while editing

- **WHEN** on the "Edit Category" of Gym, whose chosen icon is 🎮, the name is changed to "Fitness", Save is tapped, and before saving finishes "Automatic icon" is tapped
- **THEN** "Select icon 🎮" is still the one marked as selected; once saved, Fitness's chosen icon is 🎮

#### Scenario: after it cannot be saved

- **WHEN** Add is tapped while the database cannot be written
- **THEN** once it cannot be saved, tapping "Select icon 🎮" selects it

### Requirement: CATEGORIES-70.1 (e2e) With the keyboard open, the icons can be scrolled to and tapped

WHILE the keyboard is open on the category form, the mobile app SHALL let every icon button be scrolled to, and select an icon with one tap, keeping the keyboard open.

#### Scenario: the last icon

- **WHEN** on a 360×640 dp Android phone or an iPhone 17, New Category is opened, Cafe is typed in "Category name", and the form is scrolled up while the keyboard is open
- **THEN** "Select icon 🏷️" scrolls to above the keyboard; one tap marks it as selected, the keyboard stays open, and Bar typed next follows the name, which becomes Cafe Bar

#### Scenario: scrolling back to the top

- **WHEN** the form is then scrolled down
- **THEN** "Category name" can be scrolled back to, and "Automatic icon" too; one tap on "Automatic icon" marks it as selected

### Requirement: CATEGORIES-71.1 The category form keeps its selected color when another category gets it

WHILE the category form is open, the mobile app SHALL keep its selected color until the user taps another color (CATEGORIES-9.4), also when another phone's event gives that color to another category of the scope; Add or Save then saves it (CATEGORIES-11.4). This holds on "Edit Category" and on "New Category", for the color the form opened with and for one the user tapped since, also when it was the last color no other category used (CATEGORIES-13.4). From that event on, CATEGORIES-9.4 says how the color looks: disabled, and marked as selected. "New Category" opened from the expense form (ledger's LEDGER-62.2) compares with the categories that form lists, which the event does not change while it is open (sync's Purpose), so there the color stays one no other category uses, marked as selected.

#### Scenario: another category gets the color Edit Category opened with

- **WHEN** Brisbane is a shared ledger, Shopping's "Edit Category" is open on Brisbane's Group Categories, this phone applies another phone's event that gives Travel `#FBC02D`, and then "Groceries" is typed and Save is tapped
- **THEN** from the event until the form closes, "Color #FBC02D already in use", disabled, is the only color marked as selected; afterwards the third row is "Groceries" with a `#FBC02D` dot, and Travel's row has a `#FBC02D` dot too

#### Scenario: another category gets the color the user tapped on Edit Category

- **WHEN** Brisbane is a shared ledger, Shopping's "Edit Category" is open on Brisbane's Group Categories, "Select color #43A047" is tapped, this phone applies another phone's event that gives Travel `#43A047`, and then Save is tapped
- **THEN** from the event until the form closes, "Color #43A047 already in use", disabled, is the only color marked as selected; afterwards the third row is "Shopping" with a `#43A047` dot, and Travel's row has a `#43A047` dot too

#### Scenario: another category gets the color New Category opened with

- **WHEN** Brisbane is a shared ledger, "New Category" is open on Brisbane's Group Categories with `#43A047` selected, this phone applies another phone's event that adds Hotels with `#43A047`, and then "Gym" is typed and Add is tapped
- **THEN** from the event until the form closes, "Color #43A047 already in use", disabled, is the only color marked as selected; afterwards "Categories" has both "Hotels" and "Gym", each with a `#43A047` dot

#### Scenario: another category gets the color the user tapped on New Category

- **WHEN** Brisbane is a shared ledger, "New Category" is open on Brisbane's Group Categories, "Select color #C62828" is tapped, this phone applies another phone's event that adds Hotels with `#C62828`, and then "Gym" is typed and Add is tapped
- **THEN** from the event until the form closes, "Color #C62828 already in use", disabled, is the only color marked as selected; afterwards "Categories" has both "Hotels" and "Gym", each with a `#C62828` dot

#### Scenario: another category gets the last free color while New Category is open

- **WHEN** Brisbane is a shared ledger, this phone has applied another phone's events that add 17 categories with the colors `#43A047` to `#8C4D6F`, "New Category" is open on Brisbane's Group Categories with `#F2858D` selected, this phone applies another phone's event that adds Hotels with `#F2858D`, and then "Gym" is typed and Add is tapped
- **THEN** from the event until the form closes, all 27 colors are disabled, "Color #F2858D already in use" is the only one marked as selected, and "All category colors are already in use." does not show; afterwards "Categories" has both "Hotels" and "Gym", each with a `#F2858D` dot

#### Scenario: New Category opened from the expense form

- **WHEN** Brisbane is a shared ledger, "+ Add New Category" is tapped on a New Expense whose group is Brisbane, which opens "New Category" with `#43A047` selected, and this phone applies another phone's event that adds Hotels with `#43A047`
- **THEN** "Select color #43A047" is still not disabled, and the only color marked as selected

### Requirement: CATEGORIES-72.1 (manual) The mark on a selected color that is in use can be seen

WHILE a color of the category form is both disabled and marked as selected (CATEGORIES-9.4), the mobile app SHALL dim the color itself as it dims every disabled color, and draw the mark of the selection around it undimmed, as strong as around a selected color that is not disabled, so that the user sees at a glance which of the 27 colors is selected, in light and in dark appearance.

#### Scenario: two categories of a shared ledger with one color

- **WHEN** two phones share Brisbane, and while both are offline one changes Shopping to `#43A047` and the other changes Travel to `#43A047`; after both have synced, Shopping's "Edit Category" is opened on an iPhone and on an Android phone, in light and in dark appearance
- **THEN** `#43A047` is dimmed like `#D81B60`, and the mark of the selection around it is as strong as the one around `#F4511E` on Health's "Edit Category", and shows at a glance that `#43A047` is the selected color

### Requirement: CATEGORIES-73.2 A category's display name

The mobile app SHALL display and speak each template name and the reserved Uncategorized in the interface language wherever the current category is identified, including forms, archived rows, move targets, stored expenses, trash, suggestions and notices. In CATEGORIES-2.1 order, their Traditional Chinese names are "餐飲", "交通", "購物", "娛樂", "帳單與公用事業費", "健康", "旅遊", "其他" and "未分類". Only the reserved identity gets the last translation. Display all user names literally, including a nonreserved category called Uncategorized. A historical value reported from an event (LEDGER-230.6) stays verbatim even when its ID still exists. Translation leaves stored names, category IDs, saved expense values, colors, chosen icons and the inputs to CATEGORIES-61.2, CATEGORIES-62.4 and CATEGORIES-63.4 unchanged.

#### Scenario: merchant suggestion and data

- **WHEN** the title "Uber" selects the unchanged Transportation in Traditional Chinese
- **THEN** the category shows "交通", the title is "Uber" and the saved category name is "Transportation"

#### Scenario: a different category using a default name

- **WHEN** Travel was renamed Trips and Shopping was renamed Travel
- **THEN** the Traditional Chinese list shows "Trips" and "Travel"

### Requirement: CATEGORIES-74.2 Editing a translated name

The mobile app SHALL treat a trimmed name as changed exactly when it differs, case included, from the trimmed display name the form opened with. CATEGORIES-78.1 applies to a change of language. Returning to the comparison text before saving leaves the name unchanged.

#### Scenario: the user explicitly chooses English text

- **WHEN** Edit Category opens showing "購物" for Shopping and the user types " Shopping " and saves
- **THEN** the name shown after saving is "Shopping"

#### Scenario: a different choice of color

- **WHEN** Edit Category opens showing "購物", the user types "Books", types "購物" again and saves with a new color
- **THEN** the name stored is "Shopping" and the row shows "購物" in the new color

### Requirement: CATEGORIES-75.3 Choices with identical displayed names

WHILE a list shows category rows or choices with different comparison values but the same display text, the mobile app SHALL give them distinct visible labels and speak the same distinctions in VoiceOver and TalkBack. This includes Manage Categories, pickers, filters and independent Insights rows. Reserve all user names as typed. Qualify the translated default with " (Default)" or "（預設）" and a mixed filter label (LEDGER-431.3) with " (Combined)" or "（合併）", in English or Traditional Chinese respectively. Use the unnumbered qualifier if available in that list. Otherwise put the first unused integer starting at 2 inside the qualifier after a space. Use only the choices shown together in the current language. Qualifiers and numbers belong only to presentation. They never enter a category's name field, search, stored or transferred category names, filter values or grouping keys. A saved filter's name is not a category name (LEDGER-426.1).

#### Scenario: a custom name matches a translation

- **WHEN** the category picker in Traditional Chinese offers the default Food & Dining and a custom 餐飲
- **THEN** one choice shows and reads "餐飲（預設）" and the other "餐飲", with two different category IDs

#### Scenario: two visible options for two filter values

- **WHEN** a personal Shopping template and the user name "購物" in Trips appear together in the Traditional Chinese Category filter
- **THEN** VoiceOver and TalkBack read the two visible choices "購物（預設）" and "購物", selecting only the first matches the personal category and selecting only the second matches the Trips category

#### Scenario: both the qualifier and number two are taken

- **WHEN** the Traditional Chinese list contains template Shopping and custom names "購物", "購物（預設）" and "購物（預設 2）"
- **THEN** the four labels shown and read are "購物（預設 3）", "購物", "購物（預設）" and "購物（預設 2）" respectively and the first opens the template with "購物" in the name field

#### Scenario: a user name matches a mixed filter label

- **WHEN** the Traditional Chinese filter combines template Shopping and literal "Shopping" and also lists the user names "購物／Shopping" and "購物／Shopping（合併）"
- **THEN** the combined choice shows and reads "購物／Shopping（合併 2）" and selects "Shopping", while the two user labels and their values stay exactly as typed

### Requirement: CATEGORIES-76.2 Keeping a default name

WHEN creating a space's default categories, the mobile app SHALL save the eight editable names as templates in the same transaction. The reserved category keeps its identity and literal stored name "Uncategorized". Restarts, language and appearance changes, archiving and restoring leave the entire name unchanged. A later category created by the user, even after deleting the original, never inherits it.

#### Scenario: replacement

- **WHEN** the user deletes unused Shopping, adds a new Shopping in the same color and reopens the app in Traditional Chinese
- **THEN** the new category shows "Shopping"

### Requirement: CATEGORIES-77.1 A saved rename

WHEN a changed name (CATEGORIES-74.2) is saved successfully, the mobile app SHALL treat the resulting name as user text, even after another save restores the original spelling. In a shared ledger the winning name version determines the result (SYNC-507.1).

#### Scenario: changing just the case and changing it back

- **WHEN** Shopping is saved as SHOPPING, then saved as Shopping in a separate edit and the language changes to Traditional Chinese
- **THEN** the name is "Shopping"

### Requirement: CATEGORIES-78.1 Language changes during a category edit

WHEN the interface language changes with Edit Category open (SHELL-82.2, SHELL-86.1), the mobile app SHALL update an unchanged template field, its comparison text and automatic preview together. Keep a changed field and its prior comparison text, and keep the opening versions for Save (SYNC-476.2).

#### Scenario: user text now looks like the translation

- **WHEN** the field opens as "購物", the user enters "Shopping" and the interface switches to English
- **THEN** the field contains "Shopping" and saving it writes user text based on the opening name version

### Requirement: CATEGORIES-79.1 Names used for comparisons

The mobile app SHALL use the stable English name for a template and the stored spelling for user text when comparing categories. Keep the existing comparison in each feature, including duplicates, moving between spaces, merchant suggestions (CATEGORIES-61.2), filtering (LEDGER-431.3) and grouping in Insights (INSIGHTS-17.1). Search by displayed category follows LEDGER-432.2.

#### Scenario: two spellings in three ledgers

- **WHEN** personal Shopping is a template, one group uses literal "Shopping" and another uses literal "購物"
- **THEN** the first two have the same filter value "Shopping" and the last has its own value "購物"
