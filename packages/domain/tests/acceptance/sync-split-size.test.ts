import { MAX_SYNC_PLAINTEXT_BYTES, type SyncSplitRow } from '../../src';
import { at, change, judge } from './sync-fixtures';

// How large an expense's first event is when its split holds the 100 items an expense may
// have (LEDGER-303.1, ADR-0058): the event the scenarios of SYNC-430.1 describe, judged and
// measured as a phone measures an event before it saves a change (SYNC-27.1), with no phone
// and no server.

/** The IDs of the 20 members a shared ledger may have (GROUPS-105.1). */
const MEMBERS = Array.from(
  { length: 20 },
  (_, index) =>
    `00000000-0000-4000-8000-${String(index).padStart(12, '0')}` as const,
);

/** The largest amount of an expense, as 20 payments or 20 shares that add up to it. */
const AMOUNT = 999_999_999_999;
const allocations = () =>
  MEMBERS.map((participant, index) => ({
    participant,
    amountMinor: index === 0 ? AMOUNT - 19 * 49_999_999_999 : 49_999_999_999,
  }));

/**
 * The size of the first event of Dinner, paid and shared by all 20 members, with a store
 * that has an address and a location, split By item into 100 rows of 9,999,999,999 each
 * that `row` describes, the rest by percentage.
 */
function dinnerWith(row: Pick<SyncSplitRow, 'participants' | 'name'>) {
  const content = change(
    'expense',
    '00000000-0000-4000-8000-00000000d1ee',
    at(1_796_774_400_000, 65_535, '00000000-0000-4000-8000-0000000000aa'),
    {
      title: 'Dinner',
      date: '2026-12-10',
      note: null,
      category: {
        id: '00000000-0000-4000-8000-0000000000ca',
        name: 'Food & Dining',
        color: '#D81B60',
      },
      money: {
        amountMinor: AMOUNT,
        currency: 'USD',
        payments: allocations(),
        shares: allocations(),
        split: {
          way: 'item',
          participants: [...MEMBERS],
          rows: Array.from({ length: 100 }, () => ({
            amountMinor: 9_999_999_999,
            ...row,
          })),
          rest: {
            kind: 'percentage',
            percentages: MEMBERS.map((participant, index) => ({
              participant,
              percentage: index === 0 ? 100 : 0,
            })),
          },
        },
      },
      trashed: false,
      store: {
        name: 'Starbucks Taipei 101',
        address:
          'No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110',
        latitude: 25.033964,
        longitude: 121.564468,
      },
    },
  );
  expect(judge(content).status).toBe('valid');
  return new TextEncoder().encode(JSON.stringify(content)).length + 41;
}

const LIMIT = MAX_SYNC_PLAINTEXT_BYTES + 41;

test('[SYNC-430.1] an expense whose split holds 100 items, each for everyone and with a name of 40 or of 500 bytes, is a valid event of at most 65,536 bytes', () => {
  expect(LIMIT).toBe(65_536);

  expect(dinnerWith({ participants: [], name: 'x'.repeat(40) })).toBe(15_711);
  expect(dinnerWith({ participants: [], name: 'x'.repeat(500) })).toBe(61_711);
  // 125 characters of 4 bytes each.
  expect(dinnerWith({ participants: [], name: '𠮷'.repeat(125) })).toBe(61_711);
});

test('[SYNC-430.1] 100 items with no name fit while each names at most 13 of the 20 people, and no longer when each names 14', () => {
  const naming = (people: number) =>
    dinnerWith({ participants: MEMBERS.slice(0, people), name: null });

  expect(naming(1)).toBe(15_711);
  expect(naming(13)).toBe(62_511);
  expect(naming(13)).toBeLessThanOrEqual(LIMIT);
  expect(naming(14)).toBe(66_411);
  expect(naming(14)).toBeGreaterThan(LIMIT);
});
