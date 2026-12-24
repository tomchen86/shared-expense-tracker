import { waitFor } from '@testing-library/react-native';
import { snapshotRecords } from '../../src/sync/records';
import {
  addExpense,
  expectFormClosed,
  fillForm,
  formButton,
  formTitle,
  openEditExpense,
  openNewExpense,
  press,
  restart,
  storedExpenses,
} from './ledger-expense-app';
import { chooseSort } from './ledger-list-find-app';
import {
  addGroupExpense,
  addItem,
  addItems,
  amountText,
  chooseGroup,
  chooseLeftOver,
  choosePayer,
  chooseSharers,
  chooseWay,
  deleteFromGroup,
  detailLinesOn,
  discountText,
  fillAmount,
  fillDiscount,
  fillGroupExpense,
  fillItem,
  fillLeftOverPercentages,
  fillPercentages,
  groupCardTitles,
  itemCount,
  itemTexts,
  itemsFor,
  leftOver,
  leftOverPercentageText,
  percentageText,
  resultLines,
  rowValue,
  setSplit,
  startWithGroups,
} from './ledger-group-expense-app';
import { showGroup } from './group-balances-app';
import { alertsShown, goBackFrom, screenOf } from './group-details-app';
import {
  BRISBANE,
  EXPENSE_TOO_LARGE,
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
  share,
  stamped,
  startShared,
  unsent,
} from './sync-app';
import { addDinner, moneyOf, openFromGroup } from './sync-conflict-app';
import {
  LUNCH,
  LUNCH_STAMP,
  lunchUnits,
  refuseOwn,
} from './sync-unapplied-app';

// Runs on iOS. Each test starts the app as the other sync tests do (sync-app): Taylor is
// your name, Brisbane's members are Taylor, Casey and Blake, Brisbane becomes a shared
// ledger at 2026-10-30T04:00:00Z with phone-a as this phone's device ID, and the clock
// stands a minute later, so Dinner is added at LATER/0. How an expense is split syncs
// (issue 326): the money of an event carries the way the form had (SYNC-435.2), a group's
// first Invite records it (SYNC-436.1), and the way an expense has is the one its money
// gives (SYNC-391.2). The tests hand the app events of phone-b, as its sync will, and read
// what another phone would get from the records of the snapshot the phone would make now.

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

eachTestGetsAPhone('sync-split-events-');

/** T+120000 and T+180000 of the sync spec's scenarios: LATER is T+60000. */
const T120 = LATER + MINUTE;
const T180 = LATER + 2 * MINUTE;

/** What the alert says when the form has items to store and the event would be too large (SYNC-27.3). */
const ITEMS_TOO_LARGE = [
  'Unable to Save Expense',
  'This expense is too large to sync. Shorten the item names, title or note, or remove some items, and try again.',
];

type Ids = Awaited<ReturnType<typeof members>>;
type Unit = { value: { split?: unknown }; stamp: unknown } | undefined;

/** What is left over shared equally by everyone, as a money unit's split writes it. */
const EVERYONE = { kind: 'equally', participants: [] };

/** A row of a money unit's split: for the members named, or for everyone when none is. */
const row = (
  amountMinor: number,
  participants: string[],
  name: string | null = null,
) => ({ amountMinor, participants, name });

/** The split a money unit carries for a way By percentage between `between`, in that order. */
const byPercentage = (ids: Ids, values: number[], between: string[]) => ({
  way: 'percentage',
  participants: between.map((name) => ids[name]),
  rows: [],
  rest: {
    kind: 'percentage',
    percentages: between.map((name, index) => ({
      participant: ids[name],
      percentage: values[index],
    })),
  },
});

/** The units of the expense with this ID in the snapshot the phone would make of Brisbane now. */
async function keptUnits(id: string) {
  const records = await snapshotRecords(
    appDatabase(),
    await groupId('Brisbane'),
  );
  const record = records.find((each) => each.id === id);
  return (record?.units ?? {}) as Record<string, Unit>;
}

/** The split the money of the expense with this ID carries in that snapshot. */
const keptSplit = async (id: string) =>
  (await keptUnits(id)).money?.value.split;

/** "Dinner 的品項", between Blake, Taylor and Casey of Brisbane. */
async function dinnerItems() {
  const ids = await members('Brisbane');
  return {
    way: 'item',
    participants: [ids.Blake, ids.Taylor, ids.Casey],
    rows: [row(4001, [], 'Pizza'), row(6000, [], 'Drinks')],
    rest: EVERYONE,
  };
}

/** "帶著品項的事件": phone-b gives Dinner's money, otherwise as it was added, its items, at T+120000. */
const itemsEvent = async (id: string) =>
  changed(
    'expense',
    id,
    at(T120),
    { money: { ...(await moneyOf(10001)), split: await dinnerItems() } },
    { money: stamped(0) },
  );

/** Brisbane is a shared ledger with Dinner, added at LATER/0 and split evenly between Blake, Taylor and Casey. */
async function withDinner() {
  const app = await startShared();
  const brisbane = await groupId('Brisbane');
  await addDinner();
  return { app, brisbane, dinner: await expenseTitled('Dinner') };
}

/** As withDinner, and phone-b's event has given Dinner's money its items. */
async function withDinnerItems() {
  const setup = await withDinner();
  await receive(setup.brisbane, await itemsEvent(setup.dinner.id));
  return setup;
}

/**
 * Phone-b's first event of Lunch reaches the app: 30.00 that Casey pays, with these
 * shares for Taylor and Casey, and this split in its money when one is given.
 */
async function haveLunchWith(shares: [number, number], split?: unknown) {
  const brisbane = await groupId('Brisbane');
  const ids = await members('Brisbane');
  const units = await lunchUnits();
  const money = {
    ...units.money,
    shares: [
      { participant: ids.Taylor, amountMinor: shares[0] },
      { participant: ids.Casey, amountMinor: shares[1] },
    ],
    ...(split ? { split } : {}),
  };
  await receive(
    brisbane,
    created('expense', LUNCH, LUNCH_STAMP, { ...units, money }),
  );
  return { brisbane, ids, money };
}

/** The lines of the expense's details, opened from Brisbane's screen; goes back afterwards. */
async function detailsOf(title: string) {
  await openFromGroup('Brisbane', title);
  const lines = detailLinesOn('Groups');
  await goBackFrom('Expense');
  return lines;
}

/** The details' lines from HOW IT WAS SPLIT up to Group; empty when the details have no such block. */
function howItWasSplit(lines: string[]) {
  const from = lines.indexOf('HOW IT WAS SPLIT');
  return from < 0 ? [] : lines.slice(from + 1, lines.indexOf('Group', from));
}

/** The shares the form's RESULT block shows, top to bottom. */
const resultShares = () =>
  (resultLines() ?? []).filter((_, index) => index % 3 === 1);

/** The units the one event in `events` carries. */
function unitsOfOnly(events: unknown[]) {
  expect(events).toHaveLength(1);
  return (
    events[0] as {
      units: Record<string, { value: { split?: unknown }; base?: unknown }>;
    }
  ).units;
}

// SYNC-391.2: the way an expense has is the one its money gives

test('[SYNC-391.2] [LEDGER-287.5] an expense another phone added By percentage has that way here: the details name it with each percentage, and Edit Expense opens with them', async () => {
  await startShared();
  const ids = await members('Brisbane');
  const split = byPercentage(ids, [70, 30], ['Taylor', 'Casey']);

  await haveLunchWith([2100, 900], split);

  expect(await refused()).toEqual([]);
  expect(howItWasSplit(await detailsOf('Lunch'))).toEqual([
    'Split',
    'By percentage',
    YOU,
    '70%',
    'Casey',
    '30%',
  ]);
  await openEditExpense(LUNCH);
  expect(rowValue('Split')).toBe('By percentage');
  expect([YOU, 'Casey'].map(percentageText)).toEqual(['70', '30']);
  expect(await keptSplit(LUNCH)).toEqual(split);
});

test('[SYNC-391.2] [LEDGER-288.3] the items another phone wrote are the expense’s items here: their names, amounts and people on the details and in Edit Expense, and nothing left over', async () => {
  const { dinner } = await withDinnerItems();

  const how = howItWasSplit(await detailsOf('Dinner'));
  expect(how).toEqual([
    'Split',
    'By item',
    'Pizza',
    'Everyone',
    '$40.01',
    'Drinks',
    'Everyone',
    '$60.00',
  ]);
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By item');
  expect(itemTexts()).toEqual([
    ['Pizza', '40.01'],
    ['Drinks', '60.00'],
  ]);
  expect(itemsFor()).toEqual(['Everyone', 'Everyone']);
});

test('[SYNC-391.2] [SYNC-435.2] amounts another phone wrote, and the people it left the rest to, are what Edit Expense opens with and the details show', async () => {
  const { brisbane, dinner } = await withDinner();
  const ids = await members('Brisbane');
  const money = {
    ...(await moneyOf(10001)),
    shares: [
      { participant: ids.Blake, amountMinor: 2000 },
      { participant: ids.Taylor, amountMinor: 4001 },
      { participant: ids.Casey, amountMinor: 4000 },
    ],
    split: {
      way: 'amount',
      participants: [ids.Blake, ids.Taylor, ids.Casey],
      rows: [row(2000, [ids.Blake])],
      rest: { kind: 'equally', participants: [ids.Taylor, ids.Casey] },
    },
  };

  await receive(
    brisbane,
    changed('expense', dinner.id, at(T120), { money }, { money: stamped(0) }),
  );

  expect(await refused()).toEqual([]);
  expect(howItWasSplit(await detailsOf('Dinner'))).toEqual([
    'Split',
    'By amount',
    'Blake',
    '$20.00',
    'Left over $80.01',
    'Shared equally',
    'Between',
    `${YOU}, Casey`,
  ]);
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By amount');
  expect(['Blake', YOU, 'Casey'].map(amountText)).toEqual(['20.00', '', '']);
  expect(leftOver()).toBe('Left over $80.01, Shared equally');
  expect(rowValue('Between')).toBe('2 people');
});

test('[SYNC-391.2] shows the split it received beside the shares it received, though the split does not give those shares', async () => {
  await startShared();
  const ids = await members('Brisbane');

  await haveLunchWith(
    [1000, 2000],
    byPercentage(ids, [50, 50], ['Taylor', 'Casey']),
  );

  const lines = await detailsOf('Lunch');
  expect(lines).toEqual(expect.arrayContaining(['$10.00', '$20.00']));
  expect(howItWasSplit(lines)).toEqual([
    'Split',
    'By percentage',
    YOU,
    '50%',
    'Casey',
    '50%',
  ]);
  expect((await storedExpenses())[0].shares.map((s) => s.amountMinor)).toEqual([
    1000, 2000,
  ]);
});

test('[LEDGER-284.6] [SYNC-391.2] [SYNC-23.6] Edit Expense shows the shares it received while no amount or split field is changed, though its percentages do not give them, and a save of the title writes only the title', async () => {
  await startShared();
  const ids = await members('Brisbane');
  const split = byPercentage(ids, [50, 50], ['Taylor', 'Casey']);
  await haveLunchWith([1000, 2000], split);

  await openEditExpense(LUNCH);
  expect(rowValue('Split')).toBe('By percentage');
  expect([YOU, 'Casey'].map(percentageText)).toEqual(['50', '50']);
  expect(resultShares()).toEqual(['$10.00', '$20.00']);

  // A percentage that changes works the shares out from the form; back at 50 and 50
  // they are the stored ones again.
  await fillPercentages([YOU, '60'], ['Casey', '40']);
  expect(resultShares()).toEqual(['$18.00', '$12.00']);
  await fillPercentages([YOU, '50'], ['Casey', '50']);
  expect(resultShares()).toEqual(['$10.00', '$20.00']);

  const events = await eventsOf(async () => {
    await fillForm({ title: 'Brunch' });
    await press('Save');
    await expectFormClosed();
  });

  expect(Object.keys(unitsOfOnly(events))).toEqual(['title']);
  expect((await storedExpenses())[0].shares.map((s) => s.amountMinor)).toEqual([
    1000, 2000,
  ]);
  expect(await keptSplit(LUNCH)).toEqual(split);
});

test('[LEDGER-284.6] [SYNC-391.2] Edit Expense works the shares out from the form when only the discount changes, though the items and the discount it received do not give the shares it received, and saves both together', async () => {
  await startShared();
  const ids = await members('Brisbane');
  const split = {
    way: 'item',
    participants: [ids.Taylor, ids.Casey],
    rows: [row(1000, [ids.Taylor]), row(2000, [ids.Casey])],
    rest: EVERYONE,
    discountMinor: 1500,
  };
  await haveLunchWith([600, 2400], split);
  await openEditExpense(LUNCH);
  expect(discountText()).toBe('15.00');
  expect(resultShares()).toEqual(['$6.00', '$24.00']);

  await fillDiscount('10');
  expect(resultShares()).toEqual(['$11.67', '$18.33']);
  await fillDiscount('15');
  expect(resultShares()).toEqual(['$6.00', '$24.00']);

  await fillDiscount('10');
  const events = await eventsOf(async () => {
    await press('Save');
    await expectFormClosed();
  });
  expect(unitsOfOnly(events).money.value).toMatchObject({
    shares: [
      { participant: ids.Taylor, amountMinor: 1167 },
      { participant: ids.Casey, amountMinor: 1833 },
    ],
    split: { ...split, discountMinor: 1000 },
  });
});

test('[LEDGER-284.6] [SYNC-23.6] a save that changes who paid keeps the shares it received beside their split, and one that changes the amount works the shares out from the form', async () => {
  await startShared();
  const ids = await members('Brisbane');
  const split = byPercentage(ids, [50, 50], ['Taylor', 'Casey']);
  await haveLunchWith([1000, 2000], split);

  const payer = await eventsOf(() => editWith(LUNCH, () => choosePayer(YOU)));

  expect(unitsOfOnly(payer).money.value).toMatchObject({
    payments: [{ participant: ids.Taylor, amountMinor: 3000 }],
    shares: [
      { participant: ids.Taylor, amountMinor: 1000 },
      { participant: ids.Casey, amountMinor: 2000 },
    ],
    split,
  });

  await openEditExpense(LUNCH);
  await fillForm({ amount: '40' });
  expect(resultShares()).toEqual(['$20.00', '$20.00']);
  const amount = await eventsOf(async () => {
    await press('Save');
    await expectFormClosed();
  });

  expect(unitsOfOnly(amount).money.value).toMatchObject({
    amountMinor: 4000,
    shares: [
      { participant: ids.Taylor, amountMinor: 2000 },
      { participant: ids.Casey, amountMinor: 2000 },
    ],
    split,
  });
  expect((await storedExpenses())[0].shares.map((s) => s.amountMinor)).toEqual([
    2000, 2000,
  ]);
});

test('[SYNC-391.2] [LEDGER-288.3] has no item left once a later event sets the money with no split: the even shares it brings are split Equally', async () => {
  const { brisbane, dinner } = await withDinnerItems();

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

  expect(howItWasSplit(await detailsOf('Dinner'))).toEqual([
    'Split',
    'Equally',
  ]);
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('Equally');
  await chooseWay('By item');
  expect(itemCount()).toBe(0);
});

test('[SYNC-391.2] [LEDGER-120.1] an event that changes only the split to items shows them on details that are open, and moves the expense to the top of Recently Edited', async () => {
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
  await openFromGroup('Brisbane', 'Dinner');
  expect(detailLinesOn('Groups')).not.toContain('Pizza');

  await receive(brisbane, await itemsEvent(dinner.id));

  await waitFor(() =>
    expect(detailLinesOn('Groups')).toEqual(
      expect.arrayContaining(['By item', 'Pizza', 'Drinks']),
    ),
  );
  await goBackFrom('Expense');
  expect(groupCardTitles('Brisbane')).toEqual(['Dinner', 'Taxi']);
  expect((await keptUnits(dinner.id)).money?.stamp).toEqual(at(T120));
});

test('[SYNC-391.2] [SYNC-351.1] the items come back when this phone’s own change that took them off is not applied', async () => {
  const { brisbane, dinner } = await withDinnerItems();
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By item');
  await chooseWay('Equally');
  await press('Save');
  await expectFormClosed();
  expect(await keptSplit(dinner.id)).toBeUndefined();

  await refuseOwn(brisbane);

  await waitFor(async () =>
    expect((await keptUnits(dinner.id)).money).toEqual({
      value: { ...(await moneyOf(10001)), split: await dinnerItems() },
      stamp: at(T120),
    }),
  );
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By item');
  expect(itemTexts()).toEqual([
    ['Pizza', '40.01'],
    ['Drinks', '60.00'],
  ]);
});

test('[SYNC-391.2] an expense whose record holds items from the app that did not show them, and no way of the phone’s own, opens By item once this app starts, with no sync', async () => {
  const { app, dinner } = await withDinnerItems();
  // What the app that did not sync splits left: the record's money with its split, and
  // nothing in the phone's own tables for the way.
  await appDatabase().run('DELETE FROM expense_splits WHERE expenseId = ?', [
    dinner.id,
  ]);
  await appDatabase().run(
    'DELETE FROM expense_splits_by_amount WHERE expenseId = ?',
    [dinner.id],
  );

  await restart(app);

  expect(howItWasSplit(await detailsOf('Dinner')).slice(0, 3)).toEqual([
    'Split',
    'By item',
    'Pizza',
  ]);
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By item');
  expect(itemTexts()).toEqual([
    ['Pizza', '40.01'],
    ['Drinks', '60.00'],
  ]);
});

// SYNC-435.2: which splits are this app's

/** Each a split of valid structure for Lunch, between Taylor and Casey, that this app does not write. */
const NOT_THIS_APPS: [string, (ids: Ids) => unknown][] = [
  [
    'its way is Equally',
    (ids) => ({
      way: 'equally',
      participants: [ids.Taylor, ids.Casey],
      rows: [],
      rest: EVERYONE,
    }),
  ],
  [
    'its people are in another order than the shares',
    (ids) => byPercentage(ids, [50, 50], ['Casey', 'Taylor']),
  ],
  [
    'its people are not all of the shares',
    (ids) => byPercentage(ids, [100], ['Taylor']),
  ],
  [
    'a row By amount is 0',
    (ids) => ({
      way: 'amount',
      participants: [ids.Taylor, ids.Casey],
      rows: [row(0, [ids.Taylor])],
      rest: EVERYONE,
    }),
  ],
  [
    'it has 101 items',
    (ids) => ({
      way: 'item',
      participants: [ids.Taylor, ids.Casey],
      rows: Array.from({ length: 101 }, () => row(1, [])),
      rest: EVERYONE,
    }),
  ],
  [
    'an item has no name and an amount of 0',
    (ids) => ({
      way: 'item',
      participants: [ids.Taylor, ids.Casey],
      rows: [row(0, [ids.Taylor])],
      rest: EVERYONE,
    }),
  ],
  [
    'an item’s name has a space before and after it',
    (ids) => ({
      way: 'item',
      participants: [ids.Taylor, ids.Casey],
      rows: [row(1000, [ids.Taylor], ' Wine ')],
      rest: EVERYONE,
    }),
  ],
  [
    'its amounts leave nothing and the rest is in proportion',
    (ids) => ({
      way: 'amount',
      participants: [ids.Taylor, ids.Casey],
      rows: [row(1000, [ids.Taylor]), row(2000, [ids.Casey])],
      rest: { kind: 'proportional' },
    }),
  ],
  [
    'its items less their discount leave nothing and the rest is in proportion',
    (ids) => ({
      way: 'item',
      participants: [ids.Taylor, ids.Casey],
      rows: [row(1000, [ids.Taylor]), row(2500, [ids.Casey])],
      rest: { kind: 'proportional' },
      discountMinor: 500,
    }),
  ],
];

test.each(NOT_THIS_APPS)(
  '[SYNC-435.2] [SYNC-391.2] applies money whose split this app does not write, because %s, and keeps the split in the record, but the expense has no way from it',
  async (_, splitOf) => {
    await startShared();
    const split = splitOf(await members('Brisbane'));

    await haveLunchWith([1000, 2000], split);

    expect(await refused()).toEqual([]);
    expect(await keptSplit(LUNCH)).toEqual(split);
    expect(await detailsOf('Lunch')).not.toContain('HOW IT WAS SPLIT');
    await openEditExpense(LUNCH);
    expect(rowValue('Split')).toBe('not selected');
  },
);

test('[SYNC-435.2] [LEDGER-287.5] even shares whose money carries a split this app does not write are split Equally, as with no split', async () => {
  await startShared();
  const ids = await members('Brisbane');

  await haveLunchWith([1500, 1500], NOT_THIS_APPS[0][1](ids));

  expect(howItWasSplit(await detailsOf('Lunch'))).toEqual(['Split', 'Equally']);
  await openEditExpense(LUNCH);
  expect(rowValue('Split')).toBe('Equally');
});

test.each([
  [
    '100 items',
    (ids: Ids) => ({
      way: 'item',
      participants: [ids.Taylor, ids.Casey],
      rows: Array.from({ length: 100 }, () => row(1, [])),
      rest: EVERYONE,
    }),
    100,
  ],
  [
    'a named item of 0',
    (ids: Ids) => ({
      way: 'item',
      participants: [ids.Taylor, ids.Casey],
      rows: [row(0, [], 'Bread')],
      rest: EVERYONE,
    }),
    1,
  ],
  [
    'an item whose name has a space inside it',
    (ids: Ids) => ({
      way: 'item',
      participants: [ids.Taylor, ids.Casey],
      rows: [row(1000, [ids.Taylor], 'Red wine')],
      rest: EVERYONE,
    }),
    1,
  ],
])(
  '[SYNC-435.2] [SYNC-391.2] a split with %s is one this app writes: Edit Expense opens By item with every item',
  async (_, splitOf, items) => {
    await startShared();

    await haveLunchWith([1000, 2000], splitOf(await members('Brisbane')));

    expect(await refused()).toEqual([]);
    await openEditExpense(LUNCH);
    expect(rowValue('Split')).toBe('By item');
    expect(itemCount()).toBe(items);
  },
);

test('[SYNC-435.2] [SYNC-22.4] writes the items in the form’s order, each with its people in the order of the shares, a named item of 0 too and no item left empty, and the rest in proportion', async () => {
  await startShared();
  const ids = await members('Brisbane');

  const events = await eventsOf(() =>
    addGroupExpense({
      group: 'Brisbane',
      payer: 'Casey',
      sharers: ['Blake', YOU, 'Casey'],
      items: [
        { name: 'Wine', amount: '30.01', for: [YOU, 'Blake'] },
        { amount: '12' },
        { name: 'Bread' },
        {},
      ],
      leftOver: 'In proportion',
    }),
  );

  expect(unitsOfOnly(events).money.value.split).toEqual({
    way: 'item',
    participants: [ids.Blake, ids.Taylor, ids.Casey],
    rows: [
      row(3001, [ids.Blake, ids.Taylor], 'Wine'),
      row(1200, []),
      row(0, [], 'Bread'),
    ],
    rest: { kind: 'proportional' },
  });
});

test.each([
  ['20', { discountMinor: 2000 }],
  ['', {}],
  ['0', {}],
])(
  '[SYNC-435.2] [SYNC-565.1] [SYNC-22.4] writes the discount beside the items, and none for one of 0, with %p in Discount',
  async (discount, written) => {
    await startShared();
    const ids = await members('Brisbane');

    const events = await eventsOf(() =>
      addGroupExpense({
        group: 'Brisbane',
        payer: 'Casey',
        sharers: ['Blake', YOU, 'Casey'],
        items: [
          { name: 'Wine', amount: '25', for: [YOU, 'Blake'] },
          { name: 'Steak', amount: '70' },
        ],
        discount,
      }),
    );

    expect(unitsOfOnly(events).money.value.split).toEqual({
      way: 'item',
      participants: [ids.Blake, ids.Taylor, ids.Casey],
      rows: [
        row(2500, [ids.Blake, ids.Taylor], 'Wine'),
        row(7000, [], 'Steak'),
      ],
      rest: EVERYONE,
      ...written,
    });
  },
);

test('[SYNC-435.2] [SYNC-22.4] writes the rest as shared equally by everyone once the items less the discount leave nothing, though In proportion was chosen', async () => {
  await startShared();
  const ids = await members('Brisbane');

  const events = await eventsOf(async () => {
    await openNewExpense();
    await fillGroupExpense({
      group: 'Brisbane',
      payer: 'Casey',
      sharers: [YOU, 'Casey'],
      items: [{ name: 'Wine', amount: '70.01' }],
      leftOver: 'In proportion',
    });
    await addItems([YOU, 'Casey'], { name: 'Steak', amount: '50' });
    await fillDiscount('20');
    await press('Add');
    await expectFormClosed();
  });

  expect(unitsOfOnly(events).money.value.split).toEqual({
    way: 'item',
    participants: [ids.Taylor, ids.Casey],
    rows: [row(7001, [], 'Wine'), row(5000, [], 'Steak')],
    rest: EVERYONE,
    discountMinor: 2000,
  });
});

test('[SYNC-435.2] [SYNC-22.4] writes how the rest is split when the items come to the whole amount and only the discount leaves some of it', async () => {
  await startShared();
  const ids = await members('Brisbane');

  const events = await eventsOf(() =>
    addGroupExpense({
      group: 'Brisbane',
      payer: 'Casey',
      sharers: [YOU, 'Casey'],
      items: [
        { name: 'Wine', amount: '70.01' },
        { name: 'Steak', amount: '30', for: ['Casey'] },
      ],
      discount: '20',
      leftOver: 'In proportion',
    }),
  );

  expect(unitsOfOnly(events).money.value.split).toEqual({
    way: 'item',
    participants: [ids.Taylor, ids.Casey],
    rows: [row(7001, [], 'Wine'), row(3000, [ids.Casey], 'Steak')],
    rest: { kind: 'proportional' },
    discountMinor: 2000,
  });
});

test('[SYNC-435.2] [SYNC-391.2] [LEDGER-613.2] the discount another phone wrote is the expense’s here, on the details and in Edit Expense, and stays in the record when a save changes only the title', async () => {
  await startShared();
  const ids = await members('Brisbane');
  const split = {
    way: 'item',
    participants: [ids.Taylor, ids.Casey],
    rows: [row(1000, [ids.Taylor]), row(2000, [ids.Casey])],
    // The items alone come to the whole amount: what Casey pays for is there by the discount.
    rest: { kind: 'equally', participants: [ids.Casey] },
    discountMinor: 1500,
  };

  await haveLunchWith([500, 2500], split);

  expect(await refused()).toEqual([]);
  expect(howItWasSplit(await detailsOf('Lunch'))).toEqual([
    'Split',
    'By item',
    'Item 1',
    YOU,
    '$10.00',
    'Item 2',
    'Casey',
    '$20.00',
    'Discount',
    '-$15.00',
    'Left over $15.00',
    'Shared equally',
    'Between',
    'Casey',
  ]);
  await openEditExpense(LUNCH);
  expect(rowValue('Split')).toBe('By item');
  expect(itemTexts()).toEqual([
    ['', '10.00'],
    ['', '20.00'],
  ]);
  expect(discountText()).toBe('15.00');
  expect(leftOver()).toBe('Left over $15.00, Shared equally');
  expect(rowValue('Between')).toBe('1 person');
  expect(resultShares()).toEqual(['$5.00', '$25.00']);

  const events = await eventsOf(async () => {
    await fillForm({ title: 'Brunch' });
    await press('Save');
    await expectFormClosed();
  });
  expect(Object.keys(unitsOfOnly(events))).toEqual(['title']);
  expect(await keptSplit(LUNCH)).toEqual(split);
});

test('[SYNC-435.2] [SYNC-22.4] writes a row for each amount typed, none for a sharer with no amount, and the people who share the rest; a percentage of 0 is written too', async () => {
  await startShared();
  const ids = await members('Brisbane');

  const amounts = await eventsOf(() =>
    addGroupExpense({
      group: 'Brisbane',
      payer: 'Casey',
      sharers: [YOU, 'Casey', 'Blake'],
      amounts: ['20', '10', ''],
      leftOver: { between: ['Casey', 'Blake'] },
    }),
  );
  const percentages = await eventsOf(() =>
    addGroupExpense({
      group: 'Brisbane',
      payer: 'Casey',
      sharers: [YOU, 'Casey'],
      title: 'Taxi',
      percentages: ['100', '0'],
    }),
  );

  expect(unitsOfOnly(amounts).money.value.split).toEqual({
    way: 'amount',
    participants: [ids.Taylor, ids.Casey, ids.Blake],
    rows: [row(2000, [ids.Taylor]), row(1000, [ids.Casey])],
    rest: { kind: 'equally', participants: [ids.Casey, ids.Blake] },
  });
  expect(unitsOfOnly(percentages).money.value).toMatchObject({
    shares: [
      { participant: ids.Taylor, amountMinor: 10001 },
      { participant: ids.Casey, amountMinor: 0 },
    ],
    split: byPercentage(ids, [100, 0], ['Taylor', 'Casey']),
  });
});

test('[SYNC-22.4] [SYNC-435.2] a personal expense that becomes the shared ledger’s By item is written with its item and its shares', async () => {
  await startShared();
  const ids = await members('Brisbane');
  await addExpense({ amount: '10.00' });
  const coffee = await expenseTitled('Coffee run');

  const events = await eventsOf(() =>
    editWith(coffee.id, async () => {
      await chooseGroup('Brisbane');
      await choosePayer(YOU);
      await chooseSharers(YOU, 'Casey');
      await chooseWay('By item');
      await addItems([YOU, 'Casey'], {
        name: 'Latte',
        amount: '6',
        for: ['Casey'],
      });
    }),
  );

  const { money } = unitsOfOnly(events);
  expect(money.base).toBeUndefined();
  expect(money.value).toMatchObject({
    shares: [
      { participant: ids.Taylor, amountMinor: 200 },
      { participant: ids.Casey, amountMinor: 800 },
    ],
    split: {
      way: 'item',
      participants: [ids.Taylor, ids.Casey],
      rows: [row(600, [ids.Casey], 'Latte')],
      rest: EVERYONE,
    },
  });
});

/** Adds the personal expense Harbour Deli, 8.25, with two items and a discount, and gives its ID. */
async function addPersonalWithItems() {
  await openNewExpense();
  await fillForm({ amount: '8.25', title: 'Harbour Deli' });
  await chooseGroup('Brisbane');
  await chooseWay('By item');
  await addItems(
    [YOU, 'Casey', 'Blake'],
    { name: 'Soup', amount: '6.50' },
    { name: 'Rye Bread', amount: '3' },
  );
  await fillDiscount('2');
  await setSplit(false);
  await press('Add');
  await expectFormClosed();
  return (await expenseTitled('Harbour Deli')).id;
}

test('[LEDGER-637.1] [SYNC-22.4] [SYNC-435.2] a personal expense with items is in no event, and once it is the shared ledger’s with another split, neither its event nor the phone has anything of them', async () => {
  await startShared();
  let id = '';
  expect(
    await eventsOf(async () => {
      id = await addPersonalWithItems();
    }),
  ).toEqual([]);
  expect(JSON.stringify(everything())).toContain('Rye Bread');

  const events = await eventsOf(() =>
    editWith(id, () => chooseGroup('Brisbane')),
  );

  expect(unitsOfOnly(events).money.value).not.toHaveProperty('split');
  expect(JSON.stringify(events)).toContain('Harbour Deli');
  for (const text of ['Soup', 'Rye Bread', 'discount']) {
    expect(JSON.stringify(events)).not.toContain(text);
  }
  for (const text of ['Soup', 'Rye Bread'])
    expect(JSON.stringify(everything())).not.toContain(text);
});

test('[LEDGER-637.1] [SYNC-22.4] [SYNC-435.2] a personal expense’s items and discount are in its event once it is the shared ledger’s By item', async () => {
  await startShared();
  const id = await addPersonalWithItems();

  const events = await eventsOf(() =>
    editWith(id, async () => {
      await chooseGroup('Brisbane');
      await chooseWay('By item');
      expect(itemTexts()).toEqual([
        ['Soup', '6.50'],
        ['Rye Bread', '3.00'],
      ]);
      expect(discountText()).toBe('2.00');
    }),
  );

  expect(unitsOfOnly(events).money.value).toMatchObject({
    amountMinor: 825,
    split: {
      way: 'item',
      rows: [row(650, [], 'Soup'), row(300, [], 'Rye Bread')],
      rest: EVERYONE,
      discountMinor: 200,
    },
  });
});

// SYNC-23.6: a save of an expense whose money carries no split, or one this app does not write

test.each([
  ['are no even split', [1000, 2000] as [number, number], 'not selected'],
  ['are an even split', [1500, 1500] as [number, number], 'Equally'],
])(
  '[SYNC-23.6] [LEDGER-56.8] a save that changes only the title of an expense with no split, whose shares %s, writes only the title: it gives the money no split and leaves its stamp',
  async (_, shares, way) => {
    await startShared();
    await haveLunchWith(shares);
    await openEditExpense(LUNCH);
    expect(rowValue('Split')).toBe(way);

    const events = await eventsOf(async () => {
      await fillForm({ title: 'Brunch' });
      await press('Save');
      await expectFormClosed();
    });

    expect(Object.keys(unitsOfOnly(events))).toEqual(['title']);
    const { money } = await keptUnits(LUNCH);
    expect(money?.stamp).toEqual(LUNCH_STAMP);
    expect(money?.value.split).toBeUndefined();
  },
);

test.each([
  ['are no even split', [1000, 2000] as [number, number]],
  ['are an even split', [1500, 1500] as [number, number]],
])(
  '[SYNC-23.6] [SYNC-435.2] a save that changes only who paid for an expense with no split, whose shares %s, writes the money with the same shares and no split',
  async (_, shares) => {
    await startShared();
    const { ids, money } = await haveLunchWith(shares);

    const events = await eventsOf(() =>
      editWith(LUNCH, () => choosePayer(YOU)),
    );

    expect(unitsOfOnly(events)).toEqual({
      money: {
        value: {
          ...money,
          payments: [{ participant: ids.Taylor, amountMinor: 3000 }],
        },
        base: LUNCH_STAMP,
      },
    });
  },
);

test('[SYNC-23.6] [SYNC-435.2] a save leaves a split this app does not write in the record while it changes only the title, and writes the money without it once it changes who paid', async () => {
  const { brisbane, dinner } = await withDinner();
  const ids = await members('Brisbane');
  const explicit = {
    way: 'equally',
    participants: [ids.Blake, ids.Taylor, ids.Casey],
    rows: [],
    rest: EVERYONE,
  };
  await receive(
    brisbane,
    changed(
      'expense',
      dinner.id,
      at(T120),
      { money: { ...(await moneyOf(10001)), split: explicit } },
      { money: stamped(0) },
    ),
  );

  const title = await eventsOf(() =>
    editWith(dinner.id, () => fillForm({ title: 'Supper' })),
  );
  expect(Object.keys(unitsOfOnly(title))).toEqual(['title']);
  expect(await keptSplit(dinner.id)).toEqual(explicit);

  const payer = await eventsOf(() =>
    editWith(dinner.id, () => choosePayer(YOU)),
  );
  expect(unitsOfOnly(payer)).toEqual({
    money: {
      value: await moneyOf(10001, { payer: 'Taylor' }),
      base: at(T120),
    },
  });
});

test('[SYNC-23.6] [SYNC-14.2] a save that changes the way while another phone’s split arrived with the form open writes the form’s money and way, based on the stamp the money had when the form opened', async () => {
  const { brisbane, dinner } = await withDinner();
  const ids = await members('Brisbane');
  await openEditExpense(dinner.id);
  await receive(brisbane, await itemsEvent(dinner.id));

  const events = await eventsOf(async () => {
    await chooseWay('By percentage');
    await fillPercentages(['Blake', '50'], [YOU, '25'], ['Casey', '25']);
    await press('Save');
    await expectFormClosed();
  });

  expect(unitsOfOnly(events)).toEqual({
    money: {
      value: {
        ...(await moneyOf(10001)),
        shares: [
          { participant: ids.Blake, amountMinor: 5001 },
          { participant: ids.Taylor, amountMinor: 2500 },
          { participant: ids.Casey, amountMinor: 2500 },
        ],
        split: byPercentage(ids, [50, 25, 25], ['Blake', 'Taylor', 'Casey']),
      },
      base: stamped(0),
    },
  });
});

// SYNC-436.1: the ways a group has when it becomes a shared ledger

test('[SYNC-436.1] [SYNC-435.2] a group’s first Invite records each expense’s way in its money, under the stamp of its other units, and no split for one split Equally; it writes no event', async () => {
  await startWithGroups(BRISBANE);
  const sharers = [YOU, 'Casey', 'Blake'];
  const base = { group: 'Brisbane', payer: 'Casey', sharers };
  await addGroupExpense({ ...base, percentages: ['70', '30', '0'] });
  await addGroupExpense({
    ...base,
    title: 'Taxi',
    amounts: ['20', '', ''],
    leftOver: 'In proportion',
  });
  await addGroupExpense({
    ...base,
    title: 'Lunch',
    items: [{ name: 'Wine', amount: '30.01', for: [YOU, 'Casey'] }],
  });
  await addGroupExpense({ ...base, title: 'Coffee' });

  const events = await eventsOf(() => share('Brisbane'));

  expect(events).toEqual([]);
  const ids = await members('Brisbane');
  const participants = [ids.Taylor, ids.Casey, ids.Blake];
  const unitsOf = async (title: string) =>
    keptUnits((await expenseTitled(title)).id);
  const dinner = await unitsOf('Dinner');
  expect(dinner.money?.value.split).toEqual(
    byPercentage(ids, [70, 30, 0], ['Taylor', 'Casey', 'Blake']),
  );
  expect(dinner.money?.stamp).toEqual(dinner.title?.stamp);
  expect((await unitsOf('Taxi')).money?.value.split).toEqual({
    way: 'amount',
    participants,
    rows: [row(2000, [ids.Taylor])],
    rest: { kind: 'proportional' },
  });
  expect((await unitsOf('Lunch')).money?.value.split).toEqual({
    way: 'item',
    participants,
    rows: [row(3001, [ids.Taylor, ids.Casey], 'Wine')],
    rest: EVERYONE,
  });
  expect((await unitsOf('Coffee')).money?.value.split).toBeUndefined();
  await openEditExpense((await expenseTitled('Dinner')).id);
  expect(rowValue('Split')).toBe('By percentage');
  expect(sharers.map(percentageText)).toEqual(['70', '30', '0']);
});

test('[SYNC-436.1] [SYNC-435.2] a group’s first Invite records the discount of an expense split By item', async () => {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    items: [{ name: 'Wine', amount: '30.01', for: [YOU] }],
    discount: '20',
  });

  await share('Brisbane');

  const ids = await members('Brisbane');
  expect(await keptSplit((await expenseTitled('Dinner')).id)).toEqual({
    way: 'item',
    participants: [ids.Taylor, ids.Casey],
    rows: [row(3001, [ids.Taylor], 'Wine')],
    rest: EVERYONE,
    discountMinor: 2000,
  });
});

test('[SYNC-436.1] records the way of an expense in the trash too', async () => {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    percentages: ['70', '30'],
  });
  const dinner = await expenseTitled('Dinner');
  await showGroup('Brisbane');
  await deleteFromGroup('Brisbane', 'Dinner');

  await share('Brisbane');

  expect(await keptSplit(dinner.id)).toEqual(
    byPercentage(await members('Brisbane'), [70, 30], ['Taylor', 'Casey']),
  );
});

test('[SYNC-436.1] [SYNC-23.6] a save that changes only the title afterwards writes only the title', async () => {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    percentages: ['70', '30'],
  });
  const dinner = await expenseTitled('Dinner');
  await share('Brisbane');

  const events = await eventsOf(() =>
    editWith(dinner.id, () => fillForm({ title: 'Supper' })),
  );

  expect(Object.keys(unitsOfOnly(events))).toEqual(['title']);
});

// SYNC-27.3: an expense whose items make its event too large

/** New Expense is filled for Dinner in Brisbane, By item, with one item of 30.00 named `name`. */
async function fillDinnerWithItem(name: string | undefined, note?: string) {
  await openNewExpense();
  await fillGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    title: 'Dinner',
    amount: '100.01',
    note,
    items: [name === undefined ? {} : { name, amount: '30' }],
  });
}

test('[SYNC-27.3] saves nothing of an expense whose item’s name makes its event too large, says to shorten item names or remove items, and saves it once the name is shorter', async () => {
  await startShared();
  await fillDinnerWithItem('a'.repeat(70_000));

  await press('Add');

  await waitFor(() => expect(alertsShown()).toEqual([ITEMS_TOO_LARGE]));
  expect(formTitle()).toBe('New Expense');
  expect(itemTexts()).toEqual([['a'.repeat(70_000), '30']]);
  expect(await storedExpenses()).toEqual([]);
  expect(await unsent()).toEqual([]);

  await fillItem(1, { name: 'Wine' });
  await press('Add');
  await expectFormClosed();
  expect(await unsent()).toHaveLength(1);
});

test('[SYNC-27.3] names the items in the alert when the form has an item to store and it is the note that is too long', async () => {
  await startShared();
  await fillDinnerWithItem('Wine', 'a'.repeat(70_000));

  await press('Add');

  await waitFor(() => expect(alertsShown()).toEqual([ITEMS_TOO_LARGE]));
  expect(await unsent()).toEqual([]);
});

test('[SYNC-27.3] says to shorten the title or note when the form is By item with no item a save would store', async () => {
  await startShared();
  await fillDinnerWithItem(undefined, 'a'.repeat(70_000));

  await press('Add');

  await waitFor(() => expect(alertsShown()).toEqual([EXPENSE_TOO_LARGE]));
  expect(await unsent()).toEqual([]);
});

test('[SYNC-27.3] [SYNC-436.1] an item too long for an event is recorded when the group becomes a shared ledger, with no alert; a save of the title goes through, and a save of who paid is refused with the alert that names the items', async () => {
  await startWithGroups(BRISBANE);
  await fillDinnerWithItem('a'.repeat(70_000));
  await press('Add');
  await expectFormClosed();
  const dinner = await expenseTitled('Dinner');

  await share('Brisbane');

  expect(alertsShown()).toEqual([]);
  expect(await keptSplit(dinner.id)).toMatchObject({
    way: 'item',
    rows: [{ amountMinor: 3000, name: 'a'.repeat(70_000) }],
  });
  const title = await eventsOf(() =>
    editWith(dinner.id, () => fillForm({ title: 'Supper' })),
  );
  expect(Object.keys(unitsOfOnly(title))).toEqual(['title']);

  await openEditExpense(dinner.id);
  await choosePayer(YOU);
  const before = await unsent();
  await press('Save');

  await waitFor(() => expect(alertsShown()).toEqual([ITEMS_TOO_LARGE]));
  expect(formTitle()).toBe('Edit Expense');
  expect(await unsent()).toEqual(before);
});

/**
 * As withDinner, and this phone has saved Dinner's items itself, in Edit Expense: its own
 * tables hold the way, and its event gave the record's money the same items.
 */
async function withOwnDinnerItems() {
  const setup = await withDinner();
  await editWith(setup.dinner.id, async () => {
    await chooseWay('By item');
    await addItems(
      ['Blake', YOU, 'Casey'],
      { name: 'Pizza', amount: '40.01' },
      { name: 'Drinks', amount: '60' },
    );
  });
  expect(await keptSplit(setup.dinner.id)).toEqual(await dinnerItems());
  return setup;
}

// Two starting states: the items came from another phone, so the record's money alone gives
// the way; or this phone saved them, so its own tables hold the way too. A second save that
// wrote the event and left those tables as they were would pass the first and leave the
// old name here as a way never sent (SYNC-437.3).
test.each([
  ['another phone gave it', withDinnerItems],
  ['this phone saved itself', withOwnDinnerItems],
])(
  '[SYNC-27.3] [LEDGER-56.8] [SYNC-435.2] a save refused as too large after the amount and an item’s name changed leaves the way as it was, and a save once the amount is back and the note shorter stores the new name and sends it: items %s',
  async (_from, withItems) => {
    const { dinner } = await withItems();
    await openEditExpense(dinner.id);
    await fillForm({ amount: '110.01', note: 'a'.repeat(70_000) });
    await fillItem(1, { name: 'Pasta' });
    const before = await unsent();

    await press('Save');

    await waitFor(() => expect(alertsShown()).toEqual([ITEMS_TOO_LARGE]));
    expect(formTitle()).toBe('Edit Expense');
    expect(await unsent()).toEqual(before);
    expect(await keptSplit(dinner.id)).toEqual(await dinnerItems());

    const events = await eventsOf(async () => {
      await fillForm({ amount: '100.01', note: '' });
      await press('Save');
      await expectFormClosed();
    });

    const items = await dinnerItems();
    const renamed = {
      ...items,
      rows: [row(4001, [], 'Pasta'), row(6000, [], 'Drinks')],
    };
    // The note the refused save typed is not sent with it (SYNC-23.6).
    expect(Object.keys(unitsOfOnly(events))).toEqual(['money']);
    expect(unitsOfOnly(events).money.value.split).toEqual(renamed);
    expect(await keptSplit(dinner.id)).toEqual(renamed);
    await openEditExpense(dinner.id);
    expect(itemTexts()).toEqual([
      ['Pasta', '40.01'],
      ['Drinks', '60.00'],
    ]);
    await press('Cancel');
    await expectFormClosed();
    expect(howItWasSplit(await detailsOf('Dinner')).slice(0, 3)).toEqual([
      'Split',
      'By item',
      'Pasta',
    ]);
  },
);

// LEDGER-284.6: what a save would not store does not work the received shares out again

test('[LEDGER-284.6] keeps the shares it received when another way’s field is typed in, or an item added there, and the opened way chosen again; a save of the title then keeps them', async () => {
  await startShared();
  const ids = await members('Brisbane');
  await haveLunchWith(
    [1000, 2000],
    byPercentage(ids, [50, 50], ['Taylor', 'Casey']),
  );
  await openEditExpense(LUNCH);

  await chooseWay('By amount');
  await fillAmount(YOU, '10');
  await chooseWay('By percentage');
  expect(resultShares()).toEqual(['$10.00', '$20.00']);

  await chooseWay('By item');
  await addItem();
  await chooseWay('By percentage');
  expect(resultShares()).toEqual(['$10.00', '$20.00']);

  await fillForm({ title: 'Brunch' });
  await press('Save');
  await expectFormClosed();
  expect((await storedExpenses())[0].shares.map((s) => s.amountMinor)).toEqual([
    1000, 2000,
  ]);
});

test('[LEDGER-284.6] [LEDGER-59.6] keeps the shares it received when an item is added and left empty, and works them out once that item has a name', async () => {
  await startShared();
  const ids = await members('Brisbane');
  await haveLunchWith([1000, 2000], {
    way: 'item',
    participants: [ids.Taylor, ids.Casey],
    rows: [row(3000, [], 'Pizza')],
    rest: EVERYONE,
  });
  await openEditExpense(LUNCH);
  expect(resultShares()).toEqual(['$10.00', '$20.00']);

  await addItem();

  expect(itemCount()).toBe(2);
  expect(resultShares()).toEqual(['$10.00', '$20.00']);
  expect(formButton('Save').disabled).toBe(true);

  await fillItem(2, { name: 'Wine' });
  expect(resultShares()).toEqual(['$15.00', '$15.00']);
});

test('[LEDGER-284.6] keeps the shares it received when another Left over way is filled in and the opened one chosen again', async () => {
  await startShared();
  const ids = await members('Brisbane');
  await haveLunchWith([1000, 2000], {
    way: 'amount',
    participants: [ids.Taylor, ids.Casey],
    rows: [row(1000, [ids.Taylor])],
    rest: EVERYONE,
  });
  await openEditExpense(LUNCH);
  expect(leftOver()).toBe('Left over $20.00, Shared equally');
  expect(resultShares()).toEqual(['$10.00', '$20.00']);

  await chooseLeftOver('By percentage');
  await fillLeftOverPercentages([YOU, '50'], ['Casey', '50']);
  expect(resultShares()).toEqual(['$20.00', '$10.00']);

  await chooseLeftOver('Shared equally');
  expect(resultShares()).toEqual(['$10.00', '$20.00']);
});

test('[LEDGER-284.6] keeps the shares it received when the Left over row comes and goes, whatever Left over way was chosen while it showed; a save of the title then keeps them', async () => {
  await startShared();
  const ids = await members('Brisbane');
  await haveLunchWith([1000, 2000], {
    way: 'amount',
    participants: [ids.Taylor, ids.Casey],
    rows: [row(2000, [ids.Taylor]), row(1000, [ids.Casey])],
    rest: EVERYONE,
  });
  await openEditExpense(LUNCH);
  expect(leftOver()).toBeUndefined();
  expect(resultShares()).toEqual(['$10.00', '$20.00']);

  await fillForm({ amount: '40' });
  expect(leftOver()).toBe('Left over $10.00, Shared equally');
  await chooseLeftOver('In proportion');
  await fillForm({ amount: '30.00' });

  expect(leftOver()).toBeUndefined();
  expect(resultShares()).toEqual(['$10.00', '$20.00']);
  await fillForm({ title: 'Brunch' });
  await press('Save');
  await expectFormClosed();
  expect((await storedExpenses())[0].shares.map((s) => s.amountMinor)).toEqual([
    1000, 2000,
  ]);
});

// SYNC-391.2: a way stored on this phone that writes as the record's money carries it is
// no unsent way, so the record's money gives the way

test('[SYNC-391.2] [SYNC-437.3] shows the record’s items when the phone stores them as an edited export brought them: a name with blanks around it, and an empty item of 0', async () => {
  const { app, dinner } = await withDinnerItems();
  const database = appDatabase();
  await database.run('DELETE FROM expense_splits WHERE expenseId = ?', [
    dinner.id,
  ]);
  await database.run(
    'DELETE FROM expense_splits_by_amount WHERE expenseId = ?',
    [dinner.id],
  );
  await database.run(
    "INSERT INTO expense_splits_by_amount (expenseId, leftOver, way) VALUES (?, 'equally', 'item')",
    [dinner.id],
  );
  for (const [position, name, amountMinor] of [
    [1, ' Pizza ', 4001],
    [2, 'Drinks', 6000],
    [3, null, 0],
  ] as const)
    await database.run(
      'INSERT INTO expense_split_items (expenseId, position, name, amountMinor) VALUES (?, ?, ?, ?)',
      [dinner.id, position, name, amountMinor],
    );

  await restart(app);

  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By item');
  expect(itemTexts()).toEqual([
    ['Pizza', '40.01'],
    ['Drinks', '60.00'],
  ]);
  await press('Cancel');
  await expectFormClosed();
  expect(howItWasSplit(await detailsOf('Dinner')).slice(0, 3)).toEqual([
    'Split',
    'By item',
    'Pizza',
  ]);
});

test('[SYNC-391.2] [SYNC-437.3] shows the record’s Left over when the phone stores In proportion, as an edited export brought it, beside amounts that use the whole amount', async () => {
  const { app } = await withDinner();
  const ids = await members('Brisbane');
  await haveLunchWith([1000, 2000], {
    way: 'amount',
    participants: [ids.Taylor, ids.Casey],
    rows: [row(1000, [ids.Taylor]), row(2000, [ids.Casey])],
    rest: EVERYONE,
  });
  const database = appDatabase();
  for (const table of [
    'expense_splits',
    'expense_splits_by_amount',
    'expense_split_amounts',
  ])
    await database.run(`DELETE FROM ${table} WHERE expenseId = ?`, [LUNCH]);
  await database.run(
    "INSERT INTO expense_splits_by_amount (expenseId, leftOver, way) VALUES (?, 'proportion', 'amount')",
    [LUNCH],
  );
  for (const [name, amountMinor] of [
    ['Taylor', 1000],
    ['Casey', 2000],
  ] as const)
    await database.run(
      'INSERT INTO expense_split_amounts (expenseId, participant, amountMinor) VALUES (?, ?, ?)',
      [LUNCH, ids[name], amountMinor],
    );

  await restart(app);

  await openEditExpense(LUNCH);
  expect(rowValue('Split')).toBe('By amount');
  expect(leftOver()).toBeUndefined();
  await fillForm({ amount: '40' });
  expect(leftOver()).toBe('Left over $10.00, Shared equally');
});

test('[SYNC-391.2] [SYNC-437.3] has no way when the phone stores Equally, as an edited export brought it, beside shares that are no even split and money with no split', async () => {
  const { app } = await withDinner();
  await haveLunchWith([1000, 2000]);
  await appDatabase().run(
    "INSERT INTO expense_splits (expenseId, way) VALUES (?, 'equally')",
    [LUNCH],
  );

  await restart(app);

  await openEditExpense(LUNCH);
  expect(rowValue('Split')).toBe('not selected');
  await press('Cancel');
  await expectFormClosed();
  expect(await detailsOf('Lunch')).not.toContain('HOW IT WAS SPLIT');
});

// SYNC-437.3: a stored way of the same kind as the record's, with other numbers, is written
// as another split, so it was never sent. A check of the kind alone would show the record's.

test('[SYNC-437.3] [SYNC-391.2] percentages the phone stores beside other percentages in the record’s money, as an edited export brought them, are a way never sent: Edit Expense and the details show the stored ones', async () => {
  const { app } = await withDinner();
  const ids = await members('Brisbane');
  await haveLunchWith(
    [1500, 1500],
    byPercentage(ids, [50, 50], ['Taylor', 'Casey']),
  );
  const database = appDatabase();
  await database.run('DELETE FROM expense_splits WHERE expenseId = ?', [LUNCH]);
  await database.run(
    "INSERT INTO expense_splits (expenseId, way) VALUES (?, 'percentage')",
    [LUNCH],
  );
  for (const [name, percentage] of [
    ['Taylor', 70],
    ['Casey', 30],
  ] as const)
    await database.run(
      'INSERT INTO expense_split_percentages (expenseId, participant, percentage) VALUES (?, ?, ?)',
      [LUNCH, ids[name], percentage],
    );

  await restart(app);

  await openEditExpense(LUNCH);
  expect(rowValue('Split')).toBe('By percentage');
  expect([YOU, 'Casey'].map(percentageText)).toEqual(['70', '30']);
  await press('Cancel');
  await expectFormClosed();
  expect(howItWasSplit(await detailsOf('Lunch'))).toEqual([
    'Split',
    'By percentage',
    YOU,
    '70%',
    'Casey',
    '30%',
  ]);
  // The record's money is as it arrived: only a sync writes the stored way into it.
  expect(await keptSplit(LUNCH)).toEqual(
    byPercentage(ids, [50, 50], ['Taylor', 'Casey']),
  );
});

test('[SYNC-391.2] [SYNC-435.2] what is left over by percentage, as another phone wrote it, is what Edit Expense opens with and the details show', async () => {
  const { brisbane, dinner } = await withDinner();
  const ids = await members('Brisbane');
  const money = {
    ...(await moneyOf(10001)),
    shares: [
      { participant: ids.Blake, amountMinor: 2800 },
      { participant: ids.Taylor, amountMinor: 4801 },
      { participant: ids.Casey, amountMinor: 2400 },
    ],
    split: {
      way: 'amount',
      participants: [ids.Blake, ids.Taylor, ids.Casey],
      rows: [row(2000, [ids.Blake])],
      rest: {
        kind: 'percentage',
        percentages: [
          { participant: ids.Blake, percentage: 10 },
          { participant: ids.Taylor, percentage: 60 },
          { participant: ids.Casey, percentage: 30 },
        ],
      },
    },
  };

  await receive(
    brisbane,
    changed('expense', dinner.id, at(T120), { money }, { money: stamped(0) }),
  );

  expect(await refused()).toEqual([]);
  expect(howItWasSplit(await detailsOf('Dinner')).slice(4)).toEqual([
    'Left over $80.01',
    'By percentage',
    'Blake',
    '10%',
    YOU,
    '60%',
    'Casey',
    '30%',
  ]);
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By amount');
  expect(leftOver()).toBe('Left over $80.01, By percentage');
  expect(['Blake', YOU, 'Casey'].map(leftOverPercentageText)).toEqual([
    '10',
    '60',
    '30',
  ]);
});
