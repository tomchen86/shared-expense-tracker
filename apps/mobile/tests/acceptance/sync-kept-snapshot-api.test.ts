import type { SyncSnapshot, SyncStamp } from '@shared-expense/domain';
import {
  MINUTE,
  NOW,
  T,
  deviceId,
  everythingIn,
  ledgerOf,
  memberIds,
  randomId,
  refusals,
  repaymentsOf,
  setApiTime,
  setClock,
  stampOf,
  sync,
  syncedRepaymentsOf,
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
// there when their events were relayed. A split this app writes is the expense's way on
// the phone that takes the snapshot in (SYNC-391.2).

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

/** The store of the phone's stored expense with this ID, or undefined when it has none. */
const storeOn = async (phone: Phone, id: string) =>
  (await phone.expenses.listExpenses(phone.database, phone.brisbane)).find(
    (expense) => expense.id === id,
  )?.store;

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

test('[SYNC-389.3] [SYNC-114.5] [SYNC-124.2] a snapshot holds a repayment with its stamps, a new phone stores it, and its own snapshot holds the same', async () => {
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
  // Both phones store it as Brisbane's repayment.
  const stored = [
    expect.objectContaining({
      id,
      spaceId: a.brisbane,
      date: values.date,
      amountMinor: 5000,
      currency: 'USD',
      payer: ids.Taylor,
      receiver: ids.Casey,
    }),
  ];
  expect(await a.repayments.listRepayments(a.database, a.brisbane)).toEqual(
    stored,
  );
  expect(await c.repayments.listRepayments(c.database, c.brisbane)).toEqual(
    stored,
  );
});

test('[SYNC-389.3] [SYNC-125.4] a new phone that takes a snapshot in stores its repayments, the one in the trash in the trash', async () => {
  const setup = await twoPhones({ expenses: ['Dinner'] });
  const { a, b, key } = setup;
  const ids = await memberIds(a);
  const [live, binned] = [randomId(), randomId()];
  const first = (id: string, counter: number) => ({
    version: 1,
    stamp: { ms: NOW, counter, device: setup.B },
    type: 'repayment',
    id,
    units: {
      date: { value: '2026-10-30' },
      money: {
        value: {
          amountMinor: 5000,
          currency: 'USD',
          payer: ids.Taylor,
          receiver: ids.Casey,
        },
      },
      trashed: { value: false },
    },
  });
  await uploadAs(b, key, [
    first(binned, 0),
    {
      version: 1,
      stamp: { ms: NOW + 30_000, counter: 0, device: setup.B },
      type: 'repayment',
      id: binned,
      units: {
        trashed: {
          value: true,
          base: { ms: NOW, counter: 0, device: setup.B },
        },
      },
    },
  ]);

  const { c } = await throughSnapshots(setup, first(live, 1));

  const held = (await repaymentsOf(c)).map(({ id, trashed }) => ({
    id,
    trashed,
  }));
  expect(held).toEqual(
    [
      { id: live, trashed: false },
      { id: binned, trashed: true },
    ].sort(
      (one, other) => Number(one.id > other.id) - Number(one.id < other.id),
    ),
  );
  expect(await syncedRepaymentsOf(c)).toEqual(await syncedRepaymentsOf(a));
});

test("[SYNC-390.4] [SYNC-114.5] [SYNC-124.2] a snapshot holds an expense's store with its stamp, a new phone stores it, and both phones hold the expense at that store, with its address and location", async () => {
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
  expect(await storeOn(a, dinner.id)).toEqual(store);
  expect(await storeOn(c, dinner.id)).toEqual(store);
  // Nothing else of the expense changed.
  expect((await ledgerOf(a)).expenses).toEqual(expenses);
  expect((await ledgerOf(c)).expenses).toEqual(expenses);
});

test("[SYNC-390.4] [SYNC-540.1] a snapshot holds the short address of an expense's store, and a new phone stores it", async () => {
  const setup = await twoPhones({ expenses: ['Dinner'] });
  const { a, b } = setup;
  const [dinner] = (await ledgerOf(a)).expenses;
  const stamp = await stampOf(b, NOW);
  const store = {
    ...STARBUCKS,
    shortAddress: 'No. 7 Xinyi Rd Sec 5, Xinyi District',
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
  expect(await storeOn(a, dinner.id)).toEqual(store);
  expect(await storeOn(c, dinner.id)).toEqual(store);
});

test("[SYNC-391.2] [SYNC-114.5] [SYNC-124.2] a snapshot holds the split in an expense's money, every row of it, a new phone stores it, and both phones hold the amount, payments and shares as before", async () => {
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

// What a snapshot does to the time an expense was last edited (LEDGER-120.1), which Recently
// Edited sorts by. The expenses were last edited at T, and the events here are stamped later.

const LATER = T + 3 * MINUTE;
const IMPORTED = { outcome: 'imported' };
const STARBUCKS = {
  name: 'Starbucks Taipei 101',
  address:
    'No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110',
  latitude: 25.033964,
  longitude: 121.564468,
};

/** The phone's cards of Brisbane's expenses, each with the time it was last edited. */
const cardsOf = async (phone: Phone) =>
  (await phone.expenses.listExpensesForCards(phone.database)).filter(
    (card) => card.spaceId === phone.brisbane,
  );

/** The clocks move to LATER, and Casey's phone uploads `event` without applying it itself. */
async function uploadedLater({ a, b, key }: Setup, event: unknown) {
  setApiTime(LATER);
  setClock(a, LATER);
  setClock(b, LATER);
  await uploadAs(b, key, [event]);
  await sync(a);
  expect(await refusals(a)).toEqual([]);
}

/**
 * Casey's phone has Dinner and has not applied `event`, which Taylor's phone has. It takes
 * in Taylor's snapshot. Resolves with the unit of Dinner that its own snapshot then holds.
 */
async function onlyBySnapshot(setup: Setup, event: unknown, unit: string) {
  const { a, b, key } = setup;
  const [dinner] = (await ledgerOf(a)).expenses;
  await uploadedLater(setup, event);
  await sentSnapshot(a, b);
  const cards = await cardsOf(b);
  const { expenses } = await ledgerOf(b);
  expect(cards.map((card) => card.changedAt)).toEqual([T]);

  expect(await takeSnapshot(b)).toEqual(IMPORTED);

  expect(await cardsOf(b)).toEqual(cards);
  expect((await ledgerOf(b)).expenses).toEqual(expenses);
  await sentSnapshot(b, a);
  return unitIn(await contentFor(a, key), dinner.id, unit);
}

test("[SYNC-125.4] [SYNC-390.4] on a new phone an expense is at the store its snapshot holds, and was last edited at the latest stamp of its units, its store's later one too", async () => {
  const setup = await twoPhones({ expenses: ['Dinner'] });
  const { a, b, key } = setup;
  const [dinner] = (await ledgerOf(a)).expenses;
  const stamp = await stampOf(b, LATER);
  await uploadedLater(setup, {
    version: 1,
    stamp,
    type: 'expense',
    id: dinner.id,
    units: { store: { value: STARBUCKS } },
  });
  const c = await newcomer(setup);
  setClock(c, LATER);
  await sentSnapshot(a, c);
  expect(unitIn(await contentFor(c, key), dinner.id, 'store')).toEqual({
    value: STARBUCKS,
    stamp,
  });

  expect(await takeSnapshot(c)).toEqual(IMPORTED);

  expect(await storeOn(c, dinner.id)).toEqual(STARBUCKS);
  expect((await cardsOf(c)).map((card) => card.changedAt)).toEqual([LATER]);
});

test('[SYNC-125.4] on a new phone the stamp of the money counts when its last change was only to its split', async () => {
  const setup = await twoPhones({ expenses: ['Dinner'] });
  const { a, b, key } = setup;
  const ids = await memberIds(a);
  const [dinner] = (await ledgerOf(a)).expenses;
  const c = await newcomer(setup);
  await sentSnapshot(a, c);
  const held = unitIn(await contentFor(c, key), dinner.id, 'money')!;
  const stamp = await stampOf(b, LATER);
  const money = {
    ...(held.value as object),
    split: {
      way: 'equally',
      participants: [ids.Blake, ids.Taylor, ids.Casey],
      rows: [],
      rest: { kind: 'equally', participants: [] },
    },
  };
  await uploadedLater(setup, {
    version: 1,
    stamp,
    type: 'expense',
    id: dinner.id,
    units: { money: { value: money, base: held.stamp } },
  });
  setClock(c, LATER);
  await sentSnapshot(a, c);
  expect(unitIn(await contentFor(c, key), dinner.id, 'money')).toEqual({
    value: money,
    stamp,
  });

  expect(await takeSnapshot(c)).toEqual(IMPORTED);

  expect((await cardsOf(c)).map((card) => card.changedAt)).toEqual([LATER]);
});

test("[SYNC-390.4] [SYNC-127.4] [LEDGER-120.1] a snapshot that brings only a store gives the stored expense that store, and the time it was last edited is the store's stamp", async () => {
  const setup = await twoPhones({ expenses: ['Dinner'] });
  const { a, b, key } = setup;
  const [dinner] = (await ledgerOf(a)).expenses;
  const stamp = await stampOf(b, LATER);
  // Casey's phone has Dinner and has not applied the event, which Taylor's phone has.
  await uploadedLater(setup, {
    version: 1,
    stamp,
    type: 'expense',
    id: dinner.id,
    units: { store: { value: STARBUCKS } },
  });
  await sentSnapshot(a, b);
  const { expenses } = await ledgerOf(b);
  expect((await cardsOf(b)).map((card) => card.changedAt)).toEqual([T]);
  expect(await storeOn(b, dinner.id)).toBeUndefined();

  expect(await takeSnapshot(b)).toEqual(IMPORTED);

  expect(await storeOn(b, dinner.id)).toEqual(STARBUCKS);
  expect((await cardsOf(b)).map((card) => card.changedAt)).toEqual([LATER]);
  expect((await ledgerOf(b)).expenses).toEqual(expenses);
  await sentSnapshot(b, a);
  expect(unitIn(await contentFor(a, key), dinner.id, 'store')).toEqual({
    value: STARBUCKS,
    stamp,
  });
});

test('[SYNC-391.2] [SYNC-127.4] [SYNC-435.1] [LEDGER-120.1] a snapshot whose money differs from the stored one only by a split this app does not write leaves the stored expense and the time it was last edited as they were', async () => {
  const setup = await twoPhones({ expenses: ['Dinner'] });
  const { a, b, key } = setup;
  const ids = await memberIds(a);
  const [dinner] = (await ledgerOf(a)).expenses;
  const c = await newcomer(setup);
  await sentSnapshot(a, c);
  const held = unitIn(await contentFor(c, key), dinner.id, 'money')!;
  const stamp = await stampOf(b, LATER);
  const money = {
    ...(held.value as object),
    split: {
      way: 'equally',
      participants: [ids.Blake, ids.Taylor, ids.Casey],
      rows: [],
      rest: { kind: 'equally', participants: [] },
    },
  };

  const kept = await onlyBySnapshot(
    setup,
    {
      version: 1,
      stamp,
      type: 'expense',
      id: dinner.id,
      units: { money: { value: money, base: held.stamp } },
    },
    'money',
  );

  expect(kept).toEqual({ value: money, stamp });
});

/** The way the phone's Edit Expense opens the expense with (LEDGER-55.5). */
const wayOn = async (phone: Phone, id: string) =>
  (await phone.expenses.readExpenseToEdit(phone.database, id))?.split;

/** Dinner's money and title as a new phone's snapshot holds them, each with its stamp. */
async function heldOfDinner(setup: Setup) {
  const [dinner] = (await ledgerOf(setup.a)).expenses;
  const c = await newcomer(setup);
  await sentSnapshot(setup.a, c);
  const content = await contentFor(c, setup.key);
  return {
    dinner,
    money: unitIn(content, dinner.id, 'money')!,
    title: unitIn(content, dinner.id, 'title')!,
  };
}

test('[SYNC-127.4] [SYNC-391.2] [LEDGER-120.1] a snapshot that gives a stored expense the items another phone wrote sets the time it was last edited to the stamp of its money, as applying the event does, and both phones open it By item', async () => {
  const setup = await twoPhones({ expenses: ['Dinner'] });
  const { a, b } = setup;
  const ids = await memberIds(a);
  const { dinner, money } = await heldOfDinner(setup);
  const stamp = await stampOf(b, LATER);
  const split = {
    way: 'item',
    participants: [ids.Blake, ids.Taylor, ids.Casey],
    rows: [
      { amountMinor: 4001, participants: [], name: 'Pizza' },
      { amountMinor: 6000, participants: [], name: 'Drinks' },
    ],
    rest: { kind: 'equally', participants: [] },
  };
  // Casey's phone has Dinner and has not applied the event, which Taylor's phone has.
  await uploadedLater(setup, {
    version: 1,
    stamp,
    type: 'expense',
    id: dinner.id,
    units: {
      money: {
        value: { ...(money.value as object), split },
        base: money.stamp,
      },
    },
  });
  await sentSnapshot(a, b);
  expect((await cardsOf(b)).map((card) => card.changedAt)).toEqual([T]);

  expect(await takeSnapshot(b)).toEqual(IMPORTED);

  for (const phone of [a, b]) {
    expect((await cardsOf(phone)).map((card) => card.changedAt)).toEqual([
      LATER,
    ]);
    expect(await wayOn(phone, dinner.id)).toMatchObject({
      way: 'item',
      byItem: {
        items: [
          { name: 'Pizza', amountMinor: 4001 },
          { name: 'Drinks', amountMinor: 6000 },
        ],
      },
    });
  }
});

test("[SYNC-127.4] [LEDGER-120.1] a phone that takes a snapshot in holds the same time of last edit as the phone that applied the events: that of a change of the title, not that of a later change of the money's split to one this app does not write", async () => {
  const setup = await twoPhones({ expenses: ['Dinner'] });
  const { a, b, key } = setup;
  const ids = await memberIds(a);
  const { dinner, money, title } = await heldOfDinner(setup);
  const titled = await stampOf(b, LATER);
  const split = await stampOf(b, LATER + MINUTE);
  setApiTime(LATER + MINUTE);
  setClock(a, LATER + MINUTE);
  setClock(b, LATER + MINUTE);
  await uploadAs(b, key, [
    {
      version: 1,
      stamp: titled,
      type: 'expense',
      id: dinner.id,
      units: { title: { value: 'Supper', base: title.stamp } },
    },
    {
      version: 1,
      stamp: split,
      type: 'expense',
      id: dinner.id,
      units: {
        money: {
          value: {
            ...(money.value as object),
            split: {
              way: 'equally',
              participants: [ids.Blake, ids.Taylor, ids.Casey],
              rows: [],
              rest: { kind: 'equally', participants: [] },
            },
          },
          base: money.stamp,
        },
      },
    },
  ]);
  await sync(a);
  expect(await refusals(a)).toEqual([]);
  await sentSnapshot(a, b);

  expect(await takeSnapshot(b)).toEqual(IMPORTED);

  for (const phone of [a, b]) {
    expect((await ledgerOf(phone)).expenses.map((each) => each.title)).toEqual([
      'Supper',
    ]);
    expect((await cardsOf(phone)).map((card) => card.changedAt)).toEqual([
      LATER,
    ]);
  }
});

// SYNC-389.3 with SYNC-128.3: a repayment whose ID another shared ledger of the phone holds

/** Every row of the phone's local data that names this ID, by table. */
const rowsNaming = (phone: Phone, id: string) =>
  Object.fromEntries(
    Object.entries(everythingIn(phone))
      .map(([table, rows]): [string, string[]] => [
        table,
        rows.filter((row) => row.includes(id)),
      ])
      .filter(([, rows]) => rows.length > 0),
  );

test("[SYNC-389.3] [SYNC-128.3] a snapshot's repayment whose ID another shared ledger of the phone holds is left out, and the rest is taken", async () => {
  const setup = await twoPhones({ expenses: ['Dinner'] });
  const { a, b, key } = setup;
  const ids = await memberIds(a);
  const c = await newcomer(setup);
  setClock(c, c.state.clockMs);
  await c.groups.createGroup(c.database, 'Osaka', c.identity);
  const osaka = (await c.groups.listGroups(c.database)).find(
    (group) => group.name === 'Osaka',
  )!.id;
  await c.sync.shareGroup(c.database, {
    groupId: osaka,
    device: await deviceId(c),
  });
  const id = randomId();
  const repayment = (stamp: SyncStamp, amountMinor: number) => ({
    version: 1,
    stamp,
    type: 'repayment',
    id,
    units: {
      date: { value: '2026-10-30' },
      money: {
        value: {
          amountMinor,
          currency: 'USD',
          payer: ids.Taylor,
          receiver: ids.Casey,
        },
      },
      trashed: { value: false },
    },
  });
  const mine = repayment({ ms: NOW, counter: 0, device: 'phone-x' }, 5000);
  await c.sync.applySyncEvents(c.database, osaka, [
    { id: randomId(), device: 'phone-x', receivedAtMs: NOW, content: mine },
  ]);
  const held = rowsNaming(c, id);
  expect(Object.keys(held)).not.toEqual([]);
  // Brisbane's, with a later stamp and another amount.
  await uploadAs(b, key, [repayment(await stampOf(b, NOW, 1), 6000)]);
  await sync(a);
  expect(await refusals(a)).toEqual([]);
  await sentSnapshot(a, c);
  expect(recordsOf(await contentFor(c, key), id)).toHaveLength(1);

  expect(await takeSnapshot(c)).toEqual(IMPORTED);

  expect(rowsNaming(c, id)).toEqual(held);
  expect((await ledgerOf(c)).expenses).toEqual((await ledgerOf(a)).expenses);
  // It holds no record of that repayment in Brisbane, so its own snapshot has none.
  await sentSnapshot(c, a);
  expect(recordsOf(await contentFor(a, key), id)).toEqual([]);
});
