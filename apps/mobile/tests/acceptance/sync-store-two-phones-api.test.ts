import type { SyncStamp } from '@shared-expense/domain';
import type { Store } from '../../src/ledger/expenses';
import {
  HOUR,
  MINUTE,
  NOW,
  T,
  addExpense,
  apiDatabaseHolds,
  copyOfData,
  countedSize,
  editExpense,
  endWorld,
  failingAtWrite,
  goOffline,
  goOnline,
  ledgerOf,
  mark,
  moveToTrash,
  plaintextOf,
  randomId,
  randomKey,
  refusals,
  requestHolds,
  restart,
  restoreData,
  saveKey,
  sent,
  setApiTime,
  setClock,
  setEpoch,
  stampOf,
  startWorld,
  storedContents,
  sync,
  trySync,
  twoPhones,
  unsent,
  uploadAs,
  uploads,
  whenAnswered,
  withAfterTransaction,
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
/** "Starbucks with its short address" of the sync spec (SYNC-540.1). */
const STARBUCKS_SHORT: Store = {
  ...STARBUCKS,
  shortAddress: 'No. 7 Xinyi Rd Sec 5, Xinyi District',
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
 * Text for `kept` is stored as it is, as an edited export file brings it.
 */
async function heldOnlyHere(
  phone: Phone,
  title: string,
  store: Store | null,
  kept?: SyncStamp | string,
) {
  await phone.database.run(
    'UPDATE expenses SET storeName = ?, storeAddress = ?, storeLatitude = ?, storeLongitude = ?, storeStamp = ? WHERE id = ?',
    [
      store?.name ?? null,
      store?.address ?? null,
      store?.latitude ?? null,
      store?.longitude ?? null,
      typeof kept === 'object' ? JSON.stringify(kept) : (kept ?? null),
      (await expenseOf(phone, title)).id,
    ],
  );
}

/** As heldOnlyHere, for a store with this short address, or with none. */
async function heldWithShortAddress(
  phone: Phone,
  title: string,
  store: Store,
  kept?: SyncStamp,
) {
  await heldOnlyHere(phone, title, store, kept);
  const columns = await phone.database.all<{ name: string }>(
    "SELECT name FROM pragma_table_info('expenses')",
  );
  expect(columns.map(({ name }) => name)).toContain('storeShortAddress');
  await phone.database.run(
    'UPDATE expenses SET storeShortAddress = ? WHERE id = ?',
    [store.shortAddress ?? null, (await expenseOf(phone, title)).id],
  );
}

/** The stamp the expense keeps for its store, as its row holds it, or null when it keeps none. */
async function keptStampOf(phone: Phone, title: string) {
  const [row] = await phone.database.all<{ storeStamp: string | null }>(
    'SELECT storeStamp FROM expenses WHERE id = ?',
    [(await expenseOf(phone, title)).id],
  );
  return row.storeStamp;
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

/** The time the phone holds as when the expense was last edited (LEDGER-120.1). */
const lastEdited = async (phone: Phone, title: string) => {
  const { id } = await expenseOf(phone, title);
  const cards = await phone.expenses.listExpensesForCards(phone.database);
  return cards.find((card) => card.id === id)?.changedAt ?? null;
};

/**
 * The time the expense was last edited is `ms` again: the app that did not sync stores
 * did not count a received store as an edit.
 */
async function editedBack(phone: Phone, title: string, ms: number | null) {
  const { id } = await expenseOf(phone, title);
  await phone.database.run('DELETE FROM expense_changes WHERE expenseId = ?', [
    id,
  ]);
  if (ms !== null) {
    await phone.database.run(
      'INSERT INTO expense_changes (expenseId, changedAt) VALUES (?, ?)',
      [id, ms],
    );
  }
}

/** The event that only gives the expense this store, or none, at this stamp, with no base. */
const storeAlone = async (
  phone: Phone,
  title: string,
  store: Store | null,
  stamp: SyncStamp,
): Promise<Written> => ({
  version: 1,
  stamp,
  type: 'expense',
  id: (await expenseOf(phone, title)).id,
  units: { store: { value: store } },
});

describe('LEDGER-265.2', () => {
  test('[LEDGER-265.2] [SYNC-22.4] [SYNC-390.4] the store one phone chooses for a new expense reaches the other phone whole, and so do another store and its removal', async () => {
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
      // Every request there was, whichever device it names.
      for (const request of sent()) {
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

describe('SYNC-411.4', () => {
  test('[SYNC-411.4] [LEDGER-265.2] a sync writes a store only this phone holds as one event at its kept stamp, uploads it, and the other phone shows the store', async () => {
    const setup = await twoPhones({ expenses: ['Dinner', 'Lunch'] });
    const { a, b } = setup;
    const kept = await stampOf(a, T + MINUTE / 2, 3);
    await heldOnlyHere(a, 'Dinner', STARBUCKS, kept);
    const before = await expenseOf(a, 'Dinner');
    const edited = await lastEdited(a, 'Dinner');
    everyClockAt(setup, T + 10 * MINUTE);

    await sync(a);

    expect(await storeEvents(setup)).toEqual([
      await storeAlone(a, 'Dinner', STARBUCKS, kept),
    ]);
    expect(await unsent(a)).toEqual([]);
    // The stored expense is as it was, its store and the time it was last edited too.
    expect(await expenseOf(a, 'Dinner')).toEqual(before);
    expect(await lastEdited(a, 'Dinner')).toBe(edited);
    await sync(b);
    expect(await storeOn(b, 'Dinner')).toEqual(STARBUCKS);
    expect(await storeOn(b, 'Lunch')).toBeNull();
    expect(await refusals(b)).toEqual([]);
  });

  test('[SYNC-411.4] takes a new stamp for a store that has no kept stamp and no store in its record', async () => {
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

  test.each([
    ['its record already holds', true],
    ['this sync downloads', false],
  ])(
    "[SYNC-411.4] [SYNC-390.4] a store with no kept stamp gives way to the other phone's store that %s, with no event",
    async (_, alreadyHeld) => {
      const setup = await twoPhones({ expenses: ['Dinner'] });
      const { a, b } = setup;
      const edited = await lastEdited(a, 'Dinner');
      if (!alreadyHeld) await heldOnlyHere(a, 'Dinner', STARBUCKS);
      everyClockAt(setup, LATER);
      await editExpense(b, 'Dinner', { store: STALL });
      await sync(b);
      if (alreadyHeld) {
        // As the app that did not sync stores left it: the received store in the record
        // only, and the stored expense as it was.
        await sync(a);
        await heldOnlyHere(a, 'Dinner', STARBUCKS);
        await editedBack(a, 'Dinner', edited);
      }
      const from = mark();

      await sync(a);

      expect(await uploads(a, from)).toEqual([]);
      expect(await storeOn(a, 'Dinner')).toEqual(STALL);
      expect(await lastEdited(a, 'Dinner')).toBe(LATER);
      expect(await storeEvents(setup)).toHaveLength(1);
    },
  );

  test.each([
    ['text that is no stamp', 'not a stamp'],
    [
      'a stamp with a negative time',
      JSON.stringify({ ms: -1, counter: 0, device: 'phone-a' }),
    ],
    ['a stamp without a device', JSON.stringify({ ms: T, counter: 0 })],
  ])(
    '[SYNC-411.4] takes %s for no kept stamp: the sync ends well and writes the store at a new stamp, once',
    async (_, kept) => {
      const setup = await twoPhones({ expenses: ['Dinner'] });
      const { a, b } = setup;
      await heldOnlyHere(a, 'Dinner', STARBUCKS, kept);
      everyClockAt(setup, T + 10 * MINUTE);

      await sync(a);
      await sync(a);

      expect(await storeEvents(setup)).toEqual([
        await storeAlone(
          a,
          'Dinner',
          STARBUCKS,
          await stampOf(a, T + 10 * MINUTE, 0),
        ),
      ]);
      expect(await unsent(a)).toEqual([]);
      await sync(b);
      expect(await storeOn(b, 'Dinner')).toEqual(STARBUCKS);
      expect(await refusals(b)).toEqual([]);
    },
  );

  test('[SYNC-411.4] writes the event as its own device when the kept stamp names another, with the kept time and counter', async () => {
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

  test('[SYNC-411.4] [SYNC-386.1] two phones that each hold a store of their own for one expense both end with the one whose kept stamp is later', async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a, b } = setup;
    await heldOnlyHere(a, 'Dinner', STARBUCKS, await stampOf(a, T + 20_000, 1));
    await heldOnlyHere(b, 'Dinner', STALL, await stampOf(b, T + 40_000, 1));

    await syncBoth(a, b);

    expect(await storeOn(a, 'Dinner')).toEqual(STALL);
    expect(await storeOn(b, 'Dinner')).toEqual(STALL);
    expect(await storeEvents(setup)).toHaveLength(2);
  });

  test("[SYNC-411.4] [SYNC-390.4] writes no event and takes the other phone's store when the record holds that one with a later stamp", async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a, b } = setup;
    const edited = await lastEdited(a, 'Dinner');
    everyClockAt(setup, LATER);
    await editExpense(b, 'Dinner', { store: STALL });
    await sync(b);
    await sync(a);
    // The store this phone chose before that, which no event carried; the app that kept
    // it left the stored expense as it was when the other phone's store arrived.
    await heldOnlyHere(a, 'Dinner', STARBUCKS, await stampOf(a, T + 30_000, 1));
    await editedBack(a, 'Dinner', edited);
    const from = mark();

    await sync(a);

    expect(await uploads(a, from)).toEqual([]);
    expect(await storeOn(a, 'Dinner')).toEqual(STALL);
    expect(await lastEdited(a, 'Dinner')).toBe(LATER);
    expect(await storeEvents(setup)).toHaveLength(1);
    // Nothing is left to write: the next sync uploads nothing either.
    await sync(a);
    expect(await uploads(a, from)).toEqual([]);
    expect(await storeOn(a, 'Dinner')).toEqual(STALL);
  });

  test('[SYNC-411.4] writes no event and leaves the time the expense was last edited when the record holds the same store as the expense, with a later stamp', async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a, b } = setup;
    const edited = await lastEdited(a, 'Dinner');
    everyClockAt(setup, LATER);
    await editExpense(b, 'Dinner', { store: STARBUCKS });
    await sync(b);
    await sync(a);
    // This phone chose the same store before that, on the app that did not sync stores,
    // which left the stored expense as it was when the other phone's store arrived.
    await heldOnlyHere(a, 'Dinner', STARBUCKS, await stampOf(a, T + 30_000, 1));
    await editedBack(a, 'Dinner', edited);
    const from = mark();

    await sync(a);

    expect(await uploads(a, from)).toEqual([]);
    expect(await storeOn(a, 'Dinner')).toEqual(STARBUCKS);
    // The stored store did not change, so neither did the time it was last edited.
    expect(edited).toBeLessThan(LATER);
    expect(await lastEdited(a, 'Dinner')).toBe(edited);
    expect(await keptStampOf(a, 'Dinner')).toBeNull();
    expect(await storeEvents(setup)).toHaveLength(1);
  });

  test("[SYNC-411.4] writes the event and keeps its store when the record holds the other phone's store with an earlier stamp", async () => {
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

  test.each([
    ['earlier: its own store is written and both phones hold it', true],
    ["later: it takes the other phone's store and writes nothing", false],
  ])(
    "[SYNC-411.4] [SYNC-390.4] a store this sync downloads does not replace a store with a kept stamp before the two are compared, when the other phone's is %s",
    async (_, otherIsEarlier) => {
      const setup = await twoPhones({ expenses: ['Dinner'] });
      const { a, b } = setup;
      const kept = await stampOf(a, NOW + 30_000, 1);
      await heldOnlyHere(a, 'Dinner', STARBUCKS, kept);
      const edited = await lastEdited(a, 'Dinner');
      if (!otherIsEarlier) everyClockAt(setup, LATER);
      await editExpense(b, 'Dinner', { store: STALL });
      await sync(b);
      everyClockAt(setup, LATER);
      const from = mark();

      await syncBoth(a, b);

      const events = await storeEvents(setup);
      if (otherIsEarlier) {
        expect(events).toHaveLength(2);
        expect(events[1]).toEqual(
          await storeAlone(a, 'Dinner', STARBUCKS, kept),
        );
        expect(await storeOn(a, 'Dinner')).toEqual(STARBUCKS);
        expect(await storeOn(b, 'Dinner')).toEqual(STARBUCKS);
        expect(await lastEdited(a, 'Dinner')).toBe(edited);
      } else {
        expect(events).toHaveLength(1);
        expect(await uploads(a, from)).toEqual([]);
        expect(await storeOn(a, 'Dinner')).toEqual(STALL);
        expect(await storeOn(b, 'Dinner')).toEqual(STALL);
        expect(await lastEdited(a, 'Dinner')).toBe(LATER);
      }
    },
  );

  test.each([
    ['the phone that kept the later stamp syncs first', true],
    ['the phone that changed the store in between syncs first', false],
  ])(
    '[SYNC-411.4] [SYNC-386.1] a store saved again later, the same as the one its record holds, is written at its kept stamp and wins over a change made in between, when %s',
    async (_, keeperFirst) => {
      const setup = await twoPhones({ expenses: ['Dinner'] });
      const { a, b } = setup;
      await editExpense(b, 'Dinner', { store: STARBUCKS });
      await sync(b);
      await sync(a);
      // Taylor's phone, on the app that did not sync stores, chose the same store later.
      const kept = await stampOf(a, NOW + 30_000, 1);
      await heldOnlyHere(a, 'Dinner', STARBUCKS, kept);
      // Casey's phone changed the store between the two, offline.
      goOffline();
      setClock(b, NOW + 20_000);
      await editExpense(b, 'Dinner', { store: STALL });
      goOnline();
      everyClockAt(setup, LATER);

      await (keeperFirst ? syncBoth(a, b) : syncBoth(b, a));

      expect(await storeEvents(setup)).toContainEqual(
        await storeAlone(a, 'Dinner', STARBUCKS, kept),
      );
      expect(await storeOn(a, 'Dinner')).toEqual(STARBUCKS);
      expect(await storeOn(b, 'Dinner')).toEqual(STARBUCKS);
      expect(await refusals(a)).toEqual([]);
      expect(await refusals(b)).toEqual([]);
    },
  );

  test('[SYNC-411.4] [SYNC-390.4] writes no event and has no store when the record holds a later No Store of another phone', async () => {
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

  test('[SYNC-411.4] [SYNC-390.4] gives an expense that has no store and no kept stamp the store its record holds, with no event', async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a, b } = setup;
    const edited = await lastEdited(a, 'Dinner');
    everyClockAt(setup, LATER);
    await editExpense(b, 'Dinner', { store: STARBUCKS });
    await sync(b);
    await sync(a);
    // As the app that did not sync stores left a received store: in the record only.
    await heldOnlyHere(a, 'Dinner', null);
    await editedBack(a, 'Dinner', edited);
    const from = mark();

    await sync(a);

    expect(await storeOn(a, 'Dinner')).toEqual(STARBUCKS);
    expect(await lastEdited(a, 'Dinner')).toBe(LATER);
    expect(await uploads(a, from)).toEqual([]);
  });

  test("[SYNC-411.4] [SYNC-386.1] sends a store's removal at its kept stamp: a removal later than the other phone's store takes that store off both phones, and one for an expense no phone gave a store is sent too", async () => {
    const setup = await twoPhones({ expenses: ['Dinner', 'Lunch'] });
    const { a, b } = setup;
    await editExpense(b, 'Dinner', { store: STARBUCKS });
    await sync(b);
    await sync(a);
    // Both removals are later than the store Casey's phone chose.
    const dinner = await stampOf(a, NOW + 30_000, 0);
    const lunch = await stampOf(a, NOW + 30_000, 1);
    await heldOnlyHere(a, 'Dinner', null, dinner);
    await heldOnlyHere(a, 'Lunch', null, lunch);
    everyClockAt(setup, LATER);

    await sync(a);

    const events = await storeEvents(setup);
    expect(events).toHaveLength(3);
    expect(events.slice(1)).toEqual(
      expect.arrayContaining([
        await storeAlone(a, 'Dinner', null, dinner),
        await storeAlone(a, 'Lunch', null, lunch),
      ]),
    );
    expect(await unsent(a)).toEqual([]);
    expect(await storeOn(a, 'Dinner')).toBeNull();
    expect(await storeOn(a, 'Lunch')).toBeNull();
    await syncBoth(b, a);
    expect(await storeOn(b, 'Dinner')).toBeNull();
    expect(await storeOn(b, 'Lunch')).toBeNull();
    expect(await refusals(b)).toEqual([]);
    expect(await storeEvents(setup)).toHaveLength(3);
  });

  test("[SYNC-411.4] [SYNC-390.4] a store's removal with a kept stamp earlier than the other phone's store loses: no event, and the expense takes that store", async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a, b } = setup;
    const edited = await lastEdited(a, 'Dinner');
    everyClockAt(setup, LATER);
    await editExpense(b, 'Dinner', { store: STARBUCKS });
    await sync(b);
    await sync(a);
    await heldOnlyHere(a, 'Dinner', null, await stampOf(a, T + 30_000, 1));
    await editedBack(a, 'Dinner', edited);
    const from = mark();

    await sync(a);

    expect(await uploads(a, from)).toEqual([]);
    expect(await storeOn(a, 'Dinner')).toEqual(STARBUCKS);
    expect(await lastEdited(a, 'Dinner')).toBe(LATER);
    await syncBoth(b, a);
    expect(await storeOn(b, 'Dinner')).toEqual(STARBUCKS);
    expect(await storeEvents(setup)).toHaveLength(1);
  });

  // The expenses' IDs are random: each case picks the expense by where its ID sorts, so
  // one case meets the too-large store first and the other meets it last.
  test.each([['first'], ['last']])(
    "[SYNC-411.4] [SYNC-488.1] [SYNC-27.3] leaves a store whose event would be too large on this phone, sync after sync, and still writes the other's, when the expense with the too-large store sorts %s by ID",
    async (where) => {
      const setup = await twoPhones({ expenses: ['Dinner', 'Lunch'] });
      const { a, b } = setup;
      // By ID, as SYNC-1.1 compares device IDs: the IDs are ASCII, so code units are bytes.
      const [first, last] = await Promise.all(
        ['Dinner', 'Lunch'].map(async (title) => ({
          title,
          id: (await expenseOf(a, title)).id,
        })),
      ).then((both) => both.sort((x, y) => (x.id < y.id ? -1 : 1)));
      const [large, other] =
        where === 'first'
          ? [first.title, last.title]
          : [last.title, first.title];
      const huge: Store = { ...STALL, name: 'a'.repeat(70_000) };
      await heldOnlyHere(a, large, huge, await stampOf(a, T + 20_000, 1));
      const kept = await stampOf(a, T + 40_000, 1);
      await heldOnlyHere(a, other, STARBUCKS, kept);

      await sync(a);
      await sync(a);

      expect(await storeEvents(setup)).toEqual([
        await storeAlone(a, other, STARBUCKS, kept),
      ]);
      expect(await unsent(a)).toEqual([]);
      expect(await refusals(a)).toEqual([]);
      expect(await storeOn(a, large)).toEqual(huge);
      await sync(b);
      expect(await storeOn(b, large)).toBeNull();
      expect(await storeOn(b, other)).toEqual(STARBUCKS);
    },
  );

  test('[SYNC-411.4] [SYNC-488.1] [SYNC-27.3] counts room for the stamp of a store’s event: writes the store whose event is 65,536 bytes so counted, and leaves a store one letter longer on this phone', async () => {
    const setup = await twoPhones({ expenses: ['Dinner', 'Lunch', 'Brunch'] });
    const { a } = setup;
    const named = (length: number): Store => ({
      ...STALL,
      name: 'a'.repeat(length),
    });
    // A store with a name of one letter first, to measure its event.
    await heldOnlyHere(a, 'Dinner', named(1), await stampOf(a, T + 20_000, 1));
    await sync(a);
    const [measured] = await storeEvents(setup);
    const fits = 1 + 65_536 - countedSize(measured);
    const kept = await stampOf(a, T + 30_000, 1);
    await heldOnlyHere(a, 'Lunch', named(fits), kept);
    await heldOnlyHere(
      a,
      'Brunch',
      named(fits + 1),
      await stampOf(a, T + 40_000, 1),
    );

    await sync(a);
    await sync(a);

    const written = await storeEvents(setup);
    expect(written).toEqual([
      measured,
      await storeAlone(a, 'Lunch', named(fits), kept),
    ]);
    // 18 bytes fewer as it is written: its stamp's two numbers have 13 digits and 1.
    expect(plaintextOf(written[1]).length + 41).toBe(65_518);
    expect(await unsent(a)).toEqual([]);
    expect(await storeOn(a, 'Brunch')).toEqual(named(fits + 1));
  });

  test("[SYNC-411.4] [SYNC-488.1] [SYNC-27.3] a too-large store with a kept stamp stays through another phone's earlier store, and gives way to a later one", async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a, b } = setup;
    const huge: Store = { ...STALL, name: 'a'.repeat(70_000) };
    await heldOnlyHere(a, 'Dinner', huge, await stampOf(a, NOW + 30_000, 1));
    await editExpense(b, 'Dinner', { store: STALL });
    await sync(b);
    everyClockAt(setup, LATER);

    await sync(a);
    await sync(a);

    expect(await storeOn(a, 'Dinner')).toEqual(huge);
    expect(await unsent(a)).toEqual([]);

    await editExpense(b, 'Dinner', { store: STARBUCKS });
    await sync(b);
    await sync(a);
    await sync(a);

    expect(await storeOn(a, 'Dinner')).toEqual(STARBUCKS);
    expect(await lastEdited(a, 'Dinner')).toBe(LATER);
    expect(await unsent(a)).toEqual([]);
    // Only Casey's phone ever wrote a store.
    expect(await storeEvents(setup)).toHaveLength(2);
    await sync(b);
    expect(await storeOn(b, 'Dinner')).toEqual(STARBUCKS);
  });

  test('[SYNC-411.4] [SYNC-85.3] a store kept at the stamp of an unsent event of that save gets a new stamp of its own when both are too far ahead, and both phones record the same stamps', async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a, b } = setup;
    // The app that did not sync stores, its clock an hour ahead, saved a new title and a
    // store at once: it wrote the title's event and kept that event's stamp for the store.
    setClock(a, NOW + HOUR);
    await editExpense(a, 'Dinner', { title: 'Supper' });
    const [save] = await unsent(a);
    await heldOnlyHere(a, 'Supper', STARBUCKS, save.content.stamp);

    await sync(a);
    await sync(b);

    expect(await unsent(a)).toEqual([]);
    const stored = (await storedContents(
      setup.brisbane,
      setup.key,
    )) as unknown as Written[];
    const title = stored.find((event) => event.units?.title)!;
    expect(await storeEvents(setup)).toHaveLength(1);
    const [store] = await storeEvents(setup);
    expect(store).toEqual(
      await storeAlone(a, 'Supper', STARBUCKS, store.stamp),
    );
    // Each has a stamp of its own from the corrected time on, the title's first.
    expect(title.stamp.ms).toBeLessThan(NOW + 5 * MINUTE);
    expect(store.stamp.ms).toBeLessThan(NOW + 5 * MINUTE);
    expect(store.stamp.ms).toBeGreaterThan(title.stamp.ms);
    expect(await storeOn(b, 'Supper')).toEqual(STARBUCKS);
    expect(await refusals(b)).toEqual([]);
    // Each phone's next save of the title and the store names, for each unit, the stamp
    // its record holds: the stamp of the event that changed that unit, on both phones.
    for (const phone of [b, a]) {
      const before = (await unsent(phone)).length;
      await editExpense(phone, 'Supper', {
        title: 'Late supper',
        store: STALL,
      });
      const next = (await unsent(phone))[before].content as unknown as Written;
      expect(next.units.title.base).toEqual(title.stamp);
      expect(next.units.store.base).toEqual(store.stamp);
    }
  });

  test("[SYNC-411.4] [SYNC-85.3] when only the store event's stamp is replaced, the stamp the save's event keeps still counts: the new stamp and the phone's latest stamp come after it, and a title edit made afterwards reaches the other phone", async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a, b } = setup;
    const saved = T + 10 * MINUTE;
    // The app that did not sync stores saved a new title and a store at once while Taylor's
    // clock was 4.5 minutes ahead of the API, which it accepts: the title's event was
    // checked and uploaded at its stamp, and the store kept that stamp.
    setApiTime(T + 330_000);
    setClock(b, T + 330_000);
    setClock(a, saved);
    await editExpense(a, 'Dinner', { title: 'Supper' });
    const [save] = await unsent(a);
    expect(save.content.stamp).toEqual(await stampOf(a, saved));
    await sync(a);
    expect(await unsent(a)).toEqual([]);
    await heldOnlyHere(a, 'Supper', STARBUCKS, save.content.stamp);
    // Taylor's clock is now 7 minutes behind the stamp, and 2.5 behind the API.
    setClock(a, T + 3 * MINUTE);

    await sync(a);

    // Only the store's event was replaced, and the title's stamp, which stays, is left.
    expect(await storeEvents(setup)).toEqual([
      await storeAlone(a, 'Supper', STARBUCKS, await stampOf(a, saved + 1)),
    ]);
    await editExpense(a, 'Supper', { title: 'Late supper' });
    const [late] = await unsent(a);
    expect(late.content.stamp).toEqual(await stampOf(a, saved + 1, 1));
    await sync(a);
    await sync(b);
    expect(await storeOn(b, 'Late supper')).toEqual(STARBUCKS);
    expect(await refusals(b)).toEqual([]);
    expect(await ledgerOf(b)).toEqual(await ledgerOf(a));
  });

  test("[SYNC-411.4] [SYNC-15.1] an event written at a kept stamp earlier than the latest stamp the phone has seen leaves that latest stamp: the phone's next change comes after it", async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a } = setup;
    const saved = T + 10 * MINUTE;
    // Taylor's clock is 4.5 minutes ahead of the API, which it accepts: the title's event is
    // uploaded at its stamp, which is the latest stamp the phone has seen.
    setApiTime(T + 330_000);
    setClock(setup.b, T + 330_000);
    setClock(a, saved);
    await editExpense(a, 'Dinner', { title: 'Supper' });
    const [save] = await unsent(a);
    expect(save.content.stamp).toEqual(await stampOf(a, saved));
    await sync(a);
    expect(await unsent(a)).toEqual([]);
    // A store the app that did not sync stores chose long before.
    const kept = await stampOf(a, NOW, 3);
    await heldOnlyHere(a, 'Supper', STARBUCKS, kept);
    // Taylor's clock is now 7 minutes behind the title's stamp.
    setClock(a, T + 3 * MINUTE);

    await sync(a);

    expect(await storeEvents(setup)).toEqual([
      await storeAlone(a, 'Supper', STARBUCKS, kept),
    ]);
    await editExpense(a, 'Supper', { title: 'Late supper' });
    const [late] = await unsent(a);
    expect(late.content.stamp).toEqual(await stampOf(a, saved, 1));
  });

  test.each([
    ['an event in a format version it does not know', 'version'],
    ['an event of a key epoch it has no key for', 'epoch'],
  ] as const)(
    '[SYNC-411.4] a sync whose download stops at %s writes no store event: a store from before sharing is sent only after a download that reads to the end, and gives way to the later store of the other phone',
    async (_, stop) => {
      const setup = await twoPhones({ expenses: ['Dinner'] });
      const { a, b, brisbane, key } = setup;
      // A store recorded before sharing: no kept stamp, and no store unit in the record.
      await heldOnlyHere(a, 'Dinner', STARBUCKS);
      const second = randomKey();
      // Casey's phone first uploads an event Taylor's phone cannot download.
      const newer = {
        version: 1,
        stamp: await stampOf(b, NOW),
        type: 'expense',
        id: randomId(),
        units: { title: { value: 'Newer' } },
      };
      if (stop === 'version') {
        await uploadAs(b, key, [{ ...newer, version: 2, extra: true }]);
      } else {
        // The key was rotated, and Casey's phone uploads under the new key epoch, which
        // Taylor's phone has no key for.
        await setEpoch(brisbane, 2);
        await saveKey(b, brisbane, 2, second);
        await uploadAs(b, second, [newer], { epoch: 2 });
      }
      everyClockAt(setup, LATER);
      await editExpense(b, 'Dinner', { store: STALL });
      await sync(b);
      everyClockAt(setup, LATER + MINUTE);
      const read = { ...setup, key: stop === 'version' ? key : second };
      const from = mark();

      await sync(a);
      await sync(a);

      expect(await unsent(a)).toEqual([]);
      expect(await uploads(a, from)).toEqual([]);
      expect(await storeOn(a, 'Dinner')).toEqual(STARBUCKS);
      expect(
        (await storeEvents(read)).map((event) => event.units.store.value),
      ).toEqual([STALL]);
      if (stop === 'epoch') {
        await saveKey(a, brisbane, 2, second);
        await sync(a);
        await sync(b);
        expect(await unsent(a)).toEqual([]);
        expect(await storeOn(a, 'Dinner')).toEqual(STALL);
        expect(
          (await storeEvents(read)).map((event) => event.units.store.value),
        ).toEqual([STALL]);
      }
      await sync(b);
      expect(await storeOn(b, 'Dinner')).toEqual(STALL);
    },
  );

  test('[SYNC-411.4] writes a store once: not at the next sync, nor after the app starts again', async () => {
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

  test('[SYNC-411.4] writes no second event when the record already holds the same store at the very stamp the expense keeps, as after a backup taken before the first sync is restored, and keeps the stamp no more', async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const kept = await stampOf(setup.a, T + MINUTE / 2, 3);
    await heldOnlyHere(setup.a, 'Dinner', STARBUCKS, kept);
    const backup = await copyOfData(setup.a);
    await sync(setup.a);
    expect(await storeEvents(setup)).toEqual([
      await storeAlone(setup.a, 'Dinner', STARBUCKS, kept),
    ]);

    // The backup still keeps the stamp, and its record has no store: the next download
    // brings the store event this phone wrote, at that very stamp.
    const a = await restoreData(setup.a, backup);
    expect(await keptStampOf(a, 'Dinner')).toBe(JSON.stringify(kept));
    const from = mark();
    await sync(a);

    expect(await uploads(a, from)).toEqual([]);
    expect(await unsent(a)).toEqual([]);
    expect(await storeEvents(setup)).toHaveLength(1);
    expect(await storeOn(a, 'Dinner')).toEqual(STARBUCKS);
    expect(await keptStampOf(a, 'Dinner')).toBeNull();
  });

  test('[SYNC-411.4] [SYNC-22.4] writes nothing more for a store that a save put into an event', async () => {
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

  test('[SYNC-23.5] [SYNC-411.4] a save in Edit Expense that changes the store of an expense that keeps a stamp writes the store into its event and keeps the stamp no more, so the next sync writes no other store event', async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a, b } = setup;
    // Kept on another phone, whose clock was ahead of this one's: later than the save's
    // stamp, so a stamp still kept would win over the save at the next sync.
    await heldOnlyHere(a, 'Dinner', STARBUCKS, {
      ms: T + 10 * MINUTE,
      counter: 0,
      device: randomId(),
    });

    await editExpense(a, 'Dinner', { store: STALL });

    const [save] = await unsent(a);
    expect((save.content as unknown as Written).units.store).toEqual({
      value: STALL,
    });
    expect(await keptStampOf(a, 'Dinner')).toBeNull();
    await sync(a);
    expect(await unsent(a)).toEqual([]);
    expect(await storeEvents(setup)).toEqual([save.content]);
    expect(await storeOn(a, 'Dinner')).toEqual(STALL);
    await sync(b);
    expect(await storeOn(b, 'Dinner')).toEqual(STALL);
  });

  test('[SYNC-411.4] writes the store of an expense in the trash too', async () => {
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

  test('[SYNC-411.4] [SYNC-302.1] a read-only copy keeps such a store and its kept stamp, and writes no event', async () => {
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

  test('[SYNC-411.4] [SYNC-302.1] a ledger that becomes a read-only copy between the download and the writing of such stores keeps the store and its kept stamp, and writes no event', async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a, b } = setup;
    const kept = await stampOf(a, T + MINUTE / 2, 3);
    await heldOnlyHere(a, 'Dinner', STARBUCKS, kept);
    // An event for the download to bring, which shows that its page was stored.
    await editExpense(b, 'Dinner', { title: 'Supper' });
    await sync(b);
    const row = () =>
      a.database.all(
        'SELECT storeName, storeAddress, storeLatitude, storeLongitude, storeStamp FROM expenses',
      );
    const before = await row();
    // Once the download's page is stored, which is the first transaction after its answer,
    // the ledger becomes a read-only copy, as leaving it does.
    let answered = false;
    let copied = false;
    whenAnswered('GET', async () => {
      answered = true;
    });
    const database = withAfterTransaction(a.database, async () => {
      if (!answered || copied) return;
      copied = true;
      await a.sync.makeReadOnlyCopy(a.database, setup.brisbane, 'left');
    });

    await trySync(a, database);

    expect(copied).toBe(true);
    expect(await storeOn(a, 'Supper')).toEqual(STARBUCKS);
    expect(await row()).toEqual(before);
    expect(await unsent(a)).toEqual([]);
    expect(await storeEvents(setup)).toEqual([]);
  });

  test('[SYNC-411.4] writes the events of all such stores or of none when the phone cannot write, sends no upload in a sync that wrote none, and writes them at a later sync', async () => {
    const setup = await twoPhones({ expenses: ['Dinner', 'Lunch'] });
    const { a, b } = setup;
    // An event of its own waits to be uploaded, so every sync that goes on has an upload.
    await editExpense(a, 'Dinner', { title: 'Supper' });
    const dinner = await stampOf(a, T + 20_000, 1);
    const lunch = await stampOf(a, T + 40_000, 1);
    await heldOnlyHere(a, 'Supper', STARBUCKS, dinner);
    await heldOnlyHere(a, 'Lunch', STALL, lunch);
    const written = async () =>
      (await unsent(a)).filter(
        (event) => (event.content as unknown as Written).units?.store,
      ).length + (await storeEvents(setup)).length;

    // The phone's nth write of a sync fails, and every write after it, while reads still
    // work: for each nth until a sync gets past writing the stores' events, or until no
    // write of a sync fails any more.
    for (let nth = 1; ; nth += 1) {
      if ((await written()) !== 0) break;
      const from = mark();
      const failing = failingAtWrite(a.database, nth, { readsWork: true });
      await trySync(a, failing.database);
      if (!failing.failed()) break;
      // Never the event of one store without the other's.
      const now = await written();
      expect([0, 2]).toContain(now);
      // The sync ended where the write failed: Supper's event, which the phone can still
      // read, was not uploaded after it.
      if (now === 0) expect(await uploads(a, from)).toEqual([]);
      expect(await storeOn(a, 'Supper')).toEqual(STARBUCKS);
      expect(await storeOn(a, 'Lunch')).toEqual(STALL);
    }
    expect(await written()).toBe(2);
    await sync(a);

    expect(await unsent(a)).toEqual([]);
    const events = await storeEvents(setup);
    expect(events).toHaveLength(2);
    expect(events).toEqual(
      expect.arrayContaining([
        await storeAlone(a, 'Supper', STARBUCKS, dinner),
        await storeAlone(a, 'Lunch', STALL, lunch),
      ]),
    );
    await sync(b);
    expect(await storeOn(b, 'Supper')).toEqual(STARBUCKS);
    expect(await storeOn(b, 'Lunch')).toEqual(STALL);
  });
});

test('[SYNC-479.1] [SYNC-390.4] moving a later note leaves the store at the recovered version of the save that changed both', async () => {
  const setup = await twoPhones({ expenses: ['Dinner'], tokyoShared: true });
  const { b, A, brisbane, tokyo, key } = setup;
  setClock(setup.a, NOW + 5 * MINUTE);
  await editExpense(setup.a, 'Dinner', {
    note: 'Window seat',
    store: STARBUCKS,
  });
  const [first] = await unsent(setup.a);
  const copy = await copyOfData(setup.a);
  setClock(setup.a, NOW);
  await sync(setup.a);
  const a = await restoreData(setup.a, copy);
  setClock(a, NOW - 1);
  await sync(a, tokyo);
  setClock(a, NOW);
  await editExpense(a, 'Dinner', { note: 'Aisle' });
  const [, edit] = await unsent(a);
  await sync(a);
  await sync(b);
  const moved = { ms: NOW + 5 * MINUTE, counter: 1, device: A };
  const bases = [];
  for (const phone of [a, b]) {
    expect(await storeOn(phone, 'Dinner')).toEqual(STARBUCKS);
    await editExpense(phone, 'Dinner', { note: 'Exit row', store: STALL });
    const [{ content }] = await unsent(phone);
    bases.push((content as Written).units);
  }
  expect(bases).toMatchObject(
    [a, b].map(() => ({
      note: { base: moved },
      store: { base: first.content.stamp },
    })),
  );
  expect(await storedContents(brisbane, key)).toEqual([
    first.content,
    {
      ...edit.content,
      stamp: moved,
      units: { note: { value: 'Aisle', base: first.content.stamp } },
    },
  ]);
});

describe('SYNC-543.1', () => {
  test('[SYNC-543.1] the short address of the store one phone chooses reaches the other phone, and goes there with the store when one with none replaces it', async () => {
    const { a, b } = await twoPhones();
    await addExpense(a, { title: 'Dinner', store: STARBUCKS_SHORT });

    await syncBoth(a, b);
    expect(await storeOn(b, 'Dinner')).toEqual(STARBUCKS_SHORT);
    expect(await storeOn(a, 'Dinner')).toEqual(STARBUCKS_SHORT);

    await editExpense(a, 'Dinner', { store: STALL });
    await syncBoth(a, b);
    expect(await storeOn(b, 'Dinner')).toEqual(STALL);
    expect(await storeOn(a, 'Dinner')).toEqual(STALL);
    expect(await refusals(b)).toEqual([]);
  });

  test('[SYNC-543.1] a sync writes the short address of a store only this phone holds into its event', async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a, b } = setup;
    const kept = await stampOf(a, T + MINUTE / 2, 3);
    await heldWithShortAddress(a, 'Dinner', STARBUCKS_SHORT, kept);
    everyClockAt(setup, T + 10 * MINUTE);

    await sync(a);

    expect(await storeEvents(setup)).toEqual([
      await storeAlone(a, 'Dinner', STARBUCKS_SHORT, kept),
    ]);
    await sync(b);
    expect(await storeOn(b, 'Dinner')).toEqual(STARBUCKS_SHORT);
  });
});

describe('SYNC-544.1', () => {
  test.each([
    ['no short address where its record has one', STARBUCKS, STARBUCKS_SHORT],
    ['a short address where its record has none', STARBUCKS_SHORT, STARBUCKS],
    [
      'another short address than its record',
      { ...STARBUCKS, shortAddress: 'No. 45 Shifu Rd, Xinyi District' },
      STARBUCKS_SHORT,
    ],
  ])(
    '[SYNC-544.1] a sync replaces a stored store that has %s, with no event, and counts it as an edit',
    async (_, held, recorded) => {
      const setup = await twoPhones({ expenses: ['Dinner'] });
      const { a, b } = setup;
      const edited = await lastEdited(a, 'Dinner');
      everyClockAt(setup, LATER);
      await editExpense(b, 'Dinner', { store: recorded });
      await sync(b);
      await sync(a);
      await heldWithShortAddress(a, 'Dinner', held);
      await editedBack(a, 'Dinner', edited);
      expect(await storeOn(a, 'Dinner')).toEqual(held);
      const from = mark();

      await sync(a);

      expect(await uploads(a, from)).toEqual([]);
      expect(await storeOn(a, 'Dinner')).toEqual(recorded);
      expect(await lastEdited(a, 'Dinner')).toBe(LATER);
      expect(await storeEvents(setup)).toHaveLength(1);
    },
  );
});
