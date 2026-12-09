import { waitFor } from '@testing-library/react-native';
import { snapshotRecords } from '../../src/sync/records';
import {
  editExpense,
  expectFormClosed,
  fillForm,
  openEditExpense,
  press,
  storedExpenses,
} from './ledger-expense-app';
import { linesIn, openDetails, shownInOrder } from './ledger-expense-list-app';
import {
  STARBUCKS_101,
  chooseStore,
  detailStoreAsRead,
  resetMap,
} from './ledger-store-app';
import { tapTab } from './shell-tabs-app';
import { chooseSort } from './ledger-list-find-app';
import {
  addGroupExpense,
  choosePayer,
  pressSharers,
  detailLinesOn,
  groupCard,
  groupCardTitles,
} from './ledger-group-expense-app';
import { balancesLines, openBalances, showGroup } from './group-balances-app';
import { screenOf } from './group-details-app';
import {
  LATER,
  MINUTE,
  YOU,
  appDatabase,
  at,
  changed,
  created,
  eachTestGetsAPhone,
  editWith,
  eventsOf,
  everything,
  expenseTitled,
  groupId,
  members,
  receive,
  refused,
  stamped,
  startShared,
} from './sync-app';
import {
  USE_MINE,
  addDinner,
  expectToReview,
  moneyOf,
  openFromGroup,
  pressInBlockOn,
} from './sync-conflict-app';
import { LUNCH, LUNCH_STAMP, lunchUnits } from './sync-unapplied-app';

// Runs on iOS. Each test starts the app as the other sync tests do (sync-app): Taylor is
// your name, Brisbane's members are Taylor, Casey and Blake, Brisbane becomes a shared
// ledger at 2026-10-30T04:00:00Z with phone-a as this phone's device ID, and the clock
// stands a minute later, so Dinner is added at LATER/0. The tests hand the app events of
// phone-b that give an expense a store, or its money a split, as its sync will
// (applySyncEvents). This app shows neither yet (ADR-0058): it keeps them with the
// shared ledger's records, so the tests read them where another phone would get them
// from, the records of the snapshot the phone would make now (snapshotRecords).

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

// The Store sheet's search, for the store this phone records itself (LEDGER-265.1).
jest.mock('../../src/ledger/map-search', () => ({
  searchMapPlaces: (text: string) =>
    jest
      .requireActual<typeof import('./ledger-store-app')>('./ledger-store-app')
      .searchMapPlacesForTests(text),
}));

eachTestGetsAPhone('sync-store-split-');

beforeEach(resetMap);

/** T+120000 and T+180000 of the sync spec's scenarios: LATER is T+60000. */
const T120 = LATER + MINUTE;
const T180 = LATER + 2 * MINUTE;

const STARBUCKS = {
  name: 'Starbucks Taipei 101',
  address:
    'No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110',
  latitude: 25.033964,
  longitude: 121.564468,
};
const STALL = {
  name: 'Night market stall',
  address: null,
  latitude: null,
  longitude: null,
};

type Unit = { value: unknown; stamp: unknown } | undefined;

/** The units of the expense with this ID in the snapshot the phone would make of Brisbane now. */
async function keptUnits(id: string) {
  const records = await snapshotRecords(
    appDatabase(),
    await groupId('Brisbane'),
  );
  const record = records.find((each) => each.id === id);
  return (record?.units ?? {}) as Record<string, Unit>;
}

/** "Dinner 平均的分法" and "Dinner 的品項", between Blake, Taylor and Casey of Brisbane. */
async function splits() {
  const ids = await members('Brisbane');
  const participants = [ids.Blake, ids.Taylor, ids.Casey];
  const rest = { kind: 'equally', participants: [] };
  return {
    equal: { way: 'equally', participants, rows: [], rest },
    items: {
      way: 'item',
      participants,
      rows: [
        { amountMinor: 4001, participants: [], name: 'Pizza' },
        { amountMinor: 6000, participants: [], name: 'Drinks' },
      ],
      rest,
    },
  };
}

/** Dinner's money as it is added, 100.01 that Casey pays, with "Dinner 的品項". */
const withItems = async (parts: { payer?: string } = {}) => ({
  ...(await moneyOf(10001, parts)),
  split: (await splits()).items,
});

/** "帶著品項的事件": phone-b gives Dinner's money, otherwise as it was added, its items, at T+120000. */
const itemsEvent = async (id: string) =>
  changed(
    'expense',
    id,
    at(T120),
    { money: await withItems() },
    { money: stamped(0) },
  );

/** Brisbane is a shared ledger with Dinner, added at LATER/0. */
async function withDinner() {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await addDinner();
  return { brisbane, dinner: await expenseTitled('Dinner') };
}

/** As withDinner, and phone-b's event has given Dinner's money its items. */
async function withDinnerItems() {
  const setup = await withDinner();
  await receive(setup.brisbane, await itemsEvent(setup.dinner.id));
  return setup;
}

const moneyEvent = (id: string, stamp: unknown, money: unknown) => ({
  version: 1,
  stamp,
  type: 'expense',
  id,
  units: { money },
});

// SYNC-390.1: a store another phone gave an expense

test('[SYNC-390.1] keeps the store of an expense another phone added, and shows the expense as one without a store', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');

  await receive(
    brisbane,
    created('expense', LUNCH, LUNCH_STAMP, {
      ...(await lunchUnits()),
      store: STARBUCKS,
    }),
  );

  expect(await refused()).toEqual([]);
  const units = await keptUnits(LUNCH);
  expect(Object.keys(units)).toHaveLength(7);
  expect(units.store).toEqual({ value: STARBUCKS, stamp: LUNCH_STAMP });
  await showGroup('Brisbane');
  await waitFor(() => expect(groupCardTitles('Brisbane')).toEqual(['Lunch']));
  const shown = ['Lunch', '$30.00', 'Food & Dining', 'Paid by Casey'];
  expect(shownInOrder(linesIn(groupCard('Brisbane', 'Lunch')), shown)).toEqual(
    shown,
  );
  expect(linesIn(groupCard('Brisbane', 'Lunch')).join('\n')).not.toMatch(
    /Starbucks|Xinyi/,
  );
  await openFromGroup('Brisbane', 'Lunch');
  expect(detailLinesOn('Groups').join('\n')).not.toMatch(/Starbucks|Xinyi/);
});

test('[SYNC-390.1] [LEDGER-120.1] an event that changes only the store leaves the stored expense, the time it was last changed and its place in Recently Edited as they were', async () => {
  const { brisbane, dinner } = await withDinner();
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    title: 'Taxi',
    amount: '25.00',
  });
  await showGroup('Brisbane');
  await chooseSort(screenOf('Brisbane'), 'Recently Edited');
  expect(groupCardTitles('Brisbane')).toEqual(['Taxi', 'Dinner']);
  const before = everything();
  const { store: none, ...others } = await keptUnits(dinner.id);
  expect(none).toBeUndefined();

  await receive(
    brisbane,
    changed('expense', dinner.id, at(T120), { store: STALL }),
  );

  expect(await refused()).toEqual([]);
  expect(await keptUnits(dinner.id)).toEqual({
    ...others,
    store: { value: STALL, stamp: at(T120) },
  });
  expect(everything().expenses).toEqual(before.expenses);
  expect(everything().expense_changes).toEqual(before.expense_changes);
  expect(groupCardTitles('Brisbane')).toEqual(['Taxi', 'Dinner']);
});

test('[SYNC-390.1] a save on this phone writes no store, and leaves the store another phone gave the expense', async () => {
  const { brisbane, dinner } = await withDinner();
  await receive(
    brisbane,
    changed('expense', dinner.id, at(T120), { store: STALL }),
  );

  const events = await eventsOf(() =>
    editExpense(dinner.id, { title: 'Supper', amount: '100.00' }),
  );

  expect(events).toHaveLength(1);
  expect(Object.keys((events[0] as { units: object }).units).sort()).toEqual([
    'money',
    'title',
  ]);
  expect((await keptUnits(dinner.id)).store).toEqual({
    value: STALL,
    stamp: at(T120),
  });
});

/** The stamp this phone keeps with the store it recorded for the expense with this ID (LEDGER-265.1). */
async function keptStampOf(id: string) {
  const [row] = await appDatabase().all<{ storeStamp: string | null }>(
    'SELECT storeStamp FROM expenses WHERE id = ?',
    [id],
  );
  return row.storeStamp;
}

test("[LEDGER-265.1] [SYNC-390.1] keeps the store this phone recorded, and its kept stamp, when another phone's event changes the expense's store", async () => {
  const { brisbane, dinner } = await withDinner();
  await editWith(dinner.id, () => chooseStore(STARBUCKS_101));
  const kept = await keptStampOf(dinner.id);
  expect(kept).not.toBeNull();

  await receive(
    brisbane,
    changed('expense', dinner.id, at(T120), { store: STALL }),
  );

  expect(await refused()).toEqual([]);
  expect(await keptStampOf(dinner.id)).toBe(kept);
  expect((await keptUnits(dinner.id)).store).toEqual({
    value: STALL,
    stamp: at(T120),
  });
  await tapTab('Expenses');
  await openDetails('Dinner');
  expect(detailStoreAsRead().name).toBe('Open Starbucks Taipei 101 in Maps');
});

test('[SYNC-390.1] keeps "no store" as the value once another phone takes the store off', async () => {
  const { brisbane, dinner } = await withDinner();

  await receive(
    brisbane,
    changed('expense', dinner.id, at(T120), { store: STARBUCKS }),
    changed(
      'expense',
      dinner.id,
      at(T180),
      { store: null },
      { store: at(T120) },
    ),
  );

  expect(await refused()).toEqual([]);
  expect((await keptUnits(dinner.id)).store).toEqual({
    value: null,
    stamp: at(T180),
  });
});

test('[SYNC-390.1] shows no expense that has only its store, and shows it once its six other units arrive, with that store kept', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');

  await receive(
    brisbane,
    changed('expense', LUNCH, at(T120), { store: STARBUCKS }),
  );

  expect(await refused()).toEqual([]);
  expect(await keptUnits(LUNCH)).toEqual({
    store: { value: STARBUCKS, stamp: at(T120) },
  });
  expect(await storedExpenses()).toEqual([]);
  await showGroup('Brisbane');
  expect(groupCardTitles('Brisbane')).toEqual([]);

  await receive(
    brisbane,
    created('expense', LUNCH, LUNCH_STAMP, await lunchUnits()),
  );

  await waitFor(() => expect(groupCardTitles('Brisbane')).toEqual(['Lunch']));
  expect((await keptUnits(LUNCH)).store).toEqual({
    value: STARBUCKS,
    stamp: at(T120),
  });
});

test('[SYNC-390.1] [SYNC-31.2] does not apply a store that breaks the rules, and keeps the event with its reason', async () => {
  const { brisbane, dinner } = await withDinner();

  await receive(
    brisbane,
    changed('expense', dinner.id, at(T120), {
      store: { ...STARBUCKS, latitude: 91 },
    }),
  );

  expect((await refused()).map(({ reason }) => reason)).toEqual(['structure']);
  expect(await keptUnits(dinner.id)).not.toHaveProperty('store');

  // A store within the rules, later, is kept: the phone refused the value, not the unit.
  await receive(
    brisbane,
    changed('expense', dinner.id, at(T180), { store: STARBUCKS }),
  );

  expect(await refused()).toHaveLength(1);
  expect((await keptUnits(dinner.id)).store).toEqual({
    value: STARBUCKS,
    stamp: at(T180),
  });
});

// SYNC-391.1: a split another phone gave an expense's money

test('[SYNC-391.1] keeps the split of an expense another phone added, and stores its amount, payments and shares as received', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const ids = await members('Brisbane');
  const units = await lunchUnits();
  const money = {
    ...units.money,
    split: {
      way: 'percentage',
      participants: [ids.Taylor, ids.Casey],
      rows: [],
      rest: {
        kind: 'percentage',
        percentages: [
          { participant: ids.Taylor, percentage: 50 },
          { participant: ids.Casey, percentage: 50 },
        ],
      },
    },
  };

  await receive(
    brisbane,
    created('expense', LUNCH, LUNCH_STAMP, { ...units, money }),
  );

  expect(await refused()).toEqual([]);
  expect(await storedExpenses()).toEqual([
    expect.objectContaining({
      id: LUNCH,
      amountMinor: 3000,
      currency: 'USD',
      payments: units.money.payments,
      shares: units.money.shares,
    }),
  ]);
  expect((await keptUnits(LUNCH)).money).toEqual({
    value: money,
    stamp: LUNCH_STAMP,
  });
});

test('[SYNC-391.1] counts the shares it received, not shares worked out from a split they do not match', async () => {
  const { brisbane } = await withDinner();
  const ids = await members('Brisbane');
  const units = await lunchUnits();
  const shares = [
    { participant: ids.Taylor, amountMinor: 1000 },
    { participant: ids.Casey, amountMinor: 2000 },
  ];

  await receive(
    brisbane,
    created('expense', LUNCH, LUNCH_STAMP, {
      ...units,
      money: {
        ...units.money,
        shares,
        split: {
          way: 'percentage',
          participants: [ids.Taylor, ids.Casey],
          rows: [],
          rest: {
            kind: 'percentage',
            percentages: [
              { participant: ids.Taylor, percentage: 50 },
              { participant: ids.Casey, percentage: 50 },
            ],
          },
        },
      },
    }),
  );

  expect(await refused()).toEqual([]);
  expect((await expenseTitled('Lunch')).shares).toEqual(shares);
  await showGroup('Brisbane');
  await openBalances('Brisbane');
  await waitFor(() =>
    expect(balancesLines().slice(0, 3)).toEqual([
      'Taylor (You)',
      'Owes $43.34',
      'Paid $0.00 · Share $43.34',
    ]),
  );
});

test('[SYNC-391.1] [SYNC-12.2] holds no split once a later event sets the money without one', async () => {
  const { brisbane, dinner } = await withDinnerItems();
  expect((await keptUnits(dinner.id)).money).toEqual({
    value: await withItems(),
    stamp: at(T120),
  });
  const lower = await moneyOf(9000);

  await receive(
    brisbane,
    changed(
      'expense',
      dinner.id,
      at(T180),
      { money: lower },
      { money: at(T120) },
    ),
  );

  expect((await keptUnits(dinner.id)).money).toEqual({
    value: lower,
    stamp: at(T180),
  });
  expect((await keptUnits(dinner.id)).money?.value).not.toHaveProperty('split');
});

test('[SYNC-391.1] [LEDGER-120.1] an event that changes only the split, giving one or taking it away, leaves the stored expense, the time it was last changed and its place in Recently Edited as they were', async () => {
  const { brisbane, dinner } = await withDinner();
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    title: 'Taxi',
    amount: '25.00',
  });
  await showGroup('Brisbane');
  await chooseSort(screenOf('Brisbane'), 'Recently Edited');
  expect(groupCardTitles('Brisbane')).toEqual(['Taxi', 'Dinner']);
  const before = everything();

  await receive(brisbane, await itemsEvent(dinner.id));

  expect(await refused()).toEqual([]);
  expect((await keptUnits(dinner.id)).money).toEqual({
    value: await withItems(),
    stamp: at(T120),
  });
  expect(everything().expenses).toEqual(before.expenses);
  expect(everything().expense_changes).toEqual(before.expense_changes);
  expect(groupCardTitles('Brisbane')).toEqual(['Taxi', 'Dinner']);

  const plain = await moneyOf(10001);
  await receive(
    brisbane,
    changed(
      'expense',
      dinner.id,
      at(T180),
      { money: plain },
      { money: at(T120) },
    ),
  );

  expect(await refused()).toEqual([]);
  expect((await keptUnits(dinner.id)).money).toEqual({
    value: plain,
    stamp: at(T180),
  });
  expect(everything().expenses).toEqual(before.expenses);
  expect(everything().expense_changes).toEqual(before.expense_changes);
  expect(groupCardTitles('Brisbane')).toEqual(['Taxi', 'Dinner']);
});

test('[SYNC-391.1] [SYNC-14.2] marks your expense for review when money that differs from yours only by its split overrode it, and not when it has no split either', async () => {
  const { brisbane, dinner } = await withDinner();
  await addDinner('Supper');
  const supper = await expenseTitled('Supper');
  await editExpense(dinner.id, { amount: '120.00' });
  await editExpense(supper.id, { amount: '120.00' });
  const yours = await moneyOf(12000);

  await receive(
    brisbane,
    changed(
      'expense',
      dinner.id,
      at(T120),
      { money: { ...yours, split: (await splits()).equal } },
      { money: stamped(0) },
    ),
    changed(
      'expense',
      supper.id,
      at(T120, 1),
      { money: yours },
      { money: stamped(1) },
    ),
  );

  expect(await refused()).toEqual([]);
  await expectToReview('Brisbane', ['Dinner']);
});

test('[SYNC-391.1] [SYNC-8.2] does not apply a split whose rows add up to more than the amount, and keeps the event with its reason', async () => {
  const { brisbane, dinner } = await withDinner();
  const before = await storedExpenses();
  const units = await keptUnits(dinner.id);
  const { items } = await splits();

  await receive(
    brisbane,
    changed(
      'expense',
      dinner.id,
      at(T120),
      {
        money: {
          ...(await moneyOf(10001)),
          split: {
            ...items,
            rows: [{ ...items.rows[0], amountMinor: 4002 }, items.rows[1]],
          },
        },
      },
      { money: stamped(0) },
    ),
  );

  expect((await refused()).map(({ reason }) => reason)).toEqual(['sum']);
  expect(await storedExpenses()).toEqual(before);
  expect(await keptUnits(dinner.id)).toEqual(units);
});

// SYNC-392.1: a save on this phone and the split it does not show

test('[SYNC-392.1] a save that changes only who paid writes the money with the split it holds, every row as it was', async () => {
  const { dinner } = await withDinnerItems();

  const events = await eventsOf(() =>
    editWith(dinner.id, () => choosePayer(YOU)),
  );

  expect(events).toEqual([
    moneyEvent(dinner.id, stamped(1, T120), {
      value: await withItems({ payer: 'Taylor' }),
      base: at(T120),
    }),
  ]);
});

test('[SYNC-392.1] a save that changes the amount writes the money with no split, and the phone holds none after it', async () => {
  const { dinner } = await withDinnerItems();

  const events = await eventsOf(() =>
    editExpense(dinner.id, { amount: '100.00' }),
  );

  const lower = await moneyOf(10000);
  expect(events).toEqual([
    moneyEvent(dinner.id, stamped(1, T120), { value: lower, base: at(T120) }),
  ]);
  expect((await keptUnits(dinner.id)).money).toEqual({
    value: lower,
    stamp: stamped(1, T120),
  });
});

test('[SYNC-392.1] a save that changes the order of the shares writes the money with no split', async () => {
  const { dinner } = await withDinnerItems();

  const events = await eventsOf(() =>
    editWith(dinner.id, async () => {
      // Taking Blake out and choosing him again puts him last (LEDGER-49.2), which moves
      // the odd cent from him to Casey. The scenario changes the title as well.
      await pressSharers('Blake', 'Blake');
      await fillForm({ title: 'Supper' });
    }),
  );

  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(1, T120),
      type: 'expense',
      id: dinner.id,
      units: {
        title: { value: 'Supper', base: stamped(0) },
        money: {
          value: await moneyOf(10001, {
            sharers: ['Taylor', 'Casey', 'Blake'],
          }),
          base: at(T120),
        },
      },
    },
  ]);
});

test('[SYNC-392.1] a save that changes only the title writes no money, and the phone still holds the split', async () => {
  const { dinner } = await withDinnerItems();

  const events = await eventsOf(() =>
    editExpense(dinner.id, { title: 'Supper' }),
  );

  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(1, T120),
      type: 'expense',
      id: dinner.id,
      units: { title: { value: 'Supper', base: stamped(0) } },
    },
  ]);
  expect((await keptUnits(dinner.id)).money).toEqual({
    value: await withItems(),
    stamp: at(T120),
  });
});

/** Opens Dinner's form, hands the app `content` meanwhile, does `change` on the form and saves. */
async function saveAround(
  setup: { brisbane: string; dinner: { id: string } },
  content: unknown,
  change: () => Promise<unknown>,
) {
  await openEditExpense(setup.dinner.id);
  await receive(setup.brisbane, content);
  return eventsOf(async () => {
    await change();
    await press('Save');
    await expectFormClosed();
  });
}

test('[SYNC-392.1] a save that changes only who paid carries a split that arrived while the form was open, based on the stamp the money had when it opened', async () => {
  const setup = await withDinner();

  const events = await saveAround(
    setup,
    await itemsEvent(setup.dinner.id),
    () => choosePayer(YOU),
  );

  expect(events).toEqual([
    moneyEvent(setup.dinner.id, stamped(1, T120), {
      value: await withItems({ payer: 'Taylor' }),
      base: stamped(0),
    }),
  ]);
});

test('[SYNC-392.1] a save that changes only the title, after a split arrived while the form was open, writes no money and leaves the split', async () => {
  const setup = await withDinner();

  const events = await saveAround(
    setup,
    await itemsEvent(setup.dinner.id),
    () => fillForm({ title: 'Supper' }),
  );

  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(1, T120),
      type: 'expense',
      id: setup.dinner.id,
      units: { title: { value: 'Supper', base: stamped(0) } },
    },
  ]);
  expect((await keptUnits(setup.dinner.id)).money).toEqual({
    value: await withItems(),
    stamp: at(T120),
  });
});

test('[SYNC-392.1] a save whose amount and shares differ from the money another phone set while the form was open writes no split, though that money has one', async () => {
  const setup = await withDinner();
  const theirs = { ...(await moneyOf(9000)), split: (await splits()).equal };

  const events = await saveAround(
    setup,
    changed(
      'expense',
      setup.dinner.id,
      at(T120),
      { money: theirs },
      { money: stamped(0) },
    ),
    () => choosePayer(YOU),
  );

  const written = await moneyOf(10001, { payer: 'Taylor' });
  expect(events).toEqual([
    moneyEvent(setup.dinner.id, stamped(1, T120), {
      value: written,
      base: stamped(0),
    }),
  ]);
  expect((await keptUnits(setup.dinner.id)).money).toEqual({
    value: written,
    stamp: stamped(1, T120),
  });
});

test('[SYNC-392.1] [SYNC-132.1] Use Mine writes the money this phone recorded as its own change, with the split that change carried', async () => {
  const { brisbane, dinner } = await withDinnerItems();
  await editWith(dinner.id, () => choosePayer(YOU));
  await receive(
    brisbane,
    changed(
      'expense',
      dinner.id,
      at(T180),
      { money: await moneyOf(9000) },
      { money: at(T120) },
    ),
  );
  await expectToReview('Brisbane', ['Dinner']);
  await openFromGroup('Brisbane', 'Dinner');

  const events = await eventsOf(() => pressInBlockOn('Groups', USE_MINE));

  expect(events).toEqual([
    moneyEvent(dinner.id, stamped(1, T180), {
      value: await withItems({ payer: 'Taylor' }),
      base: at(T180),
    }),
  ]);
});
