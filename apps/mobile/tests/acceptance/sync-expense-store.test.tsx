import type { SyncStamp } from '@shared-expense/domain';
import { waitFor } from '@testing-library/react-native';
import { showGroup } from './group-balances-app';
import {
  expectFormClosed,
  fillForm,
  openEditExpense,
  openNewExpense,
  press,
} from './ledger-expense-app';
import {
  chooseGroup,
  choosePayer,
  chooseSharers,
  fillGroupExpense,
  startWithGroups,
} from './ledger-group-expense-app';
import { openDetails } from './ledger-expense-list-app';
import {
  STARBUCKS_101,
  STARBUCKS_NANJING,
  STARBUCKS_XINYI,
  TAIPEI_101_ADDRESS,
  addExpenseAt,
  chooseInStoreMenu,
  chooseStore as chooseStoreInSheet,
  detailStore,
  detailStoreAsRead,
  removeStore,
  resetMap,
  watchOpenedUrls,
} from './ledger-store-app';
import { deleteByAction } from './ledger-trash-app';
import { tapTab } from './shell-tabs-app';
import {
  BRISBANE,
  LATER,
  MINUTE,
  PHONE,
  YOU,
  appDatabase,
  at,
  baseOf,
  changed,
  eachTestGetsAPhone,
  editWith,
  eventsOf,
  expenseTitled,
  groupId,
  receive,
  share,
  stamped,
  startShared,
  unsent,
} from './sync-app';
import {
  CLOCK_TEXT,
  DISMISS,
  NOT_ADDED,
  blocks,
  openSheet,
  refuseOwn,
} from './sync-unapplied-app';
import { snapshotRecords } from '../../src/sync/records';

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
// later (sync-app). A shared ledger's stores sync like an expense's other fields
// (LEDGER-265.2): the tests read the events the phone wrote for upload and the records
// of the snapshot it would make now, and hand it another phone's events.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest.requireActual<typeof import('./sync-app')>('./sync-app').openPhone(),
}));

jest.mock('../../src/ledger/map-search', () =>
  jest.requireActual('./map-stand-in'),
);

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
const SEVEN_UNITS = [...SIX_UNITS, 'store'].sort();

/** "Starbucks" and "Night market stall" of the sync spec, as an event's store unit holds them. */
const STARBUCKS = {
  name: 'Starbucks Taipei 101',
  address: TAIPEI_101_ADDRESS,
  latitude: 25.033964,
  longitude: 121.564468,
};
const STALL = {
  name: 'Night market stall',
  address: null,
  latitude: null,
  longitude: null,
};

/** T+120000 of the sync spec's scenarios: LATER is T+60000. */
const T120 = LATER + MINUTE;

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

type Written = { value: unknown; base?: unknown } | undefined;

/** The units an event changes, by name. */
const unitsIn = (event: unknown) =>
  (event as { units: Record<string, Written> }).units;

/** The names of the units an event or a snapshot's record holds, in alphabetical order. */
const unitsOf = (record: unknown) => Object.keys(unitsIn(record)).sort();

type Kept = { value: unknown; stamp: unknown } | undefined;

/** The units of the expense with this ID in the snapshot the phone would make of Brisbane now. */
async function keptUnits(id: string) {
  const records = await snapshotRecords(
    appDatabase(),
    await groupId('Brisbane'),
  );
  const record = records.find((each) => each.id === id);
  return (record?.units ?? {}) as Record<string, Kept>;
}

/** The store of the stored expense with this ID, as its row holds it. */
async function storedStoreOf(id: string) {
  const [row] = await appDatabase().all(
    'SELECT storeName AS name, storeAddress AS address, storeLatitude AS latitude, storeLongitude AS longitude FROM expenses WHERE id = ?',
    [id],
  );
  return row;
}

const NO_STORE_STORED = {
  name: null,
  address: null,
  latitude: null,
  longitude: null,
};

// SYNC-22.4: the first event

test('[SYNC-22.4] [LEDGER-265.2] writes a first event with seven units when a shared expense is added at a store: its name, address and location, without a base', async () => {
  await startShared();

  const events = await eventsOf(() => addDinnerAt(STARBUCKS_101));

  expect(events.map(unitsOf)).toEqual([SEVEN_UNITS]);
  expect(events[0].stamp).toEqual(stamped(0));
  expect(unitsIn(events[0]).store).toEqual({ value: STARBUCKS });
  await openDetails('Dinner');
  expect(detailStoreAsRead().name).toBe('Open Starbucks Taipei 101 in Maps');
});

test('[SYNC-22.4] [LEDGER-265.2] writes a store that is only a name with a null address, latitude and longitude', async () => {
  await startShared();

  const events = await eventsOf(() => addDinnerAt('Night market stall'));

  expect(events.map(unitsOf)).toEqual([SEVEN_UNITS]);
  expect(unitsIn(events[0]).store).toEqual({ value: STALL });
});

test('[LEDGER-230.5] [SYNC-22.4] lists the store of a new expense that was not added by its name, after its category and before its note', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await addDinnerAt('Night market stall');

  await refuseOwn(brisbane);
  await showGroup('Brisbane');
  await openSheet('Brisbane');

  await waitFor(() =>
    expect(blocks()).toEqual([
      [
        NOT_ADDED,
        CLOCK_TEXT,
        'YOU ENTERED',
        'Dinner',
        '$100.01',
        'Paid by Casey',
        `Split between Blake, ${YOU}, Casey`,
        'Oct 30, 2026',
        'Food & Dining',
        'Night market stall',
        'No note',
        DISMISS,
      ],
    ]),
  );
});

test("[SYNC-22.4] writes the store a personal expense has into its first event when it becomes the shared ledger's, though that save left the store as it was", async () => {
  await startShared();
  const added = await eventsOf(() => addExpenseAt(STARBUCKS_101));
  const coffee = await expenseTitled('Coffee run');

  const events = await eventsOf(() =>
    editWith(coffee.id, async () => {
      await chooseGroup('Brisbane');
      await choosePayer(YOU);
      await chooseSharers(YOU, 'Casey');
    }),
  );

  expect(added).toEqual([]);
  expect(events.map(unitsOf)).toEqual([SEVEN_UNITS]);
  expect(events[0].id).toBe(coffee.id);
  expect(unitsIn(events[0]).store).toEqual({ value: STARBUCKS });
});

// SYNC-23.6: a save that changes the store

test('[SYNC-23.6] [LEDGER-265.2] writes only the store, with no base, when a store is chosen for a shared expense that had none, and "no store" based on that event when it is taken off', async () => {
  await startShared();
  await addDinnerAt(undefined);
  const dinner = await expenseTitled('Dinner');

  const events = await eventsOf(async () => {
    await editWith(dinner.id, () => chooseStore('Night market stall'));
    await editWith(dinner.id, () => removeStore());
  });

  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(1),
      type: 'expense',
      id: dinner.id,
      units: { store: { value: STALL } },
    },
    {
      version: 1,
      stamp: stamped(2),
      type: 'expense',
      id: dinner.id,
      units: { store: { value: null, base: stamped(1) } },
    },
  ]);
  expect(await storedStoreOf(dinner.id)).toEqual(NO_STORE_STORED);
  await openDetails('Dinner');
  expect(detailStore()).toBeNull();
});

test('[SYNC-23.6] writes the title and the store, each based on the stamp it had, when both change in one save', async () => {
  await startShared();
  await addDinnerAt('Night market stall');
  const dinner = await expenseTitled('Dinner');

  const events = await eventsOf(() =>
    editWith(dinner.id, async () => {
      await fillForm({ title: 'Supper' });
      await chooseStore(STARBUCKS_101);
    }),
  );

  expect(events.map(unitsOf)).toEqual([['store', 'title']]);
  expect(events[0].stamp).toEqual(stamped(1));
  expect(unitsIn(events[0]).store).toEqual({
    value: STARBUCKS,
    base: stamped(0),
  });
  expect(baseOf(events[0], 'title')).toEqual(stamped(0));
});

test('[SYNC-23.6] writes no store when a save leaves the store as it was, also when it was taken off and chosen again on the form', async () => {
  await startShared();
  await addDinnerAt(STARBUCKS_101);
  const dinner = await expenseTitled('Dinner');

  const events = await eventsOf(async () => {
    await editWith(dinner.id, () => fillForm({ title: 'Supper' }));
    await editWith(dinner.id, async () => {
      await removeStore();
      await chooseInStoreMenu('Starbucks Taipei 101');
      await fillForm({ title: 'Late supper' });
    });
  });

  expect(events.map(unitsOf)).toEqual([['title'], ['title']]);
  expect(await storedStoreOf(dinner.id)).toEqual(STARBUCKS);
  expect((await keptUnits(dinner.id)).store).toEqual({
    value: STARBUCKS,
    stamp: stamped(0),
  });
});

test('[SYNC-23.6] [SYNC-390.4] leaves the store another phone chose while the form was open when the save changes only the title', async () => {
  await startShared();
  await addDinnerAt(undefined);
  const dinner = await expenseTitled('Dinner');
  await openEditExpense(dinner.id);
  await receive(
    await groupId('Brisbane'),
    changed('expense', dinner.id, at(T120), { store: STARBUCKS }),
  );

  const events = await eventsOf(async () => {
    await fillForm({ title: 'Supper' });
    await press('Save');
    await expectFormClosed();
  });

  expect(events.map(unitsOf)).toEqual([['title']]);
  expect(await storedStoreOf(dinner.id)).toEqual(STARBUCKS);
});

test('[SYNC-23.6] bases a store changed on the form on the stamp the store had when the form opened, though another phone changed it meanwhile, and the later save wins', async () => {
  await startShared();
  await addDinnerAt('Night market stall');
  const dinner = await expenseTitled('Dinner');
  await openEditExpense(dinner.id);
  await receive(
    await groupId('Brisbane'),
    changed(
      'expense',
      dinner.id,
      at(T120),
      { store: STARBUCKS },
      { store: stamped(0) },
    ),
  );

  const events = await eventsOf(async () => {
    await removeStore();
    await press('Save');
    await expectFormClosed();
  });

  const stamp = { ms: T120, counter: 1, device: PHONE };
  expect(events).toEqual([
    {
      version: 1,
      stamp,
      type: 'expense',
      id: dinner.id,
      units: { store: { value: null, base: stamped(0) } },
    },
  ]);
  expect(await storedStoreOf(dinner.id)).toEqual(NO_STORE_STORED);
  expect((await keptUnits(dinner.id)).store).toEqual({ value: null, stamp });
});

test('[SYNC-23.6] writes the store when a save changes only its address and location, or only its location, the name staying', async () => {
  await startShared();
  await addDinnerAt(STARBUCKS_XINYI);
  const dinner = await expenseTitled('Dinner');
  // The same Starbucks a little way off: only its location differs.
  const moved = {
    ...STARBUCKS_NANJING,
    latitude: 25.0525,
    longitude: 121.5447,
  };

  const events = await eventsOf(async () => {
    await editWith(dinner.id, () => chooseStore(STARBUCKS_NANJING));
    await editWith(dinner.id, () => chooseStore(moved));
  });

  expect(events.map(unitsOf)).toEqual([['store'], ['store']]);
  expect(unitsIn(events[0]).store).toEqual({
    value: STARBUCKS_NANJING,
    base: stamped(0),
  });
  expect(unitsIn(events[1]).store).toEqual({ value: moved, base: stamped(1) });
  expect(await storedStoreOf(dinner.id)).toEqual(moved);
});

// SYNC-23.6 and SYNC-411.4: a save of an expense that keeps a stamp for its store

/**
 * The expense's row holds `store` and keeps the stamp `kept` for it, while its record stays
 * as it is: what the app that did not sync stores left of a store chosen on this phone,
 * written with SQL, since this app writes every store it saves into an event.
 */
async function heldOnlyHere(
  id: string,
  store: typeof STARBUCKS | typeof STALL,
  kept: SyncStamp,
) {
  await appDatabase().run(
    'UPDATE expenses SET storeName = ?, storeAddress = ?, storeLatitude = ?, storeLongitude = ?, storeStamp = ? WHERE id = ?',
    [
      store.name,
      store.address,
      store.latitude,
      store.longitude,
      JSON.stringify(kept),
      id,
    ],
  );
}

/** The stamp the expense keeps for its store, as its row holds it, or null when it keeps none. */
async function keptStampOf(id: string) {
  const [row] = await appDatabase().all<{ storeStamp: string | null }>(
    'SELECT storeStamp FROM expenses WHERE id = ?',
    [id],
  );
  return row.storeStamp;
}

test('[SYNC-23.6] [SYNC-411.4] judges whether a save changed the store of an expense that keeps a stamp by the store the form opened with, not by the store unit of its record', async () => {
  await startShared();
  await addDinnerAt(undefined);
  const dinner = await expenseTitled('Dinner');
  await receive(
    await groupId('Brisbane'),
    changed('expense', dinner.id, at(T120), { store: STARBUCKS }),
  );
  // The app that did not sync stores chose Night market stall and kept that save's stamp;
  // the store another phone sent stayed in the record only.
  const kept = stamped(3);
  await heldOnlyHere(dinner.id, STALL, kept);

  const titleOnly = await eventsOf(() =>
    editWith(dinner.id, () => fillForm({ title: 'Supper' })),
  );

  expect(titleOnly.map(unitsOf)).toEqual([['title']]);
  expect(await storedStoreOf(dinner.id)).toEqual(STALL);
  expect(await keptStampOf(dinner.id)).toBe(JSON.stringify(kept));

  // The store the record holds, which is not the one the form opened with.
  const toRecords = await eventsOf(() =>
    editWith(dinner.id, () => chooseStore(STARBUCKS_101)),
  );

  expect(toRecords.map(unitsOf)).toEqual([['store']]);
  expect(unitsIn(toRecords[0]).store).toEqual({
    value: STARBUCKS,
    base: at(T120),
  });
  expect(await storedStoreOf(dinner.id)).toEqual(STARBUCKS);
  expect(await keptStampOf(dinner.id)).toBeNull();
});

// SYNC-410.2: the stores a group has when it becomes a shared ledger

test('[SYNC-410.2] [LEDGER-265.2] gives the store an expense had before its group was shared a unit of its own, at the stamp the expense got, and none to an expense without a store', async () => {
  await startWithGroups(BRISBANE);
  await addDinnerAt(STARBUCKS_101);
  await addDinnerAt(undefined, 'Lunch');

  await share('Brisbane');

  expect(await unsent()).toEqual([]);
  const dinner = await keptUnits((await expenseTitled('Dinner')).id);
  expect(Object.keys(dinner).sort()).toEqual(SEVEN_UNITS);
  expect(dinner.store).toEqual({
    value: STARBUCKS,
    stamp: dinner.title!.stamp,
  });
  const lunch = await keptUnits((await expenseTitled('Lunch')).id);
  expect(Object.keys(lunch).sort()).toEqual(SIX_UNITS);
});

test('[SYNC-410.2] gives the store of an expense in the trash its unit too, with a null address and location when it is only a name', async () => {
  await startWithGroups(BRISBANE);
  await addDinnerAt('Night market stall');
  const dinner = await expenseTitled('Dinner');
  await deleteByAction('Dinner');

  await share('Brisbane');

  const units = await keptUnits(dinner.id);
  expect(units.trashed!.value).toBe(true);
  expect(units.store).toEqual({ value: STALL, stamp: units.title!.stamp });
});

// SYNC-543.1: the store's short address

const SHORT = 'No. 7 Xinyi Rd Sec 5, Xinyi District';
/** "Starbucks with its short address" of the sync spec, and the place on the map it is. */
const STARBUCKS_SHORT = { ...STARBUCKS, shortAddress: SHORT };
const WITH_SHORT = { ...STARBUCKS_101, shortAddress: SHORT };

test('[SYNC-543.1] writes the short address of the store a shared expense is added at into its event, and keeps it in the record', async () => {
  await startShared();

  const events = await eventsOf(() => addDinnerAt(WITH_SHORT));

  expect(events.map(unitsOf)).toEqual([SEVEN_UNITS]);
  expect(unitsIn(events[0]).store).toEqual({ value: STARBUCKS_SHORT });
  const dinner = await expenseTitled('Dinner');
  expect((await keptUnits(dinner.id)).store).toEqual({
    value: STARBUCKS_SHORT,
    stamp: stamped(0),
  });
});

test('[SYNC-543.1] writes only the store, with its short address, when it is chosen on Edit Expense, and no short address for a store that has none', async () => {
  await startShared();
  await addDinnerAt('Night market stall');
  const dinner = await expenseTitled('Dinner');

  const events = await eventsOf(async () => {
    await editWith(dinner.id, () => chooseStore(WITH_SHORT));
    await editWith(dinner.id, () => chooseStore('Night market stall'));
  });

  expect(events.map(unitsIn)).toEqual([
    { store: { value: STARBUCKS_SHORT, base: stamped(0) } },
    { store: { value: STALL, base: stamped(1) } },
  ]);
});

test("[SYNC-543.1] writes the short address of a personal expense's store into its first event when it becomes the shared ledger's", async () => {
  await startShared();
  await addExpenseAt(WITH_SHORT);
  const coffee = await expenseTitled('Coffee run');

  const events = await eventsOf(() =>
    editWith(coffee.id, async () => {
      await chooseGroup('Brisbane');
      await choosePayer(YOU);
      await chooseSharers(YOU, 'Casey');
    }),
  );

  expect(events.map(unitsOf)).toEqual([SEVEN_UNITS]);
  expect(unitsIn(events[0]).store).toEqual({ value: STARBUCKS_SHORT });
});

test('[SYNC-543.1] gives the record the short address of the store an expense had before its group was shared, and none for a store that has none', async () => {
  await startWithGroups(BRISBANE);
  await addDinnerAt(WITH_SHORT);
  await addDinnerAt('Night market stall', 'Lunch');

  await share('Brisbane');

  const dinner = await keptUnits((await expenseTitled('Dinner')).id);
  expect(dinner.store?.value).toEqual(STARBUCKS_SHORT);
  const lunch = await keptUnits((await expenseTitled('Lunch')).id);
  expect(lunch.store?.value).toEqual(STALL);
});

test("[LEDGER-486.1] [SYNC-23.6] writes no store when a save changes the title and the form's store only in the short address", async () => {
  await startShared();
  await addDinnerAt(STARBUCKS_101);
  await addDinnerAt(WITH_SHORT, 'Lunch');
  const lunch = await expenseTitled('Lunch');
  expect((await keptUnits(lunch.id)).store?.value).toEqual(STARBUCKS_SHORT);
  const dinner = await expenseTitled('Dinner');

  const events = await eventsOf(() =>
    editWith(dinner.id, async () => {
      await chooseStore(WITH_SHORT);
      await fillForm({ title: 'Supper' });
    }),
  );

  expect(events.map(unitsOf)).toEqual([['title']]);
  expect((await keptUnits(dinner.id)).store?.value).toEqual(STARBUCKS);
});

// LEDGER-265.2: personal expenses

test('[LEDGER-265.2] writes no event for the store of a personal expense, chosen or changed, while a group is a shared ledger', async () => {
  await startShared();

  const events = await eventsOf(async () => {
    await addExpenseAt(STARBUCKS_101);
    const coffee = await expenseTitled('Coffee run');
    await editWith(coffee.id, () => chooseStore('Night market stall'));
  });

  expect(events).toEqual([]);
  expect(await storedStoreOf((await expenseTitled('Coffee run')).id)).toEqual(
    STALL,
  );
});
