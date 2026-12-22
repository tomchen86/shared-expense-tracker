import { readReceipt, type ReceiptLine } from '../../src';

// Reading a receipt's text (LEDGER-500.1 to LEDGER-519.1, issue 489). Every receipt here is
// made up. A text that is not read stands beside one that is, in the same test: a reader that
// reads nothing passes neither.

type Cell = string | { text: string; right: number };
type Row = string | readonly Cell[];

/** A cell whose right edge is at `right`, for what stands between the first and the last. */
const at = (right: number, text: string) => ({ text, right });

/**
 * A photo of a receipt as text recognition returns it. Each cell is a line of its own: a row's
 * first at the left, its last against the right edge; an empty one was not read. A line falls
 * by `lean` over the page's width, the right-hand lines stand `bend` below their rows, and the
 * lines do not come in the order printed: the right-hand ones first, then the others upwards.
 */
function photo(
  rows: readonly Row[],
  { lean = 0.01, bend = 0 } = {},
): ReceiptLine[] {
  const pitch = Math.min(0.03, 0.9 / rows.length);
  const right: ReceiptLine[] = [];
  const others: ReceiptLine[] = [];
  rows.forEach((row, index) => {
    const cells = typeof row === 'string' ? [row] : row;
    cells.forEach((cell, place) => {
      const { text, right: edge } =
        typeof cell === 'string' ? { text: cell, right: undefined } : cell;
      if (!text) return;
      const last = place > 0 && place === cells.length - 1;
      const width = Math.min(0.5, text.length * 0.011);
      const x = edge === undefined ? (last ? 0.9 - width : 0.1) : edge - width;
      const middle =
        0.05 + index * pitch + lean * (x + width / 2 - 0.5) + (last ? bend : 0);
      const height = pitch * 0.66 + Math.abs(lean) * width;
      (last ? right : others).push({
        text,
        x,
        y: middle - height / 2,
        width,
        height,
        slope: lean,
      });
    });
  });
  return [...right, ...others.reverse()];
}

/** The same receipt as a PDF's own text: one level line for each row. */
const pdf = (rows: readonly Row[]): ReceiptLine[] =>
  rows.map((row, index) => {
    const cells = typeof row === 'string' ? [row] : row;
    const text = cells
      .map((cell) => (typeof cell === 'string' ? cell : cell.text))
      .join(' ');
    return {
      text,
      x: 0.1,
      y: 0.05 + index * 0.03,
      width: cells.length > 1 ? 0.8 : text.length * 0.011,
      height: 0.02,
      slope: 0,
    };
  });

const read = (rows: readonly Row[], currency = 'AUD') =>
  readReceipt([photo(rows)], currency);

const soup = { name: 'Soup', amountMinor: 650 };
const bread = { name: 'Rye Bread', amountMinor: 400 };
const water = { name: 'Mineral Water', amountMinor: 300 };

const BOUGHT: Row[] = [
  ['Soup', '6.50'],
  ['Rye Bread', '4.00'],
];
/** What was bought, and everything adds up to its total. */
const WHOLE = {
  totalMinor: 1050,
  items: [soup, bread],
  adjustments: [],
  differenceMinor: 0,
};
/** What was bought, without a total. */
const NO_TOTAL = { items: [soup, bread], adjustments: [] };
const NOTHING = { items: [], adjustments: [] };
/** What was bought and where it ends: nothing here would show that a total below it is misread. */
const ENDED: Row[] = [...BOUGHT, '2 Items'];

const ABN = 'ABN 00 000 000 000';
const MASKED_CARD = 'XXXX XXXX XXXX 0000';

const RECEIPT: Row[] = [
  'Harbour Deli',
  '12 Quay St, Northcote VIC 3070',
  '14/05/2026 12:31',
  ...BOUGHT,
  ['Total', '10.50'],
  'Come back soon',
  'Harbour Deli',
];
const RECEIPT_READ = { ...WHOLE, date: '2026-05-14', store: 'Harbour Deli' };

describe('what a reading returns', () => {
  test('[LEDGER-500.1] reads a whole receipt from a photo', () => {
    expect(read(RECEIPT)).toEqual(RECEIPT_READ);
  });

  test("[LEDGER-500.1] reads the same from a PDF's own text", () => {
    expect(readReceipt([pdf(RECEIPT)], 'AUD')).toEqual(RECEIPT_READ);
  });

  test.each([
    ['a photo', photo],
    ['a PDF', pdf],
  ])(
    '[LEDGER-500.1] reads a count, money off, a surcharge and a card payment together from %s',
    (_, page) => {
      const rows: Row[] = [
        'Harbour Deli',
        '12 Quay St, Northcote VIC 3070',
        ABN,
        '03/04/2026 12:31',
        ['Soup', '6.50'],
        ['Honey', at(0.6, '2'), at(0.75, '1.35'), '2.70'],
        ['Rye Bread', '4.00'],
        ['Bakery Deal', '-1.00'],
        ['Subtotal', '12.20'],
        ['Card Surcharge', '0.18'],
        ['Total', '12.38'],
        ['EFTPOS', '12.38'],
        'Harbour Deli',
      ];
      expect(readReceipt([page(rows)], 'AUD')).toEqual({
        totalMinor: 1238,
        date: '2026-04-03',
        store: 'Harbour Deli',
        items: [
          soup,
          { name: 'Honey', amountMinor: 270 },
          { name: 'Rye Bread', amountMinor: 300 },
        ],
        adjustments: [{ name: 'Card Surcharge', amountMinor: 18 }],
        differenceMinor: 0,
      });
    },
  );

  test('[LEDGER-500.1] reads the pages in order, each by its own places', () => {
    const first = photo(
      ['Harbour Deli', '14/05/2026', ['Soup', '6.50'], ['Rye Bread', '4.00']],
      { lean: 0.05 },
    );
    const second = photo(
      [['Mineral Water', '3.00'], ['Total', '13.50'], 'Harbour Deli'],
      { lean: -0.05 },
    );
    expect(readReceipt([first, second], 'AUD')).toEqual({
      totalMinor: 1350,
      date: '2026-05-14',
      store: 'Harbour Deli',
      items: [soup, bread, water],
      adjustments: [],
      differenceMinor: 0,
    });
  });

  test.each<[string, Row[], object]>([
    [
      'the date',
      RECEIPT.filter((row) => row !== '14/05/2026 12:31'),
      { ...WHOLE, store: 'Harbour Deli' },
    ],
    ['the store', RECEIPT.slice(0, -1), { ...WHOLE, date: '2026-05-14' }],
    [
      'the total, not even from the items',
      [
        'Harbour Deli',
        '14/05/2026',
        ...BOUGHT,
        ['Subtotal', '10.50'],
        'Total',
        'Harbour Deli',
      ],
      { ...NO_TOTAL, date: '2026-05-14', store: 'Harbour Deli' },
    ],
    [
      'the items',
      ['Harbour Deli', '14/05/2026', ['Total', '10.50'], 'Harbour Deli'],
      {
        ...NOTHING,
        totalMinor: 1050,
        date: '2026-05-14',
        store: 'Harbour Deli',
      },
    ],
  ])('[LEDGER-500.1] leaves out only %s', (_, rows, reading) => {
    expect(read(rows)).toEqual(reading);
  });

  test.each<[string, Row[], Row[], object]>([
    [
      "a shop's sign",
      [
        'Harbour Deli',
        'Open every day',
        '14/05/2026',
        'www.harbourdeli.example',
      ],
      [
        'Harbour Deli',
        'Open every day',
        '14/05/2026',
        'www.harbourdeli.example',
        ['Total', '10.50'],
      ],
      {
        ...NOTHING,
        totalMinor: 1050,
        date: '2026-05-14',
        store: 'Harbour Deli',
      },
    ],
    [
      'a refund',
      ['14/05/2026', ['Returned Mug', '-12.00'], ['Total', '-12.00']],
      ['14/05/2026', ['Mug', '12.00'], ['Total', '12.00']],
      {
        totalMinor: 1200,
        date: '2026-05-14',
        items: [{ name: 'Mug', amountMinor: 1200 }],
        adjustments: [],
        differenceMinor: 0,
      },
    ],
    [
      'a receipt with words it does not know',
      ['14/05/2026', ['Suppe', '6.50'], ['Brot', '4.00'], ['Summe', '10.50']],
      ['14/05/2026', ['Suppe', '6.50'], ['Brot', '4.00'], ['Total', '10.50']],
      {
        totalMinor: 1050,
        date: '2026-05-14',
        items: [
          { name: 'Suppe', amountMinor: 650 },
          { name: 'Brot', amountMinor: 400 },
        ],
        adjustments: [],
        differenceMinor: 0,
      },
    ],
  ])(
    '[LEDGER-501.1] reads nothing at all from %s',
    (_, unread, near, reading) => {
      expect(read(unread)).toEqual(NOTHING);
      expect(read(near)).toEqual(reading);
    },
  );

  test('[LEDGER-501.1] reads nothing from no page and from a page without text', () => {
    expect(readReceipt([], 'AUD')).toEqual(NOTHING);
    expect(readReceipt([[]], 'AUD')).toEqual(NOTHING);
    expect(readReceipt([[], photo(RECEIPT)], 'AUD')).toEqual(RECEIPT_READ);
  });

  test.each([
    ['EUR 10.50', 'AUD', 'EUR'],
    ['€10.50', 'AUD', 'EUR'],
    ['£10.50', 'AUD', 'GBP'],
    ['¥10.50', 'AUD', 'CNY'],
    ['AUD 10.50', 'USD', 'AUD'],
    ['US$10.50', 'AUD', 'USD'],
    ['A$10.50', 'NZD', 'AUD'],
    ['NT$10.50', 'AUD', 'TWD'],
    ['$10.50', 'EUR', 'TWD'],
    ['$10.50', 'GBP', 'USD'],
    ['$10.50', 'CNY', 'AUD'],
    ['$10.50', 'CHF', 'MXN'],
    ['10.50', 'JPY', 'AUD'],
    ['10.50', 'KWD', 'AUD'],
    ['10.50', 'XYZ', 'AUD'],
  ])(
    '[LEDGER-501.1] reads nothing from a total of %s for an expense in %s, and all of it in %s',
    (total, other, own) => {
      const rows: Row[] = ['14/05/2026', ...BOUGHT, ['Total', total]];
      expect(read(rows, other)).toEqual(NOTHING);
      expect(read(rows, own)).toEqual({ ...WHOLE, date: '2026-05-14' });
    },
  );

  test('[LEDGER-501.1] reads nothing from a total with a sign of a currency it does not know', () => {
    expect(read([...BOUGHT, ['Total', '\u20b910.50']])).toEqual(NOTHING);
    expect(read([...BOUGHT, ['Total', '$10.50']])).toEqual(WHOLE);
  });

  test("[LEDGER-501.1] reads a receipt that also prints its total in another currency by the expense's own", () => {
    expect(
      read([...BOUGHT, ['Total', 'AUD 10.50'], ['Visa', 'USD 6.80']]),
    ).toEqual(WHOLE);
  });
});

describe('amounts and rows', () => {
  test.each([
    '1234.50',
    '1,234.50',
    '1.234,50',
    '1234,50',
    '$1,234.50',
    'AUD 1,234.50',
    '1,234.50 AUD',
    '1,234.50 A',
    '1,234.50*',
    '1,234.50 &',
    '1,234.50 %',
  ])('[LEDGER-502.1] reads %s whole', (text) => {
    expect(
      read([
        ['Cabinet', text],
        ['Total', text],
      ]),
    ).toEqual({
      totalMinor: 123_450,
      items: [{ name: 'Cabinet', amountMinor: 123_450 }],
      adjustments: [],
      differenceMinor: 0,
    });
  });

  test.each<[string, Row]>([
    ['before its decimal mark', ['Candle', at(0.862, '2'), '.37']],
    ['after its decimal mark', ['Candle', at(0.873, '2.'), '37']],
  ])('[LEDGER-502.1] joins an amount cut in two %s', (_, row) => {
    expect(read([row, ['Total', '2.37']])).toEqual({
      totalMinor: 237,
      items: [{ name: 'Candle', amountMinor: 237 }],
      adjustments: [],
      differenceMinor: 0,
    });
  });

  /** Soup, a second item in one of these forms, and the total. */
  const withSecond = (second: Row) =>
    read([['Soup', '6.50'], second, ['Total', '20.73']]);
  const unreadSecond = {
    totalMinor: 2073,
    items: [soup, { name: expect.any(String) }],
    adjustments: [],
    differenceMinor: -1423,
  };

  test('[LEDGER-502.1] does not read what is left of an amount cut in two anywhere else', () => {
    expect(withSecond(['Candle', at(0.862, '1'), '4.23'])).toEqual(
      unreadSecond,
    );
    expect(withSecond(['Candle', '14.23'])).toEqual({
      ...unreadSecond,
      items: [soup, { name: 'Candle', amountMinor: 1423 }],
      differenceMinor: 0,
    });
  });

  test.each([
    '-1.00',
    '1.00-',
    '-$1.00',
    '\u22121.00',
    '1.00-A',
    '(1.00)',
    '($1.00)',
  ])('[LEDGER-502.1] reads %s as taken off', (text) => {
    expect(
      read([
        ['Soup', '6.50'],
        ['Soup Deal', text],
        ['Total', '5.50'],
      ]),
    ).toEqual({
      totalMinor: 550,
      items: [{ name: 'Soup', amountMinor: 550 }],
      adjustments: [],
      differenceMinor: 0,
    });
  });

  test.each([
    '03.5550.10',
    '1 234,50',
    '12.345',
    '12.5',
    '12',
    '1O.50',
    '12.50%',
    '12.50 kg',
    '12.31 pm',
    '10000000000.00',
  ])('[LEDGER-502.1] does not read %s as an amount', (text) => {
    expect(read([...ENDED, ['Total', text]])).toEqual(NO_TOTAL);
    expect(read([...ENDED, ['Total', '10.50']])).toEqual(WHOLE);
    expect(withSecond(['Candle', text])).toEqual(unreadSecond);
  });

  test('[LEDGER-502.1] does not read the start of a date as an amount', () => {
    expect(read([...ENDED, ['Total', '15.03.26']])).toEqual(NO_TOTAL);
    expect(read([...ENDED, ['Total', '15.03']])).toEqual({
      ...WHOLE,
      totalMinor: 1503,
      differenceMinor: -453,
    });
  });

  const THREE: Row[] = [...BOUGHT, ['Mineral Water', '3.00']];
  const THREE_READ = {
    totalMinor: 1350,
    items: [soup, bread, water],
    adjustments: [],
    differenceMinor: 0,
  };

  test.each([
    ['leans to one side', { lean: 0.06 }],
    ['leans to the other side', { lean: -0.06 }],
    ['bends its amounts down', { lean: 0, bend: 0.02 }],
    ['bends its amounts up', { lean: 0, bend: -0.02 }],
  ])(
    '[LEDGER-503.1] gives each name its own amount on a photo that %s',
    (_, shape) => {
      const rows: Row[] = [...THREE, '', ['Total', '13.50']];
      expect(readReceipt([photo(rows, shape)], 'AUD')).toEqual(THREE_READ);
    },
  );

  test.each<[string, (a: ReceiptLine, b: ReceiptLine) => number]>([
    ['from top to bottom', (a, b) => a.y - b.y],
    ['from bottom to top', (a, b) => b.y - a.y],
    ['by their texts', (a, b) => (a.text < b.text ? -1 : 1)],
  ])('[LEDGER-503.1] reads the same when the lines come %s', (_, order) => {
    const lines = photo([...THREE, ['Total', '13.50']]).sort(order);
    expect(readReceipt([lines], 'AUD')).toEqual(THREE_READ);
  });

  test.each([
    ['down', 0.02],
    ['up', -0.02],
  ])(
    '[LEDGER-503.1] leaves the name without its amount when one was not read and the amounts are bent %s',
    (_, bend) => {
      const rows: Row[] = [
        ['Soup', '6.50'],
        ['Rye Bread', ''],
        ['Mineral Water', '3.00'],
        '',
        ['Total', '13.50'],
      ];
      expect(readReceipt([photo(rows, { lean: 0, bend })], 'AUD')).toEqual({
        ...THREE_READ,
        items: [soup, { name: 'Rye Bread' }, water],
        differenceMinor: -400,
      });
    },
  );
});

describe('the total', () => {
  test.each([
    ['down', 0.02],
    ['up', -0.02],
  ])(
    '[LEDGER-503.1] never takes the cash below the total for the total when the amounts are bent %s',
    (_, bend) => {
      const paid = (total: string) =>
        readReceipt(
          [
            photo(
              [
                ...BOUGHT,
                ['Total', total],
                ['Cash', '50.00'],
                ['Change', '39.50'],
              ],
              { lean: 0, bend },
            ),
          ],
          'AUD',
        );
      expect(paid('')).toEqual(NO_TOTAL);
      expect(paid('10.50')).toEqual(WHOLE);
    },
  );

  test.each([
    'Total',
    'TOTAL:',
    '** TOTAL **',
    'Grand Total',
    'Order Total',
    'Total Due',
    'Total Amount',
    'Total to Pay',
    'Total Payable',
    'Amount Due',
    'Amount Payable',
    'BALANCE DUE',
    'To Pay',
    'Total for 2 items',
    'Total (2 items)',
    'Total incl. GST',
    'TOTAL (INC TAX)',
    'Total including VAT',
    'Total AUD',
  ])('[LEDGER-504.1] takes the amount of %s as the total', (label) => {
    expect(read([...BOUGHT, [label, '10.50']])).toEqual(WHOLE);
  });

  test.each([
    'Subtotal',
    'Sub-Total',
    'Sub Total (2 items)',
    'Total excl. GST',
    'Total before Tax',
    'Total includes GST',
    'Total GST',
    'Total Savings',
    'Total Points',
    'Total Items',
    'Total Paid',
    'Amount Tendered',
    'Change Due',
    'You Saved',
  ])('[LEDGER-504.1] does not take the amount of %s as the total', (label) => {
    const upToLabel: Row[] = [...ENDED, [label, '19.55']];
    expect(read(upToLabel)).toEqual(NO_TOTAL);
    expect(read([...upToLabel, ['Total', '10.50']])).toEqual(WHOLE);
  });

  test('[LEDGER-504.1] does not take a product with the word in its name as the total', () => {
    expect(
      read([
        ['Brightco Total', '4.00'],
        ['Total Care Mouthwash', '6.50'],
        ['Total', '10.50'],
      ]),
    ).toEqual({
      ...WHOLE,
      items: [
        { name: 'Brightco Total', amountMinor: 400 },
        { name: 'Total Care Mouthwash', amountMinor: 650 },
      ],
    });
  });

  test("[LEDGER-504.1] takes an amount from the row below only when it stands there alone, under a total's own label", () => {
    expect(read([...ENDED, 'Total', ['', '10.50']])).toEqual(WHOLE);
    expect(read([...ENDED, 'Total', ['Cash', '50.00']])).toEqual(NO_TOTAL);
    // "Total includes GST", misread.
    expect(read([...ENDED, 'Total incudes GST', ['', '19.55']])).toEqual(
      NO_TOTAL,
    );
  });

  test('[LEDGER-504.1] does not take 0.00 as the total', () => {
    expect(read([...ENDED, ['Total', '0.00']])).toEqual(NO_TOTAL);
    expect(
      read([
        ['Soup', '6.50'],
        ['Total', '10.50'],
        ['Balance Due', '0.00'],
      ]),
    ).toEqual({
      totalMinor: 1050,
      items: [soup],
      adjustments: [],
      differenceMinor: -400,
    });
  });

  const LUNCH: Row[] = [
    ['Lunch', '50.00'],
    ['Total', '50.00'],
  ];
  const lunch = { name: 'Lunch', amountMinor: 5000 };

  test.each<[string, Row[], number, { name: string; amountMinor: number }[]]>([
    [
      'a surcharge and a card payment',
      [
        ['Card Surcharge', '0.75'],
        ['EFTPOS', '50.75'],
      ],
      5075,
      [{ name: 'Card Surcharge', amountMinor: 75 }],
    ],
    [
      'a surcharge, a card payment and the slip for it',
      [
        ['Card Surcharge', '0.75'],
        ['EFTPOS', '50.75'],
        ['Purchase', '50.75'],
      ],
      5075,
      [{ name: 'Card Surcharge', amountMinor: 75 }],
    ],
    [
      'a tip and a second total',
      [
        ['Tip', '10.00'],
        ['Total', '60.00'],
      ],
      6000,
      [{ name: 'Tip', amountMinor: 1000 }],
    ],
    [
      'a service charge, a gratuity and a card payment',
      [
        ['Service Charge', '5.00'],
        ['Gratuity', '2.00'],
        ['Visa', '57.00'],
      ],
      5700,
      [
        { name: 'Service Charge', amountMinor: 500 },
        { name: 'Gratuity', amountMinor: 200 },
      ],
    ],
    [
      'rounding and a second total',
      [
        ['Rounding', '-0.02'],
        ['Total to Pay', '49.98'],
      ],
      4998,
      [{ name: 'Rounding', amountMinor: -2 }],
    ],
    [
      'a discount without a minus sign and a second total',
      [
        ['Discount', '5.00'],
        ['Amount Due', '45.00'],
      ],
      4500,
      [{ name: 'Discount', amountMinor: -500 }],
    ],
    [
      'a tax and a second total',
      [
        ['GST', '5.00'],
        ['Grand Total', '55.00'],
      ],
      5500,
      [{ name: 'GST', amountMinor: 500 }],
    ],
    [
      'a tip and a second total, and that one by a surcharge and a card payment',
      [
        ['Tip', '10.00'],
        ['Total', '60.00'],
        ['Card Surcharge', '0.60'],
        ['EFTPOS', '60.60'],
      ],
      6060,
      [
        { name: 'Tip', amountMinor: 1000 },
        { name: 'Card Surcharge', amountMinor: 60 },
      ],
    ],
    [
      'a discount and a second total, and that one by a tip and a third',
      [
        ['Discount', '5.00'],
        ['Total', '45.00'],
        ['Tip', '5.00'],
        ['Total', '50.00'],
      ],
      5000,
      [
        { name: 'Discount', amountMinor: -500 },
        { name: 'Tip', amountMinor: 500 },
      ],
    ],
    [
      'the tax it includes, a surcharge and a card payment',
      [
        ['GST included', '4.55'],
        ['Card Surcharge', '0.75'],
        ['EFTPOS', '50.75'],
      ],
      5075,
      [{ name: 'Card Surcharge', amountMinor: 75 }],
    ],
  ])(
    '[LEDGER-505.1] takes what was charged in the end when a total is followed by %s',
    (_, after, totalMinor, adjustments) => {
      const reading = {
        totalMinor,
        items: [lunch],
        adjustments,
        differenceMinor: 0,
      };
      expect(read([...LUNCH, ...after])).toEqual(reading);
      expect(
        read([LUNCH[0], ['Subtotal', '50.00'], LUNCH[1], ...after]),
      ).toEqual(reading);
    },
  );

  test('[LEDGER-505.1] stays at a total when the rows below it come to no later amount', () => {
    const reading = {
      totalMinor: 5000,
      items: [lunch],
      adjustments: [],
      differenceMinor: 0,
    };
    const tips: Row[] = [
      ['Tip 18%', '9.00'],
      ['Tip 20%', '10.00'],
    ];
    expect(read([...LUNCH, ...tips])).toEqual(reading);
    expect(read([...LUNCH, ...tips, ['EFTPOS', '50.00']])).toEqual(reading);
    // Neither 50.00 nor 65.00: they disagree (LEDGER-506.1).
    expect(read([...LUNCH, ['Tip', '10.00'], ['Total', '65.00']])).toEqual({
      items: [lunch],
      adjustments: [],
    });
  });

  test.each<[string, Row[]]>([
    [
      'the subtotal and the card payment say otherwise than a misread total',
      [
        ['Subtotal', '10.50'],
        ['Total', '18.50'],
        ['Purchase', '10.50'],
      ],
    ],
    [
      'the items and the card payment say otherwise than a misread total',
      [
        ['Total', '70.50'],
        ['EFTPOS', '10.50'],
      ],
    ],
    [
      'the items and the total say otherwise than a misread card payment',
      [
        ['Total', '10.50'],
        ['EFTPOS', '1.50'],
      ],
    ],
    [
      'the items and the total say otherwise than a misread subtotal',
      [
        ['Subtotal', '70.50'],
        ['Total', '10.50'],
      ],
    ],
    [
      'a gift card paid a part',
      [
        ['Total', '10.50'],
        ['Gift Card', '4.00'],
        ['EFTPOS', '6.50'],
      ],
    ],
    [
      'a gift card that is printed as taken off paid a part',
      [
        ['Total', '10.50'],
        ['Gift Card', '-4.00'],
        ['Amount Due', '6.50'],
        ['EFTPOS', '6.50'],
      ],
    ],
    [
      'two cards paid half each',
      [
        ['Total', '10.50'],
        ['Visa', '5.25'],
        ['Visa', '5.25'],
      ],
    ],
    [
      'two cards paid different parts',
      [
        ['Total', '10.50'],
        ['Visa', '4.00'],
        ['EFTPOS', '6.50'],
      ],
    ],
    [
      'two amounts are on its row and the items come to one of them',
      [['Total', at(0.7, '10.50'), '18.50']],
    ],
  ])('[LEDGER-506.1] returns 10.50 when %s', (_, figures) => {
    expect(read([...BOUGHT, ...figures])).toEqual(WHOLE);
  });

  test('[LEDGER-506.1] counts the subtotal with the tax below it as one that gives the total', () => {
    expect(
      read([
        ['Soup', '6.50'],
        ['Subtotal', '10.50'],
        ['Sales Tax', '0.84'],
        ['Total', '11.34'],
        ['EFTPOS', '1.34'],
      ]),
    ).toEqual({
      totalMinor: 1134,
      items: [soup],
      adjustments: [{ name: 'Sales Tax', amountMinor: 84 }],
      differenceMinor: -400,
    });
  });

  test.each<[string, Row[]]>([
    [
      'a larger total is printed below the others',
      [
        ['Total', '10.50'],
        ['EFTPOS', '10.50'],
        ['Total', '70.50'],
      ],
    ],
    [
      'the card was charged more than the total, and nothing says why',
      [
        ['Total', '10.50'],
        ['EFTPOS', '11.25'],
      ],
    ],
    [
      'the card was charged for cash too',
      [
        ['Total', '10.50'],
        ['Cash Out', '20.00'],
        ['EFTPOS', '30.50'],
      ],
    ],
    [
      'two figures say one amount and two another',
      [
        ['Subtotal', '10.50'],
        ['Total', '10.50'],
        ['Amount Due', '9.50'],
        ['EFTPOS', '9.50'],
      ],
    ],
    [
      'only the subtotal and the items say otherwise than the one total',
      [
        ['Subtotal', '10.50'],
        ['Total', '18.50'],
      ],
    ],
  ])('[LEDGER-506.1] returns no total when %s', (_, figures) => {
    expect(read([...BOUGHT, ...figures])).toEqual(NO_TOTAL);
    const agreeing = figures
      .filter(([label]) => label !== 'Cash Out')
      .map(([label]): Row => [label, '10.50']);
    expect(read([...BOUGHT, ...agreeing])).toEqual(WHOLE);
  });

  test('[LEDGER-506.1] returns no total when one total and one card payment differ and the items come to neither', () => {
    const items = [{ name: 'Soup', amountMinor: 900 }];
    const rows = (total: string): Row[] => [
      ['Soup', '9.00'],
      ['Total', total],
      ['EFTPOS', '15.40'],
    ];
    expect(read(rows('75.40'))).toEqual({ items, adjustments: [] });
    expect(read(rows('15.40'))).toEqual({
      totalMinor: 1540,
      items,
      adjustments: [],
      differenceMinor: -640,
    });
  });

  test('[LEDGER-506.1] counts two equal card payments once against a total', () => {
    const paid = (each: string): Row[] => [
      ['Soup', '6.50'],
      ['Total', '10.50'],
      ['Visa', each],
      ['Visa', each],
    ];
    expect(read(paid('5.25'))).toEqual({ items: [soup], adjustments: [] });
    expect(read(paid('10.50'))).toEqual({
      totalMinor: 1050,
      items: [soup],
      adjustments: [],
      differenceMinor: -400,
    });
  });

  test.each(['Cash', 'EFTPOS'])(
    '[LEDGER-506.1] keeps the printed total when a voucher paid a part and the items read come to the rest, paid by %s',
    (rest) => {
      expect(
        read([
          ['Soup', '20.00'],
          ['Total', '25.00'],
          ['Voucher', '5.00'],
          [rest, '20.00'],
        ]),
      ).toEqual({
        totalMinor: 2500,
        items: [{ name: 'Soup', amountMinor: 2000 }],
        adjustments: [],
        differenceMinor: -500,
      });
    },
  );

  // The total's own amount was not read.
  const UNREAD_TOTAL: Row[] = [...BOUGHT, ['Subtotal', '10.50'], 'Total'];

  test.each([
    'EFTPOS',
    'EFT',
    'Visa Debit',
    'Mastercard',
    'AMEX',
    'Card',
    'Credit Card',
    'Debit Card',
    'Card Payment',
    'Purchase',
    MASKED_CARD,
    '0000 0000 0000 0000',
  ])(
    '[LEDGER-507.1] takes the amount of %s when the total was not read',
    (label) => {
      expect(read([...UNREAD_TOTAL, [label, '10.50']])).toEqual(WHOLE);
    },
  );

  test('[LEDGER-507.1] takes the amount of a card payment with the tax that leads to it', () => {
    expect(
      read([
        ...BOUGHT,
        ['Subtotal', '10.50'],
        ['Sales Tax', '0.84'],
        'Total',
        ['EFTPOS', '11.34'],
      ]),
    ).toEqual({
      ...WHOLE,
      totalMinor: 1134,
      adjustments: [{ name: 'Sales Tax', amountMinor: 84 }],
    });
  });

  test.each<[string, Row[]]>([
    [
      'cash and change',
      [
        ['Cash', '50.00'],
        ['Change', '39.50'],
      ],
    ],
    ['a card surcharge', [['Visa Surcharge', '0.75']]],
    ['a card fee', [['EFTPOS Fee', '0.75']]],
    ['the balance of a card', [['Visa Balance', '30.00']]],
    ['a gift card', [['Visa Gift Card', '10.50']]],
    ["a card's points", [['Amex Points', '120.00']]],
    ['savings', [['You Saved', '3.00']]],
    [
      'two cards that each paid a part',
      [
        ['Visa', '4.00'],
        ['EFTPOS', '6.50'],
      ],
    ],
    [
      'a card and a gift card',
      [
        ['Gift Card', '4.00'],
        ['EFTPOS', '6.50'],
      ],
    ],
    [
      'a card and a voucher',
      [
        ['Voucher', '4.00'],
        ['EFTPOS', '6.50'],
      ],
    ],
    [
      'a card and cash',
      [
        ['Cash', '4.00'],
        ['EFTPOS', '6.50'],
      ],
    ],
    [
      'a card slip whose tip is still to be written in',
      [['Purchase', '10.50'], 'Tip'],
    ],
  ])('[LEDGER-507.1] takes no total from %s', (_, paid) => {
    // Only one cheap item was read, so nothing else shows that an amount is not the total.
    const unread: Row[] = [['Mint', '0.50'], 'Total'];
    const items = [{ name: 'Mint', amountMinor: 50 }];
    expect(read([...unread, ...paid])).toEqual({ items, adjustments: [] });
    expect(read([...unread, ['EFTPOS', '10.50']])).toEqual({
      totalMinor: 1050,
      items,
      adjustments: [],
      differenceMinor: -1000,
    });
  });

  test('[LEDGER-507.1] takes no total from the rest of a payment when no item was read', () => {
    const unread: Row[] = ['14/05/2026', 'Total'];
    expect(
      read([...unread, ['Gift Card', '4.00'], ['EFTPOS', '6.50']]),
    ).toEqual(NOTHING);
    expect(read([...unread, ['EFTPOS', '10.50']])).toEqual({
      ...NOTHING,
      totalMinor: 1050,
      date: '2026-05-14',
    });
  });

  test('[LEDGER-507.1] takes no total from card payments that the items come to more than', () => {
    const paid = (each: string): Row[] => [
      ...BOUGHT,
      'Total',
      ['Visa', each],
      ['Visa', each],
    ];
    expect(read(paid('5.25'))).toEqual(NO_TOTAL);
    expect(read(paid('13.50'))).toEqual({
      ...WHOLE,
      totalMinor: 1350,
      differenceMinor: -300,
    });
  });

  test('[LEDGER-507.1] takes no total from a card that was bought', () => {
    const items = [soup, { name: 'Birthday Card', amountMinor: 400 }];
    const rows: Row[] = [['Soup', '6.50'], ['Birthday Card', '4.00'], 'Total'];
    expect(read(rows)).toEqual({ items, adjustments: [] });
    expect(read([...rows, ['Card', '10.50']])).toEqual({ ...WHOLE, items });
  });
});

describe('the date', () => {
  const dated = (text: string, ...others: Row[]): Row[] => [
    text,
    ...others,
    ...BOUGHT,
    ['Total', '10.50'],
  ];

  test.each([
    '2026-05-14',
    '2026/5/14',
    '14 May 2026',
    '14-MAY-2026',
    '14 May 26',
    'May 14, 2026',
    '14/05/2026',
    '14.5.2026',
    '14-05-2026',
    'Date: 14/05/2026 12:31',
  ])('[LEDGER-508.1] reads %s', (text) => {
    expect(read(dated(text))).toEqual({ ...WHOLE, date: '2026-05-14' });
  });

  test.each([
    ['31/02/2026', '28/02/2026', '2026-02-28'],
    ['31 June 2026', '30 June 2026', '2026-06-30'],
    ['2026-02-30', '2026-02-20', '2026-02-20'],
    ['14 May 12:31', '14 May 2026 12:31', '2026-05-14'],
    ['14/05 12:31', '14/05/2026 12:31', '2026-05-14'],
  ])(
    '[LEDGER-508.1] does not read %s, which is no whole date or no day that exists, and reads %s',
    (missing, real, date) => {
      expect(read(dated(missing))).toEqual(WHOLE);
      expect(read(dated(real))).toEqual({ ...WHOLE, date });
    },
  );

  test.each([
    ['January', '2026-01-14'],
    ['February', '2026-02-14'],
    ['March', '2026-03-14'],
    ['April', '2026-04-14'],
    ['May', '2026-05-14'],
    ['June', '2026-06-14'],
    ['July', '2026-07-14'],
    ['August', '2026-08-14'],
    ['September', '2026-09-14'],
    ['October', '2026-10-14'],
    ['November', '2026-11-14'],
    ['December', '2026-12-14'],
  ])(
    '[LEDGER-508.1] knows %s, whole and by its first three letters',
    (month, date) => {
      const reading = { ...WHOLE, date };
      expect(read(dated(`14 ${month} 2026`))).toEqual(reading);
      expect(read(dated(`14 ${month.slice(0, 3)} 2026`))).toEqual(reading);
    },
  );

  test.each(['31/12/2099', '31 Dec 99'])(
    '[LEDGER-508.1] returns a date to come, %s, as it is printed',
    (text) => {
      expect(read(dated(text))).toEqual({ ...WHOLE, date: '2099-12-31' });
    },
  );

  test.each([
    ['03/04/2026', ABN, '2026-04-03'],
    ['03/04/2026', 'Prices include GST', '2026-04-03'],
    ['03/04/26', ABN, '2026-04-03'],
    ['14/05/26', ABN, '2026-05-14'],
  ])(
    '[LEDGER-509.1] reads %s with the day first beside "%s", and not without it',
    (text, evidence, date) => {
      expect(read(dated(text, evidence))).toEqual({ ...WHOLE, date });
      expect(read(dated(text))).toEqual(WHOLE);
    },
  );

  test.each([
    ['beside HST', ['Prices include GST', 'HST 000000000'], 'USD'],
    ['beside PST', ['Prices include GST', 'PST 000000000'], 'USD'],
    ['beside QST', ['Prices include GST', 'QST 000000000'], 'USD'],
    ['for an expense in CAD', ['Prices include GST'], 'CAD'],
  ])(
    '[LEDGER-509.1] does not take GST as a sign of the day first %s',
    (_, rows, currency) => {
      expect(read(dated('03/04/2026', ...rows), currency)).toEqual(WHOLE);
      expect(read(dated('03/04/2026', rows[0]), 'AUD')).toEqual({
        ...WHOLE,
        date: '2026-04-03',
      });
    },
  );

  test.each([
    ['05/14/2026', '2026-05-14'],
    ['05/14/26', '2026-05-14'],
    ['03/03/2026', '2026-03-03'],
  ])(
    '[LEDGER-509.1] reads %s, which only one day fits, with or without a sign of the order',
    (text, date) => {
      expect(read(dated(text))).toEqual({ ...WHOLE, date });
      expect(read(dated(text, ABN))).toEqual({ ...WHOLE, date });
    },
  );

  test.each([
    'Return by 14/06/2026',
    'Refunds to 14/06/2026',
    'Exchanges to 14/06/2026',
    'Exp 14/06/2026',
    'Points expiry 14/06/2026',
    'Expires 14/06/2026',
    'Valid to 14/06/2026',
    'Prices until 14/06/2026',
    'Best before 14/06/2026',
    'Sale ends 14/06/2026',
    'Offer 14/06/2026',
    'Due 14/06/2026',
  ])('[LEDGER-510.1] does not take the date of "%s"', (text) => {
    expect(read(dated('14/05/2026', text))).toEqual({
      ...WHOLE,
      date: '2026-05-14',
    });
    expect(read(dated(text))).toEqual(WHOLE);
  });

  test('[LEDGER-510.1] reads no date when two different ones could be it, and one that is printed twice', () => {
    expect(read([...dated('14/05/2026'), '15/05/2026'])).toEqual(WHOLE);
    expect(read([...dated('14/05/2026'), '14 May 2026'])).toEqual({
      ...WHOLE,
      date: '2026-05-14',
    });
  });
});

describe('the store', () => {
  const headed = (above: Row[], below: Row[]): Row[] => [
    ...above,
    ...BOUGHT,
    ['Total', '10.50'],
    ...below,
  ];
  const AT_HARBOUR = { ...WHOLE, store: 'Harbour Deli' };

  test.each<[string, Row[], Row[]]>([
    ['on a line of its own', ['Harbour Deli'], ['HARBOUR DELI']],
    [
      'at the start of another line',
      ['Harbour Deli', 'Harbour Deli Pty Ltd'],
      [],
    ],
    ['in a web address', ['Harbour Deli'], ['www.harbourdeli.example']],
    ['in an email address', ['Harbour Deli', 'hello@harbourdeli.example'], []],
    [
      'below other lines',
      ['Tax Invoice', 'Fresh every day', 'Harbour Deli'],
      ['Tax Invoice', 'Harbour Deli'],
    ],
  ])(
    '[LEDGER-511.1] returns the name that is printed again %s, as its first line prints it',
    (_, above, below) => {
      expect(read(headed(above, below))).toEqual(AT_HARBOUR);
    },
  );

  test.each<[string, Row[], Row[]]>([
    ['a first line that is printed only once', ['Fresh Every Day'], []],
    ['a web address alone', ['www.harbourdeli.example'], []],
    ['the start of a longer word', ['Quay'], ['Quayside Centre, open late']],
    ['the last word of another line', ['Deli'], ['Harbour Deli']],
    [
      'a line that is printed twice below the items',
      [],
      ['Come back soon', 'Come back soon'],
    ],
    ['a suburb', ['Northcote', '12 Quay St, Northcote VIC 3070'], []],
    [
      'a suburb at the start of the address',
      ['Northcote', 'Northcote VIC 3070'],
      [],
    ],
    [
      'a suburb that is printed again',
      ['Northcote', '12 Quay St, Northcote VIC 3070'],
      ['Northcote'],
    ],
    ['an address', ['12 Quay St'], ['12 Quay St']],
    ['a phone number', ['Ph 03 0000 0000'], ['Ph 03 0000 0000']],
    ['an ABN', [ABN], [ABN]],
    ['Tax Invoice', ['Tax Invoice'], ['Tax Invoice']],
    ['Receipt', ['Receipt'], ['Receipt']],
    ['Welcome', ['Welcome'], ['Welcome']],
    ['Thank You', ['Thank You'], ['Thank You']],
    ['Customer Copy', ['Customer Copy'], ['Customer Copy']],
    ['Order', ['Order 12'], ['Order 12']],
    ['Table', ['Table 5'], ['Table 5']],
    ['Served by', ['Served by Ana'], ['Served by Ana']],
    ['a kind of card', ['Visa Debit'], ['Visa Debit']],
    ['a time', ['12:31 pm'], ['12:31 pm']],
    ['an amount', ['AUD 10.50'], ['AUD 10.50']],
    [
      'a web address that is printed twice',
      ['harbourdeli.example'],
      ['harbourdeli.example'],
    ],
    [
      'an email address that is printed twice',
      ['hello@harbourdeli.example'],
      ['hello@harbourdeli.example'],
    ],
    [
      'the headings of its columns',
      [['Item', at(0.6, 'GST'), 'Total']],
      ['GST included', 'Total items 2'],
    ],
  ])('[LEDGER-511.1] does not return %s', (_, above, below) => {
    expect(read(headed(above, below))).toEqual(WHOLE);
    expect(
      read(headed([...above, 'Harbour Deli'], [...below, 'Harbour Deli'])),
    ).toEqual(AT_HARBOUR);
  });

  test.each(['14/05/2026', '14 May 2026', 'Thu 14 May 2026 12:31'])(
    '[LEDGER-511.1] does not return the date when it is printed twice, as %s',
    (text) => {
      const date = '2026-05-14';
      expect(read(headed([text], [text]))).toEqual({ ...WHOLE, date });
      expect(
        read(headed([text, 'Harbour Deli'], [text, 'Harbour Deli'])),
      ).toEqual({ ...AT_HARBOUR, date });
    },
  );

  test("[LEDGER-511.1] does not count an item's name as the second time", () => {
    const rows: Row[] = [
      'Harbour Deli',
      ['Harbour Deli Tote Bag', '10.50'],
      ['Total', '10.50'],
    ];
    const reading = {
      ...WHOLE,
      items: [{ name: 'Harbour Deli Tote Bag', amountMinor: 1050 }],
    };
    expect(read(rows)).toEqual(reading);
    expect(read([...rows, 'Harbour Deli'])).toEqual({
      ...reading,
      store: 'Harbour Deli',
    });
  });
});

describe('the items', () => {
  test.each<[string, Row[]]>([
    [
      'the subtotal',
      [
        ['Subtotal', '10.50'],
        ['Total', '10.50'],
      ],
    ],
    [
      'the count of items',
      ['2 Items', ['Loyalty Bonus', '3.00'], ['Total', '10.50']],
    ],
    [
      'the total number of items',
      [
        'Total number of items sold 2',
        ['Loyalty Bonus', '3.00'],
        ['Total', '10.50'],
      ],
    ],
    [
      'a card payment printed before the total',
      [
        'EFTPOS',
        ['Harbour Terminal', '10.50'],
        ['Purchase', '10.50'],
        ['Total', '10.50'],
      ],
    ],
  ])('[LEDGER-512.1] ends the items at %s', (_, end) => {
    expect(read([...BOUGHT, ...end])).toEqual(WHOLE);
  });

  test.each<[string, Row]>([
    ['a card', 'Visa and Mastercard accepted'],
    ['a card payment', ['Purchase', '10.50']],
    ['the count of items', '2 Items'],
    ['the total', ['Total', '10.50']],
  ])(
    '[LEDGER-512.1] neither ends the items at %s above them nor returns it',
    (_, row) => {
      expect(read([row, ...BOUGHT, ['Total', '10.50']])).toEqual(WHOLE);
    },
  );

  test('[LEDGER-512.1] returns no items when nothing says where they end', () => {
    expect(read(BOUGHT)).toEqual(NOTHING);
    expect(read([...BOUGHT, '2 Items'])).toEqual(NO_TOTAL);
  });

  test.each<[string, Row]>([
    ['a barcode', ['9300000000017 Soup', '6.50']],
    ['an item number', ['12345 Soup', '6.50']],
    ['a mark before it', ['*Soup', '6.50']],
    ['marks around it', ['# Soup ^', '6.50']],
    ['a count', ['2 x Soup', '6.50']],
  ])('[LEDGER-512.1] leaves %s out of the name', (_, row) => {
    expect(read([row, ['Rye Bread', '4.00'], ['Total', '10.50']])).toEqual(
      WHOLE,
    );
  });

  test.each([
    'SOUP No 5 400g',
    '3 Bean Salad',
    '1000 Island Dressing',
    'Juice 100% 2L',
    'Cola 1.25L',
    'Crème Brûlée',
    '滷肉飯',
    'Birthday Card',
    'Tip Truck',
    'Table Salt',
    'Phone Charger',
    'Date Slice',
    'Cash Box',
  ])('[LEDGER-512.1] returns an item named %s', (name) => {
    expect(
      read([
        ['Soup', '6.50'],
        [name, '4.00'],
        ['Total', '10.50'],
      ]),
    ).toEqual({ ...WHOLE, items: [soup, { name, amountMinor: 400 }] });
  });

  test('[LEDGER-512.1] takes the name from the row above when the row with the amount prints none', () => {
    expect(
      read([
        'Soup',
        ['9300000000017', '6.50'],
        'Rye Bread',
        ['123456', '4.00'],
        ['Total', '10.50'],
      ]),
    ).toEqual(WHOLE);
  });

  test.each<[string, Row, object]>([
    ['costs nothing', ['Extra Toast', '0.00'], {}],
    ['says what was saved', ['You Saved', '1.20'], {}],
    ['says what a price was reduced by', ['Price reduced by', '1.00'], {}],
    ['tells the time', ['Time', '12.31'], {}],
    ['prints a time alone', '12:31 pm', {}],
    [
      'prints a date and a time',
      ['14/05/2026', '12.31'],
      { date: '2026-05-14' },
    ],
    [
      'prints a date with the name of its month, and a time',
      ['14 May 2026', '12.31'],
      { date: '2026-05-14' },
    ],
    ['prints a date alone', '14 May 2026', { date: '2026-05-14' }],
    ['prints the headings of the columns', ['Item', 'Price'], {}],
  ])('[LEDGER-512.1] returns no item for a row that %s', (_, row, date) => {
    const rows = (total: string): Row[] => [
      ['Soup', '6.50'],
      row,
      ['Rye Bread', '4.00'],
      ['Total', total],
    ];
    expect(read(rows('10.50'))).toEqual({ ...WHOLE, ...date });
    // Here an item without its amount would come back (LEDGER-516.1).
    expect(read(rows('13.50'))).toEqual({
      ...WHOLE,
      ...date,
      totalMinor: 1350,
      differenceMinor: -300,
    });
  });

  test.each<[string, Row]>([
    ['both pages', ['Item', 'Price']],
    ['only the second page', ''],
  ])(
    '[LEDGER-512.1] returns the items of every page when %s print the headings of the columns',
    (_, first) => {
      const pages: Row[][] = [
        [first, ...BOUGHT],
        [
          ['Item', 'Price'],
          ['Mineral Water', '3.00'],
          ['Total', '13.50'],
        ],
      ];
      expect(
        readReceipt(
          pages.map((rows) => photo(rows)),
          'AUD',
        ),
      ).toEqual({
        ...WHOLE,
        totalMinor: 1350,
        items: [soup, bread, water],
      });
    },
  );

  test.each(['Amount', 'Sale'])(
    "[LEDGER-512.1] returns no item from a card's slip with a tip, which starts from %s",
    (label) => {
      expect(
        read([
          [label, '11.34'],
          ['Tip', '2.00'],
          ['Total', '13.34'],
        ]),
      ).toEqual({
        totalMinor: 1334,
        items: [],
        adjustments: [{ name: 'Tip', amountMinor: 200 }],
      });
    },
  );

  test('[LEDGER-512.1] returns every item in order, however many there are', () => {
    const names = Array.from({ length: 120 }, (_, index) => `Bead ${index}`);
    const rows = names.map((name): Row => [name, '0.10']);
    expect(
      readReceipt(
        [
          photo(rows.slice(0, 40)),
          photo(rows.slice(40, 80)),
          photo([...rows.slice(80), ['Total', '12.00']]),
        ],
        'AUD',
      ),
    ).toEqual({
      totalMinor: 1200,
      items: names.map((name) => ({ name, amountMinor: 10 })),
      adjustments: [],
      differenceMinor: 0,
    });
  });

  test.each<[string, Row[]]>([
    ['on the row below', [['Honey', '2.70'], '2 @ $1.35 EACH']],
    ['on the row with the amount', ['Honey', ['Qty 2 @ $1.35 each', '2.70']]],
    ['in columns', [['Honey', at(0.6, '2'), at(0.75, '1.35'), '2.70']]],
    [
      'on a second line, after the item number',
      ['Honey', ['1234567', at(0.45, '2x'), at(0.65, '1.35'), '2.70']],
    ],
    [
      'as a weight on the row below',
      [['Honey', '2.70'], '0.500 kg @ $5.40/kg'],
    ],
    [
      'as a weight on the row with the amount',
      ['Honey', ['0.500 kg NET @ $5.40/kg', '2.70']],
    ],
    [
      'as a measure beside the name',
      [['Honey', at(0.72, '0.500 L @ $5.40/L'), '2.70']],
    ],
  ])(
    '[LEDGER-513.1] returns what the row charged when the count and the price of one are printed %s',
    (_, honey) => {
      expect(
        read([
          ['Soup', '6.50'],
          ...honey,
          ['Rye Bread', '4.00'],
          ['Total', '13.20'],
        ]),
      ).toEqual({
        totalMinor: 1320,
        items: [soup, { name: 'Honey', amountMinor: 270 }, bread],
        adjustments: [],
        differenceMinor: 0,
      });
    },
  );

  test.each<[string, Row[]]>([
    ['in columns', [['Honey', at(0.6, '2'), at(0.75, '1.35'), '']]],
    ['on a row of their own', ['Honey', '2 @ $1.35 EACH']],
  ])(
    '[LEDGER-513.1] does not return the price of one, printed %s, for an amount that was not read',
    (_, honey) => {
      expect(
        read([
          ['Soup', '6.50'],
          ...honey,
          ['Rye Bread', '4.00'],
          ['Total', '13.20'],
        ]),
      ).toEqual({
        totalMinor: 1320,
        items: [soup, { name: 'Honey' }, bread],
        adjustments: [],
        differenceMinor: -270,
      });
    },
  );

  const bought = (name: string, amountMinor: number) => ({ name, amountMinor });

  test.each<[string, Row[], number, ReturnType<typeof bought>[]]>([
    [
      'the item right above it',
      [...BOUGHT, ['Bakery Deal', '-1.00'], ['Total', '9.50']],
      950,
      [soup, bought('Rye Bread', 300)],
    ],
    [
      'the item it names, and leaves out one with nothing left',
      [...BOUGHT, 'Cancelled', ['Soup', '-6.50'], ['Total', '4.00']],
      400,
      [bread],
    ],
    [
      'the item whose name it prints among other words',
      [...BOUGHT, ['Promo Soup', '-1.00'], ['Total', '9.50']],
      950,
      [bought('Soup', 550), bread],
    ],
    [
      'the item it names, one pack of two',
      [
        ['Eggs', '2.70'],
        '2 @ $1.35 EACH',
        ['Soup', '6.50'],
        ['Eggs', '-1.35'],
        ['Total', '7.85'],
      ],
      785,
      [bought('Eggs', 135), soup],
    ],
    [
      'the two items above it that it was given for, the odd cent off the first',
      [
        ['Soup', '6.50'],
        ['Juice', '4.00'],
        ['Tea', '5.00'],
        ['Buy 2 for $7.01', '-1.99'],
        ['Total', '13.51'],
      ],
      1351,
      [soup, bought('Juice', 300), bought('Tea', 401)],
    ],
    [
      'the three packs above it that it was given for, each pack counting once',
      [
        ['Eggs', '2.70'],
        '2 @ $1.35 EACH',
        ['Tea', '5.00'],
        ['Buy 3 and save', '-0.91'],
        ['Total', '6.79'],
      ],
      679,
      [bought('Eggs', 209), bought('Tea', 470)],
    ],
    [
      'all the items above it with the same name when it is as much as one of them',
      [
        ['Soup', '6.50'],
        ['Bagels', '6.00'],
        ['Bagels', '6.00'],
        ['Pick and Mix', '-6.00'],
        ['Total', '12.50'],
      ],
      1250,
      [soup, bought('Bagels', 300), bought('Bagels', 300)],
    ],
    [
      'the item right above it when it says Discount without a minus sign',
      [...BOUGHT, ['Discount', '1.00'], ['Total', '9.50']],
      950,
      [soup, bought('Rye Bread', 300)],
    ],
  ])('[LEDGER-514.1] takes money off %s', (_, rows, totalMinor, items) => {
    expect(read(rows)).toEqual({
      totalMinor,
      items,
      adjustments: [],
      differenceMinor: 0,
    });
  });

  test.each<[string, Row[], number, ReturnType<typeof bought>[]]>([
    [
      'sales tax between the subtotal and the total',
      [
        ['Subtotal', '10.50'],
        ['Sales Tax', '0.84'],
        ['Total', '11.34'],
      ],
      1134,
      [bought('Sales Tax', 84)],
    ],
    [
      'a surcharge between the subtotal and the total',
      [
        ['Subtotal', '10.50'],
        ['Card Surcharge', '0.16'],
        ['Total', '10.66'],
      ],
      1066,
      [bought('Card Surcharge', 16)],
    ],
    [
      'every row between the subtotal and the total, in order',
      [
        ['Subtotal', '10.50'],
        ['Delivery', '5.00'],
        ['Voucher', '-2.00'],
        ['Sales Tax', '1.08'],
        ['Tip', '2.00'],
        ['Total', '16.58'],
      ],
      1658,
      [
        bought('Delivery', 500),
        bought('Voucher', -200),
        bought('Sales Tax', 108),
        bought('Tip', 200),
      ],
    ],
    [
      'all but the tax between the subtotal and the total when they include it',
      [
        ['Subtotal', '10.50'],
        ['Voucher', '-2.00'],
        ['GST included', '0.77'],
        ['Total', '8.50'],
      ],
      850,
      [bought('Voucher', -200)],
    ],
    [
      'sales tax above a total without a subtotal',
      [
        ['Sales Tax', '0.84'],
        ['Total', '11.34'],
      ],
      1134,
      [bought('Sales Tax', 84)],
    ],
    [
      'a surcharge between the count of items and the total',
      ['2 Items', ['Weekend Surcharge', '1.05'], ['Total', '11.55']],
      1155,
      [bought('Weekend Surcharge', 105)],
    ],
    [
      'a voucher between the count of items and the total',
      ['2 Items', ['Voucher', '-2.00'], ['Total', '8.50']],
      850,
      [bought('Voucher', -200)],
    ],
    [
      'money off everything whose name is on the row above',
      ['Voucher', ['1234567', '-2.00'], ['Total', '8.50']],
      850,
      [bought('Voucher', -200)],
    ],
    [
      'more than the item right above it cost',
      [
        ['Kettle', '-5.00'],
        ['Total', '5.50'],
      ],
      550,
      [bought('Kettle', -500)],
    ],
  ])(
    '[LEDGER-515.1] returns as adjustments %s',
    (_, rows, total, adjustments) => {
      expect(read([...BOUGHT, ...rows])).toEqual({
        totalMinor: total,
        items: [soup, bread],
        adjustments,
        differenceMinor: 0,
      });
    },
  );

  test.each<[string, string, number]>([
    ['Tip', '1.00', 100],
    ['Tip 10%', '1.00', 100],
    ['Gratuity', '1.00', 100],
    ['Weekend Surcharge', '1.00', 100],
    ['Service Charge', '1.00', 100],
    ['Rounding', '-0.01', -1],
    ['Members 10% off', '-1.00', -100],
    ['Voucher', '-1.00', -100],
    ['Coupon', '-1.00', -100],
    ['Staff Discount', '-1.00', -100],
    ['Gift Card', '-1.00', -100],
    ['Returned Mug', '-1.00', -100],
    ['Mug Refund', '-1.00', -100],
  ])(
    '[LEDGER-515.1] returns %s, printed above the subtotal, as an adjustment and leaves the items',
    (name, text, amountMinor) => {
      expect(read([...BOUGHT, [name, text], ['Subtotal', '10.50']])).toEqual({
        items: [soup, bread],
        adjustments: [bought(name, amountMinor)],
      });
    },
  );

  test('[LEDGER-515.1] returns an amount taken off above every item as an adjustment', () => {
    expect(read([['Bonus', '-2.00'], ...BOUGHT, ['Total', '8.50']])).toEqual({
      totalMinor: 850,
      items: [soup, bread],
      adjustments: [bought('Bonus', -200)],
      differenceMinor: 0,
    });
  });

  test.each<[string, Row[]]>([
    [
      'between the subtotal and the total',
      [
        ['Subtotal', '10.50'],
        ['GST', '0.95'],
      ],
    ],
    ['above a total without a subtotal', [['GST included', '0.95']]],
  ])(
    '[LEDGER-515.1] returns no adjustment for the tax the amounts include, printed %s',
    (_, rows) => {
      expect(read([...BOUGHT, ...rows, ['Total', '10.50']])).toEqual(WHOLE);
    },
  );

  test.each(['Tax', 'GST', 'VAT', 'HST', 'PST', 'QST'])(
    '[LEDGER-515.1] returns %s above a total only when the items come to it with the tax',
    (tax) => {
      const rows = (total: string): Row[] => [
        ...BOUGHT,
        [tax, '0.84'],
        ['Total', total],
      ];
      expect(read(rows('11.34'))).toEqual({
        ...WHOLE,
        totalMinor: 1134,
        adjustments: [bought(tax, 84)],
      });
      expect(read(rows('10.50'))).toEqual(WHOLE);
    },
  );

  test('[LEDGER-516.1] returns a name without its amount, unless the items come to the total without it', () => {
    const rows: Row[] = [
      ['Soup', '6.50'],
      'Mineral Water',
      ['Rye Bread', '4.00'],
    ];
    expect(read([...rows, ['Total', '13.50']])).toEqual({
      totalMinor: 1350,
      items: [soup, { name: 'Mineral Water' }, bread],
      adjustments: [],
      differenceMinor: -300,
    });
    expect(read([...rows, ['Total', '10.50']])).toEqual(WHOLE);
  });

  test('[LEDGER-516.1] returns an amount without its name', () => {
    expect(
      read([
        ['Soup', '6.50'],
        ['', '3.00'],
        ['Rye Bread', '4.00'],
        ['Total', '13.50'],
      ]),
    ).toEqual({
      totalMinor: 1350,
      items: [soup, { amountMinor: 300 }, bread],
      adjustments: [],
      differenceMinor: 0,
    });
  });

  test('[LEDGER-516.1] does not return a line above the first item', () => {
    expect(read(['Dine In', ['Soup', '6.50'], ['Total', '10.50']])).toEqual({
      totalMinor: 1050,
      items: [soup],
      adjustments: [],
      differenceMinor: -400,
    });
  });

  test.each([
    ['0 when they come to the total', '10.50', 1050, 0],
    ['below 0 when they come to less', '13.50', 1350, -300],
    ['above 0 when they come to more', '6.50', 650, 400],
  ])(
    '[LEDGER-517.1] returns a difference that is %s',
    (_, total, totalMinor, differenceMinor) => {
      expect(read([...BOUGHT, ['Total', total]])).toEqual({
        ...WHOLE,
        totalMinor,
        differenceMinor,
      });
    },
  );

  test('[LEDGER-517.1] returns no difference without the amount of an item, and none without a total', () => {
    expect(read([['Total', '10.50']])).toEqual({
      ...NOTHING,
      totalMinor: 1050,
    });
    expect(read(ENDED)).toEqual(NO_TOTAL);
  });

  test('[LEDGER-517.1] counts the adjustments in the difference', () => {
    expect(
      read([
        ['Soup', '6.50'],
        ['Weekend Surcharge', '1.00'],
        ['Total', '11.50'],
      ]),
    ).toEqual({
      totalMinor: 1150,
      items: [soup],
      adjustments: [bought('Weekend Surcharge', 100)],
      differenceMinor: -400,
    });
  });
});

describe('names', () => {
  // Compared as JSON text: a failure message may hold none of these characters.
  test('[LEDGER-518.1] returns names without control characters, half surrogate pairs or spaces around them', () => {
    const reading = read([
      ' Harbour\tDeli\u0007',
      ['Soup\u0000of the\u0085Day ', '6.50'],
      ['Rye Bread \ud83c', '4.00'],
      ['Subtotal', '10.50'],
      ['\udf5eDelivery\u007f', '5.00'],
      ['Total', '15.50'],
      'Harbour Deli',
    ]);
    expect(JSON.stringify(reading.store)).toBe('"Harbour Deli"');
    expect(JSON.stringify(reading.items)).toBe(
      '[{"name":"Soup of the Day","amountMinor":650},{"name":"Rye Bread","amountMinor":400}]',
    );
    expect(JSON.stringify(reading.adjustments)).toBe(
      '[{"name":"Delivery","amountMinor":500}]',
    );
  });

  test.each([MASKED_CARD, '**** **** **** 0000', '0000 0000 0000 0000 CR'])(
    '[LEDGER-518.1] returns no name from the row of a card, %s',
    (card) => {
      expect(
        read([card, ...BOUGHT, [card, '10.50'], ['Total', '10.50'], card]),
      ).toEqual(WHOLE);
    },
  );

  test.each([
    ['T0TAL', 'a digit in a label'],
    ['BAIANCE DUE', 'a capital I in a label'],
    ['Tota1', 'a 1 in a label'],
    ['\u0422\u041e\u0422\u0410L', 'Cyrillic letters in a label'],
  ])('[LEDGER-519.1] knows the label %s in spite of %s', (label) => {
    expect(read([...BOUGHT, [label, '10.50']])).toEqual(WHOLE);
  });

  test('[LEDGER-519.1] knows a subtotal in spite of them, with the count of items before it', () => {
    expect(
      read([...BOUGHT, ['2 SUBT0TAI', '10.50'], ['Total', '10.50']]),
    ).toEqual(WHOLE);
  });

  test.each([
    ['one or two of its letters', 'S\u043eu\u0440 10', 'Soup 10'],
    [
      'all of its capitals',
      '\u0422\u041e\u041c\u0410\u0422\u041e \u041d\u0410\u041c \u0412\u0410\u0420 \u0421\u041d\u0415\u0425 \u0421\u041e\u041a\u0415',
      'TOMATO HAM BAP CHEX COKE',
    ],
    [
      'all of its small letters',
      '\u0440\u0435\u0430\u0441\u0435 \u043e\u0445\u0443',
      'peace oxy',
    ],
  ])(
    '[LEDGER-519.1] returns a name with Latin letters, and its digits as read, when %s are Cyrillic',
    (_, text, name) => {
      expect(
        read([
          [text, '6.50'],
          ['Rye Bread', '4.00'],
          ['Total', '10.50'],
        ]),
      ).toEqual({ ...WHOLE, items: [{ name, amountMinor: 650 }, bread] });
    },
  );
});
