import { waitFor } from '@testing-library/react-native';
import { snapshotRecords } from '../../src/sync/records';
import {
  editExpense,
  expectFormClosed,
  fillForm,
  openEditExpense,
  openNewExpense,
  press,
  storedExpenses,
} from './ledger-expense-app';
import {
  detailLines,
  goBackFromDetails,
  linesIn,
  openDetails,
  shownInOrder,
} from './ledger-expense-list-app';
import {
  STARBUCKS_101,
  chooseStore,
  detailStore,
  detailStoreAsRead,
  formText,
  pressDetailStore,
  removeStore,
  resetMap,
  storeMenuNames,
  storeRowValue,
  watchOpenedUrls,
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
import {
  LUNCH,
  LUNCH_STAMP,
  lunchUnits,
  receiveOwn,
  refuseOwn,
  unapplied,
} from './sync-unapplied-app';

// Runs on iOS. Each test starts the app as the other sync tests do (sync-app): Taylor is
// your name, Brisbane's members are Taylor, Casey and Blake, Brisbane becomes a shared
// ledger at 2026-10-30T04:00:00Z with phone-a as this phone's device ID, and the clock
// stands a minute later, so Dinner is added at LATER/0. The tests hand the app events of
// phone-b that give an expense a store, or its money a split, as its sync will
// (applySyncEvents). A received store becomes the stored expense's store and is shown
// (SYNC-390.2). This app shows no split yet (ADR-0058): it keeps it with the shared
// ledger's records. The tests read both where another phone would get them from, the
// records of the snapshot the phone would make now (snapshotRecords).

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

// The Store sheet's search, for the store this phone chooses itself.
jest.mock('../../src/ledger/map-search', () => ({
  searchMapPlaces: (text: string) =>
    jest
      .requireActual<typeof import('./ledger-store-app')>('./ledger-store-app')
      .searchMapPlacesForTests(text),
}));

eachTestGetsAPhone('sync-store-split-');

beforeEach(() => {
  resetMap();
  watchOpenedUrls();
});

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

// SYNC-390.2: a store another phone gave an expense

/** The store of the stored expense with this ID, or undefined when it has none. */
const storedStoreOf = async (id: string) =>
  (await storedExpenses()).find((expense) => expense.id === id)?.store;

/** Dinner is added at the store `store` on this phone, at LATER/0. */
async function withDinnerAt(store: Parameters<typeof chooseStore>[0]) {
  const setup = await withDinner();
  await editWith(setup.dinner.id, async () => {
    // Typing in the Store sheet moves the faked clock; back, so the save is stamped LATER/1.
    const now = Date.now();
    await chooseStore(store);
    jest.setSystemTime(now);
  });
  return setup;
}

test('[SYNC-390.2] [LEDGER-265.2] stores the store of an expense another phone added, and shows it on the details with its address, where its link opens Maps', async () => {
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
  expect(await storedStoreOf(LUNCH)).toEqual(STARBUCKS);
  await showGroup('Brisbane');
  await waitFor(() => expect(groupCardTitles('Brisbane')).toEqual(['Lunch']));
  const card = ['Lunch', '$30.00', 'Food & Dining', 'Paid by Casey'];
  expect(shownInOrder(linesIn(groupCard('Brisbane', 'Lunch')), card)).toEqual(
    card,
  );
  await openFromGroup('Brisbane', 'Lunch');
  const shown = [
    'Food & Dining',
    'Store',
    'Starbucks Taipei 101 ›',
    STARBUCKS.address,
    'YOUR POSITION',
  ];
  expect(shownInOrder(detailLinesOn('Groups'), shown)).toEqual(shown);
  await tapTab('Expenses');
  await openDetails('Lunch');
  expect(detailStoreAsRead().name).toBe('Open Starbucks Taipei 101 in Maps');
  expect(await pressDetailStore()).toBe(
    'https://maps.apple.com/?q=Starbucks%20Taipei%20101&ll=25.033964,121.564468',
  );
});

test('[SYNC-390.2] [LEDGER-120.1] an event that changes only the store changes the stored store, the time the expense was last changed and its place in Recently Edited, and no other unit', async () => {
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
  expect(await storedStoreOf(dinner.id)).toEqual(STALL);
  await waitFor(() =>
    expect(groupCardTitles('Brisbane')).toEqual(['Dinner', 'Taxi']),
  );
});

test('[SYNC-390.2] [SYNC-386.1] [LEDGER-265.2] a later store of another phone replaces the one this phone chose whole: no address or location of the old one stays, and nothing is flagged', async () => {
  const { brisbane, dinner } = await withDinnerAt(STARBUCKS_101);
  expect(await storedStoreOf(dinner.id)).toEqual(STARBUCKS);

  await receive(
    brisbane,
    changed('expense', dinner.id, at(T120), { store: STALL }),
  );

  expect(await refused()).toEqual([]);
  expect(await storedStoreOf(dinner.id)).toEqual(STALL);
  await tapTab('Expenses');
  await openDetails('Dinner');
  expect(detailStoreAsRead().name).toBe('Open Night market stall in Maps');
  expect(detailLines().join('\n')).not.toMatch(/Xinyi/);
  await goBackFromDetails();
  await expectToReview('Brisbane', []);
});

test('[SYNC-390.2] [LEDGER-120.1] an earlier store of another phone leaves the stored store, the time the expense was last changed and every screen as they were', async () => {
  const { brisbane, dinner } = await withDinnerAt(STARBUCKS_101);
  const before = everything();
  const units = await keptUnits(dinner.id);
  expect(units.store).toEqual({ value: STARBUCKS, stamp: stamped(1) });

  await receive(
    brisbane,
    changed('expense', dinner.id, at(LATER - MINUTE / 2), { store: STALL }),
  );

  expect(await refused()).toEqual([]);
  expect(await keptUnits(dinner.id)).toEqual(units);
  expect(everything().expenses).toEqual(before.expenses);
  expect(everything().expense_changes).toEqual(before.expense_changes);
  expect(await storedStoreOf(dinner.id)).toEqual(STARBUCKS);
});

test('[SYNC-390.2] [LEDGER-265.2] takes the store off the stored expense and its details once another phone takes it off, and keeps "no store" as the unit\'s value', async () => {
  const { brisbane, dinner } = await withDinnerAt(STARBUCKS_101);
  await tapTab('Expenses');
  await openDetails('Dinner');
  expect(detailStore()).not.toBeNull();

  await receive(
    brisbane,
    changed(
      'expense',
      dinner.id,
      at(T120),
      { store: null },
      { store: stamped(1) },
    ),
  );

  expect(await refused()).toEqual([]);
  expect((await keptUnits(dinner.id)).store).toEqual({
    value: null,
    stamp: at(T120),
  });
  expect(await storedStoreOf(dinner.id)).toBeUndefined();
  // The details were open: they show no store without being opened again.
  await waitFor(() => expect(detailStore()).toBeNull());
  await goBackFromDetails();
  await openEditExpense(dinner.id);
  expect(storeRowValue()).toBe('None');
});

test('[SYNC-390.2] shows a store another phone chose on details that are open, on the Store row of Edit Expense with its address, and among the stores used recently', async () => {
  const { brisbane, dinner } = await withDinner();
  await tapTab('Expenses');
  await openDetails('Dinner');
  expect(detailStore()).toBeNull();

  await receive(
    brisbane,
    changed('expense', dinner.id, at(T120), { store: STARBUCKS }),
  );

  await waitFor(() =>
    expect(detailStoreAsRead().name).toBe('Open Starbucks Taipei 101 in Maps'),
  );
  await goBackFromDetails();
  await openEditExpense(dinner.id);
  expect(storeRowValue()).toBe('Starbucks Taipei 101');
  expect(formText(STARBUCKS.address)).not.toBeNull();
  await press('Cancel');
  await expectFormClosed();
  await openNewExpense();
  expect(storeMenuNames()).toContain('Starbucks Taipei 101');
});

test('[SYNC-390.2] shows no expense that has only its store, and shows it at that store once its six other units arrive', async () => {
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
  expect(await storedStoreOf(LUNCH)).toEqual(STARBUCKS);
});

test('[SYNC-390.2] [SYNC-31.2] does not apply a store that breaks the rules: the stored store stays, and the event is kept with its reason', async () => {
  const { brisbane, dinner } = await withDinnerAt('Night market stall');

  await receive(
    brisbane,
    changed('expense', dinner.id, at(T120), {
      store: { ...STARBUCKS, latitude: 91 },
    }),
  );

  expect((await refused()).map(({ reason }) => reason)).toEqual(['structure']);
  expect((await keptUnits(dinner.id)).store).toEqual({
    value: STALL,
    stamp: stamped(1),
  });
  expect(await storedStoreOf(dinner.id)).toEqual(STALL);

  // A store within the rules, later, is stored: the phone refused the value, not the unit.
  await receive(
    brisbane,
    changed('expense', dinner.id, at(T180), { store: STARBUCKS }),
  );

  expect(await refused()).toHaveLength(1);
  expect(await storedStoreOf(dinner.id)).toEqual(STARBUCKS);
});

test("[SYNC-390.2] [SYNC-351.1] takes the store back off the stored expense when this phone's own event that chose it is not applied, and lists the change", async () => {
  const { brisbane, dinner } = await withDinner();
  await receiveOwn(brisbane);
  await editWith(dinner.id, () => chooseStore(STARBUCKS_101));
  expect(await storedStoreOf(dinner.id)).toEqual(STARBUCKS);

  await refuseOwn(brisbane);

  expect(await storedStoreOf(dinner.id)).toBeUndefined();
  expect(await keptUnits(dinner.id)).not.toHaveProperty('store');
  expect(await unapplied()).toHaveLength(1);
  await tapTab('Expenses');
  await openDetails('Dinner');
  expect(detailStore()).toBeNull();
});

test("[SYNC-390.2] [SYNC-351.1] puts back the store another phone chose when this phone's own event that replaced it, or took it off, is not applied", async () => {
  const { brisbane, dinner } = await withDinner();
  await receiveOwn(brisbane);
  await receive(
    brisbane,
    changed('expense', dinner.id, at(T120), { store: STALL }),
  );
  await editWith(dinner.id, () => chooseStore(STARBUCKS_101));
  expect(await storedStoreOf(dinner.id)).toEqual(STARBUCKS);

  await refuseOwn(brisbane);

  expect(await storedStoreOf(dinner.id)).toEqual(STALL);
  expect((await keptUnits(dinner.id)).store).toEqual({
    value: STALL,
    stamp: at(T120),
  });

  await editWith(dinner.id, () => removeStore());
  expect(await storedStoreOf(dinner.id)).toBeUndefined();
  await refuseOwn(brisbane);

  expect(await storedStoreOf(dinner.id)).toEqual(STALL);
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
