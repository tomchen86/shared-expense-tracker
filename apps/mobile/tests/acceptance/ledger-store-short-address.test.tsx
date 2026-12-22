import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { within } from '@testing-library/react-native';
import {
  addExpense,
  editExpense,
  expectFormClosed,
  fillForm,
  formButton,
  openEditExpense,
  openNewExpense,
  phoneDatabase,
  press,
  resetPhone,
  restart,
  startExpenses,
  storedExpenses,
  watchAlerts,
} from './ledger-expense-app';
import { detailLines } from './ledger-expense-list-app';
import { allowWrites } from './shell-appearance-app';
import {
  DIN_TAI_FUNG,
  DIN_TAI_FUNG_SHORT,
  ELEPHANT_MOUNTAIN,
  NANJING_SHORT,
  NO_STORE,
  SEARCH_STORES,
  STARBUCKS_NANJING,
  STARBUCKS_XINYI,
  XINYI_SHORT,
  addExpenseAt,
  chooseStore,
  chooseStoreOption,
  detailMapAsRead,
  formText,
  mapFinds,
  openDetailsWithMap,
  openStoreSheet,
  placeName,
  pressStoreChoice,
  removeStore,
  resetMap,
  storeChoices,
  storeMenuRows,
  storeSheet,
  typeInSearch,
  wait,
} from './ledger-store-app';
import type { MapPlace } from '../../src/ledger/map-search';
import type { Database } from '../../src/storage';

// A store's short address (LEDGER-480.1 to LEDGER-486.1), on iOS: the places the map finds
// carry one, as on iOS 26, or the parts it is built from, as before it, and the Store menu
// shows it where two options have one name. Each test starts the app on a phone database
// file of its own, as ledger-store.test.tsx does; ledger-store-android.test.tsx has
// Android's. What an expense keeps is read back as the app reads it (listExpenses).

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));

jest.mock('../../src/ledger/map-search', () =>
  jest.requireActual('./map-stand-in'),
);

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
let alerts: ReturnType<typeof watchAlerts>;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'short-addresses-'));
  const file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabase(file);
  allowWrites();
  resetPhone();
  resetMap();
  alerts = watchAlerts();
});

afterEach(() => {
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

/** The stores of ledger-store-app, with the short address the map gives for each. */
const XINYI = { ...STARBUCKS_XINYI, shortAddress: XINYI_SHORT };
const NANJING = { ...STARBUCKS_NANJING, shortAddress: NANJING_SHORT };
const DA_AN = { ...DIN_TAI_FUNG, shortAddress: DIN_TAI_FUNG_SHORT };

/** Three stores in one building, which the map gives one short address: it leaves out the floor. */
const SONGREN_SHORT = '信義區 松仁路100號';
const SONGREN_1: MapPlace = {
  name: 'Starbucks',
  address: '110台灣臺北市信義區松仁路100號1樓',
  latitude: 25.034501,
  longitude: 121.567601,
  shortAddress: SONGREN_SHORT,
};
const SONGREN_6: MapPlace = {
  ...SONGREN_1,
  address: '110台灣臺北市信義區松仁路100號6樓之1',
  latitude: 25.034502,
};
const DIN_ON_SONGREN: MapPlace = {
  ...SONGREN_1,
  name: 'Din Tai Fung',
  address: '110台灣臺北市信義區松仁路100號7樓',
  latitude: 25.034503,
};

const STALL = {
  name: 'Night market stall',
  address: null,
  latitude: null,
  longitude: null,
};

async function expenseTitled(title: string) {
  const found = (await storedExpenses()).find(
    (expense) => expense.title === title,
  );
  if (found === undefined) throw new Error(`No expense titled ${title}`);
  return found;
}

const idOf = async (title: string) => (await expenseTitled(title)).id;

/** The store the expense titled `title` keeps, or undefined when it has none. */
const storeOf = async (title: string) => (await expenseTitled(title)).store;

/** Starts with Coffee at Starbucks on Xinyi Road, then Latte at the one on Nanjing East Road. */
async function startWithTwoBranches() {
  const app = await startExpenses();
  await addExpenseAt(XINYI, { title: 'Coffee' });
  await addExpenseAt(NANJING, { title: 'Latte' });
  return app;
}

/**
 * Adds an expense at Starbucks on Xinyi Road for each of `given`, what the map gives of the
 * place besides, and returns the short addresses the expenses keep, in order.
 */
async function shortAddressesKept(given: Partial<MapPlace>[]) {
  const kept: (string | undefined)[] = [];
  for (const [index, more] of given.entries()) {
    const title = `Coffee ${index + 1}`;
    await addExpenseAt({ ...STARBUCKS_XINYI, ...more }, { title });
    const store = await storeOf(title);
    // The rest of the store is the map's as before, whatever its short address is.
    expect({ ...store, shortAddress: undefined }).toEqual({
      ...STARBUCKS_XINYI,
      address: more.address ?? STARBUCKS_XINYI.address,
    });
    kept.push(store?.shortAddress);
  }
  return kept;
}

/** The short addresses kept where the map gives these parts and no short address, as before iOS 26. */
const shortAddressesBuilt = (parts: MapPlace['placemark'][]) =>
  shortAddressesKept(parts.map((placemark) => ({ placemark })));

// LEDGER-480.1: the text under a branch's name

test('[LEDGER-253.7] [LEDGER-480.1] shows the short addresses of two branches of one name under their names in the Store menu', async () => {
  await startWithTwoBranches();

  await openNewExpense();

  expect(storeMenuRows()).toEqual([
    ['Starbucks', NANJING_SHORT, false],
    ['Starbucks', XINYI_SHORT, false],
    [SEARCH_STORES, null, false],
  ]);
});

test('[LEDGER-480.1] shows the address of a branch that has no short address next to the short address of one that has, and nothing under a store typed in', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await addExpenseAt('Starbucks', { title: 'Tea' });
  await addExpenseAt(NANJING, { title: 'Latte' });

  await openNewExpense();

  expect(storeMenuRows()).toEqual([
    ['Starbucks', NANJING_SHORT, false],
    ['Starbucks', null, false],
    ['Starbucks', STARBUCKS_XINYI.address, false],
    [SEARCH_STORES, null, false],
  ]);
});

test('[LEDGER-253.7] [LEDGER-480.1] shows the name alone of a store that has a short address and a name no other option has', async () => {
  await startWithTwoBranches();
  await addExpenseAt(DA_AN, { title: 'Lunch' });

  await openNewExpense();

  expect(storeMenuRows()).toEqual([
    ['Din Tai Fung', null, false],
    ['Starbucks', NANJING_SHORT, false],
    ['Starbucks', XINYI_SHORT, false],
    [SEARCH_STORES, null, false],
  ]);
});

test("[LEDGER-480.1] shows the short addresses of the form's store, listed first, and of the store used recently that has its name", async () => {
  await startExpenses();
  await addExpenseAt(XINYI, { title: 'Coffee' });
  await openNewExpense();

  await chooseStore(NANJING);

  expect(storeMenuRows()).toEqual([
    ['Starbucks', NANJING_SHORT, true],
    ['Starbucks', XINYI_SHORT, false],
    [NO_STORE, null, false],
    [SEARCH_STORES, null, false],
  ]);
});

// LEDGER-481.1: branches whose text would be the same

test('[LEDGER-481.1] shows the addresses of two branches in one building, whose short addresses are the same, and the short address of a third', async () => {
  await startExpenses();
  await addExpenseAt(XINYI, { title: 'Coffee' });
  await addExpenseAt(SONGREN_1, { title: 'Tea' });
  await addExpenseAt(SONGREN_6, { title: 'Latte' });

  await openNewExpense();

  expect(storeMenuRows()).toEqual([
    ['Starbucks', SONGREN_6.address, false],
    ['Starbucks', SONGREN_1.address, false],
    ['Starbucks', XINYI_SHORT, false],
    [SEARCH_STORES, null, false],
  ]);
});

test("[LEDGER-481.1] shows the address of a branch whose short address is the address of another that has none, and a third's short address", async () => {
  const queenStreet: MapPlace = {
    name: 'Starbucks',
    address: '1 Queen St, Brisbane',
    latitude: -27.470801,
    longitude: 153.024301,
  };
  const whole = '1 Queen St, Brisbane QLD 4000, Australia';
  await startExpenses();
  await addExpenseAt(XINYI, { title: 'Tea' });
  await addExpenseAt(queenStreet, { title: 'Coffee' });
  await addExpenseAt(
    { ...queenStreet, address: whole, shortAddress: '1 Queen St, Brisbane' },
    { title: 'Latte' },
  );

  await openNewExpense();

  expect(storeMenuRows()).toEqual([
    ['Starbucks', whole, false],
    ['Starbucks', '1 Queen St, Brisbane', false],
    ['Starbucks', XINYI_SHORT, false],
    [SEARCH_STORES, null, false],
  ]);
});

test('[LEDGER-481.1] shows the short addresses of two stores in one building when their names differ', async () => {
  await startExpenses();
  await addExpenseAt(XINYI, { title: 'Coffee' });
  await addExpenseAt(DA_AN, { title: 'Lunch' });
  await addExpenseAt(SONGREN_1, { title: 'Tea' });
  await addExpenseAt(DIN_ON_SONGREN, { title: 'Dinner' });

  await openNewExpense();

  expect(storeMenuRows()).toEqual([
    ['Din Tai Fung', SONGREN_SHORT, false],
    ['Starbucks', SONGREN_SHORT, false],
    ['Din Tai Fung', DIN_TAI_FUNG_SHORT, false],
    ['Starbucks', XINYI_SHORT, false],
    [SEARCH_STORES, null, false],
  ]);
});

test("[LEDGER-481.1] shows the short address of a branch while the other one with it is not in the menu, and both addresses once that one is the form's store, listed first", async () => {
  await startExpenses();
  await addExpenseAt(SONGREN_6, { title: 'Latte' });
  for (let shop = 1; shop <= 6; shop += 1)
    await addExpenseAt(`Shop ${shop}`, { title: `Visit ${shop}` });
  await addExpenseAt(XINYI, { title: 'Coffee' });
  await addExpenseAt(SONGREN_1, { title: 'Tea' });
  const shops = [6, 5, 4, 3, 2, 1].map((shop) => [`Shop ${shop}`, null, false]);

  await openNewExpense();
  expect(storeMenuRows()).toEqual([
    ['Starbucks', SONGREN_SHORT, false],
    ['Starbucks', XINYI_SHORT, false],
    ...shops,
    [SEARCH_STORES, null, false],
  ]);
  await press('Cancel');
  await expectFormClosed();

  await openEditExpense(await idOf('Latte'));
  expect(storeMenuRows()).toEqual([
    ['Starbucks', SONGREN_6.address, true],
    ['Starbucks', SONGREN_1.address, false],
    ['Starbucks', XINYI_SHORT, false],
    ...shops,
    [NO_STORE, null, false],
    [SEARCH_STORES, null, false],
  ]);
});

// LEDGER-482.1: nowhere but in the Store menu

test('[LEDGER-482.1] lists and shows the addresses, not the short addresses, in the Store sheet and under the Store row', async () => {
  await startExpenses();
  await addExpenseAt(NANJING, { title: 'Latte' });
  await openNewExpense();
  await openStoreSheet();
  mapFinds('star', [XINYI]);
  await typeInSearch('star');

  expect(storeChoices().slice(0, 2)).toEqual([
    placeName(STARBUCKS_NANJING),
    placeName(STARBUCKS_XINYI),
  ]);
  for (const short of [NANJING_SHORT, XINYI_SHORT])
    expect(within(storeSheet()).queryByText(short)).toBeNull();
  await pressStoreChoice(placeName(STARBUCKS_XINYI));

  expect(formText(STARBUCKS_XINYI.address!)).not.toBeNull();
  expect(formText(XINYI_SHORT)).toBeNull();
  // The form has it all the same: the Store menu shows it.
  expect(storeMenuRows().slice(0, 2)).toEqual([
    ['Starbucks', XINYI_SHORT, true],
    ['Starbucks', NANJING_SHORT, false],
  ]);
});

test('[LEDGER-482.1] shows the address, not the short address, on the details, and reads it on the store map', async () => {
  await startExpenses();
  await addExpenseAt(XINYI, { title: 'Coffee' });

  await openDetailsWithMap('Coffee');

  expect(detailLines()).toContain(STARBUCKS_XINYI.address);
  expect(detailLines().join('\n')).not.toContain(XINYI_SHORT);
  expect(detailMapAsRead().name).toBe(
    `Map of Starbucks, ${STARBUCKS_XINYI.address}`,
  );
  // The expense keeps it all the same.
  expect(await storeOf('Coffee')).toEqual(XINYI);
});

// LEDGER-483.1: the short address the map gives

test('[LEDGER-483.1] keeps the short address the map gives for the place chosen, beside its name, address and location', async () => {
  await startExpenses();

  await addExpenseAt(XINYI, { title: 'Coffee' });

  expect(await storeOf('Coffee')).toEqual({
    name: 'Starbucks',
    address: STARBUCKS_XINYI.address,
    latitude: 25.032726,
    longitude: 121.568524,
    shortAddress: XINYI_SHORT,
  });
});

test('[LEDGER-483.1] removes a newline and a NUL from the short address the map gives', async () => {
  await startExpenses();

  const [kept] = await shortAddressesKept([
    { shortAddress: 'No. 68\nXinyi Rd\u0000' },
  ]);

  expect(JSON.stringify(kept)).toBe('"No. 68Xinyi Rd"');
});

test('[LEDGER-483.1] keeps no short address where the map gives none, an empty one, or only a newline and a tab', async () => {
  await startExpenses();

  expect(
    await shortAddressesKept([
      { shortAddress: XINYI_SHORT },
      {},
      { shortAddress: '' },
      { shortAddress: '\n\t' },
    ]),
  ).toEqual([XINYI_SHORT, undefined, undefined, undefined]);
});

test('[LEDGER-483.1] keeps no short address of a place that has no address, or none once the characters are removed', async () => {
  const shortAddress = 'Xinyi District';
  await startExpenses();
  await addExpenseAt(
    { ...ELEPHANT_MOUNTAIN, shortAddress },
    { title: 'Sunrise' },
  );
  // Its row in the Store sheet has the name alone, as a place's with no address.
  await openNewExpense();
  await fillForm({ title: 'Sunset', amount: '5.00' });
  await openStoreSheet();
  mapFinds('mountain', [{ ...ELEPHANT_MOUNTAIN, address: '\n', shortAddress }]);
  await typeInSearch('mountain');
  await pressStoreChoice('Elephant Mountain');
  await press('Add');
  await expectFormClosed();
  await addExpenseAt({ ...XINYI, shortAddress }, { title: 'Coffee' });

  expect(await storeOf('Coffee')).toEqual({ ...XINYI, shortAddress });
  expect(await storeOf('Sunrise')).toEqual(ELEPHANT_MOUNTAIN);
  expect(await storeOf('Sunset')).toEqual(ELEPHANT_MOUNTAIN);
});

test('[LEDGER-483.1] keeps the short address the map gives for a place that is on the form already without one, chosen among the stores used recently', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Tea' });
  await openNewExpense();
  await fillForm({ title: 'Coffee', amount: '6.00' });
  await chooseStoreOption(0);

  await chooseStore(XINYI);
  await press('Add');
  await expectFormClosed();

  expect(await storeOf('Coffee')).toEqual(XINYI);
});

// LEDGER-484.1: the short address built before iOS 26

test('[LEDGER-484.1] builds the short address of a place in Taiwan in the order its road is written in, Chinese or English', async () => {
  await startExpenses();

  expect(
    await shortAddressesBuilt([
      { number: '28號', road: '新站路', locality: '板橋區' },
      { number: 'No. 28', road: 'Xinzhan Rd', locality: 'Banqiao District' },
    ]),
  ).toEqual(['板橋區 新站路28號', 'No. 28 Xinzhan Rd, Banqiao District']);
});

test('[LEDGER-484.1] builds the short address of a place in Australia with the number first and the locality last', async () => {
  await startExpenses();

  expect(
    await shortAddressesBuilt([
      { number: '60', road: 'Elizabeth St', locality: 'Melbourne' },
    ]),
  ).toEqual(['60 Elizabeth St, Melbourne']);
});

test('[LEDGER-484.1] takes the order from the road when the locality is in another script', async () => {
  await startExpenses();

  expect(
    await shortAddressesBuilt([
      { number: '406', road: 'Bourke St', locality: '墨爾本' },
      { number: '28號', road: '新站路', locality: 'Banqiao District' },
    ]),
  ).toEqual(['406 Bourke St, 墨爾本', 'Banqiao District 新站路28號']);
});

test('[LEDGER-484.1] takes the order from a Chinese character anywhere in the road, not from an accent in it, nor from the number', async () => {
  await startExpenses();

  expect(
    await shortAddressesBuilt([
      { number: '8', road: 'Rue Saint-Honoré', locality: 'Paris' },
      { number: '28號', road: '101大道', locality: '信義區' },
      { number: '28', road: '新站路', locality: '板橋區' },
    ]),
  ).toEqual([
    '8 Rue Saint-Honoré, Paris',
    '信義區 101大道28號',
    '板橋區 新站路28',
  ]);
});

test('[LEDGER-484.1] leaves out a number that is missing or empty', async () => {
  await startExpenses();

  expect(
    await shortAddressesBuilt([
      { road: 'Swanston St', locality: 'Melbourne' },
      { number: '', road: '新站路', locality: '板橋區' },
    ]),
  ).toEqual(['Swanston St, Melbourne', '板橋區 新站路']);
});

test('[LEDGER-484.1] leaves out a locality that is missing, or empty once a newline is removed', async () => {
  await startExpenses();

  expect(
    await shortAddressesBuilt([
      { number: '60', road: 'Elizabeth St' },
      { number: '28號', road: '新站路', locality: '\n' },
    ]),
  ).toEqual(['60 Elizabeth St', '新站路28號']);
});

test('[LEDGER-484.1] is the road alone when there is neither a number nor a locality', async () => {
  await startExpenses();

  expect(
    await shortAddressesBuilt([{ road: 'Swanston St' }, { road: '新站路' }]),
  ).toEqual(['Swanston St', '新站路']);
});

test('[LEDGER-484.1] builds none for a place with no road, and the store keeps its address', async () => {
  await startExpenses();

  const address = '220692台灣新北市板橋區新站路28號9樓';
  const number = '28號';
  const locality = '板橋區';
  expect(
    await shortAddressesKept([
      { address, placemark: { number, road: '新站路', locality } },
      { address, placemark: { number, locality } },
      { address, placemark: { number, road: '', locality } },
    ]),
  ).toEqual(['板橋區 新站路28號', undefined, undefined]);
});

// LEDGER-485.1: kept with its store

test('[LEDGER-485.1] keeps the short addresses after a restart', async () => {
  const app = await startWithTwoBranches();

  await restart(app);
  await openNewExpense();

  expect(storeMenuRows()).toEqual([
    ['Starbucks', NANJING_SHORT, false],
    ['Starbucks', XINYI_SHORT, false],
    [SEARCH_STORES, null, false],
  ]);
});

test('[LEDGER-485.1] chooses a store used recently with its short address, from the Store menu and from the Store sheet', async () => {
  await startWithTwoBranches();

  await openNewExpense();
  await fillForm({ title: 'Mocha', amount: '6.00' });
  await chooseStoreOption(1);
  await press('Add');
  await expectFormClosed();
  await openNewExpense();
  await fillForm({ title: 'Flat white', amount: '6.00' });
  await openStoreSheet();
  await pressStoreChoice(placeName(STARBUCKS_NANJING));
  await press('Add');
  await expectFormClosed();

  expect(await storeOf('Mocha')).toEqual(XINYI);
  expect(await storeOf('Flat white')).toEqual(NANJING);
});

test('[LEDGER-485.1] keeps the short address when only another field is changed', async () => {
  await startExpenses();
  await addExpenseAt(XINYI, { title: 'Coffee' });

  await editExpense(await idOf('Coffee'), { amount: '6.00' });

  expect((await expenseTitled('Coffee')).amountMinor).toBe(600);
  expect(await storeOf('Coffee')).toEqual(XINYI);
});

test('[LEDGER-485.1] keeps nothing of the short address of a store replaced by one typed in, or by a place the map gives none for', async () => {
  await startExpenses();
  await addExpenseAt(XINYI, { title: 'Coffee' });
  await addExpenseAt(XINYI, { title: 'Tea' });
  expect(await storeOf('Coffee')).toEqual(XINYI);

  await openEditExpense(await idOf('Coffee'));
  await chooseStore('Starbucks');
  await press('Save');
  await expectFormClosed();
  await openEditExpense(await idOf('Tea'));
  await chooseStore(STARBUCKS_NANJING);
  await press('Save');
  await expectFormClosed();

  expect(await storeOf('Coffee')).toEqual({ ...STALL, name: 'Starbucks' });
  expect(await storeOf('Tea')).toEqual(STARBUCKS_NANJING);
});

test('[LEDGER-485.1] keeps nothing of the short address of a store taken off with No Store, also once another store is chosen', async () => {
  await startExpenses();
  await addExpenseAt(XINYI, { title: 'Coffee' });
  expect(await storeOf('Coffee')).toEqual(XINYI);

  await openEditExpense(await idOf('Coffee'));
  await removeStore();
  await press('Save');
  await expectFormClosed();
  expect(await storeOf('Coffee')).toBeUndefined();

  await openEditExpense(await idOf('Coffee'));
  await chooseStore('Night market stall');
  await press('Save');
  await expectFormClosed();
  expect(await storeOf('Coffee')).toEqual(STALL);
});

// LEDGER-486.1: no part of which store it is

test('[LEDGER-486.1] lists a store once whatever short address it has, with the one, or none, of the expense used last', async () => {
  await startExpenses();
  await addExpenseAt(NANJING, { title: 'Latte' });
  await addExpenseAt(XINYI, { title: 'Coffee' });
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Tea' });
  await openNewExpense();
  expect(storeMenuRows()).toEqual([
    ['Starbucks', STARBUCKS_XINYI.address, false],
    ['Starbucks', NANJING_SHORT, false],
    [SEARCH_STORES, null, false],
  ]);
  await openStoreSheet();
  expect(storeChoices()).toEqual([
    placeName(STARBUCKS_XINYI),
    placeName(STARBUCKS_NANJING),
  ]);
  await pressStoreChoice(placeName(STARBUCKS_NANJING));
  await press('Cancel');
  await alerts.choose('Discard');
  await expectFormClosed();

  await wait(60_000);
  await editExpense(await idOf('Coffee'), { title: 'Flat white' });
  await openNewExpense();

  expect(storeMenuRows()).toEqual([
    ['Starbucks', XINYI_SHORT, false],
    ['Starbucks', NANJING_SHORT, false],
    [SEARCH_STORES, null, false],
  ]);
});

test("[LEDGER-486.1] marks the form's store when the menu lists it with a short address it does not have, and choosing it changes nothing", async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Tea' });
  await addExpenseAt(NANJING, { title: 'Latte' });
  await addExpenseAt(XINYI, { title: 'Coffee' });
  await openEditExpense(await idOf('Tea'));
  expect(storeMenuRows()).toEqual([
    ['Starbucks', XINYI_SHORT, true],
    ['Starbucks', NANJING_SHORT, false],
    [NO_STORE, null, false],
    [SEARCH_STORES, null, false],
  ]);

  await chooseStoreOption(0);

  expect(formButton('Save').disabled).toBe(true);
  await fillForm({ amount: '6.00' });
  await press('Save');
  await expectFormClosed();
  expect((await expenseTitled('Tea')).amountMinor).toBe(600);
  expect(await storeOf('Tea')).toEqual(STARBUCKS_XINYI);
});

test("[LEDGER-486.1] keeps the short address of the form's store on New Expense when the option marked as selected, listed without one, is chosen", async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Tea' });
  await openNewExpense();
  await fillForm({ title: 'Coffee', amount: '6.00' });
  await chooseStore(XINYI);
  expect(storeMenuRows()).toEqual([
    ['Starbucks', null, true],
    [NO_STORE, null, false],
    [SEARCH_STORES, null, false],
  ]);

  await chooseStoreOption(0);
  await press('Add');
  await expectFormClosed();

  expect(await storeOf('Coffee')).toEqual(XINYI);
});

test('[LEDGER-486.1] lists a branch that has two different short addresses once, marks it, and has no changes when it is chosen in the Store menu or on the map', async () => {
  // As iOS 26 gave it, and as an earlier iOS built it: without the floor.
  const withFloor = { ...XINYI, shortAddress: `1/F, ${XINYI_SHORT}` };
  await startExpenses();
  await addExpenseAt(NANJING, { title: 'Latte' });
  await addExpenseAt(withFloor, { title: 'Tea' });
  await addExpenseAt(XINYI, { title: 'Coffee' });
  expect(await storeOf('Tea')).toEqual(withFloor);
  await openEditExpense(await idOf('Tea'));
  expect(storeMenuRows()).toEqual([
    ['Starbucks', XINYI_SHORT, true],
    ['Starbucks', NANJING_SHORT, false],
    [NO_STORE, null, false],
    [SEARCH_STORES, null, false],
  ]);

  await chooseStoreOption(0);
  expect(formButton('Save').disabled).toBe(true);
  await chooseStore(XINYI);
  expect(formButton('Save').disabled).toBe(true);
  await fillForm({ amount: '6.00' });
  await press('Save');
  await expectFormClosed();

  expect((await expenseTitled('Tea')).amountMinor).toBe(600);
  expect(await storeOf('Tea')).toEqual(withFloor);
});

test('[LEDGER-486.1] has no changes, and saves no short address, when the same place is chosen on the map again with one', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Tea' });
  await addExpenseAt(XINYI, { title: 'Coffee' });
  expect(await storeOf('Coffee')).toEqual(XINYI);
  await openEditExpense(await idOf('Tea'));

  await chooseStore(XINYI);

  expect(formButton('Save').disabled).toBe(true);
  await press('Cancel');
  await expectFormClosed();
  expect(alerts.shown()).toEqual([]);

  await openEditExpense(await idOf('Tea'));
  await chooseStore(XINYI);
  await fillForm({ amount: '6.00' });
  await press('Save');
  await expectFormClosed();
  expect((await expenseTitled('Tea')).amountMinor).toBe(600);
  expect(await storeOf('Tea')).toEqual(STARBUCKS_XINYI);
});

test('[LEDGER-486.1] keeps the short address of a store taken off and chosen again without one, before the save', async () => {
  await startExpenses();
  await addExpenseAt(XINYI, { title: 'Coffee' });
  await addExpense({ title: 'Snack' });
  await openEditExpense(await idOf('Coffee'));

  await removeStore();
  await chooseStore(STARBUCKS_XINYI);

  expect(formButton('Save').disabled).toBe(true);
  await fillForm({ amount: '6.00' });
  await press('Save');
  await expectFormClosed();
  expect((await expenseTitled('Coffee')).amountMinor).toBe(600);
  expect(await storeOf('Coffee')).toEqual(XINYI);
});
