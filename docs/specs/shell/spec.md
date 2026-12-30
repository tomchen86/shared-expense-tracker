# Shell

## Purpose

The interface language and the app shell: opening the local data, the loading screen while it opens, the error screen when it cannot be opened, the welcome page, this phone's local identity, the tab bar after loading, each tab's own stack and back button, the name, the row "Account", the appearance option, the scan setting, the entry rows, the row for recording payments with the recording screen that it opens, and the "Data" section on the Settings root screen, the app's light and dark appearance, the look of iOS cards and sections and translucent surfaces, the headings of sections (SHELL-160.2), the + button and header actions the screens share, the characters text fields remove as text is entered (SHELL-76.1), and that what is typed is what is shown and saved (SHELL-115.1). The local data is a SQLite database on the phone; opening it runs the migrations in order, then creates a local identity when there is none yet (ADR-0006). A development build is a build in which `__DEV__` is true. A tab's root screen is the bottom screen of the tab's stack, which is the screen seen first when the tab is selected. The name is the name stored in the local identity. The "Data" section is the section on the Settings root screen that holds "Export Data" and "Import Data"; for what tapping these two rows does, see backup. What the page behind the row "Account" does, and what being signed in means: accounts. The scan setting is whether New Expense offers to scan receipts, on or off, stored in the local data. The recording switch is whether the app records payments from the notifications that it is handed, by a shortcut on an iPhone (ledger's LEDGER-685.1) and by the system on Android (ledger's LEDGER-750.1), on or off; it belongs to this phone, as the shortcut and the access to notifications (ledger's LEDGER-750.1) do, and is not in the local data (ADR-0098). The steps are the numbered rows on the recording screen of an iPhone; a step that has its checkmark is done, and what is done belongs to this phone too (SHELL-154.1). The appearance option is System, Light or Dark, stored in the local data; the app's appearance is whether the app now uses light or dark: it is the appearance option when that is Light or Dark, and follows the phone when it is System. A color that follows the appearance is a color that differs between light and dark, or a color the system decides by the appearance. "Reduce Transparency" is the iOS Accessibility setting of the same name. Blur is a translucent surface through which the blurred content behind it can be seen; glass is Liquid Glass, from iOS 26 on. The blur or glass the app adds itself does not include what system components, such as the tab bar, the header and segmented controls, draw themselves. The + button is the round button floating at the bottom of a screen; header actions are the cancel, confirm, edit, filter (SHELL-72.3) and scan (SHELL-114.1) actions a screen puts in its own header, and its other actions, put in a menu; a screen can mark actions in a menu as destructive. Their names, the actions they run and whether they are disabled are all decided by the screen. An options menu is a menu a screen puts in the header to let the user choose one of two to three options; its name, title, icon, options, the action each option runs and the current option are all decided by the screen. A screen in a tab is a screen on a tab's stack that shows the tab bar; a screen outside the tabs is a screen that is not on a tab's stack and does not show the tab bar. The bottom safe area is the height at the bottom of a screen that the system covers; in a tab on iOS it also includes the tab bar.

The welcome page is the page that a new user passes before the app (SHELL-140.1). What a requirement, in any spec, says that the app shows or opens once the local data is open, it shows or opens once that page has gone, unless the requirement names the page.

Once the local data is open, the app shell also sets the error when a screen cannot read the local data, and the actions tapped while a screen is rereading. A screen reading the local data is the screen reading the local data it is to show or to use to decide its actions, such as the Groups root screen reading groups: when it has read them, it has finished reading, and an error while reading is not being able to read the local data; an error while writing to the local data is not failing to read, and is handled by each screen's own alerts, such as SHELL-22.1. A screen comes back to the foreground when it becomes the visible screen again, such as when the tab it is in is switched back to, the user goes back from a screen pushed on top of it, or a sheet covering it closes; a screen that reads the local data again when it comes back to the foreground has not finished rereading from when it comes back to the foreground until it has read again. A bottom sheet is a screen that rises from the bottom of the screen and covers other screens, such as Members, Balances and the expense form.

## Requirements

### Requirement: SHELL-1.2 Shows only a loading indicator while loading

WHILE the local data is still opening, or on iOS it is not yet known whether "Reduce Transparency" is on, the mobile app SHALL show only a loading indicator with the accessibility label "Restoring local data", and none of the app's screens.

#### Scenario: not open yet

- **WHEN** the local database is not open yet
- **THEN** the screen has only the loading indicator labeled "Restoring local data"

#### Scenario: once open

- **WHEN** the local data is open, and on iOS it is also known whether "Reduce Transparency" is on
- **THEN** the loading indicator disappears, and the app's screens show

#### Scenario: iOS does not know "Reduce Transparency" yet

- **WHEN** on iOS the local data is open, but the system has not yet answered whether "Reduce Transparency" is on
- **THEN** the screen still has only the loading indicator; the app's screens show only after the system answers

#### Scenario: Android does not wait for "Reduce Transparency"

- **WHEN** on Android the local data is open, and the system never answers whether "Reduce Transparency" is on
- **THEN** the loading indicator disappears, and the app's screens show

### Requirement: SHELL-2.1 Creates a local identity when there is none yet

WHEN the app launches and the local data has no local identity yet, the mobile app SHALL create one: one lowercase version 4 UUID each for the user, the personal space and the personal participant, the three all different from one another, and the name an empty string.

#### Scenario: first launch

- **WHEN** the app launches for the first time
- **THEN** the three IDs are all lowercase version 4 UUIDs, all different from one another, and the name is an empty string

#### Scenario: after clearing the app's data

- **WHEN** the app's data is cleared, and the app is launched again
- **THEN** the three IDs are all different from before the clearing

### Requirement: SHELL-3.1 Keeps the same local identity after relaunching

The mobile app SHALL save the local identity before showing any screen, and from then on use it at every launch as long as the local data remains.

#### Scenario: closed as soon as a screen shows

- **WHEN** the app is closed right after it first shows a screen, and relaunched
- **THEN** the three IDs and the name are all the same as before it was closed

### Requirement: SHELL-4.1 Shows an error when the local data cannot be opened, and leaves the data alone

IF the local data cannot be opened, THEN the mobile app SHALL show "Unable to Load Local Data" and "Your data was not changed." where the loading indicator was, show none of the app's screens, and keep the local data as it was before it was opened, leaving behind no migration or local identity half written during opening. The local data cannot be opened when the database cannot be opened or read, when running the migrations or creating the local identity fails during opening, or when, not on a development build, the migrations the database records do not match the beginning of the app's list of migrations (ADR-0006).

#### Scenario: the database cannot be opened

- **WHEN** opening the database fails, on a development build too
- **THEN** "Unable to Load Local Data" and "Your data was not changed." show

#### Scenario: the file is not a database

- **WHEN** the contents of the database file are not a SQLite database, on a development build too
- **THEN** "Unable to Load Local Data" and "Your data was not changed." show, and the file's contents are exactly as before

#### Scenario: cannot be written

- **WHEN** the database can only be read, not written, and opening it has to run migrations or create the local identity, on a development build too
- **THEN** "Unable to Load Local Data" and "Your data was not changed." show, and the file's contents are exactly as before

#### Scenario: an older version installed over a newer one

- **WHEN** not on a development build, the database records all of the app's migrations, plus one migration this version does not have
- **THEN** "Unable to Load Local Data" and "Your data was not changed." show, and the file's contents are exactly as before

#### Scenario: a migration's contents differ

- **WHEN** not on a development build, a migration the database records differs in contents from the app's migration at the same position
- **THEN** "Unable to Load Local Data" and "Your data was not changed." show, and the file's contents are exactly as before

### Requirement: SHELL-5.1 A development build starts over when the data does not match

IF the app is a development build, and the migrations the database records do not match the beginning of the app's list of migrations, THEN the mobile app SHALL delete the local data and start over with a new local identity (ADR-0006).

#### Scenario: an older version installed over a newer one

- **WHEN** a development build launches, and the database records all of the app's migrations, plus one migration this version does not have
- **THEN** the app shows its screens as usual, the three IDs are all different from before, and the data the newer version added is gone

#### Scenario: a migration's contents differ

- **WHEN** a development build launches, and a migration the database records differs in contents from the app's migration at the same position
- **THEN** the app shows its screens as usual, with a new local identity, and the data that was in the database is all gone

### Requirement: SHELL-6.1 Shows three tabs after loading, with Expenses selected

WHEN the local data is open, the mobile app SHALL show the native tab bar with "Groups", "Expenses" and "Settings", in order, always showing the labels of the three tabs, and select Expenses.

#### Scenario: opening the app

- **WHEN** the app is opened, and the local data is open
- **THEN** the tab bar has "Groups", "Expenses" and "Settings", in order, and Expenses is selected

#### Scenario: tabs not selected

- **WHEN** Expenses is selected
- **THEN** the labels of Groups and Settings also show all the time; it is not only the selected tab that has a label

### Requirement: SHELL-7.1 iOS tab icons

WHERE iOS, the mobile app SHALL use the SF Symbols `person.3`, `creditcard` and `gearshape` as the tab icons of Groups, Expenses and Settings, and `person.3.fill`, `creditcard.fill` and `gearshape.fill` when the tab is selected.

#### Scenario: tab icons

- **WHEN** the tab bar shows on iOS
- **THEN** Groups' icon is `person.3`, and `person.3.fill` when selected; Expenses' are `creditcard` and `creditcard.fill`; Settings' are `gearshape` and `gearshape.fill`

### Requirement: SHELL-8.1 Android tab icons

WHERE Android, the mobile app SHALL use the Material Symbols `groups`, `payments` and `settings` as the tab icons of Groups, Expenses and Settings, and the same icon when the tab is selected.

#### Scenario: tab icons

- **WHEN** the tab bar shows on Android
- **THEN** the icons of Groups, Expenses and Settings are `groups`, `payments` and `settings`, and do not change when selected

### Requirement: SHELL-9.1 A tab's root screen has only the native header

The mobile app SHALL give each tab's root screen only one native header, which shows the tab's name, "Groups", "Expenses" or "Settings", and the screen's content does not also show this title.

#### Scenario: opening the app

- **WHEN** the app is opened, and the local data is open
- **THEN** the headers of the three tabs' root screens are "Groups", "Expenses" and "Settings", and there is no other header, such as a header titled `(tabs)`

#### Scenario: the screen's content

- **WHEN** a tab's root screen shows
- **THEN** no text in the screen's content is exactly "Groups", "Expenses" or "Settings"; text such as "Archived Groups", which only contains a tab's name, does not count

### Requirement: SHELL-10.1 iOS tab root screens use large titles

WHERE iOS, the mobile app SHALL make the title of each tab's root screen a native large title.

#### Scenario: a tab's root screen

- **WHEN** the root screen of Groups, Expenses or Settings shows on iOS
- **THEN** the title is a native large title

### Requirement: SHELL-11.1 Tab URLs

The mobile app SHALL use the URL `/` for the Expenses tab, `/groups` for the Groups tab and `/settings` for the Settings tab.

#### Scenario: opening a URL

- **WHEN** the app is opened with `/`, `/groups` or `/settings`
- **THEN** Expenses, Groups or Settings is selected, its root screen shows, and the current URL is the URL it was opened with

#### Scenario: switching tabs

- **WHEN** the Groups tab is tapped on Expenses
- **THEN** the current URL is `/groups`

### Requirement: SHELL-12.1 Screens pushed from Settings stay in the Settings tab

WHEN Archived Groups (`/settings/archived-groups`) or Manage Categories (`/settings/manage-categories`) is pushed from the Settings root screen, the mobile app SHALL push it onto the Settings tab's stack, titled "Archived Groups" or "Manage Categories", with Settings still selected in the tab bar. The rows that push them: SHELL-23.2.

#### Scenario: pushing Archived Groups

- **WHEN** `/settings/archived-groups` is pushed on the Settings root screen
- **THEN** Settings is still selected in the tab bar, the Settings tab's stack is, from bottom to top, the "Settings" root screen and "Archived Groups", and the current URL is `/settings/archived-groups`

#### Scenario: pushing Manage Categories

- **WHEN** `/settings/manage-categories` is pushed on the Settings root screen
- **THEN** Settings is still selected in the tab bar, the Settings tab's stack is, from bottom to top, the "Settings" root screen and "Manage Categories", and the current URL is `/settings/manage-categories`

#### Scenario: going back

- **WHEN** the user goes back on the pushed Archived Groups
- **THEN** the app returns to the Settings root screen, with Settings still selected in the tab bar

### Requirement: SHELL-13.1 The iOS back button is only an arrow

WHERE iOS, the mobile app SHALL make the back button show only an arrow, with the accessibility label "Back", and show neither the previous screen's title nor a route name such as `(tabs)`.

#### Scenario: Archived Groups' back button

- **WHEN** on iOS, Archived Groups is pushed from the Settings root screen
- **THEN** the back button has only an arrow, without the word "Settings", and its accessibility label is "Back"

### Requirement: SHELL-14.1 iPad keeps the tab bar

WHERE iPad, the mobile app SHALL keep the tab bar, and not change it into a sidebar.

#### Scenario: on iPad

- **WHEN** tabs show on iPad
- **THEN** the tab bar shows, with no sidebar, and it cannot be switched into a sidebar either

### Requirement: SHELL-15.1 Android's back button goes to Expenses first

WHERE Android, the mobile app SHALL make the system back button switch to the Expenses tab on the root screen of Groups or Settings, and exit the app on the root screen of Expenses.

#### Scenario: pressing the back button on Groups

- **WHEN** the Groups tab is tapped from Expenses, and then the back button is pressed
- **THEN** the app switches to Expenses, and does not exit

#### Scenario: pressing the back button on Settings

- **WHEN** Groups is tapped from Expenses, then Settings is tapped, and then the back button is pressed
- **THEN** the app switches to Expenses, not Groups

#### Scenario: opening Groups by URL

- **WHEN** the app is opened with `/groups`, and the back button is pressed two times
- **THEN** the first time, the app switches to Expenses, and the second time, it exits

#### Scenario: pressing the back button on Expenses

- **WHEN** the back button is pressed on the Expenses root screen
- **THEN** the app exits

#### Scenario: leaving a pushed screen first

- **WHEN** Archived Groups is pushed on the Settings root screen, and then the back button is pressed two times
- **THEN** the first time, the app returns to the Settings root screen, and the second time, it switches to Expenses

### Requirement: SHELL-16.5 The "Profile" and "App" sections of the Settings root screen

The mobile app SHALL show on the Settings root screen the "Profile" section and the "App" section after it: "Profile" has the name field "Your Name", with the description "Used to identify you in shared expenses and balances." below it, and, on an iPhone, below that description the row "Account" (SHELL-169.1) on a card of its own; "App" has the four rows "Language" (SHELL-92.2), "Manage Categories", "Archived Groups" and "Trash".

#### Scenario: opening Settings

- **WHEN** the Settings tab is selected on an iPhone, or on an Android phone
- **THEN** from top to bottom come "Profile", "Your Name", "Used to identify you in shared expenses and balances.", on the iPhone "Account", then "App", "Language", "Manage Categories", "Archived Groups", "Trash"; the Android phone has no "Account"

### Requirement: SHELL-17.1 The name field shows the stored name

The mobile app SHALL give the name field the accessibility label "Your name", and show the stored name in the field; when there is no name yet, the field is empty and shows "Enter your name".

#### Scenario: no name yet

- **WHEN** the app is opened for the first time, and the Settings tab is selected
- **THEN** the name field is empty, and shows "Enter your name"

#### Scenario: after relaunching

- **WHEN** the app is relaunched after "Taylor" was saved
- **THEN** the name field shows "Taylor"

### Requirement: SHELL-18.1 Saves the name when the field loses focus or Return is pressed

WHEN the name field loses focus or Return is pressed, the mobile app SHALL trim the field's text and save it as the name, make the field show the trimmed value, and have the rest of the app use the new name at once; the screen has no Save button, and no message shows when the name is saved either.

#### Scenario: saving when the field loses focus

- **WHEN** " Taylor " is typed, and the field loses focus
- **THEN** the name is saved as "Taylor", the field shows "Taylor", there is no message, and whatever reads the local identity gets "Taylor" at once

#### Scenario: saving when Return is pressed

- **WHEN** "Sam" is typed, and Return is pressed
- **THEN** the name is saved as "Sam"

#### Scenario: no Save button

- **WHEN** the Settings tab is selected
- **THEN** the screen has no Save button

### Requirement: SHELL-19.1 Does not save a name that has not changed

IF the field's text, trimmed, is the same as the stored name, THEN the mobile app SHALL not save, and show no message either.

#### Scenario: only spaces added

- **WHEN** the name is "Taylor", " Taylor " is typed, and the field loses focus
- **THEN** nothing is saved, and there is no message; even if a write would fail now, no failure alert shows either

#### Scenario: no name yet

- **WHEN** no name has been saved yet, and the field loses focus holding only spaces
- **THEN** nothing is saved, and "Please enter your name" does not show either

### Requirement: SHELL-20.1 A cleared name is pointed out under the field

IF a name has been saved before, and the field's text, trimmed, is empty, THEN the mobile app SHALL not save and show no alert, but show "Please enter your name" under the name field and have the screen reader read it out, until the field has text that is not blank the next time it loses focus or Return is pressed; the field keeps what the user typed.

#### Scenario: losing focus after clearing

- **WHEN** the name is "Taylor", and the field is cleared and then loses focus
- **THEN** the field stays blank, "Please enter your name" shows below it, the screen reader reads this sentence out, there is no alert, and the name is still "Taylor"

#### Scenario: pressing Return with only spaces

- **WHEN** the name is "Taylor", "   " is typed, and Return is pressed
- **THEN** "Please enter your name" shows below the field, there is no alert, and the name is still "Taylor"

#### Scenario: a new name is saved

- **WHEN** after "Please enter your name" appears, "Sam" is typed, and the field loses focus
- **THEN** the name is saved as "Sam", and "Please enter your name" disappears

#### Scenario: changing back to the original name

- **WHEN** the name is "Taylor", and after the field was cleared and "Please enter your name" appeared, "Taylor" is typed, and the field loses focus
- **THEN** nothing is saved, and "Please enter your name" disappears

#### Scenario: the new name cannot be saved

- **WHEN** the name is "Taylor", and after the field was cleared and "Please enter your name" appeared, while the database cannot be written, "Sam" is typed and the field loses focus
- **THEN** "Unable to Save Settings" shows, "Please enter your name" disappears, and the name is still "Taylor"

### Requirement: SHELL-21.1 Locks the name field while saving

WHILE the name is being saved, the mobile app SHALL make the name field not editable, and ignore further losses of focus or presses of Return, so one edit is saved only once.

#### Scenario: while saving

- **WHEN** "Taylor" is typed, Return is pressed, and saving has not finished
- **THEN** the name field cannot be edited; once saved, it can be edited again, and shows "Taylor"

#### Scenario: Return pressed, then focus lost

- **WHEN** "Taylor" is typed and Return is pressed, the field also loses focus before saving finishes, and this save fails
- **THEN** "Unable to Save Settings" shows only once

### Requirement: SHELL-22.1 Shows an alert when saving fails

IF the name cannot be saved, THEN the mobile app SHALL show SHELL-33.1's alert, keep the name at its original value, and have the field keep the typed text and become editable again.

#### Scenario: the write fails

- **WHEN** the name "Taylor" was saved, and while the database cannot be written, "Sam" is typed, and the field loses focus
- **THEN** "Unable to Save Settings" shows with the message "Your settings could not be saved. Please try again.", the name is still "Taylor", and the field shows "Sam" and can be edited

#### Scenario: trying again

- **WHEN** after "Taylor" was typed and the field lost focus while the database could not be written, the database recovers, and Return is pressed again
- **THEN** the name is saved as "Taylor"

### Requirement: SHELL-23.2 Tapping an entry row pushes a screen in the Settings tab

WHEN the user taps "Manage Categories", "Archived Groups" or "Trash" on the Settings root screen, the mobile app SHALL push the matching screen in the Settings tab. The URLs and titles of the first two: SHELL-12.1.

#### Scenario: tapping Manage Categories

- **WHEN** "Manage Categories" is tapped
- **THEN** Settings is still selected in the tab bar, the Settings tab's stack is, from bottom to top, the "Settings" root screen and "Manage Categories", and the current URL is `/settings/manage-categories`

#### Scenario: tapping Archived Groups

- **WHEN** "Archived Groups" is tapped
- **THEN** Settings is still selected in the tab bar, the Settings tab's stack is, from bottom to top, the "Settings" root screen and "Archived Groups", and the current URL is `/settings/archived-groups`

#### Scenario: tapping Trash

- **WHEN** "Trash" is tapped
- **THEN** Settings is still selected in the tab bar, the Settings tab's stack is, from bottom to top, the "Settings" root screen and "Trash", and the current URL is `/settings/trash`

### Requirement: SHELL-24.1 Settings can still be used while the keyboard is open or the text size is larger

WHILE the keyboard is open or the text size is larger, the mobile app SHALL let the Settings root screen scroll to every row, and, when another row is tapped, run that row's action directly, not only dismiss the keyboard.

#### Scenario: tapping a row while typing the name

- **WHEN** while the name is being typed, with the keyboard open, "Archived Groups" is tapped
- **THEN** Archived Groups is pushed directly, without having to tap again

#### Scenario: larger text

- **WHEN** the text size is made larger until one page cannot hold all the rows
- **THEN** every row can be scrolled to

### Requirement: SHELL-25.1 The iOS large title collapses on scrolling

WHERE iOS, WHEN the content of a tab's root screen is longer than the screen and is scrolled up, the mobile app SHALL collapse the large title into a regular title.

#### Scenario: scrolling Settings

- **WHEN** on iOS the content of the Settings root screen is longer than the screen (for example, with a larger text size), and it is scrolled up
- **THEN** the large title collapses into a regular title

### Requirement: SHELL-168.1 (manual) Content fades out behind the header of the iOS tabs

WHERE iOS 26 or later, WHILE "Reduce Transparency" is off, the mobile app SHALL make the content of every screen in a tab, a tab's root screen or one pushed onto it, fade out behind the header when it is scrolled up. There is no line between the header and the content, the content is not cut off neatly at the bottom edge of the header, and the title and the header's buttons stay clearly readable. With "Reduce Transparency" on, and on earlier iOS, the header and the content behind it look as the system draws them. Bottom sheets: SHELL-67.5.

#### Scenario: a list of cards

- **WHEN** on iOS 27 with "Reduce Transparency" off, in light and in dark, Expenses has 30 expenses, and the list is scrolled up until a card is half behind the header
- **THEN** the card fades out toward the top of the screen, with no line across it and no neat cut; "Expenses" and the header's buttons are clearly readable

#### Scenario: a pushed screen

- **WHEN** on iOS 27 with "Reduce Transparency" off, Manage Categories is opened from Settings with 20 categories, and its list is scrolled up until a row is half behind the header
- **THEN** the row fades out in the same way, and "Manage Categories" and the back button are clearly readable

#### Scenario: a group's screen

- **WHEN** on iOS 27 with "Reduce Transparency" off, in light and in dark, a group with 30 expenses is opened from Groups, and its list is scrolled up until a card is half behind the header
- **THEN** the card fades out in the same way, and the group's name and the header's buttons are clearly readable

#### Scenario: Reduce Transparency

- **WHEN** on iOS 27 "Reduce Transparency" is turned on, and the list of 30 expenses is scrolled up in the same way
- **THEN** the edge under the header is the one the system draws with that setting, and "Expenses" and the header's buttons are clearly readable

### Requirement: SHELL-26.2 The "Appearance" section of the Settings root screen

The mobile app SHALL show the "Appearance" section between the "Profile" and "App" sections of the Settings root screen, holding a radio group with the accessibility label "Appearance", with the three options "System", "Light" and "Dark", in order, and mark the current appearance option; when none has been chosen yet, it is System. In Traditional Chinese the heading and the group's accessibility label are "外觀", and the options are "系統", "淺色" and "深色". What VoiceOver reads of it on iOS: SHELL-40.1.

#### Scenario: opening Settings

- **WHEN** the Settings tab is selected
- **THEN** from top to bottom come the three section titles "Profile", "Appearance" and "App", and "Appearance" has "System", "Light" and "Dark", in order

#### Scenario: none chosen yet

- **WHEN** the app is opened for the first time, and the Settings tab is selected
- **THEN** System is marked

#### Scenario: Traditional Chinese

- **WHEN** the app is in Traditional Chinese, no appearance option has been chosen yet, and "設定" is selected
- **THEN** below "外觀" are "系統", "淺色" and "深色", in order, in a group named "外觀", and "系統" is marked

### Requirement: SHELL-27.2 (manual) The iOS appearance picker

WHERE iOS, the mobile app SHALL show the Appearance radio group as a system segmented control of the large size, whose thumb, when dragged and released, snaps to the nearest option and selects it; when "Reduce Transparency" is off, dragging shows the system's Liquid Glass effect.

#### Scenario: dragging

- **WHEN** the thumb is dragged from System to between Light and Dark, close to Dark, and released
- **THEN** the thumb snaps to Dark, and the app turns dark

#### Scenario: the look

- **WHEN** on iOS 26, with "Reduce Transparency" off, the thumb is dragged
- **THEN** the thumb is Liquid Glass, and the segmented control has the large height

### Requirement: SHELL-28.1 The Android appearance picker

WHERE Android, the mobile app SHALL show the three options of the Appearance radio group as buttons side by side, and the screen reader reads the current option as checked.

#### Scenario: opening Settings

- **WHEN** on Android the Settings tab is selected
- **THEN** "Appearance" has the three buttons "System", "Light" and "Dark" side by side, and System is checked

### Requirement: SHELL-29.1 Choosing Light or Dark applies at once and is saved

WHEN the user chooses Light or Dark, the mobile app SHALL at once make the app's appearance that option, whether the phone uses light or dark, mark that option, and save it as the appearance option; no message shows when it is saved.

#### Scenario: choosing Dark

- **WHEN** the phone is light, and "Dark" is chosen on the Settings root screen
- **THEN** the app turns dark at once, Dark is marked, and there is no message

#### Scenario: choosing Light

- **WHEN** the phone is dark, and "Light" is chosen
- **THEN** the app turns light at once, and Light is marked

### Requirement: SHELL-30.1 Choosing System follows the phone

WHEN the user chooses System, the mobile app SHALL stop deciding the appearance itself, and make the app's appearance follow the phone, also switching at once when the phone later switches between light and dark.

#### Scenario: from Dark back to System

- **WHEN** the phone is light, and after Dark is chosen, "System" is chosen
- **THEN** the app goes back to light at once, and System is marked

#### Scenario: the phone switches

- **WHEN** the appearance option is System, and the phone switches from light to dark, and then back to light
- **THEN** the app turns dark at once, and then light again at once

### Requirement: SHELL-31.1 Has the stored appearance from launch

WHEN the app launches, the mobile app SHALL already have the stored appearance option when the loading indicator disappears and the app's screens first show, and Settings marks it as well.

#### Scenario: Dark stored

- **WHEN** the phone is light, and the app is relaunched after Dark is chosen
- **THEN** the first screen is already dark, and Settings marks Dark

#### Scenario: none chosen yet

- **WHEN** the phone is dark, and the app launches for the first time
- **THEN** the app is dark, and Settings marks System

### Requirement: SHELL-32.1 Locks the appearance picker while saving

WHILE the appearance option is being saved, the mobile app SHALL make the Appearance radio group not operable, so one choice is saved only once.

#### Scenario: while saving

- **WHEN** "Dark" is chosen, and saving has not finished
- **THEN** none of the three options can be chosen; once saved, they can be chosen again, and Dark is marked

#### Scenario: tapping another option while saving

- **WHEN** "Dark" is chosen, and "Light" is tapped before saving finishes
- **THEN** nothing happens; after the app is relaunched, the appearance option is Dark

### Requirement: SHELL-33.1 Shows an alert when the appearance option cannot be saved

IF the appearance option cannot be saved, THEN the mobile app SHALL show an alert with the title "Unable to Save Settings" and the message "Your settings could not be saved. Please try again.", keep the app's appearance and the marked option at their original values, and make the picker operable again. Its counterpart for the name: SHELL-22.1.

#### Scenario: the write fails

- **WHEN** the phone is light and the appearance option is System, and "Dark" is chosen while the database cannot be written
- **THEN** "Unable to Save Settings" shows once with the message "Your settings could not be saved. Please try again.", the app is still light, System is marked, and the options can be chosen

#### Scenario: trying again

- **WHEN** the phone is light and the appearance option is System, and after choosing "Dark" failed while the database could not be written, the database recovers, and "Dark" is chosen again
- **THEN** the app turns dark; after the app is relaunched, the appearance option is Dark

### Requirement: SHELL-34.1 Colors follow the appearance

The mobile app SHALL make the background, text, sections, separators and placeholder text of the screens all use colors that follow the app's appearance, with a color set for every piece of text; the local data's loading and error screens use colors that follow the phone's appearance. Colors in the user's data, such as categories' colors, are not under this requirement.

#### Scenario: tab root screens

- **WHEN** the app turns from light to dark
- **THEN** the root screens and headers of Groups, Expenses and Settings use only colors that follow the appearance, and every piece of text has a color set

#### Scenario: the loading screen

- **WHEN** the phone is light or dark, and the local data is still opening
- **THEN** the loading screen has a background color, and uses only colors that follow the phone's appearance

#### Scenario: the error screen

- **WHEN** the phone is light or dark, and the local data cannot be opened
- **THEN** the error screen has a background color, and the background, "Unable to Load Local Data" and "Your data was not changed." use only colors that follow the phone's appearance

### Requirement: SHELL-165.1 (manual) Android's own controls follow a change of appearance

WHEN the app turns from light to dark or from dark to light while it runs, whether the phone or "Appearance" in Settings changed it, the mobile app SHALL draw the controls that Android draws itself, such as the switches and the search icon in the header, in the colors of the new appearance, on the screens that are open too, without the app being launched again.

#### Scenario: the phone turns dark while the app is open

- **WHEN** on Android, with "System" chosen under "Appearance", Settings and the Expenses root screen have been opened in light; then the phone is switched to dark, and the app is opened again
- **THEN** the switches on Settings and the search icon in the header of the Expenses root screen have the colors they have when the app is launched in dark; and likewise when the phone is switched back to light

### Requirement: SHELL-36.1 Opaque on iOS while "Reduce Transparency" is on

WHERE iOS, WHILE "Reduce Transparency" is on, the mobile app SHALL have no blur or glass the app adds itself on the screen, and make the sections all use opaque colors; the app asks the system only once, at launch, and after that switches at once as the system's change notifications say.

#### Scenario: on

- **WHEN** on iOS, with "Reduce Transparency" on, Expenses and Settings are opened
- **THEN** the + button and the "Profile" and "App" sections are all opaque, and the screen has no blur or glass the app adds itself

#### Scenario: turned on while running

- **WHEN** on an iOS that supports Liquid Glass, with Expenses open and the + button glass, "Reduce Transparency" is turned on in the system
- **THEN** the + button turns opaque at once, and the screen has no blur or glass the app adds itself

#### Scenario: turned off while running

- **WHEN** on an iOS that supports Liquid Glass, Expenses is opened while "Reduce Transparency" is on, and then it is turned off in the system
- **THEN** the + button turns back to glass at once

#### Scenario: asked only once

- **WHEN** the app launches and opens Expenses, and then "Reduce Transparency" is switched two times in the system
- **THEN** the app has asked the system only once whether "Reduce Transparency" is on

### Requirement: SHELL-37.1 Treats "Reduce Transparency" as on when iOS gives no answer

WHERE iOS, IF the system cannot answer whether "Reduce Transparency" is on, THEN the mobile app SHALL treat it as on, until the system notifies its value.

#### Scenario: no answer

- **WHEN** on iOS an error occurs when asking about "Reduce Transparency"
- **THEN** the app shows its screens as usual, the + button and the sections of Settings are opaque, and the screen has no blur or glass the app adds itself

#### Scenario: a notification later

- **WHEN** on an iOS that supports Liquid Glass, after asking fails, the system notifies that "Reduce Transparency" is off
- **THEN** the + button turns to glass

### Requirement: SHELL-38.1 Android uses opaque surfaces

WHERE Android, the mobile app SHALL add no blur or glass itself, and make the sections all use opaque colors.

#### Scenario: opening Settings

- **WHEN** Settings is opened on Android
- **THEN** the screen has no blur or glass the app adds itself, and the "Profile" and "App" sections are opaque

### Requirement: SHELL-39.1 (e2e) One tap on iOS selects an appearance option

WHERE iOS, WHEN the user taps an option of the Appearance segmented control on the Settings root screen, the mobile app SHALL select that option.

#### Scenario: tapping Dark

- **WHEN** on iOS the app is opened for the first time, and "Dark" is tapped on the Settings root screen
- **THEN** Dark is selected instead of System; after the app is opened again, it is still Dark

### Requirement: SHELL-40.1 (e2e) Accessibility of the iOS appearance picker

WHERE iOS, the mobile app SHALL make the Appearance segmented control, in accessibility, a group named "Appearance" holding the three options "System", "Light" and "Dark", with the current option marked as selected, for VoiceOver to read out. The options are those of SHELL-26.2.

#### Scenario: opening Settings

- **WHEN** on iOS the app is opened for the first time, and the Settings tab is selected
- **THEN** there is a group named "Appearance", holding "System", "Light" and "Dark", and only System is marked as selected

### Requirement: SHELL-41.1 The + button's position, size and name

The mobile app SHALL put the + button at the center of the bottom of the screen, as a 60×60 circle, in an opaque color when its surface does not use glass, with the role button, and with the accessibility label the screen gives, or "Add expense" when the screen gives none.

#### Scenario: the screen gives a name

- **WHEN** the screen shows a + button named "Add group"
- **THEN** the screen has a button with the role button and the name "Add group", a 60×60 circle centered horizontally

#### Scenario: the screen gives no name

- **WHEN** the screen shows a + button, and gives no name
- **THEN** the button's name is "Add expense"

#### Scenario: no glass

- **WHEN** on Android, or on iOS while "Reduce Transparency" is on, a + button shows
- **THEN** the button's surface is an opaque color

### Requirement: SHELL-42.1 The distance between the + button and the bottom of the screen

The mobile app SHALL make the distance from the + button's bottom edge to the bottom of the screen, on iOS, the height of the bottom safe area plus 16; on Android, 16 for a screen in a tab, and the height of the bottom safe area plus 16 for a screen outside the tabs.

#### Scenario: in a tab on iOS

- **WHEN** on iOS a screen in a tab shows a + button, and the bottom safe area is 83, the tab bar plus the home indicator
- **THEN** the button's bottom edge is 99 from the bottom of the screen, which is 16 above the tab bar

#### Scenario: outside the tabs on iOS

- **WHEN** on iOS a screen outside the tabs shows a + button, and the bottom safe area is 34
- **THEN** the button's bottom edge is 50 from the bottom of the screen

#### Scenario: in a tab on Android

- **WHEN** on Android a screen in a tab shows a + button, and the bottom safe area is 24
- **THEN** the button's bottom edge is 16 from the bottom of the screen; the screen ends above the tab bar, so it is also 16 above the tab bar

#### Scenario: outside the tabs on Android

- **WHEN** on Android a screen outside the tabs shows a + button, and the bottom safe area is 24
- **THEN** the button's bottom edge is 40 from the bottom of the screen

#### Scenario: the safe area changes

- **WHEN** while a screen outside the tabs shows a + button on iOS, the bottom safe area changes from 34 to 21, for example because the phone is turned to landscape
- **THEN** the button's bottom edge changes at once to 37 from the bottom of the screen

### Requirement: SHELL-43.1 Runs once for each tap

WHEN the user taps the + button or a header action, the mobile app SHALL run the action the screen gives once for each tap.

#### Scenario: tapping the + button two times in a row

- **WHEN** the + button is tapped two times in a row
- **THEN** the action the screen gives runs two times

#### Scenario: header actions

- **WHEN** the confirm action "Add" is tapped once, and then "Members" is chosen once from the menu
- **THEN** the actions of "Add" and "Members" each run once

### Requirement: SHELL-44.1 The iOS + button's icon and press feedback

WHERE iOS, the mobile app SHALL make the + button's icon the SF Symbol `plus` in the text color, shrink the button to 0.96 times its size while it is held down, and make one light haptic feedback when the action is triggered.

#### Scenario: the icon

- **WHEN** a + button shows on iOS
- **THEN** the icon is `plus` in the text color, and the screen reader reads only the button's name

#### Scenario: holding down, then releasing

- **WHEN** the + button is held down, and then released
- **THEN** while it is held down, the button shrinks to 0.96 times its size, and after it is released, it returns to its original size

#### Scenario: haptic feedback

- **WHEN** the + button is pressed, and released before that counts as holding it (LEDGER-641.1)
- **THEN** there is no haptic feedback when the finger touches the button; on release, as the action is triggered, there is one light haptic feedback

### Requirement: SHELL-45.1 (manual) The iOS + button uses glass

WHERE iOS, WHILE "Reduce Transparency" is not on, the mobile app SHALL make the + button Liquid Glass that responds to touch from iOS 26 on, and an opaque color on earlier iOS.

#### Scenario: iOS 26

- **WHEN** on iOS 26, with "Reduce Transparency" not on, the + button is held down
- **THEN** the button is Liquid Glass, and the glass shows a touch effect while it is held down

#### Scenario: earlier iOS

- **WHEN** a + button shows on iOS 18
- **THEN** the button is an opaque color

### Requirement: SHELL-46.1 The Android + button's icon and press feedback

WHERE Android, the mobile app SHALL make the + button's icon the character "+", show a ripple when it is tapped, and make no haptic feedback.

#### Scenario: the icon

- **WHEN** a + button shows on Android
- **THEN** the icon is the character "+", and the screen reader reads only the button's name

#### Scenario: tapping

- **WHEN** the + button is tapped once
- **THEN** the button shows a ripple, with no haptic feedback

### Requirement: SHELL-47.2 iOS header actions

WHERE iOS, the mobile app SHALL put the header actions the screen gives in the native header: cancel and close are buttons on the left in the plain style with the SF Symbol `xmark` as the icon, and confirm is a button on the right in the prominent style with the SF Symbol `checkmark` as the icon, the two both using the system's colors, with no color set, and with the text the screen gives as the accessibility label; the other actions go, in order, into a native menu on the right whose icon is the SF Symbol `ellipsis.circle`, and the menu's accessibility label is the name the screen gives; when there is a confirm action as well as a menu, confirm is rightmost. Text actions other than cancel and confirm (such as "Edit") stay text.

#### Scenario: cancel and confirm

- **WHEN** on iOS the screen gives the cancel action "Cancel" and the confirm action "Add"
- **THEN** on the left of the header is a plain button with the icon `xmark` and the name "Cancel", and on the right a prominent button with the icon `checkmark` and the name "Add", and neither has a color set

#### Scenario: close

- **WHEN** on iOS the screen gives only the close action "Close", such as on Members or Group Categories
- **THEN** on the left of the header is a plain button with the icon `xmark` and the name "Close"

#### Scenario: other actions

- **WHEN** the screen gives a menu named "Group actions", holding "Members" and "Delete", in order
- **THEN** on the right of the header is a menu with the icon `ellipsis.circle` and the name "Group actions", listing "Members" and "Delete", in order

#### Scenario: confirm and a menu

- **WHEN** the screen gives the confirm action "Save" and a menu named "Expense actions" together
- **THEN** on the right of the header are, from right to left, the button named "Save" and the menu

#### Scenario: Edit

- **WHEN** an expense's details screen is opened
- **THEN** "Edit" in the header is a text button, with no icon

### Requirement: SHELL-48.3 Android header actions

WHERE Android, the mobile app SHALL show the header actions the screen gives as Material Symbols icon buttons of at least 48×48 dp, with the action's name as the accessibility label: cancel is `close` on the left, confirm is `check` on the right in the accent color, or on Join Group a word (SHARING-536.1), and the other actions, however many, all go into `more_vert` at the far right, named with the menu's name. When `more_vert` is tapped, a Material list dialog pops up: its title is the menu's name, below it one row for each action, in order, and last a "Cancel" button; each row and "Cancel" are buttons, with their text as the accessibility label, and a row that also shows extra text the screen gives (such as a count) is named "<action>, <extra text>". Choosing a row closes the dialog and runs that action once; tapping "Cancel" closes the dialog and runs no action. Every screen in the app that uses `more_vert` works this way, with no limit on the number of actions.

#### Scenario: cancel and confirm

- **WHEN** on Android the screen gives the cancel action "Cancel" and the confirm action "Add"
- **THEN** on the left of the header is `close` named "Cancel", and on the right `check` named "Add", in the accent color, and the two buttons are both at least 48×48 dp

#### Scenario: other actions

- **WHEN** the screen gives a menu named "Group actions", holding "Members" and "Delete", in order, and then `more_vert` named "Group actions" is tapped
- **THEN** a list dialog titled "Group actions" pops up, with the two rows "Members" and "Delete", in order, and "Cancel" last

#### Scenario: four actions

- **WHEN** the screen gives a menu named "Group actions", holding "Members", "Rename Group", "Categories" and "Deleted Expenses", in order, and then `more_vert` named "Group actions" is tapped
- **THEN** the list dialog has these four rows, in order, and "Cancel" last; no action is dropped

#### Scenario: choosing a row

- **WHEN** on Android the list dialog of the menu "Group actions" has the rows "Members", "Rename Group", "Categories" and "Deleted Expenses", and "Categories" is chosen
- **THEN** the dialog closes; the action of Categories runs once, and no other action runs

#### Scenario: extra text

- **WHEN** "Deleted Expenses" in the menu carries the extra text "2"
- **THEN** that row has "2" on its right, and its accessibility label is "Deleted Expenses, 2"

#### Scenario: confirm and a menu

- **WHEN** the screen gives the confirm action "Save" and a menu named "Expense actions" together
- **THEN** on the right of the header are, from left to right, `check` and `more_vert`

#### Scenario: tapping Cancel

- **WHEN** "Cancel" is tapped in the dialog
- **THEN** the dialog closes, and no action runs

### Requirement: SHELL-49.1 Disabled header actions

IF the screen disables one of the header actions, THEN the mobile app SHALL make it impossible to tap: on iOS it still shows, buttons and menu items look disabled, and the menu itself can always be opened; on Android the icon button still shows, with an opacity of 38%, the dialog of `more_vert` does not list disabled actions, and when the other actions are all disabled, `more_vert` itself is disabled too.

#### Scenario: an iOS button

- **WHEN** on iOS the confirm action "Add" is disabled
- **THEN** "Add" shows as disabled, and tapping it does nothing

#### Scenario: an iOS menu item

- **WHEN** on iOS the menu "Group actions" holds "Members" and "Delete", and "Delete" is disabled
- **THEN** the menu can be opened as usual, "Delete" is disabled, and "Members" can be chosen

#### Scenario: every action disabled on iOS

- **WHEN** on iOS "Members" and "Delete" in the menu are all disabled
- **THEN** the menu can be opened as usual, and the two actions are both disabled

#### Scenario: an Android button

- **WHEN** on Android the confirm action "Add" is disabled
- **THEN** `check` still shows, with an opacity of 38%, and tapping it does nothing

#### Scenario: the Android dialog

- **WHEN** on Android the menu "Group actions" holds only "Members" and "Delete", "Delete" is disabled, and "Members" is not
- **THEN** the dialog lists only "Members" and "Cancel"

#### Scenario: every action disabled on Android

- **WHEN** on Android the menu "Group actions" holds only "Members" and "Delete", and the two are both disabled
- **THEN** `more_vert` still shows, with an opacity of 38%, and tapping it does nothing

### Requirement: SHELL-50.1 The ripple of Android header buttons

WHERE Android, WHEN the user taps an icon button in the header that is not disabled, the mobile app SHALL show a round ripple with a radius of 24 dp on the button, in a color that follows the app's appearance.

#### Scenario: tapping

- **WHEN** on Android `close`, `check` or `more_vert` in the header is tapped
- **THEN** a round ripple with a radius of 24 dp, centered on the button's center, appears on the button

#### Scenario: dark

- **WHEN** on Android `close`, `check` or `more_vert` in the header is tapped while the app is dark
- **THEN** the ripple's color differs from when the app is light, or is decided by the system by the appearance

### Requirement: SHELL-51.1 The Android menu's dialog can be closed directly

WHERE Android, WHILE the dialog of `more_vert` is open, WHEN the user presses the back button or taps outside the dialog, the mobile app SHALL close the dialog and run no action. Its counterpart for the dialog of an options menu: SHELL-55.1.

#### Scenario: pressing the back button

- **WHEN** on Android the menu "Group actions" holds "Members" and "Delete", and the back button is pressed while its dialog of `more_vert` is open
- **THEN** the dialog closes, and neither "Members" nor "Delete" runs

#### Scenario: tapping outside

- **WHEN** outside the dialog is tapped while the dialog is open
- **THEN** the dialog closes, and no action runs

### Requirement: SHELL-52.1 The header's edit action

The mobile app SHALL put the edit action the screen gives on the right of the header: on iOS a text button in the plain style, whose text and accessibility label are the name the screen gives; on Android a Material Symbols `edit` icon button of at least 48×48 dp, whose accessibility label is the name the screen gives.

#### Scenario: iOS

- **WHEN** on iOS the screen gives an edit action named "Edit"
- **THEN** on the right of the header is a plain "Edit"

#### Scenario: Android

- **WHEN** on Android the screen gives an edit action named "Edit"
- **THEN** on the right of the header is `edit` named "Edit", at least 48×48 dp

### Requirement: SHELL-53.1 Destructive menu actions

WHERE iOS, the mobile app SHALL show the menu actions the screen marks as destructive in the destructive style (red text); the menu's other actions show as usual.

#### Scenario: marked as destructive

- **WHEN** on iOS the screen gives a menu named "Expense actions", in which "Delete" is marked as destructive
- **THEN** "Delete" in the menu is in the destructive style

#### Scenario: not marked as destructive

- **WHEN** on iOS the screen gives a menu named "Group actions", in which "Members" is not marked as destructive
- **THEN** "Members" in the menu is not in the destructive style

### Requirement: SHELL-54.1 iOS options menus

WHERE iOS, the mobile app SHALL put the options menu the screen gives on the right of the native header, as a native menu whose icon is the SF Symbol the screen gives and whose accessibility label is the menu's name: at the top of the menu is the title the screen gives, with the options listed below it in order, and only the current option has a checkmark; choosing an option runs its action once.

#### Scenario: the menu

- **WHEN** on iOS the screen gives an options menu with the name "Chart visualization", the title "Visualization" and the icon `chart.bar.xaxis`, whose options are "Auto", "Donut" and "Bar", in order, and the current one is Auto
- **THEN** on the right of the header is a menu with the icon `chart.bar.xaxis` and the name "Chart visualization", titled "Visualization", listing Auto, Donut and Bar, in order, and only Auto has a checkmark

#### Scenario: choosing an option

- **WHEN** on iOS "Bar" is chosen in the options menu "Chart visualization", whose options are "Auto", "Donut" and "Bar", in order, and whose current one is Auto
- **THEN** Bar's action runs once, and no other option's action runs

### Requirement: SHELL-55.1 Android options menus

WHERE Android, the mobile app SHALL put the options menu the screen gives on the right of the header, as an icon button of at least 48×48 dp whose icon is the Material Symbols icon the screen gives, with the accessibility label "<menu name>, <current option> selected"; when it is tapped, a dialog titled with the menu's name pops up, listing the options in order, with ", selected" after the current option, and with no "Cancel"; choosing an option runs its action once; pressing the back button or tapping outside the dialog closes the dialog and runs no action, as with the dialog of `more_vert` (SHELL-51.1).

#### Scenario: the button

- **WHEN** on Android the screen gives an options menu with the name "Chart visualization" and the icon `bar_chart`, whose options are "Auto", "Donut" and "Bar", in order, and the current one is Auto
- **THEN** on the right of the header is `bar_chart` named "Chart visualization, Auto selected", at least 48×48 dp

#### Scenario: the dialog

- **WHEN** on Android the options menu "Chart visualization" has the options "Auto", "Donut" and "Bar", in order, the current one is Auto, and `bar_chart` named "Chart visualization, Auto selected" is tapped
- **THEN** a dialog titled "Chart visualization" pops up, listing "Auto, selected", "Donut" and "Bar", in order, with no "Cancel"; the back button or a tap outside closes it

#### Scenario: choosing an option

- **WHEN** on Android "Bar" is chosen in the dialog of the options menu "Chart visualization", whose options are "Auto", "Donut" and "Bar", in order, and whose current one is Auto
- **THEN** Bar's action runs once, and no other option's action runs

### Requirement: SHELL-60.1 Shows an error when a screen cannot read the local data

IF a screen cannot read the local data, THEN the mobile app SHALL not close the app, but make that screen show, below the header, only the two lines of SHELL-4.1 and a button with the role button and the name "Try Again", showing neither data read in part or read before, nor the messages for no data or data not found (such as those of GROUPS-1.2, GROUPS-21.1, LEDGER-39.1, LEDGER-85.1 and CATEGORIES-25.1), nor the + button; the header's title is the title that screen has before it has read its data, such as "Group Details" for a group's screen, and the header has only the back button, or the cancel action of a bottom sheet; the local data is kept as it was before reading. When the Settings root screen cannot read the local data its counts need, SHELL-62.2 applies.

#### Scenario: the Groups root screen

- **WHEN** after the app is launched for the first time, the Groups tab is selected, and the Groups root screen cannot read groups
- **THEN** the title is "Groups", and the screen has only "Unable to Load Local Data", "Your data was not changed." and "Try Again", with no "No groups yet. Tap + to create a group." and no "Add group" either; the tab bar is still there, with Groups selected

#### Scenario: a group not found

- **WHEN** `/groups/00000000-0000-4000-8000-000000000000` is opened, and the group's screen cannot read the group
- **THEN** the title is "Group Details", and the screen has only "Unable to Load Local Data", "Your data was not changed." and "Try Again", with no "Group not found."; the header has only the back button, with no "Group actions"

#### Scenario: an expense's details screen

- **WHEN** `/expenses/00000000-0000-4000-8000-000000000000` is opened, and the details screen cannot read the expense
- **THEN** the title is "Expense", and the screen has only "Unable to Load Local Data", "Your data was not changed." and "Try Again", with no "Expense not found."; the header has no "Edit"

#### Scenario: a bottom sheet

- **WHEN** New Expense, or Brisbane's Members, is opened while the local data cannot be read
- **THEN** the sheet has only "Unable to Load Local Data", "Your data was not changed." and "Try Again"; New Expense's header has only "Cancel", with no "Add", and Members' has only "Close"

#### Scenario: cannot read on coming back to the screen

- **WHEN** after the Groups root screen lists Brisbane, the Expenses tab is switched to, and when Groups is switched back to, groups cannot be read
- **THEN** the screen has only "Unable to Load Local Data", "Your data was not changed." and "Try Again", without Brisbane's card

#### Scenario: the local data does not change

- **WHEN** a screen shows these three things because it cannot read the local data
- **THEN** the local data is exactly as it was before reading

### Requirement: SHELL-61.1 Tapping Try Again reads again

WHEN the user taps "Try Again" on a screen that cannot read the local data, the mobile app SHALL read that screen's local data again, show the screen as usual once it has read it, and still show the error of SHELL-60.1 when it cannot read it; without a tap on "Try Again", the screen does not read again when it comes back to the foreground either.

#### Scenario: readable again

- **WHEN** with Brisbane, after the Groups root screen cannot read groups, the local data becomes readable again, and "Try Again" is tapped
- **THEN** the error disappears, and Brisbane's card and "Add group" show

#### Scenario: still unreadable

- **WHEN** "Try Again" is tapped while the local data still cannot be read
- **THEN** the screen still has only "Unable to Load Local Data", "Your data was not changed." and "Try Again"

#### Scenario: leaving and coming back

- **WHEN** with Brisbane, after the Groups root screen cannot read groups, the local data becomes readable again, the Expenses tab is switched to, and Groups is switched back to
- **THEN** the error still shows; only after "Try Again" is tapped does Brisbane's card show

#### Scenario: a sheet

- **WHEN** after New Expense cannot read the local data, the local data becomes readable again, and "Try Again" is tapped
- **THEN** New Expense shows, in order, the title field "Expense title", the form's currency code with the amount field to its right, the category button, the date field "Date" and the note field "Expense note" (LEDGER-13.4), and the header has "Cancel" and "Add"

### Requirement: SHELL-62.2 The Settings root screen shows no count when it cannot read

IF the Settings root screen cannot read the local data the count of the "Archived Groups" or "Trash" row needs, THEN the mobile app SHALL show the Settings root screen as usual, with only that row showing no count and having the accessibility label "Archived groups" or "Trash" (GROUPS-51.1, LEDGER-76.2), and not show the error of SHELL-60.1; the name field, the appearance option and the three entry rows all work as usual. The Settings root screen reads again when it comes back to the foreground, and shows the counts once it has read.

#### Scenario: nothing can be read

- **WHEN** after the app is launched for the first time, the Settings tab is selected, and the Settings root screen cannot read the local data
- **THEN** neither "Archived Groups" nor "Trash" has a count on its right, and their accessibility labels are "Archived groups" and "Trash"; the "Profile", "Appearance" and "App" sections show as usual, with no "Unable to Load Local Data"

#### Scenario: only expenses cannot be read

- **WHEN** after the app is launched for the first time, the Settings tab is selected, and the Settings root screen can read groups but not expenses
- **THEN** "Archived Groups" has "0" on its right, and "Trash" has no count on its right

#### Scenario: still usable

- **WHEN** while the local data cannot be read, the name "Taylor" is typed and the field loses focus, and then "Archived Groups" is tapped
- **THEN** the name is saved as "Taylor"; the Settings tab pushes Archived Groups (SHELL-23.2), which cannot read groups and shows only "Unable to Load Local Data", "Your data was not changed." and "Try Again" (SHELL-60.1)

#### Scenario: back to the Settings root screen

- **WHEN** after the app was launched for the first time and the Settings root screen could not read the local data, the local data becomes readable again, the Expenses tab is switched to, and Settings is switched back to
- **THEN** "Archived Groups" and "Trash" each have "0" on their right

### Requirement: SHELL-63.1 A screen can be left as usual when the local data cannot be read

WHILE a screen shows that the local data cannot be read, the mobile app SHALL let the user leave it as usual: the tab bar switches tabs as usual; a pushed screen's back button returns to the previous screen as usual; a bottom sheet closes as usual with "Cancel" or "Close" in the header, or by swiping down, without asking whether to discard changes; Android's back button returns to the previous screen or closes the sheet as usual, and on a tab's root screen does as SHELL-15.1 says.

#### Scenario: switching tabs

- **WHEN** the Expenses tab is tapped while the Groups root screen cannot read groups
- **THEN** Expenses is selected

#### Scenario: going back

- **WHEN** while a group's screen cannot read the group, the back button is tapped, or the back button is pressed on Android
- **THEN** the app returns to the Groups root screen

#### Scenario: closing a sheet

- **WHEN** while New Expense cannot read the local data, "Cancel" is tapped, the sheet is swiped down, or the back button is pressed on Android
- **THEN** New Expense closes, without "Discard Changes?" showing

#### Scenario: closing Members

- **WHEN** "Close" is tapped or the sheet is swiped down while Members cannot read the group
- **THEN** Members closes

#### Scenario: a tab's root screen on Android

- **WHEN** on Android, after switching from Expenses to the Groups tab, the back button is pressed while the Groups root screen cannot read groups
- **THEN** the app switches to Expenses

### Requirement: SHELL-64.1 Before rereading finishes, a screen shows what it showed, and handles a tapped action as the reread screen does

WHILE a screen has not finished rereading, the mobile app SHALL keep showing the content and actions it last read, not replacing them with a loading indicator, nor clearing them first; an action the user taps at this time that would change the local data, or open a form or alert that can change the local data, SHALL be treated as tapped on the reread screen: when the reread screen does not have that action, or it cannot be tapped there, no form or alert opens, and the local data does not change; when it does, the action is done as the reread screen does it. When the local data cannot be read on rereading, the screen shows the error as SHELL-60.1 says, and the tapped action is not done either.

#### Scenario: Group Categories' group archived

- **WHEN** while Brisbane's Group Categories is open on the Settings tab, Brisbane is archived on the Groups tab, the Settings tab is switched back to, and before rereading finishes, Shopping is tapped, "Add category" is tapped, or the screen reader's "Remove" action is done on Shopping
- **THEN** after rereading finishes, no category form has opened, no alert has shown, and Brisbane's categories are all unchanged; the screen is read-only: it shows "Archived group. Categories are read-only.", the navigation bar has no "Add category", the screen has no "About categories", and no row has a "Remove" action (CATEGORIES-43.2)

#### Scenario: a category renamed elsewhere

- **WHEN** while Manage Categories is open on the Settings tab, Shopping is renamed "Groceries" through the URL `/manage-categories`, the Settings tab is switched back to, and Shopping is tapped before rereading finishes
- **THEN** after rereading finishes, "Edit Category" opens, with the name "Groceries"

#### Scenario: a group's screen

- **WHEN** after archived Brisbane is opened from Archived Groups and "Restore Group" is tapped, Brisbane is archived again on the Groups tab, the Settings tab is switched back to, and before rereading finishes, "Rename Group" is chosen in Group actions, or "Add expense" is tapped
- **THEN** after rereading finishes, neither Rename Group nor New Expense has opened; the screen shows "Archived group. Expenses and allocations are read-only." and "Restore Group", as GROUPS-55.3 says

#### Scenario: an expense's details screen

- **WHEN** while the details screen of Brisbane's Dinner is open on the Expenses tab, Brisbane is archived on the Groups tab, the Expenses tab is switched back to, and "Edit" is tapped before rereading finishes
- **THEN** after rereading finishes, Edit Expense has not opened, and "Edit" is disabled as LEDGER-67.2 says

#### Scenario: an expense moved to the trash in another tab

- **WHEN** while the details screen of Brisbane's Dinner is open on the Groups tab, Dinner is moved to the trash on the Expenses tab, the Groups tab is switched back to, and "Edit" is tapped before rereading finishes
- **THEN** after rereading finishes, Edit Expense has not opened, and the details screen shows only "Expense not found." (LEDGER-71.4)

#### Scenario: the expense form

- **WHEN** on New Expense, an amount and a title are entered and Gym is chosen, Gym is deleted on Manage Categories opened through the URL `/manage-categories`, which is then closed, and "Add" is tapped before rereading finishes
- **THEN** an expense is saved, with the personal space's Uncategorized as its category (LEDGER-63.1)

#### Scenario: cannot read on rereading

- **WHEN** while Brisbane's Group Categories is open on the Settings tab, the Groups tab is switched to, the Settings tab is switched back to, Shopping is tapped before rereading finishes, and the local data cannot be read on rereading
- **THEN** no category form opens, and the screen shows only "Unable to Load Local Data", "Your data was not changed." and "Try Again" (SHELL-60.1)

### Requirement: SHELL-65.2 iOS category forms use the same native header

WHERE iOS, the mobile app SHALL make the sheets of New Category and Edit Category use the native header, with the title shown only once, and the actions as SHELL-47.2 says: the cancel action Cancel, and the confirm action Add or Save, respectively; while the content scrolls, the title and the actions stay in the header.

#### Scenario: adding and editing categories

- **WHEN** New Category or Edit Category is opened from Manage Categories, Group Categories, or the expense form's "+ Add New Category"
- **THEN** the native header has Cancel on the left, and Add or Save on the right; the confirm button is disabled while the name is blank, and the two sides are both disabled while saving

### Requirement: SHELL-66.3 (manual) A sheet's initial height is decided by its content

WHERE iPhone in portrait, WHEN a bottom sheet opens, other than the expense form's Store sheet, whose height ledger's LEDGER-420.1 decides, the mobile app SHALL decide the initial height by the content: New Group, Rename Group, Rename Member, New Category and Edit Category fit their content when it fits, and the blank space between the last content and the bottom safe area is no more than one row of content in height; when the content is taller than the available height, the sheet opens directly to the full available height and can scroll, without first being shorter; when the keyboard and large text sizes need more room, it can grow taller or scroll, and the current input field and the action buttons must not be covered. When the expense form fits its content, the bottom of the form must not be cut off: the bottom rows can all be seen and tapped.

#### Scenario: short forms

- **WHEN** at the default text size on iPhone 17, New Group, Brisbane's Rename Group or Casey's Rename Member is opened, and then the keyboard is dismissed
- **THEN** the sheet is no more than half the available screen; there is no extra blank space of more than one row between the form's last row and the bottom safe area; part of the screen underneath can still be seen

#### Scenario: the category form

- **WHEN** at the default text size on iPhone 17, Shopping's Edit Category or New Category is opened, with the keyboard dismissed
- **THEN** the name and the 27-color palette are laid out by their content, and the bottom of the sheet has no large blank area added to fill the screen

#### Scenario: larger text

- **WHEN** the text is set to the system's largest accessibility text size, New Expense is opened, and a group is chosen
- **THEN** the sheet opens to the full available height; it can scroll to Split between, and the header does not scroll away with it

#### Scenario: the bottom of the expense form

- **WHEN** New Expense is opened ten times in a row
- **THEN** each time, "Split with others" and "Expense note" show in full and can be tapped; there is no sign below the form of it being cut off

#### Scenario: the keyboard needs room

- **WHEN** on a smaller iPhone, Rename Member is opened, or a name is typed in New Category, with the largest accessibility text size
- **THEN** the field and Cancel, Save or Add can all be used, and the sheet grows taller when needed; after the keyboard is dismissed, no blank area is left where the keyboard was

#### Scenario: other sheets

- **WHEN** Members, Balances, Manage Categories or the expense form is opened
- **THEN** the height serves the use of the content; the full expense form can use a taller sheet, and a sheet with little content is not made taller only to fill the screen

### Requirement: SHELL-67.5 (manual) iOS sheets look as the system presents them: the header has no background, with Liquid Glass the content fades as it scrolls behind the title, there is no grabber, and a sheet shorter than the full available height is glass

WHERE iOS, the mobile app SHALL make bottom sheets look as the system presents its own sheets: the title and buttons such as ✕ and ✓ are directly on the sheet, the title row has no background of its own and no separator between it and the content, and the screen draws no background of its own on the sheet; scrolled to the top, the content starts below the title row; the sheet has no grabber. On an iOS that supports Liquid Glass, content scrolled up passes behind the title and buttons, handled by the system's scroll edge effect: with Reduce Transparency off, the content fades there, the title and buttons stay clearly readable, and the content is not cut off neatly at the bottom edge of the title row. On an iOS that supports it, with Reduce Transparency off, when the sheet is shorter than the full available height, the whole sheet, from the title row to the bottom, is the system's Liquid Glass, adjusted to the system's appearance, and the sections and form rows in the sheet have the translucent gray background that the system list's rows have in a sheet, with the glass showing through from inside, the text, selection marks, category palette, members and amounts all clearly readable, and the content has no other layer of glass or blur the app adds itself (the fade when content scrolls behind the title is the system's scroll edge effect); when the sheet is at the full available height, whether it opens there (SHELL-66.3, LEDGER-420.1) or the keyboard pushes it there, it is an opaque sheet, as the system itself does, and the sections and rows look as the system list does on it. With Reduce Transparency on, SHELL-36.1 applies: the sheet and the sections in it are opaque; on an iOS that supports Liquid Glass, content scrolled up stops below an opaque band the system draws behind the title, which is the same color as the sheet, and is not a header background the app draws. Earlier iOS uses its native look: content scrolled up stops below the title row and is cut off there, and the title row still has no background or separator. The Undo message and the group-archived message at the bottom of the screen are Liquid Glass capsules. Android follows SHELL-38.1.

#### Scenario: sheets of forms and lists

- **WHEN** on iOS 26 with Reduce Transparency off, in light and in dark, New Expense, New Group, Rename Member, Members and Edit Category are opened in turn, and then Filters is opened from the expense list
- **THEN** each one has its title and ✕ and ✓ directly on the sheet, the title row and the content are one piece, with no header in a different color and no separator, and there is no grabber at the top of the sheet; those shorter than the full available height are glass, with sections and rows on a pale gray translucent background, through which the blurred colors of the screen behind can be seen, and the text is clearly readable

#### Scenario: a sheet at the full available height

- **WHEN** on iOS 26 with Reduce Transparency off, the text is set to the system's largest accessibility text size, New Expense is opened, a group is chosen, and the sheet opens to the full available height (SHELL-66.3)
- **THEN** the sheet is the system's opaque sheet, and the sections and rows look as the system list does on it; the title and ✕ and ✓ are still directly on the sheet, with no header background or separator, and with no grabber

#### Scenario: the keyboard pushes the sheet to the full available height

- **WHEN** on iOS 26 with Reduce Transparency off, in light and in dark, at the default text size on iPhone 17 Pro, New Expense is opened, shorter than the full available height and glass; the title field is tapped, and the software keyboard rises, pushing the sheet to the full available height
- **THEN** the sheet turns into the system's opaque sheet, and the sections and rows look as the system list does on it, instead of pale gray translucent rows on glass; the title and ✕ and ✓ are still directly on the sheet, with no header background or separator

#### Scenario: scrolling content

- **WHEN** on iOS 26 and on iOS 27 with Reduce Transparency off, in light and in dark, Members is opened for a group with so many members that it scrolls, the sheet opens to the full available height (SHELL-66.3), and then the list is scrolled up
- **THEN** before scrolling, the first section is below the title, not covered by it; when scrolled up, rows pass behind the title and ✕, fading and blurring there like the system's own sheets, the title and ✕ are clearly readable, and rows are not cut off neatly on an invisible line below the title

#### Scenario: closing without a grabber

- **WHEN** New Expense, New Group, Rename Member, Members, Edit Category or Filters is pulled down, or the dimmed area outside the sheet is tapped
- **THEN** it closes or asks as that sheet's rules say, the same as with a grabber

#### Scenario: the Undo and archive messages

- **WHEN** on iOS 26 with Reduce Transparency off, an expense is moved to the trash, and a group is archived
- **THEN** the Undo message and the group-archived message are glass capsules

#### Scenario: Reduce Transparency and earlier iOS

- **WHEN** on iOS 26 with Reduce Transparency on, or on an iOS that does not support Liquid Glass, New Expense, New Group, Rename Member, Members, Edit Category and Filters are opened
- **THEN** the sheets and the sections in them are opaque, and the screen behind cannot be seen; the text, selection marks and palette are still clearly distinguishable, and the rules for actions and heights do not change; on iOS 26 with Reduce Transparency on, when the list in "scrolling content" is scrolled up, rows stop at the bottom edge of the opaque band the system draws behind the title, in the same color as the sheet; on earlier iOS, when the list in "scrolling content" is scrolled up, rows stop below the title row and are cut off there, and the title row has no background or separator

#### Scenario: Android

- **WHEN** on Android New Expense, New Group, Rename Member, Members, Edit Category and Filters, and the expense form's lists, are opened
- **THEN** the surfaces are opaque, with no glass the app adds itself; saving, cancelling, choosing people and going back still follow each capability's rules

### Requirement: SHELL-68.1 (manual) Text that does not fit fades out at its end

The mobile app SHALL make text that takes only one line and does not fit fade out at its end, without showing "…"; the fade starts about three characters' width from the edge, text short enough to fit has no fade, and the text's color and background do not change; the screen reader still reads the full text.

#### Scenario: a very long title

- **WHEN** an expense whose title is 200 "a" characters is added, and its card is viewed in light and in dark
- **THEN** the title takes only one line and fades out at its end, with no "…", and in the two appearances the fade blends into the card's background

#### Scenario: fits

- **WHEN** an expense titled "Coffee" is added
- **THEN** the title has no fade

### Requirement: SHELL-69.1 (e2e) Cards and category rows can be swiped all the way left

WHEN the user swipes a card that reveals an action (LEDGER-70.2, GROUPS-47.1) or a category row (CATEGORIES-32.3) all the way left, more than 60% of the width, and then releases it, the mobile app SHALL treat it as tapping the action it reveals; when it is released after a swipe of fewer than 60%, the action is only revealed, not triggered. For a swipe past that point and back before the release, see SHELL-70.1.

#### Scenario: an expense card

- **WHEN** Coffee run's card is swiped all the way left on the expense list, and released
- **THEN** Coffee run moves off the expense list, and "Moved to Trash" and "Undo" show

#### Scenario: swiping a little

- **WHEN** Lunch's card is swiped a little to the left, and released
- **THEN** "Delete" is revealed, and Lunch is still on the expense list

#### Scenario: a group card

- **WHEN** Brisbane's card is swiped all the way left on the Groups root screen, and released
- **THEN** Brisbane moves off the Groups root screen (GROUPS-48.1)

#### Scenario: a category row

- **WHEN** the Other row is swiped all the way left on Manage Categories, and released
- **THEN** "Delete Category?" shows, and the row closes

### Requirement: SHELL-70.1 (manual) The action a left swipe reveals is a red circle

The mobile app SHALL make the action a left swipe reveals a red circle with a white icon in it (an SF Symbol on iOS, Material Symbols on Android); a card's action has a caption below the circle, and a category row's has no caption, only the icon. When swiped all the way left, the circle stretches with the finger into a red capsule; when it passes the point of SHELL-69.1, there is one haptic feedback, and when swiped back, it returns to a circle; when it is swiped back to within that point and released, the action is only revealed, not triggered.

#### Scenario: an expense card

- **WHEN** Coffee run's card is swiped a little to the left
- **THEN** a red circle with a white trash can is revealed, with "Delete" below it

#### Scenario: a category row

- **WHEN** the Other row is swiped a little to the left
- **THEN** a red circle with a white icon is revealed, with no caption

#### Scenario: swiping all the way left

- **WHEN** on a real device, Coffee run's card is swiped all the way left, swiped back after more than 60%, and then swiped past again
- **THEN** the circle stretches into a capsule, with one haptic feedback each time it is swiped more than 60%; when swiped back, it returns to a circle

#### Scenario: swiping back and releasing

- **WHEN** Coffee run's card is swiped left more than 60%, then, without lifting the finger, swiped back to within 60% and released
- **THEN** Coffee run is still on the expense list, and only "Delete" is revealed

### Requirement: SHELL-71.4 The "Data" section of the Settings root screen

The mobile app SHALL show the "Data" section after the "App" section of the Settings root screen: the three rows "Export Data", "Import Data" and "Move to a New Phone", which the screen reader reads as buttons named "Export Data", "Import Data" and "Move to a New Phone"; below the section is the description "Export saves all the data on this phone to a file. The file is not encrypted, so anyone who has it can read it. Import replaces all the data on this phone with the data in a file. Move to a New Phone moves everything, including your place in shared groups, to another phone."; tapping the first two rows pushes no screen, and what they do is in BACKUP-1.2 and BACKUP-10.1; tapping "Move to a New Phone" pushes its screen (sharing's SHARING-340.2).

#### Scenario: opening Settings

- **WHEN** the Settings tab is selected
- **THEN** after "App" and its rows come, from top to bottom, "Data", "Export Data", "Import Data", "Move to a New Phone" and "Export saves all the data on this phone to a file. The file is not encrypted, so anyone who has it can read it. Import replaces all the data on this phone with the data in a file. Move to a New Phone moves everything, including your place in shared groups, to another phone."

#### Scenario: screen reader

- **WHEN** the screen reader reads the "Data" section
- **THEN** "Export Data", "Import Data" and "Move to a New Phone" are each a button

#### Scenario: no screen pushed

- **WHEN** "Export Data" is tapped, or "Import Data" is tapped
- **THEN** the Settings tab's stack still has only the "Settings" root screen, and the current URL is still `/settings`

#### Scenario: tapping Move to a New Phone

- **WHEN** "Move to a New Phone" is tapped
- **THEN** the Settings tab pushes a screen titled "Move to a New Phone"; going back returns to the Settings root screen

### Requirement: SHELL-72.3 The header's filter action

The mobile app SHALL put the filter action the screen gives on the right of the header: on iOS a button in the plain style with the SF Symbol `line.3.horizontal.decrease` as its icon, and on Android a Material Symbols `filter_list` icon button of at least 48×48 dp, each with the name the screen gives as its accessibility label. When the screen says the filter action is on, the icon on iOS is instead the SF Symbol `line.3.horizontal.decrease.circle.fill`, its disc in the accent color and its lines white (SHELL-91.1), and on Android the icon is in the accent color; at other times the icon is in the usual color of header icons. When the screen also gives a menu, the menu is to the right of the filter action.

#### Scenario: iOS

- **WHEN** the app is opened on iOS
- **THEN** on the right of the Expenses tab's header is a plain button with the icon `line.3.horizontal.decrease` and the name "Filters"

#### Scenario: Android

- **WHEN** the app is opened on Android
- **THEN** on the right of the Expenses tab's header is `filter_list` named "Filters", at least 48×48 dp

#### Scenario: with a menu

- **WHEN** Brisbane's screen is opened
- **THEN** on the right of the header are, from left to right, "Filters" and the menu named "Group actions"

#### Scenario: on

- **WHEN** "Paid by Me" (LEDGER-132.2) is turned on in the expense list's Filters, and then turned off
- **THEN** while it is on, the filter action in the Expenses tab's header is named "Filters, on", and its icon is `line.3.horizontal.decrease.circle.fill` with an accent-colored disc and white lines on iOS, and `filter_list` in the accent color on Android; after it is turned off, the name is "Filters", and the icon is the one from before, not in the accent color

### Requirement: SHELL-73.2 Search in the header

The mobile app SHALL put the search the screen gives in the native header, using the system's search field, with the text the screen gives as its placeholder: on iOS it asks the system to place it as a search button in the header, which on iOS 26 or later is on the right of the header and, when tapped, expands the search field in the header, while on earlier iOS the system decides where the search field goes; on Android it is a search icon on the right of the header, which, when tapped, expands the search field in the header. Each time the user changes the search field's text, the mobile app SHALL pass the whole text to the screen. WHEN the user presses the search key on the keyboard, the mobile app SHALL dismiss the keyboard, and the search field stops taking input, while the search text and the results on the screen do not change, and the search does not end; the exception is on Android when the search field's text, trimmed, is empty: as with the search fields of Android's built-in Files and Settings, pressing the search key does nothing, and the keyboard stays. When on iOS the search field's cancel or close is tapped, or on Android the search field is closed, the search ends, and the mobile app SHALL treat the search text as empty. WHERE Android, WHILE the search field is expanded and the keyboard is dismissed, WHEN the user presses the back button once, the mobile app SHALL close the search field, collapsing it back into the search icon, whether or not the field has text, and not open the keyboard again; while the keyboard is open, pressing the back button only dismisses the keyboard, and the search field, the text and the results do not change. This is the same as the search fields of Files and Settings. When the screen gives no search, the header has no search field.

#### Scenario: iOS

- **WHEN** the app is opened on iOS
- **THEN** the Expenses tab's header has the system's search field, with the placeholder "Search", placed as a search button in the header

#### Scenario: Android

- **WHEN** the app is opened on Android
- **THEN** the Expenses tab's header has the system's search field, with the placeholder "Search"

#### Scenario: changing the text

- **WHEN** the search field's text becomes "c", "co" and "cof", in turn
- **THEN** the screen gets "c", "co" and "cof", in turn

#### Scenario: pressing the search key on the keyboard

- **WHEN** on iOS, "taxi" is searched for on Brisbane's screen, and the list is "1 item" and Taxi's card; the search key on the keyboard is pressed, and then a character is typed on the keyboard
- **THEN** the keyboard is dismissed; that character does not go into the search field, and the list is still "1 item" and Taxi's card

#### Scenario: ending

- **WHEN** while the search field's text is "cof", the search field's cancel is tapped on iOS, or the search field is closed on Android
- **THEN** the screen's search text is empty

#### Scenario: Android's back button

- **WHEN** on Android, "taxi" is searched for on Brisbane's screen, and the list is "1 item" and Taxi's card; the back button is pressed once, and then pressed once again
- **THEN** after the first press, the keyboard is dismissed, the search field is still expanded, still holding "taxi", and the list is still "1 item" and Taxi's card; after the second press, the search field collapses back into the search icon, the keyboard does not open again, the screen's search text is empty, and the header has "Filters" again

#### Scenario: pressing the search key with an empty field on Android

- **WHEN** on Android, "Search" is tapped, and the search key on the keyboard is pressed without typing anything
- **THEN** the keyboard stays, and the search field is still expanded

#### Scenario: a screen without search

- **WHEN** the Settings tab, or an expense's details screen, is opened
- **THEN** the header has no search field

### Requirement: SHELL-74.1 iOS cards and sections are opaque, with a corner radius of 26

WHERE iOS, the mobile app SHALL make the cards and sections the app draws itself that are not in a bottom sheet, such as expense cards, group cards, the sections of the Settings root screen, and the sections of Manage Categories opened from Settings, all opaque and without shadows: the background is the single system color secondarySystemGroupedBackground (light `#FFFFFF`, dark `#1C1C1E`), with no gradient, blur or glass, and the page is the system color systemGroupedBackground (light `#F2F2F7`, dark `#000000`), the same as in the iOS Settings app; the outline has 26 pt continuous-curve (continuous) rounded corners, and the background inside the outline, separated from it only by the 1 pt edge (SHELL-75.2), has the same rounded corners of 25 or 26 pt; it is the same whether "Reduce Transparency" is on or not. When a card can be swiped left (SHELL-69.1), the layer that moves with the finger and the layer that clips it, those that have a background or clip, also have 26 pt continuous-curve rounded corners, matching the card's outline.

#### Scenario: the Settings root screen

- **WHEN** on iOS, with "Reduce Transparency" not on, Settings is opened
- **THEN** the content of the "Profile" and "App" sections is on secondarySystemGroupedBackground, the sections are on a systemGroupedBackground page, and the outline has 26 pt continuous-curve rounded corners, with no blur, glass or shadow

#### Scenario: with "Reduce Transparency" on

- **WHEN** on iOS, with "Reduce Transparency" on, Settings is opened
- **THEN** the content of the "Profile" and "App" sections is on secondarySystemGroupedBackground, the sections are on a systemGroupedBackground page, and the outline has 26 pt continuous-curve rounded corners, with no blur, glass or shadow

#### Scenario: expense cards

- **WHEN** the expense list has the cards of "Coffee run" and "Lunch"
- **THEN** the content of the two cards is all on secondarySystemGroupedBackground, the cards are on a systemGroupedBackground page, and the outline has 26 pt continuous-curve rounded corners, with no blur, glass or shadow; the layers outside a card that move with the finger and clip it, those that have a background or clip, also have 26 pt rounded corners

#### Scenario: group cards

- **WHEN** the Groups root screen has the cards of Brisbane and Tokyo
- **THEN** the content of the two cards is all on secondarySystemGroupedBackground, the cards are on a systemGroupedBackground page, and the outline has 26 pt continuous-curve rounded corners, with no blur, glass or shadow; the layers outside a card that move with the finger and clip it, those that have a background or clip, also have 26 pt rounded corners

#### Scenario: Manage Categories

- **WHEN** Manage Categories is opened from Settings, and Health, which has expenses, is archived
- **THEN** the content of the "Categories" and "Archived" sections is on secondarySystemGroupedBackground, the sections are on a systemGroupedBackground page, and the outline has 26 pt continuous-curve rounded corners, with no blur, glass or shadow

### Requirement: SHELL-75.2 (manual) iOS cards and sections have an edge lit from above

WHERE iOS, the mobile app SHALL draw a 1 pt wide edge on the outline of the cards and sections of SHELL-74.1, which looks lit from above: in the light appearance the top edge has no line, being the card's background color (SHELL-74.1), the bottom edge is a line in the system color opaqueSeparator, and the two sides, left and right, starting about a third of the way down, gradually turn into the bottom edge's opaqueSeparator; in the dark appearance the whole outline is opaqueSeparator, with the top edge slightly brighter, in the system color systemGray3, fading down along the two sides, and turning into the whole outline's opaqueSeparator about two thirds of the way down. The edge's colors are all system colors, which with "Increase Contrast" on use the colors the system gives, as the separators of the Settings app do, and when the system's colors do not change, the edge does not change either, not becoming more visible on its own. With "Reduce Transparency" on, the look does not change. When a card is swiped left to reveal an action, the edge moves with the card, and the red action can be seen only in the space cleared on the card's right, not showing through from behind the card or outside its rounded corners.

#### Scenario: light

- **WHEN** on iPhone, Expenses, Groups, Settings and Manage Categories opened from Settings are opened in the light appearance, and compared side by side with the iOS Settings app
- **THEN** the cards and sections are white (`#FFFFFF`), and the page is the Settings app's light gray (`#F2F2F7`); no line can be seen on a card's top edge, the bottom edge is a thin gray line, and the two sides gradually turn gray from about a third of the way down; there are no shadows

#### Scenario: dark

- **WHEN** on iPhone, Expenses, Groups, Settings and Manage Categories opened from Settings are viewed in the dark appearance, and compared side by side with the iOS Settings app
- **THEN** the cards and sections are the Settings app's dark gray (`#1C1C1E`), and the page is black (`#000000`); a thin edge goes all the way around, brighter on the top edge than elsewhere, fading down along the two sides, and the same as the rest of the outline at about two thirds of the way down

#### Scenario: Reduce Transparency

- **WHEN** on iPhone, Expenses, Groups, Settings and Manage Categories opened from Settings are viewed in the light and dark appearances with "Reduce Transparency" on
- **THEN** the cards and sections are still opaque: in the light appearance they are white on a light gray page, no line can be seen on a card's top edge, the bottom edge is a thin gray line, and the two sides gradually turn gray from about a third of the way down; in the dark appearance they are dark gray on a black page, and a thin edge goes all the way around, brighter on the top edge than elsewhere, fading down along the two sides, and the same as the rest of the outline at about two thirds of the way down

#### Scenario: Increase Contrast

- **WHEN** on iPhone, with "Increase Contrast" on, Expenses, Groups, Settings and Manage Categories opened from Settings are viewed in the light and dark appearances
- **THEN** every color of the edge is the value the system gives for that system color: when the system's color changes with "Increase Contrast", the edge changes as the system's does; when the system's color does not change, the edge does not change either; the app does not darken, thicken or brighten the edge on its own to make it more visible; on the top edge in the light appearance, no line can be seen still

#### Scenario: swiping left

- **WHEN** Coffee run's card is swiped a little to the left, and then, without lifting the finger, all the way left past 60%; the same is done to Brisbane's card on the Groups root screen
- **THEN** the red circle and the stretched capsule appear only in the space cleared on the card's right, and no red can be seen outside the card's rounded corners or behind the card; the card's edge moves with the card

### Requirement: SHELL-114.1 The header's scan action

The mobile app SHALL put the scan action the screen gives on the right of the header, left of confirm: on iOS a button in the plain style with the SF Symbol `doc.viewfinder` as its icon, and on Android a Material Symbols `document_scanner` icon button of at least 48×48 dp in the usual color of header icons, each with the name the screen gives as its accessibility label.

#### Scenario: iOS

- **WHEN** New Expense is opened on iOS while it has the scan button (LEDGER-575.1)
- **THEN** on the right of the header are, from left to right, a plain button with the icon `doc.viewfinder` and the name "Scan Receipt", and "Add"

#### Scenario: Android

- **WHEN** New Expense is opened on Android while it has the scan button
- **THEN** on the right of the header are, from left to right, `document_scanner` named "Scan Receipt", at least 48×48 dp, and `check` named "Add"

### Requirement: SHELL-160.2 Section headings

The mobile app SHALL show the words of every section heading whole and in the letters in which the specs write them, "Paid By" and not "PAID BY", and give it the role heading; it grows with the system's text size and takes as many lines as it needs, with nothing cut off. A section heading is the line above a block of rows, cards, fields or text that names the block, such as "Appearance" on the Settings root screen (SHELL-26.2), "Icon" on New Category (CATEGORIES-66.3), "Paid By" on the details screen of a group expense (LEDGER-66.8), and the currency code above a section of Balances (GROUPS-71.4) and of Insights, where the screen reader reads the words of INSIGHTS-66.1 in place of the code, once. These are not section headings: a label inside a card or a block, such as "Total Spent" (INSIGHTS-22.5) and "Current" (LEDGER-152.6); the title of a screen, a sheet or a menu, and what stands in place of the rows when there are none; the name of the breakdown, or "Expenses", under the total of Insights (INSIGHTS-62.1, INSIGHTS-68.1); the line above the groups that a search finds (LEDGER-440.1); and the row "Older" on Deleted Expenses, which is a button (LEDGER-244.4). The dates above the cards are not section headings either: SHELL-163.1 says how they look.

#### Scenario: a group expense

- **WHEN** Brisbane's Dinner, split by item, has the note "Window seat", and its details screen is opened
- **THEN** "Your Position", "Paid By", "Split", "How It Was Split" and "Note" are headings, written so

#### Scenario: two currencies

- **WHEN** Brisbane has expenses in JPY and in USD, and its Balances and then its Insights are opened
- **THEN** on Balances the headings are "JPY" and "USD"; on Insights "JPY" and "USD" are drawn above the sections, and the screen reader reads them as the headings "JPY categories" and "USD categories", each once

#### Scenario: the largest text

- **WHEN** the text is set to the system's largest accessibility text size, and New Group is opened
- **THEN** "Group Details" is larger, and whole, on more than one line when one line does not hold it

### Requirement: SHELL-161.1 The look of section headings on iOS

WHERE iOS, the mobile app SHALL draw section headings (SHELL-160.2) semibold, at 17 pt at the system's default text size, in the secondary text color. Its counterpart on Android: SHELL-162.1.

#### Scenario: the Settings root screen

- **WHEN** Settings is opened on an iPhone at the default text size
- **THEN** "Profile", "Appearance", "App", "Period Menu" and "Data" are semibold, 17 pt, and in the secondary text color

### Requirement: SHELL-162.1 The look of section headings on Android

WHERE Android, the mobile app SHALL draw section headings (SHELL-160.2) in the medium weight (500), at 14 sp, in the accent color. Its counterpart on iOS: SHELL-161.1.

#### Scenario: the Settings root screen

- **WHEN** Settings is opened on an Android phone, in light and in dark
- **THEN** "Profile", "Appearance", "App", "Period Menu" and "Data" are of the medium weight, 14 sp, and in the accent color that the appearance has

### Requirement: SHELL-163.1 The dates above the cards are small and in the secondary text color

The mobile app SHALL draw the dates above the cards, which LEDGER-102.2 and the requirements that cite it show, small, at 13 pt on iOS and 13 sp on Android at the system's default text size, in the regular weight and in the secondary text color. They do not take the look of section headings (SHELL-161.1, SHELL-162.1), so that they stay quieter than the amounts on the cards, and so that on Android the accent color of the sort button beside them stands out, which says that the order is not Newest First (LEDGER-122.6). They are headings (LEDGER-102.2), and whole at every text size as SHELL-160.2 says of section headings.

#### Scenario: the expense list

- **WHEN** there are expenses on `2026-10-30` and `2026-10-29`, and Expenses is opened at the default text size, on an iPhone and on an Android phone
- **THEN** on both, "Oct 30, 2026" and "Oct 29, 2026" are headings, 13 pt or 13 sp, of the regular weight, and in the secondary text color

### Requirement: SHELL-76.1 Typed and pasted text has its control characters removed

WHEN the user types or pastes text in a text field that is saved as a name, title or note, the mobile app SHALL at once remove the characters that sync's SYNC-468.1 does not accept from the field's text, leaving the other characters and their order unchanged; the expense form's note keeps newlines (U+000A) and tabs (U+0009), and other fields remove these two as well. What the field shows, what the form uses to decide and what is saved later are all the text after the removal: after the removal, each field's own rules apply, such as Add not being tappable when the title is blank (ledger's LEDGER-20.2). These fields are: the expense form's title "Expense title", its note "Expense note" and the name of each item, under By item (ledger's LEDGER-300.3) and on a personal expense's form (LEDGER-630.2), and Store's "Search stores" (LEDGER-254.2); "Group name" of New Group and Rename Group, the name field of Members, and "Member name" of Rename Member (groups); "Category name" of the category form (categories); and "Your name" in Settings (SHELL-17.1) and "Your name" of the join form (sharing). The names and addresses of the map search results Store lists and that are chosen in it have these characters removed as ledger's LEDGER-255.2 says. Search fields, amount and percentage fields, the filter names Filters saves (LEDGER-426.1 to LEDGER-429.1), and the text of "Code from New Phone" are not under this requirement: they never become text in the events of a shared ledger. This way the events this app writes have no text that SYNC-468.1 does not accept, and the user does not save text that another phone would save wrongly (ADR-0066).

#### Scenario: an expense's title

- **WHEN** `Din`, then NUL (U+0000), then `ner` are pasted into "Expense title" on New Expense, followed by a newline, a tab, a carriage return (U+000D), DEL (U+007F) and U+0085
- **THEN** the field is "Dinner"; after an amount is entered and Add is tapped, the saved expense's title is "Dinner"

#### Scenario: a title with only control characters

- **WHEN** on New Expense, an amount is entered, and one NUL and one tab are pasted into "Expense title"
- **THEN** the field is empty, and Add is disabled

#### Scenario: a note keeps newlines and tabs

- **WHEN** `Window seat`, a carriage return, a newline, `Row 12`, a tab, `A`, NUL and U+001B are pasted into "Expense note"
- **THEN** the field is `Window seat`, then a newline, then `Row 12`, then a tab, then `A`; the saved expense's note is the same

#### Scenario: an unpaired surrogate and other characters

- **WHEN** "晚餐 🍜", then an unpaired U+D83D, then "👨‍👩‍👧", a line separator (U+2028) and `x` are pasted into "Expense title"
- **THEN** the field is "晚餐 🍜👨‍👩‍👧", then U+2028, then `x`: only that unpaired surrogate is missing; when an unpaired U+DC00 followed by `Dinner` is pasted, the field is "Dinner"

#### Scenario: an item's name

- **WHEN** the split is By item, or "Split with others" is off and a receipt with items was scanned (ledger's LEDGER-630.2), and `Wi`, then a newline, then `ne`, then NUL are pasted into "Item 1 name"
- **THEN** the field is "Wine"; the saved expense's item name is "Wine"

#### Scenario: a typed store name

- **WHEN** on iOS, `Night`, then a tab, then ` market`, then NUL are pasted into Store's "Search stores", and Done is tapped
- **THEN** the field is "Night market", and the last row is "Use “Night market”"; the store on the form is "Night market"

#### Scenario: text that comes with Return

- **WHEN** on iOS, Return is pressed in Store's "Search stores", and the text that comes with Return is `Night`, then a tab, then ` market`, then NUL; or Return is pressed in the name field of Members, and the text that comes with Return is `Ca`, then a newline, then `sey`
- **THEN** the store on the form is "Night market"; the saved member is named "Casey": wherever the text a field hands over comes from, these characters are removed first

#### Scenario: group and member names

- **WHEN** `Bris`, then NUL, then `bane` are pasted into "Group name" of New Group, and Create is tapped; `Ca`, then a newline, then `sey` are pasted into the name field of its Members, and Return is pressed; on Rename Member, Casey's "Member name" is changed to the pasted `Casey`, then a tab, then ` K.`, and Save is tapped; on Rename Group, "Group name" is changed to the pasted `Brissie` followed by DEL, and Save is tapped
- **THEN** the fields are "Brisbane", "Casey", "Casey K." and "Brissie", in turn; the saved group is named "Brissie", and its members are you and "Casey K."

#### Scenario: a name with only a control character added

- **WHEN** one NUL is pasted after "Brisbane" in "Group name" on Rename Group
- **THEN** the field is still "Brisbane", and Save is disabled (groups' GROUPS-37.1)

#### Scenario: a category's name

- **WHEN** `Fu`, then NUL, then `el`, then a newline are pasted into "Category name" of the category form, a color is chosen, and Add is tapped
- **THEN** the field is "Fuel"; the saved category is named "Fuel"

#### Scenario: your name

- **WHEN** `Tay`, then NUL, then `lor`, then a newline are pasted into "Your name" in Settings, and Return is pressed
- **THEN** the field is "Taylor", and the stored name is "Taylor"

#### Scenario: the name on the join form

- **WHEN** Brisbane's invite link is opened, `Da`, then NUL, then `na`, then a tab are pasted into "Your name" on the join form, "New Member" is chosen, and "Send Request" is tapped
- **THEN** the field is "Dana"; `name` in the request's plaintext is "Dana" (sharing's SHARING-135.2)

#### Scenario: typing one at a time

- **WHEN** `D`, NUL and `i` are typed into "Expense title" in turn, and with each character typed, the field gets all the text up to then
- **THEN** the field is "D", "D" and "Di", in turn

### Requirement: SHELL-115.1 (e2e) What is typed in a field is what it shows and what is saved

WHEN the user types in a text field on iOS, the mobile app SHALL keep every character in the order it was typed, from the first one into an empty field on. What the field shows, what the form uses to decide and what is saved are all that same text. Each field's own rules still apply, such as what SHELL-76.1 removes, the 50 characters of categories' CATEGORIES-10.1, what is typed while a name is being saved (groups' GROUPS-44.3), and the spaces trimmed when a text is saved (ledger's LEDGER-21.2). The text fields that iOS itself draws are not under this requirement: Min and Max of the Amount capsule (ledger's LEDGER-135.1), the search field in the header (SHELL-73.2), and the name asked for when a filter is saved (ledger's LEDGER-429.1).

#### Scenario: a new expense

- **WHEN** on New Expense, `12.34` is typed into the empty amount, `Lunch` into the empty "Expense title" and `Table 5` into the empty "Expense note", and Add is tapped
- **THEN** before Add is tapped, the fields show "12.34", "Lunch" and "Table 5"; afterwards the list has Lunch with $12.34, and that expense, once opened, shows the note "Table 5"

### Requirement: SHELL-116.1 (manual) Nothing typed is lost while the keyboard is slow

WHILE the phone's keyboard is slow to answer, as when it has just started, the mobile app SHALL keep what the user types in a text field on iOS as SHELL-115.1 says. Deleting counts as typing, and so does text that an input method composes before the user chooses its characters.

#### Scenario: an amount

- **WHEN** `12.34` is typed into the empty amount of New Expense, and the keyboard stands still from the first character until all of it is typed
- **THEN** the amount is "12.34", and after Add is tapped the saved expense's amount is $12.34

#### Scenario: a digit taken back

- **WHEN** `34` is typed into the empty amount of New Expense and the last digit is deleted, and the keyboard stands still from the first digit until then
- **THEN** the amount is "3", and after Add is tapped the saved expense's amount is $3.00

#### Scenario: a Chinese title

- **WHEN** `ㄨㄢˇㄘㄢ` is typed into the empty "Expense title" with the Zhuyin keyboard, which stands still from the first symbol until all of it is typed, and 晚餐 is chosen
- **THEN** the title is "晚餐", with nothing before or after it, and the saved expense's title is "晚餐"

### Requirement: SHELL-77.2 Choosing the interface language

WHEN launched, the mobile app SHALL use the language selected for it, in the app (SHELL-93.2) or in the phone's settings (SHELL-78.3), from the first screen, including while opening the local data. Without a selection it uses the first supported entry in the phone's language preferences, in their order, or English if none qualifies. Any English variety qualifies as English. Chinese qualifies as Traditional Chinese (Taiwan wording) with an explicit Hant script, or, if no script is in the tag, with a reported traditional script for that language. Only when neither gives a script does the language's own region TW, HK or MO qualify it. Hans never qualifies. The phone's formatting region plays no part in this match.

#### Scenario: a second preference

- **WHEN** the preferences are French, Traditional Chinese, English and there is no selection for this app
- **THEN** the Expenses tab says "支出"

#### Scenario: a script supplied separately

- **WHEN** the only preference is `zh-HK` with a reported Hans script
- **THEN** the selected tab reads "Expenses"

#### Scenario: a traditional script outside Taiwan, Hong Kong and Macao

- **WHEN** the only preference is `zh-CN` with a reported Hant script
- **THEN** the selected tab reads "支出"

#### Scenario: a script outweighs a region

- **WHEN** the only preference is `zh-Hans-TW` on a phone set to Taiwan
- **THEN** the tab says "Expenses"

#### Scenario: no script

- **WHEN** the phone supplies `zh-HK` without a script and its formatting region is Australia
- **THEN** the tab says "支出"

### Requirement: SHELL-78.3 (manual) The phone's language settings

The mobile app SHALL offer English and Traditional Chinese as its only languages in iOS's per-app language settings where available and in Android's app languages from Android 13 on. What is selected there and what is selected in the app's Language row (SHELL-92.2) are one selection: each place shows the last one made in either, and choosing "System" in the app removes it from the phone's settings too. Earlier Android versions have no app languages in the phone's settings; there the selection is made only in the app and otherwise works the same. A phone upgraded from Android 12 to 13 starts with nothing selected for the app.

#### Scenario: iOS selection and reset

- **WHEN** an iPhone has English then Traditional Chinese in its preferred languages, the app opens on "Expenses" and the user chooses Traditional Chinese for the app in iOS Settings and reopens it
- **THEN** the language choices include only English and Traditional Chinese, the tabs include "支出" and "群組", the phone remains in English and the app's Language row shows "繁體中文"

#### Scenario: returning to the iPhone's first preference

- **WHEN** on that English-first iPhone with the app in Traditional Chinese the user returns the app to English in iOS Settings and opens it again
- **THEN** the selected tab reads "Expenses", the action reads "Add expense" and the Language row shows "System"

#### Scenario: selected in the app on an iPhone

- **WHEN** on an iPhone with English then Traditional Chinese in its preferred languages and nothing selected for the app the user chooses "繁體中文" in the app's Language row, looks at the app's language in iOS Settings, returns to the app and chooses "系統" in that row
- **THEN** iOS Settings shows Traditional Chinese as the app's language, and once "系統" is chosen the app reads "Expenses", also after it is closed and launched again

#### Scenario: iOS without the override

- **WHEN** on a fresh iPhone simulator with no restored settings, English first and Traditional Chinese second, the user installs the app for the first time, opens it on "Expenses", moves Traditional Chinese above English in the phone's preferred languages without ever selecting an app language and reopens the app
- **THEN** the selected tab is "支出", the action reads "新增支出" and the Language row shows "系統"

#### Scenario: Android app language

- **WHEN** an Android 13 or later phone uses English, the user opens App languages in Settings, selects Traditional Chinese for this app instead of the system default and reopens it
- **THEN** the only app languages offered are English and Traditional Chinese, the tabs include "群組" and "支出", the phone remains in English and the app's Language row shows "繁體中文"

#### Scenario: clearing the Android selection

- **WHEN** the same Android phone uses English, the user resets this app from Traditional Chinese to the system default and opens it again
- **THEN** the selected tab reads "Expenses", the action reads "Add expense" and the Language row shows "System"

#### Scenario: selected in the app on Android

- **WHEN** on an Android 13 or later phone in English with nothing selected for the app the user chooses "繁體中文" in the app's Language row, looks at the app in App languages in Settings, returns to the app and chooses "系統" in that row
- **THEN** App languages shows Traditional Chinese for the app at first and the system default once "系統" is chosen, and the app then reads "Expenses"

#### Scenario: the second system preference after reset

- **WHEN** an Android 13 phone lists Japanese then Traditional Chinese then English, the user changes this app from English to the system default and reopens it
- **THEN** the selected tab reads "支出" on return and after a fresh launch

#### Scenario: Android 12 follows a supported preference

- **WHEN** Android 12 uses English with nothing selected for the app, and the user changes the phone to Traditional Chinese (Taiwan) and opens the app
- **THEN** the selected tab reads "支出" and the Language row shows "系統"

#### Scenario: selected in the app on Android 12

- **WHEN** Android 12 uses English, the user chooses "繁體中文" in the app's Language row, closes the app and launches it; then chooses "系統" in that row, closes it and launches it again
- **THEN** the first launch reads "支出" from its first screen, and the second reads "Expenses"

#### Scenario: no supported preference

- **WHEN** on iOS with no app override, on Android 13 or later using the system default, or on Android 12 with nothing selected for the app, the user makes Japanese the only phone language and opens the app
- **THEN** the selected tab reads "Expenses" and the action reads "Add expense"

### Requirement: SHELL-79.2 The whole interface in each language

The mobile app SHALL provide every message it displays or speaks in both interface languages, available offline. This includes navigation, fields and hints, menus, action names, errors, confirmations, announcements, accessibility labels and values, text supplied to native views (SHELL-83.4), and every form of a sentence with names, counts, dates or amounts. A message in use has nonblank text in each language, with all its data and the right word order and number form for that language. The English interface quotations in all mobile requirements give the English wording. In Traditional Chinese the entire interface uses the corresponding Traditional Chinese wording, apart from SHELL-80.1, SHELL-81.1, the two language names of SHELL-92.2, which are the same in both languages, and what SHELL-83.4 leaves to the operating system. Both layouts are left to right.

#### Scenario: first announcement

- **WHEN** the app starts in Traditional Chinese with the database still opening
- **THEN** the only visible control is SHELL-1.2's indicator and its accessible label is "正在載入本機資料"

#### Scenario: saving a category in Traditional Chinese

- **WHEN** the user edits Shopping in Traditional Chinese and enters "Books"
- **THEN** the confirm button keeps its checkmark on iOS or check icon on Android (SHELL-47.2, SHELL-48.3) and its accessible name is "儲存"

#### Scenario: a merchant changes the category in Traditional Chinese

- **WHEN** the user types "Uber" on New Expense in Traditional Chinese and the category changes from Food & Dining to Transportation
- **THEN** the announcement under LEDGER-247.1 is "分類已改為交通"

#### Scenario: another suggested category in Traditional Chinese

- **WHEN** the user types "亞馬遜" on New Expense in Traditional Chinese and the category changes from Food & Dining to Shopping
- **THEN** the announcement under LEDGER-247.1 is "分類已改為購物"

#### Scenario: before any ledger is available

- **WHEN** opening the database fails offline with Traditional Chinese selected
- **THEN** the heading is "無法載入本機資料" and the message is "你的資料未變更。"

#### Scenario: three payers and a count

- **WHEN** three people paid for a group expense and its card is shown in the group in Traditional Chinese
- **THEN** the payer line reads "由 3 人付款" and the card's spoken description includes "由 3 人付款"

#### Scenario: a new expense

- **WHEN** the user opens the add action from "支出" with Traditional Chinese selected
- **THEN** the action is named "新增支出", the form is titled "新增支出" and the date field is named "日期"

#### Scenario: who repaid whom

- **WHEN** in Traditional Chinese, Brisbane has three repayments: one you paid Casey, one Casey paid you and one Casey paid Blake
- **THEN** their rows on Brisbane's screen, as shown and as read aloud, say "你已還款給 Casey", "Casey 已還款給你" and "Casey 已還款給 Blake"

### Requirement: SHELL-80.1 One missing translation

IF the selected language has no usable translation for a message, THEN the mobile app SHALL show or speak that message in English with the same arguments. Missing, empty and whitespace-only text count as missing, including the result for just one count. Only this message changes language. Its formatted values keep their display formats.

#### Scenario: a missing plural

- **WHEN** the Traditional Chinese message for three people paying is blank but the action for adding an expense has its translation
- **THEN** the group card displays and speaks "Paid by 3 people" and the add action is still named "新增支出"

### Requirement: SHELL-81.1 Data inside messages

The mobile app SHALL leave data in its original language in either interface, including names, titles, notes, items, named filters, store names and addresses, map results, codes, links and filenames. This applies to the data in an accessibility label or an error too. The surrounding message, including a label denoting the current user, follows SHELL-79.2. Category display names follow CATEGORIES-73.2.

#### Scenario: a name that looks like an action

- **WHEN** a Traditional Chinese expense form contains the title "Save" and a note "Shopping"
- **THEN** the title is "Save" and the note is "Shopping", and the button for saving the edit is "儲存"

### Requirement: SHELL-82.2 Returning to the foreground

WHEN the app returns to the foreground, the mobile app SHALL reread the settings and apply the current selection by SHELL-77.2 and formats by SHELL-84.1 throughout the open interface, retaining the user's input, selection and place. For a dialog already handed to the operating system the settings apply on its next opening (SHELL-83.4).

#### Scenario: a change without a region change

- **WHEN** the running app returns to the foreground with Traditional Chinese selected instead of English, the region still Australia and "Coffee" typed in New Expense
- **THEN** the form is still open, its title is "新增支出", its date label is "日期" and its title field still holds "Coffee"

### Requirement: SHELL-83.4 (manual) Text supplied to the operating system

The mobile app SHALL supply its own native strings, such as dialog actions and native menu items, in the interface language, and the iOS permission explanations for the camera (SHARING-376.2) and for adding photos (SHARING-427.1) in both interface languages. Which of the two an explanation is shown in is left to iOS, which goes by the phone's languages and not by a language chosen for the app, in the app (SHELL-93.2) or in iOS Settings (SHELL-78.3), also after the next launch. After a language is chosen in the app, what iOS itself draws or names inside the app, such as the button that closes the search field, can stay in the earlier language until the app is next launched. On Android 12 and earlier, the spoken names that Android gives the header's back arrow and the search field's buttons stay in the phone's language. The operating system controls its own permission buttons, keyboard, file and share panels and the open system date picker.

#### Scenario: scanning a code for the first time

- **WHEN** an iPhone is in Traditional Chinese, nothing is selected for the app, and the app first asks for camera access to scan the new phone's code
- **THEN** the explanation reads "相機用來掃描收據，移轉資料時也用來掃描新手機上的 QR 碼。"

#### Scenario: a language chosen in the app does not change the explanation

- **WHEN** an iPhone is in English, "繁體中文" is chosen in the app's Language row, and the app is closed and launched again before it first asks for camera access
- **THEN** the app's own screen is in Traditional Chinese, and the explanation reads "The camera scans your receipts, and the QR code on your new phone when you move your data to it."

### Requirement: SHELL-84.1 Language and region for display

The mobile app SHALL use the interface language with the phone's region for date, time, currency, number and percentage formats and display collation, independently for each use. The region is the region set on the phone, independent of any region in the app language. With no region or no matching format it uses the interface language alone, preserving the traditional script. For Traditional Chinese without a base format it uses the Traditional Chinese Taiwan format, supplied offline if necessary. A platform fallback into a different language or script does not count as a match. The platform's default calendar applies to formatted dates, subject to the native control's calendar choice. Stored calendar days, accounting periods, amount entry and the currency of an expense do not change with the language.

#### Scenario: no regional Traditional Chinese date format

- **WHEN** the interface is Traditional Chinese, the phone's region is Australia, the platform has only the base Traditional Chinese date format and the day is `2026-10-30`
- **THEN** the day is displayed as "2026年10月30日"

#### Scenario: no regional English format

- **WHEN** the interface is English, the phone's region is Vietnam, the platform offers Vietnamese but no English format for Vietnam and the date is `2026-11-07`
- **THEN** the date reads "Nov 7, 2026"

#### Scenario: different support for numbers and dates

- **WHEN** Traditional Chinese is selected in Hong Kong, a card is dated `2026-10-30` for 8.75 TWD, the Hong Kong number format uses "NT$" and the only date formats available from the platform use Arabic
- **THEN** the card shows "NT$8.75" and its date reads "2026年10月30日"

#### Scenario: a platform with no Traditional Chinese formats

- **WHEN** the phone is in Australia, the interface is Traditional Chinese, the platform substitutes Arabic dates and numbers and Simplified Chinese sorting, and the ledgers 一, 乙 and 丁 each have an expense of 8.75 USD on `2026-10-30`
- **THEN** the amounts are "US$8.75", the day is "2026年10月30日" and the Ledger choices list 一, 乙, 丁 in that order

#### Scenario: a short time with no Traditional Chinese formatter

- **WHEN** a file exported at `2026-11-18T06:32:00Z` is picked for import in `America/Los_Angeles`, the interface is Traditional Chinese, the region is Australia and the platform has no Traditional Chinese date or time format
- **THEN** the export time in the confirmation (BACKUP-11.4) is "2026年11月17日 晚上10:32"

#### Scenario: each part of the day with no Traditional Chinese time format

- **WHEN** a file exported at `2026-11-18T06:32:00Z` is picked for import, the interface is Traditional Chinese, the region is Australia, the platform has no Traditional Chinese date or time format, and the phone's time zone is 6, 2 or 1 hours behind UTC, or 1, 2, 5, 6, 7, 12 or 13 hours ahead of it
- **THEN** the export time in the confirmation is "2026年11月18日" followed by "凌晨12:32", "凌晨4:32", "清晨5:32", "清晨7:32", "上午8:32", "上午11:32", "中午12:32", "下午1:32", "下午6:32" or "晚上7:32" respectively

#### Scenario: a share too small for a tenth of a percent

- **WHEN** the phone is in Australia, the interface is Traditional Chinese, the platform has no Traditional Chinese number format, and this month's only expenses are 0.01 USD of Shopping and 1,234.56 USD of Food & Dining
- **THEN** Insights shows "US$0.01 · 0.0%" and "US$1,234.56 · 100.0%"

#### Scenario: names in several scripts with no Traditional Chinese collation

- **WHEN** the phone is in Hong Kong, the interface is Traditional Chinese, the platform substitutes Simplified Chinese sorting, and the ledgers "Straße", "Café", "Lǜdǎo", "Phở", "#1 Fund", "Cafe", "❤️ Gifts", "Çay", "$ Savings", 丁 and 一 each have an expense
- **THEN** the Ledger choices list "#1 Fund", "❤️ Gifts", "$ Savings", 一, 丁, "Café", "Cafe", "Çay", "Lǜdǎo", "Phở" and "Straße" in that order

### Requirement: SHELL-85.2 (manual) Reading the phone's region separately

WHEN a language is selected for the app, in the app or in the phone's settings (SHELL-78.3), the mobile app SHALL still take its region and the currency for a new expense from the phone's own regional settings (LEDGER-15.2).

#### Scenario: an app language without a country

- **WHEN** an Android 13 phone is set to English (Australia), Traditional Chinese is selected for the app without a country and New Expense opens
- **THEN** the form shows AUD and its amount field is named "金額（AUD）"

#### Scenario: chosen in the app

- **WHEN** an iPhone, an Android 13 phone and an Android 12 phone are each set to English (Australia), "繁體中文" is chosen in the app's Settings and New Expense opens
- **THEN** on each the amount field is named "金額（AUD）"

#### Scenario: a different iPhone region

- **WHEN** an iPhone uses English (United States) as its preferred language, the region is Australia and the app is opened in English on `2026-10-30`
- **THEN** New Expense shows AUD and the date "30 Oct 2026"

### Requirement: SHELL-86.1 A settings change while active

WHEN the phone reports a language or region change while the app is active, the mobile app SHALL update the open interface immediately as on a return to the foreground (SHELL-82.2), without requiring a trip to the background.

#### Scenario: changing language while the database opens

- **WHEN** the loading indicator reads "Restoring local data" and the phone reports a switch to Traditional Chinese before opening completes
- **THEN** the same loading state has the accessible label "正在載入本機資料"

#### Scenario: a draft on an active screen

- **WHEN** the user is editing an expense in English with "Save" in the title, an unsaved "Coffee" in the note and `2024-12-25` chosen, and the phone reports a switch to Traditional Chinese
- **THEN** the edit stays open with "Save", "Coffee" and December 25 still selected, the date label reads "日期" and the save action reads "儲存"

### Requirement: SHELL-87.1 Content that arrives after a settings change

WHEN content finishes loading, the mobile app SHALL use the settings in effect at completion for its visible and spoken text (SHELL-77.2, SHELL-84.1).

#### Scenario: still opening

- **WHEN** opening local data begins in English, the phone reports Traditional Chinese and the data then finishes opening
- **THEN** the selected tab is "支出" and the add action is "新增支出"

### Requirement: SHELL-88.2 Optional periods

The mobile app SHALL offer a "Period Menu" section in Settings with independent "Fortnight" and "Quarter" switches, both off initially. Each enables just its shortcut (LEDGER-434.1). Only while Fortnight is on, "Payday" below it lets the user choose a local date through today for LEDGER-439.1, initially the first day of the month of first enabling it. In Traditional Chinese these labels are "期間選單", "雙週", "季度" and "發薪日".

#### Scenario: one additional choice

- **WHEN** today is `2026-10-30` and the user enables only Fortnight for the first time
- **THEN** Payday shows "Oct 1, 2026" and the period menus include "This Fortnight" but omit "This Quarter"

### Requirement: SHELL-89.1 Remembering period preferences

The mobile app SHALL remember both switches and the last Payday on this phone across relaunches, including while Fortnight is off. These preferences belong to this phone alone. Export excludes them and Replace leaves them unchanged. Turning off a shortcut removes it from the menus without changing the dates already on screen.

#### Scenario: replacing expenses on another phone

- **WHEN** a phone with Quarter off, Fortnight on and Payday `2026-09-25` replaces its data with an export from a phone with different settings
- **THEN** the imported expenses replace the old ones and the receiving phone still has Quarter off, Fortnight on and Payday `2026-09-25`

#### Scenario: enabling again

- **WHEN** the user sets Payday to `2026-09-25`, enables Quarter, disables Fortnight and relaunches
- **THEN** only Quarter is on and turning Fortnight on shows "Sep 25, 2026"

### Requirement: SHELL-90.1 (manual) Beside the filter action, each header button has its own glass circle

WHERE iOS 26 or later, the mobile app SHALL show, in a header that has the filter action (SHELL-72.3), that action, the search button (SHELL-73.2) and the screen's menu each in a glass circle of its own, with a gap between one circle and the next, never two of them in one capsule.

#### Scenario: Expenses

- **WHEN** the app is opened on an iPhone with iOS 27
- **THEN** "Filters" and the search button are two glass circles beside each other, with the background showing between them

#### Scenario: a group's screen

- **WHEN** Brisbane's screen is opened there
- **THEN** "Filters", "Group actions" and the search button are three glass circles

### Requirement: SHELL-91.1 (manual) The filter action that is on

WHERE iOS, WHILE the filter action is on (SHELL-72.3), the mobile app SHALL show its disc and lines as the system draws the two-color symbol: the disc is the system's accent color for the current appearance and contrast, the lines on it are white, and on iOS 26 or later the disc lies inside the button's glass circle. It is sharp at every size the system gives header icons, and it changes with the appearance and with Increase Contrast while the screen is open.

#### Scenario: light and dark

- **WHEN** Paid by Me is on in the expense list, and the phone's appearance is changed from light to dark
- **THEN** in each appearance it is a blue disc with three white lines in the middle of the glass circle, the blue being the one the system uses in that appearance

#### Scenario: Increase Contrast

- **WHEN** next, Increase Contrast is turned on in the phone's settings, and the user returns to the app
- **THEN** the disc is the system's higher-contrast blue, and the lines are still white

### Requirement: SHELL-92.2 The Language row

The mobile app SHALL make the "Language" row of Settings (SHELL-16.5) show the language selected for the app, "System", "English" or "繁體中文", with the accessibility label "Language, <value>". It is "System" while nothing is selected for the app, and otherwise the language SHELL-77.2 gives for the last selection made, in this row or in the phone's settings (SHELL-78.3). Tapping the row opens a list with "System", "English" and "繁體中文", in this order, only the row's value marked as selected: on iOS a system menu that pops up from the row, and on Android a sheet titled "Language" with "Cancel" in the header, like the expense form's lists. "English" and "繁體中文" are written this way in both interface languages; in Traditional Chinese, "Language" is "語言" and "System" is "系統".

#### Scenario: nothing selected

- **WHEN** the phone's preferred languages are Traditional Chinese then English with nothing selected for the app, and Settings is opened
- **THEN** the row is "語言，系統", and its list is "系統", "English", "繁體中文", with only "系統" marked

#### Scenario: selected in the phone's settings

- **WHEN** while the app is in the background, `zh-Hant-TW` is selected for it in the settings of a phone whose preferred languages are English then Traditional Chinese, and the user returns to Settings in the app; and `en-AU` is selected in the same way on a phone whose preferred languages are Traditional Chinese then English
- **THEN** the row is "語言，繁體中文" on the first phone and "Language, English" on the second

#### Scenario: chosen in the app, then changed in the phone's settings

- **WHEN** on a phone whose preferred languages are Traditional Chinese then English "繁體中文" is chosen in the row; then `en-AU` is selected for the app in the phone's settings, and the user returns to the app; later the selection is removed there, and the user returns again
- **THEN** the first time the interface is in English, the row is "Language, English" and only "English" is marked; the second time the interface is in Traditional Chinese, the row is "語言，系統" and only "系統" is marked; each is still so after a relaunch

#### Scenario: Android

- **WHEN** on an Android phone in English with nothing selected for the app, "Language, System" is tapped, and then "Cancel"
- **THEN** a sheet titled "Language" with "Cancel" in the header lists "System", "English" and "繁體中文"; after Cancel, the row is still "Language, System"

### Requirement: SHELL-93.2 Choosing a language in Settings applies at once

WHEN the user chooses an option in the Language row (SHELL-92.2), the mobile app SHALL select that language for the app, or with "System" remove the selection, and show the whole open interface, apart from what SHELL-83.4 leaves in another language, in the language SHELL-77.2 then gives, at once and as on a return to the foreground (SHELL-82.2): the app stays on Settings, is not relaunched and does not open the phone's settings.

#### Scenario: choosing Traditional Chinese

- **WHEN** a phone in English has nothing selected for the app, Brisbane's screen is open on the Groups tab, and "繁體中文" is chosen in the Language row on the Settings tab
- **THEN** at once the title is "設定", the tabs include "群組" and "支出", and the row is "語言，繁體中文"; the Settings tab is still selected, and on the Groups tab Brisbane's screen is still open

#### Scenario: back to the phone's languages

- **WHEN** the phone's preferred languages are French, Traditional Chinese and English, English is selected for the app, and "System" is chosen
- **THEN** the tabs include "支出", and the row is "語言，系統"

#### Scenario: a phone in a language the app does not have

- **WHEN** Japanese is the phone's only preferred language, Traditional Chinese is selected for the app, and "系統" is chosen in the row
- **THEN** the tabs include "Expenses", and the row is "Language, System"

#### Scenario: choosing the phone's own language

- **WHEN** a phone in English has nothing selected for the app and "English" is chosen; later the phone's preferred language is changed to Traditional Chinese
- **THEN** the interface is in English both times, and the row is "Language, English"

### Requirement: SHELL-94.1 The selected language stays on this phone

The mobile app SHALL keep the language selected in the Language row (SHELL-93.2) on this phone after the app is relaunched, except after an upgrade from Android 12 to 13 (SHELL-78.3), and use it from the first screen even when the local data cannot be opened (SHELL-77.2). The selection belongs to this phone alone: an export file, what Move to a New Phone sends (SHARING-334.1) and a sync event do not contain it, and importing or receiving a move leaves it unchanged.

#### Scenario: the local data cannot be opened

- **WHEN** "繁體中文" is chosen on a phone in English, and at the next launch opening the local data fails
- **THEN** the heading is "無法載入本機資料"

#### Scenario: replacing the data

- **WHEN** a phone in English on which "繁體中文" was chosen imports an export file from another phone, whose app was in English because "English" was chosen there, and "Replace" is tapped
- **THEN** once the import finishes, the interface is still in Traditional Chinese, and the row is "語言，繁體中文"

#### Scenario: moving to a new phone

- **WHEN** "繁體中文" is chosen on Dana's phone, and its data is moved to a new phone in English on which nothing is selected for the app
- **THEN** the new phone's app is in English once the move is done, and its row is "Language, System"

#### Scenario: exporting

- **WHEN** the same data is exported once with "System", once after "繁體中文" is chosen and once after "English" is chosen
- **THEN** apart from the time of the export, the three files are the same

### Requirement: SHELL-110.1 The switch for scanning receipts

WHILE the phone has said that receipts can be scanned on it (LEDGER-560.1), and the currency that New Expense would use now (LEDGER-15.2) has two decimal places, the mobile app SHALL show on the Settings root screen, after the "Period Menu" section and before the "Data" section, a section without a heading with the switch "Scan Receipts" ("掃描收據"), which is the scan setting and off at first, and below it "Adds a scan button to New Expense. Scans can be wrong, so check what was filled in. Receipts are read on this phone and are not uploaded." ("在「新增支出」加上掃描按鈕。掃描可能讀錯，請核對帶入的內容。收據在這部手機上讀取，不會上傳。"). At any other time Settings shows none of it, and the scan setting stays as it is.

#### Scenario: after the first launch

- **WHEN** Settings is opened after the first launch, where the phone region's currency is USD, or `XAU`, or the phone reports none
- **THEN** after "Quarter" come "Scan Receipts", a switch that is off, and "Adds a scan button to New Expense. Scans can be wrong, so check what was filled in. Receipts are read on this phone and are not uploaded.", and then "Data", or SHELL-120.3's section where the phone has it

#### Scenario: a phone where nothing can be scanned

- **WHEN** Settings is opened on a phone with Android 8.1, on one that has not answered yet, or where the phone region's currency is JPY or KWD
- **THEN** after "Quarter" comes "Data", or SHELL-120.3's section where the phone has it

### Requirement: SHELL-111.1 Turning the scan setting on or off

WHEN the user turns "Scan Receipts" on or off, the mobile app SHALL apply it at once and save it with the data, so that relaunches, an export, an import and a move to a new phone keep it.

#### Scenario: a relaunch

- **WHEN** "Scan Receipts" is turned on, and the app is relaunched; and it is turned off, and the app is relaunched
- **THEN** it is on, and New Expense has the scan button (LEDGER-575.1), before the relaunch and after it; and it is off, and there is none

#### Scenario: another phone

- **WHEN** a phone where "Scan Receipts" is on exports its data, and a phone where it is off imports the file; and the other way round
- **THEN** it is on on the second phone; and it is off

#### Scenario: from a phone that cannot scan

- **WHEN** a phone with Android 8.1 imports data in which the scan setting is on, and exports it, and a phone that can scan imports that file
- **THEN** the first shows no "Scan Receipts" and no scan button, and on the second "Scan Receipts" is on

### Requirement: SHELL-112.1 Shows an alert when the scan setting cannot be saved

IF the scan setting cannot be saved, THEN the mobile app SHALL show SHELL-33.1's alert, leave the switch as it was before, and let the user turn it again.

#### Scenario: the write fails

- **WHEN** "Scan Receipts" is off and is turned on while the database cannot be written; and then the database recovers and it is turned on again
- **THEN** "Unable to Save Settings" shows once with "Your settings could not be saved. Please try again.", the switch is off, and New Expense has no scan button; and it is on, with no alert

### Requirement: SHELL-113.1 The document camera is downloaded ahead

WHEN the user turns "Scan Receipts" on, the mobile app SHALL ask for the document camera ahead of any scan (LEDGER-562.1), without waiting for it or saying anything about it. Turning it off asks for nothing.

#### Scenario: a download that takes long or fails

- **WHEN** "Scan Receipts" is turned on, on an Android phone that has not downloaded the document camera, and the system does not answer, or refuses
- **THEN** the system is asked once, and not again after a relaunch, the switch is on at once and after it, and there is no message

#### Scenario: turned off

- **WHEN** "Scan Receipts" is then turned off, on the same phone
- **THEN** the system is not asked again

### Requirement: SHELL-120.3 The row for recording payments

WHERE the phone can record payments, the mobile app SHALL show on the Settings root screen, right before the "Data" section, a section without a heading with the row "Record Payments Automatically" ("自動記帳"), which has "On" ("開啟") or "Off" ("關閉") on its right, as the recording switch is; on an iPhone, while the switch is on, it has "Not Finished" in place of "On" for as long as SHELL-152.1 says; on Android, while the switch is on, it has "Not Allowed" ("未允許") when the access to notifications (ledger's LEDGER-750.1) is not given, and "Not Recording" ("未記錄") when it is given and Android does not connect the listener (ledger's LEDGER-764.1). An iPhone can when it has said that it has the action that records them (ledger's LEDGER-685.1) and the build names a shortcut for each interface language. An Android phone can when it has said that it can give an app the access to notifications, whatever shortcuts the build names. The row is a button with the accessibility label "Record Payments Automatically, <value>" ("自動記帳，<value>"), and tapping it pushes a screen with the row's name as its title on the Settings tab, the recording screen. Everywhere else Settings shows none of it: on an iPhone before iOS 27 or in a build that names no shortcuts, on an Android phone that can give no app the access, as one with little memory and Android 10 or older, and until the phone has said how the switch is, what is done (SHELL-154.1) and, on Android, how the access is.

#### Scenario: an iPhone with iOS 27

- **WHEN** Settings is opened after the first launch on an iPhone with iOS 27, where receipts can be scanned and the phone region's currency is USD, in English and in Traditional Chinese
- **THEN** right before "Data", after the text below "Scan Receipts", comes "Record Payments Automatically" with "Off" on its right; and right before "資料" comes "自動記帳" with "關閉" on its right

#### Scenario: where receipts cannot be scanned

- **WHEN** Settings is opened on that iPhone, and the phone region's currency is JPY
- **THEN** between "Quarter" and "Data" is only the row "Record Payments Automatically", with "Off"

#### Scenario: opening it

- **WHEN** "Record Payments Automatically, Off" is tapped
- **THEN** the Settings tab pushes a screen titled "Record Payments Automatically"; going back returns to the Settings root screen

#### Scenario: an Android phone

- **WHEN** Settings is opened on three Android phones, in a build that names no shortcuts: one on which the switch was never turned on, one with the switch on and the access given, and one with the switch on and without the access, in English and in Traditional Chinese
- **THEN** right before "Data" is "Record Payments Automatically" with "Off", with "On", and with "Not Allowed" ("未允許") on its right

#### Scenario: Android does not connect the listener

- **WHEN** Settings is opened on an Android phone with the switch on and the access given, and Android does not connect the listener, in English and in Traditional Chinese
- **THEN** "Record Payments Automatically" has "Not Recording" ("未記錄") on its right, and not "On"

#### Scenario: a phone or a build without it

- **WHEN** Settings is opened on an iPhone with iOS 26.5, on one with iOS 27 in a build that names no shortcuts, on an Android phone that can give no app the access, or on a phone that has not answered yet
- **THEN** Settings has no "Record Payments Automatically"

#### Scenario: a phone that has not said yet what is done

- **WHEN** Settings is opened on an iPhone with the switch on, on which a payment has come in (ledger's LEDGER-780.1), and the phone has said how the switch is, but not yet what is done; and then it says that too
- **THEN** Settings has no "Record Payments Automatically"; and then it has it with "On", without "Not Finished" having shown

### Requirement: SHELL-121.2 The recording switch

The mobile app SHALL show at the top of the recording screen the switch "Record Payments Automatically" ("自動記帳"), which is the recording switch and off at first, and below it "Adds a payment to your expenses as pending when its notification arrives, such as one from Wallet. The notification itself is not shared with anyone." ("收到付款通知時，例如「錢包」的通知，會先在支出清單列為待確認。通知本身不會分享給任何人。"). On Android the text names Google Wallet: "Adds a payment to your expenses as pending when its notification arrives, such as one from Google Wallet. The notification itself is not shared with anyone." ("收到付款通知時，例如「Google 錢包」的通知，會先在支出清單列為待確認。通知本身不會分享給任何人。").

#### Scenario: after the first launch

- **WHEN** the recording screen is opened after the first launch, in English and in Traditional Chinese
- **THEN** it has the switch "Record Payments Automatically", off, and "Adds a payment to your expenses as pending when its notification arrives, such as one from Wallet. The notification itself is not shared with anyone."; and the switch "自動記帳", off, and "收到付款通知時，例如「錢包」的通知，會先在支出清單列為待確認。通知本身不會分享給任何人。"

#### Scenario: on Android

- **WHEN** the recording screen is opened on an Android phone where the switch was never turned on, in English and in Traditional Chinese
- **THEN** it has the same switch, off, and "Adds a payment to your expenses as pending when its notification arrives, such as one from Google Wallet. The notification itself is not shared with anyone."; and "收到付款通知時，例如「Google 錢包」的通知，會先在支出清單列為待確認。通知本身不會分享給任何人。"

### Requirement: SHELL-122.3 What the recording screen shows below the switch on an iPhone

WHILE the recording screen is open on an iPhone, the mobile app SHALL show below SHELL-121.2's text what fits the recording switch as it is then. Its counterpart on Android: SHELL-130.2.

- Never turned on on this phone: nothing.
- On: in this order, the three steps, and the button for what not everybody needs. SHELL-126.2, SHELL-150.1 and SHELL-153.1 say which of the steps have a checkmark; the first two are buttons with the same text below them whether they are done or not.
  1. "1. Get the Shortcut" ("1. 取得捷徑"), with "In Shortcuts, tap “Set Up Shortcut”, turn on “Automation”, and tap “Add Shortcut”." ("在「捷徑」中點一下「設定捷徑」，打開「自動化操作」，再點一下「加入捷徑」。")
  2. "2. Run It Once" ("2. 執行一次"), with "Wait a few seconds. If iOS asks at the top of the screen, tap “Allow”." ("等幾秒鐘。如果螢幕上方出現詢問，請點一下「允許」。")
  3. "3. Make a Payment" ("3. 付款一次"), which is no button, with what SHELL-150.1 and SHELL-157.1 have below it
  4. "Add Your Bank's App" ("加入銀行 App"), a button without a number, with "Wallet can miss payments, such as ones made without Apple Pay or on a national card network like eftpos. To record those too, turn on payment notifications in your bank's app. Then, in the shortcut, tap “Edit”, tap + next to “Wallet”, and choose your bank's app." ("「錢包」可能漏掉一些付款，例如沒有用 Apple Pay，或走 eftpos 這類國內刷卡網路的付款。如要一併記錄，請先在銀行 App 打開付款通知，再到捷徑點一下「編輯」，點一下「錢包」旁邊的 ＋，選擇銀行 App。")
- Turned off after it was on: "Payments that were recorded before are hidden, not deleted." ("之前記下的付款只是隱藏，沒有刪除。"), and below it, as a text of its own, "If you added the shortcut, it is still in the Shortcuts app but records nothing. To delete it, touch and hold it there, then tap “Delete”." ("如果加入過捷徑，它還在「捷徑」App 中，但不會記錄任何付款。如要刪除，請在那裡長按它，再點一下「刪除」。")

#### Scenario: never turned on

- **WHEN** the recording screen is opened on an iPhone where the switch was never turned on
- **THEN** below "The notification itself is not shared with anyone." is nothing

#### Scenario: turned on

- **WHEN** the switch is turned on there
- **THEN** below it are, in this order, "1. Get the Shortcut", "2. Run It Once", "3. Make a Payment" and "Add Your Bank's App", each with its text below it and all but the third a button, and nothing says how to delete a shortcut

#### Scenario: turned off again

- **WHEN** the switch is then turned off, and the app is relaunched
- **THEN** below "The notification itself is not shared with anyone." are only "Payments that were recorded before are hidden, not deleted." and, below it, "If you added the shortcut, it is still in the Shortcuts app but records nothing. To delete it, touch and hold it there, then tap “Delete”.", before the relaunch and after it

#### Scenario: Traditional Chinese

- **WHEN** the interface is in Traditional Chinese, the switch is on, and no payment has come in
- **THEN** there are "1. 取得捷徑", "2. 執行一次", "3. 付款一次" and "加入銀行 App", each with its text in Traditional Chinese below it, and all but the third are buttons

### Requirement: SHELL-123.2 Turning the recording switch

WHEN the user turns the recording switch, the mobile app SHALL apply it at once and keep it on this phone, in the one place where the recorder looks too (ledger's LEDGER-700.1, LEDGER-755.1), so that a relaunch keeps it. It opens nothing by itself, neither a step nor Shortcuts nor Android's settings. Turning it on when Android's user has to be asked first is the exception: SHELL-131.1 and SHELL-132.1 say what happens then.

#### Scenario: on, and off again

- **WHEN** on an iPhone on which a payment has come in (ledger's LEDGER-780.1), the switch is turned on, the user goes back to Settings, and the app is relaunched; and the same with the switch turned off
- **THEN** the row on Settings has "On" on its right before the relaunch and after it, and the action finds the switch on; and it has "Off", and the action finds it off; Shortcuts was not opened

#### Scenario: on Android

- **WHEN** on an Android phone with the access given, the switch is turned off, and the app is relaunched; and then it is turned on, and the app is relaunched
- **THEN** the row on Settings has "Off" on its right before the relaunch and after it, and the listener finds the switch off; and it has "On", and the listener finds it on; no page of Android's settings was opened, and nothing was asked

### Requirement: SHELL-124.1 Shows an alert when the recording switch cannot be saved

IF the recording switch cannot be saved, THEN the mobile app SHALL show SHELL-33.1's alert, leave the switch and what is below it as they were before, and let the user turn it again.

#### Scenario: turning it on fails

- **WHEN** the switch was never turned on, and is turned on while the phone cannot save it; and then the phone can, and it is turned on again
- **THEN** "Unable to Save Settings" shows once with "Your settings could not be saved. Please try again.", the switch is off, there is no "1. Get the Shortcut", and the row on Settings has "Off"; and then the switch is on, with the steps, and no other alert

#### Scenario: turning it off fails

- **WHEN** the switch is on, and is turned off while the phone cannot save it
- **THEN** the same alert shows, and the switch is on, with the steps

### Requirement: SHELL-125.1 What the steps open

WHEN the user taps a button below the switch on the recording screen (SHELL-122.3), the mobile app SHALL open what it is for in the Shortcuts app, for the shortcut that the build names for the interface language:

- "1. Get the Shortcut": the shortcut's iCloud link, with which the user adds it.
- "2. Run It Once": `shortcuts://x-callback-url/run-shortcut`, which runs the shortcut that has the name in `name`. `x-success`, `x-cancel` and `x-error` each have a link on the app's own scheme, with which Shortcuts opens the app again after the run.
- "Add Your Bank's App": `shortcuts://open-shortcut`, which shows the shortcut that has the name in `name`.

What stands in these links behind an `=` is percent-encoded, a space as `%20`.

#### Scenario: in English

- **WHEN** the build names for English the shortcut "Coffee & Cards" with the link `https://www.icloud.com/shortcuts/0123456789abcdef0123456789abcdef`, and the three buttons are tapped one after the other
- **THEN** that link is opened; then `shortcuts://x-callback-url/run-shortcut?name=Coffee%20%26%20Cards` with the three links back behind it; then `shortcuts://open-shortcut?name=Coffee%20%26%20Cards`

#### Scenario: in Traditional Chinese

- **WHEN** the build names for Traditional Chinese the shortcut "咖啡 1" with the link `https://www.icloud.com/shortcuts/fedcba9876543210fedcba9876543210`, the interface is in that language, and the three buttons are tapped one after the other
- **THEN** that link is opened, "咖啡 1" is run, and "咖啡 1" is shown

### Requirement: SHELL-126.2 A run that ended well

WHEN Shortcuts opens the app with the link of `x-success` after "2. Run It Once" was tapped (SHELL-128.2 says until when), the mobile app SHALL show a checkmark on the first step and on the second, whose accessibility labels are then "1. Get the Shortcut, Done" ("1. 取得捷徑，已完成") and "2. Run It Once, Done" ("2. 執行一次，已完成"): only a shortcut that was added can run. Both checkmarks stay, also when the recording screen is left and after a relaunch (SHELL-154.1), until a later run ends otherwise (SHELL-127.2). A step that is done can be tapped as before (SHELL-125.1). The user is on the recording screen as they left it.

#### Scenario: allowed

- **WHEN** "2. Run It Once" is tapped, the user taps "Allow" in Shortcuts, and Shortcuts opens the app with the link of `x-success` and its `result` behind it
- **THEN** the recording screen shows, once, with "1. Get the Shortcut, Done" and "2. Run It Once, Done" and no alert; both are there too after the user goes back to Settings and opens the screen again, and after a relaunch

#### Scenario: tapped once more

- **WHEN** "1. Get the Shortcut, Done" is then tapped, and after it "2. Run It Once, Done"
- **THEN** the shortcut's iCloud link is opened, and the shortcut is run; both steps still have their checkmarks while no link back has opened the app

#### Scenario: Traditional Chinese

- **WHEN** the interface is in Traditional Chinese, and a run ended well
- **THEN** the first two steps are the buttons "1. 取得捷徑，已完成" and "2. 執行一次，已完成"

### Requirement: SHELL-127.2 A run that did not end well

IF Shortcuts opens the app with the link of `x-error` or of `x-cancel` after "2. Run It Once" was tapped (SHELL-128.2 says until when), THEN the mobile app SHALL show an alert with the title "Unable to Run Shortcut" ("無法執行捷徑") and the message "If iOS asked, run it again and tap “Allow”. If it did not, get the shortcut first." ("如果剛才出現詢問，請再執行一次，點一下「允許」。如果沒有，請先取得捷徑。"), and no checkmark on the first two steps, also when an earlier run or a payment had left one there (SHELL-126.2, SHELL-153.1). The third step and the row on Settings stay as they are (SHELL-150.1, SHELL-152.1). Shortcuts itself says nothing to the user in these cases: there is no shortcut of that name, and iOS asked nothing, or the user tapped "Don't Allow" or stopped it. The app cannot tell them apart, and somebody who has the shortcut and adds it again can have each payment recorded twice.

#### Scenario: not added yet

- **WHEN** "2. Run It Once" is tapped without the shortcut having been added, and Shortcuts opens the app with the link of `x-error` and its `errorMessage` behind it
- **THEN** "Unable to Run Shortcut" shows once with "If iOS asked, run it again and tap “Allow”. If it did not, get the shortcut first.", over the recording screen, on which the first two steps are "1. Get the Shortcut" and "2. Run It Once"

#### Scenario: stopped, and then run again

- **WHEN** "2. Run It Once" is tapped, and Shortcuts opens the app with the link of `x-cancel`; it is tapped again, and Shortcuts opens the app with the link of `x-success`
- **THEN** the alert shows after the first; after the second the first two steps are "1. Get the Shortcut, Done" and "2. Run It Once, Done", and there is no other alert

#### Scenario: a later run that fails

- **WHEN** the first two steps are done, "2. Run It Once, Done" is tapped, and Shortcuts opens the app with the link of `x-error`
- **THEN** "Unable to Run Shortcut" shows, and the steps are "1. Get the Shortcut" and "2. Run It Once", also after a relaunch

### Requirement: SHELL-128.2 A link back that no run waits for

IF a link of SHELL-125.1 back into the app opens it while no run waits, THEN the mobile app SHALL show no alert, leave the checkmarks as they are and open no screen: the user stays on the screen that was open, or, when the link starts the app, is where a launch opens. Any website or app can open such a link. A run waits from the tap on "2. Run It Once" until the first of these links opens the app, the recording switch is turned off, SHELL-129.1's alert shows or the recording screen is left. The screen is left when the user goes back from it; another tab does not count, and neither does going to another app.

#### Scenario: opened by a website

- **WHEN** nothing was run, and a website opens the link of `x-error`, and then that of `x-success`, while the recording screen is open; and while an expense is being typed in New Expense
- **THEN** the recording screen shows once, with "1. Get the Shortcut" and "2. Run It Once" and no alert; and New Expense is still open with what was typed, and there is no alert

#### Scenario: opened by a website where the steps are done

- **WHEN** a run ended well, the app is relaunched, and a website opens the link of `x-error` while the recording screen is open
- **THEN** the first two steps are still "1. Get the Shortcut, Done" and "2. Run It Once, Done", and there is no alert

#### Scenario: a second time

- **WHEN** a run was answered with the link of `x-success`, and the link of `x-error` then opens the app
- **THEN** the first two steps are still "1. Get the Shortcut, Done" and "2. Run It Once, Done", and there is no alert

#### Scenario: the screen was left

- **WHEN** "2. Run It Once" is tapped, the user comes back to the app and goes back to Settings, and the link of `x-error` then opens the app
- **THEN** Settings shows, with no alert, and the recording screen does not open

#### Scenario: turned off meanwhile

- **WHEN** "2. Run It Once" is tapped, the user comes back to the app and turns the switch off, and the link of `x-error` then opens the app
- **THEN** there is no alert

#### Scenario: another tab meanwhile

- **WHEN** "2. Run It Once" is tapped, the user comes back to the app, selects Expenses and then Settings again, and the link of `x-success` then opens the app
- **THEN** the first two steps on the recording screen are "1. Get the Shortcut, Done" and "2. Run It Once, Done"

#### Scenario: the app was ended meanwhile

- **WHEN** "2. Run It Once" is tapped, the app is ended, and the link of `x-success` or of `x-error` starts it
- **THEN** the app opens on Expenses, as at any launch, with no alert, and the recording screen has "1. Get the Shortcut" and "2. Run It Once"

### Requirement: SHELL-129.1 Shows an alert when Shortcuts cannot be opened

IF the phone cannot open what one of the buttons opens (SHELL-125.1), as with a link that starts with `shortcuts://` when the Shortcuts app was deleted, THEN the mobile app SHALL show an alert with the title "Unable to Open Shortcuts" ("無法打開「捷徑」") and the message "The Shortcuts app may not be on this phone. You can get it from the App Store." ("這部手機可能沒有「捷徑」App。你可以從 App Store 下載。").

#### Scenario: the Shortcuts app was deleted

- **WHEN** the Shortcuts app is not on the phone, and the three buttons are tapped one after the other
- **THEN** the first opens the shortcut's iCloud link in the browser, and no alert shows; after the second and after the third "Unable to Open Shortcuts" shows once with "The Shortcuts app may not be on this phone. You can get it from the App Store."

### Requirement: SHELL-130.2 What the recording screen shows below the switch on Android

WHILE the recording screen is open on Android, the mobile app SHALL show below SHELL-121.2's text what fits the recording switch and the access to notifications (ledger's LEDGER-750.1) as they are then, from top to bottom:

- Turned off after it was on: "Payments that were recorded before are hidden, not deleted." ("之前記下的付款只是隱藏，沒有刪除。").
- While the switch is on, or the access is given: the row "Notification Access" ("通知存取權"), with "Allowed" ("已允許") or "Not Allowed" ("未允許") on its right, as the access is. It is a button with the accessibility label "Notification Access, <value>" ("通知存取權，<value>"). With the switch off it is there so that the user can take the access away.
- While the switch is on without the access: below that row, "Nothing is recorded until you allow it." ("允許後才會開始記錄。").
- While the switch is on with the access, and Android does not connect the listener (ledger's LEDGER-764.1): below that row, "Nothing is being recorded, although access is allowed. Restart your phone, then open this app again." ("已經允許，但目前沒有在記錄。請將手機重新開機，再打開這個 App。").
- While a payment can come in: the row that says whether one has (SHELL-151.1).
- While the switch is on, the apps on this phone whose payments are recorded; and whatever the switch is, when none of them is on this phone, that there is none (SHELL-135.2).

There is nothing else below the switch: neither a step nor a word about a shortcut. Its counterpart on an iPhone: SHELL-122.3.

#### Scenario: never turned on

- **WHEN** the recording screen is opened on two Android phones with an app that is on the list, where the switch was never turned on: one on which the access is not given, and one on which it is
- **THEN** below "The notification itself is not shared with anyone." is nothing on the first phone, and only "Notification Access" with "Allowed" on its right on the second

#### Scenario: on

- **WHEN** the switch is on and the access is given, and the screen is opened; and on another phone, the switch is on and the access is not given
- **THEN** right below the text is "Notification Access" with "Allowed" on its right; and with "Not Allowed", and below it "Nothing is recorded until you allow it."

#### Scenario: Android does not connect the listener

- **WHEN** the switch is on, the access is given, and Android does not connect the listener, in English and in Traditional Chinese
- **THEN** right below the text is "Notification Access" with "Allowed" on its right, and below it "Nothing is being recorded, although access is allowed. Restart your phone, then open this app again."; and "通知存取權" with "已允許", and "已經允許，但目前沒有在記錄。請將手機重新開機，再打開這個 App。"

#### Scenario: turned off again

- **WHEN** the switch of the scenario "on" is then turned off on both phones, which have an app that is on the list, and the app is relaunched
- **THEN** below the text is "Payments that were recorded before are hidden, not deleted.", and on the first phone also "Notification Access" with "Allowed" on its right; nothing else, before the relaunch and after it

#### Scenario: Traditional Chinese

- **WHEN** the interface is in Traditional Chinese, and the switch is on without the access
- **THEN** right below the text are "通知存取權" with "未允許" on its right, and "允許後才會開始記錄。"

### Requirement: SHELL-131.1 Asks the user before notifications are read

WHEN the user of an Android phone turns the recording switch on for the first time or without the access to notifications (ledger's LEDGER-750.1), or taps "Notification Access, Not Allowed", the mobile app SHALL first show an alert with the title "Read Payment Notifications?" ("讀取付款通知？"), the message "This app reads the notifications of supported bank and wallet apps only, to add your payments to your expenses, even when this app is closed. The notifications themselves are not shared with anyone. Android's description of this access covers more than this app uses." ("這個 App 只讀取支援的銀行和錢包 App 的通知，把付款加入你的支出，沒有打開這個 App 時也會讀取。通知本身不會分享給任何人。Android 對這項權限的說明，比這個 App 會用到的多。") and the buttons "Cancel" ("取消") and "Agree" ("同意"). Until the user has tapped "Agree", the switch is as it was, nothing is saved and nothing opens. Turning the switch on again with the access given asks nothing.

#### Scenario: turning it on

- **WHEN** the switch was never turned on, the access is not given, and the switch is turned on
- **THEN** "Read Payment Notifications?" shows once with its message, "Cancel" and "Agree"; the switch is off, the listener would find it off, and no page of Android's settings was opened

#### Scenario: from the row

- **WHEN** the switch is on without the access, and "Notification Access, Not Allowed" is tapped
- **THEN** the same alert shows, and no page of Android's settings was opened

#### Scenario: on again

- **WHEN** the switch was on and is off, the access is given, and the switch is turned on
- **THEN** it is on, no alert shows, and no page of Android's settings opens

#### Scenario: on again without the access

- **WHEN** the switch was on and is off, the access is not given, and the switch is turned on
- **THEN** the same alert shows, the switch is still off, and no page of Android's settings was opened

#### Scenario: allowed in Android's settings beforehand

- **WHEN** the user gave the access in Android's settings without having turned the switch on, and turns it on
- **THEN** the alert shows, and the switch is off until "Agree" is tapped

### Requirement: SHELL-132.1 After the user has agreed

WHEN the user taps "Agree" in SHELL-131.1's alert, the mobile app SHALL save the recording switch as on, unless it is on already, and then, when the access is not given, open the page of Android's settings that gives it (SHELL-134.1) right away. IF the switch cannot be saved, THEN SHELL-33.1's alert shows, as SHELL-124.1 says, and no page opens.

#### Scenario: agreeing

- **WHEN** the switch was never turned on, the access is not given, the switch is turned on, and "Agree" is tapped
- **THEN** the switch is on, the page of Android's settings was opened once, and after the app is relaunched, the row on Settings has "Not Allowed" on its right

#### Scenario: the access was there

- **WHEN** the same with the access given
- **THEN** the switch is on, and no page of Android's settings was opened

#### Scenario: it cannot be saved

- **WHEN** the same without the access, while the phone cannot save the switch
- **THEN** "Unable to Save Settings" shows with "Your settings could not be saved. Please try again.", the switch is off, and no page of Android's settings was opened

### Requirement: SHELL-133.1 When the user does not agree

IF SHELL-131.1's alert is closed with "Cancel", with Android's back button or with a tap beside it, THEN the mobile app SHALL leave everything as it was, save nothing and open nothing.

#### Scenario: turned on, and then not

- **WHEN** the switch was never turned on, the phone has an app that is on the list, the switch is turned on, and the alert is closed with "Cancel"; and the same with the back button
- **THEN** the switch is off, nothing is below SHELL-121.2's text, and after the app is relaunched, the row on Settings has "Off"; no page of Android's settings was opened

#### Scenario: from the row, and then not

- **WHEN** the switch is on without the access, "Notification Access, Not Allowed" is tapped, and the alert is closed with "Cancel"; and the same with the back button
- **THEN** the switch is still on, "Notification Access" has "Not Allowed", and no page of Android's settings was opened

### Requirement: SHELL-134.1 (manual) The page on which Android gives the access

WHEN SHELL-132.1 or SHELL-137.1 opens the page of Android's settings, the mobile app SHALL open the page for this app alone, which Android has from version 11 on, and where a phone has none, the list of all apps that can be given the access to notifications.

#### Scenario: Android 11 and later

- **WHEN** "Agree" is tapped on a phone with Android 17 in English, and on one in Traditional Chinese
- **THEN** the page has this app's name and one switch for the access, "Allow notification access" and "授予通知存取權"; after it is turned on and the user goes back, the recording screen has "Notification Access" with "Allowed"

#### Scenario: Android 10

- **WHEN** "Agree" is tapped on a phone with Android 10
- **THEN** the list of the apps that can be given the access opens, with this app in it

### Requirement: SHELL-135.2 The apps on this phone whose payments are recorded

WHILE the recording switch is on, the mobile app SHALL show at the bottom of the recording screen on Android the section "Records Payments From" ("會記錄這些 App 的付款"), with one row for each app on the phone that is on the list (ledger's LEDGER-751.1): its name as the phone shows it, sorted by name in the interface's language, a name that several of them have only once. Below it stands "If your bank's app is not here, its payments are not recorded." ("如果這裡沒有你的銀行 App，它的付款不會記錄。"). When no app on the phone is on the list, only "No supported bank or wallet app is on this phone, so there is nothing to record." ("這部手機上沒有支援的銀行或錢包 App，所以沒有付款可以記錄。") stands there, and it does so while the switch is off too: nobody should give Android's access for nothing. What counts are the apps that are on the phone when the screen opens or the user comes back to the app (SHELL-136.1); until the phone has named them, nothing of this shows.

#### Scenario: three apps

- **WHEN** the switch is on, and of the apps on the list the phone has "Wallet", "Example Bank" and two that are both called "Example Pay"
- **THEN** below "Records Payments From" are "Example Bank", "Example Pay" and "Wallet", in this order, and then "If your bank's app is not here, its payments are not recorded."

#### Scenario: none

- **WHEN** no app on the phone is on the list, and the switch is on, was never turned on, or is off after it was on
- **THEN** each time "No supported bank or wallet app is on this phone, so there is nothing to record." is at the bottom, without "Records Payments From"

#### Scenario: a phone that has not answered yet

- **WHEN** the recording screen is opened, and the phone has not yet said which apps on the list it has
- **THEN** neither "No supported bank or wallet app is on this phone, so there is nothing to record." nor "Records Payments From" is there

#### Scenario: Traditional Chinese

- **WHEN** the interface is in Traditional Chinese, the switch is on, and the phone has "範例銀行"; and on another phone, none
- **THEN** below "會記錄這些 App 的付款" are "範例銀行" and "如果這裡沒有你的銀行 App，它的付款不會記錄。"; and only "這部手機上沒有支援的銀行或錢包 App，所以沒有付款可以記錄。"

### Requirement: SHELL-136.1 Looks at the access again when the user comes back

WHEN the app is opened, comes to the foreground, shows the recording screen or has turned the recording switch on, the mobile app SHALL ask the Android phone again whether the access to notifications is given (ledger's LEDGER-750.1) and, with the switch on, whether the listener is connected (ledger's LEDGER-764.1), and show it as it is then, in the row on Settings (SHELL-120.3) and on the recording screen (SHELL-130.2), without an alert.

#### Scenario: wherever the app is opened

- **WHEN** the switch is on, the access is given, Android has not connected the listener, and the app is opened: on Expenses, on Settings, or by a link to the recording screen
- **THEN** each time the listener is connected, without the user going anywhere

#### Scenario: back on Expenses

- **WHEN** the switch is on, the app shows Expenses, and the user leaves it, gives the access in Android's settings, and comes back
- **THEN** the listener is connected while the app shows Expenses

#### Scenario: allowed

- **WHEN** "Agree" was tapped, the user allows the access in Android's settings, and comes back to the app
- **THEN** the recording screen has "Notification Access" with "Allowed", without "Nothing is recorded until you allow it.", no alert shows, and the row on Settings has "On"

#### Scenario: allowed, but not connected

- **WHEN** the same, and Android does not connect the listener; and the user then leaves the app and comes back, and Android connects it
- **THEN** below "Notification Access" with "Allowed" is "Nothing is being recorded, although access is allowed. Restart your phone, then open this app again.", and the row on Settings has "Not Recording"; and then that text is gone, and the row has "On"; no alert shows

#### Scenario: turned on, but not connected

- **WHEN** the switch was on and is off, the access is given, the switch is turned on, and Android does not connect the listener
- **THEN** the switch is on, and the same text is below "Notification Access" with "Allowed"

#### Scenario: come back without it

- **WHEN** "Agree" was tapped, and the user comes back to the app without having allowed the access
- **THEN** the switch is on, and "Notification Access" has "Not Allowed", with "Nothing is recorded until you allow it." below it; no alert shows

#### Scenario: taken away later

- **WHEN** the switch is on and the access is given, the recording screen is open, the user leaves the app, takes the access away in Android's settings, and comes back
- **THEN** the screen has "Notification Access" with "Not Allowed" and "Nothing is recorded until you allow it.", and the row on Settings has "Not Allowed" on its right

### Requirement: SHELL-137.1 Going to Android's settings while the access is given

WHEN the user taps "Notification Access, Allowed", the mobile app SHALL open the page of Android's settings on which the access can be taken away (SHELL-134.1), without an alert, whether the recording switch is on or off.

#### Scenario: with the switch off

- **WHEN** the switch is off after it was on, the access is given, and "Notification Access, Allowed" is tapped
- **THEN** the page of Android's settings was opened once, no alert shows, and the switch is still off

### Requirement: SHELL-138.1 Shows an alert when Android's settings cannot be opened

IF the phone has neither of SHELL-134.1's pages to open, THEN the mobile app SHALL show an alert with the title "Unable to Open Settings" ("無法打開設定") and the message "In your phone's Settings, search for “notification access” and choose this app." ("請在手機的「設定」中搜尋「通知存取權」，再選擇這個 App。"). The recording switch stays as it is.

#### Scenario: a phone without the page

- **WHEN** the switch was never turned on, it is turned on, and "Agree" is tapped on a phone that can open neither page, in English and in Traditional Chinese
- **THEN** "Unable to Open Settings" shows once with its message, and "無法打開設定" with its own; the switch is on, and "Notification Access" has "Not Allowed"

#### Scenario: taking the access away

- **WHEN** the switch is off after it was on, the access is given, and "Notification Access, Allowed" is tapped on such a phone
- **THEN** the same alert shows once, and the switch is still off

### Requirement: SHELL-150.1 The first payment, the third step on an iPhone

WHILE the recording switch is on, the mobile app SHALL show on the recording screen of an iPhone, right below the second step (SHELL-122.3), a third: "3. Make a Payment" ("3. 付款一次"). It is no button and opens nothing, because the user pays as always. Its counterpart on Android: SHELL-151.1.

- Until a payment has come in on this phone (ledger's LEDGER-780.1), it has below it "Not finished yet. Once the first two steps are done, the next payment you make with Apple Pay shows up in Expenses." ("還沒設定完。做完前兩步後，下次用 Apple Pay 付款時，這筆付款會出現在「支出」中。").
- From then on it has a checkmark, and no text below it. Its accessibility label is then "3. Make a Payment, Done" ("3. 付款一次，已完成"). Neither a later run nor turning the switch off takes this checkmark away.

#### Scenario: no payment yet

- **WHEN** the switch is turned on for the first time, and the recording screen is left and opened again
- **THEN** both times "3. Make a Payment" is between "2. Run It Once" with its text and "Add Your Bank's App", is no button, and has below it "Not finished yet. Once the first two steps are done, the next payment you make with Apple Pay shows up in Expenses."

#### Scenario: a run is no payment

- **WHEN** no payment has come in, "2. Run It Once" is tapped, and Shortcuts opens the app with the link of `x-success`
- **THEN** "3. Make a Payment" has no checkmark, and its text still starts with "Not finished yet."

#### Scenario: the first payment

- **WHEN** the action records "$4.50" while the app is closed, and the recording screen is opened
- **THEN** it has "3. Make a Payment, Done", and nothing on the screen says "Not finished yet."

#### Scenario: a run that fails later

- **WHEN** after that "2. Run It Once, Done" is tapped, and Shortcuts opens the app with the link of `x-error`
- **THEN** the screen still has "3. Make a Payment, Done", and the row on Settings has "On"

#### Scenario: Traditional Chinese

- **WHEN** the interface is in Traditional Chinese, and the recording screen is opened before and after the first payment
- **THEN** it has "3. 付款一次" with "還沒設定完。做完前兩步後，下次用 Apple Pay 付款時，這筆付款會出現在「支出」中。"; and "3. 付款一次，已完成" without it

### Requirement: SHELL-151.1 The first payment on Android

WHILE a payment can come in on an Android phone, the mobile app SHALL show on the recording screen, between "Notification Access" (SHELL-130.2) and the apps whose payments are recorded (SHELL-135.2), the row "Make a Payment" ("付款一次"). One can come in while the recording switch is on, the access is given, Android connects the listener, and an app that is on the list is on the phone; while one of these is missing, the screen says so already, and does not have the row, nor does it before the phone has said how they are. When the switch is turned on with the access given, the listener counts as connected for the first 5 seconds; if it is not by then (ledger's LEDGER-764.1), the row goes. The row is no button and opens nothing. Its counterpart on an iPhone: SHELL-150.1.

- Until a payment has come in on this phone (ledger's LEDGER-780.1), it has below it "Not finished yet. The next time you pay, the payment shows up in Expenses once its notification arrives." ("還沒設定完。下次付款時，只要收到付款通知，這筆付款就會出現在「支出」中。") and, as a text of its own, "If it does not, turn on payment notifications in your bank or wallet app." ("如果沒有出現，請在銀行或錢包 App 中打開付款通知。").
- From then on it has a checkmark, and no text below it. Its accessibility label is then "Make a Payment, Done" ("付款一次，已完成"). When the row is there again after it was gone, it still has it.

#### Scenario: no payment yet

- **WHEN** the switch is on, the access is given, "Example Bank" is on the list and on the phone, and the recording screen is opened
- **THEN** between "Notification Access" with "Allowed" and "Records Payments From" is "Make a Payment", which is no button, with "Not finished yet. The next time you pay, the payment shows up in Expenses once its notification arrives." and "If it does not, turn on payment notifications in your bank or wallet app." below it

#### Scenario: the first payment

- **WHEN** the listener records "$4.50" while the app is closed, and the recording screen is opened on that phone
- **THEN** it has "Make a Payment, Done", and neither of the two texts

#### Scenario: none can come in

- **WHEN** the recording screen is opened on that phone with the access not given; with the access given and a listener that Android does not connect; with the switch off after it was on; and with everything in order but no app that is on the list
- **THEN** there is no "Make a Payment" on it, and no "Not finished yet."

#### Scenario: the access is taken away and given again

- **WHEN** a payment has come in, the recording screen is open, and the user takes the access away in Android's settings and comes back; and then gives it again and comes back
- **THEN** the row is gone; and then it is there as "Make a Payment, Done"

#### Scenario: an app that is new on the phone

- **WHEN** the switch is on, the access is given, no app that is on the list is on the phone, the recording screen is open, and the user leaves the app, installs "Example Bank" and comes back
- **THEN** "Make a Payment" is there, right above "Records Payments From"

#### Scenario: Traditional Chinese

- **WHEN** the interface is in Traditional Chinese, and the recording screen is opened before and after the first payment
- **THEN** it has "付款一次" with "還沒設定完。下次付款時，只要收到付款通知，這筆付款就會出現在「支出」中。" and "如果沒有出現，請在銀行或錢包 App 中打開付款通知。"; and "付款一次，已完成" without them

### Requirement: SHELL-152.1 Settings says that the setup on an iPhone is not finished

WHILE the recording switch of an iPhone is on and no payment has come in on it (ledger's LEDGER-780.1), the mobile app SHALL show "Not Finished" ("未完成") on the right of SHELL-120.3's row, in place of "On". On Android the row never says so.

#### Scenario: until the first payment

- **WHEN** the switch is turned on for the first time on an iPhone, and the user goes back to Settings; "2. Run It Once" is tapped, Shortcuts opens the app with the link of `x-success`, and the user goes back to Settings; and the action records "$4.50"
- **THEN** the row has "Not Finished"; it still has it; and then it has "On"

#### Scenario: turned off

- **WHEN** the switch is turned off before a payment has come in
- **THEN** the row has "Off"

#### Scenario: Traditional Chinese

- **WHEN** the switch is on, no payment has come in, and the interface is in Traditional Chinese
- **THEN** the row has "未完成", and is the button "自動記帳，未完成"

#### Scenario: on Android

- **WHEN** Settings is opened on an Android phone with the switch on and the access given, on which no payment has come in
- **THEN** the row has "On"

### Requirement: SHELL-153.1 A payment shows that the first two steps are done

WHEN a payment comes in on an iPhone (ledger's LEDGER-780.1), the mobile app SHALL show SHELL-126.2's checkmarks on the first two steps, as after a run that ended well: only a shortcut that was added and allowed hands the app a payment. Each payment does so, not only the first, also after a run that did not end well has taken them away (SHELL-127.2).

#### Scenario: without a run

- **WHEN** nothing was run, the action records "$4.50", and the recording screen is opened
- **THEN** it has "1. Get the Shortcut, Done", "2. Run It Once, Done" and "3. Make a Payment, Done"

#### Scenario: after a run that failed

- **WHEN** after that "2. Run It Once, Done" is tapped, Shortcuts opens the app with the link of `x-error`, and the action records "$12.00"
- **THEN** the first two steps have no checkmark after the run, and have it again after the payment

### Requirement: SHELL-154.1 What is done belongs to the phone

The mobile app SHALL keep on the phone, and not in its data, which steps of the recording screen are done (SHELL-126.2, SHELL-153.1) and that a payment has come in (ledger's LEDGER-780.1), as it keeps the recording switch (SHELL-123.2). A relaunch and turning the switch off and on again leave it as it is. No export file has it, and an import or a move leaves it as it is, on the phone that the data comes from and on the one that it comes to.

#### Scenario: relaunched, and turned off and on

- **WHEN** a run ended well on an iPhone, and "$4.50" came in; the app is relaunched; and the switch is turned off, the app is relaunched, and the switch is turned on
- **THEN** each time that the switch is on, all three steps are done, and the row on Settings has "On"

#### Scenario: an import from a phone where all is done

- **WHEN** that iPhone exports its data, and one with the switch on, on which nothing is done, imports the file, and is relaunched
- **THEN** Expenses has the payment of "$4.50" there, no step is done, before the relaunch and after it, and the row on Settings has "Not Finished"

#### Scenario: an import where all is done

- **WHEN** an iPhone on which nothing is done exports its data, and the first iPhone imports the file, and is relaunched
- **THEN** all three steps are done on the first one, before the relaunch and after it, and its row on Settings has "On"

#### Scenario: a move

- **WHEN** Dana moves from an iPhone on which all is done to a new one with the switch on, on which nothing is done
- **THEN** the row on Settings has "On" on the old one, and "Not Finished" on the new one

### Requirement: SHELL-155.1 A phone that cannot read or save what is done

IF the phone cannot read what SHELL-154.1 keeps, or cannot save it, THEN the mobile app SHALL take it as not done, without an alert, and do everything else as always: Settings has its row, the recording screen its switch and its steps, and each of them can be used. What holds then for the payment itself: ledger's LEDGER-782.1.

#### Scenario: it cannot be read

- **WHEN** on an iPhone with the switch on and all three steps done, the app is launched, and the phone cannot read what is done; the row on Settings is tapped; and the switch is turned off
- **THEN** the row has "Not Finished"; the recording screen opens with the three steps, none of them done; the switch is off; and no alert shows

#### Scenario: a run that cannot be saved

- **WHEN** "2. Run It Once" is tapped, and Shortcuts opens the app with the link of `x-success`, while the phone cannot save that; and it is tapped again and ends well once the phone can
- **THEN** no step is done, and no alert shows; and then the first two steps are done

### Requirement: SHELL-156.1 A payment that comes in while the app is open

WHEN a payment comes in (ledger's LEDGER-780.1) while the recording screen or Settings is open, the mobile app SHALL show there at once what is done by then (SHELL-150.1 to SHELL-153.1), without anything being tapped and without an alert.

#### Scenario: the recording screen on an iPhone

- **WHEN** the recording screen is open with nothing done, and the action records "$4.50"
- **THEN** all three steps are done, "Not finished yet." is gone, and the screen is still the recording screen

#### Scenario: Settings

- **WHEN** Settings is open with "Not Finished", the user leaves the app, the action records "$4.50", and the user comes back
- **THEN** the row has "On"

#### Scenario: the recording screen on Android

- **WHEN** the recording screen is open with "Make a Payment" on two Android phones, and the listener records "$4.50" on one and "Refund of $12.00 from Bean Bar" on the other
- **THEN** both have "Make a Payment, Done", without the two texts

### Requirement: SHELL-157.1 What to look at when no payment comes on an iPhone

WHILE the recording switch is on, the first two steps are done (SHELL-126.2) and no payment has come in on this iPhone (ledger's LEDGER-780.1), the mobile app SHALL show below SHELL-150.1's text, as a text of its own, "If it does not: in the Shortcuts app, open the shortcut that you added, tap “Edit”, then the arrow at the end of the sentence with “Wallet”, and check that “Automation” is on. Also, in your iPhone's Settings, tap “Apps”, “Wallet”, then “Notifications”, and check that “Allow Notifications” is on." ("如果沒有出現：請在「捷徑」App 打開你加入的捷徑，點一下「編輯」，再點一下「錢包」那一句最後面的箭頭，確認「自動化操作」已打開。也請到 iPhone 的「設定」，依序點一下「App」、「錢包」、「通知」，確認「允許通知」已打開。"). The app cannot see either of the two. As long as the first two steps are not done, they are what is missing, and the text of the second says what to tap when iOS asks (SHELL-122.3).

#### Scenario: before the run and after it

- **WHEN** the recording screen is opened with nothing done; "2. Run It Once" is tapped, and Shortcuts opens the app with the link of `x-success`; it is tapped again, and Shortcuts opens the app with the link of `x-error`
- **THEN** the text is not there; then it is, below "Not finished yet. Once the first two steps are done, the next payment you make with Apple Pay shows up in Expenses."; and then it is not

#### Scenario: after the first payment

- **WHEN** a run ended well, and the action records "$4.50"
- **THEN** the text is gone

#### Scenario: Traditional Chinese

- **WHEN** the interface is in Traditional Chinese, and a run ended well
- **THEN** below "還沒設定完。做完前兩步後，下次用 Apple Pay 付款時，這筆付款會出現在「支出」中。" is "如果沒有出現：請在「捷徑」App 打開你加入的捷徑，點一下「編輯」，再點一下「錢包」那一句最後面的箭頭，確認「自動化操作」已打開。也請到 iPhone 的「設定」，依序點一下「App」、「錢包」、「通知」，確認「允許通知」已打開。"

### Requirement: SHELL-140.1 When the welcome page shows

WHEN the app is launched, the local data has opened and has nothing of the user's own in it, and "Continue" was never tapped on this phone (SHELL-143.1), the mobile app SHALL show the welcome page (SHELL-141.1) where the loading indicator was, before any of its screens. Until the app knows whether to show it, the loading indicator stays, also once the local data is open (SHELL-1.2). The user's own are a saved name, a group, and an expense, one in the trash included; the default categories and the other things set in Settings are not. Only a launch brings the page up, and nothing that becomes of the data after it.

#### Scenario: the first launch

- **WHEN** the app is launched for the first time, the local data has opened, and the app does not know yet whether "Continue" was tapped on this phone; and then it does
- **THEN** there is only the loading indicator, and no tab bar; and then the welcome page

#### Scenario: something of the user's own

- **WHEN** the app is launched on a phone on which "Continue" was never tapped, as after an update, and in the local data is only the saved name "Taylor"; only the group Brisbane; only the expense Coffee run; or only Coffee run in the trash
- **THEN** the Expenses tab shows, and no welcome page

#### Scenario: only settings

- **WHEN** the same, and in the local data are the appearance option Dark and the scan setting on, and nothing else
- **THEN** the welcome page shows

#### Scenario: relaunched before "Continue"

- **WHEN** the welcome page shows, and the app is closed and launched
- **THEN** the welcome page shows again

#### Scenario: an import with nothing in it

- **WHEN** "Continue" was never tapped on the phone, Taylor's data (backup) is on it, and a file is imported that was exported by an app with nothing of the user's own in it
- **THEN** after the import the app shows its screens, and no welcome page

### Requirement: SHELL-141.1 What the welcome page has

The mobile app SHALL show on the welcome page the title "Welcome" ("歡迎使用"), a heading to a screen reader; below it these rows, in this order, those of them that SHELL-142.1 gives the phone, each with an icon, its name and a text; and at the bottom the button "Continue" ("繼續"). It has nothing else.

1. "Add Expenses" ("記帳"): "No sign-up, and it works offline." ("不用註冊，沒有網路也能記。")
2. "Share Expenses" ("一起分帳"): "Invite family and friends, and see who owes what." ("邀請家人朋友，自動算每個人應付、應收多少。")
3. "Scan Receipts" ("掃描收據"): "Take a photo to fill in the store and the amount. Turn it on in Settings." ("拍一張，帶入金額和店家。在「設定」中打開。")
4. "Record Payments Automatically" ("自動記帳"): "Payment notifications become expenses once you confirm them. Turn it on in Settings." ("收到付款通知就列進清單，等你確認。在「設定」中打開。")

In the scenarios of SHELL-141.1 and SHELL-142.1, the build names the shortcuts (SHELL-120.3), unless they say otherwise.

#### Scenario: all four

- **WHEN** the welcome page shows on an iPhone with iOS 27 where receipts can be scanned and the phone region's currency is USD, in English and in Traditional Chinese
- **THEN** from top to bottom it has "Welcome", the four names, each with its text below it, and "Continue"; and "歡迎使用", "記帳", "一起分帳", "掃描收據" and "自動記帳", each with its text in Traditional Chinese, and "繼續"

#### Scenario: on Android

- **WHEN** the welcome page shows on an Android phone that can scan receipts and give the access to notifications, and the phone region's currency is USD
- **THEN** it has the same title, rows and button, with the same texts

### Requirement: SHELL-142.1 The rows that a phone has

WHEN the welcome page first shows, the mobile app SHALL have in it "Add Expenses" and "Share Expenses", and "Scan Receipts" and "Record Payments Automatically" each only where Settings, with what the phone has said by then, has the switch "Scan Receipts" (SHELL-110.1) or the row "Record Payments Automatically" (SHELL-120.3), whether or not it has said what is done (SHELL-154.1). The app asks the phone while the local data is still opening, the page waits for no answer, and its rows stay as they are until "Continue" is tapped.

#### Scenario: a phone that can do only one of the two, or neither

- **WHEN** the welcome page shows on an iPhone with iOS 26.5; on one with iOS 27 in a build that names no shortcuts; on one with iOS 27 where the phone region's currency is JPY; and on an Android phone with Android 8.1 that can give no app the access to notifications
- **THEN** it has "Scan Receipts" and no "Record Payments Automatically"; the same; the other way round; and neither, but "Add Expenses", "Share Expenses" and "Continue"

#### Scenario: the phone answers while the local data opens

- **WHEN** on an iPhone with iOS 27 the local data takes 3 seconds to open, and the phone says after 1 second that it can do both
- **THEN** the page has all four rows as soon as it shows

#### Scenario: the phone answers later

- **WHEN** the phone has answered neither when the local data has opened; it then says that it can do both; and the app is closed and launched before "Continue", and the phone answers in time
- **THEN** the page shows with the first two rows; it still has only these two; and it has all four

#### Scenario: another currency

- **WHEN** the page shows with "Scan Receipts", and the phone region's currency becomes JPY while the app is in the background, and it comes back
- **THEN** the page still has "Scan Receipts"

### Requirement: SHELL-143.1 "Continue" closes the welcome page for good

WHEN the user taps "Continue" on the welcome page, the mobile app SHALL close it, show its screens (SHELL-6.1), and never show the page on this phone again, whatever is in the local data. That "Continue" was tapped belongs to the phone and not to the data: no export file has it, and an import or a move leaves it as it is.

#### Scenario: the first launch and the next one

- **WHEN** "Continue" is tapped after the first launch; and the app is closed and launched, with still nothing of the user's own in the local data
- **THEN** the page is gone, and the tab bar has "Groups", "Expenses" and "Settings", with Expenses selected; and the same after the launch, with no welcome page before it

#### Scenario: an import with nothing in it

- **WHEN** "Continue" was tapped on a phone, it imports a file from a phone with nothing of the user's own in its data, and the app is closed and launched
- **THEN** no welcome page shows

#### Scenario: a phone on which it was not tapped

- **WHEN** a phone on which "Continue" was tapped and that has nothing of the user's own in its data exports it; a phone that has Taylor's data, and on which "Continue" was never tapped, imports the file; and the app is closed and launched there
- **THEN** the welcome page shows on the second phone

### Requirement: SHELL-144.1 Nothing else closes the welcome page

WHILE the welcome page is open, the mobile app SHALL keep it open at a swipe down and, on Android, at the back button, which leaves the app as on the root screen of Expenses (SHELL-15.1). When the app is opened again, the page is there.

#### Scenario: a swipe down on iOS

- **WHEN** the user swipes down on the welcome page
- **THEN** the page stays, and no screen of the app shows

#### Scenario: Android's back button

- **WHEN** the back button is pressed on the welcome page, and the app is opened again
- **THEN** the app is left, once; and then the welcome page shows, and "Continue" closes it

### Requirement: SHELL-145.1 A link waits for "Continue"

WHEN a link launches the app or reaches it while the welcome page is open, the mobile app SHALL leave the page as it is and open what the link leads to once "Continue" is tapped, as it does without the page: Join Group for an invite link (SHARING-71.2), and its screen for any other link.

#### Scenario: launched with an invite link

- **WHEN** the system launches the app for the first time with the full link of SHARING-71.2's scenarios; and "Continue" is tapped
- **THEN** the welcome page shows, and no Join Group; and then Join Group covers the Expenses root screen, once

#### Scenario: an invite link while the page is open

- **WHEN** the welcome page is open, and the system hands over the full link; "Continue" is tapped; and "Close" is tapped in Join Group
- **THEN** the page is as it was, with no Join Group; then Join Group shows; and then the Expenses root screen, with no welcome page

#### Scenario: a link to a screen

- **WHEN** the app is launched for the first time with a link to `/settings`, or such a link reaches it while the welcome page is open; and "Continue" is tapped
- **THEN** the welcome page shows; and then the Settings root screen, with Settings selected in the tab bar

### Requirement: SHELL-146.1 No welcome page when the phone cannot say whether it was passed

IF the app cannot read whether "Continue" was tapped on this phone, THEN the mobile app SHALL show its screens without the welcome page and without an alert.

#### Scenario: the first launch

- **WHEN** the app is launched with nothing of the user's own in the local data, and it cannot be read whether "Continue" was tapped
- **THEN** the Expenses tab shows, with no welcome page and no alert

### Requirement: SHELL-147.1 "Continue" closes the welcome page when that cannot be saved

IF it cannot be saved that "Continue" was tapped, THEN the mobile app SHALL close the welcome page all the same, without an alert, and show it again at the next launch at the earliest.

#### Scenario: a full disk

- **WHEN** "Continue" is tapped, and nothing can be saved on the phone; Settings is opened, and then Expenses; and the app is closed and launched, with nothing of the user's own in the local data, and "Continue" is tapped, which can now be saved; and the app is closed and launched
- **THEN** the page is gone, with no alert, and does not come back; it shows after the first launch; and it does not after the second

### Requirement: SHELL-148.1 (e2e) The welcome page at the largest text

WHILE the phone shows text at its largest size, the mobile app SHALL keep "Continue" on the screen, where it can be tapped, and let the rows of the welcome page be scrolled above it.

#### Scenario: a new user with the largest text

- **WHEN** the app is launched for the first time on an iPhone with the largest accessibility text size; the page is scrolled to its end; and "Continue" is tapped
- **THEN** "Welcome" and "Continue" show; the text of the last row and "Continue" show; and then the Expenses tab does

### Requirement: SHELL-149.1 (manual) Seeing and hearing the welcome page

WHEN the welcome page shows on an iPhone or an Android phone, the mobile app SHALL show it as the system shows such pages of its own, whole and readable, in light and in dark, and have VoiceOver and TalkBack read it from top to bottom without the icons, each row's name with its text.

#### Scenario: seeing it

- **WHEN** the page shows on a small phone and on a large one, in light and in dark, in both languages, and at the largest text
- **THEN** no text is cut off or lies under the button, the button is above the bottom safe area, and nothing of the app's screens can be seen

#### Scenario: hearing it

- **WHEN** VoiceOver, or TalkBack, is on, and the user goes through the page from its first element to its last
- **THEN** it reads "Welcome" as a heading, then each row's name and text together, then "Continue" as a button, and nothing of the app's screens

### Requirement: SHELL-169.1 The row "Account" says whether the phone is signed in

WHERE the phone is an iPhone and the build has Apple's sign-in, the mobile app SHALL show on the right of the row "Account" ("帳號") in Settings (SHELL-16.5) whether the phone is signed in (accounts): "Apple" when it is, "Not Signed In" ("未登入") when it is not, and nothing until the phone has read which of the two holds, or when it cannot read it. What it says is right each time the Settings root screen comes to the front, from the account page, after an import and after a launch, and the row asks the API nothing. The row is a button with the accessibility label "Account, <value>" ("帳號，<value>"), "Account" as long as it has no value, and tapping it pushes the screen "Account", `/settings/account`, onto the Settings tab's stack (accounts' ACCOUNTS-35.1). On an Android phone, and in a build without Apple's sign-in, Settings does not have the row, and `/settings/account` shows its title and nothing else.

#### Scenario: a phone that never signed in

- **WHEN** Settings is opened on an iPhone, in English, or in Traditional Chinese; and the row is tapped, and then the back button
- **THEN** the row has "Account" and "Not Signed In", or "帳號" and "未登入", and the screen reader reads it as the button "Account, Not Signed In", or "帳號，未登入"; the Settings tab pushes a screen titled "Account", or "帳號", and going back returns to the Settings root screen

#### Scenario: a phone that signs in

- **WHEN** the phone signs in with Apple on the account page, and the back button is tapped; and the app is launched again without a connection, and Settings opened
- **THEN** both times the row has "Apple", and the screen reader reads it as the button "Account, Apple"; the API receives nothing because Settings opened

#### Scenario: not read yet

- **WHEN** the app is launched on a phone that is signed in, the secure store takes 5 seconds to answer, and Settings is opened
- **THEN** during these the row has no value and is the button "Account"; after them it has "Apple", without "Not Signed In" having shown

#### Scenario: a phone or a build without it

- **WHEN** Settings, and then `/settings/account`, is opened on an Android phone, or on an iPhone in a build without Apple's sign-in
- **THEN** Settings has no row "Account"; and then the screen has the title "Account" and nothing below it
