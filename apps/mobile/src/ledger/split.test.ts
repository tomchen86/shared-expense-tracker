import {
  expenseSplit,
  splitShares,
  typedPercentage,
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
    splitItems: '[]',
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
