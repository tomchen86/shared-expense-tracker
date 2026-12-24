# ADR-0093: On iOS, a field that is being edited is not written back when its text is the same

- Date: 2026-12-24
- Status: Accepted

## Context

On iOS a key typed right after the first one into an empty field could be lost. `12.34` became `134`, in the field and in the saved expense. A few times the field was right and the saved amount was not: the field showed `3` and the expense was saved as 34.00.

React Native 0.88.1 causes it. After each key it compares the text it holds for the field with what the field shows, and writes its own back into the field when they differ (`_setAttributedString:` in `RCTTextInputComponentView.mm`). It compares the looks as well as the characters, and after the first key into an empty field the looks differ by a paragraph style that only the field has. So it writes the same characters again. Meanwhile UIKit waits for the keyboard, which is a program of its own, and delivers the keys that wait. React Native ignores every change while it writes. Such a key is then overwritten, or it stays in the field and no JavaScript hears of it.

The write took 5 to 8 ms on a simulator with iOS 26.5, and 25 ms at most, so a finger hardly ever types into it: 11 words typed at a finger's speed lost nothing. It lasts as long as the keyboard makes it wait. One word typed by a test tool right after the simulator's start lost two of four digits. With the keyboard stopped for 150 ms at the first character, the app lost digits in 7 of 8 amounts and letters in 5 of 6 names in Members, and saved 3 of 3 expenses wrong. No real phone was measured.

React Native has it as issue 58904 of `react/react-native`. Pull request 59197 there says the same cause and mends it, and had no review on 2026-12-24.

Other ways considered:

- A patch of the `react-native` package, as `patches/` has for other packages. It changes nothing: the app links React Native's core as React Native built it, and compiles none of its files. Compiling them ourselves makes every build of the app longer.
- Fields that get no `value` from React. The write is React Native's own and stays: 4 of 4 amounts lost digits.
- Waiting for React Native. What is wrong is an amount of money, and one of the two ways does not show on the screen.

## Decision

- A local Expo module, `apps/mobile/modules/typed-keys`, replaces one method of React Native in the running app, from its start on: `_textOf:equals:` of `RCTTextInputComponentView`, which says whether the two texts are the same. While a field is being edited and both have the same characters, the answer is yes, so nothing is written. In a field of several lines, which is only the note, they must have the same fonts too. React Native itself compares only the characters while the user dictates, types Korean, or has text that an input method is still composing, in a password, and in a text in which iOS has replaced a font, as it does for an emoji. In every other case React Native's own method answers. The fonts are asked about because of the phone's text size: when the user changes it while editing the note, the letters already there get the new size only from the write that the next key brings. Without such a change the fonts never differed.
- The module replaces the method only when the class, the method with the types it has now, and the variable that holds the field are all there. Otherwise it changes nothing, and the app goes on as React Native has it.
- The module says whether it replaced the method, and `apps/mobile/src/ui/typed-keys.ts` is the only file that asks. `needsTypedKeysKept` in a flow's seed (ADR-0018) stops the app at its start when it did not. The flow `typed-text` has it, so the flows after a merge fail when the method is gone.
- This goes past ADR-0059, whose modules do one thing that the system offers. Replacing a method of a library in the running app is the exception that this ADR allows for this one method. Another one needs an ADR of its own.
- That the method still decides about the write is checked by hand with `apps/mobile/tests/tools/slow-keyboard`, which stops the simulator's keyboard at the first character (SHELL-116.1). `apps/mobile/tests/ui/typed-keys.test.ts` names the version of React Native this was done with, so it fails at the next upgrade until somebody does it again.

## Consequences

- In a build with the module, the same typing lost nothing: amounts, titles, an item's amount, names in Members, and what was saved. A title typed with the Zhuyin or the Pinyin keyboard stays whole while it is composed. Autocorrection, a tapped suggestion and undo work.
- Every `TextInput` of React Native in the app is covered, 18 of them now, and no screen changes. A new one needs nothing. The text fields that iOS itself draws do not go through this code and were not measured: Min and Max of the Amount capsule, the search field in the header, and the name asked for when a filter is saved.
- An upgrade of React Native checks three things: whether pull request 59197 or another fix is in it, whether the flow `typed-text` passes, and the hand check. Once a release has the fix, the module, its file in `ui/`, the seed's field and the test of the version go. SHELL-115.1, SHELL-116.1 and the tool stay, and the tool shows that the release keeps the keys by itself.
- Where the app itself changes the text of a field that is being edited, the texts differ, so the field is written, and a key typed at that moment can still be lost. That is so when a pasted control character is removed (SHELL-76.1), and when the name field of Members is emptied for the next name after Return. Pull request 59198 of `react/react-native` is about that.
- After a change of the phone's text size, the next key in the note still brings the write, as React Native has it. That write took under 1 ms; it was not measured with the keyboard stopped. The note's write after its first key was: it took under 1 ms too, and the note lost nothing in 6 tries without the module.
- Android is as before. Its code replaces the text without waiting for the keyboard, so the same loss is not expected there; it was read, not measured.
