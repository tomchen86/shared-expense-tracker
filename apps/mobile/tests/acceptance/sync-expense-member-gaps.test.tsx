import { waitFor, within } from '@testing-library/react-native';
import {
  EVERYONE_SETTLED,
  allBalancesLines,
  balanceLines,
  balancesLines,
  openBalances,
  showGroup,
} from './group-balances-app';
import { alertsShown, goBackFrom } from './group-details-app';
import {
  SAVE_FAILED,
  amountField,
  expectFormClosed,
  fillForm,
  formScreen,
  formTitle,
  nameOf,
  openEditExpense,
  openNewExpense,
  press,
  titleField,
} from './ledger-expense-app';
import {
  holdReadsInTurn,
  linesIn,
  shownInOrder,
} from './ledger-expense-list-app';
import {
  FORMER_MEMBER_LOCK,
  chooseGroup,
  choosePayers,
  chooseWay,
  closeCategorySheet,
  closeList,
  detailLinesOn,
  fillPaid,
  fillPercentages,
  groupCard,
  groupCardTitles,
  isRowDisabled,
  listOptions,
  openCategorySheet,
  openRow,
  paidText,
  pickGroup,
  percentageText,
  rowValue,
  setSplit,
  splitRows,
  togglePayers,
  toggleSharers,
} from './ledger-group-expense-app';
import { inFilters, rowOptionNames } from './ledger-list-filter-app';
import { openNewRepayment, repaymentListOptions } from './ledger-repayment-app';
import {
  expenseLines,
  openDeletedExpense,
  showDeletedExpenses,
} from './ledger-trash-app';
import {
  MINUTE,
  YOU,
  at,
  baseOf,
  categoryOf,
  changed,
  created,
  deleted,
  eachTestGetsAPhone,
  eventsOf,
  expenseTitled,
  groupId,
  members,
  receive,
  stamped,
  startShared,
} from './sync-app';
import { moneyOf, openFromGroup } from './sync-conflict-app';
import {
  DINNER_BALANCES,
  STRANGER,
  T120,
  T150,
  T180,
  repaid,
  startWithDinner,
} from './sync-repayment-app';

// Runs on iOS. Brisbane is a shared ledger of Taylor, Casey and Blake, phone-a is this phone
// and the clock stands at T+60000 (sync-app); with startWithDinner it has Dinner, 100.01 USD
// that Casey pays, split between Blake, Taylor and Casey (sync-repayment-app). The tests hand
// the app events of another phone, phone-b: an expense paid or shared under a member ID that
// Brisbane has no member and no former member for, and the removal of a member while New
// Expense or Edit Expense is open.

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

eachTestGetsAPhone('sync-expense-member-gaps-');

/** The ID of phone-b's Lunch. */
const LUNCH = 'e0000000-0000-4000-8000-0000000000e1';
/** Another member ID no member or former member of Brisbane has: by UTF-16 code units it comes before STRANGER. */
const OTHER_STRANGER = 'D0000000-0000-4000-8000-0000000000d9';

type Allocation = { participant: string; amountMinor: number };

/**
 * phone-b's Lunch at T+120000: 30.00 USD today that the ID that is no member pays, split
 * between Taylor and that ID, 15.00 each, unless `people` says who pays and shares.
 */
async function lunchCreated(
  people: { payments?: Allocation[]; shares?: Allocation[] } = {},
) {
  const ids = await members('Brisbane');
  return created('expense', LUNCH, at(T120), {
    title: 'Lunch',
    date: '2026-10-30',
    note: null,
    category: await categoryOf('Brisbane', 'Food & Dining'),
    money: {
      amountMinor: 3000,
      currency: 'USD',
      payments: [{ participant: STRANGER, amountMinor: 3000 }],
      shares: [
        { participant: ids.Taylor, amountMinor: 1500 },
        { participant: STRANGER, amountMinor: 1500 },
      ],
      ...people,
    },
    trashed: false,
  });
}

/** An event that makes that ID Brisbane's member Dana, at T+180000. */
const danaJoined = () =>
  created('member', STRANGER, at(T180), { name: 'Dana', removed: false });

/** phone-b removes the member from Brisbane, at T+120000. */
const removed = (memberId: string) =>
  changed('member', memberId, at(T120), { removed: true });

/** Dinner and Lunch; gives Brisbane's ID. */
async function startWithLunch() {
  const brisbane = await startWithDinner();
  await receive(brisbane, await lunchCreated());
  return brisbane;
}

/** The lines of the details open on the Groups tab from PAID BY up to HOW IT WAS SPLIT. */
function paidAndSplit() {
  const lines = detailLinesOn('Groups');
  return lines.slice(
    lines.indexOf('PAID BY'),
    lines.indexOf('HOW IT WAS SPLIT'),
  );
}

/** The names a list of the expense form offers, top to bottom, read with the list open and closed again. */
async function offeredIn(
  row: 'Paid by' | 'Split between',
  list: 'Who Paid?' | 'Split Between',
) {
  await openRow(row);
  const options = listOptions(list);
  await closeList(list);
  return options;
}

/** Whether the form shows what LEDGER-60.6 says under the amount field. */
const lockShown = () =>
  within(formScreen()).queryByText(FORMER_MEMBER_LOCK) !== null;

/** The money unit's value in the only event of `events`, which is an expense's. */
function moneyIn(events: Awaited<ReturnType<typeof eventsOf>>) {
  expect(events).toHaveLength(1);
  const [event] = events;
  const units = 'units' in event ? event.units : {};
  return (units as { money?: { value: unknown } }).money?.value;
}

// A payer or a sharer who is no member of the group

test('[LEDGER-410.1] shows the ID of a payer and sharer who is no member of the group on the card, in its accessible name and on the details', async () => {
  await startWithLunch();

  await showGroup('Brisbane');

  await waitFor(() =>
    expect(groupCardTitles('Brisbane')).toEqual(['Lunch', 'Dinner']),
  );
  const card = ['Lunch', '$30.00', 'Food & Dining', `Paid by ${STRANGER}`];
  expect(shownInOrder(linesIn(groupCard('Brisbane', 'Lunch')), card)).toEqual(
    card,
  );
  expect(nameOf(groupCard('Brisbane', 'Lunch'))).toBe(
    `Lunch, $30.00, Food & Dining, Paid by ${STRANGER}, Oct 30, 2026`,
  );
  await openFromGroup('Brisbane', 'Lunch');
  expect(paidAndSplit()).toEqual([
    'PAID BY',
    STRANGER,
    '$30.00',
    'SPLIT',
    YOU,
    '$15.00',
    STRANGER,
    '$15.00',
  ]);
  const yours = ['You paid', '$0.00', 'Your share', '$15.00'];
  expect(shownInOrder(detailLinesOn('Groups'), yours)).toEqual(yours);
});

test('[LEDGER-410.1] [LEDGER-242.2] shows that ID on the read-only details of the expense in Deleted Expenses', async () => {
  const brisbane = await startWithLunch();
  await receive(
    brisbane,
    changed('expense', LUNCH, at(T150), { trashed: true }),
  );

  await showDeletedExpenses('Brisbane');
  await openDeletedExpense('Lunch');

  const paid = ['PAID BY', STRANGER, '$30.00', 'SPLIT', YOU, '$15.00'];
  expect(shownInOrder(expenseLines('Groups'), paid)).toEqual(paid);
});

test('[LEDGER-410.1] [LEDGER-130.1] offers that ID under Paid by in Filters', async () => {
  await startWithLunch();
  await showGroup('Brisbane');

  const offered = await inFilters('Brisbane', () => rowOptionNames('Paid by'));

  expect(offered).toContain(STRANGER);
});

test('[LEDGER-410.1] does not offer that ID in Who Paid? or Split Between of New Expense', async () => {
  await startWithLunch();

  await openNewExpense();
  await chooseGroup('Brisbane');

  const everyone = [YOU, 'Casey', 'Blake'];
  expect(
    (await offeredIn('Paid by', 'Who Paid?')).map(([name]) => name),
  ).toEqual(everyone);
  expect(
    (await offeredIn('Split between', 'Split Between')).map(([name]) => name),
  ).toEqual(everyone);
});

test('[LEDGER-410.1] does not offer that ID in From or To of New Repayment', async () => {
  await startWithLunch();

  await openNewRepayment('Brisbane');

  for (const row of ['From', 'To'] as const) {
    const names = repaymentListOptions(row).map(([name]) => name);
    expect(names.length).toBeGreaterThan(0);
    expect(names).not.toContain(STRANGER);
  }
});

test('[LEDGER-410.1] shows the name instead once the member’s own event arrives, on the details that are open and on the card', async () => {
  const brisbane = await startWithLunch();
  await openFromGroup('Brisbane', 'Lunch');
  expect(paidAndSplit()).toContain(STRANGER);

  await receive(brisbane, danaJoined());

  await waitFor(() =>
    expect(paidAndSplit()).toEqual([
      'PAID BY',
      'Dana',
      '$30.00',
      'SPLIT',
      YOU,
      '$15.00',
      'Dana',
      '$15.00',
    ]),
  );
  await goBackFrom('Expense');
  await waitFor(() =>
    expect(linesIn(groupCard('Brisbane', 'Lunch'))).toContain('Paid by Dana'),
  );
});

// Edit Expense of such an expense

test('[LEDGER-411.1] names that ID on Edit Expense and locks the amount, the payer and the split as for a former member, with the same sentence', async () => {
  await startWithLunch();

  await openEditExpense(LUNCH);

  expect(splitRows()).toEqual([
    'Group, Brisbane',
    `Paid by, ${STRANGER}`,
    'Split between, 2 people',
    'Split, Equally',
  ]);
  expect(amountField()).toBeDisabled();
  expect(isRowDisabled('Paid by')).toBe(true);
  expect(isRowDisabled('Split between')).toBe(true);
  expect(isRowDisabled('Split')).toBe(true);
  expect(lockShown()).toBe(true);
  expect(titleField()).not.toBeDisabled();
});

test('[LEDGER-411.1] [SYNC-23.5] saves a changed title of such an expense, keeps its payments and shares, and writes an event with the title alone', async () => {
  await startWithLunch();
  const before = await expenseTitled('Lunch');
  await openEditExpense(LUNCH);

  const events = await eventsOf(async () => {
    await fillForm({ title: 'Brunch' });
    await press('Save');
    await expectFormClosed();
  });

  const saved = await expenseTitled('Brunch');
  expect(saved.payments).toEqual([
    { participant: STRANGER, amountMinor: 3000 },
  ]);
  expect(saved.payments).toEqual(before.payments);
  expect(saved.shares).toEqual(before.shares);
  expect(
    events.map((event) => ('units' in event ? event.units : event)),
  ).toEqual([{ title: { value: 'Brunch', base: at(T120) } }]);
});

test('[LEDGER-411.1] no longer locks Edit Expense once that ID is a member of the group, and names them', async () => {
  const brisbane = await startWithLunch();
  await receive(brisbane, danaJoined());

  await openEditExpense(LUNCH);

  expect(rowValue('Paid by')).toBe('Dana');
  expect(rowValue('Split between')).toBe('2 people');
  expect(amountField()).not.toBeDisabled();
  expect(isRowDisabled('Paid by')).toBe(false);
  expect(isRowDisabled('Split between')).toBe(false);
  expect(isRowDisabled('Split')).toBe(false);
  expect(lockShown()).toBe(false);
});

test('[LEDGER-411.1] [SYNC-23.5] saves the amount typed on an Edit Expense that opened unlocked, though an event brought that ID into the split while the form was open', async () => {
  const brisbane = await startWithDinner();
  const ids = await members('Brisbane');
  const dinner = await expenseTitled('Dinner');
  await openEditExpense(dinner.id);
  await fillForm({ amount: '90' });
  await receive(
    brisbane,
    changed(
      'expense',
      dinner.id,
      at(T120),
      {
        money: {
          ...(await moneyOf(10001)),
          shares: [
            { participant: ids.Taylor, amountMinor: 5001 },
            { participant: STRANGER, amountMinor: 5000 },
          ],
        },
      },
      { money: stamped(0) },
    ),
  );
  // The form reads again: what it reads now does not lock it.
  await openCategorySheet();
  await closeCategorySheet();
  expect(amountField()).not.toBeDisabled();
  expect(isRowDisabled('Paid by')).toBe(false);
  expect(lockShown()).toBe(false);

  const events = await eventsOf(async () => {
    await press('Save');
    await expectFormClosed();
  });

  // The form opened with Blake, Taylor and Casey in the split, so it saves them.
  const yours = await moneyOf(9000);
  const saved = await expenseTitled('Dinner');
  expect(saved.amountMinor).toBe(9000);
  expect(saved.payments).toEqual(yours.payments);
  expect(saved.shares).toEqual(yours.shares);
  expect(moneyIn(events)).toMatchObject({
    amountMinor: 9000,
    payments: yours.payments,
    shares: yours.shares,
  });
  expect(baseOf(events[0], 'money')).toEqual(stamped(0));
});

test('[LEDGER-411.1] [SYNC-23.5] saves only the title typed on an Edit Expense that opened unlocked, though an event brought that ID into the split while the form was open: the payments and shares stay as the event left them', async () => {
  const brisbane = await startWithDinner();
  const ids = await members('Brisbane');
  const dinner = await expenseTitled('Dinner');
  await openEditExpense(dinner.id);
  await fillForm({ title: 'Supper' });
  const theirs = {
    ...(await moneyOf(10001)),
    shares: [
      { participant: ids.Taylor, amountMinor: 5001 },
      { participant: STRANGER, amountMinor: 5000 },
    ],
  };
  await receive(
    brisbane,
    changed(
      'expense',
      dinner.id,
      at(T120),
      { money: theirs },
      { money: stamped(0) },
    ),
  );
  await openCategorySheet();
  await closeCategorySheet();
  expect(amountField()).not.toBeDisabled();
  expect(lockShown()).toBe(false);
  const shown = alertsShown().length;

  const events = await eventsOf(async () => {
    await press('Save');
    await expectFormClosed();
  });

  // The user changed no money, so Save checks none: the ID that is no member stays in the split.
  expect(alertsShown()).toHaveLength(shown);
  const saved = await expenseTitled('Supper');
  expect(saved.amountMinor).toBe(10001);
  expect(saved.payments).toEqual(theirs.payments);
  expect(saved.shares).toEqual(theirs.shares);
  expect(
    events.map((event) => ('units' in event ? event.units : event)),
  ).toEqual([{ title: { value: 'Supper', base: stamped(0) } }]);
});

test('[LEDGER-411.1] [SYNC-23.5] keeps an Edit Expense that opened locked locked, though that ID became a member while the form was open: a changed title is saved, the payments and shares stay, and the event has the title alone', async () => {
  const brisbane = await startWithLunch();
  const before = await expenseTitled('Lunch');
  await openEditExpense(LUNCH);
  expect(isRowDisabled('Paid by')).toBe(true);

  await receive(brisbane, danaJoined());
  // The form reads again: what it reads now would not lock it.
  await openCategorySheet();
  await closeCategorySheet();

  expect(amountField()).toBeDisabled();
  expect(isRowDisabled('Paid by')).toBe(true);
  expect(isRowDisabled('Split between')).toBe(true);
  expect(isRowDisabled('Split')).toBe(true);
  expect(lockShown()).toBe(true);

  const events = await eventsOf(async () => {
    await fillForm({ title: 'Brunch' });
    await press('Save');
    await expectFormClosed();
  });

  const saved = await expenseTitled('Brunch');
  expect(saved.payments).toEqual([
    { participant: STRANGER, amountMinor: 3000 },
  ]);
  expect(saved.payments).toEqual(before.payments);
  expect(saved.shares).toEqual(before.shares);
  expect(
    events.map((event) => ('units' in event ? event.units : event)),
  ).toEqual([{ title: { value: 'Brunch', base: at(T120) } }]);
});

// Balances

test('[GROUPS-204.1] lists that ID in Balances after the members, with what it paid and its share, so the nets still add up to nothing', async () => {
  await startWithLunch();
  await showGroup('Brisbane');
  await waitFor(() =>
    expect(balanceLines('Brisbane')).toEqual(['You owe: $48.34']),
  );

  await openBalances('Brisbane');

  expect(balancesLines()).toEqual([
    'Taylor (You)',
    'Owes $48.34',
    'Paid $0.00 · Share $48.34',
    'Casey',
    'Is Owed $66.68',
    'Paid $100.01 · Share $33.33',
    'Blake',
    'Owes $33.34',
    'Paid $0.00 · Share $33.34',
    STRANGER,
    'Is Owed $15.00',
    'Paid $30.00 · Share $15.00',
  ]);
});

test('[GROUPS-204.1] [GROUPS-181.1] lists two IDs that are no members, one paying for the other, in the order of their UTF-16 code units, and does not say Everyone is settled up', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await receive(
    brisbane,
    await lunchCreated({
      shares: [{ participant: OTHER_STRANGER, amountMinor: 3000 }],
    }),
  );
  await showGroup('Brisbane');
  await waitFor(() => expect(balanceLines('Brisbane')).toEqual(['Settled up']));

  await openBalances('Brisbane');

  expect(allBalancesLines()).not.toContain(EVERYONE_SETTLED);
  expect(balancesLines()).toEqual([
    'Taylor (You)',
    'Settled up',
    'Paid $0.00 · Share $0.00',
    'Casey',
    'Settled up',
    'Paid $0.00 · Share $0.00',
    'Blake',
    'Settled up',
    'Paid $0.00 · Share $0.00',
    OTHER_STRANGER,
    'Owes $30.00',
    'Paid $0.00 · Share $30.00',
    STRANGER,
    'Is Owed $30.00',
    'Paid $30.00 · Share $0.00',
  ]);
});

test('[GROUPS-204.1] [GROUPS-196.1] gives an ID that an expense and a repayment both name one row', async () => {
  const brisbane = await startWithLunch();
  await receive(brisbane, await repaid(at(T120, 1), { payer: STRANGER }));
  await showGroup('Brisbane');

  await openBalances('Brisbane');

  await waitFor(() => expect(balancesLines()).toContain(STRANGER));
  expect(balancesLines().filter((line) => line === STRANGER)).toHaveLength(1);
  expect(balancesLines().slice(-4)).toEqual([
    STRANGER,
    'Is Owed $65.00',
    'Paid $30.00 · Share $15.00',
    'Repaid $50.00 · Received $0.00',
  ]);
});

test('[GROUPS-204.1] [GROUPS-196.1] [GROUPS-71.3] lists an ID only an expense names and an ID only a repayment names together, after the former member, in the order of their UTF-16 code units', async () => {
  const brisbane = await startWithDinner();
  const ids = await members('Brisbane');
  // By UTF-16 code units OTHER_STRANGER, which only Lunch names, comes before STRANGER,
  // which only the repayment names. Blake, removed, keeps his share of Dinner.
  await receive(
    brisbane,
    await lunchCreated({
      payments: [{ participant: OTHER_STRANGER, amountMinor: 3000 }],
      shares: [
        { participant: ids.Taylor, amountMinor: 1500 },
        { participant: OTHER_STRANGER, amountMinor: 1500 },
      ],
    }),
    changed('member', ids.Blake, at(T120, 1), { removed: true }),
    await repaid(at(T150), { payer: STRANGER }),
  );
  await showGroup('Brisbane');
  await waitFor(() =>
    expect(balanceLines('Brisbane')).toEqual(['You owe: $48.34']),
  );

  await openBalances('Brisbane');

  expect(balancesLines()).toEqual([
    'Taylor (You)',
    'Owes $48.34',
    'Paid $0.00 · Share $48.34',
    'Casey',
    'Is Owed $16.68',
    'Paid $100.01 · Share $33.33',
    'Repaid $0.00 · Received $50.00',
    'Blake',
    'Owes $33.34',
    'Paid $0.00 · Share $33.34',
    OTHER_STRANGER,
    'Is Owed $15.00',
    'Paid $30.00 · Share $15.00',
    STRANGER,
    'Is Owed $50.00',
    'Paid $0.00 · Share $0.00',
    'Repaid $50.00 · Received $0.00',
  ]);
});

test('[GROUPS-204.1] lists that ID though its only share is 0, as settled up', async () => {
  const brisbane = await startWithDinner();
  const ids = await members('Brisbane');
  await receive(
    brisbane,
    await lunchCreated({
      payments: [{ participant: ids.Casey, amountMinor: 3000 }],
      shares: [
        { participant: ids.Taylor, amountMinor: 3000 },
        { participant: STRANGER, amountMinor: 0 },
      ],
    }),
  );
  await showGroup('Brisbane');
  await waitFor(() =>
    expect(groupCardTitles('Brisbane')).toEqual(['Lunch', 'Dinner']),
  );

  await openBalances('Brisbane');

  expect(balancesLines().slice(-3)).toEqual([
    STRANGER,
    'Settled up',
    'Paid $0.00 · Share $0.00',
  ]);
});

test('[GROUPS-204.1] does not list that ID once its only expense is in the trash', async () => {
  const brisbane = await startWithLunch();
  await receive(
    brisbane,
    changed('expense', LUNCH, at(T150), { trashed: true }),
  );
  await showGroup('Brisbane');
  await waitFor(() => expect(groupCardTitles('Brisbane')).toEqual(['Dinner']));

  await openBalances('Brisbane');

  expect(balancesLines()).toEqual(DINNER_BALANCES);
});

test('[GROUPS-204.1] lists them by name among the members once the member’s own event arrives, in Balances that are open', async () => {
  const brisbane = await startWithLunch();
  await showGroup('Brisbane');
  await openBalances('Brisbane');
  expect(balancesLines()).toContain(STRANGER);

  await receive(brisbane, danaJoined());

  await waitFor(() => expect(balancesLines()).toContain('Dana'));
  expect(balancesLines()).not.toContain(STRANGER);
  expect(balancesLines().slice(-3)).toEqual([
    'Dana',
    'Is Owed $15.00',
    'Paid $30.00 · Share $15.00',
  ]);
});

// A member another phone removes while the form is open

/** New Expense with Lunch, 100.00 in Brisbane, that Taylor and Blake pay, Blake 60. */
async function openLunchPaidWithBlake() {
  await openNewExpense();
  await fillForm({ amount: '100.00', title: 'Lunch' });
  await chooseGroup('Brisbane');
  await choosePayers(YOU, 'Blake');
  await fillPaid('Blake', '60');
}

test('[LEDGER-412.1] leaves an open New Expense as it is when another phone removes a payer: the rows, what was typed for them, and Who Paid?', async () => {
  const brisbane = await startWithDinner();
  const ids = await members('Brisbane');
  await openLunchPaidWithBlake();
  const rows = splitRows();
  expect(rows).toEqual([
    'Group, Brisbane',
    'Paid by, Taylor (You) and Blake',
    'Split between, Everyone',
    'Split, Equally',
  ]);

  await receive(brisbane, removed(ids.Blake));

  expect(splitRows()).toEqual(rows);
  expect(paidText('Blake')).toBe('60');
  expect(await offeredIn('Paid by', 'Who Paid?')).toEqual([
    [YOU, true],
    ['Casey', false],
    ['Blake', true],
  ]);
});

test('[LEDGER-412.1] saves the expense on Add with the payer another phone removed meanwhile, under their member ID on the phone and in the event, with no alert', async () => {
  const brisbane = await startWithDinner();
  const ids = await members('Brisbane');
  await openLunchPaidWithBlake();
  await receive(brisbane, removed(ids.Blake));
  const shown = alertsShown().length;

  const events = await eventsOf(async () => {
    await press('Add');
    await expectFormClosed();
  });

  expect(alertsShown()).toHaveLength(shown);
  const payments = [
    { participant: ids.Taylor, amountMinor: 4000 },
    { participant: ids.Blake, amountMinor: 6000 },
  ];
  const shares = [
    { participant: ids.Taylor, amountMinor: 3334 },
    { participant: ids.Casey, amountMinor: 3333 },
    { participant: ids.Blake, amountMinor: 3333 },
  ];
  const lunch = await expenseTitled('Lunch');
  expect(lunch.payments).toEqual(payments);
  expect(lunch.shares).toEqual(shares);
  expect(moneyIn(events)).toMatchObject({
    amountMinor: 10000,
    payments,
    shares,
  });
  await showGroup('Brisbane');
  await waitFor(() =>
    expect(linesIn(groupCard('Brisbane', 'Lunch'))).toContain(
      'Paid by You and Blake',
    ),
  );
});

test('[LEDGER-412.1] keeps the percentage typed for a sharer another phone removed, and Split Between as it was, after the form reads again, and saves the split with them', async () => {
  const brisbane = await startWithDinner();
  const ids = await members('Brisbane');
  await openNewExpense();
  await fillForm({ amount: '100.00', title: 'Lunch' });
  await chooseGroup('Brisbane');
  await chooseWay('By percentage');
  await fillPercentages([YOU, '20'], ['Casey', '30'], ['Blake', '50']);
  await receive(brisbane, removed(ids.Blake));

  await openCategorySheet();
  await closeCategorySheet();

  expect(percentageText('Blake')).toBe('50');
  expect(rowValue('Split between')).toBe('Everyone');
  expect(await offeredIn('Split between', 'Split Between')).toEqual([
    [YOU, true],
    ['Casey', true],
    ['Blake', true],
  ]);
  await press('Add');
  await expectFormClosed();
  const lunch = await expenseTitled('Lunch');
  expect(lunch.shares).toEqual([
    { participant: ids.Taylor, amountMinor: 2000 },
    { participant: ids.Casey, amountMinor: 3000 },
    { participant: ids.Blake, amountMinor: 5000 },
  ]);
  await openEditExpense(lunch.id);
  expect(rowValue('Split')).toBe('By percentage');
});

test('[LEDGER-412.1] lets the user take the removed member out of the payers and the split, still lists them, and saves without them', async () => {
  const brisbane = await startWithDinner();
  const ids = await members('Brisbane');
  await openNewExpense();
  await fillForm({ amount: '100.00', title: 'Lunch' });
  await chooseGroup('Brisbane');
  await choosePayers(YOU, 'Blake');
  await receive(brisbane, removed(ids.Blake));
  // The form reads the group again, as it does whenever it shows again.
  await openCategorySheet();
  await closeCategorySheet();

  await openRow('Paid by');
  await togglePayers('Blake');
  const offered = listOptions('Who Paid?');
  await closeList('Who Paid?');
  await openRow('Split between');
  await toggleSharers('Blake');
  await closeList('Split Between');

  expect(offered).toEqual([
    [YOU, true],
    ['Casey', false],
    ['Blake', false],
  ]);
  expect(rowValue('Paid by')).toBe(YOU);
  expect(rowValue('Split between')).toBe('2 people');
  await press('Add');
  await expectFormClosed();
  const lunch = await expenseTitled('Lunch');
  expect(lunch.payments).toEqual([
    { participant: ids.Taylor, amountMinor: 10000 },
  ]);
  expect(lunch.shares).toEqual([
    { participant: ids.Taylor, amountMinor: 5000 },
    { participant: ids.Casey, amountMinor: 5000 },
  ]);
});

test('[LEDGER-412.1] lists a removed member who was not last in their place in Who Paid? and Split Between, after the form reads again', async () => {
  const brisbane = await startWithDinner();
  const ids = await members('Brisbane');
  await openNewExpense();
  await fillForm({ amount: '100.00', title: 'Lunch' });
  await chooseGroup('Brisbane');
  await choosePayers(YOU, 'Casey');
  await receive(brisbane, removed(ids.Casey));

  await openCategorySheet();
  await closeCategorySheet();

  expect(rowValue('Paid by')).toBe(`${YOU} and Casey`);
  expect(rowValue('Split between')).toBe('Everyone');
  expect(await offeredIn('Paid by', 'Who Paid?')).toEqual([
    [YOU, true],
    ['Casey', true],
    ['Blake', false],
  ]);
  expect(await offeredIn('Split between', 'Split Between')).toEqual([
    [YOU, true],
    ['Casey', true],
    ['Blake', true],
  ]);
});

test('[LEDGER-412.1] still lists a member who joined and was then removed while the form was open, so the user can take them out of the split again', async () => {
  const brisbane = await startWithDinner();
  await openNewExpense();
  await fillForm({ amount: '100.00', title: 'Lunch' });
  await chooseGroup('Brisbane');
  await receive(brisbane, danaJoined());
  await openCategorySheet();
  await closeCategorySheet();
  expect(rowValue('Split between')).toBe('3 people');
  await openRow('Split between');
  await toggleSharers('Dana');
  await closeList('Split Between');
  expect(rowValue('Split between')).toBe('Everyone');

  // phone-b removes Dana, after the event that made them a member.
  await receive(
    brisbane,
    changed('member', STRANGER, at(T180 + MINUTE), { removed: true }),
  );
  await openCategorySheet();
  await closeCategorySheet();

  expect(rowValue('Split between')).toBe('Everyone');
  await openRow('Split between');
  const listed = listOptions('Split Between');
  await toggleSharers('Dana');
  const afterTakingOut = listOptions('Split Between');
  await closeList('Split Between');
  expect(listed).toEqual([
    [YOU, true],
    ['Casey', true],
    ['Blake', true],
    ['Dana', true],
  ]);
  expect(afterTakingOut).toEqual([
    [YOU, true],
    ['Casey', true],
    ['Blake', true],
    ['Dana', false],
  ]);
  expect(rowValue('Split between')).toBe('3 people');
  await press('Add');
  await expectFormClosed();
  const ids = await members('Brisbane');
  expect((await expenseTitled('Lunch')).shares).toEqual([
    { participant: ids.Taylor, amountMinor: 3334 },
    { participant: ids.Casey, amountMinor: 3333 },
    { participant: ids.Blake, amountMinor: 3333 },
  ]);
});

test('[LEDGER-412.1] [LEDGER-60.6] does not lock an Edit Expense that was open when another phone removed a sharer: a changed amount is saved with their share, and the form is locked the next time it opens', async () => {
  const brisbane = await startWithDinner();
  const ids = await members('Brisbane');
  const dinner = await expenseTitled('Dinner');
  await openEditExpense(dinner.id);
  await receive(brisbane, removed(ids.Blake));
  await openCategorySheet();
  await closeCategorySheet();

  expect(amountField()).not.toBeDisabled();
  expect(isRowDisabled('Paid by')).toBe(false);
  expect(isRowDisabled('Split between')).toBe(false);
  expect(isRowDisabled('Split')).toBe(false);
  expect(lockShown()).toBe(false);
  const events = await eventsOf(async () => {
    await fillForm({ amount: '90' });
    await press('Save');
    await expectFormClosed();
  });

  const payments = [{ participant: ids.Casey, amountMinor: 9000 }];
  const shares = [
    { participant: ids.Blake, amountMinor: 3000 },
    { participant: ids.Taylor, amountMinor: 3000 },
    { participant: ids.Casey, amountMinor: 3000 },
  ];
  const saved = await expenseTitled('Dinner');
  expect(saved.amountMinor).toBe(9000);
  expect(saved.payments).toEqual(payments);
  expect(saved.shares).toEqual(shares);
  expect(moneyIn(events)).toMatchObject({
    amountMinor: 9000,
    payments,
    shares,
  });
  await openEditExpense(dinner.id);
  expect(amountField()).toBeDisabled();
  expect(lockShown()).toBe(true);
});

test('[LEDGER-412.1] [LEDGER-50.5] offers only the members the group has now once another group was chosen and this one chosen again', async () => {
  await startShared({ Brisbane: ['Casey', 'Blake'], Tokyo: ['Casey'] });
  const brisbane = await groupId('Brisbane');
  const ids = await members('Brisbane');
  await openNewExpense();
  await fillForm({ amount: '100.00', title: 'Lunch' });
  await chooseGroup('Brisbane');
  await receive(brisbane, removed(ids.Blake));

  await chooseGroup('Tokyo');
  await chooseGroup('Brisbane');

  expect(await offeredIn('Paid by', 'Who Paid?')).toEqual([
    [YOU, true],
    ['Casey', false],
  ]);
  expect(rowValue('Split between')).toBe('Everyone');
  expect(await offeredIn('Split between', 'Split Between')).toEqual([
    [YOU, true],
    ['Casey', true],
  ]);
});

test('[LEDGER-412.1] [LEDGER-50.5] lists no member removed before the group was chosen, when the read of the choice ends before the reads of the form leaving and coming back started after it', async () => {
  await startShared({ Brisbane: ['Casey', 'Blake'] });
  const brisbane = await groupId('Brisbane');
  const ids = await members('Brisbane');
  await openNewExpense();
  await fillForm({ amount: '100.00', title: 'Lunch' });
  await setSplit(true);
  await openRow('Group');
  // The form last read when it opened, with Blake still a member.
  await receive(brisbane, removed(ids.Blake));
  const reads = holdReadsInTurn();
  await pickGroup('Brisbane');
  const choice = reads.held();
  expect(choice).toBeGreaterThan(0);
  // The form reads as the category list covers it and again as it comes back.
  await openCategorySheet();
  await closeCategorySheet();
  expect(reads.held()).toBeGreaterThan(choice);

  // The read of the choice ends first: the form draws Brisbane with what it read when it opened.
  await reads.release(choice);
  await reads.release(reads.held());

  expect(rowValue('Split between')).toBe('Everyone');
  expect(await offeredIn('Paid by', 'Who Paid?')).toEqual([
    [YOU, true],
    ['Casey', false],
  ]);
  expect(await offeredIn('Split between', 'Split Between')).toEqual([
    [YOU, true],
    ['Casey', true],
  ]);
  await press('Add');
  await expectFormClosed();
  const lunch = await expenseTitled('Lunch');
  expect(lunch.shares).toEqual([
    { participant: ids.Taylor, amountMinor: 5000 },
    { participant: ids.Casey, amountMinor: 5000 },
  ]);
});

// The expense deleted for good while its Edit Expense is open

test.each(['unlocked', 'locked'] as const)(
  '[LEDGER-26.1] [LEDGER-60.6] shows the alert on Save of an Edit Expense that opened %s when another phone has deleted the expense for good meanwhile, and keeps the form open with what was typed',
  async (opened) => {
    const brisbane = await startWithDinner();
    const ids = await members('Brisbane');
    const dinner = await expenseTitled('Dinner');
    if (opened === 'locked') await receive(brisbane, removed(ids.Blake));
    await openEditExpense(dinner.id);
    expect(lockShown()).toBe(opened === 'locked');
    await fillForm({ title: 'Supper' });
    await receive(brisbane, deleted('expense', dinner.id, at(T180)));
    const shown = alertsShown().length;

    const events = await eventsOf(() => press('Save'));

    expect(alertsShown().slice(shown)).toEqual([SAVE_FAILED]);
    expect(formTitle()).toBe('Edit Expense');
    expect(titleField().props.value).toBe('Supper');
    expect(events).toEqual([]);
    await expect(expenseTitled('Dinner')).rejects.toThrow();
    await expect(expenseTitled('Supper')).rejects.toThrow();
  },
);
