# Groups

## Purpose

Groups: the group list on the Groups root screen, New Group, which creates a group, each group's screen, and Members, Rename Member and Rename Group, opened from the group's screen; archiving and restoring groups, and Archived Groups on the Settings tab, which lists archived groups; and the groups and members stored in the local data (ADR-0006). Each group has a group ID, a name and members; each member has a member ID and a name, your member in a group also has a user ID, and members added from Members have no user ID. You are this phone's local identity: your user ID, personal space ID, personal participant ID and name are all in the local identity (shell). A name has been saved when the name is not the empty string. Your member in a group is the member whose user ID equals your user ID; the group's other members are others. A former member is someone who was removed from a group and has not been added back; a group's members count only its current members, not former members. A shared ledger is a group that has become a shared ledger on this phone (sync). Two member names are the same name when they are the same after being trimmed and converted to lowercase (JavaScript's `toLowerCase()`, not depending on the device's language setting). New Group is the form that creates a group. A group is being created from when New Group starts writing the group to the local data until it is saved or cannot be saved. Rename Member and Rename Group are the name forms; Members' name field is the field for adding a member that appears after "Add Member" is tapped on Members (GROUPS-29.2); Members' member list is the member rows, plus the "Add Member" or name field at the end, and the sentence below the list about the limit on the number of people (GROUPS-105.2); "Invite with Link" is above the member list, in a section of its own, not a row of the list (GROUPS-106.4), and for the Invite it opens, see sharing; a request on the phone is a request this phone made with an invite link to join someone else's group, in any of the six states (sharing), and the request's card is the card the Groups root screen shows for it (GROUPS-108.2); a received request is a request that this phone can read, from another phone to join a shared ledger on this phone (sharing's SHARING-190.2, SHARING-191.3), and among them a takeover request is one to take over a member who already has a phone (sharing's SHARING-191.3); they show in the button on the group's screen (GROUPS-130.2) and in the requests section of Members (GROUPS-131.3), and tapping one pops up the request's menu (GROUPS-132.2); a member with a phone is a member for whom the shared ledger stores a user ID, or a member that another phone's entry in the roster represents, whatever that entry's user ID (sync's SYNC-251.2, sharing's SHARING-95.2): your member always is, and so is a member another phone represents with your user ID, though no user ID is stored for that member; saving is in progress from when a name form or Members' name field starts writing to the local data until it is saved or cannot be saved, so while the name is blank or is the same name as a member's, or while the app is still asking whether to add a former member back, saving is not in progress; removing is in progress from when Remove from Group is chosen until it is saved or cannot be saved; when a member another phone represents is removed, it is from when "Remove" is tapped in the confirmation until the removal has a result (GROUPS-151.2); leaving is in progress from when "Leave" is tapped in the confirmation until leaving has a result. A member another phone represents is a member that another phone's entry in the shared ledger's roster represents, whatever that entry's user ID (sync's SYNC-251.2). A read-only copy is a shared ledger that no longer syncs on this phone and can only be viewed (sync's SYNC-300.1 to SYNC-302.1): this phone was removed, was taken over by another phone (sync's SYNC-330.2), left, or its authorization lapsed. Of what this spec says unarchived groups and shared ledgers can do—renaming, adding and removing members, inviting, approving requests, adding expenses—a read-only copy can do none, and its screen shows as an archived group's does (GROUPS-155.7, GROUPS-156.2); its card stays where it was (GROUPS-153.1). The user can delete it from this phone (GROUPS-157.2 to GROUPS-159.1); the app deletes no other group. An archived group is a group marked as archived in the local data, and its group ID, name and members all stay; the other groups are unarchived groups; restoring is removing the archived mark. Archiving is in progress from when the archiving starts being written to the local data until it is saved or cannot be saved; restoring is in progress in the same way. A group's card is its card on the Groups root screen, and an archived group's card is its card on Archived Groups. A group's screen is on the Groups tab, on the Settings tab when opened from an archived group's card, and on the Expenses tab when opened from a search there (ledger's LEDGER-441.1); Members and the name forms opened from the group's screen are in the same tab as it. A group's screen also lists the group's expenses that are not in the trash, whose date is in the period of the group's screen, and that pass this screen's filter (GROUPS-61.7); for expense cards, details screens, the trash, the period, the period row, filters and the capsule row, see ledger. Balances is the screen opened from the group's screen that lists the paid, share and net of each person in the group, and it is in the same tab as the group's screen. A person's paid in a group in a currency is the total of the amounts recorded under their member ID in the payments of the group's expenses in that currency that are not in the trash; their share is the total of the amounts recorded under their member ID in the shares of these expenses; their repaid is the total of the amounts of the group's repayments (ledger) in that currency of which they are the payer, and their received the total of those of which they are the receiver; repayments in the trash (ledger's LEDGER-377.1) do not count, and every other repayment the group stores does, that is, those this phone recorded, those an import brought in and those a shared ledger received from other phones (sync's SYNC-389.3); net is paid minus share, plus repaid, minus received. A group has repayments when the local data has repayments that belong to it and are not in the trash. Your paid, share and net are those of your member in the group. A group's amounts are the total above the list on the group's screen (GROUPS-68.10) and your net, Balances, and the share and net on the group's card; they are all kept apart by currency, and amounts in different currencies are not added up or converted.

## Requirements

### Requirement: GROUPS-1.2 Shows a message when there are no unarchived groups

WHILE the local data has no unarchived groups, the mobile app SHALL show "No groups yet. Tap + to create a group." on the Groups root screen; before the Groups root screen has finished reading the stored groups, it SHALL not show this sentence.

#### Scenario: opening Groups for the first time

- **WHEN** the app is launched for the first time, and the Groups tab is selected
- **THEN** "No groups yet. Tap + to create a group." shows, and there is no group card

#### Scenario: creating the first group

- **WHEN** "Brisbane" is created
- **THEN** "No groups yet. Tap + to create a group." goes away, and there is only Brisbane's card

#### Scenario: archiving the only group

- **WHEN** Brisbane is archived while it is the only group
- **THEN** "No groups yet. Tap + to create a group." shows again, and there is no group card

#### Scenario: before reading finishes

- **WHEN** the app is opened while there is Brisbane, and the Groups root screen has not yet finished reading the stored groups
- **THEN** "No groups yet. Tap + to create a group." does not show; after reading finishes, Brisbane's card shows

### Requirement: GROUPS-2.2 Lists unarchived groups in the order they were created

The mobile app SHALL list, on the Groups root screen, the card of each unarchived group from top to bottom in the order they were created, and not list archived groups; a card shows the group's name, and is a button with the role button and the accessibility label "Open <group name>".

#### Scenario: three groups

- **WHEN** "Brisbane", "Tokyo" and "Paris" are created in that order
- **THEN** from top to bottom are the cards of Brisbane, Tokyo and Paris, with the accessibility labels "Open Brisbane", "Open Tokyo" and "Open Paris" respectively

#### Scenario: the phone's time set back

- **WHEN** after "Brisbane" is created, the phone's time is set back to the day before, and then "Tokyo" is created
- **THEN** Tokyo still comes below Brisbane

#### Scenario: archiving one of them

- **WHEN** "Brisbane", "Tokyo" and "Paris" are created in that order, and Tokyo is archived
- **THEN** from top to bottom are the cards of Brisbane and Paris

### Requirement: GROUPS-3.1 The Groups root screen has an Add group button

The mobile app SHALL show a + button with the accessibility label "Add group" on the Groups root screen.

#### Scenario: opening Groups

- **WHEN** the Groups tab is selected, whether or not there are groups
- **THEN** there is a + button with the accessibility label "Add group"

### Requirement: GROUPS-4.1 Tapping Add group before a name is saved only shows an alert

IF the user taps "Add group" before a name has been saved, THEN the mobile app SHALL not open New Group, and show an alert with the title "Username Required", the message "Please set your username in Settings before creating a group." and the buttons "Cancel" and "Go to Settings"; when "Go to Settings" is tapped, it switches to the Settings tab's root screen, and when "Cancel" is tapped, it stays on the Groups root screen.

#### Scenario: launching for the first time

- **WHEN** the app is launched for the first time, and "Add group" is tapped on the Groups root screen
- **THEN** "Username Required" shows with the message "Please set your username in Settings before creating a group." and the buttons "Cancel" and "Go to Settings", and New Group does not open

#### Scenario: tapping Go to Settings

- **WHEN** "Go to Settings" is tapped in the alert
- **THEN** the Settings tab is selected, showing the Settings root screen

#### Scenario: the Settings tab already has another screen pushed

- **WHEN** Manage Categories is opened on the Settings tab, then the user goes back to Groups and taps "Add group", and taps "Go to Settings" in the alert
- **THEN** the Settings tab is selected, and the Settings tab's stack has only the Settings root screen left

#### Scenario: tapping Cancel

- **WHEN** "Cancel" is tapped in the alert
- **THEN** the Groups tab is still selected, showing the Groups root screen, and New Group does not open

### Requirement: GROUPS-5.1 Tapping Add group opens New Group

WHEN the user taps "Add group" after a name has been saved, the mobile app SHALL open New Group, which rises from the bottom of the screen and covers the Groups root screen; when the button is tapped two times in a row, it still opens only one.

#### Scenario: opening

- **WHEN** after the name "Taylor" is saved, "Add group" is tapped on the Groups root screen
- **THEN** New Group rises from the bottom and covers the Groups root screen, and the Groups tab is still selected

#### Scenario: tapping two times in a row

- **WHEN** "Add group" is tapped two times in a row
- **THEN** only one New Group opens; tapping Cancel once goes back to the Groups root screen

### Requirement: GROUPS-6.2 What New Group has

The mobile app SHALL give New Group the title "New Group", the cancel "Cancel" and the confirm "Create" in the header (SHELL-47.2, SHELL-48.3), and as its content, from top to bottom, the section heading "Group Details", the one row "Name" in the section with its name field, and the description "Members can be added after the group is created."; the name field's accessibility label is "Group name", and when New Group opens, it is empty, shows "Group name", and has focus.

#### Scenario: opening New Group

- **WHEN** New Group is opened
- **THEN** the title is "New Group", and in the header the cancel is "Cancel" and the confirm is "Create"; from top to bottom are "Group Details", "Name", the name field and "Members can be added after the group is created.", with no other field

#### Scenario: the name field

- **WHEN** New Group is opened
- **THEN** the name field is empty, shows "Group name" and already has focus, and the keyboard appears with it

### Requirement: GROUPS-7.1 Disables Create while the name is blank

WHILE New Group's name is empty once trimmed, the mobile app SHALL disable Create (SHELL-49.1).

#### Scenario: no name typed yet

- **WHEN** the name is empty, or only "   "
- **THEN** Create is disabled; after "Brisbane" is typed, Create can be tapped

#### Scenario: clearing the name

- **WHEN** after "Brisbane" is typed, the name is cleared
- **THEN** Create is disabled again

### Requirement: GROUPS-8.1 Creates the group when Create is tapped or Return is pressed

WHEN the user taps Create, or presses Return in the name field, and the name is not empty once trimmed, the mobile app SHALL save a new group with the trimmed name, and once it is saved, close New Group, go back to the Groups root screen, and list this group in the position GROUPS-2.2 requires.

#### Scenario: trimming

- **WHEN** " Brisbane " is typed, and Create is tapped
- **THEN** New Group closes, the Groups root screen has "Brisbane", and the saved name is "Brisbane"

#### Scenario: pressing Return

- **WHEN** "Tokyo" is typed, and Return is pressed in the name field
- **THEN** New Group closes, and "Tokyo" has been created

#### Scenario: pressing Return while the name is blank

- **WHEN** Return is pressed while the name is only "   "
- **THEN** no group is created, and New Group stays open

#### Scenario: switching to another tab while the group is being created

- **WHEN** on Android, "Brisbane" is typed and Create is tapped, and before it is saved the Settings tab is tapped
- **THEN** once it is saved, back on the Groups tab, New Group has closed, and the Groups root screen has "Brisbane"

### Requirement: GROUPS-9.1 A new group's IDs and only member

WHEN a group is created, the mobile app SHALL give it a new group ID, and add you as its only member: a new member ID, with your user ID as the user ID, and as the name the name at the time Create was tapped or Return was pressed; the group ID and the member ID are both lowercase version 4 UUIDs, different from every other ID in the local data, so the member ID is not your personal participant ID either.

#### Scenario: creating the first group

- **WHEN** the name is "Taylor", and "Brisbane" is created
- **THEN** Brisbane has only one member, named "Taylor", whose user ID is your user ID; the group ID and the member ID are both lowercase version 4 UUIDs, different from each other, and also different from your user ID, personal space ID and personal participant ID

#### Scenario: creating another after a rename

- **WHEN** after "Brisbane" is created, the name is changed to "Sam", and then "Tokyo" is created
- **THEN** the name of Tokyo's only member is "Sam", and its user ID is the same as Brisbane's member's; Tokyo's group ID and member ID are both different from Brisbane's

### Requirement: GROUPS-10.1 Tapping Create before a name is saved only shows an alert

IF the user taps Create or presses Return in New Group before a name has been saved, THEN the mobile app SHALL not create a group, and show the same "Username Required" alert as when "Add group" is tapped (GROUPS-4.1); when "Go to Settings" is tapped, it closes New Group and switches to the Settings tab's root screen, and when "Cancel" is tapped, it stays on New Group and keeps what was typed.

#### Scenario: opening New Group by URL

- **WHEN** on the app's first launch, it is opened with `/groups/new`, "Brisbane" is typed, and Create is tapped
- **THEN** "Username Required" shows with the message "Please set your username in Settings before creating a group." and the buttons "Cancel" and "Go to Settings", and no group is created

#### Scenario: tapping Cancel

- **WHEN** on the app's first launch, it is opened with `/groups/new`, "Brisbane" is typed, Create is tapped, and "Cancel" is tapped in the alert
- **THEN** New Group stays open, and the name field is "Brisbane"

#### Scenario: tapping Go to Settings

- **WHEN** on the app's first launch, it is opened with `/groups/new`, "Brisbane" is typed, Create is tapped, and "Go to Settings" is tapped in the alert
- **THEN** New Group closes, the Settings tab is selected, showing the Settings root screen; the Groups tab has no groups

### Requirement: GROUPS-11.1 Locks New Group while a group is being created

WHILE a group is being created, the mobile app SHALL disable Cancel and Create, make the name field not editable, not create the group again when Create is tapped or Return is pressed again, and not let New Group close because it is swiped down or Android's back button is pressed, until it is saved or cannot be saved.

#### Scenario: while the group is being created

- **WHEN** "Brisbane" is typed and Create is tapped, and it has not been saved yet
- **THEN** Cancel and Create are both disabled, the name field is not editable, and New Group stays open; once it is saved, New Group closes, and "Brisbane" has been added

#### Scenario: tapping two times in a row

- **WHEN** after "Brisbane" is typed, Create is tapped two times in a row, the second time before it is saved
- **THEN** only one "Brisbane" has been created

#### Scenario: pressing Return while the group is being created

- **WHEN** "Brisbane" is typed and Create is tapped, and before it is saved, Return is pressed in the name field
- **THEN** only one "Brisbane" has been created

#### Scenario: swiping down or pressing the back button

- **WHEN** before it is saved, New Group is swiped down, or the back button is pressed on Android
- **THEN** New Group does not close; only once it is saved does it close, going back to the Groups root screen, with the Groups tab still selected

#### Scenario: after it cannot be saved

- **WHEN** after it cannot be saved
- **THEN** Cancel, Create and the name field can all be used again

### Requirement: GROUPS-12.1 Shows an alert when it cannot be saved

IF the group or its member cannot be saved to the local data, THEN the mobile app SHALL show an alert with the title "Unable to Create Group" and the message "Your group could not be saved. Please try again.", keep New Group open with what was typed, and leave the local data as it was before Create was tapped, with none of this attempt's group or member left.

#### Scenario: cannot be written

- **WHEN** while the database cannot be written to, "Brisbane" is typed and Create is tapped
- **THEN** "Unable to Create Group" shows with the message "Your group could not be saved. Please try again.", New Group stays open, the name field is "Brisbane", and Create can be tapped again; the local data is the same as before Create was tapped

#### Scenario: failing partway

- **WHEN** one of the writes when creating fails, and the writes before it all succeeded, whichever write it is
- **THEN** "Unable to Create Group" shows with the message "Your group could not be saved. Please try again.", and the local data is the same as before Create was tapped

#### Scenario: trying again

- **WHEN** after "Brisbane" was typed and Create failed because the database could not be written to, the database recovers, and Create is tapped once more
- **THEN** New Group closes, and only one "Brisbane" has been created

#### Scenario: canceling after a failure

- **WHEN** after "Brisbane" was typed and Create failed because the database could not be written to, Cancel is tapped
- **THEN** New Group closes, and there are no groups

### Requirement: GROUPS-13.1 Does not create a group when Cancel is tapped, the form is swiped down or the back button is pressed

WHEN no group is being created, and the user taps Cancel in New Group, swipes it down or presses Android's back button, the mobile app SHALL close New Group, go back to the Groups root screen, and not create a group.

#### Scenario: tapping Cancel

- **WHEN** after "Brisbane" is typed, Cancel is tapped
- **THEN** New Group closes, and there are no groups; when "Add group" is tapped again, the name field is empty

#### Scenario: swiping down

- **WHEN** on iOS, after "Brisbane" is typed, New Group is swiped down
- **THEN** New Group closes, and there are no groups

#### Scenario: pressing Android's back button

- **WHEN** on Android, after "Brisbane" is typed, the back button is pressed
- **THEN** New Group closes, the Groups tab is still selected, and there are no groups

### Requirement: GROUPS-14.1 The URLs of New Group and of a group's screen

The mobile app SHALL use the URL `/groups/new` for New Group opened on the Groups root screen, and `/groups/<group ID>` for that group's screen on the Groups tab.

#### Scenario: opening New Group

- **WHEN** "Add group" is tapped on the Groups root screen to open New Group
- **THEN** the current URL is `/groups/new`

#### Scenario: opening New Group by URL

- **WHEN** after a name has been saved, the app is opened with `/groups/new`, and then Cancel is tapped
- **THEN** when it opens, the Groups tab is selected, and New Group covers the Groups root screen; after Cancel, the Groups root screen shows, and the URL is `/groups`

#### Scenario: opening New Group by URL and then creating

- **WHEN** after a name has been saved, the app is opened with `/groups/new`, and "Brisbane" is created
- **THEN** the Groups root screen shows, listing Brisbane

#### Scenario: opening a group

- **WHEN** "Open Brisbane" is tapped
- **THEN** the current URL is `/groups/` followed by Brisbane's group ID

#### Scenario: opening a group by URL

- **WHEN** the app is opened with `/groups/` followed by Brisbane's group ID
- **THEN** the Groups tab is selected, and the Groups tab's stack, from bottom to top, is the "Groups" root screen and "Brisbane"

### Requirement: GROUPS-15.1 Tapping a card opens the group's screen

WHEN the user taps a group's card, the mobile app SHALL push this group's screen on the Groups tab, with the group's name as the large title (GROUPS-100.1), and the tab bar still has Groups selected.

#### Scenario: tapping a card

- **WHEN** while there are Brisbane and Tokyo, "Open Tokyo" is tapped
- **THEN** the tab bar still has Groups selected, and the Groups tab's stack, from bottom to top, is the "Groups" root screen and "Tokyo"

#### Scenario: groups with the same name

- **WHEN** while there are two "Trip" groups, the second card is tapped
- **THEN** what is pushed is the screen of the Trip created later, and the URL has its group ID

#### Scenario: going back

- **WHEN** the user goes back from the group's screen, or presses the back button on Android
- **THEN** the Groups root screen shows again, and the tab bar still has Groups selected

### Requirement: GROUPS-16.1 Keeps groups and members after a relaunch

WHEN the app is relaunched, the mobile app SHALL keep every group, the order they were created in, and every member.

#### Scenario: relaunching

- **WHEN** after "Brisbane" and "Tokyo" are created in that order, the app is relaunched
- **THEN** the Groups root screen, from top to bottom, is Brisbane, Tokyo; each of the two groups has the ID and the name it had before the relaunch, and you as its only member, with the member ID you had in it before the relaunch

### Requirement: GROUPS-17.2 A group name has no length limit, and can be a duplicate

The mobile app SHALL let a group name be of any length, and also be the same as another group's name; when the event a shared ledger's name is written into is too large, it is not saved (SYNC-27.3).

#### Scenario: a very long name

- **WHEN** 300 "a" are typed one by one, and Create is tapped
- **THEN** the saved name is 300 "a"

#### Scenario: groups with the same name

- **WHEN** after "Trip" is created, another "Trip" is created
- **THEN** the Groups root screen has two "Trip" cards

### Requirement: GROUPS-18.2 The group name on a card takes only one line

The mobile app SHALL show the group's name on the group's card in only one line, its end fading out with a gradient when it does not fit (SHELL-68.1); the card's accessibility label is still the one of GROUPS-2.2, with the full name.

#### Scenario: a very long name

- **WHEN** a group whose name is 300 "a" is created
- **THEN** the name on the card takes only one line, the part that does not fit is not shown, and there is no "…"; the card's accessibility label is "Open " followed by the full 300 "a"

### Requirement: GROUPS-19.1 The name field's keyboard

The mobile app SHALL make the keyboard of New Group's name field capitalize the start of each word automatically, not autocorrect, and use the Done key as the Return key. Its counterpart for the name forms and Members' name field: GROUPS-45.2.

#### Scenario: typing a name

- **WHEN** New Group is opened, and "teh trip" is typed on the phone's keyboard
- **THEN** the name field is "Teh Trip": the start of each word is capitalized, and "teh" was not corrected to "the"; the keyboard's Return key is the Done key

### Requirement: GROUPS-20.2 A group's screen shows a message when there are no expenses

WHILE the group has no expenses that are not in the trash, the mobile app SHALL show "No expenses in this group yet." on the group's screen.

#### Scenario: a newly created group

- **WHEN** after "Brisbane" is created, "Open Brisbane" is tapped
- **THEN** the group's screen shows "No expenses in this group yet."

#### Scenario: the only expense moved to the trash

- **WHEN** while Brisbane has only Dinner, Dinner is moved to the trash on Brisbane's screen (LEDGER-71.4)
- **THEN** Brisbane's screen has no cards, and shows "No expenses in this group yet."

### Requirement: GROUPS-21.1 Shows "Group not found." when the group cannot be found

IF the ID in the URL of a group's screen is not the group ID of any group, THEN the mobile app SHALL give this screen the title "Group Details", show only "Group not found.", and have no "Group actions" menu in the header; when a group that exists is opened, it SHALL not show "Group not found." from when the screen is pushed until the group has been read.

#### Scenario: a group that does not exist

- **WHEN** the app is opened with `/groups/00000000-0000-4000-8000-000000000000`
- **THEN** the Groups tab is selected, the title is "Group Details", and "Group not found." shows, with no "No expenses in this group yet." and no "Group actions" menu

#### Scenario: a group that exists

- **WHEN** "Open Brisbane" is tapped
- **THEN** the pushed screen does not show "Group not found." at first, nor after Brisbane has been read

### Requirement: GROUPS-22.4 The Group actions menu on a group's screen

The mobile app SHALL put a menu with the accessibility label "Group actions" in the header of a group's screen (SHELL-47.2, SHELL-48.3): for an unarchived group, it is "Members", "Rename Group", "Categories" and "Deleted Expenses", in that order, and for an archived group, "Members", "Categories" and "Deleted Expenses", in that order (GROUPS-174.2).

#### Scenario: iOS

- **WHEN** Brisbane's screen is opened on iOS
- **THEN** on the right of the header is a menu with the icon `ellipsis.circle` and the accessibility label "Group actions", listing "Members", "Rename Group", "Categories" and "Deleted Expenses" in that order

#### Scenario: Android

- **WHEN** on Android, "Group actions" is tapped on Brisbane's screen
- **THEN** a list dialog with the title "Group actions" pops up, with the four rows "Members", "Rename Group", "Categories" and "Deleted Expenses" in that order, and "Cancel" last

#### Scenario: an archived group

- **WHEN** after Brisbane is archived, its screen is opened on iOS, or its "Group actions" is tapped on Android
- **THEN** the iOS menu lists "Members", "Categories" and "Deleted Expenses" in that order; the Android list dialog is these three rows and "Cancel", in that order

### Requirement: GROUPS-225.1 The hint to invite somebody

WHEN the screen of a group of your own with nobody else in it is in front (ledger's LEDGER-670.2) and has come to rest, and this hint has not shown yet (ledger's LEDGER-672.3), the mobile app SHALL show beside "Group actions" (GROUPS-22.4) the hint "To invite someone, open this menu, then tap Members." ("想邀請別人一起記，打開這個選單，再點「成員」。"). A group of your own is one that is neither archived, nor a shared ledger, nor a read-only copy (sync's SYNC-302.1); its former members are nobody in it. It is one hint for all groups.

#### Scenario: a new group

- **WHEN** Brisbane and Tokyo have only you in them, no hint has shown, and Brisbane's screen is opened, and is still moving into its place; it has come to rest; and Tokyo's screen is opened
- **THEN** no hint shows; "To invite someone, open this menu, then tap Members." shows beside "Group actions"; and none shows on Tokyo's screen

#### Scenario: Traditional Chinese

- **WHEN** the same, with the interface in Traditional Chinese
- **THEN** the hint on Brisbane's screen is "想邀請別人一起記，打開這個選單，再點「成員」。"

#### Scenario: no group to invite somebody to first

- **WHEN** the hint has not shown, and the screen of a group is opened: Brisbane, in which Casey is too; Tokyo, which has only you in it and is archived; Osaka, a shared ledger with only you in it; or Kyoto, a read-only copy with only you in it
- **THEN** no hint shows on any of them

#### Scenario: somebody who left

- **WHEN** the hint has not shown, Casey was removed from Brisbane, which then has only you in it, and its screen is opened
- **THEN** "To invite someone, open this menu, then tap Members." shows

### Requirement: GROUPS-23.2 Opening and closing Members

WHEN the user chooses "Members" in Group actions, the mobile app SHALL open Members, which rises from the bottom of the screen and covers the group's screen, with the title "Members" and only the cancel "Close" in the header (SHELL-47.2, SHELL-48.3); when removing is not in progress and Members' name field is not saving either, tapping Close, swiping Members down or pressing Android's back button SHALL close Members and go back to the group's screen.

#### Scenario: opening

- **WHEN** "Members" is chosen in Group actions on Brisbane's screen
- **THEN** Members rises from the bottom and covers Brisbane's screen, with the title "Members" and only "Close" in the header; the Groups tab is still selected

#### Scenario: tapping Close

- **WHEN** "Close" is tapped on Brisbane's Members
- **THEN** Members closes, and Brisbane's screen shows

#### Scenario: swiping down or pressing the back button

- **WHEN** on iOS, Brisbane's Members is swiped down, or on Android, the back button is pressed
- **THEN** Members closes, and Brisbane's screen shows

### Requirement: GROUPS-24.5 An unarchived group's Members lists the members

The mobile app SHALL list, on an unarchived group's Members, each member of the group from top to bottom in the order they joined, with those removed and then added back last; each member's row is a button with the role button and a "›" on the right: your row is your member's name followed by " (You)", and so is its accessibility label; someone else's row is their name, and its accessibility label is their name; for someone else in a shared ledger who has a phone, the row also shows its second line, and its accessibility label is their name, a comma, a space and the second line, for example "Casey, Joined", so every member can see who has joined with their own phone: when the time they last synced is not known (sync's SYNC-320.1), the second line is "Joined"; when it is known, it is "Last synced today" when that time's date in the phone's time zone is not earlier than today, and "Last synced " followed by that date when it is earlier than today, in the date format of the phone's region (LEDGER-30.3), for example "Casey, Last synced Oct 27, 2026", so it can also be seen whose phone has not synced for a long time; your row and the rows of members with no phone have no second line; the last row is a button with the role button and the accessibility label "Add Member", and there is no such row in the case of GROUPS-105.2.

#### Scenario: only you

- **WHEN** the name is "Taylor", and after "Brisbane" is created, its Members is opened
- **THEN** from top to bottom are "Taylor (You)" and "Add Member"; the "Taylor (You)" row has a "›" on the right, and is a button with the accessibility label "Taylor (You)"

#### Scenario: three members

- **WHEN** the name is "Taylor", and "Casey" and "Blake" are added to Brisbane, in that order, on its Members
- **THEN** from top to bottom are "Taylor (You)", "Casey", "Blake" and "Add Member"; the two rows of Casey and Blake have a "›" on the right, and are buttons with the accessibility labels "Casey" and "Blake" respectively

#### Scenario: a member with a phone

- **WHEN** the name is "Taylor", Brisbane, with Casey and Blake, is a shared ledger, the roster has another phone's entry representing Casey (sync's SYNC-251.2), and its Members is opened
- **THEN** Casey's row shows "Casey" and "Joined", and is a button with the accessibility label "Casey, Joined"; Blake's row has no "Joined"; your row is still "Taylor (You)", with no "Joined"

#### Scenario: the time last synced is known

- **WHEN** the phone is in Taipei, and today is `2026-10-30`; while Brisbane's Members is open, the time Casey last synced is learned to be `2026-10-27T04:00:00Z` (sync's SYNC-320.1)
- **THEN** Casey's row shows "Casey" and "Last synced Oct 27, 2026", and is a button with the accessibility label "Casey, Last synced Oct 27, 2026", still with a "›" on the right, and tapping it still pops up their menu (GROUPS-25.4)

#### Scenario: today

- **WHEN** the phone is in Taipei, today is `2026-10-30`, and the time Casey last synced is `2026-10-30T04:00:00Z`; or `2026-10-29T16:00:00Z`, which is 0:00 today in Taipei; or `2026-10-30T16:30:00Z`, which is already tomorrow in Taipei
- **THEN** in each case, Casey's row shows "Last synced today", with the accessibility label "Casey, Last synced today"

#### Scenario: the last millisecond of yesterday

- **WHEN** the phone is in Taipei, today is `2026-10-30`, and the time Casey last synced is `2026-10-29T15:59:59.999Z`
- **THEN** Casey's row shows "Last synced Oct 29, 2026"

#### Scenario: you and members with no phone

- **WHEN** the name is "Taylor", Brisbane, with Casey and Blake, is a shared ledger whose roster has another phone's entry representing Casey and none representing Blake, and the time Casey last synced is learned while Brisbane's Members is open
- **THEN** your row is still "Taylor (You)", and Blake's row is still "Blake", both with no second line

### Requirement: GROUPS-25.4 Tapping a member's row on an unarchived group's Members pops up their menu

WHEN the user taps a member's row on an unarchived group's Members, the mobile app SHALL pop up a menu whose title is this member's name: someone else's menu has the message "If removed, their historical payments and shares will be retained." and "Rename", "Remove from Group" and "Cancel", in that order, and a member another phone represents has this menu too; your menu has no message and has "Rename" and "Cancel", in that order, and when the group is a shared ledger, "Rename", "Leave Group" and "Cancel", in that order. On iOS the menu is an action sheet, with "Remove from Group" and "Leave Group" in the destructive style; on Android the menu is a dialog. Tapping Cancel closes the menu and changes nothing; so does pressing the back button or tapping outside the dialog on Android.

#### Scenario: iOS

- **WHEN** on iOS, "Blake" is tapped on Members
- **THEN** an action sheet pops up with the title "Blake" and the message "If removed, their historical payments and shares will be retained.", with "Rename", a destructive "Remove from Group" and "Cancel", in that order

#### Scenario: Android

- **WHEN** on Android, "Blake" is tapped on Members
- **THEN** a dialog pops up with the title "Blake" and the message "If removed, their historical payments and shares will be retained.", with "Rename", "Remove from Group" and "Cancel", in that order

#### Scenario: your menu

- **WHEN** the name is "Taylor", Brisbane is not yet a shared ledger, and "Taylor (You)" is tapped on Members
- **THEN** a menu pops up with the title "Taylor" and no message, with "Rename" and "Cancel", in that order

#### Scenario: your menu in a shared ledger

- **WHEN** Brisbane is a shared ledger, and "Taylor (You)" is tapped on Members
- **THEN** on iOS, an action sheet pops up with the title "Taylor" and no message, with "Rename", a destructive "Leave Group" and "Cancel", in that order; on Android, it is a dialog with the buttons "Rename", "Leave Group" and "Cancel"

#### Scenario: the menu of a member with a phone

- **WHEN** Brisbane is a shared ledger, the roster has another phone's entry representing Casey, and Casey's row is tapped on Members
- **THEN** a menu pops up with the title "Casey" and the message "If removed, their historical payments and shares will be retained.", with "Rename", "Remove from Group" and "Cancel", in that order

#### Scenario: tapping Cancel

- **WHEN** "Cancel" is tapped in Blake's menu on Brisbane's Members
- **THEN** the menu closes, Members still lists Blake, and Brisbane's members have not changed

#### Scenario: dismissing it on Android

- **WHEN** on Android, while Blake's dialog is open on Brisbane's Members, the back button is pressed, or outside the dialog is tapped
- **THEN** the dialog closes, Members still lists Blake, and Brisbane's members have not changed

### Requirement: GROUPS-26.2 Choosing Remove from Group removes the member from the group

WHEN the user chooses "Remove from Group" in the menu of someone else whom no other phone represents, the mobile app SHALL remove them from the group at once, without asking for another confirmation, and once it is saved, Members does not list them anymore, offline too; for a member another phone represents, the removal is first confirmed as GROUPS-150.1 says, and then made online.

#### Scenario: removing

- **WHEN** Brisbane has Taylor, Blake and Casey, and "Remove from Group" is chosen in Blake's menu
- **THEN** no other alert shows; Members, from top to bottom, is "Taylor (You)", "Casey" and "Add Member"; Brisbane's members are Taylor and Casey

#### Scenario: relaunching

- **WHEN** Brisbane has Taylor, Blake and Casey, and after Blake is removed, the app is relaunched
- **THEN** Brisbane's members are still Taylor and Casey

### Requirement: GROUPS-27.3 Locks Members while removing is in progress

WHILE removing a member is in progress, the mobile app SHALL disable Close, make "Add Member" and every row outside the notification section (GROUPS-215.1) impossible to tap, have the text typed in the name field not change the name and Return not add a member, and not let Members close because it is swiped down or Android's back button is pressed, until it is saved or cannot be saved.

#### Scenario: while removing is in progress

- **WHEN** "Remove from Group" is chosen in Blake's menu, and it has not been saved yet
- **THEN** Close is disabled; tapping "Casey" or "Taylor (You)" pops up no menu, and tapping "Add Member" brings up no name field; Members stays open; once it is saved, Blake is gone, and Close can be tapped again

#### Scenario: swiping down or pressing the back button

- **WHEN** before it is saved, Members is swiped down, or the back button is pressed on Android
- **THEN** Members does not close

#### Scenario: while the name field is open

- **WHEN** Blake is removed while the name field holds "Dana", and before it is saved, Return is pressed in the name field
- **THEN** Dana is not added; once it is saved, Blake is gone, and the name field is still "Dana"

#### Scenario: tapping a request

- **WHEN** "Requests" on Members has Dana's row; "Remove from Group" is chosen in Blake's menu, and before it is saved, Dana's row is tapped
- **THEN** no menu pops up, neither then nor once Blake is gone; tapped again after that, Dana's row pops up the menu with the title "Dana"

#### Scenario: after it cannot be saved

- **WHEN** after the removal cannot be saved
- **THEN** Close, every row and "Add Member" can all be tapped again

### Requirement: GROUPS-28.1 Shows an alert when a removal cannot be saved

IF the removal cannot be saved to the local data, THEN the mobile app SHALL show an alert with the title "Unable to Remove Member" and the message "The member could not be removed. Please try again.", Members still lists this member, and the local data stays as it was before Remove from Group was chosen.

#### Scenario: cannot be written

- **WHEN** while the database cannot be written to, "Remove from Group" is chosen in Blake's menu
- **THEN** "Unable to Remove Member" shows with the message "The member could not be removed. Please try again.", Members still lists Blake, and the local data is the same as before the removal

#### Scenario: failing partway

- **WHEN** one of the writes when removing fails, and the writes before it all succeeded, whichever write it is
- **THEN** "Unable to Remove Member" shows with the message "The member could not be removed. Please try again.", and the local data is the same as before the removal

#### Scenario: trying again

- **WHEN** after "Remove from Group" in Blake's menu failed because the database could not be written to, the database recovers, and "Remove from Group" is chosen in Blake's menu once more
- **THEN** Members does not list Blake anymore

### Requirement: GROUPS-29.2 Tapping Add Member adds a row with a name field

WHEN the user taps "Add Member" on an unarchived group's Members, the mobile app SHALL open no new screen, but replace the "Add Member" row with a name field, give it focus and open the keyboard: the name field's accessibility label is "Member name", and when it opens, it is empty and shows "Enter member name"; when the name field loses focus, for example when the keyboard is dismissed or a member's row is tapped, the name field and the name in it both stay, and tapping a member's row while the name field is open pops up their menu on the first tap (GROUPS-25.4); when Members closes, a name in the name field that has not been added is not saved.

#### Scenario: tapping Add Member

- **WHEN** "Add Member" is tapped on Brisbane's Members
- **THEN** no new screen opens, and Members is still on top; the "Add Member" row becomes an empty name field, showing "Enter member name", which already has focus

#### Scenario: dismissing the keyboard

- **WHEN** the keyboard is dismissed while the name field holds "Blake"
- **THEN** the name field is still at the bottom, and is still "Blake"

#### Scenario: tapping a member's row

- **WHEN** while the name field holds "Dana" and the keyboard is open, "Blake" is tapped
- **THEN** Blake's menu pops up on the first tap; after Cancel, the name field is still "Dana"

#### Scenario: closing Members before adding

- **WHEN** Brisbane has only Taylor, and after "Blake" is typed in the name field on Brisbane's Members, Members' "Close" is tapped
- **THEN** Members closes, and Brisbane's members are still only Taylor

### Requirement: GROUPS-30.2 Pressing Return while the name is blank closes the name field

WHEN the user presses Return in Members' name field, and the name is empty once trimmed, the mobile app SHALL add no member, close the name field and the keyboard, and that row is "Add Member" again.

#### Scenario: empty or only spaces

- **WHEN** the name field is empty, or only "   ", and Return is pressed
- **THEN** no member is added; the name field closes, and the last row is "Add Member" again

### Requirement: GROUPS-31.4 Pressing Return adds a new member

WHEN the user presses Return in Members' name field, and the name is not empty once trimmed, and is not the same name as any of the group's members or any of this group's former members, the mobile app SHALL add a new member to the group with the trimmed name, and once it is saved, list them last among the members, and clear the name field, which keeps focus and stays at the bottom of the member list, so the next one can be added straight away; there is no limit on the name's length, and for a group that is not yet a shared ledger, no limit on the number of members either. For the number of people in a shared ledger, see GROUPS-105.2, and for when the event the name is written into is too large, see SYNC-27.3.

#### Scenario: trimming

- **WHEN** " Blake " is typed in Brisbane's name field, and Return is pressed
- **THEN** Members, from top to bottom, is "Taylor (You)", "Blake" and an empty name field, which still has focus; the saved name is "Blake"

#### Scenario: adding the next one straight away

- **WHEN** the name is "Taylor", Brisbane's only member is you, and right after "Blake" was added with Return in Brisbane's name field, "Casey" is typed, and Return is pressed
- **THEN** in order are "Taylor (You)", "Blake", "Casey" and an empty name field

#### Scenario: many members

- **WHEN** 30 members are added one by one to Brisbane, which is not yet a shared ledger
- **THEN** Brisbane has 31 members, in the order they were added

#### Scenario: a very long name

- **WHEN** 300 "a" are typed, and Return is pressed
- **THEN** the saved name is 300 "a"

#### Scenario: switching to another tab while saving is in progress

- **WHEN** on Android, "Blake" is typed in the name field and Return is pressed, and before it is saved the Settings tab is tapped
- **THEN** once it is saved, back on the Groups tab, Members lists Blake

### Requirement: GROUPS-32.1 The IDs of an added member

WHEN a new member is added to a group from Members, the mobile app SHALL give them a new member ID, and no user ID; the member ID is a lowercase version 4 UUID, different from every other ID in the local data.

#### Scenario: adding Blake

- **WHEN** "Blake" is added to Brisbane
- **THEN** Blake has no user ID; their member ID is a lowercase version 4 UUID, different from Brisbane's group ID, your member ID, your user ID, personal space ID and personal participant ID

#### Scenario: two groups both have Blake

- **WHEN** "Blake" is added to both Brisbane and Tokyo
- **THEN** the member IDs of the two Blakes are different

### Requirement: GROUPS-33.2 The same name as a member of the group is pointed out under the field

IF, when the user presses Return in Members' name field, the name is the same name as one of the group's members, or, when the user taps Save or presses Return in Rename Member, the name is the same name as another member of the group, THEN the mobile app SHALL not save, not close the name field nor Rename Member, and show no alert, but keep what was typed, show "A member with this name already exists." under the name field and have the screen reader read it out, until the name is changed; you count as a member of the group too.

#### Scenario: the same name as someone else

- **WHEN** Brisbane has Taylor and Blake, " blake " is typed in the name field, and Return is pressed
- **THEN** the name field is still " blake ", "A member with this name already exists." shows below it, the screen reader reads it out, and there is no alert; Brisbane still has only Taylor and Blake

#### Scenario: your name

- **WHEN** your name is "Taylor", "TAYLOR" is typed in the name field, and Return is pressed
- **THEN** "A member with this name already exists." shows under the name field, and no member is added

#### Scenario: changing to someone else's name

- **WHEN** Brisbane has Taylor, Blake and Casey, and on Casey's Rename Member the name is changed to " blake ", and Save is tapped or Return is pressed
- **THEN** Rename Member stays open, and "A member with this name already exists." shows under the name field; Casey's name has not changed

#### Scenario: changing the name

- **WHEN** after "A member with this name already exists." appears, the name is changed to "Blake K."
- **THEN** "A member with this name already exists." goes away

#### Scenario: the same name as a member and a former member at once

- **WHEN** after Blake is removed, Casey is renamed "Blake", and then "blake" is typed in the name field, and Return is pressed
- **THEN** "A member with this name already exists." shows under the name field, and the app does not ask whether to add them back

### Requirement: GROUPS-34.4 Asks whether to add a former member back when the name is the same as theirs

IF, when the user presses Return in Members' name field, the name is not the same name as any of the group's members, but is the same name as a former member of this group, THEN the mobile app SHALL not save yet, and show an alert with the title "Add <former member's name> Back?", the message "<former member's name> was in this group before. Adding them back reconnects their past payments and shares." and the options "Cancel" and "Add Back", asking about the one removed most recently when more than one former member has the same name: when Add Back is tapped, it brings them back to the group, with their original member ID and name, and once it is saved, lists them last among the members and clears the name field, which keeps focus, and the name field closes when GROUPS-105.2 says it does; when Cancel is tapped, the name field keeps what was typed, and so it does when the back button is pressed or outside the alert is tapped on Android.

#### Scenario: adding back

- **WHEN** Brisbane has Taylor, Blake and Casey, and after Blake is removed, "blake" is typed in the name field, Return is pressed, and then "Add Back" is tapped
- **THEN** first an alert shows with the title "Add Blake Back?" and the message "Blake was in this group before. Adding them back reconnects their past payments and shares."; after Add Back, Members, from top to bottom, is "Taylor (You)", "Casey", "Blake" and an empty name field; Blake's member ID is the same as before the removal, and the name is "Blake"

#### Scenario: tapping Cancel

- **WHEN** Brisbane has Taylor, Blake and Casey, and after Blake is removed, "blake" is typed in the name field, Return is pressed, and "Cancel" is tapped in "Add Blake Back?"
- **THEN** the name field is still "blake" and can be edited; Brisbane's members are Taylor and Casey

#### Scenario: dismissing it on Android

- **WHEN** on Android, Brisbane has Taylor, Blake and Casey, and after Blake is removed, "blake" is typed in the name field and Return is pressed; while "Add Blake Back?" is open, the back button is pressed, or outside the alert is tapped
- **THEN** the alert closes, and the name field is still "blake"; Brisbane's members are Taylor and Casey

#### Scenario: more than one former member with the same name

- **WHEN** after Blake is removed, Casey is renamed "BLAKE" and then removed, and then "blake" is typed in the name field, Return is pressed, and then "Add Back" is tapped
- **THEN** the alert's title is "Add BLAKE Back?"; the one who comes back to Brisbane is the original Casey, with the same member ID as before the removal and the name "BLAKE"; the original Blake is still a former member

#### Scenario: the one removed last joined earlier

- **WHEN** Blake and Casey are added to Brisbane in that order, and after Casey is removed, Blake is renamed "casey" and then removed, and then "Casey" is typed in the name field, Return is pressed, and then "Add Back" is tapped
- **THEN** the alert's title is "Add casey Back?"; the one who comes back to Brisbane is the original Blake, with the same member ID as before the removal and the name "casey"; the original Casey is still a former member

#### Scenario: after a relaunch

- **WHEN** after Blake is removed and the app is relaunched, "Blake" is typed in the name field, Return is pressed, and then "Add Back" is tapped
- **THEN** Blake comes back to Brisbane, with the same member ID as before the removal

#### Scenario: another group's former member

- **WHEN** after "Blake" is removed in Tokyo, "Blake" is typed in Brisbane's name field, and Return is pressed
- **THEN** the app does not ask whether to add them back, and a new Blake is added to Brisbane, with a member ID different from Tokyo's Blake

### Requirement: GROUPS-35.2 Shows an alert when adding cannot be saved

IF a new member, or a former member added back when Add Back is tapped, cannot be saved to the local data, THEN the mobile app SHALL show an alert with the title "Unable to Add Member" and the message "The member could not be saved. Please try again.", the name field keeps what was typed, and the local data stays as it was before the tap or press.

#### Scenario: cannot be written

- **WHEN** while the database cannot be written to, "Blake" is typed in the name field and Return is pressed
- **THEN** "Unable to Add Member" shows with the message "The member could not be saved. Please try again.", and the name field is still "Blake" and can be edited; the local data is the same as before Return was pressed

#### Scenario: failing partway

- **WHEN** one of the writes when adding fails, and the writes before it all succeeded, whichever write it is
- **THEN** "Unable to Add Member" shows with the message "The member could not be saved. Please try again.", and the local data is the same as before Return was pressed

#### Scenario: cannot be written when adding back

- **WHEN** while the database cannot be written to, "Add Back" is tapped in "Add Blake Back?"
- **THEN** "Unable to Add Member" shows with the message "The member could not be saved. Please try again.", the name field is still "Blake", and Blake is still a former member

#### Scenario: trying again

- **WHEN** after "Blake" was typed in the name field and Return failed because the database could not be written to, the database recovers, and Return is pressed once more
- **THEN** Brisbane has only one Blake more

### Requirement: GROUPS-36.1 Opening Rename Member

WHEN the user chooses "Rename" in a member's menu, the mobile app SHALL open Rename Member, which rises from the bottom of the screen and covers Members, with the title "Rename Member", the cancel "Cancel" and the confirm "Save" in the header (SHELL-47.2, SHELL-48.3), and only the name field as its content: the name field's accessibility label is "Member name", and when Rename Member opens, it holds this member's current name and has focus, and when cleared, it shows "Enter member name".

#### Scenario: opening

- **WHEN** "Blake" is tapped on Members, and "Rename" is chosen
- **THEN** Rename Member rises from the bottom and covers Members, with the title "Rename Member", and in the header the cancel is "Cancel" and the confirm is "Save"; the name field is "Blake" and already has focus

#### Scenario: your name

- **WHEN** the name is "Taylor", "Taylor (You)" is tapped on Members, and "Rename" is chosen
- **THEN** Rename Member's name field is "Taylor"

#### Scenario: clearing the name

- **WHEN** the name is cleared on Blake's Rename Member
- **THEN** the name field shows "Enter member name"

### Requirement: GROUPS-37.1 Disables Save while the name is unchanged or blank

WHILE the name in Rename Member or Rename Group is empty once trimmed, or exactly the same as the name when the form opened, the mobile app SHALL disable Save (SHELL-49.1), and not save when Return is pressed in the name field either.

#### Scenario: just opened

- **WHEN** Blake's Rename Member, or Brisbane's Rename Group, is opened
- **THEN** Save is disabled

#### Scenario: only spaces added

- **WHEN** on Blake's Rename Member, the name is changed to " Blake ", or cleared to "   "
- **THEN** Save is disabled, and pressing Return does not save

#### Scenario: only the case changed

- **WHEN** on Blake's Rename Member, the name is changed to "BLAKE"
- **THEN** Save can be tapped

### Requirement: GROUPS-38.1 Saves a member's new name when Save is tapped or Return is pressed

WHEN the user taps Save in Rename Member or presses Return in the name field, and Save is not disabled, and the name is not the same name as another member of the group, the mobile app SHALL change this member's name to the trimmed name, with their member ID and their place on Members unchanged, and once it is saved, close Rename Member and go back to Members.

#### Scenario: correcting a mistyped name

- **WHEN** Brisbane has Taylor, Blak and Casey, " Blake " is typed on Blak's Rename Member, and Save is tapped
- **THEN** Rename Member closes, and Members, from top to bottom, is "Taylor (You)", "Blake", "Casey" and "Add Member"; their member ID has not changed, and the saved name is "Blake"

#### Scenario: pressing Return

- **WHEN** "Casey Lee" is typed on Casey's Rename Member, and Return is pressed in the name field
- **THEN** Rename Member closes, and Casey's row is "Casey Lee"

#### Scenario: the same name as a former member

- **WHEN** after Blake is removed, "Blake" is typed on Casey's Rename Member, and Save is tapped
- **THEN** Casey's name is changed to "Blake"

#### Scenario: changing your name

- **WHEN** the name is "Taylor", "Sam" is typed on your Rename Member, and Save is tapped
- **THEN** Rename Member closes, and Members, from top to bottom, is "Sam (You)" and "Add Member"; your member ID and user ID in Brisbane have not changed

#### Scenario: relaunching

- **WHEN** after Blak is renamed "Blake", the app is relaunched
- **THEN** their name is still "Blake"

#### Scenario: switching to another tab while saving is in progress

- **WHEN** on Android, "Blake" is typed on Blak's Rename Member and Save is tapped, and before it is saved the Settings tab is tapped
- **THEN** once it is saved, back on the Groups tab, Rename Member has closed, and Members lists Blake

### Requirement: GROUPS-39.1 Shows an alert when a member's new name cannot be saved

IF a member's new name cannot be saved to the local data, THEN the mobile app SHALL show an alert with the title "Unable to Rename Member" and the message "The member could not be saved. Please try again.", keep Rename Member open with what was typed, and leave the local data as it was before the tap or press.

#### Scenario: cannot be written

- **WHEN** while the database cannot be written to, "Blake" is typed on Blak's Rename Member and Save is tapped
- **THEN** "Unable to Rename Member" shows with the message "The member could not be saved. Please try again.", Rename Member stays open, the name field is "Blake", and Save can be tapped again; the local data is the same as before Save was tapped, and their name is still "Blak"

#### Scenario: failing partway

- **WHEN** one of the writes when renaming fails, and the writes before it all succeeded, whichever write it is
- **THEN** "Unable to Rename Member" shows with the message "The member could not be saved. Please try again.", and the local data is the same as before Save was tapped

#### Scenario: trying again

- **WHEN** after "Blake" was typed on Blak's Rename Member and Save failed because the database could not be written to, the database recovers, and Save is tapped once more
- **THEN** Rename Member closes, and their name is "Blake"

### Requirement: GROUPS-40.4 Long-pressing the title or choosing Rename Group in Group actions opens Rename Group

WHEN the user long-presses the large title on an unarchived group's screen (GROUPS-100.1), or chooses "Rename Group" in Group actions, the mobile app SHALL open Rename Group, which rises from the bottom of the screen and covers the group's screen, with the title "Rename Group", the cancel "Cancel" and the confirm "Save" in the header (SHELL-47.2, SHELL-48.3), and as its content, from top to bottom, the section heading "Group Details", the one row "Name" in the section with its name field; the name field's accessibility label is "Group name", and when Rename Group opens, it holds the group's current name and has focus, and when cleared, it shows "Group name"; on an archived group, long-pressing the large title does nothing.

#### Scenario: long-pressing the title

- **WHEN** the large title "Brisbane" is long-pressed on Brisbane's screen
- **THEN** Rename Group rises from the bottom and covers Brisbane's screen, and the name field is "Brisbane" and already has focus

#### Scenario: opening from Group actions

- **WHEN** "Rename Group" is chosen in Group actions on Brisbane's screen
- **THEN** Rename Group rises from the bottom and covers Brisbane's screen, with the title "Rename Group", and in the header the cancel is "Cancel" and the confirm is "Save"; from top to bottom are "Group Details", "Name" and the name field, and the name field is "Brisbane" and already has focus

#### Scenario: an archived group

- **WHEN** after Brisbane is archived, its screen is opened, and the large title is long-pressed
- **THEN** Rename Group does not open

#### Scenario: clearing the name

- **WHEN** the name is cleared on Brisbane's Rename Group
- **THEN** the name field shows "Group name"

### Requirement: GROUPS-41.1 Saves a group's new name when Save is tapped or Return is pressed

WHEN the user taps Save in Rename Group or presses Return in the name field, and Save is not disabled, the mobile app SHALL change the group's name to the trimmed name, with the group ID, the members and the group's place on the Groups root screen unchanged, and once it is saved, close Rename Group and go back to the group's screen, and the screen's large title and this group's card on the Groups root screen both use the new name.

#### Scenario: renaming

- **WHEN** there are Trip and Paris, " Tokyo 2026 " is typed on Trip's Rename Group, and Save is tapped
- **THEN** Rename Group closes, and the large title of the group's screen is "Tokyo 2026"; back on the Groups root screen, from top to bottom are "Open Tokyo 2026" and "Open Paris"; the group ID and the members have not changed, and the saved name is "Tokyo 2026"

#### Scenario: pressing Return

- **WHEN** "Kyoto" is typed on Rename Group, and Return is pressed in the name field
- **THEN** Rename Group closes, and the large title of the group's screen is "Kyoto"

#### Scenario: relaunching

- **WHEN** after Trip is renamed "Tokyo 2026", the app is relaunched
- **THEN** the Groups root screen has "Open Tokyo 2026", and no Trip

#### Scenario: switching to another tab while saving is in progress

- **WHEN** on Android, "Tokyo" is typed on Trip's Rename Group and Save is tapped, and before it is saved the Settings tab is tapped
- **THEN** once it is saved, back on the Groups tab, Rename Group has closed, and the large title of the group's screen is "Tokyo"

### Requirement: GROUPS-42.1 Shows an alert when a group's new name cannot be saved

IF a group's new name cannot be saved to the local data, THEN the mobile app SHALL show an alert with the title "Unable to Rename Group" and the message "Your group could not be saved. Please try again.", keep Rename Group open with what was typed, and leave the local data as it was before the tap or press.

#### Scenario: cannot be written

- **WHEN** while the database cannot be written to, "Tokyo" is typed on Trip's Rename Group and Save is tapped
- **THEN** "Unable to Rename Group" shows with the message "Your group could not be saved. Please try again.", Rename Group stays open, the name field is "Tokyo", and Save can be tapped again; the local data is the same as before Save was tapped, and the group's name is still "Trip"

#### Scenario: failing partway

- **WHEN** one of the writes when renaming fails, and the writes before it all succeeded, whichever write it is
- **THEN** "Unable to Rename Group" shows with the message "Your group could not be saved. Please try again.", and the local data is the same as before Save was tapped

#### Scenario: trying again

- **WHEN** after "Tokyo" was typed on Trip's Rename Group and Save failed because the database could not be written to, the database recovers, and Save is tapped once more
- **THEN** Rename Group closes, and the group's name is "Tokyo"

### Requirement: GROUPS-43.2 Does not save when Cancel is tapped, the form is swiped down or the back button is pressed

WHEN saving is not in progress, and the user taps Cancel in a name form, swipes it down or presses Android's back button, the mobile app SHALL close this form without saving: from Rename Member back to Members, and from Rename Group back to the group's screen.

#### Scenario: Rename Member

- **WHEN** after "Blake K." is typed on Blake's Rename Member, Cancel is tapped
- **THEN** Rename Member closes, and Members is still "Blake"

#### Scenario: Rename Group

- **WHEN** after "Tokyo" is typed on Trip's Rename Group, Cancel is tapped
- **THEN** Rename Group closes, and the large title of the group's screen is still "Trip"

#### Scenario: swiping down or pressing the back button

- **WHEN** on iOS, a name form is swiped down, or on Android, the back button is pressed
- **THEN** the form closes, and nothing is saved

### Requirement: GROUPS-44.3 Locks the name forms and the name field while saving is in progress

WHILE a name form or Members' name field is saving, the mobile app SHALL not let the name be changed, and not save again or point anything out again when confirm is tapped or Return is pressed again; a name form also makes the name field not editable, disables its Cancel and confirm, and does not close because it is swiped down or Android's back button is pressed; Members' name field keeps focus and the keyboard while saving, and Members is locked as GROUPS-27.3 says; all of these last until it is saved or cannot be saved.

#### Scenario: while adding

- **WHEN** "Blake" is typed in Members' name field and Return is pressed, and it has not been saved yet
- **THEN** the name field is still "Blake", the keyboard stays open, and text typed now does not change the name; Close is disabled, and Members stays open; once it is saved, Blake has been added, the name field is cleared and the next one can be typed, and Close can be tapped again

#### Scenario: a request and "Invite with Link" while adding

- **WHEN** "Requests" on Members has Dana's row; "Evan" is typed in the name field and Return is pressed, and before it is saved, Dana's row and "Invite with Link" are tapped
- **THEN** no menu pops up and Invite does not open, neither then nor once Evan has been added; tapped again after that, Dana's row pops up the menu with the title "Dana", and "Invite with Link" opens Invite

#### Scenario: pressing two times in a row

- **WHEN** after "Blake" is typed in the name field, Return is pressed two times in a row, the second time before it is saved
- **THEN** only one Blake is added, and "A member with this name already exists." does not show

#### Scenario: while adding back

- **WHEN** "Add Back" is tapped in "Add Blake Back?", and it has not been saved yet
- **THEN** text typed does not change the name in the name field, and Close is disabled; pressing Return now does not ask again either; once it is saved, Blake is back in the group

#### Scenario: while renaming

- **WHEN** Save is tapped on Rename Member or Rename Group, and it has not been saved yet
- **THEN** Cancel and Save are both disabled, the name field is not editable, and the form stays open

#### Scenario: swiping down or pressing the back button

- **WHEN** before Members' name field, Rename Member or Rename Group has saved, Members or the name form is swiped down, or the back button is pressed on Android
- **THEN** none of them closes; only once it is saved does the name form close, and Members stays open

#### Scenario: after it cannot be saved

- **WHEN** after Members' name field, Rename Member or Rename Group cannot save
- **THEN** the name field, Close, Cancel and confirm can all be used again: the name can be changed, tapping Close or Cancel closes, and swiping down closes too

### Requirement: GROUPS-45.2 The keyboard of the name forms and the name field

The mobile app SHALL make the keyboard of the name forms and of Members' name field capitalize the start of each word automatically, not autocorrect, and use the Done key as the Return key. Its counterpart for New Group's name field: GROUPS-19.1.

#### Scenario: typing a name

- **WHEN** on Members' name field, Rename Member or Rename Group, "teh trip" is typed on the phone's keyboard
- **THEN** the name field is "Teh Trip": the start of each word is capitalized, and "teh" was not corrected to "the"; the keyboard's Return key is the Done key

### Requirement: GROUPS-46.1 Your name in a group is separate from your name

The mobile app SHALL keep your name and your member's name in each group independent of each other: saving a new name in Settings (SHELL-18.1) changes none of your member names in any group, and only groups created afterwards use the new name (GROUPS-9.1); changing your name in a group on Rename Member changes neither your name nor your member names in other groups.

#### Scenario: renaming in Settings

- **WHEN** the name is "Taylor", and after "Brisbane" is created, the name is changed to "Sam" in Settings
- **THEN** your member's name in Brisbane is still "Taylor", and Members has "Taylor (You)"

#### Scenario: changing your name in a group

- **WHEN** the name is "Taylor", and after "Brisbane" and "Tokyo" are created, your name is changed to "Sam" on Brisbane's Members
- **THEN** your name is still "Taylor", and your member's name in Tokyo is still "Taylor" too

### Requirement: GROUPS-47.1 (e2e) Swiping a group's card left reveals Archive

WHEN the user swipes a group's card left on the Groups root screen, the mobile app SHALL reveal a button showing "Archive" on the right of the card, with the accessibility label "Archive <group name>".

#### Scenario: swiping left

- **WHEN** Brisbane's card is swiped left on the Groups root screen
- **THEN** "Archive" is revealed on the right of the card, with the accessibility label "Archive Brisbane"

### Requirement: GROUPS-48.1 Tapping Archive archives the group

WHEN the user taps the "Archive" a group's card reveals, or uses the card's accessibility action named "Archive group", the mobile app SHALL save this group as archived, without asking for another confirmation, with the group ID, name and members unchanged, and only once it is saved, take its card off the Groups root screen.

#### Scenario: the card's accessibility action

- **WHEN** there are Brisbane and Tokyo
- **THEN** the two cards both have an accessibility action named "Archive group"

#### Scenario: archiving

- **WHEN** there are Brisbane and Tokyo, Brisbane's members are Taylor and Blake, and "Archive group" is used on Brisbane's card
- **THEN** no alert shows; the Groups root screen has only Tokyo left; in the local data, Brisbane's group ID, name and members are all the same as before it was archived

#### Scenario: before it is saved

- **WHEN** archiving Brisbane has not been saved yet
- **THEN** Brisbane's card is still on the Groups root screen; only once it is saved is it taken off

#### Scenario: tapping Archive

- **WHEN** Brisbane's card is swiped left, and "Archive" is tapped
- **THEN** Brisbane is taken off the Groups root screen

### Requirement: GROUPS-49.1 Shows a notice after archiving

WHEN a group is saved as archived, the mobile app SHALL show "Group archived · Find it in Settings" on the Groups root screen and have the screen reader read it out, and hide it after 4.5 seconds; when another group is saved as archived before it is hidden, the 4.5 seconds start again from then.

#### Scenario: archiving Brisbane

- **WHEN** Brisbane is archived
- **THEN** when it is saved, "Group archived · Find it in Settings" shows, and the screen reader reads it out; after 4.4 seconds it still shows, and at 4.5 seconds it is hidden

#### Scenario: archiving another next

- **WHEN** 3 seconds after Brisbane is archived, Tokyo is archived
- **THEN** when Tokyo is saved, the screen reader reads it out again; "Group archived · Find it in Settings" keeps showing, and is hidden only 4.5 seconds after Tokyo is saved

#### Scenario: not saved yet

- **WHEN** archiving Brisbane has not been saved yet
- **THEN** "Group archived · Find it in Settings" does not show

### Requirement: GROUPS-50.1 Shows an alert when archiving cannot be saved

IF archiving cannot be saved to the local data, THEN the mobile app SHALL show an alert with the title "Unable to Archive Group" and the message "The group could not be saved as archived. Please try again.", not show the notice of GROUPS-49.1, keep the group's card on the Groups root screen, and leave the local data as it was before archiving.

#### Scenario: cannot be written

- **WHEN** Brisbane is archived while the database cannot be written to
- **THEN** "Unable to Archive Group" shows with the message "The group could not be saved as archived. Please try again.", and no notice shows; Brisbane's card is still on the Groups root screen, and the local data is the same as before archiving

#### Scenario: failing partway

- **WHEN** one of the writes when archiving fails, and the writes before it all succeeded, whichever write it is
- **THEN** "Unable to Archive Group" shows with the message "The group could not be saved as archived. Please try again.", and the local data is the same as before archiving

#### Scenario: trying again

- **WHEN** after the failure, the database recovers, and Brisbane is archived once more
- **THEN** Brisbane is taken off the Groups root screen, and "Group archived · Find it in Settings" shows

### Requirement: GROUPS-51.1 The Archived Groups row in Settings shows the number of archived groups

The mobile app SHALL show the number of archived groups to the right of the text of the "Archived Groups" row on the Settings root screen, "0" when there are no archived groups, and this row's accessibility label is "Archived groups, <number>"; before the Settings root screen has finished reading the stored groups, it SHALL not show the number, and this row's accessibility label is "Archived groups".

#### Scenario: nothing archived yet

- **WHEN** the app is launched for the first time, and the Settings tab is selected
- **THEN** to the right of "Archived Groups" is "0", and this row's accessibility label is "Archived groups, 0"

#### Scenario: archiving two

- **WHEN** after Brisbane and Tokyo are archived, the Settings tab is selected
- **THEN** to the right of "Archived Groups" is "2", and this row's accessibility label is "Archived groups, 2"

#### Scenario: restoring one

- **WHEN** after Brisbane and Tokyo are archived, Tokyo is restored on Archived Groups, and the user then goes back to the Settings root screen
- **THEN** to the right of "Archived Groups" is "1", and this row's accessibility label is "Archived groups, 1"

#### Scenario: before reading finishes

- **WHEN** while there is the archived Brisbane, the app is opened and the Settings tab is selected, and the Settings root screen has not yet finished reading the stored groups
- **THEN** to the right of "Archived Groups" there is no number, and this row's accessibility label is "Archived groups"; after reading finishes, to the right is "1", and the accessibility label is "Archived groups, 1"

### Requirement: GROUPS-52.1 Archived Groups lists the archived groups

The mobile app SHALL list, on Archived Groups, the card of each archived group from top to bottom in the order they were created, and not list unarchived groups; when there are no archived groups, it shows only "No archived groups.", but not before it has finished reading the stored groups.

#### Scenario: nothing archived yet

- **WHEN** there is Brisbane, and Archived Groups is opened while no group has been archived
- **THEN** only "No archived groups." shows, and there is no card

#### Scenario: in the order they were created

- **WHEN** Tokyo, Brisbane, Lisbon and Paris are created in that order, Brisbane, Tokyo and Paris are archived in that order, and then Archived Groups is opened
- **THEN** from top to bottom are the cards of Tokyo, Brisbane and Paris, with no Lisbon, and no "No archived groups." either

#### Scenario: before reading finishes

- **WHEN** after Brisbane is archived, Archived Groups is opened, and Archived Groups has not yet finished reading the stored groups
- **THEN** "No archived groups." does not show; after reading finishes, Brisbane's card shows

### Requirement: GROUPS-53.2 An archived group's card

The mobile app SHALL make an archived group's card show, from top to bottom, the group's name and "Archived group", the name taking only one line, its end fading out with a gradient when it does not fit (SHELL-68.1); the card is a button with the role button and the full "Open <group name>" as the accessibility label, and outside the card there is a button showing "Restore", with the accessibility label "Restore <group name>".

#### Scenario: the archived Brisbane

- **WHEN** after Brisbane is archived, Archived Groups is opened
- **THEN** the card, from top to bottom, is "Brisbane" and "Archived group", and is a button with the accessibility label "Open Brisbane"; outside the card there is a button showing "Restore", with the accessibility label "Restore Brisbane"

#### Scenario: a very long name

- **WHEN** a group whose name is 300 "a" is archived
- **THEN** the name on the card takes only one line, the part that does not fit is not shown, and there is no "…"; the card's accessibility label is "Open " followed by the full 300 "a", and the Restore button's is "Restore " followed by the full 300 "a"

### Requirement: GROUPS-54.1 Tapping an archived group's card pushes the group's screen on the Settings tab

WHEN the user taps an archived group's card, the mobile app SHALL push this group's screen on the Settings tab, with the URL `/settings/archived-groups/<group ID>` and the group's name as the large title (GROUPS-100.1), and the tab bar still has Settings selected; going back from this screen goes back to Archived Groups, and Members and the name forms opened from it also cover it, staying on the Settings tab.

#### Scenario: tapping the card

- **WHEN** after Brisbane is archived, "Open Brisbane" is tapped on Archived Groups
- **THEN** the tab bar still has Settings selected, the Settings tab's stack, from bottom to top, is the "Settings" root screen, "Archived Groups" and "Brisbane", and the URL is `/settings/archived-groups/` followed by Brisbane's group ID; the Groups tab's stack still has only the "Groups" root screen

#### Scenario: going back

- **WHEN** the user goes back from the archived Brisbane's screen, opened from Archived Groups, or presses the back button on Android
- **THEN** Archived Groups shows again, and the tab bar still has Settings selected

#### Scenario: opening Members

- **WHEN** "Members" is chosen in Group actions on the archived Brisbane's screen, opened from Archived Groups
- **THEN** Members covers Brisbane's screen, and the tab bar still has Settings selected

#### Scenario: adding a member and renaming after restoring

- **WHEN** Taylor is Brisbane's only member; "Restore Group" is tapped on the archived Brisbane's screen, opened from Archived Groups, "Blake" is added from Members and renamed "Casey", and then the group is renamed "Tokyo" from Group actions
- **THEN** Members' name field is in Members, Rename Member and Rename Group both cover this screen, and the tab bar has Settings selected all along; the group's name is Tokyo, and its members are Taylor and Casey

### Requirement: GROUPS-55.3 An archived group's screen shows a read-only message and Restore Group

WHILE a group is archived, the mobile app SHALL show "Archived group. Expenses and allocations are read-only." in the messages on its screen (GROUPS-177.2), with a button below it with the role button and the accessibility label "Restore Group".

#### Scenario: opened from Archived Groups

- **WHEN** after Brisbane is archived, its screen is opened from Archived Groups
- **THEN** from top to bottom are the large title "Brisbane", "Archived group. Expenses and allocations are read-only.", the "Restore Group" button and "No expenses in this group yet."

#### Scenario: opened on the Groups tab by URL

- **WHEN** after Brisbane is archived, the app is opened with `/groups/` followed by Brisbane's group ID
- **THEN** Brisbane's screen on the Groups tab also shows "Archived group. Expenses and allocations are read-only." and the "Restore Group" button

#### Scenario: an unarchived group

- **WHEN** the screen of the unarchived Tokyo is opened
- **THEN** there is no "Archived group. Expenses and allocations are read-only.", and no "Restore Group"

### Requirement: GROUPS-56.3 An archived group's members are view-only on Members

WHILE a group is archived, the mobile app SHALL list, on its Members, each member from top to bottom in the order of GROUPS-24.5, your row being your member's name followed by " (You)", and someone else's row their name; no member row is a button or has a "›" on the right, tapping one pops up no menu, and there is no "Add Member". In a shared ledger the notification section is below them (GROUPS-215.1).

#### Scenario: the archived Brisbane

- **WHEN** the name is "Taylor", Casey and Blake are added in that order to Brisbane, which is not a shared ledger, and after it is archived, its Members is opened
- **THEN** from top to bottom are "Taylor (You)", "Casey" and "Blake"; Members' content has no button or "›", and no "Add Member"

#### Scenario: a member removed and then added back

- **WHEN** the name is "Taylor", Blake and Casey are added in that order to Brisbane, which is not a shared ledger, Blake is removed and then added back, and after Brisbane is archived, its Members is opened
- **THEN** from top to bottom are "Taylor (You)", "Casey" and "Blake"

#### Scenario: tapping a member

- **WHEN** "Blake" or "Taylor (You)" is tapped on the archived Brisbane's Members
- **THEN** no menu pops up and no alert shows, and Members stays open

#### Scenario: after restoring

- **WHEN** after Brisbane is restored, its Members is opened
- **THEN** the member rows are buttons again, and the last row is "Add Member" (GROUPS-24.5)

### Requirement: GROUPS-57.1 Tapping Restore or Restore Group restores the group

WHEN the user taps a group's "Restore" on Archived Groups, or taps "Restore Group" on an archived group's screen, the mobile app SHALL only remove this group's archived mark, without asking for another confirmation, and once it is saved, take it off Archived Groups and put it back on the Groups root screen in the position GROUPS-2.2 requires; when it is restored on the group's screen, the screen does not show the read-only message and "Restore Group" anymore.

#### Scenario: restoring on Archived Groups

- **WHEN** Brisbane, Tokyo and Paris are created in that order, Tokyo is archived, then Rome is created, and then "Restore Tokyo" is tapped on Archived Groups
- **THEN** no alert shows; Archived Groups shows only "No archived groups."; the Groups root screen, from top to bottom, is Brisbane, Tokyo, Paris, Rome

#### Scenario: restoring on the group's screen

- **WHEN** the archived Tokyo is opened from Archived Groups, and "Restore Group" is tapped
- **THEN** the screen does not show the read-only message and "Restore Group" anymore, and Group actions is "Members", "Rename Group", "Categories" and "Deleted Expenses", in that order; back on Archived Groups, only "No archived groups." shows

#### Scenario: only the archived mark is removed

- **WHEN** Brisbane has the member Blake and the former member Casey, and is archived and then restored
- **THEN** the local data is exactly the same as before it was archived

#### Scenario: restoring on the Groups tab

- **WHEN** there are Brisbane, Tokyo and Paris, the archived Tokyo is opened on the Groups tab by URL, "Restore Group" is tapped, and then the user goes back
- **THEN** the Groups root screen, from top to bottom, is Brisbane, Tokyo, Paris

### Requirement: GROUPS-58.1 Shows an alert when restoring cannot be saved

IF restoring cannot be saved to the local data, THEN the mobile app SHALL show an alert with the title "Unable to Restore Group" and the message "The group could not be restored. Please try again.", and the group stays archived: Archived Groups still lists it, the group's screen still shows the read-only message and "Restore Group", and the local data stays as it was before restoring.

#### Scenario: cannot be written on Archived Groups

- **WHEN** while the database cannot be written to, "Restore Brisbane" is tapped on Archived Groups
- **THEN** "Unable to Restore Group" shows with the message "The group could not be restored. Please try again."; Archived Groups still lists Brisbane, and the local data is the same as before restoring

#### Scenario: cannot be written on the group's screen

- **WHEN** while the database cannot be written to, "Restore Group" is tapped on the archived Brisbane's screen
- **THEN** "Unable to Restore Group" shows with the message "The group could not be restored. Please try again.", and the screen still shows the read-only message and "Restore Group"

#### Scenario: failing partway

- **WHEN** one of the writes when restoring fails, and the writes before it all succeeded, whichever write it is
- **THEN** "Unable to Restore Group" shows with the message "The group could not be restored. Please try again.", and the local data is the same as before restoring

#### Scenario: trying again

- **WHEN** after the failure, the database recovers, and "Restore Brisbane" is tapped once more
- **THEN** Brisbane is taken off Archived Groups and is back on the Groups root screen

### Requirement: GROUPS-59.1 Archiving and restoring are not done again while in progress

WHILE archiving a group is in progress, the mobile app SHALL not archive it again, so tapping Archive again or using "Archive group" again saves nothing more and shows no alert; WHILE restoring a group is in progress, it SHALL disable its "Restore" and "Restore Group"; the two both last until it is saved or cannot be saved.

#### Scenario: archiving again while archiving is in progress

- **WHEN** before archiving Brisbane has been saved, "Archive group" is used on its card once more
- **THEN** once it is saved, Brisbane is taken off the Groups root screen, and no alert shows

#### Scenario: while restoring is in progress on Archived Groups

- **WHEN** "Restore Brisbane" is tapped, and it has not been saved yet
- **THEN** "Restore Brisbane" is disabled, and tapping it again does nothing; once it is saved, Brisbane is taken off Archived Groups, and no alert shows

#### Scenario: while restoring is in progress on the group's screen

- **WHEN** "Restore Group" is tapped on the archived Brisbane's screen, and it has not been saved yet
- **THEN** "Restore Group" is disabled; once it is saved, the read-only message goes away

#### Scenario: after it cannot be saved

- **WHEN** after restoring cannot be saved
- **THEN** "Restore" and "Restore Group" can both be tapped again

### Requirement: GROUPS-60.1 Keeps archiving and restoring after a relaunch

WHEN the app is relaunched, the mobile app SHALL keep whether each group is archived.

#### Scenario: relaunching after archiving

- **WHEN** Brisbane, Tokyo and Paris are created in that order, and after Tokyo is archived, the app is relaunched
- **THEN** the Groups root screen, from top to bottom, is Brisbane and Paris; Archived Groups lists only Tokyo

#### Scenario: relaunching after restoring

- **WHEN** Brisbane, Tokyo and Paris are created in that order, and after Tokyo is archived and then restored, the app is relaunched
- **THEN** the Groups root screen, from top to bottom, is Brisbane, Tokyo, Paris; Archived Groups shows only "No archived groups."

### Requirement: GROUPS-61.7 A group's screen lists the group's expenses in the period that pass the filter

WHILE a group has expenses that are not in the trash, the mobile app SHALL list on the group's screen, in this screen's sort order (LEDGER-121.1), the card of each of this group's expenses that is not in the trash, whose date is in the period of the group's screen (LEDGER-107.3), and that passes this screen's filter (LEDGER-129.2), those that do not involve you included, and not show the sentence of GROUPS-20.2; before a sort order has been chosen, it is the order of LEDGER-28.1, and while searching, what is listed is as LEDGER-125.3 says; when an expense no longer passes the filter after an edit, its card leaves the group's screen, and the filter does not change, not even when an item selected in the filter is then used by no expense (LEDGER-141.2); the cards are the same as the cards of group expenses on the expense list (LEDGER-33.6, LEDGER-65.4), except that the card amount is the expense's full amount, and on the right of the category line is not the group's name but who paid: when the payments have only one person, it is "Paid by <their name>"; when they have two, "Paid by <first> and <second>", in the order the payments were saved, except that when one of them is you, you come first; when they have three or more, "Paid by <count> people". The names are the members' current names, you are "You", and a former member is the name stored for them; when it does not fit, its end fades out with a gradient (SHELL-68.1), and the screen reader reads it between the category and the date.

#### Scenario: two expenses

- **WHEN** "Taxi" on `2026-10-29` and "Dinner" on `2026-10-30` are added to Brisbane in that order
- **THEN** Brisbane's screen, from top to bottom, has the cards of Dinner and Taxi, and no "No expenses in this group yet."

#### Scenario: the card

- **WHEN** Brisbane's Dinner on `2026-10-30` is 10001 USD, Food & Dining, paid by Casey, and split between Blake, Taylor and Casey, in that order
- **THEN** the card shows, in order, "Dinner", "$100.01", "Food & Dining" and "Paid by Casey"; the screen reader reads these four and "Oct 30, 2026"

#### Scenario: you paid

- **WHEN** the name is "Taylor", and Taylor paid for Dinner
- **THEN** the card has "Paid by You"

#### Scenario: a former member paid

- **WHEN** Casey, who paid for Dinner, is removed from Brisbane (GROUPS-34.4)
- **THEN** the card still has "Paid by Casey"

#### Scenario: two people paid, one of them you

- **WHEN** the name is "Taylor", and Dinner, in Food & Dining and dated `2026-10-30`, has the payments Casey and Taylor, in that order
- **THEN** the card has "Paid by You and Casey", and the screen reader reads it between "Food & Dining" and the date

#### Scenario: two people paid, neither of them you

- **WHEN** Dinner's payments are Blake and Casey, in that order
- **THEN** the card has "Paid by Blake and Casey"

#### Scenario: three people paid

- **WHEN** Dinner's payments are Taylor, Casey and Blake
- **THEN** the card has "Paid by 3 people"

#### Scenario: of the two, a former member and one renamed

- **WHEN** Dinner's payments are Blake and Casey, in that order, Casey is renamed "Cass", and then Blake is removed from Brisbane
- **THEN** the card has "Paid by Blake and Cass"

#### Scenario: an expense that does not involve you

- **WHEN** Brisbane's Taxi is paid by Casey, and only Blake shares it
- **THEN** Brisbane's screen has Taxi's card

#### Scenario: another group's expense

- **WHEN** Tokyo has an expense "Sushi"
- **THEN** Brisbane's screen has no Sushi card

#### Scenario: an archived group

- **WHEN** Brisbane has "Taxi" on `2026-10-29` and "Dinner" on `2026-10-30`, both paid by Casey, and after Brisbane is archived, its screen is opened from Archived Groups
- **THEN** below the read-only message and "Restore Group" are the cards of Dinner and Taxi, and both cards have "Paid by Casey"

#### Scenario: relaunching

- **WHEN** Brisbane has "Taxi" on `2026-10-29` and "Dinner" on `2026-10-30`, and after the app is relaunched, Brisbane's screen is opened
- **THEN** there are still the cards of Dinner and Taxi

#### Scenario: an expense in the trash

- **WHEN** Brisbane has "Taxi" on `2026-10-29` and "Dinner" on `2026-10-30`, and Taxi is moved to the trash
- **THEN** Brisbane's screen has only Dinner's card

#### Scenario: the period

- **WHEN** today is `2026-10-30`, Brisbane has "Taxi" on `2026-10-29` and "Dinner" on `2026-09-30`, Brisbane's screen is opened, and then the period is changed to this month
- **THEN** when it opens, from top to bottom are the cards of Taxi and Dinner; after the change to this month, there is only Taxi's card, and no "No expenses in this group yet."

#### Scenario: a changed sort order

- **WHEN** Brisbane has "Taxi" on `2026-10-29` and "Dinner" on `2026-09-30`, and the sort order of Brisbane's screen is changed to Oldest First
- **THEN** from top to bottom are the cards of Dinner and Taxi

#### Scenario: while searching

- **WHEN** today is `2026-10-30`, Brisbane has "Taxi" on `2026-10-29` and "Dinner" on `2026-09-30`, Dinner paid by Casey, and while the period is this month, "dinner" is searched for on Brisbane's screen
- **THEN** there is only Dinner's card, and the card still has "Paid by Casey"

#### Scenario: with a filter

- **WHEN** Brisbane has "Dinner", paid by Taylor, and "Taxi", paid by Casey, and "Casey" is selected under Paid by in Filters
- **THEN** Brisbane's screen has only Taxi's card, and no "No expenses in this group yet."

#### Scenario: not passing the filter after an edit

- **WHEN** Brisbane has "Dinner", paid by Taylor, and "Taxi" and "Hotel", both paid by Casey, and while the filter is Casey under Paid by, Taxi's payer is changed to Taylor on Edit Expense and Save is tapped
- **THEN** Brisbane's screen has only Hotel's card, and the capsule row's Paid by is still "Paid by Casey"

#### Scenario: no expense uses the selected payer after an edit

- **WHEN** Brisbane has "Dinner", paid by Taylor, Casey paid only for "Taxi", and while the filter is Casey under Paid by, Taxi's payer is changed to Taylor on Edit Expense and Save is tapped
- **THEN** the capsule row of Brisbane's screen is still "Paid by Casey", there are no cards, and "No Matching Expenses" shows; after the filter is cleared, the cards of Dinner and Taxi are both there

#### Scenario: two payers not sorted by name

- **WHEN** the name is "Taylor", and Brisbane has Dinner, whose payments are Casey and Blake, in that order
- **THEN** the card has "Paid by Casey and Blake"

### Requirement: GROUPS-62.1 Does not look empty before the expenses have been read

WHILE a group's screen has not yet finished reading this group's expenses, the mobile app SHALL not show the sentence of GROUPS-20.2.

#### Scenario: opening a group

- **WHEN** while Brisbane has Dinner, its screen is opened, and the expenses have not been read yet
- **THEN** there is no "No expenses in this group yet."; after reading finishes, Dinner's card shows

### Requirement: GROUPS-63.1 Tapping a card on a group's screen pushes the details screen

WHEN the user taps a card on a group's screen, the mobile app SHALL push this expense's details screen (LEDGER-37.4, LEDGER-66.8) on the tab the group's screen is in, with the title "Expense" and the URL `/groups/expenses/<expense ID>` on the Groups tab and `/settings/archived-groups/expenses/<expense ID>` on the Settings tab, and the tab bar still has the same tab selected; tapped two times in a row, it still pushes only one details screen, and going back or pressing Android's back button goes back to the group's screen.

#### Scenario: the Groups tab

- **WHEN** Dinner's card is tapped on Brisbane's screen
- **THEN** the tab bar still has Groups selected, the Groups tab's stack, from bottom to top, is the "Groups" root screen, "Brisbane" and "Expense", and the URL is `/groups/expenses/` followed by Dinner's ID

#### Scenario: the Settings tab

- **WHEN** after Brisbane is archived, its screen is opened from Archived Groups, and Dinner's card is tapped
- **THEN** the tab bar still has Settings selected, the Settings tab's stack, from bottom to top, is the "Settings" root screen, "Archived Groups", "Brisbane" and "Expense", and the URL is `/settings/archived-groups/expenses/` followed by Dinner's ID

#### Scenario: going back

- **WHEN** the user goes back from the details screen pushed by tapping Dinner's card on Brisbane's screen, or presses the back button on Android
- **THEN** Brisbane's screen shows again

#### Scenario: tapping two times in a row

- **WHEN** Dinner's card is tapped two times in a row on Brisbane's screen
- **THEN** only one details screen is pushed; going back once goes back to Brisbane's screen

### Requirement: GROUPS-64.1 The + button on a group's screen

WHILE a group's screen shows an unarchived group, the mobile app SHALL put a + button with the accessibility label "Add expense" at the bottom of the screen (SHELL-41.1), which, when tapped, opens New Expense with `/expenses/new?groupId=<group ID>` (LEDGER-52.3), and when the form closes, the group's screen shows again; the screens of an archived group and of a group that cannot be found have no + button.

#### Scenario: opening New Expense

- **WHEN** "Add expense" is tapped on Brisbane's screen
- **THEN** New Expense opens, with "Group, Brisbane"

#### Scenario: once it is saved

- **WHEN** on the New Expense opened with "Add expense" on Brisbane's screen, the title "Dinner" and the amount "100.01" are entered, Casey is chosen as the payer and as the only person sharing, and Add is tapped
- **THEN** the form closes, the tab bar still has Groups selected, Brisbane's screen shows again, and the screen has Dinner's card

#### Scenario: an archived group

- **WHEN** after Brisbane is archived, its screen is opened from Archived Groups, or the app is opened with `/groups/` followed by its group ID
- **THEN** the screen has no "Add expense" button

#### Scenario: after restoring

- **WHEN** "Restore Group" is tapped on Brisbane's screen on the Settings tab
- **THEN** the "Add expense" button appears; tapping it opens New Expense, with "Group, Brisbane"

#### Scenario: a group that cannot be found

- **WHEN** the app is opened with `/groups/00000000-0000-4000-8000-000000000000`
- **THEN** the screen has no "Add expense" button

### Requirement: GROUPS-65.1 A group's screen is up to date once an expense is saved

WHEN an expense is saved, the mobile app SHALL make the group's screen show the stored cards as soon as it appears again, without first showing the content from before the save when the user goes back from the details screen or the form closes.

#### Scenario: editing from the details screen

- **WHEN** the 10001 USD Dinner is tapped on Brisbane's screen, "Edit" is tapped on the details screen, the amount is changed to "90.00" and Save is tapped, and then the user goes back from the details screen
- **THEN** Brisbane's screen shows "$90.00" as soon as it appears, without first showing "$100.01"

#### Scenario: adding from the Expenses tab

- **WHEN** while Brisbane's screen is open on the Groups tab, a Brisbane expense "Taxi" is added from New Expense on the Expenses tab, and then the Groups tab is selected
- **THEN** Brisbane's screen has Taxi's card

### Requirement: GROUPS-66.1 Removing a member does not change expenses

WHEN the user removes a member from a group (GROUPS-26.2), the mobile app SHALL not change this group's expenses, and keep the amounts and member IDs of their payments and shares.

#### Scenario: removing someone sharing

- **WHEN** Dinner is split between Blake, Taylor and Casey, in that order, and Blake is removed from Brisbane
- **THEN** the stored Dinner's payments and shares are all the same as before the removal

#### Scenario: adding back

- **WHEN** Dinner is split between Blake, Taylor and Casey, in that order, Blake is removed from Brisbane, and Blake is then added back to Brisbane (GROUPS-34.4)
- **THEN** Dinner's share is still recorded under Blake's original member ID, and Blake is a member of Brisbane again

### Requirement: GROUPS-179.1 Removing a member does not change repayments

WHEN the user removes a member from a group (GROUPS-26.2), the mobile app SHALL not change this group's repayments: each repayment they repaid or received keeps its amount and member IDs, and still counts toward each person's net (GROUPS-71.4), and the repayment's row uses the name stored for them (ledger's LEDGER-350.3); after they are added back (GROUPS-34.4), these repayments are still recorded under their original member ID.

#### Scenario: removing the payer

- **WHEN** the name is "Taylor", Brisbane has only Dinner 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, Blake repaying Taylor 20.00 USD is recorded, and then Blake is removed from Brisbane
- **THEN** the stored repayment is the same as before the removal; your net is still "You're owed $20.00"; on Balances, Blake is "Settled up" and "Repaid $20.00"; that row on Brisbane's screen is still "Blake paid you"

#### Scenario: adding back

- **WHEN** the name is "Taylor", Brisbane has only Dinner 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, Blake repaying Taylor 20.00 USD is recorded, Blake is removed from Brisbane, and Blake is then added back to Brisbane
- **THEN** this repayment is still recorded under Blake's original member ID, and on Balances Blake is listed together with the other members, still "Settled up"

### Requirement: GROUPS-67.3 (manual) The last card on a group's screen is not covered by the + button

WHERE an iPhone or an Android phone, WHEN a group's screen is scrolled to the bottom, the mobile app SHALL show the whole last card above the + button.

#### Scenario: many expenses

- **WHEN** Brisbane has 20 expenses, and its screen is scrolled to the bottom
- **THEN** the whole last card is above the + button, not covered

### Requirement: GROUPS-68.10 The period row and the total on a group's screen

WHILE a group has expenses that are not in the trash or repayments that are not in the trash, and the group's screen is not searching (LEDGER-126.2), the mobile app SHALL show the period row (LEDGER-108.4) on the group's screen above the expense cards, and below it the total above the list: one line 「<the totals of the full amounts in each currency the cards on the screen use, sorted by currency code, separated by ", ">」, its end fading out with a gradient when it does not fit (SHELL-68.1), and "—" when there are no cards; when the period is the whole period and there is no filter, the total is the total of all of this group's expenses that are not in the trash; when there is a filter (LEDGER-129.2), the cards are only those that pass the filter, and the total adds up only them. The total adds up only expenses, not repayments (ledger's LEDGER-353.2). Only an amount is a button. Its trailing "›" is silent. The screen reader reads one button, "<period name>: <this line's total>", with the hint "Opens Insights". For a dash it reads "<period name>: nothing", without a button, chevron or hint. Tapping the amount pushes this group's Insights on the same tab with this period and filter (INSIGHTS-60.1), using INSIGHTS-14.1's URL for that tab with LEDGER-35.7's period parameters. Two taps in a row still push only one. When the group has no expenses that are not in the trash and no repayments that are not in the trash, or while searching, it SHALL not show the period row and the total.

#### Scenario: one currency

- **WHEN** the name is "Taylor", and Brisbane has Dinner 10001 USD, paid by Taylor, and Taxi 2500 USD, paid by Casey and shared only by Blake
- **THEN** Brisbane's screen, above the cards, from top to bottom, has the period row "Group Total" and the total "$125.01"; the total is a button with a "›" on the right, and the screen reader reads "Group Total: $125.01" and the hint "Opens Insights"

#### Scenario: several currencies

- **WHEN** the name is "Taylor", Brisbane has Dinner 10001 USD, paid by Taylor, and Taxi 2500 USD, paid by Casey and shared only by Blake, and Brisbane also has Sushi 3000 JPY
- **THEN** the total is one line "¥3,000, $125.01", the screen reader reads "Group Total: ¥3,000, $125.01", and the button has only one "›" on the right

#### Scenario: following the period

- **WHEN** today is `2026-10-30`, Brisbane has Dinner 10001 USD on `2026-10-29` and Taxi 2500 USD on `2026-09-30`, and the period is changed to this month
- **THEN** the period row is "October 2026", the total is "$100.01", and the screen reader reads "October 2026: $100.01"; the cards are only Dinner

#### Scenario: no expenses in the period

- **WHEN** today is `2026-10-30`, Brisbane has only Taxi on `2026-09-30`, and the period is changed to this month
- **THEN** the total is "—", and the screen reader reads "October 2026: nothing"

#### Scenario: after an edit

- **WHEN** the name is "Taylor", Brisbane has Dinner 10001 USD, paid by Taylor, and Taxi 2500 USD, paid by Casey and shared only by Blake; Dinner's details screen is opened from Brisbane's screen, "Edit" is tapped, the amount is changed to "90.00" and Save is tapped, and then the user goes back to Brisbane's screen
- **THEN** the total is "$115.00"

#### Scenario: tapping it

- **WHEN** the name is "Taylor", Brisbane has Dinner 10001 USD, paid by Taylor, and Taxi 2500 USD, paid by Casey and shared only by Blake; today is `2026-10-30`, the dates of Dinner and Taxi are both today, and while the period is the whole period, "$125.01" is tapped
- **THEN** the Groups tab is still selected, the Groups tab's stack, from bottom to top, is "Groups", "Brisbane" and "Insights", and the URL is `/groups/insights`, with Brisbane's group ID and `period=all` added; the period selected on Insights is "All Time", and the total is "$125.01"

#### Scenario: last month

- **WHEN** today is `2026-10-30`, Brisbane has Dinner 10001 USD on `2026-10-29` and Taxi 2500 USD on `2026-09-30`, and after the period is changed to last month, the total is tapped
- **THEN** the period selected on Insights is "September 2026", and the total is "$25.00"

#### Scenario: tapping two times in a row

- **WHEN** "$125.01" is tapped two times in a row
- **THEN** only one Insights is pushed

#### Scenario: no expenses

- **WHEN** the screen of Brisbane, which has no expenses yet, is opened
- **THEN** there is no period row and no total

#### Scenario: while searching

- **WHEN** the name is "Taylor", Brisbane has Dinner 10001 USD, paid by Taylor, and Taxi 2500 USD, paid by Casey and shared only by Blake, "dinner" is searched for on Brisbane's screen, and then the search ends
- **THEN** while searching, there is no period row and no total; after it ends, the period row is "Group Total", and the total is "$125.01"

#### Scenario: with a filter

- **WHEN** the name is "Taylor", Brisbane has Dinner 10001 USD, paid by Taylor, and Taxi 2500 USD, paid by Casey, and "Casey" is selected under Paid by in Filters
- **THEN** the period row is "All Time", the total is "$25.00", and the screen reader reads "All Time: $25.00"

#### Scenario: no cards after filtering

- **WHEN** the name is "Taylor", Brisbane has Dinner 10001 USD, paid by Taylor, and Taxi 2500 USD, paid by Casey, "Casey" is selected under Paid by in Filters, and then the Min of Amount is changed to "100"
- **THEN** the total is "—", and the screen reader reads "All Time: nothing"

#### Scenario: with a repayment

- **WHEN** the name is "Taylor", Brisbane has only Dinner 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, and Casey repaying Taylor 20.00 USD is recorded
- **THEN** the total is still "$60.00", and the screen reader reads "Group Total: $60.00"

#### Scenario: only a repayment left

- **WHEN** the name is "Taylor", Brisbane has only Dinner 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, Casey repaying Taylor 20.00 USD is recorded, and then Dinner is moved to the trash
- **THEN** the period row is still "Group Total", the total is "—", and the screen reader reads "Group Total: nothing"

#### Scenario: an archived group

- **WHEN** the name is "Taylor", Brisbane has Dinner 10001 USD, paid by Taylor, and Taxi 2500 USD, paid by Casey and shared only by Blake, and after Brisbane is archived, its screen is opened from Archived Groups
- **THEN** below the large title are the period row "Group Total" and the total "$125.01", below them your net, the read-only message and "Restore Group" (GROUPS-177.2), and then the cards; when "$125.01" is tapped, `/settings/archived-groups/insights`, with Brisbane's group ID added, is pushed on the Settings tab, and the stack, from bottom to top, is "Settings", "Archived Groups", "Brisbane" and "Insights"

#### Scenario: only a repayment in the trash left

- **WHEN** Brisbane's only expense Dinner is in the trash, and its only repayment has been deleted too (ledger's LEDGER-377.1)
- **THEN** Brisbane's screen has no period row and no total, and shows "No expenses in this group yet."; after that repayment is restored, there are the period row "Group Total" and the total "—"

### Requirement: GROUPS-69.7 Your net on a group's screen

WHILE a group has expenses that are not in the trash or repayments that are not in the trash, and the group's screen is not searching (LEDGER-126.2), the mobile app SHALL show your net in this group on the group's screen, below the total above the list (GROUPS-68.10) and above the expense cards, calculated from all of this group's expenses that are not in the trash and all of its repayments that are not in the trash, repayments in the trash not counting (GROUPS-75.3), and following neither the period nor the filter. It is one card: at the top, "Balances" in the secondary text color, with a "›" on the right; below that, one line for each currency whose net is not 0, with the absolute value of the net large in the text color and, after it where they fit on one line (GROUPS-207.1), in the secondary text color, "You owe" when the net is less than 0 or "You're owed" when it is greater than 0. The currencies you owe come before those you are owed, each sorted by currency code. When the net in every currency is 0, there is only the one line "Settled up" below "Balances". The whole card is one button, with the accessibility hint "Opens Balances": the screen reader reads "Balances", then "You owe <amount>" or "You're owed <amount>" for each line, or "Settled up", separated by ", ", and not the "›"; tapping it opens Balances (GROUPS-70.1). When the group has no expenses that are not in the trash and no repayments that are not in the trash, or while searching, it SHALL not show this card.

#### Scenario: others owe you

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and it has Dinner 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, and Taxi 25.00 USD, paid by Casey and shared only by Blake
- **THEN** below the total "$85.00" is a card with "Balances" and a "›" at the top and, below them, "$40.00" with "You're owed" after it; below the card are the expense cards; the card is a button, which the screen reader reads as "Balances, You're owed $40.00" with the hint "Opens Balances"

#### Scenario: you owe others

- **WHEN** the name is "Taylor", and Brisbane has only Dinner 60.00 USD, paid by Casey and split between Taylor, Casey and Blake
- **THEN** the card has only the line "$20.00" with "You owe" after it, the amount without a minus sign

#### Scenario: even

- **WHEN** the name is "Taylor", and Brisbane has only Coffee 20.00 USD, paid by Taylor and split only with Taylor, or only expenses that do not involve you
- **THEN** the card has "Balances" and "Settled up", with no amount, and the screen reader reads "Balances, Settled up"

#### Scenario: two directions

- **WHEN** the name is "Taylor", and Brisbane has Taxi 60.00 AUD, paid by Taylor and split between Taylor and Casey, and Sushi 3000 JPY, paid by Casey and split between Taylor and Casey
- **THEN** from top to bottom the card has "¥1,500" with "You owe" and "A$30.00" with "You're owed", although AUD comes before JPY, and only one "›"; it is one button, which the screen reader reads as "Balances, You owe ¥1,500, You're owed A$30.00"

#### Scenario: several currencies in the same direction

- **WHEN** the name is "Taylor", and Brisbane has Dinner 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, and Taxi 60.00 AUD, paid by Taylor and split between Taylor and Casey
- **THEN** there are two lines, from top to bottom "A$30.00" with "You're owed" and "$40.00" with "You're owed"

#### Scenario: one currency even

- **WHEN** the name is "Taylor", and Brisbane has Sushi 3000 JPY, paid by Casey and split between Taylor and Casey, and Coffee 20.00 USD, paid by Taylor and split only with Taylor
- **THEN** the only line is "¥1,500" with "You owe", with no "Settled up" and no USD

#### Scenario: in Traditional Chinese

- **WHEN** the name is "Taylor", the interface is Traditional Chinese, and Brisbane has only Dinner 60.00 USD, paid by Casey and split between Taylor, Casey and Blake
- **THEN** the card has "分帳餘額" and "US$20.00" with "你應付" after it, and the screen reader reads "分帳餘額，你應付 US$20.00"

#### Scenario: no expenses

- **WHEN** the screen of Brisbane, which has no expenses yet, is opened
- **THEN** there is no "Balances", "You're owed", "You owe" or "Settled up"

#### Scenario: tapping it

- **WHEN** the card with "You're owed $40.00" is tapped
- **THEN** Brisbane's Balances opens

#### Scenario: not following the period

- **WHEN** the name is "Taylor", today is `2026-10-30`, Brisbane has only Dinner 60.00 USD on `2026-09-30`, paid by Taylor and split between Taylor, Casey and Blake, and the period is changed to this month
- **THEN** the total is "—", and your net is still "You're owed $40.00"

#### Scenario: while searching

- **WHEN** the name is "Taylor", Brisbane has Dinner 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, and Taxi 25.00 USD, paid by Casey and shared only by Blake, "dinner" is searched for on Brisbane's screen, and then the search ends
- **THEN** while searching, there is no "Balances", no "You're owed" and no button that opens Balances; after it ends, the card is below the total again

#### Scenario: not following the filter

- **WHEN** the name is "Taylor", Brisbane has only Dinner 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, and the Min of Amount is changed to "100" in Filters
- **THEN** the total is "—", your net below it is still "You're owed $40.00", and below that is the capsule row

#### Scenario: part repaid

- **WHEN** the name is "Taylor", Brisbane has only Dinner 60.00 USD, paid by Casey and split between Taylor, Casey and Blake, and Taylor repaying Casey 5.00 USD is recorded
- **THEN** your net changes from "You owe $20.00" to "You owe $15.00"

#### Scenario: repaid in full

- **WHEN** the name is "Taylor", Brisbane has only Dinner 60.00 USD, paid by Casey and split between Taylor, Casey and Blake, and Taylor repaying Casey 20.00 USD is recorded
- **THEN** your net is "Settled up", still a button, and tapping it opens Balances

#### Scenario: repaid too much

- **WHEN** the name is "Taylor", Brisbane has only Dinner 60.00 USD, paid by Casey and split between Taylor, Casey and Blake, and Taylor repaying Casey 25.00 USD is recorded
- **THEN** your net is "You're owed $5.00"

#### Scenario: a repayment between others

- **WHEN** the name is "Taylor", Brisbane has only Dinner 60.00 USD, paid by Casey and split between Taylor, Casey and Blake, and Blake repaying Casey 20.00 USD is recorded
- **THEN** your net is still "You owe $20.00"

#### Scenario: each currency kept apart

- **WHEN** the name is "Taylor", Brisbane has Sushi 3000 JPY, paid by Casey and split between Taylor and Casey, and Dinner 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, and Taylor repaying Casey 1500 JPY is recorded
- **THEN** your net is only "You're owed $40.00": the JPY repayment did not touch the USD net

#### Scenario: only a repayment left

- **WHEN** the name is "Taylor", Brisbane has only Dinner 60.00 USD, paid by Casey and split between Taylor, Casey and Blake, Taylor repaying Casey 20.00 USD is recorded, and then Dinner is moved to the trash
- **THEN** the total is "—", and your net below it is "You're owed $20.00"

#### Scenario: a repayment outside the period

- **WHEN** the name is "Taylor", today is `2026-10-30`, Brisbane has Dinner 60.00 USD today, paid by Casey and split equally between Taylor, Casey and Blake, Taylor repaying Casey 20.00 USD on `2026-09-30` is recorded, and then the period is changed to this month
- **THEN** your net is "Settled up"

#### Scenario: a deleted repayment

- **WHEN** the name is "Taylor", Brisbane has only Dinner 60.00 USD, paid by Casey and split between Taylor, Casey and Blake, and after Taylor repaying Casey 5.00 USD is recorded, this repayment is deleted (ledger's LEDGER-377.1)
- **THEN** your net goes from "You owe $15.00" back to "You owe $20.00"; after it is restored, it is "You owe $15.00" again

### Requirement: GROUPS-70.1 Opening and closing Balances

WHEN the user taps your net on a group's screen (GROUPS-69.7), the mobile app SHALL open Balances, which rises from the bottom of the screen and covers the group's screen, with the title "Balances" and only the cancel "Close" in the header (SHELL-47.2, SHELL-48.3); tapping Close, swiping Balances down or pressing Android's back button SHALL close Balances and go back to the group's screen.

#### Scenario: opening

- **WHEN** the card of your net, which shows "$40.00" and "You're owed", is tapped on Brisbane's screen
- **THEN** Balances rises from the bottom and covers Brisbane's screen, with the title "Balances" and only "Close" in the header; the Groups tab is still selected

#### Scenario: tapping Close

- **WHEN** "Close" is tapped on Brisbane's Balances
- **THEN** Balances closes, and Brisbane's screen shows

#### Scenario: swiping down or pressing the back button

- **WHEN** on iOS, Brisbane's Balances is swiped down, or on Android, the back button is pressed
- **THEN** Balances closes, and Brisbane's screen shows

#### Scenario: an archived group

- **WHEN** after Brisbane is archived, its screen is opened from Archived Groups, and your net is tapped
- **THEN** Balances covers Brisbane's screen, and the tab bar still has Settings selected

### Requirement: GROUPS-71.4 Balances lists each person's paid, share, repayments and net

The mobile app SHALL put on Balances, sorted by currency code, one section for each currency the group's expenses that are not in the trash and its repayments that are not in the trash use, each section titled with the currency code when two or more currencies are used, and with no title when there is only one currency; in a section, from top to bottom, first each member of the group in the order of GROUPS-24.5, then, in the order they were removed, the former members in the payments or shares of this currency's expenses that are not in the trash, or in this currency's repayments that are not in the trash; one row for each person, showing, on one line where they fit (GROUPS-207.1), their name (for your member, your member's name followed by " (You)", and for a former member, the name stored for them) and "Is Owed <net>" when the net is greater than 0, "Owes <absolute value of the net>" when it is less than 0, or "Settled up" when it is equal to 0, and, below them in the secondary text color, what makes up the net: "Paid <paid>", "Share <share>", "Repaid <repaid>" and "Received <received>", in this order, separated by " · ", leaving out each amount that is 0, and with nothing below the name and the net when all four are 0; each row's net is paid minus share, plus repaid, minus received, repaid and received counting no repayments in the trash (GROUPS-75.3), so everyone's nets in each currency add up to 0.

#### Scenario: two people paying together

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order; there is only Dinner 100.01 USD, with the payments Taylor's 40.01 and Casey's 60.00, in that order, split between Taylor, Casey and Blake
- **THEN** in order are "Taylor (You)", "Is Owed $6.67", "Paid $40.01 · Share $33.34"; "Casey", "Is Owed $26.66", "Paid $60.00 · Share $33.34"; "Blake", "Owes $33.33", "Share $33.33"

#### Scenario: an expense split by percentage

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order; there is only Dinner 100.01 USD, paid by Casey, with the people sharing Taylor and Casey, in that order, and the split By percentage, Taylor 70 and Casey 30
- **THEN** in order are "Taylor (You)", "Owes $70.01", "Share $70.01"; "Casey", "Is Owed $70.01", "Paid $100.01 · Share $30.00"; "Blake", "Settled up"

#### Scenario: one person paid for everything

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order; Taylor paid for Dinner 60.00 USD, split between Taylor, Casey and Blake, Taxi 20.00 USD, split between Casey and Blake, and Tickets 20.00 USD, split only with Blake
- **THEN** Balances has no title, and from top to bottom are "Taylor (You)" "Is Owed $80.00" "Paid $100.00 · Share $20.00", "Casey" "Owes $30.00" "Share $30.00", "Blake" "Owes $50.00" "Share $50.00"; the nets +8000, −3000 and −5000 add up to 0

#### Scenario: several currencies

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and Taylor paid for Dinner 60.00 USD, split between Taylor, Casey and Blake, Taxi 20.00 USD, split between Casey and Blake, and Tickets 20.00 USD, split only with Blake; there is also Sushi 3000 JPY, paid by Casey and split between Taylor and Casey
- **THEN** there are the two sections "JPY" and "USD", the "JPY" section on top, which, from top to bottom, is "Taylor (You)" "Owes ¥1,500" "Share ¥1,500", "Casey" "Is Owed ¥1,500" "Paid ¥3,000 · Share ¥1,500", "Blake" "Settled up"

#### Scenario: a former member

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and Taylor paid for Dinner 60.00 USD, split between Taylor, Casey and Blake, Taxi 20.00 USD, split between Casey and Blake, and Tickets 20.00 USD, split only with Blake, and there is also Sushi 3000 JPY, paid by Casey and split between Taylor and Casey; while there are these four expenses, Blake is removed from Brisbane
- **THEN** the "USD" section still has Blake, below Casey, as "Blake" "Owes $50.00" "Share $50.00"; the "JPY" section has no Blake

#### Scenario: in the order they were removed

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and Taylor paid for Dinner 60.00 USD, split between Taylor, Casey and Blake, Taxi 20.00 USD, split between Casey and Blake, and Tickets 20.00 USD, split only with Blake, and there are no other expenses; Blake and Casey are removed from Brisbane in that order
- **THEN** from top to bottom are the three rows "Taylor (You)", "Blake" and "Casey"

#### Scenario: a member added later

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and Taylor paid for Dinner 60.00 USD, split between Taylor, Casey and Blake, Taxi 20.00 USD, split between Casey and Blake, and Tickets 20.00 USD, split only with Blake, and there are no other expenses; Riley is added
- **THEN** Riley is below Blake, as "Riley" "Settled up"; after Riley is removed from Brisbane, Balances has no Riley

#### Scenario: a renamed member

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and Taylor paid for Dinner 60.00 USD, split between Taylor, Casey and Blake, Taxi 20.00 USD, split between Casey and Blake, and Tickets 20.00 USD, split only with Blake, and Casey is renamed "Cass"
- **THEN** that row is "Cass"

#### Scenario: a former member who appears only in an expense in the trash

- **WHEN** Brisbane has Dinner 60.00 USD, paid by Taylor and shared by Taylor and Casey, and Taxi 25.00 USD, paid by Casey and shared only by Blake, Blake is removed from Brisbane, and then Taxi is moved to the trash
- **THEN** Balances has no Blake; after "Undo" is tapped in the Undo message, it has Blake again

#### Scenario: part repaid

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and Taylor paid for Dinner 60.00 USD, split between Taylor, Casey and Blake, Taxi 20.00 USD, split between Casey and Blake, and Tickets 20.00 USD, split only with Blake, and Casey repaying Taylor 10.00 USD is recorded
- **THEN** from top to bottom are "Taylor (You)" "Is Owed $70.00" "Paid $100.00 · Share $20.00 · Received $10.00", "Casey" "Owes $20.00" "Share $30.00 · Repaid $10.00", "Blake" "Owes $50.00" "Share $50.00", and Blake's row has no "Repaid" and no "Received"; the nets +7000, −2000 and −5000 add up to 0

#### Scenario: repaid in full

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and Taylor paid for Dinner 60.00 USD, split between Taylor, Casey and Blake, Taxi 20.00 USD, split between Casey and Blake, and Tickets 20.00 USD, split only with Blake, and Casey repaying Taylor 30.00 USD and Blake repaying Taylor 50.00 USD are recorded
- **THEN** from top to bottom are "Taylor (You)" "Settled up" "Paid $100.00 · Share $20.00 · Received $80.00", "Casey" "Settled up" "Share $30.00 · Repaid $30.00", "Blake" "Settled up" "Share $50.00 · Repaid $50.00"

#### Scenario: repaid too much

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and Taylor paid for Dinner 60.00 USD, split between Taylor, Casey and Blake, Taxi 20.00 USD, split between Casey and Blake, and Tickets 20.00 USD, split only with Blake, and only Casey repaying Taylor 40.00 USD is recorded
- **THEN** Taylor is "Is Owed $40.00", Casey is "Is Owed $10.00" and "Share $30.00 · Repaid $40.00", and Blake is "Owes $50.00"

#### Scenario: the same person both repaid and received

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and Taylor paid for Dinner 60.00 USD, split between Taylor, Casey and Blake, Taxi 20.00 USD, split between Casey and Blake, and Tickets 20.00 USD, split only with Blake, and Casey repaying Taylor 10.00 USD and Taylor repaying Casey 4.00 USD are recorded
- **THEN** Taylor is "Is Owed $74.00" and "Paid $100.00 · Share $20.00 · Repaid $4.00 · Received $10.00", and Casey is "Owes $24.00" and "Share $30.00 · Repaid $10.00 · Received $4.00"

#### Scenario: a currency only a repayment uses

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and it has Dinner 60.00 USD, paid by Taylor and split equally between the three, and Sushi 3000 JPY, paid by Casey and split between Taylor and Casey; Taylor repaying Casey 1500 JPY is recorded, and then Sushi is moved to the trash
- **THEN** there are still the two sections "JPY" and "USD"; the "JPY" section is "Taylor (You)" "Is Owed ¥1,500" "Repaid ¥1,500", "Casey" "Owes ¥1,500" "Received ¥1,500", "Blake" "Settled up"

#### Scenario: a former member who appears only in a repayment

- **WHEN** Brisbane has only Coffee 20.00 USD, paid by Taylor and split only with Taylor, Blake repaying Casey 5.00 USD is recorded, and then Blake is removed from Brisbane
- **THEN** Balances still has Blake, below Casey: "Blake" "Is Owed $5.00" "Repaid $5.00"; Casey is "Owes $5.00"

#### Scenario: a deleted repayment

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and Taylor paid for Dinner 60.00 USD, split between Taylor, Casey and Blake, Taxi 20.00 USD, split between Casey and Blake, and Tickets 20.00 USD, split only with Blake, and after Casey repaying Taylor 10.00 USD is recorded, this repayment is deleted (ledger's LEDGER-377.1)
- **THEN** from top to bottom are "Taylor (You)" "Is Owed $80.00" "Paid $100.00 · Share $20.00", "Casey" "Owes $30.00" "Share $30.00", "Blake" "Owes $50.00" "Share $50.00", and no row has "Repaid" or "Received"; the nets +8000, −3000 and −5000 add up to 0

#### Scenario: nothing but the net

- **WHEN** Brisbane has Taylor, Casey and Blake, and its only expense is Coffee 20.00 USD, paid by Taylor and split only with Taylor
- **THEN** from top to bottom are "Taylor (You)" "Settled up" "Paid $20.00 · Share $20.00", "Casey" "Settled up", "Blake" "Settled up", with nothing below Casey's and Blake's names

#### Scenario: in Traditional Chinese

- **WHEN** the name is "Taylor", the interface is Traditional Chinese, and Brisbane has only Dinner 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake; Casey repaying Taylor 5.00 USD is recorded
- **THEN** Taylor's row has "已付 US$60.00 · 分攤額 US$20.00 · 已收還款 US$5.00", Casey's "分攤額 US$20.00 · 已還 US$5.00" and Blake's "分攤額 US$20.00"

### Requirement: GROUPS-206.1 A person's row in Balances is read as one item

The mobile app SHALL make the screen reader read each row of Balances (GROUPS-71.4) as one item: the name, the net and then each amount shown below them, separated by ", ", or by "，" in Traditional Chinese.

#### Scenario: a person who paid and received

- **WHEN** the name is "Taylor", Brisbane has only Dinner 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, and Casey repaying Taylor 5.00 USD is recorded; Balances is opened
- **THEN** the three rows read "Taylor (You), Is Owed $35.00, Paid $60.00, Share $20.00, Received $5.00", "Casey, Owes $15.00, Share $20.00, Repaid $5.00" and "Blake, Owes $20.00, Share $20.00"

#### Scenario: a person with nothing below the name

- **WHEN** Riley, whom no expense or repayment involves, is a member of that Brisbane
- **THEN** Riley's row reads "Riley, Settled up"

#### Scenario: in Traditional Chinese

- **WHEN** the interface is Traditional Chinese, and the first scenario's Balances is opened
- **THEN** Taylor's row reads "Taylor（你），應收 US$35.00，已付 US$60.00，分攤額 US$20.00，已收還款 US$5.00"

### Requirement: GROUPS-207.1 (manual) Your net and Balances at every text size

The mobile app SHALL show the whole of every name, amount and word on the card of your net (GROUPS-69.7) and in the rows of Balances (GROUPS-71.4) at every one of the phone's text sizes, neither cut off nor faded out. What does not fit beside what is before it goes below it: the words after an amount on the card, and the net after a name in Balances. An amount below a name in Balances, such as "Received $10.00", moves to the next line as a whole, breaking between its word and its amount only when it is wider than the row by itself, and never inside a word or an amount. An amount that is wider than the row or the card by itself is drawn smaller, just enough to fit on one line.

#### Scenario: four amounts on a narrow phone

- **WHEN** Casey has "Paid $1,234.56", "Share $2,345.67", "Repaid $345.67" and "Received $45.67" in Brisbane, and Balances is opened on a 375 pt wide iPhone and on a 360 dp wide Android phone at the default text size
- **THEN** they take two lines or more, and each line starts with one of the four words

#### Scenario: the largest text size

- **WHEN** next, the phone's text size is set to the largest, and Brisbane's screen and Balances are opened again
- **THEN** the card's amount and words, the names, the nets and the four amounts can all be read in full, the words below the amount and the net below the name where they do not fit beside them; an amount too wide for its line at that size, such as "$1,234,567.89", is smaller than the others and on one line

#### Scenario: Traditional Chinese

- **WHEN** next, the interface is changed to Traditional Chinese
- **THEN** no line of a row begins or ends in the middle of "已付", "分攤額", "已還", "已收還款" or an amount

### Requirement: GROUPS-178.1 An unarchived group's Balances has Record Repayment

WHILE a group is not archived and is not a read-only copy, the mobile app SHALL show on its Balances another section above the currency sections and below the "Everyone is settled up" line (GROUPS-181.1), with only one row in it: a button with the role button and the accessibility label "Record Repayment", with a "›" on the right, which, when tapped, opens this group's New Repayment (ledger's LEDGER-340.1), opening only one when tapped two times in a row; this row is there even when everyone's net is 0. The Balances of an archived group or a read-only copy has no such row.

#### Scenario: an unarchived group

- **WHEN** Brisbane's Balances is opened
- **THEN** above the first section is the "Record Repayment" row, with a "›" on the right; tapping it opens Brisbane's New Repayment

#### Scenario: everyone settled

- **WHEN** everyone's net in Brisbane is 0, and its Balances is opened
- **THEN** there is still the "Record Repayment" row

#### Scenario: tapping two times in a row

- **WHEN** "Record Repayment" is tapped two times in a row
- **THEN** only one New Repayment opens; closing it once goes back to Balances

#### Scenario: an archived group

- **WHEN** after Brisbane is archived, its screen is opened from Archived Groups, and your net is tapped
- **THEN** Balances has no "Record Repayment"

#### Scenario: a read-only copy

- **WHEN** after Brisbane becomes a read-only copy, its Balances is opened
- **THEN** Balances has no "Record Repayment"

### Requirement: GROUPS-72.4 A group's card shows the number of members

The mobile app SHALL show the group's number of members on the group's card, to the right of the group's name line, "1 member" when there is one, and "<count> members" otherwise; former members are not counted; on a read-only copy, GROUPS-153.1 says what shows in its place. The group's name is bold. At a very large text size, the number of members moves to the line below the name (GROUPS-104.1).

#### Scenario: a newly created group

- **WHEN** "Brisbane" is created at the default text size
- **THEN** Brisbane's card is "Brisbane" and "1 member", in that order, with "1 member" to the right of "Brisbane"

#### Scenario: adding members

- **WHEN** Casey and Blake are added, in that order, to Brisbane, whose only member is you, and then the user goes back to the Groups root screen
- **THEN** the card has "3 members"

#### Scenario: removing and adding back

- **WHEN** Brisbane has you, Casey and Blake, and Blake is removed from Brisbane
- **THEN** the card has "2 members"; after Blake is added back, it has "3 members"

### Requirement: GROUPS-181.1 Balances says Everyone is settled up when everyone is settled

WHILE a group's Balances has at least one currency section (GROUPS-71.4), and the net of every row in every section is 0, the former members listed included, the mobile app SHALL show one line "Everyone is settled up" in the secondary text color at the very top of Balances, above the "Record Repayment" section (GROUPS-178.1) and the currency sections: it is text, not a button, and takes only one line. When anyone's net in any currency is not 0, there SHALL be no such line, even when your own net is 0; nets in different currencies are not added up or converted, so amounts in two currencies that would cancel out exactly after conversion do not count as settled. The Balances of an archived group or a read-only copy shows it by this requirement too. This line follows the stored data: on a Balances still open, once a repayment is saved (ledger's LEDGER-344.1), it shows or takes it away by the new nets without being reopened. "Settled up" on the group's screen and card still speaks only of your own net (GROUPS-69.7, GROUPS-73.4).

#### Scenario: all repaid

- **WHEN** the name is "Taylor", Brisbane has only Dinner 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, and Casey repaying Taylor 20.00 USD and Blake repaying Taylor 20.00 USD are recorded
- **THEN** Balances, from top to bottom, is "Everyone is settled up", the "Record Repayment" row, and then three rows of "Settled up"

#### Scenario: you are settled, others are not yet

- **WHEN** the name is "Taylor", Brisbane has only Dinner 60.00 USD, paid by Casey and split between Taylor, Casey and Blake, and Taylor repaying Casey 20.00 USD is recorded
- **THEN** your net on the group's screen is "Settled up"; Balances has no "Everyone is settled up": Blake is still "Owes $20.00"

#### Scenario: two currencies

- **WHEN** Brisbane has Lunch 30.00 USD, paid by Taylor and split equally between Taylor and Casey, and Sushi 3000 JPY, paid by Casey and split equally between Taylor and Casey; Casey repaying Taylor 15.00 USD is recorded
- **THEN** every row of the USD section is "Settled up", but Balances has no "Everyone is settled up": Taylor still owes ¥1,500; only after Taylor repaying Casey 1500 JPY is also recorded does it have it

#### Scenario: a Balances still open

- **WHEN** Casey owes Taylor 20.00 USD, everyone else is settled, New Repayment is opened from Balances, and Casey repaying Taylor 20.00 USD is recorded
- **THEN** after the form closes, the Balances still open has "Everyone is settled up" added at the very top

#### Scenario: a former member still owes

- **WHEN** Blake owes Taylor 20.00 USD, Casey has repaid in full, and Blake is removed from Brisbane
- **THEN** Balances has no "Everyone is settled up"; only after Blake repaying Taylor 20.00 USD is recorded does it have it

#### Scenario: an archived group

- **WHEN** Brisbane, where everyone is settled, is archived, its screen is opened from Archived Groups, and your net is tapped
- **THEN** at the very top of Balances is "Everyone is settled up", and there is no "Record Repayment"

### Requirement: GROUPS-73.4 A group's card shows your share and net

The mobile app SHALL always show two lines on a group's card below the name line, each taking only one line, its end fading out with a gradient when it does not fit (SHELL-68.1): when the group has no expenses that are not in the trash and no repayments that are not in the trash, they are "No spending yet" and a blank line; when your net has currencies both greater than 0 and less than 0, they are "You owe: <the absolute value of the net in each currency whose net is less than 0>" and "You're owed: <the net in each currency whose net is greater than 0>"; otherwise they are "Your share: <your share in each currency>", and "You owe: <…>", "You're owed: <…>", or "Settled up" when the net in every currency is 0. The currencies in one line are sorted by currency code and separated by ", "; the currencies of the "Your share" line are those the group's expenses that are not in the trash and its repayments that are not in the trash use, your share does not count repayments (ledger's LEDGER-353.2), and the net counts repayments that are not in the trash (GROUPS-75.3). The card's accessibility label is still the one of GROUPS-2.2, and after reading the accessibility label, the screen reader reads, in order, the number of members and each line that has content.

#### Scenario: two directions

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and it has Groceries 120.00 AUD, paid by Taylor and split between Taylor and Casey, and Tickets 60.00 USD, paid by Casey and split between Taylor, Casey and Blake
- **THEN** Brisbane's card is, in order, "Brisbane", "3 members", "You owe: $20.00" and "You're owed: A$60.00", with no "Your share"

#### Scenario: several currencies in the same direction

- **WHEN** the name is "Taylor", and Brisbane has Groceries 120.00 AUD, paid by Taylor and split between Taylor and Casey, and Dinner 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake
- **THEN** the card has "Your share: A$60.00, $20.00" and "You're owed: A$60.00, $40.00"

#### Scenario: even

- **WHEN** the name is "Taylor", and Brisbane has only Coffee 20.00 USD, paid by Taylor and split only with Taylor
- **THEN** the card has "Your share: $20.00" and "Settled up"

#### Scenario: an expense that does not involve you

- **WHEN** the name is "Taylor", and Brisbane has only Taxi 25.00 USD, paid by Casey and split only with Blake
- **THEN** the card has "Your share: $0.00" and "Settled up"

#### Scenario: no expenses yet

- **WHEN** Brisbane has no expenses yet
- **THEN** the card is, in order, "Brisbane", "1 member" and "No spending yet"

#### Scenario: the screen reader

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, it has Groceries 120.00 AUD, paid by Taylor and split between Taylor and Casey, and Tickets 60.00 USD, paid by Casey and split between Taylor, Casey and Blake, and the screen reader reads Brisbane's card
- **THEN** it reads the accessibility label "Open Brisbane", and then, in order, "3 members", "You owe: $20.00" and "You're owed: A$60.00"

#### Scenario: after adding from the Expenses tab

- **WHEN** the name is "Taylor", Brisbane has Casey and Blake and no expenses, Taxi 25.00 USD, paid by Casey and split only with Taylor, is added to Brisbane on the Expenses tab, and then the Groups tab is selected
- **THEN** Brisbane's card has "Your share: $25.00" and "You owe: $25.00"

#### Scenario: after repaying in full

- **WHEN** the name is "Taylor", Brisbane has only Dinner 60.00 USD, paid by Casey and split between Taylor, Casey and Blake, Taylor repaying Casey 20.00 USD is recorded, and the user goes back to the Groups root screen
- **THEN** the card has "Your share: $20.00" and "Settled up"

#### Scenario: only a repayment left

- **WHEN** the name is "Taylor", Brisbane has only Dinner 60.00 USD, paid by Casey and split between Taylor, Casey and Blake, Taylor repaying Casey 20.00 USD is recorded, and then Dinner is moved to the trash
- **THEN** the card has "Your share: $0.00" and "You're owed: $20.00", and no "No spending yet"

#### Scenario: a deleted repayment

- **WHEN** the name is "Taylor", Brisbane has only Dinner 60.00 USD, paid by Casey and split between Taylor, Casey and Blake, and after Taylor repaying Casey 20.00 USD is recorded, this repayment is deleted (ledger's LEDGER-377.1)
- **THEN** the card changes from "Your share: $20.00" and "Settled up" to "Your share: $20.00" and "You owe: $20.00"

#### Scenario: only a repayment in the trash left

- **WHEN** the name is "Taylor", Brisbane has only Dinner 60.00 USD, paid by Casey and split between Taylor, Casey and Blake, Taylor repaying Casey 20.00 USD is recorded and then deleted (ledger's LEDGER-377.1), and Dinner is then moved to the trash
- **THEN** the card has "No spending yet"

### Requirement: GROUPS-74.1 Does not show No spending yet before the expenses have been read

WHILE the Groups root screen has not yet finished reading the stored expenses, the mobile app SHALL not show GROUPS-73.4's "No spending yet" on a group's card.

#### Scenario: opening the app

- **WHEN** the name is "Taylor", and while Brisbane has Dinner 100.01 USD, paid by Casey and split between Blake, Taylor and Casey in that order, the Groups tab is opened, and the Groups root screen has not yet finished reading the stored expenses
- **THEN** Brisbane's card has no "No spending yet"; after reading finishes, it has "Your share: $33.34"

### Requirement: GROUPS-75.3 A group's amounts do not count expenses and repayments in the trash

The mobile app SHALL make a group's amounts count neither this group's expenses in the trash nor its repayments in the trash (ledger's LEDGER-377.1): a repayment in the trash is not counted in anyone's repaid, received or net (GROUPS-69.7, GROUPS-71.4, GROUPS-73.4, GROUPS-152.2, GROUPS-181.1); when no other expense or repayment uses its currency, Balances has no section for that currency, and the card's "Your share" does not have that currency either; former members who appear only in it are not listed on Balances, and the group does not count as having repayments because of it (GROUPS-68.10). Once a group's expense or repayment is moved to the trash or restored from the trash, or an edit of a repayment (ledger's LEDGER-374.2) is saved, the group's screen, Balances and the group's card, when they appear again, all show amounts calculated from the new state; after a repayment is deleted, its deletion is undone, or it is restored, the group's screen has the new amounts without being reopened. Repayments do not go into the trash along with expenses, and when a group's expenses are all in the trash, its repayments that are not in the trash still count toward the nets.

#### Scenario: moving to the trash

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, it has Dinner 60.00 USD, paid by Taylor, and Taxi 30.00 USD, paid by Casey, both split between Taylor, Casey and Blake, and then Dinner is moved to the trash
- **THEN** the total on Brisbane's screen is "$30.00", and your net is "You owe $10.00"; Balances is "Taylor (You)" "Owes $10.00" "Share $10.00", "Casey" "Is Owed $20.00" "Paid $30.00 · Share $10.00", "Blake" "Owes $10.00" "Share $10.00"; the card has "Your share: $10.00" and "You owe: $10.00"

#### Scenario: restoring

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, it has Dinner 60.00 USD, paid by Taylor, and Taxi 30.00 USD, paid by Casey, both split between Taylor, Casey and Blake; after Dinner is moved to the trash, "Undo" is tapped in the Undo message, or Dinner is restored on Brisbane's Deleted Expenses
- **THEN** the total is "$90.00" again, your net is "You're owed $30.00", and the card has "Your share: $30.00" and "You're owed: $30.00"

#### Scenario: all in the trash

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, it has Dinner 60.00 USD, paid by Taylor, and Taxi 30.00 USD, paid by Casey, both split between Taylor, Casey and Blake, and Dinner and Taxi are both moved to the trash
- **THEN** Brisbane's screen has no period row, total or net of yours, and shows "No expenses in this group yet."; the card has "No spending yet"

#### Scenario: all in the trash, but with a repayment

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, it has Dinner 60.00 USD, paid by Taylor, and Taxi 30.00 USD, paid by Casey, both split between Taylor, Casey and Blake, and after Casey repaying Taylor 10.00 USD is recorded, Dinner and Taxi are both moved to the trash
- **THEN** Brisbane's screen has the period row "Group Total", the total "—" and your net "You owe $10.00", and still shows "No expenses in this group yet."; Balances is "Taylor (You)" "Owes $10.00" "Received $10.00", "Casey" "Is Owed $10.00" "Repaid $10.00", "Blake" "Settled up"

#### Scenario: deleting a repayment

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, it has only Dinner 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, Casey repaying Taylor 20.00 USD is recorded, and then this repayment is deleted
- **THEN** your net on Brisbane's screen changes from "You're owed $20.00" to "You're owed $40.00"; Balances is "Taylor (You)" "Is Owed $40.00" "Paid $60.00 · Share $20.00", "Casey" "Owes $20.00" "Share $20.00", "Blake" "Owes $20.00" "Share $20.00", and no row has "Repaid" or "Received"; the card has "Your share: $20.00" and "You're owed: $40.00"

#### Scenario: restoring a repayment

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, it has only Dinner 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, Casey repaying Taylor 20.00 USD is recorded and then deleted, and "Undo" is tapped in the Undo message, or this repayment is restored on Brisbane's Deleted Expenses
- **THEN** your net is "You're owed $20.00" again; on Balances, Taylor is "Is Owed $20.00" and "Received $20.00", Casey is "Settled up" and "Repaid $20.00", and Blake is "Owes $20.00"

#### Scenario: deleting one and keeping another

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, it has only Dinner 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, Casey repaying Taylor 20.00 USD and Blake repaying Taylor 5.00 USD are recorded, and only Casey's is deleted
- **THEN** your net is "You're owed $35.00"; on Balances, Taylor is "Is Owed $35.00" and "Received $5.00", Casey is "Owes $20.00", with no "Repaid", and Blake is "Owes $15.00" and "Repaid $5.00"; the nets +3500, −2000 and −1500 add up to 0

#### Scenario: deleting after everyone is settled

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, it has only Dinner 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, Casey repaying Taylor 20.00 USD and Blake repaying Taylor 20.00 USD are recorded, and the very top of Balances is "Everyone is settled up"; Blake's is deleted
- **THEN** Balances has no "Everyone is settled up", and Blake is "Owes $20.00"

#### Scenario: a currency only a repayment in the trash uses

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and it has Dinner 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, and Sushi 3000 JPY, paid by Casey and split between Taylor and Casey; Taylor repaying Casey 1500 JPY is recorded, Sushi is moved to the trash, and then this repayment is deleted
- **THEN** Balances has only USD amounts, with no "JPY" or "USD" title; the card has "Your share: $20.00" and "You're owed: $40.00", with no JPY amount

#### Scenario: a former member who appears only in a repayment in the trash

- **WHEN** Brisbane has only Coffee 20.00 USD, paid by Taylor and split only with Taylor, Blake repaying Casey 5.00 USD is recorded, Blake is removed from Brisbane, and then this repayment is deleted
- **THEN** Balances has no Blake; Casey is "Settled up", with nothing below it

#### Scenario: the expense and the repayment both in the trash

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, it has only Dinner 60.00 USD, paid by Taylor and split between Taylor, Casey and Blake, and Casey repaying Taylor 20.00 USD is recorded; Dinner is moved to the trash, and then this repayment is deleted
- **THEN** Brisbane's screen has no period row, total or net of yours, and shows "No expenses in this group yet."; the card has "No spending yet"

### Requirement: GROUPS-76.1 (e2e) A name form can save or cancel with one tap while the keyboard is open

WHILE the keyboard of Rename Group or Rename Member is open, the mobile app SHALL keep the name field, Cancel and Save visible and usable: after the user types a valid new name, one tap on Save saves and goes back to the screen before, and one tap on Cancel discards this change and goes back to the screen before, without first having to tap once to dismiss the keyboard.

#### Scenario: Rename Group

- **WHEN** Tokyo is typed on Brisbane's Rename Group, the keyboard stays open, and Save is tapped once
- **THEN** the group's screen shows again, with the name Tokyo; after it is reopened, Osaka is typed and Cancel is tapped once, and the group's screen shows again, still Tokyo

#### Scenario: Rename Member

- **WHEN** Casey K. is typed on Casey's Rename Member, the keyboard stays open, and Save is tapped once
- **THEN** Members shows again, with the member Casey K.; after it is reopened, Casey L. is typed and Cancel is tapped once, and Members shows again, still Casey K.

#### Scenario: larger text

- **WHEN** a name form is opened on a smaller screen or at a larger text size
- **THEN** the name field can be used by growing or scrolling the sheet; Cancel and Save stay in the header, not hidden by the keyboard

### Requirement: GROUPS-77.1 A group's amounts use the currency format of the phone's region

The mobile app SHALL show amounts on the Groups root screen, a group's screen and Balances in the currency format of the phone's region (LEDGER-40.3).

#### Scenario: the phone's language is not English

- **WHEN** the phone's first preferred language and region is French (Australia), Brisbane has Taylor, Casey and Blake, and Taylor paid 60.00 AUD, split equally between the three
- **THEN** Brisbane on the Groups root screen has "Your share: $20.00" and "You're owed: $40.00"; the total on Brisbane's screen is "$60.00", and your net is "You're owed $40.00"; on Balances, Taylor is "Is Owed $40.00" and "Paid $60.00 · Share $20.00", none of them in a format like "20,00 $AU"

### Requirement: GROUPS-78.1 (e2e) Dragging diagonally right or scrolling the list closes a revealed Archive

WHILE a group's card reveals "Archive", WHEN the user drags right from this card or from the revealed "Archive" past half the revealed width, or swipes right quickly, or scrolls the Groups root screen, the mobile app SHALL close this card and disable "Archive", without tapping "Archive" or opening the group's screen; when the finger starts moving with a horizontal offset greater than the vertical offset, it is a drag right, and the list does not scroll until the finger lifts; when it starts moving with a vertical offset greater than or equal to the horizontal offset, it is a scroll of the list, and once the direction is decided, it does not change until the finger lifts. Its counterpart for an expense card: ledger's LEDGER-88.1.

#### Scenario: dragging diagonally right and down

- **WHEN** the Groups root screen has enough groups to scroll, one card is swiped left to reveal "Archive", and then the user drags from this card about 120 pt right and about 80 pt down and lifts the finger
- **THEN** "Archive" closes and is disabled

#### Scenario: the list does not move with it

- **WHEN** the Groups root screen has enough groups to scroll, one card is swiped left to reveal "Archive", and the user drags from this card about 300 pt right and about 220 pt up and lifts the finger
- **THEN** "Archive" closes, the list does not scroll, and this card is still where it was

#### Scenario: mostly dragging up or down

- **WHEN** the Groups root screen has enough groups to scroll, one card is swiped left to reveal "Archive", and the user drags from this card about 120 pt right and about 390 pt up and lifts the finger
- **THEN** the list scrolls, and "Archive" closes

#### Scenario: dragging right from the revealed Archive

- **WHEN** a card reveals "Archive", and the user drags from "Archive" about 80 pt right and lifts the finger
- **THEN** "Archive" closes, it was not tapped, and the group has not been archived

#### Scenario: scrolling the list from another card

- **WHEN** the Groups root screen has enough groups to scroll, and while a card reveals "Archive", the user drags from another card about 390 pt up
- **THEN** the list scrolls, "Archive" closes, the group's screen does not open, and the group has not been archived

#### Scenario: Android

- **WHEN** on an Android phone with a screen of 360×640 dp, the Groups root screen has enough groups to scroll, and each time after one card is swiped left to reveal "Archive", the user drags from this card about 110 dp right and about 60 dp down; about 270 dp right and about 160 dp up; about 110 dp right and about 290 dp up; from "Archive" about 70 dp right; and from another card about 290 dp up
- **THEN** "Archive" closes after each drag, and after the first it is also disabled; in the second the list does not scroll and this card is still where it was, and in the third and the fifth the list scrolls; "Archive" is not tapped, the group's screen does not open, and the group has not been archived

### Requirement: GROUPS-79.2 (e2e) The list does not scroll while a group's card is dragged left

WHEN the user starts a drag from a group's card that does not reveal "Archive", and the finger starts moving with a horizontal offset greater than the vertical offset, the mobile app SHALL allow vertical drift of the finger, not scroll the list until the finger lifts, reveal "Archive" by GROUPS-47.1 when dragged left, and trigger it by SHELL-69.1 when dragged past the position there; when the finger starts moving with a vertical offset greater than or equal to the horizontal offset, it is a scroll of the list, which does not reveal "Archive", and once the direction is decided, it does not change until the finger lifts. Its counterpart for an expense card: ledger's LEDGER-89.2.

#### Scenario: dragging diagonally left

- **WHEN** the Groups root screen has enough groups to scroll, and the user drags from one card about 200 pt left and about 150 pt up and lifts the finger
- **THEN** this card reveals "Archive", the list does not scroll, and this card is still where it was

#### Scenario: mostly dragging up or down

- **WHEN** the Groups root screen has enough groups to scroll, and the user drags from one card about 120 pt left and about 390 pt up and lifts the finger
- **THEN** the list scrolls, and "Archive" is not revealed

#### Scenario: Android

- **WHEN** on an Android phone with a screen of 360×640 dp, the Groups root screen has enough groups to scroll, and the user drags from one card about 180 dp left and about 110 dp up; later, while no card reveals "Archive", the user drags from one card about 110 dp left and about 290 dp up; neither drag goes left past the position of SHELL-69.1
- **THEN** after the first drag this card reveals "Archive", the list does not scroll, and this card is still where it was; after the second the list scrolls, and "Archive" is not revealed

### Requirement: GROUPS-80.1 (e2e) On iOS 26 or later, dragging horizontally right from a closed card goes back

WHERE iOS 26 or later, WHILE an unarchived group's screen is open, WHEN the user drags almost horizontally right from an expense card that does not reveal "Delete", the mobile app SHALL go back to the screen before; for a more diagonal drag, the system decides whether to go back or scroll the list.

#### Scenario: dragging horizontally right

- **WHEN** Brisbane is opened from the Groups root screen, and the user drags from Dinner's card horizontally about 280 pt right
- **THEN** the Groups root screen shows again

#### Scenario: a more diagonal drag

- **WHEN** Brisbane is opened from the Groups root screen, and the user drags from Dinner's card about 280 pt right and about 90 pt up
- **THEN** the system may scroll the list and stay on Brisbane's screen, and the card neither reveals anything nor opens the details screen

### Requirement: GROUPS-100.1 The large title on a group's screen

The mobile app SHALL show the group's name in large type below the header of the group's screen, and not show the name in the header; only after the large title scrolls off the screen does the header show the name. The large title is a button, with the group's name as the accessibility label, collapsed by default to take only one line; one tap expands it to the full name, and another tap collapses it; on an unarchived group, a long press opens Rename Group (GROUPS-40.4), and the screen reader reads the accessibility hint "Shows the full name. Long press renames the group."; an archived group has no such hint. When the group cannot be found, the header is as GROUPS-21.1 says.

#### Scenario: opening a group

- **WHEN** Brisbane's screen is opened
- **THEN** the header has no "Brisbane"; below the header is a button with the accessibility label "Brisbane", marked as collapsed, with the accessibility hint "Shows the full name. Long press renames the group."

#### Scenario: expanding and collapsing

- **WHEN** a group whose name is 300 "a" is opened, the large title is tapped, and then tapped once more
- **THEN** after the first tap, it is marked as expanded and shows the full 300 "a"; after the second tap, it is marked as collapsed and takes only one line

#### Scenario: an archived group

- **WHEN** the archived Brisbane's screen is opened, and the large title is tapped
- **THEN** it is marked as expanded, with no accessibility hint

#### Scenario: scrolling off the screen

- **WHEN** Brisbane's screen is scrolled down until the large title scrolls off the screen
- **THEN** the header shows "Brisbane"

#### Scenario: a group that cannot be found

- **WHEN** a group's screen is opened with a group ID that does not exist
- **THEN** the header is "Group Details", and there is no large title

### Requirement: GROUPS-101.1 (manual) A long group name shrinks first, then fades out

The mobile app SHALL make the large title on a group's screen, when it does not fit, first shrink, down to 24 pt at the smallest, and only when it still does not fit, fade out at its end with a gradient (SHELL-68.1); when expanded, it keeps the same text size and wraps to show the full name.

#### Scenario: a somewhat long name

- **WHEN** a group named "Brisbane Road Trip 2026" is opened
- **THEN** the large title shrinks until it fits, with no gradient

#### Scenario: a very long name

- **WHEN** a group whose name is 300 "a" is opened, and then the large title is tapped
- **THEN** when collapsed, the text size is 24 pt, and the end fades out with a gradient; when expanded, the text size does not change, and the full name shows

### Requirement: GROUPS-107.3 The messages on a group's screen show how many expenses have a mark

WHILE a shared ledger has expenses with a mark, that is, expenses that need review or possible duplicates (sync), the mobile app SHALL show a button in the messages on its screen (GROUPS-177.2): LEDGER-151.1's icon, followed by "1 expense needs review", or "<count> expenses need review" when there is more than one, with a "›" on the right; the count is all of this group's expenses with a mark, an expense that both needs review and is a possible duplicate counting only once, and the expense a possible duplicate may duplicate not counting, and it follows neither the period, the filter nor the search; it is below the two sentences of SYNC-75.2 and SYNC-83.2, and on an archived shared ledger it shows above the read-only message (GROUPS-55.3); the screen reader reads it as one button, reading this sentence, but not the icon and the "›", and then the accessibility hint "Opens the first one"; tapping it pushes the details screen of the first one as GROUPS-63.1 says, that is, the first of these expenses in the order of LEDGER-28.1, whatever the screen's sort order and whichever mark it has, and tapped two times in a row, it still pushes only one. When the group has no expenses with a mark, it SHALL not show this button; another group's screen counts only its own.

#### Scenario: one

- **WHEN** Brisbane is a shared ledger, you change the amount of Dinner, dated `2026-10-30`, to 120.00, and afterwards another phone's 90.00 is applied (sync), and Brisbane's screen is opened
- **THEN** below your net is a button "1 expense needs review", with LEDGER-151.1's icon before it and a "›" on the right, and below that is "Oct 30, 2026", the date above the first card; the screen reader reads a button "1 expense needs review" and the hint "Opens the first one"

#### Scenario: two

- **WHEN** Brisbane is a shared ledger where Dinner needs review, and it also has Taxi, dated `2026-10-29`, which needs review too
- **THEN** the button is "2 expenses need review"

#### Scenario: tapping it

- **WHEN** Dinner (`2026-10-30`) and Taxi (`2026-10-29`) both need review, the sort order of Brisbane's screen is Oldest First, and "2 expenses need review" is tapped
- **THEN** the Groups tab is still selected, the Groups tab's stack, from bottom to top, is "Groups", "Brisbane" and "Expense", the URL is `/groups/expenses/` followed by Dinner's ID, and at the very top of the details screen is the mark's block (LEDGER-152.6)

#### Scenario: tapping two times in a row

- **WHEN** "1 expense needs review" is tapped two times in a row on the screen of Brisbane, where only Dinner needs review
- **THEN** only one details screen is pushed; going back once goes back to Brisbane's screen

#### Scenario: after dealing with them

- **WHEN** Dinner (`2026-10-30`) and Taxi (`2026-10-29`) both need review; "Keep Current" is tapped on Dinner's details screen and the user goes back; afterwards "Use Mine" is tapped on Taxi's details screen and the user goes back
- **THEN** after going back the first time, the button is "1 expense needs review", and tapping it opens Taxi; after going back the second time, there is no such button

#### Scenario: not following the period, the filter and the search

- **WHEN** today is `2026-10-30`, the only expense that needs review is Hotel on `2026-09-15`, which is now $90.00, and Brisbane also has Taxi ($100.01) today; the period of Brisbane's screen is this month, or the period is the whole period and the filter is the Min of Amount "95", or "taxi" is being searched for
- **THEN** in each case, the screen has only Taxi's card, and still has "1 expense needs review"; tapping it opens Hotel's details screen

#### Scenario: an expense in the trash

- **WHEN** only Dinner needs review, it is moved to the trash, and then Undo is tapped
- **THEN** after it is moved to the trash, there is no such button; after Undo, it is "1 expense needs review" again

#### Scenario: with the two sentences of sync

- **WHEN** Brisbane is stopped at an event of format version 2 (SYNC-75.2), and Dinner needs review too
- **THEN** the messages, from top to bottom, are "This group has changes from a newer version of the app. Update the app to see them." and "1 expense needs review"

#### Scenario: an archived shared ledger

- **WHEN** Brisbane is archived while Dinner needs review, its screen is opened from Archived Groups, and "1 expense needs review" is tapped
- **THEN** the messages, from top to bottom, are "1 expense needs review", "Archived group. Expenses and allocations are read-only." and "Restore Group"; after the tap, `/settings/archived-groups/expenses/` followed by Dinner's ID is pushed on the Settings tab

#### Scenario: no expenses with a mark

- **WHEN** the screen of Brisbane, where no expense has been replaced and there are no possible duplicates, and the screen of Tokyo, which is not a shared ledger, are opened; or Tokyo's screen is opened while Brisbane's Dinner needs review
- **THEN** none of them has this button

#### Scenario: a possible duplicate

- **WHEN** Brisbane is a shared ledger, and after Dinner is added, the first event of another phone's Supper is applied (sync), Brisbane's screen is opened, and "1 expense needs review" is tapped
- **THEN** the button is "1 expense needs review", not 2: Supper counts, and Dinner, the expense it may duplicate, does not; the tap pushes Supper's details screen, at the very top of which is the possible duplicate block (LEDGER-157.2)

#### Scenario: one of each of the two marks

- **WHEN** Brisbane's Taxi (`2026-10-29`) needs review, Supper on `2026-10-30` is a possible duplicate, and "2 expenses need review" is tapped
- **THEN** the button is "2 expenses need review"; the tap pushes Supper's details screen

#### Scenario: the one that needs review has the later date

- **WHEN** Supper on `2026-10-29` is a possible duplicate, Taxi on `2026-10-30` needs review, and "2 expenses need review" is tapped
- **THEN** the tap pushes Taxi's details screen, at the very top of which is LEDGER-152.6's block: which comes first depends only on the order of LEDGER-28.1, not on the kind of mark

#### Scenario: one expense with the two kinds of mark

- **WHEN** Dinner both needs review and is a possible duplicate (LEDGER-156.1), and Brisbane has no other expense with a mark
- **THEN** the button is "1 expense needs review"; after "Keep Current" is tapped on Dinner's details screen, it is still "1 expense needs review", and after "Not a Duplicate" is tapped too, there is no such button

#### Scenario: after dealing with a possible duplicate

- **WHEN** Supper is Brisbane's only expense with a mark, and "Not a Duplicate" is tapped on its details screen and the user goes back; or "Delete This Expense" is tapped
- **THEN** in each case, back on Brisbane's screen, there is no such button

#### Scenario: another phone said it is not a duplicate

- **WHEN** Supper, which may duplicate Dinner, is Brisbane's only expense with a mark, and while Brisbane's screen is open showing "1 expense needs review", an event saying Dinner and Supper are not duplicates is applied (sync)
- **THEN** this button goes away without the screen being reopened

#### Scenario: relaunching

- **WHEN** the app is relaunched while Dinner needs review, and Brisbane's screen is opened
- **THEN** it is still "1 expense needs review"

### Requirement: GROUPS-102.1 Opening Group Categories from Group actions

WHEN the user chooses "Categories" in Group actions, the mobile app SHALL open a sheet covering the group's screen, with the URL `/manage-categories?scopeKind=group&spaceId=<group ID>` and this group's Group Categories as its content (CATEGORIES-23.4); it closes when "Close" is tapped, when it is swiped down on iOS, or when the back button is pressed on Android, going back to the group's screen. For an archived group, it opens read-only (CATEGORIES-43.2).

#### Scenario: opening

- **WHEN** "Categories" is chosen in Group actions on Brisbane's screen
- **THEN** the URL is `/manage-categories`, with `scopeKind=group` and Brisbane's group ID added; the title is "Group Categories", listing Brisbane's categories

#### Scenario: closing

- **WHEN** "Close" is tapped on Brisbane's Group Categories
- **THEN** Brisbane's screen shows again

#### Scenario: an archived group

- **WHEN** after Brisbane is archived, "Categories" is chosen in Group actions on its screen
- **THEN** a read-only Group Categories opens, with no "Add category"

### Requirement: GROUPS-103.1 (manual) Group cards are the same height

The mobile app SHALL make every group card on the Groups root screen the same height, whether its content is two lines of amounts or "No spending yet".

#### Scenario: several kinds of cards

- **WHEN** there are Brisbane, which has no expenses yet, Tokyo, which is even, and Paris, which has both You owe and You're owed
- **THEN** the three cards are the same height

#### Scenario: the largest text size

- **WHEN** on iOS, the text size is set to the largest accessibility text size, and there are Brisbane, which has no expenses yet, Tokyo, which is even, and Paris, which has both You owe and You're owed
- **THEN** the three cards are still the same height, and the name, the number of members and the two lines below are all inside the card, not cut off

### Requirement: GROUPS-104.1 At a very large text size, the number of members on a group card goes on the line below the name

WHILE the phone's text size is one of iOS's accessibility text sizes, or Android's font size is 150% or more, the mobile app SHALL put the number of members on a group's card on the line below the group's name, so that the name uses the full width of the line, still taking only one line, its end fading out with a gradient when it does not fit (SHELL-68.1); at text sizes smaller than these, the number of members is to the right of the name (GROUPS-72.4).

#### Scenario: iOS's accessibility text sizes

- **WHEN** on iOS, the text size is set to the smallest accessibility text size, and "Brisbane" is created; then the text size is set to the largest accessibility text size
- **THEN** at the two text sizes, Brisbane's card is, in order, "Brisbane" and "1 member", with "1 member" on the line below "Brisbane"; "Brisbane" takes only one line, its end fading out with a gradient when it does not fit

#### Scenario: iOS's largest standard text size

- **WHEN** on iOS, the text size is set to the largest text size that is not an accessibility text size, and "Brisbane" is created
- **THEN** "1 member" is still to the right of "Brisbane"

#### Scenario: Android

- **WHEN** on Android, the font size is set to 150%, and "Brisbane" is created; then it is set to 200% and 130%, in that order
- **THEN** at 150% and 200%, "1 member" is on the line below "Brisbane"; at 130%, it is back to the right of "Brisbane"

### Requirement: GROUPS-105.2 A shared ledger with 20 members cannot add more

WHILE an unarchived shared ledger has 20 or more members, the mobile app SHALL not show "Add Member" or the name field on its Members, but show "A shared group can have up to 20 members." at the end of the member list, above the notification section (GROUPS-215.1); once the 20th member is saved, whether newly added or a former member added back, the name field closes. Former members do not count; when members added by other phones take the number of people to more than 20, every one of them stays (SYNC-37.1); when there are fewer than 20 members, it SHALL show "Add Member" as usual, and not show this sentence.

#### Scenario: 20 members

- **WHEN** the shared ledger Brisbane, with you and 19 other members, has its Members opened
- **THEN** the member list is, from top to bottom, 20 members, and last "A shared group can have up to 20 members."; there is no "Add Member", and no name field

#### Scenario: adding the 20th

- **WHEN** the shared ledger Brisbane has 19 members, "Tina" is typed in Members' name field, and Return is pressed
- **THEN** Tina is last among the members, the name field closes, there is no "Add Member", and the member list ends with "A shared group can have up to 20 members."

#### Scenario: removing one

- **WHEN** after Tina was added as Brisbane's 20th member, a member is removed from Brisbane
- **THEN** the member list ends with "Add Member" again, with no "A shared group can have up to 20 members."

#### Scenario: the one added back is the 20th

- **WHEN** the shared ledger Brisbane has 19 members and the former member Member 19, "member 19" is typed in Members' name field and Return is pressed, and then "Add Back" is tapped
- **THEN** Member 19 is last among the members, the name field closes, there is no "Add Member", and the member list ends with "A shared group can have up to 20 members."

#### Scenario: former members do not count

- **WHEN** Brisbane has 21 members, and after two are removed, it becomes a shared ledger
- **THEN** Members lists 19 members and "Add Member", with no "A shared group can have up to 20 members."

#### Scenario: another phone takes the number of people to more than 20

- **WHEN** Brisbane has 20 members, and while Members is open, another phone's event adding Dana is applied, and afterwards two members are removed one by one
- **THEN** at first 21 members are listed, with no "Add Member"; after one is removed, there are 20, still with no "Add Member"; after another is removed, there are 19, ending with "Add Member"

#### Scenario: another phone adds the 20th while the name field is open

- **WHEN** Brisbane has 19 members, and while Members' name field holds "Tina", another phone's event adding Dana is applied; afterwards a member is removed, and then "Add Member" is tapped
- **THEN** first the name field closes, and the member list ends with "A shared group can have up to 20 members."; after "Add Member" is tapped, the name field is empty (GROUPS-29.2)

#### Scenario: not yet a shared ledger

- **WHEN** a group that is not yet a shared ledger has 31 members
- **THEN** Members still ends with "Add Member" (GROUPS-31.4)

### Requirement: GROUPS-106.4 An unarchived group's Members has Invite with Link

WHILE a group is not archived, the mobile app SHALL show on its Members another section above the member list, with only one row in it: a button with the role button and the accessibility label "Invite with Link", with no disclosure chevron, which, when tapped, opens Invite (SHARING-91.2). An archived group's Members has no such row.

#### Scenario: an unarchived group

- **WHEN** the name is "Taylor", and after "Brisbane" is created, its Members is opened
- **THEN** from top to bottom are "Invite with Link", "Taylor (You)" and "Add Member"; "Invite with Link" is a button with the accessibility label "Invite with Link", with no disclosure chevron, outside the member list's section

#### Scenario: a shared ledger with 20 members

- **WHEN** the shared ledger Brisbane, with you and 19 other members, has its Members opened
- **THEN** at the very top is still "Invite with Link", and the member list ends with "A shared group can have up to 20 members." (GROUPS-105.2), with the notification section below it (GROUPS-215.1)

#### Scenario: an archived group

- **WHEN** after Brisbane is archived, its Members is opened
- **THEN** there is no "Invite with Link" (GROUPS-56.3); after it is restored, it has it again

### Requirement: GROUPS-108.2 The Groups root screen lists this phone's requests

WHILE the local data stores requests (sharing), the mobile app SHALL show on the Groups root screen, above the group cards, one request card for each, from top to bottom in the order they were stored: the card shows the name of the group requested, and below it a line by the request's state (sharing): "Waiting for approval" for one waiting for approval, "Not sent" for one not yet sent, "Choose again" for one that must choose again, "Approved" for one approved but not yet fully joined, "Request declined" for one declined, and "Invite no longer valid" for one whose invite is no longer valid; when the state changes, the card changes with it without a relaunch. The card is a button with the role button and the accessibility label "Open request to join <group name>", which, when tapped, opens Join Group, showing this request (SHARING-225.2). When there are no requests, there are none of these cards; when there are no unarchived groups, below the request cards is still the sentence of GROUPS-1.2.

#### Scenario: one waiting request

- **WHEN** a phone with no groups requests to join Brisbane with an invite link, the API answers that the request was sent, and after Join Group is closed, the Groups tab is selected
- **THEN** from top to bottom are the card with the accessibility label "Open request to join Brisbane", which has "Brisbane" and "Waiting for approval", and only then "No groups yet. Tap + to create a group."

#### Scenario: tapping the card

- **WHEN** the card "Open request to join Brisbane", which has "Waiting for approval", is tapped
- **THEN** Join Group covers the Groups root screen, showing "Waiting for Approval" for Brisbane; after it is closed, the Groups root screen shows again

#### Scenario: a request not yet sent

- **WHEN** on a phone with no groups, "Send Request" was tapped with no network to request to join Brisbane, and after Join Group is closed, the Groups tab is selected
- **THEN** the request card has "Brisbane" and "Not sent"; after it is tapped, Join Group shows "Your request hasn't been sent.", "Try Again" and "Cancel Request"

#### Scenario: the other states

- **WHEN** Brisbane's request must choose again; is approved but not yet fully joined; is declined; or its invite is no longer valid
- **THEN** below "Brisbane" on the card are, respectively, "Choose again", "Approved", "Request declined" and "Invite no longer valid"; the accessibility label of all four is "Open request to join Brisbane"

#### Scenario: after joining fully

- **WHEN** a member approves the request for Brisbane, and this phone has fully joined (sharing's SHARING-219.2)
- **THEN** there is no request card, and the group cards include "Open Brisbane"

#### Scenario: above the group cards

- **WHEN** a phone with the group Paris requests to join Brisbane and Tokyo, in that order
- **THEN** from top to bottom are Brisbane's request card, Tokyo's request card, and "Open Paris"

#### Scenario: after canceling

- **WHEN** the request for Brisbane is canceled
- **THEN** the Groups root screen has no card for it

#### Scenario: after a relaunch

- **WHEN** the app is relaunched while there is a waiting request, and the Groups tab is selected
- **THEN** the request card is still there

### Requirement: GROUPS-130.2 The messages on a group's screen show how many people want to join

WHILE an unarchived shared ledger has received requests, the mobile app SHALL show a button in the messages on its screen (GROUPS-177.2): "1 person wants to join", or "<count> people want to join" when there is more than one, with a "›" on the right; it is below the buttons of GROUPS-107.3, GROUPS-197.1 and GROUPS-170.3, and when there are no such buttons, below the two sentences of SYNC-75.2 and SYNC-83.2; the screen reader reads it as one button, reading this sentence, but not the "›", and then the accessibility hint "Opens Members"; tapping it opens this group's Members (GROUPS-23.2), and tapped two times in a row, it still opens only one. When there are no received requests, it SHALL not show this button; an archived shared ledger and a group that is not yet a shared ledger have none; another group's screen counts only its own.

#### Scenario: one request

- **WHEN** Brisbane is a shared ledger, the received requests include Dana's (sharing's SHARING-190.2), and Brisbane's screen is opened
- **THEN** the messages are one button "1 person wants to join", with a "›" on the right; the screen reader reads a button "1 person wants to join" and the hint "Opens Members"

#### Scenario: two requests

- **WHEN** Brisbane is a shared ledger, and the received requests are Dana's and one more
- **THEN** the button is "2 people want to join"

#### Scenario: tapping it

- **WHEN** "1 person wants to join" is tapped on the screen of the shared ledger Brisbane, whose received requests include Dana's
- **THEN** Members covers Brisbane's screen, and the requests section has Dana's row (GROUPS-131.3)

#### Scenario: together with an expense that needs review

- **WHEN** Brisbane is a shared ledger whose received requests include Dana's, and it also has an expense that needs review (GROUPS-107.3)
- **THEN** the messages are the two buttons "1 expense needs review" and "1 person wants to join", in that order

#### Scenario: no requests, or another group

- **WHEN** Brisbane has no received requests; or another shared ledger, Tokyo, has received requests, and Brisbane's screen is opened
- **THEN** Brisbane's screen does not have this button

### Requirement: GROUPS-131.3 Members lists the received requests

WHILE an unarchived shared ledger has received requests, the mobile app SHALL show on its Members another section between the "Invite with Link" section and the member list, with "Requests" at the top, and below it one row for each request, in the order the API lists them (sharing's SHARING-170.1): each row is a button with the role button and a "›" on the right; the upper line is the request's name, and the lower line is "Wants to join as a new member" when they want to be a new member, "Wants to join as <that member's current name>" when they chose a member, "Wants to take over <that member's current name>" for a takeover request (sharing's SHARING-191.3), "Wants to join as a member who left" when the member chosen is not a member of this shared ledger, whether or not it is a takeover, and, while it is being handled, the one SHARING-202.1 gives; the accessibility label is these two lines joined with a comma and a space. When the received requests change, this section changes with them without being closed and reopened; when there are no received requests, there is no such section, and an archived group's Members has none either.

#### Scenario: two requests

- **WHEN** the received requests are, in order, Dana's as a new member and one with the name "Evan" that chose Casey; Brisbane's Members is opened
- **THEN** from top to bottom are "Invite with Link", "Requests", a button with the accessibility label "Dana, Wants to join as a new member", a button with the accessibility label "Evan, Wants to join as Casey", and only then "Taylor (You)", "Casey", "Blake" and "Add Member", with the notification section below them (GROUPS-215.1)

#### Scenario: the member chosen is renamed, or removed

- **WHEN** the received requests include one with the name "Evan" that chose Casey, and while Brisbane's Members is open, Casey is renamed "Casey Lee"; afterwards Casey is removed from the group
- **THEN** the second line of Evan's row is first "Wants to join as Casey Lee", and afterwards "Wants to join as a member who left"

#### Scenario: no requests

- **WHEN** there are no received requests
- **THEN** Members has no "Requests", and from top to bottom is "Invite with Link", the member list and the notification section (GROUPS-215.1)

#### Scenario: an archived group

- **WHEN** after Brisbane is archived, its Members is opened
- **THEN** there is no "Requests" section (GROUPS-56.3)

#### Scenario: a takeover request

- **WHEN** the roster has another phone's entry representing Dana; the received requests include one with the name "Dana K." to take over Dana; Brisbane's Members is opened
- **THEN** below "Requests" is a button with the accessibility label "Dana K., Wants to take over Dana", whose upper line is "Dana K." and lower line "Wants to take over Dana"

#### Scenario: the member to be taken over has left

- **WHEN** the roster has another phone's entry representing Dana, and the received requests include one with the name "Dana K." to take over Dana; afterwards Dana's phone leaves, which revokes that invite on the API (sharing's SHARING-500.1), Dana becomes a former member, and this phone syncs those events; that invite is older than this leaving, so this phone also sends the request that revokes it (sharing's SHARING-284.1)
- **THEN** while neither that request nor the one that lists requests has been answered, the second line of that row is "Wants to join as a member who left"; afterwards that request is gone along with the invite, and Members has no "Requests" section

### Requirement: GROUPS-132.2 Tapping a request's row pops up a menu to approve or decline

WHEN the user taps a request's row on Members, the mobile app SHALL pop up a menu whose title is the request's name, an action sheet on iOS and a dialog on Android: for a request that can be approved, the message is "They'll see this group's expenses and can add and change them.", and for a takeover request, the message is instead "<request's name> wants to take over <member name>. <member name>'s current phone will lose access to this group right away.", the member name being the current name of the member chosen, and the two both have "Approve", "Decline" and "Cancel", in that order; for a request that cannot be approved, the message is the sentence for that reason in sharing's SHARING-194.2, with "Decline" and "Cancel", in that order. On iOS, "Decline" is in the destructive style. When "Approve" is tapped, for a takeover request, the member is taken over as sharing's SHARING-322.1 says, and other requests are approved as SHARING-195.3 says; when "Decline" is tapped, it is declined as SHARING-201.1 says, the menu closing first in each case; tapping "Cancel" closes the menu and does nothing, and so does pressing the back button or tapping outside the dialog on Android. For a choice tapped while Members is locked: GROUPS-133.2.

#### Scenario: iOS

- **WHEN** on iOS, the row of Dana as a new member is tapped on Members
- **THEN** an action sheet pops up with the title "Dana" and the message "They'll see this group's expenses and can add and change them.", with "Approve", a destructive "Decline" and "Cancel", in that order

#### Scenario: Android

- **WHEN** on Android, the row of Dana as a new member is tapped on Members
- **THEN** a dialog pops up with the title "Dana" and the message "They'll see this group's expenses and can add and change them.", with "Approve", "Decline" and "Cancel", in that order

#### Scenario: a request that cannot be approved

- **WHEN** Evan's request chose Casey, and Casey already has a phone; Evan's row is tapped
- **THEN** the menu's message is "Casey has already joined from another phone. This request can't be approved.", with "Decline" and "Cancel", in that order, and no "Approve"

#### Scenario: tapping Cancel

- **WHEN** "Cancel" is tapped in Dana's menu; or on Android, the back button is pressed, or outside the dialog is tapped
- **THEN** the menu closes, and Dana's row is still there; the API has received no approve or decline request

#### Scenario: a takeover request

- **WHEN** the roster has another phone's entry representing Dana; the row with the name "Dana K." to take over Dana is tapped on Members
- **THEN** a menu pops up with the title "Dana K." and the message "Dana K. wants to take over Dana. Dana's current phone will lose access to this group right away.", with "Approve", "Decline" and "Cancel", in that order; on iOS, "Decline" is in the destructive style

#### Scenario: tapping Approve to approve a takeover

- **WHEN** "Approve" is tapped in the menu of the row with the name "Dana K." to take over Dana
- **THEN** the menu closes; the API receives a takeover request (sharing's SHARING-322.1), and no approve request; the second line of that row is "Approving…"

#### Scenario: a takeover that cannot be approved

- **WHEN** a received request wants to take over your own member Taylor; that row is tapped
- **THEN** the menu's message is "You're already in this group as Taylor. This request can't be approved.", with "Decline" and "Cancel", in that order, and no "Approve"

### Requirement: GROUPS-215.1 A shared ledger's Members has a notification section

WHILE a group is a shared ledger, archived or not, that is not a read-only copy, and the app was built with the API's URL, the mobile app SHALL show in its Members, below everything else, a section titled "Notifications" with three rows, from top to bottom "Join Requests", "New Expenses" and "Repayments". Once the API has answered with the settings (sharing's SHARING-460.2), each row has at its end a switch with the role switch and the row's name as its accessibility label. What the switches show and do, and the sentences and buttons the section can have, are in sharing (SHARING-460.2 to SHARING-466.1). The section works while Members is locked (GROUPS-27.3, GROUPS-151.2). While Members' name field is open (GROUPS-29.2), the field stays in sight above the keyboard, with the section below it. At the largest text size of the system each name, sentence and button shows whole, wrapping as it needs.

#### Scenario: a shared ledger

- **WHEN** Members of the shared ledger Brisbane, with you, Casey and Blake, is opened, and the API answers with its settings
- **THEN** from top to bottom are "Invite with Link", the three members, "Add Member", and then "Notifications", "Join Requests", "New Expenses" and "Repayments", the last three each with a switch that has its name as the accessibility label

#### Scenario: 20 members

- **WHEN** Members of the shared ledger Brisbane, with you and 19 other members, is opened
- **THEN** "Notifications" is below "A shared group can have up to 20 members."

#### Scenario: an archived shared ledger

- **WHEN** the shared ledger Brisbane, with you, Casey and Blake, is archived, its Members is opened, the API answers with its settings, and "Repayments" is turned off
- **THEN** from top to bottom are the three members, "Notifications", "Join Requests", "New Expenses" and "Repayments", the last three each with a switch, and nothing else is a button; the change is saved (sharing's SHARING-462.1)

#### Scenario: while a removal is in progress

- **WHEN** "Remove" is tapped in the confirmation for Dana, whom another phone represents (GROUPS-150.1), and "Repayments" is turned off before the API has answered the key rotation request
- **THEN** the change is saved (sharing's SHARING-462.1), and "Repayments" is off, while Dana's row still says "Removing…"

#### Scenario: a group without the section

- **WHEN** Members is opened of Tokyo, a group that is not a shared ledger; of Brisbane as a read-only copy; or of the shared ledger Brisbane in an app built without the API's URL
- **THEN** none of them has "Notifications", "Join Requests", "New Expenses", "Repayments" or a switch, and no request for the settings is sent (sharing's SHARING-460.2)

#### Scenario: it stops being one while Members is open

- **WHEN** Members of Brisbane is open with its three switches, and the API answers a sync that this phone is not a member phone, so Brisbane becomes a read-only copy
- **THEN** the section is gone

### Requirement: GROUPS-133.2 After a request's row is tapped, its menu pops up once, by the local data at that moment

WHEN the user taps a request's row on Members, the mobile app SHALL decide by the local data at that moment whether this request can be approved (sharing's SHARING-194.2), and pop up that row's menu (GROUPS-132.2) only once the decision has a result. While the decision has no result yet, Members shows as usual, and that row's text does not change; tapping that row again, or another request's row, now pops up no menu: one tap pops up at most one menu. IF Members has already closed, or is locked (GROUPS-27.3), when the decision has a result, THEN the mobile app SHALL pop up no menu. WHILE Members is locked, WHEN "Approve" or "Decline" is tapped in a menu that was open before the lock, or "Add Back" in sharing's SHARING-288.1 alert, the mobile app SHALL close the menu or the alert and do nothing else: the request is neither approved nor declined, during the lock or after it, and "Approve" does not bring up SHARING-288.1's alert; the request stays, no alert says that it was not answered, and tapping its row works again once Members is unlocked. IF the local data cannot be read for the decision, THEN the mobile app SHALL still pop up the menu, with the request's name as the title, the message "Something went wrong. Try again later.", and "Decline" and "Cancel", in that order, with no "Approve": declining does not need to read the local data (sharing's SHARING-201.1).

#### Scenario: tapping again while the decision has no result

- **WHEN** while reading the local data has no result yet, Dana's row is tapped two times on Members; afterwards the reading finishes
- **THEN** before the reading finishes, there is no menu, and Dana's row is still "Dana" and "Wants to join as a new member"; after it finishes, one menu pops up, with the title "Dana"

#### Scenario: closing Members before the menu pops up

- **WHEN** while reading the local data has no result yet, Dana's row is tapped, and then Members is closed; afterwards the reading finishes
- **THEN** no menu pops up

#### Scenario: Members is locked before the menu pops up

- **WHEN** "Requests" on Members has Evan's row; while reading the local data has no result yet, it is tapped, and then "Remove" is tapped in the confirmation for removing Dana, whom another phone represents; the reading finishes, and only afterwards does the API answer the key rotation request
- **THEN** no menu for Evan pops up, neither when the reading finishes nor once the removal has a result

#### Scenario: a menu was open before Members is locked

- **WHEN** on iOS, "Leave Group" is chosen in your menu, and before the confirmation shows, Evan's row in "Requests" is tapped, so that Evan's menu is open under the confirmation; "Leave" is tapped, and before the API answers the leave request, "Approve" or "Decline" is tapped in Evan's menu; afterwards the API answers the leave request with 500
- **THEN** the API receives no request that approves or declines Evan's, neither before the answer nor after it; Evan's row stays, and the only alert after "Leave" is "Unable to Leave Group"; tapped again after that, Evan's row pops up the menu with the title "Evan", and "Approve" or "Decline" there is sent

#### Scenario: the same for a request with a former member's name

- **WHEN** on iOS, Evan is a former member, and "Requests" has a request to join as a new member named "Evan"; "Leave Group" is chosen in your menu, and before the confirmation shows, that row is tapped, so that Evan's menu is open under the confirmation, or "Approve" is tapped in that menu too, so that "Add Evan Back?" is; "Leave" is tapped, and before the API answers the leave request, "Approve" is tapped in the menu, or "Add Back" in the alert; afterwards the API answers the leave request with 500
- **THEN** "Approve" does not bring up "Add Evan Back?"; in both cases, the API receives no request that approves or declines Evan's, neither before the answer nor after it; Evan's row stays, and the only alert after "Leave" is "Unable to Leave Group"; tapped again after that, Evan's row pops up the menu with the title "Evan", and "Approve" there brings up "Add Evan Back?"

#### Scenario: the local data cannot be read

- **WHEN** the local data cannot be read when Dana's row is tapped; afterwards it can be read, and the row is tapped once more
- **THEN** the first menu has the title "Dana", the message "Something went wrong. Try again later.", and "Decline" and "Cancel", in that order; the second menu has "Approve"

### Requirement: GROUPS-150.1 Confirms before removing a member another phone represents

WHEN the user, on an unarchived shared ledger's Members, chooses "Remove from Group" in the menu of a member another phone represents, the mobile app SHALL first show an alert: the title "Remove <member name>?", the message "<member name>'s phone will lose access to this group right away. Their past payments and shares will be kept.", and the buttons "Cancel" and a destructive "Remove". Only when "Remove" is tapped is the member removed as sharing's SHARING-270.2 says, which needs to be online; tapping "Cancel" closes the alert and does nothing, and so does pressing the back button or tapping outside the alert on Android.

#### Scenario: confirming

- **WHEN** Brisbane is a shared ledger, and the roster has another phone's entry representing Dana; Dana's row is tapped on Members, and "Remove from Group" is chosen
- **THEN** an alert shows with the title "Remove Dana?", the message "Dana's phone will lose access to this group right away. Their past payments and shares will be kept." and the buttons "Cancel" and a destructive "Remove"; the API has not yet received any request, and Members still lists Dana

#### Scenario: tapping Cancel

- **WHEN** "Cancel" is tapped in "Remove Dana?", shown after "Remove from Group" was chosen in the menu of Dana, whom another phone represents
- **THEN** the alert closes, Members still lists Dana, and Dana's row has "Joined"; the API has received no key rotation request

#### Scenario: a member with no phone is not asked about

- **WHEN** on the same shared ledger's Members, Blake, who has no phone, is tapped, and "Remove from Group" is chosen
- **THEN** no alert shows, and Members does not list Blake anymore (GROUPS-26.2); the API has received no key rotation request

### Requirement: GROUPS-151.2 Locks Members while a member another phone represents is being removed and while leaving

WHILE removing a member another phone represents is in progress, that is, after "Remove" is tapped and before the removal has a result, the mobile app SHALL make the second line of their row show "Removing…", not "Joined", with the accessibility label their name, a comma, a space and "Removing…", and lock Members as GROUPS-27.3 says; WHILE leaving is in progress, that is, after "Leave" is tapped and before leaving has a result, it SHALL make the second line of your row show "Leaving…", with the accessibility label your row's original label, a comma, a space and "Leaving…", and also lock Members as GROUPS-27.3 says. Once the removal is done, Members does not list them anymore and is unlocked; once leaving is done, Members closes (SHARING-276.3); when it does not succeed, Members is unlocked, and an alert shows as SHARING-270.2, SHARING-274.2 or SHARING-277.1 says.

#### Scenario: while removing is in progress

- **WHEN** "Remove" is tapped in Dana's confirmation, and the API has not yet answered the key rotation request
- **THEN** Dana's row is "Dana" and "Removing…", a button with the accessibility label "Dana, Removing…"; Close is disabled, tapping "Casey" pops up no menu, tapping "Add Member" brings up no name field, and Members does not close when swiped down or when Android's back button is pressed

#### Scenario: the removal is done

- **WHEN** after "Remove" was tapped in Dana's confirmation, the API answers that the key has been rotated, and this phone has synced
- **THEN** Members does not list Dana anymore, and Close can be tapped again

#### Scenario: while leaving is in progress

- **WHEN** the name is "Taylor", "Leave" is tapped in the confirmation for leaving, and the API has not yet answered the leave request
- **THEN** your row is "Taylor (You)" and "Leaving…", with the accessibility label "Taylor (You), Leaving…"; Close is disabled, and tapping any row outside the notification section does nothing

#### Scenario: tapping a request

- **WHEN** "Requests" on Members has Evan's row, and it is tapped while the API has not yet answered the key rotation request that removes Dana, or the request to leave; afterwards the API answers 500
- **THEN** no menu pops up, neither before the answer nor after it; once the alert shows that says it did not succeed, tapping Evan's row pops up the menu with the title "Evan"

#### Scenario: not succeeding

- **WHEN** after "Remove" was tapped in Dana's confirmation, the key rotation request gets no response
- **THEN** after "Unable to Remove Member" shows, Dana's row is "Dana" and "Joined" again, and Close and every row can be tapped again

### Requirement: GROUPS-152.2 Confirms before leaving, and writes out the amounts you have not yet settled

WHEN the user chooses "Leave Group" in your menu in a shared ledger, the mobile app SHALL show an alert: the title "Leave <group name>?"; the message is these paragraphs, in order, with a blank line between paragraphs: "This phone keeps a read-only copy. You won't see new expenses or be able to change this group."; when your net in this group has a currency that is not 0, the line "You owe: <…>", the line "You're owed: <…>" or both, written as on a group's card (GROUPS-73.4) with a newline between them, the net counting the repayments on this phone; when the roster has no other phone's entry representing any member, "No other phone has joined this group, so nobody else will have its expenses.". The buttons are "Cancel" and a destructive "Leave". Only when "Leave" is tapped does it leave as sharing's SHARING-276.3 says, which needs to be online; tapping "Cancel" closes the alert and does nothing, and so does pressing the back button or tapping outside the alert on Android. Leaving does not need settling first, nor the approval of the other members.

#### Scenario: you owe others

- **WHEN** Brisbane is a shared ledger, and the roster has another phone's entry representing Dana; there is only Lunch 30.00 USD, paid by Casey and split equally between Taylor and Casey; "Taylor (You)" is tapped on Members, and "Leave Group" is chosen
- **THEN** an alert shows with the title "Leave Brisbane?", the message "This phone keeps a read-only copy. You won't see new expenses or be able to change this group.", a blank line and "You owe: $15.00", and the buttons "Cancel" and a destructive "Leave"; the API has not yet received a leave request

#### Scenario: two directions

- **WHEN** Brisbane is a shared ledger, and the roster has another phone's entry representing Dana; there are Lunch 30.00 USD, paid by Casey and split equally between Taylor and Casey, and Sushi 3000 JPY, paid by Taylor and split between Taylor and Casey; "Taylor (You)" is tapped on Members, and "Leave Group" is chosen
- **THEN** the second paragraph of the message is two lines: "You owe: $15.00" and "You're owed: ¥1,500"

#### Scenario: even, or no expenses and no repayments

- **WHEN** Brisbane has no expenses and no repayments, or your net in every currency is 0
- **THEN** the message has only the first paragraph, with no "Settled up"

#### Scenario: a repayment recorded

- **WHEN** in the shared ledger Brisbane, where the roster has another phone's entry representing Dana and there is only Lunch 30.00 USD, paid by Casey and split equally between Taylor and Casey, so that you owe 15.00 USD, Taylor repaying Casey 5.00 USD is recorded, and then "Leave Group" is chosen; or what is recorded is 15.00 USD
- **THEN** for 5.00, the second paragraph of the message is "You owe: $10.00"; for 15.00, the message has only the first paragraph

#### Scenario: no other phone

- **WHEN** Brisbane is a shared ledger Taylor has invited people to, which no one has joined yet, and the roster has no entries; "Leave Group" is chosen
- **THEN** the last paragraph of the message is "No other phone has joined this group, so nobody else will have its expenses."

#### Scenario: tapping Cancel

- **WHEN** "Cancel" is tapped in "Leave Brisbane?", shown after "Leave Group" was chosen in your menu in the shared ledger Brisbane
- **THEN** the alert closes, and Brisbane is not a read-only copy; the API has received no leave request

### Requirement: GROUPS-153.1 A read-only copy's card stays where it was, saying Read-only copy

WHILE a group is a read-only copy (sync), the mobile app SHALL keep its card where it was: an unarchived one on the Groups root screen in the position GROUPS-2.2 requires, and an archived one on Archived Groups (GROUPS-52.1). On the group's card, the place where the number of members was shown (GROUPS-72.4, GROUPS-104.1) now shows "Read-only copy", and everything else stays the same: the name, your share and net (GROUPS-73.4) and the accessibility label. It can be archived and restored as usual (GROUPS-48.1, GROUPS-57.1), and neither of the two changes its being a read-only copy.

#### Scenario: the Groups root screen

- **WHEN** Brisbane, Tokyo and Paris are created in that order, and Tokyo becomes a read-only copy
- **THEN** the Groups root screen has, in order, the cards of Brisbane, Tokyo and Paris; Tokyo's card is a button with the accessibility label "Open Tokyo", which has "Tokyo" and "Read-only copy", and no "1 member"; the cards of Brisbane and Paris still say "1 member"

#### Scenario: archiving and restoring

- **WHEN** Brisbane, Tokyo and Paris are created in that order, Tokyo becomes a read-only copy and is archived, and then its "Restore" is tapped on Archived Groups
- **THEN** first its card is on Archived Groups, being, from top to bottom, "Tokyo" and "Archived group"; after it is restored, the Groups root screen again has, in order, the cards of Brisbane, Tokyo and Paris, Tokyo's still saying "Read-only copy", and its screen still has the read-only copy's banner

### Requirement: GROUPS-155.7 A read-only copy's screen explains with a banner, and has no Restore Group

WHILE a group is a read-only copy, the mobile app SHALL show a banner in the messages on its screen (GROUPS-177.2), whose text depends on the reason it became a read-only copy (sync's SYNC-300.1, SYNC-301.1, sharing's SHARING-276.3): for not a member, it is "You're no longer a member of this group. This copy is read-only and won't update.", changed to "Another phone took over your place in this group. This copy is read-only and won't update." when this phone records that it was taken over (sync's SYNC-330.2), and to "You moved this group to another phone. This copy is read-only and won't update." when it records that it was replaced by moving to a new phone; for leaving, it is "You left this group. This copy is read-only and won't update."; for lapsed authorization, it is "This phone can't sync this group anymore. This copy is read-only and won't update.". When it has changes not sent, there is one more line below the banner: "1 change made on this phone was never sent to the group." when there is one, and otherwise "<count> changes made on this phone were never sent to the group.". The count of changes not sent is the count of its events waiting to upload, without those that carry only a member's account, which a sync wrote and not the user (sync's SYNC-588.1), plus the count of its expenses with a split not yet sent, as sync's SYNC-437.3 defines it, expenses in the trash included: a read-only copy does not sync, so these splits will never be sent either. This screen has no "Restore Group", and an archived read-only copy has none either; it does not show the archived group's message (GROUPS-55.3), the two sentences about waiting for an app update and the group being full (SYNC-75.2, SYNC-83.2, SYNC-169.1), the button for expenses that need review (GROUPS-107.3), the button for repayments that need review (GROUPS-197.1), the button for changes not applied (GROUPS-170.3), or the button for people who want to join (GROUPS-130.2) either.

#### Scenario: removed

- **WHEN** Brisbane becomes a read-only copy, with the reason not a member, and has no events waiting to upload; its screen is opened
- **THEN** the messages, from top to bottom, are "You're no longer a member of this group. This copy is read-only and won't update." and the "Delete Copy" button (GROUPS-157.2), and below it is the expense list; there is no "Restore Group", and no "Archived group. Expenses and allocations are read-only."

#### Scenario: leaving and lapsed authorization

- **WHEN** the reason Brisbane became a read-only copy is leaving; or lapsed authorization
- **THEN** the banner is, respectively, "You left this group. This copy is read-only and won't update." and "This phone can't sync this group anymore. This copy is read-only and won't update."

#### Scenario: changes not sent

- **WHEN** Brisbane has one event waiting to upload when it becomes a read-only copy; or three
- **THEN** below the banner is, respectively, "1 change made on this phone was never sent to the group." and "3 changes made on this phone were never sent to the group."

#### Scenario: an event about a sign-in or a sign-out

- **WHEN** the only event waiting to upload that Brisbane has when it becomes a read-only copy is one that carries nothing but a member's account, be it a code and a time or null; or the event adding the member Dana is waiting to upload too
- **THEN** respectively, right below the banner is the "Delete Copy" button, with no line about changes never sent; and below the banner is "1 change made on this phone was never sent to the group."

#### Scenario: a split not sent

- **WHEN** Brisbane has Lunch, added by another phone, for which this phone stores a By amount split, while the money unit in Lunch's record carries no split (SYNC-437.3); Brisbane becomes a read-only copy with no events waiting to upload, and its screen is opened
- **THEN** below the banner is "1 change made on this phone was never sent to the group.", and below that the "Delete Copy" button

#### Scenario: Equally stored

- **WHEN** this phone stores Equally for Brisbane's Dinner, which it added and uploaded, and the money unit in Dinner's record carries no split; Brisbane becomes a read-only copy with no events waiting to upload, and its screen is opened
- **THEN** right below the banner is the "Delete Copy" button, with no line about changes never sent

#### Scenario: an archived read-only copy

- **WHEN** after the read-only copy Brisbane is archived, its screen is opened from Archived Groups
- **THEN** the screen has the read-only copy's banner, no "Archived group. Expenses and allocations are read-only.", and no "Restore Group"

#### Scenario: the messages shown before are not shown

- **WHEN** before Brisbane became a read-only copy, it was waiting for an app update (SYNC-75.2), and had an expense that needs review and a received request
- **THEN** its screen has only the read-only copy's banner, with neither "This group has changes from a newer version of the app. Update the app to see them." nor the buttons "1 expense needs review" and "1 person wants to join"

#### Scenario: taken over

- **WHEN** Brisbane becomes a read-only copy, with the reason not a member, this phone records that it was taken over, and it has no events waiting to upload; its screen is opened
- **THEN** the banner is "Another phone took over your place in this group. This copy is read-only and won't update.", with the "Delete Copy" button below it; there is no "You're no longer a member of this group."

#### Scenario: replaced by moving to a new phone

- **WHEN** Brisbane becomes a read-only copy, with the reason not a member, this phone records that it was replaced by moving to a new phone, and it has one event waiting to upload; its screen is opened
- **THEN** the banner is "You moved this group to another phone. This copy is read-only and won't update.", with "1 change made on this phone was never sent to the group." and the "Delete Copy" button below it; there is no "You're no longer a member of this group.", and no "Another phone took over your place in this group."

#### Scenario: removed is still the original sentence

- **WHEN** when Brisbane becomes a read-only copy, the API's refusal carries `x-replaced: other`, that of another shared ledger, Tokyo, carries `x-replaced: takeover`, and that of the third shared ledger, Osaka, carries `x-replaced: transfer`; the app is relaunched, and the screens of the three groups are opened
- **THEN** Brisbane's banner is "You're no longer a member of this group. This copy is read-only and won't update."; Tokyo's is "Another phone took over your place in this group. This copy is read-only and won't update.", and Osaka's "You moved this group to another phone. This copy is read-only and won't update.", after the relaunch too

### Requirement: GROUPS-156.2 A read-only copy's screen and Members are view-only

WHILE a group is a read-only copy, the mobile app SHALL show its screen and Members as an archived group's, whether or not it is archived: Group actions is the archived group's kind in GROUPS-22.4, the screen has no "Add expense" button (GROUPS-64.1), and long-pressing the large title does not open Rename Group; Members lists only the members, as GROUPS-56.3 says, no member row has "Joined", and there is no "Invite with Link" or "Requests" section. Its expenses and categories are view-only too (ledger's LEDGER-220.1 to LEDGER-222.2, categories' CATEGORIES-60.2).

#### Scenario: Group actions

- **WHEN** the unarchived Brisbane becomes a read-only copy; on iOS, its screen is opened, or on Android, "Group actions" is tapped
- **THEN** the iOS menu lists "Members", "Categories" and "Deleted Expenses" in that order, with no "Rename Group"; the Android list dialog is the three rows "Members", "Categories" and "Deleted Expenses" and "Cancel", in that order

#### Scenario: no Add expense, and no renaming

- **WHEN** the screen of the read-only copy Brisbane is opened, and the large title is long-pressed
- **THEN** the screen has no "Add expense" button; Rename Group does not open

#### Scenario: Members

- **WHEN** Brisbane's members are Taylor, Casey, Blake and Dana, who has a phone, and after it becomes a read-only copy, Members is opened
- **THEN** from top to bottom are "Taylor (You)", "Casey", "Blake" and "Dana"; Members' content has no button, "›" or "Joined", and no "Invite with Link" or "Add Member"; tapping any row pops up no menu

### Requirement: GROUPS-157.2 A read-only copy's screen has Delete Copy, which asks for confirmation first

WHILE a group is a read-only copy, the mobile app SHALL show a button with the role button and the accessibility label "Delete Copy" below the banner on its screen—below the line about changes not sent, when there is one (GROUPS-155.7)—and an archived read-only copy has it too. WHEN the user taps it, the mobile app SHALL show an alert before changing the local data: the title "Delete This Copy?"; the message "This copy and its expenses will be deleted from this phone. This can't be undone." when it has no changes not sent (the count of GROUPS-155.7), "This copy and its expenses will be deleted from this phone, including 1 change that was never sent to the group. This can't be undone." when it has one, and otherwise "This copy and its expenses will be deleted from this phone, including <count> changes that were never sent to the group. This can't be undone."; the buttons "Cancel" and a destructive "Delete". Only when "Delete" is tapped is it deleted as GROUPS-158.2 says; tapping "Cancel" closes the alert and does nothing, and so does pressing the back button or tapping outside the alert on Android. A group that is not a read-only copy has no such button on its screen: the app deletes only read-only copies, and no other group.

#### Scenario: tapping Delete Copy

- **WHEN** Brisbane becomes a read-only copy with no events waiting to upload; "Delete Copy" is tapped on its screen
- **THEN** "Delete This Copy?" shows, with the message "This copy and its expenses will be deleted from this phone. This can't be undone." and the buttons Cancel and a destructive Delete; the local data has not changed at all yet

#### Scenario: with changes not sent

- **WHEN** Brisbane has one event waiting to upload when it becomes a read-only copy; or three; "Delete Copy" is tapped
- **THEN** the banner, the line "1 change made on this phone was never sent to the group." or "3 changes made on this phone were never sent to the group." and "Delete Copy" are arranged from top to bottom; the message is, respectively, "This copy and its expenses will be deleted from this phone, including 1 change that was never sent to the group. This can't be undone." and "This copy and its expenses will be deleted from this phone, including 3 changes that were never sent to the group. This can't be undone."

#### Scenario: with a split not sent

- **WHEN** Brisbane has Lunch, added by another phone, for which this phone stores a By amount split, while the money unit in Lunch's record carries no split (SYNC-437.3); Brisbane becomes a read-only copy with no events waiting to upload, and "Delete Copy" is tapped on its screen
- **THEN** the message is "This copy and its expenses will be deleted from this phone, including 1 change that was never sent to the group. This can't be undone."

#### Scenario: tapping Cancel

- **WHEN** "Cancel" is tapped in "Delete This Copy?", shown after "Delete Copy" was tapped on the screen of the read-only copy Brisbane
- **THEN** Brisbane is still a read-only copy, the screen does not change, and the local data is exactly the same as before "Delete Copy" was tapped

#### Scenario: an archived read-only copy

- **WHEN** after the read-only copy Brisbane is archived, its screen is opened from Archived Groups
- **THEN** below the banner is the "Delete Copy" button

#### Scenario: a group that is not a read-only copy

- **WHEN** the screen of the shared ledger Tokyo is opened; or the screen of an archived group that is not a read-only copy is opened
- **THEN** neither screen has "Delete Copy"

### Requirement: GROUPS-158.2 Tapping Delete deletes this copy from this phone

WHEN the user taps "Delete" in "Delete This Copy?", the mobile app SHALL delete from the local data, in one SQLite transaction, this group and everything the local data stores for it: its members and former members; its categories; its expenses, those in the trash included; the sort order and filter conditions of its expense list (ledger); its sync data, that is, each record's value and stamp, tombstones, events waiting to upload, events the API has confirmed that the cursor does not cover yet (SYNC-161.1), the records events not applied leave, changes not applied (SYNC-350.2), the fact that it is waiting for a snapshot (SYNC-165.1), the roster, and the fact that it is a read-only copy (sync); and its invites (sharing). Deleting sends no network request, and writes no event. The latest stamp the phone has seen (SYNC-2.1), this phone's device identity and the contents of the secure store do not change; other groups, the personal ledger and the join requests this phone sent are not affected. A payment that one of these expenses entered, and kept off the expense list, stays off it (ledger's LEDGER-740.1). For that, and for when this phone joins the group again, the ID of the expense that entered it and the group's ID stay in the local data with the payment, and nothing else of them does. Once it is saved, it SHALL close this group's screen: if it was opened from the Groups root screen, back to the Groups root screen; if it was opened from Archived Groups, back to Archived Groups; its card is not there anymore. Its expenses do not appear in Expenses or Trash anymore. When its screen or the details screen of one of its expenses is still open on another tab, those screens show by the rules for a group that cannot be found and an expense that cannot be found (GROUPS-21.1, ledger's LEDGER-39.1).

#### Scenario: deleting

- **WHEN** the read-only copy Brisbane has the members Taylor, Casey and Blake, the expense Lunch, and its expense Taxi in the trash; Tokyo is a shared ledger, and there is also the personal expense Coffee; "Delete Copy" is tapped on Brisbane's screen, and then "Delete"
- **THEN** the Groups root screen shows again, with only Tokyo's card on it; Expenses lists only Coffee; no row in the local data carries Brisbane's group ID, its members' member IDs, its categories' IDs or its expenses' IDs; Tokyo, Coffee and the latest stamp the phone has seen are all the same as before the deletion; the API has received no request

#### Scenario: changes not sent are deleted with it

- **WHEN** Brisbane has two events waiting to upload when it becomes a read-only copy; this copy is deleted
- **THEN** this phone has no events waiting to upload, and later syncs do not upload them either

#### Scenario: an archived read-only copy

- **WHEN** after the read-only copy Brisbane is archived, its screen is opened from Archived Groups, "Delete Copy" is tapped, and then "Delete"
- **THEN** Archived Groups shows again, showing "No archived groups."

#### Scenario: after a relaunch

- **WHEN** after the read-only copy Brisbane is deleted, the app is relaunched
- **THEN** the Groups root screen has no Brisbane card; the API has received no request for Brisbane

#### Scenario: one of its expenses open on another tab

- **WHEN** Lunch's details screen is open on the Expenses tab; on the Groups tab, the screen of the read-only copy Brisbane is opened, this copy is deleted, and the user goes back to the Expenses tab
- **THEN** the details screen shows only "Expense not found."

#### Scenario: an expense that entered a payment

- **WHEN** a payment of 20.00 USD at "Green Grocer" arrived today, its row was tapped, the title changed to "Fruit", Brisbane selected, and Add tapped; Brisbane then becomes a read-only copy and is deleted
- **THEN** Expenses has neither Fruit's card nor Green Grocer's row; no row of the local data carries Fruit's ID or Brisbane's group ID but the one that says that Fruit entered the payment

### Requirement: GROUPS-159.1 Explains when it cannot be deleted, and the copy stays

IF deleting a read-only copy cannot be saved to the local data, THEN the mobile app SHALL show an alert with the title "Unable to Delete Copy" and the message "The copy could not be deleted. Please try again.", the local data is exactly the same as before "Delete" was tapped, and the screen does not close, still being the read-only copy's screen. WHILE the deletion has not been saved yet, the mobile app SHALL disable "Delete Copy", until it is saved or fails.

#### Scenario: cannot be written

- **WHEN** while the database cannot be written to, "Delete Copy" is tapped on the screen of the read-only copy Brisbane, and then "Delete"
- **THEN** "Unable to Delete Copy" shows with the message "The copy could not be deleted. Please try again."; the screen still shows the read-only copy's banner and "Delete Copy"; the local data is exactly the same as before

#### Scenario: deleting again afterwards

- **WHEN** after the database can be written to again, "Delete Copy" and "Delete" are tapped again on the screen of the read-only copy Brisbane
- **THEN** the Groups root screen shows again, with no Brisbane card

#### Scenario: not saved yet

- **WHEN** "Delete" has been tapped, and it has not been saved yet
- **THEN** "Delete Copy" is disabled; once it is saved, the Groups root screen shows again

### Requirement: GROUPS-180.1 Deleting a read-only copy also deletes its repayments

WHEN the user taps "Delete" in "Delete This Copy?" (GROUPS-158.2), the mobile app SHALL also delete each of this group's repayments (ledger) in the same SQLite transaction; other groups' repayments do not change.

#### Scenario: a copy with repayments

- **WHEN** Brisbane and Tokyo each have a repayment, and after Brisbane becomes a read-only copy, "Delete Copy" is tapped, and then "Delete"
- **THEN** the local data has no Brisbane repayment, and Tokyo's repayment is still there

### Requirement: GROUPS-170.3 The messages on a group's screen show how many changes were not applied

WHILE a shared ledger has changes not applied (sync), the mobile app SHALL show a button in the messages on its screen (GROUPS-177.2): LEDGER-151.1's icon, followed by "1 change wasn't applied", or "<count> changes weren't applied" when there is more than one, with a "›" on the right; the count is all of this shared ledger's changes not applied, following neither the period, the filter nor the search, and they are not counted in the count of GROUPS-107.3; it is below the buttons of GROUPS-107.3 and GROUPS-197.1 and above the button of GROUPS-130.2, so when there are all four, from top to bottom they are the expenses with a mark, the repayments that need review, the changes not applied and the people who want to join; when there is neither of the first two, it is below the two sentences of SYNC-75.2 and SYNC-83.2, and on an archived shared ledger it shows above the read-only message (GROUPS-55.3); the screen reader reads it as one button, reading this sentence, but not the icon and the "›", and then the accessibility hint "Opens the list"; tapping it opens Changes Not Applied (GROUPS-171.2), and tapped two times in a row, it still opens only one. When changes not applied are added or removed while the group's screen is open, the button appears, changes its count or goes away without the screen being reopened. When the shared ledger has no changes not applied, it SHALL not show this button; another group's screen counts only its own.

#### Scenario: one

- **WHEN** Brisbane is a shared ledger with Lunch, dated `2026-10-30` (sync); Dinner is added, its own event is not applied, and Brisbane's screen is opened
- **THEN** below your net is a button "1 change wasn't applied", with LEDGER-151.1's icon before it and a "›" on the right, and below that are "Oct 30, 2026" and Lunch's card; the screen reader reads a button "1 change wasn't applied" and the hint "Opens the list"; the screen has no Dinner card

#### Scenario: two

- **WHEN** Brisbane is a shared ledger; Dinner is added, and its own event is not applied; Taxi is added too, and its own event is not applied
- **THEN** the button is "2 changes weren't applied"

#### Scenario: while the screen is open

- **WHEN** while Brisbane's screen is open, Dinner is added, and its own event is not applied
- **THEN** without the screen being reopened, the messages have "1 change wasn't applied"

#### Scenario: with expenses with a mark

- **WHEN** you change Dinner's amount to 120.00, and afterwards another phone's 90.00 is applied (sync); then Taxi is added, and its own event is not applied
- **THEN** the messages, from top to bottom, are "1 expense needs review" and "1 change wasn't applied"

#### Scenario: with people who want to join

- **WHEN** Brisbane's received requests include Dana's (GROUPS-130.2), and it also has a change not applied
- **THEN** the messages, from top to bottom, are "1 change wasn't applied" and "1 person wants to join"; when there is also an expense that needs review, "1 expense needs review" is above these two

#### Scenario: while searching

- **WHEN** while there is "1 change wasn't applied", "taxi" is searched for on Brisbane's screen
- **THEN** the button is still there, still "1 change wasn't applied"

#### Scenario: tapping two times in a row

- **WHEN** "1 change wasn't applied" is tapped two times in a row on Brisbane's screen
- **THEN** only one Changes Not Applied opens; tapping Close once goes back to Brisbane's screen

#### Scenario: an archived shared ledger

- **WHEN** after Dinner is added and its own event is not applied, Brisbane is archived, its screen is opened from Archived Groups, and "1 change wasn't applied" is tapped
- **THEN** the messages, from top to bottom, are "1 change wasn't applied", "Archived group. Expenses and allocations are read-only." and "Restore Group"; after the tap, Changes Not Applied covers Brisbane's screen, and the tab bar still has Settings selected

#### Scenario: another group, and when there are none

- **WHEN** the screen of Brisbane, which has no changes not applied, and the screen of Tokyo, which is not a shared ledger, are opened; or Tokyo's screen is opened while Brisbane has a change not applied
- **THEN** none of them has this button

#### Scenario: relaunching

- **WHEN** Dinner is added, its own event is not applied, the app is relaunched, and Brisbane's screen is opened
- **THEN** it is still "1 change wasn't applied"

### Requirement: GROUPS-171.2 Changes Not Applied lists the changes not applied, to be dismissed one by one

WHEN the user taps the "<count> change(s) wasn't/weren't applied" button on a group's screen (GROUPS-170.3), the mobile app SHALL open Changes Not Applied, which rises from the bottom of the screen and covers the group's screen, with the title "Changes Not Applied" and only the cancel "Close" in the header (SHELL-47.2, SHELL-48.3); tapping Close, swiping it down or pressing Android's back button SHALL close it and go back to the group's screen. Changes Not Applied shows one block for each of this shared ledger's changes not applied, from top to bottom in the order they were recorded (SYNC-350.2), each block being, from top to bottom: LEDGER-151.1's icon and the block's title; a sentence of explanation; this change's content (LEDGER-230.6, GROUPS-172.4); and a button with the role button and the accessibility label "Dismiss". The explanation depends on the reason it was not applied: when the reason is the clock, it is "This phone's clock was too far ahead when you made this change, so the other phones in this group didn't accept it. It was undone on this phone. Check the date and time, then make the change again."; for every other reason, it is "The other phones in this group couldn't accept this change, so it was undone on this phone. Make the change again if you still need it.". WHEN the user taps a block's "Dismiss", the mobile app SHALL dismiss that change not applied (SYNC-352.1): once it is saved, that block goes away, the other blocks do not change, and the count on the group's screen goes down with it; when the one dismissed is the last, Changes Not Applied closes, and the group's screen has no such button; tapping "Dismiss" again before it is saved does not do it again; when it cannot be saved to the local data, an alert shows with the title "Unable to Dismiss" and the message "Your change could not be saved. Please try again.", the block is still there, and the local data is the same as before the tap. When a change not applied is added while Changes Not Applied is open, one more block appears without it being reopened. On an archived shared ledger, "Dismiss" can be tapped just the same.

#### Scenario: opening and closing

- **WHEN** Dinner is added, its own event is not applied, and "1 change wasn't applied" is tapped on Brisbane's screen; then "Close" is tapped
- **THEN** Changes Not Applied rises from the bottom and covers Brisbane's screen, with the title "Changes Not Applied" and only "Close" in the header, and the Groups tab is still selected; after Close, it closes, Brisbane's screen shows, and the button is still "1 change wasn't applied"

#### Scenario: swiping down or pressing the back button

- **WHEN** on iOS, Brisbane's Changes Not Applied, opened with "1 change wasn't applied", is swiped down, or on Android, the back button is pressed
- **THEN** it closes, and Brisbane's screen shows

#### Scenario: the clock explanation

- **WHEN** Dinner of 100.01 USD on `2026-10-30`, in Food & Dining, with no note, paid by Casey and split between Blake, Taylor and Casey, is added, its own event is not applied because of the clock, and Changes Not Applied is opened
- **THEN** there is only one block: the icon and "Expense not added", "This phone's clock was too far ahead when you made this change, so the other phones in this group didn't accept it. It was undone on this phone. Check the date and time, then make the change again.", the change's content (LEDGER-230.6), which is "You Entered", "Dinner", "$100.01", "Paid by Casey", "Split between Blake, Taylor (You), Casey", "Oct 30, 2026", "Food & Dining" and "No note", and last the button "Dismiss"

#### Scenario: the explanation for other reasons

- **WHEN** there is Lunch; an event uploaded with the device ID `phone-a`, whose stamp has the device ID `phone-b`, renaming Lunch's title to "Brunch" is applied, and it is not applied because of the device; Changes Not Applied is opened
- **THEN** the block's explanation is "The other phones in this group couldn't accept this change, so it was undone on this phone. Make the change again if you still need it."

#### Scenario: the order

- **WHEN** Dinner and Taxi are added in that order, and first the event adding Taxi, then the one adding Dinner, are made own events that are not applied; Changes Not Applied is opened
- **THEN** from top to bottom are Taxi's block and Dinner's block, each with a "Dismiss"

#### Scenario: dismissing one

- **WHEN** Dinner and Taxi are added in that order, and first the event adding Taxi, then the one adding Dinner, are made own events that are not applied; Changes Not Applied is opened, "Dismiss" is tapped in Taxi's block, and then "Close"
- **THEN** only Dinner's block is left, and Changes Not Applied stays open; after it closes, Brisbane's screen has "1 change wasn't applied"

#### Scenario: dismissing the last one

- **WHEN** Dinner is added to Brisbane, its own event is not applied, it is the only change not applied, and "Dismiss" is tapped on Changes Not Applied
- **THEN** Changes Not Applied closes, and Brisbane's screen has no such button; after the app is relaunched, it has none either

#### Scenario: tapping Dismiss two times in a row

- **WHEN** there are two changes not applied, and the first block's "Dismiss" is tapped two times in a row
- **THEN** only the first one is dismissed, and the other block is still there

#### Scenario: cannot be saved

- **WHEN** Dinner is added to Brisbane, its own event is not applied, and the write fails when "Dismiss" is tapped on Changes Not Applied
- **THEN** "Unable to Dismiss" and "Your change could not be saved. Please try again." show; the block is still there, and Brisbane still has one change not applied; tapped again after recovery, the block goes away

#### Scenario: one more while it is open

- **WHEN** while Changes Not Applied is open with Dinner's block, an event uploaded with the device ID `phone-a`, whose stamp is an hour later than its received time, adding Taxi is applied
- **THEN** without it being reopened, Taxi's block is added below Dinner's block

#### Scenario: an archived shared ledger

- **WHEN** after Dinner is added and its own event is not applied, Brisbane is archived, its screen is opened from Archived Groups, Changes Not Applied is opened, and "Dismiss" is tapped
- **THEN** Changes Not Applied closes, Brisbane's screen has no such button, and it is still archived

### Requirement: GROUPS-172.4 The blocks of changes that are neither expenses nor repayments, and of changes whose content cannot be read

The mobile app SHALL show on Changes Not Applied (GROUPS-171.2) a change not applied whose event refers to neither an expense nor a repayment, and whose reason is not the structure, like this (for repayments, see ledger's LEDGER-387.2; for content the domain package does not accept, GROUPS-205.1): the block's title is "Group change not applied"; the content is only one line, depending on the kind of record the event refers to: for a group, "Group name: <name the event carries>"; for a member, "Member: <name>"; for a category, "Category: <name>"; for an invite, "Invite link"; for a "not a duplicate" record, "Not a Duplicate"; for a roster record, it depends on the representation the event carries: one representing a member is "Join approval", which is written when a join request is approved (sharing's SHARING-196.2); one representing no one is "Member removal", which is written for a phone that left when the group's key is rotated (sharing's SHARING-271.1). The name of a member or a category is the value of the name unit when the event carries that unit; when it does not, it is the current name of that member or that category this phone stores after the rollback (SYNC-351.1), former members and archived categories included; when this phone does not have that member or category, the line is only "Member" or "Category". For a change not applied whose reason is the structure, whatever the event refers to, the block's title is "Change not applied", and there is no content line.

#### Scenario: the group's name

- **WHEN** Brisbane is renamed "Brissie", its own event is not applied because of the clock, and Changes Not Applied is opened
- **THEN** the block, from top to bottom, is "Group change not applied", "This phone's clock was too far ahead when you made this change, so the other phones in this group didn't accept it. It was undone on this phone. Check the date and time, then make the change again.", "Group name: Brissie" and "Dismiss"; the large title of the group's screen is "Brisbane"

#### Scenario: members

- **WHEN** the member "Dana" is added, and its own event is not applied; Blake is removed from Brisbane, and its own event is not applied; then Blake is renamed "Blake Chen", and its own event is not applied
- **THEN** the contents of the three blocks are, in order, "Member: Dana", "Member: Blake" and "Member: Blake Chen"; Brisbane's members are still Taylor, Casey and Blake

#### Scenario: categories

- **WHEN** on Group Categories, Shopping, which no expense uses, is removed, Delete is chosen, and its own event is not applied; then an event uploaded with the device ID `phone-a`, whose stamp is an hour later than its received time, archiving Other is applied
- **THEN** the contents of the two blocks are, in order, "Category: Shopping" and "Category: Other"; Group Categories still has Shopping, and Other is not archived

#### Scenario: an invite, a "not a duplicate" record and a roster record

- **WHEN** three events uploaded with the device ID `phone-a`, whose stamps are an hour later than their received time, and which this phone has not written, are applied: the first event of an invite, the first event of a "not a duplicate" record, and the first event of a roster record
- **THEN** the contents of the three blocks are, in order, "Invite link", "Not a Duplicate" and "Join approval"

#### Scenario: a roster record written when a phone left

- **WHEN** an event uploaded with the device ID `phone-a`, whose stamp is an hour later than its received time, which this phone has not written, and which is the first event of a roster record whose representation is no one, is applied
- **THEN** the block's content is "Member removal"

#### Scenario: this phone does not have that member

- **WHEN** an event uploaded with the device ID `phone-a`, whose stamp is an hour later than its received time, that marks a member ID this phone does not have as removed from the group, is applied
- **THEN** the content is "Member"

#### Scenario: the reason is the structure

- **WHEN** there is Lunch; an event uploaded with the device ID `phone-a` that changes Lunch's title to the empty string, and an event uploaded with the device ID `phone-a` whose content is null, are applied
- **THEN** the two blocks are both, from top to bottom, "Change not applied", "The other phones in this group couldn't accept this change, so it was undone on this phone. Make the change again if you still need it." and "Dismiss", with nothing else

#### Scenario: a repayment's change is not a Group change

- **WHEN** an event of a repayment this phone recorded is not applied because of the clock, and Changes Not Applied is opened
- **THEN** the block's title is "Repayment not added" (LEDGER-387.2), not "Group change not applied"

#### Scenario: a repayment event with the wrong structure

- **WHEN** the first event of a repayment uploaded with the device ID `phone-a`, whose payer and receiver are the same, is applied
- **THEN** the block, from top to bottom, is "Change not applied", "The other phones in this group couldn't accept this change, so it was undone on this phone. Make the change again if you still need it." and "Dismiss", with nothing else

### Requirement: GROUPS-205.1 A change not applied whose content is not an event the domain package accepts shows as one whose reason is the structure

IF the content of a change not applied (sync's SYNC-350.2) whose reason is not the structure is content that the domain package, judging it by itself as an event this phone has not sent, finds not applied with the reason the structure (sync's SYNC-4.5, and every rule that gives that reason, such as SYNC-5.3's rules for an expense's units), or of a format version it does not support (SYNC-3.1), THEN the mobile app SHALL show its block on Changes Not Applied (GROUPS-171.2) as GROUPS-172.4 shows that of a change whose reason is the structure: the block's title is "Change not applied", and there is no content line. The content is read as `JSON.parse` reads it, a key written twice holding the last value written (backup's BACKUP-60.1). This requirement applies in place of GROUPS-172.4, ledger's LEDGER-230.6 and ledger's LEDGER-387.2 for such content, whatever record the content names. The explanation still follows the reason recorded (GROUPS-171.2), and the change counts on the group's screen (GROUPS-170.3) and is dismissed (SYNC-352.1) as any other. Such content is, for example, `null`, `{}`, an event of an expense that writes no stamp, and one whose date is `not-a-date`. The mobile app records as a change not applied only an event it uploaded, with its content as it uploaded it (SYNC-350.2), and an event it uploaded is one the domain package accepts unless its reason is the structure; an export file can still bring such content, which its import does not judge (backup's BACKUP-59.1, BACKUP-76.1), so a phone shows it after an import of an altered file, and Changes Not Applied then still opens and shows every block.

#### Scenario: content that is not an event, after an import

- **WHEN** the export file is the data of Taylor's phone of backup's BACKUP-58.1 scenario "each text", whose only change not applied is Taylor's event that titled Dinner "Supper", not applied because of the clock; in the file, its content was changed to `null`; or to `{}`; or the stamp and its key were removed from it; or it was given a date unit whose value is `not-a-date`; or its format version was changed to 2; the file is imported, and "1 change wasn't applied" is tapped on Brisbane's screen
- **THEN** in each case, Changes Not Applied opens and shows only one block, from top to bottom: "Change not applied", "This phone's clock was too far ahead when you made this change, so the other phones in this group didn't accept it. It was undone on this phone. Check the date and time, then make the change again." and "Dismiss"; after "Dismiss" is tapped, it closes, and Brisbane's screen has no such button

### Requirement: GROUPS-173.1 (manual) Changes not applied on a phone

The mobile app SHALL make the button on a group's screen and Changes Not Applied clear to see and readable on a phone: the icon is in the warning color and the text in the normal text color, so the meaning can be read without relying on color, in light and dark appearance alike; at the largest system text size, the button's text and every line in the blocks show in full, wrapping when a line does not fit, neither truncated nor overlapping, every "Dismiss" can be tapped, and the blocks can be scrolled when there are many; VoiceOver and TalkBack read the button on the group's screen as one button, and on Changes Not Applied read, in order, every line of each block and its "Dismiss".

#### Scenario: the two appearances

- **WHEN** Brisbane has a change not applied, and Brisbane's screen and Changes Not Applied are looked at in light and then dark appearance
- **THEN** the icon and the text are both clear to see, and the icon and the text differ in color; after the phone is set to grayscale, it can still be read as a message

#### Scenario: the largest text size

- **WHEN** the system text size is set to the largest, and the screen and Changes Not Applied of Brisbane, which has three changes not applied, are looked at
- **THEN** "3 changes weren't applied" shows in full; every line of each block is complete, and the three "Dismiss" can all be tapped after scrolling

#### Scenario: the screen reader

- **WHEN** with VoiceOver or TalkBack on, the user swipes through Brisbane's screen, and then opens Changes Not Applied and swipes item by item
- **THEN** the button is read as "1 change wasn't applied" with the hint "Opens the list"; Changes Not Applied reads, in order, the block's title, explanation, every line of the content and "Dismiss"

### Requirement: GROUPS-174.2 Deleted Expenses in Group actions opens the group's Deleted Expenses

WHEN the user chooses "Deleted Expenses" in Group actions on a group's screen (GROUPS-22.4), the mobile app SHALL push this group's Deleted Expenses (ledger's LEDGER-241.2) on the same tab, with the title "Deleted Expenses", and going back goes back to the group's screen. Whether or not the group is archived, a shared ledger or a read-only copy, the menu has this item, even when the group's trash has no expenses; the list on the group's screen has no row leading to Deleted Expenses.

#### Scenario: choosing Deleted Expenses

- **WHEN** "Deleted Expenses" is chosen in Group actions on Brisbane's screen
- **THEN** the Groups tab is still selected, and the Groups tab's stack, from bottom to top, is the "Groups" root screen, "Brisbane" and "Deleted Expenses"; going back once goes back to Brisbane's screen

#### Scenario: no such row in the list

- **WHEN** Brisbane has Dinner and Taxi, and Brisbane's screen is opened
- **THEN** the list has only the cards of Taxi and Dinner, and no "Deleted Expenses" row

#### Scenario: an archived group

- **WHEN** after Brisbane is archived, its screen is opened from Archived Groups, and "Deleted Expenses" is chosen in Group actions
- **THEN** the tab bar still has Settings selected, and the Settings tab's stack, from bottom to top, is the "Settings" root screen, "Archived Groups", "Brisbane" and "Deleted Expenses"

#### Scenario: a read-only copy

- **WHEN** after Brisbane becomes a read-only copy, its screen is opened
- **THEN** Group actions still has "Deleted Expenses", and choosing it pushes Brisbane's Deleted Expenses

### Requirement: GROUPS-175.3 The dot on Group actions and the count in the menu: expenses and repayments other phones deleted that have not been seen

WHILE a group's trash has expenses or repayments another phone moved to the trash that this phone has not seen yet, the mobile app SHALL add a dot to the Group actions button on the group's screen (GROUPS-22.4)—on iOS a badge on the header button, on Android a dot at the top right of the `more_vert` icon—and the button's accessibility label is "Group actions, new deleted expenses"—only the button's accessibility label changes, and the menu's name is still "Group actions", so the title of Android's list dialog is still "Group actions" (SHELL-48.3)—; and show their count on the "Deleted Expenses" item in the menu, expenses and repayments counted together: on iOS as that item's subtitle "<count>", and on Android as "<count>" on the right of that row in the list dialog, the row's accessibility label being "Deleted Expenses, <count>" (SHELL-48.3). When there are no such expenses and no such repayments, there SHALL be no dot and no count, and the button's accessibility label is "Group actions". An expense another phone moved to the trash is an expense whose "in the trash" unit now has the value "yes", and the device ID of that value's stamp is not the device ID this phone uses in this shared ledger (sync's SYNC-24.1, SYNC-29.3); a repayment another phone moved to the trash is looked at in the same way, by the "in the trash" unit of its record (sync's SYNC-423.1, SYNC-389.3): none that this phone deleted itself count, so a group that is not yet a shared ledger never has a count. Seen expenses: each time Deleted Expenses shows its list—when it is opened, or when it shows new data while open (LEDGER-241.2)—the expenses and repayments in the list then (LEDGER-379.1), those collapsed under "Older" included (LEDGER-244.4), all count as seen by this phone; when a seen expense or repayment later leaves the trash and is moved to the trash again by another phone, it counts as not seen again. The expenses and repayments already in the trash in the snapshot imported when this phone joins a shared ledger (sync's SYNC-124.2) all count as seen; the repayments in the trash by the snapshot when this phone joins again (ledger's LEDGER-354.4), and those saved as this group's repayments only when syncing starts that are already in the trash (sync's SYNC-487.1), all count as seen too. Which have been seen is recorded in the local data: it is still there after a relaunch, export files carry it, and after an import it is the same as at the export (backup's BACKUP-13.5). With the upgrade by which the local data starts recording which have been seen (a new migration), and for an export file exported by an earlier app and imported after an upgrade as backup's BACKUP-18.1 says, the expenses already in the trash at that time all count as seen: updating the app or importing an old export file does not make a count appear.

#### Scenario: another phone deleted two

- **WHEN** Brisbane is a shared ledger with Dinner, Lunch and Taxi; another phone's events moving Dinner and Lunch to the trash are applied, and Brisbane's screen is opened
- **THEN** Group actions has a dot, with the accessibility label "Group actions, new deleted expenses"; the count of "Deleted Expenses" in the menu is "2"

#### Scenario: after opening it

- **WHEN** next, "Deleted Expenses" is chosen in Group actions, and then the user goes back
- **THEN** Group actions has no dot, its accessibility label is "Group actions", and "Deleted Expenses" in the menu has no count; after the app is relaunched, it is the same

#### Scenario: deleted by this phone do not count

- **WHEN** Brisbane is a shared ledger, and this phone moves Taxi to the trash; in Tokyo, which is not a shared ledger, this phone moves Ramen to the trash
- **THEN** the screens of the two groups have no dot and no count

#### Scenario: collapsed under Older

- **WHEN** Brisbane is a shared ledger, and another phone's event moving Dinner to the trash is applied, whose stamp is 34 days earlier than the phone's clock, so it is collapsed under "Older" on Deleted Expenses (LEDGER-244.4); there is now a dot; Deleted Expenses is opened, "Older" is not tapped, and the user goes back
- **THEN** there is no dot and no count: Dinner, collapsed under "Older", counts as seen too

#### Scenario: Android's list dialog

- **WHEN** on Android, Brisbane is a shared ledger, another phone's event moving Dinner to the trash is applied, and Group actions is tapped while there is a dot
- **THEN** the list dialog's title is "Group actions", and the "Deleted Expenses" row's accessibility label is "Deleted Expenses, 1"

#### Scenario: one more after seeing them

- **WHEN** after Dinner and Lunch have been seen, another phone's event moving Taxi to the trash is applied
- **THEN** there is a dot, and the count is "1"

#### Scenario: while Deleted Expenses is open

- **WHEN** while Brisbane's Deleted Expenses is open, another phone's event moving Taxi to the trash is applied; after it appears in the list, the user goes back
- **THEN** there is no dot and no count

#### Scenario: after it was seen, the same one receives another event moving it to the trash

- **WHEN** after Dinner, deleted by another phone, has been seen, while it is still in the trash, another phone's event also moving it to the trash, with a later stamp, is applied
- **THEN** there is no dot: it has not left the trash, and still counts as seen

#### Scenario: restored, then deleted again

- **WHEN** after Dinner, deleted by another phone, has been seen, another phone's event restoring it is applied, and then another phone's event moving it to the trash
- **THEN** there is a dot, and the count is "1"

#### Scenario: restored by this phone, then deleted by another phone

- **WHEN** another phone's event moving Dinner to the trash is applied; this phone opens Brisbane's Deleted Expenses and taps "Restore" on Dinner's details screen; afterwards another phone's event moving it to the trash again, with a later stamp, is applied
- **THEN** after the restore, there is no dot; after that event is applied, there is a dot, the count is "1", and Brisbane's Deleted Expenses has Dinner's card

#### Scenario: restored before it was seen

- **WHEN** another phone's event moving Dinner to the trash is applied, and before Deleted Expenses is opened, another phone's event restoring it is applied
- **THEN** there is no dot and no count

#### Scenario: another group

- **WHEN** with the shared ledgers Brisbane and Tokyo, another phone's event moving Tokyo's Ramen to the trash is applied
- **THEN** Tokyo's screen has a dot, with the count "1"; Brisbane's does not

#### Scenario: already deleted at joining

- **WHEN** this phone joins Brisbane, and in the imported snapshot Dinner is in the trash, deleted by another phone
- **THEN** there is no dot and no count; Brisbane's Deleted Expenses has Dinner's card

#### Scenario: the phone upgrades

- **WHEN** a phone's local data was written by a version of the app from before it recorded which have been seen, Brisbane is a shared ledger in it, and Lunch, deleted by another phone, is in the trash; this phone updates the app and opens it
- **THEN** Brisbane's screen has no dot and no count; Brisbane's Deleted Expenses has Lunch's card

#### Scenario: an export file an earlier app exported

- **WHEN** an export file exported by the app from before it recorded which have been seen is imported, in which Brisbane is a shared ledger, and Lunch, deleted by another phone, is in the trash
- **THEN** Brisbane's screen has no dot and no count; Brisbane's Deleted Expenses has Lunch's card

#### Scenario: another phone deleted a repayment

- **WHEN** Brisbane is a shared ledger with Dinner and a repayment another phone recorded; another phone's event moving this repayment to the trash is applied
- **THEN** Group actions has a dot, with the accessibility label "Group actions, new deleted expenses"; the count of "Deleted Expenses" in the menu is "1"; after another phone's event moving Dinner to the trash is also applied, it is "2"

#### Scenario: after seeing the deleted repayment

- **WHEN** next, "Deleted Expenses" is chosen in Group actions, and then the user goes back
- **THEN** there is no dot and no count

#### Scenario: a repayment deleted by this phone does not count

- **WHEN** Brisbane is a shared ledger, and this phone deletes a repayment
- **THEN** there is no dot and no count

#### Scenario: a repayment restored, then deleted again

- **WHEN** after a repayment deleted by another phone has been seen, another phone's event restoring it is applied, and then another phone's event moving it to the trash again
- **THEN** there is a dot, and the count is "1"

#### Scenario: a repayment not yet seen, then more syncs

- **WHEN** another phone's event moving a repayment to the trash is applied, and Brisbane's screen has a dot; before Deleted Expenses is opened, this phone syncs two more times
- **THEN** the dot is still there: when syncing starts, only repayments moved to the trash by their records at that moment count as seen (sync's SYNC-440.1), and those already in the trash do not count as seen because of syncing

### Requirement: GROUPS-176.1 (manual) The dot on Group actions on a phone

WHERE an iPhone or an Android phone, WHILE a group has expenses deleted by another phone that this phone has not seen yet (GROUPS-175.3), the mobile app SHALL draw a visible dot at the top right of the Group actions button, without covering the button's icon, and have VoiceOver and TalkBack read out "Group actions, new deleted expenses".

#### Scenario: iPhone

- **WHEN** another phone deleted Brisbane's Dinner, and Brisbane's screen is opened on an iPhone
- **THEN** the Group actions button in the header has a dot at its top right; VoiceOver reads out "Group actions, new deleted expenses"; when the menu is opened, below "Deleted Expenses" is "1"

#### Scenario: Android

- **WHEN** another phone deleted Brisbane's Dinner, and Brisbane's screen is opened on an Android phone
- **THEN** `more_vert` has a dot at its top right; TalkBack reads out "Group actions, new deleted expenses"; after it is tapped, on the right of the "Deleted Expenses" row in the list dialog is "1"

### Requirement: GROUPS-177.2 The messages on a group's screen are below your net

The mobile app SHALL put the messages on a group's screen in one place, arranged from top to bottom in their own order: the two sentences of SYNC-75.2 and SYNC-83.2, the sentence of SYNC-317.2 (sync), the buttons of GROUPS-107.3, GROUPS-197.1, GROUPS-170.3 and GROUPS-130.2, the read-only copy's banner and "Delete Copy" (GROUPS-155.7, GROUPS-157.2), and the archived group's message and "Restore Group" (GROUPS-55.3). When the screen has your net, the messages are below it; when it does not, that is, when the group has no expenses that are not in the trash and no repayments that are not in the trash, or the screen is searching (GROUPS-69.7), the messages are below the large title (GROUPS-100.1). The messages are all above the capsule row (LEDGER-133.3), the first date line (LEDGER-122.6) and the cards; when there are no cards, they are also above the explanation in the cards' place, that is, LEDGER-116.4's "No Expenses in <period>", the messages of LEDGER-138.1 and LEDGER-127.3, and GROUPS-20.2's "No expenses in this group yet."; the repayment rows (ledger's LEDGER-350.3) are below the messages too. The messages scroll together with the cards. Between the large title and the period row (GROUPS-68.10) there SHALL be nothing else.

#### Scenario: a group with expenses

- **WHEN** today is `2026-10-30`, Brisbane is a shared ledger with Dinner (100.01) today, paid by Casey and split equally between Blake, you and Casey; you change Dinner's amount to 120.00, and afterwards the 90.00 from Casey's phone is applied (sync), and Brisbane's screen is opened
- **THEN** from top to bottom are the large title "Brisbane", the period row "Group Total", the total "$90.00", the card of your net with "Balances" and below it "$30.00" and "You owe", "1 expense needs review" and "Oct 30, 2026"; between the large title and the period row there is nothing else

#### Scenario: with a filter

- **WHEN** today is `2026-10-30`, Brisbane is a shared ledger with Dinner (100.01) today, paid by Casey and split equally between Blake, you and Casey; you change Dinner's amount to 120.00, and afterwards the 90.00 from Casey's phone is applied (sync), and a filter with the Min of Amount "50" is turned on on Brisbane's screen
- **THEN** below "You owe $30.00" is "1 expense needs review", below that the capsule row, and then "Oct 30, 2026"

#### Scenario: a month with no expenses

- **WHEN** today is `2026-10-30`, Brisbane is a shared ledger with Dinner (100.01) today, paid by Casey and split equally between Blake, you and Casey; you change Dinner's amount to 120.00, and afterwards the 90.00 from Casey's phone is applied (sync), and on Brisbane's screen the period is changed to September 2026
- **THEN** below "You owe $30.00" is "1 expense needs review", and below that "No Expenses in September 2026"

#### Scenario: an archived group

- **WHEN** today is `2026-10-30`, Brisbane is a shared ledger with Dinner (100.01) today, paid by Casey and split equally between Blake, you and Casey; you change Dinner's amount to 120.00, and afterwards the 90.00 from Casey's phone is applied (sync); Brisbane is archived, and its screen is opened from Archived Groups
- **THEN** from top to bottom are the large title "Brisbane", the period row "Group Total", the total "$90.00", the card of your net with "Balances" and below it "$30.00" and "You owe", "1 expense needs review", "Archived group. Expenses and allocations are read-only.", "Restore Group" and "Oct 30, 2026"

#### Scenario: while searching

- **WHEN** today is `2026-10-30`, Brisbane is a shared ledger with Dinner (100.01) today, paid by Casey and split equally between Blake, you and Casey; you change Dinner's amount to 120.00, and afterwards the 90.00 from Casey's phone is applied (sync), and "dinner" is searched for on Brisbane's screen
- **THEN** there is no period row, total or net of yours; "1 expense needs review" is still there, and below it is "Oct 30, 2026", on the right of whose line are "1 item" and the sort button

#### Scenario: a group with no expenses

- **WHEN** Brisbane, which has no expenses yet, is archived, and its screen is opened from Archived Groups
- **THEN** right below the large title "Brisbane" are "Archived group. Expenses and allocations are read-only." and "Restore Group", and below that "No expenses in this group yet."

#### Scenario: only a repayment in the trash left

- **WHEN** Brisbane's only expense Dinner is in the trash, and its only repayment has been deleted too (ledger's LEDGER-377.1); Brisbane is archived, and its screen is opened from Archived Groups
- **THEN** it is the same as for a group with no expenses: right below the large title "Brisbane" are "Archived group. Expenses and allocations are read-only." and "Restore Group", and below that "No expenses in this group yet."

#### Scenario: expenses, repayments and changes not applied

- **WHEN** Brisbane is a shared ledger, one expense and two repayments in it need review, and one change of this phone was not applied; its screen is opened
- **THEN** below your net, from top to bottom, are "1 expense needs review", "2 repayments need review" and "1 change wasn't applied"

### Requirement: GROUPS-196.1 Balances also lists IDs in repayments that are not members

WHILE, among a group's repayments in one currency that are not in the trash, the payer or the receiver is neither a member nor a former member of this group (repayments a shared ledger receives can be like this, sync's SYNC-389.3), the mobile app SHALL list one row for each such member ID in that currency's section of Balances, after the former members (GROUPS-71.4), in ascending order of ID, comparing UTF-16 code unit by code unit, not by the language setting: the name's place shows that ID (ledger's LEDGER-389.1), and the other lines are calculated and written the same as in the other rows, so the nets of all rows in each currency still add up to 0. These rows also count for GROUPS-181.1. Such an ID that appears only in repayments in the trash is not listed (GROUPS-75.3). When they later become a member or a former member of this group, they are listed among the members or former members as GROUPS-71.4 says, with their name, without Balances being reopened. Your net (GROUPS-69.7) and the group's card (GROUPS-73.4) do not change because of this: they count only yourself. Its counterpart for IDs in expenses: GROUPS-204.1.

#### Scenario: the payer is not a member

- **WHEN** the name is "Taylor", and the shared ledger Brisbane has Dinner 100.01 USD, paid by Casey and shared by Blake, Taylor and Casey (Blake 33.34, Taylor 33.34, Casey 33.33); a repayment is applied: 5000 USD, with the receiver Casey and the payer `c0000000-0000-4000-8000-0000000000c9`, and Brisbane has no member or former member with this ID; Balances is opened
- **THEN** in order are "Taylor (You)" "Owes $33.34" "Share $33.34", "Casey" "Is Owed $16.68" "Paid $100.01 · Share $33.33 · Received $50.00", "Blake" "Owes $33.34" "Share $33.34", and the last row is "c0000000-0000-4000-8000-0000000000c9" "Is Owed $50.00" "Repaid $50.00"

#### Scenario: not counted as settled

- **WHEN** the name is "Taylor", and the shared ledger Brisbane has Dinner 100.01 USD, paid by Casey and shared by Blake, Taylor and Casey (Blake 33.34, Taylor 33.34, Casey 33.33); Taylor repaying Casey 33.34 USD, Blake repaying Casey 33.34 USD and a repayment of 5000 USD, with the receiver Casey and the payer `c0000000-0000-4000-8000-0000000000c9`, which is the ID of no member or former member of Brisbane, are applied; Balances is opened
- **THEN** your net on the group's screen is "Settled up"; Balances has no "Everyone is settled up", and the last row is that ID's "Is Owed $50.00"

#### Scenario: two IDs that are not members

- **WHEN** Brisbane's members and former members are all settled; a repayment is applied: 5000 USD, with the payer `c0000000-0000-4000-8000-0000000000c9` and the receiver `D0000000-0000-4000-8000-0000000000d9`, and Brisbane has no member or former member with these two IDs; Balances is opened
- **THEN** after the former members are, in order, "D0000000-0000-4000-8000-0000000000d9" "Owes $50.00" and "c0000000-0000-4000-8000-0000000000c9" "Is Owed $50.00", the uppercase "D" coming before the lowercase "c"; there is no "Everyone is settled up", and your net on the group's screen is "Settled up"

#### Scenario: that repayment is in the trash

- **WHEN** the name is "Taylor", and the shared ledger Brisbane has Dinner 100.01 USD, paid by Casey and shared by Blake, Taylor and Casey (Blake 33.34, Taylor 33.34, Casey 33.33); a repayment of 5000 USD, with the receiver Casey and the payer `c0000000-0000-4000-8000-0000000000c9`, which is the ID of no member or former member of Brisbane, is applied, and then an event moving that repayment to the trash is applied
- **THEN** Balances has no row for that ID

#### Scenario: their event arrives later

- **WHEN** the name is "Taylor", and the shared ledger Brisbane has Dinner 100.01 USD, paid by Casey and shared by Blake, Taylor and Casey (Blake 33.34, Taylor 33.34, Casey 33.33); a repayment of 5000 USD, with the receiver Casey and the payer `c0000000-0000-4000-8000-0000000000c9`, which is the ID of no member or former member of Brisbane, is applied, and Balances is open; an event making that ID Brisbane's member "Dana" is applied
- **THEN** without Balances being reopened, that row's name is "Dana", listed among the members

### Requirement: GROUPS-204.1 Balances also lists IDs in expenses that are not members

WHILE the payments or shares of a group's expenses in one currency that are not in the trash have a member ID that is neither a member nor a former member of this group (expenses a shared ledger receives can be like this, ledger's LEDGER-410.1), the mobile app SHALL list one row for each such member ID in that currency's section of Balances, together with the rows of such IDs in repayments, all placed and ordered as GROUPS-196.1 says; when the same ID is in both expenses and repayments, there is only one row. The name's place shows that ID (LEDGER-410.1), and the other lines are calculated and written the same as in the other rows (GROUPS-71.4): paid and share are their payments and shares in this currency's expenses that are not in the trash, so the nets of all rows in each currency still add up to 0. As with former members, they are listed when the payments or shares have them, even when the amount is 0. These rows also count for GROUPS-181.1. Such an ID that appears only in expenses in the trash is not listed (GROUPS-75.3). When they later become a member or a former member of this group, they are listed among the members or former members as GROUPS-71.4 says, with their name, without Balances being reopened. Your net (GROUPS-69.7), the group's card (GROUPS-73.4) and the number of members (GROUPS-72.4) do not change because of this.

#### Scenario: the payer is not a member

- **WHEN** the name is "Taylor", and the shared ledger Brisbane has Dinner 100.01 USD, paid by Casey and shared by Blake, Taylor and Casey (Blake 33.34, Taylor 33.34, Casey 33.33); an expense Lunch is applied: 3000 USD, with the payer `c0000000-0000-4000-8000-0000000000c9` and the people sharing, in order, Taylor's 1500 and that ID's 1500, and Brisbane has no member or former member with this ID; Balances is opened
- **THEN** your net on the group's screen is "You owe $48.34"; Balances is, in order, "Taylor (You)" "Owes $48.34" "Share $48.34", "Casey" "Is Owed $66.68" "Paid $100.01 · Share $33.33", "Blake" "Owes $33.34" "Share $33.34", and the last row is "c0000000-0000-4000-8000-0000000000c9" "Is Owed $15.00" "Paid $30.00 · Share $15.00"

#### Scenario: not counted as settled

- **WHEN** the shared ledger Brisbane has the members Taylor, Casey and Blake, and no other expenses or repayments; an expense is applied: 3000 USD, with the payer `c0000000-0000-4000-8000-0000000000c9` and only `D0000000-0000-4000-8000-0000000000d9` sharing, and Brisbane has no member or former member with these two IDs; Balances is opened
- **THEN** Taylor, Casey and Blake are all "Settled up"; after them are, in order, "D0000000-0000-4000-8000-0000000000d9" "Owes $30.00" "Share $30.00" and "c0000000-0000-4000-8000-0000000000c9" "Is Owed $30.00" "Paid $30.00", the uppercase "D" coming before the lowercase "c"; there is no "Everyone is settled up"

#### Scenario: the same ID also in a repayment

- **WHEN** the name is "Taylor", and the shared ledger Brisbane has Dinner 100.01 USD, paid by Casey and shared by Blake, Taylor and Casey (Blake 33.34, Taylor 33.34, Casey 33.33); an expense Lunch of 3000 USD, with the payer `c0000000-0000-4000-8000-0000000000c9`, which is the ID of no member or former member of Brisbane, and the people sharing, in order, Taylor's 1500 and that ID's 1500, is applied, and then a repayment is applied: 5000 USD, with the payer that ID and the receiver Casey; Balances is opened
- **THEN** that ID has only one row: "Is Owed $65.00" "Paid $30.00 · Share $15.00 · Repaid $50.00"

#### Scenario: a share of 0

- **WHEN** the name is "Taylor", and the shared ledger Brisbane has Dinner 100.01 USD, paid by Casey and shared by Blake, Taylor and Casey (Blake 33.34, Taylor 33.34, Casey 33.33); an expense is applied: 3000 USD, paid by Casey, with the people sharing, in order, Taylor's 3000 and the 0 of `c0000000-0000-4000-8000-0000000000c9`, which is the ID of no member or former member of Brisbane; Balances is opened
- **THEN** the last row is that ID's "Settled up"

#### Scenario: that expense is in the trash

- **WHEN** the name is "Taylor", and the shared ledger Brisbane has Dinner 100.01 USD, paid by Casey and shared by Blake, Taylor and Casey (Blake 33.34, Taylor 33.34, Casey 33.33); an expense Lunch of 3000 USD, with the payer `c0000000-0000-4000-8000-0000000000c9`, which is the ID of no member or former member of Brisbane, and the people sharing, in order, Taylor's 1500 and that ID's 1500, is applied, and then an event moving Lunch to the trash is applied
- **THEN** Balances has no row for that ID

#### Scenario: their event arrives later

- **WHEN** the name is "Taylor", and the shared ledger Brisbane has Dinner 100.01 USD, paid by Casey and shared by Blake, Taylor and Casey (Blake 33.34, Taylor 33.34, Casey 33.33); an expense Lunch of 3000 USD, with the payer `c0000000-0000-4000-8000-0000000000c9`, which is the ID of no member or former member of Brisbane, and the people sharing, in order, Taylor's 1500 and that ID's 1500, is applied, and Balances is open; an event making that ID Brisbane's member "Dana" is applied
- **THEN** without Balances being reopened, that row's name is "Dana", listed among the members, still "Is Owed $15.00" and "Paid $30.00 · Share $15.00"

### Requirement: GROUPS-197.1 The messages on a group's screen show how many repayments need review

WHILE a shared ledger has repayments that need review (sync's SYNC-424.2), the mobile app SHALL show a button in the messages on its screen (GROUPS-177.2): LEDGER-151.1's icon, followed by "1 repayment needs review", or "<count> repayments need review" when there is more than one, with a "›" on the right; the count is all of this group's repayments that need review, following neither the period, the filter nor the search, and they are not counted in the count of GROUPS-107.3. It is below the button of GROUPS-107.3 and above the button of GROUPS-170.3; when there is no button of GROUPS-107.3, it is in that button's place. The screen reader reads it as one button, reading this sentence, but not the icon and the "›", and then the accessibility hint "Opens the first one"; tapping it pushes the details screen of the first one (ledger's LEDGER-370.1, LEDGER-385.3), that is, the first of these repayments in the Newest First order of the group's screen (LEDGER-350.3), whatever the screen's sort order, and tapped two times in a row, it still pushes only one. When repayments that need review are added or removed while the group's screen is open, the button appears, changes its count or goes away without the screen being reopened. When the group has no repayments that need review, it SHALL not show this button; another group's screen counts only its own; an archived shared ledger shows it just the same, above the read-only message (GROUPS-55.3). A read-only copy's repayments do not count as needing review (SYNC-424.2), so a read-only copy's screen does not show this button, just as it does not show the button of GROUPS-107.3 (GROUPS-155.7).

#### Scenario: one

- **WHEN** the name is "Taylor", and the shared ledger Brisbane has Dinner; this phone records Taylor repaying Casey 50.00 USD and changes it to 60.00, and then another phone's event changing it to 90.00, which had not seen that 60.00, is applied
- **THEN** the messages on Brisbane's screen have the button "1 repayment needs review", with the accessibility hint "Opens the first one"; there is no "expense needs review" button

#### Scenario: tapping it

- **WHEN** the name is "Taylor", and the shared ledger Brisbane has Dinner; this phone records Taylor repaying Casey 50.00 USD and changes it to 60.00, and then another phone's event changing it to 90.00, which had not seen that 60.00, is applied; "1 repayment needs review" is tapped, two times in a row
- **THEN** only the details screen of that repayment is pushed, at the very top of which is the mark's block (LEDGER-385.3)

#### Scenario: two, and an expense that needs review

- **WHEN** Brisbane has two repayments that need review, dated `2026-10-29` and `2026-10-30`, and Dinner needs review too
- **THEN** the messages, from top to bottom, are "1 expense needs review" and "2 repayments need review"; tapping the latter pushes the details screen of the one on `2026-10-30`

#### Scenario: after dealing with it

- **WHEN** there is only one repayment that needs review, "Keep Current" is tapped on its details screen, and the user goes back
- **THEN** Brisbane's screen has no such button

#### Scenario: in the trash

- **WHEN** the name is "Taylor", and the shared ledger Brisbane has Dinner; this phone records Taylor repaying Casey 50.00 USD and changes it to 60.00, and then another phone's event changing it to 90.00, which had not seen that 60.00, is applied, and that repayment, which needs review, is deleted
- **THEN** Brisbane's screen has no such button; after it is restored, it has it again

#### Scenario: a read-only copy

- **WHEN** Brisbane has a repayment that needs review, and afterwards becomes a read-only copy; its screen is opened, and that repayment's row is tapped
- **THEN** the messages on the screen have no "1 repayment needs review"; that row has no mark, and the details screen has no mark's block, and no "Keep Current" or "Use Mine"
