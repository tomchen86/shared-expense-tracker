import { expenseSplit, splitShares, typedPercentage, wayOf } from './split';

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

test('names the way a save stores', () => {
  expect(wayOf({ participants: ['a'] })).toBe('equally');
  expect(wayOf({ participants: ['a'], percentages: [100] })).toBe('percentage');
  expect(wayOf({ shares: [share('a', 1)] })).toBeUndefined();
});

test('gives an expense its stored way, Equally for an even split with none, and otherwise no way', () => {
  const none = { splitWay: null, splitPercentages: '{}' };
  const even = { amountMinor: 101, shares: [share('a', 51), share('b', 50)] };
  const uneven = { amountMinor: 101, shares: [share('a', 71), share('b', 30)] };
  expect(expenseSplit(even, none)).toEqual({ way: 'equally', percentages: [] });
  expect(expenseSplit(uneven, none)).toBeUndefined();
  expect(
    expenseSplit(uneven, {
      splitWay: 'percentage',
      splitPercentages: '{"b":30,"a":70}',
    }),
  ).toEqual({ way: 'percentage', percentages: [70, 30] });
  expect(
    expenseSplit(even, { splitWay: 'equally', splitPercentages: '{}' }),
  ).toEqual({ way: 'equally', percentages: [] });
});
