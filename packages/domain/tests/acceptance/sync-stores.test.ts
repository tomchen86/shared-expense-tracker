import {
  checkSyncSnapshot,
  mergeSyncSnapshotRecord,
  overridesSyncMoney,
  syncRecordValues,
  type SyncRecord,
  type SyncSnapshotRecord,
  type SyncStamp,
} from '../../src';
import {
  BLAKE_ID,
  BRISBANE,
  CREATED,
  DINNER,
  DINNER_MONEY,
  STALL,
  STARBUCKS,
  at,
  bothOrders,
  dinner,
  dinnerChange,
  dinnerCreated,
  judge,
  merged,
  money,
  refused,
  store,
  storeChange,
  unit,
  unitsAt,
  unitsEvent,
  valid,
} from './sync-fixtures';

// An expense's store is its seventh unit (ADR-0058): a name, an address and a location
// together, or no store. An expense may never have the unit. These tests judge events that
// hold it and merge them, as events and through snapshots, with no phone and no server.

const structure = refused('structure');

/** Dinner's first event, with a store too. */
const dinnerWithStore = (value: unknown = STARBUCKS) =>
  unitsEvent('expense', 'dinner', CREATED, { ...DINNER, store: value });

/** A merged record as a snapshot holds it. */
const inSnapshot = (record: SyncRecord): SyncSnapshotRecord => ({
  ...record,
  created: CREATED,
  seeded: false,
});

/** The store unit left by merging a snapshot's Dinner into the phone's. */
const absorbedStore = (held: SyncRecord, incoming: SyncRecord) =>
  unit(
    mergeSyncSnapshotRecord({
      held: inSnapshot(held),
      incoming: inSnapshot(incoming),
    }).record,
    'store',
  );

/** Dinner after an event that sets its store at `stamp`. */
const dinnerStoredAt = (stamp: SyncStamp, value: unknown) =>
  merged([storeChange(stamp, value)], dinner());

// SYNC-5.2: the store unit's value

test('[SYNC-5.2] a first event with a store, a change of the store alone, and a change to no store are valid', () => {
  const contents = [
    dinnerWithStore(),
    storeChange(at(2000), STALL, CREATED),
    storeChange(at(2000), STALL),
    storeChange(at(2000), null),
    storeChange(at(2000), store('Pole', { latitude: -90, longitude: -180 })),
    storeChange(at(2000), store('Pole', { latitude: 90, longitude: 180 })),
    storeChange(at(2000), store('Null Island', { latitude: 0, longitude: 0 })),
    storeChange(at(2000), store(' ')),
  ];

  for (const content of contents) {
    expect(judge(content)).toEqual({ status: 'valid', event: content });
  }
});

test.each<[string, unknown]>([
  ['an empty name', store('')],
  ['a number for a name', { ...STALL, name: 7 }],
  ['an empty address', store('Cafe', { address: '' })],
  ['a number for an address', { ...STALL, address: 7 }],
  ['no address field', { name: 'Cafe', latitude: null, longitude: null }],
  ['a field too many', { ...STALL, phone: '555' }],
  ['a text instead of a store', 'Starbucks'],
  ['a latitude and no longitude', store('Cafe', { latitude: 25.033964 })],
  ['a longitude and no latitude', store('Cafe', { longitude: 121.564468 })],
  ['a latitude of 90.5', store('Cafe', { latitude: 90.5, longitude: 0 })],
  ['a latitude of -91', store('Cafe', { latitude: -91, longitude: 0 })],
  ['a text for a latitude', { ...STALL, latitude: 'north', longitude: 0 }],
  ['a longitude of 180.5', store('Cafe', { latitude: 0, longitude: 180.5 })],
  ['a longitude of -181', store('Cafe', { latitude: 0, longitude: -181 })],
  [
    'a latitude that is not finite',
    store('Cafe', { latitude: NaN, longitude: 0 }),
  ],
  [
    'an infinite longitude',
    store('Cafe', { latitude: 0, longitude: Infinity }),
  ],
])('[SYNC-5.2] refuses a store with %s for its structure', (_name, value) => {
  expect(judge(storeChange(at(2000), STALL))).toMatchObject({
    status: 'valid',
  });
  expect(judge(storeChange(at(2000), value))).toEqual(structure);
  expect(judge(dinnerWithStore(value))).toEqual(structure);
});

// SYNC-16.3: an expense shows with or without the unit

test('[SYNC-16.3] an expense shows with its six other units, and its values hold the store only once it has the unit', () => {
  const without = dinner();
  const withStore = merged([storeChange(at(2000), STARBUCKS)], without);
  const removed = merged([storeChange(at(3000), null)], withStore);

  expect(syncRecordValues(without)).toEqual(DINNER);
  expect(syncRecordValues(without)).not.toHaveProperty('store');
  expect(syncRecordValues(withStore)).toEqual({ ...DINNER, store: STARBUCKS });
  expect(syncRecordValues(removed)).toEqual({ ...DINNER, store: null });
});

test('[SYNC-16.3] an expense with only its store unit has nothing to show until its first event arrives', () => {
  const early = merged([storeChange(at(2000, 0, 'phone-b'), STARBUCKS)]);

  expect(early.units).toEqual({
    store: { value: STARBUCKS, stamp: at(2000, 0, 'phone-b') },
  });
  expect(syncRecordValues(early)).toBeUndefined();
  expect(syncRecordValues(merged([dinnerCreated()], early))).toEqual({
    ...DINNER,
    store: STARBUCKS,
  });
});

// SYNC-386.1: the store merges whole

test('[SYNC-386.1] a first event that holds a store gives the expense seven units at its stamp', () => {
  expect(merged([dinnerWithStore()]).units).toEqual(
    unitsAt({ ...DINNER, store: STARBUCKS }, CREATED),
  );
});

test('[SYNC-386.1] an expense that had no store unit gets one from a later event, and keeps its other units', () => {
  const stamp = at(2000, 0, 'phone-b');
  const event = storeChange(stamp, STALL);

  expect(event.units.store.base).toBeUndefined();
  expect(merged([event], dinner()).units).toEqual({
    ...unitsAt(DINNER, CREATED),
    store: { value: STALL, stamp },
  });
});

test('[SYNC-386.1] the later store replaces the name, address and location together', () => {
  const first = storeChange(at(2000, 0, 'phone-a'), STARBUCKS);
  const second = storeChange(at(3000, 0, 'phone-b'), STALL);

  for (const order of bothOrders(first, second)) {
    expect(unit(merged(order, dinner()), 'store')).toEqual({
      value: {
        name: 'Night market stall',
        address: null,
        latitude: null,
        longitude: null,
      },
      stamp: at(3000, 0, 'phone-b'),
    });
  }
});

test.each([
  ['a later removal beats an earlier store', 2000, 3000, null],
  ['a later store beats an earlier removal', 3000, 2000, STARBUCKS],
])('[SYNC-386.1] %s', (_name, storeMs, removalMs, kept) => {
  const chosen = storeChange(at(storeMs, 0, 'phone-a'), STARBUCKS);
  const removal = storeChange(at(removalMs, 0, 'phone-b'), null);
  const later =
    storeMs > removalMs
      ? at(storeMs, 0, 'phone-a')
      : at(removalMs, 0, 'phone-b');

  for (const order of bothOrders(chosen, removal)) {
    expect(unit(merged(order, dinner()), 'store')).toEqual({
      value: kept,
      stamp: later,
    });
  }
});

test('[SYNC-386.1] the store and the other units merge apart, and a change of the store overrides no money change', () => {
  const tenThousand = money({
    amountMinor: 10000,
    payments: [{ participant: 'casey', amountMinor: 10000 }],
    shares: [
      { participant: 'blake', amountMinor: 3334 },
      { participant: 'taylor', amountMinor: 3333 },
      { participant: 'casey', amountMinor: 3333 },
    ],
  });
  const chosen = storeChange(at(2000, 0, 'phone-a'), STARBUCKS);
  const other = dinnerChange(at(3000, 0, 'phone-b'), {
    title: 'Supper',
    money: tenThousand,
  });

  for (const order of bothOrders(chosen, other)) {
    expect(syncRecordValues(merged(order, dinner()))).toEqual({
      ...DINNER,
      title: 'Supper',
      money: tenThousand,
      store: STARBUCKS,
    });
  }
  expect(
    overridesSyncMoney(valid(chosen), {
      id: 'dinner',
      stamp: at(1500, 0, 'phone-you'),
      money: DINNER_MONEY,
    }),
  ).toBe(false);
});

test('[SYNC-386.1] [SYNC-99.1] a snapshot keeps the later store, and a store only one side holds', () => {
  const stall = dinnerStoredAt(at(3000, 0, 'phone-b'), STALL);
  const starbucks = dinnerStoredAt(at(2000, 0, 'phone-a'), STARBUCKS);
  const later = { value: STALL, stamp: at(3000, 0, 'phone-b') };
  const only = { value: STARBUCKS, stamp: at(2000, 0, 'phone-a') };

  expect(absorbedStore(stall, starbucks)).toEqual(later);
  expect(absorbedStore(starbucks, stall)).toEqual(later);
  expect(absorbedStore(dinner(), starbucks)).toEqual(only);
  expect(absorbedStore(starbucks, dinner())).toEqual(only);
});

// SYNC-387.1: equal stamps

const TIED = at(2000, 0, 'phone-a');
const QUEEN = store('Cafe', { address: '1 Queen St' });

/** What two stores at one stamp leave, by events in both orders and by a snapshot on either side. */
function tiedWinner(first: unknown, second: unknown) {
  const byEvents = bothOrders(
    storeChange(TIED, first),
    storeChange(TIED, second),
  ).map((order) => unit(merged(order, dinner()), 'store'));
  const bySnapshot = [
    absorbedStore(dinnerStoredAt(TIED, first), dinnerStoredAt(TIED, second)),
    absorbedStore(dinnerStoredAt(TIED, second), dinnerStoredAt(TIED, first)),
  ];
  for (const result of [...byEvents, ...bySnapshot]) {
    expect(result).toEqual(byEvents[0]);
    expect(result?.stamp).toEqual(TIED);
  }
  return byEvents[0]?.value;
}

test('[SYNC-387.1] at one stamp a store is kept over no store', () => {
  expect(tiedWinner(STALL, null)).toEqual(STALL);
  expect(tiedWinner(null, STARBUCKS)).toEqual(STARBUCKS);
});

test.each<[string, unknown, unknown]>([
  ['the later name', store('Cafe'), STALL],
  ['an address over none', store('Cafe'), QUEEN],
  ['the later address', QUEEN, store('Cafe', { address: '2 Queen St' })],
  [
    'a location over none',
    QUEEN,
    { ...QUEEN, latitude: -27.47, longitude: 153.02 },
  ],
  [
    'the larger latitude',
    { ...QUEEN, latitude: -27.47, longitude: 153.02 },
    { ...QUEEN, latitude: 25.03, longitude: 121.56 },
  ],
  [
    'the larger longitude',
    { ...QUEEN, latitude: 25.03, longitude: 121.56 },
    { ...QUEEN, latitude: 25.03, longitude: 121.57 },
  ],
  // As numbers: as text, 9.5 would come after 10.5.
  [
    'the larger latitude, of more digits',
    { ...QUEEN, latitude: 9.5, longitude: 121.56 },
    { ...QUEEN, latitude: 10.5, longitude: 121.56 },
  ],
  [
    'the larger longitude, of more digits',
    { ...QUEEN, latitude: 25.03, longitude: 9.5 },
    { ...QUEEN, latitude: 25.03, longitude: 10.5 },
  ],
  [
    'the larger latitude before the longitude',
    { ...QUEEN, latitude: 9.5, longitude: 10.5 },
    { ...QUEEN, latitude: 10.5, longitude: 9.5 },
  ],
  [
    'the later name before the address and the location',
    STARBUCKS,
    store('Tea house'),
  ],
  ['Starbucks over the stall', STALL, STARBUCKS],
])(
  '[SYNC-387.1] at one stamp the store unit keeps %s',
  (_name, smaller, larger) => {
    expect(tiedWinner(smaller, larger)).toEqual(larger);
  },
);

// SYNC-98.8: a snapshot that holds stores

const always = (type: string, id: string, values: object) => ({
  type,
  id,
  units: unitsAt(values, CREATED),
  created: CREATED,
  seeded: true,
});

/** A snapshot of Brisbane that also holds these records. */
const snapshotWith = (...records: unknown[]) => ({
  version: 1,
  eventVersion: 1,
  defaultCategoryIds: [],
  groupId: BRISBANE,
  sequence: 0,
  uncategorized: 'cat-none',
  records: [
    always('group', BRISBANE, { name: 'Brisbane' }),
    always('category', 'cat-none', {
      name: 'Uncategorized',
      color: '#757575',
      archived: false,
    }),
    ...records,
  ],
});

test('[SYNC-98.8] a snapshot may hold an expense with a store, with no store, or with its store unit alone', () => {
  const contents = [
    snapshotWith(always('expense', 'dinner', { ...DINNER, store: STARBUCKS })),
    snapshotWith(always('expense', 'dinner', { ...DINNER, store: null })),
    snapshotWith(always('expense', 'taxi', { store: STALL })),
  ];

  for (const content of contents) {
    expect(checkSyncSnapshot(content)).toEqual({
      status: 'valid',
      snapshot: content,
    });
  }
});

test.each<[string, unknown]>([
  [
    'an empty name',
    always('expense', 'dinner', { ...DINNER, store: store('') }),
  ],
  [
    'a latitude of 91',
    always('expense', 'dinner', {
      ...DINNER,
      store: store('Cafe', { latitude: 91, longitude: 0 }),
    }),
  ],
  [
    'a latitude and no longitude',
    always('expense', 'dinner', {
      ...DINNER,
      store: store('Cafe', { latitude: 25.033964 }),
    }),
  ],
  [
    'a store on a member',
    always('member', BLAKE_ID, { name: 'Blake', removed: false, store: STALL }),
  ],
])('[SYNC-98.8] refuses a snapshot with %s', (_name, record) => {
  expect({
    valid: checkSyncSnapshot(
      snapshotWith(always('expense', 'dinner', { ...DINNER, store: STALL })),
    ),
    invalid: checkSyncSnapshot(snapshotWith(record)),
  }).toEqual({
    valid: expect.objectContaining({ status: 'valid' }),
    invalid: { status: 'refused' },
  });
});
