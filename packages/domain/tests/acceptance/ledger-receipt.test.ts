import { readReceipt, type ReceiptLine } from '../../src';

// Reading a receipt's text (LEDGER-500.1 to LEDGER-519.1 and LEDGER-540.1, issue 489). Every
// receipt here is made up. A text that is not read stands beside one that is, in the same test: a
// reader that reads nothing passes neither.

type Cell = string | { text: string; right: number };
type Row = string | readonly Cell[];

/** A cell whose right edge is at `right`, for what stands between the first and the last. */
const at = (right: number, text: string) => ({ text, right });

/**
 * A photo of a receipt as text recognition returns it. Each cell is a line of its own: a row's
 * first at the left, its last against the right edge; an empty one was not read. A line falls
 * by `lean` over the page's width and the right-hand lines stand `bend` below their rows, both
 * by the row's place in the list when the paper does not curl or bend evenly. The lines do not
 * come in the order printed: the right-hand ones first, then the others upwards.
 */
function photo(
  rows: readonly Row[],
  {
    lean = 0.01,
    bend = 0,
  }: {
    lean?: number | ((index: number) => number);
    bend?: number | ((index: number) => number);
  } = {},
): ReceiptLine[] {
  const pitch = Math.min(0.03, 0.9 / rows.length);
  const right: ReceiptLine[] = [];
  const others: ReceiptLine[] = [];
  rows.forEach((row, index) => {
    const cells = typeof row === 'string' ? [row] : row;
    const slope = typeof lean === 'number' ? lean : lean(index);
    const off = typeof bend === 'number' ? bend : bend(index);
    cells.forEach((cell, place) => {
      const { text, right: edge } =
        typeof cell === 'string' ? { text: cell, right: undefined } : cell;
      if (!text) return;
      const last = place > 0 && place === cells.length - 1;
      const width = Math.min(0.5, text.length * 0.011);
      const x = edge === undefined ? (last ? 0.9 - width : 0.1) : edge - width;
      const middle =
        0.05 + index * pitch + slope * (x + width / 2 - 0.5) + (last ? off : 0);
      const height = pitch * 0.66 + Math.abs(slope) * width;
      (last ? right : others).push({
        text,
        x,
        y: middle - height / 2,
        width,
        height,
        slope,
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

const MUG_READ = {
  totalMinor: 1200,
  date: '2026-05-14',
  items: [{ name: 'Mug', amountMinor: 1200 }],
  adjustments: [],
  differenceMinor: 0,
};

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
    const reading = {
      totalMinor: 1350,
      date: '2026-05-14',
      store: 'Harbour Deli',
      items: [soup, bread, water],
      adjustments: [],
      differenceMinor: 0,
    };
    expect(readReceipt([first, second], 'AUD')).toEqual(reading);
    expect(readReceipt([first, [], second], 'AUD')).toEqual(reading);
  });

  test('[LEDGER-500.1] reads a page on which one row is a single line and another is two', () => {
    const level = { lean: 0 };
    const rows: Row[] = ['', ['Rye Bread', '4.00'], ['Total', '10.50']];
    expect(
      readReceipt([[...photo(rows, level), ...pdf([['Soup', '6.50']])]], 'AUD'),
    ).toEqual(WHOLE);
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
      'the total, not even from the subtotal and the tax',
      [...BOUGHT, ['Subtotal', '10.50'], ['Sales Tax', '0.84'], 'Total'],
      NO_TOTAL,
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
    // Strictly: what was not read is missing, not `undefined`.
    expect(read(rows)).toStrictEqual(reading);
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
      'a receipt that is all taken off',
      [
        '14/05/2026',
        ['Returned Mug', '-12.00'],
        ['Total', '-12.00'],
        ['Visa', '12.00'],
      ],
      ['14/05/2026', ['Mug', '12.00'], ['Total', '12.00'], ['Visa', '12.00']],
      MUG_READ,
    ],
    [
      'one that is all taken off, with a total that was not read',
      ['14/05/2026', ['Mug', '-12.00'], 'Total', ['Visa', '12.00']],
      ['14/05/2026', ['Mug', '12.00'], 'Total', ['Visa', '12.00']],
      MUG_READ,
    ],
    [
      'one that takes back more than it sells',
      [
        '14/05/2026',
        ['Mug', '12.00'],
        ['Returned Kettle', '-30.00'],
        ['Total', '-18.00'],
      ],
      ['14/05/2026', ['Mug', '12.00'], ['Total', '12.00']],
      MUG_READ,
    ],
    [
      'one that says Refund, without a minus sign',
      ['14/05/2026', 'REFUND', ['Mug', '12.00'], ['Total', '12.00']],
      [
        '14/05/2026',
        'Refunds in 30 days',
        ['Mug', '12.00'],
        ['Total', '12.00'],
      ],
      MUG_READ,
    ],
    [
      'a total of a refund',
      [
        '14/05/2026',
        ['Mug', '12.00'],
        ['Total Refund', '12.00'],
        ['Visa', '12.00'],
      ],
      [
        '14/05/2026',
        ['Mug', '12.00'],
        ['Total Due', '12.00'],
        ['Visa', '12.00'],
      ],
      MUG_READ,
    ],
    [
      'a refund total',
      [
        '14/05/2026',
        ['Mug', '12.00'],
        ['Refund Total', '12.00'],
        ['Visa', '12.00'],
      ],
      [
        '14/05/2026',
        ['Mug', '12.00'],
        ['Order Total', '12.00'],
        ['Visa', '12.00'],
      ],
      MUG_READ,
    ],
    [
      'a refund total whose amount was not read',
      ['14/05/2026', ['Mug', '12.00'], 'Refund Total', ['Visa', '12.00']],
      ['14/05/2026', ['Mug', '12.00'], 'Order Total', ['Visa', '12.00']],
      MUG_READ,
    ],
    [
      'a total of a refund whose amount was not read',
      ['14/05/2026', ['Mug', '12.00'], 'Total Refund', ['Visa', '12.00']],
      ['14/05/2026', ['Mug', '12.00'], 'Total Due', ['Visa', '12.00']],
      MUG_READ,
    ],
    [
      'one that says how much was paid back',
      [
        '14/05/2026',
        ['Mug', '12.00'],
        ['Total', '12.00'],
        ['Refund to Visa', '12.00'],
      ],
      [
        '14/05/2026',
        ['Mug', '12.00'],
        ['Total', '12.00'],
        'Refund to Visa only',
      ],
      MUG_READ,
    ],
    [
      'money off, though a subtotal and a total are printed, when no item was read',
      [
        '14/05/2026',
        ['Subtotal', '12.50'],
        ['Discount', '-2.00'],
        ['Total', '10.50'],
      ],
      [
        '14/05/2026',
        ['Subtotal', '10.50'],
        ['Delivery', '0.00'],
        ['Total', '10.50'],
      ],
      { totalMinor: 1050, date: '2026-05-14', items: [], adjustments: [] },
    ],
    [
      'money given back, marked CR',
      [
        '14/05/2026',
        ['Returned Mug', '12.00 CR'],
        ['Total', '12.00 CR'],
        ['Visa', '12.00 CR'],
      ],
      ['14/05/2026', ['Mug', '12.00'], ['Total', '12.00'], ['Visa', '12.00']],
      MUG_READ,
    ],
    [
      'a surcharge alone',
      ['14/05/2026', ['Weekend Surcharge', '1.00'], '2 Items'],
      ['14/05/2026', ['Weekend Surcharge', '1.00'], ['Total', '1.00']],
      {
        totalMinor: 100,
        date: '2026-05-14',
        items: [],
        adjustments: [{ name: 'Weekend Surcharge', amountMinor: 100 }],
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

  test.each([
    ['1200', 'JPY', '1200.00'],
    ['1.234', 'KWD', '1.23'],
  ])(
    "[LEDGER-501.1] reads nothing from %s for an expense in %s, though that is how the currency's amounts are printed",
    (text, currency, near) => {
      const rows = (amount: string): Row[] => [
        '14/05/2026',
        ['Tea', amount],
        ['Total', amount],
      ];
      expect(read(rows(text), currency)).toEqual(NOTHING);
      expect(read(rows(near))).toMatchObject({
        totalMinor: Number(near) * 100,
        date: '2026-05-14',
      });
    },
  );

  const MUG: Row[] = [
    ['Mug', '12.00'],
    ['Total', '12.00'],
  ];

  test.each([
    'Refund Receipt',
    'EFTPOS REFUND',
    'Transaction Type: Refund',
    'Credit Card Refund',
    'Tax Invoice - Refund',
    'Refund Slip',
    'Cash Refund',
    'Refund No. 1042',
    'Refund Receipt No. 1042',
    'Refund Transaction ID: 88',
    'Return / Refund',
    'Order Refund',
    'Refund Processed',
  ])('[LEDGER-501.1] reads nothing from a receipt headed %s', (heading) => {
    const rows = (first: string): Row[] => [
      first,
      '14/05/2026',
      ...MUG,
      ['Visa', '12.00'],
    ];
    expect(read(rows(heading))).toEqual(NOTHING);
    expect(read(rows('Tax Invoice'))).toEqual(MUG_READ);
  });

  test.each([
    'Refund Policy',
    'No refund on sale items',
    'Refunds within 30 days',
    'No cash refund',
    'No return / refund',
    'Receipt required for refund',
  ])('[LEDGER-501.1] reads a receipt that prints "%s"', (words) => {
    expect(read(['14/05/2026', words, ...MUG])).toEqual(MUG_READ);
    expect(read(['14/05/2026', ...MUG, words])).toEqual(MUG_READ);
  });

  test.each(['Visa Refund', 'Refunded to card'])(
    '[LEDGER-501.1] reads nothing when the amount of the total is printed beside %s',
    (label) => {
      expect(read(['14/05/2026', ...MUG, [label, '12.00']])).toEqual(NOTHING);
      expect(read(['14/05/2026', ...MUG, [label, '5.00']])).toEqual(MUG_READ);
    },
  );

  test('[LEDGER-501.1] reads nothing when a later total is below 0, unless something was paid above it', () => {
    const tea: Row[] = [
      ['Tea', '4.00'],
      ['Total', '4.00'],
      ['Returned Mug', '-8.00'],
    ];
    expect(read([...tea, ['Grand Total', '-4.00']])).toEqual(NOTHING);
    // What is left after cash was given is the change.
    for (const cash of [['Cash', '20.00'], 'Cash'] as Row[])
      expect(
        read([...BOUGHT, ['Total', '10.50'], cash, ['Balance Due', '-9.50']]),
      ).toEqual(WHOLE);
  });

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

  test.each(['\u20b9', '\u20a9'])(
    '[LEDGER-501.1] reads nothing from a total with a sign, %s, of a currency it does not know',
    (sign) => {
      expect(read([...BOUGHT, ['Total', `${sign}10.50`]])).toEqual(NOTHING);
      expect(read([...BOUGHT, ['Total', '$10.50']])).toEqual(WHOLE);
    },
  );

  // The total says no currency, or says it beside its label: the rest of the receipt tells.
  test.each<[string, string, Row[], Row[]]>([
    [
      'items with the sign of the euro',
      'AUD',
      [
        ['Soup', '€6.50'],
        ['Rye Bread', '€4.00'],
        ['Total', '10.50'],
      ],
      [
        ['Soup', '$6.50'],
        ['Rye Bread', '$4.00'],
        ['Total', '10.50'],
      ],
    ],
    [
      'items with the sign of a dollar',
      'EUR',
      [
        ['Soup', '$6.50'],
        ['Rye Bread', '$4.00'],
        ['Total', '10.50'],
      ],
      [
        ['Soup', '€6.50'],
        ['Rye Bread', '€4.00'],
        ['Total', '10.50'],
      ],
    ],
    [
      'items with the code of the euro',
      'AUD',
      [
        ['Soup', 'EUR 6.50'],
        ['Rye Bread', 'EUR 4.00'],
        ['Total', '10.50'],
      ],
      [
        ['Soup', 'AUD 6.50'],
        ['Rye Bread', 'AUD 4.00'],
        ['Total', '10.50'],
      ],
    ],
    [
      'a card charged in US dollars',
      'AUD',
      [...BOUGHT, ['Total', '10.50'], ['Visa', 'USD 6.80']],
      [...BOUGHT, ['Total', '10.50'], ['Visa', 'AUD 10.50']],
    ],
    [
      'a total whose label says the euro',
      'AUD',
      [...BOUGHT, ['Total EUR', '10.50']],
      [...BOUGHT, ['Total AUD', '10.50']],
    ],
  ])(
    '[LEDGER-501.1] reads nothing from a receipt whose only currency is that of %s for an expense in %s',
    (_, currency, other, own) => {
      expect(read(other, currency)).toEqual(NOTHING);
      expect(read(own, currency)).toEqual(WHOLE);
    },
  );

  test.each<[string, Row]>([
    ['beside the amount', ['Visa', 'USD 6.80']],
    ['behind the label', ['Visa USD', '6.80']],
    ['in one line with both', 'EFTPOS USD 6.80'],
  ])(
    "[LEDGER-501.1] reads a receipt with a card payment in another currency, whose code is %s, only when it also prints the expense's own",
    (_, other) => {
      for (const own of [
        ['Total', 'AUD 10.50'],
        ['Total AUD', '10.50'],
      ]) {
        expect(read([...BOUGHT, own, other])).toEqual(WHOLE);
        expect(read([...BOUGHT, other, own])).toEqual(WHOLE);
      }
      expect(read([...BOUGHT, ['Total', '10.50'], other])).toEqual(NOTHING);
    },
  );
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

  test.each(['€4.00', 'EUR 4.00', 'US$4.00', 'NT$4.00', '£4.00', '¥4.00'])(
    '[LEDGER-502.1] reads no amount for an item that costs %s when the expense is in AUD',
    (amount) => {
      const rows = (second: string): Row[] => [
        ['Soup', '$6.50'],
        ['Rye Bread', second],
        ['Total', '$10.50'],
      ];
      expect(read(rows(amount))).toEqual({
        ...WHOLE,
        items: [soup, { name: 'Rye Bread' }],
        differenceMinor: -400,
      });
      expect(read(rows('$4.00'))).toEqual(WHOLE);
      expect(read(rows('AUD 4.00'))).toEqual(WHOLE);
    },
  );

  test.each([
    ['9,999,999,999.99', 999_999_999_999],
    ['9.999.999.999,99', 999_999_999_999],
    ['0,29', 29],
  ])(
    '[LEDGER-502.1] reads %s, up to the largest amount and with any cents',
    (text, amountMinor) => {
      expect(
        read([
          ['Cabinet', text],
          ['Total', text],
        ]),
      ).toEqual({
        totalMinor: amountMinor,
        items: [{ name: 'Cabinet', amountMinor }],
        adjustments: [],
        differenceMinor: 0,
      });
    },
  );

  test("[LEDGER-502.1] reads a number and a space before an amount as an item's count, and before a total as a part of it", () => {
    expect(
      read([
        ['Candle', '1 0.50'],
        ['Total', '0.50'],
      ]),
    ).toEqual({
      totalMinor: 50,
      items: [{ name: 'Candle', amountMinor: 50 }],
      adjustments: [],
      differenceMinor: 0,
    });
    expect(read([...ENDED, ['Total', '1 0.50']])).toEqual(NO_TOTAL);
  });

  test.each<[string, Row]>([
    ['before its decimal point', ['Candle', at(0.862, '2'), '.37']],
    ['after its decimal point', ['Candle', at(0.873, '2.'), '37']],
    ['before its decimal comma', ['Candle', at(0.862, '2'), ',37']],
    ['after its decimal comma', ['Candle', at(0.873, '2,'), '37']],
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
    items: [soup, { name: expect.stringMatching(/^Candle/) }],
    adjustments: [],
    differenceMinor: -1423,
  };

  test('[LEDGER-502.1] does not read what is left of an amount cut in two anywhere else', () => {
    // The two boxes overlap a little, and only touch.
    for (const right of [0.862, 0.855])
      expect(withSecond(['Candle', at(right, '1'), '4.23'])).toEqual(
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
    '- 1.00',
    '1.00-',
    '-$1.00',
    '\u22121.00',
    '1.00-A',
    '(1.00)',
    '($1.00)',
    '1.00 -',
    '-$ 1.00',
    '$- 1.00',
    '-AUD 1.00',
    '( 1.00 )',
    '\u2014 1.00',
    '\u20141.00',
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
    expect(
      read([
        ['Soup', '6.50'],
        ['Soup Deal', '1.00'],
        ['Total', '7.50'],
      ]),
    ).toEqual({
      totalMinor: 750,
      items: [soup, { name: 'Soup Deal', amountMinor: 100 }],
      adjustments: [],
      differenceMinor: 0,
    });
  });

  test.each(['-$ 12.00', '( 12.00 )'])(
    '[LEDGER-502.1] reads nothing from a receipt whose every amount is taken off as %s',
    (text) => {
      const rows = (amount: string): Row[] => [
        '14/05/2026',
        ['Mug', amount],
        ['Total', amount],
      ];
      expect(read(rows(text))).toEqual(NOTHING);
      expect(read(rows('$ 12.00'))).toEqual(MUG_READ);
    },
  );

  test('[LEDGER-502.1] reads a minus sign in a column of its own as the amount taken off', () => {
    const rows = (sign: string): Row[] => [
      '14/05/2026',
      ['Mug', at(0.75, sign), '12.00'],
      ['Total', at(0.75, sign), '12.00'],
    ];
    expect(read(rows('-'))).toEqual(NOTHING);
    expect(read(rows('$'))).toEqual(MUG_READ);
  });

  test.each([
    ['EUR', NOTHING],
    ['CR', NOTHING],
    ['L', NOTHING],
    ['AUD', WHOLE],
    ['A', WHOLE],
    ['%', WHOLE],
  ])(
    '[LEDGER-502.1] reads %s in a column behind the amount of the total as it does right beside it',
    (sign, reading) => {
      const total: Row = ['Total', at(0.75, '10.50'), sign];
      expect(read([...BOUGHT, total])).toEqual(reading);
      expect(read([...BOUGHT, ['Total', at(0.75, '10.50')]])).toEqual(WHOLE);
    },
  );

  test('[LEDGER-502.1] reads no payment from an amount with CR in a column of its own', () => {
    const paid = (sign: string) =>
      read([...BOUGHT, 'Total', ['Visa', at(0.75, '10.50'), sign]]);
    expect(paid('CR')).toEqual(NO_TOTAL);
    expect(paid('A')).toEqual(WHOLE);
  });

  test('[LEDGER-502.1] takes the currency behind a label for that of an amount with a $', () => {
    const total: Row = ['Total', '10.50'];
    expect(read([...BOUGHT, ['Total USD', '$10.50']])).toEqual(NOTHING);
    expect(read([...BOUGHT, ['Total AUD', '$10.50']])).toEqual(WHOLE);
    expect(read([...BOUGHT, total, ['Visa USD', '$10.50']])).toEqual(NOTHING);
    expect(read([...BOUGHT, total, ['Visa AUD', '$10.50']])).toEqual(WHOLE);
  });

  test.each([
    '03.5550.10',
    '1 234,50',
    '12.345',
    '12.5',
    '12',
    "1'234.50",
    '1O.50',
    'l0.50',
    'I0.50',
    '$l0.50',
    'B10.50',
    '12.50%',
    '12.50 kg',
    '12.50 L',
    '10.50a',
    '10.50 CR',
    '10000000000.00',
  ])('[LEDGER-502.1] does not read %s as an amount', (text) => {
    expect(read([...ENDED, ['Total', text]])).toEqual(NO_TOTAL);
    expect(read([...ENDED, ['Total', '10.50']])).toEqual(WHOLE);
    expect(read([...ENDED, 'Total', ['EFTPOS', text]])).toEqual(NO_TOTAL);
    expect(withSecond(['Candle', text])).toEqual(unreadSecond);
  });

  test.each(['4.99ea', '2.50each', '3.00x2', '12.00CR', '12.00 CR'])(
    '[LEDGER-502.1] does not read %s as an amount, wherever it stands, and reads the amounts beside it',
    (text) => {
      const rows = (candle: string): Row[] => [
        'Harbour Deli',
        text,
        ['Soup', '6.50'],
        ['Candle', candle],
        ['Total', '10.50'],
        text,
        ['EFTPOS', text],
        ['EFTPOS', '10.50'],
        text,
      ];
      expect(read(rows(text))).toEqual({
        ...WHOLE,
        items: [soup, { name: expect.stringMatching(/^Candle/) }],
        differenceMinor: -400,
      });
      expect(read(rows('4.00'))).toEqual({
        ...WHOLE,
        items: [soup, { name: 'Candle', amountMinor: 400 }],
      });
    },
  );

  test.each(['15.03.26', '2026.05.14', '12.31 pm'])(
    '[LEDGER-502.1] does not read a part of a date or a time, %s, as an amount',
    (text) => {
      // It may still be the receipt's date.
      for (const rows of [[['Total', text]], ['Total', ['EFTPOS', text]]]) {
        const { totalMinor, items } = read([...ENDED, ...rows]);
        expect({ totalMinor, items }).toEqual({ items: [soup, bread] });
      }
      expect(read([...ENDED, 'Total', ['EFTPOS', '15.03']])).toEqual({
        ...WHOLE,
        totalMinor: 1503,
        differenceMinor: -453,
      });
    },
  );

  const THREE: Row[] = [...BOUGHT, ['Mineral Water', '3.00']];
  const THREE_READ = {
    totalMinor: 1350,
    items: [soup, bread, water],
    adjustments: [],
    differenceMinor: 0,
  };
  /** Lines above and below: an amount that is a row off stands beside one of them. */
  const among = (...rows: Row[]): Row[] => [
    'Harbour Deli',
    ...rows,
    'Thank You',
  ];

  test.each([
    ['one side', 0.06],
    ['the other side', -0.06],
  ])(
    '[LEDGER-503.1] gives each name its own amount on a photo that leans to %s, though they do not add up',
    (_, lean) => {
      const rows = among(...THREE, ['Total', '14.50']);
      expect(readReceipt([photo(rows, { lean })], 'AUD')).toEqual({
        ...THREE_READ,
        totalMinor: 1450,
        differenceMinor: -100,
      });
    },
  );

  test.each([
    ['down', 0.02],
    ['up', -0.02],
  ])(
    '[LEDGER-503.1] gives each name its own amount on paper that bends its amounts %s',
    (_, bend) => {
      const shape = { lean: 0, bend };
      const total: Row = ['Total', '13.50'];
      for (const rows of [
        [...THREE, total],
        [...THREE, '', total],
        among(...THREE, total),
        among(...THREE, total, ['EFTPOS', '13.50']),
      ])
        expect(readReceipt([photo(rows, shape)], 'AUD')).toEqual(THREE_READ);
    },
  );

  test.each([
    ['down', 0.02],
    ['up', -0.02],
  ])(
    '[LEDGER-503.1] gives the date at the right its own words on paper that bends it %s',
    (_, bend) => {
      const rows = (words: string) =>
        among(
          '14/05/2026',
          ...THREE,
          ['Total', '13.50'],
          [words, '14/06/2026'],
        );
      const bent = (words: string) =>
        readReceipt([photo(rows(words), { lean: 0, bend })], 'AUD');
      expect(bent('Return by')).toEqual({ ...THREE_READ, date: '2026-05-14' });
      // Two dates that could both be the receipt's.
      expect(bent('Printed')).toEqual(THREE_READ);
    },
  );

  const SIX: [string, number][] = [
    ['Soup', 650],
    ['Rye Bread', 400],
    ['Mineral Water', 300],
    ['Candle', 200],
    ['Olive Oil', 800],
    ['Tea Towel', 500],
  ];
  const SIX_ROWS: Row[] = [
    ...SIX.map(([name, minor]): Row => [name, (minor / 100).toFixed(2)]),
    ['Total', '28.50'],
  ];
  const SIX_READ = {
    totalMinor: 2850,
    items: SIX.map(([name, amountMinor]) => ({ name, amountMinor })),
    adjustments: [],
    differenceMinor: 0,
  };

  test.each([
    ['down at the top and up at the bottom', 0.02],
    ['up at the top and down at the bottom', -0.02],
  ])(
    '[LEDGER-503.1] gives each name its own amount on paper that bends them %s',
    (_, most) => {
      const bend = (index: number) => most - (most * index) / 3;
      const lines = photo(SIX_ROWS, { lean: 0, bend });
      expect(readReceipt([lines], 'AUD')).toEqual(SIX_READ);
    },
  );

  test.each([
    ['one side at the top and the other at the bottom', -0.05],
    ['the other side at the top and this one at the bottom', 0.05],
  ])(
    '[LEDGER-503.1] gives each name its own amount on paper that curls, whose rows lean to %s',
    (_, first) => {
      const rows: Row[] = ['Harbour Deli', ...SIX_ROWS, ['EFTPOS', '28.50']];
      const lean = (index: number) => first - (first * index) / 4;
      const curled = (unread?: string) =>
        readReceipt(
          [
            photo(
              rows.map((row) => (row[0] === unread ? [unread, ''] : row)),
              { lean },
            ),
          ],
          'AUD',
        );
      expect(curled()).toEqual(SIX_READ);
      // An amount that was not read is missing beside its own name, and moves no other.
      for (const [unread, amountMinor] of SIX.slice(1))
        expect(curled(unread)).toEqual({
          ...SIX_READ,
          items: SIX_READ.items.map((item) =>
            item.name === unread ? { name: unread } : item,
          ),
          differenceMinor: -amountMinor,
        });
      expect(curled('Total')).toEqual(SIX_READ);
      // The slope of one line may be misread: those of the lines around it count.
      const lines = photo(rows, { lean }).map((line) =>
        line.text === '6.50' ? { ...line, slope: 0 } : line,
      );
      expect(readReceipt([lines], 'AUD')).toEqual(SIX_READ);
    },
  );

  test('[LEDGER-503.1] takes the nearest of the ways that add up when every amount stands between two rows', () => {
    const rows: Row[] = [
      'Harbour Deli',
      ...BOUGHT,
      'Total',
      ['EFTPOS', '10.50'],
      'Thank You',
    ];
    for (const bend of [0.012, -0.012])
      expect(readReceipt([photo(rows, { lean: 0, bend })], 'AUD')).toEqual(
        WHOLE,
      );
  });

  test('[LEDGER-503.1] moves no amount that stands on its row to make the items add up, though others stand between two', () => {
    const rows: Row[] = [
      'Harbour Deli',
      ['Soup', '6.50'],
      ['Rye Bread', '4.00'],
      ['Mineral Water', '2.00'],
      ['Candle', '6.50'],
      ['Subtotal', '12.50'],
      ['Total', '12.50'],
      'Thank You',
    ];
    const bend = (index: number) => (index < 3 ? 0.006 : 0.01);
    expect(readReceipt([photo(rows, { lean: 0, bend })], 'AUD')).toEqual({
      totalMinor: 1250,
      items: [
        soup,
        bread,
        { name: 'Mineral Water', amountMinor: 200 },
        { name: 'Candle', amountMinor: 650 },
      ],
      adjustments: [],
      differenceMinor: 650,
    });
  });

  test('[LEDGER-503.1] leaves out an amount that stands between two rows, and keeps the total that stands on its own', () => {
    const rows: Row[] = [
      ['Soup', '6.50'],
      ['Rye Bread', '4.00'],
      ['Mineral Water', '3.00'],
      ['Total', '15.00'],
    ];
    const reading = (off: number) =>
      readReceipt(
        [photo(rows, { lean: 0, bend: (index) => (index === 1 ? off : 0) })],
        'AUD',
      );
    const water = { name: 'Mineral Water', amountMinor: 300 };
    expect(reading(0.013)).toEqual({
      totalMinor: 1500,
      items: [soup, { name: 'Rye Bread' }, water],
      adjustments: [],
      differenceMinor: -550,
    });
    expect(reading(0.006)).toEqual({
      totalMinor: 1500,
      items: [soup, bread, water],
      adjustments: [],
      differenceMinor: -150,
    });
  });

  test('[LEDGER-503.1] puts a word that reaches into two rows on the one it stands nearer to', () => {
    const line = (
      y: number,
      height: number,
      x: number,
      right: number,
      text: string,
    ) => ({
      text,
      x,
      y: y - height / 2,
      width: right - x,
      height,
      slope: 0,
    });
    const lines = [
      line(0.1, 0.01, 0.1, 0.2, 'Soup'),
      line(0.1, 0.01, 0.8, 0.9, '6.50'),
      line(0.12, 0.01, 0.1, 0.3, 'Rye Bread'),
      line(0.12, 0.01, 0.8, 0.9, '4.00'),
      line(0.14, 0.01, 0.1, 0.3, 'Total number of'),
      line(0.1325, 0.028, 0.32, 0.4, 'items'),
      line(0.14, 0.01, 0.42, 0.44, '2'),
    ];
    expect(readReceipt([lines], 'AUD')).toEqual(NO_TOTAL);
  });

  test('[LEDGER-503.1] leaves the amounts that stand on their rows where they are when the totals further down stand between two', () => {
    // Middle, left and right edge, text. The totals' amounts stand a third of a row too low.
    const line = (y: number, x: number, right: number, text: string) => {
      const height = 0.018;
      const width = right - x;
      return { text, x, y: y - height / 2, width, height, slope: 0.022 };
    };
    const copies = [
      0.24, 0.255, 0.275, 0.29, 0.32, 0.335, 0.345, 0.36, 0.37, 0.395, 0.405,
      0.43, 0.455, 0.465,
    ];
    const lines = [
      line(0.086, 0.1, 0.2, 'Soup'),
      line(0.1, 0.8, 0.88, '6.50'),
      line(0.102, 0.1, 0.33, 'Rye Bread'),
      line(0.116, 0.8, 0.88, '4.00'),
      line(0.136, 0.1, 0.43, 'Mineral Water'),
      line(0.15, 0.8, 0.88, '3.00'),
      line(0.152, 0.1, 0.25, 'Candle'),
      line(0.166, 0.8, 0.88, '2.00'),
      ...copies.map((y) => line(y, 0.35, 0.65, 'Customer Copy')),
      line(0.495, 0.3, 0.4, 'Total'),
      line(0.505, 0.6, 0.8, '15.50'),
      line(0.59, 0.4, 0.7, 'Grand Total'),
      line(0.6, 0.8, 0.9, '15.50'),
      line(0.605, 0.6, 0.7, 'EFTPOS'),
      line(0.615, 0.8, 0.9, '15.50'),
      line(0.62, 0.6, 0.7, 'Change'),
      line(0.63, 0.8, 0.9, '0.00'),
    ];
    expect(readReceipt([lines], 'AUD')).toEqual({
      totalMinor: 1550,
      items: SIX_READ.items.slice(0, 4),
      adjustments: [],
      differenceMinor: 0,
    });
  });

  test.each([
    ['down', 0.02],
    ['up', -0.02],
  ])(
    '[LEDGER-503.1] leaves no total and no payment without its amount for a way that adds up on paper bent %s',
    (_, bend) => {
      const rows: Row[] = [
        'Harbour Deli',
        '14/05/2026',
        ['Soup', '8.05'],
        ['Oat Biscuits', '12.60'],
        ['Blue Mug', '6.10'],
        ['Void', '-6.10'],
        '2 Items',
        ['Grand Total', '20.65'],
        ['EFTPOS', '20.65'],
        'Harbour Deli',
      ];
      expect(readReceipt([photo(rows, { lean: 0, bend })], 'AUD')).toEqual({
        totalMinor: 2065,
        date: '2026-05-14',
        store: 'Harbour Deli',
        items: [
          { name: 'Soup', amountMinor: 805 },
          { name: 'Oat Biscuits', amountMinor: 1260 },
        ],
        adjustments: [],
        differenceMinor: 0,
      });
    },
  );

  test.each([
    ['down at its top and up at its bottom', 0.02],
    ['up at its top and down at its bottom', -0.02],
  ])(
    '[LEDGER-503.1] returns no total when an amount beside the label of a total on paper bent %s may be another one',
    (_, most) => {
      const bend = (index: number) => most - (most * index) / 4.5;
      const bent = (last: string) =>
        readReceipt(
          [
            photo(
              [
                'Harbour Deli',
                ABN,
                ...BOUGHT,
                ['Subtotal', '10.50'],
                ['Total', '10.50'],
                'Member price',
                ['Grand Total', last],
                ['Amex', last],
              ],
              { lean: 0, bend },
            ),
          ],
          'AUD',
        ).totalMinor;
      expect(bent('9.45')).toBeUndefined();
      expect(bent('10.50')).toBe(1050);
    },
  );

  /** Level paper whose right-hand lines stand so many rows below their own. */
  const shifted = (off: number | ((index: number) => number), rows: Row[]) =>
    readReceipt(
      [
        photo(rows, {
          lean: 0,
          bend: (index) => 0.03 * (typeof off === 'number' ? off : off(index)),
        }),
      ],
      'AUD',
    );

  test.each([0.2, -0.2])(
    '[LEDGER-503.1] keeps an amount on its row when it stands %s of a row from it, though nothing adds up',
    (off) => {
      const rows = among(...THREE, ['Total', '14.50']);
      expect(shifted(off, rows)).toEqual({
        ...THREE_READ,
        totalMinor: 1450,
        differenceMinor: -100,
      });
      // A little further, and it stands between two rows.
      expect(shifted(off * 1.5, rows)).toEqual(NOTHING);
    },
  );

  test.each([0.05, -0.05])(
    '[LEDGER-503.1] gives each name its own amount on a short receipt that leans from %s to the other side',
    (most) => {
      const curled = (total: string) => {
        const rows: Row[] = [...THREE, ['Total', total], ['EFTPOS', total]];
        const lean = (index: number) => most - (most * index) / 2;
        return readReceipt([photo(rows, { lean })], 'AUD');
      };
      expect(curled('13.50')).toEqual(THREE_READ);
      expect(curled('14.50')).toEqual({
        ...THREE_READ,
        totalMinor: 1450,
        differenceMinor: -100,
      });
    },
  );

  test.each([0.5, -0.5])(
    '[LEDGER-503.1] takes the cash less the change for a second figure of the total on paper bent by %s of a row',
    (off) => {
      const rows = (change: string): Row[] => [
        ['Soup', ''],
        ['Rye Bread', '4.00'],
        ['Total', '10.50'],
        ['Cash', '20.00'],
        ['Change', change],
      ];
      expect(shifted(off, rows('9.50'))).toMatchObject({ totalMinor: 1050 });
      expect(shifted(off, rows('9.00'))).toEqual(NOTHING);
    },
  );

  test("[LEDGER-503.1] returns no total when another row's amount stands beside its label", () => {
    const rows: Row[] = [...THREE, ['Total', '13.50'], 'Thank You'];
    expect(shifted(0.66, rows)).toMatchObject({ totalMinor: 1350 });
    expect(shifted((index) => (index === 2 ? 0.8 : 0.66), rows)).toEqual(
      NOTHING,
    );
  });

  test('[LEDGER-503.1] returns no total when two ways to set the amounts of bent paper come to different ones', () => {
    // Set beside the row below, which is nearer, they add up too: to 17.80.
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
    expect(shifted(0, rows)).toMatchObject({ totalMinor: 3560 });
    expect(shifted(0.6, rows)).toEqual(NOTHING);
  });

  test("[LEDGER-503.1] returns no date when only one of two ways to set the amounts of bent paper makes it the receipt's", () => {
    // Set beside the row above, which is nearer, everything adds up too, and the date stands
    // beside the card.
    const dateOf = (label: string) =>
      shifted(-0.6, [
        'Harbour Deli',
        ...ENDED,
        ['Total', '10.50'],
        ['Master Card', '10.50'],
        [label, '28/12/2026'],
        'Come back soon',
      ]).date;
    expect(dateOf('Served')).toBe('2026-12-28');
    expect(dateOf('Return by')).toBeUndefined();
  });

  test.each<[string, (a: ReceiptLine, b: ReceiptLine) => number]>([
    ['from top to bottom', (a, b) => a.y - b.y],
    ['from bottom to top', (a, b) => b.y - a.y],
    ['by their texts', (a, b) => (a.text < b.text ? -1 : 1)],
  ])('[LEDGER-503.1] reads the same when the lines come %s', (_, order) => {
    const lines = photo([...THREE, ['Total', '13.50']]).sort(order);
    expect(readReceipt([lines], 'AUD')).toEqual(THREE_READ);
  });

  test.each<[string, string, number, object[], number]>([
    ['first', 'down', 0.02, [bread, water], -650],
    ['first', 'up', -0.02, [bread, water], -650],
    ['second', 'down', 0.02, [soup, { name: 'Rye Bread' }, water], -400],
    ['second', 'up', -0.02, [soup, { name: 'Rye Bread' }, water], -400],
    ['last', 'down', 0.02, [soup, bread, { name: 'Mineral Water' }], -300],
    ['last', 'up', -0.02, [soup, bread, { name: 'Mineral Water' }], -300],
  ])(
    '[LEDGER-503.1] reads no amount that could be of two rows when the %s was not read and they are bent %s',
    (which, _, bend, items, differenceMinor) => {
      const bent = (...rows: Row[]) =>
        readReceipt([photo(among(...rows), { lean: 0, bend })], 'AUD');
      const total: Row = ['Total', '13.50'];
      const index = ['first', 'second', 'last'].indexOf(which);
      const unread = THREE.map((row, place): Row =>
        place === index ? [row[0], ''] : row,
      );
      expect(bent(...unread, total)).toEqual(NOTHING);
      expect(bent(...THREE, total)).toEqual(THREE_READ);
      // Two figures that state the total show which way it is.
      expect(bent(...unread, total, ['EFTPOS', '13.50'])).toEqual({
        ...THREE_READ,
        items,
        differenceMinor,
      });
    },
  );

  test.each<[string, Row[]]>([
    ['above it stands only the name of the store', []],
    ['above it stands a line about the receipt', ['Tax Invoice']],
  ])(
    '[LEDGER-503.1] leaves the name without its amount on level paper, though a row further on the total would fit it, when %s',
    (_, above) => {
      const level = (each: string) =>
        readReceipt(
          [
            photo(
              among(
                ...above,
                ['Soup', '6.50'],
                ['Rye Bread', each],
                ['Total', '10.50'],
                ['EFTPOS', '10.50'],
              ),
              { lean: 0 },
            ),
          ],
          'AUD',
        );
      expect(level('')).toEqual({
        ...WHOLE,
        items: [soup, { name: 'Rye Bread' }],
        differenceMinor: -400,
      });
      expect(level('4.00')).toEqual(WHOLE);
    },
  );

  test('[LEDGER-503.1] leaves every amount beside its row on level paper, though it would add up another way too', () => {
    const level = (...rows: Row[]) =>
      readReceipt([photo(among(...rows), { lean: 0 })], 'AUD');
    const total: Row = ['Total', '10.50'];
    const paid: Row = ['EFTPOS', '10.50'];
    // The towel would cost what the total says, and the total would have the payment's amount.
    const towel = (amount: string): Row => ['Tea Towel', amount];
    expect(level(towel(''), total, paid)).toEqual({
      ...NOTHING,
      totalMinor: 1050,
    });
    expect(level(towel('10.50'), total, paid)).toEqual({
      ...WHOLE,
      items: [{ name: 'Tea Towel', amountMinor: 1050 }],
    });
    // The bread would cost what the soup did, and the payment would have the total's amount.
    expect(
      level(['Soup', '6.50'], 'Rye Bread', ['Total', '6.50'], 'EFTPOS'),
    ).toEqual({ ...WHOLE, totalMinor: 650, items: [soup] });
    // The bread would cost what the soup did, and nothing would be known of what cost 4.00.
    expect(level(...BOUGHT, ['', '10.50'], paid, total)).toEqual({
      ...WHOLE,
      items: [soup, bread, { amountMinor: 1050 }],
      differenceMinor: 1050,
    });
    // The total would be what the bread cost, and the last card would have an amount.
    const items = [
      { name: 'Soup', amountMinor: 525 },
      { name: 'Rye Bread', amountMinor: 525 },
    ];
    const cards = (last: string) =>
      level(
        ['Soup', '5.25'],
        ['Rye Bread', '5.25'],
        total,
        ['Visa', '4.00'],
        ['EFTPOS', last],
      );
    expect(cards('')).toEqual({ items, adjustments: [] });
    expect(cards('6.50')).toEqual({ ...WHOLE, items });
  });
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
      expect(paid('')).toEqual(NOTHING);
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
    'Total AUD (incl. GST)',
    'Total AUD (2 items)',
  ])('[LEDGER-504.1] takes the amount of %s as the total', (label) => {
    expect(read([...BOUGHT, [label, '10.50']])).toEqual(WHOLE);
    // Whether the items come to it or not.
    expect(read([...BOUGHT, [label, '13.50']])).toEqual({
      ...WHOLE,
      totalMinor: 1350,
      differenceMinor: -300,
    });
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
    'Amount Tendered',
    'Change Due',
    'You Saved',
  ])('[LEDGER-504.1] does not take the amount of %s as the total', (label) => {
    // 10.50 is what the items come to: only the label tells.
    for (const amount of ['8.50', '10.50']) {
      const upToLabel: Row[] = [...ENDED, [label, amount]];
      expect(read(upToLabel)).toEqual(NO_TOTAL);
      expect(read([...upToLabel, ['Total', '10.50']])).toEqual(WHOLE);
    }
  });

  test.each([
    'SUBTOTAL',
    'Sub Total',
    'Sub-Total',
    'Subtotal (2 items)',
    'Subtotal for 2 items',
    '2 Subtotal',
    'Subtotal incl. GST',
    'Subtotal AUD',
  ])('[LEDGER-504.1] knows %s as the label of a subtotal', (label) => {
    // Only below a subtotal is a delivery an adjustment.
    const rows = (above: string): Row[] => [
      ...BOUGHT,
      [above, '10.50'],
      ['Delivery', '5.00'],
      ['Total', '15.50'],
    ];
    expect(read(rows(label))).toEqual({
      ...WHOLE,
      totalMinor: 1550,
      adjustments: [{ name: 'Delivery', amountMinor: 500 }],
    });
    expect(read(rows('Sub Roll'))).toEqual({
      totalMinor: 1550,
      items: [
        soup,
        bread,
        { name: 'Sub Roll', amountMinor: 1050 },
        { name: 'Delivery', amountMinor: 500 },
      ],
      adjustments: [],
      differenceMinor: 1050,
    });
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

  test('[LEDGER-504.1] does not take an amount on another row as the total', () => {
    const change: Row = ['Change', '39.50'];
    for (const below of [
      ['', '50.00'],
      ['Cash', '50.00'],
    ])
      expect(read([...ENDED, 'Total', below, change])).toEqual(NO_TOTAL);
    expect(
      read([...ENDED, ['Total', '10.50'], ['Cash', '50.00'], change]),
    ).toEqual(WHOLE);
  });

  test('[LEDGER-504.1] does not take 0.00 as the total', () => {
    expect(read([...ENDED, ['Total', '0.00']])).toEqual(NO_TOTAL);
    expect(
      read([...ENDED, ['Total', '13.50'], ['Balance Due', '0.00']]),
    ).toEqual({ ...WHOLE, totalMinor: 1350, differenceMinor: -300 });
  });

  const lunch = { name: 'Lunch', amountMinor: 5000 };
  const LUNCH: Row[] = [
    ['Lunch', '50.00'],
    ['Total', '50.00'],
  ];
  const LUNCH_READ = {
    totalMinor: 5000,
    items: [lunch],
    adjustments: [],
    differenceMinor: 0,
  };
  const LUNCH_NO_TOTAL = { items: [lunch], adjustments: [] };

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
      'a surcharge and what was paid',
      [
        ['Card Surcharge', '0.75'],
        ['Total Paid', '50.75'],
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
      'a tip with its percentage and a card payment',
      [
        ['Tip 10%', '5.00'],
        ['EFTPOS', '55.00'],
      ],
      5500,
      [{ name: 'Tip 10%', amountMinor: 500 }],
    ],
    [
      'a card payment, a tip and a second total',
      [
        ['Purchase', '50.00'],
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
      'a tip with its percentage and a card payment',
      [
        ['Tip 10%', '5.00'],
        ['EFTPOS', '55.00'],
      ],
      5500,
      [{ name: 'Tip 10%', amountMinor: 500 }],
    ],
    [
      'a fee among other words and a card payment',
      [
        ['Credit Card Fee', '0.75'],
        ['EFTPOS', '50.75'],
      ],
      5075,
      [{ name: 'Credit Card Fee', amountMinor: 75 }],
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
    [
      'a surcharge that includes its tax and a card payment',
      [
        ['Card Surcharge (incl. GST)', '0.75'],
        ['EFTPOS', '50.75'],
      ],
      5075,
      [{ name: 'Card Surcharge (incl. GST)', amountMinor: 75 }],
    ],
  ])(
    '[LEDGER-505.1] takes what was charged in the end when a total is followed by %s',
    (_, after, totalMinor, adjustments) => {
      const reading = { ...LUNCH_READ, totalMinor, adjustments };
      expect(read([...LUNCH, ...after])).toEqual(reading);
      expect(
        read([LUNCH[0], ['Subtotal', '50.00'], LUNCH[1], ...after]),
      ).toEqual(reading);
    },
  );

  test('[LEDGER-505.1] takes what was charged in the end, too, when the items do not come to the first total', () => {
    const rows = (paid: string): Row[] => [
      ['Lunch', '45.00'],
      ['Total', '50.00'],
      ['Card Surcharge', '0.75'],
      ['EFTPOS', paid],
    ];
    const items = [{ name: 'Lunch', amountMinor: 4500 }];
    expect(read(rows('50.75'))).toEqual({
      totalMinor: 5075,
      items,
      adjustments: [{ name: 'Card Surcharge', amountMinor: 75 }],
      differenceMinor: -500,
    });
    // The items and the surcharge come to it, but the total and the surcharge do not.
    expect(read(rows('45.75'))).toEqual({ items, adjustments: [] });
  });

  test.each<[string, Row, Row]>([
    ['a tip and a card payment', ['Tip', '5.00'], ['EFTPOS', '55.00']],
    ['a tip and a second total', ['Tip', '5.00'], ['Total', '55.00']],
    [
      'a card fee and a card payment',
      ['Card Fee', '5.00'],
      ['EFTPOS', '55.00'],
    ],
    ['a discount and a second total', ['Discount', '5.00'], ['Total', '45.00']],
  ])(
    '[LEDGER-505.1] returns no total when the amount of the first was not read and %s follow',
    (_, charge, paid) => {
      const amountMinor = Number(paid[1]) * 100;
      for (const above of [
        [LUNCH[0]],
        [LUNCH[0], ['Subtotal', '50.00']],
        [LUNCH[0], '1 Item'],
      ] as Row[][]) {
        expect(read([...above, 'Total', charge, paid])).toEqual(LUNCH_NO_TOTAL);
        expect(read([...above, LUNCH[1], charge, paid])).toEqual({
          ...LUNCH_READ,
          totalMinor: amountMinor,
          adjustments: [{ name: charge[0], amountMinor: amountMinor - 5000 }],
        });
      }
    },
  );

  test.each<[string, string]>([
    ['Tax', '4.00'],
    ['Delivery', '5.00'],
    ['Tip 10%', '5.00'],
    ['Rounding', '-0.02'],
    ['Loyalty Saving', '-5.00'],
    ['', '5.00'],
  ])(
    '[LEDGER-505.1] returns no total when "%s" %s stands between it and a later total whose amount was not read',
    (name, amount) => {
      const between: Row = [name, amount];
      expect(read([...LUNCH, between, 'Total Due'])).toEqual(LUNCH_NO_TOTAL);
      expect(
        read([...LUNCH, ['EFTPOS', '50.00'], between, 'Total Due']),
      ).toEqual(LUNCH_NO_TOTAL);
      expect(read([...LUNCH, 'Total Due'])).toEqual(LUNCH_READ);
      if (name) expect(read([...LUNCH, between])).toEqual(LUNCH_READ);
    },
  );

  test.each<[string, Row[]]>([
    [
      'the cash and the change',
      [
        ['Cash', '100.00'],
        ['Change', '50.00'],
      ],
    ],
    ['the tax it includes', [['GST included', '4.55']]],
    ['the same amount without a name', [['', '50.00']]],
    [
      'the tax and a card payment',
      [
        ['GST', '4.55'],
        ['Purchase', '50.00'],
      ],
    ],
  ])(
    '[LEDGER-505.1] stays at a total when only %s stand between it and a later total whose amount was not read',
    (_, between) => {
      expect(read([...LUNCH, ...between, 'Total AUD'])).toEqual(LUNCH_READ);
    },
  );

  test.each<[string, Row[]]>([
    [
      'suggested tips',
      [
        ['Tip 18%', '9.00'],
        ['Tip 20%', '10.00'],
      ],
    ],
    ['one suggested tip', [['Tip 10%', '5.00']]],
    ['a tip it says is suggested', [['Suggested Gratuity', '5.00']]],
    [
      'suggested tips below their heading',
      ['Suggested Gratuity', ['15%', '7.50'], ['20%', '10.00']],
    ],
    ['a surcharge it says is included', [['Surcharge included', '0.75']]],
    ['a surcharge of 0.00', [['Card Surcharge', '0.00']]],
    ['rounding that comes to no other amount', [['Rounding', '0.02']]],
    ['the sum of the discounts', [['Total Discount', '2.00']]],
    ['a word about surcharges', ['A surcharge applies to cards']],
    ['a word about card fees', ['Credit card fees may apply']],
    ['how much tax a surcharge includes', [['Surcharge includes GST', '0.01']]],
    ['a word about tips', ['Tips are welcome']],
  ])('[LEDGER-505.1] stays at a total that is followed by %s', (_, after) => {
    expect(read([...LUNCH, ...after])).toEqual(LUNCH_READ);
    expect(read([...LUNCH, ...after, ['EFTPOS', '50.00']])).toEqual(LUNCH_READ);
  });

  test.each<[string, Row[], Row[]]>([
    ['a tip, and nothing below it', [['Tip', '10.00']], []],
    [
      'a tip that was paid in cash',
      [
        ['Tip', '10.00'],
        ['Cash', '100.00'],
        ['Change', '40.00'],
      ],
      [
        ['Cash', '100.00'],
        ['Change', '50.00'],
      ],
    ],
    [
      'a tip and a payment without it',
      [
        ['Tip', '10.00'],
        ['EFTPOS', '50.00'],
      ],
      [['EFTPOS', '50.00']],
    ],
    [
      'a tip and the same total again',
      [
        ['Tip', '10.00'],
        ['Total', '50.00'],
      ],
      [['Total', '50.00']],
    ],
    [
      'a tip and a total that they do not come to',
      [
        ['Tip', '10.00'],
        ['Total', '65.00'],
      ],
      [['Total', '50.00']],
    ],
    ['a gratuity', [['Gratuity', '10.00']], []],
    ['a surcharge', [['Weekend Surcharge', '0.75']], []],
    ['a service charge', [['Service Charge', '5.00']], []],
    ['a discount', [['Discount', '5.00']], []],
    ['a fee', [['Card Fee', '0.15']], []],
    ['fees in the plural', [['Booking Fees', '0.15']], []],
    ['a tip among other words', [['Staff Tip', '1.00']], []],
    ['a tip in the plural', [['Tips', '1.00']], []],
    ['a loading', [['Holiday Loading', '1.00']], []],
    ['a donation', [['Donation', '1.00']], []],
    ['only the label of a tip', ['Tip'], []],
    ['only the label of a card fee', ['Card Fee'], []],
    ['only the label of another surcharge', ['Weekend Surcharge'], []],
    ['only the label of a gratuity', ['GRATUITY:'], []],
    ['only the label of a service charge', ['Service Charge'], []],
    ['only the label of a surcharge', ['Surcharge'], []],
    [
      'only the label of a card surcharge',
      ['Card Surcharge', ['EFTPOS', '50.00']],
      [['EFTPOS', '50.00']],
    ],
    [
      'a surcharge that includes its tax',
      [['Card Surcharge (incl. GST)', '0.75']],
      [],
    ],
    [
      'only the label of a surcharge that includes its tax',
      ['Card Surcharge (incl. GST)'],
      [],
    ],
    ['only the label of a credit card fee', ['Credit Card Fee'], []],
    ['only the rate of a surcharge', ['Surcharge 1.5%'], []],
    [
      'only the rate of a credit card surcharge',
      ['Credit Card Surcharge 1.5%'],
      [],
    ],
    [
      'the rate of a surcharge and a payment that includes it',
      ['Weekend Surcharge 10%', ['EFTPOS', '55.00']],
      ['Weekend Surcharge 10%', ['EFTPOS', '50.00']],
    ],
    [
      'a payment and only then the rate of a surcharge',
      [['Purchase', '50.00'], 'Surcharge 1.5%'],
      [['Purchase', '50.00']],
    ],
  ])(
    '[LEDGER-505.1] returns no total when it is followed by %s, since nothing shows whether that was paid',
    (_, after, without) => {
      expect(read([...LUNCH, ...after])).toEqual(LUNCH_NO_TOTAL);
      expect(read([...LUNCH, ...without])).toEqual(LUNCH_READ);
    },
  );

  test.each<[string, Row[], Row[]]>([
    [
      'the card was charged another amount',
      [
        ['Total', '10.50'],
        ['EFTPOS', '11.25'],
      ],
      [
        ['Total', '10.50'],
        ['EFTPOS', '10.50'],
      ],
    ],
    [
      'the card was charged less, and that is printed above the total',
      [
        ['EFTPOS', '8.50'],
        ['Total', '10.50'],
      ],
      [
        ['EFTPOS', '10.50'],
        ['Total', '10.50'],
      ],
    ],
    [
      'two payments by one kind of card are half of it each',
      [
        ['Total', '10.50'],
        ['Visa', '5.25'],
        ['Visa', '5.25'],
      ],
      [
        ['Total', '10.50'],
        ['Visa', '10.50'],
        ['Visa', '10.50'],
      ],
    ],
    [
      'the items come to the payment and not to the total',
      [
        ['Total', '18.50'],
        ['EFTPOS', '10.50'],
      ],
      [
        ['Total', '10.50'],
        ['EFTPOS', '10.50'],
      ],
    ],
    [
      'the payment is less than the total and the subtotal, in one digit',
      [
        ['Subtotal', '10.50'],
        ['Total', '10.50'],
        ['Purchase', '10.40'],
      ],
      [
        ['Subtotal', '10.50'],
        ['Total', '10.50'],
        ['Purchase', '10.50'],
      ],
    ],
    [
      'a payment printed again differs from it in two digits, and not in one',
      [
        ['Total', '10.50'],
        ['EFTPOS', '10.50'],
        ['Purchase', '10.42'],
      ],
      [
        ['Total', '10.50'],
        ['EFTPOS', '10.50'],
        ['Purchase', '10.40'],
      ],
    ],
    [
      'the payment that differs from it in one digit is printed first and has one digit more',
      [
        ['Total', '10.50'],
        ['Purchase', '105.00'],
        ['EFTPOS', '10.50'],
      ],
      [
        ['Total', '10.50'],
        ['Purchase', '70.50'],
        ['EFTPOS', '10.50'],
      ],
    ],
    [
      'the payment that differs from it in one digit is by another kind of card',
      [
        ['Total', '10.50'],
        ['Visa', '10.50'],
        ['Mastercard', '10.40'],
      ],
      [
        ['Total', '10.50'],
        ['Visa', '10.50'],
        ['Visa', '10.40'],
      ],
    ],
    [
      'no total was read beside the two payments',
      ['Total', ['EFTPOS', '10.50'], ['Purchase', '10.40']],
      ['Total', ['EFTPOS', '10.50'], ['Purchase', '10.50']],
    ],
    [
      'the total is less than the subtotal and the payment, in one digit',
      [
        ['Subtotal', '10.50'],
        ['Total', '10.40'],
        ['Purchase', '10.50'],
      ],
      [
        ['Subtotal', '10.50'],
        ['Total', '10.50'],
        ['Purchase', '10.50'],
      ],
    ],
    [
      'a larger total is printed below the others',
      [
        ['Total', '10.50'],
        ['EFTPOS', '10.50'],
        ['Total', '70.50'],
      ],
      [
        ['Total', '10.50'],
        ['EFTPOS', '10.50'],
        ['Total', '10.50'],
      ],
    ],
    [
      'the total for a member is printed below the other',
      [
        ['Subtotal', '10.50'],
        ['Total', '10.50'],
        'Member price',
        ['Grand Total', '9.50'],
        ['Cash', '9.50'],
        ['Change', '0.00'],
      ],
      [
        ['Subtotal', '10.50'],
        ['Total', '10.50'],
        'Member price',
        ['Grand Total', '10.50'],
        ['Cash', '10.50'],
        ['Change', '0.00'],
      ],
    ],
    [
      'tax is printed between two totals',
      [
        ['Total', '10.50'],
        ['GST', '1.05'],
        ['Grand Total', '11.55'],
      ],
      [
        ['Total', '10.50'],
        ['GST', '0.95'],
        ['Grand Total', '10.50'],
      ],
    ],
    [
      'two amounts are on its row',
      [['Total', at(0.7, '10.50'), '18.50']],
      [['Total', at(0.7, '10.50'), '10.50']],
    ],
    [
      'the items come to the subtotal, and it is more',
      [
        ['Subtotal', '10.50'],
        ['Total', '8.50'],
      ],
      [
        ['Subtotal', '10.50'],
        ['Total', '10.50'],
      ],
    ],
    [
      'the subtotal is more than the total and the payment',
      [
        ['Subtotal', '12.50'],
        ['Total', '10.50'],
        ['EFTPOS', '10.50'],
      ],
      [
        ['Subtotal', '8.50'],
        ['Total', '10.50'],
        ['EFTPOS', '10.50'],
      ],
    ],
    [
      'the cash and the change come to another amount',
      [
        ['Total', '10.50'],
        ['Cash', '20.00'],
        ['Change', '8.50'],
      ],
      [
        ['Total', '10.50'],
        ['Cash', '20.00'],
        ['Change', '9.50'],
      ],
    ],
    [
      'two kinds of card each paid all of it',
      [
        ['Total', '10.50'],
        ['Visa', '10.50'],
        ['Mastercard', '10.50'],
      ],
      [
        ['Total', '10.50'],
        ['Visa', '10.50'],
        ['Purchase', '10.50'],
      ],
    ],
    [
      'a deposit was paid besides the payment',
      [
        ['Total', '10.50'],
        ['Deposit Paid', '10.50'],
        ['EFTPOS', '10.50'],
      ],
      [
        ['Total', '10.50'],
        ['Total Payments', '10.50'],
        ['EFTPOS', '10.50'],
      ],
    ],
    ...(
      [
        ['a delivery', 'Delivery', '5.00', 'Invoice Total', '15.50'],
        ['a delivery', 'Delivery', '5.00', 'Total Charged', '15.50'],
        ['a delivery', 'Delivery', '5.00', 'Apple Pay', '15.50'],
        ['a delivery', 'Delivery', '5.00', 'Sale', '15.50'],
        ['money off', 'Loyalty', '-1.00', 'Net Total', '9.50'],
        ['the tax', 'GST', '1.05', 'Invoice Total', '11.55'],
        ['a tip', 'Tip 10%', '1.05', 'Total Charged', '11.55'],
      ] as const
    ).map(([what, name, amount, label, sum]): [string, Row[], Row[]] => [
      `it comes with ${what} to the amount of ${label}`,
      [
        ['Total', '10.50'],
        [name, amount],
        [label, sum],
      ],
      [
        ['Total', '10.50'],
        [name, amount],
      ],
    ]),
    [
      'it comes with a delivery and the tax to a later amount',
      [
        ['Total', '10.50'],
        ['Delivery', '5.00'],
        ['GST', '1.55'],
        ['Invoice Total', '17.05'],
      ],
      [
        ['Total', '10.50'],
        ['Delivery', '5.00'],
        ['GST', '1.55'],
      ],
    ],
    [
      'it comes with a delivery to a later amount, without the tax',
      [
        ['Total', '10.50'],
        ['Delivery', '5.00'],
        ['GST', '1.41'],
        ['Invoice Total', '15.50'],
      ],
      [
        ['Total', '10.50'],
        ['Delivery', '5.00'],
        ['GST', '1.41'],
      ],
    ],
  ])('[LEDGER-506.1] returns no total when %s', (_, differ, agree) => {
    expect(read([...BOUGHT, ...differ])).toEqual(NO_TOTAL);
    expect(read([...BOUGHT, ...agree])).toEqual(WHOLE);
  });

  test('[LEDGER-506.1] returns no total when the subtotal is more than the first total, though a tip leads to a larger one', () => {
    const rows = (subtotal: string): Row[] => [
      ...BOUGHT,
      ['Subtotal', subtotal],
      ['Total', '10.50'],
      ['Tip', '5.00'],
      ['Total', '15.50'],
    ];
    expect(read(rows('12.50'))).toEqual(NO_TOTAL);
    expect(read(rows('10.50'))).toEqual({
      ...WHOLE,
      totalMinor: 1550,
      adjustments: [{ name: 'Tip', amountMinor: 500 }],
    });
  });

  test('[LEDGER-506.1] lets the cash less the change be up to 0.05 from the total, and needs both of them', () => {
    const paid = (...rows: Row[]) =>
      read([...ENDED, ['Total', '10.52'], ...rows]);
    const reading = { ...WHOLE, totalMinor: 1052, differenceMinor: -2 };
    expect(paid(['Cash', '20.00'], ['Change', '9.50'])).toEqual(reading);
    expect(paid(['Cash', '20.00'], ['Change', '9.40'])).toEqual(NO_TOTAL);
    expect(paid(['Cash', '20.00'])).toEqual(reading);
    expect(paid(['Change', '9.40'])).toEqual(reading);
    // Also when less was paid than the total, and by the other labels.
    expect(paid(['Cash', '20.00'], ['Change', '9.60'])).toEqual(NO_TOTAL);
    const tendered: Row = ['Cash Tendered', '20.00'];
    expect(paid(tendered, ['Change Due', '9.50'])).toEqual(reading);
    expect(paid(tendered, ['Change Due', '9.40'])).toEqual(NO_TOTAL);
  });

  // The last amount of each decides: 5.00 more was paid than the total, or not.
  test.each<[string, Row, Row[], Row, Row]>([
    [
      'the cash given',
      ['Tip 10%', '5.00'],
      [],
      ['Cash', '55.00'],
      ['Cash', '50.00'],
    ],
    [
      'cash and a card',
      ['Tip 10%', '5.00'],
      [['Cash', '20.00']],
      ['Visa', '35.00'],
      ['Visa', '30.00'],
    ],
    [
      'two cards',
      ['Delivery', '5.00'],
      [['Visa', '20.00']],
      ['Mastercard', '35.00'],
      ['Mastercard', '30.00'],
    ],
    [
      'a card and cash with its change',
      ['Tax', '5.00'],
      [
        ['Visa', '20.00'],
        ['Cash', '40.00'],
      ],
      ['Change', '5.00'],
      ['Change', '10.00'],
    ],
    [
      'a gift card and a card',
      ['Tip 10%', '5.00'],
      [
        ['Gift Card', '-20.00'],
        ['Amount Due', '30.00'],
      ],
      ['EFTPOS', '35.00'],
      ['EFTPOS', '30.00'],
    ],
    [
      'a card that paid the total and a gift card besides',
      ['Tip 10%', '5.00'],
      [['EFTPOS', '50.00']],
      ['Gift Card', '5.00'],
      ['Gift Card', '0.00'],
    ],
    [
      'a card that cash was taken out with',
      ['Delivery', '5.00'],
      [['Cash Out', '20.00']],
      ['EFTPOS', '75.00'],
      ['EFTPOS', '70.00'],
    ],
  ])(
    '[LEDGER-506.1] returns no total when what was paid below another amount comes to more: %s',
    (_, between, paid, more, same) => {
      expect(read([...LUNCH, between, ...paid, more])).toEqual(LUNCH_NO_TOTAL);
      expect(read([...LUNCH, between, ...paid, same])).toEqual(LUNCH_READ);
    },
  );

  // What stood between was not read, or nothing did. The last amount of each decides.
  test.each<[string, Row[], Row, Row]>([
    [
      'cash and a card',
      [['Cash', '20.00']],
      ['Visa', '35.00'],
      ['Visa', '30.00'],
    ],
    [
      'cash and a card, 0.05 more',
      [['Cash', '20.00']],
      ['Visa', '30.06'],
      ['Visa', '30.05'],
    ],
    [
      'two cards of one kind',
      [
        ['Visa', '25.00'],
        ['Visa', '20.00'],
      ],
      ['Visa', '5.01'],
      ['Visa', '5.00'],
    ],
    [
      'two kinds of card that paid the same',
      [['Visa', '30.00']],
      ['Mastercard', '30.00'],
      ['Mastercard', '20.00'],
    ],
    [
      'two kinds of card, each printed again',
      [
        ['Visa', '20.00'],
        ['Mastercard', '30.00'],
        ['Visa', '20.00'],
      ],
      ['Mastercard', '35.00'],
      ['Mastercard', '30.00'],
    ],
    [
      'a gift card and a card',
      [
        ['Gift Card', '-20.00'],
        ['Amount Due', '30.00'],
      ],
      ['EFTPOS', '35.00'],
      ['EFTPOS', '30.00'],
    ],
    [
      'a card that cash was taken out with',
      [['Cash Back', '20.00']],
      ['EFTPOS', '70.02'],
      ['EFTPOS', '70.00'],
    ],
    [
      'a card that paid an old balance too',
      [['Previous Balance', '20.00']],
      ['EFTPOS', '75.00'],
      ['EFTPOS', '70.00'],
    ],
    [
      'a card and cash without its change',
      [['Visa', '30.00']],
      ['Cash', '40.00'],
      ['Cash', '20.00'],
    ],
  ])(
    '[LEDGER-506.1] returns no total when more was paid than it, with nothing printed between them: %s',
    (_, paid, more, same) => {
      expect(read([...LUNCH, ...paid, more])).toEqual(LUNCH_NO_TOTAL);
      expect(read([...LUNCH, ...paid, same])).toEqual(LUNCH_READ);
    },
  );

  test.each<[string, Row[]]>([
    ['cash with nothing between', [['Cash', '60.00']]],
    [
      'cash below its rounding',
      [
        ['Rounding', '-0.02'],
        ['Cash', '60.00'],
      ],
    ],
    [
      'cash below the tax it includes',
      [
        ['GST included', '4.55'],
        ['Cash', '60.00'],
      ],
    ],
    ['a card without an amount below the tax', [['GST', '4.55'], 'EFTPOS']],
    [
      'one card printed twice below the tax',
      [
        ['GST', '4.55'],
        ['EFTPOS', '50.00'],
        ['Purchase', '50.00'],
      ],
    ],
    [
      'one card printed twice, once with a minus sign',
      [
        ['EFTPOS', '-50.00'],
        ['Purchase', '50.00'],
      ],
    ],
    [
      'a card that is printed again as paid',
      [
        ['EFTPOS', '50.00'],
        ['Paid', '50.00'],
      ],
    ],
    ...['Total Payments', 'Payment Received', 'Paid by card'].map(
      (label): [string, Row[]] => [
        `a card that is printed again as ${label}`,
        [
          ['EFTPOS', '50.00'],
          [label, '50.00'],
        ],
      ],
    ),
    [
      'two halves that were paid',
      [
        ['Payment 1', '25.00'],
        ['Payment 2', '25.00'],
      ],
    ],
    [
      'the tax it includes and what is left without it',
      [
        ['VAT 20%', '8.33'],
        ['Net', '41.67'],
      ],
    ],
    [
      'what was saved and what it was before',
      [
        ['You Saved', '5.00'],
        ['Was', '55.00'],
      ],
    ],
    [
      'a gift card and what is left on it',
      [
        ['Gift Card', '50.00'],
        ['Gift Card Balance', '34.50'],
      ],
    ],
  ])('[LEDGER-506.1] keeps the total above %s', (_, below) => {
    expect(read([...LUNCH, ...below])).toEqual(LUNCH_READ);
  });

  test.each<[string, (amount: string) => Row[]]>([
    [
      'between the subtotal and the total',
      (amount) => [
        ['Subtotal', '10.50'],
        ['', amount],
        ['Total', '10.50'],
      ],
    ],
    [
      'right below the total',
      (amount) => [
        ['Total', '10.50'],
        ['', amount],
      ],
    ],
    [
      'below the total and the tax it includes',
      (amount) => [
        ['Total', '10.50'],
        ['GST included', '0.95'],
        ['', amount],
      ],
    ],
  ])(
    '[LEDGER-506.1] returns no total when an amount without a name is %s, unless it is the same',
    (_, rows) => {
      expect(read([...BOUGHT, ...rows('2.00')])).toEqual(NO_TOTAL);
      expect(read([...BOUGHT, ...rows('10.50')])).toEqual(WHOLE);
    },
  );

  test('[LEDGER-506.1] returns no total when an amount without a name is another than the total, though it is printed again', () => {
    const rows = (name: string): Row[] => [
      ...BOUGHT,
      ['Subtotal', '10.50'],
      [name, '10.50'],
      ['Tip', '1.00'],
      ['EFTPOS', '11.50'],
    ];
    expect(read(rows(''))).toEqual(NO_TOTAL);
    expect(read(rows('Total'))).toEqual({
      ...WHOLE,
      totalMinor: 1150,
      adjustments: [{ name: 'Tip', amountMinor: 100 }],
    });
  });

  test('[LEDGER-506.1] returns no total when an amount without a name stands below what is left to pay, or below a total without items', () => {
    const left: Row[] = [
      ...BOUGHT,
      ['Total', '10.50'],
      ['Deposit', '4.00'],
      ['Amount Due', '6.50'],
    ];
    expect(read([...left, ['', '6.50']])).toEqual(NO_TOTAL);
    expect(read(left)).toEqual(WHOLE);
    const total: Row[] = ['Soup', '1 Item', ['Total', '6.50']];
    expect(read([...total, ['', '1.00']])).toEqual(NOTHING);
    expect(read(total)).toEqual({ ...NOTHING, totalMinor: 650 });
  });

  test('[LEDGER-506.1] does not need all that was paid when only the total stands again between them', () => {
    const rows = (amount: string): Row[] => [
      ...BOUGHT,
      ['Total', '10.50'],
      ['Amount', amount],
      ['Cash', '10.00'],
    ];
    expect(read(rows('10.50'))).toEqual(WHOLE);
    expect(read(rows('9.00'))).toEqual(NO_TOTAL);
  });

  test('[LEDGER-506.1] returns no total when an amount without a name is taken off', () => {
    const rows = (name: string): Row[] => [
      ...BOUGHT,
      [name, '-4.00'],
      ['Total', '6.50'],
    ];
    expect(read(rows(''))).toEqual({
      items: [soup, bread],
      adjustments: [{ amountMinor: -400 }],
    });
    expect(read(rows('Returned Mug'))).toEqual({
      ...WHOLE,
      totalMinor: 650,
      adjustments: [{ name: 'Returned Mug', amountMinor: -400 }],
    });
  });

  test.each(['Amount Due', 'BALANCE DUE', 'Total to Pay', 'Total Payable'])(
    '[LEDGER-506.1] returns no total when the last amount above %s has no name, which may be an old balance',
    (label) => {
      const items = [soup, { amountMinor: 400 }];
      const rows = (...end: Row[]) =>
        read([['Soup', '6.50'], ['', '4.00'], ...end]);
      expect(rows([label, '10.50'])).toEqual({ items, adjustments: [] });
      const reading = { ...WHOLE, items };
      expect(rows('2 Items', [label, '10.50'])).toEqual(reading);
      expect(rows(['Subtotal', '10.50'], [label, '10.50'])).toEqual(reading);
      expect(rows(['Total', '10.50'])).toEqual(reading);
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
    'Purchase',
    'Card',
    'Credit Card',
    'Debit Card',
    'Card Payment',
    'Total Paid',
    'Amount Paid',
    MASKED_CARD,
    '0000 0000 0000 0000',
  ])(
    '[LEDGER-507.1] takes the amount of %s when the total was not read',
    (label) => {
      expect(read([...UNREAD_TOTAL, [label, '10.50']])).toEqual(WHOLE);
      // Also when there is no other sign of the total.
      expect(read([...ENDED, 'Total', [label, '13.50']])).toEqual({
        ...WHOLE,
        totalMinor: 1350,
        differenceMinor: -300,
      });
    },
  );

  test('[LEDGER-507.1] takes the amount of a card payment, with the tax when that leads to it', () => {
    const rows = (tax: Row, paid: string): Row[] => [
      ...BOUGHT,
      ['Subtotal', '10.50'],
      tax,
      'Total',
      ['EFTPOS', paid],
    ];
    expect(read(rows(['Sales Tax', '0.84'], '11.34'))).toEqual({
      ...WHOLE,
      totalMinor: 1134,
      adjustments: [{ name: 'Sales Tax', amountMinor: 84 }],
    });
    expect(read(rows(['GST', '0.95'], '10.50'))).toEqual(WHOLE);
  });

  test.each<[string, Row[]]>([
    [
      'cash and change',
      [
        ['Cash', '50.00'],
        ['Change', '39.50'],
      ],
    ],
    ['cash', [['Cash', '10.50']]],
    ['change', [['Change', '10.50']]],
    ['a card surcharge', [['Visa Surcharge', '0.75']]],
    ['a card fee', [['EFTPOS Fee', '0.75']]],
    ['the balance of a card', [['Visa Balance', '30.00']]],
    ['a gift card', [['Visa Gift Card', '10.50']]],
    ["a gift card's number", [[`Gift Card ${MASKED_CARD}`, '10.50']]],
    ["a card's points", [['Amex Points', '120.00']]],
    ['a refund to a card', [['Visa Refund', '10.50']]],
    ['savings', [['You Saved', '3.00']]],
    ['what was saved on a purchase', [['Saved on this purchase', '3.00']]],
    ['cash taken out with a card', [['EFTPOS Cash Out', '50.00']]],
    ['money given back to a card', [['Visa', '-10.50']]],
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

  test.each(['DECLINED', 'Cancelled', 'Void', 'REVERSAL', 'Pre-Auth'])(
    '[LEDGER-507.1] takes no total from a card when the receipt says %s below its items',
    (word) => {
      const card: Row = ['Visa', '10.50'];
      const slip = (said: string) => read(['14/05/2026', card, said]);
      expect(slip(word)).toEqual(NOTHING);
      expect(slip('APPROVED')).toEqual({
        ...NOTHING,
        totalMinor: 1050,
        date: '2026-05-14',
      });
      expect(read([...UNREAD_TOTAL, card, word])).toEqual(NO_TOTAL);
      expect(read([...UNREAD_TOTAL, card, 'APPROVED'])).toEqual(WHOLE);
      // Among the items it says nothing about the card.
      expect(
        read([...BOUGHT, word, ['Soup', '-6.50'], 'Total', ['Visa', '4.00']]),
      ).toEqual({ ...WHOLE, totalMinor: 400, items: [bread] });
    },
  );

  test('[LEDGER-507.1] counts no payment against a total when the card was declined', () => {
    const paid = (said: string) =>
      read([...BOUGHT, ['Total', '10.50'], ['Visa', '1.50'], said]);
    expect(paid('DECLINED')).toEqual(WHOLE);
    expect(paid('APPROVED')).toEqual(NO_TOTAL);
  });

  test('[LEDGER-507.1] takes no total from a card that was declined right below the items', () => {
    const slip = (said: string) =>
      read([['Lunch', '50.00'], said, ['Visa', '50.00']]);
    expect(slip('DECLINED')).toEqual(LUNCH_NO_TOTAL);
    expect(slip('APPROVED')).toEqual(LUNCH_READ);
  });

  test('[LEDGER-507.1] tells a payment from cash taken out and from what was saved', () => {
    const total: Row = ['Total', '10.50'];
    const cashOut: Row = ['EFTPOS Cash Out', '50.00'];
    expect(read([...BOUGHT, total, cashOut, ['EFTPOS', '60.50']])).toEqual(
      WHOLE,
    );
    const saved: Row = ['You saved on this purchase', '4.00'];
    expect(read([...BOUGHT, total, saved])).toEqual(WHOLE);
    // Savings is an account, too.
    expect(read([...UNREAD_TOTAL, ['EFTPOS Savings', '10.50']])).toEqual(WHOLE);
  });

  test.each(['Purchase Savings', 'Purchase - Saved Card'])(
    '[LEDGER-507.1] takes %s for a payment, not for what was saved',
    (label) => {
      expect(read([...UNREAD_TOTAL, [label, '10.50']])).toEqual(WHOLE);
      expect(read([...BOUGHT, ['Total', '10.50'], [label, '12.50']])).toEqual(
        NO_TOTAL,
      );
    },
  );

  test('[LEDGER-507.1] takes no total from a card payment that the items come to more than', () => {
    const paid = (amount: string): Row[] => ['Total', ['EFTPOS', amount]];
    expect(read([...BOUGHT, ...paid('8.50')])).toEqual(NO_TOTAL);
    expect(read([...BOUGHT, ...paid('10.50')])).toEqual(WHOLE);
    // With a surcharge they come to more than 10.50, too.
    const surcharge: Row = ['Weekend Surcharge', '1.00'];
    expect(read([...BOUGHT, surcharge, ...paid('10.50')])).toEqual({
      ...NO_TOTAL,
      adjustments: [{ name: 'Weekend Surcharge', amountMinor: 100 }],
    });
    // And so does the subtotal.
    const subtotal: Row = ['Subtotal', '10.50'];
    expect(read([...BOUGHT, subtotal, surcharge, ...paid('10.50')])).toEqual(
      NO_TOTAL,
    );
    expect(read([...BOUGHT, subtotal, ...paid('10.50')])).toEqual(WHOLE);
  });

  test.each(['Birthday Card', 'Playing Card', 'Card Holder'])(
    '[LEDGER-507.1] takes no total from a %s that was bought',
    (name) => {
      const items = [soup, { name, amountMinor: 400 }];
      const rows: Row[] = [['Soup', '6.50'], [name, '4.00'], 'Total'];
      expect(read(rows)).toEqual({ items, adjustments: [] });
      expect(read([...rows, ['Card', '10.50']])).toEqual({ ...WHOLE, items });
    },
  );

  // What was left to pay, by a total and by a card.
  const LEFT: Row[] = [
    ['Amount Due', '6.50'],
    ['EFTPOS', '6.50'],
  ];

  test.each(['Paid', 'Payment Received', 'Paid by card'])(
    '[LEDGER-540.1] returns no total when a payment of another amount is printed again as %s',
    (label) => {
      const paid = (...below: Row[]) =>
        read([...BOUGHT, ['Total', '10.50'], ...below]);
      const twice = (amount: string) => paid(['Visa', amount], [label, amount]);
      expect(twice('11.25')).toEqual(NO_TOTAL);
      expect(paid(['Visa', '11.25'], [label, '-11.25'])).toEqual(NO_TOTAL);
      expect(paid([label, '11.25'], ['Visa', '11.25'])).toEqual(NO_TOTAL);
      expect(twice('10.50')).toEqual(WHOLE);
      // Two halves.
      expect(twice('5.25')).toEqual(WHOLE);
    },
  );

  test.each(['Paid', 'Payment Received', 'Paid by card'])(
    '[LEDGER-540.1] returns no total when half was paid before, beside %s, and the rest now',
    (label) => {
      const rest: Row[] = [
        [label, '6.50'],
        ['Amount Due', '6.50'],
        ['EFTPOS', '6.50'],
      ];
      const soup = { name: 'Soup', amountMinor: 650 };
      expect(read([['Soup', '6.50'], ...rest])).toEqual({
        items: [soup],
        adjustments: [],
      });
      expect(
        read([['Lunch', '13.00'], ['Total', '13.00'], ...rest]),
      ).toMatchObject({ totalMinor: 1300, differenceMinor: 0 });
    },
  );

  test.each([
    ['Gift Card', '-4.00'],
    ['Visa Gift Card', '4.00'],
    ['Store Credit', '-4.00'],
    ['Cash Out', '50.00'],
    ['Cash Back', '50.00'],
    ['Deposit', '4.00'],
    ['Less Deposit', '-4.00'],
    ['Deposit Paid', '4.00'],
    ['Paid', '4.00'],
    ['Already Paid', '-4.00'],
    ['Prepaid', '4.00'],
    ['Payment', '-4.00'],
    ['Previous Balance', '52.00'],
    ['Opening Balance', '52.00'],
    ['Balance Forward', '52.00'],
    ['Balance Brought Forward', '52.00'],
    ['Voucher', '4.00'],
    ['Coupon', '4.00'],
    ['Gift Cards', '4.00'],
    ['Visa Giftcard', '-4.00'],
    ['eGift Card', '4.00'],
    ['eGift', '-4.00'],
    ['Gift Certificate', '4.00'],
    ['Account Credit', '4.00'],
    ['Credit Note', '-4.00'],
    ['Points Redeemed', '4.00'],
    ['Part Payment', '4.00'],
    ['Payments', '-4.00'],
    ['Payment Received', '4.00'],
    ['Prepayment', '4.00'],
    ['Paid Online', '4.00'],
    ['Previously Paid', '-4.00'],
    ['Amount Paid', '-4.00'],
    ['Layby Deposit', '-4.00'],
    ['Prepaid Online', '-4.00'],
    ['Cashout', '50.00'],
    ['Cashback', '50.00'],
    ['Cash Advance', '50.00'],
    ['Cash Withdrawal', '50.00'],
    ['Prior Balance', '52.00'],
    ['Last Balance', '52.00'],
    ['Outstanding Balance', '52.00'],
    ['Brought Forward', '52.00'],
    ['Balance B/F', '52.00'],
    ['Arrears', '52.00'],
    ['Overdue Amount', '52.00'],
    ['Past Due', '52.00'],
    ['Gift Voucher', '-4.00'],
    ['Visa', '-4.00'],
    ['Card', '-4.00'],
    ['Booking Fee Paid', '-4.00'],
    ['Gift Card Balance', '-4.00'],
    ['Store Credit Balance', '-4.00'],
  ])(
    '[LEDGER-540.1] takes only a total printed above %s %s, which is no item and no adjustment',
    (label, amount) => {
      const rest: Row[] = [[label, amount], ...LEFT];
      expect(read([...BOUGHT, ...rest])).toEqual(NO_TOTAL);
      expect(read([...ENDED, ...rest])).toEqual(NO_TOTAL);
      expect(read([...ENDED, ['Total', '10.50'], ...rest])).toEqual(WHOLE);
      // The one item that was read comes to what was left to pay.
      expect(
        read([['Soup', '6.50'], '2 Items', ['Total', '10.50'], ...rest]),
      ).toEqual({
        totalMinor: 1050,
        items: [soup],
        adjustments: [],
        differenceMinor: -400,
      });
    },
  );

  test.each([
    ['Card Surcharge', '0.10', '6.60'],
    ['Tip 10%', '0.65', '7.15'],
  ])(
    '[LEDGER-540.1] returns no total when %s %s is added to what was left to pay',
    (label, amount, due) => {
      const rest: Row[] = [
        ['Total', '10.50'],
        ['Gift Card', '-4.00'],
        ['Amount Due', '6.50'],
      ];
      expect(read([...BOUGHT, ...rest])).toEqual(WHOLE);
      expect(
        read([...BOUGHT, ...rest, [label, amount], ['Total Due', due]]),
      ).toEqual(NO_TOTAL);
    },
  );

  test.each(['Layby Deposit', 'Prepaid Online'])(
    '[LEDGER-540.1] takes only a total printed above %s, also without a minus sign, below the count of items, a subtotal or a total',
    (label) => {
      const rest: Row[] = [[label, '4.00'], ...LEFT];
      expect(read([...ENDED, ...rest])).toEqual(NO_TOTAL);
      expect(read([...BOUGHT, ['Subtotal', '10.50'], ...rest])).toEqual(
        NO_TOTAL,
      );
      expect(read([...BOUGHT, ['Total', '10.50'], ...rest])).toEqual(WHOLE);
    },
  );

  test.each<[string, Row[], object[], number, number]>([
    [
      'cash that was taken out and paid by card',
      [
        ['Lunch', '50.00'],
        ['Total', ''],
        ['Cash Out', '20.00'],
        ['EFTPOS', '70.00'],
      ],
      [lunch],
      5000,
      0,
    ],
    [
      'an old balance',
      [
        ['Soup', '6.50'],
        ['Total', ''],
        ['Previous Balance', '52.00'],
        ['Amount Due', '62.50'],
      ],
      [soup],
      1050,
      -400,
    ],
  ])(
    '[LEDGER-540.1] returns no total from what was paid with %s, when the total above it was not read',
    (_, rows, items, totalMinor, differenceMinor) => {
      expect(read(rows)).toEqual({ items, adjustments: [] });
      const total = (totalMinor / 100).toFixed(2);
      expect(
        read(rows.map((row) => (row[0] === 'Total' ? ['Total', total] : row))),
      ).toEqual({ totalMinor, items, adjustments: [], differenceMinor });
    },
  );

  test.each(['Voucher', 'Coupon', '10% off coupon'])(
    '[LEDGER-540.1] takes only a total printed above %s, also when it is printed as taken off',
    (label) => {
      const rest: Row[] = [[label, '-4.00'], ...LEFT];
      const lower: Row = ['Total', '12.50'];
      expect(read([...ENDED, ['Total', '10.50'], ...rest, lower])).toEqual(
        WHOLE,
      );
    },
  );

  test.each([
    'Gift Card',
    'Store Credit',
    'CASH OUT',
    'Cash Back',
    'Deposit',
    'Less Deposit',
    'Less Paid',
    'Deposit Paid',
    'Already Paid',
    'Previous Balance',
    'Opening Balance',
    'Balance Forward',
    'Balance Brought Forward',
    'eGift',
    'eGift Card',
    'Redeemed',
    'B/F',
    'Balance B/F',
    'Gift Certificate',
    'Account Credit',
    'Credit Note',
    'Prepayment',
    'Cashout',
    'Cash Advance',
    'Withdrawal',
    'Prior Balance',
    'Last Balance',
    'Outstanding Balance',
    'Brought Forward',
    'Arrears',
    'Overdue',
    'Past Due',
  ])(
    '[LEDGER-540.1] takes only a total printed above %s when its amount was not read',
    (label) => {
      expect(read([...BOUGHT, label, ...LEFT])).toEqual(NO_TOTAL);
      expect(read([...ENDED, ['Total', '10.50'], label, ...LEFT])).toEqual(
        WHOLE,
      );
    },
  );

  test.each<[string, Row]>([
    ['Paid', 'Paid'],
    ['Prepaid', 'Prepaid'],
    ['Payment', 'Payment'],
    ['an offer of gift cards', 'Ask us about gift cards'],
    ['Cash Out 0.00', ['Cash Out', '0.00']],
    ['Gift Card 0.00', ['Gift Card', '0.00']],
  ])('[LEDGER-540.1] takes a total printed below %s', (_, row) => {
    expect(read([...ENDED, row, ['Total', '10.50']])).toEqual(WHOLE);
    expect(read([...ENDED, 'Total', row, ['EFTPOS', '10.50']])).toEqual(WHOLE);
    expect(
      read([...ENDED, 'Total', ['Cash Out', '1.00'], ['EFTPOS', '10.50']]),
    ).toEqual(NO_TOTAL);
  });

  test.each<[string, Row[]]>([
    [
      'two cards that paid different parts',
      [
        ['EFTPOS', '4.00'],
        ['EFTPOS', '6.50'],
      ],
    ],
    [
      'cards of two kinds that paid half each',
      [
        ['Visa', '5.25'],
        ['Mastercard', '5.25'],
      ],
    ],
    [
      'another two kinds of card',
      [
        ['Amex', '5.25'],
        ['Visa Debit', '5.25'],
      ],
    ],
    [
      'cash and a card',
      [
        ['Cash', '4.00'],
        ['EFTPOS', '6.50'],
      ],
    ],
    [
      'a card and cash',
      [
        ['EFTPOS', '6.50'],
        ['Cash', '4.00'],
      ],
    ],
    [
      'a card and a gift card',
      [
        ['EFTPOS', '6.50'],
        ['Gift Card', '4.00'],
      ],
    ],
    [
      'a voucher and cash',
      [
        ['Voucher', '4.00'],
        ['Cash', '6.50'],
      ],
    ],
  ])(
    '[LEDGER-540.1] takes only the total printed above %s, though the item that was read comes to one of the parts',
    (_, paid) => {
      for (const [, part] of paid) {
        const amountMinor = Number(part) * 100;
        const items = [{ name: 'Soup', amountMinor }];
        const rows = (total: string): Row[] => [
          ['Soup', part as string],
          '2 Items',
          ['Total', total],
          ...paid,
        ];
        expect(read(rows(''))).toEqual({ items, adjustments: [] });
        expect(read(rows('10.50'))).toEqual({
          totalMinor: 1050,
          items,
          adjustments: [],
          differenceMinor: amountMinor - 1050,
        });
      }
    },
  );

  test('[LEDGER-540.1] takes one payment that is printed on the receipt and on its slip as one', () => {
    const paid: Row[] = [
      ['Visa', '10.50'],
      ['Purchase', '10.50'],
    ];
    expect(read([...ENDED, 'Total', ...paid])).toEqual(WHOLE);
    expect(
      read([
        ['Lunch', '50.00'],
        'Total',
        ['Purchase', '50.00'],
        ['Tip', '10.00'],
        ['Visa', '60.00'],
      ]),
    ).toEqual({
      ...LUNCH_READ,
      totalMinor: 6000,
      adjustments: [{ name: 'Tip', amountMinor: 1000 }],
    });
  });

  // Each has a word that means something else below what was bought, or in other company.
  test.each([
    'New Balance 574',
    'Bottle Deposit',
    'Prepaid Sim',
    'Gift Wrap',
    'Parking Fee',
    'Tip Truck',
    'Loading Ramp',
    'Donation Box',
  ])('[LEDGER-540.1] returns %s among what was bought as an item', (name) => {
    const items = [soup, { name, amountMinor: 400 }];
    const rows: Row[] = [
      ['Soup', '6.50'],
      [name, '4.00'],
    ];
    for (const end of [[], ['2 Items'], [['Subtotal', '10.50']]] as Row[][])
      expect(
        read([...rows, ...end, ['Total', '10.50'], ['EFTPOS', '10.50']]),
      ).toEqual({ ...WHOLE, items });
  });
});

describe('the date', () => {
  const dated = (row: Row, ...others: Row[]): Row[] => [
    row,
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
    '14th May 2026',
    'May 14th, 2026',
    '14/05/2026',
    '14.5.2026',
    '14-05-2026',
    'Date: 14/05/2026 12:31',
    '12:31 May 14, 2026',
    '14 May 26 0926',
    '14 May 26 2130',
    '14 May 26 10 am',
    '14 May 26 10-11 am',
    '14 May 26 Till 3',
  ])('[LEDGER-508.3] reads %s', (text) => {
    expect(read(dated(text))).toEqual({ ...WHOLE, date: '2026-05-14' });
  });

  test.each([
    '14 May 26 2015',
    '14 May 26, 1930',
    '14MAY26 2000',
    'Table 12 May 14, 2026',
    'June 14 May 26',
    'Order 14 May 26',
  ])(
    '[LEDGER-508.3] reads no date from %s, which can be two, unless another says which',
    (text) => {
      expect(read(dated(text))).toEqual(WHOLE);
      expect(read(dated(text, '2026-05-14'))).toEqual({
        ...WHOLE,
        date: '2026-05-14',
      });
    },
  );

  test.each([
    ['4 May 2026', '2026-05-04'],
    ['May 4, 2026', '2026-05-04'],
    ['4/4/2026', '2026-04-04'],
    ['29/02/2024', '2024-02-29'],
    ['14 May 00', '2000-05-14'],
    ['14 Sept 2026', '2026-09-14'],
    ['May 14, 24', '2024-05-14'],
    ['14 May 24 10:15', '2024-05-14'],
    ['14 May 25 Till 3', '2025-05-14'],
  ])('[LEDGER-508.3] reads %s as %s', (text, date) => {
    expect(read(dated(text))).toEqual({ ...WHOLE, date });
  });

  test.each([
    ['31/02/2026', '28/02/2026', '2026-02-28'],
    ['29/02/2025', '29/02/2024', '2024-02-29'],
    ['31 June 2026', '30 June 2026', '2026-06-30'],
    ['2026-02-30', '2026-02-20', '2026-02-20'],
    ['14 May 12:31', '14 May 2026 12:31', '2026-05-14'],
    ['14/05 12:31', '14/05/2026 12:31', '2026-05-14'],
    ['14 May 9.26 am', '14 May 2026 9.26 am', '2026-05-14'],
    ['14 May 12.31 pm', '14 May 2026 12.31 pm', '2026-05-14'],
    ['14 May - 20 May', '14 May 2026', '2026-05-14'],
    ['14 May - 28 May', '14 May 2026 - 28 May', '2026-05-14'],
    ['14 May 10 am', '14 May 2026 10 am', '2026-05-14'],
    ['May 14, 12 noon', 'May 14, 2026 12 noon', '2026-05-14'],
    ['May 14 10 - 11', 'May 14 2026 10 - 11', '2026-05-14'],
    ['14 May 10 - 11:30', '14 May 2026 10 - 11:30', '2026-05-14'],
    ['14 May 24 Till 3', '14 May 2024 Till 3', '2024-05-14'],
    ['May 14 - 28', 'May-14-26', '2026-05-14'],
    ['May 14 - 28, 2026', 'May 14, 2026', '2026-05-14'],
    ['May 3 - May 16', 'June 3 May 2026', '2026-05-03'],
    ['May 14 May 28 10:15', 'May 14 2026 10:15', '2026-05-14'],
    ['Billing May 14 - Jun 13', 'Billing Jun 13, 2026', '2026-06-13'],
    ['May 14 - May 28, 2026', 'May 28, 2026', '2026-05-28'],
    ['May 14, 2026 - May 28, 2026', 'May 28, 2026', '2026-05-28'],
    ['Table 5 May 26 10 am', 'Order 14 May 2026 10 am', '2026-05-14'],
    ['14 May 9 30 am', 'May 14 26 am', '2026-05-14'],
    ['May 10 30 am', 'May 10 30', '2030-05-10'],
    ['14 May 9 30', 'May 9 26', '2026-05-09'],
    ['14 May 9,45', '14 May 26 9,45', '2026-05-14'],
    ['12 Marks 2026', '12 Mar 2026', '2026-03-12'],
    ['Marsh 14, 2026', 'March 14, 2026', '2026-03-14'],
  ])(
    '[LEDGER-508.3] does not read %s, which is no whole date or no day that exists, and reads %s',
    (missing, real, date) => {
      expect(read(dated(missing))).toEqual(WHOLE);
      expect(read(dated(real))).toEqual({ ...WHOLE, date });
    },
  );

  test('[LEDGER-508.3] takes no share, stretch of time or count for the year', () => {
    const words = '% off day days min mins minutes point points pts item items';
    const dates = (year: string) =>
      words
        .split(' ')
        .map((word) => [word, read(dated(`14 May${year} 30 ${word}`)).date]);
    expect(dates('')).toEqual(
      words.split(' ').map((word) => [word, undefined]),
    );
    expect(dates(' 2026')).toEqual(
      words.split(' ').map((word) => [word, '2026-05-14']),
    );
  });

  test.each([
    'Table',
    'Till',
    'Register',
    'Reg',
    'Terminal',
    'Lane',
    'Order',
    'No.',
    'Number',
    '#',
  ])('[LEDGER-508.3] takes the number behind %s for no sure day', (word) => {
    expect(read(dated(`${word} 5 May 26`))).toEqual(WHOLE);
    expect(read(dated(`${word} 5 May 9 26`))).toEqual({
      ...WHOLE,
      date: '2026-05-09',
    });
    expect(read(dated(`${word} 5 14 May 26`))).toEqual({
      ...WHOLE,
      date: '2026-05-14',
    });
  });

  test('[LEDGER-508.3] looks on the whole row for what stands behind the year', () => {
    expect(read(dated(['May 3 - May 28', '2026']))).toEqual(WHOLE);
    expect(read(dated(['May 9 30', 'am']))).toEqual(WHOLE);
    expect(read(dated(['June 3', '14 May 26']))).toEqual({
      ...WHOLE,
      date: '2026-05-14',
    });
    expect(read(dated(['14 May 10', 'am']))).toEqual(WHOLE);
    expect(read(dated(['14 May 24', 'Till 3']))).toEqual(WHOLE);
    expect(read(dated(['14 May 24', '10:15']))).toEqual({
      ...WHOLE,
      date: '2024-05-14',
    });
  });

  test('[LEDGER-508.3] reads two dates when another year stands further on in the row', () => {
    const reading = { ...WHOLE, date: '2024-05-14' };
    expect(read(dated('14 May 24 - 28 May 24'))).toEqual(WHOLE);
    expect(read(dated(['14 May 24', '28 May 24']))).toEqual(WHOLE);
    expect(read(dated(['May 14, 26', 'May 28, 26']))).toEqual(WHOLE);
    expect(read(dated('14 May 24 - 14 May 24'))).toEqual(reading);
    expect(read(dated('14 May 24 2015'))).toEqual(WHOLE);
    expect(read(dated('14 May 24 2015', '2024-05-14'))).toEqual(reading);
  });

  test("[LEDGER-508.3] keeps the receipt's own date beside the hour of another day", () => {
    const rows = (text: string) => [...dated('12/05/2026', ABN), text];
    expect(read(rows('Pick up Thu 14 May 10 am'))).toEqual({
      ...WHOLE,
      date: '2026-05-12',
    });
    expect(read(rows('Pick up Thu 14 May 2026 10 am'))).toEqual(WHOLE);
  });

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
    '[LEDGER-508.3] knows %s, whole and by its first three letters',
    (month, date) => {
      const reading = { ...WHOLE, date };
      expect(read(dated(`14 ${month} 2026`))).toEqual(reading);
      expect(read(dated(`14 ${month.slice(0, 3)} 2026`))).toEqual(reading);
    },
  );

  test.each(['31/12/2099', '31 Dec 99'])(
    '[LEDGER-508.3] returns a date to come, %s, as it is printed',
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

  test('[LEDGER-509.1] takes a sign of the day first from above the date and from another page', () => {
    const rows = dated('03/04/2026');
    const reading = { ...WHOLE, date: '2026-04-03' };
    expect(read([ABN, ...rows])).toEqual(reading);
    expect(readReceipt([photo(rows), photo([ABN])], 'AUD')).toEqual(reading);
    expect(readReceipt([photo(rows), photo(['Thank You'])], 'AUD')).toEqual(
      WHOLE,
    );
  });

  test.each([
    ['Date (DD/MM/YYYY)', '03/04/2026', '2026-04-03'],
    ['Date (MM/DD/YYYY)', '03/04/2026', '2026-03-04'],
    ['DATE MM/DD/YY', '03/04/26', '2026-03-04'],
    ['Date (YY/MM/DD)', '26/03/04', '2026-03-04'],
  ])(
    '[LEDGER-509.1] reads a date in the order it prints, "%s %s", whatever else is a sign of the order',
    (order, text, date) => {
      expect(read(dated(`${order} ${text}`))).toEqual({ ...WHOLE, date });
      expect(read(dated(`${order} ${text}`, ABN))).toEqual({ ...WHOLE, date });
      expect(read(dated(`Date ${text}`))).toEqual(WHOLE);
    },
  );

  test.each([
    ['beside HST', ['Prices include GST', 'HST 000000000'], 'AUD'],
    ['beside PST', ['Prices include GST', 'PST 000000000'], 'AUD'],
    ['beside QST', ['Prices include GST', 'QST 000000000'], 'AUD'],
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
    ['14/05/14', '2014-05-14'],
  ])(
    '[LEDGER-509.1] reads %s, which only one day fits, with or without a sign of the order',
    (text, date) => {
      expect(read(dated(text))).toEqual({ ...WHOLE, date });
      expect(read(dated(text, ABN))).toEqual({ ...WHOLE, date });
    },
  );

  test.each([
    'Return by 14/06/2026',
    'Returns to 14/06/2026',
    'Refund by 14/06/2026',
    'Refunds to 14/06/2026',
    'Exchange by 14/06/2026',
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
    'Reprint 14/06/2026',
    'Reprinted 14/06/2026',
    'Delivery 14/06/2026',
    'Booking 14/06/2026',
    'Points expire 14/06/2026',
    'Member since 14/06/2026',
    'Warranty to 14/06/2026',
    'Use by 14/06/2026',
    'Pay by 14/06/2026',
    'Collect by 14/06/2026',
    'Payment Due 14/06/2026',
  ])('[LEDGER-510.1] does not take the date of "%s"', (text) => {
    const [, words, other] = /^(.*) (\S+)$/.exec(text)!;
    const reading = { ...WHOLE, date: '2026-05-14' };
    for (const rows of [[text], [words, other]]) {
      expect(read(dated('14/05/2026', ...rows))).toEqual(reading);
      expect(read(dated(rows[0], ...rows.slice(1)))).toEqual(WHOLE);
    }
    // Its own row has a date, so the row below it is about something else.
    expect(read(dated(text, '14/05/2026'))).toEqual(reading);
  });

  test.each<[string, Row[]]>([
    ['Amount Due', [['Amount Due', '10.50']]],
    ['Total Due (incl. GST)', [['Total Due (incl. GST)', '10.50']]],
    [
      'Change Due',
      [
        ['Total', '10.50'],
        ['Cash', '20.00'],
        ['Change Due', '9.50'],
      ],
    ],
    ['Pay by card', [['Total', '10.50'], 'Pay by card']],
    [
      'Family owned since 1985',
      [['Total', '10.50'], 'Family owned since 1985'],
    ],
  ])('[LEDGER-510.1] takes the date right below %s', (_, rows) => {
    const date = '14/05/2026';
    expect(read([...BOUGHT, ...rows, date])).toEqual({
      ...WHOLE,
      date: '2026-05-14',
    });
    expect(read([...BOUGHT, ...rows, 'Payment Due', date])).toEqual(WHOLE);
  });

  test('[LEDGER-510.1] does not take a date on the row of what is due', () => {
    const rows = (label: string): Row[] => [
      `${label} 14/06/2026`,
      ...BOUGHT,
      ['Total', '10.50'],
    ];
    expect(read(rows('Amount Due'))).toEqual(WHOLE);
    expect(read(rows('Amount'))).toEqual({ ...WHOLE, date: '2026-06-14' });
  });

  test('[LEDGER-510.1] reads no date when two different ones could be it, and one that is printed twice', () => {
    expect(read([...dated('14/05/2026'), '15/05/2026'])).toEqual(WHOLE);
    expect(read(dated('14/05/2026 15/05/2026'))).toEqual(WHOLE);
    expect(read([...dated('14/05/2026'), '14 May 2026'])).toEqual({
      ...WHOLE,
      date: '2026-05-14',
    });
  });

  // Nothing prints the order of 03/04/2026, but another date can say which day it is.
  test.each([
    ['14/05/2026', undefined],
    ['5 April 2026', undefined],
    ['04/03/2026', undefined],
    ['3 April 2026', '2026-04-03'],
    ['2026-03-04', '2026-03-04'],
  ])(
    '[LEDGER-510.1] reads 03/04/2026 and %s as two dates, or as the one that both can be',
    (other, date) => {
      const reading = date === undefined ? WHOLE : { ...WHOLE, date };
      expect(read([...dated('03/04/2026'), other])).toEqual(reading);
      expect(read([...dated(other), '03/04/2026'])).toEqual(reading);
    },
  );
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
    [
      'in a web address and in front of the house number, the state and the postcode',
      ['Harbour Deli'],
      [
        'Harbour Deli 12 Quay St, Northcote VIC 3070',
        'www.harbourdeli.example',
      ],
    ],
    ['in an email address', ['Harbour Deli', 'hello@harbourdeli.example'], []],
    [
      'below lines that a number ends or that have a colon',
      ['Shop 12', 'Staff: Ana', 'Harbour Deli'],
      ['Shop 12', 'Staff: Ana', 'Harbour Deli'],
    ],
    [
      'below other lines',
      ['Tax Invoice', 'Fresh every day', 'Harbour Deli'],
      ['Tax Invoice', 'Harbour Deli'],
    ],
    [
      'before another that is printed again too',
      ['Harbour Deli', 'Quayside Centre'],
      ['Quayside Centre', 'Harbour Deli'],
    ],
  ])(
    '[LEDGER-511.1] returns the name that is printed again %s, as its first line prints it',
    (_, above, below) => {
      expect(read(headed(above, below))).toEqual(AT_HARBOUR);
    },
  );

  test.each(['5 Quays Deli', 'Total Garden', 'Cash Corner', 'Sale & Pepper'])(
    '[LEDGER-511.1] returns the name %s, which a number begins or which has the label of an amount in it',
    (name) => {
      expect(read(headed([name], [name]))).toEqual({ ...WHOLE, store: name });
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
    [
      'a suburb behind the name of a store and the house number',
      ['Northcote'],
      ['Harbour Deli 12 Quay St, Northcote VIC 3070', 'Northcote'],
    ],
    [
      'a suburb whose postcode stands in front of the house number',
      ['Northcote'],
      ['Northcote VIC 3070, 12 Quay St', 'Northcote'],
    ],
    [
      'a suburb behind a number that is no house number on a street',
      ['Northcote'],
      ['Shop 5, Quayside Centre, Northcote VIC 3070', 'Northcote'],
    ],
    [
      'a name that is printed again only in front of the address',
      ['Harbour Deli'],
      ['Harbour Deli 12 Quay St, Northcote VIC 3070'],
    ],
    ...[
      '12 Quay St',
      '12 Quay Street',
      '5 Pine Rd',
      '5 Pine Road',
      'Shop 3, 5 Pine Ave',
      '5 Pine Avenue',
      '5 Pine Drive',
      '5 Pine Lane',
      '5 Pine Highway',
    ].map((text): [string, Row[], Row[]] => [
      `the address ${text}`,
      [text],
      [text],
    ]),
    ...[
      'NSW 2000',
      'QLD 4000',
      'SA 5000',
      'WA 6000',
      'TAS 7000',
      'ACT 2600',
      'NT 0800',
    ].map((state): [string, Row[], Row[]] => [
      `a suburb that stands before ${state}`,
      ['Northcote', `Northcote ${state}`],
      [],
    ]),
    [
      'a phone number',
      ['Ph 03 0000 0000 all day'],
      ['Ph 03 0000 0000 all day'],
    ],
    ['an ABN', ['ABN 00 000 000 000 AU'], ['ABN 00 000 000 000 AU']],
    ['Tax Invoice', ['Tax Invoice'], ['TAX INVOICE']],
    ['TAX INVOICE', ['TAX INVOICE'], ['TAX INVOICE']],
    ['Receipt', ['Receipt'], ['Receipt']],
    ['Welcome', ['Welcome'], ['Welcome']],
    ['Thank You', ['Thank You'], ['Thank You']],
    ['Customer Copy', ['Customer Copy'], ['Customer Copy']],
    ['Order', ['Order for Ana'], ['Order for Ana']],
    ['Table', ['Table by the bar'], ['Table by the bar']],
    ['Served by', ['Served by Ana'], ['Served by Ana']],
    ['Dine In', ['Dine In'], ['Dine In']],
    ['Eat In', ['EAT IN'], ['EAT IN']],
    ['Take Away', ['TAKE AWAY'], ['TAKE AWAY']],
    ['Take Out', ['Take Out'], ['Take Out']],
    ['Pick Up', ['Pick Up'], ['Pick Up']],
    ['a line that a number ends', ['Operator 5'], ['Operator 5']],
    ['a line with a colon', ['Staff: Ana'], ['Staff: Ana']],
    ['Sale', ['Sale'], ['Sale']],
    ['Purchase', ['Purchase'], ['PURCHASE']],
    ['Cash', ['Cash'], ['Cash']],
    ['Change', ['Change'], ['Change']],
    ['Delivery', ['Delivery'], ['Delivery']],
    ['Points', ['Points'], ['POINTS']],
    ['Balance', ['Balance'], ['Balance']],
    ['Approved', ['Approved'], ['Approved']],
    ['Prices include GST', ['Prices include GST'], ['Prices include GST']],
    ['Open 7 days', ['Open 7 days'], ['Open 7 days']],
    ...[
      'Cardholder Copy',
      'Copy',
      'Duplicate',
      'Reprint',
      'Declined',
      'Thanks',
      'No signature required',
      'HST',
      'Cash Tendered',
      'Change Due',
      'Payment',
      'Debit',
      'Credit',
      'Phone',
      'Tel',
      'Time',
      'GST Summary',
    ].map((line): [string, Row[], Row[]] => [line, [line], [line]]),
    ['Service Charge', ['Service Charge', 'Service Charge'], []],
    ['a kind of card', ['Visa Debit'], ['Visa Debit']],
    ['EFTPOS', ['EFTPOS'], ['EFTPOS']],
    ['Mastercard', ['Mastercard'], ['MASTERCARD']],
    ['Debit Card', ['Debit Card'], ['Debit Card']],
    ['a time', ['12:31 pm'], ['12:31 pm']],
    ['an amount', ['Up to AUD 10.50 A'], ['Up to AUD 10.50 A']],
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
      ['Item returns need this slip', 'GST included', 'Total items 2'],
    ],
  ])('[LEDGER-511.1] does not return %s', (_, above, below) => {
    expect(read(headed(above, below))).toEqual(WHOLE);
    expect(
      read(headed([...above, 'Harbour Deli'], [...below, 'Harbour Deli'])),
    ).toEqual(AT_HARBOUR);
  });

  test.each([
    '14/05/2026',
    '2026-05-14',
    '14 May 2026',
    'Thu 14 May 2026 12:31',
  ])(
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
    const tote: Row = ['Harbour Deli Tote Bag', '4.00'];
    const bag = { name: 'Harbour Deli Tote Bag', amountMinor: 400 };
    const other: Row = ['Soup', '6.50'];
    for (const [bought, items] of [
      [
        [tote, other],
        [bag, soup],
      ],
      [
        [other, tote],
        [soup, bag],
      ],
    ] as const) {
      const rows: Row[] = ['Harbour Deli', ...bought, ['Total', '10.50']];
      expect(read(rows)).toEqual({ ...WHOLE, items });
      expect(read([...rows, 'Harbour Deli'])).toEqual({
        ...AT_HARBOUR,
        items,
      });
    }
  });

  test('[LEDGER-511.1] does not return an item that was taken back when no other item was read', () => {
    const rows: Row[] = [
      'Harbour Deli',
      ['Soup', '6.50'],
      ['Soup', '-6.50'],
      ['Total', '4.00'],
    ];
    const reading = { ...NOTHING, totalMinor: 400 };
    expect(read(rows)).toEqual(reading);
    expect(read([...rows, 'Harbour Deli'])).toEqual({
      ...reading,
      store: 'Harbour Deli',
    });
  });

  test('[LEDGER-511.1] does not return a line with an amount beside it, printed above the items', () => {
    const rows = (amount: string): Row[] => [
      ['Harbour Rewards', amount],
      ...BOUGHT,
      ['Total', '10.50'],
      'Harbour Rewards',
    ];
    expect(read(rows('-2.00')).totalMinor).toBe(1050);
    expect(read(rows('-2.00')).store).toBeUndefined();
    expect(read(rows(''))).toEqual({ ...WHOLE, store: 'Harbour Rewards' });
  });

  test('[LEDGER-511.1] returns the store of a receipt without items, from above its total', () => {
    const slip = (last: string) =>
      read(['Harbour Deli', ['Total', '10.50'], last]);
    expect(slip('Harbour Deli')).toEqual({
      ...NOTHING,
      totalMinor: 1050,
      store: 'Harbour Deli',
    });
    expect(slip('Come back soon')).toEqual({ ...NOTHING, totalMinor: 1050 });
  });
});

describe('the items', () => {
  test.each<[string, Row[]]>([
    [
      'the subtotal',
      [
        ['Subtotal', '10.50'],
        ['Loyalty Bonus', '3.00'],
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
    ['a card payment without a total', [['EFTPOS', '10.50']]],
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
    expect(read([...BOUGHT, ['You Saved', '1.00']])).toEqual(NOTHING);
    expect(read([...BOUGHT, '2 Items'])).toEqual(NO_TOTAL);
  });

  test.each<[string, Row]>([
    ['a barcode', ['9300000000017 Soup', '6.50']],
    ['an item number', ['12345 Soup', '6.50']],
    ['a mark before it', ['*Soup', '6.50']],
    ['marks around it', ['# Soup ^', '6.50']],
    ['several marks at once', ['*# Soup ^*', '6.50']],
    ['a count', ['2 x Soup', '6.50']],
    ['all of these together', ['* 12345 2 x Soup ^', '6.50']],
  ])('[LEDGER-512.1] leaves %s out of the name', (_, row) => {
    const rows: Row[] = [row, ['Rye Bread', '4.00'], ['Total', '10.50']];
    expect(read(rows)).toEqual(WHOLE);
    expect(readReceipt([pdf(rows)], 'AUD')).toEqual(WHOLE);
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
    'HAIR GEL',
    'PEN',
    "M&M's 180g",
    'Beer 6 x 330ml',
    'Sunscreen SPF 50+',
    '2 Mars 50g',
    '10 Aprons 2 ply',
    'Tyre 205/55/16',
    'Reduced Fat Milk',
    'Ball Point Pen',
    'Energy Saving Lamp',
    '1/2 Chicken',
    'Total 400g',
  ])('[LEDGER-512.1] returns an item named %s', (name) => {
    const rows: Row[] = [
      ['Soup', '6.50'],
      [name, '4.00'],
      ['Total', '10.50'],
    ];
    const reading = { ...WHOLE, items: [soup, { name, amountMinor: 400 }] };
    expect(read(rows)).toEqual(reading);
    expect(readReceipt([pdf(rows)], 'AUD')).toEqual(reading);
  });

  test('[LEDGER-512.1] leaves the count out of a name that begins with a number', () => {
    const rows: Row[] = [
      ['Soup', '6.50'],
      ['2 x 7UP', '4.00'],
      ['Total', '10.50'],
    ];
    const items = [soup, { name: '7UP', amountMinor: 400 }];
    expect(read(rows)).toEqual({ ...WHOLE, items });
    expect(readReceipt([pdf(rows)], 'AUD')).toEqual({ ...WHOLE, items });
  });

  test('[LEDGER-512.1] returns the name above a row with an amount only once', () => {
    const rows = (total: string): Row[] => [
      ['Soup', '6.50'],
      'Rye Bread',
      ['2 @ 2.00', '4.00'],
      ['Total', total],
    ];
    expect(read(rows('10.50'))).toEqual(WHOLE);
    expect(read(rows('11.50'))).toEqual({
      ...WHOLE,
      totalMinor: 1150,
      differenceMinor: -100,
    });
  });

  test('[LEDGER-512.1] takes the name from the row above when the row with the amount prints none', () => {
    expect(
      read([
        'Soup',
        ['9300000000017', '6.50'],
        'Rye Bread',
        ['', '4.00'],
        ['Total', '10.50'],
      ]),
    ).toEqual(WHOLE);
  });

  test('[LEDGER-512.1] does not take the name from a row above that has its own amount', () => {
    expect(
      read([
        ['Soup', '6.50'],
        ['9300000000017', '4.00'],
        ['Total', '10.50'],
      ]),
    ).toEqual({ ...WHOLE, items: [soup, { amountMinor: 400 }] });
  });

  test('[LEDGER-512.1] takes a line above the first item as its name only when the row with the amount prints more than that', () => {
    const rows = (first: string): Row[] => [
      'Soup',
      [first, '6.50'],
      ['Rye Bread', '4.00'],
      ['Total', '10.50'],
    ];
    expect(read(rows(''))).toEqual({
      ...WHOLE,
      items: [{ amountMinor: 650 }, bread],
    });
    expect(read(rows('9300000000017'))).toEqual(WHOLE);
  });

  test.each<[string, Row, object]>([
    ['costs nothing', ['Extra Toast', '0.00'], {}],
    ['says what was saved', ['You Saved', '1.20'], {}],
    ['says what a price was reduced by', ['Price reduced by', '1.00'], {}],
    ['says what points were earned', ['Points Earned', '9.00'], {}],
    ['says Cash', ['Cash', '20.00'], {}],
    ['says Change', ['Change', '9.50'], {}],
    ['says Void, without a minus sign', ['Void', '3.00'], {}],
    ['says how much tax is included', ['GST included', '0.95'], {}],
    ['is the title of a tax invoice', ['Tax Invoice', '3.00'], {}],
    ['says that a card was declined', 'Declined', {}],
    ['tells the time', ['Time', '12.31'], {}],
    ['prints a time after a name', ['Candle', '12.31 pm'], {}],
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
    // Here an item without its amount would come back.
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
      const pages = (total: string) =>
        [
          [first, ...BOUGHT],
          [
            ['Item', 'Price'],
            ['Mineral Water', '3.00'],
            ['Total', total],
          ],
        ].map((rows) => photo(rows));
      const reading = {
        ...WHOLE,
        totalMinor: 1350,
        items: [soup, bread, water],
      };
      expect(readReceipt(pages('13.50'), 'AUD')).toEqual(reading);
      expect(readReceipt(pages('14.50'), 'AUD')).toEqual({
        ...reading,
        totalMinor: 1450,
        differenceMinor: -100,
      });
    },
  );

  test.each(['Amount', 'Sale', 'Purchase'])(
    "[LEDGER-512.1] returns no item from a card's slip with a tip, which starts from %s",
    (label) => {
      const slip: Row[] = [
        [label, '11.34'],
        ['Tip', '2.00'],
        ['Total', '13.34'],
      ];
      for (const rows of [slip, ['Merchant Copy', ...slip]])
        expect(read(rows)).toEqual({
          totalMinor: 1334,
          items: [],
          adjustments: [{ name: 'Tip', amountMinor: 200 }],
        });
    },
  );

  test('[LEDGER-512.1] returns every item in order, however many there are', () => {
    const names = Array.from({ length: 160 }, (_, index) => `Bead ${index}`);
    const rows = names.map((name): Row => [name, '0.10']);
    const last = [...rows.slice(120), ['Total', '16.00'] as Row];
    for (const pages of [
      [rows.slice(0, 40), rows.slice(40, 80), rows.slice(80, 120), last],
      [rows.slice(0, 120), last],
    ])
      expect(
        readReceipt(
          pages.map((page) => photo(page)),
          'AUD',
        ),
      ).toEqual({
        totalMinor: 1600,
        items: names.map((name) => ({ name, amountMinor: 10 })),
        adjustments: [],
        differenceMinor: 0,
      });
  });

  test('[LEDGER-512.1] returns a name without its amount, unless everything else comes to the total', () => {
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
    expect(read([...rows, '3 Items'])).toEqual({
      items: [soup, { name: 'Mineral Water' }, bread],
      adjustments: [],
    });
    expect(read([...rows, ['Total', '10.50']])).toEqual(WHOLE);
    expect(
      read([...rows, ['Weekend Surcharge', '1.00'], ['Total', '11.50']]),
    ).toEqual({
      ...WHOLE,
      totalMinor: 1150,
      adjustments: [{ name: 'Weekend Surcharge', amountMinor: 100 }],
    });
  });

  test('[LEDGER-512.1] returns an amount without its name, whether it all adds up or not', () => {
    const rows: Row[] = [
      ['Soup', '6.50'],
      ['', '3.00'],
      ['Rye Bread', '4.00'],
    ];
    const reading = {
      totalMinor: 1350,
      items: [soup, { amountMinor: 300 }, bread],
      adjustments: [],
      differenceMinor: 0,
    };
    expect(read([...rows, ['Total', '13.50']])).toEqual(reading);
    expect(read([...rows, ['Total', '14.50']])).toEqual({
      ...reading,
      totalMinor: 1450,
      differenceMinor: -100,
    });
  });

  test.each(['Dine In', 'Takeaway', 'Fresh every day'])(
    '[LEDGER-512.1] does not return a line above the first item, %s',
    (line) => {
      expect(read([line, ['Soup', '6.50'], ['Total', '10.50']])).toEqual({
        totalMinor: 1050,
        items: [soup],
        adjustments: [],
        differenceMinor: -400,
      });
    },
  );

  test.each<[string, Row[]]>([
    ['on the row below', [['Honey', '2.70'], '2 @ $1.35 EACH']],
    ['on the row with the amount', ['Honey', ['Qty 2 @ $1.35 each', '2.70']]],
    ['in columns', [['Honey', at(0.6, '2'), at(0.75, '1.35'), '2.70']]],
    [
      'on a second line, after the item number',
      ['Honey', ['1234567', at(0.45, '2x'), at(0.65, '1.35'), '2.70']],
    ],
    [
      'in columns below the name',
      ['Honey', [at(0.45, '2'), at(0.65, 'EACH'), '2.70']],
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
    '[LEDGER-513.1] returns what the row charged when the count or the weight and the price of one are printed %s',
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
    ['in columns', [['Honey', at(0.6, '2'), at(0.75, '1.35'), '2.60']]],
    ['on a row of their own', [['Honey', '2.60'], '2 @ $1.35 EACH']],
  ])(
    '[LEDGER-513.1] returns what the row charged when the count and the price of one, printed %s, come to another amount',
    (_, honey) => {
      expect(read([['Soup', '6.50'], ...honey, ['Total', '9.10']])).toEqual({
        totalMinor: 910,
        items: [soup, { name: 'Honey', amountMinor: 260 }],
        adjustments: [],
        differenceMinor: 0,
      });
    },
  );

  test('[LEDGER-513.1] does not return the price of a kilogram, printed where the amounts stand', () => {
    const rows = (honey: Row): Row[] => [
      ['Soup', '6.50'],
      honey,
      ['Total', '11.90'],
    ];
    const honey = { name: expect.stringMatching(/^Honey/) };
    expect(read(rows(['Honey', '$5.40/kg']))).toEqual({
      totalMinor: 1190,
      items: [soup, honey],
      adjustments: [],
      differenceMinor: -540,
    });
    expect(read(rows(['Honey', '$5.40']))).toEqual({
      totalMinor: 1190,
      items: [soup, { ...honey, amountMinor: 540 }],
      adjustments: [],
      differenceMinor: 0,
    });
  });

  test.each<[string, Row[]]>([
    ['in columns', [['Honey', at(0.6, '2'), at(0.75, '1.35'), '']]],
    [
      'in columns beside a part of it',
      [['Honey', at(0.6, '2'), at(0.75, '1.35'), '2.7O']],
    ],
    ['on a row of their own', ['Honey', '2 @ $1.35 EACH']],
  ])(
    '[LEDGER-513.1] does not return the price of one, printed %s, for an amount that was not read',
    (_, honey) => {
      const reading = (total: string) =>
        read([
          ['Soup', '6.50'],
          ...honey,
          ['Rye Bread', '4.00'],
          ['Total', total],
        ]);
      const unread = {
        totalMinor: 1320,
        items: [soup, { name: 'Honey' }, bread],
        adjustments: [],
        differenceMinor: -270,
      };
      expect(reading('13.20')).toEqual(unread);
      // With the price of one they would come to it.
      expect(reading('11.85')).toEqual({
        ...unread,
        totalMinor: 1185,
        differenceMinor: -135,
      });
    },
  );

  test.each<[string, string[]]>([
    ['was not read whole', ['Honey 2 1.35 2.7O']],
    ['is in another currency', ['Honey 2 1.35 €2.70']],
    ['is missing', ['Honey', '1.35 X 2']],
  ])(
    "[LEDGER-513.1] returns no amount from a PDF's own text when the last one of a row %s",
    (_, honey) => {
      const amounts = (...rows: string[]) => {
        const { items, ...others } = readReceipt(
          [pdf(['Soup $6.50', ...rows, 'Rye Bread $4.00', 'Total $13.20'])],
          'AUD',
        );
        return [
          items.map(({ amountMinor }) => amountMinor),
          others.differenceMinor,
        ];
      };
      expect(amounts(...honey)).toEqual([[650, undefined, 400], -270]);
      expect(amounts('Honey 2 x 1.35 2.70')).toEqual([[650, 270, 400], 0]);
    },
  );

  test("[LEDGER-513.1] leaves the count and the price of one out of a name in a PDF's own text", () => {
    const rows = ['Soup 6.50', 'Honey 2 x 1.35 2.70', 'Total 9.20'];
    expect(readReceipt([pdf(rows)], 'AUD').items).toEqual([
      soup,
      { name: 'Honey', amountMinor: 270 },
    ]);
  });

  test.each([0.4, -0.4])(
    '[LEDGER-513.1] does not return the price of one when the amounts of paper bent by %s of a row were not read',
    (off) => {
      const rows = (bread: string): Row[] => [
        'Harbour Deli',
        ['Honey', at(0.5, '2'), at(0.7, '1.35'), '2.70'],
        ['Rye Bread', at(0.5, '2'), at(0.7, '4.10'), bread],
        ['Candle', at(0.5, '3'), at(0.7, '2.20'), '6.60'],
        ['Total', '17.50'],
      ];
      const bent = (bread: string) =>
        readReceipt([photo(rows(bread), { lean: 0, bend: off * 0.03 })], 'AUD');
      expect(bent('8.20')).toMatchObject({
        totalMinor: 1750,
        differenceMinor: 0,
      });
      expect(bent('')).toEqual(NOTHING);
    },
  );

  const bought = (name: string, amountMinor: number) => ({ name, amountMinor });

  test.each([
    'Bakery Deal',
    'WEEKLY SPECIAL',
    'Promo',
    'Promotion',
    'Discount',
    'Void',
  ])(
    '[LEDGER-514.1] takes money off the last item above it for a row that says %s',
    (name) => {
      expect(read([...BOUGHT, [name, '-1.00'], ['Total', '9.50']])).toEqual({
        ...WHOLE,
        totalMinor: 950,
        items: [soup, bought('Rye Bread', 300)],
      });
      // Where the items have ended, it is off everything.
      expect(read([...ENDED, [name, '-1.00'], ['Total', '9.50']])).toEqual({
        ...WHOLE,
        totalMinor: 950,
        adjustments: [bought(name, -100)],
      });
    },
  );

  test.each<[string, Row[], number, ReturnType<typeof bought>[]]>([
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
      'the item it names, whatever else it says',
      [...BOUGHT, ['Member 10% off Soup', '-0.65'], ['Total', '9.85']],
      985,
      [bought('Soup', 585), bread],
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
      'the last one of two items with the name it prints',
      [
        ['Soup', '6.50'],
        ['Rye Bread', '4.00'],
        ['Soup', '5.00'],
        ['Olive Oil', '8.00'],
        ['Soup', '-1.00'],
        ['Total', '22.50'],
      ],
      2250,
      [soup, bread, bought('Soup', 400), bought('Olive Oil', 800)],
    ],
    [
      'one of two items that are the same, and leaves that one out',
      [
        ['Soup', '6.50'],
        ['Bagels', '6.00'],
        ['Bagels', '6.00'],
        'Cancelled',
        ['Bagels', '-6.00'],
        ['Total', '12.50'],
      ],
      1250,
      [soup, bought('Bagels', 600)],
    ],
    [
      'the last item above it when it says Discount without a minus sign',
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

  test.each([
    'Mug',
    'Returned Mug',
    'Buy 2 and save',
    'Pick and Mix',
    'You Saved',
    'Voucher',
    '10% Discount',
    'Members 10% off',
    'Staff Discount',
    'Member Special',
  ])(
    '[LEDGER-514.1] does not take money off an item for a row that says %s',
    (name) => {
      const kettle = [bought('Kettle', 3000)];
      const rows = (said: string): Row[] => [
        ['Kettle', '30.00'],
        [said, '-12.00'],
        ['Total', '18.00'],
      ];
      expect(read(rows(name))).toEqual({
        totalMinor: 1800,
        items: kettle,
        adjustments: [bought(name, -1200)],
        differenceMinor: 0,
      });
      expect(read(rows(`${name} Kettle`))).toEqual({
        totalMinor: 1800,
        items: [bought('Kettle', 1800)],
        adjustments: [],
        differenceMinor: 0,
      });
    },
  );

  test.each(['Discount', 'Rye Bread'])(
    '[LEDGER-514.1] takes nothing off an item for %s when it is more than the item cost',
    (name) => {
      expect(read([...BOUGHT, [name, '-5.00'], ['Total', '5.50']])).toEqual({
        ...WHOLE,
        totalMinor: 550,
        adjustments: [bought(name, -500)],
      });
    },
  );

  test('[LEDGER-514.1] takes nothing off an item whose amount was not read, nor off the one above it', () => {
    const rows = (amount: string): Row[] => [
      ...BOUGHT,
      ['Olive Oil', amount],
      ['Void', '-4.00'],
      ['Total', '10.50'],
    ];
    expect(read(rows(''))).toEqual({
      ...WHOLE,
      items: [soup, bread, { name: 'Olive Oil' }],
      adjustments: [bought('Void', -400)],
      differenceMinor: -400,
    });
    expect(read(rows('4.00'))).toEqual(WHOLE);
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
      'a discount without a minus sign between the subtotal and the total',
      [
        ['Subtotal', '10.50'],
        ['Discount', '1.00'],
        ['Total', '9.50'],
      ],
      950,
      [bought('Discount', -100)],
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
      'all but the tax when they come to the total without it',
      [
        ['Subtotal', '10.50'],
        ['Voucher', '-2.00'],
        ['GST', '0.77'],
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
      'sales tax when the amount of the subtotal was not read',
      ['Subtotal', ['Sales Tax', '0.84'], ['Total', '11.34']],
      1134,
      [bought('Sales Tax', 84)],
    ],
    [
      'sales tax above the payment when the amount of the total was not read',
      ['Total', ['Sales Tax', '0.84'], ['EFTPOS', '11.34']],
      1134,
      [bought('Sales Tax', 84)],
    ],
    [
      'a surcharge above the payment when there is no total',
      ['2 Items', ['Weekend Surcharge', '1.05'], ['EFTPOS', '11.55']],
      1155,
      [bought('Weekend Surcharge', 105)],
    ],
    [
      'a tip between a card payment and the total, once',
      ['2 Items', ['EFTPOS', '10.50'], ['Tip', '1.00'], ['Total', '11.50']],
      1150,
      [bought('Tip', 100)],
    ],
    [
      'a surcharge between the count of items and the total',
      ['2 Items', ['Weekend Surcharge', '1.05'], ['Total', '11.55']],
      1155,
      [bought('Weekend Surcharge', 105)],
    ],
    ...[
      'Delivery Fee',
      'Service Fees',
      'Payment Fee',
      'Staff Tip',
      'Donation',
      'Loading',
    ].map((name): [string, Row[], number, ReturnType<typeof bought>[]] => [
      `${name} between the count of items and the total`,
      ['2 Items', [name, '1.05'], ['Total', '11.55']],
      1155,
      [bought(name, 105)],
    ]),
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
      'two amounts taken off, one after the other',
      [
        ['Returned Mug', '-1.00'],
        ['Rewards', '-1.50'],
        ['Total', '8.00'],
      ],
      800,
      [bought('Returned Mug', -100), bought('Rewards', -150)],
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

  test('[LEDGER-515.1] returns no adjustment from rows that do not come to the total', () => {
    const rows = (total: string): Row[] => [
      ...BOUGHT,
      ['Subtotal', '10.50'],
      ['Delivery', '5.00'],
      ['Total', total],
    ];
    expect(read(rows('12.00'))).toEqual({
      ...WHOLE,
      totalMinor: 1200,
      differenceMinor: -150,
    });
    expect(read(rows('15.50'))).toEqual({
      ...WHOLE,
      totalMinor: 1550,
      adjustments: [bought('Delivery', 500)],
    });
  });

  test.each<[string, Row[], Row[]]>([
    [
      'the tax below the subtotal',
      [
        ['Subtotal', '10.50'],
        ['Sales Tax', '0.84'],
        ['Total', '11.34'],
        'Tip',
        'Total',
      ],
      [
        ['Subtotal', '10.50'],
        ['Sales Tax', '0.84'],
        ['Total', '11.34'],
      ],
    ],
    [
      'a surcharge below the count of items',
      [
        '2 Items',
        ['Weekend Surcharge', '0.84'],
        ['Total', '11.34'],
        ['EFTPOS', '12.00'],
      ],
      [
        '2 Items',
        ['Weekend Surcharge', '0.84'],
        ['Total', '11.34'],
        ['EFTPOS', '11.34'],
      ],
    ],
    [
      'a surcharge above a total whose amount was not read',
      ['2 Items', ['Weekend Surcharge', '0.84'], 'Total'],
      ['2 Items', ['Weekend Surcharge', '0.84'], 'Total', ['EFTPOS', '11.34']],
    ],
  ])(
    '[LEDGER-515.1] returns %s only with a total that it leads to',
    (_, without, rows) => {
      expect(read([...BOUGHT, ...without])).toEqual(NO_TOTAL);
      const { totalMinor, differenceMinor, adjustments } = read([
        ...BOUGHT,
        ...rows,
      ]);
      expect({ totalMinor, differenceMinor }).toEqual({
        totalMinor: 1134,
        differenceMinor: 0,
      });
      expect(adjustments).toEqual([
        { name: expect.any(String), amountMinor: 84 },
      ]);
    },
  );

  test.each<[string, string, number]>([
    ['Tip', '1.00', 100],
    ['Tip 10%', '1.00', 100],
    ['Gratuity', '1.00', 100],
    ['Weekend Surcharge', '1.00', 100],
    ['Service Charge', '1.00', 100],
    ['Rounding', '0.02', 2],
    ['Rounding', '-0.01', -1],
    ['Members 10% off', '-1.00', -100],
    ['Voucher', '-1.00', -100],
    ['Coupon', '-1.00', -100],
    ['Staff Discount', '-1.00', -100],
    ['Returned Mug', '-1.00', -100],
    ['Mug Refund', '-1.00', -100],
  ])(
    '[LEDGER-515.1] returns %s, printed above the subtotal, as an adjustment and leaves the items',
    (name, text, amountMinor) => {
      const rows: Row[] = [...BOUGHT, [name, text], ['Subtotal', '10.50']];
      const adjustments = [bought(name, amountMinor)];
      expect(read(rows)).toEqual({ items: [soup, bread], adjustments });
      expect(read([...rows, ['Total', '10.50']])).toEqual({
        ...WHOLE,
        adjustments,
        differenceMinor: amountMinor,
      });
    },
  );

  test('[LEDGER-515.1] returns what is taken off above every item as adjustments', () => {
    expect(
      read([
        ['Bonus', '-2.00'],
        ['Rewards', '-1.00'],
        ...BOUGHT,
        ['Total', '7.50'],
      ]),
    ).toEqual({
      totalMinor: 750,
      items: [soup, bread],
      adjustments: [bought('Bonus', -200), bought('Rewards', -100)],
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

  test('[LEDGER-515.1] takes a fee below a payment for a charge, unless what was bought stands there', () => {
    const fee: Row = ['Card Fee', '0.16'];
    const paid: Row = ['EFTPOS', '10.50'];
    expect(read([...BOUGHT, paid, fee])).toEqual(NO_TOTAL);
    expect(read([...BOUGHT, paid])).toEqual(WHOLE);
    // A card's slip that is printed first.
    const parking = bought('Parking Fee', 400);
    const rows: Row[] = [
      ['Soup', '6.50'],
      ['Parking Fee', '4.00'],
    ];
    const total: Row = ['Total', '10.50'];
    expect(read([['Purchase', '10.50'], ...rows, total])).toEqual({
      ...WHOLE,
      items: [soup, parking],
    });
    expect(read([['Purchase', '10.50'], rows[1], rows[0], total])).toEqual({
      ...WHOLE,
      items: [parking, soup],
    });
  });

  test('[LEDGER-515.1] takes the title of a tax invoice for no tax', () => {
    const rows = (label: string): Row[] => [
      ...BOUGHT,
      [label, '0.84'],
      ['Total', '11.34'],
    ];
    expect(read(rows('Tax Invoice'))).toEqual({
      ...WHOLE,
      totalMinor: 1134,
      differenceMinor: -84,
    });
    expect(read(rows('Tax'))).toMatchObject({ differenceMinor: 0 });
    // On bent paper a refund's amount stands nearer to the title than to its own name.
    const bent = (heading: string) =>
      readReceipt(
        [
          photo(
            [
              'Harbour Deli',
              heading,
              ['Olive Oil', '-76.25'],
              ['Total', '76.25'],
              ['Refund to Visa', '76.25'],
              'Thank You',
            ],
            { lean: 0, bend: -0.018 },
          ),
        ],
        'AUD',
      );
    expect(bent('Tax Invoice')).toEqual(NOTHING);
    expect(bent('Open every day')).toEqual(NOTHING);
  });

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
      expect(read(rows('13.50'))).toEqual({
        ...WHOLE,
        totalMinor: 1350,
        differenceMinor: -300,
      });
    },
  );

  test.each<[string, Row[], number, number]>([
    ['between the count of items and the total', ['2 Items'], 1100, -50],
    ['between the subtotal and the total', [['Subtotal', '10.50']], 1100, -50],
  ])(
    '[LEDGER-515.1] never returns tax that is included, printed %s, though an item was not read and it would come to the total',
    (_, above, totalMinor, differenceMinor) => {
      for (const included of [
        'GST included',
        'Includes GST',
        'Incl. GST',
        'GST inc',
      ])
        expect(
          read([
            ...BOUGHT,
            'Mineral Water',
            ...above,
            [included, '0.50'],
            ['Total (incl GST)', '11.00'],
          ]),
        ).toEqual({
          totalMinor,
          items: [soup, bread, { name: 'Mineral Water' }],
          adjustments: [],
          differenceMinor,
        });
      expect(
        read([
          ...BOUGHT,
          'Mineral Water',
          ...above,
          ['Sales Tax', '0.50'],
          ['Total', '11.00'],
        ]),
      ).toEqual({
        ...WHOLE,
        totalMinor,
        adjustments: [bought('Sales Tax', 50)],
      });
    },
  );

  test.each([
    ['0 when they come to the total', '10.50', 1050, 0],
    ['below 0 when they come to less', '13.50', 1350, -300],
    ['below 0 when they come to a cent less', '10.51', 1051, -1],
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

  test.each([
    ['Weekend Surcharge', '1.00', '11.50', 1150, 100, -400],
    ['Voucher', '-1.00', '9.50', 950, -100, -400],
  ])(
    '[LEDGER-517.1] counts an adjustment in the difference, %s %s',
    (name, amount, total, totalMinor, amountMinor, differenceMinor) => {
      expect(
        read([
          ['Soup', '6.50'],
          [name, amount],
          ['Total', total],
        ]),
      ).toEqual({
        totalMinor,
        items: [soup],
        adjustments: [bought(name, amountMinor)],
        differenceMinor,
      });
    },
  );
});

describe('names', () => {
  // Compared as JSON text: a failure message may hold none of these characters.
  test('[LEDGER-518.2] returns names without control characters, half surrogate pairs or spaces around them', () => {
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
    expect(JSON.stringify(reading.items.map(({ name }) => name))).toBe(
      '["Soup of the Day","Rye Bread"]',
    );
    expect(JSON.stringify(reading.adjustments.map(({ name }) => name))).toBe(
      '["Delivery"]',
    );
  });

  test.each([
    MASKED_CARD,
    '**** **** **** 0000',
    'XXXX XXXXXX X0000',
    '0000 0000 0000 0000 CR',
    'Card ending in 0000',
    'Visa ending 2027',
  ])('[LEDGER-518.2] returns no name from the row of a card, %s', (card) => {
    expect(
      read([card, ...BOUGHT, [card, '10.50'], ['Total', '10.50'], card]),
    ).toEqual(WHOLE);
  });

  test.each([
    'Account XXXX XXXX XXXX 0000,',
    'Account 0000-000000-00000',
    'Account **** 0000, Approved',
  ])('[LEDGER-518.2] returns no item named %s', (card) => {
    const rows = (name: string): Row[] => [
      ['Soup', '6.50'],
      [name, '4.00'],
      ['Total', '10.50'],
    ];
    expect(read(rows(card))).toEqual({ items: [soup], adjustments: [] });
    expect(read(rows('Rye Bread'))).toEqual(WHOLE);
  });

  describe('four digits behind "ending"', () => {
    const rows = (name: string, more = ''): Row[] => [
      ['Soup', '6.50'],
      [name, at(0.7, more), '4.00'],
      ['Total', '10.50'],
    ];
    const CARD_READ = { items: [soup], adjustments: [] };

    test.each([
      'Subscription ending in 2027',
      'Membership ending with 2026',
      'Season Pass ending in 2020',
      'Licence ending in 2039',
      'License ending in 2028',
      'Lease ending in 2027',
      'Season Pass ending 2027',
    ])('[LEDGER-518.2] returns the item %s, which names a year', (name) => {
      expect(read(rows(name))).toEqual({
        ...WHOLE,
        items: [soup, { name, amountMinor: 400 }],
      });
    });

    test.each([
      'Paid ending in 2027',
      'Contactless ending in 2027',
      'Card ending in 2027',
      'ending in 2027',
      'Maestro ending in 2027',
      'Rail Card ending 2027',
      'Phone credit ending 2027',
      'Raffle tickets ending with 1234',
      'Subscription ending in 0000',
      'Season Pass ending in 2019',
      'Season Pass ending in 2040',
    ])("[LEDGER-518.2] takes %s for a card's number", (name) => {
      expect(read(rows(name))).toEqual(CARD_READ);
    });

    test.each([
      ['Visa', 'ending in 2027'],
      ['Subscription', 'ending in 2027'],
      ['Subscription ending in 2027', 'Visa'],
    ])(
      "[LEDGER-518.2] takes %s and %s on one row for a card's number",
      (one, two) => {
        expect(read(rows(one, two))).toEqual(CARD_READ);
      },
    );

    test("[LEDGER-518.2] takes a year for a card's number beside a word for a card or a payment", () => {
      const words =
        'Bankcard Visa Amex Eftpos Debit Credit Account Acct Prepaid Pay Purchase Charged Contactless'.split(
          ' ',
        );
      expect(
        words.map((word) => [word, read(rows(`${word} Pass ending in 2027`))]),
      ).toEqual(words.map((word) => [word, CARD_READ]));
    });
  });

  test.each([
    ['XXXX XXXX', 'XXXX 0000'],
    ['XXXX XXXX XXXX', '0000'],
    ['0000 0000', '0000 0000'],
  ])(
    "[LEDGER-518.2] returns no store from a card's number read in two pieces, %s and %s",
    (one, two) => {
      const rows = (row: Row): Row[] => [
        row,
        ...BOUGHT,
        ['Total', '10.50'],
        row,
      ];
      expect(read(rows([one, two]))).toEqual(WHOLE);
      expect(read(rows('Harbour Deli'))).toEqual({
        ...WHOLE,
        store: 'Harbour Deli',
      });
    },
  );

  test.each([
    ['T0TAL', 'a digit in a label'],
    ['BAIANCE DUE', 'a capital I in a label'],
    ['Tota1', 'a 1 in a label'],
    ['T0TAL F0R 2 ITEMS', 'digits in a label and in its count of items'],
    ['\u0422\u041e\u0422\u0410L', 'Cyrillic letters in a label'],
  ])('[LEDGER-519.1] knows the label %s in spite of %s', (label) => {
    expect(read([...BOUGHT, [label, '10.50']])).toEqual(WHOLE);
    expect(read([...BOUGHT, [label, '13.50']])).toEqual({
      ...WHOLE,
      totalMinor: 1350,
      differenceMinor: -300,
    });
  });

  test.each(['2 SUBT0TAI', 'Subtota1', 'Subt\u043et\u0430l'])(
    '[LEDGER-519.1] knows the subtotal %s in spite of them',
    (label) => {
      // Only below a subtotal is a delivery an adjustment.
      expect(
        read([
          ...BOUGHT,
          [label, '10.50'],
          ['Delivery', '5.00'],
          ['Total', '15.50'],
        ]),
      ).toEqual({
        ...WHOLE,
        totalMinor: 1550,
        adjustments: [{ name: 'Delivery', amountMinor: 500 }],
      });
    },
  );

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

  test('[LEDGER-519.1] returns the names of the store and of an adjustment with Latin letters too', () => {
    const store = 'H\u0430rb\u043eur Deli';
    expect(
      read([
        store,
        ...BOUGHT,
        ['Returned \u041cug', '-1.00'],
        ['Total', '9.50'],
        store,
      ]),
    ).toEqual({
      ...WHOLE,
      totalMinor: 950,
      store: 'Harbour Deli',
      adjustments: [{ name: 'Returned Mug', amountMinor: -100 }],
    });
  });
});
