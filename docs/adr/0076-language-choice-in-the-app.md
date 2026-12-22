# ADR-0076: Choose the language in the app, as the system's own per-app language

- Date: 2026-12-22
- Status: Accepted

## Context

ADR-0073 left the choice of the app's language to the system: "The system owns the preference. There is no language choice in app settings". To change it, people had to find the app's page in the phone's settings, and an iPhone shows a language there only once the phone has more than one preferred language. Android 12 and earlier have no such setting at all. On 2026-12-22 the owner decided that Settings in the app has a Language row with System, English and Traditional Chinese, and that a choice applies at once (#482).

## Decision

Put the choice in the app's Settings, and make it the same choice as the system's. Choosing a language writes the per-app language the system's settings show, and choosing System removes it. The row shows what is stored there, wherever it was chosen. This supersedes ADR-0073's sentences "The system owns the preference" and "There is no language choice in app settings" only to that extent. The rest of ADR-0073 stands: the same two languages, the same matching in TypeScript, one reading for the whole app, and no language in a ledger, an export or an account.

- On iOS the choice is the app's own `AppleLanguages` preference, which `Locale.preferredLanguages` puts first.
- On Android 13 and later it is `LocaleManager.applicationLocales`.
- On Android 12 and earlier, which have no per-app language, the app keeps the choice itself, outside the local database. When such a phone is upgraded to Android 13, the choice should become the system's.

Keep the choice out of the SQLite database, because the first screen needs it before the database is open and also when it cannot be opened. That also keeps it out of an export file, which holds the database's data, and a replace leaves it alone.

After a choice, take ADR-0073's reading again at once and update the open interface without remounting it, whether or not the system reports the change. A native module of the app's own (ADR-0059) may read and write the choice where Expo does not. It passes language tags only, and the matching stays in TypeScript.

Report the new language with the push token right after the choice, under the conditions of an opening (ADR-0075). The API does not change.

## Consequences

There is one choice to understand and none to reconcile. Two separate choices, one in the app and one in the system's settings, would need a rule for which one wins, and one of the two places would show a language the app is not using.

`AppleLanguages` is the key the system's own setting uses, but Apple documents no way for an app to write it. If a later iOS stops honoring it, the app has to keep its own choice there, as it does on Android 12.

What the system draws from the app's resources, such as the reason for a permission request, can keep the earlier language until the next launch (SHELL-83.2). The app does not restart itself to change that.
