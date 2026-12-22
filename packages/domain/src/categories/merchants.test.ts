import { storeMerchant, storeNameKey, tidyStoreName } from './merchants';

test('takes every tab and every line break in a store name as a space', () => {
  expect(tidyStoreName('ACME\nCAFE\nSYDNEY')).toBe('ACME CAFE SYDNEY');
  expect(tidyStoreName('ACME\tCAFE\tSYDNEY')).toBe('ACME CAFE SYDNEY');
  expect(storeNameKey('ACME\nCAFE\n\tSYDNEY\t')).toBe('acmecafesydney');
  // The merchant's own break is the second one.
  expect(tidyStoreName('SYDNEY\nBURGER\nKING')).toBe('Burger King');
  expect(storeMerchant('SYDNEY\tPIZZA\tHUT')?.name).toBe('Pizza Hut');
});

test.each(['\r\n', '\r', '\u2028', '\u2029'])(
  'takes the line break %j in a store name as one space',
  (lineBreak) => {
    expect(tidyStoreName(`ACME${lineBreak}CAFE`)).toBe('ACME CAFE');
    expect(tidyStoreName(`UBER${lineBreak}EATS`)).toBe('Uber Eats');
    expect(storeMerchant(`UBER${lineBreak}EATS`)?.name).toBe('Uber Eats');
    expect(storeNameKey(`ACME${lineBreak}CAFE`)).toBe('acmecafe');
  },
);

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

test.each([
  // The first "bar" is only part of "barbecue"; the second is a word of its own.
  'STEAM BARBECUE BAR',
  // Two names that are not the merchant's, one after the other.
  "ZARA'S CAFE AMAZON",
  // The same name that is not the merchant's, twice.
  '便宜家具 便宜家電',
  // A Chinese name right after a digit, and one right before a letter.
  'B1便宜家具',
  '嬌滴滴SPA',
])('finds no merchant in %j', (storeName) => {
  expect(storeMerchant(storeName)).toBeUndefined();
  expect(tidyStoreName(storeName)).toBe(storeName);
});
