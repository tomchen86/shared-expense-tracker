import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ActionSheetIOS } from 'react-native';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import {
  DISCARD_CHANGES,
  inTreeOrder,
  phoneDatabase,
  resetPhone,
  restart,
  setRegionCurrency,
  watchAlerts,
} from './ledger-expense-app';
import { linesIn } from './ledger-expense-list-app';
import {
  allowWrites,
  failWrites,
  holdWrites,
  resetTextSize,
  settle,
} from './shell-appearance-app';
import { selectedTab } from './shell-tabs-app';
import { goBackFrom, isOpen } from './group-details-app';
import { openArchivedGroup, openArchivedGroups } from './group-archive-app';
import {
  NO_GROUP_ID,
  addGroupExpense,
  addToGroup,
  archiveGroup,
  deleteFromGroup,
  memberIds,
  removeFromGroup,
  renameInGroup,
  startWithGroups,
  storedGroup,
} from './ledger-group-expense-app';
import {
  EVERYONE_SETTLED,
  allBalancesLines,
  balanceButtons,
  balanceLines,
  balancesLines,
  closeBalances,
  openBalances,
  showGroup,
} from './group-balances-app';
import {
  ARCHIVED_GROUP,
  RECORD_REPAYMENT,
  SAVE_FAILED,
  chooseInRepayment,
  chooseRepaymentDate,
  expectRepaymentForm,
  expectRepaymentFormClosed,
  fillRepayment,
  isRepaymentFormOpen,
  isRepaymentRowDisabled,
  isRepaymentSheet,
  openNewRepayment,
  pressInRepayment,
  pushNewRepayment,
  recordRepayment,
  recordRepaymentButton,
  repaymentAmountField,
  repaymentBarSides,
  repaymentButton,
  repaymentCurrency,
  repaymentDateField,
  repaymentDateView,
  repaymentForm,
  repaymentFormCount,
  repaymentFormIsInATab,
  repaymentListOptions,
  repaymentRowTitles,
  repaymentRowView,
  repaymentRows,
  storedRepaymentValues,
  storedRepayments,
  swipeRepaymentDown,
} from './ledger-repayment-app';
import type { Database } from '../../src/storage';

// Runs on iOS; ledger-repayment-android.test.tsx checks what differs on Android. Each
// test starts the app as the group expense tests do: its own phone database file, in
// Taipei on 2026-10-30, in a region whose currency is USD unless a test changes it,
// with Taylor saved as your name. It adds group expenses through New Expense, opens
// New Repayment from the group's Balances or by its URL, and reads what the app
// stored through the ledger's listRepayments.

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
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

/** Brisbane, with Casey and Blake added after you. */
const BRISBANE = { Brisbane: ['Casey', 'Blake'] };
const YOU = 'Taylor (You)';
const EVERYONE = [YOU, 'Casey', 'Blake'];

let directory: string;
let file: string;
let alerts: ReturnType<typeof watchAlerts>;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-repayment-form-'));
  file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabase(file);
  allowWrites();
  resetPhone();
  alerts = watchAlerts();
  jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
  resetTextSize();
  fs.rmSync(directory, { recursive: true, force: true });
});

/** Starts with Brisbane and today's Dinner: 60.00 USD that Taylor pays, split between all three, so Casey and Blake owe 20.00 each. */
async function startWithDinner() {
  const app = await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    amount: '60.00',
    payer: YOU,
    sharers: EVERYONE,
  });
  return app;
}

/** Adds Sushi to Brisbane, 3000 JPY that Casey pays for Taylor and Casey, in a region whose currency is JPY, then puts the region back to USD. */
async function addSushi() {
  setRegionCurrency('JPY');
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Sushi',
    amount: '3000',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
  });
  setRegionCurrency('USD');
}

/** Starts with Dinner and opens Brisbane's New Repayment from its Balances. */
async function startOnForm() {
  const app = await startWithDinner();
  await openNewRepayment('Brisbane');
  return app;
}

const typeAmount = async (text: string) => {
  await fireEvent.changeText(repaymentAmountField(), text);
  await settle();
};

const addDisabled = () => repaymentButton('Add').disabled;

// Record Repayment in Balances

test('[GROUPS-178.1] shows Record Repayment above the blocks of Balances, which opens New Repayment for the group', async () => {
  const app = await startWithDinner();
  await showGroup('Brisbane');

  await openBalances('Brisbane');

  const button = recordRepaymentButton();
  expect(button).toBeDefined();
  expect(linesIn(button!)).toEqual([RECORD_REPAYMENT, '›']);
  expect(allBalancesLines().slice(0, 3)).toEqual([RECORD_REPAYMENT, '›', YOU]);

  await fireEvent.press(button!);
  await expectRepaymentForm();

  const brisbane = await storedGroup(file, 'Brisbane');
  expect(app.getPathname()).toBe('/repayments/new');
  expect(app.getSearchParams()).toEqual({ groupId: brisbane.id });
});

test('[GROUPS-178.1] shows Record Repayment when everyone is settled up', async () => {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Coffee',
    amount: '20.00',
    payer: YOU,
    sharers: [YOU],
  });
  await showGroup('Brisbane');
  expect(balanceLines('Brisbane')).toEqual(['Settled up']);

  await openBalances('Brisbane');

  expect(recordRepaymentButton()).toBeDefined();
});

test('[GROUPS-178.1] opens one New Repayment when Record Repayment is pressed twice', async () => {
  await startWithDinner();
  await showGroup('Brisbane');
  await openBalances('Brisbane');
  const button = recordRepaymentButton();
  expect(button).toBeDefined();

  await fireEvent.press(button!);
  await fireEvent.press(button!);
  await expectRepaymentForm();

  expect(repaymentFormCount()).toBe(1);
  await pressInRepayment('Cancel');
  await expectRepaymentFormClosed();
  expect(isOpen('Balances')).toBe(true);
});

test('[GROUPS-178.1] shows no Record Repayment in the Balances of an archived group', async () => {
  await startWithDinner();
  await showGroup('Brisbane');
  await openBalances('Brisbane');
  expect(recordRepaymentButton()).toBeDefined();
  await closeBalances();
  await goBackFrom('Brisbane');
  await archiveGroup('Brisbane');
  await openArchivedGroups();
  await openArchivedGroup('Brisbane');

  await fireEvent.press(balanceButtons('Brisbane')[0]);
  await waitFor(() => expect(isOpen('Balances')).toBe(true));
  await settle();

  expect(recordRepaymentButton()).toBeUndefined();
  expect(balancesLines()[0]).toBe(YOU);
});

// The form's URL and how it is presented

test('[LEDGER-340.1] opens New Repayment from Balances as a sheet over the tabs and Balances, with Cancel and Add', async () => {
  const app = await startOnForm();

  expect(isRepaymentSheet()).toBe(true);
  expect(repaymentFormIsInATab()).toBe(false);
  expect(isOpen('Balances')).toBe(true);
  expect(repaymentBarSides()).toEqual({ left: ['Cancel'], right: ['Add'] });
  const brisbane = await storedGroup(file, 'Brisbane');
  expect(app.getPathname()).toBe('/repayments/new');
  expect(app.getSearchParams()).toEqual({ groupId: brisbane.id });
});

test('[LEDGER-340.1] goes back to Balances on the Groups tab when New Repayment closes', async () => {
  await startOnForm();

  await pressInRepayment('Cancel');

  await expectRepaymentFormClosed();
  expect(isOpen('Balances')).toBe(true);
  expect(selectedTab()).toBe('Groups');
});

test('[LEDGER-340.1] shows only Group not found. and Cancel for a group ID no group has', async () => {
  await startWithGroups(BRISBANE);

  await pushNewRepayment(NO_GROUP_ID);

  expect(linesIn(repaymentForm())).toEqual(['Group not found.']);
  expect(repaymentBarSides()).toEqual({ left: ['Cancel'], right: [] });
  await pressInRepayment('Cancel');
  await expectRepaymentFormClosed();
});

// What the form holds

test('[LEDGER-341.2] opens with From as you, To not selected, an empty amount in the group currency and today as the date', async () => {
  await startOnForm();

  expect(repaymentRows()).toEqual(['From, Taylor (You)', 'To, not selected']);
  expect(repaymentCurrency()).toBe('USD');
  expect(repaymentAmountField()).toHaveDisplayValue('');
  expect(repaymentAmountField()).toHaveProp('keyboardType', 'decimal-pad');
  expect(repaymentAmountField().props.autoFocus).not.toBe(true);
  expect(repaymentDateField().label).toBe('Date');
  expect(repaymentDateField().value).toBe('2026-10-30');
  expect(
    inTreeOrder(
      repaymentRowView('From'),
      repaymentRowView('To'),
      repaymentAmountField(),
      repaymentDateView(),
    ),
  ).toBe(true);
});

test('[LEDGER-341.2] lists the members in From and To, you first as Taylor (You), with the chosen one selected', async () => {
  await startOnForm();

  expect(repaymentListOptions('From')).toEqual([
    [YOU, true],
    ['Casey', false],
    ['Blake', false],
  ]);
  expect(repaymentListOptions('To')).toEqual([
    [YOU, false],
    ['Casey', false],
    ['Blake', false],
  ]);
});

test('[LEDGER-341.2] shows who was chosen in From and To', async () => {
  await startOnForm();

  await chooseInRepayment('From', 'Casey');
  await chooseInRepayment('To', YOU);

  expect(repaymentRows()).toEqual(['From, Casey', 'To, Taylor (You)']);
  expect(repaymentListOptions('From')).toEqual([
    [YOU, false],
    ['Casey', true],
    ['Blake', false],
  ]);
  expect(repaymentListOptions('To')).toEqual([
    [YOU, true],
    ['Casey', false],
    ['Blake', false],
  ]);
});

const names = (row: 'From' | 'To') =>
  repaymentListOptions(row).map(([name]) => name);

test('[LEDGER-341.2] lists a former member an expense names after the members, and a renamed member by the new name', async () => {
  await startWithDinner();
  await removeFromGroup('Brisbane', 'Blake');
  await renameInGroup('Brisbane', 'Casey', 'Cass');

  await openNewRepayment('Brisbane');

  expect(names('From')).toEqual([YOU, 'Cass', 'Blake']);
  expect(names('To')).toEqual([YOU, 'Cass', 'Blake']);
  await chooseInRepayment('From', 'Blake');
  expect(repaymentRows()).toEqual(['From, Blake', 'To, not selected']);
});

test('[LEDGER-341.2] lists former members in the order they were removed, after a member added later', async () => {
  await startWithDinner();
  await removeFromGroup('Brisbane', 'Blake');
  await removeFromGroup('Brisbane', 'Casey');
  await addToGroup('Brisbane', 'Riley');

  await openNewRepayment('Brisbane');

  expect(names('From')).toEqual([YOU, 'Riley', 'Blake', 'Casey']);
  expect(names('To')).toEqual([YOU, 'Riley', 'Blake', 'Casey']);
});

test('[LEDGER-341.2] leaves out a former member whom no expense and no repayment names', async () => {
  await startWithDinner();
  await addToGroup('Brisbane', 'Riley');
  await removeFromGroup('Brisbane', 'Riley');

  await openNewRepayment('Brisbane');

  expect(names('From')).toEqual(EVERYONE);
  expect(names('To')).toEqual(EVERYONE);
});

test('[LEDGER-341.2] keeps listing a former member whom only a repayment names', async () => {
  await startWithGroups(BRISBANE);
  // Coffee is Taylor's alone, so nothing but the repayment names Blake.
  await addGroupExpense({
    group: 'Brisbane',
    amount: '20.00',
    payer: YOU,
    sharers: [YOU],
  });
  await recordRepayment('Brisbane', {
    from: 'Blake',
    to: 'Casey',
    amount: '5',
  });
  await goBackFrom('Brisbane');
  await removeFromGroup('Brisbane', 'Blake');

  await openNewRepayment('Brisbane');

  expect(names('To')).toEqual([YOU, 'Casey', 'Blake']);
});

test('[LEDGER-341.2] takes a date from the date field, which offers today at the latest', async () => {
  await startOnForm();

  await chooseRepaymentDate('2026-10-28');

  expect(repaymentDateField().value).toBe('2026-10-28');
  expect(repaymentDateField().maximumDate).toBe('2026-10-30');
});

// The form's currency

test('[LEDGER-342.2] uses the one currency of the group, without a Currency row, whatever the region’s currency', async () => {
  await startWithDinner();
  setRegionCurrency('JPY');

  await openNewRepayment('Brisbane');

  expect(repaymentRows()).toEqual(['From, Taylor (You)', 'To, not selected']);
  expect(repaymentCurrency()).toBe('USD');
});

test('[LEDGER-342.2] shows a Currency row for a group with two currencies, sorted by code, starting on the region’s currency', async () => {
  await startWithDinner();
  await addSushi();

  await openNewRepayment('Brisbane');

  expect(repaymentRows()).toEqual([
    'From, Taylor (You)',
    'To, not selected',
    'Currency, USD',
  ]);
  expect(repaymentListOptions('Currency')).toEqual([
    ['JPY', false],
    ['USD', true],
  ]);
  expect(repaymentCurrency()).toBe('USD');
});

test('[LEDGER-342.2] starts on the first currency when the region’s currency is not one of the group’s', async () => {
  await startWithDinner();
  await addSushi();
  setRegionCurrency('AUD');

  await openNewRepayment('Brisbane');

  expect(repaymentRows()).toContain('Currency, JPY');
  expect(repaymentCurrency()).toBe('JPY');
});

test('[LEDGER-342.2] keeps the typed amount when the currency changes and judges it by the new currency', async () => {
  await startWithDinner();
  await addSushi();
  await openNewRepayment('Brisbane');
  await fillRepayment({ to: 'Casey', amount: '12.50' });
  expect(addDisabled()).toBe(false);

  await chooseInRepayment('Currency', 'JPY');

  expect(repaymentRows()).toContain('Currency, JPY');
  expect(repaymentCurrency()).toBe('JPY');
  expect(repaymentAmountField()).toHaveDisplayValue('12.50');
  expect(addDisabled()).toBe(true);
});

test('[LEDGER-342.2] keeps offering a currency that only a repayment uses', async () => {
  await startWithDinner();
  await addSushi();
  await recordRepayment('Brisbane', {
    to: 'Casey',
    currency: 'JPY',
    amount: '1500',
  });
  await deleteFromGroup('Brisbane', 'Sushi');

  await openNewRepayment('Brisbane');

  expect(repaymentListOptions('Currency').map(([name]) => name)).toEqual([
    'JPY',
    'USD',
  ]);
});

test('[LEDGER-342.2] uses the region’s currency for a group with no expense and no repayment', async () => {
  await startWithGroups({ Tokyo: ['Casey'] });
  const tokyo = await storedGroup(file, 'Tokyo');

  await pushNewRepayment(tokyo.id);
  await expectRepaymentForm();

  expect(repaymentRows()).toEqual(['From, Taylor (You)', 'To, not selected']);
  expect(repaymentCurrency()).toBe('USD');
});

// When Add can be pressed

test('[LEDGER-343.1] disables Add while To is not selected', async () => {
  await startOnForm();

  await typeAmount('20');

  expect(addDisabled()).toBe(true);
});

test('[LEDGER-343.1] enables Add once From, To and a legal amount are there', async () => {
  await startOnForm();

  await fillRepayment({ to: 'Casey', amount: '20' });

  expect(addDisabled()).toBe(false);
});

test('[LEDGER-343.1] disables Add while From and To are the same member', async () => {
  await startOnForm();

  await fillRepayment({ to: YOU, amount: '20' });
  expect(repaymentRows()).toEqual(['From, Taylor (You)', 'To, Taylor (You)']);
  expect(addDisabled()).toBe(true);

  await chooseInRepayment('From', 'Casey');
  expect(addDisabled()).toBe(false);
});

test('[LEDGER-343.1] disables Add for an amount that is empty, zero, negative or not a number', async () => {
  await startOnForm();
  await fillRepayment({ to: 'Casey', amount: '20' });
  expect(addDisabled()).toBe(false);

  for (const text of ['', '0', '0.00', '-5', 'abc']) {
    await typeAmount(text);
    expect([text, addDisabled()]).toEqual([text, true]);
  }
});

test('[LEDGER-343.1] disables Add for more decimals than the currency has and for more than 999,999,999,999 minor units', async () => {
  await startOnForm();
  await fillRepayment({ to: 'Casey', amount: '20' });
  expect(addDisabled()).toBe(false);

  await typeAmount('12.345');
  expect(addDisabled()).toBe(true);
  await typeAmount('10000000000.00');
  expect(addDisabled()).toBe(true);
  await typeAmount('9999999999.99');
  expect(addDisabled()).toBe(false);
});

test('[LEDGER-343.1] takes an amount typed in full-width digits', async () => {
  await startOnForm();

  await fillRepayment({ to: 'Casey', amount: '１２．５０' });

  expect(addDisabled()).toBe(false);
  await pressInRepayment('Add');
  await expectRepaymentFormClosed();
  expect(await storedRepaymentValues(file)).toMatchObject([
    { amountMinor: 1250, currency: 'USD' },
  ]);
});

test('[LEDGER-343.1] lets a repayment be more than the payer owes', async () => {
  await startOnForm();

  // Casey owes 20.00.
  await fillRepayment({ from: 'Casey', to: YOU, amount: '25' });

  expect(addDisabled()).toBe(false);
  await pressInRepayment('Add');
  await expectRepaymentFormClosed();
  expect(await storedRepaymentValues(file)).toMatchObject([
    { amountMinor: 2500 },
  ]);
});

// Saving

test('[LEDGER-344.1] saves a repayment from another member to you and closes the form', async () => {
  await startOnForm();
  await fillRepayment({ from: 'Casey', to: YOU, amount: '20' });

  await pressInRepayment('Add');

  await expectRepaymentFormClosed();
  const brisbane = await storedGroup(file, 'Brisbane');
  const ids = await memberIds(file, 'Brisbane');
  expect(await storedRepaymentValues(file)).toMatchObject([
    {
      spaceId: brisbane.id,
      date: '2026-10-30',
      amountMinor: 2000,
      currency: 'USD',
      payer: ids.Casey,
      receiver: ids.Taylor,
    },
  ]);
});

test('[LEDGER-344.1] saves a repayment between two members who have no phone, on the chosen date, under an ID of its own', async () => {
  await startOnForm();
  await fillRepayment({
    from: 'Blake',
    to: 'Casey',
    amount: '12.50',
    date: '2026-10-28',
  });

  await pressInRepayment('Add');
  await expectRepaymentFormClosed();
  await closeBalances();
  await recordRepayment('Brisbane', {
    from: 'Casey',
    to: 'Blake',
    amount: '3',
  });

  const brisbane = await storedGroup(file, 'Brisbane');
  const ids = await memberIds(file, 'Brisbane');
  const stored = await storedRepayments(file);
  expect(stored).toMatchObject([
    {
      spaceId: brisbane.id,
      date: '2026-10-28',
      amountMinor: 1250,
      currency: 'USD',
      payer: ids.Blake,
      receiver: ids.Casey,
    },
    { date: '2026-10-30', amountMinor: 300 },
  ]);
  expect(stored[0].id).toMatch(/\S/);
  expect(stored[1].id).toMatch(/\S/);
  expect(stored[0].id).not.toBe(stored[1].id);
});

test('[LEDGER-344.1] saves a repayment from a former member under the member ID he keeps, and settles his row', async () => {
  await startWithDinner();
  const ids = await memberIds(file, 'Brisbane');
  await removeFromGroup('Brisbane', 'Blake');
  await openNewRepayment('Brisbane');
  await fillRepayment({ from: 'Blake', to: YOU, amount: '20' });

  await pressInRepayment('Add');

  await expectRepaymentFormClosed();
  expect(await storedRepaymentValues(file)).toMatchObject([
    { amountMinor: 2000, payer: ids.Blake, receiver: ids.Taylor },
  ]);
  await waitFor(() =>
    expect(balancesLines().slice(-4)).toEqual([
      'Blake',
      'Settled up',
      'Paid $0.00 · Share $20.00',
      'Repaid $20.00 · Received $0.00',
    ]),
  );
});

test('[LEDGER-344.1] saves an amount in a currency without decimals in its own units', async () => {
  await startWithDinner();
  await addSushi();
  await openNewRepayment('Brisbane');
  await fillRepayment({ to: 'Casey', currency: 'JPY', amount: '1500' });

  await pressInRepayment('Add');

  await expectRepaymentFormClosed();
  expect(await storedRepaymentValues(file)).toMatchObject([
    { amountMinor: 1500, currency: 'JPY' },
  ]);
});

test('[LEDGER-344.1] saves one repayment when Add is pressed twice before the save finishes', async () => {
  await startOnForm();
  await fillRepayment({ to: 'Casey', amount: '20' });
  const writes = holdWrites();
  const add = repaymentButton('Add');

  await act(async () => {
    await add.press();
    await add.press();
  });
  await writes.release();
  await settle();

  await expectRepaymentFormClosed();
  expect(await storedRepayments(file)).toHaveLength(1);
});

test('[LEDGER-344.1] shows the new nets in the Balances that stayed open', async () => {
  await startWithGroups(BRISBANE);
  // Casey owes Taylor 20.00; Blake has no part in it.
  await addGroupExpense({
    group: 'Brisbane',
    amount: '40.00',
    payer: YOU,
    sharers: [YOU, 'Casey'],
  });
  await openNewRepayment('Brisbane');
  await fillRepayment({ from: 'Casey', to: YOU, amount: '20' });

  await pressInRepayment('Add');
  await expectRepaymentFormClosed();

  await waitFor(() =>
    expect(balancesLines()).toEqual([
      YOU,
      'Settled up',
      'Paid $40.00 · Share $20.00',
      'Repaid $0.00 · Received $20.00',
      'Casey',
      'Settled up',
      'Paid $0.00 · Share $20.00',
      'Repaid $20.00 · Received $0.00',
      'Blake',
      'Settled up',
      'Paid $0.00 · Share $0.00',
    ]),
  );
});

test('[GROUPS-181.1] adds Everyone is settled up to the Balances that stayed open when the last debt is repaid', async () => {
  await startWithGroups(BRISBANE);
  // Casey owes Taylor 20.00; Blake has no part in it.
  await addGroupExpense({
    group: 'Brisbane',
    amount: '40.00',
    payer: YOU,
    sharers: [YOU, 'Casey'],
  });
  await openNewRepayment('Brisbane');
  expect(allBalancesLines()).not.toContain(EVERYONE_SETTLED);
  await fillRepayment({ from: 'Casey', to: YOU, amount: '20' });

  await pressInRepayment('Add');
  await expectRepaymentFormClosed();

  await waitFor(() =>
    expect(allBalancesLines().slice(0, 2)).toEqual([
      EVERYONE_SETTLED,
      RECORD_REPAYMENT,
    ]),
  );
});

test('[LEDGER-344.1] keeps the repayment and the nets after the app starts again', async () => {
  const app = await startWithDinner();
  await recordRepayment('Brisbane', { from: 'Casey', to: YOU, amount: '20' });
  await waitFor(() =>
    expect(balanceLines('Brisbane')).toEqual(["You're owed: $20.00"]),
  );

  await restart(app);
  await showGroup('Brisbane');

  await waitFor(() =>
    expect(repaymentRowTitles('Brisbane')).toEqual(['Casey paid you']),
  );
  expect(balanceLines('Brisbane')).toEqual(["You're owed: $20.00"]);
  expect(await storedRepayments(file)).toHaveLength(1);
});

// Closing without saving

test('[LEDGER-345.1] closes New Repayment without asking when Cancel is pressed with no change', async () => {
  await startOnForm();

  await pressInRepayment('Cancel');

  await expectRepaymentFormClosed();
  expect(alerts.shown()).toEqual([]);
  expect(await storedRepayments(file)).toEqual([]);
});

test('[LEDGER-345.1] closes New Repayment without asking when it is swiped down with no change', async () => {
  await startOnForm();

  await swipeRepaymentDown();

  await expectRepaymentFormClosed();
  expect(alerts.shown()).toEqual([]);
  expect(await storedRepayments(file)).toEqual([]);
});

test('[LEDGER-345.1] closes New Repayment without asking once a change is undone', async () => {
  await startOnForm();
  await typeAmount('20');
  await typeAmount('');

  await pressInRepayment('Cancel');

  await expectRepaymentFormClosed();
  expect(alerts.shown()).toEqual([]);
});

test('[LEDGER-346.1] asks before discarding a chosen To', async () => {
  await startOnForm();
  await chooseInRepayment('To', 'Casey');

  await pressInRepayment('Cancel');

  expect(isRepaymentFormOpen()).toBe(true);
  expect(alerts.shown()).toEqual([DISCARD_CHANGES]);
  expect(alerts.buttons().map(([text]) => text)).toEqual([
    'Keep Editing',
    'Discard',
  ]);
  expect(alerts.buttons()[1]).toEqual(['Discard', 'destructive']);
});

test('[LEDGER-346.1] keeps the form and what was typed on Keep Editing', async () => {
  await startOnForm();
  await typeAmount('20');
  await pressInRepayment('Cancel');
  expect(alerts.shown()).toEqual([DISCARD_CHANGES]);

  await alerts.choose('Keep Editing');

  expect(isRepaymentFormOpen()).toBe(true);
  expect(repaymentAmountField()).toHaveDisplayValue('20');
});

test('[LEDGER-346.1] asks when a changed form is swiped down, and Discard closes it without saving', async () => {
  await startOnForm();
  await fillRepayment({ to: 'Casey', amount: '20' });

  await swipeRepaymentDown();
  expect(isRepaymentFormOpen()).toBe(true);
  expect(alerts.shown()).toEqual([DISCARD_CHANGES]);
  await alerts.choose('Discard');

  await expectRepaymentFormClosed();
  expect(await storedRepayments(file)).toEqual([]);
});

// While saving, and when saving fails

test('[LEDGER-347.1] locks New Repayment while the repayment is being saved, then closes it with one repayment saved', async () => {
  await startWithDinner();
  await addSushi();
  await openNewRepayment('Brisbane');
  await fillRepayment({ to: 'Casey', amount: '20' });
  const writes = holdWrites();

  await pressInRepayment('Add');

  expect(repaymentButton('Cancel').disabled).toBe(true);
  expect(repaymentButton('Add').disabled).toBe(true);
  expect(isRepaymentRowDisabled('From')).toBe(true);
  expect(isRepaymentRowDisabled('To')).toBe(true);
  expect(isRepaymentRowDisabled('Currency')).toBe(true);
  expect(repaymentAmountField()).toBeDisabled();
  expect(repaymentDateField().disabled).toBe(true);
  await swipeRepaymentDown();
  expect(isRepaymentFormOpen()).toBe(true);
  expect(alerts.shown()).toEqual([]);

  await writes.release();
  await settle();
  await expectRepaymentFormClosed();
  expect(await storedRepayments(file)).toHaveLength(1);
});

test('[LEDGER-348.1] says so when the repayment cannot be saved and keeps the form, then saves one on the next Add', async () => {
  await startOnForm();
  await fillRepayment({ from: 'Casey', to: YOU, amount: '20' });
  failWrites();

  await pressInRepayment('Add');

  expect(alerts.shown()).toEqual([SAVE_FAILED]);
  expect(isRepaymentFormOpen()).toBe(true);
  expect(repaymentRows()).toEqual(['From, Casey', 'To, Taylor (You)']);
  expect(repaymentAmountField()).toHaveDisplayValue('20');
  expect(await storedRepayments(file)).toEqual([]);

  allowWrites();
  await pressInRepayment('Add');

  await expectRepaymentFormClosed();
  expect(await storedRepayments(file)).toHaveLength(1);
  expect(alerts.shown()).toEqual([SAVE_FAILED]);
});

test('[LEDGER-348.1] leaves the nets as they were when the repayment cannot be saved', async () => {
  await startOnForm();
  await fillRepayment({ from: 'Casey', to: YOU, amount: '20' });
  failWrites();
  await pressInRepayment('Add');
  expect(alerts.shown()).toEqual([SAVE_FAILED]);
  allowWrites();

  await pressInRepayment('Cancel');
  await alerts.choose('Discard');
  await expectRepaymentFormClosed();

  expect(balancesLines().slice(0, 3)).toEqual([
    YOU,
    'Is Owed $40.00',
    'Paid $60.00 · Share $20.00',
  ]);
});

test('[LEDGER-349.1] refuses to save a repayment in an archived group and says to restore it', async () => {
  await startWithDinner();
  const brisbane = await storedGroup(file, 'Brisbane');
  await archiveGroup('Brisbane');
  await pushNewRepayment(brisbane.id);
  await expectRepaymentForm();
  await fillRepayment({ to: 'Casey', amount: '20' });

  await pressInRepayment('Add');

  expect(alerts.shown()).toEqual([ARCHIVED_GROUP]);
  expect(isRepaymentFormOpen()).toBe(true);
  expect(repaymentRows()).toEqual(['From, Taylor (You)', 'To, Casey']);
  expect(repaymentAmountField()).toHaveDisplayValue('20');
  expect(await storedRepayments(file)).toEqual([]);
});
