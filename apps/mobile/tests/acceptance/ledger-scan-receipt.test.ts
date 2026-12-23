import type { ReceiptLine } from '@shared-expense/domain';
import type {
  ReceiptSource,
  ScannedLine,
} from '../../src/ledger/receipt-scanner';
import {
  canScanReceipts,
  downloadScanner,
  scanReceipt,
  type ReceiptScan,
} from '../../src/ledger/scan-receipt';
import {
  failAt,
  failStep,
  hold,
  holdsACopy,
  leaveACopy,
  letAllGo,
  onAndroid,
  resetScanner,
  scanner,
  STRAY_MARK,
  userChooses,
  type StandInPage,
} from './receipt-scanner-stand-in';

// Scanning a receipt (LEDGER-541.3 to LEDGER-562.1), asked of the entry the expense form will
// call, with the system's camera, pickers and text recognition stood in for. Every receipt is
// made up. "Cancelled" and "not read" are never expected alone: the same test, or its table,
// has a receipt that differs in one thing and gives its text. No test may leave a word in the log
// (LEDGER-552.2).

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('./receipt-scanner-stand-in'),
);

const SOURCES = ['camera', 'photos', 'files'] as const;

// Android's API levels
const ANDROID_8_1 = 27;
const ANDROID_9 = 28;

let log: jest.SpyInstance[] = [];
beforeEach(() => {
  resetScanner();
  log = (['debug', 'info', 'log', 'warn', 'error'] as const).map((level) =>
    jest.spyOn(console, level).mockImplementation(() => undefined),
  );
});
afterEach(async () => {
  letAllGo();
  await moments();
  const logged = log.flatMap((level) => level.mock.calls);
  for (const level of log) level.mockRestore();
  expect(logged).toEqual([]);
});

type Corner = readonly [x: number, y: number];

/** A line as the system reports it: its corners, counted from the page's bottom left. */
const seen = (
  text: string,
  [topLeft, topRight, bottomRight, bottomLeft]: readonly Corner[],
): ScannedLine => {
  const [a, b, c, d] = [topLeft, topRight, bottomRight, bottomLeft].map(
    ([x, y]) => ({ x, y }),
  );
  return { text, topLeft: a, topRight: b, bottomRight: c, bottomLeft: d };
};

// Four lines of a receipt that leans a little, as the system reports them, and as #489 takes
// them, worked out by hand. A picture is higher than wide, so a slope over the width in pixels
// is another number.
const SOUP = seen('Soup', [
  [0.1, 0.8],
  [0.3, 0.78],
  [0.29, 0.75],
  [0.09, 0.77],
]);
const SOUP_LINE = {
  text: 'Soup',
  x: 0.09,
  y: 0.2,
  width: 0.21,
  height: 0.05,
  slope: 0.1,
};
const SOUP_PRICE = seen('6.50', [
  [0.7, 0.74],
  [0.8, 0.73],
  [0.79, 0.7],
  [0.69, 0.71],
]);
const SOUP_PRICE_LINE = {
  text: '6.50',
  x: 0.69,
  y: 0.26,
  width: 0.11,
  height: 0.04,
  slope: 0.1,
};
const TOTAL = seen('Total', [
  [0.2, 0.3],
  [0.7, 0.325],
  [0.71, 0.285],
  [0.21, 0.26],
]);
const TOTAL_LINE = {
  text: 'Total',
  x: 0.2,
  y: 0.675,
  width: 0.51,
  height: 0.065,
  slope: -0.05,
};

/** A page with one level line, and the line. */
const page = (text: string): StandInPage => ({
  print: [
    seen(text, [
      [0.1, 0.9],
      [0.4, 0.9],
      [0.4, 0.87],
      [0.1, 0.87],
    ]),
  ],
});
const lineOf = (text: string): ReceiptLine => ({
  text,
  x: 0.1,
  y: 0.1,
  width: 0.3,
  height: 0.03,
  slope: 0,
});

const UNREADABLE = { outcome: 'notRead', reason: 'unreadable' };
const NOT_DOWNLOADED = { outcome: 'notRead', reason: 'notDownloaded' };
const NO_SCANNER = { outcome: 'notRead', reason: 'noScanner' };
const CANCELLED = { outcome: 'cancelled' };

const round = (value: number) => Math.round(value * 1e6) / 1e6 + 0;
/** What the system read near the edge of a part, without the mark it may add there. */
const withoutMark = (text: string) =>
  text.endsWith(STRAY_MARK) ? text.slice(0, -STRAY_MARK.length) : text;
/** The lines of a page come in no order: by text here, and from the top for the same text. */
const inOrder = (lines: readonly ReceiptLine[]) =>
  [...lines]
    .map((line) => ({
      ...line,
      text: withoutMark(line.text),
      x: round(line.x),
      y: round(line.y),
      width: round(line.width),
      height: round(line.height),
      slope: round(line.slope),
    }))
    .sort((a, b) => (a.text < b.text ? -1 : a.text > b.text ? 1 : a.y - b.y));

function expectText(
  scan: ReceiptScan | 'nothing yet',
  pages: readonly (readonly ReceiptLine[])[],
) {
  expect(
    typeof scan === 'object' && scan.outcome === 'text'
      ? { ...scan, pages: scan.pages.map(inOrder) }
      : scan,
  ).toEqual({ outcome: 'text', pages: pages.map(inOrder) });
}

const moments = (count = 5) =>
  new Promise((resolve) => setTimeout(resolve, count));

/**
 * Waits until the app has taken `step`, among the steps after the first `from`, and fails when
 * it does not within half a second.
 */
async function reaches(step: string, from = 0) {
  const taken = () => scanner.calls.slice(from);
  for (let left = 50; left > 0 && !taken().includes(step); left -= 1)
    await moments(10);
  expect(taken()).toContain(step);
}

/** What `scan` came to, or that it came to nothing within that time, half a second by default. */
const soon = (scan: Promise<ReceiptScan>, within = 500) =>
  Promise.race([scan, moments(within).then(() => 'nothing yet' as const)]);

/** Scans what the user chooses from `source`. */
function scan(pages: StandInPage[] | null, source: ReceiptSource = 'photos') {
  userChooses(pages);
  return scanReceipt(source);
}

/**
 * Scans these pages, with the step `failing` failing if one is given, until their deletion has
 * begun, which goes on once `gone` is called. A deletion before the choice is no part of this.
 */
async function untilTheDeletion(
  pages: StandInPage[],
  source: ReceiptSource,
  failing?: string,
) {
  const choose = hold('choose');
  const scanned = scan(pages, source);
  await reaches(`choose ${source} 10`);
  const chosen = scanner.calls.length;
  if (failing && failing !== 'choose') failAt(failing);
  const gone = hold('give back');
  choose(failing === 'choose' ? new Error('It cannot be opened') : undefined);
  await reaches('give back', chosen);
  return { scanned, gone };
}

const steps = (name: string) =>
  scanner.calls.filter((call) => call.startsWith(name));

/** The same places once a page has been given a number of quarter turns to the right. */
const turnedRight = (corners: readonly Corner[], turns: number): Corner[] =>
  corners.map((corner) => {
    let [x, y] = corner;
    for (let turn = 0; turn < turns; turn += 1) [x, y] = [y, 1 - x];
    return [x, y];
  });

describe('what a scan gives', () => {
  test.each(SOURCES)(
    '[LEDGER-541.3] gives the text of every page chosen from %s, in the order chosen, whichever is read first',
    async (source) => {
      expectText(
        await scan(
          [{ ...page('Soup 6.50'), takes: 40 }, page('Bread 4.00')],
          source,
        ),
        [[lineOf('Soup 6.50')], [lineOf('Bread 4.00')]],
      );
      expect(steps('choose')).toEqual([`choose ${source} 10`]);
    },
  );

  test('[LEDGER-541.3] recognizes the text as English', async () => {
    expectText(await scan([page('Soup 6.50')]), [[lineOf('Soup 6.50')]]);
    expect(scanner.languages).not.toEqual([]);
    for (const languages of scanner.languages)
      expect(languages).toEqual(['en-US']);
  });

  test('[LEDGER-542.1] says that it reads once something was chosen, before it loads a page, and once only', async () => {
    const choose = hold('choose');
    const open = hold('open 0');
    const reading = jest.fn();
    userChooses([page('Soup 6.50'), page('Bread 4.00')]);
    const scanned = scanReceipt('photos', reading);
    await reaches('choose photos 10');
    await moments();
    expect(reading).not.toHaveBeenCalled();

    choose();
    await reaches('open 0');
    expect(reading).toHaveBeenCalledTimes(1);

    open();
    expectText(await scanned, [[lineOf('Soup 6.50')], [lineOf('Bread 4.00')]]);
    expect(reading).toHaveBeenCalledTimes(1);
  });

  test('[LEDGER-542.1] does not say that it reads when nothing was chosen, or nothing that it goes on to read', async () => {
    const reading = jest.fn();
    userChooses(null);
    await scanReceipt('photos', reading);
    failAt('choose');
    await scanReceipt('files', reading);
    userChooses(Array.from({ length: 11 }, () => page('Soup 6.50')));
    await scanReceipt('files', reading);
    scanner.camera = false;
    await scanReceipt('camera', reading);
    expect(reading).not.toHaveBeenCalled();

    userChooses([page('Soup 6.50')]);
    await scanReceipt('photos', reading);
    expect(reading).toHaveBeenCalledTimes(1);
  });
});

describe('where a line stands', () => {
  test('[LEDGER-543.1] gives the level box around a line that falls or rises, from the top left, and its slope', async () => {
    expectText(await scan([{ print: [SOUP, SOUP_PRICE, TOTAL] }]), [
      [SOUP_LINE, SOUP_PRICE_LINE, TOTAL_LINE],
    ]);
  });

  test('[LEDGER-543.1] gives a line that runs up the page a slope of 0', async () => {
    const side = seen('A1', [
      [0.95, 0.4],
      [0.96, 0.5],
      [0.98, 0.49],
      [0.97, 0.39],
    ]);
    expectText(await scan([{ print: [SOUP, TOTAL, side] }]), [
      [
        SOUP_LINE,
        TOTAL_LINE,
        { text: 'A1', x: 0.95, y: 0.5, width: 0.03, height: 0.11, slope: 0 },
      ],
    ]);
  });

  // The corners of SOUP and TOTAL in a picture of the same paper lying another way.
  test.each<[string, Partial<StandInPage>, Corner[], Corner[]]>([
    [
      'its top to the right',
      { width: 1250, height: 1000 },
      [
        [0.8, 0.9],
        [0.78, 0.7],
        [0.75, 0.71],
        [0.77, 0.91],
      ],
      [
        [0.3, 0.8],
        [0.325, 0.3],
        [0.285, 0.29],
        [0.26, 0.79],
      ],
    ],
    [
      'its top to the left',
      { width: 1250, height: 1000 },
      [
        [0.2, 0.1],
        [0.22, 0.3],
        [0.25, 0.29],
        [0.23, 0.09],
      ],
      [
        [0.7, 0.2],
        [0.675, 0.7],
        [0.715, 0.71],
        [0.74, 0.21],
      ],
    ],
    [
      'its top down',
      {},
      [
        [0.9, 0.2],
        [0.7, 0.22],
        [0.71, 0.25],
        [0.91, 0.23],
      ],
      [
        [0.8, 0.7],
        [0.3, 0.675],
        [0.29, 0.715],
        [0.79, 0.74],
      ],
    ],
  ])(
    '[LEDGER-544.1] gives the same lines when the receipt lies with %s',
    async (_, size, soup, total) => {
      expectText(
        await scan([
          { ...size, print: [seen('Soup', soup), seen('Total', total)] },
        ]),
        [[SOUP_LINE, TOTAL_LINE]],
      );
    },
  );

  test('[LEDGER-544.1] leaves a page as it lies when most of its characters are upright, though most of its lines are not', async () => {
    const upright = seen('Harbour Deli Northcote', [
      [0.1, 0.9],
      [0.6, 0.9],
      [0.6, 0.86],
      [0.1, 0.86],
    ]);
    const side = (text: string, bottom: number) =>
      seen(text, [
        [0.9, bottom],
        [0.9, bottom + 0.1],
        [0.93, bottom + 0.1],
        [0.93, bottom],
      ]);
    expectText(
      await scan([
        { print: [upright, side('A1', 0.1), side('B2', 0.3), side('C3', 0.5)] },
      ]),
      [
        [
          {
            text: 'Harbour Deli Northcote',
            x: 0.1,
            y: 0.1,
            width: 0.5,
            height: 0.04,
            slope: 0,
          },
          { text: 'A1', x: 0.9, y: 0.8, width: 0.03, height: 0.1, slope: 0 },
          { text: 'B2', x: 0.9, y: 0.6, width: 0.03, height: 0.1, slope: 0 },
          { text: 'C3', x: 0.9, y: 0.4, width: 0.03, height: 0.1, slope: 0 },
        ],
      ],
    );
  });

  test('[LEDGER-544.1] turns a page by the direction that more characters read in than in any other, also when they are fewer than half', async () => {
    const box = (left: number): Corner[] => [
      [left, 0.51],
      [left + 0.1, 0.51],
      [left + 0.1, 0.49],
      [left, 0.49],
    ];
    const result = await scan([
      {
        print: [
          seen('Upwards 10', [
            [0.2, 0.47],
            [0.2, 0.53],
            [0.23, 0.53],
            [0.23, 0.47],
          ]),
          seen('Level 08', box(0.4)),
          seen('Down 07', [...box(0.7).slice(2), ...box(0.7).slice(0, 2)]),
        ],
      },
    ]);
    // The page is 1250 wide and 1000 high once its left edge is up.
    expect(result.outcome === 'text' && inOrder(result.pages[0])).toEqual([
      { text: 'Down 07', x: 0.49, y: 0.7, width: 0.02, height: 0.1, slope: 0 },
      { text: 'Level 08', x: 0.49, y: 0.4, width: 0.02, height: 0.1, slope: 0 },
      {
        text: 'Upwards 10',
        x: 0.47,
        y: 0.2,
        width: 0.06,
        height: 0.03,
        slope: 0,
      },
    ]);
  });
});

describe('a page read in parts', () => {
  // Rows an equal pitch apart, all in fractions of the page: an item at the left and half a row
  // lower an amount at the right, so that every cut across the page goes through a line. Two in
  // five amounts are the same text. `slope` is LEDGER-543.1's, the same for the whole paper.
  function receiptOf(
    rows: number,
    {
      first,
      pitch,
      type,
      slope,
    }: Record<'first' | 'pitch' | 'type' | 'slope', number>,
  ) {
    const lines = Array.from({ length: rows }, (_, row) => [
      { text: `Item ${row}`, left: 0.1, top: first + row * pitch },
      {
        text: row % 5 < 2 ? '6.50' : `${row}.25`,
        left: 0.6,
        top: first + (row + 0.5) * pitch + slope / 2,
      },
    ]).flat();
    const fall = slope * 0.3;
    return {
      /** What is printed, on a page that has been given a number of quarter turns to the right. */
      print: (turns: number) =>
        lines.map(({ text, left, top }) =>
          seen(
            text,
            turnedRight(
              [
                [left, 1 - top],
                [left + 0.3, 1 - top - fall],
                [left + 0.3, 1 - top - fall - type],
                [left, 1 - top - type],
              ],
              turns,
            ),
          ),
        ),
      lines: lines.map(({ text, left, top }) => ({
        text,
        x: left,
        y: top,
        width: 0.3,
        height: type + fall,
        slope,
      })),
    };
  }
  const long = receiptOf(40, {
    first: 0.02,
    pitch: 0.0235,
    type: 0.012,
    slope: 0.005,
  });
  // 22 high on a page 4000 high: the print of a receipt 40 cm long that fills the photo, with its
  // rows as close as on paper.
  const print = { first: 0.01, pitch: 0.0061, type: 0.0055 };
  const small = receiptOf(160, { ...print, slope: 0 });
  // The same with the phone held 8 degrees askew: the level box of a line lies over the next rows.
  const askew = receiptOf(140, { ...print, slope: 0.105 });

  test.each([
    ['upright', 0],
    ['on its side', 1],
  ])(
    '[LEDGER-545.1] gives every line of a page six times as long as wide once, %s',
    async (_, turns) => {
      const [width, height] = turns ? [6000, 1000] : [1000, 6000];
      expectText(
        await scan([{ width, height, print: long.print(turns) }], 'camera'),
        [long.lines],
      );
    },
  );

  test.each([
    ['upright', small, 0],
    ['with its top to the right', small, 1],
    ['upside down', small, 2],
    ['with its top to the left', small, 3],
    ['held askew', askew, 0],
    ['held askew with its top to the right', askew, 1],
  ])(
    '[LEDGER-545.1] gives every line of small print in a photo of ordinary shape once, %s',
    async (_, receipt, turns) => {
      const [width, height] = turns % 2 ? [4000, 3000] : [3000, 4000];
      expectText(await scan([{ width, height, print: receipt.print(turns) }]), [
        receipt.lines,
      ]);
    },
  );

  test('[LEDGER-545.1] gives a piece at least of a line that no part holds whole, and the other lines as before', async () => {
    const edge = seen('Harbour Deli', [
      [0.94, 0.05],
      [0.94, 0.95],
      [0.97, 0.95],
      [0.97, 0.05],
    ]);
    const result = await scan([
      { width: 1000, height: 6000, print: [edge, ...long.print(0)] },
    ]);
    const lines = result.outcome === 'text' ? result.pages.flat() : [];
    const alongTheEdge = lines.filter(({ x }) => x > 0.93);
    expect(alongTheEdge).not.toEqual([]);
    for (const { text, x, width, y, height } of alongTheEdge) {
      expect(text).toMatch(/arbour Deli/);
      expect([round(x), round(width)]).toEqual([0.94, 0.03]);
      expect(y).toBeGreaterThan(0.049);
      expect(y + height).toBeLessThan(0.951);
    }
    expect(inOrder(lines.filter(({ x }) => x <= 0.93))).toEqual(
      inOrder(long.lines),
    );
  });

  test('[LEDGER-548.3] gives no text when any one step of a scan fails, for whatever part of a page', async () => {
    const pages: StandInPage[] = [
      { width: 1000, height: 3000, print: [SOUP, TOTAL] },
      {
        width: 1250,
        height: 1000,
        print: [
          seen(
            'Bread 4.00',
            turnedRight(
              [
                [0.1, 0.9],
                [0.4, 0.9],
                [0.4, 0.87],
                [0.1, 0.87],
              ],
              1,
            ),
          ),
        ],
      },
    ];
    for (const source of SOURCES) {
      resetScanner();
      expect((await scan(pages, source)).outcome).toBe('text');
      const taken = scanner.calls.filter((call) => call !== 'give back');
      expect(taken.length).toBeGreaterThan(5);
      for (let step = 1; step <= taken.length; step += 1) {
        resetScanner();
        failStep(step);
        const result = await scan(pages, source);
        expect({ failed: taken[step - 1], result }).toEqual({
          failed: taken[step - 1],
          result: UNREADABLE,
        });
      }
    }
  });
});

describe("a PDF's own text", () => {
  const own = (text: string): StandInPage => ({
    ownText: page(text).print,
    print: page('misread').print,
  });

  test('[LEDGER-546.2] uses the text of each page that has two amounts, and recognizes the page that has none', async () => {
    const amount = (text: string, top: number) =>
      seen(text, [
        [0.7, top],
        [0.8, top],
        [0.8, top - 0.04],
        [0.7, top - 0.04],
      ]);
    expectText(
      await scan(
        [
          {
            ownText: [
              ...page('Harbour Deli').print!,
              amount('2 x 3.25', 0.8),
              amount('6.50', 0.7),
            ],
            print: page('misread').print,
          },
          page('Bread 4.00'),
          own('Rent 1,234.50 10,50'),
        ],
        'files',
      ),
      [
        [
          lineOf('Harbour Deli'),
          {
            text: '2 x 3.25',
            x: 0.7,
            y: 0.2,
            width: 0.1,
            height: 0.04,
            slope: 0,
          },
          { text: '6.50', x: 0.7, y: 0.3, width: 0.1, height: 0.04, slope: 0 },
        ],
        [lineOf('Bread 4.00')],
        [lineOf('Rent 1,234.50 10,50')],
      ],
    );
    expect([...new Set(steps('recognize'))]).toEqual(['recognize 1']);
  });

  test.each([
    'Made with a scanning app',
    'Page 1 of 2',
    'Scanned 14.05.26 12.31',
    'Scanned 14.05.2026',
    'Version 3.50',
    'Version 3.501 5.12',
  ])(
    '[LEDGER-546.2] recognizes a page whose own text is only %s, and does not use that text',
    async (text) => {
      expectText(
        await scan(
          [{ ownText: page(text).print, print: [SOUP, SOUP_PRICE] }],
          'files',
        ),
        [[SOUP_LINE, SOUP_PRICE_LINE]],
      );
    },
  );

  test.each([
    ['runs up or down it', []],
    ['mostly runs up or down it', page('3.25 3.25').print!],
  ])(
    '[LEDGER-546.2] recognizes a page whose own text %s',
    async (_, upright) => {
      const upwards = seen('Soup 6.50 Total 10.50', [
        [0.1, 0.8],
        [0.13, 0.8],
        [0.13, 0.4],
        [0.1, 0.4],
      ]);
      expectText(
        await scan(
          [{ ownText: [upwards, ...upright], print: [SOUP, TOTAL] }],
          'files',
        ),
        [[SOUP_LINE, TOTAL_LINE]],
      );
    },
  );
});

describe('a scan without text', () => {
  test.each(SOURCES)(
    '[LEDGER-547.1] says that a scan from %s was cancelled when the user closes it, and nothing more',
    async (source) => {
      expect(await scan(null, source)).toEqual(CANCELLED);
      expect(steps('open')).toEqual([]);

      expectText(await scan([page('Soup 6.50')], source), [
        [lineOf('Soup 6.50')],
      ]);
    },
  );

  test.each([
    ['choose', 'the picker or the file cannot be opened'],
    ['open 0', 'the first page cannot be loaded'],
    ['recognize 0', 'the first page cannot be recognized'],
    ['open 1', 'the last page cannot be loaded'],
    ['recognize 1', 'the last page cannot be recognized'],
  ])(
    '[LEDGER-548.3] gives no text, not even that of the other page, when %s fails: %s',
    async (step) => {
      const pages = [page('Soup 6.50'), page('Bread 4.00')];
      failAt(step);
      userChooses(pages);
      expect(await scanReceipt('files')).toEqual(UNREADABLE);

      resetScanner();
      expectText(await scan(pages, 'files'), [
        [lineOf('Soup 6.50')],
        [lineOf('Bread 4.00')],
      ]);
    },
  );

  test.each<[string, StandInPage[]]>([
    ['no page', []],
    ['a page with nothing on it', [{}]],
    ['two pages with nothing on them', [{}, {}]],
    ['only spaces', [page('  ')]],
  ])(
    '[LEDGER-548.3] says that it could not be read when it has %s',
    async (_, pages) => {
      expect(await scan(pages)).toEqual(UNREADABLE);

      expectText(await scan([...pages, page('Soup 6.50')]), [
        ...pages.map(() => []),
        [lineOf('Soup 6.50')],
      ]);
    },
  );

  test('[LEDGER-548.3] gives an empty page in its place for one with nothing on it', async () => {
    expectText(await scan([page('Soup 6.50'), {}, page('Bread 4.00')]), [
      [lineOf('Soup 6.50')],
      [],
      [lineOf('Bread 4.00')],
    ]);
  });

  test.each(SOURCES)(
    '[LEDGER-549.2] reads 10 pages from %s, and says of 11 that they are too many without reading one',
    async (source) => {
      const pages = Array.from({ length: 11 }, (_, index) =>
        page(`Item ${index}`),
      );
      expect(await scan(pages, source)).toEqual({
        outcome: 'notRead',
        reason: 'tooLong',
      });
      expect(steps('open')).toEqual([]);

      expectText(
        await scan(pages.slice(0, 10), source),
        Array.from({ length: 10 }, (_, index) => [lineOf(`Item ${index}`)]),
      );
    },
  );

  test('[LEDGER-550.1] asks before the camera opens, and says so when the app may not use it', async () => {
    scanner.camera = false;
    userChooses([page('Soup 6.50')]);
    expect(await scanReceipt('camera')).toEqual({
      outcome: 'notRead',
      reason: 'camera',
    });
    expect(scanner.calls).toContain('ask');
    expect(steps('choose')).toEqual([]);

    resetScanner();
    expectText(await scan([page('Soup 6.50')], 'camera'), [
      [lineOf('Soup 6.50')],
    ]);
    expect(scanner.calls.filter((call) => /^(ask|choose)/.test(call))).toEqual([
      'ask',
      'choose camera 10',
    ]);
  });

  test.each(['photos', 'files'] as const)(
    '[LEDGER-550.1] does not ask for the camera to choose from %s',
    async (source) => {
      scanner.camera = false;
      expectText(await scan([page('Soup 6.50')], source), [
        [lineOf('Soup 6.50')],
      ]);
      expect(steps('ask')).toEqual([]);
    },
  );
});

describe('a phone without the document camera', () => {
  test.each(SOURCES)(
    '[LEDGER-560.1] opens nothing for a scan from %s on Android 8.1, and says that the phone has no scanner, and scans on Android 9',
    async (source) => {
      const reading = jest.fn();
      onAndroid('notDownloaded', ANDROID_8_1);
      userChooses([page('Soup 6.50')]);
      expect(await soon(scanReceipt(source, reading))).toEqual(NO_SCANNER);
      for (const step of ['ask', 'choose', 'download'])
        expect(steps(step)).toEqual([]);
      expect(reading).not.toHaveBeenCalled();

      resetScanner();
      onAndroid('ready', ANDROID_9);
      expectText(await scan([page('Soup 6.50')], source), [
        [lineOf('Soup 6.50')],
      ]);
    },
  );

  test('[LEDGER-560.1] tells a screen that receipts can be scanned on an iPhone and from Android 9 on, also without a document camera, and not on Android 8.1', async () => {
    await expect(canScanReceipts()).resolves.toBe(true);
    for (const documentCamera of ['ready', 'notDownloaded', 'none'] as const) {
      onAndroid(documentCamera, ANDROID_9);
      await expect(canScanReceipts()).resolves.toBe(true);
    }
    onAndroid('ready', ANDROID_8_1);
    await expect(canScanReceipts()).resolves.toBe(false);
    for (const step of ['ask', 'choose', 'download'])
      expect(steps(step)).toEqual([]);
  });

  test.each([
    ['is not downloaded yet', 'notDownloaded', NOT_DOWNLOADED],
    ['cannot be had on the phone', 'none', NO_SCANNER],
  ] as const)(
    '[LEDGER-561.1] opens nothing, does not ask for the camera, and says so when the document camera %s',
    async (_, documentCamera, ending) => {
      const reading = jest.fn();
      onAndroid(documentCamera);
      userChooses([page('Soup 6.50')]);
      expect(await soon(scanReceipt('camera', reading))).toEqual(ending);
      for (const step of ['ask', 'choose']) expect(steps(step)).toEqual([]);
      expect(reading).not.toHaveBeenCalled();

      resetScanner();
      onAndroid('ready');
      expectText(await scan([page('Soup 6.50')], 'camera'), [
        [lineOf('Soup 6.50')],
      ]);
    },
  );

  test.each(
    (['photos', 'files'] as const).flatMap((source) =>
      (['notDownloaded', 'none'] as const).map(
        (documentCamera) => [source, documentCamera] as const,
      ),
    ),
  )(
    '[LEDGER-561.1] reads a receipt from %s as usual, and does not look for the document camera, when it is %s',
    async (source, documentCamera) => {
      onAndroid(documentCamera);
      expectText(await scan([page('Soup 6.50')], source), [
        [lineOf('Soup 6.50')],
      ]);
      for (const step of ['find', 'download']) expect(steps(step)).toEqual([]);
    },
  );

  describe('and is slow to say so', () => {
    // On an emulator Google Play services took up to 1.2 seconds.
    beforeEach(() => {
      jest.useFakeTimers();
    });
    afterEach(() => {
      jest.useRealTimers();
    });
    const pass = (seconds: number) =>
      jest.advanceTimersByTimeAsync(seconds * 1000);

    test.each([
      ['it is there', 'ready'],
      ['it is not downloaded yet', 'notDownloaded'],
    ] as const)(
      '[LEDGER-561.1] says that the receipt could not be read when it is not told within 5 seconds how the document camera stands, and does nothing when it is told later that %s',
      async (_, documentCamera) => {
        onAndroid(documentCamera);
        const answer = hold('find camera');
        const ended = jest.fn();
        void scanReceipt('camera').then(ended);
        await pass(4);
        expect(ended).not.toHaveBeenCalled();
        await pass(2);
        expect(ended.mock.calls).toEqual([[UNREADABLE]]);

        answer();
        await pass(1);
        for (const step of ['ask', 'choose', 'download'])
          expect(steps(step)).toEqual([]);
        jest.useRealTimers();
        expectText(await scan([page('Soup 6.50')], 'photos'), [
          [lineOf('Soup 6.50')],
        ]);
      },
    );

    test.each(['photos', 'camera'] as const)(
      '[LEDGER-561.1] [LEDGER-553.2] has deleted what an earlier scan left, and reads the next receipt from %s, when it is never told how the document camera stands',
      async (source) => {
        onAndroid('ready');
        leaveACopy();
        // Held until the test is over. The next scan's own question is answered.
        hold('find camera');
        const ended = jest.fn();
        void scanReceipt('camera').then(ended);
        await pass(6);
        expect(ended.mock.calls).toEqual([[UNREADABLE]]);
        expect(holdsACopy()).toBe(false);

        jest.useRealTimers();
        expectText(await soon(scan([page('Soup 6.50')], source)), [
          [lineOf('Soup 6.50')],
        ]);
      },
    );

    test('[LEDGER-561.1] opens the document camera when it is told after 4 seconds that it is there, and leaves the user a minute to scan', async () => {
      onAndroid('ready');
      const answer = hold('find camera');
      const choose = hold('choose');
      const ended = jest.fn();
      const scanned = scan([page('Soup 6.50')], 'camera');
      void scanned.then(ended);
      await pass(4);
      answer();
      await pass(60);
      expect(steps('choose')).toEqual(['choose camera 10']);
      expect(ended).not.toHaveBeenCalled();

      choose();
      await pass(60);
      expectText(await scanned, [[lineOf('Soup 6.50')]]);
    });
  });

  test.each([
    ['takes the request late', undefined],
    ['refuses the request late', new Error('There is no network')],
  ])(
    '[LEDGER-562.1] asks for the download in each scan with the camera, and does not wait for it, when the system %s',
    async (_, late) => {
      const answer = hold('download camera');
      onAndroid('notDownloaded');
      expect(await soon(scanReceipt('camera'))).toEqual(NOT_DOWNLOADED);
      expect(steps('download')).toHaveLength(1);

      // Each scan that finds it missing asks, whatever became of the last request.
      failAt('download camera');
      expect(await soon(scanReceipt('camera'))).toEqual(NOT_DOWNLOADED);
      expect(steps('download')).toHaveLength(2);
      answer(late);
      await moments();
      onAndroid('ready');
      expectText(await scan([page('Soup 6.50')], 'camera'), [
        [lineOf('Soup 6.50')],
      ]);
      expect(steps('download')).toHaveLength(2);
    },
  );

  test.each<[string, () => Promise<unknown>, string[]]>([
    [
      'a scan with the camera',
      () => scan(null, 'camera'),
      ['ask', 'choose camera 10'],
    ],
    ['a screen', () => expect(downloadScanner()).resolves.toBeUndefined(), []],
  ])(
    '[LEDGER-562.1] asks for the download for %s only where the document camera is missing and the phone can have it, and opens it only to scan',
    async (_, wants, opensWhenReady) => {
      const phones = [
        { documentCamera: 'notDownloaded', level: ANDROID_9, downloads: 1 },
        { documentCamera: 'ready', level: ANDROID_9, downloads: 0 },
        { documentCamera: 'none', level: ANDROID_9, downloads: 0 },
        { documentCamera: 'notDownloaded', level: ANDROID_8_1, downloads: 0 },
      ] as const;
      for (const { documentCamera, level, downloads } of phones) {
        resetScanner();
        onAndroid(documentCamera, level);
        await wants();
        // What a screen asked for may still be under way.
        await moments();
        expect({
          documentCamera,
          level,
          downloads: steps('download').length,
          opens: scanner.calls.filter((call) => /^(ask|choose)/.test(call)),
        }).toEqual({
          documentCamera,
          level,
          downloads,
          opens: documentCamera === 'ready' ? opensWhenReady : [],
        });
      }
    },
  );

  test.each(['android', 'find camera', 'download camera'])(
    '[LEDGER-562.1] tells a screen nothing when %s fails, and asks for the download the next time',
    async (step) => {
      onAndroid('notDownloaded');
      failAt(step);
      await expect(downloadScanner()).resolves.toBeUndefined();
      await moments();

      scanner.calls = [];
      await downloadScanner();
      await moments();
      expect(steps('download')).toHaveLength(1);
      for (const other of ['ask', 'choose']) expect(steps(other)).toEqual([]);
    },
  );
});

describe('one scan at a time', () => {
  test.each(['android', 'find camera', 'ask', 'choose'])(
    '[LEDGER-551.1] opens nothing for a second scan during %s, and goes on with the first',
    async (step) => {
      onAndroid('ready');
      const goOn = hold(step);
      userChooses([page('Soup 6.50')]);
      userChooses([page('Bread 4.00')]);
      const first = scanReceipt('camera');
      await reaches(step === 'choose' ? 'choose camera 10' : step);
      const reading = jest.fn();
      expect(await soon(scanReceipt('photos', reading))).toEqual(CANCELLED);
      expect(reading).not.toHaveBeenCalled();

      goOn();
      expectText(await first, [[lineOf('Soup 6.50')]]);
      expect(steps('choose')).toEqual(['choose camera 10']);
    },
  );

  test.each([
    ['it is not downloaded yet', 'notDownloaded', ANDROID_9, NOT_DOWNLOADED],
    ['the phone cannot have it', 'none', ANDROID_9, NO_SCANNER],
    ['the phone cannot scan', 'ready', ANDROID_8_1, NO_SCANNER],
  ] as const)(
    '[LEDGER-551.1] says that the document camera did not open because %s also when another scan is started before it has said so, and opens nothing for that one',
    async (_, documentCamera, level, ending) => {
      onAndroid(documentCamera, level);
      const gone = hold('give back');
      const first = scanReceipt('camera');
      await reaches('give back');
      userChooses([page('Bread 4.00')]);
      expect(await soon(scanReceipt('photos'))).toEqual(CANCELLED);

      gone();
      expect(await soon(first)).toEqual(ending);
      expect(steps('choose')).toEqual([]);
    },
  );

  test.each(
    ['open 0', 'recognize 0'].flatMap((step) => [
      { step, how: 'goes on after all', late: undefined },
      { step, how: 'then fails', late: new Error('There is no such page') },
    ]),
  )(
    '[LEDGER-551.1] ends the scan that is being read when another starts, and reads the other whole when $step of the first $how',
    async ({ step, late }) => {
      const firstPage = hold(step);
      userChooses([page('Soup 6.50'), page('Bread 4.00')]);
      const first = scanReceipt('photos');
      await reaches(step);

      const choose = hold('choose');
      userChooses([page('Mug 12.00'), page('Total 12.00')]);
      const second = scanReceipt('files');
      expect(await soon(first)).toEqual(CANCELLED);
      await reaches('choose files 10');
      expect(holdsACopy()).toBe(false);

      // The first scan's step ends while the second is being read.
      const chosen = scanner.calls.length;
      const lastPage = hold('recognize 1');
      choose();
      await reaches('recognize 1', chosen);
      const before = scanner.calls.length;
      firstPage(late);
      await moments(20);
      expect(scanner.calls).toHaveLength(before);
      expect(holdsACopy()).toBe(true);

      lastPage();
      expectText(await second, [
        [lineOf('Mug 12.00')],
        [lineOf('Total 12.00')],
      ]);
      expect(holdsACopy()).toBe(false);
    },
  );

  /** Starts another scan while the copies of `first` are held, and then a third. */
  async function takeThePlaceOf(first: Promise<ReceiptScan>, gone: () => void) {
    const second = scan([page('Mug 12.00')], 'files');
    expect(await soon(first, 50)).toBe('nothing yet');
    expect(scanner.calls).not.toContain('choose files 10');
    // Nothing was chosen for the second yet, so a third opens nothing (LEDGER-551.1).
    expect(await soon(scanReceipt('camera'))).toEqual(CANCELLED);

    gone();
    expect(await soon(first)).toEqual(CANCELLED);
    expectText(await second, [[lineOf('Mug 12.00')]]);
  }

  test('[LEDGER-552.2] ends the scan that is being read when another starts, and opens the picker of the other, only once the copies are gone', async () => {
    const step = hold('recognize 0');
    const first = scan([page('Soup 6.50')]);
    await reaches('recognize 0');
    await takeThePlaceOf(first, hold('give back'));
    step();
  });

  test('[LEDGER-552.2] does the same when the first has been read and its copies are being deleted', async () => {
    const { scanned, gone } = await untilTheDeletion(
      [page('Soup 6.50')],
      'photos',
    );
    await takeThePlaceOf(scanned, gone);
  });

  test('[LEDGER-552.2] goes on with the other scan also when the copies of the first cannot be deleted', async () => {
    const step = hold('recognize 0');
    const first = scan([page('Soup 6.50')]);
    await reaches('recognize 0');
    failAt('give back');
    const second = scan([page('Mug 12.00')], 'files');
    expect(await soon(first)).toEqual(CANCELLED);
    expectText(await second, [[lineOf('Mug 12.00')]]);
    expect(holdsACopy()).toBe(false);
    step();
  });

  test.each<[string, () => Promise<ReceiptScan>]>([
    ['its text was given', () => scan([page('Bread 4.00')])],
    ['it was cancelled', () => scan(null)],
    [
      'the picker did not open',
      () => {
        failAt('choose');
        return scanReceipt('files');
      },
    ],
    [
      'a page was not read',
      () => {
        failAt('recognize 0');
        return scan([page('Bread 4.00')]);
      },
    ],
    [
      'the app may not use the camera',
      () => {
        scanner.camera = false;
        return scanReceipt('camera');
      },
    ],
  ])('[LEDGER-551.1] scans again after %s', async (_, before) => {
    await before();
    expectText(await scan([page('Soup 6.50')]), [[lineOf('Soup 6.50')]]);
  });
});

describe('what is left of a scan', () => {
  test('[LEDGER-552.2] keeps the copies until the last page is read, and none once the text is there', async () => {
    const lastPage = hold('recognize 1');
    userChooses([page('Soup 6.50'), page('Bread 4.00')]);
    const scanned = scanReceipt('camera');
    await reaches('recognize 1');
    await moments();
    expect(holdsACopy()).toBe(true);

    lastPage();
    expectText(await scanned, [[lineOf('Soup 6.50')], [lineOf('Bread 4.00')]]);
    expect(holdsACopy()).toBe(false);
  });

  const eleven = Array.from({ length: 11 }, () => page('Soup 6.50'));
  const two = [page('Soup 6.50'), page('Bread 4.00')];
  const endings: [string, StandInPage[], string | undefined, string][] = [
    ['its text was read', two, undefined, 'text'],
    ['what was chosen cannot be opened', two, 'choose', 'notRead'],
    ['the last page cannot be loaded', two, 'open 1', 'notRead'],
    ['the last page cannot be recognized', two, 'recognize 1', 'notRead'],
    ['nothing is on it', [{}], undefined, 'notRead'],
    ['it has too many pages', eleven, undefined, 'notRead'],
  ];

  test.each(
    endings.flatMap(([when, ...rest]) =>
      SOURCES.map((source) => [source, when, ...rest] as const),
    ),
  )(
    '[LEDGER-552.2] keeps no copy of a receipt from %s when %s',
    async (source, _, pages, failing, outcome) => {
      if (failing) failAt(failing);
      expect((await scan(pages, source)).outcome).toBe(outcome);
      expect(holdsACopy()).toBe(false);
    },
  );

  test.each(endings)(
    '[LEDGER-552.2] says how the scan ended only once the copies are gone, when %s',
    async (_, pages, failing, outcome) => {
      const { scanned, gone } = await untilTheDeletion(pages, 'files', failing);
      expect(await soon(scanned, 50)).toBe('nothing yet');

      gone();
      expect((await scanned).outcome).toBe(outcome);
    },
  );

  test.each(endings)(
    '[LEDGER-552.2] ends in the same way when the copies cannot be deleted, when %s',
    async (_, pages, failing, outcome) => {
      if (failing) failAt(failing);
      failAt('give back');
      expect((await scan(pages, 'files')).outcome).toBe(outcome);
    },
  );

  test.each(['choose', 'open 0', 'recognize 0', 'give back'])(
    '[LEDGER-552.2] writes nothing to the log, and says nothing, of an error of %s that quotes the receipt',
    async (step) => {
      failAt(step, 'Could not read Soup 6.50.pdf');
      const result = await scan([page('Soup 6.50')], 'files');
      if (step === 'give back') expectText(result, [[lineOf('Soup 6.50')]]);
      else expect(result).toEqual(UNREADABLE);
      expect(log.flatMap((level) => level.mock.calls)).toEqual([]);
    },
  );

  test.each<[string, () => Promise<ReceiptScan>, object]>([
    [
      'has given its text',
      () => scan([page('Bread 4.00')]),
      { outcome: 'text' },
    ],
    ['was cancelled', () => scan(null), CANCELLED],
    [
      'could not open anything',
      () => {
        failAt('choose');
        return scanReceipt('files');
      },
      UNREADABLE,
    ],
    [
      'may not use the camera',
      () => {
        scanner.camera = false;
        return scanReceipt('camera');
      },
      { outcome: 'notRead', reason: 'camera' },
    ],
    [
      'found the document camera missing',
      () => {
        onAndroid('notDownloaded');
        return scanReceipt('camera');
      },
      NOT_DOWNLOADED,
    ],
    [
      'found that the phone cannot have the document camera',
      () => {
        onAndroid('none');
        return scanReceipt('camera');
      },
      NO_SCANNER,
    ],
    [
      'found that the phone cannot scan',
      () => {
        onAndroid('ready', ANDROID_8_1);
        return scanReceipt('photos');
      },
      NO_SCANNER,
    ],
  ])(
    '[LEDGER-553.2] has deleted what an earlier scan left once the next one %s',
    async (_, next, ending) => {
      leaveACopy();
      expect(await next()).toMatchObject(ending);
      expect(holdsACopy()).toBe(false);
    },
  );

  test('[LEDGER-553.2] deletes with the next scan what could not be deleted after the last', async () => {
    const { scanned, gone } = await untilTheDeletion(
      [page('Soup 6.50')],
      'photos',
    );
    gone(new Error('It cannot be deleted'));
    expectText(await scanned, [[lineOf('Soup 6.50')]]);
    expect(holdsACopy()).toBe(true);

    expect(await scan(null)).toEqual(CANCELLED);
    expect(holdsACopy()).toBe(false);
  });
});
