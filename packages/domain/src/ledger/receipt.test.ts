import { readReceipt, type ReceiptLine } from './receipt';

// What the acceptance tests leave open of how a receipt is read: photos taken askew, lines whose
// places are a little off, columns, and texts that are easily misread. Every receipt is made up.

/** One text, or a name with what stands in the columns to its right; an empty text was not read. */
type Row = string | readonly string[];

const PITCH = 0.03;
const LETTER = 0.011;
/** Where the columns end that stand to the right of a name, by how many there are. */
const COLUMNS = [[], [0.9], [0.7, 0.9], [0.5, 0.7, 0.9]];

/** A line on a page `tall` times as tall as wide, turned by so many degrees around its middle. */
function turned(line: ReceiptLine, degrees: number, tall: number): ReceiptLine {
  const angle = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const x = line.x + line.width / 2 - 0.5;
  const y = (line.y + line.height / 2 - 0.5) * tall;
  const width = line.width * cos + line.height * tall * Math.abs(sin);
  const height = line.height * cos + (line.width * Math.abs(sin)) / tall;
  return {
    text: line.text,
    x: x * cos - y * sin + 0.5 - width / 2,
    y: (x * sin + y * cos) / tall + 0.5 - height / 2,
    width,
    height,
    slope: line.slope + Math.tan(angle) / tall,
  };
}

interface Photo {
  turn?: number;
  tall?: number;
  /** How far each row falls over the page's width, from the first at 0 to the last at 1. */
  lean?: (place: number) => number;
  /** How far below its row what stands right of the name is, in rows, by where it ends. */
  off?: (index: number, end: number) => number;
}

function photo(
  rows: readonly Row[],
  { turn = 0, tall = 1.5, lean = () => 0, off = () => 0 }: Photo = {},
): ReceiptLine[] {
  return rows.flatMap((row, index) => {
    const cells = typeof row === 'string' ? [row] : row;
    const slope = lean(index / (rows.length - 1));
    return cells.flatMap((text, at) => {
      if (!text) return [];
      const width = Math.min(text.length * LETTER, 0.8);
      const x = at ? COLUMNS[cells.length - 1][at - 1] - width : 0.1;
      const place =
        0.05 +
        PITCH * (index + (at ? off(index, x + width) : 0)) +
        slope * (x + width / 2 - 0.5);
      const height = 0.02 + Math.abs(slope) * width;
      const line = { text, x, y: place - height / 2, width, height, slope };
      return [turned(line, turn, tall)];
    });
  });
}

/** The same page on a photo that it fills only a small part of. */
const small = (lines: readonly ReceiptLine[]) =>
  lines.map((line) => ({
    ...line,
    x: 0.4 + line.x / 5,
    y: 0.4 + line.y / 5,
    width: line.width / 5,
    height: line.height / 5,
  }));

/** The same page on a long strip down the middle of the photo. */
const narrow = (lines: readonly ReceiptLine[]) =>
  lines.map((line) => ({
    ...line,
    x: 0.35 + 0.3 * line.x,
    y: 0.7 * line.y,
    width: 0.3 * line.width,
    height: 0.7 * line.height,
    slope: (line.slope * 0.7) / 0.3,
  }));

const read = (rows: readonly Row[], options?: Photo, currency = 'AUD') =>
  readReceipt([photo(rows, options)], currency);

const soup = { name: 'Soup', amountMinor: 650 };
const bread = { name: 'Rye Bread', amountMinor: 400 };
const BOUGHT: Row[] = [
  ['Soup', '6.50'],
  ['Rye Bread', '4.00'],
];
const WHOLE = {
  totalMinor: 1050,
  items: [soup, bread],
  adjustments: [],
  differenceMinor: 0,
};
const ENDED: Row[] = [...BOUGHT, '2 Items'];
const NO_TOTAL = { items: [soup, bread], adjustments: [] };
const NOTHING = { items: [], adjustments: [] };

const NAMES = [
  'Soup',
  'Rye Bread',
  'Mineral Water',
  'Candle',
  'Olive Oil',
  'Chicken and Leek Pie',
  'Tea Towel',
  'Plum Jam',
  'Mug',
  'Wholemeal Sourdough Loaf',
  'Figs',
  'Hand Soap',
];
/** So many things, no two of one amount: `count` of each, and the price of one. */
const things = (many: number) =>
  Array.from({ length: many }, (_, index) => {
    const count = 1 + (index % 3);
    const price = 135 + index * 37;
    return { name: NAMES[index % NAMES.length], count, price };
  });
const printed = (minor: number) => (minor / 100).toFixed(2);

describe('how the photo was taken', () => {
  const itemsOf = (many: number) =>
    things(many).map(({ name, count, price }) => ({
      name,
      amountMinor: count * price,
    }));
  const sumOf = (items: readonly { amountMinor: number }[]) =>
    items.reduce((sum, item) => sum + item.amountMinor, 0);
  const rowsOf = (many: number): Row[] => [
    'Harbour Deli',
    ...itemsOf(many).map((item) => [item.name, printed(item.amountMinor)]),
    ['Total', printed(sumOf(itemsOf(many)))],
  ];
  const bought = things(20);
  const items = itemsOf(20);
  const totalMinor = sumOf(items);

  test.each([0.06, -0.06])(
    'every item of a page that curls from %p to the other side has its own amount',
    (most) => {
      const lean = (place: number) => most * (1 - 2 * place);
      expect(read(rowsOf(20), { lean })).toEqual({
        totalMinor,
        items,
        adjustments: [],
        differenceMinor: 0,
      });
    },
  );

  // Turned by a few degrees, the columns of a long page move sideways by more than they are apart.
  test.each([-10, -4, 0, 4, 10])(
    'the price of one is no amount on a long page turned by %p degrees',
    (turn) => {
      const missing = 13;
      const rows: Row[] = [
        'Harbour Deli',
        ...bought.map(({ name, count, price }, index) => [
          name,
          String(count),
          printed(price),
          index === missing ? '' : printed(count * price),
        ]),
        ['Total', printed(totalMinor)],
      ];
      expect(read(rows, { turn, tall: 4 })).toEqual({
        totalMinor,
        items: items.map((item, index) =>
          index === missing ? { name: item.name } : item,
        ),
        adjustments: [],
        differenceMinor: -items[missing].amountMinor,
      });
    },
  );

  test('an amount beside each of two rows is of neither, and the date stays with its words', () => {
    const rows: Row[] = [
      'Harbour Deli',
      ['Tax Invoice', '14/05/2026'],
      ...BOUGHT,
      ['Mineral Water', '3.00'],
      ['Total', '14.50'],
    ];
    const moved = [0, 0.4, 0.2, 0.3, 0.3, 0.2];
    const bent = { off: (index: number) => moved[index] };
    const reading = {
      items: [soup, { name: 'Rye Bread' }, { name: 'Mineral Water' }],
      adjustments: [],
    };
    expect(read(rows, bent)).toEqual({ ...reading, date: '2026-05-14' });
    // An hour is no year there either.
    rows[1] = ['Tax Invoice', '14 May 10 am'];
    expect(read(rows, bent)).toEqual(reading);
  });

  // Bent paper moves a column by less when it stands further left.
  test.each([
    [0.6, 0.6],
    [0.6, 0.2],
    [-0.6, -0.6],
    [-0.6, -0.2],
  ])(
    'a mark in a column goes with its amount when that moved by %p of a row and it by %p',
    (moved, less) => {
      const off = (_: number, end: number) => (end > 0.8 ? moved : less);
      const deal = (mark: string): Row[] => [
        'Harbour Deli',
        ['Soup', '', '6.50'],
        ['Rye Bread', '', '6.00'],
        ['Mug Deal', mark, '2.00'],
        ['Total', '', '10.50'],
        ['EFTPOS', '', '10.50'],
      ];
      expect(read(deal('-'), { off })).toEqual(WHOLE);
      expect(read(deal('$'), { off })).toMatchObject({ differenceMinor: 400 });
      const returned: Row[] = [
        ['Returned Mug', '-', '12.00'],
        ['Total', '-', '12.00'],
      ];
      expect(read(returned, { off })).toEqual(NOTHING);
    },
  );

  test('a receipt that fills a small part of the photo is read the same', () => {
    const rows: Row[] = [
      ['Honey', '2', '1.35', ''],
      ...BOUGHT.map(([name, amount]) => [name, '1', amount, amount]),
      ['Honey', '2', '1.35', ''],
      ['Total', '15.90'],
    ];
    expect(readReceipt([small(photo(rows))], 'AUD')).toEqual({
      totalMinor: 1590,
      items: [soup, bread, { name: 'Honey' }],
      adjustments: [],
      differenceMinor: -540,
    });
  });

  test('the amounts of each page have a column of their own', () => {
    const pages = [
      photo([...BOUGHT, ['Mineral Water', '3.00'], ['Candle', '5.00']]),
      small(
        photo([
          ['Olive Oil', '8.00'],
          ['Figs', '2.00'],
          ['Total', '28.50'],
        ]),
      ),
    ];
    const reading = readReceipt(pages, 'AUD');
    expect(reading).toMatchObject({ totalMinor: 2850, differenceMinor: 0 });
    expect(reading.items.map(({ amountMinor }) => amountMinor)).toEqual([
      650, 400, 300, 500, 800, 200,
    ]);
  });

  test('short lines whose slopes were misread do not lean the page', () => {
    const page = photo([
      'Harbour Deli and Kitchen Supplies',
      ...BOUGHT,
      ['Mineral Water', '3.00'],
      ['Total', '13.50'],
    ]).map((line, index) =>
      line.width < 0.06
        ? { ...line, slope: index % 4 < 2 ? 0.05 : -0.05 }
        : line,
    );
    expect(readReceipt([page], 'AUD')).toMatchObject({
      totalMinor: 1350,
      differenceMinor: 0,
    });
  });

  // Recognition misses the slope of a short line by up to a tenth, or gives it a slope of 0.
  test.each<[string, (place: number) => number]>([
    ['is level', () => 0],
    ['leans', () => 0.025],
    ['leans the other way', () => -0.025],
    ['curls', (place) => 0.025 * (1 - 2 * place)],
    ['curls at its head', (place) => 0.035 * Math.max(0, 1 - 3 * place)],
    ['curls at its foot', (place) => 0.035 * Math.max(0, 3 * place - 2)],
  ])(
    'each name keeps its amount on a long narrow receipt that %s, whatever slopes its lines were given',
    (_, lean) => {
      const page = narrow(photo(rowsOf(40), { lean })).map((line, index) => ({
        ...line,
        slope: index % 2 ? 0 : line.slope + 0.1 * Math.sin(index + 1),
      }));
      expect(readReceipt([page], 'AUD')).toMatchObject({
        items: itemsOf(40),
        differenceMinor: 0,
      });
    },
  );

  test('each name keeps its amount on a short narrow receipt whose slopes are far from its lean', () => {
    const page = narrow(photo(rowsOf(4))).map((line, index) => ({
      ...line,
      slope: index % 2 ? 0 : 0.1 * Math.sin(3 * index + 2),
    }));
    expect(readReceipt([page], 'AUD')).toMatchObject({
      items: itemsOf(4),
      differenceMinor: 0,
    });
  });

  test('each name keeps its amount on a long narrow receipt that curls at its foot when one line in five was misread', () => {
    const lean = (place: number) => 0.035 * Math.max(0, 3 * place - 2);
    const page = narrow(photo(rowsOf(20), { lean })).map((line, index) =>
      index % 5 ? line : { ...line, slope: line.slope + 0.5 },
    );
    expect(readReceipt([page], 'AUD')).toMatchObject({
      items: itemsOf(20),
      differenceMinor: 0,
    });
  });

  test.each<[string, (place: number) => number]>([
    ['head', (place) => 0.08 * Math.max(0, 1 - 3 * place)],
    ['foot', (place) => 0.08 * Math.max(0, 3 * place - 2)],
    ['middle', (place) => 0.05 * Math.sin(Math.PI * place)],
  ])(
    'each name keeps its amount on a short receipt that curls at its %s',
    (_, lean) => {
      expect(read(rowsOf(8), { lean })).toMatchObject({
        items: itemsOf(8),
        differenceMinor: 0,
      });
    },
  );

  test('each name keeps its amount on a small photo of a long receipt that curls sharply at its head', () => {
    const lean = (place: number) => 0.1 * Math.max(0, 1 - 6 * place);
    const page = small(photo(rowsOf(25), { lean }));
    expect(readReceipt([page], 'AUD')).toMatchObject({
      items: itemsOf(25),
      differenceMinor: 0,
    });
  });

  test('a page leans as its long lines say when the short ones were given a slope of 0', () => {
    const page = narrow(photo(rowsOf(10), { lean: () => 0.04 }));
    const given = page.map((line) =>
      line.width < 0.05 ? { ...line, slope: 0 } : line,
    );
    expect(readReceipt([given], 'AUD')).toMatchObject({
      items: itemsOf(10),
      differenceMinor: 0,
    });
  });

  test.each([
    [20, 0, 0.08],
    [25, 1, 0.1],
  ])(
    'each of %p names keeps its amount when one line in seven, from line %p on, was misread by %p',
    (many, from, misread) => {
      const page = photo(rowsOf(many)).map((line, index) => ({
        ...line,
        slope: index % 7 === from ? misread : 0,
      }));
      expect(readReceipt([page], 'AUD')).toMatchObject({
        items: itemsOf(many),
        differenceMinor: 0,
      });
    },
  );

  // An amount a fifth of a row above its name is as sure to be its amount as one beside it.
  test('curled paper does not move an amount further from its name', () => {
    const lean = (place: number) => 0.05 * (2 * place - 1);
    const rows: Row[] = [
      'Harbour Deli',
      '12 Quay St, Northcote VIC 3070',
      ['Soup', '6.50'],
      ['Subtotal', '6.50'],
      ['Total', '6.50'],
      'Member price',
      ['Total', ''],
      ['Cash', '10.00'],
      ['Change', '4.15'],
      'Come back soon',
    ];
    expect(read(rows, { lean, off: () => -0.2 })).toEqual({
      items: [soup],
      adjustments: [],
    });
  });

  test('a page of one row is read whatever slopes its lines were given', () => {
    const [name, amount] = photo([['Total', '10.50']]);
    const page = [
      { ...name, slope: -0.1 },
      { ...amount, y: amount.y + 0.001, slope: 0.1 },
    ];
    expect(readReceipt([page], 'AUD')).toMatchObject({ totalMinor: 1050 });
  });

  test('a page keeps its lean when no slope is near it', () => {
    const rows: Row[] = [
      ['Soup', '6.50'],
      ['Figs', '4.00'],
      ['Total', '10.50'],
    ];
    const misses = [-0.5, -0.5, 0.5, 0.5, 0.5, -0.5];
    const page = photo(rows, { lean: () => 0.05 }).map((line, index) => ({
      ...line,
      slope: line.slope + misses[index],
    }));
    expect(readReceipt([page], 'AUD')).toMatchObject({
      items: [soup, { name: 'Figs', amountMinor: 400 }],
      differenceMinor: 0,
    });
  });

  test('two misread lines at the head of a page do not move the names below them', () => {
    const page = photo([
      'Harbour Deli and Kitchen Supplies',
      'Wharf Road, opposite the Station',
      ...rowsOf(20).slice(1),
    ]).map((line, index) => ({ ...line, slope: index < 2 ? 0.04 : 0 }));
    expect(readReceipt([page], 'AUD')).toMatchObject({
      items: itemsOf(20),
      differenceMinor: 0,
    });
  });

  test('the first and the last line of a few rows do not say that these curl', () => {
    const page = photo(['Harbour Deli', ...BOUGHT, ['Total', '10.50']]);
    const slopes = [0, -0.05, 0, 0, 0, 0, 0.05];
    const misread = page.map((line, index) => ({
      ...line,
      slope: slopes[index],
    }));
    expect(readReceipt([misread], 'AUD')).toEqual(WHOLE);
  });

  test('a line without a height does not lean the page', () => {
    const [name, ...rest] = photo([...BOUGHT, ['Total', '10.50']]);
    const flat = { ...name, y: name.y + 0.01, height: 0, slope: 0.001 };
    expect(readReceipt([[flat, ...rest]], 'AUD')).toEqual(WHOLE);
  });

  test.each<Partial<ReceiptLine>>([
    { slope: NaN },
    { slope: Infinity },
    { slope: 1e9 },
    { x: NaN },
  ])('a line with %p is not on the page', (odd) => {
    const mark = {
      text: '|',
      x: 0.5,
      y: 0.05,
      width: 0.005,
      height: 0.08,
      slope: 0,
      ...odd,
    };
    const page = photo([...BOUGHT, ['Total', '10.50']]);
    expect(readReceipt([[mark, ...page]], 'AUD')).toEqual(WHOLE);
  });

  test('a text that runs up the page is not on any of its rows', () => {
    const margin = {
      text: 'Customer Copy 12.00',
      x: 0.93,
      y: 0.05,
      width: 0.02,
      height: 0.3,
      slope: 0,
    };
    expect(
      readReceipt([[margin, ...photo([...BOUGHT, ['Total', '10.50']])]], 'AUD'),
    ).toEqual(WHOLE);
  });

  test('a line without a text does not lean the page', () => {
    const page = photo([
      ...BOUGHT,
      ['Mineral Water', '3.00'],
      ['Total', '13.50'],
    ]);
    const empty = { text: ' ', x: 0.1, width: 0.8, height: 0.02, slope: 0.09 };
    const lines = page.map(({ y }) => ({ ...empty, y }));
    expect(readReceipt([[...lines, ...page]], 'AUD')).toMatchObject({
      totalMinor: 1350,
      differenceMinor: 0,
    });
  });

  test('two lines in one place are read the same in whatever order they come', () => {
    const page = photo([...BOUGHT, ['Total', '10.50'], ['EFTPOS', '10.50']]);
    const [, amount] = page;
    const twice = [...page, { ...amount, text: '6.60' }];
    expect(readReceipt([[...twice].reverse()], 'AUD')).toEqual(
      readReceipt([twice], 'AUD'),
    );
  });
});

describe('the amount that was charged', () => {
  test('was not read when a broken one stands behind it', () => {
    expect(read([...ENDED, ['Total', '1.20', '10.5O']])).toEqual(NO_TOTAL);
  });

  // A phone may read the end of a small number as letters of another language.
  test.each(['\u0142', '\u0142\u0142', '\u0107\u0105'])(
    'was not read when it ends in %p',
    (end) => {
      const misread = (amount: string) => amount.slice(0, -1) + end;
      const total = misread('10.50');
      expect(read([...ENDED, ['Total', total], ['EFTPOS', '10.50']])).toEqual(
        WHOLE,
      );
      expect(read([...ENDED, ['Total', total], ['EFTPOS', total]])).toEqual(
        NO_TOTAL,
      );
      expect(
        read([
          ['Soup', '6.50'],
          ['Rye Bread', misread('4.00')],
          ['Total', '10.50'],
        ]),
      ).toEqual({
        totalMinor: 1050,
        items: [soup, { name: 'Rye Bread' }],
        adjustments: [],
        differenceMinor: -400,
      });
    },
  );

  test.each(['10.0%', '0.5 kg', '1.25L', '2'])(
    'is not broken by %p behind it',
    (behind) => {
      const rows = [...BOUGHT, ['Total', '10.50']].map((row) => [
        ...row,
        row[0] === 'Soup' ? behind : '',
      ]);
      expect(read(rows)).toMatchObject({
        items: [{ amountMinor: 650 }, bread],
        differenceMinor: 0,
      });
    },
  );

  test.each([
    'Honey 2.70 2 x 1.35',
    'Honey 2 1.35 2.70',
    'Honey 2x1.35 2.70',
    'Honey 2 @1.35 2.70',
  ])('is 2.70 in %p', (honey) => {
    expect(read([honey, 'Total 2.70'])).toMatchObject({
      items: [{ name: 'Honey', amountMinor: 270 }],
      differenceMinor: 0,
    });
  });

  test('is not the price of one that stands beside the name', () => {
    for (const honey of [
      ['Honey', '2 @ 1.35'],
      ['Honey', '2 @', '1.35', ''],
      ['Honey', '2x1.35'],
    ])
      expect(read([...BOUGHT, honey, ['Total', '13.20']])).toEqual({
        totalMinor: 1320,
        items: [soup, bread, { name: 'Honey' }],
        adjustments: [],
        differenceMinor: -270,
      });
  });

  test('is read where every amount stands right behind its words', () => {
    const bought = things(12);
    const items = bought.map(({ name, price }) => ({
      name,
      amountMinor: price,
    }));
    const totalMinor = items.reduce((sum, item) => sum + item.amountMinor, 0);
    const rows = [
      ...items.map((item) => `${item.name} ${printed(item.amountMinor)}`),
      `Total ${printed(totalMinor)}`,
    ];
    expect(read(rows)).toEqual({
      totalMinor,
      items,
      adjustments: [],
      differenceMinor: 0,
    });
  });

  test('is not the last of the price of one, though only a word says so', () => {
    for (const honey of [
      ['each', '2.70'],
      ['Qty', '2', '2.70'],
    ])
      expect(
        read([['Soup', '6.50'], 'Honey', honey, ['Total', '9.20']]),
      ).toMatchObject({
        items: [soup, { name: 'Honey', amountMinor: 270 }],
        differenceMinor: 0,
      });
  });

  test('is not a part of a number with a space in it', () => {
    for (const total of ['$1 234.50', '1, 234.50', '$1, 234.50', '1 234.50'])
      expect(read([...BOUGHT, '2 Items', ['Total', total]])).toEqual(NO_TOTAL);
    expect(read(['Chair 2 135.00 270.00', 'Total 270.00'])).toEqual({
      totalMinor: 27000,
      items: [{ name: 'Chair', amountMinor: 27000 }],
      adjustments: [],
      differenceMinor: 0,
    });
  });
});

describe('a sign and a currency', () => {
  const inColumns = (mark: string): Row[] => [
    ['Soup', mark, '6.50'],
    ['Rye Bread', mark, '4.00'],
    ['Total', mark, '10.50'],
  ];

  test.each(['$', 'A$', 'AUD'])("%p is the expense's own", (mark) => {
    expect(read(inColumns(mark))).toEqual(WHOLE);
  });

  test.each(['\u20ac', 'US$', 'EUR'])('%p is of another currency', (mark) => {
    expect(read(inColumns(mark))).toEqual(NOTHING);
  });

  test('a code alone in its box is a name only when it is all that its row says', () => {
    const rows: Row[] = [
      ['Soup', 'AUD', '6.50'],
      ['Rye Bread', 'AUD', ''],
      ['PEN', '', ''],
      ['Total', 'AUD', '10.50'],
    ];
    expect(read(rows).items).toEqual([
      soup,
      { name: 'Rye Bread' },
      { name: 'PEN' },
    ]);
    const bent = { off: () => 0.5 };
    expect(
      read([BOUGHT[0], ['PEN', '4.00'], ['Total', '10.50']], bent),
    ).toMatchObject({
      items: [soup, { name: 'PEN', amountMinor: 400 }],
      differenceMinor: 0,
    });
  });

  test('a sign at the end of a line is no part of the name', () => {
    expect(
      read([
        ['Soup US$', '6.50'],
        ['Rye Bread US$', '4.00'],
        ['Total US$', '10.50'],
      ]),
    ).toEqual(NOTHING);
    expect(
      read([
        ['Soup $', '6.50'],
        ['Rye Bread A$', '4.00'],
        ['Total A$', '10.50'],
      ]),
    ).toEqual(WHOLE);
  });

  test('a code and a sign beside each other name one currency', () => {
    expect(read([...BOUGHT, ['Total', 'AUD $10.50']])).toEqual(WHOLE);
    expect(read([...BOUGHT, ['Total', 'USD $10.50']])).toEqual(NOTHING);
  });

  test('a measure in front of a sign is no amount in another currency', () => {
    const drink: Row = ['Lemonade 1.25L $', '4.00'];
    expect(read([BOUGHT[0], drink, ['Total', '10.50']])).toEqual({
      ...WHOLE,
      items: [soup, { name: 'Lemonade 1.25L', amountMinor: 400 }],
    });
  });

  test('of two currencies beside a total only its own counts', () => {
    expect(read([...BOUGHT, ['Total', '\u20ac6.30', '$10.50']])).toEqual(WHOLE);
    const inOneLine = [...BOUGHT, 'Total 10.50 NZD 11.40'];
    expect(read(inOneLine).totalMinor).toBeUndefined();
  });

  test('a bracket without its other one, two signs, and other letters make no amount', () => {
    for (const total of ['( 10.50', '10.50 )', '- 10.50 -', 'REF10.50'])
      expect(read([...ENDED, ['Total', total]])).toEqual(NO_TOTAL);
  });

  test.each(['G', 'M', 'X'])(
    '%p behind an amount is a mark for tax',
    (mark) => {
      const rows = [
        `Soup 6.50 ${mark}`,
        `Rye Bread 4.00 ${mark}`,
        'Total 10.50',
      ];
      expect(read(rows)).toEqual(WHOLE);
    },
  );

  test('a dash behind an amount takes it off, but not when it leads to more words', () => {
    for (const [bread, deal] of [
      ['Rye Bread 5.00', 'Rye Bread Deal 1.00 - A'],
      ['Rye Bread 4.00 - 20% off', ''],
      ['Rye Bread 4.00 - hot', ''],
    ])
      expect(read(['Soup 6.50', bread, deal, 'Total 10.50'])).toMatchObject({
        items: [soup, { amountMinor: 400 }],
        differenceMinor: 0,
      });
  });
});

describe('what was paid', () => {
  /** A total of 10.50 with these rows below it, each amount in its column. */
  const after = (rows: string) =>
    read([
      ...BOUGHT,
      ['Total', '10.50'],
      ...rows.split(', ').map((row) => {
        const [, words, amount = ''] = /^(.*?) ?(-?\d+\.\S+)?$/.exec(row)!;
        return [words, amount];
      }),
    ]);

  test.each([
    'EFTPOS 10.50, GST 0.95, Amount Due 0.00',
    'Visa 10.50, Cash 0.00, Change 0.00',
    'EFTPOS 4.00, Amount Due 6.50, Cash 6.50',
    'Subtotal 9.55, Gift Card 4.00, Amount Due 6.50, EFTPOS 6.50',
    'Gift Card 3.98, Amount Due 6.52, Rounding -0.02, EFTPOS 6.50',
    'Gift Card 20.00, Balance Due -9.50',
    'Subtotal 9.55, Amount Due',
    'Change 4.50, Amount Due',
    'Thank you, Amount Due',
    'Discount',
  ])('says nothing against the total: %s', (rows) => {
    expect(after(rows)).toEqual(WHOLE);
  });

  // A tip need not lead to a later amount, and tax may be in the total already.
  test.each([
    'GST 0.95, Amount Due',
    'GST 1.05, Tip 10% 1.00, Invoice Sum 12.55',
    'GST 1.05, Tip 10% 1.00, Invoice Sum 11.55',
    'GST 0.95, Tip 10% 1.00, Invoice Sum 11.50',
    'GST 0.95, Tip 10% 1.00, Delivery 0.01, Invoice Sum 10.51',
    'Weekend surcharge 10%, Amount Due 10.50',
    'EFTPOS 10.50, Paid 4.00',
    'Paid 10.50, Visa 10.50, Mastercard 10.50',
    'Visa 20.00, Balance Due -9.50',
    'Member price, 9.50',
    'Service Charge 10%, Purchase 10.50, Approved, 1.05, Amount 11.55',
    'Holiday Loading incl GST 0.75',
  ])('leaves the total open: %s', (rows) => {
    expect(after(rows)).toEqual(NO_TOTAL);
  });

  test.each([
    ['GST 0.95, Booking Fee 1.00, EFTPOS 11.50', 1150],
    ['Tip 10% 1.00, Booking Fee 0.16, EFTPOS 10.66', 1066],
  ])('was charged on top of the total: %s', (rows, totalMinor) => {
    expect(after(rows)).toMatchObject({ totalMinor, differenceMinor: 0 });
  });

  test('a total in another currency is not replaced by a payment', () => {
    expect(read([...BOUGHT, ['Total', 'EUR 6.80'], ['Visa', '10.50']])).toEqual(
      NOTHING,
    );
  });

  test('a declined card ends the items and is no payment', () => {
    expect(read([...BOUGHT, ['Visa Declined', '10.50']])).toEqual(NO_TOTAL);
  });

  test('a surcharge whose amount was not read whole leaves the total open', () => {
    for (const row of [
      ['Card Surcharge', '0.7\u0142'],
      'Card Surcharge 0.7\u0142',
    ])
      expect(read([...BOUGHT, ['Total', '10.50'], row])).toEqual(NO_TOTAL);
  });

  test('a surcharge known only by its rate leaves a total that was not read open', () => {
    const rows: Row[] = ['Total', 'Weekend surcharge 10%', ['EFTPOS', '10.50']];
    expect(read([...BOUGHT, ...rows])).toEqual(NO_TOTAL);
  });

  test('a charge counts though its amount stands right behind its words', () => {
    expect(
      read([...BOUGHT, 'Gratuity 1.00', ['Total', '11.50']]),
    ).toMatchObject({
      items: [soup, bread],
      adjustments: [{ name: 'Gratuity', amountMinor: 100 }],
      differenceMinor: 0,
    });
  });

  test('a charge that names an item is no part of it', () => {
    const rows = [...BOUGHT, ['Soup Surcharge', '1.00'], ['Total', '11.50']];
    expect(read(rows)).toEqual({
      ...WHOLE,
      totalMinor: 1150,
      adjustments: [{ name: 'Soup Surcharge', amountMinor: 100 }],
    });
  });

  test('a fee below a payment that stands for the total leads to none', () => {
    const rows: Row[] = [
      ['EFTPOS', '10.50'],
      ['GST', '0.95'],
      ['Booking Fee', '1.00'],
    ];
    expect(read([...BOUGHT, ...rows])).toEqual(NO_TOTAL);
    expect(read(rows)).toEqual(NOTHING);
  });

  test('a fee may be bought when the slip of the card is printed first', () => {
    const fee = { name: 'Parking Fee', amountMinor: 400 };
    const rows: Row[] = [
      'Harbour Deli',
      ['Sale', '10.50'],
      ['EFTPOS', '10.50'],
      BOUGHT[0],
      ['Parking Fee', '4.00'],
      ['Total', '10.50'],
    ];
    expect(read(rows)).toEqual({ ...WHOLE, items: [soup, fee] });
  });

  test('a refund is no expense, though the total was not read or stands below it', () => {
    const mug: Row = ['Mug', '12.00'];
    for (const rows of [
      [
        ['EFTPOS', '-12.00'],
        ['Total', '-12.00'],
      ],
      ['Total', ['Visa', '12.00'], ['Refund Visa', '12.00']],
      [['Total', '12.00'], 'Tip', ['Refund Visa', '12.00']],
      [['Total', '12.00'], 'Purchase Refund'],
    ])
      expect(read([mug, ...rows])).toEqual(NOTHING);
  });

  test.each(
    (
      'receipt docket slip invoice order transaction type status approved issued processed ' +
      'completed successful customer merchant store copy sale sales amount cash return payment ' +
      'card credit debit'
    ).split(' '),
  )('`Refund %s` heads a receipt for a refund', (word) => {
    const rows = [
      ['Mug', '12.00'],
      ['Total', '12.00'],
      ['Visa', '12.00'],
    ];
    expect(read([`Refund ${word}`, ...rows])).toEqual(NOTHING);
  });

  test('a card fee below a payment of what one item cost leaves the total open', () => {
    const rows = [
      ['Soup', '10.50'],
      ['EFTPOS', '10.50'],
      ['Card Fee', '0.16'],
    ];
    expect(read(rows).totalMinor).toBeUndefined();
  });

  test('only the last amount above what is due may be an old balance', () => {
    expect(
      read([
        ['', '6.50'],
        ['Rye Bread', '4.00'],
        ['Amount Due', '10.50'],
      ]),
    ).toMatchObject({ totalMinor: 1050, differenceMinor: 0 });
  });

  // Another total between the two would say that they are two payments.
  test('a total of 0.00, or without its amount, does not make one payment two', () => {
    const paid: Row[] = [
      ['Paid', '11.25'],
      ['Amount Due', '0.00'],
      ['Visa', '11.25'],
    ];
    expect(read([...BOUGHT, ['Total', '10.50'], ...paid])).toEqual(NO_TOTAL);
    expect(
      read([['Soup', '6.50'], 'Total', ['Paid', '6.50'], ['EFTPOS', '6.50']]),
    ).toEqual({ items: [soup], adjustments: [] });
  });
});

describe('the words of a row', () => {
  const named = (name: string) =>
    read([...BOUGHT, [name, '3.00'], ['Total', '13.50']]);

  test.each([
    '24/7 Gym',
    '50/50 Bread',
    '.5L Cream',
    'Total 1.25L',
    'Total 2in1',
  ])('%p is a name', (name) => {
    expect(named(name)).toMatchObject({
      items: [soup, bread, { name, amountMinor: 300 }],
      differenceMinor: 0,
    });
  });

  test('a count or a dot before a name is no part of it', () => {
    expect(named('1 x 100 Plus').items[2].name).toBe('100 Plus');
    expect(named('. Plum Jam').items[2].name).toBe('Plum Jam');
  });

  // With a digit misread or lost, a space or letters too many, other marks, or few of them.
  test.each([
    'Account 0000000000000000',
    'Account 0000 0000 O000 0000',
    'Account 0000.0000.0000.0000',
    'Account XXXX XXXX 00O0',
    'Account XXXX/XXXX/XXXX/000',
    'Account XXXXXXXXXXXX 00 00',
    'Account XXXXXXXXXXXX0000CR',
    'Account XXXX0000C',
    'Account \u00d7\u00d7\u00d7\u00d7 0000',
    'Account \uff0a\uff0a\uff0a\uff0a 0000',
    'Account \u30fb\u30fb\u30fb\u30fb 0000',
    'Account \u2731\u2731\u2731\u2731 0000',
    'Account **0000',
    'Account \u20260000',
    'Card ending in 0000',
    'Visa ending 0000',
    'Account ending 0000',
    'Pass ending in 2027 0000 0000 0000',
    '\uff36\uff49\uff53\uff41 Pass ending in 2027',
  ])("%p prints a card's number and is no name", (name) => {
    expect(named(name)).toEqual(NO_TOTAL);
  });

  test.each([
    'Maxx 2000',
    'Visual C++ 2022',
    'Maxxx 1000g',
    'Water .... 1500ml',
    'Coffee **** 1000ml',
    'Rye ****** 100%',
    'Loyalty 0000 0000 0000',
    'Season Pass ending 2027',
  ])("%p prints no card's number", (name) => {
    expect(named(name)).toMatchObject({ items: [soup, bread, { name }] });
  });

  test('a balance beside the number of its card is not bought', () => {
    const balance = ['Balance XXXX XXXX XXXX 0000', '20.00'];
    expect(read([...BOUGHT, balance, ['Total', '10.50']])).toEqual(WHOLE);
  });

  test('a long number is no part of a name', () => {
    expect(named('Account 0000000000/01').items[2].name).toBe('Account');
  });

  test('a mark for tax in a column of its own is no word', () => {
    expect(read([...BOUGHT, ['Total', 'A', '10.50']])).toEqual(WHOLE);
  });

  test('how many items there are may stand in boxes of its own', () => {
    expect(read([...BOUGHT, ['Total for', '2', 'items', '10.50']])).toEqual(
      WHOLE,
    );
    expect(read([...BOUGHT, ['2', 'Items']])).toEqual(NO_TOTAL);
    expect(read([...BOUGHT, ['2', 'Total', '10.50']])).toEqual(WHOLE);
  });

  test('money off comes off the item, though its amount stands on the next row', () => {
    expect(
      read([...BOUGHT, 'Discount', ['', '1.00'], ['Total', '9.50']]),
    ).toMatchObject({
      items: [soup, { name: 'Rye Bread', amountMinor: 300 }],
      differenceMinor: 0,
    });
  });

  test('money off below the price of one stays apart from the item above it', () => {
    const rows: Row[] = [
      ['Unleaded', '66.84'],
      '35.20 L @ 189.9 c/L',
      ['Discount', '-1.41'],
      ['Total', '65.43'],
    ];
    expect(read(rows)).toMatchObject({
      items: [{ name: 'Unleaded', amountMinor: 6684 }],
      adjustments: [{ name: 'Discount', amountMinor: -141 }],
      differenceMinor: 0,
    });
  });

  test('money off names an item below one whose name was not read', () => {
    expect(
      read([
        ['', '6.50'],
        ['Rye Bread', '4.00'],
        ['Rye Bread Deal', '-1.00'],
        ['Total', '9.50'],
      ]),
    ).toMatchObject({
      items: [{ amountMinor: 650 }, { name: 'Rye Bread', amountMinor: 300 }],
      differenceMinor: 0,
    });
  });

  // Read with the year first, `14/05/2` would be a day of 2014.
  test('a date whose year was cut off is none', () => {
    const rows = [...BOUGHT, ['Total', '10.50']];
    expect(read(['14/05/2', ...rows])).toEqual(WHOLE);
    expect(read(['2026-5-4', ...rows]).date).toBe('2026-05-04');
  });

  test('a month with its name needs no order', () => {
    const rows = ['ABN 12 345 678 901', '14 May 2026', ...BOUGHT];
    expect(read([...rows, ['Total', '10.50']]).date).toBe('2026-05-14');
  });

  const dated = (row: Row) =>
    read([row, ...BOUGHT, ['Total', '10.50'], ['Visa', '10.50']]).date;

  test.each<[Row]>([
    ['May 14, 12 pm'],
    ['14 May 12 noon'],
    ['14 May 12 midday'],
    ['14 May 12 items'],
    ['14 May 20% off'],
    ['14 May 50%off'],
    ['14 May 24 - 20 May 24'],
    ['14 May 27 - 27 May 27'],
    ['May 14 May 9 30'],
    ['May 09 30 a.m.'],
    [['14 May 10', '6.50']],
  ])('%j prints no date with its year', (row) => {
    expect(dated(row)).toBeUndefined();
  });

  test.each([
    ['14 May 26 10 am - 14 May 26 2 pm', '2026-05-14'],
    ['14 May 10 2026-05-12', '2026-05-12'],
    [['14 May 10', '2026-05-12'], '2026-05-12'],
    ['Order - 14 May 26', '2026-05-14'],
    ['Reorder 14 May 26', '2026-05-14'],
    ['Covers 12 May 9th, 26', '2026-05-09'],
    ['12 Quay St 45 May 9 26', '2026-05-09'],
    ['14 May 9 60', '2060-05-09'],
    ['Table 31 Jun 26, 26', '2026-06-26'],
  ])('%j prints one date', (row, date) => {
    expect(dated(row)).toBe(date);
  });

  test('a day with a number that may be an hour is no name of a store', () => {
    const line = '14 May 10 am';
    expect(read([line, ...BOUGHT, ['Total', '10.50'], line])).toEqual(WHOLE);
  });

  test('a day that does not exist is no date of the row that names it', () => {
    const rows = ['Expiry 31/02/2026', '14/05/2026', ...BOUGHT];
    expect(read([...rows, ['Total', '10.50']])).toEqual(WHOLE);
  });

  test.each(['Day (MM/DD/YYYY)', 'MM/DD/YYYY'])(
    '%p says in which order a date is printed',
    (order) => {
      const rows = [order, '03/04/2026', ...BOUGHT];
      expect(read([...rows, ['Total', '10.50']]).date).toBe('2026-03-04');
    },
  );

  test.each(['Date:14 May 2026', ':14 May 2026', 'Dt.14/05/2026'])(
    '%p prints a date',
    (date) => {
      const rows = [date, ...BOUGHT, ['Total', '10.50']];
      expect(read(rows)).toEqual({ ...WHOLE, date: '2026-05-14' });
    },
  );
});

test.each([
  ['digits', '1'],
  ['amounts', '1.35 '],
  ['spaced digits', '1 '],
  ['signs', '$-(*'],
  ['words', 'Rye Bread '],
  ['dates', '14/05/2026 '],
  ['numbers of an address', '12 Quay '],
  ['dots', 'a.b-'],
])('a line of 100,000 characters takes no time: %s', (_, text) => {
  const line = text.repeat(100_000 / text.length);
  const page = photo([...BOUGHT, ['Total', '10.50'], '', line]);
  expect(readReceipt([page], 'AUD').items).toEqual([soup, bread]);
});

// A pattern that tries each of these marks again as the first one needs more than ten seconds.
test('a page of long rows of marks is read at once', () => {
  const lines = Array.from({ length: 200 }, () => `${'x'.repeat(390)} 1.00`);
  const start = Date.now();
  read(lines);
  expect(Date.now() - start < 3000).toBe(true);
});
