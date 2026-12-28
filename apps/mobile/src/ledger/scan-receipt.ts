import {
  currencyDecimals,
  readInvoice,
  type ReceiptLine,
  type ReceiptReading,
} from '@shared-expense/domain';
import {
  androidLevel,
  askForCamera,
  chooseReceipt,
  downloadDocumentCamera,
  findCodes,
  findDocumentCamera,
  giveBack,
  openPage,
  recognizeText,
  textOfBig5,
  type DocumentCamera,
  type PagePart,
  type QuarterTurns,
  type ReceiptSource,
  type ScannedLine,
  type ScanPoint,
} from './receipt-scanner';

/** Android 9 (LEDGER-560.1), by its API level. */
const OLDEST_ANDROID = 28;

const isNewEnough = (android: number | null) =>
  android === null || android >= OLDEST_ANDROID;

/**
 * Whether receipts can be scanned on this phone, for a screen that is to offer it (LEDGER-560.1).
 * Never rejects.
 */
export const canScanReceipts = (): Promise<boolean> =>
  androidLevel().then(isNewEnough, () => false);

/** Whether a receipt is ever read in `currency` (LEDGER-501.1). */
export const canReadReceiptsIn = (currency: string) =>
  currencyDecimals(currency) === 2;

/**
 * Has the system download the document camera ahead of the first scan with it, where it is not
 * downloaded yet (LEDGER-562.1). Never rejects, and does not say whether the system will. No screen
 * waits for it: it may resolve at once, or only when the system has answered, if it ever does.
 */
export async function downloadScanner(): Promise<void> {
  try {
    if (
      isNewEnough(await androidLevel()) &&
      (await findDocumentCamera()) === 'notDownloaded'
    )
      await downloadDocumentCamera();
  } catch {
    // The first scan with the camera says how it stands.
  }
}

/** How a scan ended. */
export type ReceiptScan =
  /** Every page's text, for `readReceipt`: a page with none on it is an empty one. */
  | { outcome: 'text'; pages: ReceiptLine[][] }
  /** What the QR codes of a Taiwan e-invoice say, in TWD: no page was recognized (LEDGER-599.1). */
  | { outcome: 'invoice'; reading: ReceiptReading }
  /** Nothing was chosen, or the scan was ended before its text was there: nothing to do or to say. */
  | { outcome: 'cancelled' }
  | {
      outcome: 'notRead';
      /**
       * `camera`: the app may not use it. `tooLong`: more pages than a receipt has.
       * `unreadable`: it could not be opened, a part of it could not be read, or it has no text.
       * `notDownloaded`: the document camera is not on the phone yet, and the system was asked to
       * download it. `noScanner`: this phone cannot have it, or cannot scan at all.
       */
      reason:
        'camera' | 'tooLong' | 'unreadable' | 'notDownloaded' | 'noScanner';
    };

/** LEDGER-549.2 */
const MOST_PAGES = 10;
/** LEDGER-541.3 */
const LANGUAGES = ['en-US'];
/**
 * How long the parts of a page are, in widths of the page: the longest that LEDGER-545.1 allows, and
 * shorter ones. A page is read in both, because each loses lines that the other has. Measured on
 * iOS 27.2: of a whole receipt of 33 cm or more in one photo, long parts can lose every amount;
 * short ones lose lines here and there of any receipt that leans. On Android 17 long parts alone
 * are enough for an upright photo of up to 50 cm. In a wide photo they lose lines and misread an
 * amount from 30 cm on, and of 55 cm in an upright one they lost 104 of 294 lines, both together 22.
 */
const PART_LENGTHS = [0.7, 0.3];
/** The same for codes, which are looked for on the whole page too, however long it is (LEDGER-600.1). */
const CODE_PART_LENGTHS = [Infinity, 0.7];

/** How long the system may take to say how the document camera stands (LEDGER-561.1). */
const FIND_CAMERA_MS = 5_000;

const CANCELLED: ReceiptScan = { outcome: 'cancelled' };
type NotRead = Extract<ReceiptScan, { outcome: 'notRead' }>;
const notRead = (reason: NotRead['reason']): NotRead => ({
  outcome: 'notRead',
  reason,
});

interface Scan {
  /** The system's question, camera or picker is still to come, or open: nothing was chosen yet. */
  choosing: boolean;
  /** One of the three is open, and the user's to close (LEDGER-588.1). */
  open: boolean;
  /** Its screen ended it (LEDGER-588.1), or another scan took its place (LEDGER-551.1). */
  over: boolean;
  /** Has it say so at once, whatever step it is in. */
  stop?: () => void;
  /** Settles once the copies are gone, and never rejects. */
  ended?: Promise<ReceiptScan>;
}

/** The scan that was started last, until it has ended. */
let latest: Scan | undefined;

/**
 * Lets the user choose a receipt from `source` and reads its text on the phone (LEDGER-541.3).
 * Calls `onReading` once something was chosen and its text is still to be read (LEDGER-542.1).
 * Ends as cancelled, and goes no further, once `signal` is aborted (LEDGER-588.1). Looks for a Taiwan
 * e-invoice's codes first when the expense's `currency` is TWD (LEDGER-599.1). Never rejects.
 */
export async function scanReceipt(
  source: ReceiptSource,
  onReading: () => void = () => undefined,
  signal?: AbortSignal,
  currency?: string,
): Promise<ReceiptScan> {
  const before = latest;
  if (before && (before.open || (before.choosing && !before.over)))
    return CANCELLED;
  const scan: Scan = { choosing: true, open: false, over: false };
  latest = scan;
  signal?.addEventListener('abort', () => end(scan));
  scan.ended = takeThePlaceOf(before).then(() =>
    untilItEnds(scan, source, onReading, currency),
  );
  return scan.ended;
}

async function takeThePlaceOf(before: Scan | undefined) {
  if (!before) return;
  end(before);
  await before.ended;
}

/** Ends it at once, or as soon as the user has closed what is open. */
function end(scan: Scan) {
  scan.over = true;
  if (!scan.open) scan.stop?.();
}

async function untilItEnds(
  scan: Scan,
  source: ReceiptSource,
  onReading: () => void,
  currency?: string,
): Promise<ReceiptScan> {
  const result = await Promise.race([
    // The error of a step that failed may quote the receipt, so nobody gets it (LEDGER-552.3).
    read(scan, source, onReading, currency).catch(() => notRead('unreadable')),
    new Promise<ReceiptScan>((resolve) => {
      scan.stop = () => resolve(CANCELLED);
    }),
  ]);
  await giveBack().catch(() => undefined);
  if (latest === scan) latest = undefined;
  return scan.over ? CANCELLED : result;
}

async function read(
  scan: Scan,
  source: ReceiptSource,
  onReading: () => void,
  currency?: string,
): Promise<ReceiptScan> {
  // It may have been ended while it waited for the one before.
  goOn(scan);
  if (!isNewEnough(await androidLevel())) return notRead('noScanner');
  const missing = source === 'camera' && (await whyNoCamera(scan));
  if (missing) return notRead(missing);
  const count = await untilClosed(scan, () =>
    chooseReceipt(source, MOST_PAGES),
  );
  scan.choosing = false;
  if (count === null) return CANCELLED;
  if (count > MOST_PAGES) return notRead('tooLong');
  onReading();
  const reading = currency === 'TWD' ? await readCodes(scan, count) : undefined;
  if (reading) return { outcome: 'invoice', reading };
  const pages: ReceiptLine[][] = [];
  // One after another: the module holds one open page at a time.
  for (let page = 0; page < count; page += 1)
    pages.push(await readPage(scan, page));
  return pages.some((lines) => lines.length > 0)
    ? { outcome: 'text', pages }
    : notRead('unreadable');
}

/** Why the document camera is not to be opened, if it is not (LEDGER-550.1, LEDGER-561.1). */
async function whyNoCamera(scan: Scan): Promise<NotRead['reason'] | undefined> {
  const camera = await howTheCameraStands();
  goOn(scan);
  if (camera === 'none') return 'noScanner';
  if (camera === 'notDownloaded') {
    // The scan does not wait for the answer (LEDGER-562.1).
    downloadDocumentCamera().catch(() => undefined);
    return 'notDownloaded';
  }
  return (await untilClosed(scan, askForCamera)) ? undefined : 'camera';
}

/** Opens the system's question, camera or picker. A scan that was ended goes on neither to it nor from it. */
async function untilClosed<T>(scan: Scan, open: () => Promise<T>): Promise<T> {
  goOn(scan);
  scan.open = true;
  const answer = await open().finally(() => {
    scan.open = false;
  });
  goOn(scan);
  return answer;
}

/**
 * Rejects when the system does not say in time. What it says later changes nothing, also when the
 * timer has not ended: Android stops an app's timers while it is in the background.
 */
const howTheCameraStands = () =>
  new Promise<DocumentCamera>((resolve, reject) => {
    const tooLate = () => reject(new Error('No answer'));
    const asked = Date.now();
    const over = setTimeout(tooLate, FIND_CAMERA_MS);
    findDocumentCamera()
      .then(
        (camera) =>
          Date.now() - asked > FIND_CAMERA_MS ? tooLate() : resolve(camera),
        reject,
      )
      .finally(() => clearTimeout(over));
  });

/** So many readings are compared with all the others before the app answers a tap again. */
const AT_ONCE = 200;

/** Does it for each. A page may have thousands, and the app answers no tap while it works. */
async function forEach(
  readings: Reading[],
  scan: Scan,
  work: (reading: Reading) => void,
) {
  for (const [index, reading] of readings.entries()) {
    if (index % AT_ONCE === AT_ONCE - 1) {
      await new Promise((resolve) => setTimeout(resolve));
      goOn(scan);
    }
    work(reading);
  }
}

/** A step of a scan that was ended must not reach the receipt of a later one. */
function goOn(scan: Scan) {
  if (scan.over) throw new Error('The scan was ended');
}

/** What the codes on the pages say when they are an invoice's, or those of more than one (LEDGER-599.1). */
async function readCodes(
  scan: Scan,
  count: number,
): Promise<ReceiptReading | undefined> {
  const codes: Uint8Array[] = [];
  for (let page = 0; page < count; page += 1) {
    goOn(scan);
    for (const part of partsOf(await openPage(page), CODE_PART_LENGTHS)) {
      goOn(scan);
      const found = await findCodes(page, part).catch(() => undefined);
      // It may have missed a second invoice's (LEDGER-601.1).
      if (!found) return undefined;
      codes.push(...found);
    }
  }
  return readInvoice(codes, textOfBig5);
}

async function readPage(scan: Scan, page: number): Promise<ReceiptLine[]> {
  goOn(scan);
  const { width, height, ownText } = await openPage(page);
  const recognize = async (turns: QuarterTurns) => {
    const size =
      turns % 2 ? { width: height, height: width } : { width, height };
    const readings: Reading[] = [];
    for (const part of partsOf(size, PART_LENGTHS)) {
      goOn(scan);
      const lines = await recognizeText(page, part, turns, LANGUAGES);
      readings.push(...lines.map((line) => readingOf(line, part, size)));
    }
    return { size, lines: await withoutRepeats(readings, scan) };
  };
  if (isReceiptText(ownText, { width, height }))
    return receiptLines(ownText, { width, height });
  const asItLies = await recognize(0);
  const turns = turnsToReadUpright(asItLies.lines, asItLies.size);
  const { lines, size } = turns ? await recognize(turns) : asItLies;
  return receiptLines(lines, size);
}

interface Size {
  width: number;
  height: number;
}

/**
 * The parts a page is looked at in (LEDGER-545.1), those of each length from the top. Each lies
 * half over the next, so a line that one of them cuts stands whole in another.
 */
function partsOf(
  { width, height }: Size,
  inWidths: readonly number[],
): PagePart[] {
  const lengths = inWidths.map((length) =>
    Math.min(1, (length * width) / height),
  );
  // A page so low that it is one part either way is read once.
  return [...new Set(lengths)].flatMap((length) => {
    const steps = Math.ceil((1 - length) / (length / 2));
    return Array.from({ length: steps + 1 }, (_, step) => ({
      x: 0,
      y: steps ? (1 - length) * (1 - step / steps) : 0,
      width: 1,
      height: length,
    }));
  });
}

/** A line that was recognized in a part, with its corners on the whole page. */
interface Reading extends ScannedLine {
  part: PagePart;
  /** How far it stays from the edges of its part that cut the page, in heights of the line. */
  clear: number;
  /** The line from the middle of its left end to that of its right, in the page's own lengths. */
  start: ScanPoint;
  end: ScanPoint;
  type: number;
}

const CORNERS = ['topLeft', 'topRight', 'bottomRight', 'bottomLeft'] as const;

const middle = (a: ScanPoint, b: ScanPoint): ScanPoint => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});
const between = (a: ScanPoint, b: ScanPoint) =>
  Math.hypot(b.x - a.x, b.y - a.y);

function readingOf(line: ScannedLine, part: PagePart, size: Size): Reading {
  const onPage = ({ x, y }: ScanPoint): ScanPoint => ({
    x: part.x + x * part.width,
    y: part.y + y * part.height,
  });
  const placed = {
    text: line.text,
    topLeft: onPage(line.topLeft),
    topRight: onPage(line.topRight),
    bottomRight: onPage(line.bottomRight),
    bottomLeft: onPage(line.bottomLeft),
  };
  const inLengths = ({ x, y }: ScanPoint): ScanPoint => ({
    x: x * size.width,
    y: y * size.height,
  });
  const [topLeft, topRight, bottomRight, bottomLeft] = CORNERS.map((corner) =>
    inLengths(placed[corner]),
  );
  const heights = CORNERS.map((corner) => placed[corner].y);
  const [bottom, top] = [part.y, part.y + part.height];
  const type = Math.max(
    between(topLeft, bottomLeft),
    between(topRight, bottomRight),
  );
  // An edge of the page cuts nothing.
  const below = bottom > 0 ? Math.min(...heights) - bottom : 1;
  const above = top < 1 ? top - Math.max(...heights) : 1;
  return {
    ...placed,
    part,
    clear: (Math.min(below, above) * size.height) / type,
    start: middle(topLeft, bottomLeft),
    end: middle(topRight, bottomRight),
    type,
  };
}

/**
 * How two readings lie that share more than half of the shorter one's length: in one line when they
 * are less than half a line apart, and in two rows when they are more. Boxes that only touch are not
 * enough, and level ones would not do: on a page that leans, these lie over the next rows.
 */
function lieOf(a: Reading, b: Reading): 'oneLine' | 'twoRows' | undefined {
  const [long, short] =
    between(a.start, a.end) >= between(b.start, b.end) ? [a, b] : [b, a];
  const length = between(long.start, long.end);
  const [x, y] = [
    (long.end.x - long.start.x) / length,
    (long.end.y - long.start.y) / length,
  ];
  // Along the longer line and across it, from where it starts.
  const place = (point: ScanPoint) => {
    const [right, up] = [point.x - long.start.x, point.y - long.start.y];
    return { along: right * x + up * y, across: up * x - right * y };
  };
  const ends = [place(short.start), place(short.end)];
  const [from, to] = [
    Math.min(ends[0].along, ends[1].along),
    Math.max(ends[0].along, ends[1].along),
  ];
  if (Math.min(to, length) - Math.max(from, 0) <= (to - from) / 2) return;
  const apart = Math.abs(ends[0].across + ends[1].across) / 2;
  return apart < Math.max(long.type, short.type) / 2 ? 'oneLine' : 'twoRows';
}

/** Whether one ends above where the other starts, by more than half a line: a quick no for most pairs. */
const isAbove = (a: Reading, b: Reading) =>
  Math.min(a.start.y, a.end.y) - Math.max(b.start.y, b.end.y) >
  Math.max(a.type, b.type) / 2;

const isSameLine = (a: Reading, b: Reading) =>
  !isAbove(a, b) && !isAbove(b, a) && lieOf(a, b) === 'oneLine';

/**
 * How much of an English receipt is in a reading. Other letters do not count: they are what is left
 * of digits, as in `42.9łł` for a small `42.99`.
 */
const readable = ({ text }: Reading) => text.match(/[a-z\d.,]/gi)?.length ?? 0;

/**
 * Each printed line once. Of several readings the best is, in this order:
 * - one that stays clear of its part's edges, for the box of a line that an edge cuts can end just
 *   inside it;
 * - one that lies over a single row, for a part now and then reads two rows as one, and the other row
 *   would be lost with it;
 * - the one with the most that can be read, and then with the least besides;
 * - the one that most parts agree on;
 * - the one of the shorter part, where small print is read better.
 */
async function withoutRepeats(
  readings: Reading[],
  scan: Scan,
): Promise<Reading[]> {
  const agreeing = new Map<Reading, number>();
  const partsThatAgreeOn = (reading: Reading) => agreeing.get(reading) ?? 0;
  // Another part has two rows where these have one line.
  const overTwoRows = new Set<Reading>();
  await forEach(readings, scan, (reading) => {
    const same = readings.filter((other) => isSameLine(other, reading));
    agreeing.set(
      reading,
      same.filter((other) => other.text === reading.text).length,
    );
    const others = same.filter((other) => other.part !== reading.part);
    if (
      others.some((a) =>
        others.some((b) => a.part === b.part && lieOf(a, b) === 'twoRows'),
      )
    )
      overTwoRows.add(reading);
  });
  const bestFirst = [...readings].sort(
    (a, b) =>
      Number(b.clear > 0.5) - Number(a.clear > 0.5) ||
      Number(overTwoRows.has(a)) - Number(overTwoRows.has(b)) ||
      readable(b) - readable(a) ||
      a.text.length - b.text.length ||
      partsThatAgreeOn(b) - partsThatAgreeOn(a) ||
      a.part.height - b.part.height,
  );
  const kept: Reading[] = [];
  await forEach(bestFirst, scan, (reading) => {
    if (
      !kept.some(
        (other) => other.part !== reading.part && isSameLine(other, reading),
      )
    )
      kept.push(reading);
  });
  return kept;
}

/** How many quarter turns to the left of upright a line reads. */
function turnsOf({ topLeft, topRight }: ScannedLine, size: Size): QuarterTurns {
  const across = (topRight.x - topLeft.x) * size.width;
  const up = (topRight.y - topLeft.y) * size.height;
  if (Math.abs(across) >= Math.abs(up)) return across < 0 ? 2 : 0;
  return up > 0 ? 1 : 3;
}

/**
 * The turns after which the characters that read in one direction, more than in any other, read
 * upright (LEDGER-544.1). None when no direction has more than every other.
 */
function turnsToReadUpright(lines: ScannedLine[], size: Size): QuarterTurns {
  const characters = [0, 0, 0, 0];
  for (const line of lines) characters[turnsOf(line, size)] += line.text.length;
  const most = Math.max(...characters);
  const ways = ([0, 1, 2, 3] as const).filter(
    (turns) => characters[turns] === most,
  );
  return ways.length === 1 ? ways[0] : 0;
}

/**
 * A number with a point or a comma and exactly two digits at its end, which is no part of a date
 * such as 14.05.26.
 */
const AMOUNT = /(?<![\d.,])\d+(?:[.,]\d{3})*[.,]\d{2}(?![.,]?\d)/g;

/** Whether the text that a PDF's page holds itself is the receipt's (LEDGER-546.2). */
function isReceiptText(lines: ScannedLine[], size: Size): boolean {
  let [amounts, characters, upright] = [0, 0, 0];
  for (const line of lines) {
    const box = levelBox(line);
    amounts += line.text.match(AMOUNT)?.length ?? 0;
    characters += line.text.length;
    if (box.width * size.width > box.height * size.height)
      upright += line.text.length;
  }
  return amounts >= 2 && upright * 2 > characters;
}

/** The level box around a line, counted from the page's top left corner. */
function levelBox(line: ScannedLine) {
  const xs = CORNERS.map((corner) => line[corner].x);
  const ys = CORNERS.map((corner) => line[corner].y);
  const [left, top] = [Math.min(...xs), Math.max(...ys)];
  return {
    x: left,
    y: 1 - top,
    width: Math.max(...xs) - left,
    height: top - Math.min(...ys),
  };
}

/** The lines as LEDGER-543.1 has them. A line of spaces is no text (LEDGER-548.3). */
const receiptLines = (lines: ScannedLine[], size: Size): ReceiptLine[] =>
  lines
    .filter(({ text }) => text.trim())
    .map((line) => {
      const { text, topLeft, topRight } = line;
      return {
        text,
        ...levelBox(line),
        slope:
          turnsOf(line, size) % 2
            ? 0
            : (topLeft.y - topRight.y) / (topRight.x - topLeft.x) || 0,
      };
    });
