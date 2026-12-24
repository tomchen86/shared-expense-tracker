import fc from 'fast-check';
import { splitDiscountedParts, splitInParts, type PartOf } from '../../src';

// Splitting an amount in parts with a discount off all of them together (LEDGER-610.1,
// LEDGER-611.1): what a split By item with a discount comes to (issue 493). Every expected
// share was worked out from the rule with exact fractions, apart from the code.

const LIMIT = 999_999_999_999;

type Weights = PartOf<string>['weights'];
const weights = (...pairs: [string, number][]): Weights =>
  pairs.map(([participant, weight]) => ({ participant, weight }));
const part = (
  amountMinor: number,
  ...pairs: [string, number][]
): PartOf<string> => ({ amountMinor, weights: weights(...pairs) });

const shares = (participants: string[], amounts: number[]) =>
  participants.map((participant, index) => ({
    participant,
    amountMinor: amounts[index],
  }));

/** Two parts that come to 950: 650 for A, and 300 for A and B alike. */
const PARTS = [part(650, ['A', 1]), part(300, ['A', 1], ['B', 1])];
/** Two parts that come to more than any amount can be. */
const HUGE = [1, 2].map(() => part(LIMIT, ['A', 1], ['B', 1]));
const BOTH = weights(['A', 1], ['B', 1]);
const ALL = weights(['A', 1], ['B', 1], ['C', 1]);

test.each<
  [
    string,
    number,
    string[],
    PartOf<string>[],
    number,
    Weights | undefined,
    number[],
  ]
>([
  [
    'lowers what each one gets from the parts in the same proportion, and adds the rest',
    825,
    ['A', 'B'],
    PARTS,
    200,
    BOTH,
    [669, 156],
  ],
  [
    'gives the odd units once, for the parts and the rest together',
    10_001,
    ['A', 'B', 'C'],
    [part(2500, ['A', 1], ['B', 1]), part(7000, ['A', 1], ['B', 1], ['C', 1])],
    2000,
    ALL,
    [3663, 3662, 2676],
  ],
  [
    'splits the rest by its own weights',
    825,
    ['A', 'B'],
    PARTS,
    200,
    weights(['A', 70], ['B', 30]),
    [684, 141],
  ],
  [
    'splits the rest among the ones it is for only',
    825,
    ['A', 'B'],
    PARTS,
    200,
    weights(['B', 1]),
    [632, 193],
  ],
  ...[200, 500, 950].map(
    (
      discount,
    ): [
      string,
      number,
      string[],
      PartOf<string>[],
      number,
      undefined,
      number[],
    ] => [
      `follows the parts without weights for the rest, whatever the discount: ${discount}`,
      825,
      ['A', 'B'],
      PARTS,
      discount,
      undefined,
      [695, 130],
    ],
  ),
  [
    'splits only the rest when the discount takes all the parts',
    75,
    ['A', 'B'],
    PARTS,
    950,
    BOTH,
    [38, 37],
  ],
  [
    'keeps a participant who gets nothing when nothing is left for the rest',
    750,
    ['A', 'B', 'C'],
    PARTS,
    200,
    weights(['C', 1]),
    [632, 118, 0],
  ],
  [
    // Exact shares 1.49999999999999999975 and 1.50000000000000000025.
    'keeps to the rule where floating point cannot tell the two fractions apart',
    3,
    ['A', 'B'],
    [part(2, ['A', 500_000_000], ['B', 500_000_001])],
    1,
    weights(['A', 1_000_000_002], ['B', 1_000_000_001]),
    [1, 2],
  ],
])(
  '[LEDGER-610.1] %s',
  (_what, amountMinor, participants, parts, discountMinor, rest, amounts) => {
    expect(
      splitDiscountedParts(
        amountMinor,
        participants,
        parts,
        discountMinor,
        rest,
      ),
    ).toEqual(shares(participants, amounts));
  },
);

test('[LEDGER-610.1] a discount of 0 gives the shares of LEDGER-306.1, the rest being one more part', () => {
  const wine = part(3001, ['A', 1], ['B', 1]);

  const plain = splitInParts(
    10_001,
    ['A', 'B', 'C'],
    [wine, { amountMinor: 7000, weights: ALL }],
  );
  expect(plain).toEqual(shares(['A', 'B', 'C'], [3834, 3834, 2333]));
  expect(splitDiscountedParts(10_001, ['A', 'B', 'C'], [wine], 0, ALL)).toEqual(
    plain,
  );
});

// Generated splits. Each run draws new ones; how to read and replay a failure is said at the top
// of ledger-parts-property.test.ts. A failure is a bug in a level-2 rule: never rerun the CI job.

const PEOPLE = 'ABCDEFGHIJKLMNOPQRST'.split('');
/** Small numbers give equal fractions; large ones pass 2^53 when multiplied. */
const size = (min: number) =>
  fc.oneof(
    fc.integer({ min, max: 3 }),
    fc.integer({ min, max: 1000 }),
    fc.integer({ min, max: LIMIT }),
  );
const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);
const named = fc.array(
  fc.record({ who: fc.nat(PEOPLE.length - 1), weight: size(0) }),
  { minLength: 1, maxLength: PEOPLE.length },
);

/** Weights LEDGER-307.1 takes: one for each person, at least one above 0, and within the limit. */
function weightsOf(
  drawn: { who: number; weight: number }[],
  participants: string[],
): Weights {
  const byName = new Map(
    drawn.map(({ who, weight }) => [
      participants[who % participants.length],
      weight,
    ]),
  );
  let left = LIMIT;
  const kept = [...byName].map(([participant, weight]) => {
    const within = Math.min(weight, left);
    left -= within;
    return { participant, weight: within };
  });
  if (sum(kept.map(({ weight }) => weight)) === 0) kept[0].weight = 1;
  return kept;
}

/** A split with a discount that LEDGER-611.1 takes. */
const splits = fc
  .record({
    participants: fc.uniqueArray(fc.constantFrom(...PEOPLE), {
      minLength: 1,
      maxLength: PEOPLE.length,
    }),
    parts: fc.array(fc.record({ amountMinor: size(0), weights: named }), {
      minLength: 1,
      maxLength: 30,
    }),
    // The limit stands for a discount of all the parts, once cut down to them.
    discount: fc.oneof(size(0), fc.constant(LIMIT)),
    // What the amount has beyond the parts less the discount.
    more: fc.oneof(fc.constant(0), size(0)),
    rest: fc.option(named, { nil: undefined }),
  })
  .map(({ participants, parts, discount, more, rest }) => {
    // Two limits' worth of parts still fit the amount when the discount takes one of them.
    let left = 2 * LIMIT;
    const kept = parts.map(({ amountMinor, weights: drawn }) => {
      const within = Math.min(amountMinor, left);
      left -= within;
      return {
        amountMinor: within,
        weights: weightsOf(drawn, participants),
      };
    });
    if (left === 2 * LIMIT) kept[0].amountMinor = 1;
    const total = sum(kept.map(({ amountMinor }) => amountMinor));
    const discountMinor = Math.min(
      total,
      LIMIT,
      Math.max(discount, total - LIMIT),
    );
    return {
      amountMinor: Math.max(1, Math.min(LIMIT, total - discountMinor + more)),
      participants,
      parts: kept,
      discountMinor,
      rest: rest && weightsOf(rest, participants),
    };
  });

/** The shares as LEDGER-610.1 words them, each exact share a fraction over one denominator. */
function byTheRule({
  amountMinor,
  participants,
  parts,
  discountMinor,
  rest,
}: {
  amountMinor: number;
  participants: string[];
  parts: PartOf<string>[];
  discountMinor: number;
  rest?: Weights;
}) {
  const big = (values: readonly number[]) => BigInt(sum(values));
  const product = parts.reduce(
    (all, { weights: each }) => all * big(each.map(({ weight }) => weight)),
    1n,
  );
  const total = big(parts.map((each) => each.amountMinor));
  /** What the parts give a participant, times `product`. */
  const fromParts = (name: string) =>
    parts.reduce((all, each) => {
      const own = each.weights.find(({ participant }) => participant === name);
      const whole = big(each.weights.map(({ weight }) => weight));
      return (
        all +
        BigInt(each.amountMinor) * BigInt(own?.weight ?? 0) * (product / whole)
      );
    }, 0n);
  const amount = BigInt(amountMinor);
  const discounted = total - BigInt(discountMinor);
  const restWeights = rest ? big(rest.map(({ weight }) => weight)) : 1n;
  const denominator = product * total * restWeights;
  const exact = participants.map((name) => {
    if (!rest) return fromParts(name) * amount;
    const own = rest.find(({ participant }) => participant === name);
    return (
      fromParts(name) * discounted * restWeights +
      (amount - discounted) * BigInt(own?.weight ?? 0) * product * total
    );
  });
  const whole = exact.map((value) => Number(value / denominator));
  const oneMore = exact
    .map((value, index) => ({ index, fraction: value % denominator }))
    .sort((a, b) =>
      a.fraction === b.fraction
        ? a.index - b.index
        : a.fraction > b.fraction
          ? -1
          : 1,
    )
    .slice(0, amountMinor - sum(whole))
    .map(({ index }) => index);
  return shares(
    participants,
    whole.map((units, index) => units + (oneMore.includes(index) ? 1 : 0)),
  );
}

test('[LEDGER-610.1] the shares of any split with a discount are the exact shares, rounded once, the largest fractions first', () => {
  fc.assert(
    fc.property(splits, (split) => {
      const expected = byTheRule(split);
      expect(sum(expected.map((share) => share.amountMinor))).toBe(
        split.amountMinor,
      );
      // A copy, so that code that changes what it is given changes nothing here.
      const { amountMinor, participants, parts, discountMinor, rest } =
        structuredClone(split);

      expect(
        splitDiscountedParts(
          amountMinor,
          participants,
          parts,
          discountMinor,
          rest,
        ),
      ).toEqual(expected);
    }),
    // A shrink can otherwise run for minutes before the failure is printed.
    { numRuns: 1000, plugins: [fc.interruptAfterTimeLimit(30_000)] },
  );
});

// LEDGER-611.1

test.each<[number, number, PartOf<string>[], number[]]>([
  [825, 125, PARTS, [695, 130]],
  [825, 950, PARTS, [413, 412]],
  [1000, 0, PARTS, [825, 175]],
  [LIMIT, LIMIT, HUGE, [500_000_000_000, 499_999_999_999]],
])(
  '[LEDGER-611.1] takes %i with a discount of %i, the least and the most there can be',
  (amountMinor, discountMinor, parts, amounts) => {
    expect(
      splitDiscountedParts(amountMinor, ['A', 'B'], parts, discountMinor, BOTH),
    ).toEqual(shares(['A', 'B'], amounts));
  },
);

const INVALID_WEIGHTS: [string, Weights][] = [
  ['for no one', []],
  ['whose weights are all 0', weights(['A', 0], ['B', 0])],
  ['for someone else', weights(['A', 1], ['C', 1])],
  ['for the same participant twice', weights(['A', 1], ['A', 1])],
  ['with weights of 1.5 and 0.5', weights(['A', 1.5], ['B', 0.5])],
  ['with a weight of -1', weights(['A', 2], ['B', -1])],
  ['whose weights pass the limit', weights(['A', LIMIT], ['B', 1])],
];

test.each<
  [string, number, string[], PartOf<string>[], number, Weights | undefined]
>([
  // Nothing else is wrong with these: less the discount, the parts are not over the amount.
  ['a discount of -1', 1000, ['A', 'B'], PARTS, -1, BOTH],
  ['a discount of 12.5', 1000, ['A', 'B'], PARTS, 12.5, BOTH],
  [
    'a discount of more than the limit',
    LIMIT,
    ['A', 'B'],
    HUGE,
    LIMIT + 1,
    BOTH,
  ],
  [
    'a discount one less than what the parts are over the amount',
    825,
    ['A', 'B'],
    PARTS,
    124,
    BOTH,
  ],
  ['a discount one more than the parts', 825, ['A', 'B'], PARTS, 951, BOTH],
  ...INVALID_WEIGHTS.flatMap(
    ([what, invalid]): [
      string,
      number,
      string[],
      PartOf<string>[],
      number,
      Weights,
    ][] => [
      [`a rest ${what}`, 825, ['A', 'B'], PARTS, 200, invalid],
      [
        `a part ${what}`,
        825,
        ['A', 'B'],
        [{ amountMinor: 650, weights: invalid }, PARTS[1]],
        200,
        BOTH,
      ],
    ],
  ),
  ['no part', 825, ['A', 'B'], [], 200, BOTH],
  [
    'a part below 0',
    825,
    ['A', 'B'],
    [part(-650, ['A', 1]), part(1600, ['A', 1], ['B', 1])],
    200,
    BOTH,
  ],
  [
    'a part of 650.5',
    825,
    ['A', 'B'],
    [part(650.5, ['A', 1]), PARTS[1]],
    200,
    BOTH,
  ],
  [
    'a part of more than the limit',
    825,
    ['A', 'B'],
    [part(1_000_000_000_000, ['A', 1]), PARTS[1]],
    LIMIT,
    BOTH,
  ],
  ['no participant', 825, [], PARTS, 200, BOTH],
  [
    'the same participant twice',
    825,
    ['A', 'A'],
    [part(950, ['A', 1])],
    200,
    weights(['A', 1]),
  ],
  ['an amount of 0', 0, ['A', 'B'], PARTS, 950, BOTH],
  ['an amount of -825', -825, ['A', 'B'], PARTS, 200, BOTH],
  ['an amount of 825.5', 825.5, ['A', 'B'], PARTS, 200, BOTH],
  [
    'an amount of more than the limit',
    1_000_000_000_000,
    ['A', 'B'],
    PARTS,
    200,
    BOTH,
  ],
  [
    'parts that come to 0, with a discount of 0',
    825,
    ['A', 'B'],
    [part(0, ['A', 1])],
    0,
    BOTH,
  ],
])(
  '[LEDGER-611.1] rejects a split with %s',
  (_what, amountMinor, participants, parts, discountMinor, rest) => {
    // A split it takes, which a rejected one is told from.
    expect(splitDiscountedParts(825, ['A', 'B'], PARTS, 200, BOTH)).toEqual(
      shares(['A', 'B'], [669, 156]),
    );

    expect(
      splitDiscountedParts(
        amountMinor,
        participants,
        parts,
        discountMinor,
        rest,
      ),
    ).toBeUndefined();
  },
);
