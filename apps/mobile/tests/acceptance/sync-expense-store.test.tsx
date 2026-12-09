import {
  expectFormClosed,
  fillForm,
  openNewExpense,
  press,
} from './ledger-expense-app';
import { fillGroupExpense } from './ledger-group-expense-app';
import {
  detailLines,
  goBackFromDetails,
  openDetails,
} from './ledger-expense-list-app';
import {
  STARBUCKS_101,
  chooseStore,
  detailStore,
  detailStoreAsRead,
  placeName,
  removeStore,
  resetMap,
} from './ledger-store-app';
import { tapTab } from './shell-tabs-app';
import {
  LATER,
  MINUTE,
  YOU,
  at,
  changed,
  eachTestGetsAPhone,
  editWith,
  eventsOf,
  expenseTitled,
  groupId,
  members,
  receive,
  stamped,
  startShared,
} from './sync-app';
import type { MapCenter } from '../../src/ledger/map-search';

// Runs on iOS, as sync-expense-events.test.tsx does: the app starts with Taylor as
// your name and Brisbane's members Taylor, Casey and Blake, Brisbane is made a shared
// ledger with phone-a as this phone's device ID, and the clock is left a minute
// later (sync-app). A shared ledger's stores stay on the phone that recorded them
// (LEDGER-264.1): the tests read the events the phone wrote for upload, and hand it
// another phone's events.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest.requireActual<typeof import('./sync-app')>('./sync-app').openPhone(),
}));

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

eachTestGetsAPhone('sync-stores-');

beforeEach(() => resetMap());

const DINNER = {
  group: 'Brisbane',
  payer: 'Casey',
  sharers: ['Blake', YOU, 'Casey'],
};

/** Adds Brisbane's Dinner for 100.01, as sync-expense-events.test.tsx does, at Night market stall. */
async function addDinnerAtTheStall() {
  await tapTab('Expenses');
  await openNewExpense();
  await fillGroupExpense(DINNER);
  await chooseStore('Night market stall');
  await press('Add');
  await expectFormClosed();
}

/** The names of the units an event changes, in alphabetical order. */
const unitsOf = (event: unknown) =>
  Object.keys((event as { units: object }).units).sort();

test('[LEDGER-264.1] writes a first event with the six units and no store when a shared expense is added with one', async () => {
  await startShared();

  const events = await eventsOf(addDinnerAtTheStall);

  expect(events.map(unitsOf)).toEqual([
    ['category', 'date', 'money', 'note', 'title', 'trashed'],
  ]);
  await openDetails('Dinner');
  expect(detailStoreAsRead().name).toBe('Store, Night market stall');
});

test('[LEDGER-264.1] writes no event when only the store of a shared expense is chosen or removed', async () => {
  await startShared();
  await addDinnerAtTheStall();
  const dinner = await expenseTitled('Dinner');

  const events = await eventsOf(async () => {
    await editWith(dinner.id, () => chooseStore(STARBUCKS_101));
    await openDetails('Dinner');
    expect(detailStoreAsRead().name).toBe(`Store, ${placeName(STARBUCKS_101)}`);
    await goBackFromDetails();
    await editWith(dinner.id, () => removeStore());
  });

  expect(events).toEqual([]);
  await openDetails('Dinner');
  expect(detailStore()).toBeNull();
});

test('[LEDGER-264.1] writes only the title when the title and the store of a shared expense change together', async () => {
  await startShared();
  await addDinnerAtTheStall();
  const dinner = await expenseTitled('Dinner');

  const events = await eventsOf(() =>
    editWith(dinner.id, async () => {
      await fillForm({ title: 'Supper' });
      await chooseStore(STARBUCKS_101);
    }),
  );

  expect(events.map(unitsOf)).toEqual([['title']]);
  await openDetails('Supper');
  expect(detailStoreAsRead().name).toBe(`Store, ${placeName(STARBUCKS_101)}`);
});

test("[LEDGER-264.1] keeps a shared expense's store when another phone's change to it is applied", async () => {
  await startShared();
  await addDinnerAtTheStall();
  const dinner = await expenseTitled('Dinner');
  const ids = await members('Brisbane');

  await receive(
    await groupId('Brisbane'),
    changed(
      'expense',
      dinner.id,
      at(LATER + MINUTE),
      {
        title: 'Supper',
        money: {
          amountMinor: 9000,
          currency: 'USD',
          payments: [{ participant: ids.Casey, amountMinor: 9000 }],
          shares: [
            { participant: ids.Blake, amountMinor: 3000 },
            { participant: ids.Taylor, amountMinor: 3000 },
            { participant: ids.Casey, amountMinor: 3000 },
          ],
        },
      },
      { title: stamped(0), money: stamped(0) },
    ),
  );
  await openDetails('Supper');

  expect(detailLines()).toContain('$90.00');
  expect(detailStoreAsRead().name).toBe('Store, Night market stall');
});
