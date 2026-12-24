import { waitFor } from '@testing-library/react-native';
import type { SyncStamp } from '@shared-expense/domain';
import { groupUncategorized } from '../../src/categories/repository';
import { snapshotRecords } from '../../src/sync/records';
import { importSnapshot } from '../../src/sync/snapshot-ledger';
import {
  expectFormClosed,
  fillForm,
  formButton,
  openEditExpense,
  press,
} from './ledger-expense-app';
import {
  addGroupExpense,
  addItems,
  amountFields,
  amountText,
  chooseLeftOver,
  choosePayer,
  chooseWay,
  closeCategorySheet,
  closeList,
  detailLinesOn,
  discountText,
  fillAmounts,
  fillDiscount,
  fillItem,
  fillLeftOverPercentages,
  fillPercentages,
  itemCount,
  itemTexts,
  leftOver,
  leftOverPercentageText,
  listOptions,
  openCategorySheet,
  openRow,
  percentageFields,
  percentageText,
  pressLeftOverSharers,
  pressSharers,
  resultLines,
  rowValue,
} from './ledger-group-expense-app';
import { goBackFrom } from './group-details-app';
import {
  BRISBANE,
  LATER,
  MINUTE,
  OTHER,
  YOU,
  appDatabase,
  at,
  categoryOf,
  changed,
  eachTestGetsAPhone,
  eventsOf,
  expenseTitled,
  groupId,
  members,
  receive,
  stamped,
  startShared,
} from './sync-app';
import {
  MARK,
  USE_MINE,
  addDinner,
  moneyOf,
  openFromGroup,
  pressInBlockOn,
  represents,
  sideOf,
} from './sync-conflict-app';
import { receiveOwn, refuseOwn } from './sync-unapplied-app';

// How an expense was split, on a phone of a shared ledger (issues 323 to 326). The way goes
// into the amount group of the events the phone writes, with its percentages, amounts, items
// and what is left over (SYNC-435.2); Equally is written as no split. An expense's way is
// the one its amount group gives (SYNC-391.2), so it follows another phone's amount group
// (LEDGER-288.3), and this phone still meets shares that no split explains: an amount
// group written with none. Starts as sync-amount-conflict.test.tsx does: Brisbane is
// a shared ledger of Taylor, Casey and Blake, the phone is phone-a, its changes are
// stamped LATER/0, LATER/1 and so on, and the tests hand the app what phone-b wrote
// (receive).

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

eachTestGetsAPhone('sync-split-');

/** T+120000 of the sync spec's scenarios: LATER is T+60000. */
const T120 = LATER + MINUTE;

type Money = Awaited<ReturnType<typeof moneyOf>>;

/** What a stored expense holds of an amount group. */
const stored = ({ amountMinor, currency, payments, shares }: Money) => ({
  amountMinor,
  currency,
  payments,
  shares,
});

/**
 * Phone-b's change of an expense's amount group to `money`, stamped T+120000 and based
 * on `base`: the expense's first event, LATER/0, unless said otherwise.
 */
const theirMoney = (id: string, money: Money, base: SyncStamp = stamped(0)) =>
  changed('expense', id, at(T120), { money }, { money: base });

/** 100.01 USD paid by `payer`, with Taylor's share 70.01 and Casey's 30.00, in that order. */
async function seventyThirty(payer = 'Casey'): Promise<Money> {
  const ids = await members('Brisbane');
  return {
    amountMinor: 10001,
    currency: 'USD',
    payments: [{ participant: ids[payer], amountMinor: 10001 }],
    shares: [
      { participant: ids.Taylor, amountMinor: 7001 },
      { participant: ids.Casey, amountMinor: 3000 },
    ],
  };
}

/**
 * Brisbane is a shared ledger with Dinner, added at LATER/0 and split evenly between
 * Blake, Taylor and Casey; phone-b has since made its shares Taylor's 70.01 and Casey's
 * 30.00, which this phone holds no way for.
 */
async function withTheirShares() {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await addDinner();
  const dinner = await expenseTitled('Dinner');
  const theirs = await seventyThirty();
  await receive(brisbane, await theirMoney(dinner.id, theirs));
  return { brisbane, dinner, theirs };
}

/** Brisbane is a shared ledger with Dinner, added at LATER/0: Casey pays, split by percentage, Taylor 70 and Casey 30. */
async function withPercentDinner() {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    percentages: ['70', '30'],
  });
  const dinner = await expenseTitled('Dinner');
  return { brisbane, dinner };
}

type Ids = Awaited<ReturnType<typeof members>>;

/** The split an amount group carries for a way By percentage between `between`, in that order. */
const byPercentage = (
  ids: Ids,
  values: number[],
  between = ['Taylor', 'Casey'],
) => ({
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

/** What is left over shared equally between everyone, as an amount group's split writes it. */
const EVERYONE = { kind: 'equally', participants: [] };

/** A row of an amount group's split: for the members named, or for everyone when none is. */
const row = (
  amountMinor: number,
  participants: string[],
  name: string | null = null,
) => ({ amountMinor, participants, name });

/** The split in the amount group of the one event in `events`, which changes nothing else, based on `base`. */
function splitWritten(events: unknown[], base: SyncStamp = stamped(0)) {
  expect(events).toHaveLength(1);
  const { units } = events[0] as {
    units: Record<string, { value: { split?: unknown }; base?: SyncStamp }>;
  };
  expect(Object.keys(units)).toEqual(['money']);
  expect(units.money.base).toEqual(base);
  return units.money.value.split;
}

/** The lines among `lines` under CURRENT and under YOURS, each up to the next heading or button. */
const wholeSidesIn = (lines: string[]) => ({
  current: lines.slice(lines.indexOf('CURRENT') + 1, lines.indexOf('YOURS')),
  yours: lines.slice(lines.indexOf('YOURS') + 1, lines.indexOf('Keep Current')),
});

/** The lines the mark's block shows under CURRENT and under YOURS, each up to the next heading or button. */
async function wholeSidesOf(group: string, title: string) {
  await openFromGroup(group, title);
  await waitFor(() => expect(detailLinesOn('Groups')).toContain(USE_MINE));
  const lines = detailLinesOn('Groups');
  await goBackFrom('Expense');
  return wholeSidesIn(lines);
}

/** Opens the details and waits until the mark's block shows these two sides; goes back afterwards. */
async function expectWholeSides(
  group: string,
  title: string,
  sides: ReturnType<typeof wholeSidesIn>,
) {
  await openFromGroup(group, title);
  await waitFor(() =>
    expect(wholeSidesIn(detailLinesOn('Groups'))).toEqual(sides),
  );
  await goBackFrom('Expense');
}

/** The shares the form's RESULT block shows, top to bottom. */
const resultShares = () =>
  (resultLines() ?? []).filter((_, index) => index % 3 === 1);

/** The lines of Dinner's details, opened from Brisbane's screen; goes back afterwards. */
async function dinnerDetails() {
  await openFromGroup('Brisbane', 'Dinner');
  const lines = detailLinesOn('Groups');
  await goBackFrom('Expense');
  return lines;
}

/** The details' lines from HOW IT WAS SPLIT up to Group; empty when the details have no such block. */
function howItWasSplit(lines: string[]) {
  const from = lines.indexOf('HOW IT WAS SPLIT');
  return from < 0 ? [] : lines.slice(from, lines.indexOf('Group', from));
}

const BY_PERCENTAGE_70_30 = [
  'HOW IT WAS SPLIT',
  'Split',
  'By percentage',
  YOU,
  '70%',
  'Casey',
  '30%',
];

// Shares this phone holds no way for

test('[LEDGER-55.5] [LEDGER-47.5] opens shares that are no even split, and that the phone holds no way for, with no way: Split, not selected', async () => {
  const { dinner } = await withTheirShares();

  await openEditExpense(dinner.id);

  expect(rowValue('Split between')).toBe('2 people');
  expect(rowValue('Split')).toBe('not selected');
  expect(percentageFields()).toEqual([]);
  expect(amountFields()).toEqual([]);
  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-284.6] splits shares the phone holds no way for By amount once it is chosen: empty amounts, all of it left over and shared equally, and Save enabled', async () => {
  const { dinner } = await withTheirShares();
  await openEditExpense(dinner.id);

  await chooseWay('By amount');

  expect([YOU, 'Casey'].map(amountText)).toEqual(['', '']);
  expect(leftOver()).toBe('Left over $100.01, Shared equally');
  expect(resultShares()).toEqual(['$50.01', '$50.00']);
  expect(formButton('Save').disabled).toBe(false);
});

test('[LEDGER-284.6] splits shares the phone holds no way for By item once it is chosen: no item, all of it left over and shared equally, and Save enabled', async () => {
  const { dinner } = await withTheirShares();
  await openEditExpense(dinner.id);

  await chooseWay('By item');

  expect(itemCount()).toBe(0);
  expect(leftOver()).toBe('Left over $100.01, Shared equally');
  expect(resultShares()).toEqual(['$50.01', '$50.00']);
  expect(formButton('Save').disabled).toBe(false);
});

test('[LEDGER-284.6] [LEDGER-55.5] shows the stored shares while the form has no way, says Equally and splits evenly while the amount differs, and has no way again once it is put back', async () => {
  const { dinner } = await withTheirShares();

  await openEditExpense(dinner.id);
  expect(resultShares()).toEqual(['$70.01', '$30.00']);

  await fillForm({ amount: '90' });
  expect(rowValue('Split')).toBe('Equally');
  expect(resultShares()).toEqual(['$45.00', '$45.00']);

  await fillForm({ amount: '100.01' });
  expect(rowValue('Split')).toBe('not selected');
  expect(resultShares()).toEqual(['$70.01', '$30.00']);
  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-284.6] [LEDGER-59.6] keeps the stored shares, with nothing to save, when someone is taken out of a split with no way and chosen again', async () => {
  const { dinner } = await withTheirShares();
  await openEditExpense(dinner.id);

  await pressSharers(YOU, YOU);

  expect(rowValue('Split')).toBe('not selected');
  expect(resultLines()).toEqual([
    'Casey',
    '$30.00',
    'Is Owed $70.01',
    'Taylor (You)',
    '$70.01',
    'Owes $70.01',
  ]);
  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-284.6] [LEDGER-59.6] splits evenly, with Save enabled, once Equally is chosen after By percentage on a split that had no way', async () => {
  const { dinner } = await withTheirShares();
  await openEditExpense(dinner.id);

  await chooseWay('By percentage');
  await fillPercentages([YOU, '60'], ['Casey', '40']);
  await chooseWay('Equally');

  expect(rowValue('Split')).toBe('Equally');
  expect(resultShares()).toEqual(['$50.01', '$50.00']);
  expect(formButton('Save').disabled).toBe(false);
});

test('[LEDGER-282.3] marks no way in the Split list while the form has none, keeps none when the list is closed, and takes the one chosen', async () => {
  const { dinner } = await withTheirShares();
  await openEditExpense(dinner.id);

  await openRow('Split');
  expect(listOptions('Split')).toEqual([
    ['Equally', false],
    ['By percentage', false],
    ['By amount', false],
    ['By item', false],
  ]);
  await closeList('Split');
  expect(rowValue('Split')).toBe('not selected');
  expect(resultShares()).toEqual(['$70.01', '$30.00']);

  await chooseWay('Equally');

  expect(rowValue('Split')).toBe('Equally');
  expect(resultShares()).toEqual(['$50.01', '$50.00']);
  expect(formButton('Save').disabled).toBe(false);
});

test('[LEDGER-66.7] says nothing about how an expense was split when its shares are no even split and the phone holds no way for them', async () => {
  await withTheirShares();

  const details = await dinnerDetails();

  expect(details).not.toContain('HOW IT WAS SPLIT');
  expect(
    details.slice(details.indexOf('SPLIT'), details.indexOf('Group')),
  ).toEqual(['SPLIT', YOU, '$70.01', 'Casey', '$30.00']);
});

test('[LEDGER-56.8] [SYNC-23.5] writes only the title, and leaves shares that are no even split as they are, when only the title changes', async () => {
  const { dinner, theirs } = await withTheirShares();
  await openEditExpense(dinner.id);

  const events = await eventsOf(async () => {
    await fillForm({ title: 'Supper' });
    await press('Save');
    await expectFormClosed();
  });

  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(1, T120),
      type: 'expense',
      id: dinner.id,
      units: { title: { value: 'Supper', base: stamped(0) } },
    },
  ]);
  expect(await expenseTitled('Supper')).toMatchObject(stored(theirs));
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('not selected');
});

test("[LEDGER-56.8] [LEDGER-55.5] [LEDGER-284.6] [SYNC-23.5] keeps no way and the shares it opened with when another phone changes the amount while the form is open and the form reads again, and a title-only save leaves the other phone's money", async () => {
  const { brisbane, dinner } = await withTheirShares();
  const ids = await members('Brisbane');
  await openEditExpense(dinner.id);
  const ninety: Money = {
    amountMinor: 9000,
    currency: 'USD',
    payments: [{ participant: ids.Casey, amountMinor: 9000 }],
    shares: [
      { participant: ids.Taylor, amountMinor: 4500 },
      { participant: ids.Casey, amountMinor: 4500 },
    ],
  };
  await receive(
    brisbane,
    await changed(
      'expense',
      dinner.id,
      at(T120 + MINUTE),
      { money: ninety },
      { money: at(T120) },
    ),
  );
  await openCategorySheet();
  await closeCategorySheet();

  expect(rowValue('Split')).toBe('not selected');
  expect(resultShares()).toEqual(['$70.01', '$30.00']);
  expect(formButton('Save').disabled).toBe(true);

  const events = await eventsOf(async () => {
    await fillForm({ title: 'Supper' });
    await press('Save');
    await expectFormClosed();
  });

  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(1, T120 + MINUTE),
      type: 'expense',
      id: dinner.id,
      units: { title: { value: 'Supper', base: stamped(0) } },
    },
  ]);
  expect(await expenseTitled('Supper')).toMatchObject(stored(ninety));
});

test('[LEDGER-56.8] [SYNC-23.5] keeps shares that are no even split when only the payer changes', async () => {
  const { dinner } = await withTheirShares();
  await openEditExpense(dinner.id);

  const events = await eventsOf(async () => {
    await choosePayer(YOU);
    await press('Save');
    await expectFormClosed();
  });

  const mine = await seventyThirty('Taylor');
  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(1, T120),
      type: 'expense',
      id: dinner.id,
      units: { money: { value: mine, base: at(T120) } },
    },
  ]);
  expect(await expenseTitled('Dinner')).toMatchObject(stored(mine));
});

test('[LEDGER-56.8] splits evenly, as the form says, once the amount of shares that are no even split changes', async () => {
  const { dinner } = await withTheirShares();
  const ids = await members('Brisbane');
  await openEditExpense(dinner.id);

  await fillForm({ amount: '90' });
  await press('Save');
  await expectFormClosed();

  expect((await expenseTitled('Dinner')).shares).toEqual([
    { participant: ids.Taylor, amountMinor: 4500 },
    { participant: ids.Casey, amountMinor: 4500 },
  ]);
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('Equally');
});

// What an event carries of the way

test('[LEDGER-287.5] [SYNC-22.4] [SYNC-435.2] writes an expense split by percentage in its first event with its shares and its way: the sharers and the percentage of each', async () => {
  await startShared();
  const ids = await members('Brisbane');

  const events = await eventsOf(() =>
    addGroupExpense({
      group: 'Brisbane',
      payer: 'Casey',
      sharers: [YOU, 'Casey'],
      percentages: ['70', '30'],
    }),
  );

  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(0),
      type: 'expense',
      id: (await expenseTitled('Dinner')).id,
      units: {
        title: { value: 'Dinner' },
        date: { value: '2026-10-30' },
        note: { value: null },
        category: { value: await categoryOf('Brisbane', 'Food & Dining') },
        money: {
          value: {
            amountMinor: 10001,
            currency: 'USD',
            payments: [{ participant: ids.Casey, amountMinor: 10001 }],
            shares: [
              { participant: ids.Taylor, amountMinor: 7001 },
              { participant: ids.Casey, amountMinor: 3000 },
            ],
            split: byPercentage(ids, [70, 30]),
          },
        },
        trashed: { value: false },
      },
    },
  ]);
});

test('[LEDGER-56.8] [SYNC-23.5] [SYNC-435.2] writes the amount group with the new way when only the way changes and every share stays what it was, and with no split once the way is Equally again', async () => {
  await startShared();
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    amount: '100.00',
  });
  const dinner = await expenseTitled('Dinner');
  await openEditExpense(dinner.id);

  const events = await eventsOf(async () => {
    await chooseWay('By percentage');
    await fillPercentages([YOU, '50'], ['Casey', '50']);
    await press('Save');
    await expectFormClosed();
  });

  const ids = await members('Brisbane');
  expect(splitWritten(events)).toEqual(byPercentage(ids, [50, 50]));
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By percentage');
  expect([YOU, 'Casey'].map(percentageText)).toEqual(['50', '50']);
  const back = await eventsOf(async () => {
    await chooseWay('Equally');
    await press('Save');
    await expectFormClosed();
  });

  expect(splitWritten(back, stamped(1))).toBeUndefined();
  expect((await expenseTitled('Dinner')).shares).toEqual(dinner.shares);
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('Equally');
});

test('[LEDGER-56.8] [LEDGER-59.6] [SYNC-23.5] keeps new percentages, and writes the amount group with them, when only the percentages change and every share stays what it was', async () => {
  await startShared();
  const ids = await members('Brisbane');
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    amount: '0.01',
    percentages: ['70', '30'],
  });
  const dinner = await expenseTitled('Dinner');
  const shares = [
    { participant: ids.Taylor, amountMinor: 1 },
    { participant: ids.Casey, amountMinor: 0 },
  ];
  expect(dinner.shares).toEqual(shares);
  await openEditExpense(dinner.id);

  const events = await eventsOf(async () => {
    await fillPercentages([YOU, '80'], ['Casey', '20']);
    expect(formButton('Save').disabled).toBe(false);
    await press('Save');
    await expectFormClosed();
  });

  expect(splitWritten(events)).toEqual(byPercentage(ids, [80, 20]));
  expect((await expenseTitled('Dinner')).shares).toEqual(shares);
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By percentage');
  expect([YOU, 'Casey'].map(percentageText)).toEqual(['80', '20']);
});

test('[LEDGER-287.5] [SYNC-22.4] [SYNC-435.2] writes an expense split By amount in its first event with its shares and its way: a row for each amount, and nothing left over shared equally by everyone', async () => {
  await startShared();
  const ids = await members('Brisbane');

  const events = await eventsOf(() =>
    addGroupExpense({
      group: 'Brisbane',
      payer: 'Casey',
      sharers: [YOU, 'Casey'],
      amounts: ['70.01', '30'],
    }),
  );

  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(0),
      type: 'expense',
      id: (await expenseTitled('Dinner')).id,
      units: {
        title: { value: 'Dinner' },
        date: { value: '2026-10-30' },
        note: { value: null },
        category: { value: await categoryOf('Brisbane', 'Food & Dining') },
        money: {
          value: {
            amountMinor: 10001,
            currency: 'USD',
            payments: [{ participant: ids.Casey, amountMinor: 10001 }],
            shares: [
              { participant: ids.Taylor, amountMinor: 7001 },
              { participant: ids.Casey, amountMinor: 3000 },
            ],
            split: {
              way: 'amount',
              participants: [ids.Taylor, ids.Casey],
              rows: [row(7001, [ids.Taylor]), row(3000, [ids.Casey])],
              rest: EVERYONE,
            },
          },
        },
        trashed: { value: false },
      },
    },
  ]);
});

test('[LEDGER-287.5] [SYNC-22.4] [SYNC-435.2] writes an expense split By item in its first event with its shares and its items: the name, the amount and the people of each', async () => {
  await startShared();
  const ids = await members('Brisbane');

  const events = await eventsOf(() =>
    addGroupExpense({
      group: 'Brisbane',
      payer: 'Casey',
      sharers: [YOU, 'Casey'],
      items: [
        { name: 'Wine', amount: '70.01', for: [YOU] },
        { name: 'Steak', amount: '30', for: ['Casey'] },
      ],
    }),
  );

  expect(events).toEqual([
    expect.objectContaining({
      type: 'expense',
      units: expect.objectContaining({
        money: {
          value: {
            amountMinor: 10001,
            currency: 'USD',
            payments: [{ participant: ids.Casey, amountMinor: 10001 }],
            shares: [
              { participant: ids.Taylor, amountMinor: 7001 },
              { participant: ids.Casey, amountMinor: 3000 },
            ],
            split: {
              way: 'item',
              participants: [ids.Taylor, ids.Casey],
              rows: [
                row(7001, [ids.Taylor], 'Wine'),
                row(3000, [ids.Casey], 'Steak'),
              ],
              rest: EVERYONE,
            },
          },
        },
      }),
    }),
  ]);
});

test("[LEDGER-56.8] [LEDGER-59.6] [SYNC-23.5] keeps an item's new name, and writes the amount group with it, when only the name changes and every share stays what it was", async () => {
  await startShared();
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    items: [{ name: 'Wine', amount: '20', for: [YOU] }],
  });
  const dinner = await expenseTitled('Dinner');
  await openEditExpense(dinner.id);

  const events = await eventsOf(async () => {
    await fillItem(1, { name: 'Red wine' });
    expect(formButton('Save').disabled).toBe(false);
    await press('Save');
    await expectFormClosed();
  });

  const ids = await members('Brisbane');
  expect(splitWritten(events)).toEqual({
    way: 'item',
    participants: [ids.Taylor, ids.Casey],
    rows: [row(2000, [ids.Taylor], 'Red wine')],
    rest: EVERYONE,
  });
  expect((await expenseTitled('Dinner')).shares).toEqual(dinner.shares);
  expect(await dinnerDetails()).toContain('Red wine');
  await openEditExpense(dinner.id);
  expect(itemTexts()).toEqual([['Red wine', '20.00']]);
});

test('[LEDGER-613.2] [LEDGER-56.8] [SYNC-23.5] keeps a new discount, and writes the amount group with it, when every share stays what it was', async () => {
  await startShared();
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    items: [{ name: 'Wine', amount: '20' }],
  });
  const dinner = await expenseTitled('Dinner');
  await openEditExpense(dinner.id);

  const events = await eventsOf(async () => {
    await fillDiscount('5');
    expect(formButton('Save').disabled).toBe(false);
    await press('Save');
    await expectFormClosed();
  });

  const ids = await members('Brisbane');
  expect(splitWritten(events)).toEqual({
    way: 'item',
    participants: [ids.Taylor, ids.Casey],
    rows: [row(2000, [], 'Wine')],
    rest: EVERYONE,
    discountMinor: 500,
  });
  expect((await expenseTitled('Dinner')).shares).toEqual(dinner.shares);
  await openEditExpense(dinner.id);
  expect(discountText()).toBe('5.00');
});

test('[LEDGER-56.8] [SYNC-23.5] keeps the items, and writes the amount group with both, when one item is made two and every share stays what it was', async () => {
  await startShared();
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    amount: '100.00',
    items: [{ amount: '40' }],
  });
  const dinner = await expenseTitled('Dinner');
  expect(dinner.shares.map((share) => share.amountMinor)).toEqual([5000, 5000]);
  await openEditExpense(dinner.id);

  const events = await eventsOf(async () => {
    await fillItem(1, { amount: '20' });
    await addItems([YOU, 'Casey'], { amount: '20' });
    await press('Save');
    await expectFormClosed();
  });

  const ids = await members('Brisbane');
  expect(splitWritten(events)).toEqual({
    way: 'item',
    participants: [ids.Taylor, ids.Casey],
    rows: [row(2000, []), row(2000, [])],
    rest: EVERYONE,
  });
  expect((await expenseTitled('Dinner')).shares).toEqual(dinner.shares);
  await openEditExpense(dinner.id);
  expect(itemTexts()).toEqual([
    ['', '20.00'],
    ['', '20.00'],
  ]);
});

test('[LEDGER-56.8] [SYNC-23.5] writes the amount group with a row for each amount when only the way changes to By amount and every share stays what it was', async () => {
  await startShared();
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    amount: '100.00',
  });
  const dinner = await expenseTitled('Dinner');
  await openEditExpense(dinner.id);

  const events = await eventsOf(async () => {
    await chooseWay('By amount');
    await fillAmounts([YOU, '50'], ['Casey', '50']);
    await press('Save');
    await expectFormClosed();
  });

  const ids = await members('Brisbane');
  expect(splitWritten(events)).toEqual({
    way: 'amount',
    participants: [ids.Taylor, ids.Casey],
    rows: [row(5000, [ids.Taylor]), row(5000, [ids.Casey])],
    rest: EVERYONE,
  });
  expect((await expenseTitled('Dinner')).shares).toEqual(dinner.shares);
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By amount');
  expect([YOU, 'Casey'].map(amountText)).toEqual(['50.00', '50.00']);
});

test('[LEDGER-56.8] [LEDGER-59.6] [SYNC-23.5] [SYNC-435.2] keeps the new way to split what is left over, and writes the amount group with it, when only that way changes and every share stays what it was', async () => {
  await startShared();
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    amount: '100.00',
    amounts: ['20', '20'],
  });
  const dinner = await expenseTitled('Dinner');
  expect(dinner.shares.map((share) => share.amountMinor)).toEqual([5000, 5000]);
  await openEditExpense(dinner.id);

  const events = await eventsOf(async () => {
    await chooseLeftOver('In proportion');
    expect(formButton('Save').disabled).toBe(false);
    await press('Save');
    await expectFormClosed();
  });

  const ids = await members('Brisbane');
  expect(splitWritten(events)).toEqual({
    way: 'amount',
    participants: [ids.Taylor, ids.Casey],
    rows: [row(2000, [ids.Taylor]), row(2000, [ids.Casey])],
    rest: { kind: 'proportional' },
  });
  expect((await expenseTitled('Dinner')).shares).toEqual(dinner.shares);
  await openEditExpense(dinner.id);
  expect(leftOver()).toBe('Left over $60.00, In proportion');
});

test('[LEDGER-56.8] [LEDGER-59.6] [SYNC-23.5] [SYNC-435.2] keeps other people sharing what is left over, and writes the amount group naming them in the order of the shares, when only they change and every share stays what it was', async () => {
  await startShared();
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey', 'Blake'],
    amounts: ['100', '', ''],
  });
  const dinner = await expenseTitled('Dinner');
  expect(dinner.shares.map((share) => share.amountMinor)).toEqual([
    10001, 0, 0,
  ]);
  await openEditExpense(dinner.id);

  const events = await eventsOf(async () => {
    await pressLeftOverSharers('Blake');
    expect(formButton('Save').disabled).toBe(false);
    await press('Save');
    await expectFormClosed();
  });

  const ids = await members('Brisbane');
  expect(splitWritten(events)).toEqual({
    way: 'amount',
    participants: [ids.Taylor, ids.Casey, ids.Blake],
    rows: [row(10000, [ids.Taylor])],
    rest: { kind: 'equally', participants: [ids.Taylor, ids.Casey] },
  });
  expect((await expenseTitled('Dinner')).shares).toEqual(dinner.shares);
  await openEditExpense(dinner.id);
  expect(leftOver()).toBe('Left over $0.01, Shared equally');
  expect(rowValue('Between')).toBe('2 people');
});

test('[LEDGER-56.8] [LEDGER-59.6] [SYNC-23.5] [SYNC-435.2] keeps new percentages of what is left over, and writes the amount group with one for each sharer, when only they change and every share stays what it was', async () => {
  await startShared();
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey', 'Blake'],
    amounts: ['100', '', ''],
    leftOver: { percentages: ['50', '50', ''] },
  });
  const dinner = await expenseTitled('Dinner');
  expect(dinner.shares.map((share) => share.amountMinor)).toEqual([
    10001, 0, 0,
  ]);
  await openEditExpense(dinner.id);

  const events = await eventsOf(async () => {
    await fillLeftOverPercentages([YOU, '60'], ['Casey', '40']);
    expect(formButton('Save').disabled).toBe(false);
    await press('Save');
    await expectFormClosed();
  });

  const ids = await members('Brisbane');
  expect(splitWritten(events)).toEqual({
    way: 'amount',
    participants: [ids.Taylor, ids.Casey, ids.Blake],
    rows: [row(10000, [ids.Taylor])],
    rest: byPercentage(ids, [60, 40, 0], ['Taylor', 'Casey', 'Blake']).rest,
  });
  expect((await expenseTitled('Dinner')).shares).toEqual(dinner.shares);
  await openEditExpense(dinner.id);
  expect(leftOver()).toBe('Left over $0.01, By percentage');
  expect([YOU, 'Casey', 'Blake'].map(leftOverPercentageText)).toEqual([
    '60',
    '40',
    '0',
  ]);
});

test('[LEDGER-287.5] [LEDGER-56.8] keeps nothing of By amount once an expense split By amount is saved By percentage, though every share stays what it was', async () => {
  await startShared();
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    amount: '100.00',
    amounts: ['20', ''],
  });
  const dinner = await expenseTitled('Dinner');
  expect(dinner.shares.map((share) => share.amountMinor)).toEqual([6000, 4000]);
  await openEditExpense(dinner.id);
  await chooseWay('By percentage');
  await fillPercentages([YOU, '60'], ['Casey', '40']);
  await press('Save');
  await expectFormClosed();

  expect((await expenseTitled('Dinner')).shares).toEqual(dinner.shares);
  expect(howItWasSplit(await dinnerDetails())).toEqual([
    'HOW IT WAS SPLIT',
    'Split',
    'By percentage',
    YOU,
    '60%',
    'Casey',
    '40%',
  ]);
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By percentage');
  expect([YOU, 'Casey'].map(percentageText)).toEqual(['60', '40']);
  await chooseWay('By amount');
  expect([YOU, 'Casey'].map(amountText)).toEqual(['', '']);
  expect(leftOver()).toBe('Left over $100.00, Shared equally');
  expect(rowValue('Between')).toBe('Everyone');
});

test("[LEDGER-56.8] does not store the form's way again when another phone replaced the shares while the form was open and the save changes only the title", async () => {
  const { brisbane, dinner } = await withPercentDinner();
  const theirs = await moneyOf(10001, { sharers: ['Taylor', 'Casey'] });
  await openEditExpense(dinner.id);
  await receive(brisbane, await theirMoney(dinner.id, theirs));

  const events = await eventsOf(async () => {
    await fillForm({ title: 'Supper' });
    await press('Save');
    await expectFormClosed();
  });

  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(1, T120),
      type: 'expense',
      id: dinner.id,
      units: { title: { value: 'Supper', base: stamped(0) } },
    },
  ]);
  expect(await expenseTitled('Supper')).toMatchObject(stored(theirs));
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('Equally');
  await chooseWay('By percentage');
  expect([YOU, 'Casey'].map(percentageText)).toEqual(['', '']);
});

test("[LEDGER-56.8] does not store the form's way again when another phone replaced only who paid while the form was open and the save changes only the title", async () => {
  const { brisbane, dinner } = await withPercentDinner();
  const theirs = await seventyThirty('Taylor');
  await openEditExpense(dinner.id);
  await receive(brisbane, await theirMoney(dinner.id, theirs));

  const events = await eventsOf(async () => {
    await fillForm({ title: 'Supper' });
    await press('Save');
    await expectFormClosed();
  });

  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(1, T120),
      type: 'expense',
      id: dinner.id,
      units: { title: { value: 'Supper', base: stamped(0) } },
    },
  ]);
  expect(await expenseTitled('Supper')).toMatchObject(stored(theirs));
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('not selected');
});

/** `money` carrying a split by percentage: Taylor 70, Casey 30. */
function withTheirSplit(money: Money) {
  const sharers = money.shares.map(({ participant }) => participant);
  return {
    ...money,
    split: {
      way: 'percentage',
      participants: sharers,
      rows: [],
      rest: {
        kind: 'percentage',
        percentages: [
          { participant: sharers[0], percentage: 70 },
          { participant: sharers[1], percentage: 30 },
        ],
      },
    },
  };
}

test('[LEDGER-56.8] [LEDGER-288.3] has no way once another phone gave the amount group the same split and then took it off while the form was open, and the save changes only the title', async () => {
  const { brisbane, dinner } = await withPercentDinner();
  const opened = await seventyThirty();
  await openEditExpense(dinner.id);
  // First only the split the amount group carries changes (LEDGER-288.3), then it is
  // taken off again: the amount group is once more the one the form opened with.
  await receive(brisbane, await theirMoney(dinner.id, withTheirSplit(opened)));
  await receive(
    brisbane,
    await changed(
      'expense',
      dinner.id,
      at(T120 + MINUTE),
      { money: opened },
      { money: at(T120) },
    ),
  );

  const events = await eventsOf(async () => {
    await fillForm({ title: 'Supper' });
    await press('Save');
    await expectFormClosed();
  });

  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(1, T120 + MINUTE),
      type: 'expense',
      id: dinner.id,
      units: { title: { value: 'Supper', base: stamped(0) } },
    },
  ]);
  expect(await expenseTitled('Supper')).toMatchObject(stored(opened));
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('not selected');
});

test("[LEDGER-56.8] [LEDGER-287.5] stores the form's way when another phone replaced the amount group while the form was open and the save writes the amount", async () => {
  const { brisbane, dinner } = await withPercentDinner();
  const ids = await members('Brisbane');
  await openEditExpense(dinner.id);
  await receive(
    brisbane,
    await theirMoney(
      dinner.id,
      await moneyOf(9000, { sharers: ['Taylor', 'Casey'] }),
    ),
  );

  const events = await eventsOf(async () => {
    await fillForm({ amount: '120.00' });
    await press('Save');
    await expectFormClosed();
  });

  // The save writes the money, so it carries the form's way (SYNC-23.5, SYNC-435.2).
  const yours = {
    amountMinor: 12000,
    currency: 'USD',
    payments: [{ participant: ids.Casey, amountMinor: 12000 }],
    shares: [
      { participant: ids.Taylor, amountMinor: 8400 },
      { participant: ids.Casey, amountMinor: 3600 },
    ],
    split: byPercentage(ids, [70, 30]),
  };
  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(1, T120),
      type: 'expense',
      id: dinner.id,
      units: { money: { value: yours, base: stamped(0) } },
    },
  ]);
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By percentage');
  expect([YOU, 'Casey'].map(percentageText)).toEqual(['70', '30']);
});

// A way whose amount group another phone replaced

test("[LEDGER-288.3] [SYNC-391.2] is split Equally once another phone's amount group, with no split and even shares, replaces the one this phone saved By percentage", async () => {
  const { brisbane, dinner } = await withPercentDinner();
  expect(howItWasSplit(await dinnerDetails())).toEqual(BY_PERCENTAGE_70_30);

  await receive(
    brisbane,
    await theirMoney(
      dinner.id,
      await moneyOf(9000, { sharers: ['Taylor', 'Casey'] }),
    ),
  );

  // 45.00 each is what Equally gives, so that is what the expense's way is now.
  expect(howItWasSplit(await dinnerDetails())).toEqual([
    'HOW IT WAS SPLIT',
    'Split',
    'Equally',
  ]);
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('Equally');
  await chooseWay('By percentage');
  expect(percentageFields()).toEqual([
    'Taylor (You) percentage',
    'Casey percentage',
  ]);
  expect([YOU, 'Casey'].map(percentageText)).toEqual(['', '']);
});

test("[LEDGER-288.3] [LEDGER-284.6] has no way once another phone's amount group with the same shares and no split replaces it, and still shows those shares", async () => {
  const { brisbane, dinner } = await withPercentDinner();

  await receive(
    brisbane,
    await theirMoney(dinner.id, await seventyThirty('Taylor')),
  );

  const details = await dinnerDetails();
  expect(details).not.toContain('HOW IT WAS SPLIT');
  expect(details).toEqual(expect.arrayContaining(['$70.01', '$30.00']));
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('not selected');
  expect(resultShares()).toEqual(['$70.01', '$30.00']);
});

test("[LEDGER-288.3] has no way, and no amounts, once another phone's amount group with the same shares and no split replaces the one saved By amount", async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    amounts: ['70.01', '30'],
  });
  const dinner = await expenseTitled('Dinner');

  await receive(
    brisbane,
    await theirMoney(dinner.id, await seventyThirty('Taylor')),
  );

  expect(await dinnerDetails()).not.toContain('HOW IT WAS SPLIT');
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('not selected');
  expect(amountFields()).toEqual([]);
  await chooseWay('By amount');
  expect([YOU, 'Casey'].map(amountText)).toEqual(['', '']);
});

test("[LEDGER-288.3] is split Equally, with no items, once another phone's amount group with no split and even shares replaces the one saved By item", async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const ids = await members('Brisbane');
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    items: [
      { name: 'Wine', amount: '70.01', for: [YOU] },
      { name: 'Steak', amount: '30', for: ['Casey'] },
    ],
  });
  const dinner = await expenseTitled('Dinner');

  await receive(
    brisbane,
    await theirMoney(dinner.id, {
      amountMinor: 9000,
      currency: 'USD',
      payments: [{ participant: ids.Casey, amountMinor: 9000 }],
      shares: [
        { participant: ids.Taylor, amountMinor: 4500 },
        { participant: ids.Casey, amountMinor: 4500 },
      ],
    }),
  );

  const lines = await dinnerDetails();
  expect(howItWasSplit(lines)).toEqual([
    'HOW IT WAS SPLIT',
    'Split',
    'Equally',
  ]);
  expect(lines).not.toContain('Wine');
  expect(lines).not.toContain('Steak');
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('Equally');
  await chooseWay('By item');
  expect(itemCount()).toBe(0);
});

test("[LEDGER-288.3] [SYNC-391.2] takes another phone's way once its amount group differs only in the split it carries: By amount, with its amounts, and no percentages", async () => {
  const { brisbane, dinner } = await withPercentDinner();
  const ids = await members('Brisbane');
  const theirs = await seventyThirty();

  await receive(
    brisbane,
    await theirMoney(dinner.id, {
      ...theirs,
      split: {
        way: 'amount',
        participants: [ids.Taylor, ids.Casey],
        rows: [row(7001, [ids.Taylor]), row(3000, [ids.Casey])],
        rest: EVERYONE,
      },
    } as Money),
  );

  expect(await expenseTitled('Dinner')).toMatchObject(stored(theirs));
  const details = await dinnerDetails();
  expect(details).toEqual(expect.arrayContaining(['$70.01', '$30.00']));
  expect(howItWasSplit(details)).toEqual([
    'HOW IT WAS SPLIT',
    'Split',
    'By amount',
    YOU,
    '$70.01',
    'Casey',
    '$30.00',
  ]);
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By amount');
  expect([YOU, 'Casey'].map(amountText)).toEqual(['70.01', '30.00']);
  await chooseWay('By percentage');
  expect([YOU, 'Casey'].map(percentageText)).toEqual(['', '']);
});

test("[LEDGER-288.3] [SYNC-391.2] has no way once another phone's amount group differs only in that it carries no split", async () => {
  const { brisbane, dinner } = await withPercentDinner();

  await receive(brisbane, await theirMoney(dinner.id, await seventyThirty()));

  const details = await dinnerDetails();
  expect(details).not.toContain('HOW IT WAS SPLIT');
  expect(details).toEqual(expect.arrayContaining(['$70.01', '$30.00']));
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('not selected');
  expect(resultShares()).toEqual(['$70.01', '$30.00']);
});

test('[LEDGER-288.3] [SYNC-391.2] keeps the way when another phone changes only who paid and its amount group carries the same split', async () => {
  const { brisbane, dinner } = await withPercentDinner();

  await receive(
    brisbane,
    await theirMoney(dinner.id, withTheirSplit(await seventyThirty('Taylor'))),
  );

  expect(howItWasSplit(await dinnerDetails())).toEqual(BY_PERCENTAGE_70_30);
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By percentage');
  expect([YOU, 'Casey'].map(percentageText)).toEqual(['70', '30']);
});

test("[LEDGER-288.3] [SYNC-391.2] takes the amount and the percentages of another phone's amount group", async () => {
  const { brisbane, dinner } = await withPercentDinner();
  const ids = await members('Brisbane');
  const theirs = await seventyThirty();

  await receive(
    brisbane,
    await theirMoney(dinner.id, {
      ...theirs,
      amountMinor: 9000,
      payments: [{ participant: ids.Casey, amountMinor: 9000 }],
      shares: [
        { participant: ids.Taylor, amountMinor: 5400 },
        { participant: ids.Casey, amountMinor: 3600 },
      ],
      split: byPercentage(ids, [60, 40]),
    } as Money),
  );

  expect(howItWasSplit(await dinnerDetails())).toEqual([
    'HOW IT WAS SPLIT',
    'Split',
    'By percentage',
    YOU,
    '60%',
    'Casey',
    '40%',
  ]);
  await openEditExpense(dinner.id);
  expect([YOU, 'Casey'].map(percentageText)).toEqual(['60', '40']);
});

test("[LEDGER-288.3] [SYNC-435.2] has no way once another phone's amount group, with the same shares, carries a split this app does not write: Equally", async () => {
  const { brisbane, dinner } = await withPercentDinner();
  const ids = await members('Brisbane');

  await receive(
    brisbane,
    await theirMoney(dinner.id, {
      ...(await seventyThirty()),
      split: {
        way: 'equally',
        participants: [ids.Taylor, ids.Casey],
        rows: [],
        rest: EVERYONE,
      },
    } as Money),
  );

  expect(await dinnerDetails()).not.toContain('HOW IT WAS SPLIT');
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('not selected');
  expect(resultShares()).toEqual(['$70.01', '$30.00']);
});

test('[LEDGER-288.3] keeps the way when an event changes only the title', async () => {
  const { brisbane, dinner } = await withPercentDinner();

  await receive(
    brisbane,
    changed(
      'expense',
      dinner.id,
      at(T120),
      { title: 'Supper' },
      { title: stamped(0) },
    ),
  );

  await openFromGroup('Brisbane', 'Supper');
  expect(howItWasSplit(detailLinesOn('Groups'))).toEqual(BY_PERCENTAGE_70_30);
  await goBackFrom('Expense');
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By percentage');
  expect([YOU, 'Casey'].map(percentageText)).toEqual(['70', '30']);
});

/**
 * Brisbane is a shared ledger with Dinner, added at LATER/0 and split evenly between
 * Blake, Taylor and Casey, which you then split by percentage at LATER/1: Blake 50,
 * Taylor 25, Casey 25.
 */
async function withYourPercentages() {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await addDinner();
  const dinner = await expenseTitled('Dinner');
  await openEditExpense(dinner.id);
  await chooseWay('By percentage');
  await fillPercentages(['Blake', '50'], [YOU, '25'], ['Casey', '25']);
  await press('Save');
  await expectFormClosed();
  return { brisbane, dinner };
}

test('[LEDGER-288.3] [LEDGER-154.1] [SYNC-132.1] brings your way back, with its percentages, when Use Mine saves your amount group again', async () => {
  const { brisbane, dinner } = await withYourPercentages();
  const ids = await members('Brisbane');
  await receive(brisbane, await theirMoney(dinner.id, await moneyOf(9000)));

  await openFromGroup('Brisbane', 'Dinner');
  await pressInBlockOn('Groups', USE_MINE);
  await waitFor(() => expect(detailLinesOn('Groups')).not.toContain(MARK));

  expect(howItWasSplit(detailLinesOn('Groups'))).toEqual([
    'HOW IT WAS SPLIT',
    'Split',
    'By percentage',
    'Blake',
    '50%',
    YOU,
    '25%',
    'Casey',
    '25%',
  ]);
  await goBackFrom('Expense');
  expect((await expenseTitled('Dinner')).shares).toEqual([
    { participant: ids.Blake, amountMinor: 5001 },
    { participant: ids.Taylor, amountMinor: 2500 },
    { participant: ids.Casey, amountMinor: 2500 },
  ]);
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By percentage');
  expect(['Blake', YOU, 'Casey'].map(percentageText)).toEqual([
    '50',
    '25',
    '25',
  ]);
  expect(resultShares()).toEqual(['$50.01', '$25.00', '$25.00']);
});

test('[LEDGER-288.3] [LEDGER-154.1] [LEDGER-56.8] brings your way back when Use Mine saves your amount group again, though a save changed the title while the expense needed review', async () => {
  const { brisbane, dinner } = await withYourPercentages();
  const ids = await members('Brisbane');
  await receive(brisbane, await theirMoney(dinner.id, await moneyOf(9000)));
  // 30.00 each is what Equally gives, so the form has that way; the save changes only the
  // title, so the amount group and its way stay as they are (LEDGER-56.8).
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('Equally');
  await fillForm({ title: 'Supper' });
  await press('Save');
  await expectFormClosed();

  await openFromGroup('Brisbane', 'Supper');
  await pressInBlockOn('Groups', USE_MINE);
  await waitFor(() => expect(detailLinesOn('Groups')).not.toContain(MARK));

  expect(howItWasSplit(detailLinesOn('Groups'))).toEqual([
    'HOW IT WAS SPLIT',
    'Split',
    'By percentage',
    'Blake',
    '50%',
    YOU,
    '25%',
    'Casey',
    '25%',
  ]);
  await goBackFrom('Expense');
  expect((await expenseTitled('Supper')).shares).toEqual([
    { participant: ids.Blake, amountMinor: 5001 },
    { participant: ids.Taylor, amountMinor: 2500 },
    { participant: ids.Casey, amountMinor: 2500 },
  ]);
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By percentage');
  expect(['Blake', YOU, 'Casey'].map(percentageText)).toEqual([
    '50',
    '25',
    '25',
  ]);
  expect(resultShares()).toEqual(['$50.01', '$25.00', '$25.00']);
});

/** Brisbane's Dinner between you and Casey, By item: Wine 25 for you, Steak 70, and a discount. */
const withDiscount = (discount: string) => ({
  group: 'Brisbane',
  payer: 'Casey',
  sharers: [YOU, 'Casey'],
  items: [
    { name: 'Wine', amount: '25', for: [YOU] },
    { name: 'Steak', amount: '70' },
  ],
  discount,
});
/** Its details with 20 off. */
const BY_ITEM_LESS_20 = [
  'HOW IT WAS SPLIT',
  'Split',
  'By item',
  'Wine',
  YOU,
  '$25.00',
  'Steak',
  'Everyone',
  '$70.00',
  'Discount',
  '-$20.00',
  'Left over $25.01',
  'Shared equally',
];

test('[LEDGER-288.3] [LEDGER-154.1] [SYNC-132.1] brings your items back with their discount when Use Mine saves your amount group again', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await addDinner();
  const dinner = await expenseTitled('Dinner');
  await openEditExpense(dinner.id);
  await pressSharers('Blake');
  await chooseWay('By item');
  await addItems([YOU, 'Casey'], ...withDiscount('20').items);
  await fillDiscount('20');
  await press('Save');
  await expectFormClosed();
  const mine = (await expenseTitled('Dinner')).shares;
  expect(mine.map((share) => share.amountMinor)).toEqual([5987, 4014]);
  await receive(brisbane, await theirMoney(dinner.id, await moneyOf(9000)));
  expect(howItWasSplit(await dinnerDetails())).toEqual([
    'HOW IT WAS SPLIT',
    'Split',
    'Equally',
  ]);

  await openFromGroup('Brisbane', 'Dinner');
  await pressInBlockOn('Groups', USE_MINE);
  await waitFor(() => expect(detailLinesOn('Groups')).not.toContain(MARK));

  expect(howItWasSplit(detailLinesOn('Groups'))).toEqual(BY_ITEM_LESS_20);
  await goBackFrom('Expense');
  expect((await expenseTitled('Dinner')).shares).toEqual(mine);
  await openEditExpense(dinner.id);
  expect(discountText()).toBe('20.00');
});

test('[LEDGER-288.3] keeps the way when the event this phone wrote for the expense comes back', async () => {
  const { brisbane, dinner } = await withPercentDinner();

  await receiveOwn(brisbane);

  expect(howItWasSplit(await dinnerDetails())).toEqual(BY_PERCENTAGE_70_30);
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By percentage');
  expect([YOU, 'Casey'].map(percentageText)).toEqual(['70', '30']);
});

test("[LEDGER-288.3] keeps the way when another phone's amount group is the earlier one and does not replace this phone's", async () => {
  const { brisbane, dinner } = await withYourPercentages();
  const ids = await members('Brisbane');
  const yours = [
    { participant: ids.Blake, amountMinor: 5001 },
    { participant: ids.Taylor, amountMinor: 2500 },
    { participant: ids.Casey, amountMinor: 2500 },
  ];
  expect((await expenseTitled('Dinner')).shares).toEqual(yours);

  // Phone-b's change is stamped after LATER/0 and before this phone's LATER/1.
  await receive(
    brisbane,
    changed(
      'expense',
      dinner.id,
      at(LATER),
      { money: await moneyOf(9000) },
      { money: stamped(0) },
    ),
  );

  expect((await expenseTitled('Dinner')).shares).toEqual(yours);
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By percentage');
  expect(['Blake', YOU, 'Casey'].map(percentageText)).toEqual([
    '50',
    '25',
    '25',
  ]);
});

test("[LEDGER-288.3] [SYNC-127.4] forgets the way once a snapshot replaces the amount group with another phone's", async () => {
  const { brisbane, dinner } = await withPercentDinner();
  const ids = await members('Brisbane');
  const theirs = {
    amountMinor: 9000,
    currency: 'USD',
    payments: [{ participant: ids.Casey, amountMinor: 9000 }],
    shares: [
      { participant: ids.Taylor, amountMinor: 6000 },
      { participant: ids.Casey, amountMinor: 3000 },
    ],
  };
  const database = appDatabase();
  const records = await snapshotRecords(database, brisbane);

  const taken = await database.transaction(async (tx) =>
    importSnapshot(
      tx,
      {
        version: 1,
        eventVersion: 1,
        groupId: brisbane,
        sequence: 0,
        uncategorized: (await groupUncategorized(tx, brisbane)).id,
        records: records.map((record) =>
          record.type === 'expense' && record.id === dinner.id
            ? {
                ...record,
                units: {
                  ...record.units,
                  money: { value: theirs, stamp: at(T120) },
                },
              }
            : record,
        ),
      },
      1,
    ),
  );

  expect(taken).toBe(true);
  expect(await expenseTitled('Dinner')).toMatchObject(stored(theirs));
  expect(await dinnerDetails()).not.toContain('HOW IT WAS SPLIT');
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('not selected');
  expect(resultShares()).toEqual(['$60.00', '$30.00']);
});

test("[LEDGER-288.3] [SYNC-351.1] [SYNC-391.2] has the percentages it had before when this phone's change of them is refused and taken back", async () => {
  const { brisbane, dinner } = await withPercentDinner();
  const first = stored(await seventyThirty());
  await receiveOwn(brisbane);
  await openEditExpense(dinner.id);
  await fillPercentages([YOU, '60'], ['Casey', '40']);
  await press('Save');
  await expectFormClosed();
  expect((await expenseTitled('Dinner')).shares).not.toEqual(first.shares);

  await refuseOwn(brisbane);

  await waitFor(async () =>
    expect(await expenseTitled('Dinner')).toMatchObject(first),
  );
  expect(howItWasSplit(await dinnerDetails())).toEqual(BY_PERCENTAGE_70_30);
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By percentage');
  expect([YOU, 'Casey'].map(percentageText)).toEqual(['70', '30']);
  expect(resultShares()).toEqual(['$70.01', '$30.00']);
});

test("[LEDGER-288.3] [SYNC-351.1] [SYNC-391.2] has the discount it had before when this phone's change of it is refused and taken back", async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await addGroupExpense(withDiscount('20'));
  const dinner = await expenseTitled('Dinner');
  await receiveOwn(brisbane);
  await openEditExpense(dinner.id);
  await fillDiscount('45');
  await press('Save');
  await expectFormClosed();
  expect((await expenseTitled('Dinner')).shares).not.toEqual(dinner.shares);

  await refuseOwn(brisbane);

  await waitFor(async () =>
    expect((await expenseTitled('Dinner')).shares).toEqual(dinner.shares),
  );
  expect(howItWasSplit(await dinnerDetails())).toEqual(BY_ITEM_LESS_20);
  await openEditExpense(dinner.id);
  expect(discountText()).toBe('20.00');
});

// The mark's block

test('[LEDGER-152.5] writes each share after its name when an amount group is no even split, and the way under an amount group that carries one, so amount groups that differ only in the shares can be told apart', async () => {
  const { brisbane, dinner } = await withYourPercentages();

  await receive(
    brisbane,
    await theirMoney(dinner.id, await moneyOf(10001, { payer: 'Taylor' })),
  );

  expect(await wholeSidesOf('Brisbane', 'Dinner')).toEqual({
    current: sideOf('$100.01', YOU, ['Blake', YOU, 'Casey']),
    yours: [
      ...sideOf('$100.01', 'Casey', [
        'Blake $50.01',
        `${YOU} $25.00`,
        'Casey $25.00',
      ]),
      'Split by percentage',
    ],
  });
});

// The mark's block and the way (LEDGER-152.5)

/** 100.00 USD that Casey pays, with 50.00 each for Taylor and Casey, and the split `split` when given. */
const halves = (ids: Ids, split?: unknown) =>
  ({
    amountMinor: 10000,
    currency: 'USD',
    payments: [{ participant: ids.Casey, amountMinor: 10000 }],
    shares: [
      { participant: ids.Taylor, amountMinor: 5000 },
      { participant: ids.Casey, amountMinor: 5000 },
    ],
    ...(split ? { split } : {}),
  }) as Money;

/**
 * Brisbane is a shared ledger with Lunch, 100.00 that Casey pays, split evenly between
 * Taylor and Casey at LATER/0; you then split it By percentage, 50 and 50, at LATER/1.
 */
async function withYourHalves() {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    title: 'Lunch',
    amount: '100.00',
  });
  const lunch = await expenseTitled('Lunch');
  await openEditExpense(lunch.id);
  await chooseWay('By percentage');
  await fillPercentages([YOU, '50'], ['Casey', '50']);
  await press('Save');
  await expectFormClosed();
  const ids = await members('Brisbane');
  /** Phone-b's amount group with the same shares, split By amount: it had not seen yours. */
  const theirs = halves(ids, {
    way: 'amount',
    participants: [ids.Taylor, ids.Casey],
    rows: [row(5000, [ids.Taylor]), row(5000, [ids.Casey])],
    rest: EVERYONE,
  });
  return { brisbane, lunch, ids, theirs };
}

test('[LEDGER-152.5] names the way under each amount group that carries a split, so amount groups that differ only in the way can be told apart', async () => {
  const { brisbane, lunch, theirs } = await withYourHalves();

  await receive(brisbane, await theirMoney(lunch.id, theirs));

  const side = sideOf('$100.00', 'Casey', [YOU, 'Casey']);
  expect(await wholeSidesOf('Brisbane', 'Lunch')).toEqual({
    current: [...side, 'Split by amount'],
    yours: [...side, 'Split by percentage'],
  });
});

/**
 * Brisbane is a shared ledger with Dinner, 100.01 By item: "Wine" 70.01 for Taylor and
 * "Steak" 30 for Casey. You renamed "Wine" "Red wine", and phone-b, which had not seen
 * that, renamed "Steak" "Ribeye": the two amount groups differ only in an item's name.
 */
async function withRenamedItems() {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const ids = await members('Brisbane');
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    items: [
      { name: 'Wine', amount: '70.01', for: [YOU] },
      { name: 'Steak', amount: '30', for: ['Casey'] },
    ],
  });
  const dinner = await expenseTitled('Dinner');
  await openEditExpense(dinner.id);
  await fillItem(1, { name: 'Red wine' });
  await press('Save');
  await expectFormClosed();

  await receive(
    brisbane,
    await theirMoney(dinner.id, {
      ...(await seventyThirty()),
      split: {
        way: 'item',
        participants: [ids.Taylor, ids.Casey],
        rows: [
          row(7001, [ids.Taylor], 'Wine'),
          row(3000, [ids.Casey], 'Ribeye'),
        ],
        rest: EVERYONE,
      },
    } as Money),
  );
  return { brisbane, dinner, ids };
}

test('[LEDGER-152.5] says that only the details of the split differ when every line of the two amount groups is the same, and shows the current items below', async () => {
  await withRenamedItems();

  const side = [
    ...sideOf('$100.01', 'Casey', [`${YOU} $70.01`, 'Casey $30.00']),
    'Split by item',
  ];
  expect(await wholeSidesOf('Brisbane', 'Dinner')).toEqual({
    current: side,
    yours: [...side, 'Only the details of the split differ.'],
  });
  const how = howItWasSplit(await dinnerDetails());
  expect(how).toEqual(expect.arrayContaining(['Wine', 'Ribeye']));
  expect(how).not.toContain('Red wine');
});

test('[LEDGER-152.5] [SYNC-14.2] counts two amount groups that differ only in the discount as different, and says that only the details of the split differ', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const ids = await members('Brisbane');
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    title: 'Lunch',
    amount: '100.00',
    items: [{ name: 'Soup', amount: '40' }],
  });
  const lunch = await expenseTitled('Lunch');
  await openEditExpense(lunch.id);
  await fillDiscount('5');
  await press('Save');
  await expectFormClosed();

  await receive(
    brisbane,
    await theirMoney(
      lunch.id,
      halves(ids, {
        way: 'item',
        participants: [ids.Taylor, ids.Casey],
        rows: [row(4000, [], 'Soup')],
        rest: EVERYONE,
        discountMinor: 1000,
      }),
    ),
  );

  const side = [...sideOf('$100.00', 'Casey', [YOU, 'Casey']), 'Split by item'];
  expect(await wholeSidesOf('Brisbane', 'Lunch')).toEqual({
    current: side,
    yours: [...side, 'Only the details of the split differ.'],
  });
  await openEditExpense(lunch.id);
  expect(discountText()).toBe('10.00');
});

test('[LEDGER-414.1] names who changed the current amount group under the line for its way', async () => {
  const { brisbane, lunch, ids, theirs } = await withYourHalves();
  await receive(
    brisbane,
    represents(OTHER, ids.Casey),
    await theirMoney(lunch.id, theirs),
  );

  const side = sideOf('$100.00', 'Casey', [YOU, 'Casey']);
  await expectWholeSides('Brisbane', 'Lunch', {
    current: [...side, 'Split by amount', 'Changed by Casey'],
    yours: [...side, 'Split by percentage'],
  });
});

test('[LEDGER-414.1] still says that only the details of the split differ: the line that names who changed the current amount group is not compared', async () => {
  const { brisbane, ids } = await withRenamedItems();
  await receive(brisbane, represents(OTHER, ids.Casey));

  const side = [
    ...sideOf('$100.01', 'Casey', [`${YOU} $70.01`, 'Casey $30.00']),
    'Split by item',
  ];
  await expectWholeSides('Brisbane', 'Dinner', {
    current: [...side, 'Changed by Casey'],
    yours: [...side, 'Only the details of the split differ.'],
  });
});

test('[LEDGER-152.5] shows no line for the way under an amount group split Equally, nor under one with no split, and no line about details when the amounts differ', async () => {
  const { brisbane, lunch, ids } = await withYourHalves();
  await openEditExpense(lunch.id);
  await chooseWay('Equally');
  await fillForm({ amount: '120.00' });
  await press('Save');
  await expectFormClosed();

  await receive(
    brisbane,
    await theirMoney(lunch.id, {
      amountMinor: 9000,
      currency: 'USD',
      payments: [{ participant: ids.Casey, amountMinor: 9000 }],
      shares: [
        { participant: ids.Taylor, amountMinor: 4000 },
        { participant: ids.Casey, amountMinor: 5000 },
      ],
    }),
  );

  expect(await wholeSidesOf('Brisbane', 'Lunch')).toEqual({
    current: sideOf('$90.00', 'Casey', [`${YOU} $40.00`, 'Casey $50.00']),
    yours: sideOf('$120.00', 'Casey', [YOU, 'Casey']),
  });
});

test('[LEDGER-152.5] [SYNC-391.2] takes the block off details that are open once a later event gives the amount group your split again, and shows that split', async () => {
  const { brisbane, lunch, ids, theirs } = await withYourHalves();
  await receive(brisbane, await theirMoney(lunch.id, theirs));
  await openFromGroup('Brisbane', 'Lunch');
  await waitFor(() => expect(detailLinesOn('Groups')).toContain(USE_MINE));

  await receive(
    brisbane,
    changed(
      'expense',
      lunch.id,
      at(T120 + MINUTE),
      { money: halves(ids, byPercentage(ids, [50, 50])) },
      { money: at(T120) },
    ),
  );

  await waitFor(() => expect(detailLinesOn('Groups')).not.toContain(MARK));
  expect(detailLinesOn('Groups')).not.toContain(USE_MINE);
  expect(howItWasSplit(detailLinesOn('Groups'))).toEqual([
    'HOW IT WAS SPLIT',
    'Split',
    'By percentage',
    YOU,
    '50%',
    'Casey',
    '50%',
  ]);
});

test('[LEDGER-152.5] [SYNC-391.2] takes the block off details that are open once a later event gives the amount group yours again, though only a split this app does not write left it and the stored expense stays as it was', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const ids = await members('Brisbane');
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    title: 'Lunch',
    amount: '100.00',
  });
  const lunch = await expenseTitled('Lunch');
  await openEditExpense(lunch.id);
  await fillForm({ amount: '120.00' });
  await press('Save');
  await expectFormClosed();
  /** Your amount group: 120.00 that Casey pays, 60.00 each, with no split. */
  const yours = {
    amountMinor: 12000,
    currency: 'USD',
    payments: [{ participant: ids.Casey, amountMinor: 12000 }],
    shares: [
      { participant: ids.Taylor, amountMinor: 6000 },
      { participant: ids.Casey, amountMinor: 6000 },
    ],
  } as Money;
  await receive(
    brisbane,
    await theirMoney(lunch.id, {
      ...yours,
      split: {
        way: 'equally',
        participants: [ids.Taylor, ids.Casey],
        rows: [],
        rest: EVERYONE,
      },
    } as Money),
  );
  await openFromGroup('Brisbane', 'Lunch');
  await waitFor(() => expect(detailLinesOn('Groups')).toContain(USE_MINE));
  const before = await expenseTitled('Lunch');

  await receive(
    brisbane,
    changed(
      'expense',
      lunch.id,
      at(T120 + MINUTE),
      { money: yours },
      { money: at(T120) },
    ),
  );

  await waitFor(() => expect(detailLinesOn('Groups')).not.toContain(MARK));
  expect(detailLinesOn('Groups')).not.toContain(USE_MINE);
  expect(await expenseTitled('Lunch')).toEqual(before);
});

// A form that was open while another phone changed only the split (LEDGER-56.8)

test("[LEDGER-56.8] [LEDGER-288.3] [SYNC-23.5] writes only the title, and the expense has the other phone's way, when that phone changed only the split while the form was open", async () => {
  const { brisbane, dinner } = await withPercentDinner();
  const ids = await members('Brisbane');
  await openEditExpense(dinner.id);
  await receive(
    brisbane,
    await theirMoney(dinner.id, {
      ...(await seventyThirty()),
      split: {
        way: 'amount',
        participants: [ids.Taylor, ids.Casey],
        rows: [row(7001, [ids.Taylor]), row(3000, [ids.Casey])],
        rest: EVERYONE,
      },
    } as Money),
  );

  const events = await eventsOf(async () => {
    await fillForm({ title: 'Supper' });
    await press('Save');
    await expectFormClosed();
  });

  expect(events).toHaveLength(1);
  expect(Object.keys((events[0] as { units: object }).units)).toEqual([
    'title',
  ]);
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By amount');
  expect([YOU, 'Casey'].map(amountText)).toEqual(['70.01', '30.00']);
});

// A group that is no shared ledger (LEDGER-56.8)

test('[LEDGER-56.8] [LEDGER-287.5] stores the new way of an expense of a group that is no shared ledger, and writes no event, when only the way changes', async () => {
  await startShared({ ...BRISBANE, Tokyo: ['Dana'] });
  await addGroupExpense({
    group: 'Tokyo',
    payer: 'Dana',
    sharers: [YOU, 'Dana'],
    amount: '100.00',
  });
  const dinner = await expenseTitled('Dinner');
  await openEditExpense(dinner.id);

  const events = await eventsOf(async () => {
    await chooseWay('By percentage');
    await fillPercentages([YOU, '50'], ['Dana', '50']);
    await press('Save');
    await expectFormClosed();
  });

  expect(events).toEqual([]);
  expect((await expenseTitled('Dinner')).shares).toEqual(dinner.shares);
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By percentage');
  expect([YOU, 'Dana'].map(percentageText)).toEqual(['50', '50']);
});
