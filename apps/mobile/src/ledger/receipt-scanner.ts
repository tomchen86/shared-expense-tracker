import { requireOptionalNativeModule } from 'expo';

/**
 * What the system offers for scanning a receipt. What the app makes of it, LEDGER-541.3 to
 * LEDGER-562.1, is in scan-receipt. This is the only file that names the app's own module,
 * modules/receipt-scanner (ADR-0059, ADR-0084, ADR-0085), and the acceptance tests stand in for
 * it (receipt-scanner-stand-in). Where the module is not built in, as in Jest, every step rejects.
 */

/** The system's document camera, its photo picker, or its file picker for a PDF or a picture. */
export type ReceiptSource = 'camera' | 'photos' | 'files';

/** A place in a picture: fractions of its width and height from its bottom left corner. */
export interface ScanPoint {
  x: number;
  y: number;
}

/**
 * A line of text where the system found it, by its corners. They are named as someone reading
 * the text sees them: for print that runs up or down, `topRight` is above or below `topLeft`.
 */
export interface ScannedLine {
  text: string;
  topLeft: ScanPoint;
  topRight: ScanPoint;
  bottomRight: ScanPoint;
  bottomLeft: ScanPoint;
}

export interface OpenedPage {
  /** The page's size as it is shown. Only the ratio of the two counts. */
  width: number;
  height: number;
  /**
   * The text a PDF's page holds itself, a line at a time, each with the corners of its level
   * box on the page as it is shown. None for a picture, and where the system cannot give it.
   */
  ownText: ScannedLine[];
}

/** A part of a page: fractions of its width and height, from its bottom left corner. */
export interface PagePart extends ScanPoint {
  width: number;
  height: number;
}

/** How many quarter turns to the right a page is given before its text is recognized. */
export type QuarterTurns = 0 | 1 | 2 | 3;

/** The app's own module. Null where it is not built in, as in Jest. On iOS it has no optional step. */
const builtIn = requireOptionalNativeModule<{
  androidLevel?(): Promise<number>;
  findDocumentCamera?(): Promise<DocumentCamera>;
  downloadDocumentCamera?(): Promise<void>;
  askForCamera(): Promise<boolean>;
  /** Null, or nothing at all, when the user closed it. */
  choose(source: ReceiptSource, limit: number): Promise<number | null>;
  open(page: number): Promise<OpenedPage>;
  recognize(
    page: number,
    part: PagePart,
    turns: QuarterTurns,
    languages: readonly string[],
  ): Promise<ScannedLine[]>;
  findCodes(page: number, part: PagePart): Promise<Uint8Array[]>;
  textOfBig5(bytes: Uint8Array): string | null;
  giveBack(): Promise<void>;
}>('ReceiptScanner');

function native() {
  if (!builtIn) throw new Error('This phone cannot scan a receipt');
  return builtIn;
}

/**
 * Which Android the phone has, by its API level (`Build.VERSION.SDK_INT`): 27 is Android 8.1, and
 * 28 is Android 9. Null on an iPhone, and wherever the module does not have this step.
 */
export const androidLevel = async (): Promise<number | null> =>
  (await native().androidLevel?.()) ?? null;

/**
 * How the system's document camera stands. On Android the module finds it out in this order:
 * - `none`: this phone cannot have it. `isGooglePlayServicesAvailable` says that Google Play
 *   services are missing, disabled or invalid, or the system that the phone has less memory than
 *   the 1.7 GB that Google's scanner needs. It comes first, since such a phone has no scanner
 *   downloaded either, and would be asked to download what it cannot have.
 * - `notDownloaded`: Google Play services need an update or are being updated, whichever call says
 *   so, or `areModulesAvailable` says that they do not have the scanner yet. `chooseReceipt` would
 *   open a screen of Google's that waits for it, and that Back may not leave without a network.
 * - `ready`: it can open. So it is where the module does not have this step, as on iOS.
 *
 * Never by `getStartScanIntent`: Google Play services may download what an app uses, and this step
 * downloads nothing.
 */
export type DocumentCamera = 'ready' | 'notDownloaded' | 'none';

/**
 * Finds out how the document camera stands, and opens and downloads nothing. It asks Google Play
 * services, which photos and files do without, and which may never answer. Rejects when it cannot
 * tell.
 */
export const findDocumentCamera = async (): Promise<DocumentCamera> =>
  (await native().findDocumentCamera?.()) ?? 'ready';

/**
 * Asks the system to download the document camera now, over mobile data too, because the user is
 * waiting for it: the other request that Google Play services take may wait for Wi-Fi and an idle
 * phone. Resolves once they have taken the request, not once the document camera is there, and
 * rejects when they do not take it.
 */
export const downloadDocumentCamera = async (): Promise<void> =>
  native().downloadDocumentCamera?.();

/**
 * Whether the app may use the camera. The system asks the user when nobody has decided yet, and
 * only then, as for Move to a New Phone (SHARING-376.2). True without asking where the system's
 * document camera needs no permission of the app's.
 */
export const askForCamera = async (): Promise<boolean> =>
  native().askForCamera();

/**
 * Opens the system's camera or picker. Resolves as soon as the user has chosen, before anything
 * is loaded, with the number of pages, in the order of LEDGER-541.3: each page scanned, each photo,
 * each page of a PDF, or 1 for a file with a picture. Resolves with null when the user closes it,
 * in any way, a swipe included, without choosing, and when it went without an answer, as on Android
 * when the user goes to the home screen and comes back by the app's icon. The photo picker, and a
 * document camera that can, lets the user choose at most `limit`; a file picker that takes the
 * photo picker's place may give more. Rejects when it cannot open, when the camera fails, and when
 * the file cannot be opened: one that is damaged, empty or locked with a password, is neither a PDF
 * nor a picture, or is a TIFF of several pages, or on Android any TIFF. Any other file with several
 * pictures counts as one page.
 *
 * A step that never ended would stand in the way of every later scan (LEDGER-551.1), and only the
 * module can tell a user who takes long from an app that does not answer. So it also rejects when
 * the app that keeps a chosen file does not hand it over. What was chosen for an earlier scan, or
 * for an earlier run of the app, is never the answer, however late it comes.
 */
export const chooseReceipt = async (
  source: ReceiptSource,
  limit: number,
): Promise<number | null> => (await native().choose(source, limit)) ?? null;

/**
 * Loads a page of what was chosen last, the first being 0: turned as the photo's or the PDF
 * page's own mark says, and cut to what a PDF shows of it. Of a photo or a file with several
 * pictures, it loads the one that the file names as its main one, which need not be the first.
 * The page that is still open is given again, not loaded a second time. Rejects when the page cannot
 * be loaded, and for a photo that is such a TIFF.
 */
export const openPage = async (page: number): Promise<OpenedPage> =>
  native().open(page);

/**
 * The text the system recognizes in a part of an opened page, in no order, once the page has been
 * given `turns`. The part counts on the page so turned, and each line's corners are fractions of
 * the part. A line that the part's edge cuts through comes back wrong or not at all, and small
 * print in a long part may not come back. Android's recognizer reads any language in Latin letters,
 * and takes no `languages`. Rejects when recognition fails.
 */
export const recognizeText = async (
  page: number,
  part: PagePart,
  turns: QuarterTurns,
  languages: readonly string[],
): Promise<ScannedLine[]> => native().recognize(page, part, turns, languages);

/**
 * The QR codes that the system finds in a part of an opened page, in no order: of each the bytes
 * that are in it, exactly, as a text in Big5 or one cut in the middle of a character needs them.
 * They are found whichever way they are turned, the page is not turned for them, and the part
 * counts on the page as it lies. A code that the part's edge cuts, or that is too small or too
 * blurred, is left out without a word; some are found only on the whole page, and some only in a
 * part. Rejects when the system cannot look, which is not the same as finding none, and when it
 * finds a code whose bytes cannot be had: left out without a word, that could be a second invoice's
 * (LEDGER-601.1).
 */
export const findCodes = async (
  page: number,
  part: PagePart,
): Promise<Uint8Array[]> => native().findCodes(page, part);

/**
 * The text that these bytes are in Big5, which both systems know and the app's JavaScript does
 * not. Null when they are no text in it. Not a step of a scan: it answers at once, and needs no
 * page.
 */
export const textOfBig5 = (bytes: Uint8Array): string | null =>
  native().textOfBig5(bytes);

/**
 * Deletes every copy the module holds when this is called, in memory and in files, those that an
 * earlier run of the app left included, and resolves once they are gone. Only a step that is
 * already at work on a page keeps it, until it ends; a photo that arrives later is not opened, and
 * its step rejects. The user's own photo or file stays where it is, and so does what is chosen
 * after the call.
 */
export const giveBack = async (): Promise<void> => native().giveBack();
