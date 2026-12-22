# ADR-0081: Apple's on-device model chooses a store's category when nothing else knows it

- Date: 2026-12-22
- Status: Accepted

## Context

A scanned receipt (#487) and a captured payment (#488) give the app a store's name, and the app finds a category for it (#494). The expenses on the phone answer first, then the merchant list (CATEGORIES-61.1). The list has 30 brands known around the world, so most of the stores a person visits near home have no category at the first visit.

The roadmap's Local AI line allows a model only where rules and a dictionary are not enough and a measurement shows that it helps. So Apple's on-device model, the one Apple Intelligence runs on the iPhone itself, was measured before it was specified, on 2026-12-22, on a Mac with an M5 and macOS 27.3. The test had 94 store names that the first two sources do not know, half of them Australian and half Taiwanese; 16 of them say nothing about what the store sells. The names, the right answers and the bar were fixed before the first counted run, and the question was tuned on 20 other names. Each name was asked three times with the English names of the default categories, and three times with the Traditional Chinese ones.

| | Bar | English | Traditional Chinese |
|---|---|---|---|
| Right, of the categories given | at least 85% | 165 of 180 (92%) | 165 of 177 (93%) |
| Given a category, of the names that have one | at least 50% | 77% | 74% |
| Given a category, of the 16 names that say nothing | at most 2 | 0 | 1 |
| Median time to an answer, on a quieter machine | under 1 s | 0.94 s | not measured |
| Median time to an answer, on a busy machine | | 1.30 s | 1.30 s |

None of the 564 questions was refused or failed, and each name got the same answer all three times. The time passed by little. The first question after a while also loads the model: it took 2.0 s on the quieter machine, and 3.3, 5.7 and 14.0 s on the busy one.

Two things made it pass:

- Asked only to choose a category, the model answers nearly always that it cannot tell. Asked to write first, in one to three words, what the store sells, and then to choose, it gave the numbers above.
- It puts names that say nothing into Other. Had Other counted as a category, 67.9% of the answers would have been right with the English names and 62.5% with the Chinese ones, and it would have failed.

Not measured: an iPhone; the categories a user makes; more than a few small local stores, since most of the 94 are chains; and stores outside Australia and Taiwan, the two places the question names.

Other ways considered:

- No third source: nothing to build, and a store the list does not know has no category until the user gives it one.
- A model on a server, Apple's own (Private Cloud Compute, which iOS 27 offers in the same framework) or another company's: a larger model may know more stores, and another company's would serve every phone. It needs a network, and it learns where somebody spends their money, while what a scan reads and what a payment says stay on the phone (#487, #488).
- A model or a dictionary that comes with the app or is downloaded: it would serve Android and older iPhones too. A model takes hundreds of megabytes or more, and we would have to choose it, run it and keep it up to date. A dictionary of each country's stores is what #295 left out.

## Decision

- Apple's on-device model is the third and last source of a store's category, on iOS only (LEDGER-526.1). It is `SystemLanguageModel` of the Foundation Models framework, from iOS 26 on. The app uses no model on a server, the same framework's included.
- It is reached as ADR-0059 says. The module `modules/on-device-model` puts one question with a closed list of answers to the model, and `apps/mobile/src/ledger/on-device-model.ts` is the only file that names it, which the acceptance tests stand in for. The list, the wait and what an answer means are in TypeScript, where the tests see them. On Android the app does not ask: a flag in `apps/mobile/src/ui/` says which platform has the model, as the one for Apple Maps does (ADR-0002).
- The question is the one that was measured. The model writes in one to three words what the store sells, which the app drops, and then chooses from the closed list, with greedy sampling, so that a name keeps getting the same answer. The list has the names of the space's categories and no description of them, so that a category a user made is offered like any other.
- The list always ends with two ways out of the app's own, "Other" and "Can't tell", and both mean that there is no category (LEDGER-527.1, LEDGER-528.1).
- The app waits 10 seconds for the answer (LEDGER-529.1). A scan is usually the first question after a while, so a limit near the usual second would lose most of the answers it is there for.

## Consequences

- On an iPhone with Apple Intelligence, about three of four stores whose name says what they sell should get a category at the first visit, and about one of twelve such categories should be wrong. On Android and on other iPhones those stores get none, and the app does not say why.
- A category that the model chose is saved with the expense like any other, so the next visit gets it from the expense (LEDGER-520.1): the user's correction, or a wrong one that nobody corrected.
- A lookup can take 10 seconds, where the first two sources take no noticeable time. #495 has to say what the form shows until then.
- Jest stands in for the model, so no test before a merge asks it. A PR that changes the module builds it once (ADR-0059), and what the model answers on an iPhone is checked by hand (LEDGER-531.1).
- The numbers hold for the question as it was measured. Other instructions, other ways out or another sampling are measured again first. Apple changes the model with iOS, so an answer can change with no change in the app.
- A receipt's text goes into the question and may sway the choice. The closed list keeps the answer one of the space's categories or none, whatever the text says.
- Nothing limits the number of categories or the length of a name. A question too long for the model fails, and the answer is none. On the Mac it was answered with 200 categories and with a name of about 2,000 characters, and failed with one of about 20,000.
