import {
  amountField,
  expectFormClosed,
  fillForm,
  openEditExpense,
  openNewExpense,
  press,
  titleField,
} from './ledger-expense-app';
import { chooseGroup, rowValue } from './ledger-group-expense-app';
import {
  DIN_TAI_FUNG,
  NO_STORE,
  SEARCH_STORES,
  addExpenseAt,
  formText,
  mapSearches,
  openStoreSheet,
  placeName,
  pressStoreChoice,
  resetMap,
  storeChoices,
  storeRowValue,
  typeInSearch,
  wait,
} from './ledger-store-app';
import { at, created, eachTestGetsAPhone, receive } from './sync-app';
import {
  CORNER_DELI,
  STALL,
  STARBUCKS,
  STARBUCKS_MOVED,
  lunchArrives,
  openStoreSystemMenu,
  pressStoreSystemMenuRow,
  starbucksMoves,
  startWithStores,
  storeOf,
  storeSystemMenuRows,
  taxiArrives,
} from './sync-store-form-app';

// Runs on iOS: the stores that phone-b's events bring while New Expense or Edit Expense is
// open (sync-store-form-app). The same on Android is in sync-store-form-android.test.tsx.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest.requireActual<typeof import('./sync-app')>('./sync-app').openPhone(),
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

// The Store sheet's search.
jest.mock('../../src/ledger/map-search', () =>
  jest.requireActual('./map-stand-in'),
);

eachTestGetsAPhone('sync-store-form-');

beforeEach(resetMap);

/** A store's row in the Store menu that shows its name alone, not marked. */
const row = ({ name }: { name: string }) => [name, null, false];
const SEARCH = [SEARCH_STORES, null, false];

test('[SYNC-390.4] [LEDGER-253.7] lists a new store and a changed address in the Store menu of a New Expense that was open when they arrived, whatever its group, and saves the address chosen there', async () => {
  const { brisbane, dinner } = await startWithStores({
    Brisbane: ['Casey', 'Blake'],
    Tokyo: ['Dana'],
  });
  // An expense of the user's own: the recent stores are those of every expense.
  await addExpenseAt('Home Bakery');
  await openNewExpense();
  await fillForm({ title: 'Mocha', amount: '6.00' });
  await chooseGroup('Tokyo');

  await lunchArrives(brisbane);
  await starbucksMoves(brisbane, dinner);

  await openStoreSystemMenu();
  expect(storeSystemMenuRows()).toEqual([
    row(STARBUCKS),
    row(DIN_TAI_FUNG),
    row(STALL),
    ['Home Bakery', null, false],
    SEARCH,
  ]);
  await pressStoreSystemMenuRow(0);
  expect(storeRowValue()).toBe(STARBUCKS.name);
  expect(formText(STARBUCKS_MOVED.address)).not.toBeNull();
  await press('Add');
  await expectFormClosed();
  expect(await storeOf('Mocha')).toEqual(STARBUCKS_MOVED);
});

test('[SYNC-390.4] [LEDGER-254.2] [LEDGER-256.2] lists a new store on the Store sheet of a New Expense that was open when it arrived, and centers the search on it', async () => {
  const { brisbane } = await startWithStores();
  await openNewExpense();

  await lunchArrives(brisbane);

  await openStoreSheet();
  expect(storeChoices()).toEqual([
    placeName(DIN_TAI_FUNG),
    STALL.name,
    placeName(STARBUCKS),
  ]);
  await typeInSearch('coffee');
  expect(mapSearches()).toEqual([
    {
      text: 'coffee',
      center: { latitude: 25.033493, longitude: 121.529961 },
      meters: undefined,
    },
  ]);
});

test('[LEDGER-590.1] keeps the rows of the open Store menu as they are while stores arrive, and a row chooses the store it was for, with the address it had', async () => {
  const { brisbane, dinner } = await startWithStores();
  await openNewExpense();
  await fillForm({ title: 'Mocha', amount: '6.00' });
  await openStoreSystemMenu();
  const opened = [row(STALL), row(STARBUCKS), SEARCH];
  expect(storeSystemMenuRows()).toEqual(opened);

  await lunchArrives(brisbane);
  expect(storeSystemMenuRows()).toEqual(opened);
  await starbucksMoves(brisbane, dinner);
  expect(storeSystemMenuRows()).toEqual(opened);

  await pressStoreSystemMenuRow(1);
  expect(storeRowValue()).toBe(STARBUCKS.name);
  expect(formText(STARBUCKS.address)).not.toBeNull();
  await openStoreSystemMenu();
  expect(storeSystemMenuRows()).toEqual([
    [STARBUCKS.name, STARBUCKS.address, true],
    [STARBUCKS.name, STARBUCKS_MOVED.address, false],
    row(DIN_TAI_FUNG),
    row(STALL),
    [NO_STORE, null, false],
    SEARCH,
  ]);
  await press('Add');
  await expectFormClosed();
  expect(await storeOf('Mocha')).toEqual(STARBUCKS);
});

test('[LEDGER-590.1] lists the stores as they are each time the Store menu opens, also when the app hears nothing of its closing', async () => {
  const { brisbane, dinner } = await startWithStores();
  await openNewExpense();
  await openStoreSystemMenu();
  await lunchArrives(brisbane);
  expect(storeSystemMenuRows()).toEqual([row(STALL), row(STARBUCKS), SEARCH]);

  // Each time, a press outside the menu has closed it, of which this test tells the app nothing.
  await openStoreSystemMenu();
  const again = [row(DIN_TAI_FUNG), row(STALL), row(STARBUCKS), SEARCH];
  expect(storeSystemMenuRows()).toEqual(again);
  await taxiArrives(brisbane);
  expect(storeSystemMenuRows()).toEqual(again);

  await starbucksMoves(brisbane, dinner);
  await openStoreSystemMenu();
  expect(storeSystemMenuRows()).toEqual([
    row(STARBUCKS_MOVED),
    row(CORNER_DELI),
    row(DIN_TAI_FUNG),
    row(STALL),
    SEARCH,
  ]);
});

test('[LEDGER-590.1] [LEDGER-255.2] [LEDGER-256.2] keeps the recent stores the open Store sheet lists while others arrive, for a text typed too, sends no second search, centers the next one on the newest store, and lists the others the next time it opens', async () => {
  const { brisbane, dinner } = await startWithStores();
  await openNewExpense();
  await openStoreSystemMenu();
  await lunchArrives(brisbane);
  await pressStoreSystemMenuRow(2);
  const opened = [placeName(DIN_TAI_FUNG), STALL.name, placeName(STARBUCKS)];
  expect(storeChoices()).toEqual(opened);
  await typeInSearch('ta');
  expect(storeChoices()).toEqual([...opened, 'Use “ta”']);

  await taxiArrives(brisbane);
  await starbucksMoves(brisbane, dinner);
  await wait(1_000);

  expect(storeChoices()).toEqual([...opened, 'Use “ta”']);
  expect(mapSearches()).toHaveLength(1);
  await typeInSearch('tai');
  expect(storeChoices()).toEqual([
    placeName(DIN_TAI_FUNG),
    placeName(STARBUCKS),
    'Use “tai”',
  ]);
  expect(mapSearches().map(({ text, center }) => [text, center])).toEqual([
    ['ta', { latitude: 25.033493, longitude: 121.529961 }],
    ['tai', { latitude: 25.033964, longitude: 121.564468 }],
  ]);
  await typeInSearch('');
  expect(storeChoices()).toEqual(opened);
  await pressStoreChoice(placeName(STARBUCKS));
  expect(formText(STARBUCKS.address)).not.toBeNull();
  await openStoreSheet();
  expect(storeChoices()).toEqual([
    placeName(STARBUCKS_MOVED),
    CORNER_DELI.name,
    placeName(DIN_TAI_FUNG),
    STALL.name,
  ]);
});

test('[LEDGER-591.1] leaves what is filled in on New Expense as it is when another phone changes the address of the store chosen there, and saves the store as it was chosen', async () => {
  const { brisbane, dinner } = await startWithStores();
  await openNewExpense();
  await fillForm({ title: 'Mocha', amount: '6.00' });
  await chooseGroup('Brisbane');
  await openStoreSystemMenu();
  await pressStoreSystemMenuRow(1);

  await receive(
    brisbane,
    created('member', 'd0000000-0000-4000-8000-0000000000da', at(Date.now()), {
      name: 'Dana',
      removed: false,
    }),
  );
  await starbucksMoves(brisbane, dinner);

  expect(titleField().props.value).toBe('Mocha');
  expect(amountField().props.value).toBe('6.00');
  expect(rowValue('Split between')).toBe('Everyone');
  expect(storeRowValue()).toBe(STARBUCKS.name);
  expect(formText(STARBUCKS.address)).not.toBeNull();
  await openStoreSystemMenu();
  expect(storeSystemMenuRows()).toEqual([
    [STARBUCKS.name, STARBUCKS.address, true],
    [STARBUCKS.name, STARBUCKS_MOVED.address, false],
    row(STALL),
    [NO_STORE, null, false],
    SEARCH,
  ]);
  await press('Add');
  await expectFormClosed();
  expect(await storeOf('Mocha')).toEqual(STARBUCKS);
});

test('[LEDGER-591.1] leaves the store of an open Edit Expense as it was when another phone changes that expense’s store, with nothing to save, and lists the changed one in its menu', async () => {
  const { brisbane, dinner } = await startWithStores();
  await openEditExpense(dinner);

  await starbucksMoves(brisbane, dinner);

  expect(storeRowValue()).toBe(STARBUCKS.name);
  expect(formText(STARBUCKS.address)).not.toBeNull();
  await openStoreSystemMenu();
  expect(storeSystemMenuRows()).toEqual([
    [STARBUCKS.name, STARBUCKS.address, true],
    [STARBUCKS.name, STARBUCKS_MOVED.address, false],
    row(STALL),
    [NO_STORE, null, false],
    SEARCH,
  ]);
  // The form has no changes to discard, so it closes at once.
  await press('Cancel');
  await expectFormClosed();
  expect(await storeOf('Dinner')).toEqual(STARBUCKS_MOVED);
});
