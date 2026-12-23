# ADR-0084: A receipt is scanned and read on the phone, on iOS by the system itself

- Date: 2026-12-23
- Status: Accepted

## Context

Adding an expense from its receipt (#487) needs a picture of the receipt, from the camera, a photo or a file, and the text on it with the place of every line. The issue has the phone read it and upload neither the picture nor the text. ADR-0059 says where native code of the app's own lives and how tests stand in for it, not what reads a receipt.

iOS has a document camera, a photo picker, a file picker, text recognition (Vision) and a reader of PDFs (PDFKit). A prototype read receipts with them. `expo-camera`, which the app has for QR codes, can open the document camera too, but it writes every page to a file before it answers and leaves the files behind. None of the app's packages offers the recognition or a PDF's text.

Other ways considered:

- A service on the network may read receipts better, but the picture leaves the phone, it needs a network and an account, and someone pays for each receipt.
- One recognizer for both platforms, such as ML Kit or Tesseract, in the app: the same reading on both, for a larger app and a package to keep up with, while iOS has a recognizer of its own.
- Packages from others for the recognition and a PDF's text: each has its own idea of where a line stands, and is one more to keep up with, for what a module of the app's own (ADR-0059) can ask the system for.
- The system's language model to read the receipt: in the prototype it made up a receipt, amounts included.

## Decision

- On iOS the system's own document camera, pickers, text recognition and PDF reader read a receipt; on Android the scanner and the recognizer that #491 chooses, on the phone too. Both are reached through one local module, `modules/receipt-scanner` (ADR-0059). No language model takes part.
- The module offers what it can do step by step: ask for the camera, let the user choose, open a page with the text it holds itself, recognize a part of a page, turned as the app says, and delete the copies. All it decides is which photo or file cannot be opened, and which of several pictures in one is the page, as LEDGER-548.1 says. `apps/mobile/src/ledger/receipt-scanner.ts` is the only file that names it.
- Everything else that a requirement states about a scan is in TypeScript, in one place for both platforms: which pages are recognized, in which language, which way up and in which parts, how the corners of a line become its place, how many pages there may be, when nothing was read, and when the copies go.
- Android fills the same steps, and is free in how: which scanner and recognizer, whether the camera needs to be asked for, whether a PDF's own text can be had, and how it finds a line's corners, as long as each step gives what that file says.

## Consequences

- On iOS scanning works with no network, costs nothing for each receipt and adds no package.
- The two platforms may read the same receipt differently, and a new version of a system or a recognizer can change a reading. The rules that make an expense of the text (LEDGER-500.1) have to bear with that.
- iOS says nothing when its recognition leaves small print out, on a page of any shape, and it leaves out more of it on a page that lies on its side. The app guards against that by recognizing every page in parts and the right way up (LEDGER-544.1, LEDGER-545.1), which takes longer than one look at the whole page. Print that is tiny against the width of the page still goes missing, as on a receipt of more than half a metre in one photo, or of about 35 cm in one taken wider than high. How long a part may be was measured on a Mac, and a phone may differ.
- Jest shows the rules, not the reading. What the camera and the recognition really do on an iPhone is checked by hand (LEDGER-554.1).
