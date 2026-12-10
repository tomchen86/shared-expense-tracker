import fc from 'fast-check';
import { splitInParts, type PartOf } from '../../src';

// LEDGER-306.1 checked on generated splits in parts (issue 291): any amount, any number of
// participants and parts, small weights that make fractional parts equal and large ones whose
// products pass 2^53. On a failure fast-check prints the smallest split it finds that breaks the
// rule, with the seed that replays the run.

const LIMIT = 999_999_999_999;
const PEOPLE = ['A', 'B', 'C', 'D', 'E', 'F'];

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

/** A split LEDGER-307.1 takes. */
const splits = fc
  .record({
    participants: fc.uniqueArray(fc.constantFrom(...PEOPLE), {
      minLength: 1,
      maxLength: PEOPLE.length,
    }),
    amountMinor: size(1),
    parts: fc.array(
      fc.record({
        amountMinor: size(0),
        // `who` picks one of the participants, whatever their number.
        weights: fc.array(
          fc.record({ who: fc.nat(PEOPLE.length - 1), weight: size(0) }),
          { minLength: 1, maxLength: PEOPLE.length },
        ),
      }),
      { minLength: 1, maxLength: 5 },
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
  return participants.map((participant) => {
    const numerator = parts.reduce((total, part, index) => {
      const weight =
        part.weights.find((w) => w.participant === participant)?.weight ?? 0;
      return (
        total +
        BigInt(part.amountMinor) *
          BigInt(weight) *
          (product / weights[index]) *
          BigInt(amountMinor)
      );
    }, 0n);
    return {
      whole: numerator / denominator,
      fraction: numerator % denominator,
    };
  });
}

test('[LEDGER-306.1] shares of any split in parts add up to the amount, none negative, each its exact share rounded once, the largest fractions first', () => {
  fc.assert(
    fc.property(splits, ({ amountMinor, participants, parts }) => {
      const shares = splitInParts(amountMinor, participants, parts);
      expect(shares?.map((share) => share.participant)).toEqual(participants);

      const amounts = shares!.map((share) => share.amountMinor);
      for (const amount of amounts) {
        expect(Number.isSafeInteger(amount) && amount >= 0).toBe(true);
      }
      expect(sum(amounts)).toBe(amountMinor);

      const exact = exactShares(amountMinor, participants, parts);
      const roundedUp = amounts.map((amount, index) => {
        const { whole, fraction } = exact[index];
        expect([whole, whole + 1n]).toContainEqual(BigInt(amount));
        // Someone with no exact share, in no part or with weights of 0, gets 0.
        if (whole === 0n && fraction === 0n) expect(amount).toBe(0);
        return BigInt(amount) > whole;
      });

      // A unit left over goes to a larger fractional part first, then to the one earlier in order.
      roundedUp.forEach((up, i) => {
        roundedUp.forEach((down, j) => {
          if (!up || down) return;
          const [first, second] = [exact[i].fraction, exact[j].fraction];
          expect(first > second || (first === second && i < j)).toBe(true);
        });
      });
    }),
    { numRuns: 1000 },
  );
});
