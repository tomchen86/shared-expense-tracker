import { act } from '@testing-library/react-native';
import type { SyncSnapshot, SyncStamp } from '@shared-expense/domain';
import {
  expectFormClosed,
  fillForm,
  openNewExpense,
  press,
} from './ledger-expense-app';
import { fillGroupExpense, startWithGroups } from './ledger-group-expense-app';
import {
  detailLines,
  goBackFromDetails,
  openDetails,
} from './ledger-expense-list-app';
import {
  STARBUCKS_101,
  TAIPEI_101_ADDRESS,
  chooseStore as chooseStoreInSheet,
  detailStore,
  detailStoreAsRead,
  pressDetailStore,
  removeStore,
  resetMap,
  watchOpenedUrls,
} from './ledger-store-app';
import { settle } from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';
import {
  BRISBANE,
  LATER,
  MINUTE,
  YOU,
  appDatabase,
  at,
  changed,
  eachTestGetsAPhone,
  editWith,
  eventsOf,
  expenseTitled,
  groupId,
  members,
  receive,
  setClock,
  share,
  stamped,
  startShared,
  unsent,
} from './sync-app';
import type { MapCenter } from '../../src/ledger/map-search';
import { importSnapshot, makeSnapshot } from '../../src/sync/snapshot-ledger';

// Typing in the Store sheet waits 0.35 s on the faked clock (typeInSearch), which
// would move the time the phone's stamps are drawn from; the clock goes back after.
async function chooseStore(store: Parameters<typeof chooseStoreInSheet>[0]) {
  const now = Date.now();
  await chooseStoreInSheet(store);
  jest.setSystemTime(now);
}

// Runs on iOS, as sync-expense-events.test.tsx does: the app starts with Taylor as
// your name and Brisbane's members Taylor, Casey and Blake, Brisbane is made a shared
// ledger with phone-a as this phone's device ID, and the clock is left a minute
// later (sync-app). A shared ledger's stores stay on the phone that recorded them
// (LEDGER-265.1): the tests read the events the phone wrote for upload and the
// snapshot it makes, and hand it another phone's events and snapshot. The phone holds
// a group key for the snapshot, which no test reads.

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

jest.mock('../../src/sync/transport', () => ({
  ...jest.requireActual<object>('../../src/sync/transport'),
  readGroupKey: async () => new Uint8Array(32),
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

beforeEach(() => {
  resetMap();
  watchOpenedUrls();
});

const DINNER = {
  group: 'Brisbane',
  payer: 'Casey',
  sharers: ['Blake', YOU, 'Casey'],
};

const SIX_UNITS = ['category', 'date', 'money', 'note', 'title', 'trashed'];

/** Adds Brisbane's Dinner for 100.01, as sync-expense-events.test.tsx does, at `store`, or at none; titled `title` unless it is Dinner. */
async function addDinnerAt(
  store: Parameters<typeof chooseStore>[0] | undefined,
  title = 'Dinner',
) {
  await tapTab('Expenses');
  await openNewExpense();
  await fillGroupExpense(DINNER);
  if (title !== 'Dinner') await fillForm({ title });
  if (store !== undefined) await chooseStore(store);
  await press('Add');
  await expectFormClosed();
}

/** The names of the units an event or a snapshot's record holds, in alphabetical order. */
const unitsOf = (record: unknown) =>
  Object.keys((record as { units: object }).units).sort();

/** The stamp this phone keeps with the store of the expense with this ID (LEDGER-265.1), or null if it keeps none. */
async function keptStampOf(id: string): Promise<SyncStamp | null> {
  const [row] = await appDatabase().all<{ storeStamp: string | null }>(
    'SELECT storeStamp FROM expenses WHERE id = ?',
    [id],
  );
  return row.storeStamp === null
    ? null
    : (JSON.parse(row.storeStamp) as SyncStamp);
}

/** The store columns of the stored expense with this ID. */
async function storeColumnsOf(id: string) {
  const [row] = await appDatabase().all(
    'SELECT title, storeName, storeAddress, storeLatitude, storeLongitude FROM expenses WHERE id = ?',
    [id],
  );
  return row;
}

test("[LEDGER-265.1] writes a first event with the six units and no store when a shared expense is added with one, and keeps that event's stamp with the store", async () => {
  await startShared();

  const events = await eventsOf(() => addDinnerAt('Night market stall'));

  expect(events.map(unitsOf)).toEqual([SIX_UNITS]);
  const dinner = await expenseTitled('Dinner');
  expect(events[0].stamp).toEqual(stamped(0));
  expect(await keptStampOf(dinner.id)).toEqual(events[0].stamp);
  await openDetails('Dinner');
  expect(detailStoreAsRead().name).toBe('Open Night market stall in Maps');
});

test('[LEDGER-265.1] writes no event when only the store of a shared expense is chosen or removed, and keeps the stamp each save took', async () => {
  await startShared();
  await addDinnerAt('Night market stall');
  const dinner = await expenseTitled('Dinner');

  const events = await eventsOf(async () => {
    await editWith(dinner.id, () => chooseStore(STARBUCKS_101));
    expect(await keptStampOf(dinner.id)).toEqual(stamped(1));
    await openDetails('Dinner');
    expect(detailStoreAsRead().name).toBe('Open Starbucks Taipei 101 in Maps');
    await goBackFromDetails();
    await editWith(dinner.id, () => removeStore());
  });

  expect(events).toEqual([]);
  expect(await keptStampOf(dinner.id)).toEqual(stamped(2));
  await openDetails('Dinner');
  expect(detailStore()).toBeNull();
});

test('[SYNC-23.3] [LEDGER-265.1] takes a stamp for a save that changes only the store and keeps it with the store, so the next event has the stamp after it', async () => {
  await startShared();
  await addDinnerAt('Night market stall');
  const dinner = await expenseTitled('Dinner');

  const none = await eventsOf(() =>
    editWith(dinner.id, () => chooseStore(STARBUCKS_101)),
  );
  expect(await keptStampOf(dinner.id)).toEqual(stamped(1));
  const next = await eventsOf(() =>
    editWith(dinner.id, () => fillForm({ title: 'Supper' })),
  );

  expect(none).toEqual([]);
  expect(next).toHaveLength(1);
  expect(next[0].stamp).toEqual(stamped(2));
  expect(await keptStampOf(dinner.id)).toEqual(stamped(1));
});

test("[LEDGER-265.1] writes only the title when the title and the store of a shared expense change together, and keeps that event's stamp with the store", async () => {
  await startShared();
  await addDinnerAt('Night market stall');
  const dinner = await expenseTitled('Dinner');

  const events = await eventsOf(() =>
    editWith(dinner.id, async () => {
      await fillForm({ title: 'Supper' });
      await chooseStore(STARBUCKS_101);
    }),
  );

  expect(events.map(unitsOf)).toEqual([['title']]);
  expect(events[0].stamp).toEqual(stamped(1));
  expect(await keptStampOf(dinner.id)).toEqual(events[0].stamp);
  await openDetails('Supper');
  expect(detailStoreAsRead().name).toBe('Open Starbucks Taipei 101 in Maps');
});

test("[LEDGER-265.1] keeps a shared expense's store, with its address, location and kept stamp, when another phone's change to it is applied", async () => {
  await startShared();
  await addDinnerAt(STARBUCKS_101);
  const dinner = await expenseTitled('Dinner');
  expect(await keptStampOf(dinner.id)).toEqual(stamped(0));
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
  expect(detailLines()).toContain(TAIPEI_101_ADDRESS);
  expect(await keptStampOf(dinner.id)).toEqual(stamped(0));
  expect(await pressDetailStore()).toBe(
    'https://maps.apple.com/?q=Starbucks%20Taipei%20101&ll=25.033964,121.564468',
  );
});

test('[LEDGER-265.1] makes a snapshot with no store, of an expense that had one before the group was shared or got one after, and keeps the stores and their kept stamps when a snapshot is merged in', async () => {
  await startWithGroups(BRISBANE);
  await addDinnerAt('Night market stall');
  await addDinnerAt(undefined, 'Lunch');
  const brisbane = await share('Brisbane');
  setClock(LATER);
  const dinner = await expenseTitled('Dinner');
  const lunch = await expenseTitled('Lunch');
  await editWith(lunch.id, () => chooseStore(STARBUCKS_101));
  expect(await unsent()).toEqual([]);
  expect(await keptStampOf(dinner.id)).toBeNull();
  expect(await keptStampOf(lunch.id)).toEqual(stamped(0));

  const made = await act(() => makeSnapshot(appDatabase(), brisbane));

  if (made.outcome !== 'made') throw new Error(`No snapshot: ${made.outcome}`);
  const expenses = made.content.records.filter(
    (record) => record.type === 'expense',
  );
  expect(expenses.map((record) => record.id).sort()).toEqual(
    [dinner.id, lunch.id].sort(),
  );
  expect(expenses.map(unitsOf)).toEqual([SIX_UNITS, SIX_UNITS]);
  expect(JSON.stringify(made.content)).not.toMatch(
    /Night market stall|Starbucks/,
  );

  const later: SyncSnapshot = {
    ...made.content,
    records: made.content.records.map((record) =>
      record.type === 'expense' && record.id === dinner.id
        ? {
            ...record,
            units: {
              ...record.units,
              title: { value: 'Supper', stamp: at(LATER + MINUTE) },
            },
          }
        : record,
    ),
  };
  await act(() =>
    appDatabase().transaction((tx) => importSnapshot(tx, later, made.epoch)),
  );
  await settle();

  expect(await storeColumnsOf(dinner.id)).toEqual({
    title: 'Supper',
    storeName: 'Night market stall',
    storeAddress: null,
    storeLatitude: null,
    storeLongitude: null,
  });
  expect(await storeColumnsOf(lunch.id)).toEqual({
    title: 'Lunch',
    storeName: 'Starbucks Taipei 101',
    storeAddress: TAIPEI_101_ADDRESS,
    storeLatitude: 25.033964,
    storeLongitude: 121.564468,
  });
  expect(await keptStampOf(dinner.id)).toBeNull();
  expect(await keptStampOf(lunch.id)).toEqual(stamped(0));
});
