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
  /** How far below its row the last text of each row stands, in rows. */
  off?: (index: number) => number;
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
      const width = text.length * LETTER;
      const x = at ? COLUMNS[cells.length - 1][at - 1] - width : 0.1;
      const isLast = at > 0 && at === cells.length - 1;
      const place =
        0.05 +
        PITCH * (index + (isLast ? off(index) : 0)) +
        slope * (x + width / 2 - 0.5);
      const height = 0.02 + Math.abs(slope) * width;
      const line = { text, x, y: place - height / 2, width, height, slope };
      return [turned(line, turn, tall)];
    });
  });
}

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
  const bought = things(20);
  const items = bought.map(({ name, count, price }) => ({
    name,
    amountMinor: count * price,
  }));
  const totalMinor = items.reduce((sum, item) => sum + item.amountMinor, 0);

  test.each([0.06, -0.06])(
    'every item of a page that curls from %p to the other side has its own amount',
    (most) => {
      const rows: Row[] = [
        'Harbour Deli',
        ...items.map((item) => [item.name, printed(item.amountMinor)]),
        ['Total', printed(totalMinor)],
      ];
      expect(read(rows, { lean: (place) => most * (1 - 2 * place) })).toEqual({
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

  // The amounts stand between two rows while the price of one is still beside its name. Without one
  // of the amounts nothing adds up, so none of them was read, and no price may stand in for one.
  test('the price of one is no amount on bent paper either', () => {
    const rows = (missing?: number): Row[] => [
      'Harbour Deli',
      ...bought.map(({ name, count, price }, index) => [
        name,
        String(count),
        printed(price),
        index === missing ? '' : printed(count * price),
      ]),
      ['Total', printed(totalMinor)],
    ];
    for (const off of [() => 0.4, () => -0.4]) {
      expect(read(rows(), { off })).toMatchObject({
        items,
        differenceMinor: 0,
      });
      expect(read(rows(1), { off })).toEqual(NOTHING);
    }
  });

  test('bent paper has no total when two ways to set its amounts give different ones', () => {
    // Set beside the row below, which is nearer, the amounts add up too: to 17.80.
    const rows: Row[] = [
      'Food',
      ['Tea Towel', '17.80'],
      ['Subtotal', '17.80'],
      'Drinks',
      ['Candle', '17.80'],
      ['Subtotal', '17.80'],
      ['Total', '35.60'],
      'Come back soon',
    ];
    expect(read(rows)).toMatchObject({ totalMinor: 3560, differenceMinor: 0 });
    expect(read(rows, { off: () => 0.6 })).toEqual(NOTHING);
  });

  test('bent paper has no date when two ways to set its amounts give different ones', () => {
    // Set beside the row above, which is nearer, the amounts add up too, and the date stands
    // beside the card.
    const rows = (label: string): Row[] => [
      'Harbour Deli',
      ...BOUGHT,
      '2 Items',
      ['Total', '10.50'],
      ['Master Card', '10.50'],
      [label, '28/12/2026'],
      'Come back soon',
    ];
    const bent = { off: () => -0.6 };
    expect(read(rows('Served'), bent)).toMatchObject({
      totalMinor: 1050,
      date: '2026-12-28',
    });
    const { totalMinor, date } = read(rows('Return by'), bent);
    expect([totalMinor, date]).toEqual([1050, undefined]);
  });

  test('a receipt that fills a small part of the photo is read the same', () => {
    const rows: Row[] = [
      ['Honey', '2', '1.35', ''],
      ...BOUGHT.map(([name, amount]) => [name, '1', amount, amount]),
      ['Honey', '2', '1.35', ''],
      ['Total', '15.90'],
    ];
    const small = photo(rows).map((line) => ({
      ...line,
      x: 0.4 + line.x / 5,
      y: 0.4 + line.y / 5,
      width: line.width / 5,
      height: line.height / 5,
    }));
    expect(readReceipt([small], 'AUD')).toEqual({
      totalMinor: 1590,
      items: [soup, bread, { name: 'Honey' }],
      adjustments: [],
      differenceMinor: -540,
    });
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

  test('the order of the lines makes no difference, even of two in one place', () => {
    const page = photo([...BOUGHT, ['Total', '10.50'], ['EFTPOS', '10.50']]);
    const [, amount] = page;
    const twice = [...page, { ...amount, text: '6.60' }];
    expect(readReceipt([[...page].reverse()], 'AUD')).toEqual(WHOLE);
    expect(readReceipt([[...twice].reverse()], 'AUD')).toEqual(
      readReceipt([twice], 'AUD'),
    );
  });

  // Each amount stands two thirds of a row too low, one of them a little more: that one is next to
  // the label of the total, whose own amount hangs below it.
  test("another row's amount beside the total is not the total", () => {
    const rows: Row[] = [
      ...BOUGHT,
      ['Mineral Water', '3.00'],
      ['Total', '13.50'],
      'Thank You',
    ];
    expect(read(rows, { off: () => 0.66 })).toMatchObject({ totalMinor: 1350 });
    expect(read(rows, { off: (at) => (at === 2 ? 0.8 : 0.66) })).toEqual(
      NOTHING,
    );
  });
});

describe('the amount that was charged', () => {
  test('is the last on its row, or was not read when that is a broken one', () => {
    const rows = (honey: string, total: Row): Row[] => [
      ...BOUGHT,
      ['Honey', '2', '1.35', honey],
      '4 Items',
      total,
    ];
    expect(read(rows('2.70', ['Total', '13.20']))).toMatchObject({
      items: [soup, bread, { name: 'Honey', amountMinor: 270 }],
      differenceMinor: 0,
    });
    expect(read(rows('2.7O', ['Total', '13.20']))).toMatchObject({
      items: [soup, bread, { name: 'Honey' }],
      differenceMinor: -270,
    });
    expect(read(rows('2.70', ['Total', '1.20', '13.2O']))).toEqual({
      items: [soup, bread, { name: 'Honey', amountMinor: 270 }],
      adjustments: [],
    });
  });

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
    'Honey 2 x 1.35 2.70',
    'Honey 2.70 2 x 1.35',
    'Honey 2 1.35 2.70',
  ])('is 2.70 in %p', (honey) => {
    expect(read([honey, 'Total 2.70'])).toMatchObject({
      items: [{ name: 'Honey', amountMinor: 270 }],
      differenceMinor: 0,
    });
  });

  test('is taken off with a minus sign that stands apart behind it', () => {
    expect(
      read([...BOUGHT, ['Bakery Deal', '1.00 -'], ['Total', '9.50']]),
    ).toMatchObject({
      items: [soup, { name: 'Rye Bread', amountMinor: 300 }],
      differenceMinor: 0,
    });
  });

  test('is not the price of one that stands beside the name', () => {
    for (const honey of [
      ['Honey', '2 @ 1.35'],
      ['Honey', '2 @', '1.35', ''],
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

describe('a currency in a column of its own', () => {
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

  test('a code without other words is a name', () => {
    expect(
      read([
        ['PEN', '4.00'],
        ['Total', '4.00'],
      ]),
    ).toMatchObject({
      items: [{ name: 'PEN', amountMinor: 400 }],
    });
  });
});

describe('what was paid', () => {
  test('a total in another currency is not replaced by a payment', () => {
    expect(read([...BOUGHT, ['Total', 'EUR 6.80'], ['Visa', '10.50']])).toEqual(
      NOTHING,
    );
  });

  test('a part that was paid needs no amount to be one', () => {
    expect(
      read([...BOUGHT, '2 Items', 'Less Paid', ['Total', '6.50']]),
    ).toEqual(NO_TOTAL);
  });

  test("a gift card's number does not make it a payment", () => {
    const card = ['Gift Card XXXX XXXX XXXX 0000', '4.00'];
    const paid = ['EFTPOS', '6.50'];
    expect(
      read([...BOUGHT, '2 Items', card, ['Amount Due', '6.50'], paid]),
    ).toEqual(NO_TOTAL);
    expect(read([...BOUGHT, ['Total', '10.50'], card, paid])).toEqual(WHOLE);
  });

  test('a declined card ends the items and is no payment', () => {
    expect(read([...BOUGHT, ['Visa Declined', '10.50']])).toEqual(NO_TOTAL);
  });

  test('an amount without a name right above what is due may be an old balance', () => {
    const items = [soup, { amountMinor: 400 }];
    const bought = [
      ['Soup', '6.50'],
      ['', '4.00'],
    ];
    for (const due of ['Amount Due', 'BALANCE DUE:', 'Total to Pay']) {
      expect(read([...bought, [due, '10.50']])).toEqual({
        items,
        adjustments: [],
      });
      expect(read([...bought, '2 Items', [due, '10.50']])).toEqual({
        ...WHOLE,
        items,
      });
    }
    expect(read([...bought, ['Total', '10.50']])).toEqual({ ...WHOLE, items });
    expect(
      read([
        ['', '6.50'],
        ['Rye Bread', '4.00'],
        ['Amount Due', '10.50'],
      ]),
    ).toMatchObject({ totalMinor: 1050, differenceMinor: 0 });
  });

  test('a fee for the card without its amount leaves the total open', () => {
    const rows = (below: string): Row[] => [
      ...BOUGHT,
      ['Total', '10.50'],
      below,
    ];
    expect(read(rows('Credit Card Fee'))).toEqual(NO_TOTAL);
    expect(read(rows('Credit card fees may apply'))).toEqual(WHOLE);
  });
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
