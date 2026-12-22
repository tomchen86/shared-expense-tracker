import { storeMerchant, storeNameKey, tidyStoreName } from './merchants';

test('takes every tab and every line break in a store name as a space', () => {
  expect(tidyStoreName('ACME\nCAFE\nSYDNEY')).toBe('ACME CAFE SYDNEY');
  expect(tidyStoreName('ACME\tCAFE\tSYDNEY')).toBe('ACME CAFE SYDNEY');
  expect(storeNameKey('ACME\nCAFE\n\tSYDNEY\t')).toBe('acmecafesydney');
  // The merchant's own break is the second one.
  expect(tidyStoreName('SYDNEY\nBURGER\nKING')).toBe('Burger King');
  expect(storeMerchant('SYDNEY\tPIZZA\tHUT')?.name).toBe('Pizza Hut');
});

test.each([
  ['KFC STARBUCKS', 'Starbucks'],
  ['STARBUCKS KFC', 'Starbucks'],
  ['NIKE ZARA', 'Nike'],
  ['ZARA NIKE', 'Zara'],
  ['UBER\nEATS', 'Uber Eats'],
])(
  'finds the same one of two merchants for the category and for the name to show in %j',
  (storeName, name) => {
    expect(storeMerchant(storeName)?.name).toBe(name);
    expect(tidyStoreName(storeName)).toBe(name);
  },
);
