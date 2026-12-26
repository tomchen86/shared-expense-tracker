import { compareReceiptAddress, readReceipt } from '..';

// Cases of LEDGER-662.2 and of the addresses of LEDGER-511.1 that the acceptance tests leave open.
// Every address is made up.

/** Pages with these rows, from the top down. */
const pages = (...printed: string[][]) =>
  printed.map((rows) =>
    rows.map((text, index) => ({
      text,
      x: 0.1,
      y: 0.05 + index * 0.05,
      width: Math.min(0.8, text.length * 0.012),
      height: 0.02,
      slope: 0,
    })),
  );
const QUAY = '12 Quay St, Northcote VIC 3070, Australia';

test.each([
  ['a range that shares its last number', ['12-14 Quay St'], '10-14 Quay St'],
  ['a range that holds the number', ['12-14 Quay St'], '12 Quay St'],
  ['a range with a longer dash', ['12\u201314 Quay St'], '12 Quay St'],
  ['a unit before a range', ['Shop 5/12-14 Quay St'], '3/12 Quay St'],
  ['marks within a name', ["12, O'Neil St. "], '12 O\u2019NEIL STREET'],
  ['letters with accents', ['12 Rosé Ave'], '12 ROSÉ AV'],
  ['a hyphen within a name', ['12 Smith-Jones Ct'], '12 Smith-Jones Court'],
  ['a level with a number of its own', ['Level 2 12 Quay St'], QUAY],
  ['a point behind the number', ['12. Quay St'], QUAY],
  ['a range whose ends have letters', ['12a-14b Quay St'], '12A Quay St'],
  [
    'a street of four words',
    ['12 Old South Head Hill Rd'],
    '12 Old South Head Hill Road',
  ],
])('compares %s', (_, printed, address) => {
  expect(compareReceiptAddress(pages(printed), address)).toBe('same');
  const elsewhere = address.replace(/^\S+/, '99');
  expect(compareReceiptAddress(pages(printed), elsewhere)).toBe('another');
});

test('reads the first house of all the pages, and of the rows below it only the next', () => {
  expect(
    compareReceiptAddress(
      pages(
        ['Harbour Deli', 'Soup 6.50'],
        ['12 Quay St', 'Thank you', 'Fernhill NSW 2999'],
      ),
      QUAY,
    ),
  ).toBe('same');
  expect(
    compareReceiptAddress(pages(['12 Quay St'], ['Fernhill Nsw 2999']), QUAY),
  ).toBe('another');
  expect(
    compareReceiptAddress(pages(['12 Quay St'], ['1 Harbour Rd']), QUAY),
  ).toBe('same');
});

test.each([['call in 62701'], ['Room 5 or 97201'], ['Order AB 12345']])(
  'takes no postcode from %s',
  (row) => {
    const address = '123 Main St, Springfield, IL 62702, United States';
    expect(compareReceiptAddress(pages(['123 Main St', row]), address)).toBe(
      'same',
    );
    expect(
      compareReceiptAddress(pages(['123 Main St', 'IL 62701']), address),
    ).toBe('another');
  },
);

test.each([
  ['12 The Old South Head Hill Rd'],
  ['12 Quay St Sec 5'],
  ['12 Quay St, Alley 5'],
])('finds no house in %s', (row) => {
  expect(compareReceiptAddress(pages([row]), row)).toBeUndefined();
});

test('knows a postcode of the capital of the United States', () => {
  const address = '123 Main St, Washington, DC 20001, United States';
  expect(
    compareReceiptAddress(pages(['123 Main St', 'DC 20002']), address),
  ).toBe('another');
});

// U+017F is a small s to a pattern that takes no notice of capitals.
test('answers for an address with a letter that is no s', () => {
  expect(
    compareReceiptAddress(pages(['12 Quay St']), '12 Quay \u017ft'),
  ).toBeUndefined();
});

test.each([['300 W 34TH ST'], ['12 St. Georges Rd, Upper Level']])(
  'does not take the address %s for the store',
  (address) => {
    const read = (first: string) =>
      readReceipt(
        pages([first, 'Soup 6.50', 'Rye Bread 4.00', 'Total 10.50', first]),
        'USD',
      ).store;
    expect(read('Harbour Deli')).toBe('Harbour Deli');
    expect(read(address)).toBeUndefined();
  },
);

// A store's name in front of the house number is no place, also without a state and a postcode.
test('gives the store whose name is also printed in front of its address', () => {
  const { store } = readReceipt(
    pages([
      'Harbour Deli',
      'Soup 6.50',
      'Total 6.50',
      'Harbour Deli 12 Quay St',
      'www.harbourdeli.example',
    ]),
    'USD',
  );
  expect(store).toBe('Harbour Deli');
});

// In small letters each \u0130 is two characters, so the number moves behind the end of the row.
test('gives the store in front of its address when small letters make its name longer', () => {
  const name = '\u0130'.repeat(20);
  const { store } = readReceipt(
    pages([
      name,
      'Soup 6.50',
      'Total 6.50',
      `${name} 12 Quay St, VIC 3070`,
      name,
    ]),
    'USD',
  );
  expect(store).toBe(name);
});

test.each([
  ['a second state', 'Northcote VIC 3070, 12 Quay St, Fernhill NSW 2999'],
  ['its postcode read as the house number', 'Northcote VIC 3070 Quay St'],
])('does not give the town of an address with %s', (_, address) => {
  const { store } = readReceipt(
    pages([
      'Northcote',
      'Harbour Deli',
      'Soup 6.50',
      'Total 6.50',
      'Harbour Deli',
      address,
      'Northcote',
    ]),
    'USD',
  );
  expect(store).toBe('Harbour Deli');
});
