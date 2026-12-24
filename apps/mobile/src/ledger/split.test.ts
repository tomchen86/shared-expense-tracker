import {
  expenseSplit,
  splitShares,
  syncSplit,
  typedPercentage,
  wayBy,
  wayOfMoney,
  type AmountSplit,
} from './split';

const share = (participant: string, amountMinor: number) => ({
  participant,
  amountMinor,
});

test('reads a percentage field: empty is 0, digits of either width, nothing else', () => {
  expect(['', '0', '70', '１００', '999'].map(typedPercentage)).toEqual([
    0, 0, 70, 100, 999,
  ]);
  expect(
    ['05', '00', '7.5', '-1', '30%', '1000', ' 70', 'abc'].map(typedPercentage),
  ).toEqual(Array(8).fill(undefined));
});

test('splits evenly, by percentage, or keeps shares that add up to the amount', () => {
  expect(splitShares(101, { participants: ['a', 'b'] })).toEqual([
    share('a', 51),
    share('b', 50),
  ]);
  expect(
    splitShares(111, { participants: ['a', 'b'], percentages: [55, 45] }),
  ).toEqual([share('a', 61), share('b', 50)]);
  expect(
    splitShares(111, { participants: ['a', 'b'], percentages: [55] }),
  ).toBeUndefined();
  const kept = [share('a', 70), share('b', 30)];
  expect(splitShares(100, { shares: kept })).toBe(kept);
  expect(splitShares(101, { shares: kept })).toBeUndefined();
  expect(
    splitShares(100, { shares: [share('a', 70), share('a', 30)] }),
  ).toBeUndefined();
  expect(
    splitShares(100, { shares: [share('a', 130), share('b', -30)] }),
  ).toBeUndefined();
});

test('splits by amount: each amount, and the rest shared equally, by percentage or in proportion', () => {
  const by = (byAmount: AmountSplit) =>
    splitShares(10001, { participants: ['a', 'b', 'c'], byAmount });
  const amounts = [2000, 1000, 0];
  expect(by({ amounts, leftOver: 'equally' })).toEqual([
    share('a', 4334),
    share('b', 3334),
    share('c', 2333),
  ]);
  expect(by({ amounts, leftOver: 'equally', between: ['c', 'b'] })).toEqual([
    share('a', 2000),
    share('b', 4501),
    share('c', 3500),
  ]);
  expect(
    by({ amounts, leftOver: 'percentage', percentages: [50, 30, 20] }),
  ).toEqual([share('a', 5501), share('b', 3100), share('c', 1400)]);
  expect(by({ amounts, leftOver: 'proportion' })).toEqual([
    share('a', 6667),
    share('b', 3334),
    share('c', 0),
  ]);
  // In proportion to nothing is an even split; amounts that fill the amount leave nothing.
  expect(by({ amounts: [0, 0, 0], leftOver: 'proportion' })).toEqual([
    share('a', 3334),
    share('b', 3334),
    share('c', 3333),
  ]);
  expect(by({ amounts: [7001, 3000, 0], leftOver: 'proportion' })).toEqual([
    share('a', 7001),
    share('b', 3000),
    share('c', 0),
  ]);
  expect(by({ amounts: [7001, 3001, 0], leftOver: 'equally' })).toBeUndefined();
  expect(by({ amounts: [-1, 0, 0], leftOver: 'equally' })).toBeUndefined();
  expect(
    splitShares(100, {
      participants: ['a', 'a'],
      byAmount: { amounts: [50, 50], leftOver: 'equally' },
    }),
  ).toBeUndefined();
});

test('gives an expense its stored way, Equally for an even split with none, and otherwise no way', () => {
  const none = {
    splitWay: null,
    splitPercentages: '{}',
    splitLeftOver: null,
    splitAmounts: '{}',
    splitLeftOverPeople: '{}',
    splitByAmountWay: null,
    splitDiscount: null,
    splitItems: '[]',
    splitRecord: null,
  };
  const even = { amountMinor: 101, shares: [share('a', 51), share('b', 50)] };
  const uneven = { amountMinor: 101, shares: [share('a', 71), share('b', 30)] };
  expect(expenseSplit(even, none)).toEqual({ way: 'equally', percentages: [] });
  expect(expenseSplit(uneven, none)).toBeUndefined();
  expect(
    expenseSplit(uneven, {
      ...none,
      splitWay: 'percentage',
      splitPercentages: '{"b":30,"a":70}',
    }),
  ).toEqual({ way: 'percentage', percentages: [70, 30] });
  expect(expenseSplit(even, { ...none, splitWay: 'equally' })).toEqual({
    way: 'equally',
    percentages: [],
  });
  expect(
    expenseSplit(uneven, {
      ...none,
      splitLeftOver: 'equally',
      splitAmounts: '{"a":20}',
      splitLeftOverPeople: '{"b":null}',
    }),
  ).toEqual({
    way: 'amount',
    percentages: [],
    byAmount: { amounts: [20, 0], leftOver: 'equally', between: ['b'] },
  });
  expect(
    expenseSplit(uneven, {
      ...none,
      splitLeftOver: 'percentage',
      splitLeftOverPeople: '{"b":40,"a":60}',
    }),
  ).toEqual({
    way: 'amount',
    percentages: [],
    byAmount: {
      amounts: [0, 0],
      leftOver: 'percentage',
      percentages: [60, 40],
    },
  });
});

// A way as a money unit's split, and back

const sharesOf = (...amounts: number[]) =>
  amounts.map((amount, index) => share('abc'[index], amount));

/** `way` of an expense of `amountMinor` with these shares, as its money carries it. */
const written = (
  amountMinor: number,
  shares: ReturnType<typeof sharesOf>,
  way: Parameters<typeof wayBy>[1],
) => syncSplit(amountMinor, wayBy(shares, way));

test.each<[string, Parameters<typeof wayBy>[1]]>([
  ['By percentage', { way: 'percentage', percentages: [70, 30, 0] }],
  [
    'By amount, the rest between two',
    {
      way: 'amount',
      percentages: [],
      byAmount: {
        amounts: [2000, 0, 1000],
        leftOver: 'equally',
        between: ['b', 'c'],
      },
    },
  ],
  [
    'By amount, the rest by percentage',
    {
      way: 'amount',
      percentages: [],
      byAmount: {
        amounts: [0, 0, 1000],
        leftOver: 'percentage',
        percentages: [50, 30, 20],
      },
    },
  ],
  [
    'By amount, nothing left',
    {
      way: 'amount',
      percentages: [],
      byAmount: { amounts: [7001, 3000, 0], leftOver: 'equally' },
    },
  ],
  [
    'By item, the rest in proportion',
    {
      way: 'item',
      percentages: [],
      byItem: {
        items: [
          { name: 'Wine', amountMinor: 3001, people: ['a', 'c'] },
          { amountMinor: 1200 },
          { name: 'Bread', amountMinor: 0 },
        ],
        leftOver: 'proportion',
      },
    },
  ],
  [
    'By item, the rest there by the discount alone',
    {
      way: 'item',
      percentages: [],
      byItem: {
        items: [{ name: 'Wine', amountMinor: 10001 }],
        discountMinor: 500,
        leftOver: 'percentage',
        percentages: [100, 0, 0],
      },
    },
  ],
  [
    'By item, no item',
    {
      way: 'item',
      percentages: [],
      byItem: { items: [], leftOver: 'equally' },
    },
  ],
])('a way written as a split reads back as the same way: %s', (_name, way) => {
  const shares = sharesOf(7001, 3000, 0);
  const split = written(10001, shares, way);
  expect(split).toBeDefined();
  expect(
    wayOfMoney({
      amountMinor: 10001,
      currency: 'USD',
      payments: [share('a', 10001)],
      shares,
      split,
    }),
  ).toEqual(way);
});

test('writes no split for Equally or for no way', () => {
  const shares = sharesOf(51, 50);
  expect(
    written(101, shares, { way: 'equally', percentages: [] }),
  ).toBeUndefined();
  expect(written(101, shares, undefined)).toBeUndefined();
});

test('writes a way as a save stores it, whatever the phone stores', () => {
  const shares = sharesOf(60, 41);
  // An item with no name and no amount is no row; a name loses the blanks around it; an
  // item for nobody left names no one; people come in the shares' order.
  expect(
    written(101, shares, {
      way: 'item',
      percentages: [],
      byItem: {
        items: [
          { amountMinor: 0 },
          { name: ' Wine ', amountMinor: 20 },
          { name: '  ', amountMinor: 10, people: ['z'] },
          { name: 'Tea', amountMinor: 5, people: ['b'] },
        ],
        // Everyone listed is everyone.
        leftOver: 'equally',
        between: ['b', 'a'],
      },
    }),
  ).toEqual({
    way: 'item',
    participants: ['a', 'b'],
    rows: [
      { amountMinor: 20, participants: [], name: 'Wine' },
      { amountMinor: 10, participants: [], name: null },
      { amountMinor: 5, participants: ['b'], name: 'Tea' },
    ],
    rest: { kind: 'equally', participants: [] },
  });
  // Amounts that leave nothing: the rest is shared equally by everyone, whatever is kept.
  expect(
    written(101, shares, {
      way: 'amount',
      percentages: [],
      byAmount: { amounts: [60, 41], leftOver: 'proportion' },
    })?.rest,
  ).toEqual({ kind: 'equally', participants: [] });
});

test('money gives no way when the split it carries is not one this app writes', () => {
  const money = (split: unknown, amounts = [60, 41]) =>
    wayOfMoney({
      amountMinor: 101,
      currency: 'USD',
      payments: [share('a', 101)],
      shares: sharesOf(...amounts),
      split: split as never,
    });
  const everyone = { kind: 'equally', participants: [] };
  const row = (
    amountMinor: number,
    participants: string[],
    name: string | null = null,
  ) => ({
    amountMinor,
    participants,
    name,
  });
  const item = (rows: unknown[], rest: unknown = everyone) => ({
    way: 'item',
    participants: ['a', 'b'],
    rows,
    rest,
  });
  expect(money(undefined)).toBeUndefined();
  expect(
    money({
      way: 'equally',
      participants: ['a', 'b'],
      rows: [],
      rest: everyone,
    }),
  ).toBeUndefined();
  // Other people than the shares', or the same in another order.
  expect(money({ ...item([]), participants: ['a'] })).toBeUndefined();
  expect(money({ ...item([]), participants: ['b', 'a'] })).toBeUndefined();
  expect(money(item([row(0, [])]))).toBeUndefined();
  expect(money(item([row(1, [], ' Wine')]))).toBeUndefined();
  expect(
    money(item(Array.from({ length: 101 }, () => row(1, [])))),
  ).toBeUndefined();
  expect(
    money(item([row(60, []), row(41, [])], { kind: 'proportional' })),
  ).toBeUndefined();
  expect(
    money({
      way: 'amount',
      participants: ['a', 'b'],
      rows: [row(0, ['a'])],
      rest: everyone,
    }),
  ).toBeUndefined();
  // At the edges it is one: 100 items, a named item of 0, a name with a blank inside.
  expect(
    money(item(Array.from({ length: 100 }, () => row(1, []))))?.byItem?.items,
  ).toHaveLength(100);
  expect(money(item([row(0, [], 'Red wine')]))?.byItem?.items).toEqual([
    { name: 'Red wine', amountMinor: 0 },
  ]);
});
