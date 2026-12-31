# Backup

## Purpose

Manual export and import: saving all of this phone's data as one file, and replacing this phone's data with the contents of a file. The two read and write only what is on the phone, and connect to no server (ADR-0005). What the phone has noted of a sign-in with Apple (accounts) is in neither: a file has of it only the accounts that its sync data holds of the members of shared ledgers (BACKUP-132.2), and an import does not change what the phone has noted (BACKUP-133.1). Their entry points are the two rows "Export Data" and "Import Data" in the "Data" section of the Settings root screen (SHELL-71.4).

All the data is everything in the local data (shell): personal and group expenses with their payments, shares, saved split (ledger's LEDGER-287.5) or items (ledger's LEDGER-635.2), last modified time and store, those in the trash included, and the sort order, filter and saved filters of the expense list and of each group's screen (ledger); each space's categories, archived ones included, each with its chosen icon (categories); groups and members, archived groups and former members included (groups); the local identity and its name, the appearance option and the scan setting (shell), which of the hints have shown (ledger's LEDGER-672.3), and Insights' chart type (insights); and the migration records of the migrations this data has run (ADR-0006). An export file is the file the app makes when it exports: a SQLite database file whose contents are a copy of all the data at one moment, which also records the export time, that is, the moment it was made (ADR-0020). An export file's version is its migration records: when the records are a beginning part of the app's list of migrations, the file is older than the app; when the records hold the whole list and after it migrations the app does not have, the file is newer than the app.

The share sheet is the system's screen for saving a file elsewhere or handing it to another app. The file picker is the system's screen that lets the user pick a file; what it hands the app is a copy of that file. Temporary files are files outside the local data that the app writes on the phone for one export or import, including the export file handed to the share sheet and the copy the file picker hands over. An export's temporary files remain after the share sheet closes, and are deleted only at the app's next launch or the next export (BACKUP-25.1). An export is in progress from the tap on "Export Data" until the share sheet closes, or until the alert that the export failed shows. An import is in progress from the tap on "Import Data" until one of these happens: the user cancels in the file picker, an alert that the file cannot be imported shows, the user taps "Cancel" in the confirmation, the import finishes, or the alert that the import failed shows. The time zone the device is in, the date format of the phone's region and the phone's region are all as ledger defines them.

In the scenarios, "Taylor's data" means: the name is "Taylor", the appearance option is Dark, and Insights' chart type is Bar; the group Brisbane has the members Taylor, Casey and Blake, who has been removed, and there is also the archived group Tokyo; the personal space has the added category "Gym" and the archived "Travel", and Brisbane has the added category "Flights"; the personal expenses are Coffee run 8.75 USD and Train 3.00 USD, Brisbane has Dinner 100.01 USD, paid by Casey and split between the three members, and the trash holds the personal expense Lunch 12.00 USD. It has 2 groups and 3 expenses not in the trash.

All the data also includes the device identity's record (SHARING-46.2) and the shared ledgers' sync data (sync). Shared ledger, record, unit, stamp, tombstone, the latest stamp the phone has seen, events waiting to upload, applying, and the records events not applied leave are all as sync defines them. Sync data is what the local data records for sync: which groups are shared ledgers and the device ID this phone uses in each, each record's value and stamp for each unit, tombstones, the latest stamp the phone has seen, events waiting to upload, and the records events not applied leave. A shared ledger in an export file is a group the export file's sync data records as a shared ledger. After an import, this phone's sync data goes back to the moment of the export, except that the latest stamp the phone has seen does not go back (BACKUP-13.5, BACKUP-27.2, ADR-0025).

Read-only copy and lapsed authorization are as sync and sharing define them. This phone is in a shared ledger when that shared ledger is not a read-only copy on this phone: the API still counts this phone as one of its member phones. An import looks at shared ledgers in three places (ADR-0042): when a shared ledger this phone is in would be gone after the import, the import is not allowed, whether this is so when the file is picked (BACKUP-28.1) or only once "Replace" is tapped (BACKUP-115.1); when this phone's authorization has lapsed after the import, the shared ledgers in the export file become read-only copies (BACKUP-29.2). In the three places it looks only at the local data, the export file and the secure store, and connects to no server.

Moving to a new phone (sharing's SHARING-340.2 to SHARING-387.1) moves the data to the new phone with the same kind of export file: the old phone writes an export file as BACKUP-3.1 and BACKUP-4.1 say and puts it in the bundle; the new phone checks it as BACKUP-15.1 to BACKUP-18.1 and BACKUP-24.1 say and shows the summary as BACKUP-11.5 writes it; for how it differs from an import when it replaces the data, see SHARING-352.4. Only one of moving to a new phone, an export and an import is in progress at a time (SHARING-358.2). The requirements here all speak of "Export Data" and "Import Data".

In scenarios with shared ledgers, T is `2026-11-18T06:32:00Z` in milliseconds; the device ID of Taylor's phone is `phone-a`, and the other phone's is `phone-b`; Brisbane is the group Taylor created, to which Casey and Blake were added in that order, and which became a shared ledger at the corrected time T; Tokyo is another group, not a shared ledger; stamps are written as in sync, for example `T+60000/0/phone-a`. Lunch is a Brisbane expense `phone-b` added, 3000 USD; unless stated otherwise, Casey paid, Taylor and Casey each have a share of 1500, and its received time is its stamp's milliseconds.

All the data also includes each group's repayments (ledger), those in the trash included, with whether each repayment is in the trash and its last modified time. Repayment, payer, receiver and net balance are as ledger and groups define them. In scenarios with repayments, "Taylor's data with a repayment" means that besides Taylor's data, Brisbane has a repayment of 20.00 USD from Taylor to Casey on `2026-11-14`: Dinner is 100.01 USD, paid by Casey and split between Taylor, Casey and Blake, and Taylor's share is 33.34, so Taylor's net balance in Brisbane is owing 13.34 USD.

All the data also includes the recorded payments, and an export file and a move take along those that still wait (ledger's LEDGER-694.3, BACKUP-120.1). It includes which of them were entered, by which expense, and which were dismissed (ledger's LEDGER-738.1, LEDGER-741.1; BACKUP-128.1). It includes neither the recording switch nor Android's access to notifications nor what is done of the setup for recording payments, which all belong to the phone (shell's SHELL-123.2, ledger's LEDGER-750.1, shell's SHELL-154.1).

## Requirements

### Requirement: BACKUP-1.2 Makes an export file and opens the share sheet when Export Data is tapped

WHEN the user taps "Export Data" on the Settings root screen, the mobile app SHALL write all of this phone's data to one export file, then open the share sheet to share this file; the local data does not change, except for the payments that BACKUP-120.1 stores.

#### Scenario: exporting

- **WHEN** the phone has Taylor's data, and "Export Data" is tapped
- **THEN** the share sheet opens, sharing an export file; the local data is the same as before the tap

#### Scenario: nothing recorded yet

- **WHEN** "Export Data" is tapped right after the app is opened for the first time
- **THEN** the share sheet opens, sharing an export file

### Requirement: BACKUP-2.1 The export file's name

The mobile app SHALL name the export file "Expenses Backup", the export time's date `YYYY-MM-DD`, and the hour and minute on the 24-hour clock `HHmm`, with one space between each, and the extension `.sqlite`; the date and time are those of the time zone the device is in.

#### Scenario: afternoon

- **WHEN** the device is in Taipei, it is now `2026-11-18T06:32:00Z`, and "Export Data" is tapped
- **THEN** the file name is `Expenses Backup 2026-11-18 1432.sqlite`

#### Scenario: still the day before locally

- **WHEN** the device is in Los Angeles, it is now `2026-11-19T06:05:00Z`, and "Export Data" is tapped
- **THEN** the file name is `Expenses Backup 2026-11-18 2205.sqlite`

#### Scenario: after midnight

- **WHEN** the device is in Taipei, it is now `2026-11-18T16:07:00Z`, and "Export Data" is tapped
- **THEN** the file name is `Expenses Backup 2026-11-19 0007.sqlite`

### Requirement: BACKUP-3.1 The export file holds all the data

The mobile app SHALL make the export file a SQLite database file that holds every table of the local data, with every row and every column of every table the same as in the local data, and the migration records too (ADR-0020).

#### Scenario: Taylor's data

- **WHEN** the phone has Taylor's data, and "Export Data" is tapped
- **THEN** the export file has every table of the local data, with contents exactly the same as the local data: four expenses (Lunch in the trash too) and their payments and shares, the categories of three spaces (the archived Travel too), Brisbane and the archived Tokyo, Brisbane's three members (Blake, who was removed, too), the local identity's three IDs, the name "Taylor", the appearance option Dark, the chart type Bar, and the migration records

#### Scenario: nothing recorded yet

- **WHEN** "Export Data" is tapped right after the app is opened for the first time
- **THEN** the export file has the local identity, the personal space's default categories and the migration records, exactly the same as the local data

### Requirement: BACKUP-4.1 The export file is the data at one moment

The mobile app SHALL make the export file's contents the local data as it was at one moment: a change saved to the local data during an export is either all in the export file or not in it at all.

#### Scenario: a group expense saved during an export

- **WHEN** while the export is reading the local data, Brisbane saves Taxi 30.00 USD, paid by Casey and split between Taylor and Casey
- **THEN** the export file either has Taxi with its one payment and two shares, or has no Taxi at all and none of its payment and shares; the same holds whichever step of the export this change falls before

### Requirement: BACKUP-5.1 Exports as usual with no network

WHILE the phone has no network, the mobile app SHALL export as usual, sending no network request along the way.

#### Scenario: no network

- **WHEN** the phone has no network and has Taylor's data, and "Export Data" is tapped
- **THEN** the share sheet opens, and the export file's contents are exactly the same as the local data; the app sent no network request

### Requirement: BACKUP-6.1 Shows no alert after the share sheet closes, and the temporary files stay for now

WHEN the share sheet closes, whether the user shared the file or canceled, the mobile app SHALL show no alert and not delete this export's temporary files, because when the share sheet closes, the app taking the file may not have finished reading it; they are deleted only at the times of BACKUP-25.1.

#### Scenario: the share sheet still open

- **WHEN** "Export Data" is tapped, and the share sheet is still open
- **THEN** the file handed to the share sheet is still there, and other apps can read it

#### Scenario: after the share sheet closes

- **WHEN** "Export Data" is tapped, the file is handed to another app on the share sheet, or the share sheet is canceled, and the share sheet closes
- **THEN** there is no alert; the file handed to the share sheet is still there, with its contents unchanged

### Requirement: BACKUP-25.1 Deletes earlier temporary files at launch and at the next export

WHEN the app launches, or the user taps "Export Data", the mobile app SHALL first delete the temporary files earlier exports and imports left on the phone, so the phone has at most one export's temporary files; when they cannot be deleted, it launches as usual and exports as usual, showing no alert.

#### Scenario: exporting again

- **WHEN** an export is made, and after the share sheet closes "Export Data" is tapped again
- **THEN** the phone has only the second export's temporary files

#### Scenario: relaunch

- **WHEN** after an export the app is closed and opened again
- **THEN** the phone has no temporary files

#### Scenario: the app ended in the middle of sharing

- **WHEN** the system ends the app while the share sheet is still open, and the app is opened again
- **THEN** the phone has no temporary files

#### Scenario: the app ended in the middle of an import

- **WHEN** the system ends the app while the copy the file picker handed over is still on the phone, and the app is opened again
- **THEN** the phone has no temporary files

#### Scenario: cannot be deleted

- **WHEN** while the earlier temporary files cannot be deleted, the app is opened, then "Export Data" is tapped
- **THEN** the app shows its screens as usual, the share sheet opens as usual, and there is no alert

### Requirement: BACKUP-7.2 Shows an alert when an export fails, and leaves no temporary files

IF the export file cannot be written, or the share sheet cannot be opened, THEN the mobile app SHALL show an alert with the title "Unable to Export Data" and the message "Your data could not be exported. Please try again.", and delete this export's temporary files; the local data does not change, except for the payments that BACKUP-120.1 stores.

#### Scenario: no space on the phone

- **WHEN** "Export Data" is tapped while the phone has no space to write temporary files
- **THEN** "Unable to Export Data" shows with "Your data could not be exported. Please try again.", the share sheet does not open, no temporary files are left on the phone, and the local data is the same as before the tap

#### Scenario: the share sheet cannot be opened

- **WHEN** the export file is written, but the share sheet cannot be opened
- **THEN** "Unable to Export Data" shows with "Your data could not be exported. Please try again.", and no temporary files are left on the phone

#### Scenario: a payment that still waits, and the share sheet cannot be opened

- **WHEN** a record of "$4.50" waits (ledger's LEDGER-696.3), "Export Data" is tapped, and the share sheet cannot be opened
- **THEN** "Unable to Export Data" shows, "$4.50" is a recorded payment, no record waits, and the rest of the local data is the same as before the tap

#### Scenario: trying again

- **WHEN** after the export fails the phone is back to normal, and "Export Data" is tapped again
- **THEN** the share sheet opens, sharing an export file

### Requirement: BACKUP-8.1 Locks the "Data" section during an export

WHILE an export is in progress, the mobile app SHALL disable the two rows "Export Data" and "Import Data", so tapping two times exports only once. Its counterpart for an import: BACKUP-22.1.

#### Scenario: the share sheet still open

- **WHEN** "Export Data" is tapped, and the share sheet is still open
- **THEN** "Export Data" and "Import Data" are both disabled; after the share sheet closes, the two rows can be tapped again

#### Scenario: tapping two times in a row

- **WHEN** "Export Data" is tapped two times in a row
- **THEN** the share sheet opens only once, and only one export file is written

#### Scenario: after an export fails

- **WHEN** the export fails, and "Unable to Export Data" shows
- **THEN** the two rows can be tapped again

### Requirement: BACKUP-9.1 (manual) The export file has no private key or group keys

The mobile app SHALL not put this phone's private key or any group key in the export file; they are stored only in `expo-secure-store` (ADR-0015), and the export file has only the local data's contents and the export time.

#### Scenario: a phone that has joined a shared ledger

- **WHEN** the phone has a device identity and has also joined a shared ledger, and "Export Data" is tapped
- **THEN** neither this phone's seed nor any group key can be found in the export file's bytes, whether as raw bytes, hexadecimal or Base64

### Requirement: BACKUP-10.1 Opens the file picker when Import Data is tapped

WHEN the user taps "Import Data" on the Settings root screen, the mobile app SHALL open the file picker, letting the user pick any file, and do nothing when the user cancels.

#### Scenario: opening

- **WHEN** "Import Data" is tapped
- **THEN** the file picker opens, and there is no alert yet

#### Scenario: canceling

- **WHEN** "Import Data" is tapped, and the file picker is canceled
- **THEN** there is no alert, the local data is the same as before the tap, and the Settings root screen stays

### Requirement: BACKUP-26.1 Shows an alert when the file picker cannot open or cannot hand over the file

IF, after the user taps "Import Data", the file picker cannot open, or it cannot hand over a copy of the file the user picked, THEN the mobile app SHALL write no data, leave the local data and the screen unchanged, and show BACKUP-20.1's alert.

#### Scenario: cannot open

- **WHEN** "Import Data" is tapped, and the file picker cannot open
- **THEN** "Unable to Import Data" shows with "Your data could not be imported. Your data was not changed."; the local data is the same as before the tap, the Settings root screen stays, and "Export Data" and "Import Data" can be tapped again

#### Scenario: cannot hand over a copy

- **WHEN** "Import Data" is tapped and the export file of Taylor's data is picked, but the file picker cannot hand over a copy of it, for example because the phone has no space for the copy
- **THEN** "Unable to Import Data" shows with "Your data could not be imported. Your data was not changed.", there is no confirmation, and the local data does not change

#### Scenario: trying again

- **WHEN** after the file picker is back to normal, "Import Data" is tapped again and the export file of Taylor's data is picked
- **THEN** "Replace All Data?" shows

### Requirement: BACKUP-11.5 Shows a summary and asks for confirmation before writing

WHEN the user picks an export file that can be imported, and BACKUP-28.1 does not stop it, the mobile app SHALL, before writing any data, show a confirmation: the title "Replace All Data?", the message "This file was exported on <export time> and has <group count> and <expense count>. Importing it replaces all the data on this phone. This cannot be undone.", and the options "Cancel" and the destructive "Replace". The export time is the date in the date format of the phone's region (LEDGER-30.3), "at", and the hour and minute in the short time format from SHELL-84.1, with a space instead of the English connector in Traditional Chinese, all shown in the time zone the device is in; the group count is the number of groups in the export file, archived ones included, written "1 group" or "2 groups"; the expense count is the number of personal and group expenses in the export file, those in the trash not included, written "1 expense" or "2 expenses", with 0 plural too. IF the import would lose changes this phone has not sent yet, THEN the mobile app SHALL add after the message a blank line and then a paragraph: when one would be lost, "1 change in your shared groups hasn't been sent yet and will be lost. To send it first, tap Cancel, connect to the internet, and open the app again."; otherwise, "<count> changes in your shared groups haven't been sent yet and will be lost. To send them first, tap Cancel, connect to the internet, and open the app again.". What would be lost is of two kinds, and the count is the two kinds added together. One kind is those events waiting to upload of the shared ledgers this phone is in whose event IDs are not those of the export file's events waiting to upload: those in the export file come back with the import and are uploaded as usual afterwards (BACKUP-13.5). An event that carries only a member's account does not count: a sync wrote it and not the user, and the syncs after the import write what is still needed (sync's SYNC-588.1). The other kind is repayments the group does not have whole, those in the trash included, of which the export file does not store the same one: each repayment counts as one. A repayment the group does not have whole is a repayment that a shared ledger or a read-only copy stores and the local data has no tombstone for, and of whose three units, the date, the money unit and whether it is in the trash, at least one is a unit the group does not have yet. Units the group does not have yet are of two kinds: units the local data records nothing of for this repayment (the record missing units that sync's SYNC-427.3 speaks of; for a repayment with no record, all three are), and units it records that only this phone's events waiting to upload have written, that is, every event that wrote the unit is still among the events waiting to upload, and the unit also does not come from a received event, a snapshot or the moment the group became a shared ledger (SYNC-420.1). In a read-only copy, every such repayment counts, however many events waiting to upload point at it: those never sent (sharing's SHARING-226.6), those with neither a record nor events, and those of which only some units were sent, for example when a repayment recorded only on this phone had its amount changed, the event changing the amount was sent, and the other units had not yet been written as events, or the events written (SYNC-427.3) had not yet been sent, when this phone was no longer in the group (events are uploaded batch by batch, SYNC-76.2). When this phone joins that group again, these repayments all stay, and the units the group does not have yet are sent to the other members later (ledger's LEDGER-354.4, sharing's SHARING-289.6); an import replaces them along with the copy (BACKUP-13.5), and then they are gone, so the confirmation says so first. A repayment whose three units the group all has does not count, nor does it when this phone still has an unsent change, deletion or restore of it: on joining again it follows the group's (LEDGER-354.4). A read-only copy's events waiting to upload cannot be sent anyway, and are not kept on joining again either (SHARING-226.6), so none of them count: for those pointing at a repayment the group does not have whole, what counts is that repayment. In a shared ledger this phone is in, only such repayments that no event waiting to upload points at count, for example one left by an app that did not yet sync repayments, with no record yet: events for it are written and sent only after the next sync download finishes (SYNC-427.3), and after an import it is gone; for one that events waiting to upload point at, those events count, as the first kind, and the repayment is not counted again on top of them. The export file stores the same one when the export file's group with the same group ID has a repayment with the same ID, and the payer, the receiver, the amount, the currency, the date and whether it is in the trash are all the same: it comes back with the import. IF everything that would be lost is repayments of read-only copies, THEN the mobile app SHALL give that paragraph only its first sentence: when there is one, "1 change in your shared groups hasn't been sent yet and will be lost.", otherwise "<count> changes in your shared groups haven't been sent yet and will be lost.", without the sentence "To send it first" or "To send them first": a read-only copy does not sync (sync's SYNC-302.1), and connecting to the internet and opening the app again does not send them either. When any one of what would be lost is a shared ledger's event or repayment, that paragraph has the two sentences, and the count is all of them added together, the repayments of read-only copies included. An import does not sync for the user: it connects to no server.

#### Scenario: Taylor's data

- **WHEN** the phone's first preferred language and region is English (United States), and the device is in Taipei; Taylor's data exported at `2026-11-18T06:32:00Z` is picked
- **THEN** "Replace All Data?" shows, with the message "This file was exported on Nov 18, 2026 at 2:32 PM and has 2 groups and 3 expenses. Importing it replaces all the data on this phone. This cannot be undone.", and the options Cancel and the destructive Replace; the local data has not changed at all yet

#### Scenario: the phone's language is not English

- **WHEN** the phone's first preferred language and region is Traditional Chinese (Australia), the app language is English, the device is in Taipei, and Taylor's data exported at `2026-11-18T06:32:00Z` is picked
- **THEN** the export time in the message is "18 Nov 2026 at 2:32 pm"

#### Scenario: the phone reports no region

- **WHEN** the phone's first preferred language is Japanese, with no region, the device is in Taipei, and Taylor's data exported at `2026-11-18T06:32:00Z` is picked
- **THEN** the export time in the message is "Nov 18, 2026 at 2:32 PM", not the Japanese form

#### Scenario: the device in another time zone

- **WHEN** the phone is English (United States), the device is in Los Angeles, and Taylor's data exported at `2026-11-18T06:32:00Z` is picked
- **THEN** the export time in the message is "Nov 17, 2026 at 10:32 PM"

#### Scenario: a change not sent yet

- **WHEN** Taylor's phone, English (United States) with the device in Taipei, has the groups Brisbane and Tokyo and no expenses; after exporting at T+60000, it renames Brisbane to "Brissie", and this event has not been uploaded yet; the phone's own export file from just now is picked
- **THEN** the message is "This file was exported on Nov 18, 2026 at 2:33 PM and has 2 groups and 0 expenses. Importing it replaces all the data on this phone. This cannot be undone.", a blank line, and "1 change in your shared groups hasn't been sent yet and will be lost. To send it first, tap Cancel, connect to the internet, and open the app again."

#### Scenario: three changes not sent yet

- **WHEN** after exporting, Taylor's phone renames Brisbane three times, and none of the three events has been uploaded yet; the phone's own export file from just now is picked
- **THEN** the second paragraph is "3 changes in your shared groups haven't been sent yet and will be lost. To send them first, tap Cancel, connect to the internet, and open the app again."

#### Scenario: those also in the export file do not count

- **WHEN** Taylor's phone exports only after renaming Brisbane to "Brissie", and this event is never uploaded; this export file is picked
- **THEN** the message has only the original paragraph

#### Scenario: an event about a sign-in or a sign-out does not count

- **WHEN** Taylor's phone, English (United States) with the device in Taipei, has the groups Brisbane and Tokyo and no expenses; after exporting at T+60000, the shared ledger Brisbane gets one event waiting to upload that carries nothing but a member's account, be it a code and a time or null; or Brisbane is also renamed "Brissie", and this event has not been uploaded either; the phone's own export file from just now is picked
- **THEN** respectively, the message has only "This file was exported on Nov 18, 2026 at 2:33 PM and has 2 groups and 0 expenses. Importing it replaces all the data on this phone. This cannot be undone."; and its second paragraph is "1 change in your shared groups hasn't been sent yet and will be lost. To send it first, tap Cancel, connect to the internet, and open the app again."

#### Scenario: those of a read-only copy do not count

- **WHEN** the phone is English (United States), and the device is in Taipei; Brisbane is a read-only copy with one event waiting to upload, which changes the group's name; Taylor's data exported at `2026-11-18T06:32:00Z` is picked
- **THEN** the message has only "This file was exported on Nov 18, 2026 at 2:32 PM and has 2 groups and 3 expenses. Importing it replaces all the data on this phone. This cannot be undone."

#### Scenario: a repayment never sent in a read-only copy

- **WHEN** while it has no network, Taylor's phone, English (United States) with the device in Taipei, records in the shared ledger Brisbane 20.00 USD repaid by Taylor to Casey, and the event recording it has not been uploaded yet when Brisbane becomes a read-only copy; Taylor's data exported at `2026-11-18T06:32:00Z`, which does not have this repayment, is picked
- **THEN** the message is "This file was exported on Nov 18, 2026 at 2:32 PM and has 2 groups and 3 expenses. Importing it replaces all the data on this phone. This cannot be undone.", a blank line, and "1 change in your shared groups hasn't been sent yet and will be lost.", with no sentence "To send it first" after it

#### Scenario: a repayment changed or deleted still counts as one

- **WHEN** while it has no network, Taylor's phone records in the shared ledger Brisbane 20.00 USD repaid by Taylor to Casey; after that repayment is recorded its amount is changed to 25.00, and another repayment of 5.00 USD from Blake to Taylor is recorded and then deleted, and none of the four events has been uploaded yet when Brisbane becomes a read-only copy; the export file of Taylor's data, which has neither repayment, is picked
- **THEN** the second paragraph is "2 changes in your shared groups haven't been sent yet and will be lost."

#### Scenario: a repayment with every unit changed

- **WHEN** while it has no network, Taylor's phone records in the shared ledger Brisbane 20.00 USD repaid by Taylor to Casey; after it is recorded, the repayment has its amount changed to 25.00, then its date changed to November 15, and is then deleted, and none of the four events has been uploaded yet: the three units were all last written by the events changing them, which all follow the event recording it, and no unit is still the one the recording event wrote; Brisbane then becomes a read-only copy, and the export file of Taylor's data, which does not have this repayment, is picked
- **THEN** the second paragraph is "1 change in your shared groups hasn't been sent yet and will be lost."

#### Scenario: a repayment with neither a record nor events

- **WHEN** the read-only copy Brisbane stores a repayment of 20.00 USD from Taylor to Casey that the local data has no record of and no event waiting to upload points at, like one left by an app that did not yet sync repayments; the export file of Taylor's data, which does not have this repayment, is picked
- **THEN** the second paragraph is "1 change in your shared groups hasn't been sent yet and will be lost."

#### Scenario: a record with only a unit an event waiting to upload wrote

- **WHEN** while Brisbane is still a shared ledger and stores a repayment of 20.00 USD from Taylor to Casey that the local data has no record of and no event waiting to upload points at, its amount is changed to 25.00; this event has not been uploaded yet, and the record has only the money unit, when Brisbane becomes a read-only copy; the export file of Taylor's data, which does not have this repayment, is picked
- **THEN** the second paragraph is "1 change in your shared groups hasn't been sent yet and will be lost."

#### Scenario: only some units sent, the record still missing units

- **WHEN** while Brisbane is still a shared ledger and stores a repayment of 20.00 USD from Taylor to Casey that the local data has no record of and no event waiting to upload points at, its amount is changed to 25.00, and the event changing the amount is uploaded; the record has only the money unit, and the date and whether it is in the trash have not yet been written as events when Brisbane becomes a read-only copy, with no events waiting to upload; the export file of Taylor's data, which does not have this repayment, is picked
- **THEN** the second paragraph is "1 change in your shared groups hasn't been sent yet and will be lost."

#### Scenario: only some units sent, the record with all three units

- **WHEN** while Brisbane is still a shared ledger and stores a repayment of 20.00 USD from Taylor to Casey that the local data has no record of and no event waiting to upload points at, its amount is changed to 25.00, and the event changing the amount is uploaded; before Brisbane becomes a read-only copy its date is also changed to November 15 and the repayment is then deleted, and these two events have not been uploaded yet: the record has all three units, and the group has only the money unit; the export file of Taylor's data, which does not have this repayment, is picked
- **THEN** the second paragraph is "1 change in your shared groups hasn't been sent yet and will be lost."

#### Scenario: a repayment the group already has does not count

- **WHEN** while Brisbane is still a shared ledger, Taylor's phone, English (United States) with the device in Taipei, records in it 20.00 USD repaid by Taylor to Casey, and the event recording it is uploaded; then its amount is changed to 25.00, and this event has not been uploaded yet when Brisbane becomes a read-only copy; Taylor's data exported at `2026-11-18T06:32:00Z`, which does not have this repayment, is picked
- **THEN** the message has only "This file was exported on Nov 18, 2026 at 2:32 PM and has 2 groups and 3 expenses. Importing it replaces all the data on this phone. This cannot be undone."

#### Scenario: the export file also stores that repayment

- **WHEN** Taylor's phone, English (United States) with the device in Taipei, has the groups Brisbane and Tokyo and no expenses; while it has no network, it records in the shared ledger Brisbane 20.00 USD repaid by Taylor to Casey, and the event recording it has not been uploaded yet when Brisbane becomes a read-only copy; an export is made at this point, at T+360000; the phone's own export file from just now is picked
- **THEN** the message has only "This file was exported on Nov 18, 2026 at 2:38 PM and has 2 groups and 0 expenses. Importing it replaces all the data on this phone. This cannot be undone."

#### Scenario: that repayment changed after the export

- **WHEN** while it has no network, Taylor's phone records in Brisbane that repayment of 20.00 USD from Taylor to Casey on November 14, exports, and then changes it: the amount to 25.00; or the date to November 15; or the payer to Blake; or the receiver to Blake; or the currency to EUR; or deletes it. None of the events has been uploaded yet when Brisbane becomes a read-only copy; the phone's own export file from just now is picked
- **THEN** for each of them, the second paragraph is "1 change in your shared groups hasn't been sent yet and will be lost."

#### Scenario: two identical repayments, of which the export file stores only one

- **WHEN** while it has no network, Taylor's phone records in Brisbane that repayment of 20.00 USD from Taylor to Casey on November 14, exports, and then records an identical one: the payer, the receiver, the amount, the currency and the date are all the same, and only the ID differs (ledger's LEDGER-344.1). None of the events has been uploaded yet when Brisbane becomes a read-only copy; the phone's own export file from just now is picked
- **THEN** the second paragraph is "1 change in your shared groups hasn't been sent yet and will be lost.": the export file stores only the first one

#### Scenario: repayments of read-only copies and a shared ledger's event together

- **WHEN** on Taylor's phone, the read-only copy Brisbane and the read-only copy Paris each store a repayment never sent; in Tokyo, a shared ledger the phone is in, a repayment is recorded while there is no network, and the event recording it has not been uploaded yet; an export file is picked in which the three groups are all this phone's shared ledgers, and which has neither these three repayments nor that event
- **THEN** the second paragraph is "3 changes in your shared groups haven't been sent yet and will be lost. To send them first, tap Cancel, connect to the internet, and open the app again.": for Tokyo's, what counts is its event, counted only once

#### Scenario: a repayment with no events yet in a shared ledger

- **WHEN** Brisbane, a shared ledger Taylor's phone is in, stores a repayment with no record that no event waiting to upload points at, like one left by an app that did not yet sync repayments and not synced since; or its record has only the money unit, the event changing the amount was uploaded, and the other units have not yet been written as events; an earlier export file of the phone's own, which does not have this repayment, is picked
- **THEN** in each of the two cases, the second paragraph is "1 change in your shared groups hasn't been sent yet and will be lost. To send it first, tap Cancel, connect to the internet, and open the app again."

#### Scenario: a repayment with no events yet in a shared ledger, also stored in the export file

- **WHEN** Taylor's phone, English (United States) with the device in Taipei, has the groups Brisbane and Tokyo and no expenses; Brisbane, a shared ledger it is in, stores a repayment of 20.00 USD from Taylor to Casey that the local data has no record of and no event waiting to upload points at, and an export is made at this point, at T+120000; the phone's own export file from just now is picked
- **THEN** the message has only "This file was exported on Nov 18, 2026 at 2:34 PM and has 2 groups and 0 expenses. Importing it replaces all the data on this phone. This cannot be undone."

#### Scenario: tapping Replace after seeing it

- **WHEN** while it has no network, Taylor's phone records in the shared ledger Brisbane 20.00 USD repaid by Taylor to Casey, and the event recording it has not been uploaded yet when Brisbane becomes a read-only copy; the export file of Taylor's data, which does not have this repayment, is picked, and after the confirmation shows, "Replace" is tapped
- **THEN** the local data is the export file's contents, without that repayment (BACKUP-13.5)

#### Scenario: tapping Cancel after seeing it

- **WHEN** while it has no network, Taylor's phone records in the shared ledger Brisbane 20.00 USD repaid by Taylor to Casey, and the event recording it has not been uploaded yet when Brisbane becomes a read-only copy; the export file of Taylor's data, which does not have this repayment, is picked, and after the confirmation shows, "Cancel" is tapped
- **THEN** that repayment is still there, with its contents and whether it is in the trash unchanged, the event recording it is still among the events waiting to upload, and Brisbane is still a read-only copy (BACKUP-12.1)

#### Scenario: one group and one expense

- **WHEN** the export file has only one group and one expense not in the trash
- **THEN** the message says "has 1 group and 1 expense"

#### Scenario: no groups and no expenses

- **WHEN** the export file was exported right after the app was opened for the first time
- **THEN** the message says "has 0 groups and 0 expenses"

### Requirement: BACKUP-12.1 Imports nothing when Cancel is tapped

WHEN the user taps "Cancel" in the confirmation, the mobile app SHALL write no data, and leave the local data and the screen unchanged.

#### Scenario: canceling

- **WHEN** the phone has the name "Sam" and the personal expense Bus, the export file of Taylor's data is picked, and "Cancel" is tapped in the confirmation
- **THEN** the local data is the same as before the file was picked, the Settings root screen still stays, the name field is still "Sam", and no other alert shows

### Requirement: BACKUP-13.5 Replaces all the data with the export file's contents when Replace is tapped

WHEN the user taps "Replace" in the confirmation, and BACKUP-115.1 does not stop the import, the mobile app SHALL, in one transaction, replace all the contents of the local data with the export file's contents: after the replacement, except for the latest stamp the phone has seen (BACKUP-27.2), the clock offset (BACKUP-86.1) and the shared ledgers becoming read-only copies on a phone whose authorization has lapsed (BACKUP-29.2), every table of the local data is the same as the local data at the export, data that was on this phone and is not in the export file is all gone, and the local identity is also the one in the export file. The sync data is included, so after the import: the shared ledgers in the export file are shared ledgers, the read-only copies among them are still read-only copies, with the same reasons, and no other group is; each record's value and stamp for each unit, the tombstones, the events waiting to upload with their event IDs and order, and the records events not applied leave are all those in the export file; events waiting to upload written only after the export are gone, like the other changes after the export.

#### Scenario: a new phone

- **WHEN** on a phone opening the app for the first time, the export file of Taylor's data is picked and "Replace" is tapped
- **THEN** this phone's local data is exactly the same as Taylor's phone at the export, the local identity's three IDs too; the new phone's own local identity and default categories from before are gone

#### Scenario: data already on the phone

- **WHEN** the phone has the name "Sam", the group Osaka, the personal expense Bus and Tea in the trash, and the export file of Taylor's data is picked and "Replace" is tapped
- **THEN** the local data is exactly the same as Taylor's phone at the export, with no Sam, Osaka, Bus or Tea

#### Scenario: data changed again after the export

- **WHEN** after Taylor's phone exports, it adds the expense Taxi and renames Brisbane to "Sydney", then picks the file it exported and taps "Replace"
- **THEN** the local data goes back to how it was at the export: there is no Taxi, and the group is called Brisbane

#### Scenario: the same file imported two times

- **WHEN** after the export file of Taylor's data is imported, the same file is imported once more
- **THEN** the local data is exactly the same as after the first import

#### Scenario: exporting after an import

- **WHEN** after the new phone imports the export file of Taylor's data, "Export Data" is tapped
- **THEN** in the new export file, every table of the local data is the same as in the original export file

#### Scenario: importing the phone's own earlier export file, with shared ledgers on the phone

- **WHEN** Taylor's phone renames Brisbane to "Brissie", applies Lunch's first event and an event whose title is an empty string, which is therefore not applied, then exports; afterwards it renames the group to "Sydney", applies another event that is not applied, and then imports its own export file from just now
- **THEN** the only event waiting to upload is the one renaming to "Brissie", with the same event ID as at the export; the only record events not applied leave is the one from the export; the group is called Brissie, and Lunch is still there; afterwards renaming Tokyo writes no event, and renaming Brissie writes one event, and the version its name is based on is the stamp of the event renaming to "Brissie"

#### Scenario: importing the phone's own export file after reinstalling

- **WHEN** Taylor's phone has reinstalled the app, the local data is new, and its seed and Brisbane's group key are still in the secure store; it imports the export file it made after renaming Brisbane to "Brissie" and applying Lunch's first event and an event whose title is an empty string, which is therefore not applied, and then renames Brissie
- **THEN** after the import, this phone's events waiting to upload and the records events not applied leave are all the same as at the export; the event the renaming writes belongs to Brisbane's group ID, its stamp's device ID is `phone-a`, and the version its name is based on is the stamp of the event renaming to "Brissie"

#### Scenario: a read-only copy in the export file

- **WHEN** Taylor's phone exports after Brisbane has become a read-only copy on it, with the reason not a member; this export file is then imported
- **THEN** Brisbane is still a read-only copy, with the reason not a member

#### Scenario: an expense split by percentage

- **WHEN** on the phone whose name is "Taylor", Brisbane has Lunch 100.01 USD, paid by Casey and saved as By percentage, Taylor 70 and Casey 30; on a phone opening the app for the first time, its export file is picked and "Replace" is tapped
- **THEN** the new phone's local data is exactly the same as at the export, Lunch's shares are, in order, Taylor 7001 and Casey 3000, its Edit Expense has "Split between, 2 people" and "Split, By percentage", and the fields are "70" and "30"

#### Scenario: By amount expenses

- **WHEN** on the phone whose name is "Taylor", Brisbane has three expenses of 100.01 USD, paid by Casey and split between Taylor, Casey and Blake, all saved as By amount, Taylor 20 and Casey 10: Lunch's Left over is Shared equally, split between Casey and Blake, Tea's is By percentage, 50, 30 and 20, and Cake's is In proportion; on a phone opening the app for the first time, its export file is picked and "Replace" is tapped
- **THEN** the new phone's local data is exactly the same as at the export; the three expenses' Edit Expense all have "Split, By amount", with the fields, in order, "20.00", "10.00" and empty; Lunch has "Left over $70.01, Shared equally" and "Between, 2 people", Tea has "Left over $70.01, By percentage", with the Left over percentage fields "50", "30" and "20", and Cake has "Left over $70.01, In proportion"

#### Scenario: a By item expense

- **WHEN** on the phone whose name is "Taylor", Brisbane has Lunch 100.01 USD, paid by Casey, split between Taylor, Casey and Blake, and saved as By item: "Wine" 30.01 for Taylor and Casey, another with no name, 12, for everyone, and Left over In proportion; on a phone opening the app for the first time, its export file is picked and "Replace" is tapped
- **THEN** the new phone's local data is exactly the same as at the export; Lunch's shares are, in order, Taylor 4525, Casey 4524 and Blake 952; its Edit Expense has "Split, By item", the first item is "Wine", "30.01" and "For, Taylor (You) and Casey", the second's name field is empty, its amount is "12.00", it is "For, Everyone", and there is "Left over $58.00, In proportion"; its details screen has under "By item", in order, "Wine", "Taylor (You), Casey", "$30.01", "Item 2", "Everyone", "$12.00", "Left over $58.00" and "In proportion"

#### Scenario: between iPhone and Android

- **WHEN** an Android phone imports a ledger an iPhone exported, in which Coffee run's store is Starbucks Taipei 101, with the address "No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110", latitude 25.033964 and longitude 121.564468; or a phone imports a ledger an Android phone exported, in which Snack's store is Night market stall, with only a name
- **THEN** after the import, Coffee run's store name is "Starbucks Taipei 101", its address "No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110", latitude 25.033964 and longitude 121.564468, as at the export; on Android, its details screen has the store link that the screen reader reads as "Open Starbucks Taipei 101 in Maps", and tapping it opens `geo:25.033964,121.564468?q=25.033964,121.564468(Starbucks%20Taipei%20101)` (ledger's LEDGER-276.1); Snack's store has only the name Night market stall

#### Scenario: stores with a short address

- **WHEN** an iPhone has "Coffee", whose store is Starbucks with the address "No. 68, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110" and the short address "No. 68 Xinyi Rd Sec 5, Xinyi District", and "Latte", edited later, whose store is Starbucks with the address "No. 133, Section 3, Nanjing East Road, Zhongshan District, Taipei City, Taiwan 104" and the short address "No. 133 Nanjing E Rd Sec 3, Zhongshan District"; its export file is picked on a phone opening the app for the first time and "Replace" is tapped, on an iPhone or on Android; and New Expense is opened there and the Store row tapped
- **THEN** in order, the menu there has "Starbucks" with "No. 133 Nanjing E Rd Sec 3, Zhongshan District" under it, "Starbucks" with "No. 68 Xinyi Rd Sec 5, Xinyi District" under it, and "Search Stores…" (ledger's LEDGER-480.1)

### Requirement: BACKUP-27.2 An import does not let the latest stamp the phone has seen go back

WHEN the user taps "Replace" in the confirmation, the mobile app SHALL, in the same transaction that writes the export file's contents, make the latest stamp the phone has seen (SYNC-15.1) the later of the two, the export file's and this phone's before the import (SYNC-1.1); when only one side has one, that one is used, and when neither of the two sides has one, there is none. Ordinary changes follow that latest stamp (SYNC-2.1) until a stamp check or the first sharing of a group resets it under SYNC-85.3 or SYNC-20.2. Import itself never drops a stamp held only as the latest seen.

#### Scenario: only the clock remembers a later expense

- **WHEN** Taylor imports an earlier export with Brisbane shared at T and Tokyo still local. A Dinner added after export at `T+360001/0/A` was the latest change. At T+60000 Taylor shares Tokyo, with no waiting writes or remaining stamps later than T
- **THEN** import keeps `T+360001/0/A` as the latest seen. Tokyo's group gets `T+60000/0/A`. With Dinner instead at `T+360000/0/A`, Tokyo's group gets `T+360000/1/A`

#### Scenario: importing the phone's own earlier export file

- **WHEN** Taylor's phone exports at the corrected time T+60000; afterwards it applies Lunch's first event, whose stamp is `T+360000/0/phone-b`, then renames Brisbane to "Brissie", an event whose stamp is `T+360000/1/phone-a`; then it imports its own export file from just now, and at the corrected time T+120000 renames Brisbane to "Sydney"
- **THEN** this event's stamp is `T+360000/2/phone-a`, not `T+120000/0/phone-a`; the version its name is based on is the export file's, whose milliseconds are T and whose device is `phone-a`; it is the only event waiting to upload

#### Scenario: the export file's is later

- **WHEN** Taylor's phone exports only after applying Lunch's first event, whose stamp is `T+360000/0/phone-b`; it reinstalls the app, the local data is new, and its seed and Brisbane's group key are still in the secure store; it imports this export file, and at the corrected time T+120000 renames Brisbane to "Sydney"
- **THEN** this event's stamp is `T+360000/1/phone-a`

#### Scenario: the export file has no shared ledgers

- **WHEN** after Taylor's phone has written an event with the stamp `T+360000/1/phone-a`, Brisbane becomes a read-only copy; the phone imports the export file of Taylor's data, which has no shared ledgers; at the corrected time T+120000, Brisbane becomes a shared ledger, with the device ID `phone-a`, and is then renamed to "Sydney"
- **THEN** this event's stamp and the version its name is based on both have the milliseconds T+360000

#### Scenario: neither of the two sides has one

- **WHEN** a phone with no shared ledgers imports the export file of Taylor's data; at the corrected time T+120000, Brisbane becomes a shared ledger and is then renamed to "Sydney"
- **THEN** this event's stamp and the version its name is based on both have the milliseconds T+120000

### Requirement: BACKUP-86.1 An import keeps this phone's clock offset

WHEN the user taps "Replace" in the confirmation, and the export file has a device identity's record (sharing's SHARING-46.2), the mobile app SHALL, in the same transaction that writes the export file's contents, record as that device identity's clock offset the clock offset this phone records before the import, or 0 when this phone records none, that is, when it has no device identity's record before the import. The clock offset the export file records is not used, whatever integer it is, and also when the export file is this phone's own. So the import itself does not change this phone's corrected time (sync); if an answer of the API changed the clock offset after BACKUP-82.1 checked the export file's stamps, and before "Replace" was tapped, the import keeps the changed one. When the export file has no device identity's record, this phone has none after the import (SHARING-46.2) and records no clock offset: its corrected time is its clock until a request first gives it a device identity (SHARING-20.1) and an answer of the API corrects it (SHARING-27.2). The clock offset is the difference between this phone's clock and the API's time, and only an answer of the API to this phone tells it (SHARING-27.2). The export file's tells that of the phone that exported it, at the moment it last heard from the API: an export file from another phone, or from this phone before its clock was set right, gets this phone's wrong, and an altered one could hold any value, moving this phone's corrected time, and with it every stamp it then takes (SYNC-2.1), as far ahead as it likes. A phone's clock can honestly be wrong by any amount, so no limit on the export file's clock offset could tell an altered one from an honest one. A new device identity after a lapse keeps the clock offset in the same way (SHARING-321.2), and so does a move, which keeps the new phone's whole device identity (SHARING-352.4).

#### Scenario: another phone's export file

- **WHEN** Casey's phone records a clock offset of -3,600,000; it imports the export file of Taylor's phone, which records a clock offset of 3,600,000
- **THEN** after the import, Casey's phone has Taylor's phone's device ID, and its clock offset is -3,600,000

#### Scenario: a phone with no device identity

- **WHEN** a phone with no device identity imports the export file of Taylor's phone, which records a clock offset of 3,600,000
- **THEN** after the import, the phone has Taylor's phone's device ID, and its clock offset is 0

#### Scenario: the phone's own earlier export file

- **WHEN** a registered phone whose clock offset is 3,600,000 exports, then its clock offset is corrected to 0, and then it imports the export file it just made; afterwards the API's time is an hour ahead of the phone's clock again, and the phone sends a request
- **THEN** after the import, its clock offset is still 0; the request is refused with the reason clock, then sent again once with the clock offset 3,600,000, and passes; no registration request is sent

#### Scenario: an altered clock offset

- **WHEN** Casey's phone records a clock offset of -3,600,000; in the export file of Taylor's phone, the clock offset was changed to 9,223,372,036,854,775,807, or to -9,223,372,036,854,775,808; Casey's phone imports it
- **THEN** in each case, "Replace All Data?" shows, the import finishes, and Casey's phone's clock offset is -3,600,000

#### Scenario: an export file with no device identity

- **WHEN** Casey's phone records a clock offset of -3,600,000; it imports an export file made by a phone that had no device identity
- **THEN** after the import, Casey's phone has no device identity and records no clock offset

### Requirement: BACKUP-28.1 Cannot import when a shared ledger this phone is in would be gone after the import

IF the user picks an export file that can be imported, and any one of the shared ledgers this phone is in is not this phone's shared ledger in the export file, THEN the mobile app SHALL show no confirmation, write no data, leave the local data and the screen unchanged, and show an alert with the title "Leave Shared Groups First". Its message, when there is only one such shared ledger, is "This phone is still a member of <name>, and this file would remove that group from it. Leave the group first, then import the file again."; when there are several, it is "This phone is still a member of <name>, and this file would remove those groups from it. Leave them first, then import the file again.", with the names in the order they were created on this phone, joined with " and " when there are two, and when there are three or more, the earlier ones separated with ", " and the last two joined with " and ". A group is this phone's shared ledger in the export file when the export file's sync data records the same group ID as a shared ledger, it is not a read-only copy in the export file, and the device ID this phone uses in it is also the same as in the local data. One more case does not count: the secure store has the group key of the key epoch this phone now records for it (sync's SYNC-94.1), but not the one of the key epoch the export file records for it. When this phone does not have even the current one, or when the secure store cannot be read (sharing's SHARING-30.1), this point is not looked at. A file that cannot be used and an export file newer than the app are first handled as BACKUP-15.1 and BACKUP-17.1 say. Once "Replace" is tapped, BACKUP-115.1 has the same rule.

If it were not stopped, after the import the local data would not have that shared ledger, or it would have become a read-only copy, yet the API would still count this phone as one of its member phones: the other members would see a phone that no longer syncs, and someone would have to remove it; when this phone later joined again with an invite link, the API would say it is already a member (SHARING-222.1). An export file this phone left the last time it was in that group—it has left, and been let back in—is stopped too: the group key of that time was deleted when it became a read-only copy (SYNC-302.1), so after the import it could not decrypt the downloaded events, nor would it have a key to upload with (SYNC-95.1), the API would have no box that fits (sharing's SHARING-279.1), and the two sides would stall, with no explanation on the screen. Once the user first leaves that group (groups' GROUPS-152.2) and it becomes a read-only copy, the file can be imported. This phone's own export file, whose shared ledgers are all still its own, is imported as usual, and syncing goes on afterwards (SYNC-92.3).

#### Scenario: an export file from before joining

- **WHEN** after Taylor's phone exports, Tokyo also becomes a shared ledger; the phone's own export file from just now is picked
- **THEN** "Replace All Data?" does not show; "Leave Shared Groups First" shows, with the message "This phone is still a member of Tokyo, and this file would remove that group from it. Leave the group first, then import the file again."; the local data is exactly the same as before

#### Scenario: another phone's export file

- **WHEN** a phone has its own shared ledger Osaka, with the device ID `phone-s`; the export file of Taylor's phone, which has no Osaka, is picked
- **THEN** "Leave Shared Groups First" shows, with the message "This phone is still a member of Osaka, and this file would remove that group from it. Leave the group first, then import the file again."

#### Scenario: the same group, another phone

- **WHEN** Casey's phone is in Brisbane, with the device ID `phone-b`; the export file of Taylor's phone, in which Brisbane is a shared ledger with the device ID `phone-a`, is picked
- **THEN** "Leave Shared Groups First" shows, with the message "This phone is still a member of Brisbane, and this file would remove that group from it. Leave the group first, then import the file again."

#### Scenario: it is a read-only copy in the export file

- **WHEN** Taylor's phone exports when Brisbane has become a read-only copy, and afterwards the phone is in Brisbane again; that export file is picked
- **THEN** "Leave Shared Groups First" shows, with the message "This phone is still a member of Brisbane, and this file would remove that group from it. Leave the group first, then import the file again."

#### Scenario: several groups

- **WHEN** this phone created Osaka, Kyoto and Nara in that order, all shared ledgers it is in; an export file that has none of them is picked; or only Osaka and Nara are
- **THEN** the messages are, respectively, "This phone is still a member of Osaka, Kyoto and Nara, and this file would remove those groups from it. Leave them first, then import the file again." and "This phone is still a member of Osaka and Nara, and this file would remove those groups from it. Leave them first, then import the file again."

#### Scenario: the phone's own export file

- **WHEN** Taylor's phone is in Brisbane, and after exporting it changes data again; the phone's own export file from just now is picked
- **THEN** "Replace All Data?" shows

#### Scenario: an export file from the last time in the group

- **WHEN** Taylor's phone exports while Brisbane's key epoch is 1; afterwards it leaves and is let back in, the key epoch it now records for Brisbane is 2, and the secure store has the group key of key epoch 2 but not that of key epoch 1; that export file is picked
- **THEN** "Leave Shared Groups First" shows, with the message "This phone is still a member of Brisbane, and this file would remove that group from it. Leave the group first, then import the file again."; the local data is exactly the same as before

#### Scenario: an export file from before a key rotation, with the keys all still there

- **WHEN** Taylor's phone exports while Brisbane's key epoch is 1; afterwards the group's key is rotated while the phone stays in the group, and the secure store has the group keys of key epochs 1 and 2; that export file is picked
- **THEN** "Replace All Data?" shows

#### Scenario: a read-only copy does not stop it

- **WHEN** this phone's Osaka is a read-only copy, and it has no other shared ledgers; the export file of Taylor's phone is picked
- **THEN** "Replace All Data?" shows

### Requirement: BACKUP-115.1 Once Replace is tapped, cannot import when a shared ledger this phone is in would be gone after the import

IF the user taps "Replace" in the confirmation, and at the moment the data would be replaced any one of the shared ledgers this phone is in is not this phone's shared ledger in the export file, as BACKUP-28.1 says, THEN the mobile app SHALL write no data, leave the local data and the screen unchanged, and show BACKUP-28.1's alert for those shared ledgers, with the names they have at that moment. What was found when the file was picked does not count: until the data is replaced, this phone can join a group (sharing's SHARING-219.2), also one it was in before, with another device ID or a later key epoch, and a group of its own can become a shared ledger (SHARING-92.1). Nothing ends that a replacement of the data ends: a sync under way goes on (sync's SYNC-323.2), the doorbell connections stay (SYNC-370.2), and this phone joins the other groups it is joining as usual (SHARING-519.1). Moving to a new phone has a rule like this one: SHARING-394.1 and SHARING-503.1.

#### Scenario: a group joined while the confirmation is open

- **WHEN** Dana's phone is in Brisbane, exports its data, and then asks to join Tokyo with an invite link; Taylor's phone approves it; the export file is picked while Tokyo's data is still on its way, and "Replace All Data?" shows; the data arrives, and the phone has joined Tokyo; "Replace" is tapped
- **THEN** one alert shows, "Leave Shared Groups First", with the message "This phone is still a member of Tokyo, and this file would remove that group from it. Leave the group first, then import the file again."; the local data is exactly the same as before "Replace" was tapped, and the Settings root screen stays, with "Export Data" and "Import Data" enabled; an expense Taylor adds to Tokyo afterwards reaches Dana's phone, and one Dana adds to it reaches Taylor's

#### Scenario: importing again after leaving the group

- **WHEN** after that, Dana's phone leaves Tokyo, the same export file is picked again, and "Replace" is tapped
- **THEN** the import finishes: there is no Tokyo, Brisbane is a shared ledger, and an expense Dana adds to it reaches Taylor's phone

#### Scenario: a group joined after Replace is tapped

- **WHEN** "Replace" is tapped while Tokyo's data is still on its way, and the phone joins Tokyo just before the data is replaced
- **THEN** "Leave Shared Groups First" shows, with the message "This phone is still a member of Tokyo, and this file would remove that group from it. Leave the group first, then import the file again."; the local data is not replaced, and Tokyo is a shared ledger in it

#### Scenario: a group of the phone's own becomes a shared ledger

- **WHEN** Dana's phone has a group Tokyo that is not a shared ledger, and an export file from before Tokyo was one, or from before the group was created, is picked; while the confirmation is open, Tokyo's first invite, which was still being created, is ready; "Replace" is tapped
- **THEN** in both cases "Leave Shared Groups First" shows, with the message "This phone is still a member of Tokyo, and this file would remove that group from it. Leave the group first, then import the file again."; the local data is exactly the same as before "Replace" was tapped

#### Scenario: several groups

- **WHEN** Dana's phone created Kobe, Kyoto and Nara in that order, none of them a shared ledger, and its own export file is picked; while the confirmation is open, Nara and then Kobe become shared ledgers, Kobe is renamed to "Sakai", and Nara is archived; "Replace" is tapped
- **THEN** "Leave Shared Groups First" shows, with the message "This phone is still a member of Sakai and Nara, and this file would remove those groups from it. Leave them first, then import the file again."

#### Scenario: back in a group the export file has

- **WHEN** Dana's phone exports while it is in Brisbane, at key epoch 1; Brisbane becomes a read-only copy on it, and the export file is picked; while the confirmation is open the phone joins Brisbane again, either after it left, with the same device ID, at key epoch 2 and without the group key of key epoch 1, or after its authorization lapsed, with another device ID; "Replace" is tapped
- **THEN** in both cases "Leave Shared Groups First" shows, with the message "This phone is still a member of Brisbane, and this file would remove that group from it. Leave the group first, then import the file again."; the local data is exactly the same as before "Replace" was tapped

#### Scenario: a group that is a read-only copy in the export file

- **WHEN** Dana's phone has a group Tokyo that is not a shared ledger, and exports its data; Tokyo becomes a shared ledger, at key epoch 1; the phone leaves it, exports its data again while Tokyo is a read-only copy, and then imports the first file, so that Tokyo is a group of its own again; the second file is picked; while the confirmation is open, Tokyo's first invite is ready, and Tokyo is a shared ledger with the same device ID and at key epoch 1, as the second file records them; "Replace" is tapped
- **THEN** "Leave Shared Groups First" shows, with the message "This phone is still a member of Tokyo, and this file would remove that group from it. Leave the group first, then import the file again."; the local data is exactly the same as before "Replace" was tapped

#### Scenario: the secure store cannot be read

- **WHEN** Dana's phone has joined Brisbane again with the same device ID, at key epoch 2 and without the group key of key epoch 1, as above, and the secure store cannot be read when "Replace" is tapped
- **THEN** the import finishes

#### Scenario: the secure store cannot be read, and the export file does not have another group

- **WHEN** Dana's phone has joined Brisbane again as above, and while the confirmation is open it has also joined Tokyo, which the export file does not have; the secure store cannot be read when "Replace" is tapped
- **THEN** "Leave Shared Groups First" shows and names Tokyo alone, with the message "This phone is still a member of Tokyo, and this file would remove that group from it. Leave the group first, then import the file again."; the local data is exactly the same as before "Replace" was tapped

#### Scenario: nothing would be gone

- **WHEN** Dana's phone is in Osaka, at key epoch 1, and its own export file is picked; while the confirmation is open, nothing changes; or Osaka's group key is rotated, and the secure store has the group keys of key epochs 1 and 2; or the phone joins Osaka again after leaving it, with the same device ID and at key epoch 2, and the secure store has the group key of neither key epoch; or the phone leaves Osaka; or Tokyo, which the export file does not have, is a read-only copy; "Replace" is tapped
- **THEN** each time the import finishes and no more alerts show; the only group is Osaka, a shared ledger

#### Scenario: the phone also has no space left

- **WHEN** Tokyo, which is not a shared ledger in the export file, becomes one while the confirmation is open, and no data can be written on the phone when "Replace" is tapped
- **THEN** one alert shows, "Leave Shared Groups First", with the message "This phone is still a member of Tokyo, and this file would remove that group from it. Leave the group first, then import the file again.", and not "Unable to Import Data"

#### Scenario: a sync and joining another group are under way

- **WHEN** Osaka is renamed to "Sakai" on Dana's phone, and the sync that starts then, whose download has the member Evan that another phone added, waits for the API's answer; joining Brisbane waits for the API's answer too; Tokyo, which is not a shared ledger in the export file, becomes one while the confirmation is open; "Replace" is tapped, "Leave Shared Groups First" shows, and then the API's answers arrive
- **THEN** Evan is a member of Sakai on this phone, the API has the event that renames it, and its doorbell connection is still the one it had; this phone has joined Brisbane; no other alert shows

### Requirement: BACKUP-29.2 On a phone whose authorization has lapsed after the import, the export file's shared ledgers are read-only copies

WHEN the user taps "Replace" in the confirmation, and after the import this phone's authorization has lapsed, that is, SHARING-29.1 holds for the device ID in the export file's device identity's record, the mobile app SHALL, in the same transaction that writes the export file's contents, record each shared ledger in the export file as a read-only copy, with the reason authorization lapsed (sync's SYNC-301.1, SYNC-302.1); those that are already read-only copies in the export file keep their reasons. So as soon as the import finishes, they can only be viewed (groups' GROUPS-155.7, GROUPS-156.2), without waiting for the next sync: another phone's export file cannot sync on this phone, and changes written in between could never be sent. Their events waiting to upload stay as in the export file, and are not uploaded. IF the secure store cannot be read at this point (SHARING-30.1), THEN the mobile app SHALL import as usual, without recording the shared ledgers as read-only copies; later syncs follow SYNC-301.1. WHILE this phone's authorization has not lapsed after the import—the export file has no device identity's record, or its seed is in this phone's secure store—the export file's shared ledgers SHALL be as the export file has them, and not become read-only copies because of the import: this phone's own export file is like this, and it goes on syncing (SYNC-92.3), becoming a read-only copy only when the API says it is not a member (SYNC-300.1).

#### Scenario: another phone's export file

- **WHEN** in the export file of Taylor's phone, Brisbane is a shared ledger with one event waiting to upload; a phone opening the app for the first time imports it
- **THEN** when the import finishes, Brisbane is a read-only copy, with the reason authorization lapsed; its screen's banner is "This phone can't sync this group anymore. This copy is read-only and won't update.", with "1 change made on this phone was never sent to the group." below it; that event waiting to upload is still there; the app sent no network request

#### Scenario: the entry's content is not a seed

- **WHEN** Taylor's phone, on which Brisbane is a shared ledger, exports its data; then the content of its device ID's entry in the secure store is replaced with the text `not a seed`, the app is reinstalled, and it imports its own export file
- **THEN** when the import finishes, Brisbane is a read-only copy, with the reason authorization lapsed

#### Scenario: the phone's own export file

- **WHEN** Taylor's phone has reinstalled the app, and its seed is still in the secure store; it imports its own export file
- **THEN** Brisbane is not a read-only copy, and its screen has "Add expense"

#### Scenario: already a read-only copy in the export file

- **WHEN** in the export file, Brisbane is a read-only copy with the reason not a member, and Tokyo is a shared ledger; a phone opening the app for the first time imports it
- **THEN** Brisbane's reason is still not a member; Tokyo is a read-only copy, with the reason authorization lapsed

#### Scenario: the secure store cannot be read

- **WHEN** while the secure store reports an error when read, a phone imports the export file of Taylor's phone
- **THEN** the import finishes, and Brisbane is not a read-only copy

### Requirement: BACKUP-14.1 Goes back to how the app is after loading when an import finishes, showing the imported data

WHEN an import finishes, the mobile app SHALL, without relaunching, go back to how the app is after loading (SHELL-6.1): each tab has only its root screen left, and no form covers it; every screen shows the imported data, and the local identity, name, appearance and Insights' chart type the app uses are also the imported ones at once; no alert that it finished shows.

#### Scenario: importing Taylor's data

- **WHEN** on a phone whose name is "Sam" and that has the personal expense Bus, the export file of Taylor's data is imported from Settings
- **THEN** the Expenses tab is selected, and the expense list has Coffee run, Train and Dinner, and no Bus; the Groups tab lists Brisbane; on the Settings root screen the name field is "Taylor", Archived Groups is "1", and Trash is "1"; after the confirmation no other alert shows

#### Scenario: local identity

- **WHEN** on a phone whose name is "Sam", the export file of Taylor's data is imported from Settings, and the import finishes
- **THEN** the places in the app that read the local identity get the export file's three IDs and the name "Taylor" at once, and the chart type is Bar

#### Scenario: appearance

- **WHEN** the phone is in light mode and the appearance option is System, and Taylor's data, whose appearance option is Dark, is imported
- **THEN** the app turns dark at once, and the appearance option the app uses is Dark

#### Scenario: another screen pushed before the import

- **WHEN** before the import, the screen of the group Osaka is opened on the Groups tab, and then Taylor's data is imported in Settings
- **THEN** the Groups tab has only its root screen left, listing Brisbane

### Requirement: BACKUP-15.1 A file that cannot be used is not written to the local data

IF the file the user picked cannot be used, THEN the mobile app SHALL write no data, leave the local data and the screen unchanged, and show an alert with the title "Unable to Import Data" and the message "This file is damaged or was not exported by this app. Your data was not changed.". A file cannot be used when any one of these holds for it: it is not a SQLite database file; it is incomplete or damaged; it has no migration records, or its migration records do not match the beginning of the app's list of migrations; it has something in it that BACKUP-24.1 does not allow; it has no export time, or the export time is not a valid moment; its contents break the rules of BACKUP-16.8, or its repayments break the rules of BACKUP-31.1. An export file that is not damaged and whose version is newer than the app is not counted here, and is handled as BACKUP-17.1 says. The same holds on a development build, which does not delete the local data just because the migrations do not match (SHELL-5.1).

#### Scenario: not a database

- **WHEN** an empty file, a plain text file or a photo is picked
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", the local data is the same as before the file was picked, and there is no confirmation

#### Scenario: only the first half

- **WHEN** an export file with only its first half left is picked
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: damaged in the middle

- **WHEN** an export file with a run of bytes in the middle overwritten is picked
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: another database

- **WHEN** a SQLite database file another program made is picked, or a database file whose migration records differ from the app's
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: no export time

- **WHEN** a local database file copied straight off the phone is picked, whose migration records are the same as the app's but which has no export time; or an export file whose export time was deleted
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: an export time that is not a moment

- **WHEN** an export file is picked whose recorded export time was changed to a value that is not a moment, for example the text "not a time"
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: development build

- **WHEN** on a development build, a database file whose migration records do not match is picked
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

### Requirement: BACKUP-24.1 The export file may have only the expected tables and indexes

IF the database file the user picked has anything besides the tables and indexes the app's migrations create and the one table in which the export file records the export time, or the definition of one of its tables or indexes differs from what the migrations create, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. Anything besides means any view, any trigger, extra tables and extra indexes; a definition includes the columns, types, default values and constraints. An export file whose version is older than the app may have no views or triggers even before the upgrade, and its tables and indexes are compared, after the upgrade, with what the migrations create (BACKUP-18.1); an export file whose version is newer than the app is not checked by this requirement (BACKUP-17.1).

#### Scenario: an extra trigger

- **WHEN** an export file is picked whose data and migration records are fine, but which has an extra trigger that deletes all categories when expenses is written to
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", there is no confirmation, and the local data does not change

#### Scenario: a view

- **WHEN** an export file with an extra view is picked; or an export file in which a table was replaced by a view of the same name
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: an extra table or index

- **WHEN** an export file with an extra table `notes` is picked; or an export file with an extra index on expenses
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a table's definition differs

- **WHEN** an export file is picked whose expenses lacks the `note` column, or has an extra column; or whose groups no longer has the constraint that `archived` can only be 0 or 1
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: an export file older than the app

- **WHEN** an export file whose version is older than the app and that has an extra trigger is picked
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

### Requirement: BACKUP-110.2 An export file in which an expense's discount breaks the rules is not written to the local data

IF an expense in the export file, in the trash or not, has a discount saved with its split (ledger's LEDGER-287.5) that is not an integer from 1 to 999,999,999,999 or is more than its items' amounts together, or an expense whose saved split is another one has a discount saved with it, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. An expense with no discount has none saved, not a 0.

#### Scenario: a discount moves to another phone

- **WHEN** on the exporting phone, Brisbane has Lunch 100.01 USD, split between Taylor, Casey and Blake and saved as By item, "Wine" 25 for Taylor and Casey, "Steak" 70 for everyone, and a discount of 20, with the Left over Shared equally; and the export file is imported on a new phone
- **THEN** the local data is the same as at the export; Lunch's Edit Expense has "Discount" "20.00" and "Left over $25.01, Shared equally", and its details screen has "Discount" and "-$20.00"

#### Scenario: values that break the rules

- **WHEN** in the export file, the discount of this Lunch was changed to 0, to -1, to 19.5, or to 9501, one more than its items; or to 1000000000000, with the amount, what Casey paid and the amount of each item changed to 999999999999, and each share to 333333333333; or this Lunch is in the trash, and the discount was changed to 0
- **THEN** each time "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: the largest discount

- **WHEN** in the export file, the amount of this Lunch, what Casey paid, the amount of each item and the discount were changed to 999999999999, and each share to 333333333333
- **THEN** the file is imported, and on Lunch's details screen the discount is "-$9,999,999,999.99"

#### Scenario: more than the amount, but not than the items

- **WHEN** on the exporting phone, Lunch is 35 USD, saved as By item, "Wine" 25 and "Steak" 70, both for everyone, and a discount of 60; and the export file is imported on a new phone
- **THEN** the local data is the same as at the export

#### Scenario: an expense saved with no discount

- **WHEN** on the exporting phone, Lunch is added By item, with "Wine" 30.01 for Taylor and Casey and "0" filled in "Discount"; or with "5" filled in it, the split then set to By amount before Add is tapped; and the export file is imported on a new phone
- **THEN** both times the local data is the same as at the export

#### Scenario: another split

- **WHEN** in the export file, the saved split of this Lunch was changed to By amount and its items were removed, and its discount is still saved
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

### Requirement: BACKUP-113.1 An export file in which a personal expense's items break the rules is not written to the local data

IF the items or the discount that the export file has saved for a personal expense (ledger's LEDGER-635.2), in the trash or not, break the rules, or an expense that is not a personal one has any saved in this way, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. The rules are: at most 100 items are saved (ledger's LEDGER-303.1); each item's amount is an integer from 0 to 999,999,999,999; when an item has a name saved, the name is not empty once trimmed, the spaces being those of BACKUP-44.4, and carries no control characters (U+0000 to U+001F, U+007F to U+009F); a discount is an integer from 1 to 999,999,999,999, and is saved only with at least one item. Items that do not come to the expense's amount, and a discount that is more than the items, do not break them, because the app saves such an expense (ledger's LEDGER-632.1).

In these scenarios Taylor's phone has the personal expense Coffee run, 875 USD, with the items "Latte" 9.75 and "Scone" 0 and the discount 1.00.

#### Scenario: the items move to another phone

- **WHEN** Taylor's phone exports, and the export file is imported on a new phone
- **THEN** the local data is the same as at the export; Coffee run's details screen has, after "Items", "Latte", "$9.75", "Scone", "$0.00", "Discount" and "-$1.00", and its Edit Expense has "Latte", "9.75", "Scone" with an empty amount, and "Discount" "1.00"

#### Scenario: whatever the app saves

- **WHEN** on Taylor's phone, on Coffee run's Edit Expense, "Item 1 amount" is changed to "9999999999.99" and "Discount" to "9999999999.99"; or "Item 1 amount" is cleared, so that the discount is more than the items; or "Item 1 name" is cleared; or items named "Bun" are added until there are 100; or Coffee run is moved to the trash; and the export file is imported on a new phone
- **THEN** each time the local data is the same as at the export

#### Scenario: 100 items on one expense, and more on another

- **WHEN** in the export file, Coffee run has 100 items, and Train, another personal expense, has one
- **THEN** this does not break the rules, and after the import both have their items

#### Scenario: values that break the rules

- **WHEN** in the export file, Latte's amount was changed to -1, to 9.5, to text or to 1000000000000; or its name to nothing, to three spaces, a tab or a full-width space, or to "Lat" and "te" with a line feed, a U+0000 or a U+0085 between them; or the discount to 0, to -1, to 1.5 or to 1000000000000; or both items were removed, and the discount is still saved; or there are 101 items; or Coffee run is in the trash, and Latte's amount was changed to -1
- **THEN** each time "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: an expense of a group

- **WHEN** in the export file, Latte, or only the discount, was changed to be saved for Dinner, an expense of Brisbane, in the same way as for a personal expense
- **THEN** each time "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

### Requirement: BACKUP-16.8 An export file whose contents break the rules is not written to the local data

IF the export file's contents break the rules, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. For the repayments' rules, see BACKUP-31.1; expenses whose saved split is By amount also have the rules of BACKUP-35.2, those that are By item those of BACKUP-44.4, the discount saved with a split those of BACKUP-110.2, the items and the discount of personal expenses those of BACKUP-113.1, the own IDs of expenses and repayments those of BACKUP-46.2, each category's ID those of BACKUP-49.2, each group's and each member's ID those of BACKUP-50.1, the local identity's user ID those of BACKUP-51.1, the people in group expenses' saved splits and the other IDs that shared ledgers' events take from the local data those of BACKUP-52.3, the IDs and stamps of the records shared ledgers store those of BACKUP-48.5, the type of the value each column stores those of BACKUP-53.2, control characters in names, titles and notes those of BACKUP-54.2, the group and member IDs and the text in the records shared ledgers store those of BACKUP-55.1, each category's chosen icon those of BACKUP-56.2, the account of each member in the records shared ledgers store those of BACKUP-134.2, the records of members and the roster records that they store those of BACKUP-135.1, each store's short address those of BACKUP-105.1, the texts shared ledgers store as JSON those of BACKUP-58.1, the record ID and stamp of the events this phone wrote those of BACKUP-59.1, the stamp of each own money change those of BACKUP-61.1, the size of the events this phone uploads those of BACKUP-62.2, whether each text is UTF-8 those of BACKUP-63.1, whether a text holds NUL those of BACKUP-64.1, the event ID of the events this phone uploads those of BACKUP-65.1, colors, other IDs, invites and requests, store stamps, the latest stamp's device, reasons for events not applied and list filters those of BACKUP-66.1 through BACKUP-78.1, category names those of BACKUP-81.1, stamps ahead of this phone's corrected time those of BACKUP-82.1, the shared ledgers waiting for a move to finish those of BACKUP-83.2, the personal space ID those of BACKUP-84.1, the versions the events this phone uploads are based on those of BACKUP-85.2, and whether the domain package can apply those events those of BACKUP-87.1; the rules for the other contents are only these: the database's own constraints all hold, that is, each table's CHECK, NOT NULL, UNIQUE, primary key and foreign key; there is a local identity; the space each category and each expense belongs to is the local identity's personal space or a group in the export file; for expenses of the personal space, the payments and shares are all recorded under the personal participant; for expenses of a group that is not a shared ledger, the payments and shares are all recorded under that group's members, former members included; each expense's payments add up to its amount, and so do its shares; for an expense whose saved split is By percentage (LEDGER-287.5), each person sharing has one percentage, no percentage is recorded under anyone else, each percentage is an integer from 0 to 100, and they add up to 100; each expense's currency is a supported currency (LEDGER-1.1); each expense's date is a valid expense date (LEDGER-9.1); when an expense has a store (LEDGER-252.3), its store name is not empty, its address, when it has one, is not empty, the latitude and longitude, the two of them, are either both there or both absent, the latitude is a number from −90 to 90 and the longitude a number from −180 to 180, and with no store name there is no address or location either. For expenses of the shared ledgers in an export file, whoever the payments and shares are recorded under does not break the rules; the other rules hold as before, and what they are recorded under must still be IDs (BACKUP-52.3): after events are applied, they can be recorded under IDs that are not members of that group on this phone (ADR-0021), and a file such a phone exports must import back too (ADR-0025).

#### Scenario: shares not adding up to the amount

- **WHEN** in the export file, Dinner's amount is 10001, and its shares were changed to 3334, 3333 and 3333
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: payments not adding up to the amount

- **WHEN** in the export file, Dinner's amount is 10001, and Casey's payment was changed to 10002
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: no shares

- **WHEN** in the export file, Coffee run's shares were all deleted
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: an unsupported currency

- **WHEN** in the export file, Coffee run's currency was changed to `XYZ`
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: an invalid date

- **WHEN** in the export file, Coffee run's date was changed to `2025-02-30`
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a store that breaks the rules

- **WHEN** in the export file, Coffee run's store name was changed to empty; or its store has only an address and no store name; or the store name is "Starbucks" and the address is empty; or it has only the latitude 25.033964 and no longitude; or the latitude is 91 and the longitude 121.564468; or the latitude is 25.033964 and the longitude −181; or the latitude is "north"
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a store within the rules

- **WHEN** in the export file, Coffee run's store has only the store name "Night market stall"; or the store name "Starbucks", the address "No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110", the latitude 25.033964 and the longitude 121.564468
- **THEN** this does not break the rules, and what shows is "Replace All Data?"

#### Scenario: breaking the database's constraints

- **WHEN** in the export file, Coffee run's amount was changed to 0; or its category was changed to a category that does not exist; or a member belongs to a group that does not exist
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: no local identity

- **WHEN** the local identity in the export file was deleted
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a space that does not exist

- **WHEN** in the export file, the space Coffee run belongs to was changed to an ID that is neither the personal space nor any group; or the space the personal space's category Shopping belongs to was changed to such an ID
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a person paying or sharing who is not in that space

- **WHEN** the export file is Taylor's data, with no shared ledgers in it, and Dinner's payment is recorded under an ID that is not a Brisbane member; or the share of the personal expense Coffee run is recorded under Casey's member ID
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a former member

- **WHEN** the export file is Taylor's data, and Dinner's shares include Blake, who has been removed
- **THEN** this does not break the rules, and what shows is "Replace All Data?"

#### Scenario: a shared ledger's expense recorded under a member this phone does not have

- **WHEN** Taylor's phone applies two events of `phone-b`: the event adding the member Dana, whose stamp is an hour later than its received time, so it is not applied (SYNC-9.1); and Lunch's first event, paid by Dana, with Taylor and Dana each having a share of 1500, which is applied as usual (SYNC-31.2). This phone exports, and this export file is picked on the phone itself, or on a phone opening the app for the first time
- **THEN** on the two phones, "Replace All Data?" shows, with the message saying "has 2 groups and 1 expense"; after "Replace" is tapped, the local data is the same as at the export, Lunch's payment and Dana's share are still recorded under Dana's ID, and Brisbane's members do not include this ID

#### Scenario: an export file changed by hand

- **WHEN** in the export file, Brisbane is a shared ledger, and its Lunch's payment was changed to be recorded under an ID that is not a Brisbane member
- **THEN** this does not break the rules, and what shows is "Replace All Data?"

#### Scenario: a shared ledger's expense must still follow the other rules

- **WHEN** in the export file where Dana paid, Lunch's shares were changed to 1500 and 1400; or Lunch's currency was changed to `XYZ`
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a group that is not a shared ledger, and personal expenses, in the same export file

- **WHEN** in the export file, Brisbane is a shared ledger and Tokyo is not; the payment of Tokyo's expense Sushi is recorded under an ID that is not a Tokyo member; or the share of the personal expense Coffee run is recorded under that ID
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: expenses split by percentage, with a former member, and with 0

- **WHEN** in the export file, Brisbane has Lunch, saved as By percentage, Taylor 70 and Blake 30, recorded before Blake was removed, and Tea, saved as By percentage, Taylor 100 and Casey 0
- **THEN** this does not break the rules, and what shows is "Replace All Data?"; after "Replace" is tapped, the local data is the same as at the export, and Tea's Edit Expense has "Split, By percentage", with the fields "100" and "0"

#### Scenario: percentages not adding up to 100

- **WHEN** in the export file, Brisbane has Lunch 100.01 USD, paid by Casey and saved as By percentage, Taylor 70 and Casey 30; the percentages it stores were changed to 70 and 20; or Casey's percentage was changed to be recorded under the ID of Blake, who is not a person sharing it
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a list's filters written as JSON5

- **WHEN** the export file is the data of Taylor's phone of BACKUP-58.1's scenario "each text", and in it, Brisbane's list has a current filter written with no quotation marks around its keys; or saved filters written `[1,]`: neither is JSON, and the SQLite the app ships reads both as JSON5
- **THEN** in each case, the table's CHECK does not hold, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a list's filter written as JSON

- **WHEN** in that file, Brisbane's list has as its current filter the JSON the app writes for no filter, and no saved filters
- **THEN** this does not break the rules, and what shows is "Replace All Data?"

### Requirement: BACKUP-35.2 An export file whose By amount split breaks the rules is not written to the local data

IF an expense in the export file has By amount as its saved split (ledger's LEDGER-287.5), and what is saved with it breaks the rules, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. The rules are: the expense does not also have another split saved (Equally or By percentage); each saved share amount is recorded under one person sharing this expense, at most one each, and is an integer from 1 to 999,999,999,999 (ledger's LEDGER-4.1), and they add up to no more than the expense's amount; the saved Left over split is Shared equally, By percentage or In proportion; when it is Shared equally, the saved people sharing the Left over are all people sharing this expense, and not every person sharing it is among them, because when everyone shares it no people are saved; when it is By percentage, each person sharing has one Left over percentage, an empty one counting as none; no percentage is saved under someone not sharing, not even an empty one; each is an integer from 0 to 100, and they add up to 100. What the saved Left over split does not use does not break this requirement, that is, percentages saved along with the people sharing the Left over when it is Shared equally, and the saved people sharing the Left over and percentages when it is In proportion; what they are recorded under must still be IDs (BACKUP-52.3). Such a file can be imported; the mobile app ignores them, and removes them the next time it saves this expense's split (ledger's LEDGER-287.5). These rules do not compare the shares with the split: an expense whose shares were not calculated from its saved split can be imported too (ADR-0058). A person sharing who is a former member does not break the rules; for an expense of a shared ledger in the export file, the shares can be recorded under IDs that are not members of that group (BACKUP-16.8), and the people in the split also need only be people sharing this expense. Its counterpart for By item: BACKUP-44.4.

#### Scenario: with a former member

- **WHEN** in the export file, Brisbane has Lunch, saved as By amount, Taylor 20, with the Left over shared equally by Casey and Blake, recorded before Blake was removed
- **THEN** this does not break the rules, and what shows is "Replace All Data?"; after "Replace" is tapped, the local data is the same as at the export

#### Scenario: a share amount recorded under someone not sharing

- **WHEN** in the export file, for Lunch 100.01 USD, paid by Taylor, split between Taylor and Casey and saved as By amount, Taylor 20, Taylor's share was removed and Casey's share changed to 10001
- **THEN** when the file still has the 20 recorded under Taylor, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change; when that 20 is gone from the file along with Taylor's share, the file does not break the rules, and after the import Lunch's details screen has only "Left over $100.01" and "Shared equally" under "By amount"

#### Scenario: share amounts adding up to more than the expense's amount

- **WHEN** in the export file, for Lunch 100.01 USD, saved as By amount, Taylor 70.01 and Casey 30, the amount was changed to 5000, the payment to 5000, and the shares to 2500 and 2500
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a person sharing with no Left over percentage

- **WHEN** in the export file, Lunch, split between Taylor and Casey and saved as By amount, Taylor 20, with the Left over By percentage, 60 and 40, has an extra share of 0 recorded under Blake
- **THEN** when Blake has no Left over percentage in the file, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change; when the extra share comes with its own percentage of 0, the file does not break the rules, and after the import Lunch's details screen has, under "Left over $80.01" and "By percentage", Taylor (You) "60%", Casey "40%" and Blake "0%"

#### Scenario: Left over percentages not adding up to 100

- **WHEN** in the export file, for Lunch, split between Taylor and Casey and saved as By amount, Taylor 20, with the Left over By percentage, 60 and 40, Casey's Left over percentage was changed to 50
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a person sharing whose Left over percentage was removed or is empty

- **WHEN** in the export file, for Lunch, split between Taylor, Casey and Blake and saved as By amount, Taylor 20, with the Left over By percentage, 60, 40 and empty, the 0 saved for Blake was removed, and the rest still add up to 100; or the 0 saved for Blake was changed to empty
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: the same expense also has another split saved

- **WHEN** in the export file, Lunch, split between Taylor, Casey and Blake and saved as By amount, Taylor 20, had the saved split Equally added
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a Left over percentage recorded under someone not sharing

- **WHEN** in the export file, for Lunch 100.01 USD, split between Taylor, Casey and Blake and saved as By amount, Taylor 20, with the Left over By percentage, 60, 40 and empty, Blake's share of 0 was removed
- **THEN** when the file still has a percentage recorded under Blake, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change; when it is gone from the file along with Blake's share, the file does not break the rules, and after the import Lunch's details screen has only Taylor (You) "60%" and Casey "40%" under "Left over $80.01" and "By percentage"

#### Scenario: someone sharing the Left over who does not share the expense

- **WHEN** in the export file, for Lunch 100.01 USD, split between Taylor, Casey and Blake and saved as By amount with no share amounts and the Left over shared by Casey alone, Casey's share was removed and Taylor's share changed to 10001
- **THEN** when the file still saves Casey as sharing the Left over, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change; when this entry is gone from the file along with Casey's share, the file does not break the rules, and after the import Lunch's details screen has only "Left over $100.01" and "Shared equally" under "By amount", with no "Between"

#### Scenario: shares not calculated from the split

- **WHEN** in the export file, for Lunch 100.01 USD, split between Taylor and Casey and saved as By amount, Taylor 20, with the shares 6001 and 4000, the shares were changed to 7001 and 3000
- **THEN** this does not break the rules; after "Replace" is tapped the shares are 7001 and 3000, Lunch's Edit Expense still has "Split, By amount", "Taylor (You) amount" is "20.00", and there is "Left over $80.01, Shared equally"

#### Scenario: the saved people sharing the Left over are every person sharing

- **WHEN** in the export file, for Lunch, split between Taylor, Casey and Blake and saved as By amount with no share amounts and the Left over shared equally by Casey and Blake, Taylor's share of 0 was removed
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

### Requirement: BACKUP-44.4 An export file whose By item split breaks the rules is not written to the local data

IF an expense in the export file has By item as its saved split (ledger's LEDGER-287.5), and what is saved with it breaks the rules, or an expense whose saved split is another one has items saved with it, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. The rules are: the expense does not also have another split saved (Equally, By percentage or By amount); at most 100 items are saved (ledger's LEDGER-303.1); each item's amount is an integer from 0 to 999,999,999,999 (ledger's LEDGER-4.1), and they add up, less the discount when one is saved (BACKUP-110.2), to no more than the expense's amount; when an item has a name saved, the name is not empty once trimmed, the spaces being the same ones the name field removes (ledger's LEDGER-300.3): tab, newlines (LF, CR, U+2028 and U+2029), vertical tab, form feed, U+FEFF and Unicode's space separators (Zs, such as the space, the no-break space U+00A0 and the full-width space U+3000); the people an item is saved as for are all people sharing this expense, each at most once in an item, and not every person sharing is among them, because no people are saved for an item for everyone; the Left over settings follow BACKUP-35.2's rules for By amount's Left over settings, what they do not use does not break this requirement either, as in BACKUP-35.2, and what that is recorded under must still be IDs (BACKUP-52.3): the mobile app ignores them, and removes them the next time it saves this expense's split (ledger's LEDGER-287.5). What BACKUP-35.2 says of shares that were not calculated from the saved split, of former members and of the IDs in a shared ledger's expense holds here too; the people in the items and the Left over settings also need only be people sharing this expense.

#### Scenario: with a former member

- **WHEN** in the export file, Brisbane has Lunch, split between Taylor, Casey and Blake and saved as By item, "Wine" 30.01 for Taylor and Blake, recorded before Blake was removed
- **THEN** this does not break the rules, and what shows is "Replace All Data?"; after "Replace" is tapped, the local data is the same as at the export

#### Scenario: item amounts adding up to more than the expense's amount

- **WHEN** in the export file, for Lunch 100.01 USD, split between Taylor and Casey and saved as By item, "Wine" 70.01 and "Steak" 30, the amount was changed to 5000, the payment to 5000, and the shares to 2500 and 2500
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: item amounts with a discount

- **WHEN** in the export file, Lunch 100.01 USD, split between Taylor and Casey, is saved as By item, "Wine" 70.01 and "Steak" 50, with a discount of 20; or this discount was changed to 1999
- **THEN** the first does not break the rules, and what shows is "Replace All Data?"; for the second, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: an item for someone not sharing

- **WHEN** in the export file, for Lunch 100.01 USD, paid by Taylor, split between Taylor, Casey and Blake and saved as By item, "Wine" 30.01 for Casey only, Casey's share was removed and Taylor's share changed to 7668
- **THEN** when "Wine" is still saved as for Casey in the file, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change; when this entry is gone from the file along with Casey's share, "Wine" has no one saved for it, which means it is for everyone, the file does not break the rules, and after the import Lunch's details screen has, under "By item", "Wine", "Everyone", "$30.01", "Left over $70.00" and "Shared equally"

#### Scenario: the Left over shared by someone not sharing

- **WHEN** in the export file, for Lunch 100.01 USD, split between Taylor, Casey and Blake and saved as By item with no items and the Left over shared by Casey alone, Casey's share was removed and Taylor's share changed to 10001
- **THEN** when the file still saves Casey among the people sharing the Left over, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change; when this entry is gone from the file along with Casey's share, the file does not break the rules, and after the import Lunch's details screen has "Left over $100.01" and "Shared equally" under "By item"

#### Scenario: a person sharing with no Left over percentage

- **WHEN** in the export file, Lunch 100.01 USD, split between Taylor and Casey and saved as By item, "Wine" 20 for Taylor only, with the Left over By percentage, Taylor 60 and Casey 40, has an extra share of 0 for Blake
- **THEN** when Blake has no Left over percentage in the file, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change; when Blake's percentage is saved as 0 along with the share, the file does not break the rules, and after the import Lunch's details screen has, under "By item", "Wine", "Taylor (You)", "$20.00", "Left over $80.01", "By percentage", "Taylor (You)", "60%", "Casey", "40%", "Blake" and "0%"

#### Scenario: the people an item is saved as for are every person sharing

- **WHEN** in the export file, for Lunch 100.01 USD, split between Taylor, Casey and Blake and saved as By item, with one item of 100.01 for Casey and Blake, Taylor's share of 0 was removed
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: 100 items

- **WHEN** in the export file, Lunch 100.01 USD, split between Taylor, Casey and Blake and saved as By item, "Wine" 30.01 for Taylor and Casey, has 99 extra items named "Bread", with the amount 0, for everyone
- **THEN** this does not break the rules; after "Replace" is tapped, Lunch has 100 items saved

#### Scenario: a name of only spaces

- **WHEN** in the export file, for Lunch 100.01 USD, split between Taylor, Casey and Blake and saved as By item, "Wine" 30.01 for Taylor and Casey, "Wine" was changed to three spaces, a tab or a full-width space
- **THEN** in all three cases, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a By amount expense with items saved

- **WHEN** in the export file, for Lunch 100.01 USD, split between Taylor, Casey and Blake and saved as By item, "Wine" 30.01 for Taylor and Casey, the saved split was changed to By amount
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: shares not calculated from the split

- **WHEN** in the export file, for Lunch 100.01 USD, split between Taylor and Casey and saved as By item, "Wine" 20 for Taylor only, with the shares 6001 and 4000, the shares were changed to 7001 and 3000
- **THEN** this does not break the rules; after "Replace" is tapped the shares are 7001 and 3000, Lunch's Edit Expense still has "Split, By item", the item is "Wine", "20.00" and "For, Taylor (You)", and there is "Left over $80.01, Shared equally"

### Requirement: BACKUP-48.5 An export file in which a record a shared ledger stores has an ID or stamp outside the rules is not written to the local data

IF, among the records a shared ledger in the export file stores (sync, ADR-0025), the ID of one, or an ID in the values of its units, does not follow sync's SYNC-451.1, the ID of an invite record is not an invite code (SYNC-80.2), or a stamp a record stores does not follow SYNC-4.5's rules for stamps, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. The rules for stamps are: the milliseconds and the counter are integers SYNC-4.5 allows, and the device ID follows SYNC-451.1; the stamps a record stores are the stamp of each of its units, the stamp of its tombstone, and the stamp of its creation, the last of which is recorded beside the record. The creation stamp is recorded as text that holds the stamp's JSON, and the whole of that text has to be a stamp: text that is not JSON as BACKUP-58.1 defines it is a stamp outside the rules, though in the JSON of a stamp followed by NUL a phone, reading a text only up to a NUL, reads a stamp. When this phone changes a unit of a record, the event carries the stamp stored for that unit as the version it is based on (SYNC-4.5); the snapshots it makes carry every such stamp (SYNC-98.10): a stamp outside the rules keeps that event from being written, and no phone can import the snapshot either. The received result stored beside a record (sync's SYNC-351.1, kept when this phone has changed that record and has not yet received its own event) is looked at the same way, for its ID, the IDs in the values of its units and the stamps it stores (its creation stamp is recorded in the result): when this phone's event is not applied, the record goes back to it. A record is looked at the same way when it has no matching expense, category or member, and so are those a read-only copy stores. The ID columns of a record and of a received result, and the IDs their contents write, are each looked at by SYNC-451.1, and for an invite record the two are both looked at by SYNC-80.2; an ID stored as bytes does not follow the rules, even when every byte is a visible ASCII character: an ID of SYNC-451.1 is stored as the same ID in every phone's local data, but this phone looks records up by text, and cannot find the one stored as bytes. Which parts of the units' values are IDs is decided by the record kind stored beside the ID column and also by the record kind the content writes, the two both being looked at. Content that is not JSON is BACKUP-58.1's, and a key the content writes twice is read as BACKUP-60.1 says. When the content is JSON and is not what that kind of record should be—a value that is not an object, missing an ID, a unit or a stamp, a unit's value of the wrong shape—this requirement looks only at the IDs and stamps that can be found: when those found all follow the rules, it does not break this requirement; a unit whose IDs or stamps cannot be read does not affect those in other units. No phone applies events or snapshots carrying such IDs or stamps (SYNC-4.5, SYNC-451.1, SYNC-98.10), so an export file carrying such records has been altered, or a version from before SYNC-451.1 stored such records: that phone's own export file is not written to the local data either, by this requirement. If it were written to the local data, this phone would store IDs that no other phone has and some phones cannot store correctly: when it changed that record, a change carrying such an ID could not be saved (SYNC-21.1; an event carries only the changed units, and every change carries the record's own ID), and it could not make a snapshot of this shared ledger, so no newly joined phone could get a snapshot from it (SYNC-98.10).

#### Scenario: a record's ID

- **WHEN** in the export file, Brisbane is a shared ledger with Lunch, added by another phone; the file also has an extra record the same as Lunch's, except that its ID is Lunch's ID followed by NUL and then `x`; or its ID is Lunch's ID followed by a space and then `x`
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: an ID in a unit's value

- **WHEN** in the export file, Brisbane is a shared ledger with Lunch, added by another phone; the file also has an extra record the same as Lunch's, except that its ID is `b0000000-0000-4000-8000-0000000000aa`, and in its payments and shares Casey's member ID is followed by NUL and then `x`
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: an ID in a received result

- **WHEN** in the export file, Brisbane is a shared ledger with Lunch, added by another phone; Lunch's record follows the rules, and a received result is stored beside it; in that result, Casey's member ID in the payments and shares is followed by NUL and then `x`
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: only the ID column outside the rules

- **WHEN** in the export file, Brisbane is a shared ledger with Lunch, added by another phone; the file also has an extra record whose content is the same as Lunch's record, except that its ID is written as `b0000000-0000-4000-8000-0000000000aa`; its ID column is this ID followed by NUL and then `x`, or followed by a space, or followed by DEL (U+007F)
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: an ID stored as bytes

- **WHEN** in the export file, Brisbane is a shared ledger with Lunch, added by another phone; the file also has an extra record the same as Lunch's, except that its ID column stores the bytes of the text `b0000000-0000-4000-8000-0000000000aa`, and the ID the content writes is the same text
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: two record kinds

- **WHEN** in the export file, Brisbane is a shared ledger with Lunch, added by another phone; the file also has an extra record whose ID is `b0000000-0000-4000-8000-0000000000aa`, the kind stored beside the ID column is category, and the content is an expense in whose payments and shares Casey's member ID is followed by NUL and then `x`; or the other way round, the kind stored beside the ID column is expense, the kind the content writes is category, and the rest is the same as that expense
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a read-only copy

- **WHEN** in the export file, Brisbane is a read-only copy with Lunch, added by another phone; the file has an extra record with the ID `b0000000-0000-4000-8000-0000000000aa`, in whose payments and shares Casey's member ID is followed by NUL and then `x`
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: the record ID a received result writes

- **WHEN** in the export file, Brisbane is a shared ledger with Lunch, added by another phone; the ID column of the received result stored beside Lunch is Lunch's ID, and its content is the same as Lunch's record, except that the record ID it writes is Lunch's ID followed by NUL and then `x`
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a unit's stamp

- **WHEN** in the export file, Brisbane is a shared ledger with Lunch, added by another phone; in Lunch's record, the device ID of the title's stamp was changed to `phone a`; or the milliseconds were changed to the text `soon`; or the counter was changed to 1.5
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: creation and deletion stamps

- **WHEN** in the export file, Brisbane is a shared ledger with Lunch, added by another phone; the device ID of the creation stamp recorded beside Lunch's record was changed to `phone a`; or the file has an extra permanently deleted expense record with the ID `b0000000-0000-4000-8000-0000000000aa`, whose tombstone's stamp has the device ID `phone a`
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a creation stamp that cannot be read

- **WHEN** in the export file, Brisbane is a shared ledger with Lunch, added by another phone; the creation stamp recorded beside Lunch's record was changed to the text `soon`; or only its first 10 characters were kept; or the quotation marks around its key `ms` were removed, which JSON5 allows and JSON does not
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change: the creation stamp is recorded beside the record, not in the record's content, and one that cannot be read is a stamp outside the rules

#### Scenario: a creation stamp followed by NUL

- **WHEN** the export file is the data of Taylor's phone of BACKUP-58.1's scenario "each text"; the creation stamp recorded beside Dinner's record, which the app wrote as the JSON of a stamp of `phone-a`, is followed by NUL; or by NUL and then `x`; and the file is picked on an iPhone or on an Android phone, each of which reads that text up to the NUL
- **THEN** in each case, on either phone, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a stamp in a received result

- **WHEN** in the export file, Brisbane is a shared ledger with Lunch, added by another phone; the received result stored beside Lunch is the same as Lunch's record, except that the device ID of the title's stamp is `phone a`; or except that the device ID of its creation stamp is `phone a`
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: an invite record's ID

- **WHEN** in the export file, Brisbane is a shared ledger with Lunch, added by another phone; the file has an extra invite record whose link value follows SYNC-80.2, and its ID column and the ID its content writes are both `!~`
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a stamp and an invite within the rules

- **WHEN** in the export file, Brisbane is a shared ledger with Lunch, added by another phone; the device ID of the title's stamp in Lunch's record was changed to `!~`; or the file has an extra permanently deleted expense record with the ID `b0000000-0000-4000-8000-0000000000aa`, whose tombstone follows the rules; or the file has an extra invite record whose link value follows SYNC-80.2, with the ID `3q2-7wEjRWeJq83vEjRWeA`
- **THEN** none of these breaks the rules, and what shows is "Replace All Data?"

#### Scenario: a record of the wrong shape

- **WHEN** in the export file, Brisbane is a shared ledger with Lunch, added by another phone; the file also has an extra record whose ID is `b0000000-0000-4000-8000-0000000000aa`, and the rest is the same as Lunch's record, except that the value of the category unit is the text `bad`; or its content has no ID; or its content is the JSON `null`; or it has an extra unit whose value is null
- **THEN** none of these breaks this requirement, and what shows is "Replace All Data?"

#### Scenario: a unit whose IDs cannot be read

- **WHEN** in the export file, Brisbane is a shared ledger with Lunch, added by another phone; the file also has an extra record whose ID is `b0000000-0000-4000-8000-0000000000aa`, and the rest is the same as Lunch's record, except that it also has a unit whose value is null, and in its payments and shares Casey's member ID is followed by NUL and then `x`
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: IDs within the rules

- **WHEN** in the export file, Brisbane is a shared ledger with Lunch, added by another phone; the file also has an extra record whose ID is `b0000000-0000-4000-8000-0000000000aa`, and the rest is the same as Lunch's record; or the received result stored beside Lunch is the same as Lunch's record; or Brisbane is a read-only copy with that same extra record
- **THEN** this does not break the rules, and what shows is "Replace All Data?"

### Requirement: BACKUP-58.1 An export file in which a text a shared ledger stores as JSON is not JSON is not written to the local data

IF, in the export file, any one of the texts below is not JSON as RFC 8259 defines it, which is what JavaScript's `JSON.parse` reads, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. The texts are those the export file's shared ledgers and read-only copies store as JSON (sync, ADR-0025): the content of each record, those with no matching expense, category or member too; each received result stored beside a record (sync's SYNC-351.1); the money unit of each own money change this phone records for an expense or a repayment (sync's SYNC-129.1, SYNC-424.2), which is the unit that change carries and not its stamp, which follows BACKUP-61.1; the content of each event waiting to upload (SYNC-21.1), those the API has confirmed and the phone still keeps too (SYNC-161.1); and the content in the record each event not applied leaves (SYNC-31.2), whichever device uploaded it, and whether or not it is recorded as a change not applied (SYNC-350.2). Text that is not JSON is: empty text; text that nothing reads as JSON, such as `not json`; and JSON5, at the top of the text or anywhere inside a value: a key with no quotation marks or in single quotation marks, text in single quotation marks, a comma after the last entry of an object or a list, a comment, a number written in hexadecimal, with a leading `+`, with nothing after its decimal point, or as `NaN` or `Infinity`, and, before, after or between the values, any character other than a space, a tab, a line feed and a carriage return, such as a no-break space (U+00A0), a byte order mark (U+FEFF) or NUL (U+0000): JSON followed by NUL and more text is not JSON, though iOS reads a text only up to a NUL (ADR-0061). Text that is JSON does not break this requirement, whatever it writes: spaces, tabs, line feeds and carriage returns between the values, a key written twice (BACKUP-60.1), and a value of any kind, such as `null`, which is the content in the record of an event that was not judged (SYNC-304.1); what the JSON has to hold is for BACKUP-48.5, BACKUP-52.3, BACKUP-55.1, BACKUP-56.2, BACKUP-59.1, BACKUP-134.2 and BACKUP-135.1 to say. The creation stamp recorded beside a record follows BACKUP-48.5. Whether the bytes of one of these texts are UTF-8 is for BACKUP-63.1 to say: `JSON.parse` reads text a phone has already decoded. The mobile app writes each of these texts as JSON, so an export file carrying one that is not JSON has been altered. The SQLite the app ships reads JSON5, and the mobile app reads these texts as `JSON.parse` does (BACKUP-60.1), which does not: if such a text were written to the local data, the phone could not read it, and the syncs that read it would fail, for an event waiting to upload those of every shared ledger on the phone (SYNC-84.2).

#### Scenario: text that is not JSON at all

- **WHEN** the export file is the data of Taylor's phone, on which Brisbane, with Casey and Blake, is a shared ledger with Dinner, 100.01 USD, and Brunch; in the file, the content of Dinner's record was changed to `not json`; or to empty text
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: each text

- **WHEN** on Taylor's phone, Taylor changed Brunch to 80.00 USD and a repayment to Casey to 30.00 USD, and neither event has been uploaded; the phone then applied the changes of Casey's phone, Brunch at 90.00 USD and the repayment at 40.00 USD, so both need review; Taylor's event that titled Dinner "Supper" was not applied because of the clock; and an event Casey's phone uploaded was not applied because of its structure; in the export file, one of these was changed to `not json`, or to empty text: the received result stored beside Brunch's record; the money unit of the own money change recorded for Brunch; the money unit of the own money change recorded for the repayment; the content of the event waiting to upload that changed Brunch's amount; the content in the record of Taylor's event not applied; or the content in the record of the event not applied that Casey's phone uploaded
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: an event the API has confirmed and the phone still keeps

- **WHEN** in the export file, the API has confirmed the event that changed Brunch's amount, and the phone still keeps it (SYNC-161.1); its content was changed to `not json`
- **THEN** "Unable to Import Data" shows, and the local data does not change

#### Scenario: JSON5 at the top of the text

- **WHEN** in the export file, the content of Dinner's record begins `{type:"expense",` where the app wrote `{"type":"expense",`; or begins `{'type':"expense",`; or has a comma before its last `}`; or has `/*x*/` before its last `}`; or one of the other texts of the scenario "each text" has no quotation marks around its first key
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: JSON5 inside a value

- **WHEN** in the export file, in the content of Dinner's record, the object of the units has a comma before its closing `}`; or, in one of the other texts of the scenario "each text", the first value that is an object or a list has a comma before its closing `}` or `]`; or, in the content of Dinner's record, the text `"expense"` is written `'expense'`
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: numbers JSON does not have

- **WHEN** in the export file, in the content of Dinner's record, the milliseconds of the first stamp, which the app wrote as `1794983520000`, are written `+1794983520000`; or `0x1a1ed5ae700`; or `1794983520000.`; or `NaN`; or `Infinity`
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: characters around the JSON

- **WHEN** in the export file, the content of Dinner's record has a no-break space (U+00A0) before its first `{`; or after its last `}`; or a byte order mark (U+FEFF) before its first `{`; or a vertical tab (U+000B) before its first `{`; or one of the seven texts of the scenarios above has NUL and then `x` after its last `}`
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: a read-only copy

- **WHEN** in the export file, Brisbane is a read-only copy, and the content of Dinner's record was changed to `not json`
- **THEN** "Unable to Import Data" shows, and the local data does not change

#### Scenario: the same JSON written another way

- **WHEN** in the export file, one of the seven texts of the scenarios above is written again as the same JSON, indented by two spaces, with a space, a tab, a carriage return and a line feed before it and a line feed after it
- **THEN** in each case, this does not break the rules, and what shows is "Replace All Data?"

#### Scenario: JSON of another kind

- **WHEN** the export file is as Taylor's phone exported it; or the same file in which the API has confirmed the event that changed Brunch's amount and the phone still keeps it; or, in the file, the content in the record of the event not applied that Casey's phone uploaded was changed to `null`; or the content of Dinner's record was changed to `"units"`
- **THEN** none of these breaks this requirement, and what shows is "Replace All Data?"

### Requirement: BACKUP-59.1 An export file in which an event this phone uploads has no record ID or stamp, or an event this phone wrote has a record ID that is not an ID or a stamp outside the rules, is not written to the local data

IF, in the export file, the content of an event this phone uploads, one waiting to upload (sync's SYNC-21.1) or one the API has confirmed and the phone still keeps (SYNC-161.1), does not write a record ID that is an ID as sync's SYNC-451.1 defines it and an event stamp that follows the rules for stamps BACKUP-48.5 gives, or the content of an event not applied that is recorded as a change not applied (SYNC-350.2) writes a record ID that is not such an ID or an event stamp that does not follow those rules, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. The record ID is the value the content writes under `id`, and the event's stamp the value it writes under `stamp`, each the last one written (BACKUP-60.1). A value that is not text is not an ID: a number, `true`, `null`, a list or an object; nor is text SYNC-451.1 does not accept. A value that is not an object with the milliseconds, the counter and the device ID is not a stamp: `null`, and text, text that holds a stamp's JSON too. An event this phone uploads has to write both: content that writes no `id`, or no `stamp`, breaks this requirement, and so does content that writes neither, such as `{}`, and content that is not an object: `null`, a number, text or a list. For a change not applied, only what can be found is looked at, as in BACKUP-48.5: content that writes no `id` is not looked at for its ID, content that writes no `stamp` is not looked at for its stamp, and content that is not an object writes neither. The events of shared ledgers and of read-only copies are looked at alike, and so are changes not applied the user has dismissed (SYNC-352.1). The record of an event not applied that is not recorded as a change not applied is not looked at by this requirement: either another device uploaded that event, its content is kept as that device sent it (SYNC-31.2), and such an ID or stamp is a reason this phone did not apply it (SYNC-4.5, SYNC-451.1); or the event was not judged, and its content is `null` (SYNC-304.1); or a sync of this phone wrote it, and it carries only a member's account (SYNC-350.2); so the file a phone that holds one exports must import back (ADR-0025). This phone writes its events only with a record ID and a stamp inside these rules (SYNC-21.1), so an export file in which one of them is missing or outside the rules has been altered, or a version from before SYNC-451.1 wrote the event. If it were written to the local data, the phone would read the stamp of an event waiting to upload before every upload (SYNC-84.2), and with an event that has none, that read would fail and no shared ledger on the phone would sync; it would look for the record of such an event by an ID no record can have, and on iOS, text is read only up to a NUL (ADR-0061), so Changes Not Applied (groups' GROUPS-171.2) could name another record; and no phone applies such an event once it is uploaded (SYNC-4.5).

#### Scenario: an event waiting to upload whose record ID is not an ID

- **WHEN** the export file is the data of Taylor's phone of BACKUP-58.1's scenario "each text"; in the content of the event waiting to upload that changed Brunch's amount, the record ID was changed to Brunch's ID followed by NUL and then `x`; or to Brunch's ID followed by a space; or to empty text; or to the number 5; or to `true`; or to `null`; or to the list holding Brunch's ID
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: an event waiting to upload whose stamp is not a stamp

- **WHEN** in the content of that event, the stamp was changed to text that holds the JSON of the same stamp; or to the text `bad`; or to `null`; or its milliseconds were changed to the text `soon`; or its device ID to `phone a`
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: an event waiting to upload with no record ID, or no stamp

- **WHEN** in the content of that event, the record ID and its key were removed; or the stamp and its key were removed; or the content was changed to `{}`; or to `null`; or to the number 5, the text `units` or `[]`
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: an event the API has confirmed and the phone still keeps

- **WHEN** in the export file, the API has confirmed the event that changed Brunch's amount, and the phone still keeps it (SYNC-161.1); in its content, the record ID was changed to the number 5; or the stamp to the text `bad`; or the record ID and its key were removed; or the stamp and its key were removed; or the content was changed to `{}`; or to `null`; or to the number 5, the text `units` or `[]`
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: a change not applied

- **WHEN** in the content in the record of Taylor's event not applied, which titled Dinner "Supper", the record ID was changed to Dinner's ID followed by NUL and then `x`; or to the number 5; or the stamp was changed to text that holds the JSON of the same stamp; or the record ID was changed to Dinner's ID followed by NUL and then `x`, and the change not applied is one the user has dismissed
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: a change not applied with no record ID, or no stamp

- **WHEN** in the content in the record of Taylor's event not applied, the record ID and its key were removed; or the stamp and its key were removed
- **THEN** neither breaks this requirement, and what shows is "Replace All Data?"

#### Scenario: a read-only copy

- **WHEN** in the export file, Brisbane is a read-only copy, and in the content of the event waiting to upload that changed Brunch's amount, the record ID was changed to the number 5
- **THEN** "Unable to Import Data" shows, and the local data does not change

#### Scenario: an event not applied that another device uploaded

- **WHEN** the export file is as Taylor's phone exported it: the event of Casey's phone that was not applied names its record by `b0000000-0000-4000-8000-000000000002` followed by NUL and then `x`; or, in the content in the record of that event, the record ID was changed to the number 5; or the stamp was changed to the text `bad`
- **THEN** none of these breaks the rules, and what shows is "Replace All Data?"

#### Scenario: a record ID written twice

- **WHEN** the content of the event waiting to upload that changed Brunch's amount writes its record ID twice: first Brunch's ID followed by NUL and then `x`, then Brunch's ID; or first Brunch's ID, then Brunch's ID followed by NUL and then `x`
- **THEN** the first does not break the rules, and what shows is "Replace All Data?"; for the second, "Unable to Import Data" shows, and the local data does not change

### Requirement: BACKUP-60.1 A key that a text stored as JSON writes twice has the last value written

WHILE one of the texts of BACKUP-58.1, or the creation stamp recorded beside a record, writes a key of an object more than once, the mobile app SHALL read that object as holding, for that key, the last value written, which is how `JSON.parse` reads it: when it looks at an export file (BACKUP-48.5, BACKUP-52.3, BACKUP-55.1, BACKUP-56.2, BACKUP-59.1, BACKUP-134.2, BACKUP-135.1), and, once the file is imported, wherever it shows, changes, sends or merges what the text holds (BACKUP-13.5, BACKUP-14.1). The rules those requirements give look at the last value of a key written twice, and an earlier value is not looked at, shown or used. The mobile app writes no key twice, so only an altered export file brings such a text; the SQLite the app ships reads the first value of such a key.

#### Scenario: only the first value is outside the rules

- **WHEN** in the export file, Brisbane is a shared ledger with Dinner and Supper, two expenses of 100.01 USD on 2026-11-18, of which Supper was added by another phone, and a "not a duplicate" record that names the two (sync's SYNC-202.2); that record writes the value of its unit twice: first the list of `bad id` and Supper's ID, then the list of Dinner's ID and Supper's ID
- **THEN** what shows is "Replace All Data?"; after "Replace" is tapped, neither Dinner nor Supper shows "Possible duplicate"

#### Scenario: only the last value is outside the rules

- **WHEN** that record writes the value of its unit twice the other way round: first the list of Dinner's ID and Supper's ID, then the list of `bad id` and Supper's ID
- **THEN** "Unable to Import Data" shows, and the local data does not change

#### Scenario: an event waiting to upload that writes its record ID twice is uploaded

- **WHEN** on Taylor's phone, Brisbane is a shared ledger with Lunch, and Dinner was added while the phone had no network; in the export file, the content of the event waiting to upload that adds Dinner writes its record ID twice: first Lunch's ID, then Dinner's ID; the file is imported on that phone, and the phone then uploads the event
- **THEN** the plaintext the phone encrypts (sync's SYNC-67.2) is that content written as JSON, with the record ID written once, as Dinner's ID

### Requirement: BACKUP-61.1 An export file in which the stamp of an own money change is not a stamp inside the rules is not written to the local data

IF, in the export file, the stamp of an own money change this phone records for an expense or for a repayment (sync's SYNC-129.1, SYNC-424.2) is not text that holds the JSON of a stamp inside the rules for stamps BACKUP-48.5 gives, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. An own money change is the stamp of the event with which this phone last wrote that money unit, and the unit; the stamp is recorded as a text of its own beside the unit, which BACKUP-58.1 and BACKUP-52.3 look at. The whole of that text has to be a stamp, as for the creation stamp recorded beside a record (BACKUP-48.5). Text that is not JSON as BACKUP-58.1 defines it is a stamp outside the rules. JSON that is not a stamp is outside the rules too: a value that is not an object, such as `null`, a number, a list, or text that holds a stamp's JSON; an object without the milliseconds, the counter or the device ID, such as `{}`; and an object that holds anything besides these three (sync's SYNC-4.5). So is a stamp whose milliseconds or counter is not an integer SYNC-4.5 allows, or whose device ID does not follow SYNC-451.1. Where the text writes a key twice, the last value written is the one looked at, which is how `JSON.parse` reads it, as BACKUP-60.1 says of the texts it names. Text that is the JSON of a stamp inside the rules does not break this requirement, however it is written: with spaces, tabs, line feeds and carriage returns between the values, or with a number written another way, such as `1e12`. The stamp is not compared with the stamp of any event or record in the file. A repayment for which this phone records no own money change has neither the unit nor the stamp, which the table's CHECK keeps together (BACKUP-16.8), and is not looked at. The own money changes of shared ledgers and of read-only copies are looked at alike, those of an overwritten expense or repayment too. The mobile app writes this stamp only as the JSON of the stamp of an event it wrote (SYNC-129.1, SYNC-133.1, SYNC-424.2), so an export file in which it is anything else has been altered. If it were written to the local data, the phone would read that stamp when it applies another phone's event that changes the money of that expense or repayment (SYNC-130.2, SYNC-424.2), when it replaces the stamp of the event waiting to upload it came from (SYNC-133.1), and when the user chooses Use Mine (SYNC-132.1, SYNC-425.1): with text that is not JSON, or with `null`, that read fails, and so does every sync that brings such an event; with an object that is not a stamp, the phone compares stamps that are none, and records the expense or repayment as overwritten, or not, by them; and from the JSON of a stamp followed by NUL, a phone, which reads a text only up to a NUL, would read a stamp out of a text that is none.

#### Scenario: text that is not JSON

- **WHEN** the export file is the data of Taylor's phone of BACKUP-58.1's scenario "each text", in which the own money change recorded for Brunch has the stamp `T+60000/0/phone-a`, written `{"ms":1794983580000,"counter":0,"device":"phone-a"}`, and the one recorded for the repayment the stamp `T+60000/1/phone-a`; one of these two stamps was changed to `not json`; or to empty text; or the quotation marks around its key `ms` were removed; or a comma was written before its `}`
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: JSON that is not a stamp

- **WHEN** one of those two stamps was changed to `null`; or to `{}`; or to the number 5; or to text that holds the JSON of the same stamp; or to a list that holds the same stamp; or to the same stamp without its counter; or to the same stamp with a fourth key `more`
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: a stamp outside the rules

- **WHEN** in one of those two stamps, the milliseconds were changed to the text `soon`; or to 9,007,199,254,740,992; or to −1; or the counter was changed to 1.5; or the device ID to `phone a`; or to empty text; or to the number 5
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: a stamp followed by NUL

- **WHEN** one of those two stamps is followed by NUL; or by NUL and then `x`; and the file is picked on an iPhone or on an Android phone, each of which reads that text up to the NUL
- **THEN** in each case, on either phone, "Unable to Import Data" shows, and the local data does not change

#### Scenario: a read-only copy

- **WHEN** in the export file, Brisbane is a read-only copy, and the stamp of the own money change recorded for Brunch was changed to `not json`
- **THEN** "Unable to Import Data" shows, and the local data does not change

#### Scenario: a device ID written twice

- **WHEN** one of those two stamps writes its device ID twice: first `phone a`, then `phone-a`; or first `phone-a`, then `phone a`
- **THEN** the first does not break the rules, and what shows is "Replace All Data?"; for the second, "Unable to Import Data" shows, and the local data does not change

#### Scenario: stamps within the rules

- **WHEN** the export file is as Taylor's phone exported it; or one of those two stamps was changed to `{"ms":0,"counter":9007199254740991,"device":"!~"}`, which is the stamp of no event or record in the file; or its milliseconds are written `1e12`; or it is written over several lines, with a space, a tab and a carriage return before it; or the repayment has no own money change, neither the unit nor the stamp
- **THEN** none of these breaks the rules, and what shows is "Replace All Data?"

### Requirement: BACKUP-62.2 An export file in which an event this phone uploads is too large to upload is not written to the local data

IF, in the export file, the content of an event this phone uploads, one waiting to upload (sync's SYNC-21.1) or one the API has confirmed and the phone still keeps (SYNC-161.1), is more than 65,495 bytes counted with room for its stamps, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. The count is sync's SYNC-27.3, made on what the phone sends of the event: the plaintext of sync's SYNC-67.2, of the content as `JSON.parse` reads it (BACKUP-60.1), in bytes of UTF-8 and not in characters, and not the text the file stores, which an altered file can write another way; to these bytes it adds, for the event's stamp and for each version a unit in it is based on, the digits that the milliseconds and the counter, as `JSON.parse` reads them, lack to 16 each. Each version counts, once for each unit based on it, also when two units are based on the same one; every such version is a stamp (BACKUP-85.2). 65,495 bytes is the most a plaintext may have: an encrypted event is 41 bytes longer than its plaintext (sharing's SHARING-1.1), and the API stores no event of more than 65,536 bytes (SYNC-54.1). With the room, the event is still within that once its stamp or a version it is based on is replaced by a longer one (SYNC-85.3, SYNC-96.3). So content whose stamp has milliseconds of 13 digits and a counter of 1 digit, and one of whose units is based on a version with milliseconds of 13 digits and a counter of 2 digits, 35 bytes of room in all, does not break this requirement when it is 65,460 bytes as sent, and does when it is 65,461 bytes. Content whose stored text is within the limit and whose sent form is not breaks this requirement, such as content that writes the milliseconds of its stamp as `1e12`, which the phone sends as `1000000000000`, 9 bytes longer, with 3 digits of room for them. Content whose stored text is longer and whose sent form is not does not break it, such as content written over several lines, or content that writes a key twice with a long first value, of which the phone sends only the last. The events of shared ledgers and of read-only copies are looked at alike, as in BACKUP-59.1. The content in the record of an event not applied (SYNC-31.2) is not looked at by this requirement: the phone does not upload it. The mobile app saves no change whose event would be larger, counted this way (SYNC-27.3), so an export file carrying such an event has been altered. If it were written to the local data, the API would refuse every upload that carries the event, with the other events of that upload (SYNC-54.1), at every sync, at once when it is more than 65,495 bytes as sent, and otherwise once a replacement has made it so; the changes this phone wrote from then on would stay on this phone; an event the API has confirmed is uploaded again once it is turned back into an event waiting to upload (SYNC-161.1).

#### Scenario: 65,460 bytes, and one more

- **WHEN** the export file is the data of Taylor's phone of BACKUP-58.1's scenario "each text"; the content of the event waiting to upload that changed Brunch's amount, fewer than 1,000 bytes as the app wrote it, has the stamp `T+60000/0/phone-a`, and its money unit is based on the version `T/14/phone-a`; it also changes the note, to the letter `a` repeated as many times as make the content, written as JSON, 65,460 bytes; or once more, which makes it 65,461 bytes
- **THEN** the first does not break the rules: with its 18 and 17 bytes of room it is 65,495 bytes; what shows is "Replace All Data?"; for the second, "Unable to Import Data" shows, and the local data does not change

#### Scenario: a counter of 16 digits has no room

- **WHEN** in that content, the counter of the stamp was changed to 9,007,199,254,740,991, which has 16 digits, so that the room is 3 bytes for the stamp and 17 for the version; with the note, the content, written as JSON, is 65,475 bytes; or 65,476 bytes
- **THEN** the first does not break the rules, and what shows is "Replace All Data?"; for the second, "Unable to Import Data" shows, and the local data does not change

#### Scenario: two units based on the same version

- **WHEN** in that content, the note is also based on the version `T/14/phone-a`, the one the money unit is based on, so that the room is 18 bytes for the stamp and 17 for each of the two units' versions, 52 bytes in all; with the note, the content, written as JSON, is 65,443 bytes; or 65,444 bytes
- **THEN** the first does not break the rules, and what shows is "Replace All Data?"; for the second, "Unable to Import Data" shows, and the local data does not change

#### Scenario: the stored text fits, and what the phone sends does not

- **WHEN** that content writes the milliseconds of its stamp as `1e12`, and its note is the letter `a` repeated so that the text the file stores is 65,460 bytes; written as JSON, the content holds `1000000000000` there and is 65,469 bytes; or its note is 9 letters shorter, so that the text the file stores is 65,451 bytes and the content, written as JSON, is 65,460 bytes
- **THEN** for the first, "Unable to Import Data" shows, and the local data does not change; the second does not break the rules, and what shows is "Replace All Data?"

#### Scenario: the stored text does not fit, and what the phone sends does

- **WHEN** that content, 65,460 bytes written as JSON, is stored indented by two spaces, which is more than 65,495 bytes; or that content as the app wrote it writes its units twice, first with a note of the letter `a` repeated 70,000 times, then as the app wrote them, so that the stored text is more than 70,000 bytes and the content, written as JSON, holds what the app wrote, in fewer than 1,000 bytes
- **THEN** neither breaks the rules, and what shows is "Replace All Data?"

#### Scenario: bytes, not characters

- **WHEN** the note of that content is `é` repeated, each of which is one character and two bytes of UTF-8, followed by one `a` where that is needed, so that the content, written as JSON, is 65,461 bytes, which is fewer than 34,000 characters; or so that it is 65,460 bytes
- **THEN** for the first, "Unable to Import Data" shows, and the local data does not change; the second does not break the rules, and what shows is "Replace All Data?"

#### Scenario: an event the API has confirmed and the phone still keeps

- **WHEN** in the export file, the API has confirmed the event that changed Brunch's amount, and the phone still keeps it (SYNC-161.1); its content, with a note of the letter `a` repeated, is 65,461 bytes written as JSON; or 65,460 bytes
- **THEN** for the first, "Unable to Import Data" shows, and the local data does not change; the second does not break the rules, and what shows is "Replace All Data?"

#### Scenario: a read-only copy

- **WHEN** in the export file, Brisbane is a read-only copy, and the content of the event waiting to upload that changed Brunch's amount, with a note of the letter `a` repeated, is 65,461 bytes written as JSON
- **THEN** "Unable to Import Data" shows, and the local data does not change

#### Scenario: an event not applied

- **WHEN** the content in the record of Taylor's event not applied, which titled Dinner "Supper", also changes the note, to the letter `a` repeated so that the content, written as JSON, is 65,496 bytes; or the same was done to the content in the record of the event not applied that Casey's phone uploaded
- **THEN** neither breaks this requirement, and what shows is "Replace All Data?"

### Requirement: BACKUP-63.1 An export file in which a text is not UTF-8 is not written to the local data

IF a value that a column of any table an import copies (BACKUP-13.5) stores as text in the export file is not UTF-8, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. Every such text is looked at, in every column of each of those tables, whoever wrote it and whichever other requirement looks at it: names, titles and notes (BACKUP-54.2); a category's chosen icon (BACKUP-56.2); the texts shared ledgers store as JSON (BACKUP-58.1), the inside of a string in them included; the stamps recorded as text (BACKUP-48.5, BACKUP-61.1); IDs; and the texts other phones gave, such as the group name on the card of a received invite and the content of an event not applied. A value a column stores as a blob is no text, and BACKUP-53.2 says which columns may store one. What is looked at is the bytes the file stores, all of them, those after a NUL too, though iOS reads a text only up to a NUL (ADR-0061), and not the text a phone reads from them: a phone reads bytes that are not UTF-8 as other characters, such as the replacement character (U+FFFD), and the file is then copied with bytes the phone never read. Text is UTF-8 when its bytes, from first to last, are characters each written as UTF-8 defines (RFC 3629). These are not: a byte that begins no character, `80` to `BF` where no character is being continued, `C0`, `C1`, and `F5` to `FF`; a character cut short, whose first byte asks for more continuation bytes than follow it, at the end of the text or before another character; an overlong form, of two, three or four bytes, such as `C0 80`, `E0 80 80` or `F0 80 80 80`; an encoded surrogate, `ED A0 80` to `ED BF BF` (U+D800 to U+DFFF), paired or not: `ED A0 BD ED B8 80`, the two surrogates of U+1F600 each encoded, is not that character, which is written `F0 9F 98 80`; and a code point above U+10FFFF, `F4 90 80 80` and beyond. Text whose bytes are UTF-8 does not break this requirement, whatever characters it holds: empty text, a four-byte emoji, the line separator (U+2028), the replacement character itself, written `EF BF BD`, U+D7FF, U+E000 and U+10FFFF; which characters a text may hold is for the other requirements to say. The mobile app takes unpaired surrogates out of a text field as text is typed (shell's SHELL-76.1), refuses an invite whose card gives a group name that holds one (sharing's SHARING-132.2), and writes what it stores as JSON with `JSON.stringify`, which writes an unpaired surrogate as an escape: the text it writes is UTF-8, and an export file in which a text is not UTF-8 has been altered. If such text were written to the local data, the phone would read other characters than the file stores, and what it reads would no longer be what it holds: an event waiting to upload whose content has such bytes is uploaded at every sync and never counted as confirmed, because the content the phone read and sent is not the content it stores (sync's SYNC-77.1, SYNC-161.1); and two phones need not read the same characters from the same bytes.

#### Scenario: names, titles and notes

- **WHEN** the export file is the data of Taylor's phone of BACKUP-58.1's scenario "each text", given a row in each table that had none and text in columns that held none: among them, Dinner has the note `Oat milk`, and a join request waits for an answer, for a group whose name the invite's card gave as `Tokyo`; in that file, Dinner's title is the bytes of `Dinner` followed by `ED A0 80`, an encoded surrogate; or by `C0 80`, an overlong form; or by `FF`; or by `F4 90 80 80`, a code point above U+10FFFF; or by `E4 B8`, a character cut short; or one of these five follows the bytes of Dinner's note `Oat milk`, of Brisbane's name, of Casey's name or of the local identity's name `Taylor`
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: overlong forms of three and four bytes, a byte that continues nothing, and a pair of encoded surrogates

- **WHEN** in that export file, Dinner's title is the bytes of `Dinner` followed by `E0 80 80`, an overlong form of three bytes; or by `F0 80 80 80`, one of four bytes; or by `80`, which continues no character; or by `ED A0 BD ED B8 80`, the two encoded surrogates of U+1F600
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: inside a string of a text stored as JSON

- **WHEN** in that export file, one of the seven texts of BACKUP-58.1's scenarios has the bytes `ED A0 80` inside a string, where `JSON.parse` reads the text as JSON all the same: after `Dinner` in the title Dinner's record holds, after `USD` in a currency, after `Supper` or after `Lunch` in a title; or the content of the event waiting to upload that changed Brunch's amount has one of the other four byte sequences of the scenario above after `USD`
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: a stamp recorded as text

- **WHEN** in that export file, the creation stamp recorded beside Dinner's record, the stamp of the own money change recorded for Brunch, or the one recorded for the repayment, writes its device ID twice: first as the bytes `ED A0 80`, then as `phone-a`, which is the one looked at (BACKUP-60.1, BACKUP-61.1)
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: text another phone gave, and bytes after a NUL

- **WHEN** in that export file, the group name that join request stores is the bytes of `Tokyo` followed by `ED A0 80`; or followed by NUL and then `FF`
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: every text column

- **WHEN** in that export file, in any one text column of any table that holds text there, every text is followed by the bytes `ED A0 80`; or by NUL and then `FF`, which an iPhone does not read
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: text that is UTF-8

- **WHEN** in that export file, Dinner's title is "晚餐 🍜" followed by the line separator (U+2028) and `x`; or `Dinner` followed by the replacement character (U+FFFD), written `EF BF BD`; or the bytes `ED 9F BF`, `EE 80 80` and `F4 8F BF BF`, which are U+D7FF, U+E000 and U+10FFFF; or the file is as it was given its rows, with nothing else changed
- **THEN** none of these breaks the rules, and what shows is "Replace All Data?"

### Requirement: BACKUP-64.1 An export file in which a text holds NUL is not written to the local data

IF a value that a column of any table an import copies (BACKUP-13.5) stores as text in the export file holds NUL (U+0000), THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. Every such text is looked at, in every column of each of those tables, as BACKUP-63.1 looks at every text, whoever wrote it and whether or not another requirement looks at it: the event ID of an event this phone uploads, a currency, a date, the checksum of a recorded migration, a list's filters, an invite's code and secret, and the texts other phones gave, such as the group name on the card of a received invite, among them. A NUL is the byte `00` among the bytes the file stores for the text, wherever it is and however many there are: after the text the app wrote, with more text after it or none, before that text, inside it, or as the whole text. The escape `\u0000` that a text stored as JSON writes inside a string is six other characters and no NUL: the content in the record of an event not applied keeps that way a record ID another phone wrote with NUL (BACKUP-59.1), and does not break this requirement; nor does any other character, a line feed or a tab in an expense's note among them (BACKUP-54.2). A phone reads a text only up to a NUL, and an import copies every byte the file stores: of such a text, the phone has read only what precedes the NUL. So the NUL is looked for among the bytes the file stores, not in the text a phone reads, and the result does not depend on where a phone's reading of a text stops. A rule that judges the text a phone reads judges only what precedes the NUL: `USD` followed by NUL and `x` reads as a supported currency, `2026-11-18` followed by NUL and `x` as a valid date (BACKUP-16.8), and the same goes for the checksum of a recorded migration (BACKUP-15.1). Of an event ID followed by NUL and `x`, a phone sends the ID up to the NUL, which is not the ID the phone stores the event under. The mobile app writes no text that holds NUL: it removes NUL from a text field as text is typed (shell's SHELL-76.1), writes it as an escape in what it stores as JSON, gives no ID that holds one (ADR-0061), refuses an invite whose card gives a group name that holds one (sharing's SHARING-132.2), and on iOS stores a text only up to a NUL; so an export file in which a text holds NUL has been altered.

#### Scenario: the event ID of an event waiting to upload

- **WHEN** the export file is that of BACKUP-63.1's scenario "names, titles and notes", with a row in each table; in it, the event ID of the event waiting to upload that changed Brunch's amount, a lowercase version 4 UUID of 36 characters, is followed by NUL and then `x`; or by NUL; or by two NULs; and the file is picked on an iPhone or on an Android phone, each of which reads that text up to the NUL
- **THEN** in each case, on either phone, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: an event the API has confirmed and the phone still keeps

- **WHEN** in that export file, the event ID of the event that changed the repayment, which the API has confirmed and the phone still keeps (SYNC-161.1), is followed by NUL and then `x`, both where the event is stored and where its confirmation is recorded, so that the two still match; and the file is picked on an iPhone or on an Android phone
- **THEN** on either phone, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a currency and a date

- **WHEN** in that export file, Dinner's currency is `USD` followed by NUL and then `x`; or its date is `2026-11-18` followed by NUL and then `x`; or the repayment's currency or its date is; or one of these four is followed by NUL; or by two NULs; and the file is picked on an iPhone or on an Android phone, each of which reads `USD` and `2026-11-18`
- **THEN** in each case, on either phone, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: NUL before the text, inside it, and as the whole text

- **WHEN** in that export file, the group name the join request for Tokyo stores is NUL and then `Tokyo`, which a phone reads as empty text; or `To`, NUL and then `kyo`; or only NUL and then `x`; or only NUL; and the file is picked on an iPhone or on an Android phone
- **THEN** in each case, on either phone, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: every text column

- **WHEN** in that export file, in any one text column of any table that holds text there, every text is followed by NUL and then `x`; or by NUL; or by two NULs; and the file is picked on an iPhone or on an Android phone
- **THEN** in each case, on either phone, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: text that holds no NUL

- **WHEN** the export file is as Taylor's phone exported it; or as it was given its rows, with nothing else changed: in both, the content in the record of the event not applied that Casey's phone uploaded writes its record ID as `b0000000-0000-4000-8000-000000000002` followed by the escape `\u0000` and `x`; or, in the file with its rows, Dinner's note is `Soup`, a line feed and `x`, whose bytes `53 6F 75 70 0A 78`, written one after another, have two zeros side by side and no byte `00`; and the file is picked on an iPhone or on an Android phone
- **THEN** none of these breaks the rules, and on either phone what shows is "Replace All Data?"

### Requirement: BACKUP-65.1 An export file in which the event ID of an event this phone uploads is not a lowercase version 4 UUID is not written to the local data

IF, in the export file, the event ID of an event this phone uploads, one waiting to upload (sync's SYNC-21.1) or one the API has confirmed and the phone still keeps (SYNC-161.1), is not a lowercase version 4 UUID, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. A lowercase version 4 UUID is what sync's SYNC-467.1 defines as one, which is the form the API takes an event ID in (SYNC-53.2). The whole of the text the file stores has to be one, with nothing before it or after it. An ID that follows sync's SYNC-451.1 and is no such UUID, `event-1` for one, breaks this requirement: SYNC-451.1 is the form of the IDs that records carry, and the API takes an event ID in SYNC-53.2's form only. The events of shared ledgers and of read-only copies are looked at alike, as in BACKUP-62.2. The event ID in the record of an event not applied (SYNC-31.2) is not looked at by this requirement: the phone does not upload it. An event ID that holds NUL breaks BACKUP-64.1 as well, and the alert is the same. The mobile app gives every event it writes a lowercase version 4 UUID as its ID (SYNC-21.1), the fourth part beginning with any of the four characters it may, so an export file in which an event ID is anything else has been altered. If it were written to the local data, the API would refuse every upload that carries the event, with the other events of that upload (SYNC-53.2, SYNC-54.1), at every sync, and the changes this phone wrote from then on would stay on this phone; an event the API has confirmed is uploaded again once it is turned back into an event waiting to upload (SYNC-161.1).

#### Scenario: an ID that is no UUID

- **WHEN** the export file is that of BACKUP-63.1's scenario "names, titles and notes", with a row in each table; in it, the event ID of the event waiting to upload that changed Brunch's amount, a lowercase version 4 UUID as the app gave it, is `event-1` instead; or that UUID without its hyphens; or followed by one more character, `0`; or followed by a line feed; or between `{` and `}`; or with a space in front of it; or with `g` in place of its last character; or without its last character; or empty text; and the file is picked on an iPhone or on an Android phone
- **THEN** in each case, on either phone, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: uppercase, another version, another variant

- **WHEN** in that export file, the event ID of that event is its UUID in uppercase; or its UUID with `F` in place of its last character; or its UUID with `1` where the third part begins with `4`; or with `c` as the first character of the fourth part; and the file is picked on an iPhone or on an Android phone
- **THEN** in each case, on either phone, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: an event the API has confirmed and the phone still keeps

- **WHEN** in that export file, the event ID of the event that changed the repayment, which the API has confirmed and the phone still keeps (SYNC-161.1), is its UUID in uppercase, both where the event is stored and where its confirmation is recorded, so that the two still match; and the file is picked on an iPhone or on an Android phone
- **THEN** on either phone, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a read-only copy

- **WHEN** in that export file, the shared ledgers are read-only copies, and the event ID of the event waiting to upload that changed Brunch's amount is `event-1`; and the file is picked on an iPhone or on an Android phone
- **THEN** on either phone, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: the IDs the app gives

- **WHEN** the export file is that file with nothing changed, in which every event ID is as the app gave it, that of the event waiting to upload and that of the event the API has confirmed among them; or in it the event ID of the event waiting to upload is `00000000-0000-4000-8000-000000000000`; or `01234567-89ab-4cde-9f01-23456789abcd`; or `fedcba98-7654-4321-a987-6543210fedcb`; or `ffffffff-ffff-4fff-bfff-ffffffffffff`, whose fourth parts begin with `8`, `9`, `a` and `b`; or in it the event ID in the record of the event of Casey's phone that was not applied (SYNC-31.2), a lowercase version 4 UUID, is `event-1` instead, and every event ID of an event this phone uploads is as the app gave it; and the file is picked on an iPhone or on an Android phone
- **THEN** none of these breaks the rules, and on either phone what shows is "Replace All Data?"

### Requirement: BACKUP-66.1 A category's current color and the color saved with an expense follow the same color rules

IF, in the export file, a category's color or the category color saved with an expense is outside the rules for color in SYNC-6.4 and SYNC-5.3, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. The whole text must be a color, with hexadecimal digits in either case. It need not be on the palette, and the two colors need not match. This covers every space, including archived groups and read-only copies, every category, including archived ones, and every expense, including those in the trash.

#### Scenario: a short color or an extra character

- **WHEN** Taylor picks an export file in which the archived personal category Travel has the color `#abc`, or the color saved with Lunch in the trash is `#012345` followed by a line feed
- **THEN** "Unable to Import Data" shows and the local data does not change

#### Scenario: a previous color

- **WHEN** Taylor picks an export file in which Flights has the color `#aBcDeF` and Dinner, saved under Flights, has `#123ABC`
- **THEN** "Replace All Data?" shows and after Replace the colors are still `#aBcDeF` and `#123ABC` respectively

### Requirement: BACKUP-67.1 The IDs kept for the phone, people, lists and join requests must be lowercase version 4 UUIDs

IF any of the following IDs in the export file is present and is not a lowercase version 4 UUID as SYNC-467.1 defines one, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says.

- The user ID of a category's creator and the user ID of a group member, including an archived category and a former member.
- The device ID of the phone's device identity, even before registration, and the local identity's personal participant ID, even without personal expenses.
- The space ID under which the expense list's order is kept and the phone's own member ID kept for a shared ledger, including a read-only copy.
- The chosen member ID and the ID of the copy's group kept with a join request, whatever its outcome.

The whole text is the ID. Only SQL NULL counts as absent where BACKUP-16.8 allows it. This checks the form of the IDs without requiring a matching user, member or space. BACKUP-69.1 covers when a request must hold neither ID.

#### Scenario: an ID in a later row

- **WHEN** in the file with a row in each table in BACKUP-63.1, the first join request, for Tokyo, has no chosen member and the second, for Osaka, has the chosen member ID `member-1` or the copy's group ID `01234567-89AB-4CDE-9F01-23456789ABCD`
- **THEN** "Unable to Import Data" shows and the local data does not change

#### Scenario: a list kept for a space no longer present

- **WHEN** Taylor picks that file with the list order kept under `01234567-89ab-4cde-9f01-23456789abcd` and no space with that ID
- **THEN** "Replace All Data?" shows and after Replace the list order is still under `01234567-89ab-4cde-9f01-23456789abcd`

### Requirement: BACKUP-68.1 A creator ID kept with a received category must be a lowercase version 4 UUID

IF a received result in the export file (SYNC-351.1) is for a category and the creator ID kept beside it is neither SQL NULL nor a whole lowercase version 4 UUID (SYNC-467.1), THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. The type recorded for the row decides this, even when its state is SQL NULL and even in a read-only copy. For every other type the creator can be SQL NULL or any text, including empty text, subject to BACKUP-16.8.

#### Scenario: a category without a received state

- **WHEN** Taylor picks an export file with a received row of type `category` whose state is SQL NULL and whose creator ID is empty text
- **THEN** "Unable to Import Data" shows and the local data does not change

#### Scenario: a received expense

- **WHEN** the creator kept beside Brunch's received result of type `expense` is `user-1`
- **THEN** "Replace All Data?" shows and after Replace that text is still `user-1`

### Requirement: BACKUP-69.1 A declined request or one whose invite is no longer valid keeps neither ID

IF a join request in the export file has the outcome `declined` (SHARING-213.2) or `invalid` (SHARING-214.2) and either its chosen member ID or its copy's group ID is anything other than SQL NULL, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. For any other outcome or no outcome, either ID can be absent or present as BACKUP-16.8 and BACKUP-67.1 allow.

#### Scenario: one ID left behind

- **WHEN** the request for Osaka has outcome `declined` or `invalid`, no code, secret or applicant name, and just one ID left, either the chosen member ID or the copy's group ID, `01234567-89ab-4cde-9f01-23456789abcd`
- **THEN** in each of the four cases "Unable to Import Data" shows and the local data does not change

#### Scenario: both IDs cleared

- **WHEN** the request for Osaka has outcome `declined` or `invalid`, no code, secret or applicant name, and SQL NULL for both IDs
- **THEN** "Replace All Data?" shows

### Requirement: BACKUP-70.1 An invite code must encode 16 bytes

IF any invite code in the export file kept for a group's invite, a pending invite or a join request is outside the rules for a code in SHARING-94.1 and SYNC-80.2, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. The group's invite uses its ID as the code. The whole text must be the unpadded base64url encoding, including zero unused bits in the last character. This includes expired invites, read-only copies and requests waiting to be sent again. SQL NULL where BACKUP-16.8 allows no code is no code to check.

#### Scenario: 22 characters with nonzero unused bits

- **WHEN** Brisbane's invite ID, the pending invite's code or Osaka's join request code is `3q2-7wEjRWeJq83vEjRWeB`
- **THEN** "Unable to Import Data" shows and the local data does not change

### Requirement: BACKUP-71.1 An invite secret must encode 32 bytes

IF any secret in the export file kept for a group's invite, a pending invite or a join request is outside the rules for a secret in SHARING-94.1 and SYNC-80.2, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. The whole text must be the unpadded base64url encoding, including zero unused bits in the last character. The same invites and requests count as in BACKUP-70.1, with no secret to check where BACKUP-16.8 allows SQL NULL.

#### Scenario: a short secret

- **WHEN** the secret of Brisbane's invite, its pending invite, the request for Tokyo or the request for Osaka is `c2VjcmV0`
- **THEN** "Unable to Import Data" shows and the local data does not change

### Requirement: BACKUP-72.1 The digest kept for an invite card must be 64 lowercase hexadecimal digits

IF the digest kept for a group's invite card (SHARING-109.3) in the export file is anything other than exactly 64 lowercase hexadecimal digits, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. This checks only the form of the stored digest, even for an expired invite, a read-only copy or a card awaiting upload. The digest need not match the current card.

#### Scenario: a short digest

- **WHEN** the digest kept for Brisbane's invite is `abcd`
- **THEN** "Unable to Import Data" shows and the local data does not change

#### Scenario: a previous digest

- **WHEN** the card is awaiting upload and its stored digest is 64 zeros
- **THEN** "Replace All Data?" shows and after Replace the digest is still 64 zeros

### Requirement: BACKUP-73.1 An expense's store stamp must be a stamp

IF an expense's store stamp in the export file is neither SQL NULL nor the JSON of a stamp as SYNC-4.5 defines one, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. As for an own money stamp (BACKUP-61.1), the whole text must be JSON (BACKUP-58.1), the last value of a repeated key counts, and the object must have exactly the fields of a stamp. This covers expenses in every space, including read-only copies, expenses in the trash and expenses with no store. The stamp's device need not be this phone's.

#### Scenario: the last device is empty

- **WHEN** Dinner's store stamp in the file is `{"ms":1,"counter":0,"device":"phone-a","device":""}` or the JSON text `null`
- **THEN** "Unable to Import Data" shows and the local data does not change

#### Scenario: no store and a stamp

- **WHEN** Brunch has no store and its store stamp is `{"ms":1,"counter":0,"device":"","device":"!~"}`
- **THEN** "Replace All Data?" shows and after Replace the stored text is still `{"ms":1,"counter":0,"device":"","device":"!~"}`

### Requirement: BACKUP-74.2 The latest stamp seen must be a stamp

IF the latest stamp seen (SYNC-15.1) in the export file is outside SYNC-4.5's rules for a stamp, its milliseconds or its counter not an integer from 0 to 9,007,199,254,740,991, or its device ID outside the rules for a stamp's device ID, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. A value that is not an integer at all is refused by BACKUP-53.2. For the device ID the whole text counts. This applies even in a file with no shared ledger and even if the phone has seen a later stamp (BACKUP-27.2). The mobile app keeps as the latest stamp seen only stamps inside these rules (SYNC-15.1), so an export file in which it is anything else has been altered. If it were written to the local data, the phone's next stamps would follow it (SYNC-2.1, BACKUP-27.2): past the largest integer, or with a counter past it, they are no stamps SYNC-4.5 allows, so no change in a shared ledger could be saved as an event; and a stamp ahead by more than 10 minutes would not be seen as one (BACKUP-82.1).

#### Scenario: a space inside the device ID

- **WHEN** the latest stamp in the file has device ID `phone a`
- **THEN** "Unable to Import Data" shows and the local data does not change

#### Scenario: a device ID other than a UUID

- **WHEN** the latest stamp in the file has device ID `!~` and the phone has seen no stamp
- **THEN** "Replace All Data?" shows and after Replace the latest stamp seen has device ID `!~`

#### Scenario: milliseconds or a counter outside the rules

- **WHEN** the latest stamp in the file has milliseconds of 9,007,199,254,740,992, one past the largest; or of −1; or a counter of −1; or of 9,007,199,254,740,992
- **THEN** in each case, "Unable to Import Data" shows and the local data does not change

### Requirement: BACKUP-75.1 A repayment's place after an expense must use an expense ID

IF a repayment in the export file records which expense it was added after and that ID does not follow SYNC-451.1, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. As with an expense's own ID (BACKUP-46.2), the whole text counts. SQL NULL records no such ID. This also covers read-only copies. The expense can be missing or belong to another space.

#### Scenario: an empty ID

- **WHEN** the expense ID Brisbane's repayment records for its place in the list is empty text
- **THEN** "Unable to Import Data" shows and the local data does not change

#### Scenario: an expense no longer in the file

- **WHEN** that ID is `!~` and no expense has that ID
- **THEN** "Replace All Data?" shows and after Replace the repayment still records `!~`

### Requirement: BACKUP-76.1 A record of an event not applied must give a known reason

IF the reason in any record of an event not applied (SYNC-31.2) in the export file is outside the reasons of SYNC-10.2 and SYNC-304.1, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. The whole text must be `structure`, `device`, `clock`, `currency`, `sum` or `epoch`. This checks the recorded reason without judging the event again or requiring the reason to match its content or a notice, in read-only copies too.

#### Scenario: a different spelling

- **WHEN** the reason kept for Casey's event is `Clock` or the reason kept for Taylor's event is `clock` followed by a space
- **THEN** "Unable to Import Data" shows and the local data does not change

#### Scenario: a known reason

- **WHEN** the reason kept for Casey's event in BACKUP-63.1's file is `sum` with the content unchanged
- **THEN** "Replace All Data?" shows and after Replace the reason is still `sum`

### Requirement: BACKUP-77.1 The group name on a request and the two IDs kept for an event not applied can be any text

WHEN checking an export file, the mobile app SHALL accept any text that meets BACKUP-16.8 for the group name kept with a join request and for both the event ID and the uploading device ID in a record of an event not applied (SYNC-31.2). This includes empty text, spaces and line feeds. The group's name here is the one kept from the invite card, distinct from the applicant's name (BACKUP-54.2). The event ID here is distinct from the ID of an event this phone uploads (BACKUP-65.1). BACKUP-53.2, BACKUP-63.1 and BACKUP-64.1 still apply.

#### Scenario: an empty group name and the IDs kept for Casey's event

- **WHEN** Tokyo's request has empty text for the group name, Casey's event not applied has ID `event-1` and uploading device ID `phone-b`, and every event this phone uploads has the ID the app gave it
- **THEN** "Replace All Data?" shows and after Replace the group name is still empty text and the IDs are still `event-1` and `phone-b`

### Requirement: BACKUP-78.1 The stored list filters need only meet the file's constraints

WHEN checking the current filter and the saved filters kept with an expense list's order, the mobile app SHALL accept what BACKUP-16.8 allows without testing whether the screen would use the decoded conditions or names. The database checks the current filter's JSON and the types of its conditions, using the first occurrence of a repeated key, or allows SQL NULL. For saved filters it requires a JSON array. BACKUP-64.1 concerns the stored text, so the JSON escape `\u0000` is allowed. BACKUP-13.5 preserves the text itself, including entries the screen leaves out under LEDGER-416.3, LEDGER-417.2 and LEDGER-425.1.

#### Scenario: the first and last values differ

- **WHEN** the current filter is `{"categories":[],"categories":7,"ledgers":[],"payers":[],"paidByMe":false,"min":"","max":"","currency":""}` and the saved filters are `[7,{"name":"Pine\u0000Oak"}]`
- **THEN** "Replace All Data?" shows and after Replace the current filter still has `"categories":[],"categories":7` in that order and the saved filters are still `[7,{"name":"Pine\u0000Oak"}]`

### Requirement: BACKUP-82.1 An export file with a stamp more than 10 minutes ahead of this phone's corrected time is not written to the local data

IF, in the export file, the milliseconds of one of the stamps below are later than this phone's corrected time at the moment the file is checked by more than 600,000 milliseconds (10 minutes), THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. The stamps are: the latest stamp the phone has seen (sync's SYNC-15.1); the stamps the records of the shared ledgers and of the read-only copies store, and those the received results stored beside them store, each of a unit, of a tombstone or of creation (BACKUP-48.5); the stamp of each event this phone uploads, one waiting to upload (SYNC-21.1) or one the API has confirmed and the phone still keeps (SYNC-161.1), each version a unit in it is based on, and the stamp recorded for it as one of a later write that it must follow (SYNC-479.1); the stamp of each own money change this phone records for an expense or a repayment (BACKUP-61.1); and each expense's store stamp (BACKUP-73.1). Where a text stored as JSON writes a key twice, the value looked at is the last one written (BACKUP-60.1). These are all the stamps it looks at. It does not look at the stamps recorded for the comparisons of an own money change with another phone's (SYNC-484.1): those are only compared with the stamp of this phone's event, to decide whether the warning that an amount was overwritten shows, and nothing is stamped after them. It does not look at the content in the record of an event not applied (SYNC-31.2), whoever uploaded it: an event this phone uploaded that is not applied because of the clock is more than 10 minutes ahead of its received time (SYNC-9.1), and the phone stamps nothing after it (SYNC-31.2). This phone's corrected time is its clock plus the clock offset this phone records before the import, or its clock when it records none (sync); the clock offset the export file records is not used (BACKUP-86.1). A stamp exactly 600,000 milliseconds ahead does not break this requirement; nor does any stamp behind, a stamp at 0 included; and a stamp's counter has no such limit. Whether a value in one of these places is a stamp at all is for BACKUP-48.5, BACKUP-59.1, BACKUP-61.1, BACKUP-73.1, BACKUP-74.2, BACKUP-85.2 and BACKUP-87.1 to say, so the milliseconds looked at are an integer SYNC-4.5 allows. This is the limit a snapshot has (SYNC-477.1, ADR-0069), against the same corrected time. The mobile app takes its stamps from its corrected time (SYNC-2.1) and applies no event of another phone more than 10 minutes ahead of the time the API received it (SYNC-9.1), so an export file with such a stamp has been altered, or was exported by a phone whose corrected time was itself more than 10 minutes ahead of this phone's: it is imported once this phone's corrected time is no more than 10 minutes behind every such stamp. If it were written to the local data, the phone's next changes would be stamped after it (SYNC-2.1, BACKUP-27.2); a record whose stamp is ahead wins every merge on this phone (SYNC-1.1), and the changes this phone then makes to it are stamped after it, which every phone refuses (SYNC-9.1) and this phone undoes (SYNC-351.1), for as long as that stamp is ahead.

#### Scenario: one millisecond past 10 minutes, and exactly 10 minutes

- **WHEN** the export file is the data of Taylor's phone of BACKUP-58.1's scenario "each text", in which no stamp is later than T+180000; the phone that picks it records no clock offset, and its clock is T; in the file, one stamp was changed to `T+600001/0/phone-a`: the latest stamp the phone has seen, the stamp of the title unit of Dinner's record, or the creation stamp recorded beside Dinner's record; or one of these three was changed to `T+600000/0/phone-a`
- **THEN** with `T+600001/0/phone-a` in any of the three places, "Unable to Import Data" shows, and the local data does not change; with `T+600000/0/phone-a`, what shows is "Replace All Data?"

#### Scenario: each other stamp it looks at

- **WHEN** in that file, one of these was changed to `T+600001/0/phone-a`: the stamp of the date unit in the received result stored beside Brunch's record; the creation stamp in that received result; the stamp of the tombstone of an extra permanently deleted expense record with the ID `b0000000-0000-4000-8000-0000000000aa`, which is otherwise as Dinner's record; the stamp of the event waiting to upload that changed Brunch's amount; the version its money unit is based on; the stamp recorded for that event as one of a later write it must follow, with the counter 0; the stamp of the own money change recorded for Brunch; the one recorded for the repayment; or Dinner's store stamp
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change; with `T+600000/0/phone-a` in place of each, what shows is "Replace All Data?"

#### Scenario: an event the API has confirmed, and a read-only copy

- **WHEN** in that file, the API has confirmed the event that changed Brunch's amount, and the phone still keeps it (SYNC-161.1), and its stamp was changed to `T+600001/0/phone-a`; or Brisbane is a read-only copy, and the stamp of the title unit of Dinner's record was changed to `T+600001/0/phone-a`
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: a year ahead, and the largest

- **WHEN** in that file, the latest stamp the phone has seen was changed to `9007199254740991/0/phone-a`; or the stamp of the title unit of Dinner's record to `T+31536000000/0/phone-a`, a year ahead
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: the counter has no limit, and a stamp at 0

- **WHEN** in that file, the latest stamp the phone has seen was changed to `T/9007199254740991/phone-a`; or the stamp of the title unit of Dinner's record to `0/0/phone-a`
- **THEN** neither breaks this requirement, and what shows is "Replace All Data?"

#### Scenario: the records of events not applied

- **WHEN** in that file, the stamp in the content in the record of Taylor's event not applied, which titled Dinner "Supper" and was not applied because of the clock, was changed to `T+31536000000/0/phone-a`, a year ahead; or the stamp in the content in the record of the event not applied that Casey's phone uploaded
- **THEN** neither breaks this requirement, and what shows is "Replace All Data?"

#### Scenario: a stamp that writes its milliseconds twice

- **WHEN** in that file, the creation stamp recorded beside Dinner's record writes its milliseconds twice: first T+600,001, then T; or first T, then T+600,001
- **THEN** the first does not break this requirement, and what shows is "Replace All Data?"; for the second, "Unable to Import Data" shows, and the local data does not change

#### Scenario: the corrected time, not the phone's clock

- **WHEN** the phone that picks that file records a clock offset of -3,600,000, and its clock is T+3,600,000, and the latest stamp the phone has seen in the file was changed to `T+600001/0/phone-a`; or the phone records a clock offset of 3,600,000, its clock is T-3,600,000, and that stamp is `T+600000/0/phone-a`; or the phone records no clock offset and its clock is T, that stamp is `T+600001/0/phone-a`, and the file records a device identity whose clock offset is 3,600,000
- **THEN** the first is 600,001 milliseconds ahead of the corrected time, though behind the phone's clock: "Unable to Import Data" shows, and the local data does not change; the second is exactly 600,000 milliseconds ahead of the corrected time, though 70 minutes ahead of the phone's clock: what shows is "Replace All Data?"; for the third, "Unable to Import Data" shows, and the local data does not change

### Requirement: BACKUP-83.2 An export file in which a shared ledger waits for a move that cannot finish is not written to the local data

IF, in the export file, a shared ledger is recorded as waiting for the move to finish (sharing's SHARING-352.4, SHARING-355.2), and any one of the following does not hold for it, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says: the move ID recorded for it is a move ID, 64 lowercase hexadecimal characters (sharing's SHARING-335.2), the whole of the text; every shared ledger the export file records as waiting for the move to finish has the same move ID; the event recorded as the one the finish request carries for it (SHARING-353.1, SHARING-354.2) is one of this shared ledger's events waiting to upload (sync's SYNC-21.1), not one the API has confirmed and the phone still keeps (SYNC-161.1), and its content writes, as its record's kind, that of a roster record, and, as its record ID, the device ID the export file records for this phone in that shared ledger (sync's SYNC-250.2), each the last value written (BACKUP-60.1); and the export file has a device identity's record (sharing's SHARING-46.2), whatever its device ID and registered flag. A shared ledger that is not waiting for the move to finish is not looked at by this requirement: one that became a shared ledger while the others waited (sync's SYNC-20.2, sharing's SHARING-219.2) does not wait. This holds on every phone, also one on which the import makes those shared ledgers read-only copies, no longer waiting (BACKUP-29.2). A file whose shared ledgers follow these rules is imported as BACKUP-13.5 says, and they still wait for the move to finish: on a phone whose authorization has not lapsed after the import, such as the phone that exported it, the finish request is sent again (SHARING-355.2), and on one whose authorization has lapsed, they become read-only copies (BACKUP-29.2). The mobile app records, for each shared ledger of a move, the move ID it chose and the event it writes for it in the same transaction, and keeps both until the move is done or that shared ledger becomes a read-only copy (SHARING-352.4, SHARING-354.2, SHARING-355.2); the phone that records them has a device identity's record, which the move keeps (SHARING-352.4), so an export file in which one of these does not hold has been altered. If it were written to the local data, with no such event, the finish request would not be sent and the shared ledger would neither download nor upload, for good (SHARING-355.2); with the event of another shared ledger or of another record, or with two move IDs, the finish request would carry an event that does not make this phone represent your member, or would leave out a shared ledger of the move; with a move ID that is not one, its path would not be a move's (SHARING-354.2); and with no device identity's record, the phone would have no device identity after the import (SHARING-46.2), so its authorization would not have lapsed (SHARING-29.1) and the shared ledger would not become a read-only copy (BACKUP-29.2); the finish request could only come from a device identity made after the import, never from the phone that started the move, which the API does not take (SHARING-313.3), and a phone that never held the exporting phone's device identity holds, as a rule, none of the shared ledger's group keys either, so it would not even send the request, and the shared ledger would wait for good.

#### Scenario: a file exported while the move waited to finish

- **WHEN** Dana's data has been moved to this phone, Brisbane waits for the move to finish, and the phone exports; then the move is done, and the phone picks the file it exported
- **THEN** what shows is "Replace All Data?"; after "Replace", Brisbane waits for the move to finish again, with the same move ID and event

#### Scenario: a move ID that is not one

- **WHEN** in that file, Brisbane's move ID was changed to the same ID in uppercase; or to the same ID with its last character left out; or to the same ID followed by a space; or to `../groups`; or to `../` followed by the first 61 characters of the same ID, which is 64 lowercase characters, not all of them hexadecimal
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: two move IDs

- **WHEN** Dana's data, with Brisbane and Tokyo shared ledgers, has been moved to this phone, the two wait for the move to finish, and the phone exports; in the file, Tokyo's move ID was changed to another move ID, `ab` repeated 32 times
- **THEN** "Unable to Import Data" shows, and the local data does not change

#### Scenario: an event that cannot finish the move

- **WHEN** in the file of the first scenario, the event recorded for Brisbane was changed to an event ID that no event in the file has; or to the event of an expense, Lunch, that this phone added to Brisbane while it waited; or the API has confirmed the event recorded for Brisbane, and the phone still keeps it; or, in its content, the record ID was changed to `phone-z`; or, in its content, the record's kind was changed to that of a member, and the record ID is still this phone's device ID in Brisbane; or, in the file of the scenario "two move IDs", the event recorded for Brisbane is the one recorded for Tokyo, and Tokyo's is Brisbane's
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: on a phone whose authorization lapses

- **WHEN** a phone that has none of the first phone's secure store picks the file of the first scenario in which Brisbane's move ID was changed to the same ID in uppercase
- **THEN** "Unable to Import Data" shows, and the local data does not change

#### Scenario: a file with no device identity

- **WHEN** in the file of the first scenario, the device identity's record was removed; it is picked on the phone that exported it, or on a phone that has no device identity
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

### Requirement: BACKUP-84.1 The local identity's personal space ID must be a lowercase version 4 UUID

IF the local identity's personal space ID in the export file is not a lowercase version 4 UUID as sync's SYNC-467.1 defines one, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. The whole text is the ID, as in BACKUP-67.1, also when every personal category and personal expense in the file belongs to that same space, and also when the file keeps no order for the personal expense list. The mobile app makes this ID a lowercase version 4 UUID when it creates the local identity (shell's SHELL-2.1), so an export file in which it is anything else has been altered. If it were written to the local data, the order of the personal expense list, which the mobile app keeps under this ID, would make the next export file of this phone one that cannot be imported (BACKUP-67.1).

#### Scenario: an ID that is not a UUID

- **WHEN** in the export file of Taylor's data, the local identity's personal space ID and the space of every personal category and expense were changed to `space-1`; or to the ID they had, in uppercase
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: another lowercase version 4 UUID

- **WHEN** in the export file of Taylor's data, the local identity's personal space ID and the space of every personal category and expense were changed to `01234567-89ab-4cde-9f01-23456789abcd`
- **THEN** what shows is "Replace All Data?", and after "Replace" the personal space ID is `01234567-89ab-4cde-9f01-23456789abcd`

### Requirement: BACKUP-85.2 An export file in which an event this phone uploads is based on a version that is not a stamp is not written to the local data

IF, in the export file, a unit in the content of an event this phone uploads, one waiting to upload (sync's SYNC-21.1) or one the API has confirmed and the phone still keeps (SYNC-161.1), writes a version it is based on that does not follow the rules for stamps BACKUP-48.5 gives, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. The version is the value a unit writes under `base`, the last one written (BACKUP-60.1), in the units the content writes under `units` as an object, the last ones written; the units are that object's values. A value that is not an object with the milliseconds, the counter and the device ID is not a stamp: `null`, and text, text that holds a stamp's JSON too; nor is an object whose milliseconds or counter is not an integer SYNC-4.5 allows or whose device ID does not follow SYNC-451.1, as BACKUP-59.1 says of the event's own stamp. A unit that writes no `base` is based on no version and is not looked at; nor is content that writes no `units`, content that writes them as anything but an object, a list included, or a unit that is not an object: BACKUP-87.1 refuses those that break the domain package's rules for an event. The events of shared ledgers and of read-only copies are looked at alike, as in BACKUP-59.1. The content in the record of an event not applied (SYNC-31.2) is not looked at by this requirement: the phone does not upload it, and Changes Not Applied shows one based on such a version as one whose reason is the structure (groups' GROUPS-205.1). The mobile app bases a unit only on the stamp of a version it has (SYNC-21.1), so an export file in which a version is anything else has been altered. If it were written to the local data, the phone would keep that version among the remaining stamps after which it takes a stamp that replaces one (SYNC-85.3, SYNC-479.1): one whose device ID is outside the rules and whose milliseconds are a year ahead would have the next replacement stamped a year ahead, which BACKUP-82.1 keeps out for a stamp; text such as `soon` is compared as later than every stamp; and no phone applies the event once it is uploaded (SYNC-4.5).

#### Scenario: a version that is not a stamp

- **WHEN** the export file is the data of Taylor's phone of BACKUP-58.1's scenario "each text"; in the content of the event waiting to upload that changed Brunch's amount, the version its money unit is based on, `T/14/phone-a`, was changed to the text `soon`; or to `null`; or to text that holds the JSON of the same stamp; or its device ID to `phone a`; or its milliseconds to T+31,536,000,000, a year ahead, and its device ID to `phone a`; or its milliseconds to 9,007,199,254,740,992; or its counter to −1
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: an event the API has confirmed, and a read-only copy

- **WHEN** in that file, the API has confirmed the event that changed Brunch's amount, and the phone still keeps it (SYNC-161.1), and the version its money unit is based on was changed to the text `soon`; or Brisbane is a read-only copy, and that version was changed to the text `soon`
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: a version written twice

- **WHEN** in that content, the money unit writes the version it is based on twice: first the text `soon`, then `T/14/phone-a`; or first `T/14/phone-a`, then the text `soon`
- **THEN** the first does not break the rules, and what shows is "Replace All Data?"; for the second, "Unable to Import Data" shows, and the local data does not change

#### Scenario: no version, and a change not applied

- **WHEN** in that content, the money unit's version and its key were removed; or, in the content in the record of Taylor's event not applied, which titled Dinner "Supper", the title unit is based on the text `soon`
- **THEN** neither breaks this requirement, and what shows is "Replace All Data?"

### Requirement: BACKUP-87.1 An export file in which an event this phone uploads is one the domain package cannot apply is not written to the local data

IF, in the export file, the content of an event this phone uploads, one waiting to upload (sync's SYNC-21.1) or one the API has confirmed and the phone still keeps (SYNC-161.1), is content that the domain package, judging it by itself as an event this phone has not sent, does not find can be applied, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. That is content it refuses for the structure (sync's SYNC-4.5, and every rule that gives that reason, such as SYNC-5.3's rules for an expense's units and SYNC-451.1's for IDs), content it refuses for the currency (SYNC-7.2) or the sum (SYNC-8.3), and content of a format version it does not support (SYNC-3.1). The content is read as `JSON.parse` reads it, a key written twice holding the last value written (BACKUP-60.1), as groups' GROUPS-205.1 reads a change not applied. So, among others, these break this requirement: content that writes neither `units` nor `deleted`; content that writes both, `deleted: true` with `units: null` too; `deleted` that is not `true`; `units` that are not an object, such as `null`, a number, text, `true`, `false` or a list, a list of the units the app wrote too; `units` with no unit; a unit that is not an object with a value and, at most, the version it is based on, such as `null`, a number, text, a list or `{}`; a unit this kind of record does not have; a unit whose value the domain package refuses, such as a money unit whose value is the number 5, whose payments do not add up to its amount, or whose currency is not supported. Content that writes `deleted: true` and no `units` permanently deletes an expense, a category, an invite or a repayment, and can be applied. The events of shared ledgers and of read-only copies are looked at alike, as in BACKUP-59.1; BACKUP-59.1 and BACKUP-85.2 also refuse some of the same content. The content in the record of an event not applied (SYNC-31.2) is not looked at by this requirement: the phone neither stamps nor uploads it again, and Changes Not Applied shows content the domain package refuses for the structure, or of a format version it does not support, as one whose reason is the structure (GROUPS-205.1). The mobile app writes an event only once the domain package finds it can be applied (SYNC-21.1), so an export file with such content has been altered. If it were written to the local data, the event would upload as it is while no stamp needs replacing; but once a stamp check has to replace a stamp of an event waiting to upload (SYNC-85.3), the phone merges the units of every event it checks into their records: with units it cannot read, or a unit value that is not one of the record's, such as a money unit with no amount or a title that is not text, the check fails, and from then on no event checked with it is uploaded, at any later sync; and no phone applies the event once it is uploaded (SYNC-4.5, SYNC-7.2, SYNC-8.3).

#### Scenario: units that are missing, empty or not an object

- **WHEN** the export file is the data of Taylor's phone of BACKUP-58.1's scenario "each text"; in the content of the event waiting to upload that changed Brunch's amount, the units were changed to `null`; or to the number 5; or to the text `units`; or to `true`; or to `false`; or to a list of the same units, in the same order, the version the money unit is based on still `T/14/phone-a`; or to an empty list; or to an empty object; or the units and their key were removed
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: a unit the domain package refuses

- **WHEN** in that content, the money unit was changed to `null`; or to the number 5; or to the text `money`; or to an empty list; or to `{}`; or its value was changed to the number 5; or the money unit's amount was changed to 8,001, its payments and shares still adding up to 8,000; or its currency to `XXX`; or a unit "whether it is archived" with the value `false` was added to the units
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: a deletion

- **WHEN** in that content, `deleted: true` was added, and the units were changed to `null`; or `deleted: false` was added, and the units and their key were removed; or `deleted: true` was added, and the units and their key were removed
- **THEN** in the first two cases, "Unable to Import Data" shows, and the local data does not change; in the third, the event permanently deletes Brunch, and what shows is "Replace All Data?"

#### Scenario: a format version it does not support

- **WHEN** in that content, the format version was changed to 2
- **THEN** "Unable to Import Data" shows, and the local data does not change

#### Scenario: an event the API has confirmed, and a read-only copy

- **WHEN** in that file, the API has confirmed the event that changed Brunch's amount, and the phone still keeps it (SYNC-161.1), and its units were changed to `null`; or Brisbane is a read-only copy, and those units were changed to `null`
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: written twice

- **WHEN** in the content of the event waiting to upload, the units are written twice: first as `null`, then as the units the app wrote; or first as the units the app wrote, then as `null`; or the units write the money unit twice: first as `null`, then as the money unit the app wrote; or first as the money unit the app wrote, then as `null`
- **THEN** the first and the third do not break the rules, and what shows is "Replace All Data?"; for the second and the fourth, "Unable to Import Data" shows, and the local data does not change

#### Scenario: a change not applied

- **WHEN** in that file, in the content in the record of Taylor's event not applied, which titled Dinner "Supper", the units were changed to `null`
- **THEN** this does not break this requirement, and what shows is "Replace All Data?"

### Requirement: BACKUP-17.1 An export file newer than the app is not written to the local data, and the user is asked to update the app

IF the file the user picked is a SQLite database file that is not damaged, and its version is newer than the app, THEN the mobile app SHALL write no data, leave the local data and the screen unchanged, and show an alert with the title "Unable to Import Data" and the message "This file was exported by a newer version of the app. Update the app, then try again. Your data was not changed.", without checking it further by BACKUP-24.1 and BACKUP-16.8, because a newer export file may well have tables and columns the app does not know; the same holds on a development build. Not damaged means SQLite's own integrity check of the file finds no problem; this check does not look at foreign keys.

#### Scenario: a newer export file that breaks a foreign key

- **WHEN** a newer export file is picked, in which a member belongs to a group that does not exist
- **THEN** "Unable to Import Data" shows with "This file was exported by a newer version of the app. Update the app, then try again. Your data was not changed.", not "This file is damaged or was not exported by this app."; the local data does not change

#### Scenario: an export file from a newer app

- **WHEN** an export file is picked that was exported by an app that ran one more migration and so has one more table
- **THEN** "Unable to Import Data" shows with "This file was exported by a newer version of the app. Update the app, then try again. Your data was not changed.", not "This file is damaged or was not exported by this app."; there is no confirmation, and the local data is the same as before the file was picked

#### Scenario: a damaged newer export file

- **WHEN** a newer export file with only its first half left is picked
- **THEN** what shows is "Unable to Import Data" with "This file is damaged or was not exported by this app. Your data was not changed." (BACKUP-15.1), and the local data does not change

#### Scenario: development build

- **WHEN** on a development build, an export file is picked that was exported by an app that ran one more migration and so has one more table
- **THEN** "Unable to Import Data" shows with "This file was exported by a newer version of the app. Update the app, then try again. Your data was not changed.", and the local data does not change

### Requirement: BACKUP-18.1 An export file older than the app is imported after an upgrade

WHEN the user picks an export file whose version is older than the app, the mobile app SHALL first run, on a copy of it, the migrations it has not run yet (ADR-0006), then handle the upgraded contents as the export file, as BACKUP-11.5 to BACKUP-16.8 and BACKUP-24.1 say; the confirmation is the same as for an export file of the same version, and does not say in addition that the file is older. A file on which a migration cannot finish is a file that cannot be used (BACKUP-15.1).

#### Scenario: a file exported by an app with no chart type yet

- **WHEN** Taylor's data, exported by the app before the migration that adds Insights' chart type, is picked
- **THEN** "Replace All Data?" shows, with the message saying "has 2 groups and 3 expenses"; after "Replace" is tapped, the expenses, categories, groups, members, local identity, name and appearance option are all the same as at the export, the chart type is Auto, and the local data's migration records are the same as the app's list of migrations

#### Scenario: a file exported by an app whose expenses had no last modified time yet

- **WHEN** an export file the app exported before expenses had a last modified time (LEDGER-120.1) is picked, with the personal expenses A, B and C added in that order, and "Replace" is tapped
- **THEN** it is imported as usual, and the expense list has these three; they have no last modified time, and when the expense list's sort order is changed to Recently Edited, they are C, B, A from top to bottom

#### Scenario: a file exported by an app with no filters yet

- **WHEN** on the phone, the expense list's Paid by Me is on and there is the saved filter "Mine"; an export file the app exported before the list had filters (LEDGER-140.3) is picked, and "Replace" is tapped
- **THEN** it is imported as usual; when the import finishes the expense list has no filter, and Filters has no "Saved Filters"

#### Scenario: a file exported by an app whose expenses had no store yet

- **WHEN** Taylor's data, exported by the app before expenses had a store (ledger's LEDGER-252.3), is picked, and "Replace" is tapped
- **THEN** it is imported as usual; Coffee run's details screen has no store, and the Store row of its Edit Expense is "Store, None"

#### Scenario: a file exported by an app whose categories had no chosen icon yet

- **WHEN** Taylor's data, exported by the app before categories had a chosen icon (categories' CATEGORIES-68.2), is picked, and "Replace" is tapped
- **THEN** it is imported as usual; no category has a chosen icon: the "Edit Category" of Gym and that of Brisbane's Flights each have "Automatic icon" marked as selected

#### Scenario: a file exported by an app whose personal expenses had no items yet

- **WHEN** Taylor's data, exported by the app before a personal expense could have items (ledger's LEDGER-635.2), is picked, and "Replace" is tapped
- **THEN** it is imported as usual; Coffee run's details screen and its Edit Expense have no "Items"

#### Scenario: breaking the rules after the upgrade

- **WHEN** an export file older than the app is picked, in which Dinner's shares do not add up to its amount
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a migration cannot finish

- **WHEN** an export file older than the app is picked that already has a column named `chartType`, so the migration that adds the chart type cannot finish
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

### Requirement: BACKUP-30.1 The export file carries the repayments, and after an import the repayments and net balances are unchanged

The mobile app SHALL make the export file carry every repayment of every group (BACKUP-3.1), replaced along with the other data on an import (BACKUP-13.5): after the import, each repayment's group, payer, receiver, amount, currency and date, and its place within the same day on the group's screen (ledger's LEDGER-350.3), are all the same as at the export, so each person's net balance in each group is also the same as at the export; repayments that were on this phone and are not in the export file are all gone. The confirmation's summary does not count repayments: the expense count counts only expenses (BACKUP-11.5).

#### Scenario: a new phone

- **WHEN** the phone has Taylor's data with a repayment, and "Export Data" is tapped; on a phone opening the app for the first time, this export file is picked and "Replace" is tapped
- **THEN** the new phone's local data is exactly the same as at the export; on Brisbane's screen, your net balance is "You owe $13.34", and the list has the row "You paid Casey"; on Balances, Taylor has "Owes $13.34" and "Repaid $20.00", and Casey has "Received $20.00"

#### Scenario: the summary

- **WHEN** the export file of Taylor's data with a repayment is picked
- **THEN** the confirmation's message says "has 2 groups and 3 expenses": the repayment is not counted in the expense count

#### Scenario: another repayment already on the phone

- **WHEN** after Taylor's phone, which has Taylor's data with a repayment, exports, it also records a repayment of 5.00 USD from Casey to Taylor, then picks its own export file from just now and taps "Replace"
- **THEN** Brisbane's only repayment is the one from the export, and your net balance goes back to "You owe $13.34"

#### Scenario: no repayments in the export file

- **WHEN** the phone has Taylor's data with a repayment, and the export file of Taylor's data, which has no repayment, is picked and "Replace" is tapped
- **THEN** the local data has no repayments, and on Brisbane's screen your net balance is "You owe $33.34"

### Requirement: BACKUP-31.1 An export file whose repayments break the rules is not written to the local data

IF a repayment in the export file breaks the rules, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. The rules for repayments are: the database's own constraints all hold, that is, the CHECK, NOT NULL, UNIQUE, primary key and foreign key of the table that stores repayments; the space a repayment belongs to is a group in the export file, not the personal space; the payer and the receiver are two different IDs; for repayments of a group that is not a shared ledger, the payer and the receiver are both members of that group, former members included; the amount is a whole number of minor units, greater than 0 and no more than 999,999,999,999 (LEDGER-4.1); the currency is a supported currency (LEDGER-1.1); the date is a valid expense date (LEDGER-9.1). For repayments of the shared ledgers in an export file, whatever IDs the payer and the receiver are recorded under does not break the rules; the other rules hold as before, the two IDs must still differ (ADR-0025, ADR-0058), and they must also both be IDs (BACKUP-45.2). Each repayment's own ID follows BACKUP-46.2. Repayments of archived groups can be imported as usual.

#### Scenario: an amount that is not positive or too large

- **WHEN** the export file is Taylor's data with a repayment, and the repayment's amount was changed to 0; or to −2000; or to 1000000000000; or to 12.5, which is not an integer
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: the same payer and receiver

- **WHEN** in the export file, the repayment's receiver was changed to Taylor's member ID, the same as the payer
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: not a member of that group

- **WHEN** the export file has no shared ledgers, and the repayment's receiver was changed to an ID that is not a Brisbane member; or to the personal participant's ID; or it is the payer that was changed
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a member of another group

- **WHEN** the export file has no shared ledgers, and the receiver of Brisbane's repayment was changed to Taylor's member ID in Tokyo
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a former member

- **WHEN** in the export file, the repayment's receiver was changed to the member ID of Blake, who has been removed
- **THEN** this does not break the rules, and what shows is "Replace All Data?"

#### Scenario: a space that is not a group

- **WHEN** in the export file, the space the repayment belongs to was changed to the personal space's ID; or to an ID that is not any group
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: an unsupported currency

- **WHEN** in the export file, the repayment's currency was changed to `XYZ`
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: an invalid date

- **WHEN** in the export file, the repayment's date was changed to `2025-02-30`
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: an archived group

- **WHEN** the phone has Taylor's data with a repayment and exports only after archiving Brisbane, and then this export file is picked
- **THEN** this does not break the rules, and what shows is "Replace All Data?"; after "Replace" is tapped, this repayment is still there

#### Scenario: a shared ledger's repayment recorded under a member this phone does not have

- **WHEN** in the export file, Brisbane is a shared ledger, and its repayment's receiver was changed to an ID that is not a Brisbane member
- **THEN** this does not break the rules, and what shows is "Replace All Data?"

#### Scenario: a shared ledger's repayment must still follow the other rules

- **WHEN** in that export file, the repayment's receiver was changed to be the same as the payer; or the amount was changed to 0
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change


### Requirement: BACKUP-45.2 An export file in which a shared ledger's repayment has a payer or receiver outside the rules for IDs is not written to the local data

IF the payer or the receiver of a shared ledger's repayment in the export file is not an ID as sync's SYNC-451.1 defines it, stored as text (a value that is not text, such as a run of bytes, is not one), THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. BACKUP-31.1 lets a shared ledger's repayments be recorded under any ID because, after events are applied, they can be recorded under IDs that are not members on this phone; but no phone applies a repayment event whose payer or receiver is not such an ID (sync's SYNC-380.1, SYNC-451.1, ADR-0058, ADR-0061), so an export file carrying such a repayment has been altered, or a version from before SYNC-451.1 stored it: once it is written, no phone applies the events sync writes for it (SYNC-427.3), and it disappears from this phone (SYNC-426.1). A repayment with a very long ID is not stopped: another phone's events can bring very long IDs, and a file such a phone exports must import back too (ADR-0025); when the local data has no record of it and the event written for it is too large, sync's SYNC-439.3 applies. Repayments of a group that is not a shared ledger follow BACKUP-31.1: their payer and receiver must be members of that group anyway.

#### Scenario: an empty ID

- **WHEN** in the export file, Brisbane is a shared ledger, and its repayment's receiver was changed to empty text; or it is the payer that was changed
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: not text

- **WHEN** in that export file, the repayment's receiver was changed to a value that is not text (a run of bytes)
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: characters other than visible ASCII characters

- **WHEN** in that export file, the repayment's receiver was changed to Casey's member ID followed by NUL and then `x`, or followed by DEL (U+007F); or the payer was changed to Taylor's member ID followed by a space; or the receiver was changed to `cäsey`; or the receiver was changed to the bytes of the text of Casey's member ID, each byte a visible ASCII character
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a very long ID

- **WHEN** in the export file, Brisbane is a shared ledger, and its repayment's receiver was changed to 70,000 "a" characters; or to `!~`
- **THEN** neither breaks the rules, and what shows is "Replace All Data?"

### Requirement: BACKUP-46.2 An export file in which an expense's or a repayment's own ID is outside the rules for IDs is not written to the local data

IF the own ID of an expense or a repayment in the export file is not an ID as sync's SYNC-451.1 defines it, stored as text (a value that is not text, such as a run of bytes, is not one), THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says: the same for personal expenses and for those of groups that are not shared ledgers and of shared ledgers, the same for those in the trash, and the same when the rest of the file follows the rules and its payments and shares all point at this ID. The IDs this app gives expenses and repayments are all UUIDs it generates itself, and the IDs of records that other phones' events bring are all IDs of this kind too (sync's SYNC-4.5, SYNC-451.1), so an export file carrying such an entry has been altered, or a version from before SYNC-451.1 stored it from another phone's events. Once it is written, the mobile app cannot write events for it, since the record ID in an event must be such an ID (SYNC-4.5, SYNC-451.1): when a shared ledger stores such a repayment, or such an expense that has a store, the step in which sync writes events for it before uploading (SYNC-427.3, SYNC-411.4) cannot save them, that sync ends there without uploading, every later sync does the same, and this shared ledger's events waiting to upload stay on this phone for good. Personal ones and those of groups that are not shared ledgers get stuck too: when the group becomes a shared ledger it becomes a record (SYNC-20.2, SYNC-420.1), this phone's snapshots carry it (SYNC-114.5), and a snapshot with a record ID outside SYNC-451.1 cannot be imported (SYNC-98.10), nor can later changes be written as events; when a personal expense is changed into a shared ledger's expense, the event must be written with this ID too (ledger's LEDGER-57.2). Very long IDs are not stopped, for the same reason as in BACKUP-45.2; when the event written for it is too large, sync's SYNC-439.3 and SYNC-488.1 apply.

#### Scenario: a repayment's ID empty

- **WHEN** the export file is Taylor's data with a repayment, and the repayment's own ID was changed to empty text; or in the export file, Brisbane is a shared ledger, and its repayment's own ID was changed to empty text
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: an expense's ID empty

- **WHEN** the export file is Taylor's data, and the personal expense Coffee run's own ID was changed to empty text, with its payments and shares pointing at the empty ID along with it; or it is Brisbane's Dinner that was changed; or in the export file Brisbane is a shared ledger, and it is its Dinner that was changed
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: not text

- **WHEN** in those export files, the repayment's own ID was changed to a value that is not text (a run of bytes); or it is the own ID of Coffee run or of the shared ledger's Dinner that was changed, with its payments and shares changed along with it
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: those in the trash

- **WHEN** the export file is Taylor's data with a repayment, the repayment is in the trash, and its own ID was changed to empty text; or it is the personal expense Lunch in the trash that was changed, with its payments and shares changed along with it
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: characters other than visible ASCII characters

- **WHEN** in those export files, Coffee run's own ID was changed to `coffee` followed by NUL and then `x`, with its payments and shares changed along with it; or it is the Dinner of Brisbane, not a shared ledger, that was changed, to `din ner`; or the shared ledger's Dinner, to `dînner`; or the repayment of a group that is not a shared ledger, to `payback` followed by DEL (U+007F); or the shared ledger's repayment, to `payback` followed by NUL and then `x`; or the repayment in the trash, to `pay back`; or Coffee run's own ID was changed to the bytes of the text `coffee`, each byte a visible ASCII character, with its payments and shares changed along with it
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a very long ID

- **WHEN** in the export file, Brisbane is a shared ledger, and its repayment's own ID was changed to 70,000 "a" characters; or it is its Dinner's own ID that was changed, with its payments and shares changed along with it; or Coffee run's own ID was changed to `!~`, with its payments and shares changed along with it
- **THEN** none of these breaks the rules, and what shows is "Replace All Data?"

### Requirement: BACKUP-49.2 An export file in which a category's ID is outside the rules for IDs is not written to the local data

IF the ID of any category in the export file is not an ID as sync's SYNC-451.1 defines it, stored as text (a value that is not text, such as a run of bytes, is not one, even when every byte is a visible ASCII character), THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says: every category in the file is looked at, personal ones and those of groups that are not shared ledgers, of shared ledgers and of read-only copies all counting, Uncategorized and archived categories too; the same when no expense points at it. The IDs this app gives categories are all UUIDs it generates itself, and a shared ledger's categories come from records SYNC-451.1 has checked, so an export file carrying such an ID has been altered, or a version from before SYNC-451.1 stored it. Once it is written, when its group becomes a shared ledger, the category becomes a record, and this ID is the record's ID and also the ID an expense's category writes (sync's SYNC-20.2, SYNC-420.1): the events this phone writes for it cannot be saved, and it cannot make a snapshot of this shared ledger (SYNC-451.1, SYNC-98.10), so no phone can join this shared ledger from it. Every category is looked at, not only the group's own: no rule requires an expense's category to be in its own space, so a group's expense can point at a personal category, and when this group becomes a shared ledger, that expense's record writes that category's ID; when this phone makes a shared ledger's snapshot, its Uncategorized is also read from the categories stored locally, not from records. A category's ID need not be a UUID, unlike those of groups and members (BACKUP-50.1): a shared ledger's categories can come from other phones' events, whose record IDs need only follow SYNC-451.1, and a file such a phone exports must import back too (ADR-0025).

#### Scenario: a category's ID

- **WHEN** the export file is Taylor's data, and Brisbane has an extra category Fuel whose ID is `cat-fuel` followed by NUL and then `x`; or the extra one is the archived category Fuel; or the ID of the archived Tokyo's Uncategorized was changed to `cat-nöne`
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a category ID stored as bytes

- **WHEN** in that export file, Brisbane has an extra category Fuel whose ID is the bytes of the text `cat-fuel`, each byte a visible ASCII character
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a category of another space

- **WHEN** that export file has an extra personal category Fuel whose ID is `cat-fuel` followed by NUL and then `x`, and Brisbane's Dinner has it as its category; or Brisbane is a shared ledger with an extra category Fuel, whose ID is `cat-fuel` followed by NUL and then `x`; or Brisbane is a read-only copy with the same extra category
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: IDs within the rules

- **WHEN** the export file is Taylor's data, and Brisbane has an extra category Fuel, or an extra archived category Fuel, whose ID is `!~` or a UUID; or the ID of the archived Tokyo's Uncategorized was changed to `!~` or a UUID; or the file has an extra personal category Fuel whose ID is `!~` or a UUID, and Brisbane's Dinner has it as its category; or Brisbane is a shared ledger or a read-only copy, and the ID of its extra category Fuel is `!~`
- **THEN** none of these breaks the rules, and what shows is "Replace All Data?"

### Requirement: BACKUP-50.1 An export file in which a group's or a member's ID is not a UUID is not written to the local data

IF a group's own ID or a member's ID in the export file is not text stored as a lowercase version 4 UUID, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. Every group counts: the same for those that are not shared ledgers, shared ledgers and read-only copies, archived ones too; the members are every member of every group, you and former members included; the same when no expense or repayment points at them. A lowercase version 4 UUID is what sync's SYNC-467.1 defines as one; a run of bytes is not text, even when those bytes are the text of such a UUID. The IDs this app gives groups and members are all such UUIDs it generates itself (groups' GROUPS-9.1, GROUPS-32.1, sharing's SHARING-196.2), and the members that other phones' events and snapshots bring were also generated by this app on other phones; the API accepts only such group IDs (sync's SYNC-48.1), a phone asking to join accepts only a card in which every member's ID is such a UUID (sharing's SHARING-95.2), an approving phone ignores a request whose member ID is not one (SHARING-191.3), and no phone applies events or snapshots whose group or member IDs are not (sync's SYNC-467.1). So an export file carrying such an ID has been altered, or a shared ledger of a version from before SYNC-467.1 applied events or snapshots this app did not write: those events and snapshots could carry any member ID that followed SYNC-451.1, and such a phone's own export file is not written to the local data either, by this requirement. If it were written to the local data, the API would not accept such a group's ID when the group became a shared ledger; in a shared ledger with such a member, no phone could use the invites this phone creates. IDs in the records shared ledgers store are looked at by BACKUP-48.5 and BACKUP-55.1, not by this requirement.

#### Scenario: a member's ID

- **WHEN** the export file is Taylor's data, and Brisbane has an extra member Dana, whose ID is `dana` followed by NUL and then `x`; or empty text; or `dana`; or `!~`; or the uppercase `9B2F6C1E-8D47-4F3A-B1C5-2E7D90A4F6B8`; or the version 1 `9b2f6c1e-8d47-1f3a-b1c5-2e7d90a4f6b8`; or `9b2f6c1e-8d47-4f3a-c1c5-2e7d90a4f6b8`, with the wrong variant; or `9b2f6c1e8d474f3ab1c52e7d90a4f6b8`, with no hyphens; or `9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8` followed by a newline; or `x9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8`, with an extra `x` in front; or the extra one is the former member Dana, with the ID `da na`, or `!~`
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a UUID stored as bytes

- **WHEN** in that export file, Dana's ID is the bytes of the text `9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8`; or the archived Tokyo's ID is the bytes of this text, with its members and categories changed along with it
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a group's ID

- **WHEN** in that export file, the archived Tokyo's ID was changed to `tokyo` followed by DEL (U+007F), or to `!~`, with its members and categories changed along with it
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: shared ledgers and read-only copies

- **WHEN** in the export file, Brisbane is a shared ledger with an extra member Dana, whose ID is `!~`, and Dana has no member record; or Brisbane is a read-only copy with the same extra Dana; or the shared ledger Brisbane's ID was changed to `!~`, with every group ID pointing at it changed along with it
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: IDs within the rules

- **WHEN** the export file is Taylor's data, and the ID of Dana or of the former member Dana is `9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8`; or the archived Tokyo's ID was changed to this UUID, with its members and categories changed along with it; or Brisbane is a shared ledger with an extra Dana whose ID is this UUID
- **THEN** none of these breaks the rules, and what shows is "Replace All Data?"

### Requirement: BACKUP-51.1 An export file in which the local identity's user ID is not a UUID is not written to the local data

IF the local identity's user ID in the export file is not text stored as a lowercase version 4 UUID (of the kind BACKUP-50.1 describes), THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. The user ID this app gives when it creates the local identity is such a UUID (shell's SHELL-2.1), and moving to a new phone and importing only carry it over as it is, so an export file carrying any other user ID has been altered. Once it is written to the local data, this ID goes into what this phone sends: when the phone approves the first request, and when it finishes moving to a new phone, the ID is written into its record in the roster (sharing's SHARING-196.2, SHARING-353.1), and when the user ID a roster record represents is not such a UUID, no phone applies that event (sync's SYNC-467.1), so the approval and the move cannot be done; when it asks to join a shared ledger, the request carries this ID (SHARING-135.2), and an approving phone ignores a request whose user ID is not such a UUID (SHARING-191.3). The IDs of the personal space and the personal participant are not looked at by this requirement: they never go into events or requests.

#### Scenario: user ID

- **WHEN** the export file is Taylor's data, and the local identity's user ID was changed to `!~`; or `user-taylor`; or empty text; or the uppercase `9B2F6C1E-8D47-4F3A-B1C5-2E7D90A4F6B8`; or `x9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8`, with an extra `x` in front; or the bytes of the text of Taylor's original user ID. Every place that records the original user ID is changed along with it: the member representing Taylor in each group, and the categories Taylor created
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a user ID within the rules

- **WHEN** the export file is Taylor's data, and the local identity's user ID was changed to `9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8`, every place that records the original user ID being changed along with it
- **THEN** this does not break the rules, and what shows is "Replace All Data?"

### Requirement: BACKUP-52.3 An export file in which an ID that group expenses and shared ledgers' events take from the local data is outside the rules for IDs is not written to the local data

IF any one of the IDs below in the export file is not an ID as sync's SYNC-451.1 defines it, stored as text (a value that is not text, such as a run of bytes, is not one, even when every byte is a visible ASCII character), THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. These IDs are: every ID that the saved split of every expense of every group (ledger's LEDGER-287.5) is recorded under, that is, the people in every row storing the split: By percentage's percentages, By amount's amounts, the people sharing the Left over and their percentages, and the people By item's items are for; groups that are not shared ledgers, shared ledgers and read-only copies all count, the expenses of archived groups and those in the trash too, and rows not used too: those the Left over split does not use (BACKUP-35.2), and those the saved split does not use, left by an earlier split; the IDs that the payments and shares of every expense of shared ledgers and read-only copies, those in the trash included, are recorded under; the own money changes this phone records (sync's SYNC-129.1, SYNC-424.2), that is, the IDs in the money unit it last wrote for an expense or a repayment: the participants of the payments and shares, the people in the split (the people sharing, the people of each row and the people sharing what is left), and the payer and receiver of a repayment; and the device ID this phone uses in each shared ledger and read-only copy (sync's SYNC-4.5 has the same rules for device IDs as SYNC-451.1). The money unit of an own money change that is not JSON is BACKUP-58.1's. A part of that money unit that cannot be read—a part that is missing or of the wrong shape—does not affect the other parts, and, as in BACKUP-48.5, only the IDs that can be found are looked at. These IDs need not be UUIDs: a shared ledger's expenses can be recorded under any ID that follows SYNC-451.1 and that other phones' events bring (BACKUP-16.8, ADR-0021), and a file such a phone exports must import back too (ADR-0025). They all go into the events this phone writes: each event's stamp carries the device ID the phone uses in that shared ledger (SYNC-4.5); when a split not yet sent is written as an event, the event carries the people in the saved split and the people sharing (SYNC-437.3); what the event Use Mine writes carries is the own money change (SYNC-132.1, SYNC-425.1). The mobile app cannot write an event carrying such an ID (SYNC-451.1): for one written during a sync, that sync ends there without uploading, and every later sync does the same, as BACKUP-46.2 says; the user's changes cannot be saved. The splits of groups that are not shared ledgers are looked at by this requirement too: when such a group becomes a shared ledger, its saved splits stay as they are and from then on are a shared ledger's splits, so this phone's export file could then not be imported back, by this requirement. So an export file carrying such an ID has been altered, or a version from before SYNC-451.1 stored it. Expenses of groups that are not shared ledgers and personal expenses follow BACKUP-16.8: their payments and shares must be recorded under that group's members (BACKUP-50.1) or the personal participant anyway; personal expenses' splits are not looked at by this requirement: personal expenses do not sync; the payer and receiver of a shared ledger's repayment follow BACKUP-45.2.

#### Scenario: payments and shares

- **WHEN** the export file is the data of Taylor's phone, Brisbane is a shared ledger, and it has Dinner, recorded before it became a shared ledger: paid by Casey, split between Taylor, Casey and Blake; Casey's ID in Dinner's payments and shares was all changed to Casey's member ID followed by NUL and then `x`; or only the payer was changed to empty text; or only Casey's share was changed to `cäsey`
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: in the trash, and in a read-only copy

- **WHEN** the export file is the data of Taylor's phone, Brisbane is a shared ledger, and it has Dinner, recorded before it became a shared ledger: paid by Casey, split between Taylor, Casey and Blake; Casey's ID in Dinner's payments and shares was all changed to Casey's member ID followed by NUL and then `x`, or only the payer was changed to empty text, or only Casey's share was changed to `cäsey`; and besides, Dinner is in the trash; or Brisbane is a read-only copy
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: the people in a saved split

- **WHEN** in that export file, Dinner's saved split was changed to By percentage, Taylor 34, Casey 33 and Blake 33, and Casey's ID in the payments, shares and percentages was all changed to `casey` followed by a space; or Dinner's saved split was changed to By amount, with the Left over In proportion, and with one more person sharing the Left over saved, whose ID is `da na`, not a person sharing Dinner
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: own money changes

- **WHEN** that export file also has a repayment of 20.00 USD from Taylor to Casey, recorded on New Repayment; in the own money change this phone records for this repayment, the receiver was changed to Casey's member ID followed by NUL and then `x`; or an own money change for Dinner is also recorded, whose content is the money unit of Dinner's record, except that Casey's ID is followed by NUL and then `x`; or whose content is the money unit of Dinner's record, with the payments and shares within the rules, also carrying an Equally split whose person sharing is `da na`
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: device ID

- **WHEN** the export file is the data of Taylor's phone, Brisbane is a shared ledger, and the device ID this phone uses in Brisbane was changed to `phone a`; or to empty text
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: the split of a group that is not a shared ledger

- **WHEN** the export file is Taylor's data, and Brisbane is not a shared ledger; Dinner's saved split was changed to By amount, with the Left over In proportion, and with one more person sharing the Left over saved, whose ID is `da na`, not a person sharing Dinner; or Dinner's saved split is Equally, and a percentage left by an earlier By percentage, recorded under `da na`, is also saved
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change; with the same changes, except that the ID is `!~`, what shows is "Replace All Data?"

#### Scenario: IDs within the rules

- **WHEN** the export file is the data of Taylor's phone, Brisbane is a shared ledger, and it has Dinner, recorded before it became a shared ledger: paid by Casey, split between Taylor, Casey and Blake; Casey's ID in Dinner's payments and shares was all changed to `!~`, and Brisbane has no member with this ID; or the content of the own money change for Dinner is the JSON `{}`; or the device ID this phone uses in Brisbane is `phone-a`
- **THEN** none of these breaks the rules, and what shows is "Replace All Data?"

### Requirement: BACKUP-53.2 An export file in which a column stores a value not of its declared type is not written to the local data

IF a column of any table in the export file stores a value not of its declared type, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says: a column declared as text (TEXT) stores text, one declared as integer (INTEGER) stores integers, and one declared as real (REAL) stores reals; a column that may be empty being empty (NULL) does not count. Every such column of every table is looked at, such as an expense's title, amount and order in the trash, the names and colors of groups, members and categories, and the records, clock, cursor and key epochs the sync data stores. A value is looked at as SQLite stores it after converting it to the column's type: a number stored in a text column becomes text, the text "12" and the real 12.0 stored in an integer column become integers, and an integer stored in a real column becomes a real, all of which follow the rules; bytes, text that cannot be converted to a number and reals with a fractional part are stored as they are, and do not follow the rules. The database's own constraints do not always stop such values (BACKUP-16.8): for example, `CHECK (trashOrder > 0)` lets text and bytes through, because SQLite sorts them after every number. What this app stores in each column is always of its declared type, so such an export file has been altered. If it were written to the local data, screens, forms and sync would read values not of the types they expect: for example, for an expense whose title is a run of bytes, its card would not show that text, and its Edit Expense could not save as usual; when the milliseconds of sync's clock are text, this phone's later stamps would keep that text (sync's SYNC-4.5), and no change to any shared ledger could be saved; when a shared ledger's cursor and key epoch are text, sync's requests and key lookups would carry them.

#### Scenario: an expense's title

- **WHEN** the export file is Taylor's data, and Coffee run's title was changed to the bytes of the text "Coffee run"
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: other text columns

- **WHEN** in that export file, Coffee run's note was changed to the bytes of the text "Oat milk"; or Brisbane's name, Casey's name or the category Gym's name was changed to the bytes of the same text; or the export file is the data of Taylor's phone, Brisbane is a shared ledger, and Dinner's record was changed to the bytes of the same JSON; or in any text column of any table that has data, every row was changed to the bytes of its value
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: number columns

- **WHEN** in that export file, the milliseconds of sync's clock were changed to the text `soon`; or Brisbane's key epoch was changed to 1.5; or the order of Lunch in the trash was changed to a run of bytes; or in any integer or real column of any table that has data, every row was changed to the text of its value followed by a space and then `soon`
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: values that follow the rules after SQLite converts them

- **WHEN** the export file is Taylor's data, and Coffee run's title was changed to the number 123, which SQLite stores as the text "123"; or Coffee run's note is the text "Oat milk"; or the export file is the data of Taylor's phone, Brisbane is a shared ledger, and the counter of sync's clock was changed to the text of its value, which SQLite stores as an integer
- **THEN** none of these breaks the rules, and what shows is "Replace All Data?"

### Requirement: BACKUP-54.2 An export file whose names, titles or notes carry control characters is not written to the local data

IF any piece of the following text in the export file carries control characters (U+0000 to U+001F, U+007F to U+009F), THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says, except that an expense's note may carry newlines (U+000A) and tabs (U+0009): each expense's title, note, category name at saving, store name and address, and the name of each By item item (ledger's LEDGER-287.5); the name of each category, each group and each member; the local identity's name; the name this phone's join requests store (sharing): a request not yet delivered is sent again with it later, and the join form carries it when a choice has to be made again (sharing's SHARING-225.2), neither of which passes through shell's SHELL-76.1, and no phone can understand a request whose name carries these characters (SHARING-191.3). Those of every space are looked at: the same for personal ones and those of groups that are not shared ledgers, of shared ledgers and of read-only copies, and expenses in the trash, archived groups and categories, and former members count too. They are the characters sync's SYNC-468.1 does not accept. Unpaired surrogates, which that requirement does not accept either, can be stored in these columns only as text that is not UTF-8, which BACKUP-63.1 does not accept. Any other character is allowed, such as the line separator (U+2028) and emoji. This app removes these characters as text is entered (shell's SHELL-76.1), and no phone applies events or snapshots carrying them (SYNC-468.1), so an export file carrying such text has been altered. If it were written to the local data, this phone itself would not apply the events it writes for this text, and that change could not be saved (sync's SYNC-21.1): when the group becomes a shared ledger (SYNC-20.2), or when a personal expense is changed into a shared ledger's expense (ledger's LEDGER-57.2); on iOS, text carrying NUL is stored only up to the NUL (ADR-0061). This requirement looks only at these columns: other text columns, such as the group name on the card of a received invite and the contents of events not applied, store text that other phones gave, and do not follow this requirement; the name of a personal expense's item is looked at in the same way by BACKUP-113.1.

#### Scenario: an expense's title

- **WHEN** the export file is Taylor's data, and the personal expense Coffee run's title was changed to `Coffee` followed by NUL (U+0000) and then ` run`; or `Coffee run` followed by a newline; or by a tab; or by a carriage return (U+000D); or by DEL (U+007F); or by U+0085
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a note

- **WHEN** in that export file, Coffee run's note was changed to `Oat milk` followed by a carriage return and a newline and then `No sugar`; or to one carrying NUL; or to one carrying U+001B
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: an expense's other text

- **WHEN** in that export file, Coffee run's category name at saving was changed to `Food` followed by NUL; or its store name was changed to `Star` followed by a tab and then `bucks`; or its store name is "Starbucks" and the address was changed to two lines with a newline between them; or the name of the first item of the By item Dinner was changed to `Wine` followed by NUL
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: categories, groups, members and your name

- **WHEN** in that export file, the category Gym's name was changed to `Gy` followed by a newline and then `m`; or Brisbane's name was changed to `Bris` followed by NUL and then `bane`; or the archived Tokyo's name carries a tab; or Casey's name was changed to `Casey` followed by DEL; or the former member Blake's name carries NUL; or the local identity's name was changed to `Taylor` followed by U+0085
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a join request's name

- **WHEN** the export file is Taylor's data, with an extra join request for which a choice has to be made again, with the stored name `Taylor` followed by NUL; or `Taylor` followed by a newline
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change; when the name is "Taylor", what shows is "Replace All Data?"

#### Scenario: the trash, shared ledgers and read-only copies

- **WHEN** in that export file, the title of the expense in the trash carries NUL; or in the export file Brisbane is a shared ledger, and Dinner's stored title carries NUL, with its record unchanged; or Brisbane is a read-only copy, and Casey's stored name carries a newline, with Casey's record unchanged
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: newlines and tabs in a note

- **WHEN** the export file is Taylor's data, and Coffee run's note is `Oat milk` followed by a newline and then `No sugar`, followed by a tab and then `please`
- **THEN** this does not break the rules, and what shows is "Replace All Data?"

#### Scenario: other characters

- **WHEN** the export file is Taylor's data, and Coffee run's title is "晚餐 🍜"; or `Coffee` followed by a line separator (U+2028) and then `run`; or Casey's name is "Zoë" followed by a no-break space (U+00A0) and then "K."
- **THEN** none of these breaks the rules, and what shows is "Replace All Data?"

### Requirement: BACKUP-55.1 An export file in which, in the records a shared ledger stores, a group's or member's ID, or the member ID or user ID a roster represents, is not a UUID, or text carries control characters is not written to the local data

IF, among the records a shared ledger in the export file stores (sync, ADR-0025), the ID of a group or member record, or the member ID or user ID a roster record represents, does not follow sync's SYNC-467.1, or the text in the values of a record's units does not follow SYNC-468.1, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. The records looked at and the way they are looked at are the same as in BACKUP-48.5; when the content is not what that kind of record should be, only the IDs and text that can be found are looked at, and values that are not text are not looked at by this requirement. The text in units' values is all looked at by SYNC-468.1: values that are text themselves and text inside values, such as an expense's category name at saving, store name and address, and the name of each row of a split, all count; a record's JSON can write unpaired surrogates, so they are not accepted either. In the own money change for an expense that this phone records (sync's SYNC-14.2), the name of each row of the split is also looked at by SYNC-468.1: it becomes an event when the user chooses Use Mine (SYNC-132.1). No phone applies such events and snapshots (SYNC-467.1, SYNC-468.1), so an export file carrying such records has been altered. If it were written to the local data, this phone could not make a snapshot of this shared ledger, and no newly joined phone could get a snapshot from it (SYNC-98.10); when it changed that record, a change carrying such an ID or text could not be saved either (SYNC-21.1).

#### Scenario: a member record's ID

- **WHEN** in the export file, Brisbane is a shared ledger; the file also has an extra member record whose content is the same as Casey's record, except that the ID column and the ID the content writes are both `dana`; or both `!~`; or both the uppercase `D4A1B2C3-0E5F-4A6B-9C7D-8E9F0A1B2C3D`; or both the version 1 `d4a1b2c3-0e5f-1a6b-9c7d-8e9f0a1b2c3d`
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: only the ID column, or only the ID the content writes

- **WHEN** in the export file, Brisbane is a shared ledger; the file also has an extra member record whose content is the same as Casey's record, except that its ID column is `dana`, and the ID its content writes is `d4a1b2c3-0e5f-4a6b-9c7d-8e9f0a1b2c3d`; or the other way round
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a group record's ID

- **WHEN** in the export file, Brisbane is a shared ledger; the file has an extra record of the kind group, named "Tokyo", with the ID `tokyo`
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: two record kinds

- **WHEN** in the export file, Brisbane is a shared ledger; the file has an extra record whose ID is `dana`, the kind stored beside the ID column is category, and the kind the content writes is member; or the other way round, the kind stored beside it is member, and the content is a category whose ID is written as `dana`
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: text in records

- **WHEN** in the export file, Brisbane is a shared ledger with Lunch, added by another phone; in Lunch's record, the title was changed to `Lun` followed by NUL and then `ch`, with the stored expense unchanged; or the title was changed to `Lunch` followed by an unpaired U+D800; or its note was changed to one carrying a carriage return; or its category name at saving was changed to `Food` followed by NUL; or its store was changed to have only the store name `Star` followed by a tab and then `bucks`; or the store name is "Starbucks" and the address was changed to `No. 7` followed by a newline and then `Xinyi Road`; or its money unit was changed to carry a By item split whose first row's name is `Wine` followed by NUL; or the name in Casey's record was changed to `Casey` followed by a newline; or the name in the group's record carries U+0085; or the name in the category Fuel's record carries a tab
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: roster records

- **WHEN** in the export file, Brisbane is a shared ledger, and has an extra roster record `phone-b`, representing Casey's member ID and the user ID `user-b`; or representing the member ID `casey` and a user ID that is a UUID; or the roster record follows the rules, and in the received result stored beside it, the user ID is `user-b`
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change; when it represents Casey's member ID and a user ID that is a UUID, what shows is "Replace All Data?"

#### Scenario: received results and read-only copies

- **WHEN** in the export file, Brisbane is a shared ledger with Lunch, added by another phone; Lunch's record follows the rules, and in the received result stored beside it, the title carries NUL; or Brisbane is a read-only copy, and the title in Lunch's record carries NUL; or Brisbane is a read-only copy with an extra member record whose content is the same as Casey's record, except that the ID column and the ID the content writes are both `dana`
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: own money changes

- **WHEN** in the export file, Brisbane is a shared ledger, and this phone records an own money change for Dinner, whose split is By item; the name of the first row of that change's split was changed to `Wine` followed by NUL
- **THEN** "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: records within the rules

- **WHEN** in the export file, Brisbane is a shared ledger with Lunch, added by another phone; the file has an extra member record whose content is the same as Casey's record, except that its ID column and the ID its content writes are both `d4a1b2c3-0e5f-4a6b-9c7d-8e9f0a1b2c3d`; or the note in Lunch's record is two lines with a newline between them; or its title is "晚餐 🍜"; or there is an extra expense record whose ID is `!~`, with the rest the same as Lunch's record
- **THEN** none of these breaks the rules, and what shows is "Replace All Data?"

#### Scenario: a record of the wrong shape

- **WHEN** in the export file, Brisbane is a shared ledger with Lunch, added by another phone; there is an extra expense record whose ID is `b0000000-0000-4000-8000-0000000000aa`, the rest the same as Lunch's record, except that the value of the title unit is the number 7
- **THEN** this does not break this requirement, and what shows is "Replace All Data?"

### Requirement: BACKUP-56.2 An export file in which a category's chosen icon breaks the rules is not written to the local data

IF a category's chosen icon in the export file (categories' CATEGORIES-68.2) is empty text or carries control characters (U+0000 to U+001F, U+007F to U+009F), or, among the records a shared ledger in the export file stores (sync, ADR-0025), the icon in the units of a category record is text that sync's SYNC-469.1 does not accept, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. A category with no chosen icon follows the rules, and so does a chosen icon the app does not offer (CATEGORIES-65.1): the icon is not compared with the 40 icons, because another version of the app may have saved it. The categories of every space are looked at, as BACKUP-54.2 looks at their names: personal ones and those of groups that are not shared ledgers, of shared ledgers and of read-only copies, and archived categories and the categories of archived groups count too. Unpaired surrogates can be stored in a category's chosen icon only as text that is not UTF-8, which BACKUP-63.1 does not accept. The records looked at and the way they are looked at are the same as in BACKUP-55.1; an icon in a record that is not text, such as a number, is not looked at by this requirement. This app saves only the icons it offers (CATEGORIES-66.3), and no phone applies an event or a snapshot whose icon SYNC-469.1 does not accept, so an export file carrying such an icon has been altered. If it were written to the local data, the category's group could not become a shared ledger, because this phone itself would not apply the icon it records for the category (sync's SYNC-473.1, SYNC-21.1); a phone in a shared ledger could not make a snapshot of it (SYNC-98.10); and on iOS, text carrying NUL is stored only up to the NUL (ADR-0061), so the phone would hold another icon than the file does.

#### Scenario: control characters

- **WHEN** the export file is Taylor's data, and the chosen icon of the personal category Gym was changed to 🎮 followed by NUL (U+0000); or followed by a newline; or by a tab; or by DEL (U+007F); or by U+0085; or to NUL followed by 🎮
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: empty text

- **WHEN** in that export file, Gym's chosen icon was changed to empty text
- **THEN** "Unable to Import Data" shows, and the local data does not change

#### Scenario: every space

- **WHEN** in that export file, the chosen icon of Brisbane's category Flights was changed to ✈️ followed by NUL; or that of the archived personal category Travel; or that of the Shopping of the archived group Tokyo
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: a shared ledger's category and a read-only copy's

- **WHEN** in the export file, Brisbane is a shared ledger, or a read-only copy, and the chosen icon of its category Flights was changed to ✈️ followed by NUL, with Flights's record unchanged
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: icons within the rules

- **WHEN** in that export file, Gym has no chosen icon; or its chosen icon is 🎮; or 🦖, which the app does not offer; or `abc`
- **THEN** none of these breaks the rules, and what shows is "Replace All Data?"

#### Scenario: icons in records

- **WHEN** in the export file, Brisbane is a shared ledger whose category Flights was given the icon ✈️; in Flights's record the icon was changed to ✈️ followed by NUL, with the stored category unchanged; or to empty text; or to ✈️ followed by an unpaired U+D83C
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: received results and read-only copies

- **WHEN** Flights's record follows the rules, and in the received result stored beside it, the icon is ✈️ followed by NUL; or Brisbane is a read-only copy, and the icon in Flights's record is ✈️ followed by NUL
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: a record with no matching category, and two record kinds

- **WHEN** the file has an extra category record like Flights's under the ID `c0000000-0000-4000-8000-0000000000aa`, which no category has, and its icon is ✈️ followed by NUL; or the kind stored beside that record's ID column is member, and its content is that category's; or, in Flights's own record, the kind the content writes was changed to member, and the icon in its units is ✈️ followed by NUL
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change; when the extra category record's icon is ✈️, what shows is "Replace All Data?"

#### Scenario: records within the rules

- **WHEN** the icon in Flights's record is ✈️; or 🦖; or empty (no chosen icon); or the number 7, which is not text
- **THEN** none of these breaks this requirement, and what shows is "Replace All Data?"

### Requirement: BACKUP-134.2 An export file in which a member's account breaks the rules is not written to the local data

IF, among the records a shared ledger in the export file stores (sync, ADR-0025), the account in the units of a member record has no value or one that sync's SYNC-585.1 does not accept, or has no stamp or one that does not follow SYNC-4.5's rules for stamps, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. The records looked at and the way they are looked at are the same as in BACKUP-48.5, and a value that is neither null nor an object is looked at too. A member record without an account follows the rules. Whether any account has the code, and whether the time is still to come, is not looked at. No phone applies an event or a snapshot whose account SYNC-585.1 does not accept, and the mobile app writes every account with its value and its stamp, so an export file carrying one of these has been altered. If it were written to the local data, this phone could not make a snapshot of this shared ledger (SYNC-98.10). A missing stamp breaks this requirement, though not BACKUP-48.5, because each sync reads this one of the phone's own member, whether or not anybody changes it (SYNC-588.1), and could not go on to its upload. The events this phone uploads are looked at by BACKUP-87.1.

#### Scenario: accounts in records

- **WHEN** in the export file, Brisbane is a shared ledger, and Casey's record carries an account, which was changed to an empty object; to the number 7; to a code alone, as text; to an account without its time, or with the entry `provider` as well; to one whose code has 63 characters, or capitals; or to one whose time is −1, 1.5 or 9007199254740992
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: an account without its value or its stamp

- **WHEN** Casey's record carries an account that follows the rules, from which its value was taken out; or its stamp, with a code and a time as the value, or with null; or in whose stamp the device ID was changed to `phone a`; or the account in the units was changed to null
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: received results and read-only copies

- **WHEN** Casey's record follows the rules, and in the received result stored beside it, the account is an empty object, or has no stamp; or Brisbane is a read-only copy, and the account in Casey's record is an empty object
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: a record with no matching member, and two record kinds

- **WHEN** the file has an extra member record like Casey's under the ID `d4a1b2c3-0e5f-4a6b-9c7d-8e9f0a1b2c3d`, which no member has, and its account is an empty object; or the kind stored beside that record's ID column is category, and its content is that member's; or, in Casey's own record, the kind the content writes was changed to category, and the account in its units is an empty object
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: accounts within the rules

- **WHEN** the account in Casey's record is one of a code of 64 lowercase hexadecimal characters with the time 0 or 9007199254740991; or null; or Casey's record has none; or an event waiting to upload carries nothing but such an account of a member
- **THEN** none of these breaks the rules, and what shows is "Replace All Data?"

### Requirement: BACKUP-135.1 An export file in which the record of a member or a roster record is not whole is not written to the local data

IF, among the records a shared ledger in the export file stores (sync, ADR-0025), one whose kind, as stored beside its ID column, is member or roster is not whole, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. A record is whole when its content is an object that has exactly the ID and the kind stored beside it and its units, no tombstone among them, and its units are what a snapshot may hold for a record of that kind (sync's SYNC-98.10): at least one unit, only units that this kind of record has, and each of them with exactly a value that sync accepts for it and a stamp. The record of a member that a group in the file has also needs both the name and whether it is removed from the group, because the mobile app stores a member only once it has the two. The received result stored beside such a record is looked at in the same way, except that a member's may lack one of those two, and one that says that nothing has been received yet breaks no rule. The records of a read-only copy are looked at too, and so is a member's record that no member matches. The shape of records of other kinds is not looked at here: BACKUP-48.5 says what is. A sync reads the records of the phone's own member and of the roster, and can change the first, although nobody changes anything (SYNC-588.1, SYNC-589.1). One that is not whole can end each sync with an error, before its upload or while it applies what it has downloaded, and what is changed on this phone would then never reach the others. The mobile app writes only whole ones, and a snapshot brings no other (SYNC-98.10), so an export file with one that is not has been altered.

#### Scenario: the record of a member

- **WHEN** in the export file, Brisbane is a shared ledger, and the content of Casey's record was changed to null, or to an object with nothing in it; or its units were taken out, or are an empty object; or its name has no stamp, or no value, or the number 7 as its value; or the name, or whether Casey is removed, was taken out; or the ID or the kind it writes is another one; or it has a tombstone; or it has one more unit, `more`, with a value and a stamp
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a roster record

- **WHEN** the file has a roster record of the device ID `phone-b`, which represents Casey, and its content was changed to null; or its unit was taken out; or its unit has no stamp, or no value
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: a received result, a read-only copy, and a record with no matching member

- **WHEN** Casey's record is whole, and the record in the received result stored beside it has no units; or Brisbane is a read-only copy, and the units of Casey's record were taken out; or the file has an extra record like Casey's under the ID `d4a1b2c3-0e5f-4a6b-9c7d-8e9f0a1b2c3d`, which no member has, and its units were taken out
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: whole records

- **WHEN** the file has a roster record of `phone-b` that represents Casey, or no one; or an extra record of the ID `d4a1b2c3-0e5f-4a6b-9c7d-8e9f0a1b2c3d`, which no member has, with only an account; or beside Casey's record, a received result that says that nothing has been received yet, or one like the record
- **THEN** none of these breaks the rules, and what shows is "Replace All Data?"

### Requirement: BACKUP-105.1 An export file in which a store's short address breaks the rules is not written to the local data

IF the store of an expense in the export file has a short address (ledger's LEDGER-483.1) that is empty, that carries control characters (U+0000 to U+001F, U+007F to U+009F), or that stands beside no address, or, among the records a shared ledger in the export file stores (sync, ADR-0025), a store has a short address whose text sync's SYNC-468.1 does not accept, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says. A store with no short address follows the rules. The expenses of every space are looked at, those in the trash too, as BACKUP-54.2 looks at their text. The records are looked at as BACKUP-55.1 says, a short address for its characters only, as their other text is: this requirement does not look at whether one in a record is empty or stands beside no address.

#### Scenario: an expense's short address

- **WHEN** in the export file, Coffee run's store is Starbucks with the address "No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110", and its short address was changed to empty text; or to `No. 7` followed by NUL (U+0000); or by a newline; or by a tab; or by DEL (U+007F); or by U+0085
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: no address

- **WHEN** in the export file, Coffee run's store has only the store name "Starbucks" and the short address "No. 7 Xinyi Rd Sec 5, Xinyi District"
- **THEN** "Unable to Import Data" shows, and the local data does not change

#### Scenario: the trash and shared ledgers

- **WHEN** in the export file, the store of the expense in the trash is Starbucks with the address "No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110", and its short address is `No. 7` followed by a newline; or in the export file Brisbane is a shared ledger, and Dinner's stored store is that one, with its record unchanged
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change

#### Scenario: short addresses within the rules

- **WHEN** in the export file, Coffee run's store is Starbucks with the address "No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110", and its short address is "No. 7 Xinyi Rd Sec 5, Xinyi District"; or "信義區 信義路五段7號"; or it has none
- **THEN** none of these breaks the rules, and what shows is "Replace All Data?"

#### Scenario: a short address in a record

- **WHEN** in the export file, Brisbane is a shared ledger, and in the record of its expense Lunch, whose store is Starbucks with the address "No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110" and the short address "No. 7 Xinyi Rd Sec 5, Xinyi District", the short address was changed to `No. 7` followed by NUL, with the stored expense unchanged; or to `No. 7` followed by an unpaired U+D83C
- **THEN** in each case, "Unable to Import Data" shows, and the local data does not change; when the record is not changed, what shows is "Replace All Data?"

### Requirement: BACKUP-57.1 The export file carries each category's chosen icon, and after an import the chosen icons are the export file's

The mobile app SHALL carry each category's chosen icon (categories' CATEGORIES-68.2) in the export file with its category (BACKUP-3.1), for the categories of every space, an icon the app does not offer included (CATEGORIES-65.1), and after an import (BACKUP-13.5) each category's chosen icon is the one the export file holds: a category with no chosen icon in the export file has none after the import.

#### Scenario: Taylor's data with chosen icons

- **WHEN** the phone has Taylor's data, in which the personal category Gym was given 🎮 and Brisbane's Flights ✈️; "Export Data" is tapped, and the export file is picked on a phone opening the app for the first time, where "Replace" is tapped
- **THEN** on that phone, Gym's "Edit Category" has "Select icon 🎮" marked as selected, the "Edit Category" of Brisbane's Flights has "Select icon ✈️", and Shopping's has "Automatic icon"

#### Scenario: the phone's own icons are replaced

- **WHEN** Taylor's data is exported, then Gym is given 🎵 and Shopping 🏨 on the phone, and the export file is imported on it
- **THEN** the "Edit Category" of Gym and that of Shopping each have "Automatic icon" marked as selected

### Requirement: BACKUP-32.1 The export file carries whether each repayment is in the trash and its last modified time

The mobile app SHALL make the export file carry whether each repayment is in the trash, its last modified time (ledger's LEDGER-350.3), and the place of repayments in the trash on Deleted Expenses (ledger's LEDGER-379.1), all the same after the import as at the export (BACKUP-13.5, BACKUP-30.1): a repayment in the trash is still on its group's Deleted Expenses, is not counted in net balances, and can be restored; a changed repayment is as it is after the change. A repayment in the trash is a repayment too: when it breaks the rules of BACKUP-31.1, the export file is not written to the local data either.

#### Scenario: a deleted repayment

- **WHEN** the phone has Taylor's data with a repayment, and after this repayment is deleted (ledger's LEDGER-377.1), "Export Data" is tapped; on a phone opening the app for the first time, this export file is picked and "Replace" is tapped
- **THEN** the new phone's local data is exactly the same as at the export; Brisbane's screen has no row "You paid Casey", and your net balance is "You owe $33.34"; Brisbane's Deleted Expenses has the row "You paid Casey"

#### Scenario: restoring after the import

- **WHEN** after a new phone imports the export file of Taylor's data with a repayment, exported after this repayment was deleted, the row "You paid Casey" is opened on Brisbane's Deleted Expenses on the new phone, and "Restore" is tapped
- **THEN** Brisbane's screen has the row "You paid Casey", and your net balance is "You owe $13.34"

#### Scenario: the place on Deleted Expenses

- **WHEN** the phone has Taylor's data with a repayment, and exports after deleting this repayment and then moving Brisbane's Dinner to the trash, in that order; the file is imported on a new phone
- **THEN** on the new phone, Brisbane's Deleted Expenses has, from top to bottom, Dinner's card and the row "You paid Casey"

#### Scenario: a changed repayment

- **WHEN** the phone has Taylor's data with a repayment, and exports after changing this repayment's amount to 10.00 (ledger's LEDGER-374.2); the file is imported on a new phone
- **THEN** on Brisbane's screen, that row is "You paid Casey" "$10.00", and your net balance is "You owe $23.34"

#### Scenario: a repayment in the trash that breaks the rules

- **WHEN** in the export file, that repayment is in the trash, and Brisbane is not a shared ledger; its amount was changed to 0, or its payer was changed to an ID that is not a Brisbane member, or its currency was changed to "XYZ"
- **THEN** in each case, "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

### Requirement: BACKUP-19.1 Imports as usual with no network

WHILE the phone has no network, the mobile app SHALL import as usual, sending no network request along the way.

#### Scenario: no network

- **WHEN** the phone has no network, and on a new phone the export file of Taylor's data is picked and "Replace" is tapped
- **THEN** the local data is exactly the same as Taylor's phone at the export; the app sent no network request

### Requirement: BACKUP-20.1 The local data does not change when writing fails

IF writing fails after "Replace" is tapped, THEN the mobile app SHALL keep the local data as it was before the import, leaving none of the export file's contents behind, leave the screen unchanged, and show an alert with the title "Unable to Import Data" and the message "Your data could not be imported. Your data was not changed.".

#### Scenario: failing partway through writing

- **WHEN** the phone has the name "Sam" and the personal expense Bus, the export file of Taylor's data is picked and "Replace" is tapped, and writing fails at the start, partway through or at the last step
- **THEN** "Unable to Import Data" shows with "Your data could not be imported. Your data was not changed."; the local data is exactly the same as before the import, the Settings root screen still stays, and the name field is still "Sam"

#### Scenario: trying again

- **WHEN** after writing fails the phone is back to normal, and the export file of Taylor's data is picked again and "Replace" is tapped
- **THEN** the local data is exactly the same as Taylor's phone at the export

### Requirement: BACKUP-21.1 Deletes the temporary files after an import ends

WHEN an import is no longer in progress, whether because the user canceled, the file cannot be imported, the import finished or writing failed, the mobile app SHALL delete this import's temporary files.

#### Scenario: the import finishes

- **WHEN** the export file of Taylor's data is picked and "Replace" is tapped, and the import finishes
- **THEN** no temporary files are left on the phone

#### Scenario: no import

- **WHEN** "Cancel" is tapped in the confirmation; or a file that cannot be used is picked; or an export file newer than the app is picked; or writing fails
- **THEN** no temporary files are left on the phone

### Requirement: BACKUP-22.1 Locks the "Data" section during an import

WHILE an import is in progress, the mobile app SHALL disable the two rows "Export Data" and "Import Data", so tapping two times opens the file picker only once. Its counterpart for an export: BACKUP-8.1.

#### Scenario: the file picker still open

- **WHEN** "Import Data" is tapped, and the file picker is still open
- **THEN** "Export Data" and "Import Data" are both disabled

#### Scenario: tapping two times in a row

- **WHEN** "Import Data" is tapped two times in a row
- **THEN** the file picker opens only once

#### Scenario: the confirmation still showing

- **WHEN** an export file that can be imported is picked, and the confirmation is still showing
- **THEN** the two rows are both disabled; after "Cancel" is tapped, the two rows can be tapped again

#### Scenario: after the file cannot be imported

- **WHEN** the file picker is canceled, or "Unable to Import Data" shows
- **THEN** the two rows can be tapped again

### Requirement: BACKUP-23.1 (manual) Exports on a phone, then imports on another phone

WHERE an iPhone or an Android phone, the mobile app SHALL let the user save the export file from the share sheet to the phone's files or a cloud drive, or hand it to another app, and, on another phone or after clearing the app's data, pick this file in the file picker to import it; after the import every screen is the same as at the export.

#### Scenario: iPhone

- **WHEN** on an iPhone, personal and group expenses are recorded, a group is archived, an expense is moved to the trash, and the name and appearance are changed, "Export Data" is tapped, and "Save to Files" is chosen on the share sheet; the app is deleted and installed again, "Import Data" is tapped, and the file from just now is picked and "Replace" is tapped
- **THEN** the expense list, groups, Archived Groups, Trash, categories, name and appearance are all the same as at the export

#### Scenario: Android

- **WHEN** on an Android phone, personal and group expenses are recorded, a group is archived, an expense is moved to the trash, and the name and appearance are changed, "Export Data" is tapped, and the export file is saved from the share sheet to a cloud drive or the phone's files; the app's data is cleared, "Import Data" is tapped, and the file from just now is picked and "Replace" is tapped
- **THEN** every screen is the same as at the export

#### Scenario: switching platforms

- **WHEN** a file an iPhone exported is imported on an Android phone; then a file an Android phone exported is imported on an iPhone
- **THEN** each of the two times, "Replace All Data?" shows, and after "Replace" is tapped every screen is the same as at the export

#### Scenario: handing it to another app

- **WHEN** the export file is sent from the share sheet to another phone by AirDrop, mail or message, saved as a file on that phone, and then picked after tapping "Import Data"
- **THEN** "Replace All Data?" shows, and after "Replace" is tapped every screen is the same as at the export

#### Scenario: airplane mode

- **WHEN** with airplane mode on, the phone exports to its files, then imports
- **THEN** the two both finish as usual

### Requirement: BACKUP-79.2 Default names travel with the data

The mobile app SHALL carry each name as a template or as user text with its own space and category through export, replacement and moving to another phone. This includes the current and received name versions and the pending changes needed for recovery (SYNC-509.1), even for a pending deletion. Replacement leaves no category names from the replaced database.

#### Scenario: two identical names

- **WHEN** the exported personal Shopping is unchanged and a group's Shopping was renamed back by hand and the file replaces the data of a Traditional Chinese phone
- **THEN** the phone shows "購物" in the personal space and "Shopping" in the group

### Requirement: BACKUP-81.1 Validating category names

IF a category in an export has an invalid template name or a template on the reserved category, or any category name unit in its current records, received records or queued changes fails SYNC-506.1, THEN the mobile app SHALL reject the file under BACKUP-16.8 before replacing any data. A template must denote exactly its original editable name. Check each version in its own right, including a received version when the visible name differs or the row is provisionally deleted.

#### Scenario: malformed received name

- **WHEN** a pending deletion hides a received category whose template says "Books" and the destination already has Coffee
- **THEN** import shows "Unable to Import Data" and the destination still holds Coffee

### Requirement: BACKUP-120.1 Payments that still wait go into the export file

WHEN it is about to write an export file, for "Export Data" (BACKUP-1.2) or for a move (sharing's SHARING-342.3), the mobile app SHALL first store in the local data every record of a payment that waits, as ledger's LEDGER-697.2 and LEDGER-698.1 say, so that the file holds every payment recorded until then. Where another requirement says that the local data does not change, the payments stored in this way do not count.

#### Scenario: Export Data

- **WHEN** the app is open, the action has recorded "$4.50" at Bean Bar, the app has not stored it yet, and "Export Data" is tapped
- **THEN** the export file has one recorded payment, "$4.50" at Bean Bar; the phone has the same one, and no record waits

#### Scenario: the file on another phone

- **WHEN** Sam's phone, which has a recorded payment "$30.00", imports that file
- **THEN** its only recorded payment is "$4.50" at Bean Bar, with the same texts, moment, offset from UTC, region's currency and ID as on the first phone

#### Scenario: a move

- **WHEN** Dana's phone has a recorded payment "$12.00", another, "$4.50", still waits, and Dana moves to a new phone
- **THEN** the new phone has both recorded payments; Dana's old phone has both too, and no record waits there

#### Scenario: a move that writes its file twice

- **WHEN** Dana's phone has written the export file of a move, the action records "$4.50", and the API refuses the approval request with the reason move stale, so that the phone writes the file again (SHARING-381.1)
- **THEN** the bundle that the new phone receives has "$4.50"

### Requirement: BACKUP-121.2 No export file without a payment that waits

IF the records that wait cannot be looked for, or cannot be stored in the local data, THEN the mobile app SHALL write no export file and go on as when the file cannot be written: as BACKUP-7.2 says for "Export Data", and as SHARING-342.3 says for a move. Neither is stopped by a record that the app cannot read (ledger's LEDGER-698.1), or by one that cannot be deleted, whether its payment is stored or it has none: a record without an amount (LEDGER-691.2) and, on Android, one whose words tell of no payment (LEDGER-760.1).

#### Scenario: Export Data

- **WHEN** "$4.50" waits and cannot be stored, and "Export Data" is tapped; it is tapped again once the payment can be stored
- **THEN** the first time "Unable to Export Data" shows with "Your data could not be exported. Please try again.", the share sheet does not open, and the record still waits; the second time the share sheet opens with a file that has the payment

#### Scenario: a move

- **WHEN** Dana's old phone has read the new phone's pairing code, and the records that wait cannot be looked for
- **THEN** "Unable to Move Data" shows with "Something went wrong. Try again.", and the old phone does not connect to the new one

#### Scenario: a record that the app cannot read

- **WHEN** a record of a later version of the app and "$4.50" wait, and "Export Data" is tapped
- **THEN** the share sheet opens with a file that has "$4.50", and the other record still waits

#### Scenario: a record without an amount that cannot be deleted

- **WHEN** a record with the body "Your code is 482915" and one with "$4.50" wait, no record can be deleted, and "Export Data" is tapped
- **THEN** the share sheet opens with a file whose only recorded payment is "$4.50"

#### Scenario: a refund's record that cannot be deleted

- **WHEN** on Android the listener recorded "Refund of $12.00 from Bean Bar" and "$4.50", no record can be deleted, and "Export Data" is tapped
- **THEN** the share sheet opens with a file whose only recorded payment is "$4.50"

### Requirement: BACKUP-122.2 A payment recorded while the data is replaced stays on the phone

WHILE an import or a move replaces the data on the phone, from the tap on "Replace" until the new data is there or it is clear that nothing is replaced, the mobile app SHALL let the records that the action or, on Android, the listener leaves (ledger's LEDGER-696.3) wait, also when the user leaves the app and comes back meanwhile, and store them right after that, in the data that the phone then has. What was stored before the tap is replaced with the rest of the data; but a payment whose record could not be deleted (ledger's LEDGER-697.2) still waits, and is stored again. Where another requirement says that the local data does not change, or is exactly the file's, the payments stored in this way do not count.

#### Scenario: during an import

- **WHEN** Sam's phone has the recorded payment "$30.00", "Replace" is tapped for an export file that has the recorded payment "$4.50", and the action records "$12.00" before the data is replaced
- **THEN** after the import the recorded payments are "$4.50" and "$12.00", and no record waits

#### Scenario: during an import on Android

- **WHEN** the same happens on an Android phone, where the listener records "$12.00"
- **THEN** after the import the recorded payments are "$4.50" and "$12.00", and no record waits

#### Scenario: during a move

- **WHEN** the new phone has received Dana's data, which has the recorded payment "$4.50", "Replace" is tapped, and the action records "$12.00" on the new phone before its data is replaced
- **THEN** after the move the new phone's recorded payments are "$4.50" and "$12.00", and no record waits

#### Scenario: leaving the app and coming back

- **WHEN** during an import, or during a move, "Replace" is tapped, the user leaves the app, the action records "$12.00", and the user comes back to the app before the data is replaced
- **THEN** afterwards the phone has the payments of the new data and "$12.00", and no record waits

#### Scenario: a payment whose record could not be deleted

- **WHEN** Sam's phone has stored the payment "$30.00", but could not delete its record; an export file with the recorded payment "$4.50" is imported, and the record can be deleted again
- **THEN** the recorded payments are "$30.00" and "$4.50", each once, and no record waits

#### Scenario: an import that fails

- **WHEN** Sam's phone has the recorded payment "$30.00", "Replace" is tapped, the action records "$12.00", and the data cannot be written
- **THEN** "Unable to Import Data" shows with "Your data could not be imported. Your data was not changed.", and the recorded payments are "$30.00" and "$12.00"

#### Scenario: an import that is stopped

- **WHEN** Sam's phone has the recorded payment "$30.00" and the group Osaka, which the export file does not have; while the confirmation is open, Osaka becomes a shared ledger; "Replace" is tapped, and the action records "$12.00"
- **THEN** "Leave Shared Groups First" shows (BACKUP-115.1), and the recorded payments are "$30.00" and "$12.00"

#### Scenario: a move that is stopped

- **WHEN** the new phone has the recorded payment "$30.00" and the group Osaka, and asks whether to replace its data with Dana's; while the confirmation is open, Osaka becomes a shared ledger; "Replace" is tapped, and the action records "$12.00"
- **THEN** "Leave Shared Groups First" shows (sharing's SHARING-394.1), the recorded payments are "$30.00" and "$12.00", and no record waits

#### Scenario: a move whose request to take over a member is not cancelled

- **WHEN** the same without Osaka, but the new phone has asked to take over Casey in Brisbane, and the API answers the request that cancels this with already a member, or does not answer it
- **THEN** the alert of SHARING-517.1 or SHARING-518.1 shows, the recorded payments are "$30.00" and "$12.00", and no record waits

### Requirement: BACKUP-125.1 An export file is the same whatever the recording switch is

WHEN it writes an export file, for "Export Data" or for a move, the mobile app SHALL write the same file whether the recording switch (shell's SHELL-121.2) is on or off: it holds the recorded payments also while they are hidden (ledger's LEDGER-701.2), and nothing in it says how the switch is.

#### Scenario: on and off

- **WHEN** the phone has the recorded payment "$4.50", the switch is turned on, and "Export Data" is tapped; and then the switch is turned off, and "Export Data" is tapped again
- **THEN** both files have "$4.50", and apart from the time at which each was made, their data is the same

### Requirement: BACKUP-126.1 An import leaves the recording switch as it is

WHEN an import replaces the data on the phone, the mobile app SHALL leave the phone's recording switch as it was, whatever it was on the phone that made the file.

#### Scenario: from on to off, and from off to on

- **WHEN** a phone with the switch on exports the recorded payment "$4.50", and a phone on which it was never turned on imports the file; and a phone with it off exports, and one with it on imports
- **THEN** on the second phone the switch is off, also after a relaunch, and the recorded payment is hidden; and on the fourth it is on

### Requirement: BACKUP-127.1 A move leaves the recording switch of both phones as it is

WHEN the user moves to a new phone, the mobile app SHALL leave the recording switch as it was, on the new phone and on the old one: the shortcut does not move with the data.

#### Scenario: from on to off, and from off to on

- **WHEN** Dana moves from a phone with the switch on to a new phone on which it was never turned on; and from a phone with it off to one with it on
- **THEN** the switch is off on the new phone; and it is on

#### Scenario: the old phone

- **WHEN** Dana's old phone, with the switch on, has sent its data
- **THEN** its switch is still on

### Requirement: BACKUP-128.1 An export file and a move take along what became of the payments

The mobile app SHALL have in an export file (BACKUP-3.1), and so in an import (BACKUP-13.5) and in a move (sharing's SHARING-342.3), which recorded payments were entered, by which expense (ledger's LEDGER-738.1), and which were dismissed (ledger's LEDGER-742.1). The phone that has the data then shows the pending payments that the first one showed, where the recording switch of neither hides them (ledger's LEDGER-701.2, BACKUP-126.1, BACKUP-127.1), and goes on as that one would have (ledger's LEDGER-739.1 to LEDGER-741.1).

In the scenarios from here to BACKUP-131.1, today is `2026-11-18`, and "Taylor's payments" are three that arrived on Taylor's phone today: 4.50 USD at "Bean Bar", which was dismissed; 20.00 USD at "Green Grocer", which the expense "Fruit" entered; and 6.20 USD at "Night Market", which is pending.

#### Scenario: an import

- **WHEN** Sam's phone has a pending payment of 9.00 USD at "Toy Shop", and imports the file that Taylor's phone exports; and Fruit is then moved to the trash there
- **THEN** Sam's phone has Fruit's card and Night Market's row, and no row of Bean Bar, Green Grocer or Toy Shop; and then Green Grocer's row too

#### Scenario: the phone's own earlier file

- **WHEN** Taylor's phone exports; then Night Market's payment is dismissed there, and Bean Bar's payment, which was dismissed before the export, stays so; and the file is imported
- **THEN** Night Market's row is there again, and no row of Bean Bar or Green Grocer

#### Scenario: a move

- **WHEN** Taylor moves to a new phone; and Fruit is then moved to the trash there
- **THEN** the new phone has Fruit's card and Night Market's row, and no row of Bean Bar or Green Grocer; and then Green Grocer's row too

### Requirement: BACKUP-129.1 An export file from before a payment could be entered or dismissed

WHEN the user imports an export file that has recorded payments, exported by the app before a payment could be entered or dismissed, the mobile app SHALL import it as BACKUP-18.1 says, with none of its payments entered or dismissed: a payment that no expense takes off the list (ledger's LEDGER-720.2) is pending, and can be entered or dismissed as any other.

#### Scenario: an older file

- **WHEN** such a file has the payments at Bean Bar and Green Grocer of Taylor's payments, and "Fruit" of 20.00 USD of the same day; it is imported; and then Bean Bar's payment is dismissed
- **THEN** there are Fruit's card and Bean Bar's row, and no row of Green Grocer; and then no row

### Requirement: BACKUP-130.1 An export file in which what became of a payment breaks the rules is not written to the local data

IF the export file says that a payment was entered or dismissed whose recorded payment it does not have, or if the ID of the expense that entered a payment, or of the group with which this expense left the phone (ledger's LEDGER-740.1), is not text stored as a lowercase version 4 UUID as sync's SYNC-467.1 defines one, THEN the mobile app SHALL write nothing and show the alert, as BACKUP-15.1 says.

#### Scenario: an ID that breaks the rules

- **WHEN** in the file with Taylor's payments, the ID of the expense that entered Green Grocer's payment is changed to `fruit`, to the same ID in capitals, to an empty text, or to its bytes as a blob; or the ID of the group with which it left the phone is `brisbane`
- **THEN** each time "Unable to Import Data" shows with "This file is damaged or was not exported by this app. Your data was not changed.", and the local data does not change

#### Scenario: a payment that the file does not have

- **WHEN** in that file, the recorded payment of Bean Bar, or that of Green Grocer, is deleted
- **THEN** the same alert shows, and the local data does not change

### Requirement: BACKUP-131.1 An export file may lack the expense that entered a payment

WHEN the user imports an export file that does not have the expense that entered one of its payments, the mobile app SHALL import it like any other. Whether this payment is off the expense list then goes by the same rule as on the phone that made the file (ledger's LEDGER-740.1).

#### Scenario: deleted, or gone with its group

- **WHEN** on Taylor's phone, Fruit was deleted on Trash, and "Coffee", an expense of Brisbane that entered Bean Bar's payment, has left the phone with "Delete Copy"; and a new phone imports the file that Taylor's phone exports
- **THEN** on both phones there is Green Grocer's row, and none of Bean Bar

### Requirement: BACKUP-132.2 An export file has of a sign-in only the members' accounts

WHEN it writes an export file, for "Export Data" or for a move, the mobile app SHALL write nothing of a sign-in (accounts) in it but the accounts of members that its sync data holds (sync's SYNC-585.1), the one of this phone's own member among them: an account code and the time of a sign-in for each. So the file of a phone that has no shared ledger and no read-only copy is the same whether the phone is signed in or not, and in no file is the provider, the `sub` of an account, the token or a part of it, or the sign-in nonce.

#### Scenario: signed out and signed in

- **WHEN** a registered phone without a shared ledger, signed out, exports; it signs in with Apple, and exports again
- **THEN** apart from the time at which each was made, the data of the two files is the same, and in the bytes of the second one neither the `sub` of the account nor a part of the token can be found

#### Scenario: signed in, with a shared ledger

- **WHEN** Taylor's phone is in the shared ledger Brisbane with Casey and Blake; it signs in with Apple, syncs, and exports
- **THEN** in the file the account of Taylor's member in Brisbane is the account code of Taylor's Apple account for Brisbane with the time of this sign-in, and Casey and Blake have none; in the file's bytes neither the word `apple`, nor the `sub`, nor a part of the token, nor the sign-in nonce can be found

### Requirement: BACKUP-133.1 An import leaves every noted sign-in as it was

WHEN an import replaces the data on the phone, the mobile app SHALL leave every noted sign-in (accounts' ACCOUNTS-40.1) in the secure store as it was: whether the phone is signed in afterwards goes by the device ID that the export file brings, and by nothing else in the file.

#### Scenario: another phone's file

- **WHEN** Taylor's phone and Casey's phone are both signed in, each with an account of its own; and Taylor's phone imports a file that Casey's phone exported after its sign-in
- **THEN** in Settings of Taylor's phone "Account" has "Not Signed In", and the account page has Apple's button

#### Scenario: the phone's own file

- **WHEN** a registered phone exports file A, signs in with Apple, exports file B, and imports file A; then it signs out, and imports file B
- **THEN** after the first import "Account" in Settings has "Apple", and after the second one "Not Signed In"

#### Scenario: a file from before the phone had a device identity

- **WHEN** a phone without a device identity exports file A; it signs in with Apple, exports file B and imports file A; and then it imports file B
- **THEN** after the first import "Account" in Settings has "Not Signed In", and after the second one "Apple"
