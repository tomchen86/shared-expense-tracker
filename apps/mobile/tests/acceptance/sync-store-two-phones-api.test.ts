import type { SyncStamp } from '@shared-expense/domain';
import type { Store } from '../../src/ledger/expenses';
import {
  MINUTE,
  NOW,
  T,
  addExpense,
  apiDatabaseHolds,
  editExpense,
  endWorld,
  failingAtWrite,
  goOffline,
  goOnline,
  ledgerOf,
  mark,
  moveToTrash,
  randomId,
  refusals,
  requestHolds,
  restart,
  sentBy,
  setApiTime,
  setClock,
  stampOf,
  startWorld,
  storedContents,
  sync,
  trySync,
  twoPhones,
  unsent,
  uploads,
  type Phone,
  type Setup,
} from './sync-loop-app';

// Runs in Node against the real API (sync-loop-app): two phones of one shared ledger, and
// the store of an expense as each holds it once they have synced. A store only one phone
// holds is the state the app that did not sync stores left: the store in the expense's row
// with the stamp it kept for it, written into the row here, since this app writes every
// store it saves into an event.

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

beforeEach(startWorld);
afterEach(endWorld);

const STARBUCKS: Store = {
  name: 'Starbucks Taipei 101',
  address:
    'No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110',
  latitude: 25.033964,
  longitude: 121.564468,
};
const STALL: Store = {
  name: 'Night market stall',
  address: null,
  latitude: null,
  longitude: null,
};
const LATER = NOW + MINUTE;

/** Syncs the phones in turn, twice each: enough for both to hold every event of the two. */
async function syncBoth(first: Phone, second: Phone) {
  await sync(first);
  await sync(second);
  await sync(first);
  await sync(second);
}

/** Every clock, the API's too, moves to `ms`. */
function everyClockAt({ a, b }: Setup, ms: number) {
  setApiTime(ms);
  setClock(a, ms);
  setClock(b, ms);
}

const expenseOf = async (phone: Phone, title: string) => {
  const found = (
    await phone.expenses.listExpenses(phone.database, phone.brisbane)
  ).find((expense) => expense.title === title);
  if (!found) throw new Error(`No expense titled ${title}`);
  return found;
};

/** The store the phone holds for the expense, the one in the trash too; null when it has none. */
const storeOn = async (phone: Phone, title: string) =>
  (await expenseOf(phone, title)).store ?? null;

/**
 * The expense's row holds this store, or none, with this kept stamp, or none: what the
 * app that did not sync stores left of a store a save on this phone chose or took off.
 */
async function heldOnlyHere(
  phone: Phone,
  title: string,
  store: Store | null,
  kept?: SyncStamp,
) {
  await phone.database.run(
    'UPDATE expenses SET storeName = ?, storeAddress = ?, storeLatitude = ?, storeLongitude = ?, storeStamp = ? WHERE id = ?',
    [
      store?.name ?? null,
      store?.address ?? null,
      store?.latitude ?? null,
      store?.longitude ?? null,
      kept ? JSON.stringify(kept) : null,
      (await expenseOf(phone, title)).id,
    ],
  );
}

interface Written {
  version: number;
  stamp: SyncStamp;
  type: string;
  id: string;
  units: Record<string, { value: unknown; base?: SyncStamp }>;
}

/** The events the API has stored that change a store, in the order it stored them. */
async function storeEvents({ brisbane, key }: Setup) {
  const events = (await storedContents(brisbane, key)) as unknown as (
    Written | undefined
  )[];
  return events.filter(
    (event): event is Written => event?.units?.store !== undefined,
  );
}

/** The event that only gives the expense this store at this stamp, with no base. */
const storeAlone = async (
  phone: Phone,
  title: string,
  store: Store,
  stamp: SyncStamp,
): Promise<Written> => ({
  version: 1,
  stamp,
  type: 'expense',
  id: (await expenseOf(phone, title)).id,
  units: { store: { value: store } },
});

describe('LEDGER-265.2', () => {
  test('[LEDGER-265.2] [SYNC-22.2] [SYNC-390.2] the store one phone chooses for a new expense reaches the other phone whole, and so do another store and its removal', async () => {
    const { a, b } = await twoPhones();
    await addExpense(a, { title: 'Dinner', store: STARBUCKS });

    await syncBoth(a, b);
    expect(await storeOn(b, 'Dinner')).toEqual(STARBUCKS);

    // A store with a name only replaces it: nothing of the first store's address is left.
    await editExpense(b, 'Dinner', { store: STALL });
    await syncBoth(b, a);
    expect(await storeOn(a, 'Dinner')).toEqual(STALL);

    await editExpense(a, 'Dinner', { store: null });
    await syncBoth(a, b);
    expect(await storeOn(b, 'Dinner')).toBeNull();
    expect(await storeOn(a, 'Dinner')).toBeNull();
    expect(await ledgerOf(b)).toEqual(await ledgerOf(a));
  });

  test('[LEDGER-265.2] [SYNC-67.1] the other phone has the store, and the API never saw its name, its address or its location', async () => {
    const { a, b } = await twoPhones();
    await addExpense(a, { title: 'Dinner', store: STARBUCKS });

    await syncBoth(a, b);

    expect(await storeOn(b, 'Dinner')).toEqual(STARBUCKS);
    const texts = [
      STARBUCKS.name,
      STARBUCKS.address!,
      String(STARBUCKS.latitude),
      String(STARBUCKS.longitude),
    ];
    for (const text of texts) {
      expect(await apiDatabaseHolds(text)).toBe(false);
      for (const request of [...(await sentBy(a)), ...(await sentBy(b))]) {
        expect(requestHolds(request, text)).toBe(false);
      }
    }
  });

  test.each([
    ['the phone with the earlier store syncs first', true],
    ['the phone with the later store syncs first', false],
  ])(
    '[LEDGER-265.2] [SYNC-91.1] [SYNC-386.1] two phones that chose different stores offline both hold the later one, whole, when %s',
    async (_, earlierFirst) => {
      const setup = await twoPhones({ expenses: ['Dinner'] });
      const { a, b } = setup;
      goOffline();
      await editExpense(a, 'Dinner', { store: STARBUCKS });
      setClock(b, LATER);
      await editExpense(b, 'Dinner', { store: STALL });
      goOnline();
      everyClockAt(setup, LATER);

      await (earlierFirst ? syncBoth(a, b) : syncBoth(b, a));

      expect(await storeOn(a, 'Dinner')).toEqual(STALL);
      expect(await storeOn(b, 'Dinner')).toEqual(STALL);
      expect(await storeEvents(setup)).toHaveLength(2);
      expect(await refusals(a)).toEqual([]);
      expect(await refusals(b)).toEqual([]);
    },
  );
});

describe('SYNC-411.1', () => {
  test('[SYNC-411.1] [LEDGER-265.2] a sync writes a store only this phone holds as one event at its kept stamp, uploads it, and the other phone shows the store', async () => {
    const setup = await twoPhones({ expenses: ['Dinner', 'Lunch'] });
    const { a, b } = setup;
    const kept = await stampOf(a, T + MINUTE / 2, 3);
    await heldOnlyHere(a, 'Dinner', STARBUCKS, kept);
    const before = await expenseOf(a, 'Dinner');

    await sync(a);

    expect(await storeEvents(setup)).toEqual([
      await storeAlone(a, 'Dinner', STARBUCKS, kept),
    ]);
    expect(await unsent(a)).toEqual([]);
    // The stored expense is as it was, its store and the time it was last edited too.
    expect(await expenseOf(a, 'Dinner')).toEqual(before);
    await sync(b);
    expect(await storeOn(b, 'Dinner')).toEqual(STARBUCKS);
    expect(await storeOn(b, 'Lunch')).toBeNull();
    expect(await refusals(b)).toEqual([]);
  });

  test('[SYNC-411.1] takes a new stamp for a store that has no kept stamp', async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a, b } = setup;
    await heldOnlyHere(a, 'Dinner', STARBUCKS);
    everyClockAt(setup, T + 10 * MINUTE);

    await sync(a);

    expect(await storeEvents(setup)).toEqual([
      await storeAlone(
        a,
        'Dinner',
        STARBUCKS,
        await stampOf(a, T + 10 * MINUTE, 0),
      ),
    ]);
    await sync(b);
    expect(await storeOn(b, 'Dinner')).toEqual(STARBUCKS);
  });

  test('[SYNC-411.1] writes the event as its own device when the kept stamp names another, with the kept time and counter', async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a, b } = setup;
    await heldOnlyHere(a, 'Dinner', STARBUCKS, {
      ms: T + MINUTE / 2,
      counter: 3,
      device: randomId(),
    });

    await sync(a);

    expect(await storeEvents(setup)).toEqual([
      await storeAlone(
        a,
        'Dinner',
        STARBUCKS,
        await stampOf(a, T + MINUTE / 2, 3),
      ),
    ]);
    await sync(b);
    expect(await storeOn(b, 'Dinner')).toEqual(STARBUCKS);
    expect(await refusals(b)).toEqual([]);
  });

  test('[SYNC-411.1] [SYNC-386.1] two phones that each hold a store of their own for one expense both end with the one whose kept stamp is later', async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a, b } = setup;
    await heldOnlyHere(a, 'Dinner', STARBUCKS, await stampOf(a, T + 20_000, 1));
    await heldOnlyHere(b, 'Dinner', STALL, await stampOf(b, T + 40_000, 1));

    await syncBoth(a, b);

    expect(await storeOn(a, 'Dinner')).toEqual(STALL);
    expect(await storeOn(b, 'Dinner')).toEqual(STALL);
    expect(await storeEvents(setup)).toHaveLength(2);
  });

  test("[SYNC-411.1] [SYNC-390.2] writes no event and takes the other phone's store when the record holds that one with a later stamp", async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a, b } = setup;
    await editExpense(b, 'Dinner', { store: STALL });
    await sync(b);
    await sync(a);
    // The store this phone chose before that, which no event carried.
    await heldOnlyHere(a, 'Dinner', STARBUCKS, await stampOf(a, T + 30_000, 1));
    const from = mark();

    await sync(a);

    expect(await uploads(a, from)).toEqual([]);
    expect(await storeOn(a, 'Dinner')).toEqual(STALL);
    expect(await storeEvents(setup)).toHaveLength(1);
    // Nothing is left to write: the next sync uploads nothing either.
    await sync(a);
    expect(await uploads(a, from)).toEqual([]);
    expect(await storeOn(a, 'Dinner')).toEqual(STALL);
  });

  test("[SYNC-411.1] writes the event and keeps its store when the record holds the other phone's store with an earlier stamp", async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a, b } = setup;
    await editExpense(b, 'Dinner', { store: STALL });
    await sync(b);
    await sync(a);
    const kept = await stampOf(a, NOW + 30_000, 0);
    await heldOnlyHere(a, 'Dinner', STARBUCKS, kept);
    everyClockAt(setup, LATER);

    await sync(a);

    expect((await storeEvents(setup)).at(-1)).toEqual(
      await storeAlone(a, 'Dinner', STARBUCKS, kept),
    );
    expect(await storeOn(a, 'Dinner')).toEqual(STARBUCKS);
    await sync(b);
    expect(await storeOn(b, 'Dinner')).toEqual(STARBUCKS);
  });

  test('[SYNC-411.1] [SYNC-390.2] writes no event and has no store when the record holds a later No Store of another phone', async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a, b } = setup;
    await editExpense(b, 'Dinner', { store: STALL });
    await editExpense(b, 'Dinner', { store: null });
    await sync(b);
    await sync(a);
    await heldOnlyHere(a, 'Dinner', STARBUCKS, await stampOf(a, T + 30_000, 1));
    const from = mark();

    await sync(a);

    expect(await uploads(a, from)).toEqual([]);
    expect(await storeOn(a, 'Dinner')).toBeNull();
    expect(await storeEvents(setup)).toHaveLength(2);
  });

  test('[SYNC-411.1] [SYNC-390.2] gives an expense that has no store the store its record holds, with no event', async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a, b } = setup;
    await editExpense(b, 'Dinner', { store: STARBUCKS });
    await sync(b);
    await sync(a);
    // As the app that did not sync stores left a received store: in the record only.
    await heldOnlyHere(a, 'Dinner', null);
    const from = mark();

    await sync(a);

    expect(await storeOn(a, 'Dinner')).toEqual(STARBUCKS);
    expect(await uploads(a, from)).toEqual([]);
  });

  test('[SYNC-411.1] sends no removal for an expense whose store was taken off with only a kept stamp left: it takes the store its record holds, or stays without one', async () => {
    const setup = await twoPhones({ expenses: ['Dinner', 'Lunch'] });
    const { a, b } = setup;
    await editExpense(b, 'Dinner', { store: STARBUCKS });
    await sync(b);
    await sync(a);
    // Both removals are later than the store Casey's phone chose.
    await heldOnlyHere(a, 'Dinner', null, await stampOf(a, NOW + 30_000, 0));
    await heldOnlyHere(a, 'Lunch', null, await stampOf(a, NOW + 30_000, 1));
    everyClockAt(setup, LATER);
    const from = mark();

    await sync(a);

    expect(await uploads(a, from)).toEqual([]);
    expect(await storeOn(a, 'Dinner')).toEqual(STARBUCKS);
    expect(await storeOn(a, 'Lunch')).toBeNull();
    await syncBoth(b, a);
    expect(await storeOn(b, 'Dinner')).toEqual(STARBUCKS);
    expect(await storeOn(b, 'Lunch')).toBeNull();
    expect(await storeEvents(setup)).toHaveLength(1);
  });

  test('[SYNC-411.1] [SYNC-27.1] leaves a store whose event would be too large on this phone, sync after sync, and still writes the others', async () => {
    const setup = await twoPhones({ expenses: ['Dinner', 'Lunch'] });
    const { a, b } = setup;
    const huge: Store = { ...STALL, name: 'a'.repeat(70_000) };
    await heldOnlyHere(a, 'Dinner', huge, await stampOf(a, T + 20_000, 1));
    const kept = await stampOf(a, T + 40_000, 1);
    await heldOnlyHere(a, 'Lunch', STARBUCKS, kept);

    await sync(a);
    await sync(a);

    expect(await storeEvents(setup)).toEqual([
      await storeAlone(a, 'Lunch', STARBUCKS, kept),
    ]);
    expect(await unsent(a)).toEqual([]);
    expect(await refusals(a)).toEqual([]);
    expect(await storeOn(a, 'Dinner')).toEqual(huge);
    await sync(b);
    expect(await storeOn(b, 'Dinner')).toBeNull();
    expect(await storeOn(b, 'Lunch')).toEqual(STARBUCKS);
  });

  test('[SYNC-411.1] writes a store once: not at the next sync, nor after the app starts again', async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const kept = await stampOf(setup.a, T + MINUTE / 2, 3);
    await heldOnlyHere(setup.a, 'Dinner', STARBUCKS, kept);
    await sync(setup.a);
    expect(await storeEvents(setup)).toHaveLength(1);

    await sync(setup.a);
    const a = await restart(setup.a);
    await sync(a);

    expect(await storeEvents(setup)).toHaveLength(1);
    expect(await unsent(a)).toEqual([]);
    expect(await storeOn(a, 'Dinner')).toEqual(STARBUCKS);
  });

  test('[SYNC-411.1] [SYNC-22.2] writes nothing more for a store that a save put into an event', async () => {
    const setup = await twoPhones();
    const { a, b } = setup;
    await addExpense(a, { title: 'Dinner', store: STARBUCKS });

    await sync(a);
    await sync(a);
    await syncBoth(b, a);

    // The expense's first event, which carries the store, is the only event there is.
    expect(await storedContents(setup.brisbane, setup.key)).toHaveLength(1);
    expect(await storeEvents(setup)).toHaveLength(1);
    expect(await storeOn(b, 'Dinner')).toEqual(STARBUCKS);
  });

  test('[SYNC-411.1] writes the store of an expense in the trash too', async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a, b } = setup;
    await moveToTrash(a, 'Dinner');
    const kept = await stampOf(a, T + MINUTE / 2, 3);
    await heldOnlyHere(a, 'Dinner', STARBUCKS, kept);

    await sync(a);

    expect(await storeEvents(setup)).toEqual([
      await storeAlone(a, 'Dinner', STARBUCKS, kept),
    ]);
    await sync(b);
    expect((await ledgerOf(b)).expenses.map((each) => each.trashed)).toEqual([
      true,
    ]);
    expect(await storeOn(b, 'Dinner')).toEqual(STARBUCKS);
  });

  test('[SYNC-411.1] [SYNC-302.1] a read-only copy keeps such a store and its kept stamp, and writes no event', async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a } = setup;
    const kept = await stampOf(a, T + MINUTE / 2, 3);
    await heldOnlyHere(a, 'Dinner', STARBUCKS, kept);
    setClock(a, NOW);
    await a.sync.makeReadOnlyCopy(a.database, setup.brisbane, 'not-a-member');
    const row = () =>
      a.database.all(
        'SELECT storeName, storeAddress, storeLatitude, storeLongitude, storeStamp FROM expenses',
      );
    const before = await row();

    await trySync(a);

    expect(await row()).toEqual(before);
    expect(await unsent(a)).toEqual([]);
    expect(await storeEvents(setup)).toEqual([]);
  });

  test('[SYNC-411.1] writes the events of all such stores or of none when the phone cannot write, and writes them at a later sync', async () => {
    const setup = await twoPhones({ expenses: ['Dinner', 'Lunch'] });
    const { a, b } = setup;
    const dinner = await stampOf(a, T + 20_000, 1);
    const lunch = await stampOf(a, T + 40_000, 1);
    await heldOnlyHere(a, 'Dinner', STARBUCKS, dinner);
    await heldOnlyHere(a, 'Lunch', STALL, lunch);
    const written = async () =>
      (await unsent(a)).length + (await storeEvents(setup)).length;

    // The phone's 1st, 2nd, 3rd or 4th write of a sync fails, and every one after it.
    for (const nth of [1, 2, 3, 4]) {
      if ((await written()) !== 0) break;
      await trySync(a, failingAtWrite(a.database, nth).database);
      // Never the event of one store without the other's.
      expect([0, 2]).toContain(await written());
      expect(await storeOn(a, 'Dinner')).toEqual(STARBUCKS);
      expect(await storeOn(a, 'Lunch')).toEqual(STALL);
    }
    await sync(a);

    expect(await unsent(a)).toEqual([]);
    const events = await storeEvents(setup);
    expect(events).toHaveLength(2);
    expect(events).toEqual(
      expect.arrayContaining([
        await storeAlone(a, 'Dinner', STARBUCKS, dinner),
        await storeAlone(a, 'Lunch', STALL, lunch),
      ]),
    );
    await sync(b);
    expect(await storeOn(b, 'Dinner')).toEqual(STARBUCKS);
    expect(await storeOn(b, 'Lunch')).toEqual(STALL);
  });
});
