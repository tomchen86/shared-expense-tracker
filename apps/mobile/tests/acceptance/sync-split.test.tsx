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
  fillAmounts,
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
  LATER,
  MINUTE,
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
  sideOf,
  sidesOf,
} from './sync-conflict-app';
import { receiveOwn, refuseOwn } from './sync-unapplied-app';

// How an expense was split, on a phone of a shared ledger (issue 323). The way and the
// percentages stay on the phone that saved them: events carry the shares alone. So this
// phone meets shares that no way it holds explains, and a way it holds can lose the
// amount group it belonged to. Starts as sync-amount-conflict.test.tsx does: Brisbane is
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

test('[LEDGER-284.3] splits shares the phone holds no way for By amount once it is chosen: empty amounts, all of it left over and shared equally, and Save enabled', async () => {
  const { dinner } = await withTheirShares();
  await openEditExpense(dinner.id);

  await chooseWay('By amount');

  expect([YOU, 'Casey'].map(amountText)).toEqual(['', '']);
  expect(leftOver()).toBe('Left over $100.01, Shared equally');
  expect(resultShares()).toEqual(['$50.01', '$50.00']);
  expect(formButton('Save').disabled).toBe(false);
});

test('[LEDGER-284.3] splits shares the phone holds no way for By item once it is chosen: no item, all of it left over and shared equally, and Save enabled', async () => {
  const { dinner } = await withTheirShares();
  await openEditExpense(dinner.id);

  await chooseWay('By item');

  expect(itemCount()).toBe(0);
  expect(leftOver()).toBe('Left over $100.01, Shared equally');
  expect(resultShares()).toEqual(['$50.01', '$50.00']);
  expect(formButton('Save').disabled).toBe(false);
});

test('[LEDGER-284.3] [LEDGER-55.5] shows the stored shares while the form has no way, says Equally and splits evenly while the amount differs, and has no way again once it is put back', async () => {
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

test('[LEDGER-284.3] [LEDGER-59.5] keeps the stored shares, with nothing to save, when someone is taken out of a split with no way and chosen again', async () => {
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

test('[LEDGER-284.3] [LEDGER-59.5] splits evenly, with Save enabled, once Equally is chosen after By percentage on a split that had no way', async () => {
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

test('[LEDGER-66.6] says nothing about how an expense was split when its shares are no even split and the phone holds no way for them', async () => {
  await withTheirShares();

  const details = await dinnerDetails();

  expect(details).not.toContain('HOW IT WAS SPLIT');
  expect(
    details.slice(details.indexOf('SPLIT'), details.indexOf('Group')),
  ).toEqual(['SPLIT', YOU, '$70.01', 'Casey', '$30.00']);
});

test('[LEDGER-56.7] [SYNC-23.3] writes only the title, and leaves shares that are no even split as they are, when only the title changes', async () => {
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

test("[LEDGER-56.7] [LEDGER-55.5] [LEDGER-284.3] [SYNC-23.3] keeps no way and the shares it opened with when another phone changes the amount while the form is open and the form reads again, and a title-only save leaves the other phone's money", async () => {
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

test('[LEDGER-56.7] [SYNC-23.3] keeps shares that are no even split when only the payer changes', async () => {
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

test('[LEDGER-56.7] splits evenly, as the form says, once the amount of shares that are no even split changes', async () => {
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

test('[LEDGER-287.3] [SYNC-22.1] writes the shares of an expense split by percentage in its first event, and nothing of the way', async () => {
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
          },
        },
        trashed: { value: false },
      },
    },
  ]);
});

test('[LEDGER-56.7] [SYNC-23.3] writes no event when only the way changes and every share stays what it was, and keeps the way', async () => {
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

  expect(events).toEqual([]);
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By percentage');
  expect([YOU, 'Casey'].map(percentageText)).toEqual(['50', '50']);
});

test('[LEDGER-56.7] [LEDGER-59.5] keeps new percentages, and writes no event, when only the percentages change and every share stays what it was', async () => {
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

  expect(events).toEqual([]);
  expect((await expenseTitled('Dinner')).shares).toEqual(shares);
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By percentage');
  expect([YOU, 'Casey'].map(percentageText)).toEqual(['80', '20']);
});

test('[LEDGER-287.3] [SYNC-22.1] writes the shares of an expense split By amount in its first event, and nothing of the way', async () => {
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
          },
        },
        trashed: { value: false },
      },
    },
  ]);
});

test('[LEDGER-287.3] writes the shares of an expense split By item in its first event, and nothing of the way or of the items', async () => {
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
          },
        },
      }),
    }),
  ]);
  expect(JSON.stringify(events)).not.toMatch(/Wine|Steak/);
});

test("[LEDGER-56.7] [LEDGER-59.5] keeps an item's new name, and writes no event, when only the name changes and every share stays what it was", async () => {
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

  expect(events).toEqual([]);
  expect((await expenseTitled('Dinner')).shares).toEqual(dinner.shares);
  expect(await dinnerDetails()).toContain('Red wine');
  await openEditExpense(dinner.id);
  expect(itemTexts()).toEqual([['Red wine', '20.00']]);
});

test('[LEDGER-56.7] keeps the items, and writes no event, when one item is made two and every share stays what it was', async () => {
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

  expect(events).toEqual([]);
  expect((await expenseTitled('Dinner')).shares).toEqual(dinner.shares);
  await openEditExpense(dinner.id);
  expect(itemTexts()).toEqual([
    ['', '20.00'],
    ['', '20.00'],
  ]);
});

test('[LEDGER-56.7] [SYNC-23.3] writes no event when only the way changes to By amount and every share stays what it was, and keeps the way', async () => {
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

  expect(events).toEqual([]);
  expect((await expenseTitled('Dinner')).shares).toEqual(dinner.shares);
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By amount');
  expect([YOU, 'Casey'].map(amountText)).toEqual(['50.00', '50.00']);
});

test('[LEDGER-56.7] [LEDGER-59.5] keeps the new way to split what is left over, and writes no event, when only that way changes and every share stays what it was', async () => {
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

  expect(events).toEqual([]);
  expect((await expenseTitled('Dinner')).shares).toEqual(dinner.shares);
  await openEditExpense(dinner.id);
  expect(leftOver()).toBe('Left over $60.00, In proportion');
});

test('[LEDGER-56.7] [LEDGER-59.5] keeps other people sharing what is left over, and writes no event, when only they change and every share stays what it was', async () => {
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

  expect(events).toEqual([]);
  expect((await expenseTitled('Dinner')).shares).toEqual(dinner.shares);
  await openEditExpense(dinner.id);
  expect(leftOver()).toBe('Left over $0.01, Shared equally');
  expect(rowValue('Between')).toBe('2 people');
});

test('[LEDGER-56.7] [LEDGER-59.5] keeps new percentages of what is left over, and writes no event, when only they change and every share stays what it was', async () => {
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

  expect(events).toEqual([]);
  expect((await expenseTitled('Dinner')).shares).toEqual(dinner.shares);
  await openEditExpense(dinner.id);
  expect(leftOver()).toBe('Left over $0.01, By percentage');
  expect([YOU, 'Casey', 'Blake'].map(leftOverPercentageText)).toEqual([
    '60',
    '40',
    '0',
  ]);
});

test('[LEDGER-287.3] [LEDGER-56.7] keeps nothing of By amount once an expense split By amount is saved By percentage, though every share stays what it was', async () => {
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

test("[LEDGER-56.7] does not store the form's way again when another phone replaced the shares while the form was open and the save changes only the title", async () => {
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

test("[LEDGER-56.7] does not store the form's way again when another phone replaced only who paid while the form was open and the save changes only the title", async () => {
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

test("[LEDGER-56.7] does not store the form's way again when another phone replaced the amount group while the form was open and then made it what it was, and the save changes only the title", async () => {
  const { brisbane, dinner } = await withPercentDinner();
  const opened = await seventyThirty();
  await openEditExpense(dinner.id);
  // First only the split the amount group carries changes (LEDGER-288.2), then it is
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

test("[LEDGER-56.7] [LEDGER-287.3] stores the form's way when another phone replaced the amount group while the form was open and the save writes the amount", async () => {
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

  const yours: Money = {
    amountMinor: 12000,
    currency: 'USD',
    payments: [{ participant: ids.Casey, amountMinor: 12000 }],
    shares: [
      { participant: ids.Taylor, amountMinor: 8400 },
      { participant: ids.Casey, amountMinor: 3600 },
    ],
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

test("[LEDGER-288.2] forgets the way once another phone's amount group replaces the one it was saved with", async () => {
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

test("[LEDGER-288.2] [LEDGER-284.3] forgets the way though another phone's amount group has the same shares, and still shows those shares", async () => {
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

test("[LEDGER-288.2] forgets By amount and its amounts once another phone's amount group replaces the one they were saved with, though the shares are the same", async () => {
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

test("[LEDGER-288.2] forgets By item and its items once another phone's amount group replaces the one they were saved with", async () => {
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

test("[LEDGER-288.2] [SYNC-391.1] forgets the way once another phone's amount group differs only in the split it carries, though that split says the same percentages", async () => {
  const { brisbane, dinner } = await withPercentDinner();
  const { payments, shares } = await seventyThirty();

  await receive(
    brisbane,
    await theirMoney(dinner.id, withTheirSplit(await seventyThirty())),
  );

  expect(await expenseTitled('Dinner')).toMatchObject({ payments, shares });
  const details = await dinnerDetails();
  expect(details).not.toContain('HOW IT WAS SPLIT');
  expect(details).toEqual(expect.arrayContaining(['$70.01', '$30.00']));
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('not selected');
  expect(resultShares()).toEqual(['$70.01', '$30.00']);
});

test('[LEDGER-288.2] keeps the way when an event changes only the title', async () => {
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

test('[LEDGER-288.2] [LEDGER-154.1] does not bring the way back when Use Mine saves your amount group again', async () => {
  const { brisbane, dinner } = await withYourPercentages();
  const ids = await members('Brisbane');
  await receive(brisbane, await theirMoney(dinner.id, await moneyOf(9000)));

  await openFromGroup('Brisbane', 'Dinner');
  await pressInBlockOn('Groups', USE_MINE);
  await waitFor(() => expect(detailLinesOn('Groups')).not.toContain(MARK));

  expect(detailLinesOn('Groups')).not.toContain('HOW IT WAS SPLIT');
  await goBackFrom('Expense');
  expect((await expenseTitled('Dinner')).shares).toEqual([
    { participant: ids.Blake, amountMinor: 5001 },
    { participant: ids.Taylor, amountMinor: 2500 },
    { participant: ids.Casey, amountMinor: 2500 },
  ]);
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('not selected');
  expect(resultShares()).toEqual(['$50.01', '$25.00', '$25.00']);
});

test('[LEDGER-288.2] [LEDGER-154.1] [LEDGER-56.7] forgets the way a save stored while the expense needed review when Use Mine saves your amount group again', async () => {
  const { brisbane, dinner } = await withYourPercentages();
  const ids = await members('Brisbane');
  await receive(brisbane, await theirMoney(dinner.id, await moneyOf(9000)));
  // 30.00 each is what Equally gives, so the form has that way, and nothing replaces the
  // amount group while it is open: this save stores Equally (LEDGER-56.7).
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('Equally');
  await fillForm({ title: 'Supper' });
  await press('Save');
  await expectFormClosed();

  await openFromGroup('Brisbane', 'Supper');
  await pressInBlockOn('Groups', USE_MINE);
  await waitFor(() => expect(detailLinesOn('Groups')).not.toContain(MARK));

  expect(detailLinesOn('Groups')).not.toContain('HOW IT WAS SPLIT');
  await goBackFrom('Expense');
  expect((await expenseTitled('Supper')).shares).toEqual([
    { participant: ids.Blake, amountMinor: 5001 },
    { participant: ids.Taylor, amountMinor: 2500 },
    { participant: ids.Casey, amountMinor: 2500 },
  ]);
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('not selected');
  expect(resultShares()).toEqual(['$50.01', '$25.00', '$25.00']);
});

test('[LEDGER-288.2] keeps the way when the event this phone wrote for the expense comes back', async () => {
  const { brisbane, dinner } = await withPercentDinner();

  await receiveOwn(brisbane);

  expect(howItWasSplit(await dinnerDetails())).toEqual(BY_PERCENTAGE_70_30);
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By percentage');
  expect([YOU, 'Casey'].map(percentageText)).toEqual(['70', '30']);
});

test("[LEDGER-288.2] keeps the way when another phone's amount group is the earlier one and does not replace this phone's", async () => {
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

test("[LEDGER-288.2] [SYNC-127.2] forgets the way once a snapshot replaces the amount group with another phone's", async () => {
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

test("[LEDGER-288.2] [SYNC-351.1] forgets the way when this phone's change of the percentages is refused and taken back", async () => {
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
  expect(await dinnerDetails()).not.toContain('HOW IT WAS SPLIT');
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('not selected');
  expect(percentageFields()).toEqual([]);
  expect(resultShares()).toEqual(['$70.01', '$30.00']);
});

// The mark's block

test('[LEDGER-152.3] writes each share after its name when an amount group is no even split, so amount groups that differ only in the shares can be told apart', async () => {
  const { brisbane, dinner } = await withYourPercentages();

  await receive(
    brisbane,
    await theirMoney(dinner.id, await moneyOf(10001, { payer: 'Taylor' })),
  );

  expect(await sidesOf('Brisbane', 'Dinner')).toEqual({
    current: sideOf('$100.01', YOU, ['Blake', YOU, 'Casey']),
    yours: sideOf('$100.01', 'Casey', [
      'Blake $50.01',
      `${YOU} $25.00`,
      'Casey $25.00',
    ]),
  });
});
