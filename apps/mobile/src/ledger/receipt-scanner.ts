/**
 * What the system offers for scanning a receipt, and nothing it decides: LEDGER-541.1 to
 * LEDGER-553.1 say what the app makes of it, in scan-receipt. This is the only file that names
 * the app's own module, modules/receipt-scanner (ADR-0059, ADR-0084), and the acceptance tests
 * stand in for it (receipt-scanner-stand-in). Where the module is not built in, as on Android
 * and in Jest, every step rejects.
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
 * the text sees them: on a page that lies on its side, `topRight` is above or below `topLeft`.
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
   * box on the page as it is shown. None for a picture.
   */
  ownText: ScannedLine[];
}

/** A part of a page: fractions of its width and height, from its bottom left corner. */
export interface PagePart extends ScanPoint {
  width: number;
  height: number;
}

const notBuiltIn = (): Promise<never> =>
  Promise.reject(new Error('This phone cannot scan a receipt'));

/**
 * Whether the app may use the camera. The system asks the user when nobody has decided yet, and
 * only then, as for Move to a New Phone (SHARING-376.2).
 */
export const askForCamera: () => Promise<boolean> = notBuiltIn;

/**
 * Opens the system's camera or picker. Resolves as soon as the user has chosen, before anything
 * is loaded, with the number of pages: each page scanned, each photo in the order chosen, each
 * page of a PDF, or each picture in a file. Resolves with null when the user closes it, in any
 * way, without choosing. The photo picker lets the user choose at most `limit`. Rejects when it
 * cannot open, when the camera fails, and when the file cannot be opened: one that is damaged,
 * empty or locked with a password, or neither a PDF nor a picture.
 */
export const chooseReceipt: (
  source: ReceiptSource,
  limit: number,
) => Promise<number | null> = notBuiltIn;

/**
 * Loads a page of what was chosen last, the first being 0: turned as the photo's or the PDF
 * page's own mark says, and cut to what a PDF shows of it. Rejects when it cannot be loaded.
 */
export const openPage: (page: number) => Promise<OpenedPage> = notBuiltIn;

/**
 * The text the system recognizes in a part of an opened page, in no order, each line's corners
 * in fractions of that part. A line that the part's edge cuts through comes back wrong or not at
 * all. Rejects when recognition fails.
 */
export const recognizeText: (
  page: number,
  part: PagePart,
  languages: readonly string[],
) => Promise<ScannedLine[]> = notBuiltIn;

/**
 * Deletes every copy the module holds of what was chosen, in memory and in files, those that an
 * earlier run of the app left included. A step still at work on one may then reject.
 */
export const giveBack: () => Promise<void> = notBuiltIn;
