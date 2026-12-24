import * as phone from '../../src/ledger/receipt-scanner';
import type { ScannedLine } from '../../src/ledger/receipt-scanner';
import { scanReceipt } from '../../src/ledger/scan-receipt';
import {
  bytesOf,
  INVOICE_READ,
  invoiceCodes,
} from '../acceptance/taiwan-invoice-codes';

// What the stand-in of the acceptance tests does not show: how the readings are joined that Vision
// gave for drawn receipts, what a scan does while another one ends, and that no page's codes end the
// look for more.

jest.mock('../../src/ledger/receipt-scanner');
const steps = jest.mocked(phone);

const CANCELLED = { outcome: 'cancelled' };

/** A line by its corners: top left, top right, bottom right, bottom left, from the bottom left. */
type Line = readonly [
  text: string,
  ...corners: readonly (readonly [x: number, y: number])[],
];

/** The line as a part of the page from `bottom` on, of this height, reports it. */
function seen(
  [text, ...corners]: Line,
  { y: bottom, height } = { y: 0, height: 1 },
): ScannedLine {
  const [topLeft, topRight, bottomRight, bottomLeft] = corners.map(
    ([x, y]) => ({ x, y: (y - bottom) / height }),
  );
  return { text, topLeft, topRight, bottomRight, bottomLeft };
}

const SOUP: Line = [
  'Soup 6.50',
  [0.1, 0.9],
  [0.4, 0.9],
  [0.4, 0.8],
  [0.1, 0.8],
];

function later<Value>() {
  let settle: (value: Value) => void = () => undefined;
  const value = new Promise<Value>((resolve) => {
    settle = resolve;
  });
  return { value, settle };
}

const moments = () => new Promise((resolve) => setTimeout(resolve, 10));

beforeEach(() => {
  jest.resetAllMocks();
  steps.androidLevel.mockResolvedValue(null);
  steps.findDocumentCamera.mockResolvedValue('ready');
  steps.askForCamera.mockResolvedValue(true);
  steps.chooseReceipt.mockResolvedValue(1);
  // So low that it is one part.
  steps.openPage.mockResolvedValue({ width: 1000, height: 200, ownText: [] });
  steps.recognizeText.mockResolvedValue([seen(SOUP)]);
  steps.giveBack.mockResolvedValue(undefined);
});

/** The texts of the only page, in any order. */
async function textsOf(scan: ReturnType<typeof scanReceipt>) {
  const result = await scan;
  return result.outcome === 'text'
    ? result.pages[0].map(({ text }) => text).sort()
    : result;
}

// The parts of a page by where they start on it, with what Vision read in them. All but the last two
// are of drawn receipts, on macOS 27.3 or iOS 27.2.
describe('a line that several parts read', () => {
  test.each<[string, Record<string, Line[]>, string[]]>([
    [
      'keeps two rows that the edge of a part ran through and that it read as one',
      {
        0.475: [
          [
            'Plain Yoghuer 286',
            [0.3083, 0.4969],
            [0.45, 0.4969],
            [0.45, 0.4781],
            [0.3083, 0.4781],
          ],
        ],
        0.2375: [
          [
            'Plain Yoghurt 285',
            [0.3059, 0.4933],
            [0.446, 0.5027],
            [0.4475, 0.4903],
            [0.3074, 0.4809],
          ],
          [
            'Mineral Water 286',
            [0.3057, 0.4813],
            [0.4484, 0.4908],
            [0.4498, 0.4794],
            [0.307, 0.4699],
          ],
        ],
        0: [
          [
            'Plain Yoghurt 285',
            [0.3059, 0.4927],
            [0.4461, 0.5015],
            [0.4473, 0.4899],
            [0.3072, 0.4811],
          ],
          [
            'Mineral Water 286',
            [0.3059, 0.4801],
            [0.4475, 0.4895],
            [0.4488, 0.4782],
            [0.3073, 0.4688],
          ],
        ],
      },
      ['Mineral Water 286', 'Plain Yoghurt 285'],
    ],
    [
      'keeps two rows that a part read as one far from its edges',
      {
        0.475: [
          [
            '31.30',
            [0.6263, 0.5138],
            [0.6626, 0.5146],
            [0.6629, 0.5059],
            [0.6266, 0.5051],
          ],
          [
            '38.43',
            [0.625, 0.5045],
            [0.6614, 0.5043],
            [0.6613, 0.4945],
            [0.625, 0.4947],
          ],
        ],
        0.2375: [
          [
            '38.45',
            [0.6235, 0.5152],
            [0.6628, 0.5152],
            [0.6628, 0.4924],
            [0.6235, 0.4924],
          ],
        ],
        0: [
          [
            '31.30',
            [0.6264, 0.5129],
            [0.6613, 0.5131],
            [0.6614, 0.5033],
            [0.6265, 0.5031],
          ],
          [
            '38.43',
            [0.6251, 0.5036],
            [0.6619, 0.5021],
            [0.6612, 0.4925],
            [0.6244, 0.494],
          ],
        ],
      },
      ['31.30', '38.43'],
    ],
    [
      'keeps two rows when a part has the upper one in a box that lies over both',
      {
        0: [
          [
            '51.38',
            [0.5523, 0.4945],
            [0.577, 0.4945],
            [0.577, 0.488],
            [0.5523, 0.488],
          ],
          [
            '7.76',
            [0.5567, 0.488],
            [0.577, 0.488],
            [0.577, 0.4814],
            [0.5567, 0.4814],
          ],
        ],
        0.3321: [
          [
            '51.38',
            [0.5513, 0.4943],
            [0.5775, 0.4943],
            [0.5775, 0.4887],
            [0.5513, 0.4887],
          ],
          [
            '7.76',
            [0.555, 0.4878],
            [0.5775, 0.4878],
            [0.5775, 0.4812],
            [0.555, 0.4812],
          ],
        ],
        0.4429: [
          [
            '51.38',
            [0.55, 0.4963],
            [0.5775, 0.4963],
            [0.5775, 0.4804],
            [0.55, 0.4804],
          ],
        ],
      },
      ['51.38', '7.76'],
    ],
    [
      'keeps no amount that the edge of a part ran through, though its box ends inside the part',
      {
        0.475: [
          [
            '7.19',
            [0.6977, 0.4848],
            [0.7398, 0.4848],
            [0.7398, 0.4761],
            [0.6977, 0.4761],
          ],
        ],
        0.2375: [
          [
            '2.19',
            [0.6977, 0.4858],
            [0.7413, 0.4858],
            [0.7413, 0.4717],
            [0.6977, 0.4717],
          ],
        ],
        0: [
          [
            '2.19',
            [0.6991, 0.4836],
            [0.7398, 0.4836],
            [0.7398, 0.4705],
            [0.6991, 0.4705],
          ],
        ],
      },
      ['2.19'],
    ],
    [
      'keeps no such amount either when the others have a letter too many',
      {
        0.475: [
          [
            '27.99',
            [0.7253, 0.4881],
            [0.7864, 0.488],
            [0.7863, 0.476],
            [0.7253, 0.4762],
          ],
        ],
        0.2375: [
          [
            '32.09ł',
            [0.725, 0.4863],
            [0.7868, 0.4863],
            [0.7868, 0.4693],
            [0.725, 0.4693],
          ],
        ],
        0: [
          [
            '32.09ł',
            [0.7253, 0.4858],
            [0.7863, 0.4858],
            [0.7863, 0.4695],
            [0.7253, 0.4695],
          ],
        ],
      },
      ['32.09ł'],
    ],
    [
      'keeps what a short part read of those that are as good otherwise',
      {
        0.475: [
          [
            '54.01',
            [0.6078, 0.9208],
            [0.6358, 0.9208],
            [0.6358, 0.916],
            [0.6078, 0.916],
          ],
        ],
        0.775: [
          [
            '54.07',
            [0.609, 0.9222],
            [0.6391, 0.9222],
            [0.6391, 0.9147],
            [0.609, 0.9147],
          ],
        ],
      },
      ['54.07'],
    ],
    [
      'keeps the most that can be read, though more parts, and shorter ones, stopped early',
      {
        0.475: [
          ['38.03', [0.7, 0.592], [0.74, 0.592], [0.74, 0.582], [0.7, 0.582]],
        ],
        0.4429: [
          ['38', [0.7, 0.592], [0.716, 0.592], [0.716, 0.582], [0.7, 0.582]],
        ],
        0.5536: [
          ['38', [0.7, 0.592], [0.716, 0.592], [0.716, 0.582], [0.7, 0.582]],
        ],
      },
      ['38.03'],
    ],
    [
      'keeps what most parts read of those that are as good otherwise',
      {
        0.475: [
          ['2.19', [0.7, 0.492], [0.74, 0.492], [0.74, 0.482], [0.7, 0.482]],
        ],
        0: [['2.19', [0.7, 0.492], [0.74, 0.492], [0.74, 0.482], [0.7, 0.482]]],
        0.4429: [
          ['7.19', [0.7, 0.492], [0.74, 0.492], [0.74, 0.482], [0.7, 0.482]],
        ],
      },
      ['2.19'],
    ],
  ])('%s', async (_, readings, texts) => {
    steps.openPage.mockResolvedValue({
      width: 3024,
      height: 4032,
      ownText: [],
    });
    const left = new Map(Object.entries(readings));
    steps.recognizeText.mockImplementation(async (_page, part) => {
      const from = String(Number(part.y.toFixed(4)));
      const lines = left.get(from) ?? [];
      // Only once: a long and a short part start at the bottom.
      left.delete(from);
      return lines.map((line) => seen(line, part));
    });
    expect(await textsOf(scanReceipt('photos'))).toEqual(texts);
    expect(left.size).toBe(0);
  });
});

describe('the way a page reads', () => {
  const upwards = (text: string): Line => [
    text,
    [0.7, 0.2],
    [0.7, 0.6],
    [0.8, 0.6],
    [0.8, 0.2],
  ];

  test.each([
    [
      'leaves a page as it lies when as many characters read in two ways',
      'Soup12.00',
      1,
    ],
    ['turns it when one more reads up it', 'Soup 12.00', 2],
  ])('%s', async (_, text, looks) => {
    steps.recognizeText.mockResolvedValue([seen(SOUP), seen(upwards(text))]);
    await scanReceipt('photos');
    expect(
      new Set(steps.recognizeText.mock.calls.map(([, , turns]) => turns)).size,
    ).toBe(looks);
  });

  // The same lines, a twentieth of the page wide and a fiftieth high.
  test.each([
    ['on a wide page', { width: 4000, height: 1000 }, ['Mug 4.00', 'Tea 2.50']],
    [
      'on a long page, where they are higher than wide',
      { width: 1000, height: 4000 },
      ['Soup 6.50'],
    ],
  ])(
    "measures a PDF's own lines in lengths of the page, %s",
    async (_, size, texts) => {
      const line = (text: string, top: number) =>
        seen([
          text,
          [0.1, top],
          [0.15, top],
          [0.15, top - 0.02],
          [0.1, top - 0.02],
        ]);
      steps.openPage.mockResolvedValue({
        ...size,
        ownText: [line('Tea 2.50', 0.9), line('Mug 4.00', 0.8)],
      });
      // Whatever the part: only the first one reads it.
      steps.recognizeText
        .mockResolvedValueOnce([seen(SOUP)])
        .mockResolvedValue([]);
      expect(await textsOf(scanReceipt('files'))).toEqual(texts);
    },
  );
});

test('lets the app answer a tap while it joins the readings of a long page', async () => {
  const pause = () => new Promise((resolve) => setTimeout(resolve));
  steps.openPage.mockResolvedValueOnce({
    width: 1000,
    height: 10_000,
    ownText: [],
  });
  const row = (y: number): Line => [
    `Soup ${y.toFixed(2)}`,
    [0.1, y],
    [0.4, y],
    [0.4, y - 0.05],
    [0.1, y - 0.05],
  ];
  steps.recognizeText.mockImplementation(async (_, { height }) =>
    height === 1
      ? [seen(SOUP)]
      : Array.from({ length: 10 }, (_line, index) =>
          seen(row(0.1 + index / 12)),
        ),
  );
  const first = scanReceipt('photos');
  // Every reading is there at once, so the first pause ends in the middle of the join.
  await pause();
  expect(steps.recognizeText.mock.calls.length).toBeGreaterThan(50);
  expect(steps.giveBack).not.toHaveBeenCalled();
  const second = scanReceipt('files');
  expect(await first).toEqual(CANCELLED);
  expect(await textsOf(second)).toEqual(['Soup 6.50']);
});

test('gives every line of a page that has hundreds', async () => {
  const rows = Array.from({ length: 450 }, (_, index) => `Soup ${index}.50`);
  steps.recognizeText.mockResolvedValue(
    rows.map((text, index) => {
      const [top, bottom] = [1 - index / 500, 1 - index / 500 - 0.001];
      return seen([text, [0.1, top], [0.4, top], [0.4, bottom], [0.1, bottom]]);
    }),
  );
  expect(await textsOf(scanReceipt('photos'))).toEqual([...rows].sort());
});

// Android stops the app's timers while it is in the background, and its clock goes on.
test.each([
  [
    'opens the document camera that is there within five seconds by the clock',
    'ready',
    5_000,
    { outcome: 'text' },
  ],
  [
    'does not open it when the answer came later than that, though no timer has ended',
    'ready',
    5_001,
    { outcome: 'notRead', reason: 'unreadable' },
  ],
  [
    'does not ask for its download either when the answer came later than that',
    'notDownloaded',
    5_001,
    { outcome: 'notRead', reason: 'unreadable' },
  ],
] as const)('%s', async (_, camera, passed, result) => {
  const answer = later<phone.DocumentCamera>();
  steps.findDocumentCamera.mockReturnValueOnce(answer.value);
  const clock = jest.spyOn(Date, 'now');
  const asked = Date.now();
  clock.mockReturnValue(asked);
  const scan = scanReceipt('camera');
  await moments();
  expect(steps.findDocumentCamera).toHaveBeenCalledTimes(1);
  clock.mockReturnValue(asked + passed);
  answer.settle(camera);
  expect(await scan).toMatchObject(result);
  expect(steps.chooseReceipt).toHaveBeenCalledTimes(
    result.outcome === 'text' ? 1 : 0,
  );
  expect(steps.downloadDocumentCamera).not.toHaveBeenCalled();
  clock.mockRestore();
});

describe('a scan while another one ends', () => {
  test('says that the app may not use the camera, also when a scan is started before it has said so', async () => {
    const deletion = later<void>();
    steps.askForCamera.mockResolvedValue(false);
    steps.giveBack.mockReturnValueOnce(deletion.value);
    const refused = scanReceipt('camera');
    await moments();
    expect(steps.giveBack).toHaveBeenCalledTimes(1);
    const next = scanReceipt('photos');
    deletion.settle();
    expect(await refused).toEqual({ outcome: 'notRead', reason: 'camera' });
    expect(await next).toEqual(CANCELLED);
    expect(await textsOf(scanReceipt('photos'))).toEqual(['Soup 6.50']);
  });

  test('opens nothing for a third scan while the second one lets the user choose', async () => {
    const reading = later<ScannedLine[]>();
    steps.recognizeText.mockReturnValueOnce(reading.value);
    const first = scanReceipt('photos');
    await moments();
    const choice = later<number>();
    steps.chooseReceipt.mockReturnValueOnce(choice.value);
    const second = scanReceipt('files');
    expect(await first).toEqual(CANCELLED);
    await moments();
    expect(await scanReceipt('camera')).toEqual(CANCELLED);
    expect(steps.chooseReceipt).toHaveBeenCalledTimes(2);
    choice.settle(1);
    expect(await textsOf(second)).toEqual(['Soup 6.50']);
    reading.settle([]);
  });

  test('is not held up by one that was ended while it waited, though the camera never answers', async () => {
    const [first, second] = [new AbortController(), new AbortController()];
    const deletion = later<void>();
    steps.giveBack.mockReturnValueOnce(deletion.value);
    steps.recognizeText.mockReturnValueOnce(later<ScannedLine[]>().value);
    steps.findDocumentCamera.mockReturnValue(
      later<phone.DocumentCamera>().value,
    );
    void scanReceipt('photos', undefined, first.signal);
    await moments();
    first.abort();
    const ended = scanReceipt('camera', undefined, second.signal);
    second.abort();
    const next = scanReceipt('photos');
    deletion.settle();
    await moments();
    expect(steps.findDocumentCamera).not.toHaveBeenCalled();
    expect(await ended).toEqual(CANCELLED);
    expect(await textsOf(next)).toEqual(['Soup 6.50']);
  });

  test('takes no step for the next page of a scan whose place was taken', async () => {
    const [firstReading, secondReading] = [
      later<ScannedLine[]>(),
      later<ScannedLine[]>(),
    ];
    steps.chooseReceipt.mockResolvedValueOnce(2);
    steps.recognizeText
      .mockReturnValueOnce(firstReading.value)
      .mockReturnValueOnce(secondReading.value);
    const first = scanReceipt('photos');
    await moments();
    const second = scanReceipt('files');
    expect(await first).toEqual(CANCELLED);
    await moments();
    expect(steps.openPage.mock.calls).toEqual([[0], [0]]);
    firstReading.settle([seen(SOUP)]);
    await moments();
    expect(steps.openPage.mock.calls).toEqual([[0], [0]]);
    secondReading.settle([seen(SOUP)]);
    expect(await textsOf(second)).toEqual(['Soup 6.50']);
  });
});

describe('codes on two photos', () => {
  const [left, right] = invoiceCodes().map(({ bytes }) => bytes);
  const [otherLeft, otherRight] = invoiceCodes({
    number: 'ZZ10203041',
    right: '**紅茶:1:270',
  }).map(({ bytes }) => bytes);
  const shops = bytesOf('https://www.harbourdeli.example/ZZ10203040');
  const read = (reading: object) => ({ outcome: 'invoice', reading });

  test.each([
    [
      'two invoices, though the first photo has three codes',
      [[left, right, shops], [otherLeft]],
      read({ items: [], adjustments: [] }),
    ],
    [
      'one invoice, though the first photo has three codes',
      [[left, right, shops], []],
      read(INVOICE_READ),
    ],
    [
      'two invoices, though the first photo has two right codes alone',
      [[right, otherRight], [left]],
      read({ items: [], adjustments: [] }),
    ],
    [
      'no invoice, for all their two right codes',
      [[right, otherRight], []],
      { outcome: 'text' },
    ],
  ])('are those of %s', async (_, photos, result) => {
    steps.chooseReceipt.mockResolvedValue(photos.length);
    steps.findCodes.mockImplementation(async (page) => photos[page]);
    expect(
      await scanReceipt('photos', undefined, undefined, 'TWD'),
    ).toMatchObject(result);
  });
});
