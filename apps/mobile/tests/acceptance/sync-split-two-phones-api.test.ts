import type { SyncStamp } from '@shared-expense/domain';
import { toReview } from './sync-catch-up-app';
import {
  MINUTE,
  NOW,
  T,
  addExpense,
  countedSize,
  editExpense,
  failingAtWrite,
  goOffline,
  goOnline,
  ledgerOf,
  mark,
  memberIds,
  moveToTrash,
  refusals,
  restart,
  setApiTime,
  setClock,
  stampOf,
  storedContents,
  sync,
  trySync,
  twoPhones,
  unsent,
  uploadAs,
  uploads,
  type Phone,
  type Setup,
} from './sync-loop-app';
import {
  endSnapshotWorld,
  newcomer,
  sentSnapshot,
  startSnapshotWorld,
  takeSnapshot,
} from './sync-snapshot-app';

// Runs in Node against the real API (sync-loop-app, sync-snapshot-app): two phones of one
// shared ledger, and how an expense is split as each holds it once they have synced
// (issue 326). The way an expense has is read where Edit Expense reads it
// (readExpenseToEdit). A way only one phone holds is the state the app that did not sync
// splits left: the way in the phone's own tables, written into them here, while the
// expense's money in the shared ledger's record carries no split or another one. This app
// writes every way it saves into the money of an event (SYNC-435.2).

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

const LATER = NOW + MINUTE;
const IMPORTED = { outcome: 'imported' };
/** What is left over shared equally by everyone, as a money unit's split writes it. */
const EVERYONE = { kind: 'equally', participants: [] };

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

/** What Edit Expense opens the expense with: its way, and the stamps of its record's units. */
const toEdit = async (phone: Phone, title: string) =>
  (await phone.expenses.readExpenseToEdit(
    phone.database,
    (await expenseOf(phone, title)).id,
  ))!;

/** The way the expense has on the phone (LEDGER-287.5), with what goes with it. */
const wayOf = async (phone: Phone, title: string) =>
  (await toEdit(phone, title)).split;

/** The stamp the expense's money has in the phone's record of it. */
const moneyStamp = async (phone: Phone, title: string) =>
  (await toEdit(phone, title)).units!.money!.stamp;

const sharesOf = async (phone: Phone, title: string) =>
  (await expenseOf(phone, title)).shares.map((share) => share.amountMinor);

/** The time the phone holds as when the expense was last edited (LEDGER-120.1). */
const lastEdited = async (phone: Phone, title: string) => {
  const { id } = await expenseOf(phone, title);
  const cards = await phone.expenses.listExpensesForCards(phone.database);
  return cards.find((card) => card.id === id)?.changedAt ?? null;
};

/** The user chooses Use Mine for the expense (SYNC-132.1). */
async function useMine(phone: Phone, title: string) {
  setClock(phone, phone.state.clockMs);
  const { restoreOwnMoney } = jest.requireActual<
    typeof import('../../src/ledger/review')
  >('../../src/ledger/review');
  await restoreOwnMoney(phone.database, (await expenseOf(phone, title)).id);
}

interface Written {
  version: number;
  stamp: SyncStamp;
  type: string;
  id: string;
  units: Record<string, { value: unknown; base?: SyncStamp }>;
}

/** The events the API has stored that change an expense's money, in the order it stored them. */
async function moneyEvents({ brisbane, key }: Setup) {
  const events = (await storedContents(brisbane, key)) as unknown as (
    Written | undefined
  )[];
  return events.filter(
    (event): event is Written => event?.units?.money !== undefined,
  );
}

/** The phone's own tables hold no way for the expense. */
async function noWayHere(phone: Phone, id: string) {
  await phone.database.run('DELETE FROM expense_splits WHERE expenseId = ?', [
    id,
  ]);
  await phone.database.run(
    'DELETE FROM expense_splits_by_amount WHERE expenseId = ?',
    [id],
  );
}

/**
 * The phone's own tables hold By amount for the expense, each sharer's amount being their
 * share and nothing left over: what the app that did not sync splits left of a way a save
 * on this phone chose without changing a share.
 */
async function amountsOnlyHere(phone: Phone, title: string) {
  const { id, shares } = await expenseOf(phone, title);
  await noWayHere(phone, id);
  await phone.database.run(
    "INSERT INTO expense_splits_by_amount (expenseId, leftOver, way) VALUES (?, 'equally', 'amount')",
    [id],
  );
  for (const share of shares) {
    await phone.database.run(
      'INSERT INTO expense_split_amounts (expenseId, participant, amountMinor) VALUES (?, ?, ?)',
      [id, share.participant, share.amountMinor],
    );
  }
}

/** The phone's own tables hold Equally for the expense, as a save of that app stored it. */
async function equallyOnlyHere(phone: Phone, title: string) {
  const { id } = await expenseOf(phone, title);
  await noWayHere(phone, id);
  await phone.database.run(
    "INSERT INTO expense_splits (expenseId, way) VALUES (?, 'equally')",
    [id],
  );
}

/** The phone's own tables hold By item for the expense: one item of 10.00 for everyone, named `name`. */
async function itemOnlyHere(phone: Phone, title: string, name: string) {
  const { id } = await expenseOf(phone, title);
  await noWayHere(phone, id);
  await phone.database.run(
    "INSERT INTO expense_splits_by_amount (expenseId, leftOver, way) VALUES (?, 'equally', 'item')",
    [id],
  );
  await phone.database.run(
    'INSERT INTO expense_split_items (expenseId, position, name, amountMinor) VALUES (?, 1, ?, 1000)',
    [id, name],
  );
}

/** The split a money unit carries for By amount with each sharer's share as their amount. */
const amountsSplit = (
  shares: { participant: string; amountMinor: number }[],
) => ({
  way: 'amount',
  participants: shares.map((share) => share.participant),
  rows: shares.map((share) => ({
    amountMinor: share.amountMinor,
    participants: [share.participant],
    name: null,
  })),
  rest: EVERYONE,
});

/** The event that only gives the expense its money with `split`, or with none, based on `base`. */
async function moneyAlone(
  phone: Phone,
  title: string,
  split: unknown,
  base: SyncStamp,
  ms: number,
) {
  const { id, amountMinor, currency, payments, shares } = await expenseOf(
    phone,
    title,
  );
  return {
    version: 1,
    stamp: expect.objectContaining({ ms }),
    type: 'expense',
    id,
    units: {
      money: {
        value: {
          amountMinor,
          currency,
          payments,
          shares,
          ...(split ? { split } : {}),
        },
        base,
      },
    },
  };
}

/** "Dinner 的品項" as another phone writes it: two items for everyone that add up to Dinner's amount. */
async function itemsFromCasey(setup: Setup, ms = LATER) {
  const { a, b, key } = setup;
  const { id, amountMinor, currency, payments, shares } = await expenseOf(
    a,
    'Dinner',
  );
  const stamp = await stampOf(b, ms);
  everyClockAt(setup, ms);
  await uploadAs(b, key, [
    {
      version: 1,
      stamp,
      type: 'expense',
      id,
      units: {
        money: {
          value: {
            amountMinor,
            currency,
            payments,
            shares,
            split: {
              way: 'item',
              participants: shares.map((share) => share.participant),
              rows: [
                { amountMinor: 4001, participants: [], name: 'Pizza' },
                { amountMinor: 6000, participants: [], name: 'Drinks' },
              ],
              rest: EVERYONE,
            },
          },
          base: await moneyStamp(a, 'Dinner'),
        },
      },
    },
  ]);
  await sync(a);
  expect(await refusals(a)).toEqual([]);
  return stamp;
}

describe('SYNC-438.1', () => {
  test('[SYNC-438.1] [SYNC-391.2] [LEDGER-287.5] an expense one phone saves By item reaches the other with the same way: its items, who each is for and how what is left over is split, and the shares the first phone worked out', async () => {
    const setup = await twoPhones();
    const { a, b } = setup;
    const ids = await memberIds(a);
    await addExpense(a, {
      sharers: ['Taylor', 'Casey', 'Blake'],
      way: {
        byItem: {
          items: [
            {
              name: 'Wine',
              amountMinor: 3001,
              people: [ids.Taylor, ids.Casey],
            },
            { amountMinor: 1200 },
          ],
          leftOver: 'proportion',
        },
      },
    });

    await syncBoth(a, b);

    expect(await wayOf(b, 'Dinner')).toMatchObject({
      way: 'item',
      byItem: {
        leftOver: 'proportion',
        items: [
          { name: 'Wine', amountMinor: 3001, people: [ids.Taylor, ids.Casey] },
          { amountMinor: 1200 },
        ],
      },
    });
    expect(await wayOf(b, 'Dinner')).toEqual(await wayOf(a, 'Dinner'));
    expect(await sharesOf(b, 'Dinner')).toEqual(await sharesOf(a, 'Dinner'));
    expect(await ledgerOf(b)).toEqual(await ledgerOf(a));
    expect(await refusals(b)).toEqual([]);
  });

  test('[SYNC-438.1] [SYNC-391.2] [SYNC-125.4] the discount of a split By item reaches the other phone, and one that joins later, with the shares the first phone worked out', async () => {
    const setup = await twoPhones();
    const { a, b } = setup;
    const ids = await memberIds(a);
    const byItem = {
      items: [
        { name: 'Wine', amountMinor: 2500, people: [ids.Taylor, ids.Casey] },
        { name: 'Steak', amountMinor: 7000 },
      ],
      leftOver: 'equally' as const,
      discountMinor: 2000,
    };
    await addExpense(a, {
      sharers: ['Taylor', 'Casey', 'Blake'],
      way: { byItem },
    });
    expect(await sharesOf(a, 'Dinner')).toEqual([3663, 3662, 2676]);

    await syncBoth(a, b);
    const c = await newcomer(setup);
    await sentSnapshot(b, c);
    expect(await takeSnapshot(c)).toEqual(IMPORTED);

    for (const phone of [a, b, c]) {
      expect(await wayOf(phone, 'Dinner')).toEqual({
        way: 'item',
        percentages: [],
        byItem,
      });
      expect(await sharesOf(phone, 'Dinner')).toEqual([3663, 3662, 2676]);
    }
    expect(await refusals(b)).toEqual([]);
  });

  test('[SYNC-438.1] [SYNC-14.2] [SYNC-12.2] two phones that each gave the same items another discount offline both hold the later one, and the earlier phone is asked to review, though every share is the same', async () => {
    const less = (discountMinor?: number) => ({
      byItem: {
        items: [{ name: 'Soup', amountMinor: 4000 }],
        leftOver: 'equally' as const,
        ...(discountMinor !== undefined && { discountMinor }),
      },
    });
    const setup = await twoPhones({
      expenses: [
        {
          title: 'Lunch',
          amountMinor: 10000,
          sharers: ['Taylor', 'Casey'],
          way: less(),
        },
      ],
    });
    const { a, b } = setup;
    goOffline();
    await editExpense(a, 'Lunch', { way: less(500) });
    setClock(b, LATER);
    await editExpense(b, 'Lunch', { way: less(1000) });
    goOnline();
    everyClockAt(setup, LATER);

    await syncBoth(a, b);

    for (const phone of [a, b]) {
      expect(await sharesOf(phone, 'Lunch')).toEqual([5000, 5000]);
      expect(await wayOf(phone, 'Lunch')).toMatchObject(less(1000));
    }
    expect(await toReview(a)).toEqual(['Lunch']);
    expect(await toReview(b)).toEqual([]);
    expect(await refusals(a)).toEqual([]);
    expect(await refusals(b)).toEqual([]);
  });

  test('[SYNC-438.1] [LEDGER-288.3] when another member changes the way, both phones hold the shares that member worked out and open the expense with its percentages, and no item', async () => {
    const setup = await twoPhones();
    const { a, b } = setup;
    await addExpense(a, {
      sharers: ['Taylor', 'Casey', 'Blake'],
      way: { byItem: { items: [{ amountMinor: 1200 }], leftOver: 'equally' } },
    });
    await syncBoth(a, b);
    everyClockAt(setup, LATER);

    await editExpense(b, 'Dinner', { way: { percentages: [70, 30, 0] } });
    await syncBoth(b, a);

    for (const phone of [a, b]) {
      expect(await sharesOf(phone, 'Dinner')).toEqual([7001, 3000, 0]);
      const way = await wayOf(phone, 'Dinner');
      expect(way).toMatchObject({
        way: 'percentage',
        percentages: [70, 30, 0],
      });
      expect(way?.byItem).toBeUndefined();
    }
    expect(await ledgerOf(b)).toEqual(await ledgerOf(a));
  });

  test.each([
    ['the phone with the earlier change syncs first', true],
    ['the phone with the later change syncs first', false],
  ])(
    "[SYNC-438.1] [SYNC-12.2] two phones that each changed only the way offline both hold the later phone's whole money: its shares, its way and its items, with nothing of the other's, and the earlier phone is asked to review, when %s",
    async (_, earlierFirst) => {
      const setup = await twoPhones({
        expenses: [
          { title: 'Lunch', amountMinor: 10000, sharers: ['Taylor', 'Casey'] },
        ],
      });
      const { a, b } = setup;
      const ids = await memberIds(a);
      goOffline();
      await editExpense(a, 'Lunch', { way: { percentages: [60, 40] } });
      setClock(b, LATER);
      await editExpense(b, 'Lunch', {
        way: {
          byItem: {
            items: [{ name: 'Soup', amountMinor: 2000, people: [ids.Casey] }],
            leftOver: 'equally',
          },
        },
      });
      goOnline();
      everyClockAt(setup, LATER);

      await (earlierFirst ? syncBoth(a, b) : syncBoth(b, a));

      for (const phone of [a, b]) {
        expect(await sharesOf(phone, 'Lunch')).toEqual([4000, 6000]);
        const way = await wayOf(phone, 'Lunch');
        expect(way).toMatchObject({
          way: 'item',
          percentages: [],
          byItem: {
            items: [{ name: 'Soup', amountMinor: 2000, people: [ids.Casey] }],
          },
        });
      }
      expect(await toReview(a)).toEqual(['Lunch']);
      expect(await toReview(b)).toEqual([]);
      expect(await ledgerOf(b)).toEqual(await ledgerOf(a));
      expect(await refusals(a)).toEqual([]);
      expect(await refusals(b)).toEqual([]);
    },
  );

  test('[SYNC-438.1] [SYNC-14.2] two phones that each gave the expense the same way offline both hold it, and neither is asked to review', async () => {
    const setup = await twoPhones({
      expenses: [
        { title: 'Lunch', amountMinor: 10000, sharers: ['Taylor', 'Casey'] },
      ],
    });
    const { a, b } = setup;
    goOffline();
    await editExpense(a, 'Lunch', { way: { percentages: [50, 50] } });
    setClock(b, LATER);
    await editExpense(b, 'Lunch', { way: { percentages: [50, 50] } });
    goOnline();
    everyClockAt(setup, LATER);

    await syncBoth(a, b);

    // Each phone wrote its change: the two are the same money with the same split.
    expect(await moneyEvents(setup)).toHaveLength(2);
    for (const phone of [a, b]) {
      expect(await sharesOf(phone, 'Lunch')).toEqual([5000, 5000]);
      expect(await wayOf(phone, 'Lunch')).toMatchObject({
        way: 'percentage',
        percentages: [50, 50],
      });
      expect(await toReview(phone)).toEqual([]);
    }
    expect(await ledgerOf(b)).toEqual(await ledgerOf(a));
  });

  test("[SYNC-438.1] [SYNC-132.1] [LEDGER-288.3] after Use Mine both phones hold the earlier phone's whole money again: its shares and its percentages, and no item", async () => {
    const setup = await twoPhones({
      expenses: [
        { title: 'Lunch', amountMinor: 10000, sharers: ['Taylor', 'Casey'] },
      ],
    });
    const { a, b } = setup;
    const ids = await memberIds(a);
    goOffline();
    await editExpense(a, 'Lunch', { way: { percentages: [60, 40] } });
    setClock(b, LATER);
    await editExpense(b, 'Lunch', {
      way: {
        byItem: {
          items: [{ name: 'Soup', amountMinor: 2000, people: [ids.Casey] }],
          leftOver: 'equally',
        },
      },
    });
    goOnline();
    everyClockAt(setup, LATER);
    await syncBoth(a, b);
    expect(await toReview(a)).toEqual(['Lunch']);
    everyClockAt(setup, LATER + MINUTE);

    await useMine(a, 'Lunch');
    await syncBoth(a, b);

    for (const phone of [a, b]) {
      expect(await sharesOf(phone, 'Lunch')).toEqual([6000, 4000]);
      const way = await wayOf(phone, 'Lunch');
      expect(way).toMatchObject({ way: 'percentage', percentages: [60, 40] });
      expect(way?.byItem).toBeUndefined();
      expect(await toReview(phone)).toEqual([]);
    }
  });

  test('[SYNC-438.1] [SYNC-125.4] a phone that joins later opens each expense with the way the snapshot holds for it', async () => {
    const setup = await twoPhones();
    const { a, b } = setup;
    const ids = await memberIds(a);
    await addExpense(a, {
      sharers: ['Taylor', 'Casey', 'Blake'],
      way: {
        byAmount: {
          amounts: [2000, 1000, 0],
          leftOver: 'equally',
          between: [ids.Casey, ids.Blake],
        },
      },
    });
    await addExpense(a, { title: 'Taxi' });
    await syncBoth(a, b);
    const c = await newcomer(setup);

    await sentSnapshot(b, c);
    expect(await takeSnapshot(c)).toEqual(IMPORTED);

    expect(await wayOf(c, 'Dinner')).toMatchObject({
      way: 'amount',
      byAmount: {
        amounts: [2000, 1000, 0],
        leftOver: 'equally',
        between: [ids.Casey, ids.Blake],
      },
    });
    expect(await wayOf(c, 'Dinner')).toEqual(await wayOf(a, 'Dinner'));
    expect(await sharesOf(c, 'Dinner')).toEqual(await sharesOf(a, 'Dinner'));
    expect(await wayOf(c, 'Taxi')).toMatchObject({ way: 'equally' });
  });

  test('[SYNC-438.1] [SYNC-436.1] a way saved before the group became a shared ledger reaches a phone that joins, with no event written for it', async () => {
    const setup = await twoPhones({
      expenses: [
        {
          sharers: ['Taylor', 'Casey', 'Blake'],
          way: { percentages: [70, 30, 0] },
        },
      ],
    });
    const { a } = setup;
    await sync(a);
    const c = await newcomer(setup);

    await sentSnapshot(a, c);
    expect(await takeSnapshot(c)).toEqual(IMPORTED);

    expect(await moneyEvents(setup)).toEqual([]);
    expect(await sharesOf(c, 'Dinner')).toEqual([7001, 3000, 0]);
    expect(await wayOf(c, 'Dinner')).toMatchObject({
      way: 'percentage',
      percentages: [70, 30, 0],
    });
  });
});

describe('SYNC-437.3', () => {
  test('[SYNC-437.3] [SYNC-435.2] a sync writes a way only this phone holds as one event of the money with that way, based on the stamp the money had, uploads it, and the other phone opens the expense with it', async () => {
    const setup = await twoPhones({ expenses: ['Dinner', 'Lunch'] });
    const { a, b } = setup;
    await amountsOnlyHere(a, 'Dinner');
    const before = await expenseOf(a, 'Dinner');
    const edited = await lastEdited(a, 'Dinner');
    const base = await moneyStamp(a, 'Dinner');
    everyClockAt(setup, T + 10 * MINUTE);

    await sync(a);

    expect(await moneyEvents(setup)).toEqual([
      await moneyAlone(
        a,
        'Dinner',
        amountsSplit(before.shares),
        base,
        T + 10 * MINUTE,
      ),
    ]);
    expect(await unsent(a)).toEqual([]);
    // The stored expense is as it was, and so is the time it was last edited.
    expect(await expenseOf(a, 'Dinner')).toEqual(before);
    expect(await lastEdited(a, 'Dinner')).toBe(edited);
    await sync(b);
    expect(await wayOf(b, 'Dinner')).toMatchObject({
      way: 'amount',
      byAmount: { amounts: [3334, 3334, 3333], leftOver: 'equally' },
    });
    expect(await wayOf(b, 'Lunch')).toMatchObject({ way: 'equally' });
    expect(await refusals(b)).toEqual([]);
  });

  test('[SYNC-490.1] opens the expense with the way only this phone holds before any sync', async () => {
    const { a } = await twoPhones({ expenses: ['Dinner'] });

    await amountsOnlyHere(a, 'Dinner');

    expect(await wayOf(a, 'Dinner')).toMatchObject({
      way: 'amount',
      byAmount: { amounts: [3334, 3334, 3333] },
    });
  });

  test('[SYNC-437.3] writes a way once: not at the next sync, nor after the app starts again', async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    await amountsOnlyHere(setup.a, 'Dinner');
    await sync(setup.a);
    expect(await moneyEvents(setup)).toHaveLength(1);

    await sync(setup.a);
    const a = await restart(setup.a);
    await sync(a);

    expect(await moneyEvents(setup)).toHaveLength(1);
    expect(await unsent(a)).toEqual([]);
    expect(await wayOf(a, 'Dinner')).toMatchObject({ way: 'amount' });
  });

  test('[SYNC-437.3] [SYNC-436.1] writes no event for Equally held only here, nor for a way a save or the first Invite put into the money', async () => {
    const setup = await twoPhones({
      expenses: [
        'Dinner',
        {
          title: 'Lunch',
          sharers: ['Taylor', 'Casey', 'Blake'],
          way: { percentages: [70, 30, 0] },
        },
      ],
    });
    const { a, b } = setup;
    await equallyOnlyHere(a, 'Dinner');
    await addExpense(a, {
      title: 'Taxi',
      sharers: ['Taylor', 'Casey', 'Blake'],
      way: { percentages: [50, 50, 0] },
    });

    await sync(a);
    await sync(a);
    await syncBoth(b, a);

    // Taxi's first event, which carries its way, is the only event there is.
    expect(await storedContents(setup.brisbane, setup.key)).toHaveLength(1);
    expect(await wayOf(b, 'Taxi')).toMatchObject({
      way: 'percentage',
      percentages: [50, 50, 0],
    });
  });

  test("[SYNC-437.3] [SYNC-129.1] the event is this phone's own change of the money: another phone's later change that had not seen it replaces it, and this phone is asked to review", async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a, b } = setup;
    await amountsOnlyHere(a, 'Dinner');
    everyClockAt(setup, T + 10 * MINUTE);
    await sync(a);
    // Casey's phone has not synced since, and changes the amount ten minutes later.
    setClock(b, T + 20 * MINUTE);
    setApiTime(T + 20 * MINUTE);
    await editExpense(b, 'Dinner', { amountMinor: 9000 });

    await sync(b);
    setClock(a, T + 20 * MINUTE);
    await sync(a);

    expect(await sharesOf(a, 'Dinner')).toEqual([3000, 3000, 3000]);
    expect(await toReview(a)).toEqual(['Dinner']);
    expect(await toReview(b)).toEqual([]);
    expect(await wayOf(a, 'Dinner')).toMatchObject({ way: 'equally' });
  });

  test("[SYNC-437.3] [LEDGER-288.3] a way only this phone holds goes, with no event, when this sync downloads another phone's change of the money", async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a, b } = setup;
    await amountsOnlyHere(a, 'Dinner');
    everyClockAt(setup, LATER);
    await editExpense(b, 'Dinner', { amountMinor: 9000 });
    await sync(b);

    await sync(a);
    await sync(a);

    // Casey's change is the only event that changes the money.
    expect(await moneyEvents(setup)).toHaveLength(1);
    expect(await sharesOf(a, 'Dinner')).toEqual([3000, 3000, 3000]);
    const way = await wayOf(a, 'Dinner');
    expect(way).toMatchObject({ way: 'equally' });
    expect(way?.byAmount).toBeUndefined();
    expect(await toReview(a)).toEqual([]);
  });

  test("[SYNC-437.3] still writes the way when this sync downloads another phone's change of the title only", async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a, b } = setup;
    await amountsOnlyHere(a, 'Dinner');
    const { shares } = await expenseOf(a, 'Dinner');
    const base = await moneyStamp(a, 'Dinner');
    everyClockAt(setup, LATER);
    await editExpense(b, 'Dinner', { title: 'Supper' });
    await sync(b);

    await sync(a);

    expect(await moneyEvents(setup)).toEqual([
      await moneyAlone(a, 'Supper', amountsSplit(shares), base, LATER),
    ]);
    await sync(b);
    expect(await wayOf(b, 'Supper')).toMatchObject({ way: 'amount' });
  });

  test('[SYNC-437.3] [LEDGER-288.3] [SYNC-127.4] a way only this phone holds stays when a snapshot brings money another phone changed and changed back, with a newer stamp and the same value: the expense still opens with it, and a sync writes it based on that stamp, for the other phone too', async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a, b } = setup;
    await amountsOnlyHere(b, 'Dinner');
    const { shares } = await expenseOf(b, 'Dinner');
    const held = await moneyStamp(b, 'Dinner');
    everyClockAt(setup, LATER);
    await editExpense(a, 'Dinner', { amountMinor: 9000 });
    everyClockAt(setup, LATER + MINUTE);
    await editExpense(a, 'Dinner', { amountMinor: 10001 });
    await sync(a);

    await sentSnapshot(a, b);
    expect(await takeSnapshot(b)).toEqual(IMPORTED);

    const base = await moneyStamp(b, 'Dinner');
    expect(base).toEqual(await moneyStamp(a, 'Dinner'));
    expect(base).not.toEqual(held);
    expect(await wayOf(b, 'Dinner')).toMatchObject({
      way: 'amount',
      byAmount: { amounts: [3334, 3334, 3333], leftOver: 'equally' },
    });
    everyClockAt(setup, LATER + 2 * MINUTE);
    await sync(b);

    // After the two events of the change and the change back.
    expect((await moneyEvents(setup)).slice(2)).toEqual([
      await moneyAlone(
        b,
        'Dinner',
        amountsSplit(shares),
        base,
        LATER + 2 * MINUTE,
      ),
    ]);
    expect(await unsent(b)).toEqual([]);
    await sync(a);
    expect(await wayOf(a, 'Dinner')).toEqual(await wayOf(b, 'Dinner'));
    expect(await toReview(a)).toEqual([]);
    expect(await refusals(a)).toEqual([]);
  });

  test("[SYNC-437.3] writes the way this phone holds over the split another phone gave the money, based on that split's stamp", async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a, b } = setup;
    const theirs = await itemsFromCasey(setup);
    await amountsOnlyHere(a, 'Dinner');
    const { shares } = await expenseOf(a, 'Dinner');
    everyClockAt(setup, LATER + MINUTE);

    await sync(a);

    expect((await moneyEvents(setup)).slice(1)).toEqual([
      await moneyAlone(
        a,
        'Dinner',
        amountsSplit(shares),
        theirs,
        LATER + MINUTE,
      ),
    ]);
    await sync(b);
    expect(await wayOf(b, 'Dinner')).toMatchObject({ way: 'amount' });
  });

  // The record's money carries a way of the same kind as the one this phone holds, which
  // differs in one of the parts SYNC-388.2 compares, as an edited export can leave it. A
  // check of the kind alone, or one that leaves a part out, would take the two for the
  // same way. Each row: the way Lunch (100.01) is saved with before Brisbane becomes a
  // shared ledger, which the first Invite records in its money (SYNC-436.1); the statements
  // that change this phone's own tables, each taking the expense's ID first and changing
  // one row; the way the expense then opens with; and the split that way is written as.
  // Lunch's sharers are Blake, Taylor and Casey, in that order.
  test.each<{
    kind: string;
    saved: NonNullable<Parameters<typeof addExpense>[1]>['way'];
    held: (ids: Record<string, string>) => [string, ...(string | number)[]][];
    shown: (ids: Record<string, string>) => { way: string };
    rows: (ids: Record<string, string>) => object[];
    rest: (ids: Record<string, string>) => object;
    discount?: { discountMinor: number };
  }>([
    {
      kind: 'its percentages',
      saved: { percentages: [0, 50, 50] },
      held: (ids) => [
        [
          'UPDATE expense_split_percentages SET percentage = 70 WHERE expenseId = ? AND participant = ?',
          ids.Taylor,
        ],
        [
          'UPDATE expense_split_percentages SET percentage = 30 WHERE expenseId = ? AND participant = ?',
          ids.Casey,
        ],
      ],
      shown: () => ({ way: 'percentage', percentages: [0, 70, 30] }),
      rows: () => [],
      rest: (ids) => ({
        kind: 'percentage',
        percentages: [
          { participant: ids.Blake, percentage: 0 },
          { participant: ids.Taylor, percentage: 70 },
          { participant: ids.Casey, percentage: 30 },
        ],
      }),
    },
    {
      kind: 'its amounts',
      saved: { byAmount: { amounts: [2001, 3000, 5000], leftOver: 'equally' } },
      held: (ids) => [
        [
          'UPDATE expense_split_amounts SET amountMinor = 5000 WHERE expenseId = ? AND participant = ?',
          ids.Blake,
        ],
        [
          'UPDATE expense_split_amounts SET amountMinor = 2001 WHERE expenseId = ? AND participant = ?',
          ids.Casey,
        ],
      ],
      shown: () => ({
        way: 'amount',
        byAmount: { amounts: [5000, 3000, 2001] },
      }),
      rows: (ids) => [
        { amountMinor: 5000, participants: [ids.Blake], name: null },
        { amountMinor: 3000, participants: [ids.Taylor], name: null },
        { amountMinor: 2001, participants: [ids.Casey], name: null },
      ],
      rest: () => EVERYONE,
    },
    {
      // The amounts leave 50.00 over. Amounts that used the whole amount would be written
      // with what is left over shared equally whatever the setting (SYNC-435.2).
      kind: 'its Left over setting',
      saved: { byAmount: { amounts: [2001, 3000, 0], leftOver: 'equally' } },
      held: () => [
        [
          "UPDATE expense_splits_by_amount SET leftOver = 'proportion' WHERE expenseId = ?",
        ],
      ],
      shown: () => ({
        way: 'amount',
        byAmount: { amounts: [2001, 3000, 0], leftOver: 'proportion' },
      }),
      rows: (ids) => [
        { amountMinor: 2001, participants: [ids.Blake], name: null },
        { amountMinor: 3000, participants: [ids.Taylor], name: null },
      ],
      rest: () => ({ kind: 'proportional' }),
    },
    {
      kind: 'the name of an item',
      saved: {
        byItem: {
          items: [
            { name: 'Pizza', amountMinor: 4001 },
            { name: 'Drinks', amountMinor: 6000 },
          ],
          leftOver: 'equally',
        },
      },
      held: () => [
        [
          "UPDATE expense_split_items SET name = 'Pasta' WHERE expenseId = ? AND position = 1",
        ],
      ],
      shown: () => ({
        way: 'item',
        byItem: {
          items: [
            { name: 'Pasta', amountMinor: 4001 },
            { name: 'Drinks', amountMinor: 6000 },
          ],
        },
      }),
      rows: () => [
        { amountMinor: 4001, participants: [], name: 'Pasta' },
        { amountMinor: 6000, participants: [], name: 'Drinks' },
      ],
      rest: () => EVERYONE,
    },
    {
      kind: 'whom an item is for',
      saved: {
        byItem: {
          items: [
            { name: 'Pizza', amountMinor: 4001 },
            { name: 'Drinks', amountMinor: 6000 },
          ],
          leftOver: 'equally',
        },
      },
      held: (ids) => [
        [
          'INSERT INTO expense_split_item_people (expenseId, position, participant) VALUES (?, 1, ?)',
          ids.Blake,
        ],
      ],
      shown: (ids) => ({
        way: 'item',
        byItem: {
          items: [
            { name: 'Pizza', amountMinor: 4001, people: [ids.Blake] },
            { name: 'Drinks', amountMinor: 6000 },
          ],
        },
      }),
      rows: (ids) => [
        { amountMinor: 4001, participants: [ids.Blake], name: 'Pizza' },
        { amountMinor: 6000, participants: [], name: 'Drinks' },
      ],
      rest: () => EVERYONE,
    },
    {
      kind: 'the discount',
      saved: {
        byItem: {
          items: [{ name: 'Pizza', amountMinor: 4001 }],
          leftOver: 'equally',
        },
      },
      held: () => [
        [
          'UPDATE expense_splits_by_amount SET discountMinor = 500 WHERE expenseId = ?',
        ],
      ],
      shown: () => ({
        way: 'item',
        byItem: {
          items: [{ name: 'Pizza', amountMinor: 4001 }],
          discountMinor: 500,
        },
      }),
      rows: () => [{ amountMinor: 4001, participants: [], name: 'Pizza' }],
      rest: () => EVERYONE,
      discount: { discountMinor: 500 },
    },
  ])(
    '[SYNC-437.3] [SYNC-391.2] a way held here that differs from the money’s split of the same kind only in $kind is a way never sent: the expense opens with it, and a sync writes it once, for the other phone too',
    async ({ saved, held, shown: shownWith, rows, rest, discount }) => {
      const setup = await twoPhones({
        expenses: ['Dinner', { title: 'Lunch', way: saved }],
      });
      const { a, b } = setup;
      const ids = await memberIds(a);
      const { id, shares } = await expenseOf(a, 'Lunch');
      const sent = await wayOf(a, 'Lunch');
      const shown = shownWith(ids);
      for (const [statement, ...more] of held(ids)) {
        const { changes } = await a.database.run(statement, [id, ...more]);
        expect(changes).toBe(1);
      }
      const base = await moneyStamp(a, 'Lunch');
      everyClockAt(setup, T + 10 * MINUTE);

      expect(await wayOf(a, 'Lunch')).toMatchObject(shown);
      expect(await wayOf(b, 'Lunch')).toEqual(sent);
      await sync(a);

      expect(await moneyEvents(setup)).toEqual([
        await moneyAlone(
          a,
          'Lunch',
          {
            way: shown.way,
            participants: shares.map((share) => share.participant),
            rows: rows(ids),
            rest: rest(ids),
            ...discount,
          },
          base,
          T + 10 * MINUTE,
        ),
      ]);
      await sync(a);
      await sync(b);
      expect(await moneyEvents(setup)).toHaveLength(1);
      expect(await unsent(a)).toEqual([]);
      expect(await wayOf(b, 'Lunch')).toMatchObject(shown);
      expect(await wayOf(b, 'Lunch')).toEqual(await wayOf(a, 'Lunch'));
      expect(await sharesOf(b, 'Lunch')).toEqual(
        shares.map((share) => share.amountMinor),
      );
      expect(await refusals(b)).toEqual([]);
    },
  );

  test('[SYNC-437.3] [SYNC-27.3] [SYNC-438.1] a save refused as too large leaves no way of this phone’s own for a sync to send: after the next save, which renames an item, both phones open the expense with the new name, and only the two saves’ events change the money', async () => {
    const setup = await twoPhones();
    const { a, b } = setup;
    const items = (name: string) => ({
      byItem: {
        items: [
          { name, amountMinor: 4001 },
          { name: 'Drinks', amountMinor: 6000 },
        ],
        leftOver: 'equally' as const,
      },
    });
    await addExpense(a, { way: items('Pizza') });
    const added = await unsent(a);

    // The form's amount, an item's name and its note changed; the event is too large.
    const refusal: unknown = await editExpense(a, 'Dinner', {
      amountMinor: 11001,
      note: 'a'.repeat(70_000),
      way: items('Pasta'),
    }).then(
      () => undefined,
      (error: unknown) => error,
    );
    expect(Object(refusal).constructor.name).toBe('SyncEventTooLargeError');
    expect(await unsent(a)).toEqual(added);
    expect(await wayOf(a, 'Dinner')).toMatchObject(items('Pizza'));
    // The amount is back, the note is gone, and the new name stays on the form.
    await editExpense(a, 'Dinner', { way: items('Pasta') });

    await syncBoth(a, b);

    // Dinner's first event and the one that renamed the item.
    expect(await moneyEvents(setup)).toHaveLength(2);
    expect(await unsent(a)).toEqual([]);
    expect(await wayOf(a, 'Dinner')).toMatchObject(items('Pasta'));
    expect(await wayOf(b, 'Dinner')).toEqual(await wayOf(a, 'Dinner'));
    expect(await refusals(b)).toEqual([]);
  });

  test('[SYNC-437.3] [SYNC-435.2] Equally held only here against a split in the record: the expense opens Equally, and the sync writes the money with no split', async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a, b } = setup;
    const theirs = await itemsFromCasey(setup);
    await equallyOnlyHere(a, 'Dinner');
    expect(await wayOf(a, 'Dinner')).toMatchObject({ way: 'equally' });
    everyClockAt(setup, LATER + MINUTE);

    await sync(a);

    expect((await moneyEvents(setup)).slice(1)).toEqual([
      await moneyAlone(a, 'Dinner', undefined, theirs, LATER + MINUTE),
    ]);
    await sync(b);
    const way = await wayOf(b, 'Dinner');
    expect(way).toMatchObject({ way: 'equally' });
    expect(way?.byItem).toBeUndefined();
  });

  test('[SYNC-437.3] [SYNC-489.1] [SYNC-438.1] [SYNC-27.3] leaves a way whose event would be too large on this phone, sync after sync, and still writes the ways of the expenses before and after it', async () => {
    const setup = await twoPhones({ expenses: ['Dinner', 'Lunch', 'Brunch'] });
    const { a, b } = setup;
    // The step takes the expenses in the order of their IDs, which are random: the way
    // too large to send is given to the middle one, so one is written before it and one after.
    const inOrder = (
      await Promise.all(
        ['Dinner', 'Lunch', 'Brunch'].map((title) => expenseOf(a, title)),
      )
    ).sort((one, other) => (one.id < other.id ? -1 : 1));
    const [first, middle, last] = inOrder;
    const huge = 'a'.repeat(70_000);
    await amountsOnlyHere(a, first.title);
    await itemOnlyHere(a, middle.title, huge);
    await amountsOnlyHere(a, last.title);

    await sync(a);
    await sync(a);

    const events = await moneyEvents(setup);
    expect(events.map((event) => event.id)).toEqual([first.id, last.id]);
    expect(await unsent(a)).toEqual([]);
    expect(await refusals(a)).toEqual([]);
    expect(await wayOf(a, middle.title)).toMatchObject({
      way: 'item',
      byItem: { items: [{ name: huge, amountMinor: 1000 }] },
    });
    await sync(b);
    // The way stays on the phone that holds it; the money is the same on both.
    expect(await wayOf(b, middle.title)).toMatchObject({ way: 'equally' });
    expect(await sharesOf(b, middle.title)).toEqual(
      await sharesOf(a, middle.title),
    );
    expect(await wayOf(b, first.title)).toMatchObject({ way: 'amount' });
    expect(await wayOf(b, last.title)).toMatchObject({ way: 'amount' });
  });

  test('[SYNC-437.3] [SYNC-489.1] [SYNC-27.3] counts room for the stamps of the event of a way only this phone holds: writes the way whose event is 65,536 bytes so counted, and leaves a way with an item name one letter longer on this phone', async () => {
    const setup = await twoPhones({ expenses: ['Dinner', 'Lunch', 'Brunch'] });
    const { a } = setup;
    const ids = await Promise.all(
      ['Dinner', 'Lunch'].map(async (title) => (await expenseOf(a, title)).id),
    );
    // An item with a name of one letter first, to measure its event.
    await itemOnlyHere(a, 'Dinner', 'a');
    await sync(a);
    const [measured] = await moneyEvents(setup);
    const fits = 1 + 65_536 - countedSize(measured);
    await itemOnlyHere(a, 'Lunch', 'a'.repeat(fits));
    await itemOnlyHere(a, 'Brunch', 'a'.repeat(fits + 1));

    await sync(a);
    await sync(a);

    const written = await moneyEvents(setup);
    expect(written.map((event) => event.id)).toEqual(ids);
    expect(countedSize(written[1])).toBe(65_536);
    expect(await unsent(a)).toEqual([]);
    expect(await wayOf(a, 'Brunch')).toMatchObject({
      way: 'item',
      byItem: { items: [{ name: 'a'.repeat(fits + 1), amountMinor: 1000 }] },
    });
  });

  test('[SYNC-437.3] [SYNC-435.2] writes no event for an expense whose money carries a split this app does not write: the phone holds no way of its own for it', async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a, b, key } = setup;
    const { id, amountMinor, currency, payments, shares } = await expenseOf(
      a,
      'Dinner',
    );
    everyClockAt(setup, LATER);
    await uploadAs(b, key, [
      {
        version: 1,
        stamp: await stampOf(b, LATER),
        type: 'expense',
        id,
        units: {
          money: {
            value: {
              amountMinor,
              currency,
              payments,
              shares,
              split: {
                way: 'equally',
                participants: shares.map((share) => share.participant),
                rows: [],
                rest: EVERYONE,
              },
            },
            base: await moneyStamp(a, 'Dinner'),
          },
        },
      },
    ]);

    await sync(a);
    await sync(a);
    const again = await restart(a);
    await sync(again);

    // Casey's event is the only one that changes the money.
    expect(await moneyEvents(setup)).toHaveLength(1);
    expect(await unsent(again)).toEqual([]);
    expect(await refusals(again)).toEqual([]);
    expect(await wayOf(again, 'Dinner')).toMatchObject({ way: 'equally' });
  });

  test('[SYNC-437.3] writes the way of an expense in the trash too', async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a } = setup;
    await moveToTrash(a, 'Dinner');
    await amountsOnlyHere(a, 'Dinner');
    await sync(a);

    const events = await moneyEvents(setup);

    expect(events).toHaveLength(1);
    expect(events[0].units.money.value).toMatchObject({
      split: { way: 'amount' },
    });
  });

  test('[SYNC-437.3] a sync with no network writes no event for the way, and the next sync that downloads to the end writes it', async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a } = setup;
    await amountsOnlyHere(a, 'Dinner');
    goOffline();

    await trySync(a);

    expect(await unsent(a)).toEqual([]);
    goOnline();
    await sync(a);
    expect(await moneyEvents(setup)).toHaveLength(1);
  });

  test('[SYNC-437.3] [SYNC-302.1] a read-only copy keeps such a way and writes no event', async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a } = setup;
    await amountsOnlyHere(a, 'Dinner');
    setClock(a, NOW);
    await a.sync.makeReadOnlyCopy(a.database, setup.brisbane, 'not-a-member');

    await trySync(a);

    expect(await unsent(a)).toEqual([]);
    expect(await moneyEvents(setup)).toEqual([]);
    expect(await wayOf(a, 'Dinner')).toMatchObject({
      way: 'amount',
      byAmount: { amounts: [3334, 3334, 3333] },
    });
  });

  test('[SYNC-437.3] writes the events of all such ways or of none when the phone cannot write, sends no upload in a sync that wrote none, and writes them at a later sync', async () => {
    const setup = await twoPhones({ expenses: ['Dinner', 'Lunch'] });
    const { a } = setup;
    // An event of its own waits to be uploaded, so every sync that goes on has an upload.
    await editExpense(a, 'Dinner', { title: 'Supper' });
    await amountsOnlyHere(a, 'Supper');
    await amountsOnlyHere(a, 'Lunch');
    const written = async () =>
      (await unsent(a)).filter(
        (event) => (event.content as unknown as Written).units?.money,
      ).length + (await moneyEvents(setup)).length;

    // The phone's nth write of a sync fails, and every write after it, while reads still
    // work: for each nth until a sync gets past writing the ways' events, or until no
    // write of a sync fails any more.
    for (let nth = 1; nth < 200; nth += 1) {
      if ((await written()) !== 0) break;
      const from = mark();
      const failing = failingAtWrite(a.database, nth, { readsWork: true });
      await trySync(a, failing.database);
      if (!failing.failed()) break;
      // Never the event of one way without the other's.
      const now = await written();
      expect([0, 2]).toContain(now);
      if (now === 0) expect(await uploads(a, from)).toEqual([]);
      expect(await wayOf(a, 'Supper')).toMatchObject({ way: 'amount' });
      expect(await wayOf(a, 'Lunch')).toMatchObject({ way: 'amount' });
    }
    expect(await written()).toBe(2);
    await sync(a);

    expect(await unsent(a)).toEqual([]);
    expect(await moneyEvents(setup)).toHaveLength(2);
  });
});
