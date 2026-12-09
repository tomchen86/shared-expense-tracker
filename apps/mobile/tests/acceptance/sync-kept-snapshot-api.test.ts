import type { SyncSnapshot, SyncStamp } from '@shared-expense/domain';
import {
  NOW,
  ledgerOf,
  memberIds,
  randomId,
  refusals,
  stampOf,
  sync,
  twoPhones,
  uploadAs,
  type Phone,
  type Setup,
} from './sync-loop-app';
import {
  contentFor,
  endSnapshotWorld,
  newcomer,
  sentSnapshot,
  startSnapshotWorld,
  takeSnapshot,
} from './sync-snapshot-app';

// Runs in Node against the real API (sync-loop-app, sync-snapshot-app). A repayment, an
// expense's store and the split in an expense's money (ADR-0058) are records and units of
// the shared ledger like any other, so a snapshot carries them to a phone that was not
// there when their events were relayed, though this app shows none of them yet.

jest.mock(
  'expo-secure-store',
  () =>
    jest
      .requireActual<typeof import('./sync-loop-app')>('./sync-loop-app')
      .secureStoreOfStartingPhone(),
  { virtual: true },
);

jest.mock(
  'expo-crypto',
  () =>
    jest.requireActual<typeof import('./sync-loop-app')>('./sync-loop-app')
      .randomSource,
  { virtual: true },
);

jest.mock('../../src/storage/expo', () => ({}));
jest.mock('../../src/storage/expo-files', () => ({}));

beforeEach(startSnapshotWorld);
afterEach(endSnapshotWorld);

type Unit = { value: unknown; stamp: SyncStamp } | undefined;

/** The record with this ID in a snapshot, as a list: empty when the snapshot has none. */
const recordsOf = (snapshot: SyncSnapshot, id: string) =>
  snapshot.records.filter((record) => record.id === id);

/** One unit of the record with this ID in a snapshot. */
const unitIn = (snapshot: SyncSnapshot, id: string, unit: string) =>
  (recordsOf(snapshot, id)[0]?.units as Record<string, Unit> | undefined)?.[
    unit
  ];

/**
 * Casey's phone has uploaded `event`. Taylor's phone syncs and uploads a snapshot for a
 * new phone, which takes it in and uploads its own for Taylor's phone. Resolves with the
 * two snapshots and the new phone.
 */
async function throughSnapshots(
  setup: Setup,
  event: unknown,
  c?: Phone,
): Promise<{ first: SyncSnapshot; second: SyncSnapshot; c: Phone }> {
  const { a, b, key } = setup;
  await uploadAs(b, key, [event]);
  await sync(a);
  expect(await refusals(a)).toEqual([]);
  const newPhone = c ?? (await newcomer(setup));
  await sentSnapshot(a, newPhone);
  const first = await contentFor(newPhone, key);
  expect(await takeSnapshot(newPhone)).toEqual({ outcome: 'imported' });
  await sentSnapshot(newPhone, a);
  return { first, second: await contentFor(a, key), c: newPhone };
}

test('[SYNC-389.1] [SYNC-114.3] [SYNC-124.2] a snapshot holds a repayment with its stamps, a new phone stores it, and its own snapshot holds the same', async () => {
  const setup = await twoPhones({ expenses: ['Dinner'] });
  const { a, b } = setup;
  const ids = await memberIds(a);
  const { expenses } = await ledgerOf(a);
  const id = randomId();
  const stamp = await stampOf(b, NOW);
  const values = {
    date: '2026-10-30',
    money: {
      amountMinor: 5000,
      currency: 'USD',
      payer: ids.Taylor,
      receiver: ids.Casey,
    },
    trashed: false,
  };

  const { first, second, c } = await throughSnapshots(setup, {
    version: 1,
    stamp,
    type: 'repayment',
    id,
    units: {
      date: { value: values.date },
      money: { value: values.money },
      trashed: { value: values.trashed },
    },
  });

  expect(recordsOf(first, id)).toEqual([
    {
      type: 'repayment',
      id,
      units: {
        date: { value: values.date, stamp },
        money: { value: values.money, stamp },
        trashed: { value: values.trashed, stamp },
      },
      created: stamp,
      seeded: false,
    },
  ]);
  expect(recordsOf(second, id)).toEqual(recordsOf(first, id));
  expect((await ledgerOf(a)).expenses).toEqual(expenses);
  expect((await ledgerOf(c)).expenses).toEqual(expenses);
});

test("[SYNC-390.1] [SYNC-114.3] [SYNC-124.2] a snapshot holds an expense's store with its stamp, a new phone stores it, and both phones hold the expense as one without a store", async () => {
  const setup = await twoPhones({ expenses: ['Dinner'] });
  const { a, b } = setup;
  const { expenses } = await ledgerOf(a);
  const [dinner] = expenses;
  const stamp = await stampOf(b, NOW);
  const store = {
    name: 'Starbucks Taipei 101',
    address:
      'No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110',
    latitude: 25.033964,
    longitude: 121.564468,
  };

  const { first, second, c } = await throughSnapshots(setup, {
    version: 1,
    stamp,
    type: 'expense',
    id: dinner.id,
    units: { store: { value: store } },
  });

  expect(unitIn(first, dinner.id, 'store')).toEqual({ value: store, stamp });
  expect(unitIn(second, dinner.id, 'store')).toEqual({ value: store, stamp });
  expect(Object.keys(recordsOf(first, dinner.id)[0].units)).toHaveLength(7);
  expect((await ledgerOf(a)).expenses).toEqual(expenses);
  expect((await ledgerOf(c)).expenses).toEqual(expenses);
});

test("[SYNC-391.1] [SYNC-114.3] [SYNC-124.2] a snapshot holds the split in an expense's money, every row of it, a new phone stores it, and both phones hold the amount, payments and shares as before", async () => {
  const setup = await twoPhones({ expenses: ['Dinner'] });
  const { a, b, key } = setup;
  const ids = await memberIds(a);
  const { expenses } = await ledgerOf(a);
  const [dinner] = expenses;
  // What Dinner's money holds now, and its stamp, as a snapshot made now shows them.
  const c = await newcomer(setup);
  await sentSnapshot(a, c);
  const held = unitIn(await contentFor(c, key), dinner.id, 'money')!;
  const stamp = await stampOf(b, NOW);
  const money = {
    ...(held.value as object),
    split: {
      way: 'item',
      participants: [ids.Blake, ids.Taylor, ids.Casey],
      rows: [
        { amountMinor: 4001, participants: [], name: 'Pizza' },
        { amountMinor: 6000, participants: [], name: 'Drinks' },
      ],
      rest: { kind: 'equally', participants: [] },
    },
  };

  const { first, second } = await throughSnapshots(
    setup,
    {
      version: 1,
      stamp,
      type: 'expense',
      id: dinner.id,
      units: { money: { value: money, base: held.stamp } },
    },
    c,
  );

  expect(unitIn(first, dinner.id, 'money')).toEqual({ value: money, stamp });
  expect(unitIn(second, dinner.id, 'money')).toEqual({ value: money, stamp });
  expect((await ledgerOf(a)).expenses).toEqual(expenses);
  expect((await ledgerOf(c)).expenses).toEqual(expenses);
});
