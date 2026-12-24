import type { ReceiptSource } from '../../src/ledger/receipt-scanner';
import { scanReceipt, type ReceiptScan } from '../../src/ledger/scan-receipt';
import {
  failAt,
  failStep,
  hold,
  holdsACopy,
  letAllGo,
  onAndroid,
  resetScanner,
  scanner,
  userChooses,
  type StandInCode,
  type StandInPage,
} from './receipt-scanner-stand-in';
import {
  bytesOf,
  INVOICE_READ,
  invoiceCodes,
  invoiceCodesInBig5,
  PRIVATE,
} from './taiwan-invoice-codes';

// Scanning a Taiwan e-invoice (LEDGER-599.1 to LEDGER-601.1), asked of the entry the expense form
// calls, with the system's camera, pickers, text recognition and reader of codes stood in for. A
// scan that ends without an invoice is never expected alone: the same test, or its table, has one
// that differs in one thing and ends with it. No test may leave a word in the log (LEDGER-552.2).

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('./receipt-scanner-stand-in'),
);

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

const moments = (count = 5) =>
  new Promise((resolve) => setTimeout(resolve, count));

const steps = (name: string) =>
  scanner.calls.filter((call) => call.startsWith(name));

/** A page with these codes, on which these lines are printed one below the other. */
const page = (codes: StandInCode[], ...lines: string[]): StandInPage => ({
  codes,
  print: lines.map((text, index) => {
    const top = 0.95 - index * 0.05;
    return {
      text,
      topLeft: { x: 0.1, y: top },
      topRight: { x: 0.4, y: top },
      bottomRight: { x: 0.4, y: top - 0.03 },
      bottomLeft: { x: 0.1, y: top - 0.03 },
    };
  }),
});

const [LEFT, RIGHT] = invoiceCodes();
const PHOTO = page([LEFT, RIGHT], 'Total 3.36');
/** The two codes of another invoice (LEDGER-596.1). */
const OTHER = invoiceCodes({
  number: 'ZZ10203041',
  date: '1151020',
  total: '0000010E',
  right: '**紅茶:1:270',
});

const INVOICE = { outcome: 'invoice', reading: INVOICE_READ };
/** An invoice of which nothing was read (LEDGER-596.1). */
const NO_TOTAL = {
  outcome: 'invoice',
  reading: { items: [], adjustments: [] },
};
const UNREADABLE = { outcome: 'notRead', reason: 'unreadable' };
const CANCELLED = { outcome: 'cancelled' };
/** The text of pages with one line each, or with none. */
const textOf = (...pages: (string | undefined)[]) => ({
  outcome: 'text',
  pages: pages.map((text) =>
    text === undefined ? [] : [expect.objectContaining({ text })],
  ),
});

/** Scans what the user chooses for an expense in `currency`. */
function scan(
  pages: StandInPage[],
  currency = 'TWD',
  source: ReceiptSource = 'photos',
): Promise<ReceiptScan> {
  userChooses(pages);
  return scanReceipt(source, undefined, undefined, currency);
}

describe('an invoice', () => {
  test.each([
    ['camera', 'an iPhone'],
    ['photos', 'an iPhone'],
    ['files', 'an iPhone'],
    ['camera', 'an Android phone'],
    ['photos', 'an Android phone'],
    ['files', 'an Android phone'],
  ] as const)(
    '[LEDGER-599.1] [LEDGER-541.3] ends a scan from %s on %s with what its codes say, and recognizes no text',
    async (source, phone) => {
      if (phone === 'an Android phone') onAndroid('ready');
      const reading = jest.fn();
      userChooses([PHOTO]);

      expect(await scanReceipt(source, reading, undefined, 'TWD')).toEqual(
        INVOICE,
      );

      expect(steps('recognize')).toEqual([]);
      expect(reading).toHaveBeenCalledTimes(1);
      expect(holdsACopy()).toBe(false);
    },
  );

  test('[LEDGER-542.1] says that it reads before it opens a page to look for codes, and once only', async () => {
    for (const [photo, result] of [
      [PHOTO, INVOICE],
      [page([], 'Soup 6.50'), textOf('Soup 6.50')],
    ] as const) {
      resetScanner();
      const open = hold('open 0');
      const reading = jest.fn();
      userChooses([photo]);
      const scanned = scanReceipt('photos', reading, undefined, 'TWD');
      for (let left = 50; left > 0 && !steps('open').length; left -= 1)
        await moments(1);
      expect(steps('open')).toEqual(['open 0']);
      expect(steps('codes')).toEqual([]);
      expect(reading).toHaveBeenCalledTimes(1);

      open();
      expect(await scanned).toEqual(result);
      expect(reading).toHaveBeenCalledTimes(1);
    }
  });

  test('[LEDGER-599.1] gives a screen nothing private that is in the codes', async () => {
    const result = await scan([PHOTO]);

    expect(result).toEqual(INVOICE);
    const said = JSON.stringify(result);
    for (const each of PRIVATE) {
      expect(Buffer.from(LEFT.bytes).toString()).toContain(each);
      expect(said).not.toContain(each);
    }
  });

  test('[LEDGER-599.1] [LEDGER-597.2] has the names of its items also in Big5, which the system reads for the app', async () => {
    expect(await scan([page(invoiceCodesInBig5())])).toEqual(INVOICE);
  });

  test.each<[string, StandInPage[]]>([
    [
      'the left code on the first page and the right one on the second',
      [page([LEFT]), page([RIGHT])],
    ],
    [
      'the right code on the first page and the left one on the second',
      [page([RIGHT], 'Soup 6.50'), page([LEFT])],
    ],
    [
      'both codes on the second page and only text on the first',
      [page([], 'Soup 6.50'), PHOTO],
    ],
    ['both codes on both pages', [PHOTO, PHOTO]],
    [
      'both codes beside one that is not an invoice’s',
      [
        page([
          { bytes: bytesOf('https://www.harbourdeli.example') },
          LEFT,
          RIGHT,
        ]),
      ],
    ],
  ])('[LEDGER-599.1] is read with %s', async (_, pages) => {
    expect(await scan(pages)).toEqual(INVOICE);
    expect(steps('recognize')).toEqual([]);
  });

  test.each<[string, StandInPage[]]>([
    ['in one photo', [page([LEFT, RIGHT, ...OTHER], 'Total 3.36')]],
    ['in two photos', [PHOTO, page(OTHER, 'Total 2.70')]],
  ])(
    '[LEDGER-599.1] gives no total, and recognizes no text, beside another one %s',
    async (_, pages) => {
      expect(await scan(pages)).toEqual(NO_TOTAL);
      expect(steps('recognize')).toEqual([]);

      expect(await scan([PHOTO])).toEqual(INVOICE);
    },
  );

  test.each(['USD', 'AUD', 'JPY'])(
    '[LEDGER-599.1] is not looked for when the expense is in %s, and the text is given',
    async (currency) => {
      expect(await scan([PHOTO], currency)).toEqual(textOf('Total 3.36'));
      expect(steps('codes')).toEqual([]);

      expect(await scan([PHOTO])).toEqual(INVOICE);
    },
  );
});

describe('the rules of a receipt’s text', () => {
  test.each<[string, StandInCode[]]>([
    [
      'a shop’s link',
      [{ bytes: bytesOf('https://www.harbourdeli.example/menu') }],
    ],
    ['the right code of an invoice alone', [RIGHT]],
    ['no code', []],
  ])(
    '[LEDGER-541.3] gives the text of every page for an expense in TWD when there is %s on them',
    async (_, codes) => {
      const second = page(codes, 'Bread 4.00');
      expect(await scan([page([], 'Soup 6.50'), second])).toEqual(
        textOf('Soup 6.50', 'Bread 4.00'),
      );

      expect(await scan([page([LEFT, RIGHT], 'Soup 6.50'), second])).toEqual(
        INVOICE,
      );
    },
  );

  test('[LEDGER-546.2] gives an invoice, and not the text that the page of a PDF holds itself', async () => {
    const pdf: StandInPage = {
      codes: [LEFT, RIGHT],
      ownText: page([], 'Rent 1,234.50 10,50').print,
    };
    expect(await scan([pdf], 'TWD', 'files')).toEqual(INVOICE);
    expect(await scan([pdf], 'USD', 'files')).toEqual(
      textOf('Rent 1,234.50 10,50'),
    );
  });

  test('[LEDGER-548.3] reads a photo of an invoice’s codes with no text on it, which cannot be read for an expense in another currency', async () => {
    expect(await scan([page([LEFT, RIGHT])])).toEqual(INVOICE);
    expect(await scan([page([LEFT, RIGHT])], 'USD')).toEqual(UNREADABLE);
  });

  test('[LEDGER-548.3] gives no total when another page than the invoice’s cannot be opened', async () => {
    const pages = [PHOTO, page([], 'Soup 6.50')];
    failAt('open 1');
    expect(await scan(pages)).toEqual(UNREADABLE);
    expect(holdsACopy()).toBe(false);

    expect(await scan(pages)).toEqual(INVOICE);
  });
});

describe('where a scan looks for codes', () => {
  const place = (code: StandInCode, x: number, bottom: number) => ({
    ...code,
    place: { x, y: bottom / 3000, width: 0.25, height: 250 / 3000 },
  });

  test.each(
    [2690, 1350, 60].flatMap((bottom) =>
      (
        [
          ['both codes in a part only', 'part', 'part'],
          ['the left code in a part only', 'part', 'whole'],
          ['the right code in a part only', 'whole', 'part'],
          ['both codes on the whole page only', 'whole', 'whole'],
        ] as const
      ).map((each) => [...each, bottom] as const),
    ),
  )(
    '[LEDGER-600.1] reads an invoice when the system finds %s (left %s, right %s), %i above the bottom of the page',
    async (_, left, right, bottom) => {
      const long: StandInPage = {
        ...page([], 'Total 3.36'),
        width: 1000,
        height: 3000,
        codes: [
          { ...place(LEFT, 0.2, bottom), foundIn: left },
          { ...place(RIGHT, 0.55, bottom), foundIn: right },
        ],
      };
      expect(await scan([long])).toEqual(INVOICE);
      expect(steps('recognize')).toEqual([]);
    },
  );

  const at = (
    code: StandInCode,
    x: number,
    y: number,
    foundIn?: 'whole' | 'part',
  ): StandInCode => ({
    ...code,
    foundIn,
    place: { x, y, width: 0.2, height: 0.08 },
  });
  const tall = (...codes: StandInCode[]): StandInPage => ({
    ...page([], 'Total 3.36'),
    width: 1000,
    height: 3000,
    codes,
  });
  const onItsSide = (...codes: StandInCode[]): StandInPage => ({
    ...tall(...codes),
    width: 4000,
  });
  const [OTHER_LEFT, OTHER_RIGHT] = OTHER;
  const LINK = { bytes: bytesOf('https://www.harbourdeli.example') };
  /**
   * On a tall page, where parts that lie less than half over the next may all cut it: the first
   * when they are laid from the bottom edge, the second from the top, and both when evenly.
   */
  const FAR_BELOW = {
    ...place(OTHER_LEFT, 0.2, 455),
    foundIn: 'part',
  } as const;
  const FAR_ABOVE = {
    ...place(OTHER_LEFT, 0.2, 2295),
    foundIn: 'part',
  } as const;

  test.each<[string, StandInPage[], StandInPage[]]>([
    [
      'its left code, beside both of the first on the whole page',
      [
        tall(
          at(LEFT, 0.2, 0.7),
          at(RIGHT, 0.6, 0.7),
          at(OTHER_LEFT, 0.2, 0.2, 'part'),
        ),
      ],
      [tall(at(LEFT, 0.2, 0.7), at(RIGHT, 0.6, 0.7))],
    ],
    [
      'its left code, when the whole page has the first one’s left code and its own right one',
      [
        tall(
          at(LEFT, 0.2, 0.7),
          at(RIGHT, 0.6, 0.7, 'part'),
          at(OTHER_LEFT, 0.2, 0.2, 'part'),
          at(OTHER_RIGHT, 0.6, 0.2),
        ),
      ],
      [tall(at(LEFT, 0.2, 0.7), at(RIGHT, 0.6, 0.7, 'part'))],
    ],
    [
      'its left code on a second photo, behind both codes of the first',
      [PHOTO, tall(at(OTHER_LEFT, 0.2, 0.2, 'part'))],
      [PHOTO, tall()],
    ],
    [
      'the only left code, on a second photo, behind the right codes of both',
      [page([RIGHT, OTHER_RIGHT]), tall(at(LEFT, 0.2, 0.2, 'part'))],
      [page([RIGHT]), tall(at(LEFT, 0.2, 0.2, 'part'))],
    ],
    [
      'its left code, far below the first one’s and a shop’s link',
      [tall(at(LEFT, 0.2, 0.9), at(RIGHT, 0.6, 0.9), LINK, FAR_BELOW)],
      [tall(at(LEFT, 0.2, 0.9), at(RIGHT, 0.6, 0.9), LINK)],
    ],
    [
      'its left code, far above the first one’s and a shop’s link',
      [tall(at(LEFT, 0.2, 0.02), at(RIGHT, 0.6, 0.02), LINK, FAR_ABOVE)],
      [tall(at(LEFT, 0.2, 0.02), at(RIGHT, 0.6, 0.02), LINK)],
    ],
    [
      'its left code, on a photo on its side',
      [
        onItsSide(
          at(LEFT, 0.2, 0.7),
          at(RIGHT, 0.6, 0.7),
          at(OTHER_LEFT, 0.2, 0.2, 'part'),
        ),
      ],
      [onItsSide(at(LEFT, 0.2, 0.7), at(RIGHT, 0.6, 0.7))],
    ],
  ])(
    '[LEDGER-600.1] gives no total when only a part of a page shows of a second invoice %s',
    async (_, two, one) => {
      expect(await scan(two)).toEqual(NO_TOTAL);
      expect(steps('recognize')).toEqual([]);

      expect(await scan(one)).toEqual(INVOICE);
    },
  );

  test.each([
    ['goes on after all', undefined],
    ['then fails', new Error('ZZ10203040 cannot be read')],
  ])(
    '[LEDGER-600.1] looks at, loads and recognizes nothing more once the scan is ended during any one look, when that look %s',
    async (_, late) => {
      const pages = [page([], 'Soup 6.50'), page([], 'Bread 4.00')];
      expect(await scan(pages)).toEqual(textOf('Soup 6.50', 'Bread 4.00'));
      const looks = steps('codes');
      expect(new Set(looks)).toEqual(new Set(['codes 0', 'codes 1']));

      for (const look of looks.keys()) {
        resetScanner();
        const goOn = looks.map((step) => hold(step));
        const ending = new AbortController();
        userChooses(pages);
        const ended = scanReceipt('photos', undefined, ending.signal, 'TWD');
        for (const letGo of goOn.slice(0, look)) letGo();
        for (
          let left = 50;
          left > 0 && steps('codes').length <= look;
          left -= 1
        )
          await moments(1);
        expect(steps('codes')).toHaveLength(look + 1);

        ending.abort();
        expect(await ended).toEqual(CANCELLED);
        expect(holdsACopy()).toBe(false);

        const before = scanner.calls.length;
        goOn[look](late);
        await moments(10);
        expect(scanner.calls).toHaveLength(before);
      }
    },
  );
});

test('[LEDGER-601.1] gives the text of every page, and no invoice, when any one look for codes fails', async () => {
  const pages = [page([LEFT, RIGHT], 'Soup 6.50'), page([], 'Bread 4.00')];
  expect(await scan(pages)).toEqual(INVOICE);
  const looks = steps('codes').length;
  expect(steps('codes 0')).not.toEqual([]);
  expect(steps('codes 1')).not.toEqual([]);

  for (let look = 0; look < looks; look += 1) {
    resetScanner();
    // The steps before it are the same each time.
    failStep(await numberOfLook(look, pages));
    const result = await scan(pages);
    expect({ look, result }).toEqual({
      look,
      result: textOf('Soup 6.50', 'Bread 4.00'),
    });
  }

  resetScanner();
  failAt('codes 0', 'ZZ10203040 cannot be read');
  expect(await scan(pages)).toEqual(textOf('Soup 6.50', 'Bread 4.00'));
});

/** Which step of a scan of these pages is its look for codes of this number, the first being 0. */
async function numberOfLook(look: number, pages: StandInPage[]) {
  await scan(pages);
  const numbers = scanner.calls.flatMap((call, index) =>
    call.startsWith('codes') ? [index + 1] : [],
  );
  resetScanner();
  return numbers[look];
}
