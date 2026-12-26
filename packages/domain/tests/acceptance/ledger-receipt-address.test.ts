import { compareReceiptAddress, type ReceiptLine } from '../../src';

// Whether a store's address is the one that a receipt prints (LEDGER-662.2). Every receipt, shop
// and address here is made up, or is a place of the tests of the Store sheet. What has no answer
// stands beside what has one, in the same test: a comparison that never answers does not pass.

const QUAY = '12 Quay St, Northcote VIC 3070, Australia';
/** The same number and street in another town. */
const FERNHILL = '12 Quay St, Fernhill NSW 2999, Australia';
const PRINTED = '12 Quay St, Northcote VIC 3070';

/**
 * A receipt that prints these rows below its store's name and `foot` at its end. Its lines come
 * from the bottom up: text recognition gives them in no order (LEDGER-500.1).
 */
const receipt = (address: readonly string[], foot: readonly string[] = []) => [
  [
    'Harbour Deli',
    ...address,
    '14/10/2026 12:31',
    'Soup 6.50',
    'Rye Bread 4.00',
    'Total 10.50',
    'Come back soon',
    ...foot,
  ]
    .map((text, index): ReceiptLine => ({
      text,
      x: 0.1,
      y: 0.05 + index * 0.05,
      width: Math.min(0.8, text.length * 0.012),
      height: 0.02,
      slope: 0,
    }))
    .reverse(),
];

test.each([
  [[PRINTED], QUAY],
  [['12 QUAY STREET', 'NORTHCOTE VIC 3070'], QUAY],
  [['12 Quay St.'], '12 Quay Street, Northcote VIC 3070, Australia'],
  [['12 Quay Ln'], '12 Quay Lane, Northcote VIC 3070, Australia'],
  [
    ['12 Quay Ln, Northcote VIC 3070'],
    '12 Quay Lane, Northcote VIC 3070, Australia',
  ],
  [
    ['45 QUAY ST MARKET SQUARE NORTHCOTE VIC 3070'],
    '45 Quay St, Northcote VIC 3070, Australia',
  ],
  [
    ['Shop 5, 12 Quay St, Northcote VIC 3070'],
    '5/12 Quay St, Northcote VIC 3070, Australia',
  ],
  [['12-14 Quay St, Northcote VIC 3070'], QUAY],
  [
    ['12-14 Quay St, Northcote VIC 3070'],
    '14 Quay St, Northcote VIC 3070, Australia',
  ],
  [
    ['12-14 Quay St, Northcote VIC 3070'],
    '12-16 Quay St, Northcote VIC 3070, Australia',
  ],
  [
    ['123 MAIN ST', 'SPRINGFIELD, IL 62701'],
    '123 Main St, Springfield, IL 62701, United States',
  ],
  [
    ['123 MAIN ST', 'STORE NO 12345'],
    '123 Main St, Springfield, IL 62701, United States',
  ],
  [
    ['No. 11, Songshou Road, Xinyi District'],
    'No. 11, Songshou Road, Xinyi District, Taipei City, Taiwan 110',
  ],
])("[LEDGER-662.2] %j is the receipt's: %s", (printed, address) => {
  expect(compareReceiptAddress(receipt(printed), address)).toBe('same');
});

test.each([
  ['the number', [PRINTED], '14 Quay St, Northcote VIC 3070, Australia'],
  ['its letter', [PRINTED], '12A Quay St, Northcote VIC 3070, Australia'],
  ['the street', [PRINTED], '12 Mill St, Northcote VIC 3070, Australia'],
  ['its last word', [PRINTED], '12 Quay Rd, Northcote VIC 3070, Australia'],
  [
    'a street that begins with a word for one',
    ['12 ST KILDA RD', 'NORTHCOTE VIC 3070'],
    '12 St Georges Rd, Northcote VIC 3070, Australia',
  ],
  [
    'the number on a street with a number of its own',
    ['300 W 34TH ST', 'NEW YORK, NY 10001'],
    '200 W 34th St, New York, NY 10001, United States',
  ],
  ['the postcode', [PRINTED], FERNHILL],
  [
    'the postcode on the next row',
    ['12 Quay St', 'Northcote VIC 3070'],
    FERNHILL,
  ],
  [
    'the postcode of a corner',
    ['Cnr Quay St & Mill Rd, Northcote VIC 3070'],
    FERNHILL,
  ],
])(
  '[LEDGER-662.2] tells another address by %s',
  (_, printed: string[], address: string) => {
    expect(compareReceiptAddress(receipt(printed), address)).toBe('another');
  },
);

test.each([
  [
    'a corner in the same postcode',
    ['Cnr Quay St & Mill Rd, Northcote VIC 3070'],
    QUAY,
  ],
  ['no address on the receipt', [], QUAY],
  ['no street in the address', [PRINTED], 'Quayside Centre, Northcote'],
  [
    'a road with sections',
    ['No. 68, Section 5, Xinyi Road, Xinyi District'],
    'No. 133, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110',
  ],
  [
    'a lane',
    ['No. 3, Lane 12, Songshan Road'],
    'No. 8, Lane 12, Songshan Road, Xinyi District, Taipei City, Taiwan 110',
  ],
  [
    'a lane in short',
    ['No. 3, Ln. 12, Songshan Rd.'],
    'No. 8, Ln. 12, Songshan Rd., Xinyi District, Taipei City, Taiwan 110',
  ],
  [
    'a lane in short without its point',
    ['No. 3, Ln 12, Songshan Rd'],
    'No. 8, Ln 12, Songshan Rd, Xinyi District, Taipei City, Taiwan 110',
  ],
  [
    'an alley in short',
    ['No. 3, Aly. 12, Songshan Rd.'],
    'No. 8, Aly. 12, Songshan Rd., Xinyi District, Taipei City, Taiwan 110',
  ],
])(
  '[LEDGER-662.2] has no answer for %s',
  (_, printed: string[], address: string) => {
    expect(compareReceiptAddress(receipt([PRINTED]), QUAY)).toBe('same');
    expect(compareReceiptAddress(receipt(printed), address)).toBeUndefined();
  },
);

test("[LEDGER-662.2] goes by the first address, not by a head office's at the foot", () => {
  const pages = receipt(
    ['12 Quay St, Northcote'],
    ['Head office: 1 Harbour Rd, Fernhill NSW 2999'],
  );
  expect(compareReceiptAddress(pages, QUAY)).toBe('same');
  expect(
    compareReceiptAddress(pages, '1 Harbour Rd, Fernhill NSW 2999, Australia'),
  ).toBe('another');
});
