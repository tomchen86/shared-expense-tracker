import type { ReceiptLine } from '@shared-expense/domain';
import {
  askForCamera,
  chooseReceipt,
  giveBack,
  openPage,
  recognizeText,
  type PagePart,
  type QuarterTurns,
  type ReceiptSource,
  type ScannedLine,
  type ScanPoint,
} from './receipt-scanner';

/** How a scan ended. */
export type ReceiptScan =
  /** Every page's text, for `readReceipt`: a page with none on it is an empty one. */
  | { outcome: 'text'; pages: ReceiptLine[][] }
  /** Nothing was chosen, or a later scan took this one's place: nothing to do or to say. */
  | { outcome: 'cancelled' }
  | {
      outcome: 'notRead';
      /**
       * `camera`: the app may not use it. `tooLong`: more pages than a receipt has.
       * `unreadable`: it could not be opened, a part of it could not be read, or it has no text.
       */
      reason: 'camera' | 'tooLong' | 'unreadable';
    };

/** LEDGER-549.1 */
const MOST_PAGES = 10;
/** LEDGER-541.1 */
const LANGUAGES = ['en-US'];
/**
 * How long a part of a page may be, in widths of the page (LEDGER-545.1). Measured: longer parts
 * lose small print, and shorter ones lose lines of a page that leans.
 */
const LONGEST_PART = 0.7;

const CANCELLED: ReceiptScan = { outcome: 'cancelled' };
const notRead = (reason: 'camera' | 'tooLong' | 'unreadable'): ReceiptScan => ({
  outcome: 'notRead',
  reason,
});

interface Scan {
  /** The system's question, camera or picker is still to come, or open: nothing was chosen yet. */
  choosing: boolean;
  /** Another scan took this one's place (LEDGER-551.1). */
  replaced: boolean;
  /** Ends the reading at once, whatever step it is in. */
  stop?: () => void;
  /** Settles once the copies are gone, and never rejects. */
  ended?: Promise<ReceiptScan>;
}

/** The scan that was started last, until it has ended. */
let latest: Scan | undefined;

/**
 * Lets the user choose a receipt from `source` and reads its text on the phone (LEDGER-541.1).
 * Calls `onReading` once something was chosen and its text is still to be read (LEDGER-542.1).
 * Never rejects.
 */
export async function scanReceipt(
  source: ReceiptSource,
  onReading: () => void = () => undefined,
): Promise<ReceiptScan> {
  const before = latest;
  if (before?.choosing) return CANCELLED;
  const scan: Scan = { choosing: true, replaced: false };
  latest = scan;
  scan.ended = takeThePlaceOf(before).then(() =>
    untilItEnds(scan, source, onReading),
  );
  return scan.ended;
}

async function takeThePlaceOf(before: Scan | undefined) {
  if (!before) return;
  before.replaced = true;
  before.stop?.();
  await before.ended;
}

async function untilItEnds(
  scan: Scan,
  source: ReceiptSource,
  onReading: () => void,
): Promise<ReceiptScan> {
  const result = await Promise.race([
    // The error of a step that failed may quote the receipt, so nobody gets it (LEDGER-552.1).
    read(scan, source, onReading).catch(() => notRead('unreadable')),
    new Promise<ReceiptScan>((resolve) => {
      scan.stop = () => resolve(CANCELLED);
    }),
  ]);
  await giveBack().catch(() => undefined);
  if (latest === scan) latest = undefined;
  return scan.replaced ? CANCELLED : result;
}

async function read(
  scan: Scan,
  source: ReceiptSource,
  onReading: () => void,
): Promise<ReceiptScan> {
  if (source === 'camera' && !(await askForCamera())) return notRead('camera');
  const count = await chooseReceipt(source, MOST_PAGES);
  scan.choosing = false;
  if (count === null) return CANCELLED;
  if (count > MOST_PAGES) return notRead('tooLong');
  onReading();
  const pages: ReceiptLine[][] = [];
  // One after another: the module holds one open page at a time.
  for (let page = 0; page < count; page += 1)
    pages.push(await readPage(scan, page));
  return pages.some((lines) => lines.length > 0)
    ? { outcome: 'text', pages }
    : notRead('unreadable');
}

/** A step of a scan whose place was taken must not reach the receipt of the one that took it. */
function goOn(scan: Scan) {
  if (scan.replaced) throw new Error('Another scan took its place');
}

async function readPage(scan: Scan, page: number): Promise<ReceiptLine[]> {
  goOn(scan);
  const { width, height, ownText } = await openPage(page);
  const recognize = async (turns: QuarterTurns) => {
    const size =
      turns % 2 ? { width: height, height: width } : { width, height };
    const readings: Reading[] = [];
    for (const part of partsOf(size)) {
      goOn(scan);
      const lines = await recognizeText(page, part, turns, LANGUAGES);
      readings.push(...lines.map((line) => readingOf(line, part, size)));
    }
    return { size, lines: withoutRepeats(readings) };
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
 * The parts a page is recognized in (LEDGER-545.1), from its top. Each lies half over the next, so
 * a line that one of them cuts stands whole in another.
 */
function partsOf({ width, height }: Size): PagePart[] {
  const length = Math.min(1, (LONGEST_PART * width) / height);
  const steps = Math.ceil((1 - length) / (length / 2));
  return Array.from({ length: steps + 1 }, (_, step) => ({
    x: 0,
    y: steps ? (1 - length) * (1 - step / steps) : 0,
    width: 1,
    height: length,
  }));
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
 * How much of the shorter one's length two readings share, and how many lines their middles are
 * apart. Their level boxes would not do: on a page that leans, these lie over the next rows.
 */
function lieOf(a: Reading, b: Reading) {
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
  return {
    shared: (Math.min(to, length) - Math.max(from, 0)) / (to - from),
    apart:
      Math.abs(ends[0].across + ends[1].across) /
      2 /
      Math.max(long.type, short.type),
  };
}

/** Whether two parts read the same printed line. Boxes that only touch are not enough. */
function isSameLine(a: Reading, b: Reading): boolean {
  const { shared, apart } = lieOf(a, b);
  return shared > 0.5 && apart < 0.5;
}

/** Whether two readings of one part are of two rows, one below the other. */
function areTwoRows(a: Reading, b: Reading): boolean {
  const { shared, apart } = lieOf(a, b);
  return shared > 0.3 && apart > 0.7;
}

/**
 * How much of an English receipt is in a reading. Other letters do not count: they are what is left
 * of digits, as in `42.9łł` for a small `42.99`.
 */
const readable = ({ text }: Reading) => text.match(/[a-z\d.,]/gi)?.length ?? 0;

/**
 * Each printed line once. Of several readings the best is, in this order:
 * - one that stays clear of its part's edges, for the box of a line that an edge cuts can end just
 *   inside it;
 * - one that is not of two rows at once, which would take the place of both;
 * - the one with the most that can be read, and then with the least besides;
 * - the one farthest from an edge.
 */
function withoutRepeats(readings: Reading[]): Reading[] {
  const isOfTwoRows = new Map(
    readings.map((reading) => {
      const same = readings.filter(
        (other) => other.part !== reading.part && isSameLine(other, reading),
      );
      return [
        reading,
        same.some((a) =>
          same.some((b) => a.part === b.part && areTwoRows(a, b)),
        ),
      ];
    }),
  );
  const bestFirst = [...readings].sort(
    (a, b) =>
      Number(b.clear > 0.5) - Number(a.clear > 0.5) ||
      Number(isOfTwoRows.get(a)) - Number(isOfTwoRows.get(b)) ||
      readable(b) - readable(a) ||
      a.text.length - b.text.length ||
      b.clear - a.clear,
  );
  const kept: Reading[] = [];
  for (const reading of bestFirst)
    if (
      !kept.some(
        (other) => other.part !== reading.part && isSameLine(other, reading),
      )
    )
      kept.push(reading);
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

/** Whether the text that a PDF's page holds itself is the receipt's (LEDGER-546.1). */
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

/** The lines as LEDGER-543.1 has them. A line of spaces is no text (LEDGER-548.1). */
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
