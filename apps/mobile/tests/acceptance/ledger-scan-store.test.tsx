import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { act } from '@testing-library/react-native';
import type { MapCenter } from '../../src/ledger/map-search';
import type { Store } from '../../src/ledger/expenses';
import type { Database } from '../../src/storage';
import {
  expectFormClosed,
  fillForm,
  phoneDatabase,
  press,
  resetPhone,
  setRegionCurrency,
  startExpenses,
  storedExpenses,
  watchAlerts,
} from './ledger-expense-app';
import {
  DELI,
  DELI_FILLED,
  GROCER,
  SIGN,
  doScan,
  formShows,
  openNewExpenseAtRest,
  scanButton,
  scanEnds,
  setScanning,
  showsReading,
} from './ledger-scan-app';
import {
  MILL_RD,
  NO_ADDRESS,
  NO_STORE_READ,
  QUAY_ST,
  named,
  phoneHas,
  receiptOf,
  storeShown,
} from './ledger-scan-store-app';
import {
  SEARCH_STORES,
  cancelStoreSheet,
  chooseInStoreMenu,
  chooseStore,
  chooseStoreOption,
  isDoneDisabled,
  mapSearches,
  openStoreSheet,
  pressDone,
  pressReturn,
  pressStoreChoice,
  removeStore,
  resetMap,
  storeChoices,
  storeMenuRows,
  storeRow,
  storeSearchField,
  typeInSearch,
  wait,
} from './ledger-store-app';
import {
  hold,
  letAllGo,
  resetScanner,
  userChooses,
  type StandInPage,
} from './receipt-scanner-stand-in';
import { allowWrites, settle } from './shell-appearance-app';
import { invoiceCodes } from './taiwan-invoice-codes';

// The store that a scan brings to New Expense (LEDGER-660.1, LEDGER-661.1, LEDGER-663.1,
// LEDGER-666.1), and that nothing of a receipt is searched for on the map until the user opens the
// search (LEDGER-552.3). The text of made-up receipts goes through the app's own scan and the
// domain package's readReceipt, and the stores used before are in the phone's database.
//
// Runs on iOS. Each test starts the app on a phone database file of its own, in Taipei on
// 2026-10-30, in a region whose currency is USD unless the test sets another.

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('./receipt-scanner-stand-in'),
);

jest.mock('../../src/ledger/map-search', () => ({
  searchMapPlaces: (text: string, center?: MapCenter) =>
    jest
      .requireActual<typeof import('./ledger-store-app')>('./ledger-store-app')
      .searchMapPlacesForTests(text, center),
}));

// Not virtual, as in ledger-expense-form.test.tsx.
jest.mock('expo-localization', () => {
  const phone = () =>
    jest.requireActual<typeof import('./ledger-expense-app')>(
      './ledger-expense-app',
    );
  return {
    ...jest.requireActual<object>('expo-localization'),
    getLocales: () => phone().phoneLocales(),
    getCalendars: () => phone().phoneCalendars(),
    useLocales: () => phone().phoneLocales(),
    useCalendars: () => phone().phoneCalendars(),
  };
});

let directory: string;
let file: string;
let alerts: ReturnType<typeof watchAlerts>;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-store-'));
  file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabase(file);
  allowWrites();
  resetPhone();
  resetScanner();
  resetMap();
  alerts = watchAlerts();
});

afterEach(async () => {
  letAllGo();
  await settle();
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

const NONE = ['None'];
const DELI_ON_QUAY_ST = [QUAY_ST.name, QUAY_ST.address];
const NIGHT_MARKET = 'Night market stall';

/** Opens New Expense on a phone with an expense at each of these stores, the last one the latest. */
async function openFormAfter(...stores: Store[]) {
  await startExpenses();
  await setScanning(true);
  await phoneHas(file, ...stores.map((store) => ({ store })));
  await openNewExpenseAtRest();
}

/** An invoice of 2026-10-16, whose codes say no store's name (LEDGER-602.1). */
const invoice = (): StandInPage => ({
  codes: invoiceCodes({ date: '1151016' }),
});

/** What was searched for on the map, and the text in the Store sheet's field. */
const searched = () => mapSearches().map(({ text }) => text);
const searchText = () => String(storeSearchField()!.props.value);

/** Scans a receipt of one page, and does something while it is being read. */
async function scanWhileReading(
  scanned: StandInPage,
  meanwhile: () => Promise<void>,
) {
  userChooses([scanned]);
  const reading = hold('recognize 0');
  await scanButton().tap();
  expect(showsReading()).toBe(true);
  await meanwhile();
  reading();
  await scanEnds();
}

/** Chooses the option of the Store menu that is marked as selected. */
async function chooseMarkedOption() {
  const marked = storeMenuRows().findIndex(([, , isSelected]) => isSelected);
  expect(marked).toBeGreaterThanOrEqual(0);
  await chooseStoreOption(marked);
}
/** Chooses the deli on Quay St in the list of the Store sheet. */
async function chooseDeliOnSheet() {
  await openStoreSheet();
  await pressStoreChoice(`Harbour Deli, ${QUAY_ST.address}`);
}

// The scanned store name

test('[LEDGER-660.1] names a merchant on the list as the list does, in the title and in the search', async () => {
  await openFormAfter();

  await doScan([receiptOf('STARBUCKS NORTHCOTE')]);
  expect(formShows()).toEqual({ ...DELI_FILLED, title: 'Starbucks' });

  await openStoreSheet();
  await wait(350);
  expect(searchText()).toBe('Starbucks');
  expect(searched()).toEqual(['Starbucks']);
  await cancelStoreSheet();

  await press('Add');
  await expectFormClosed();
  expect(await storedExpenses()).toEqual([
    expect.objectContaining({ title: 'Starbucks', amountMinor: 1050 }),
  ]);
});

test('[LEDGER-660.1] names another store as the receipt prints it', async () => {
  await openFormAfter();

  await doScan([receiptOf('HARBOUR DELI')]);
  expect(formShows().title).toBe('HARBOUR DELI');

  await openStoreSheet();
  expect(searchText()).toBe('HARBOUR DELI');
});

// The store used before

test('[LEDGER-661.1] fills in the only store of the name, with its short address and location, and says nothing', async () => {
  await openFormAfter(QUAY_ST);

  await doScan([DELI]);

  expect(storeShown()).toEqual(DELI_ON_QUAY_ST);
  expect(formShows()).toEqual(DELI_FILLED);
  expect(alerts.shown()).toEqual([]);
  await press('Add');
  await expectFormClosed();
  expect(await storedExpenses()).toContainEqual(
    expect.objectContaining({ title: 'Harbour Deli', store: QUAY_ST }),
  );
});

/** A case: what it is, the stores used before, the receipt, and what the Store row then shows. */
type Case = [
  what: string,
  stores: Store[],
  receipt: StandInPage,
  shown: (string | null)[],
];
const STARBUCKS = receiptOf('STARBUCKS NORTHCOTE');
const QUAYSIDE: Store = {
  ...named('Starbucks Quayside'),
  address: QUAY_ST.address,
};

test.each<Case>([
  [
    'the branch whose address is printed',
    [QUAY_ST, MILL_RD],
    DELI,
    DELI_ON_QUAY_ST,
  ],
  [
    'the branch whose address is printed, not one without an address',
    [QUAY_ST, named('Harbour Deli')],
    DELI,
    DELI_ON_QUAY_ST,
  ],
  [
    'the only branch for a receipt without an address',
    [MILL_RD],
    NO_ADDRESS,
    ['Harbour Deli', MILL_RD.address],
  ],
  [
    'a store without an address beside another branch',
    [named('Harbour Deli'), MILL_RD],
    DELI,
    ['Harbour Deli'],
  ],
  [
    'a store of the same name in capitals',
    [named('HARBOUR DELI')],
    DELI,
    ['HARBOUR DELI'],
  ],
  [
    'a merchant by the name of the list',
    [named('Starbucks')],
    STARBUCKS,
    ['Starbucks'],
  ],
  [
    'a merchant by the printed name',
    [named('Starbucks Northcote')],
    STARBUCKS,
    ['Starbucks Northcote'],
  ],
  [
    'a merchant under another name at the printed address',
    [QUAYSIDE],
    STARBUCKS,
    ['Starbucks Quayside', QUAY_ST.address],
  ],
  [
    'the one used last of two that are typed apart',
    [named('Harbour Deli'), named('HARBOUR DELI')],
    DELI,
    ['HARBOUR DELI'],
  ],
  [
    'a store that the menu no longer lists',
    [QUAY_ST, ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => named(`Shop ${n}`))],
    DELI,
    DELI_ON_QUAY_ST,
  ],
])('[LEDGER-661.1] fills in %s', async (_, stores, scanned, shown) => {
  await openFormAfter(...stores);

  await doScan([scanned]);

  expect(storeShown()).toEqual(shown);
  expect(alerts.shown()).toEqual([]);
});

test.each<[what: string, stores: Store[], receipt: StandInPage]>([
  ['another branch than the receipt’s', [MILL_RD], DELI],
  [
    'either of two branches for a receipt without an address',
    [QUAY_ST, MILL_RD],
    NO_ADDRESS,
  ],
  [
    'a store whose name only begins the same',
    [named('Harbour Deli Airport')],
    DELI,
  ],
  [
    'a merchant’s only branch for a receipt without an address',
    [{ ...MILL_RD, name: 'Starbucks' }],
    receiptOf('STARBUCKS NORTHCOTE', null),
  ],
  [
    'a merchant under another name at another address',
    [{ ...QUAYSIDE, address: MILL_RD.address }],
    STARBUCKS,
  ],
  [
    'a merchant under another name without an address',
    [named('Starbucks Quayside')],
    STARBUCKS,
  ],
])('[LEDGER-661.1] does not fill in %s', async (_, stores, scanned) => {
  await openFormAfter(...stores, named('Elm Grocer'));

  await doScan([scanned]);
  expect(storeShown()).toEqual(NONE);
  expect(formShows()).toMatchObject({ amount: '10.50', date: '2026-10-14' });
  expect(alerts.shown()).toEqual([]);

  // On the same phone, a store that is the receipt's is filled in.
  await doScan([GROCER]);
  expect(storeShown()).toEqual(['Elm Grocer']);
});

test('[LEDGER-661.1] fills in the one used last of two that differ only in the location', async () => {
  const measured = { ...QUAY_ST, latitude: -37.7702, longitude: 144.9984 };
  await openFormAfter(QUAY_ST, measured);

  await doScan([DELI]);
  expect(storeShown()).toEqual(DELI_ON_QUAY_ST);

  await press('Add');
  await expectFormClosed();
  expect(await storedExpenses()).toContainEqual(
    expect.objectContaining({ title: 'Harbour Deli', store: measured }),
  );
});

test.each(
  ['before the scan', 'while the receipt is read'].flatMap((when) =>
    (
      [
        ['a store', false, [NIGHT_MARKET]],
        ['No Store', true, NONE],
      ] as const
    ).map((each) => [when, ...each] as const),
  ),
)(
  '[LEDGER-661.1] keeps what the user chose %s: %s',
  async (when, _, isRemoved, shown) => {
    const choose = async () => {
      await chooseStore(NIGHT_MARKET);
      if (isRemoved) await removeStore();
    };
    await openFormAfter(QUAY_ST);

    if (when === 'before the scan') await choose();
    await scanWhileReading(DELI, async () => {
      if (when !== 'before the scan') await choose();
    });

    expect(storeShown()).toEqual(shown);
    expect(formShows()).toEqual(DELI_FILLED);

    // A form on which the user chose nothing gets the store.
    await press('Add');
    await expectFormClosed();
    await openNewExpenseAtRest();
    await doScan([DELI]);
    expect(storeShown()).toEqual(DELI_ON_QUAY_ST);
  },
);

// Search Stores…

test.each([
  ['Done', pressDone],
  ['the return key', pressReturn],
])(
  '[LEDGER-663.1] opens the search with the name of a store not used before, for %s to choose',
  async (_, choose) => {
    await openFormAfter();
    await doScan([DELI]);

    await openStoreSheet();
    await wait(350);

    expect(searchText()).toBe('Harbour Deli');
    expect(storeSearchField()!.props.autoFocus).toBe(true);
    expect(isDoneDisabled()).toBe(false);
    expect(searched()).toEqual(['Harbour Deli']);
    expect(storeChoices()).toEqual(['Use “Harbour Deli”']);

    await choose();
    expect(storeShown()).toEqual(['Harbour Deli']);
  },
);

test('[LEDGER-663.1] opens the search with the store’s name also when the scan filled in a branch, whatever the title is', async () => {
  await openFormAfter(QUAY_ST);
  await fillForm({ title: 'Coffee' });
  await doScan([DELI]);
  expect(formShows()).toEqual({ ...DELI_FILLED, title: 'Coffee' });

  await openStoreSheet();

  expect(searchText()).toBe('Harbour Deli');
  expect(storeChoices()[0]).toBe(`Harbour Deli, ${QUAY_ST.address}`);
});

test('[LEDGER-663.1] has the name again after another was typed over it and the search canceled', async () => {
  await openFormAfter();
  await doScan([DELI]);
  await openStoreSheet();
  await typeInSearch('Elm');

  await cancelStoreSheet();
  expect(storeShown()).toEqual(NONE);

  await openStoreSheet();
  expect(searchText()).toBe('Harbour Deli');
});

test.each([
  ['No Store', removeStore],
  ['a store', () => chooseStore(NIGHT_MARKET)],
])(
  '[LEDGER-663.1] opens the search empty once the user chose %s, until another scan',
  async (_, choose) => {
    await openFormAfter(QUAY_ST);
    await doScan([DELI]);
    expect(storeShown()).toEqual(DELI_ON_QUAY_ST);
    await choose();

    await openStoreSheet();
    expect(searchText()).toBe('');
    await cancelStoreSheet();

    await doScan([GROCER]);
    await openStoreSheet();
    expect(searchText()).toBe('Elm Grocer');
  },
);

test.each([
  ['a store', false],
  ['No Store', true],
])(
  '[LEDGER-663.1] opens the search with the name when the user chose %s before the scan gave it',
  async (_, isRemoved) => {
    await openFormAfter(QUAY_ST);

    await scanWhileReading(DELI, async () => {
      await chooseStore(NIGHT_MARKET);
      if (isRemoved) await removeStore();
    });

    await openStoreSheet();
    expect(searchText()).toBe('Harbour Deli');
  },
);

test.each([
  ['with the name', 'marked in the menu', chooseMarkedOption, 'Harbour Deli'],
  ['empty', 'in the list of the sheet', chooseDeliOnSheet, ''],
])(
  '[LEDGER-663.1] opens the search %s once the user chose the form’s store %s',
  async (_, __, choose, text) => {
    await openFormAfter(QUAY_ST);
    await doScan([DELI]);
    expect(storeShown()).toEqual(DELI_ON_QUAY_ST);

    await choose();
    expect(storeShown()).toEqual(DELI_ON_QUAY_ST);

    await openStoreSheet();
    expect(searchText()).toBe(text);
  },
);

test.each([
  ['that is empty', [], DELI, '', [], 'Harbour Deli'],
  [
    'with the first receipt’s name',
    [DELI],
    GROCER,
    'Harbour Deli',
    ['Harbour Deli'],
    'Elm Grocer',
  ],
])(
  '[LEDGER-663.1] [LEDGER-552.3] leaves an open search %s as it is when a scan ends',
  async (_, before, scanned, text, sent, next) => {
    await openFormAfter(QUAY_ST, named('Elm Grocer'));
    for (const page of before) await doScan([page]);

    let listed: string[] = [];
    await scanWhileReading(scanned, async () => {
      await openStoreSheet();
      await wait(350);
      expect(searchText()).toBe(text);
      listed = storeChoices();
      expect(listed).toContain(`Harbour Deli, ${QUAY_ST.address}`);
    });
    await wait(60_000);

    expect(searchText()).toBe(text);
    expect(storeChoices()).toEqual(listed);
    expect(searched()).toEqual(sent);

    await cancelStoreSheet();
    await openStoreSheet();
    expect(searchText()).toBe(next);
  },
);

test.each([
  ['a receipt without a store', 'USD', () => NO_STORE_READ],
  ['an invoice', 'TWD', invoice],
])(
  '[LEDGER-663.1] opens the search empty after %s',
  async (_, currency, second) => {
    setRegionCurrency(currency);
    await openFormAfter();
    await doScan([DELI]);
    await openStoreSheet();
    expect(searchText()).toBe('Harbour Deli');
    await cancelStoreSheet();

    await doScan([second()]);

    await openStoreSheet();
    expect(searchText()).toBe('');
  },
);

test.each([
  ['a phone without expenses', []],
  ['a phone with a branch used before', [QUAY_ST]],
])(
  '[LEDGER-552.3] searches the map for the name of the store alone, and only once the search is open, on %s',
  async (_, stores) => {
    await openFormAfter(...stores);
    await doScan([DELI]);
    await wait(60_000);
    // The system opens the menu and tells the row.
    await act(async () => storeRow()!.props.onOpen?.());
    await wait(60_000);
    expect(mapSearches()).toEqual([]);

    await chooseInStoreMenu(SEARCH_STORES);
    await wait(60_000);

    expect(searched()).toEqual(['Harbour Deli']);
  },
);

// Another receipt

test.each([
  ['another store’s', 'USD', () => GROCER, [QUAY_ST], NONE],
  [
    'another store’s, used before',
    'USD',
    () => GROCER,
    [named('Elm Grocer'), QUAY_ST],
    ['Elm Grocer'],
  ],
  ['one without a store', 'USD', () => NO_STORE_READ, [QUAY_ST], NONE],
  ['an invoice', 'TWD', invoice, [QUAY_ST], NONE],
])(
  '[LEDGER-666.1] takes the first receipt’s store off for %s',
  async (_, currency, second, stores, shown) => {
    setRegionCurrency(currency);
    await openFormAfter(...stores);
    await doScan([DELI]);
    expect(storeShown()).toEqual(DELI_ON_QUAY_ST);

    await doScan([second()]);

    expect(storeShown()).toEqual(shown);
  },
);

test('[LEDGER-666.1] keeps the store that the user chose after the first receipt', async () => {
  await openFormAfter(MILL_RD, QUAY_ST);
  await doScan([DELI]);
  expect(storeShown()).toEqual(DELI_ON_QUAY_ST);
  await chooseStoreOption(
    storeMenuRows().findIndex(([, detail]) => detail === MILL_RD.address),
  );

  await doScan([GROCER]);

  expect(storeShown()).toEqual(['Harbour Deli', MILL_RD.address]);
  expect(formShows().title).toBe('Elm Grocer');
});

test.each([
  ['takes off', 'marked in the menu', chooseMarkedOption, NONE],
  ['keeps', 'in the list of the sheet', chooseDeliOnSheet, DELI_ON_QUAY_ST],
])(
  '[LEDGER-666.1] %s the first receipt’s store when the user chose it again %s',
  async (_, __, choose, shown) => {
    await openFormAfter(QUAY_ST);
    await doScan([DELI]);
    expect(storeShown()).toEqual(DELI_ON_QUAY_ST);
    await choose();
    expect(storeShown()).toEqual(DELI_ON_QUAY_ST);

    await doScan([GROCER]);

    expect(formShows().title).toBe('Elm Grocer');
    expect(storeShown()).toEqual(shown);
  },
);

test.each([
  ['is canceled', null],
  ['reads nothing', [SIGN]],
])(
  '[LEDGER-666.1] keeps the first receipt’s store when the second scan %s',
  async (_, second) => {
    await openFormAfter(QUAY_ST);
    await doScan([DELI]);

    userChooses(second);
    await scanButton().tap();
    await scanEnds();

    expect(storeShown()).toEqual(DELI_ON_QUAY_ST);
  },
);
