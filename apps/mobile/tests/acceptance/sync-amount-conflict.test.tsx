import { fireEvent, waitFor, within } from '@testing-library/react-native';
import { overridesSyncMoney, type SyncStamp } from '@shared-expense/domain';
import {
  SAVE_FAILED,
  addCategory,
  amountField,
  editExpense,
  expectFormClosed,
  fillForm,
  formCurrency,
  formScreen,
  inTreeOrder,
  openEditExpense,
  formButton,
  press,
  restart,
} from './ledger-expense-app';
import {
  card,
  detailLines,
  drawnTexts,
  linesIn,
  openDetails,
  readOut,
  shownInOrder,
  iconNamesBesideTile,
  iconsBesideTile,
} from './ledger-expense-list-app';
import { chooseSort, typeSearch } from './ledger-list-find-app';
import { capsuleRow, setAmounts } from './ledger-list-filter-app';
import {
  chooseLastMonth,
  choosePeriod,
  emptyPeriodTitle,
} from './ledger-list-period-app';
import {
  FORMER_MEMBER_LOCK,
  addGroupExpense,
  archiveGroup,
  choosePayer,
  choosePayers,
  closeCategorySheet,
  openCategorySheet,
  pressSharers,
  fillPaid,
  paidFields,
  paidHint,
  paidText,
  rowValue,
  detailBarsOn,
  detailLinesOn,
  expectDetailsOn,
  groupCard,
  groupCardTitles,
  isDisabled,
  isRowDisabled,
  removeFromGroup,
  renameInGroup,
  restoreGroup,
  startWithGroups,
} from './ledger-group-expense-app';
import {
  IN_DELETED,
  deleteByAction,
  deletedCard,
  expectCards,
  expenseLines,
  openDeletedExpense,
  pressUndo,
  restoreFromDeleted,
  showDeletedExpenses,
} from './ledger-trash-app';
import {
  READ_ONLY,
  openArchivedGroup,
  openArchivedGroups,
} from './group-archive-app';
import { balanceButtons, groupTotals, showGroup } from './group-balances-app';
import {
  NO_EXPENSES,
  alertsShown,
  goBackFrom,
  largeTitle,
  screenOf,
  textsOn,
} from './group-details-app';
import { openGroupInsights, openInsights } from './insights-app';
import { categoryCard, openCategory } from './insights-category-app';
import { iconNames } from './shell-actions-app';
import {
  allowWrites,
  failWrites,
  failWritesAfter,
  holdWrites,
  settle,
} from './shell-appearance-app';
import {
  navigationBarTitles,
  selectedTab,
  tab,
  tapTab,
} from './shell-tabs-app';
import {
  BRISBANE,
  LATER,
  MINUTE,
  OTHER,
  PHONE,
  YOU,
  appDatabase,
  at,
  baseOf,
  categoryOf,
  changed,
  created,
  deleted,
  eachTestGetsAPhone,
  eventsOf,
  everything,
  expectUnsentAreValid,
  expenseTitled,
  groupId,
  members,
  merged,
  receive,
  receiveEvents,
  refused,
  relayed,
  setClock,
  share,
  stamped,
  startShared,
  tryReceive,
  unsent,
} from './sync-app';
import {
  KEEP_CURRENT,
  MARK,
  MARK_ICON,
  MARK_TEXT,
  REVIEW_HINT,
  SHARERS,
  USE_MINE,
  addDinner,
  blockButtonOn,
  blockOf,
  changedByIn,
  expectBlockOn,
  expectToReview,
  letDetailsRead,
  moneyOf,
  needsReview,
  openFromGroup,
  pressInBlockOn,
  represents,
  representsNobody,
  reviewButton,
  reviewCount,
  sideOf,
  sidesIn,
  takeSnapshotWith,
  sidesOf,
} from './sync-conflict-app';

// Runs on iOS. Each test starts the app as the other sync tests do (sync-app): Taylor is
// your name, Brisbane's members are Taylor, Casey and Blake, Brisbane becomes a shared
// ledger at 2026-10-30T04:00:00Z with phone-a as this phone's device ID, and the clock
// stands a minute later, so this phone's events are stamped LATER/0, LATER/1 and so on.
// The tests change Dinner's amount through its form, and hand the app what phone-b wrote
// without having seen that change, as its sync will (applySyncEvents).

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

eachTestGetsAPhone('sync-conflict-');

/** T+120000, T+150000 and T+180000 of the sync spec's scenarios: LATER is T+60000. */
const T120 = LATER + MINUTE;
const T150 = LATER + 90_000;
const T180 = LATER + 2 * MINUTE;
/** A third phone. */
const THIRD = 'phone-c';

/** The two sides of the mark's block once phone-b's 90.00 has overridden your 120.00. */
const CURRENT_90 = sideOf('$90.00', 'Casey', SHARERS);
const YOURS_120 = sideOf('$120.00', 'Casey', SHARERS);

type Money = Awaited<ReturnType<typeof moneyOf>>;

/** What a stored expense holds of an amount group. */
const stored = ({ amountMinor, currency, payments, shares }: Money) => ({
  amountMinor,
  currency,
  payments,
  shares,
});

/**
 * Another phone's change of an expense's amount group: phone-b's 90.00, stamped T+120000
 * and based on the expense's first event, LATER/0, unless said otherwise. With `base`
 * null it names no base.
 */
async function theirChange(
  id: string,
  {
    stamp = at(T120),
    base = stamped(0),
    money,
  }: { stamp?: SyncStamp; base?: SyncStamp | null; money?: Money } = {},
) {
  return changed(
    'expense',
    id,
    stamp,
    { money: money ?? (await moneyOf(9000)) },
    base === null ? {} : { money: base },
  );
}

/** Brisbane is a shared ledger with Dinner, added at LATER/0, whose amount you changed to 120.00 at LATER/1. */
async function withYourChange() {
  const app = await startShared();
  const brisbane = await groupId('Brisbane');
  await addDinner();
  const dinner = await expenseTitled('Dinner');
  await editExpense(dinner.id, { amount: '120.00' });
  return { app, brisbane, dinner };
}

/** As withYourChange, and phone-b's 90.00 has arrived since, as `theirs`: Dinner needs review. */
async function overridden() {
  const setup = await withYourChange();
  const theirs = relayed(await theirChange(setup.dinner.id));
  await receiveEvents(setup.brisbane, theirs);
  return { ...setup, theirs };
}

/** Presses `name` in the mark's block of Dinner's details, opened from Brisbane's screen, waits until the block is gone, and goes back. */
async function choose(name: string, title = 'Dinner') {
  await openFromGroup('Brisbane', title);
  await pressInBlockOn('Groups', name);
  await waitFor(() => expect(detailLinesOn('Groups')).not.toContain(MARK));
  await goBackFrom('Expense');
}

// Saving a change made on a form that was open while events were applied

test('[SYNC-23.5] [LEDGER-56.8] writes only the unit changed on the form, and leaves what another phone changed while the form was open', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await addDinner();
  const dinner = await expenseTitled('Dinner');
  const theirs = await moneyOf(9000);
  await openEditExpense(dinner.id);
  await receive(
    brisbane,
    changed(
      'expense',
      dinner.id,
      at(T120),
      { note: 'Window seat', money: theirs },
      { note: stamped(0), money: stamped(0) },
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
      stamp: stamped(1, T120),
      type: 'expense',
      id: dinner.id,
      units: { title: { value: 'Supper', base: stamped(0) } },
    },
  ]);
  expect(await expenseTitled('Supper')).toMatchObject({
    note: 'Window seat',
    ...stored(theirs),
  });
});

test('[SYNC-23.5] bases a unit changed on the form on the stamp it had when the form opened, though another phone changed it meanwhile', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await addDinner();
  const dinner = await expenseTitled('Dinner');
  const theirs = await moneyOf(9000);
  await openEditExpense(dinner.id);
  await receive(
    brisbane,
    changed(
      'expense',
      dinner.id,
      at(T120),
      { title: 'Brunch', money: theirs },
      { title: stamped(0), money: stamped(0) },
    ),
  );

  const events = await eventsOf(async () => {
    await fillForm({ amount: '120.00' });
    await press('Save');
    await expectFormClosed();
  });

  const yours = await moneyOf(12000);
  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(1, T120),
      type: 'expense',
      id: dinner.id,
      units: { money: { value: yours, base: stamped(0) } },
    },
  ]);
  expect(await expenseTitled('Brunch')).toMatchObject(stored(yours));
  // phone-b had changed the amount at T+120000, and this event did not see that.
  expect(
    overridesSyncMoney(events[0], {
      id: dinner.id,
      stamp: at(T120),
      money: theirs,
    }),
  ).toBe(true);
});

/**
 * Brisbane is not shared yet and has Dinner, whose Edit Expense is open. Then Brisbane
 * becomes a shared ledger, and phone-b's change of Dinner, `values`, stamped T+120000,
 * arrives: the form is still open (issue 227).
 */
async function sharedWhileTheFormIsOpen(
  values: (theirs: Money) => Record<string, unknown>,
) {
  await startWithGroups(BRISBANE);
  await addDinner();
  const dinner = await expenseTitled('Dinner');
  await openEditExpense(dinner.id);
  const brisbane = await share('Brisbane');
  setClock(LATER);
  const theirs = await moneyOf(9000);
  await receive(
    brisbane,
    changed('expense', dinner.id, at(T120), values(theirs)),
  );
  return { dinner, theirs };
}

test('[SYNC-23.5] writes only the unit changed on a form that opened before the group became a shared ledger, with no base, and leaves what another phone changed since', async () => {
  const { dinner, theirs } = await sharedWhileTheFormIsOpen((money) => ({
    note: 'Window seat',
    money,
  }));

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
      units: { title: { value: 'Supper' } },
    },
  ]);
  expect(await expenseTitled('Supper')).toMatchObject({
    note: 'Window seat',
    ...stored(theirs),
  });
});

test('[SYNC-23.5] writes the amount changed on a form that opened before the group became a shared ledger with no base, so the phone that changed it meanwhile is told', async () => {
  const { dinner, theirs } = await sharedWhileTheFormIsOpen((money) => ({
    title: 'Brunch',
    money,
  }));

  const events = await eventsOf(async () => {
    await fillForm({ amount: '120.00' });
    await press('Save');
    await expectFormClosed();
  });

  const yours = await moneyOf(12000);
  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(1, T120),
      type: 'expense',
      id: dinner.id,
      units: { money: { value: yours } },
    },
  ]);
  expect(await expenseTitled('Brunch')).toMatchObject(stored(yours));
  // phone-b had changed the amount at T+120000, and this event did not see that.
  expect(
    overridesSyncMoney(events[0], {
      id: dinner.id,
      stamp: at(T120),
      money: theirs,
    }),
  ).toBe(true);
});

test('[SYNC-23.5] saves a change of the title though another phone deleted the category of the expense while the form was open', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await addCategory('Gym', brisbane);
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Squat rack',
    payer: YOU,
    sharers: [YOU],
    category: 'Gym',
  });
  const rack = await expenseTitled('Squat rack');
  const gym = await categoryOf('Brisbane', 'Gym');
  const added = (await unsent()).at(-1)!.content.stamp;
  await openEditExpense(rack.id);
  await receive(brisbane, deleted('category', gym.id, at(T120)));
  const shown = alertsShown().length;

  const events = await eventsOf(async () => {
    await fillForm({ title: 'Bench' });
    await press('Save');
    await expectFormClosed();
  });

  expect(alertsShown()).toHaveLength(shown);
  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(1, T120),
      type: 'expense',
      id: rack.id,
      units: { title: { value: 'Bench', base: added } },
    },
  ]);
  expect((await expenseTitled('Bench')).category).toEqual(
    await categoryOf('Brisbane', 'Uncategorized'),
  );
});

/** Dinner's Edit Expense is open, and phone-b's change of its amount group to 9000 JPY has been applied since. */
async function yenWhileTheFormIsOpen() {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await addDinner();
  const dinner = await expenseTitled('Dinner');
  const theirs = await moneyOf(9000, { currency: 'JPY' });
  await openEditExpense(dinner.id);
  await receive(brisbane, await theirChange(dinner.id, { money: theirs }));
  return { dinner, theirs };
}

test('[SYNC-23.5] [LEDGER-56.8] saves an amount changed on the form in the currency the form shows, though another phone changed the currency while it was open', async () => {
  const { dinner } = await yenWhileTheFormIsOpen();
  expect(formCurrency()).toBe('USD');

  const events = await eventsOf(async () => {
    await fillForm({ amount: '120.00' });
    await press('Save');
    await expectFormClosed();
  });

  const yours = await moneyOf(12000);
  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(1, T120),
      type: 'expense',
      id: dinner.id,
      units: { money: { value: yours, base: stamped(0) } },
    },
  ]);
  expect(await expenseTitled('Dinner')).toMatchObject(stored(yours));
});

test('[SYNC-23.5] [LEDGER-56.8] leaves the amount in the currency another phone gave it when the form changed only the title', async () => {
  const { dinner, theirs } = await yenWhileTheFormIsOpen();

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

test('[LEDGER-55.5] [LEDGER-56.8] [SYNC-23.5] takes a stored payment of 0 for no payer, and writes only the title when only the title changes', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const ids = await members('Brisbane');
  await addDinner();
  const dinner = await expenseTitled('Dinner');
  const theirs = {
    ...(await moneyOf(10001)),
    payments: [
      { participant: ids.Casey, amountMinor: 10001 },
      { participant: ids.Taylor, amountMinor: 0 },
    ],
  };
  await receive(brisbane, await theirChange(dinner.id, { money: theirs }));
  await openEditExpense(dinner.id);
  expect(rowValue('Paid by')).toBe('Casey');
  expect(paidFields()).toEqual([]);
  expect(formButton('Save').disabled).toBe(true);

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

test('[LEDGER-55.5] leaves the payer fields empty when the stored payments are the even split but for one of 0', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const ids = await members('Brisbane');
  await addDinner();
  const dinner = await expenseTitled('Dinner');
  await receive(
    brisbane,
    await theirChange(dinner.id, {
      money: {
        ...(await moneyOf(10001)),
        payments: [
          { participant: ids.Casey, amountMinor: 5001 },
          { participant: ids.Blake, amountMinor: 0 },
          { participant: ids.Taylor, amountMinor: 5000 },
        ],
      },
    }),
  );

  await openEditExpense(dinner.id);

  expect(rowValue('Paid by')).toBe('Casey and Taylor (You)');
  expect(['Casey', YOU].map(paidText)).toEqual(['', '']);
  expect(['Casey', YOU].map(paidHint)).toEqual(['50.01', '50.00']);
  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-56.8] [SYNC-23.5] writes the payments without a stored one of 0 once the amount group changes, in the event and on this phone alike', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const ids = await members('Brisbane');
  await addDinner();
  const dinner = await expenseTitled('Dinner');
  const theirs = {
    ...(await moneyOf(10001)),
    payments: [
      { participant: ids.Casey, amountMinor: 10001 },
      { participant: ids.Taylor, amountMinor: 0 },
    ],
  };
  await receive(brisbane, await theirChange(dinner.id, { money: theirs }));
  await openEditExpense(dinner.id);

  const split = await eventsOf(async () => {
    await pressSharers('Blake');
    await press('Save');
    await expectFormClosed();
  });

  // Only Split between changed, yet the payments are one unit with it (LEDGER-54.3's writing).
  const yours = await moneyOf(10001, { sharers: ['Taylor', 'Casey'] });
  expect(yours.payments).toEqual([
    { participant: ids.Casey, amountMinor: 10001 },
  ]);
  expect(split).toEqual([
    {
      version: 1,
      stamp: stamped(1, T120),
      type: 'expense',
      id: dinner.id,
      units: { money: { value: yours, base: at(T120) } },
    },
  ]);
  expect(await expenseTitled('Dinner')).toMatchObject(stored(yours));

  // What this phone stores is what its event says, so a later change of the title is the title alone.
  const retitled = await eventsOf(async () => {
    await editExpense(dinner.id, { title: 'Supper' });
  });

  expect(retitled).toEqual([
    {
      version: 1,
      stamp: stamped(2, T120),
      type: 'expense',
      id: dinner.id,
      units: { title: { value: 'Supper', base: stamped(0) } },
    },
  ]);
  expect(await expenseTitled('Supper')).toMatchObject(stored(yours));
});

test('[LEDGER-60.6] [LEDGER-55.5] [LEDGER-56.8] leaves the amount and the split open, and saves a changed amount, when the only former member in the expense has a stored payment of 0', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const ids = await members('Brisbane');
  await addDinner();
  const dinner = await expenseTitled('Dinner');
  await receive(
    brisbane,
    await theirChange(dinner.id, {
      money: {
        ...(await moneyOf(10001, { sharers: ['Taylor', 'Casey'] })),
        payments: [
          { participant: ids.Casey, amountMinor: 10001 },
          { participant: ids.Blake, amountMinor: 0 },
        ],
      },
    }),
  );
  await removeFromGroup('Brisbane', 'Blake');

  await openEditExpense(dinner.id);

  // Blake's payment of 0 makes Blake no payer (LEDGER-55.5), and Blake is not in the split.
  expect(rowValue('Paid by')).toBe('Casey');
  expect(rowValue('Split between')).toBe('Everyone');
  expect(amountField()).not.toBeDisabled();
  expect(isRowDisabled('Paid by')).toBe(false);
  expect(isRowDisabled('Split between')).toBe(false);
  expect(isRowDisabled('Split')).toBe(false);
  expect(within(formScreen()).queryByText(FORMER_MEMBER_LOCK)).toBeNull();

  const events = await eventsOf(async () => {
    await fillForm({ amount: '90' });
    await press('Save');
    await expectFormClosed();
  });

  // Save is not locked either: the amount group is written as LEDGER-54.3 writes it.
  const yours = await moneyOf(9000, { sharers: ['Taylor', 'Casey'] });
  expect(events).toEqual([
    expect.objectContaining({
      type: 'expense',
      id: dinner.id,
      units: { money: { value: yours, base: at(T120) } },
    }),
  ]);
  expect(await expenseTitled('Dinner')).toMatchObject(stored(yours));
});

test('[SYNC-23.5] writes only the title of an expense with a former member, whose amount is locked, though another phone changed the amount while the form was open', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await addDinner();
  const dinner = await expenseTitled('Dinner');
  await removeFromGroup('Brisbane', 'Blake');
  const theirs = await moneyOf(9000);
  await openEditExpense(dinner.id);
  // Blake shares Dinner and has left the group, so the form locks its amount (LEDGER-60.6).
  expect(isRowDisabled('Paid by')).toBe(true);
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

test('[LEDGER-60.6] [SYNC-23.5] saves the amount typed on an Edit Expense that opened unlocked, though another phone brought a former member into the split while the form was open', async () => {
  await startShared({ Brisbane: ['Casey', 'Blake', 'Dana'] });
  const brisbane = await groupId('Brisbane');
  await addDinner();
  const dinner = await expenseTitled('Dinner');
  // Dana leaves the group with no part in Dinner.
  await removeFromGroup('Brisbane', 'Dana');
  const ids = await members('Brisbane');
  await openEditExpense(dinner.id);
  expect(isRowDisabled('Paid by')).toBe(false);
  await fillForm({ amount: '90' });
  await receive(
    brisbane,
    await theirChange(dinner.id, {
      money: {
        ...(await moneyOf(10001)),
        shares: [
          { participant: ids.Taylor, amountMinor: 5001 },
          { participant: ids.Dana, amountMinor: 5000 },
        ],
      },
    }),
  );
  // The form reads again: what it reads now does not lock it.
  await openCategorySheet();
  await closeCategorySheet();
  expect(isRowDisabled('Paid by')).toBe(false);
  expect(within(formScreen()).queryByText(FORMER_MEMBER_LOCK)).toBeNull();

  const events = await eventsOf(async () => {
    await press('Save');
    await expectFormClosed();
  });

  // The form opened with Blake, Taylor and Casey in the split, so it saves them.
  const yours = await moneyOf(9000);
  expect(events).toEqual([
    expect.objectContaining({
      type: 'expense',
      id: dinner.id,
      units: { money: { value: yours, base: stamped(0) } },
    }),
  ]);
  expect(await expenseTitled('Dinner')).toMatchObject(stored(yours));
});

// This phone's own change of an amount

test("[SYNC-129.1] takes adding an expense for this phone's own change of its amount: an event that names no base overrides it", async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await addDinner();
  const dinner = await expenseTitled('Dinner');

  await receive(brisbane, await theirChange(dinner.id, { base: null }));

  await expectToReview('Brisbane', ['Dinner']);
  expect(await sidesOf('Brisbane', 'Dinner')).toEqual({
    current: CURRENT_90,
    yours: sideOf('$100.01', 'Casey', SHARERS),
  });
});

test('[SYNC-129.1] keeps the last change of the amount when a later save changes only another unit', async () => {
  const { brisbane, dinner } = await withYourChange();
  await editExpense(dinner.id, { title: 'Supper' });

  // phone-b had seen the 120.00 of LATER/1: the title's save at LATER/2 did not take its place.
  await receive(brisbane, await theirChange(dinner.id, { base: stamped(1) }));

  await showGroup('Brisbane');
  await waitFor(() =>
    expect(linesIn(groupCard('Brisbane', 'Supper'))).toContain('$90.00'),
  );
  await expectToReview('Brisbane', []);

  // phone-c had seen neither amount.
  await receive(
    brisbane,
    await theirChange(dinner.id, {
      stamp: at(T180, 0, THIRD),
      money: await moneyOf(8000),
    }),
  );

  await expectToReview('Brisbane', ['Supper']);
  expect(await sidesOf('Brisbane', 'Supper')).toEqual({
    current: sideOf('$80.00', 'Casey', SHARERS),
    yours: YOURS_120,
  });
});

test('[SYNC-129.1] holds no own change for an expense the group had when it became a shared ledger, until this phone changes its amount', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await share('Brisbane');
  setClock(LATER);
  const brisbane = await groupId('Brisbane');
  const dinner = await expenseTitled('Dinner');
  // The stamp the expense got when Brisbane was shared is the base of its first change.
  const [renamed] = await eventsOf(() =>
    editExpense(dinner.id, { title: 'Supper' }),
  );
  const seeded = baseOf(renamed, 'title')!;

  await receive(
    brisbane,
    await theirChange(dinner.id, { base: seeded }),
    await theirChange(dinner.id, {
      stamp: at(T150),
      base: null,
      money: await moneyOf(8000),
    }),
  );

  await showGroup('Brisbane');
  await waitFor(() =>
    expect(linesIn(groupCard('Brisbane', 'Supper'))).toContain('$80.00'),
  );
  await expectToReview('Brisbane', []);

  // Once this phone has changed the amount, a change that had not seen that overrides it.
  await tapTab('Expenses');
  await editExpense(dinner.id, { amount: '120.00' });
  await receive(
    brisbane,
    await theirChange(dinner.id, {
      stamp: at(T180, 0, THIRD),
      base: at(T150),
      money: await moneyOf(7000),
    }),
  );

  await expectToReview('Brisbane', ['Supper']);
  expect(await sidesOf('Brisbane', 'Supper')).toEqual({
    current: sideOf('$70.00', 'Casey', SHARERS),
    yours: YOURS_120,
  });
});

test('[SYNC-129.1] still holds the own change after a restart', async () => {
  const { app, brisbane, dinner } = await withYourChange();

  await restart(app);
  await receive(brisbane, await theirChange(dinner.id));

  await expectToReview('Brisbane', ['Dinner']);
  expect(await sidesOf('Brisbane', 'Dinner')).toEqual({
    current: CURRENT_90,
    yours: YOURS_120,
  });
});

test("[SYNC-129.1] [SYNC-28.4] changes nothing when the phone's own events come back with the overriding one after Keep Current", async () => {
  const { brisbane, theirs } = await overridden();
  await choose(KEEP_CURRENT);
  const written = await unsent();
  const before = await merged();

  await receiveEvents(
    brisbane,
    ...written.map(({ id, content }) =>
      relayed(content, { id, device: PHONE }),
    ),
    theirs,
  );

  expect(await merged()).toEqual(before);
  await expectToReview('Brisbane', []);
});

test('[SYNC-129.1] settles an override when the amount is changed again: an event that had seen the new amount does not mark the expense', async () => {
  const { brisbane, dinner } = await overridden();
  await expectToReview('Brisbane', ['Dinner']);
  await tapTab('Expenses');

  const [change] = await eventsOf(() =>
    editExpense(dinner.id, { amount: '70.00' }),
  );

  expect(change.stamp).toEqual(stamped(1, T120));
  await showGroup('Brisbane');
  await waitFor(() =>
    expect(linesIn(groupCard('Brisbane', 'Dinner'))).toContain('$70.00'),
  );
  await expectToReview('Brisbane', []);

  // phone-c had seen the 70.00. Were the expense still held as overridden, it would need
  // review again as soon as its amount differs from yours.
  await receive(
    brisbane,
    await theirChange(dinner.id, {
      stamp: at(T180, 0, THIRD),
      base: stamped(1, T120),
      money: await moneyOf(8000),
    }),
  );

  await waitFor(() =>
    expect(linesIn(groupCard('Brisbane', 'Dinner'))).toContain('$80.00'),
  );
  await expectToReview('Brisbane', []);
});

// Events that override it

test("[SYNC-130.2] marks an expense whose amount another phone changed without having seen this phone's change", async () => {
  await overridden();

  expect(await expenseTitled('Dinner')).toMatchObject(
    stored(await moneyOf(9000)),
  );
  await expectToReview('Brisbane', ['Dinner']);
  expect(await sidesOf('Brisbane', 'Dinner')).toEqual({
    current: CURRENT_90,
    yours: YOURS_120,
  });
});

test('[SYNC-130.2] marks only that expense: not one whose change the other phone had seen, one it changed earlier, or one it set to the same amount group', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  /** Adds an expense and changes its amount to 120.00; its ID, and the stamps of the two events. */
  async function yours(title: string) {
    const [added] = await eventsOf(() => addDinner(title));
    const { id } = await expenseTitled(title);
    const [change] = await eventsOf(() =>
      editExpense(id, { amount: '120.00' }),
    );
    return { id, added: added.stamp, change: change.stamp };
  }
  const dinner = await yours('Dinner');
  const taxi = await yours('Taxi');
  const hotel = await yours('Hotel');
  const lunch = await yours('Lunch');

  await receive(
    brisbane,
    // Had not seen the 120.00.
    await theirChange(dinner.id, { base: dinner.added }),
    // Had seen it.
    await theirChange(taxi.id, { stamp: at(T120, 1), base: taxi.change }),
    // Stamped before it, and after the event that added Hotel: that event's counter,
    // from phone-b. An earlier stamp would become Hotel's creation stamp, and Hotel
    // would have different evidence for pairing (SYNC-483.1).
    await theirChange(hotel.id, {
      stamp: at(hotel.added.ms, hotel.added.counter),
      base: null,
    }),
    // The same amount group as yours.
    await theirChange(lunch.id, {
      stamp: at(T120, 2),
      base: lunch.added,
      money: await moneyOf(12000),
    }),
  );

  await expectToReview('Brisbane', ['Dinner']);
  expect(groupCardTitles('Brisbane')).toEqual([
    'Lunch',
    'Hotel',
    'Taxi',
    'Dinner',
  ]);
  expect((await expenseTitled('Taxi')).amountMinor).toBe(9000);
  expect((await expenseTitled('Hotel')).amountMinor).toBe(12000);
  expect((await expenseTitled('Lunch')).amountMinor).toBe(12000);
});

test('[SYNC-130.2] merges concurrent changes of other units without a mark, and marks the expense once its amount group is overridden', async () => {
  const { brisbane, dinner } = await withYourChange();

  await receive(
    brisbane,
    changed(
      'expense',
      dinner.id,
      at(T120),
      { title: 'Supper', note: 'Window seat' },
      { title: stamped(0), note: stamped(0) },
    ),
  );

  await showGroup('Brisbane');
  await waitFor(() => expect(groupCardTitles('Brisbane')).toEqual(['Supper']));
  expect(await expenseTitled('Supper')).toMatchObject({
    note: 'Window seat',
    ...stored(await moneyOf(12000)),
  });
  await expectToReview('Brisbane', []);

  await receive(brisbane, await theirChange(dinner.id, { stamp: at(T150) }));

  await expectToReview('Brisbane', ['Supper']);
});

test('[SYNC-130.2] marks it when the other phone set the same amount with another payer', async () => {
  const { brisbane, dinner } = await withYourChange();

  await receive(
    brisbane,
    await theirChange(dinner.id, {
      money: await moneyOf(12000, { payer: 'Taylor' }),
    }),
  );

  await expectToReview('Brisbane', ['Dinner']);
  expect(await sidesOf('Brisbane', 'Dinner')).toEqual({
    current: sideOf('$120.00', YOU, SHARERS),
    yours: YOURS_120,
  });
});

test.each([
  ['the overriding event last', false],
  ['the overriding event first', true],
])(
  '[SYNC-130.2] marks it whichever order the events arrive in, also when the amount kept is not the overriding one: %s',
  async (_order, overridingFirst) => {
    const { brisbane, dinner } = await withYourChange();
    const eighty = await moneyOf(8000);
    // phone-c had seen the 120.00, and phone-b had not.
    const seen = await theirChange(dinner.id, {
      stamp: at(T180, 0, THIRD),
      base: stamped(1),
      money: eighty,
    });
    const unseen = await theirChange(dinner.id);

    await receive(
      brisbane,
      ...(overridingFirst ? [unseen, seen] : [seen, unseen]),
    );

    expect(await expenseTitled('Dinner')).toMatchObject(stored(eighty));
    await expectToReview('Brisbane', ['Dinner']);
    expect(await sidesOf('Brisbane', 'Dinner')).toEqual({
      current: sideOf('$80.00', 'Casey', SHARERS),
      yours: YOURS_120,
    });
  },
);

test('[SYNC-130.2] does not mark it for an event that is not applied, and does for the next one that is', async () => {
  const { brisbane, dinner } = await withYourChange();
  const wrongSum = { ...(await moneyOf(8000)), amountMinor: 9000 };
  wrongSum.payments = [{ ...wrongSum.payments[0], amountMinor: 9000 }];

  await receive(
    brisbane,
    await theirChange(dinner.id, { base: null, money: wrongSum }),
  );

  expect((await refused()).map((event) => event.reason)).toEqual(['sum']);
  expect((await expenseTitled('Dinner')).amountMinor).toBe(12000);
  await expectToReview('Brisbane', []);

  await receive(brisbane, await theirChange(dinner.id, { stamp: at(T150) }));

  await expectToReview('Brisbane', ['Dinner']);
});

test('[SYNC-130.2] [SYNC-28.4] leaves the local data as it is when the overriding event arrives again', async () => {
  const { brisbane, theirs } = await overridden();
  await expectToReview('Brisbane', ['Dinner']);
  const before = everything();

  await receiveEvents(brisbane, theirs);

  expect(everything()).toEqual(before);
  await expectToReview('Brisbane', ['Dinner']);
});

test('[SYNC-130.2] neither applies the event nor marks the expense when a write fails, whichever it is', async () => {
  const { brisbane, dinner } = await withYourChange();
  const theirs = await theirChange(dinner.id);
  const before = everything();

  let applied = false;
  let writesThrough = 0;
  for (; writesThrough < 200 && !applied; writesThrough += 1) {
    failWritesAfter(writesThrough);
    applied = (await tryReceive(brisbane, theirs)) === undefined;
    if (!applied) expect(everything()).toEqual(before);
  }
  allowWrites();

  expect(applied).toBe(true);
  expect(writesThrough).toBeGreaterThan(1);
  expect((await expenseTitled('Dinner')).amountMinor).toBe(9000);
  await expectToReview('Brisbane', ['Dinner']);
});

test('[SYNC-130.2] still marks it after a restart', async () => {
  const { app } = await overridden();
  await expectToReview('Brisbane', ['Dinner']);

  await restart(app);

  await expectToReview('Brisbane', ['Dinner']);
});

test('[SYNC-130.2] forgets the mark of an expense that an event deletes for good', async () => {
  const { brisbane, dinner } = await overridden();
  await expectToReview('Brisbane', ['Dinner']);

  await receive(brisbane, deleted('expense', dinner.id, at(T180)));

  await waitFor(() => expect(textsOn('Brisbane')).toContain(NO_EXPENSES));
  expect(reviewCount('Brisbane')).toBeUndefined();
});

// Keep Current

test('[SYNC-131.1] writes no event and takes no stamp for Keep Current, and leaves the amount the other phone set', async () => {
  const { dinner } = await overridden();
  await openFromGroup('Brisbane', 'Dinner');

  const events = await eventsOf(() => pressInBlockOn('Groups', KEEP_CURRENT));

  await waitFor(() => expect(detailLinesOn('Groups')).not.toContain(MARK));
  expect(events).toEqual([]);
  await goBackFrom('Expense');
  expect(await expenseTitled('Dinner')).toMatchObject(
    stored(await moneyOf(9000)),
  );
  await expectToReview('Brisbane', []);

  // The next event takes the stamp right after phone-b's: Keep Current took none.
  await tapTab('Expenses');
  const [next] = await eventsOf(() =>
    editExpense(dinner.id, { title: 'Supper' }),
  );
  expect(next.stamp).toEqual(stamped(1, T120));
});

test('[SYNC-131.1] does not mark it again when the same event arrives again, or when another that had not seen the change arrives later', async () => {
  const { brisbane, dinner, theirs } = await overridden();
  await choose(KEEP_CURRENT);

  await receiveEvents(brisbane, theirs);
  await receive(
    brisbane,
    await theirChange(dinner.id, {
      stamp: at(T180, 0, THIRD),
      money: await moneyOf(8000),
    }),
  );

  await showGroup('Brisbane');
  await waitFor(() =>
    expect(linesIn(groupCard('Brisbane', 'Dinner'))).toContain('$80.00'),
  );
  await expectToReview('Brisbane', []);
});

test("[SYNC-131.1] takes the next change of the amount for the phone's own again", async () => {
  const { brisbane, dinner } = await overridden();
  await choose(KEEP_CURRENT);
  await tapTab('Expenses');

  const [change] = await eventsOf(() =>
    editExpense(dinner.id, { amount: '70.00' }),
  );
  // phone-c had seen phone-b's 90.00, and not this 70.00.
  await receive(
    brisbane,
    await theirChange(dinner.id, {
      stamp: at(T180, 0, THIRD),
      base: at(T120),
      money: await moneyOf(8000),
    }),
  );

  expect(change.stamp).toEqual(stamped(1, T120));
  await expectToReview('Brisbane', ['Dinner']);
  expect(await sidesOf('Brisbane', 'Dinner')).toEqual({
    current: sideOf('$80.00', 'Casey', SHARERS),
    yours: sideOf('$70.00', 'Casey', SHARERS),
  });
});

test('[SYNC-131.1] stays settled after a restart', async () => {
  const { app } = await overridden();
  await choose(KEEP_CURRENT);

  await restart(app);

  await showGroup('Brisbane');
  await waitFor(() =>
    expect(linesIn(groupCard('Brisbane', 'Dinner'))).toContain('$90.00'),
  );
  await expectToReview('Brisbane', []);
});

// Use Mine

test('[SYNC-132.1] writes one event for Use Mine that sets the amount group to yours, based on the stamp the group has now', async () => {
  const { dinner } = await overridden();
  const before = await expenseTitled('Dinner');
  await openFromGroup('Brisbane', 'Dinner');

  const events = await eventsOf(() => pressInBlockOn('Groups', USE_MINE));

  const yours = await moneyOf(12000);
  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(1, T120),
      type: 'expense',
      id: dinner.id,
      units: { money: { value: yours, base: at(T120) } },
    },
  ]);
  await expectUnsentAreValid();
  expect(await expenseTitled('Dinner')).toEqual({
    ...before,
    ...stored(yours),
  });
  await waitFor(() => expect(detailLinesOn('Groups')).not.toContain(MARK));
  await goBackFrom('Expense');
  await expectToReview('Brisbane', []);
  // The phone that wrote the 90.00 was seen: this event does not override its change.
  expect(
    overridesSyncMoney(events[0], {
      id: dinner.id,
      stamp: at(T120),
      money: await moneyOf(9000),
    }),
  ).toBe(false);
});

test('[SYNC-132.1] leaves the other units as they were merged', async () => {
  const { brisbane, dinner } = await overridden();
  await receive(
    brisbane,
    changed(
      'expense',
      dinner.id,
      at(T150),
      { title: 'Supper' },
      { title: stamped(0) },
    ),
  );
  await openFromGroup('Brisbane', 'Supper');

  const events = await eventsOf(() => pressInBlockOn('Groups', USE_MINE));

  const yours = await moneyOf(12000);
  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(1, T150),
      type: 'expense',
      id: dinner.id,
      units: { money: { value: yours, base: at(T120) } },
    },
  ]);
  expect(await expenseTitled('Supper')).toMatchObject(stored(yours));
});

test('[SYNC-132.1] is not undone when the overriding event arrives again, and is marked again for an event that had not seen it', async () => {
  const { brisbane, dinner, theirs } = await overridden();
  await choose(USE_MINE);

  await receiveEvents(brisbane, theirs);

  expect((await expenseTitled('Dinner')).amountMinor).toBe(12000);
  await showGroup('Brisbane');
  await waitFor(() =>
    expect(linesIn(groupCard('Brisbane', 'Dinner'))).toContain('$120.00'),
  );
  await expectToReview('Brisbane', []);

  // phone-c had seen phone-b's 90.00, and not that it was changed back.
  await receive(
    brisbane,
    await theirChange(dinner.id, {
      stamp: at(T180, 0, THIRD),
      base: at(T120),
      money: await moneyOf(8000),
    }),
  );

  await expectToReview('Brisbane', ['Dinner']);
  expect(await sidesOf('Brisbane', 'Dinner')).toEqual({
    current: sideOf('$80.00', 'Casey', SHARERS),
    yours: YOURS_120,
  });
});

test('[SYNC-132.1] does not mark the expense for an event that had seen what Use Mine wrote', async () => {
  const { brisbane, dinner } = await overridden();
  await choose(USE_MINE);

  // phone-c had seen the event of Use Mine, T+120000/1 of this phone. Were the expense
  // still held as overridden, it would need review again now that its amount differs.
  await receive(
    brisbane,
    await theirChange(dinner.id, {
      stamp: at(T180, 0, THIRD),
      base: stamped(1, T120),
      money: await moneyOf(8000),
    }),
  );

  await showGroup('Brisbane');
  await waitFor(() =>
    expect(linesIn(groupCard('Brisbane', 'Dinner'))).toContain('$80.00'),
  );
  await expectToReview('Brisbane', []);
});

test('[SYNC-132.1] [LEDGER-154.1] writes nothing when a write of Use Mine fails, whichever it is, says so, and writes one event once it works', async () => {
  await overridden();
  await openFromGroup('Brisbane', 'Dinner');
  await expectBlockOn('Groups');
  const before = everything();
  const events = (await unsent()).length;

  let written = 0;
  for (; ; written += 1) {
    if (written > 80) throw new Error('The save never went through');
    const shown = alertsShown().length;
    failWritesAfter(written);
    await pressInBlockOn('Groups', USE_MINE);
    await waitFor(async () =>
      expect(
        (await unsent()).length > events || alertsShown().length > shown,
      ).toBe(true),
    );
    if ((await unsent()).length > events) break;
    expect(alertsShown().at(-1)).toEqual(SAVE_FAILED);
    expect(everything()).toEqual(before);
    expect(detailLinesOn('Groups')).toContain(MARK);
  }
  allowWrites();

  expect(written).toBeGreaterThan(1);
  expect(await unsent()).toHaveLength(events + 1);
  await waitFor(() => expect(detailLinesOn('Groups')).not.toContain(MARK));
  expect((await expenseTitled('Dinner')).amountMinor).toBe(12000);
});

// The mark on cards

test("[LEDGER-151.1] shows the mark under the category on the card of an expense that needs review, on the group's screen and on the expense list, and reads it after the date", async () => {
  await overridden();

  await showGroup('Brisbane');
  const onGroup = ['Dinner', '$90.00', 'Food & Dining', 'Paid by Casey', MARK];
  await waitFor(() =>
    expect(
      shownInOrder(linesIn(groupCard('Brisbane', 'Dinner')), onGroup),
    ).toEqual(onGroup),
  );
  const readOnGroup = [...onGroup.slice(0, 4), 'Oct 30, 2026', MARK];
  expect(
    shownInOrder([readOut(groupCard('Brisbane', 'Dinner'))], readOnGroup),
  ).toEqual(readOnGroup);

  await tapTab('Expenses');
  const onList = ['Dinner', '$30.00', 'Food & Dining', 'Brisbane', MARK];
  await waitFor(() =>
    expect(shownInOrder(linesIn(card('Dinner')), onList)).toEqual(onList),
  );
  const readOnList = [...onList.slice(0, 4), 'Oct 30, 2026', MARK];
  expect(shownInOrder([readOut(card('Dinner'))], readOnList)).toEqual(
    readOnList,
  );
});

test('[LEDGER-151.1] draws the warning icon before the text of the mark, and reads no icon', async () => {
  await overridden();
  await tapTab('Expenses');
  await waitFor(() => expect(linesIn(card('Dinner'))).toContain(MARK));

  expect(iconNamesBesideTile(card('Dinner'), 'ios')).toEqual([MARK_ICON.ios]);
  const [icon] = iconsBesideTile(card('Dinner'), 'ios');
  const [text] = drawnTexts(card('Dinner'), MARK);
  // After the category, and before the words of the mark.
  expect(
    inTreeOrder(
      drawnTexts(card('Dinner'), 'Food & Dining')[0],
      icon.view,
      text,
    ),
  ).toBe(true);
  expect(readOut(card('Dinner'))).not.toContain('exclamationmark');
});

test("[LEDGER-151.1] shows the mark on the cards of a category's expenses, opened from the group's Insights and from your own", async () => {
  const { brisbane } = await overridden();

  await openGroupInsights(brisbane);
  await openCategory('Food & Dining', 'Groups');

  const ofGroup = ['Dinner', '$90.00', 'Food & Dining', 'Paid by Casey', MARK];
  await waitFor(() =>
    expect(
      shownInOrder(
        linesIn(categoryCard('Food & Dining', 'Dinner', 'Groups')),
        ofGroup,
      ),
    ).toEqual(ofGroup),
  );

  await openInsights();
  await openCategory('Food & Dining');

  const ofYours = ['Dinner', '$30.00', 'Food & Dining', 'Brisbane', MARK];
  await waitFor(() =>
    expect(
      shownInOrder(linesIn(categoryCard('Food & Dining', 'Dinner')), ofYours),
    ).toEqual(ofYours),
  );
});

test('[LEDGER-151.1] shows no mark on a card of an expense that does not need review', async () => {
  const { brisbane, dinner } = await overridden();
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Taxi',
    payer: 'Casey',
    sharers: [YOU],
  });

  await expectCards(['Taxi', 'Dinner']);
  await waitFor(() => expect(linesIn(card('Dinner'))).toContain(MARK));
  expect(linesIn(card('Taxi'))).not.toContain(MARK);
  expect(iconNamesBesideTile(card('Taxi'), 'ios')).toEqual([]);

  // Someone who had seen the 90.00 sets the amount group back to exactly yours.
  await receive(
    brisbane,
    await theirChange(dinner.id, {
      stamp: at(T180, 0, THIRD),
      base: at(T120),
      money: await moneyOf(12000),
    }),
  );

  await waitFor(() => expect(linesIn(card('Dinner'))).toContain('$40.00'));
  expect(linesIn(card('Dinner'))).not.toContain(MARK);
  await expectToReview('Brisbane', []);
});

test('[LEDGER-151.1] shows no mark on Deleted Expenses, and shows it again once the expense is restored', async () => {
  await overridden();
  await tapTab('Expenses');
  await waitFor(() => expect(linesIn(card('Dinner'))).toContain(MARK));

  await deleteByAction('Dinner');
  await showDeletedExpenses('Brisbane');

  await waitFor(() =>
    expect(linesIn(deletedCard('Dinner'))).toContain('Dinner'),
  );
  expect(linesIn(deletedCard('Dinner'))).not.toContain(MARK);

  await goBackFrom('Deleted Expenses');
  await restoreFromDeleted('Brisbane', 'Dinner');
  await tapTab('Expenses');

  await waitFor(() => expect(linesIn(card('Dinner'))).toContain(MARK));
});

test('[LEDGER-151.1] still shows the mark after a restart', async () => {
  const { app } = await overridden();

  await restart(app);

  await waitFor(() => expect(linesIn(card('Dinner'))).toContain(MARK));
  await expectToReview('Brisbane', ['Dinner']);
});

// The mark's block on the details

test('[LEDGER-152.5] lists the current amount group and yours above the title of the details, with Keep Current and Use Mine', async () => {
  await overridden();
  await tapTab('Expenses');
  await waitFor(() => expect(linesIn(card('Dinner'))).toContain(MARK));

  await openDetails('Dinner');

  const block = [
    MARK,
    MARK_TEXT,
    'CURRENT',
    ...CURRENT_90,
    'YOURS',
    ...YOURS_120,
    KEEP_CURRENT,
    USE_MINE,
  ];
  await waitFor(() => expect(blockOf(detailLines(), 'Dinner')).toEqual(block));
  // Under it, the details as they are without it.
  const under = ['Dinner', '$90.00', 'Oct 30, 2026', 'Food & Dining'];
  expect(shownInOrder(detailLines().slice(block.length), under)).toEqual(under);
  expect(iconNames(screenOf('Expense'), 'ios')).toContain(MARK_ICON.ios);
  for (const name of [KEEP_CURRENT, USE_MINE]) {
    const button = blockButtonOn('Expenses', name);
    expect(button).toBeDefined();
    expect(isDisabled(button!)).toBe(false);
  }
});

test('[LEDGER-152.5] names who paid and who shares each amount group when the amounts are the same', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await addDinner();
  const dinner = await expenseTitled('Dinner');
  await openEditExpense(dinner.id);
  await choosePayer(YOU);
  await press('Save');
  await expectFormClosed();

  await receive(
    brisbane,
    await theirChange(dinner.id, {
      money: await moneyOf(10001, { sharers: ['Blake', 'Casey'] }),
    }),
  );

  expect(await sidesOf('Brisbane', 'Dinner')).toEqual({
    current: sideOf('$100.01', 'Casey', ['Blake', 'Casey']),
    yours: sideOf('$100.01', YOU, SHARERS),
  });
});

test('[LEDGER-152.5] writes what each payer paid after their name once two people pay, so amount groups that differ only in that can be told apart', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const ids = await members('Brisbane');
  await addDinner();
  const dinner = await expenseTitled('Dinner');
  await openEditExpense(dinner.id);
  await choosePayers(YOU, 'Casey');
  await fillPaid(YOU, '40.01');
  await fillPaid('Casey', '60');
  await press('Save');
  await expectFormClosed();

  await receive(
    brisbane,
    await theirChange(dinner.id, {
      money: {
        ...(await moneyOf(10001)),
        payments: [
          { participant: ids.Taylor, amountMinor: 6000 },
          { participant: ids.Casey, amountMinor: 4001 },
        ],
      },
    }),
  );

  expect(await sidesOf('Brisbane', 'Dinner')).toEqual({
    current: sideOf('$100.01', 'Taylor (You) $60.00, Casey $40.01', SHARERS),
    yours: sideOf('$100.01', 'Taylor (You) $40.01, Casey $60.00', SHARERS),
  });
});

test('[LEDGER-152.5] shows each amount in the currency of its own amount group', async () => {
  const { brisbane, dinner } = await withYourChange();

  await receive(
    brisbane,
    await theirChange(dinner.id, {
      money: await moneyOf(9000, { currency: 'JPY' }),
    }),
  );

  expect(await sidesOf('Brisbane', 'Dinner')).toEqual({
    current: sideOf('¥9,000', 'Casey', SHARERS),
    yours: YOURS_120,
  });
});

test('[LEDGER-152.5] names each person as they are called now: a renamed member by the new name, a former member by the stored one', async () => {
  await overridden();

  await renameInGroup('Brisbane', 'Casey', 'Cass');
  await removeFromGroup('Brisbane', 'Blake');

  const renamed = ['Blake', YOU, 'Cass'];
  expect(await sidesOf('Brisbane', 'Dinner')).toEqual({
    current: sideOf('$90.00', 'Cass', renamed),
    yours: sideOf('$120.00', 'Cass', renamed),
  });
});

test('[LEDGER-152.5] shows the block on details that are open when the expense is overridden', async () => {
  const { brisbane, dinner } = await withYourChange();
  await openDetails('Dinner');
  expect(detailLines()).not.toContain(MARK);

  await receive(brisbane, await theirChange(dinner.id));

  await expectBlockOn('Expenses');
  expect(sidesIn(detailLines())).toEqual({
    current: CURRENT_90,
    yours: YOURS_120,
  });
  expect(detailLines()).toContain('$90.00');
});

test('[LEDGER-152.5] shows no block on the details of an expense that does not need review, nor on the read-only details in Deleted Expenses', async () => {
  await overridden();
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Taxi',
    payer: 'Casey',
    sharers: [YOU],
  });
  await expectCards(['Taxi', 'Dinner']);
  await waitFor(() => expect(linesIn(card('Dinner'))).toContain(MARK));

  await openDetails('Taxi');

  expect(detailLines()[0]).toBe('Taxi');
  expect(detailLines()).not.toContain(MARK);
  expect(blockButtonOn('Expenses', KEEP_CURRENT) === undefined).toBe(true);

  await goBackFrom('Expense');
  await deleteByAction('Dinner');
  await showDeletedExpenses('Brisbane');
  await openDeletedExpense('Dinner');

  expect(expenseLines('Groups')[0]).toBe(IN_DELETED);
  expect(expenseLines('Groups')).not.toContain(MARK);
  expect(expenseLines('Groups')).not.toContain(KEEP_CURRENT);
  expect(expenseLines('Groups')).not.toContain(USE_MINE);
});

// Who changed the current amount group (LEDGER-414.1)

/** The mark's block of Dinner once phone-b's 90.00 has overridden your 120.00, while the roster does not say who phone-b is. */
const BLOCK_90_120 = [
  MARK,
  MARK_TEXT,
  'CURRENT',
  ...CURRENT_90,
  'YOURS',
  ...YOURS_120,
  KEEP_CURRENT,
  USE_MINE,
];

/** The lines of the block on Dinner's open details that say who changed an amount group. */
const changedBy = () => changedByIn(blockOf(detailLines(), 'Dinner'));

/** Opens Dinner's details from the expense list once its card shows the mark. */
async function openMarkedDinner() {
  await tapTab('Expenses');
  await waitFor(() => expect(linesIn(card('Dinner'))).toContain(MARK));
  await openDetails('Dinner');
  await expectBlockOn('Expenses');
}

test('[LEDGER-414.1] names the member whose phone wrote the current amount group, in a line under that group and above YOURS, and names nobody on the card', async () => {
  const { brisbane } = await overridden();
  const { Casey } = await members('Brisbane');
  await receive(brisbane, represents(OTHER, Casey));

  await openMarkedDinner();

  await waitFor(() =>
    expect(blockOf(detailLines(), 'Dinner')).toEqual([
      MARK,
      MARK_TEXT,
      'CURRENT',
      ...CURRENT_90,
      'Changed by Casey',
      'YOURS',
      ...YOURS_120,
      KEEP_CURRENT,
      USE_MINE,
    ]),
  );
  await goBackFrom('Expense');
  await letDetailsRead();
  expect(changedByIn(linesIn(card('Dinner')))).toEqual([]);
  expect(linesIn(card('Dinner'))).toContain(MARK);
});

test.each<[string, (casey: string) => unknown[]]>([
  [
    // The record of phone-c carries phone-b's stamp, as when phone-b approved phone-c: a
    // version that finds the record by the device in the record's own stamp names Casey.
    'the roster has no record of the phone that wrote it, only one of a third phone that the writing phone stamped',
    (casey) => [represents(THIRD, casey)],
  ],
  [
    'the record of that phone represents nobody',
    (casey) => [represents(OTHER, casey), representsNobody(OTHER)],
  ],
])(
  '[LEDGER-414.1] shows the block without that line while %s, and names the member once the record represents them',
  async (_, records) => {
    const { brisbane } = await overridden();
    const { Casey } = await members('Brisbane');
    await receive(brisbane, ...records(Casey));

    await openMarkedDinner();

    await letDetailsRead();
    expect(blockOf(detailLines(), 'Dinner')).toEqual(BLOCK_90_120);

    await receive(brisbane, represents(OTHER, Casey, LATER + 5_000));

    await waitFor(() => expect(changedBy()).toEqual(['Changed by Casey']));
  },
);

test('[LEDGER-414.1] shows the line on details that are open when the record is applied, and takes it off when the record comes to represent nobody', async () => {
  const { brisbane } = await overridden();
  const { Casey } = await members('Brisbane');
  await openMarkedDinner();
  await letDetailsRead();
  expect(blockOf(detailLines(), 'Dinner')).toEqual(BLOCK_90_120);

  await receive(brisbane, represents(OTHER, Casey));

  await waitFor(() => expect(changedBy()).toEqual(['Changed by Casey']));
  const lines = blockOf(detailLines(), 'Dinner');
  expect(lines[lines.indexOf('YOURS') - 1]).toBe('Changed by Casey');

  await receive(brisbane, representsNobody(OTHER));

  await waitFor(() =>
    expect(blockOf(detailLines(), 'Dinner')).toEqual(BLOCK_90_120),
  );
});

test('[LEDGER-414.1] names the member as they are called now, on details that are open when they are renamed', async () => {
  const { brisbane } = await overridden();
  const { Casey } = await members('Brisbane');
  await receive(brisbane, represents(OTHER, Casey));
  await openMarkedDinner();
  await waitFor(() => expect(changedBy()).toEqual(['Changed by Casey']));

  await receive(
    brisbane,
    changed('member', Casey, at(LATER + 4_000), { name: 'Cass' }),
  );

  await waitFor(() => expect(changedBy()).toEqual(['Changed by Cass']));
  expect(sidesIn(detailLines()).current).toEqual(
    sideOf('$90.00', 'Cass', ['Blake', YOU, 'Cass']),
  );
});

test('[LEDGER-414.1] names you, as the block names you elsewhere, when the phone that wrote the current amount group represents your member', async () => {
  const { brisbane } = await overridden();
  const { Taylor } = await members('Brisbane');
  await receive(brisbane, represents(OTHER, Taylor));

  await openMarkedDinner();

  await waitFor(() => expect(changedBy()).toEqual([`Changed by ${YOU}`]));
});

test('[LEDGER-414.1] names nobody, and shows no ID, while the record represents someone the group has no member for, and names them once it has', async () => {
  const DANA = '5d2c0e4f-8b1a-4c3d-9e7f-6a5b4c3d2e1f';
  const { brisbane } = await overridden();
  await receive(brisbane, represents(OTHER, DANA));
  await openMarkedDinner();
  await letDetailsRead();
  expect(blockOf(detailLines(), 'Dinner')).toEqual(BLOCK_90_120);

  await receive(
    brisbane,
    created('member', DANA, at(LATER + 4_000), {
      name: 'Dana',
      removed: false,
    }),
  );

  await waitFor(() => expect(changedBy()).toEqual(['Changed by Dana']));
});

test('[LEDGER-414.1] names nobody while the record represents a member of another group on this phone, and names the member once it represents one of this group', async () => {
  // Rules out a member found in any group.
  await startShared({ ...BRISBANE, Tokyo: ['Dana'] });
  const brisbane = await groupId('Brisbane');
  await addDinner();
  const dinner = await expenseTitled('Dinner');
  await editExpense(dinner.id, { amount: '120.00' });
  const { Dana } = await members('Tokyo');
  await receive(
    brisbane,
    represents(OTHER, Dana),
    await theirChange(dinner.id),
  );

  await openMarkedDinner();

  await letDetailsRead();
  expect(blockOf(detailLines(), 'Dinner')).toEqual(BLOCK_90_120);

  const { Casey } = await members('Brisbane');
  await receive(brisbane, represents(OTHER, Casey, LATER + 5_000));

  await waitFor(() => expect(changedBy()).toEqual(['Changed by Casey']));
});

test('[LEDGER-414.1] names who wrote the amount group the expense has now, when a third phone that had seen your change replaces the one that overrode it', async () => {
  const { brisbane, dinner } = await withYourChange();
  const { Casey, Blake } = await members('Brisbane');
  await receive(brisbane, represents(OTHER, Casey), represents(THIRD, Blake));
  await openDetails('Dinner');

  await receive(brisbane, await theirChange(dinner.id));

  await expectBlockOn('Expenses');
  await waitFor(() => expect(changedBy()).toEqual(['Changed by Casey']));

  await receive(
    brisbane,
    await theirChange(dinner.id, {
      stamp: at(T180, 0, THIRD),
      base: stamped(1),
      money: await moneyOf(8000),
    }),
  );

  await waitFor(() => expect(changedBy()).toEqual(['Changed by Blake']));
  expect(sidesIn(detailLines())).toEqual({
    current: sideOf('$80.00', 'Casey', SHARERS),
    yours: YOURS_120,
  });
});

test('[LEDGER-414.1] names the third phone on open details when it writes the same amount group again', async () => {
  // Rules out a line that follows only a reopening, or only a change of the stored amount group.
  const { brisbane, dinner } = await overridden();
  const { Casey, Blake } = await members('Brisbane');
  await receive(brisbane, represents(OTHER, Casey), represents(THIRD, Blake));
  await openMarkedDinner();
  await waitFor(() => expect(changedBy()).toEqual(['Changed by Casey']));

  await receive(
    brisbane,
    await theirChange(dinner.id, {
      stamp: at(T180, 0, THIRD),
      base: stamped(1),
    }),
  );

  await waitFor(() => expect(changedBy()).toEqual(['Changed by Blake']));
  expect(sidesIn(detailLines())).toEqual({
    current: CURRENT_90,
    yours: YOURS_120,
  });
});

test('[LEDGER-414.1] names the member whose phone stamped the amount group that a snapshot brought and that raised the mark', async () => {
  // Rules out a device kept from the event that raised the mark or brought the amount
  // group: a snapshot's records name no uploader, and its units keep their writers' stamps.
  const { brisbane, dinner } = await withYourChange();
  const { Casey, Blake } = await members('Brisbane');
  await receive(brisbane, represents(OTHER, Casey), represents(THIRD, Blake));
  await tapTab('Expenses');
  expect(linesIn(card('Dinner'))).not.toContain(MARK);

  await takeSnapshotWith(brisbane, dinner.id, {
    value: await moneyOf(9000),
    stamp: at(T120),
  });

  await openFromGroup('Brisbane', 'Dinner');
  await waitFor(() =>
    expect(blockOf(detailLinesOn('Groups'), 'Dinner')).toEqual([
      MARK,
      MARK_TEXT,
      'CURRENT',
      ...CURRENT_90,
      'Changed by Casey',
      'YOURS',
      ...YOURS_120,
      KEEP_CURRENT,
      USE_MINE,
    ]),
  );
});

test('[LEDGER-414.1] still names who wrote the current amount group when an older change of it by another phone arrives afterwards', async () => {
  // Rules out the device of the last event applied that carries an amount group.
  const { brisbane, dinner } = await withYourChange();
  const { Casey, Blake } = await members('Brisbane');
  await receive(brisbane, represents(OTHER, Casey), represents(THIRD, Blake));
  await openDetails('Dinner');
  await receive(
    brisbane,
    await theirChange(dinner.id, {
      stamp: at(T180, 0, THIRD),
      money: await moneyOf(8000),
    }),
  );
  await expectBlockOn('Expenses');
  await waitFor(() => expect(changedBy()).toEqual(['Changed by Blake']));

  await receive(brisbane, await theirChange(dinner.id));

  await letDetailsRead();
  expect(changedBy()).toEqual(['Changed by Blake']);
  expect(sidesIn(detailLines())).toEqual({
    current: sideOf('$80.00', 'Casey', SHARERS),
    yours: YOURS_120,
  });
});

test('[LEDGER-414.1] still names who wrote the current amount group when another phone changes the title afterwards', async () => {
  // Rules out the device of the last event applied to the expense.
  const { brisbane, dinner } = await overridden();
  const { Casey, Blake } = await members('Brisbane');
  await receive(brisbane, represents(OTHER, Casey), represents(THIRD, Blake));
  await openMarkedDinner();
  await waitFor(() => expect(changedBy()).toEqual(['Changed by Casey']));

  await receive(
    brisbane,
    changed('expense', dinner.id, at(T180, 0, THIRD), { title: 'Supper' }),
  );

  await waitFor(() => expect(detailLines()).toContain('Supper'));
  await letDetailsRead();
  expect(changedByIn(blockOf(detailLines(), 'Supper'))).toEqual([
    'Changed by Casey',
  ]);
});

test('[LEDGER-414.1] names whom the record represents now, when the phone that wrote the current amount group left and was approved again as another member', async () => {
  const { brisbane } = await overridden();
  const { Casey, Blake } = await members('Brisbane');
  await receive(brisbane, represents(OTHER, Casey));
  await openMarkedDinner();
  await waitFor(() => expect(changedBy()).toEqual(['Changed by Casey']));

  await receive(
    brisbane,
    representsNobody(OTHER, T150),
    represents(OTHER, Blake, T180),
  );

  await waitFor(() => expect(changedBy()).toEqual(['Changed by Blake']));
});

// The two buttons

test('[LEDGER-153.1] takes the mark off the details and every card when Keep Current is pressed, and leaves the expense as it is', async () => {
  await overridden();
  await tapTab('Expenses');
  await waitFor(() => expect(linesIn(card('Dinner'))).toContain(MARK));
  await openDetails('Dinner');

  await pressInBlockOn('Expenses', KEEP_CURRENT);

  await waitFor(() => expect(detailLines()).not.toContain(MARK));
  expect(detailBarsOn('Expenses')).toHaveLength(1);
  const shown = ['Dinner', '$90.00'];
  expect(detailLines().slice(0, 2)).toEqual(shown);
  expect(blockButtonOn('Expenses', USE_MINE) === undefined).toBe(true);

  await goBackFrom('Expense');

  const onList = ['Dinner', '$30.00', 'Food & Dining', 'Brisbane'];
  expect(shownInOrder(linesIn(card('Dinner')), onList)).toEqual(onList);
  expect(linesIn(card('Dinner'))).not.toContain(MARK);
  await expectToReview('Brisbane', []);
  expect(linesIn(groupCard('Brisbane', 'Dinner'))).toContain('$90.00');
});

test('[LEDGER-153.1] shows no mark after Keep Current and a restart', async () => {
  const { app } = await overridden();
  await choose(KEEP_CURRENT);

  await restart(app);

  await expectCards(['Dinner']);
  expect(linesIn(card('Dinner'))).not.toContain(MARK);
  await openDetails('Dinner');
  expect(detailLines()[0]).toBe('Dinner');
});

test('[LEDGER-153.1] says so when Keep Current cannot be saved, keeps the mark, and takes it off once the save works', async () => {
  await overridden();
  await tapTab('Expenses');
  await waitFor(() => expect(linesIn(card('Dinner'))).toContain(MARK));
  await openDetails('Dinner');
  await expectBlockOn('Expenses');
  const before = everything();
  const shown = alertsShown().length;
  failWrites();

  await pressInBlockOn('Expenses', KEEP_CURRENT);

  await waitFor(() => expect(alertsShown()).toHaveLength(shown + 1));
  expect(alertsShown().at(-1)).toEqual(SAVE_FAILED);
  expect(everything()).toEqual(before);
  await expectBlockOn('Expenses');
  for (const name of [KEEP_CURRENT, USE_MINE])
    expect(isDisabled(blockButtonOn('Expenses', name)!)).toBe(false);

  allowWrites();
  await pressInBlockOn('Expenses', KEEP_CURRENT);

  await waitFor(() => expect(detailLines()).not.toContain(MARK));
  expect(alertsShown()).toHaveLength(shown + 1);
});

test('[LEDGER-153.1] [LEDGER-154.1] offers Keep Current alone in an archived group: Use Mine is disabled and saves nothing', async () => {
  const { dinner } = await overridden();
  await archiveGroup('Brisbane');
  await tapTab('Expenses');
  await waitFor(() => expect(linesIn(card('Dinner'))).toContain(MARK));
  await openDetails('Dinner');
  await expectBlockOn('Expenses');
  const events = (await unsent()).length;

  expect(isDisabled(blockButtonOn('Expenses', USE_MINE)!)).toBe(true);
  expect(isDisabled(blockButtonOn('Expenses', KEEP_CURRENT)!)).toBe(false);
  await pressInBlockOn('Expenses', USE_MINE);

  expect(await unsent()).toHaveLength(events);
  expect((await expenseTitled('Dinner')).amountMinor).toBe(9000);
  await expectBlockOn('Expenses');

  // Restoring the group gives Use Mine back.
  await goBackFrom('Expense');
  await restoreGroup('Brisbane');
  await tapTab('Expenses');
  await openDetails('Dinner');
  await expectBlockOn('Expenses');
  expect(isDisabled(blockButtonOn('Expenses', USE_MINE)!)).toBe(false);

  // Archived again, Keep Current still settles it.
  await goBackFrom('Expense');
  await archiveGroup('Brisbane');
  await tapTab('Expenses');
  await openDetails('Dinner');
  await pressInBlockOn('Expenses', KEEP_CURRENT);

  await waitFor(() => expect(detailLines()).not.toContain(MARK));
  expect((await expenseTitled('Dinner')).id).toBe(dinner.id);
  expect((await expenseTitled('Dinner')).amountMinor).toBe(9000);
});

test('[LEDGER-154.1] shows your amount group everywhere once Use Mine is pressed, and no mark', async () => {
  await overridden();
  await openFromGroup('Brisbane', 'Dinner');

  await pressInBlockOn('Groups', USE_MINE);

  await waitFor(() => expect(detailLinesOn('Groups')).not.toContain(MARK));
  expect(detailBarsOn('Groups')).toHaveLength(1);
  const details = [
    'Dinner',
    '$120.00',
    'Your share',
    '$40.00',
    'PAID BY',
    'Casey',
    '$120.00',
    'SPLIT',
    'Blake',
    '$40.00',
    YOU,
    '$40.00',
    'Casey',
    '$40.00',
  ];
  expect(shownInOrder(detailLinesOn('Groups'), details)).toEqual(details);
  expect(detailLinesOn('Groups')[0]).toBe('Dinner');

  await goBackFrom('Expense');

  await expectToReview('Brisbane', []);
  expect(linesIn(groupCard('Brisbane', 'Dinner'))).toContain('$120.00');
  expect(groupTotals('Brisbane')).toEqual(['Group Total: $120.00']);
  await tapTab('Expenses');
  expect(linesIn(card('Dinner'))).toContain('$40.00');
  expect(linesIn(card('Dinner'))).not.toContain(MARK);
});

test('[LEDGER-154.1] saves once when Use Mine is pressed twice before the save has finished', async () => {
  await overridden();
  await openFromGroup('Brisbane', 'Dinner');
  await expectBlockOn('Groups');
  const events = (await unsent()).length;
  const alerts = alertsShown().length;
  const button = blockButtonOn('Groups', USE_MINE)!;
  const writes = holdWrites();

  await fireEvent.press(button);
  await fireEvent.press(button);
  await writes.release();
  await settle();

  await waitFor(() => expect(detailLinesOn('Groups')).not.toContain(MARK));
  expect(await unsent()).toHaveLength(events + 1);
  // The second press did nothing: it did not try a save that then failed, either.
  expect(alertsShown()).toHaveLength(alerts);
});

test('[LEDGER-153.1] does not save Use Mine when it is pressed before Keep Current has been saved', async () => {
  await overridden();
  await openFromGroup('Brisbane', 'Dinner');
  await expectBlockOn('Groups');
  const events = (await unsent()).length;
  const alerts = alertsShown().length;
  const keep = blockButtonOn('Groups', KEEP_CURRENT)!;
  const mine = blockButtonOn('Groups', USE_MINE)!;
  const writes = holdWrites();

  await fireEvent.press(keep);
  await fireEvent.press(mine);
  await writes.release();
  await settle();

  await waitFor(() => expect(detailLinesOn('Groups')).not.toContain(MARK));
  expect(await unsent()).toHaveLength(events);
  expect((await expenseTitled('Dinner')).amountMinor).toBe(9000);
  // Use Mine did nothing: it did not try a save that then failed, either.
  expect(alertsShown()).toHaveLength(alerts);
});

test('[LEDGER-154.1] counts Use Mine as the last change of the expense', async () => {
  await overridden();
  setClock(T180);
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Taxi',
    payer: 'Casey',
    sharers: [YOU],
  });
  await showGroup('Brisbane');
  await chooseSort(screenOf('Brisbane'), 'Recently Edited');
  await waitFor(() =>
    expect(groupCardTitles('Brisbane')).toEqual(['Taxi', 'Dinner']),
  );

  setClock(T180 + MINUTE);
  await choose(USE_MINE);

  await waitFor(() =>
    expect(groupCardTitles('Brisbane')).toEqual(['Dinner', 'Taxi']),
  );
});

test('[LEDGER-154.1] saves your amount group though one of its sharers has left the group since', async () => {
  await overridden();
  await removeFromGroup('Brisbane', 'Blake');

  await choose(USE_MINE);

  expect(await expenseTitled('Dinner')).toMatchObject(
    stored(await moneyOf(12000)),
  );
  await openFromGroup('Brisbane', 'Dinner');
  const split = ['SPLIT', 'Blake', '$40.00', YOU, '$40.00', 'Casey', '$40.00'];
  expect(shownInOrder(detailLinesOn('Groups'), split)).toEqual(split);
});

// The number of expenses to review on a group's screen

test("[GROUPS-107.3] [GROUPS-177.1] counts the expenses to review in a button under your net balance, with the mark's icon and a chevron", async () => {
  await overridden();

  await showGroup('Brisbane');

  await waitFor(() => expect(reviewCount('Brisbane')).toBe(needsReview(1)));
  const button = reviewButton('Brisbane')!;
  expect(button.props.accessibilityHint).toBe(REVIEW_HINT);
  expect(iconNames(button, 'ios')).toEqual([MARK_ICON.ios]);
  const shown = [needsReview(1), '›'];
  expect(shownInOrder(linesIn(button), shown)).toEqual(shown);
  // Under the period row, the total and your net balance, above the cards.
  const texts = textsOn('Brisbane');
  expect(texts[0]).toBe('$90.00');
  expect(texts.indexOf(needsReview(1))).toBeGreaterThan(0);
  const [period] = drawnTexts(screenOf('Brisbane'), 'Group Total');
  expect(
    inTreeOrder(
      largeTitle('Brisbane')!,
      period,
      balanceButtons('Brisbane')[0],
      button,
      groupCard('Brisbane', 'Dinner'),
    ),
  ).toBe(true);
});

// Where a group's notices stand

test('[GROUPS-177.1] keeps the notices above the capsules of a filter, and under your net balance', async () => {
  await overridden();
  await showGroup('Brisbane');
  await waitFor(() => expect(reviewCount('Brisbane')).toBe(needsReview(1)));

  await setAmounts('Brisbane', '50');

  await waitFor(() => expect(capsuleRow(screenOf('Brisbane'))).toBeDefined());
  expect(
    inTreeOrder(
      balanceButtons('Brisbane')[0],
      reviewButton('Brisbane')!,
      capsuleRow(screenOf('Brisbane'))!,
      groupCard('Brisbane', 'Dinner'),
    ),
  ).toBe(true);
});

test('[GROUPS-177.1] keeps the notices above what stands in place of the cards in a period with no expense', async () => {
  await overridden();
  await showGroup('Brisbane');
  await waitFor(() => expect(reviewCount('Brisbane')).toBe(needsReview(1)));

  await chooseLastMonth('Brisbane');

  await waitFor(() =>
    expect(emptyPeriodTitle(screenOf('Brisbane'))).toBe(
      'No Expenses in September 2026',
    ),
  );
  const [empty] = drawnTexts(
    screenOf('Brisbane'),
    'No Expenses in September 2026',
  );
  expect(
    inTreeOrder(
      balanceButtons('Brisbane')[0],
      reviewButton('Brisbane')!,
      empty,
    ),
  ).toBe(true);
});

test('[GROUPS-177.1] keeps the notices above what a search that finds nothing shows', async () => {
  await overridden();
  await showGroup('Brisbane');
  await waitFor(() => expect(reviewCount('Brisbane')).toBe(needsReview(1)));

  await typeSearch('Brisbane', 'taxi');

  const noResults = 'No Results for “taxi”';
  await waitFor(() =>
    expect(drawnTexts(screenOf('Brisbane'), noResults)).toHaveLength(1),
  );
  expect(
    inTreeOrder(
      reviewButton('Brisbane')!,
      drawnTexts(screenOf('Brisbane'), noResults)[0],
    ),
  ).toBe(true);
});

test("[GROUPS-177.1] puts an archived group's notices under your net balance, its period row and total right under its large title", async () => {
  await overridden();
  await archiveGroup('Brisbane');

  await openArchivedGroups();
  await openArchivedGroup('Brisbane');

  await waitFor(() => expect(reviewCount('Brisbane')).toBe(needsReview(1)));
  expect(textsOn('Brisbane')[0]).toBe('$90.00');
  const [period] = drawnTexts(screenOf('Brisbane'), 'Group Total');
  const [readOnly] = drawnTexts(screenOf('Brisbane'), READ_ONLY);
  expect(
    inTreeOrder(
      largeTitle('Brisbane')!,
      period,
      balanceButtons('Brisbane')[0],
      reviewButton('Brisbane')!,
      readOnly,
      groupCard('Brisbane', 'Dinner'),
    ),
  ).toBe(true);
});

test('[GROUPS-177.1] puts the notices first while the screen is searched, with no net balance shown', async () => {
  await overridden();
  await showGroup('Brisbane');
  await waitFor(() => expect(reviewCount('Brisbane')).toBe(needsReview(1)));

  await typeSearch('Brisbane', 'dinner');

  await waitFor(() => expect(groupCardTitles('Brisbane')).toEqual(['Dinner']));
  expect(balanceButtons('Brisbane')).toEqual([]);
  expect(textsOn('Brisbane').filter((text) => text !== '›')[0]).toBe(
    needsReview(1),
  );
});

test('[GROUPS-107.3] counts every expense to review, and opens the first in the order of dates whatever the order of the screen', async () => {
  const { app, brisbane, dinner } = await overridden();
  await addDinner('Taxi', '2026-10-29');
  const taxi = await expenseTitled('Taxi');
  const [added] = (await unsent()).slice(-1);
  await editExpense(taxi.id, { amount: '120.00' });
  await receive(
    brisbane,
    await theirChange(taxi.id, {
      stamp: at(T150),
      base: added.content.stamp,
    }),
  );

  await expectToReview('Brisbane', ['Dinner', 'Taxi']);
  await chooseSort(screenOf('Brisbane'), 'Oldest First');
  await waitFor(() =>
    expect(groupCardTitles('Brisbane')).toEqual(['Taxi', 'Dinner']),
  );

  await fireEvent.press(reviewButton('Brisbane')!);

  await expectDetailsOn('Groups', 'Dinner');
  expect(selectedTab()).toBe('Groups');
  expect(navigationBarTitles(tab('Groups'))).toEqual([
    'Groups',
    'Brisbane',
    'Expense',
  ]);
  expect(app.getPathname()).toBe(`/groups/expenses/${dinner.id}`);
  await expectBlockOn('Groups');
});

test('[GROUPS-107.3] pushes one details when the button is pressed twice', async () => {
  await overridden();
  await expectToReview('Brisbane', ['Dinner']);
  const button = reviewButton('Brisbane')!;

  await fireEvent.press(button);
  await fireEvent.press(button);
  await settle();

  await expectDetailsOn('Groups', 'Dinner');
  await goBackFrom('Expense');
  await waitFor(() =>
    expect(navigationBarTitles(tab('Groups'))).toEqual(['Groups', 'Brisbane']),
  );
});

test('[GROUPS-107.3] counts one fewer after each expense is settled, opens the next one, and goes once none is left', async () => {
  const { brisbane } = await overridden();
  await addDinner('Taxi', '2026-10-29');
  const taxi = await expenseTitled('Taxi');
  const [added] = (await unsent()).slice(-1);
  await editExpense(taxi.id, { amount: '120.00' });
  await receive(
    brisbane,
    await theirChange(taxi.id, {
      stamp: at(T150),
      base: added.content.stamp,
    }),
  );
  await expectToReview('Brisbane', ['Dinner', 'Taxi']);

  await choose(KEEP_CURRENT, 'Dinner');

  await expectToReview('Brisbane', ['Taxi']);
  await fireEvent.press(reviewButton('Brisbane')!);
  await expectDetailsOn('Groups', 'Taxi');

  await pressInBlockOn('Groups', USE_MINE);
  await waitFor(() => expect(detailLinesOn('Groups')).not.toContain(MARK));
  await goBackFrom('Expense');

  await expectToReview('Brisbane', []);
});

test('[GROUPS-107.3] counts an expense the screen does not list: outside its period, kept out by its filter, or not matching its search', async () => {
  const app = await startShared();
  const brisbane = await groupId('Brisbane');
  await addDinner('Hotel', '2026-09-15');
  const hotel = await expenseTitled('Hotel');
  await editExpense(hotel.id, { amount: '120.00' });
  await receive(brisbane, await theirChange(hotel.id));
  await addDinner('Taxi');
  await expectToReview('Brisbane', ['Hotel']);

  await choosePeriod('Brisbane', 'This Month');

  await waitFor(() => expect(groupCardTitles('Brisbane')).toEqual(['Taxi']));
  expect(reviewCount('Brisbane')).toBe(needsReview(1));

  await choosePeriod('Brisbane', 'All Time');
  await setAmounts('Brisbane', '95');

  await waitFor(() => expect(groupCardTitles('Brisbane')).toEqual(['Taxi']));
  expect(reviewCount('Brisbane')).toBe(needsReview(1));

  await typeSearch('Brisbane', 'taxi');

  await waitFor(() => expect(groupCardTitles('Brisbane')).toEqual(['Taxi']));
  expect(reviewCount('Brisbane')).toBe(needsReview(1));

  await fireEvent.press(reviewButton('Brisbane')!);

  await expectDetailsOn('Groups', 'Hotel');
  expect(app.getPathname()).toBe(`/groups/expenses/${hotel.id}`);
});

test('[GROUPS-107.3] does not count an expense in the trash, and counts it again once it is back', async () => {
  await overridden();
  await expectToReview('Brisbane', ['Dinner']);
  await tapTab('Expenses');

  await deleteByAction('Dinner');

  await showGroup('Brisbane');
  await waitFor(() => expect(textsOn('Brisbane')).toContain(NO_EXPENSES));
  expect(reviewCount('Brisbane')).toBeUndefined();

  await pressUndo('Dinner');

  await expectToReview('Brisbane', ['Dinner']);
});

test('[GROUPS-107.3] shows the button above the read-only line of an archived shared ledger, and opens the details on the Settings tab', async () => {
  const { app, dinner } = await overridden();
  await archiveGroup('Brisbane');

  await openArchivedGroups();
  await openArchivedGroup('Brisbane');

  const above = [needsReview(1), READ_ONLY, 'Restore Group'];
  await waitFor(() =>
    expect(shownInOrder(textsOn('Brisbane'), above)).toEqual(above),
  );

  await fireEvent.press(reviewButton('Brisbane')!);

  await expectDetailsOn('Settings', 'Dinner');
  expect(selectedTab()).toBe('Settings');
  expect(app.getPathname()).toBe(
    `/settings/archived-groups/expenses/${dinner.id}`,
  );
  await expectBlockOn('Settings');
});

test('[GROUPS-107.3] shows no button on a group with nothing to review, and counts each group by itself', async () => {
  await startShared({ ...BRISBANE, Tokyo: ['Dana'] });
  const brisbane = await groupId('Brisbane');
  await addDinner();
  const dinner = await expenseTitled('Dinner');
  await addGroupExpense({
    group: 'Tokyo',
    title: 'Sushi',
    payer: 'Dana',
    sharers: [YOU],
  });
  await editExpense(dinner.id, { amount: '120.00' });

  await showGroup('Brisbane');
  await waitFor(() => expect(groupCardTitles('Brisbane')).toEqual(['Dinner']));
  expect(reviewCount('Brisbane')).toBeUndefined();

  await receive(brisbane, await theirChange(dinner.id));

  await expectToReview('Brisbane', ['Dinner']);
  await goBackFrom('Brisbane');
  await showGroup('Tokyo');
  await waitFor(() => expect(groupCardTitles('Tokyo')).toEqual(['Sushi']));
  expect(reviewCount('Tokyo')).toBeUndefined();
});

test('[GROUPS-107.3] still counts it after a restart', async () => {
  const { app } = await overridden();

  await restart(app);

  await expectToReview('Brisbane', ['Dinner']);
});

// Use Mine pressed while the details still show what they last read (SYNC-441.1)

/** Writes to the phone's data under the open screens, which nothing tells to read again. */
type Write = (brisbane: string, dinner: string) => Promise<unknown>;

test.each<[string, Write, Write]>([
  [
    'its group became a read-only copy',
    (brisbane) =>
      appDatabase().run(
        "UPDATE sync_groups SET readOnly = 'not-a-member' WHERE groupId = ?",
        [brisbane],
      ),
    (brisbane) =>
      appDatabase().run(
        'UPDATE sync_groups SET readOnly = NULL WHERE groupId = ?',
        [brisbane],
      ),
  ],
  [
    'its group was archived',
    (brisbane) =>
      appDatabase().run('UPDATE groups SET archived = 1 WHERE id = ?', [
        brisbane,
      ]),
    (brisbane) =>
      appDatabase().run('UPDATE groups SET archived = 0 WHERE id = ?', [
        brisbane,
      ]),
  ],
  [
    'it was moved to the trash',
    (_brisbane, dinner) =>
      appDatabase().run('UPDATE expenses SET trashOrder = 1 WHERE id = ?', [
        dinner,
      ]),
    (_brisbane, dinner) =>
      appDatabase().run('UPDATE expenses SET trashOrder = NULL WHERE id = ?', [
        dinner,
      ]),
  ],
])(
  '[SYNC-441.1] saves nothing when Use Mine is pressed on an expense after %s and before its details were drawn again, and forgets nothing: once that is undone it needs review again and Use Mine saves',
  async (_what, change, undo) => {
    const { app, brisbane, dinner } = await overridden();
    await openFromGroup('Brisbane', 'Dinner');
    await expectBlockOn('Groups');
    const sides = sidesIn(detailLinesOn('Groups'));
    const events = await unsent();
    const shown = alertsShown().length;
    // Written under the open details, which nothing tells to read again: they still show
    // the block they last read, as in the moment before a change reaches the screen.
    await change(brisbane, dinner.id);

    await pressInBlockOn('Groups', USE_MINE);

    expect(await unsent()).toEqual(events);
    expect(
      await appDatabase().all('SELECT amountMinor FROM expenses WHERE id = ?', [
        dinner.id,
      ]),
    ).toEqual([{ amountMinor: 9000 }]);
    expect(alertsShown()).toHaveLength(shown);

    // The phone's own money change and the mark are as they were: with the group or the
    // expense as before, it needs review again, with the same two sides, and Use Mine saves.
    await undo(brisbane, dinner.id);
    await restart(app);
    await openFromGroup('Brisbane', 'Dinner');
    await expectBlockOn('Groups');
    expect(sidesIn(detailLinesOn('Groups'))).toEqual(sides);
    await pressInBlockOn('Groups', USE_MINE);
    await waitFor(async () =>
      expect(await unsent()).toHaveLength(events.length + 1),
    );
    expect(
      await appDatabase().all('SELECT amountMinor FROM expenses WHERE id = ?', [
        dinner.id,
      ]),
    ).toEqual([{ amountMinor: 12000 }]);
  },
);
