# ADR-0075: Compose push text for each recipient in the API

- Date: 2026-12-21
- Status: Accepted

## Context

Two phones in one shared group can use different interface languages (ADR-0073). Expo receives the title and body the system can display while the app is closed (ADR-0068). A change in the phone's settings alone tells the API nothing. The owner chose to keep Expo and let the change take effect when the opened app reports it (#466).

## Decision

Have the phone report the language it resolved for the interface with the signed push token hand-over. This keeps the existing eligibility and permission checks. The next eligible opening reports a change of language even when the token and device ID are unchanged. A lost answer can hide a successful update, so the next opening confirms the current language even if the user has switched back. The API needs only the choice between English and Taiwan Traditional Chinese. Use English as the default. The phone sends no region, language list or indication that it fell back to English.

On 2026-12-21 the owner agreed that the API may keep that one choice with the current token for the device. This supersedes ADR-0068's limit on what the API keeps about pushes only to that extent. The choice goes away with the binding. A language change alone leaves the token and its tickets in place.

Represent the content as a message code and its parameters up to the point of sending. These three messages need no text parameters. Resolve the code to a title and body for each recipient when composing the request to Expo. Keep the tap data separate. Neither the API's database nor the push payload gains a copy of the message code or parameters.

## Consequences

The API learns one language per registered push token. Anyone handling the delivered text can infer its language. A push can use the old language before a change is reported. There is no additional contact with the phone to compose a push and no change to the services that deliver it. A different way to deliver localized text can use the same content.

The running app sends one hand-over at a time. An opening can wait for earlier hand-overs to finish or time out before comparing the language. This keeps a slow answer from masking a switch back. The API uses the order in which it accepts reports, which can differ from the order in which answers arrive. A request left behind by a stopped app or a timeout can still reach the API after a newer report. If accepted last it wins, and an unchanged opening with a confirmed match need not correct it. Ordering across such requests would require more than the current token and language.

The migration must preserve existing tokens and tickets and accept writes by the Worker deployed before it (ADR-0019). English is the default for both existing tokens and those written during that deployment. The front Worker already forwards the signed request unchanged (ADR-0064).
