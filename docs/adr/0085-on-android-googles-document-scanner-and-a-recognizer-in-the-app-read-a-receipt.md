# ADR-0085: On Android, Google's document scanner and a recognizer in the app read a receipt

- Date: 2026-12-23
- Status: Accepted

## Context

ADR-0084 has a receipt scanned and read on the phone, by one module with the same steps on both platforms, and leaves to #491 which scanner and recognizer do it on Android. Android has a photo picker, a file picker and a reader of PDFs, but no document camera and no text recognition of its own. Google's ML Kit has both.

Other ways considered, tried on made-up receipts where a number is given:

- ML Kit's recognizer as Google Play services download it (`play-services-mlkit-text-recognition` 19.0.2) adds 0.18 MB to the app's download instead of 5.8 MB, and read the same text. With no network it fails until its model has been downloaded, for a photo or a file too.
- Tesseract reports nothing to anyone. With the paper 5 degrees askew it read 56 of 160 lines wrong, and at 8 degrees 92 of 158. The scanner would still be Google's.
- `expo-camera`'s own scan function opens the same scanner, but cannot limit the pages or leave out the import from the gallery, and takes a scanner that failed for one that the user closed.
- A camera screen of the app's own works without Google Play services, but finding the edges of the paper, straightening it and scanning several pages would all be the app's to do.

## Decision

- The document camera on Android is Google's document scanner, `com.google.android.gms:play-services-mlkit-document-scanner` 16.0.0, with the import from the gallery off, at most 10 pages, and in its simplest mode. Photos and files come from the system's pickers.
- The text is recognized by the ML Kit recognizer that is built into the app, `com.google.mlkit:text-recognition` 16.0.1.
- `modules/receipt-scanner` gets three more steps: whether the phone can scan at all, how its document camera stands, and asking the system to download it. What follows from an answer is in TypeScript, like the other rules (ADR-0084). A scanner that is not there is not opened: with no network, Google's screen for that may not close.
- Receipts are scanned on Android 9 and later. The reader of pictures that older systems have ignores which way up a photo is and takes damaged ones, and nobody here can check another one on a phone that old.

## Consequences

- Google's libraries send Google reports of their use: the phone and its language, the app's version, an identifier of the installation and, from the scanner, one of the phone, what was done, how long it took, errors, and the size, format and number of the pictures. By Google's terms the pictures and the text are never sent. The reports cannot be turned off, and the terms forbid interfering with them. The library that reads QR codes, which came with `expo-camera`, sends the same kind. The app's privacy notice and the store's data-safety form have to say so.
- The scanner is not part of the app. Its first use needs a network, and a phone without Google Play services, or with less than 1.7 GB of memory, cannot scan with the camera. Photos and files are read on such a phone too, and without a network from the first time on.
- Both libraries come under Google's terms and are not open source. They need no account, no key and no payment.
- Android cannot read a TIFF.
- The two platforms read a receipt differently. Of 4,086 lines Android got 253 names of items wrong, mostly an `O` read as `0`, and 4 amounts.
- All this was seen on emulators. What a phone's camera makes of real paper is checked by hand (LEDGER-563.1).
