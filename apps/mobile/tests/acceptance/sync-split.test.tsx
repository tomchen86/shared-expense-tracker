import { waitFor } from '@testing-library/react-native';
import type { SyncStamp } from '@shared-expense/domain';
import {
  expectFormClosed,
  fillForm,
  formButton,
  openEditExpense,
  press,
} from './ledger-expense-app';
import {
  addGroupExpense,
  choosePayer,
  chooseWay,
  detailLinesOn,
  fillPercentages,
  percentageFields,
  percentageText,
  pressSharers,
  resultLines,
  rowValue,
} from './ledger-group-expense-app';
import { goBackFrom } from './group-details-app';
import {
  LATER,
  MINUTE,
  YOU,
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

// Shares this phone holds no way for

test('[LEDGER-284.1] [LEDGER-55.3] opens shares that are no even split as Equally, shows them as they are stored, and splits evenly only once the amount changes', async () => {
  const { dinner } = await withTheirShares();

  await openEditExpense(dinner.id);

  expect(rowValue('Split between')).toBe('2 people');
  expect(rowValue('Split')).toBe('Equally');
  expect(resultShares()).toEqual(['$70.01', '$30.00']);
  expect(formButton('Save').disabled).toBe(true);

  await fillForm({ amount: '90' });
  expect(resultShares()).toEqual(['$45.00', '$45.00']);

  await fillForm({ amount: '100.01' });
  expect(resultShares()).toEqual(['$70.01', '$30.00']);
});

test('[LEDGER-284.1] splits evenly in the new order once the order of the split changes', async () => {
  const { dinner } = await withTheirShares();
  await openEditExpense(dinner.id);

  await pressSharers(YOU, YOU);

  expect(resultLines()).toEqual([
    'Casey',
    '$50.01',
    'gets back $50.00',
    'Taylor (You)',
    '$50.00',
    'owes $50.00',
  ]);
});

test('[LEDGER-56.4] [SYNC-23.2] writes only the title, and leaves shares that are no even split as they are, when only the title changes', async () => {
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
});

test('[LEDGER-56.4] [SYNC-23.2] keeps shares that are no even split when only the payer changes', async () => {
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

test('[LEDGER-56.4] splits evenly, as the form says, once the amount of shares that are no even split changes', async () => {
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
});

// What an event carries of the way

test('[LEDGER-287.1] [SYNC-22.1] writes the shares of an expense split by percentage in its first event, and nothing of the way', async () => {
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

test('[LEDGER-56.4] [SYNC-23.2] writes no event when only the way changes and every share stays what it was, and keeps the way', async () => {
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

// A way whose amount group another phone replaced

test("[LEDGER-288.1] forgets the way once another phone's amount group replaces the one it was saved with", async () => {
  const { brisbane, dinner } = await withPercentDinner();
  expect(await dinnerDetails()).toContain('HOW IT WAS SPLIT');

  await receive(
    brisbane,
    await theirMoney(
      dinner.id,
      await moneyOf(9000, { sharers: ['Taylor', 'Casey'] }),
    ),
  );

  expect(await dinnerDetails()).not.toContain('HOW IT WAS SPLIT');
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('Equally');
  await chooseWay('By percentage');
  expect(percentageFields()).toEqual([
    'Taylor (You) percentage',
    'Casey percentage',
  ]);
  expect([YOU, 'Casey'].map(percentageText)).toEqual(['', '']);
});

test("[LEDGER-288.1] [LEDGER-284.1] forgets the way though another phone's amount group has the same shares, and still shows those shares", async () => {
  const { brisbane, dinner } = await withPercentDinner();

  await receive(
    brisbane,
    await theirMoney(dinner.id, await seventyThirty('Taylor')),
  );

  const details = await dinnerDetails();
  expect(details).not.toContain('HOW IT WAS SPLIT');
  expect(details).toEqual(expect.arrayContaining(['$70.01', '$30.00']));
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('Equally');
  expect(resultShares()).toEqual(['$70.01', '$30.00']);
});

test('[LEDGER-288.1] keeps the way when an event changes only the title', async () => {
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
  expect(detailLinesOn('Groups')).toContain('HOW IT WAS SPLIT');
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

test('[LEDGER-288.1] [LEDGER-154.1] does not bring the way back when Use Mine saves your amount group again', async () => {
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
  expect(rowValue('Split')).toBe('Equally');
  expect(resultShares()).toEqual(['$50.01', '$25.00', '$25.00']);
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
