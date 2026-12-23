# ADR-0076: Choose the language in the app, as the system's own per-app language

- Date: 2026-12-22
- Status: Accepted

## Context

ADR-0073 left the choice of the app's language to the system: "The system owns the preference. There is no language choice in app settings". To change it, people had to find the app's page in the phone's settings, and an iPhone shows a language there only once the phone has more than one preferred language. Android 12 and earlier have no such setting at all. On 2026-12-22 the owner decided that Settings in the app has a Language row with System, English and Traditional Chinese, and that a choice applies at once (#482).

## Decision

Put the choice in the app's Settings, and make it the same choice as the system's. Choosing a language writes the per-app language the system's settings show, and choosing System removes it. The row shows what is stored there, wherever it was chosen. To that extent this supersedes four sentences of ADR-0073: "The system owns the preference", "There is no language choice in app settings", "Earlier Android follows the phone" and "An in-app preference would duplicate system state". The rest of ADR-0073 stands: the same two languages, the same matching in TypeScript, one reading for the whole app, and no language in a ledger, an export or an account.

- On iOS the choice is the app's own `AppleLanguages` preference. While it is there, the choice is the first entry of `Locale.preferredLanguages`, in the running app too: a value the app wrote is there alone, and one chosen in iOS Settings is followed by the phone's list. Once it is removed, the phone's list is back. The region does not change with it, and the system tells the app of neither (measured on iOS 27.2).
- On Android 13 and later it is `LocaleManager.applicationLocales`.
- On Android 12 and earlier, which have no per-app language, the app keeps the choice itself, outside the local database.

Keep the choice out of the SQLite database, because the first screen needs it before the database is open and also when it cannot be opened. That also keeps it out of an export file, which holds the database's data, and a replace leaves it alone. For this one setting, this sets aside ADR-0006's statement that settings live in the database. The copy on Android 12 and earlier is not kept the way ADR-0083 keeps its file either, because that file is read only once the database is open.

After a choice, take ADR-0073's reading again at once and update the open interface without remounting it, whether or not the system reports the change. A native module of the app's own (ADR-0059) may read and write the choice where Expo does not. It passes language tags only, and the matching stays in TypeScript.

Report the new language with the push token right after the choice, under the conditions of an opening (ADR-0075). The API does not change.

## Consequences

There is one choice to understand and none to reconcile. Two separate choices, one in the app and one in the system's settings, would need a rule for which one wins, and one of the two places would show a language the app is not using.

`AppleLanguages` is the key the system's own setting uses, but Apple documents no way for an app to write it. App Review may object to it; we found no rejection for it. If it does, or if a later iOS stops honoring the key, the way back is a choice the app keeps itself on iOS too, as on Android 12, and SHELL-78.2 then no longer holds there.

The names iOS gives its own controls in the app follow the language the app was launched in, so after a choice they can keep the earlier one until the next launch (SHELL-83.4). The app does not restart itself to change that.

The reason iOS shows with a permission request goes by the phone's languages, not by the app's, wherever the app's language was chosen: with an iPhone in English and Traditional Chinese chosen for the app, the reason for the camera stayed in English after the next launch and after a restart of the phone (measured on iOS 27.2). The app supplies the reason in both languages and cannot change which one iOS takes.

A phone upgraded from Android 12 to 13 starts at System: the choice the app kept there is not handed to the system and is not used again.
