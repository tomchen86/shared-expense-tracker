import {
  currencyDecimals,
  formatAmount,
  isLocalDate,
  parseAmount,
  splitByPercentage,
  splitEvenly,
  splitInProportion,
  toLocalDate,
} from '../../src';

const LIMIT = 999_999_999_999;

const shares = (participants: string[], amounts: number[]) =>
  participants.map((participant, index) => ({
    participant,
    amountMinor: amounts[index],
  }));

test.each<[string, number]>([
  ['USD', 2],
  ['EUR', 2],
  ['TWD', 2],
  ['JPY', 0],
  ['KWD', 3],
])('[LEDGER-1.1] %s has %i decimal places', (currency, decimals) => {
  expect(currencyDecimals(currency)).toBe(decimals);
});

test.each(['XYZ', 'usd', 'XAU'])(
  '[LEDGER-1.1] %s is not supported',
  (currency) => {
    expect(currencyDecimals(currency)).toBeUndefined();
  },
);

test.each<[string, string, number]>([
  ['12.34', 'USD', 1234],
  ['12.3', 'AUD', 1230],
  ['12', 'JPY', 12],
  ['1.234', 'KWD', 1234],
  [' 8.75 ', 'USD', 875],
])('[LEDGER-2.1] parses %p in %s as %i', (text, currency, amountMinor) => {
  expect(parseAmount(text, currency)).toBe(amountMinor);
});

test.each<[string, string]>([
  ['0', 'USD'],
  ['0.00', 'USD'],
  ['-1', 'USD'],
  ['12abc', 'USD'],
  ['1e3', 'USD'],
  ['Infinity', 'USD'],
  ['', 'USD'],
  ['   ', 'USD'],
  ['.5', 'USD'],
  ['12.', 'USD'],
  ['05', 'USD'],
  ['12,5', 'USD'],
  ['10.999', 'USD'],
  ['1.0', 'JPY'],
  ['10', 'XYZ'],
])('[LEDGER-3.1] rejects %p in %s', (text, currency) => {
  expect(parseAmount(text, currency)).toBeUndefined();
});

test.each<[string, string]>([
  ['9999999999.99', 'USD'],
  ['999999999999', 'JPY'],
])('[LEDGER-4.1] accepts %p in %s at the limit', (text, currency) => {
  expect(parseAmount(text, currency)).toBe(LIMIT);
});

test.each<[string, string]>([
  ['10000000000.00', 'USD'],
  ['1000000000000', 'JPY'],
])('[LEDGER-4.1] rejects %p in %s above the limit', (text, currency) => {
  expect(parseAmount(text, currency)).toBeUndefined();
});

test.each<[number, string, string]>([
  [1500, 'USD', '15.00'],
  [5, 'USD', '0.05'],
  [1200, 'JPY', '1200'],
  [1234, 'KWD', '1.234'],
  [LIMIT, 'USD', '9999999999.99'],
])(
  '[LEDGER-5.2] formats %i in %s as %p, which parses back',
  (amountMinor, currency, text) => {
    expect(formatAmount(amountMinor, currency)).toBe(text);
    expect(parseAmount(text, currency)).toBe(amountMinor);
  },
);

test.each<[number, string, string]>([
  [0, 'USD', '0.00'],
  [0, 'JPY', '0'],
  [Number.MAX_SAFE_INTEGER, 'USD', '90071992547409.91'],
])('[LEDGER-5.2] formats %i in %s as %p', (amountMinor, currency, text) => {
  expect(formatAmount(amountMinor, currency)).toBe(text);
});

test.each<[number, string[], number[]]>([
  [1000, ['A', 'B', 'C'], [334, 333, 333]],
  [10001, ['A', 'B', 'C'], [3334, 3334, 3333]],
  [1000, ['B', 'A', 'C'], [334, 333, 333]],
  [1, ['A', 'B'], [1, 0]],
  [1000, ['A', 'B', 'C', 'D'], [250, 250, 250, 250]],
])('[LEDGER-6.1] splits %i among %j', (amountMinor, participants, amounts) => {
  expect(splitEvenly(amountMinor, participants)).toEqual(
    shares(participants, amounts),
  );
});

test.each<[number, string[]]>([
  [1000, []],
  [1000, ['A', 'A', 'B']],
  [0, ['A', 'B']],
  [12.5, ['A', 'B']],
  [1_000_000_000_000, ['A', 'B']],
])(
  '[LEDGER-7.1] rejects splitting %p among %j',
  (amountMinor, participants) => {
    expect(splitEvenly(amountMinor, participants)).toBeUndefined();
  },
);

test('[LEDGER-7.1] splits the largest amount', () => {
  expect(splitEvenly(LIMIT, ['A', 'B', 'C'])).toEqual(
    shares(
      ['A', 'B', 'C'],
      [333_333_333_333, 333_333_333_333, 333_333_333_333],
    ),
  );
});

/** [participant, percentage] pairs as splitByPercentage takes them. */
const percentages = (pairs: [string, number][]) =>
  pairs.map(([participant, percentage]) => ({ participant, percentage }));

test.each<[number, [string, number][], number[]]>([
  // Divides evenly.
  [
    1000,
    [
      ['A', 70],
      ['B', 30],
    ],
    [700, 300],
  ],
  // The unit left over goes to the largest remainder: not to the first, not to the largest percentage.
  [
    10_001,
    [
      ['A', 33],
      ['B', 33],
      ['C', 34],
    ],
    [3300, 3300, 3401],
  ],
  [
    11,
    [
      ['A', 55],
      ['B', 45],
    ],
    [6, 5],
  ],
  [
    10_001,
    [
      ['A', 70],
      ['B', 30],
    ],
    [7001, 3000],
  ],
  // Equal remainders: the earlier participant first.
  [
    1,
    [
      ['A', 50],
      ['B', 50],
    ],
    [1, 0],
  ],
  [
    1,
    [
      ['B', 50],
      ['A', 50],
    ],
    [1, 0],
  ],
  // More than one unit left over: one each, largest remainders first.
  [
    2,
    [
      ['A', 34],
      ['B', 33],
      ['C', 33],
    ],
    [1, 1, 0],
  ],
  [
    2,
    [
      ['B', 33],
      ['C', 33],
      ['A', 34],
    ],
    [1, 0, 1],
  ],
  [
    10_001,
    [
      ['A', 25],
      ['B', 25],
      ['C', 25],
      ['D', 25],
    ],
    [2501, 2500, 2500, 2500],
  ],
  // Someone with 0% stays in the result.
  [
    10_001,
    [
      ['A', 100],
      ['B', 0],
    ],
    [10_001, 0],
  ],
  [
    10_001,
    [
      ['A', 0],
      ['B', 100],
    ],
    [0, 10_001],
  ],
  // One participant.
  [10_001, [['A', 100]], [10_001]],
  // The largest amount.
  [
    LIMIT,
    [
      ['A', 1],
      ['B', 99],
    ],
    [10_000_000_000, 989_999_999_999],
  ],
  // 25 × 58 is 1450 exactly: 14 and 10, and the unit left over to A's remainder of 50.
  // In floating point 25 × 0.58 is 14.499…, which would give it to B.
  [
    25,
    [
      ['A', 58],
      ['B', 42],
    ],
    [15, 10],
  ],
  // Equal remainders of 50: the unit goes to the earlier one, not the larger percentage.
  [
    2,
    [
      ['A', 25],
      ['B', 75],
    ],
    [1, 1],
  ],
  // The unit goes to B: neither the first nor the larger percentage.
  [
    111,
    [
      ['A', 55],
      ['B', 45],
    ],
    [61, 50],
  ],
])(
  '[LEDGER-280.1] splits %i by the percentages %j',
  (amountMinor, pairs, amounts) => {
    expect(splitByPercentage(amountMinor, percentages(pairs))).toEqual(
      shares(
        pairs.map(([participant]) => participant),
        amounts,
      ),
    );
  },
);

test.each<[number, [string, number][]]>([
  [
    1000,
    [
      ['A', 70],
      ['B', 20],
    ],
  ],
  [
    1000,
    [
      ['A', 70],
      ['B', 40],
    ],
  ],
  [
    1000,
    [
      ['A', 33.5],
      ['B', 66.5],
    ],
  ],
  [
    1000,
    [
      ['A', 120],
      ['B', -20],
    ],
  ],
  [1000, [['A', 101]]],
  [1000, []],
  [
    1000,
    [
      ['A', 50],
      ['A', 50],
    ],
  ],
  [
    0,
    [
      ['A', 50],
      ['B', 50],
    ],
  ],
  [
    12.5,
    [
      ['A', 50],
      ['B', 50],
    ],
  ],
  [
    1_000_000_000_000,
    [
      ['A', 50],
      ['B', 50],
    ],
  ],
])(
  '[LEDGER-281.1] rejects splitting %p by the percentages %j',
  (amountMinor, pairs) => {
    expect(splitByPercentage(amountMinor, percentages(pairs))).toBeUndefined();
  },
);

test('[LEDGER-281.1] takes percentages that add up to 100, which a rejected split is told from', () => {
  expect(splitByPercentage(1000, percentages([['A', 100]]))).toEqual(
    shares(['A'], [1000]),
  );
});

const weights = (pairs: [string, number][]) =>
  pairs.map(([participant, weight]) => ({ participant, weight }));

test.each<[number, [string, number][], number[]]>([
  // Divides evenly.
  [
    8001,
    [
      ['A', 2000],
      ['B', 1000],
    ],
    [5334, 2667],
  ],
  [
    1000,
    [
      ['A', 3000],
      ['B', 1000],
    ],
    [750, 250],
  ],
  // The unit left goes to the largest remainder: not to the first, nor to the largest weight.
  [
    8501,
    [
      ['A', 1000],
      ['B', 500],
    ],
    [5667, 2834],
  ],
  [
    1,
    [
      ['A', 1],
      ['B', 2],
    ],
    [0, 1],
  ],
  // Equal remainders: in the participants' order.
  [
    1,
    [
      ['A', 1],
      ['B', 1],
    ],
    [1, 0],
  ],
  [
    1,
    [
      ['B', 1],
      ['A', 1],
    ],
    [1, 0],
  ],
  // Equal remainders: whatever the weights.
  [
    2,
    [
      ['A', 1],
      ['B', 3],
    ],
    [1, 1],
  ],
  // More than one unit left.
  [
    11,
    [
      ['A', 1],
      ['B', 1],
      ['C', 1],
      ['D', 1],
    ],
    [3, 3, 3, 2],
  ],
  [
    3,
    [
      ['A', 5],
      ['B', 5],
      ['C', 5],
      ['D', 5],
    ],
    [1, 1, 1, 0],
  ],
  // A weight of 0 stays in the result.
  [
    1000,
    [
      ['A', 3000],
      ['B', 0],
      ['C', 1000],
    ],
    [750, 0, 250],
  ],
  // One participant.
  [1, [['A', LIMIT]], [1]],
  // Products past 9,007,199,254,740,991, which floating point cannot hold exactly.
  [
    999_999_999_997,
    [
      ['A', 999_999_999_998],
      ['B', 1],
    ],
    [999_999_999_996, 1],
  ],
  [
    999_999_999_990,
    [
      ['A', 499_999_999_999],
      ['B', 500_000_000_000],
    ],
    [499_999_999_995, 499_999_999_995],
  ],
  // The remainders are 292,793,973,426 and 292,797,020,784, so the unit left is B's. In
  // floating point A's comes out as the larger one, and the unit goes to A.
  [
    514_995_135_314,
    [
      ['A', 179_021_469_984],
      ['B', 406_569_524_226],
    ],
    [157_439_556_055, 357_555_579_259],
  ],
])(
  '[LEDGER-289.1] splits %i in proportion to the weights %j',
  (amountMinor, pairs, amounts) => {
    expect(splitInProportion(amountMinor, weights(pairs))).toEqual(
      shares(
        pairs.map(([participant]) => participant),
        amounts,
      ),
    );
  },
);

test.each<[number, [string, number][]]>([
  // Weights that are all 0.
  [
    1000,
    [
      ['A', 0],
      ['B', 0],
    ],
  ],
  // A weight that is no whole number from 0 to the limit.
  [
    1000,
    [
      ['A', 1.5],
      ['B', 1],
    ],
  ],
  [
    1000,
    [
      ['A', -1],
      ['B', 2],
    ],
  ],
  [1000, [['A', 1_000_000_000_000]]],
  // Weights that add up to more than the limit.
  [
    1000,
    [
      ['A', LIMIT],
      ['B', 1],
    ],
  ],
  [1000, []],
  [
    1000,
    [
      ['A', 1],
      ['A', 1],
    ],
  ],
  [
    0,
    [
      ['A', 1],
      ['B', 1],
    ],
  ],
  [
    -1000,
    [
      ['A', 1],
      ['B', 1],
    ],
  ],
  [
    12.5,
    [
      ['A', 1],
      ['B', 1],
    ],
  ],
  [
    1_000_000_000_000,
    [
      ['A', 1],
      ['B', 1],
    ],
  ],
])(
  '[LEDGER-290.1] rejects splitting %p in proportion to the weights %j',
  (amountMinor, pairs) => {
    // A split it takes, which a rejected one is told from: weights adding up to the limit.
    expect(
      splitInProportion(
        1000,
        weights([
          ['A', LIMIT - 1],
          ['B', 1],
        ]),
      ),
    ).toEqual(shares(['A', 'B'], [1000, 0]));

    expect(splitInProportion(amountMinor, weights(pairs))).toBeUndefined();
  },
);

test.each<[string, string, string]>([
  ['Australia/Sydney', '2025-01-01T13:30:00Z', '2025-01-02'],
  ['America/Los_Angeles', '2025-01-01T05:00:00Z', '2024-12-31'],
])(
  '[LEDGER-8.1] in %s the instant %s falls on %s',
  (timeZone, instant, date) => {
    expect(toLocalDate(new Date(instant), timeZone)).toBe(date);
  },
);

test.each(['2024-02-29', '2025-12-31'])(
  '[LEDGER-9.1] %p is a valid expense date',
  (text) => {
    expect(isLocalDate(text)).toBe(true);
  },
);

test.each([
  '2025-02-29',
  '2025-02-30',
  '2025-13-01',
  '2025-1-5',
  '2025/01/05',
  '',
])('[LEDGER-9.1] %p is not a valid expense date', (text) => {
  expect(isLocalDate(text)).toBe(false);
});

test.each<[number, string]>([
  [-1, 'USD'],
  [12.5, 'USD'],
  [Number.MAX_SAFE_INTEGER + 1, 'USD'],
  [100, 'XYZ'],
  [100, 'usd'],
])('[LEDGER-10.1] rejects formatting %p in %s', (amountMinor, currency) => {
  expect(formatAmount(amountMinor, currency)).toBeUndefined();
});
