# ADR-0084: The phone's own system scans a receipt and reads its text

- Date: 2026-12-23
- Status: Accepted

## Context

Adding an expense from its receipt (#487) needs a picture of the receipt, from the camera, a photo or a file, and the text on it with the place of every line. The issue has the phone read it and upload neither the picture nor the text. ADR-0059 says where native code of the app's own lives and how tests stand in for it, not what reads a receipt.

iOS has a document camera, a photo picker, a file picker, text recognition (Vision) and a reader of PDFs (PDFKit). A prototype read receipts with them. None of the app's packages offers the document camera, the recognition or a PDF's text.

Other ways considered:

- A service on the network reads receipts better, but the picture leaves the phone, it needs a network and an account, and someone pays for each receipt.
- One recognizer for both platforms, such as ML Kit or Tesseract, in the app: the same reading on both, for a larger app, a package to keep up with, and on iOS no better reading than the system's.
- Packages from others for the document camera and the recognition: two or three of them, each with its own idea of where a line stands, for a few hundred lines of Swift that ADR-0059 already has a place for.
- The system's language model to read the receipt: in the prototype it made up a receipt, amounts included.

## Decision

- On each platform the system's own document scanner and text recognition read a receipt, on the phone, in one local module, `modules/receipt-scanner` (ADR-0059). No language model takes part.
- The module offers what the system does, step by step, and decides nothing: ask for the camera, let the user choose, open a page with the text it holds itself, recognize a part of a page, turned as the app says, and delete the copies. `apps/mobile/src/ledger/receipt-scanner.ts` is the only file that names it.
- Everything a requirement states is in TypeScript, in one place for both platforms: which pages are recognized, in which language, which way up and in which parts, how the corners of a line become its place, how many pages there may be, when nothing was read, and when the copies go.
- Android (#491) fills the same steps with what its system offers. It is free in how: which scanner and recognizer, whether the camera needs to be asked for, and how it finds a line's corners, as long as each step gives what that file says.

## Consequences

- Scanning works with no network, costs nothing for each receipt and adds no package on iOS.
- The two platforms read the same receipt differently, and a new version of a system can change a reading. The rules that make an expense of the text (LEDGER-500.1) bear with that, and say when the figures do not add up.
- The system says nothing when it leaves small print out, on a page of any shape, and leaves out more of it on a page that lies on its side. The app guards against that by recognizing every page in parts and the right way up (LEDGER-544.1, LEDGER-545.1), which takes longer than one look at the whole page. Print that is tiny against the width of the page still goes missing, as on a receipt of more than half a metre in one photo. How long a part may be was measured on a Mac, and a phone may differ.
- Jest shows the rules, not the reading. What the camera and the recognition really do is checked by hand on a phone (LEDGER-554.1).
