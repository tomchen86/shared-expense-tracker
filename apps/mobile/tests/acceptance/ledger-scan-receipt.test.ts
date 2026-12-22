import type { ReceiptLine } from '@shared-expense/domain';
import type {
  ReceiptSource,
  ScannedLine,
} from '../../src/ledger/receipt-scanner';
import { scanReceipt, type ReceiptScan } from '../../src/ledger/scan-receipt';
import {
  failAt,
  hold,
  holdsACopy,
  resetScanner,
  scanner,
  userChooses,
  type StandInPage,
} from './receipt-scanner-stand-in';

// Scanning a receipt (LEDGER-541.1 to LEDGER-552.1), asked of the entry the expense form will
// call, with the system's camera, pickers and text recognition stood in for. Every receipt is
// made up. "Cancelled" and "not read" are never expected alone: the same test, or its table,
// has a receipt that differs in one thing and gives its text.

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('./receipt-scanner-stand-in'),
);

beforeEach(resetScanner);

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
const CANCELLED = { outcome: 'cancelled' };

const round = (value: number) => Math.round(value * 1e6) / 1e6 + 0;
/** The lines of a page come in no order: by text here, and from the top for the same text. */
const inOrder = (lines: readonly ReceiptLine[]) =>
  [...lines]
    .map((line) => ({
      ...line,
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

/** What `scan` came to, or that it came to nothing within half a second. */
const soon = (scan: Promise<ReceiptScan>) =>
  Promise.race([scan, moments(500).then(() => 'nothing yet' as const)]);

/** Scans what the user chooses from `source`. */
function scan(pages: StandInPage[] | null, source: ReceiptSource = 'photos') {
  userChooses(pages);
  return scanReceipt(source);
}

const steps = (name: string) =>
  scanner.calls.filter((call) => call.startsWith(name));

describe('what a scan gives', () => {
  test.each(['camera', 'photos', 'files'] as const)(
    '[LEDGER-541.1] gives the text of every page chosen from %s, in the order chosen, whichever is read first',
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

  test('[LEDGER-541.1] recognizes the text as English', async () => {
    expectText(await scan([page('Soup 6.50')]), [[lineOf('Soup 6.50')]]);
    expect(scanner.languages).toEqual([['en-US']]);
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
});

describe('a long page', () => {
  // 40 rows, 0.0235 of the page apart: an item at the left and half a row lower an amount at the
  // right, so that every cut across the page goes through a line. Two in five amounts are the
  // same text. Every line falls by 0.0015 of the page's height over 0.3 of its width.
  const rows = Array.from({ length: 40 }, (_, row) => row);
  const amountIn = (row: number) => (row % 5 < 2 ? '6.50' : `${row}.25`);
  const lines = rows.flatMap((row) => [
    { text: `Item ${row}`, left: 0.1, top: 0.02 + row * 0.0235 },
    { text: amountIn(row), left: 0.6, top: 0.03175 + row * 0.0235 },
  ]);
  const cornersOf = ({
    left,
    top,
  }: {
    left: number;
    top: number;
  }): Corner[] => [
    [left, 1 - top],
    [left + 0.3, 1 - top - 0.0015],
    [left + 0.3, 1 - top - 0.0135],
    [left, 1 - top - 0.012],
  ];
  const expected = lines.map(({ text, left, top }) => ({
    text,
    x: left,
    y: top,
    width: 0.3,
    height: 0.0135,
    slope: 0.005,
  }));

  test.each<[string, StandInPage]>([
    [
      'upright',
      {
        width: 1000,
        height: 6000,
        print: lines.map((line) => seen(line.text, cornersOf(line))),
      },
    ],
    [
      'on its side',
      {
        width: 6000,
        height: 1000,
        print: lines.map((line) =>
          seen(
            line.text,
            cornersOf(line).map(([x, y]): Corner => [y, 1 - x]),
          ),
        ),
      },
    ],
  ])(
    '[LEDGER-545.1] gives every line of a page six times as long as wide once, %s',
    async (_, long) => {
      expectText(await scan([long], 'camera'), [expected]);
    },
  );
});

describe("a PDF's own text", () => {
  const own = (text: string): StandInPage => ({
    ownText: page(text).print,
    print: page('misread').print,
  });

  test('[LEDGER-546.1] uses the text of each page that has an amount, and recognizes the page that has none', async () => {
    const price = seen('6.50', [
      [0.7, 0.8],
      [0.8, 0.8],
      [0.8, 0.76],
      [0.7, 0.76],
    ]);
    expectText(
      await scan(
        [
          {
            ownText: [...page('Harbour Deli').print!, price],
            print: page('misread').print,
          },
          page('Bread 4.00'),
          own('Total 10,50'),
        ],
        'files',
      ),
      [
        [
          lineOf('Harbour Deli'),
          { text: '6.50', x: 0.7, y: 0.2, width: 0.1, height: 0.04, slope: 0 },
        ],
        [lineOf('Bread 4.00')],
        [lineOf('Total 10,50')],
      ],
    );
    expect(steps('recognize')).toEqual(['recognize 1']);
  });

  test.each([
    'Made with a scanning app',
    'Page 1 of 2',
    'Scanned 14.05.26',
    'Scanned 14.05.2026',
    'Version 3.501',
  ])(
    '[LEDGER-546.1] recognizes a page whose own text is only %s, and leaves that text out',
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

  test('[LEDGER-546.1] recognizes a page whose own text runs up or down it', async () => {
    const upwards = seen('Total 10.50', [
      [0.1, 0.8],
      [0.13, 0.8],
      [0.13, 0.4],
      [0.1, 0.4],
    ]);
    expectText(
      await scan([{ ownText: [upwards], print: [SOUP, TOTAL] }], 'files'),
      [[SOUP_LINE, TOTAL_LINE]],
    );
  });
});

describe('a scan without text', () => {
  test.each(['camera', 'photos', 'files'] as const)(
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
    '[LEDGER-548.1] gives no text, not even that of the other page, when %s fails: %s',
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
    '[LEDGER-548.1] says that it could not be read when it has %s',
    async (_, pages) => {
      expect(await scan(pages)).toEqual(UNREADABLE);

      expectText(await scan([...pages, page('Soup 6.50')]), [
        ...pages.map(() => []),
        [lineOf('Soup 6.50')],
      ]);
    },
  );

  test('[LEDGER-548.1] gives an empty page in its place for one with nothing on it', async () => {
    expectText(await scan([page('Soup 6.50'), {}, page('Bread 4.00')]), [
      [lineOf('Soup 6.50')],
      [],
      [lineOf('Bread 4.00')],
    ]);
  });

  test('[LEDGER-549.1] reads 10 pages, and says of 11 that they are too many without reading one', async () => {
    const pages = Array.from({ length: 11 }, (_, index) =>
      page(`Item ${index}`),
    );
    expect(await scan(pages, 'files')).toEqual({
      outcome: 'notRead',
      reason: 'tooLong',
    });
    expect(steps('open')).toEqual([]);

    expectText(
      await scan(pages.slice(0, 10), 'files'),
      Array.from({ length: 10 }, (_, index) => [lineOf(`Item ${index}`)]),
    );
  });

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
    expect(scanner.calls.slice(0, 2)).toEqual(['ask', 'choose camera 10']);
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

describe('one scan at a time', () => {
  test.each(['ask', 'choose'])(
    '[LEDGER-551.1] opens nothing for a second scan during %s, and goes on with the first',
    async (step) => {
      const goOn = hold(step);
      userChooses([page('Soup 6.50')]);
      userChooses([page('Bread 4.00')]);
      const first = scanReceipt('camera');
      await reaches(step === 'ask' ? 'ask' : 'choose camera 10');
      const reading = jest.fn();
      expect(await soon(scanReceipt('photos', reading))).toEqual(CANCELLED);
      expect(reading).not.toHaveBeenCalled();

      goOn();
      expectText(await first, [[lineOf('Soup 6.50')]]);
      expect(steps('choose')).toEqual(['choose camera 10']);
    },
  );

  test.each([
    ['gives its text after all', undefined],
    ['then fails', new Error('There is no such page')],
  ])(
    '[LEDGER-551.1] ends the scan that is being read when another starts, and reads the other whole when the step of the first %s',
    async (_, late) => {
      const firstPage = hold('recognize 0');
      userChooses([page('Soup 6.50'), page('Bread 4.00')]);
      const first = scanReceipt('photos');
      await reaches('recognize 0');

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
  test('[LEDGER-552.1] keeps the copies until the last page is read, and none once the text is there', async () => {
    const lastPage = hold('recognize 1');
    userChooses([page('Soup 6.50'), page('Bread 4.00')]);
    const scanned = scanReceipt('camera');
    await reaches('recognize 1');
    await moments();
    expect(steps('give back')).toEqual([]);

    lastPage();
    expectText(await scanned, [[lineOf('Soup 6.50')], [lineOf('Bread 4.00')]]);
    expect(holdsACopy()).toBe(false);
  });

  test.each<[string, StandInPage[], string | undefined]>([
    ['the last page cannot be read', [page('Soup 6.50'), {}], 'recognize 1'],
    ['nothing is on it', [{}], undefined],
    [
      'it has too many pages',
      Array.from({ length: 11 }, () => ({})),
      undefined,
    ],
  ])('[LEDGER-552.1] keeps no copy when %s', async (_, pages, failing) => {
    if (failing) failAt(failing);
    expect((await scan(pages, 'files')).outcome).toBe('notRead');
    expect(holdsACopy()).toBe(false);
  });

  test('[LEDGER-552.1] gives the text also when the copies cannot be deleted', async () => {
    failAt('give back');
    expectText(await scan([page('Soup 6.50')]), [[lineOf('Soup 6.50')]]);
  });

  test('[LEDGER-552.1] writes nothing of a receipt to the log, nor of an error that says some of it', async () => {
    const log = (['debug', 'info', 'log', 'warn', 'error'] as const).map(
      (level) => jest.spyOn(console, level).mockImplementation(() => undefined),
    );
    try {
      expectText(await scan([page('Soup 6.50')]), [[lineOf('Soup 6.50')]]);
      failAt('recognize 0', 'Could not read Soup 6.50');
      expect(await scan([page('Soup 6.50')])).toEqual(UNREADABLE);
      expect(log.flatMap((level) => level.mock.calls)).toEqual([]);
    } finally {
      for (const level of log) level.mockRestore();
    }
  });
});
