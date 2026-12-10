import { splitInParts, type PartOf } from '../../src';

// Splitting an amount in parts, rounded once across all of them (LEDGER-306.1,
// LEDGER-307.1): what a split By item comes to (issue 325).

const LIMIT = 999_999_999_999;

/** A part of `amountMinor`, for the participants of `pairs` with their weights. */
const part = (
  amountMinor: number,
  ...pairs: [string, number][]
): PartOf<string> => ({
  amountMinor,
  weights: pairs.map(([participant, weight]) => ({ participant, weight })),
});

const shares = (participants: string[], amounts: number[]) =>
  participants.map((participant, index) => ({
    participant,
    amountMinor: amounts[index],
  }));

test.each<[string, number, string[], PartOf<string>[], number[]]>([
  [
    'rounds once across the parts, not each part on its own',
    3,
    ['A', 'B'],
    [
      part(1, ['A', 1], ['B', 1]),
      part(1, ['A', 1], ['B', 1]),
      part(1, ['A', 1], ['B', 1]),
    ],
    [2, 1],
  ],
  [
    'splits as LEDGER-6.1 does when every part is for everyone with the same weights',
    10_001,
    ['A', 'B', 'C'],
    [
      ...Array.from({ length: 100 }, () =>
        part(100, ['A', 1], ['B', 1], ['C', 1]),
      ),
      part(1, ['A', 1], ['B', 1], ['C', 1]),
    ],
    [3334, 3334, 3333],
  ],
  [
    'gives the units left to the largest fractional parts when the parts are for different people',
    10_001,
    ['A', 'B', 'C'],
    [part(3001, ['A', 1], ['B', 1]), part(7000, ['A', 1], ['B', 1], ['C', 1])],
    [3834, 3834, 2333],
  ],
  [
    'weighs each part by its own weights',
    10_001,
    ['A', 'B'],
    [part(9890, ['A', 1]), part(111, ['A', 55], ['B', 45])],
    [9951, 50],
  ],
  [
    'splits the whole amount in proportion to the parts when they add up to less than it',
    10_001,
    ['A', 'B', 'C'],
    [part(2000, ['A', 1], ['B', 1]), part(1500, ['A', 1])],
    [7144, 2857, 0],
  ],
  [
    "gives a unit by the participants' order when the fractional parts are the same",
    1,
    ['B', 'A'],
    [part(1, ['A', 1], ['B', 1])],
    [1, 0],
  ],
  [
    'gives 0 from a part of 0, and keeps a participant who gets nothing in the result',
    100,
    ['A', 'B'],
    [part(0, ['A', 1]), part(100, ['B', 1])],
    [0, 100],
  ],
  [
    'matches LEDGER-289.1 with one part of the whole amount',
    8501,
    ['A', 'B'],
    [part(8501, ['A', 1000], ['B', 500])],
    [5667, 2834],
  ],
  [
    'gives 0 to a participant whose weight is 0',
    100,
    ['A', 'B'],
    [part(100, ['A', 1], ['B', 0])],
    [100, 0],
  ],
  [
    'keeps to the rule where floating point gives the unit to the other participant',
    242_922_121_347,
    ['A', 'B'],
    [part(80_057_848_480, ['A', 1], ['B', 1]), part(29_523_196_495, ['A', 1])],
    [154_184_957_051, 88_737_164_296],
  ],
  [
    'takes weights that add up to the limit',
    1000,
    ['A', 'B'],
    [part(1000, ['A', LIMIT - 1], ['B', 1])],
    [1000, 0],
  ],
])('[LEDGER-306.1] %s', (_what, amountMinor, participants, parts, amounts) => {
  expect(splitInParts(amountMinor, participants, parts)).toEqual(
    shares(participants, amounts),
  );
});

test.each<[string, number, string[], PartOf<string>[]]>([
  ['no part', 1000, ['A', 'B'], []],
  ['parts that add up to 0', 1000, ['A', 'B'], [part(0, ['A', 1])]],
  [
    'parts that add up to more than the amount',
    1000,
    ['A', 'B'],
    [part(600, ['A', 1]), part(500, ['B', 1])],
  ],
  [
    'parts that add up to one unit more than the amount',
    1000,
    ['A', 'B'],
    [part(1001, ['A', 1], ['B', 1])],
  ],
  [
    'a part of -1',
    1000,
    ['A', 'B'],
    [part(-1, ['A', 1]), part(1000, ['B', 1])],
  ],
  ['a part of 12.5', 1000, ['A', 'B'], [part(12.5, ['A', 1])]],
  [
    'a part of more than the limit',
    1000,
    ['A', 'B'],
    [part(1_000_000_000_000, ['A', 1])],
  ],
  [
    'a part for someone not among the participants',
    1000,
    ['A', 'B'],
    [part(1000, ['C', 1])],
  ],
  [
    'a part for the same participant twice',
    1000,
    ['A', 'B'],
    [part(1000, ['A', 1], ['A', 1])],
  ],
  [
    'a part whose weights are all 0',
    1000,
    ['A', 'B'],
    [part(1000, ['A', 0], ['B', 0])],
  ],
  ['a weight of 1.5', 1000, ['A', 'B'], [part(1000, ['A', 1.5], ['B', 1])]],
  ['a weight of -1', 1000, ['A', 'B'], [part(1000, ['A', -1], ['B', 2])]],
  [
    'a weight of more than the limit',
    1000,
    ['A'],
    [part(1000, ['A', 1_000_000_000_000])],
  ],
  [
    'weights that add up to more than the limit',
    1000,
    ['A', 'B'],
    [part(1000, ['A', LIMIT], ['B', 1])],
  ],
  ['no participant', 1000, [], [part(1000, ['A', 1])]],
  ['the same participant twice', 1000, ['A', 'A'], [part(1000, ['A', 1])]],
  ['an amount of 0', 0, ['A'], [part(1, ['A', 1])]],
  ['an amount of -1000', -1000, ['A'], [part(1, ['A', 1])]],
  ['an amount of 12.5', 12.5, ['A'], [part(1, ['A', 1])]],
  [
    'an amount of more than the limit',
    1_000_000_000_000,
    ['A'],
    [part(1, ['A', 1])],
  ],
])(
  '[LEDGER-307.1] rejects a split in parts with %s',
  (_what, amountMinor, participants, parts) => {
    // A split it takes, which a rejected one is told from.
    expect(
      splitInParts(1000, ['A', 'B'], [part(1000, ['A', 1], ['B', 1])]),
    ).toEqual(shares(['A', 'B'], [500, 500]));

    expect(splitInParts(amountMinor, participants, parts)).toBeUndefined();
  },
);
