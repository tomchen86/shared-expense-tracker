import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ActionSheetIOS } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import {
  DISCARD_CHANGES,
  resetPhone,
  restart,
  setPhoneClock,
  watchAlerts,
} from './ledger-expense-app';
import {
  allowReads,
  holdReads,
  linesIn,
  phoneDatabaseWithReads,
  shownInOrder,
} from './ledger-expense-list-app';
import {
  allowWrites,
  failWrites,
  holdWrites,
  resetTextSize,
  settle,
} from './shell-appearance-app';
import {
  navigationBarTitles,
  push,
  selectedTab,
  tab,
  tapTab,
} from './shell-tabs-app';
import { goBackFrom, isOpen, screenOf } from './group-details-app';
import { openArchivedGroup, openArchivedGroups } from './group-archive-app';
import {
  addToGroup,
  archiveGroup,
  groupLines,
  memberIds,
  removeFromGroup,
  renameInGroup,
  restoreGroup,
} from './ledger-group-expense-app';
import {
  EVERYONE_SETTLED,
  allBalancesLines,
  balanceLines,
  balancesLines,
  closeBalances,
  openBalances,
  showGroup,
} from './group-balances-app';
import { choosePeriod, periodName } from './ledger-list-period-app';
import { chooseSort } from './ledger-list-find-app';
import {
  EDIT_ARCHIVED_GROUP,
  EDIT_REPAYMENT,
  REPAYMENT,
  REPAYMENT_NOT_FOUND,
  SAVE_FAILED,
  YOU,
  chooseInRepayment,
  chooseRepaymentAction,
  chooseRepaymentDate,
  editRepayment,
  expectRepaymentFormClosed,
  fillRepayment,
  hasRepaymentActions,
  isRepaymentFormOpen,
  isRepaymentRowDisabled,
  isRepaymentSheet,
  openRepayment,
  orderOf,
  pressEditRepayment,
  pressInRepayment,
  pushEditRepayment,
  repay,
  repaymentAmountField,
  repaymentBarItems,
  repaymentBarSides,
  repaymentBars,
  repaymentButton,
  repaymentCurrency,
  repaymentDateField,
  repaymentEdit,
  repaymentFields,
  repaymentFormCount,
  repaymentFormIsInATab,
  repaymentFormTitle,
  repaymentLines,
  repaymentListOptions,
  repaymentMenuItems,
  repaymentRowOn,
  repaymentRowTitles,
  repaymentRows,
  repaymentRowsOn,
  spend,
  startWithCaseysRepayment,
  startWithDinner,
  storedRepayments,
  swipeRepaymentDown,
} from './ledger-repayment-app';
import type { Database } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';

// Runs on iOS; ledger-repayment-edit-android.test.tsx checks what differs on Android.
// Each test starts the app as the repayment list tests do: its own phone database
// file, in Taipei on 2026-10-30, in a region whose currency is USD, with Taylor saved
// as your name and Brisbane's members Taylor, Casey and Blake. It records a repayment
// through New Repayment, opens its details from its row on the group's screen, and
// changes it in Edit Repayment, opened from the details' Edit. It reads what the app
// stores through the ledger's listRepayments, and what it shows on the details, the
// group's screen and Balances. A test can hold the app's reads to see the details
// before their data.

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

const NO_REPAYMENT_ID = '00000000-0000-4000-8000-000000000000';
const ROW = 'Casey paid you';

let directory: string;
let file: string;
let alerts: ReturnType<typeof watchAlerts>;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-repayment-edit-'));
  file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabaseWithReads(file);
  allowWrites();
  allowReads();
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

/** The screen of Brisbane, on whichever tab shows it. */
const brisbane = () => screenOf('Brisbane');

/** The one stored repayment. */
async function theRepayment() {
  const stored = await storedRepayments(file);
  expect(stored).toHaveLength(1);
  return stored[0];
}

/** Every stored repayment with all its columns, the time it was last changed among them. */
async function storedRows() {
  const database = openNodeDatabase(file, { readOnly: true });
  try {
    return await database.all<Record<string, unknown>>(
      'SELECT * FROM repayments ORDER BY id',
    );
  } finally {
    await database.close();
  }
}

/** Opens the details of Casey's repayment from Brisbane's screen, then Edit Repayment. */
async function openEdit(title = ROW) {
  await showGroup('Brisbane');
  await openRepayment('Brisbane', title);
  await pressEditRepayment();
}

const typeAmount = async (text: string) => {
  await fireEvent.changeText(repaymentAmountField(), text);
  await settle();
};

/** Puts the phone's clock `minutes` after the moment the app started at. */
const afterMinutes = (minutes: number) =>
  setPhoneClock(
    'Asia/Taipei',
    new Date(Date.parse('2026-10-30T04:00:00Z') + minutes * 60_000)
      .toISOString()
      .replace('.000Z', 'Z'),
  );

// The details

test("[LEDGER-370.1] [LEDGER-350.3] pushes the repayment's details on the Groups tab at /groups/repayments/<ID> when its row is pressed", async () => {
  const app = await startWithCaseysRepayment();
  const { id } = await theRepayment();

  await openRepayment('Brisbane', ROW);

  expect(selectedTab()).toBe('Groups');
  expect(navigationBarTitles(tab('Groups'))).toEqual([
    'Groups',
    'Brisbane',
    REPAYMENT,
  ]);
  expect(app.getPathname()).toBe(`/groups/repayments/${id}`);
  expect(screen.queryByText(REPAYMENT_NOT_FOUND)).toBeNull();
});

test('[LEDGER-370.1] pushes the details on the Settings tab for a repayment of an archived group', async () => {
  const app = await startWithCaseysRepayment();
  const { id } = await theRepayment();
  await goBackFrom('Brisbane');
  await archiveGroup('Brisbane');
  await openArchivedGroups();
  await openArchivedGroup('Brisbane');

  await openRepayment('Brisbane', ROW, 'Settings');

  expect(selectedTab()).toBe('Settings');
  expect(navigationBarTitles(tab('Settings'))).toEqual([
    'Settings',
    'Archived Groups',
    'Brisbane',
    REPAYMENT,
  ]);
  expect(app.getPathname()).toBe(`/settings/archived-groups/repayments/${id}`);
});

test("[LEDGER-370.1] pushes one details when a repayment's row is pressed twice, and goes back to the group's screen", async () => {
  await startWithCaseysRepayment();
  const row = repaymentRowOn('Brisbane', ROW);

  await fireEvent.press(row);
  await fireEvent.press(row);
  await settle();

  await waitFor(() => expect(repaymentBars('Groups')).toHaveLength(1));
  await goBackFrom(REPAYMENT);
  await waitFor(() =>
    expect(navigationBarTitles(tab('Groups'))).toEqual(['Groups', 'Brisbane']),
  );
  expect(isOpen('Brisbane')).toBe(true);
});

test('[LEDGER-370.1] shows only Repayment not found. for an ID no repayment has, without Edit and Repayment actions', async () => {
  await startWithCaseysRepayment();

  await push(`/groups/repayments/${NO_REPAYMENT_ID}`);

  await waitFor(() => expect(repaymentBars('Groups')).toHaveLength(1));
  await waitFor(() =>
    expect(repaymentLines('Groups')).toEqual([REPAYMENT_NOT_FOUND]),
  );
  expect(selectedTab()).toBe('Groups');
  expect(repaymentEdit('Groups')).toBeUndefined();
  expect(hasRepaymentActions('Groups')).toBe(false);
});

test('[LEDGER-370.1] never shows Repayment not found. while the details read the repayment', async () => {
  await startWithCaseysRepayment();
  const reads = holdReads();

  await fireEvent.press(repaymentRowOn('Brisbane', ROW));
  await settle();

  await waitFor(() => expect(repaymentBars('Groups')).toHaveLength(1));
  expect(screen.queryByText(REPAYMENT_NOT_FOUND)).toBeNull();
  await reads.release();
  await waitFor(() => expect(repaymentLines('Groups')).toContain(ROW));
  expect(screen.queryByText(REPAYMENT_NOT_FOUND)).toBeNull();
});

test('[LEDGER-371.1] shows who paid whom, the amount with the date, and the group on the details, and nothing else', async () => {
  await startWithCaseysRepayment();

  await openRepayment('Brisbane', ROW);

  expect(repaymentLines('Groups')).toEqual([
    'Casey paid you',
    '$20.00',
    'Oct 30, 2026',
    'Group',
    'Brisbane',
  ]);
});

test('[LEDGER-371.1] words a repayment from you and one between others on the details as on the row', async () => {
  await startWithDinner('Casey');
  await repay({ to: 'Casey', amount: '5' });
  await repay({ from: 'Blake', to: 'Casey', amount: '12.50' });

  await openRepayment('Brisbane', 'You paid Casey');
  expect(repaymentLines('Groups').slice(0, 2)).toEqual([
    'You paid Casey',
    '$5.00',
  ]);
  await goBackFrom(REPAYMENT);
  await openRepayment('Brisbane', 'Blake paid Casey');

  expect(repaymentLines('Groups').slice(0, 2)).toEqual([
    'Blake paid Casey',
    '$12.50',
  ]);
});

test('[LEDGER-371.1] names a renamed member by the new name and a former member by the name kept on the details', async () => {
  await startWithDinner();
  await repay({ from: 'Blake', to: 'Casey', amount: '12.50' });
  await goBackFrom('Brisbane');
  await renameInGroup('Brisbane', 'Casey', 'Cass');
  await removeFromGroup('Brisbane', 'Blake');

  await showGroup('Brisbane');
  await openRepayment('Brisbane', 'Blake paid Cass');

  expect(repaymentLines('Groups')[0]).toBe('Blake paid Cass');
});

test('[LEDGER-371.1] [SHELL-53.1] puts Repayment actions, with Delete in red, at the right of Edit on the details on iOS', async () => {
  await startWithCaseysRepayment();

  await openRepayment('Brisbane', ROW);

  expect(repaymentBarItems('Groups')).toEqual([
    {
      menu: 'Repayment actions',
      icon: 'ellipsis.circle',
      items: [{ title: 'Delete', destructive: true }],
    },
    { button: 'Edit', variant: 'plain' },
  ]);
});

// Edit Repayment

test("[LEDGER-372.1] opens Edit Repayment from the details' Edit as a sheet over the tabs, with Cancel and Save and the repayment's values", async () => {
  const app = await startWithDinner();
  await repay({ from: 'Casey', to: YOU, amount: '20', date: '2026-10-28' });
  const { id } = await theRepayment();

  await openEdit();

  expect(repaymentFormTitle()).toBe(EDIT_REPAYMENT);
  expect(isRepaymentSheet()).toBe(true);
  expect(repaymentFormIsInATab()).toBe(false);
  expect(app.getPathname()).toBe(`/repayments/${id}/edit`);
  expect(repaymentBarSides(EDIT_REPAYMENT)).toEqual({
    left: ['Cancel'],
    right: ['Save'],
  });
  expect(repaymentRows()).toEqual(['From, Casey', 'To, Taylor (You)']);
  expect(repaymentCurrency()).toBe('USD');
  expect(repaymentAmountField()).toHaveDisplayValue('20.00');
  expect(repaymentAmountField().props.autoFocus).not.toBe(true);
  expect(repaymentDateField().value).toBe('2026-10-28');
});

test('[LEDGER-372.1] opens one Edit Repayment when Edit is pressed twice, and Cancel goes back to the details', async () => {
  await startWithCaseysRepayment();
  await openRepayment('Brisbane', ROW);
  const edit = repaymentEdit('Groups')!;

  await edit.press();
  await edit.press();
  await settle();

  await waitFor(() => expect(repaymentFormCount(EDIT_REPAYMENT)).toBe(1));
  await pressInRepayment('Cancel');
  await expectRepaymentFormClosed();
  expect(repaymentBars('Groups')).toHaveLength(1);
  expect(repaymentLines('Groups')).toContain(ROW);
});

test('[LEDGER-372.1] [LEDGER-341.2] lists the members in From and To of Edit Repayment, with who paid and who received selected', async () => {
  await startWithCaseysRepayment();

  await openEdit();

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

test("[LEDGER-372.1] [LEDGER-342.2] opens Edit Repayment on the repayment's currency, with the group's currencies to choose from", async () => {
  await startWithDinner();
  await spend('Sushi', 'Casey', {
    amount: '3000',
    sharers: [YOU, 'Casey'],
    currency: 'JPY',
  });
  await repay({ to: 'Casey', currency: 'JPY', amount: '1500' });

  await openEdit('You paid Casey');

  expect(repaymentRows()).toEqual([
    'From, Taylor (You)',
    'To, Casey',
    'Currency, JPY',
  ]);
  expect(repaymentListOptions('Currency')).toEqual([
    ['JPY', true],
    ['USD', false],
  ]);
  expect(repaymentCurrency()).toBe('JPY');
  expect(repaymentAmountField()).toHaveDisplayValue('1500');
});

test('[LEDGER-372.1] keeps a former member whom only this repayment names in From and To', async () => {
  await startWithDinner();
  // Riley is in no expense: nothing but the repayment names them.
  await addToGroup('Brisbane', 'Riley');
  await repay({ from: 'Riley', to: 'Casey', amount: '5' });
  await goBackFrom('Brisbane');
  await removeFromGroup('Brisbane', 'Riley');

  await openEdit('Riley paid Casey');

  expect(repaymentRows()[0]).toBe('From, Riley');
  expect(repaymentListOptions('From')).toEqual([
    [YOU, false],
    ['Casey', false],
    ['Blake', false],
    ['Riley', true],
  ]);
  expect(repaymentListOptions('To').map(([name]) => name)).toEqual([
    YOU,
    'Casey',
    'Blake',
    'Riley',
  ]);
});

test('[LEDGER-372.1] shows only Repayment not found. and Cancel in Edit Repayment for an ID no repayment has', async () => {
  await startWithCaseysRepayment();

  await pushEditRepayment(NO_REPAYMENT_ID);

  await waitFor(() =>
    expect(linesIn(screenOf(EDIT_REPAYMENT))).toEqual([REPAYMENT_NOT_FOUND]),
  );
  expect(repaymentBarSides(EDIT_REPAYMENT)).toEqual({
    left: ['Cancel'],
    right: [],
  });
  await pressInRepayment('Cancel');
  await expectRepaymentFormClosed();
});

// When Save can be pressed

test('[LEDGER-373.1] disables Save until something changes, and again once the change is undone', async () => {
  await startWithCaseysRepayment();
  await openEdit();
  expect(repaymentButton('Save').disabled).toBe(true);

  await typeAmount('15');
  expect(repaymentButton('Save').disabled).toBe(false);
  await typeAmount('20.00');

  expect(repaymentButton('Save').disabled).toBe(true);
});

test('[LEDGER-373.1] [LEDGER-374.2] lets Save raise a repayment above what was owed, in a group where everyone was settled', async () => {
  await startWithCaseysRepayment();
  await repay({ from: 'Blake', to: YOU, amount: '20' });
  await openBalances('Brisbane');
  expect(allBalancesLines()).toContain(EVERYONE_SETTLED);
  await closeBalances();
  await openEdit();

  await fillRepayment({ amount: '25' });
  expect(repaymentButton('Save').disabled).toBe(false);
  await pressInRepayment('Save');

  await expectRepaymentFormClosed();
  await goBackFrom(REPAYMENT);
  await waitFor(() =>
    expect(balanceLines('Brisbane')).toEqual(['You owe: $5.00']),
  );
  await openBalances('Brisbane');
  expect(allBalancesLines()).not.toContain(EVERYONE_SETTLED);
  expect(
    balancesLines().filter((line) => /^(Owes|Is Owed|Settled up)/.test(line)),
  ).toEqual(['Owes $5.00', 'Is Owed $5.00', 'Settled up']);
});

test.each(['', '0', '-5', 'abc', '12.345', '10000000000.00'])(
  '[LEDGER-373.1] disables Save for the amount "%s"',
  async (text) => {
    await startWithCaseysRepayment();
    await openEdit();
    await chooseRepaymentDate('2026-10-29');
    expect(repaymentButton('Save').disabled).toBe(false);

    await typeAmount(text);

    expect(repaymentButton('Save').disabled).toBe(true);
  },
);

test('[LEDGER-373.1] disables Save while From and To are the same member', async () => {
  await startWithCaseysRepayment();
  await openEdit();

  await chooseInRepayment('From', YOU);
  expect(repaymentButton('Save').disabled).toBe(true);
  await chooseInRepayment('To', 'Casey');

  expect(repaymentButton('Save').disabled).toBe(false);
});

test('[LEDGER-373.1] disables Save when the amount is not legal in the currency changed to', async () => {
  await startWithDinner();
  await spend('Sushi', 'Casey', {
    amount: '3000',
    sharers: [YOU, 'Casey'],
    currency: 'JPY',
  });
  await repay({ from: 'Casey', to: YOU, currency: 'USD', amount: '12.50' });
  await openEdit();

  await chooseInRepayment('Currency', 'JPY');

  expect(repaymentAmountField()).toHaveDisplayValue('12.50');
  expect(repaymentButton('Save').disabled).toBe(true);
});

// Saving a change

test('[LEDGER-374.2] saves a changed amount under the same ID, goes back to the details, and moves the nets', async () => {
  await startWithCaseysRepayment();
  const before = await theRepayment();
  expect(balanceLines('Brisbane')).toEqual(["You're owed: $20.00"]);

  await editRepayment('Brisbane', ROW, { amount: '15' });

  expect(repaymentBars('Groups')).toHaveLength(1);
  await waitFor(() =>
    expect(repaymentLines('Groups').slice(0, 2)).toEqual([ROW, '$15.00']),
  );
  expect(await storedRepayments(file)).toMatchObject([
    { ...repaymentFields(before), amountMinor: 1500 },
  ]);
  await goBackFrom(REPAYMENT);
  await waitFor(() =>
    expect(linesIn(repaymentRowOn('Brisbane', ROW))).toEqual([
      ROW,
      '$15.00',
      'Repayment',
    ]),
  );
  expect(balanceLines('Brisbane')).toEqual(["You're owed: $25.00"]);
});

test('[LEDGER-374.2] saves another payer under his member ID, and moves the repayment between their rows of Balances', async () => {
  await startWithCaseysRepayment();
  const before = await theRepayment();
  const ids = await memberIds(file, 'Brisbane');

  await editRepayment('Brisbane', ROW, { from: 'Blake' });
  await goBackFrom(REPAYMENT);

  expect(await storedRepayments(file)).toMatchObject([
    { ...repaymentFields(before), payer: ids.Blake },
  ]);
  await waitFor(() =>
    expect(repaymentRowTitles('Brisbane')).toEqual(['Blake paid you']),
  );
  await openBalances('Brisbane');
  expect(balancesLines()).toEqual([
    YOU,
    'Is Owed $20.00',
    'Paid $60.00 · Share $20.00',
    'Repaid $0.00 · Received $20.00',
    'Casey',
    'Owes $20.00',
    'Paid $0.00 · Share $20.00',
    'Blake',
    'Settled up',
    'Paid $0.00 · Share $20.00',
    'Repaid $20.00 · Received $0.00',
  ]);
});

test('[LEDGER-374.2] turns a repayment the other way round when From and To are swapped', async () => {
  await startWithCaseysRepayment();
  const before = await theRepayment();

  await editRepayment('Brisbane', ROW, { from: YOU, to: 'Casey' });
  await goBackFrom(REPAYMENT);

  expect(await storedRepayments(file)).toMatchObject([
    {
      ...repaymentFields(before),
      payer: before.receiver,
      receiver: before.payer,
    },
  ]);
  await waitFor(() =>
    expect(repaymentRowTitles('Brisbane')).toEqual(['You paid Casey']),
  );
  expect(balanceLines('Brisbane')).toEqual(["You're owed: $60.00"]);
});

test('[LEDGER-374.2] moves a repayment under its new date', async () => {
  await startWithCaseysRepayment();

  await editRepayment('Brisbane', ROW, { date: '2026-10-28' });

  await waitFor(() =>
    expect(repaymentLines('Groups')).toContain('Oct 28, 2026'),
  );
  expect((await theRepayment()).date).toBe('2026-10-28');
  await goBackFrom(REPAYMENT);
  const expected = ['Oct 30, 2026', 'Dinner', 'Oct 28, 2026', ROW];
  await waitFor(() =>
    expect(shownInOrder(groupLines('Brisbane'), expected)).toEqual(expected),
  );
});

test('[LEDGER-374.2] [LEDGER-350.3] keeps an edited repayment where it was saved within its day, and puts it first under Recently Edited', async () => {
  await startWithDinner();
  afterMinutes(1);
  await repay({ from: 'Casey', to: YOU, amount: '20' });
  afterMinutes(2);
  await spend('Taxi', YOU, { amount: '25.00' });
  afterMinutes(3);

  await editRepayment('Brisbane', ROW, { amount: '15' });
  await goBackFrom(REPAYMENT);

  const titles = ['Dinner', 'Taxi'];
  await waitFor(() =>
    expect(orderOf(groupLines('Brisbane'), titles)).toEqual([
      'Taxi',
      ROW,
      'Dinner',
    ]),
  );
  await chooseSort(brisbane(), 'Recently Edited');
  await waitFor(() =>
    expect(orderOf(groupLines('Brisbane'), titles)).toEqual([
      ROW,
      'Taxi',
      'Dinner',
    ]),
  );
});

test('[LEDGER-374.2] [LEDGER-350.3] writes nothing when Save changes nothing, the amount only typed another way, in a group that is no shared ledger: the repayment keeps its time and its place under Recently Edited', async () => {
  await startWithDinner();
  afterMinutes(1);
  await repay({ from: 'Casey', to: YOU, amount: '20' });
  afterMinutes(2);
  await spend('Taxi', YOU, { amount: '25.00' });
  afterMinutes(3);
  const before = await storedRows();

  // "20" for "20.00": Save can be pressed (LEDGER-373.1), and no value differs.
  await editRepayment('Brisbane', ROW, { amount: '20' });

  expect(repaymentLines('Groups')).toEqual(
    expect.arrayContaining([ROW, '$20.00']),
  );
  expect(await storedRows()).toEqual(before);
  await goBackFrom(REPAYMENT);
  await chooseSort(brisbane(), 'Recently Edited');
  const titles = ['Dinner', 'Taxi'];
  await waitFor(() =>
    expect(orderOf(groupLines('Brisbane'), titles)).toEqual([
      'Taxi',
      ROW,
      'Dinner',
    ]),
  );
});

test('[LEDGER-374.2] saves a changed currency with the amount in its units, and moves the repayment between the nets of the two', async () => {
  await startWithDinner();
  await spend('Sushi', 'Casey', {
    amount: '3000',
    sharers: [YOU, 'Casey'],
    currency: 'JPY',
  });
  await repay({ to: 'Casey', currency: 'JPY', amount: '1500' });
  expect(balanceLines('Brisbane')).toEqual(["You're owed: $40.00"]);

  await editRepayment('Brisbane', 'You paid Casey', {
    currency: 'USD',
    amount: '12.34',
  });
  await goBackFrom(REPAYMENT);

  expect(await theRepayment()).toMatchObject({
    amountMinor: 1234,
    currency: 'USD',
  });
  await waitFor(() =>
    expect(balanceLines('Brisbane')).toEqual([
      'You owe: ¥1,500',
      "You're owed: $52.34",
    ]),
  );
});

test("[LEDGER-374.2] keeps the group screen's period when a repayment is moved to a date outside it, and still counts it", async () => {
  await startWithCaseysRepayment();
  await choosePeriod('Brisbane', 'This Month');
  await waitFor(() => expect(periodName(brisbane())).toBe('October 2026'));

  await editRepayment('Brisbane', ROW, { date: '2026-09-30' });
  await goBackFrom(REPAYMENT);

  await waitFor(() => expect(repaymentRowsOn('Brisbane')).toHaveLength(0));
  expect(periodName(brisbane())).toBe('October 2026');
  expect(balanceLines('Brisbane')).toEqual(["You're owed: $20.00"]);
  expect((await theRepayment()).date).toBe('2026-09-30');
});

test('[LEDGER-374.2] saves once and closes once when Save is pressed twice before the save finishes', async () => {
  await startWithCaseysRepayment();
  await openEdit();
  await typeAmount('15');
  const writes = holdWrites();

  await repaymentButton('Save').press();
  await repaymentButton('Save').press();
  await writes.release();
  await settle();

  await expectRepaymentFormClosed();
  expect(repaymentBars('Groups')).toHaveLength(1);
  expect(await theRepayment()).toMatchObject({ amountMinor: 1500 });
});

test('[LEDGER-374.2] keeps the changed repayment and the nets after the app starts again', async () => {
  const app = await startWithCaseysRepayment();
  await editRepayment('Brisbane', ROW, { amount: '15' });

  await restart(app);
  await tapTab('Groups');
  await showGroup('Brisbane');

  await waitFor(() =>
    expect(linesIn(repaymentRowOn('Brisbane', ROW))).toEqual([
      ROW,
      '$15.00',
      'Repayment',
    ]),
  );
  expect(balanceLines('Brisbane')).toEqual(["You're owed: $25.00"]);
});

// Cancelling, saving, and when saving fails

test('[LEDGER-375.1] closes Edit Repayment without asking when Cancel is pressed or it is swiped down with no change', async () => {
  await startWithCaseysRepayment();
  const before = await theRepayment();
  await openEdit();

  await pressInRepayment('Cancel');
  await expectRepaymentFormClosed();
  await pressEditRepayment();
  await swipeRepaymentDown();

  await expectRepaymentFormClosed();
  expect(alerts.shown()).toEqual([]);
  expect(repaymentBars('Groups')).toHaveLength(1);
  expect(await theRepayment()).toEqual(before);
});

test('[LEDGER-375.1] asks before discarding a change in Edit Repayment: Keep Editing keeps it, Discard closes without saving', async () => {
  await startWithCaseysRepayment();
  await openEdit();
  await typeAmount('15');

  await pressInRepayment('Cancel');
  expect(alerts.shown()).toEqual([DISCARD_CHANGES]);
  expect(alerts.buttons()).toEqual([
    ['Keep Editing', 'cancel'],
    ['Discard', 'destructive'],
  ]);
  await alerts.choose('Keep Editing');
  expect(isRepaymentFormOpen()).toBe(true);
  expect(repaymentAmountField()).toHaveDisplayValue('15');
  await swipeRepaymentDown();
  expect(alerts.shown()).toEqual([DISCARD_CHANGES, DISCARD_CHANGES]);
  await alerts.choose('Discard');

  await expectRepaymentFormClosed();
  expect(await theRepayment()).toMatchObject({ amountMinor: 2000 });
});

test('[LEDGER-375.1] locks Edit Repayment while the change is being saved, then closes it with the change saved', async () => {
  await startWithDinner();
  await spend('Sushi', 'Casey', {
    amount: '3000',
    sharers: [YOU, 'Casey'],
    currency: 'JPY',
  });
  await repay({ from: 'Casey', to: YOU, currency: 'USD', amount: '20' });
  await openEdit();
  await typeAmount('15');
  const writes = holdWrites();

  await pressInRepayment('Save');

  expect(repaymentButton('Cancel').disabled).toBe(true);
  expect(repaymentButton('Save').disabled).toBe(true);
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
  expect(await theRepayment()).toMatchObject({ amountMinor: 1500 });
});

test('[LEDGER-375.1] says so when the change cannot be saved and keeps the form, then saves it on the next Save', async () => {
  await startWithCaseysRepayment();
  await openEdit();
  await typeAmount('15');
  failWrites();

  await pressInRepayment('Save');

  expect(alerts.shown()).toEqual([SAVE_FAILED]);
  expect(isRepaymentFormOpen()).toBe(true);
  expect(repaymentAmountField()).toHaveDisplayValue('15');
  expect(await theRepayment()).toMatchObject({ amountMinor: 2000 });

  allowWrites();
  await pressInRepayment('Save');

  await expectRepaymentFormClosed();
  expect(await theRepayment()).toMatchObject({ amountMinor: 1500 });
});

// An archived group

test('[LEDGER-376.1] shows Status and disables Edit and Delete on the details of a repayment of an archived group', async () => {
  await startWithCaseysRepayment();
  await goBackFrom('Brisbane');
  await archiveGroup('Brisbane');
  await openArchivedGroups();
  await openArchivedGroup('Brisbane');

  await openRepayment('Brisbane', ROW, 'Settings');

  expect(repaymentLines('Settings')).toEqual([
    ROW,
    '$20.00',
    'Oct 30, 2026',
    'Group',
    'Brisbane',
    'Status',
    'Archived · Read-only',
  ]);
  expect(repaymentEdit('Settings')?.disabled).toBe(true);
  expect(repaymentMenuItems('Settings')).toEqual([
    { title: 'Delete', disabled: true },
  ]);
  await chooseRepaymentAction('Settings', 'Delete');
  expect(repaymentBars('Settings')).toHaveLength(1);
  expect(await storedRepayments(file)).toHaveLength(1);
});

test('[LEDGER-376.1] drops Status and enables Edit and Delete again once the group is restored', async () => {
  await startWithCaseysRepayment();
  await goBackFrom('Brisbane');
  await archiveGroup('Brisbane');
  await restoreGroup('Brisbane');

  await showGroup('Brisbane');
  await openRepayment('Brisbane', ROW);

  expect(repaymentLines('Groups')).not.toContain('Status');
  expect(repaymentEdit('Groups')?.disabled).toBe(false);
  expect(repaymentMenuItems('Groups')).toEqual([
    { title: 'Delete', disabled: false },
  ]);
});

test('[LEDGER-376.1] refuses to save a change to a repayment of an archived group and says to restore it', async () => {
  await startWithCaseysRepayment();
  const before = await theRepayment();
  await goBackFrom('Brisbane');
  await archiveGroup('Brisbane');

  await pushEditRepayment(before.id);
  await typeAmount('15');
  await pressInRepayment('Save');

  expect(alerts.shown()).toEqual([EDIT_ARCHIVED_GROUP]);
  expect(isRepaymentFormOpen()).toBe(true);
  expect(repaymentAmountField()).toHaveDisplayValue('15');
  expect(await theRepayment()).toEqual(before);
});
