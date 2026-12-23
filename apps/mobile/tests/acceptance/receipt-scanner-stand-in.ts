import { TextDecoder } from 'node:util';
import type {
  DocumentCamera,
  OpenedPage,
  PagePart,
  QuarterTurns,
  ReceiptSource,
  ScannedLine,
  ScanPoint,
} from '../../src/ledger/receipt-scanner';

// What the acceptance tests put in the place of ledger/receipt-scanner, the one file through
// which the app reaches the system's document camera, pickers and text recognition (ADR-0059,
// ADR-0084). A test file stands in for it with
//
//   jest.mock('../../src/ledger/receipt-scanner', () =>
//     jest.requireActual('./receipt-scanner-stand-in'),
//   );
//
// It answers as iOS does (measured with Vision and PDFKit on macOS 27.3): corners count from the
// bottom left and turn with the text; lines come in no order; recognition leaves print out,
// without saying so, that is small against the length of the part, sooner when it does not read
// upright, and all of that in one look at the whole page; a line that the edge of a part cuts
// comes back wrong, or not at all when little of it is left, and one near an edge may read a
// little differently. Of QR codes it gives the bytes (measured with Core Image on macOS 27.3 and
// with ML Kit on Android 17): in no order, one that the edge of a part cuts not at all, some only
// in one look at the whole page and some only in a part, and never a code read wrong. It holds one
// open page at a time, as both modules do. A step can be slow, be held until the test lets it go
// on, or fail.
// Every step the app takes is in `scanner.calls`, in order.
//
// The phone is an iPhone until a test makes it an Android (`onAndroid`), whose document camera is
// answered for as Google's was on Android 15 and 17. A test file is one run of the app in which the
// phone changes from test to test: ask for its Android and its document camera at every scan.

export interface StandInPage {
  /** The page's size as it is shown: 1000 by 1250 unless given. */
  width?: number;
  height?: number;
  /** A PDF's own text. */
  ownText?: ScannedLine[];
  /** What is printed on it: what the system recognizes. */
  print?: ScannedLine[];
  /** The QR codes on it. */
  codes?: StandInCode[];
  /** How many milliseconds the system takes to recognize a part of it. */
  takes?: number;
}

/** A QR code on a page. */
export interface StandInCode {
  /** What is in it. */
  bytes: Uint8Array;
  /** Where it is, as a part of the page: in its middle unless given. */
  place?: PagePart;
  /** The one look that finds it, at the whole page or in a part. Unless given, both do. */
  foundIn?: 'whole' | 'part';
}

interface Gate {
  step: string;
  passed: Promise<void>;
}

/** What a user does with the pickers, in turn: chooses these pages, or closes one with null. */
let choices: (StandInPage[] | null)[] = [];
let held: StandInPage[] | undefined;
/** Copies from before what was chosen last. */
let leftBehind = false;
/** The page that was opened last, and its number. */
let opened: { number: number; page: StandInPage } | undefined;
let gates: Gate[] = [];
const letGo: (() => void)[] = [];
/** The number of steps until one fails, the deletion not counted. */
let untilFailure = 0;

export const scanner = {
  /** Whether the app may use the camera, once the system has asked or before. */
  camera: true,
  /** The API level of the phone's Android, or null on an iPhone. */
  android: null as number | null,
  documentCamera: 'ready' as DocumentCamera,
  calls: [] as string[],
  /** The languages of each recognition. */
  languages: [] as (readonly string[])[],
};

export function resetScanner() {
  choices = [];
  held = undefined;
  leftBehind = false;
  opened = undefined;
  gates = [];
  untilFailure = 0;
  scanner.camera = true;
  scanner.android = null;
  scanner.documentCamera = 'ready';
  scanner.calls = [];
  scanner.languages = [];
}

/** From now on the phone is an Android, Android 16 unless given, whose document camera stands so. */
export function onAndroid(documentCamera: DocumentCamera, level = 36) {
  scanner.android = level;
  scanner.documentCamera = documentCamera;
}

/**
 * Lets every step that is still held go on, so that a scan which a failed test left in the middle
 * ends instead of standing in the way of the next test's.
 */
export function letAllGo() {
  for (const settle of letGo.splice(0)) settle();
}

/** The next picker or camera that opens gives these pages, or is closed when null. */
export const userChooses = (pages: StandInPage[] | null) => {
  choices.push(pages);
};

/**
 * An earlier run of the app ended before it gave back what the user had chosen, or the system
 * handed the pages over once that run had ended.
 */
export function leaveACopy() {
  leftBehind = true;
}

/** Whether the module still has a copy of anything the user chose. */
export const holdsACopy = () => leftBehind || held !== undefined;

/** The module has copies of these pages now, beside any that were not deleted before. */
function keep(pages: StandInPage[]) {
  leftBehind ||= held !== undefined;
  held = pages;
}

/**
 * Holds the next step of this name, such as `choose` or `recognize 0`, until the returned
 * function is called: the step then goes on, or fails with the error given.
 */
export function hold(step: string) {
  let settle: (error?: Error) => void = () => undefined;
  const passed = new Promise<void>((resolve, reject) => {
    settle = (error) => (error ? reject(error) : resolve());
  });
  // A step that fails before the app gets to it is no error of the test's.
  passed.catch(() => undefined);
  gates.push({ step, passed });
  letGo.push(settle);
  return settle;
}

/** The next step of this name fails. */
export const failAt = (step: string, message = `${step} failed`) =>
  hold(step)(new Error(message));

/** The step of this number from now on fails, the deletion not counted: 1 is the next one. */
export const failStep = (number: number) => {
  untilFailure = number;
};

async function take(step: string, detail = '') {
  scanner.calls.push(step + detail);
  if (step !== 'give back' && untilFailure > 0) {
    untilFailure -= 1;
    if (untilFailure === 0) throw new Error(`${step} failed`);
  }
  const gate = gates.findIndex((each) => each.step === step);
  if (gate >= 0) await gates.splice(gate, 1)[0].passed;
}

const sizeOf = ({ width = 1000, height = 1250 }: StandInPage) => ({
  width,
  height,
});

export async function androidLevel(): Promise<number | null> {
  await take('android');
  return scanner.android;
}

export async function findDocumentCamera(): Promise<DocumentCamera> {
  await take('find camera');
  return scanner.documentCamera;
}

export async function downloadDocumentCamera(): Promise<void> {
  await take('download camera');
}

export async function askForCamera(): Promise<boolean> {
  await take('ask');
  return scanner.camera;
}

export async function chooseReceipt(
  source: ReceiptSource,
  limit: number,
): Promise<number | null> {
  try {
    await take('choose', ` ${source} ${limit}`);
  } catch (error) {
    // What the user chose had been copied to the app before it turned out not to open.
    const pages = choices.shift();
    if (pages) keep(pages);
    throw error;
  }
  // One that is not downloaded yet opens: Google's own screen downloads it and then scans.
  if (source === 'camera' && scanner.documentCamera === 'none')
    throw new Error('There is no document camera');
  const pages = choices.shift();
  if (pages === undefined) throw new Error('The test expected no picker');
  if (pages === null) return null;
  keep(pages);
  return pages.length;
}

export async function openPage(page: number): Promise<OpenedPage> {
  const wanted = held?.[page];
  // Before the next one is loaded.
  opened = undefined;
  await take(`open ${page}`);
  if (!wanted || held?.[page] !== wanted)
    throw new Error('There is no such page');
  opened = { number: page, page: wanted };
  return { ...sizeOf(wanted), ownText: wanted.ownText ?? [] };
}

/** The page of this number, if it is the one that is open. */
function openPageOf(page: number) {
  const wanted = held?.[page];
  // Two pages may be the same photo, chosen twice.
  return opened?.number === page && opened.page === wanted ? wanted : undefined;
}

const MIDDLE: PagePart = { x: 0.4, y: 0.4, width: 0.2, height: 0.16 };

export async function findCodes(
  page: number,
  part: PagePart,
): Promise<Uint8Array[]> {
  const wanted = openPageOf(page);
  await take(`codes ${page}`);
  if (!wanted) throw new Error('The page is not open');
  const { width, height } = sizeOf(wanted);
  const isPage = part.width > 1 - NEARLY && part.height > 1 - NEARLY;
  // A part longer than LEDGER-545.1 allows shows no more than one look at the whole page.
  const look =
    !isPage && part.height * height < 0.7 * width + NEARLY ? 'part' : 'whole';
  const isWhole = ({ x, y, width: across, height: up }: PagePart) =>
    x > part.x - NEARLY &&
    y > part.y - NEARLY &&
    x + across < part.x + part.width + NEARLY &&
    y + up < part.y + part.height + NEARLY;
  return (wanted.codes ?? [])
    .filter(
      ({ place = MIDDLE, foundIn = look }) =>
        foundIn === look && isWhole(place),
    )
    .map(({ bytes }) => Uint8Array.from(bytes))
    .reverse();
}

const big5 = new TextDecoder('big5', { fatal: true });

export function textOfBig5(bytes: Uint8Array): string | null {
  try {
    return big5.decode(bytes);
  } catch {
    return null;
  }
}

/** What the system may add to a line that it reads whole, near the edge of a part. */
export const STRAY_MARK = " '";

const CORNERS = ['topLeft', 'topRight', 'bottomRight', 'bottomLeft'] as const;

export async function recognizeText(
  page: number,
  part: PagePart,
  turns: QuarterTurns,
  languages: readonly string[],
): Promise<ScannedLine[]> {
  const wanted = openPageOf(page);
  scanner.languages.push(languages);
  await take(`recognize ${page}`);
  if (!wanted) throw new Error('The page is not open');
  // A recognition that has started goes on with its picture, also when that is given back.
  if (wanted.takes)
    await new Promise((resolve) => setTimeout(resolve, wanted.takes));
  return seenIn(wanted, part, turns);
}

const NEARLY = 1e-9;

/** The least height of print, against the length of the part, of which no line goes missing. */
const LEAST_UPRIGHT = 0.01;
const LEAST_OTHERWISE = 0.02;

const between = (a: ScanPoint, b: ScanPoint, share: number): ScanPoint => ({
  x: a.x + (b.x - a.x) * share,
  y: a.y + (b.y - a.y) * share,
});

/**
 * The corners of the piece of a line whose middle is in the part, in fractions of the part, or
 * nothing when more than half of its height is outside from end to end.
 */
function cutToThePart(corners: ScanPoint[]): ScanPoint[] | undefined {
  const [topLeft, topRight, bottomRight, bottomLeft] = corners;
  const start = between(topLeft, bottomLeft, 0.5);
  const end = between(topRight, bottomRight, 0.5);
  let [from, to] = [0, 1];
  for (const axis of ['x', 'y'] as const) {
    const [first, last] = [start[axis], end[axis]];
    if (Math.abs(last - first) < NEARLY) {
      if (first < 0 || first > 1) return undefined;
      continue;
    }
    const crossings = [-first / (last - first), (1 - first) / (last - first)];
    from = Math.max(from, Math.min(...crossings));
    to = Math.min(to, Math.max(...crossings));
  }
  if (from >= to) return undefined;
  return [
    between(topLeft, topRight, from),
    between(topLeft, topRight, to),
    between(bottomLeft, bottomRight, to),
    between(bottomLeft, bottomRight, from),
  ].map(({ x, y }) => ({
    x: Math.min(1, Math.max(0, x)),
    y: Math.min(1, Math.max(0, y)),
  }));
}

/** What the system says stands in a part of the page, once the page has been turned. */
function seenIn(
  page: StandInPage,
  part: PagePart,
  turns: QuarterTurns,
): ScannedLine[] {
  const size = sizeOf(page);
  const [width, height] =
    turns % 2 ? [size.height, size.width] : [size.width, size.height];
  const inPart = (point: ScanPoint): ScanPoint => {
    let { x, y } = point;
    for (let turn = 0; turn < turns; turn += 1) [x, y] = [y, 1 - x];
    return { x: (x - part.x) / part.width, y: (y - part.y) / part.height };
  };
  const apart = (a: ScanPoint, b: ScanPoint): [number, number] => [
    (b.x - a.x) * part.width * width,
    (b.y - a.y) * part.height * height,
  ];
  const wholePage = part.width > 1 - NEARLY && part.height > 1 - NEARLY;
  const seen: ScannedLine[] = [];
  for (const [index, line] of (page.print ?? []).entries()) {
    const corners = CORNERS.map((name) => inPart(line[name]));
    const xs = corners.map(({ x }) => x);
    const ys = corners.map(({ y }) => y);
    const [left, right] = [Math.min(...xs), Math.max(...xs)];
    const [low, high] = [Math.min(...ys), Math.max(...ys)];
    if (right <= 0 || left >= 1 || high <= 0 || low >= 1) continue;
    // Of print too small for the part, the system reads every other line; of such print that is
    // not upright, nothing in one look at the whole page.
    const [across, up] = apart(corners[0], corners[1]);
    const upright = across > Math.abs(up);
    const least = upright ? LEAST_UPRIGHT : LEAST_OTHERWISE;
    const type = Math.hypot(...apart(corners[3], corners[0]));
    const tooSmall = type < least * part.height * height - NEARLY;
    if (tooSmall && (index % 2 || (wholePage && !upright))) continue;
    const whole =
      left > -NEARLY &&
      right < 1 + NEARLY &&
      low > -NEARLY &&
      high < 1 + NEARLY;
    const kept = whole ? corners : cutToThePart(corners);
    if (!kept) continue;
    // A piece shorter than it is high is too little to read.
    if (!whole && Math.hypot(...apart(kept[0], kept[1])) < type) continue;
    const nearAnEdge =
      (part.y > NEARLY && low < 0.05) ||
      (part.y + part.height < 1 - NEARLY && high > 0.95);
    seen.push({
      text: !whole
        ? `${line.text.slice(1)}~`
        : nearAnEdge
          ? line.text + STRAY_MARK
          : line.text,
      topLeft: kept[0],
      topRight: kept[1],
      bottomRight: kept[2],
      bottomLeft: kept[3],
    });
  }
  return seen.reverse();
}

export async function giveBack(): Promise<void> {
  const [copies, earlier] = [held, leftBehind];
  await take('give back');
  if (held === copies) held = undefined;
  if (earlier) leftBehind = false;
}
