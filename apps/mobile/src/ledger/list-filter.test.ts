import { NO_FILTER, hasFilter, sameFilter } from './list-filter';

test.each(['categories', 'stores', 'ledgers', 'payers'] as const)(
  'compares %s by membership regardless of selection order',
  (field) => {
    const filter = { ...NO_FILTER, [field]: ['a', 'b'] };
    expect(sameFilter(filter, { ...filter, [field]: ['b', 'a'] })).toBe(true);
    expect(sameFilter(filter, { ...filter, [field]: ['a', 'c'] })).toBe(false);
  },
);

test('a filter stored before there was a store condition is one with none chosen', () => {
  const filter = { ...NO_FILTER, currency: 'USD' };
  expect(filter).not.toHaveProperty('stores');
  expect(sameFilter(filter, { ...filter, stores: [] })).toBe(true);
  // An expense without a store is not one whose store has the name of that choice.
  expect(
    sameFilter(
      { ...filter, stores: [null] },
      { ...filter, stores: ['No Store'] },
    ),
  ).toBe(false);
  expect(hasFilter({ ...NO_FILTER, stores: [] })).toBe(false);
  expect(hasFilter({ ...NO_FILTER, stores: [null] })).toBe(true);
});

test.each<[string, string, boolean]>([
  ['', '0', false],
  ['0.', '.000', true],
  ['.5', '000.500', true],
  ['9007199254740992', '9007199254740993', false],
  ['1.000000000000000001', '1.000000000000000002', false],
])('compares bounds %p and %p exactly', (left, right, equal) => {
  expect(
    sameFilter({ ...NO_FILTER, min: left }, { ...NO_FILTER, min: right }),
  ).toBe(equal);
});
