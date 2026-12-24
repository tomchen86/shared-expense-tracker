import type { Store } from './expenses';
import { usedStore } from './scanned-store';

// Which store used before a receipt is of: cases of LEDGER-661.1 that the acceptance tests leave
// open. Every shop and address is made up, but for the merchant on the list.

const store = (name: string, address: string | null = null): Store => ({
  name,
  address,
  latitude: null,
  longitude: null,
});
/** A page with these rows. */
const page = (...rows: string[]) => [
  rows.map((text, index) => ({
    text,
    x: 0.1,
    y: 0.05 + index * 0.05,
    width: 0.5,
    height: 0.02,
    slope: 0,
  })),
];
const QUAY = '12 Quay St, Northcote VIC 3070, Australia';
const MILL = '8 Mill Rd, Northcote VIC 3070, Australia';
const AT_QUAY = page('A shop', '12 Quay St, Northcote VIC 3070');

test.each([
  [
    'two shops of a merchant under names of their own at one address',
    'STARBUCKS NORTHCOTE',
    [store('Starbucks', QUAY), store('Starbucks Quayside', QUAY)],
  ],
  [
    'a merchant typed by hand under two names',
    'STARBUCKS NORTHCOTE',
    [store('Starbucks'), store('Starbucks Northcote')],
  ],
  [
    'two stores whose one address is written in two ways',
    'Harbour Deli',
    [
      store('Harbour Deli', QUAY),
      store('Harbour Deli', '12 Quay Street, Northcote VIC 3070'),
    ],
  ],
  [
    'a store with only a name beside one whose address cannot be compared',
    'Harbour Deli',
    [store('Harbour Deli'), store('Harbour Deli', 'Quayside Centre')],
  ],
  [
    'a branch of a merchant whose address cannot be compared',
    'STARBUCKS NORTHCOTE',
    [store('Starbucks', 'Quayside Centre')],
  ],
  [
    'another shop at the printed address',
    'Harbour Deli',
    [store('Elm Grocer', QUAY)],
  ],
])('finds none in %s', (_, printed, stores) => {
  expect(usedStore(stores, printed, AT_QUAY)).toBeUndefined();
  expect(usedStore([...stores].reverse(), printed, AT_QUAY)).toBeUndefined();
});

test.each([
  [
    'the one whose address cannot be compared, when it is the only one',
    [store('Harbour Deli', MILL), store('HARBOUR DELI', 'Quayside Centre')],
    1,
  ],
  [
    'the first of three that are alike, whatever else is on the list',
    [store('Elm Grocer'), store('Harbour Deli'), store('harbour deli')],
    1,
  ],
])('finds %s', (_, stores, at) => {
  expect(usedStore(stores, 'Harbour Deli', AT_QUAY)).toBe(stores[at]);
});
