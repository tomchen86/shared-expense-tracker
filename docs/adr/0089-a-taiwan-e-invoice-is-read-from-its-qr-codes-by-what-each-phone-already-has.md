# ADR-0089: A Taiwan e-invoice is read from its QR codes, by what each phone already has

- Date: 2026-12-23
- Status: Accepted

## Context

A receipt's text is read in English, with amounts of two decimal places (LEDGER-502.1, LEDGER-504.1). A receipt in Taiwan is often an e-invoice, with its labels in Chinese and its amounts in whole dollars, and no total is read of it. By the Ministry of Finance's rules an e-invoice has two QR codes side by side. The left one holds the total and the date in fixed places, and both together hold some or all of the items, with names in Big5 or UTF-8.

The two systems give different things for a code. As text, both lose names in Big5, and both may lose a code that ends in the middle of a character. The bytes in the code can be had on both, and in trials with drawn codes they were exact. With Core Image that was tried on an iOS simulator for names in UTF-8, Big5 and Base64, and on a Mac also for codes that begin with a mark of their encoding (ECI), that end in the middle of a character, that mix letters, digits and bytes, or that hold Kanji. With ML Kit it was tried on an Android emulator for names in the three encodings, in codes without such a mark that were cut between two characters.

Other ways considered:

- Recognizing the Chinese text needs a second model in the app on Android and rules of its own for labels and amounts, and it can misread a total. Neither reader read a code of the 59 drawn pictures wrong: one that it cannot read is not found.
- The Ministry's web service gives an invoice for its number and random code. It needs a network and an account, and the invoice's number would leave the phone.
- On iOS, Vision reads codes as well as Core Image does, but its current versions fail for every picture in a simulator, and the older one that works there is deprecated. The step could be checked on a real iPhone only.
- `expo-camera`'s scan of a picture wants the address of a file, gives a code as text, and logs what fails.
- A table of Big5 in the app's JavaScript is some 13,000 characters to carry and to keep right, for what both systems can do.

## Decision

- For an expense in TWD a scan looks for QR codes before it recognizes any text. The codes of an invoice win over the text: no text is read then, and the two are never mixed. Without an invoice's code the scan goes on to the text as before.
- `modules/receipt-scanner` gets a step that looks for the QR codes in a part of a page and gives the bytes in each, and a function that turns bytes in Big5 into text. On iOS, Core Image's detector finds the codes (`CIDetector`, `CIDetectorTypeQRCode`), and the bytes are taken from the corrected words that it gives for each (`symbolDescriptor`). On Android it is ML Kit's barcode library, `com.google.mlkit:barcode-scanning` 17.3.0, the version that `expo-camera` brings into the app.
- Everything else is in TypeScript (ADR-0084): where to look, which codes are an invoice's, what they say, and when they are not used. What a code says is read in the domain package.
- What a scan gives a screen names neither the invoice, the buyer nor the seller. An error of the system's may quote a code, so it goes no further than the scan.

## Consequences

- An invoice's total and date are the shop's own figures, read with no network, and the app gets no new package. The module asks for the same version of the library as `expo-camera`, and the two are raised together.
- An invoice names no store, so the user types the title. Looking up the seller's tax number would need a network or a register in the app.
- Every scan in TWD takes longer, and one without an invoice's code goes on to the text only then. Each page is looked at as a whole and in parts of 0.7 of its width: 4 looks at an upright photo, 3 at one on its side, more at a long strip, and a receipt has up to 10 pages. Of a photo of 12 megapixels, Core Image on a Mac took 0.1 to 0.5 seconds for the look at the whole and 0.2 to 1.2 for all the parts together; ML Kit on an emulator took up to 0.5 seconds for one look. No phone was timed.
- A look that fails, or that finds a code and cannot give its bytes, costs the invoice: the scan goes on to the text (LEDGER-601.1).
- Google's library reports its use to Google as the others do (ADR-0085). By Google's terms the content of a code is never sent.
- Small codes are missed. In drawn photos of 12 megapixels both readers read the left code of each strip of 9 and 20 cm and of most of 33 cm; of eight of 50 cm, Core Image read five and ML Kit two. An invoice without a printed list of items is about 9 cm long. The right code is missed more often than the left one, and then there are no items.
- Jest shows the rules, not the reading. The step can be checked with drawn invoices on a simulator and an emulator. That a phone reads a printed one, folded or faded, is checked by hand (LEDGER-603.1).
