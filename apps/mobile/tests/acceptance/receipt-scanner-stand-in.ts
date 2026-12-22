import type {
  OpenedPage,
  PagePart,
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
// bottom left and turn with the text; lines come in no order; recognition leaves lines of a part
// much longer than wide out without saying so; a line that the edge of a part cuts comes back
// wrong. A step can be slow, be held until the test lets it go on, or fail. Every step the app
// takes is in `scanner.calls`, in order.

export interface StandInPage {
  /** The page's size as it is shown: 1000 by 1250 unless given. */
  width?: number;
  height?: number;
  /** A PDF's own text. */
  ownText?: ScannedLine[];
  /** What is printed on it: what the system recognizes. */
  print?: ScannedLine[];
  /** How many milliseconds the system takes to recognize a part of it. */
  takes?: number;
}

interface Gate {
  step: string;
  passed: Promise<void>;
}

/** What a user does with the pickers, in turn: chooses these pages, or closes one with null. */
let choices: (StandInPage[] | null)[] = [];
let held: StandInPage[] | undefined;
let opened = new Set<StandInPage>();
let gates: Gate[] = [];

export const scanner = {
  /** Whether the app may use the camera, once the system has asked or before. */
  camera: true,
  calls: [] as string[],
  /** The languages of each recognition. */
  languages: [] as (readonly string[])[],
};

export function resetScanner() {
  choices = [];
  held = undefined;
  opened = new Set();
  gates = [];
  scanner.camera = true;
  scanner.calls = [];
  scanner.languages = [];
}

/** The next picker or camera that opens gives these pages, or is closed when null. */
export const userChooses = (pages: StandInPage[] | null) => {
  choices.push(pages);
};

/** An earlier run of the app ended before it gave back what the user had chosen. */
export function leaveACopy() {
  held = [{}];
}

/** Whether the module still has a copy of anything the user chose. */
export const holdsACopy = () => held !== undefined;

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
  return settle;
}

/** The next step of this name fails. */
export const failAt = (step: string, message = `${step} failed`) =>
  hold(step)(new Error(message));

async function take(step: string, detail = '') {
  scanner.calls.push(step + detail);
  const gate = gates.findIndex((each) => each.step === step);
  if (gate >= 0) await gates.splice(gate, 1)[0].passed;
}

const sizeOf = ({ width = 1000, height = 1250 }: StandInPage) => ({
  width,
  height,
});

export async function askForCamera(): Promise<boolean> {
  await take('ask');
  return scanner.camera;
}

export async function chooseReceipt(
  source: ReceiptSource,
  limit: number,
): Promise<number | null> {
  await take('choose', ` ${source} ${limit}`);
  const pages = choices.shift();
  if (pages === undefined) throw new Error('The test expected no picker');
  if (pages === null) return null;
  held = pages;
  return pages.length;
}

export async function openPage(page: number): Promise<OpenedPage> {
  const wanted = held?.[page];
  await take(`open ${page}`);
  if (!wanted || held?.[page] !== wanted)
    throw new Error('There is no such page');
  opened.add(wanted);
  return { ...sizeOf(wanted), ownText: wanted.ownText ?? [] };
}

const CORNERS = ['topLeft', 'topRight', 'bottomRight', 'bottomLeft'] as const;

export async function recognizeText(
  page: number,
  part: PagePart,
  languages: readonly string[],
): Promise<ScannedLine[]> {
  const wanted = held?.[page];
  scanner.languages.push(languages);
  await take(`recognize ${page}`);
  if (!wanted) throw new Error('There is no such page');
  if (!opened.has(wanted)) throw new Error('The page is not open');
  // A recognition that has started goes on with its picture, also when that is given back.
  if (wanted.takes)
    await new Promise((resolve) => setTimeout(resolve, wanted.takes));
  return seenIn(wanted, part);
}

const NEARLY = 1e-9;

/** What the system says stands in a part of the page. */
function seenIn(page: StandInPage, part: PagePart): ScannedLine[] {
  const { width, height } = sizeOf(page);
  const across = part.width * width;
  const down = part.height * height;
  const tall = height >= width;
  const tooLong = (tall ? down / across : across / down) > 1.5 + NEARLY;
  const seen: ScannedLine[] = [];
  for (const line of page.print ?? []) {
    const inPart = (point: ScanPoint): ScanPoint => ({
      x: (point.x - part.x) / part.width,
      y: (point.y - part.y) / part.height,
    });
    const corners = CORNERS.map((name) => inPart(line[name]));
    const xs = corners.map(({ x }) => x);
    const ys = corners.map(({ y }) => y);
    const [left, right] = [Math.min(...xs), Math.max(...xs)];
    const [low, high] = [Math.min(...ys), Math.max(...ys)];
    if (right <= 0 || left >= 1 || high <= 0 || low >= 1) continue;
    // Of a part too long for it, the system reads only half.
    if (tooLong && (tall ? low < 0.5 : left > 0.5)) continue;
    const whole =
      left > -NEARLY &&
      right < 1 + NEARLY &&
      low > -NEARLY &&
      high < 1 + NEARLY;
    const kept = whole
      ? corners
      : corners.map(({ x, y }) => ({
          x: Math.min(1, Math.max(0, x)),
          y: Math.min(1, Math.max(0, y)),
        }));
    seen.push({
      text: whole ? line.text : `${line.text.slice(1)}~`,
      topLeft: kept[0],
      topRight: kept[1],
      bottomRight: kept[2],
      bottomLeft: kept[3],
    });
  }
  return seen.reverse();
}

export async function giveBack(): Promise<void> {
  await take('give back');
  held = undefined;
}
