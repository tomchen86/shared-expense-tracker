import fc from 'fast-check';
import { splitInParts, type PartOf } from '../../src';

// LEDGER-306.1 checked on generated splits in parts (issue 291): any amount, up to a shared
// ledger's 20 members and By item's 100 items with the Left over, small weights that make
// fractional parts equal and large ones whose products pass 2^53. Each run draws new splits. On a
// failure fast-check prints the smallest split it finds that breaks the rule, with a `seed` and a
// `path`. Shrinking stops after 30 s, so that split may not be the smallest. Replaying its seed and
// path shrinks it only a little more, while the path grows (from 46k to 104k characters in 30 s
// once), so start from the printed split. To replay it, pass the seed and path to `fc.assert`
// beside `numRuns`, with `endOnFailure: true` to stop at the replayed split. A failure is a bug in
// a level-2 rule, so never rerun the CI job.

const LIMIT = 999_999_999_999;
const PEOPLE = 'ABCDEFGHIJKLMNOPQRST'.split('');
/** By item's 100 items, plus the Left over. */
const PARTS = 101;

/** Small numbers give equal fractional parts; large ones pass 2^53 when multiplied. */
const size = (min: number) =>
  fc.oneof(
    fc.integer({ min, max: 3 }),
    fc.integer({ min, max: 1000 }),
    fc.integer({ min, max: LIMIT }),
  );

/** Each value cut down so that their running total stays within `max`. */
const capped = (values: number[], max: number) => {
  let left = max;
  return values.map((value) => {
    const kept = Math.min(value, left);
    left -= kept;
    return kept;
  });
};

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

const part = fc.record({
  amountMinor: size(0),
  // `who` picks one of the participants, whatever their number.
  weights: fc.array(
    fc.record({ who: fc.nat(PEOPLE.length - 1), weight: size(0) }),
    { minLength: 1, maxLength: PEOPLE.length, size: 'max' },
  ),
});

/** A split LEDGER-307.1 takes. */
const splits = fc
  .record({
    participants: fc.uniqueArray(fc.constantFrom(...PEOPLE), {
      minLength: 1,
      maxLength: PEOPLE.length,
      size: 'max',
    }),
    amountMinor: size(1),
    // Half the splits have a few parts, where fractional parts are often equal.
    parts: fc.oneof(
      fc.array(part, { minLength: 1, maxLength: 5 }),
      fc.array(part, { minLength: 1, maxLength: PARTS, size: 'max' }),
    ),
    // Whether the parts add up to the whole amount, as a split by item with nothing left over.
    whole: fc.boolean(),
  })
  .map(({ participants, amountMinor, parts, whole }) => {
    const amounts = capped(
      parts.map((part) => part.amountMinor),
      amountMinor,
    );
    if (whole) amounts[amounts.length - 1] += amountMinor - sum(amounts);
    else if (sum(amounts) === 0) amounts[0] = 1;
    return {
      amountMinor,
      participants,
      parts: parts.map(({ weights }, index): PartOf<string> => {
        const named = [
          ...new Map(
            weights.map(({ who, weight }) => [
              participants[who % participants.length],
              weight,
            ]),
          ),
        ];
        const kept = capped(
          named.map(([, weight]) => weight),
          LIMIT,
        );
        if (sum(kept) === 0) kept[0] = 1;
        return {
          amountMinor: amounts[index],
          weights: named.map(([participant], at) => ({
            participant,
            weight: kept[at],
          })),
        };
      }),
    };
  });

/**
 * Each participant's exact share as LEDGER-306.1 states it, as a whole part and a fractional
 * part over one denominator: the parts' total times the product of each part's weights.
 */
function exactShares(
  amountMinor: number,
  participants: readonly string[],
  parts: readonly PartOf<string>[],
) {
  const weights = parts.map((part) =>
    BigInt(sum(part.weights.map(({ weight }) => weight))),
  );
  const product = weights.reduce((a, b) => a * b, 1n);
  const denominator =
    BigInt(sum(parts.map((part) => part.amountMinor))) * product;
  const numerators = new Map(participants.map((name) => [name, 0n]));
  parts.forEach((part, index) => {
    const scale =
      BigInt(part.amountMinor) *
      (product / weights[index]) *
      BigInt(amountMinor);
    for (const { participant, weight } of part.weights) {
      numerators.set(
        participant,
        numerators.get(participant)! + scale * BigInt(weight),
      );
    }
  });
  return participants.map((participant) => {
    const numerator = numerators.get(participant)!;
    return {
      whole: numerator / denominator,
      fraction: numerator % denominator,
    };
  });
}

test('[LEDGER-306.1] shares of any split in parts add up to the amount, none negative, each its exact share rounded once, the largest fractions first', () => {
  fc.assert(
    fc.property(splits, ({ amountMinor, participants, parts }) => {
      // Copies, so that code changing its inputs cannot change what the result is checked against.
      const shares = splitInParts(
        amountMinor,
        structuredClone(participants),
        structuredClone(parts),
      );
      expect(shares?.map((share) => share.participant)).toEqual(participants);

      const amounts = shares!.map((share) => share.amountMinor);
      expect(
        amounts.filter(
          (amount) => !(Number.isSafeInteger(amount) && amount >= 0),
        ),
      ).toEqual([]);
      expect(sum(amounts)).toBe(amountMinor);

      // Each share is its exact share's whole part or one more; someone with no exact share, in
      // no part or with weights of 0, gets 0.
      const exact = exactShares(amountMinor, participants, parts);
      const roundedUp = amounts.map(
        (amount, index) => BigInt(amount) > exact[index].whole,
      );
      expect(
        amounts.flatMap((amount, index) => {
          const { whole, fraction } = exact[index];
          const share = BigInt(amount);
          const kept =
            (share === whole || share === whole + 1n) &&
            !(whole === 0n && fraction === 0n && share > 0n);
          return kept
            ? []
            : [{ participant: participants[index], amount, whole, fraction }];
        }),
      ).toEqual([]);

      // A unit left over goes to a larger fractional part first, then to the one earlier in order.
      const misplaced: [string, string][] = [];
      roundedUp.forEach((up, i) => {
        roundedUp.forEach((down, j) => {
          if (!up || down) return;
          const [first, second] = [exact[i].fraction, exact[j].fraction];
          if (!(first > second || (first === second && i < j))) {
            misplaced.push([participants[i], participants[j]]);
          }
        });
      });
      expect(misplaced).toEqual([]);
    }),
    // A shrink can otherwise run for minutes before the failure is printed.
    { numRuns: 1000, plugins: [fc.interruptAfterTimeLimit(30_000)] },
  );
});

test('[LEDGER-306.1] the left-over unit goes to the larger fractional part when the two differ by less than a double can tell', () => {
  // Exact shares 1.49999999999999999962… and 1.50000000000000000037…: 7.5e-19 apart.
  const shares = splitInParts(
    3,
    ['A', 'B'],
    [
      {
        amountMinor: 1,
        weights: [
          { participant: 'A', weight: 1_000_000_000 },
          { participant: 'B', weight: 1_000_000_001 },
        ],
      },
      {
        amountMinor: 1,
        weights: [
          { participant: 'A', weight: 1_000_000_002 },
          { participant: 'B', weight: 1_000_000_001 },
        ],
      },
    ],
  );
  expect(shares).toEqual([
    { participant: 'A', amountMinor: 1 },
    { participant: 'B', amountMinor: 2 },
  ]);
});
