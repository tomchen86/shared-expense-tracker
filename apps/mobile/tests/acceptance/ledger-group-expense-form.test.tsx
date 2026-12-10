import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ActionSheetIOS } from 'react-native';
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import {
  DISCARD_CHANGES,
  SAVE_FAILED,
  addCategory,
  addExpense,
  amountField,
  categoryOptions,
  chooseCategory,
  editCategory,
  expectForm,
  expectFormClosed,
  fillForm,
  formButton,
  formCategory,
  formScreen,
  formTitle,
  inTreeOrder,
  noteField,
  openCategoryList,
  openEditExpense,
  openNewExpense,
  phoneDatabase,
  press,
  readIdentity,
  resetPhone,
  restart,
  setRegionCurrency,
  storedExpenses,
  titleField,
  watchAlerts,
  menuField,
} from './ledger-expense-app';
import {
  allowWrites,
  failWritesAfter,
  holdWrites,
  settle,
} from './shell-appearance-app';
import { push, tapTab } from './shell-tabs-app';
import {
  barAction,
  barTitled,
  openGroup,
  pressOnBar,
  swipeDown,
} from './group-details-app';
import {
  ADD_NEW_CATEGORY,
  FORMER_MEMBER_LOCK,
  HISTORICAL,
  NO_GROUP_ID,
  addNewCategoryFromForm,
  addGroupExpense,
  addToGroup,
  archiveGroup,
  archiveGroupCategory,
  categoryIn,
  categorySheetTitle,
  chooseGroup,
  choosePayer,
  choosePayers,
  fillPaid,
  listStaysOpen,
  paidField,
  paidFields,
  paidHint,
  paidNotice,
  paidNoticeText,
  paidText,
  pressPayers,
  togglePayers,
  chooseSharers,
  chooseWay,
  fillPercentage,
  fillPercentages,
  percentageFields,
  percentageText,
  pressSharers,
  resultLines,
  closeCategorySheet,
  closeList,
  expectList,
  fillGroupExpense,
  groupAddButton,
  isDisabled,
  isNewCategoryOpen,
  isRowDisabled,
  isSplitOn,
  listOptions,
  memberIds,
  moveExpensesInSheet,
  openCategorySheet,
  openNewCategory,
  openRow,
  pickGroup,
  removeCategoryInSheet,
  removeFromGroup,
  renameInGroup,
  restoreGroup,
  rowValue,
  setSplit,
  splitRow,
  splitRows,
  splitSwitch,
  startWithGroups,
  storedGroup,
  toggleSharers,
  colorOf,
  textColors,
} from './ledger-group-expense-app';
import { announcements } from './ledger-trash-app';
import type { Database } from '../../src/storage';

// Runs on iOS; ledger-group-expense-android.test.tsx checks what Android shows
// differently. Each test starts the app on a phone database file of its own, in
// Taipei on 2026-10-30, in a region whose currency is USD, with Taylor saved as
// your name, so your member in each group is named Taylor.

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

jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: {
    Light: 'light',
    Medium: 'medium',
    Heavy: 'heavy',
    Soft: 'soft',
    Rigid: 'rigid',
  },
  NotificationFeedbackType: {
    Success: 'success',
    Warning: 'warning',
    Error: 'error',
  },
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  selectionAsync: jest.fn(async () => undefined),
}));

const DEFAULT_NAMES = [
  'Food & Dining',
  'Transportation',
  'Shopping',
  'Entertainment',
  'Bills & Utilities',
  'Health',
  'Travel',
  'Other',
  'Uncategorized',
];

/** Brisbane, with Casey and Blake added after you. */
const BRISBANE = { Brisbane: ['Casey', 'Blake'] };

let directory: string;
let file: string;
let alerts: ReturnType<typeof watchAlerts>;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'group-expenses-'));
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
  fs.rmSync(directory, { recursive: true, force: true });
});

async function onlyExpense() {
  const expenses = await storedExpenses();
  expect(expenses).toHaveLength(1);
  return expenses[0];
}

/** Payments or shares as stored, from [member name, amount] pairs, in order. */
const allocation = (ids: Record<string, string>, entries: [string, number][]) =>
  entries.map(([name, amountMinor]) => ({
    participant: ids[name],
    amountMinor,
  }));

/** Opens New Expense on the Expenses tab and chooses the group, without choosing anyone. */
async function newExpenseIn(group: string) {
  await tapTab('Expenses');
  await openNewExpense();
  await chooseGroup(group);
}

/** Adds Brisbane's Dinner for 100.01: Casey pays, split between Blake, Taylor and Casey in that order. */
async function addDinner() {
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Blake', 'Taylor (You)', 'Casey'],
  });
  return onlyExpense();
}

/**
 * Adds Brisbane's Dinner for 100.01, split with Blake alone: `payers` pay in that
 * order, each as [the name Who Paid? shows, what to type in their amount field],
 * where '' types nothing.
 */
async function addDinnerPaidBy(...payers: [string, string][]) {
  await tapTab('Expenses');
  await openNewExpense();
  await fillForm({ amount: '100.01', title: 'Dinner' });
  await chooseGroup('Brisbane');
  await choosePayers(...payers.map(([name]) => name));
  for (const [name, typed] of payers)
    if (typed !== '') await fillPaid(name, typed);
  await chooseSharers('Blake');
  await press('Add');
  await expectFormClosed();
  return onlyExpense();
}

/** New Expense in Brisbane: Dinner for 100.01, split with Blake, paid by Taylor then Casey, with nothing typed for either. */
async function dinnerForTwoPayers() {
  await startWithGroups(BRISBANE);
  await newExpenseIn('Brisbane');
  await fillForm({ amount: '100.01', title: 'Dinner' });
  await chooseSharers('Blake');
  await pressPayers('Casey');
}

const YOU = 'Taylor (You)';
/** What the payers' amount fields hold, or hint, for each of `names` in order. */
const paidTexts = (...names: string[]) => names.map(paidText);
const paidHints = (...names: string[]) => names.map(paidHint);
/** What the percentage fields hold for each of `names` in order. */
const percentageTexts = (...names: string[]) => names.map(percentageText);

// The switch

test('[LEDGER-45.1] puts an off Split with others switch under the note, with no group rows', async () => {
  await startWithGroups(BRISBANE);

  await openNewExpense();

  expect(isSplitOn()).toBe(false);
  expect(inTreeOrder(noteField(), splitSwitch())).toBe(true);
  expect(splitRows()).toEqual([]);
});

test("[LEDGER-45.1] opens a personal expense's Edit Expense with the switch off", async () => {
  await startWithGroups(BRISBANE);
  await addExpense();

  await openEditExpense((await onlyExpense()).id);

  expect(isSplitOn()).toBe(false);
  expect(splitRows()).toEqual([]);
});

// Select Group

test('[LEDGER-46.2] lists the unarchived groups in creation order in Select Group', async () => {
  await startWithGroups({ Brisbane: [], Tokyo: [], Paris: [] });
  await archiveGroup('Tokyo');
  await tapTab('Expenses');
  await openNewExpense();
  await setSplit(true);

  await openRow('Group');

  expect(listOptions('Select Group')).toEqual([
    ['Brisbane', false],
    ['Paris', false],
  ]);
});

test('[LEDGER-46.2] only shows Group, not selected when the switch is turned on, opening no list', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();

  await setSplit(true);

  expect(isSplitOn()).toBe(true);
  expect(splitRows()).toEqual(['Group, not selected']);
  expect(barTitled('Select Group')).toBeUndefined();
});

test('[LEDGER-46.2] chooses the group pressed, and marks it when Group opens the list again', async () => {
  await startWithGroups({ Brisbane: [], Paris: [] });
  await openNewExpense();
  await setSplit(true);
  await openRow('Group');

  await pickGroup('Brisbane');

  expect(isSplitOn()).toBe(true);
  expect(rowValue('Group')).toBe('Brisbane');
  await openRow('Group');
  expect(listOptions('Select Group')).toEqual([
    ['Brisbane', true],
    ['Paris', false],
  ]);
});

test('[LEDGER-46.2] lists no groups, only a disabled No Groups, when there are none yet', async () => {
  await startWithGroups();
  await openNewExpense();
  await setSplit(true);

  await openRow('Group');

  expect(listOptions('Select Group')).toEqual([]);
  expect(menuField('Group').props.empty).toBe('No Groups');
});

// The rows under the switch

test('[LEDGER-47.5] shows only Group, not selected until a group is chosen', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await setSplit(true);

  await closeList('Select Group');

  expect(splitRows()).toEqual(['Group, not selected']);
  expect(inTreeOrder(splitSwitch(), splitRow('Group'))).toBe(true);
});

test('[LEDGER-47.5] adds Paid by, naming you, Split between Everyone and Split Equally under Group once a group is chosen', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();

  await chooseGroup('Brisbane');

  expect(splitRows()).toEqual([
    'Group, Brisbane',
    'Paid by, Taylor (You)',
    'Split between, Everyone',
    'Split, Equally',
  ]);
  expect(
    inTreeOrder(
      splitRow('Group'),
      splitRow('Paid by'),
      splitRow('Split between'),
      splitRow('Split'),
    ),
  ).toBe(true);
});

test('[LEDGER-47.5] counts the people to split between once someone is taken out, down to Choose people', async () => {
  await startWithGroups(BRISBANE);
  await newExpenseIn('Brisbane');

  await pressSharers('Blake');
  expect(rowValue('Split between')).toBe('2 people');
  await pressSharers('Casey');
  expect(rowValue('Split between')).toBe('1 person');
  await pressSharers(YOU);
  expect(rowValue('Split between')).toBe('Choose people');
});

test('[LEDGER-47.5] says Everyone again once every member is back in the split, in whatever order', async () => {
  await startWithGroups(BRISBANE);
  await newExpenseIn('Brisbane');
  await pressSharers(YOU, 'Casey');
  expect(rowValue('Split between')).toBe('1 person');

  await pressSharers('Casey', YOU);

  expect(rowValue('Split between')).toBe('Everyone');
});

test('[LEDGER-47.5] says Everyone in a group where you are the only member', async () => {
  await startWithGroups({ Tokyo: [] });
  await newExpenseIn('Tokyo');

  expect(rowValue('Split between')).toBe('Everyone');
});

test('[LEDGER-47.5] says Everyone for an expense split between every member, and counts them once the group has another member', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addDinner();
  await openEditExpense(dinner.id);
  expect(rowValue('Split between')).toBe('Everyone');
  await press('Cancel');
  await expectFormClosed();
  await addToGroup('Brisbane', 'Dana');
  await tapTab('Expenses');

  await openEditExpense(dinner.id);

  expect(rowValue('Split between')).toBe('3 people');
});

test('[LEDGER-47.5] names the way to split after Split', async () => {
  await startWithGroups(BRISBANE);
  await newExpenseIn('Brisbane');

  await chooseWay('By percentage');

  expect(rowValue('Split')).toBe('By percentage');
});

test('[LEDGER-47.5] names two payers in the order they pay, joined by and', async () => {
  await startWithGroups(BRISBANE);
  await newExpenseIn('Brisbane');

  await pressPayers('Casey');
  expect(rowValue('Paid by')).toBe('Taylor (You) and Casey');

  await choosePayers('Casey', YOU);
  expect(rowValue('Paid by')).toBe('Casey and Taylor (You)');
});

test('[LEDGER-47.5] counts the payers once three people pay', async () => {
  await startWithGroups(BRISBANE);
  await newExpenseIn('Brisbane');

  await pressPayers('Casey', 'Blake');

  expect(rowValue('Paid by')).toBe('3 people');
});

test('[LEDGER-47.5] says not selected once the only payer is taken out', async () => {
  await startWithGroups(BRISBANE);
  await newExpenseIn('Brisbane');
  expect(rowValue('Paid by')).toBe('Taylor (You)');

  await pressPayers(YOU);

  expect(rowValue('Paid by')).toBe('not selected');
});

test('[LEDGER-47.5] names the payer, with (You) for your member, and counts the people to split between', async () => {
  await startWithGroups(BRISBANE);
  await newExpenseIn('Brisbane');

  await choosePayer('Taylor (You)');
  await chooseSharers('Casey', 'Taylor (You)');

  expect(splitRows()).toEqual([
    'Group, Brisbane',
    'Paid by, Taylor (You)',
    'Split between, 2 people',
    'Split, Equally',
  ]);
  await openRow('Split between');
  await toggleSharers('Taylor (You)');
  await closeList('Split Between');
  expect(rowValue('Split between')).toBe('1 person');
});

test('[LEDGER-47.5] names a payer removed from the group by their stored name, and still counts removed people in the split', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addDinner();
  await removeFromGroup('Brisbane', 'Casey');
  await removeFromGroup('Brisbane', 'Blake');

  await openEditExpense(dinner.id);

  expect(rowValue('Paid by')).toBe('Casey');
  expect(rowValue('Split between')).toBe('3 people');
});

test('[LEDGER-47.5] hides Group, Paid by and Split between when the switch is turned off', async () => {
  await startWithGroups(BRISBANE);
  await newExpenseIn('Brisbane');

  await setSplit(false);

  expect(splitRows()).toEqual([]);
});

// Who Paid?

test("[LEDGER-48.3] lists the group's members in the order of Members in Who Paid?, marking you as the payer", async () => {
  await startWithGroups(BRISBANE);
  await newExpenseIn('Brisbane');

  await openRow('Paid by');

  expect(listOptions('Who Paid?')).toEqual([
    ['Taylor (You)', true],
    ['Casey', false],
    ['Blake', false],
  ]);
});

test('[LEDGER-48.3] adds the member pressed to the payers and keeps Who Paid? open', async () => {
  await startWithGroups(BRISBANE);
  await newExpenseIn('Brisbane');
  await openRow('Paid by');

  await togglePayers('Casey');

  expect(listStaysOpen('Who Paid?')).toBe(true);
  expect(listOptions('Who Paid?')).toEqual([
    ['Taylor (You)', true],
    ['Casey', true],
    ['Blake', false],
  ]);
  await closeList('Who Paid?');
  expect(rowValue('Paid by')).toBe('Taylor (You) and Casey');
});

test('[LEDGER-48.3] takes a payer out when they are pressed again, and keeps Who Paid? open', async () => {
  await startWithGroups(BRISBANE);
  await newExpenseIn('Brisbane');
  await pressPayers('Casey');
  await openRow('Paid by');

  await togglePayers(YOU);

  expect(listStaysOpen('Who Paid?')).toBe(true);
  expect(listOptions('Who Paid?')).toEqual([
    ['Taylor (You)', false],
    ['Casey', true],
    ['Blake', false],
  ]);
  await closeList('Who Paid?');
  expect(rowValue('Paid by')).toBe('Casey');
});

test('[LEDGER-48.3] takes out the last payer too', async () => {
  await startWithGroups(BRISBANE);
  await newExpenseIn('Brisbane');
  await choosePayer('Casey');
  await openRow('Paid by');

  await togglePayers('Casey');

  expect(listOptions('Who Paid?')).toEqual([
    ['Taylor (You)', false],
    ['Casey', false],
    ['Blake', false],
  ]);
  await closeList('Who Paid?');
  expect(rowValue('Paid by')).toBe('not selected');
});

test('[LEDGER-48.3] puts a payer taken out and chosen again at the end, which the payments stored follow', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');
  await newExpenseIn('Brisbane');
  await fillForm({ amount: '100.01', title: 'Dinner' });
  await chooseSharers('Blake');

  await pressPayers('Casey', YOU, YOU);

  expect(rowValue('Paid by')).toBe('Casey and Taylor (You)');
  await press('Add');
  await expectFormClosed();
  expect((await onlyExpense()).payments).toEqual(
    allocation(ids, [
      ['Casey', 5001],
      ['Taylor', 5000],
    ]),
  );
});

test('[LEDGER-48.3] leaves former members out of Who Paid?', async () => {
  await startWithGroups(BRISBANE);
  await removeFromGroup('Brisbane', 'Casey');
  await newExpenseIn('Brisbane');

  await openRow('Paid by');

  expect(listOptions('Who Paid?')).toEqual([
    ['Taylor (You)', true],
    ['Blake', false],
  ]);
});

// Split Between

test('[LEDGER-49.2] marks every member in Split Between at first, and takes out the person pressed, leaving the list open', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');
  await newExpenseIn('Brisbane');
  await fillForm({ amount: '100.01', title: 'Dinner' });
  await openRow('Split between');
  expect(listOptions('Split Between')).toEqual([
    ['Taylor (You)', true],
    ['Casey', true],
    ['Blake', true],
  ]);

  await toggleSharers('Blake');

  expect(listStaysOpen('Split Between')).toBe(true);
  expect(listOptions('Split Between')).toEqual([
    ['Taylor (You)', true],
    ['Casey', true],
    ['Blake', false],
  ]);
  await closeList('Split Between');
  expect(rowValue('Split between')).toBe('2 people');
  await press('Add');
  expect((await onlyExpense()).shares).toEqual(
    allocation(ids, [
      ['Taylor', 5001],
      ['Casey', 5000],
    ]),
  );
});

test('[LEDGER-49.2] splits in the order people were chosen once everyone was taken out', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');
  await newExpenseIn('Brisbane');
  await fillForm({ amount: '100.01', title: 'Dinner' });
  await openRow('Split between');
  await toggleSharers('Taylor (You)', 'Casey', 'Blake');

  await toggleSharers('Casey', 'Taylor (You)');

  expect(listOptions('Split Between')).toEqual([
    ['Taylor (You)', true],
    ['Casey', true],
    ['Blake', false],
  ]);
  await closeList('Split Between');
  expect(rowValue('Split between')).toBe('2 people');
  await press('Add');
  expect((await onlyExpense()).shares).toEqual(
    allocation(ids, [
      ['Casey', 5001],
      ['Taylor', 5000],
    ]),
  );
});

test('[LEDGER-49.2] puts a person taken out and chosen again at the end of the split', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');
  await newExpenseIn('Brisbane');
  await fillForm({ amount: '100.01', title: 'Dinner' });
  await choosePayer('Casey');

  await pressSharers('Casey', 'Casey');
  expect(rowValue('Split between')).toBe('Everyone');
  await press('Add');

  expect((await onlyExpense()).shares).toEqual(
    allocation(ids, [
      ['Taylor', 3334],
      ['Blake', 3334],
      ['Casey', 3333],
    ]),
  );
});

test('[LEDGER-49.2] leaves former members out of Split Between', async () => {
  await startWithGroups(BRISBANE);
  await removeFromGroup('Brisbane', 'Casey');
  await newExpenseIn('Brisbane');

  await openRow('Split between');

  expect(listOptions('Split Between')).toEqual([
    ['Taylor (You)', true],
    ['Blake', true],
  ]);
});

// Choosing another group

test('[LEDGER-50.5] makes you the only payer and splits between everyone, equally, when a group is first chosen', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();

  await chooseGroup('Brisbane');

  expect(rowValue('Paid by')).toBe('Taylor (You)');
  expect(rowValue('Split between')).toBe('Everyone');
  expect(rowValue('Split')).toBe('Equally');
  await openRow('Paid by');
  expect(listOptions('Who Paid?')).toEqual([
    ['Taylor (You)', true],
    ['Casey', false],
    ['Blake', false],
  ]);
  await closeList('Who Paid?');
  await openRow('Split between');
  expect(listOptions('Split Between')).toEqual([
    ['Taylor (You)', true],
    ['Casey', true],
    ['Blake', true],
  ]);
});

test('[LEDGER-50.5] [LEDGER-54.3] splits between everyone in the order of Members when Add is pressed right after the group is chosen', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');
  await openNewExpense();
  await fillForm({ amount: '100.01', title: 'Dinner' });

  await chooseGroup('Brisbane');
  await press('Add');
  await expectFormClosed();

  const dinner = await onlyExpense();
  expect(dinner.payments).toEqual(allocation(ids, [['Taylor', 10001]]));
  expect(dinner.shares).toEqual(
    allocation(ids, [
      ['Taylor', 3334],
      ['Casey', 3334],
      ['Blake', 3333],
    ]),
  );
});

test('[LEDGER-50.5] goes back to you as the only payer, everyone in the split and Equally, with no percentage kept, when another group is chosen', async () => {
  await startWithGroups({ ...BRISBANE, Tokyo: ['Casey'] });
  await newExpenseIn('Brisbane');
  await choosePayers('Casey');
  await chooseSharers('Casey');
  await chooseWay('By percentage');
  await fillPercentage('Casey', '100');

  await openRow('Group');
  await pickGroup('Tokyo');

  expect(splitRows()).toEqual([
    'Group, Tokyo',
    'Paid by, Taylor (You)',
    'Split between, Everyone',
    'Split, Equally',
  ]);
  await openRow('Paid by');
  expect(listOptions('Who Paid?')).toEqual([
    ['Taylor (You)', true],
    ['Casey', false],
  ]);
  await closeList('Who Paid?');
  await chooseWay('By percentage');
  expect(percentageTexts(YOU, 'Casey')).toEqual(['', '']);
});

test('[LEDGER-50.5] keeps the payers, what was typed for them, the split, the way and the percentages when the same group is chosen again', async () => {
  await startWithGroups({ ...BRISBANE, Tokyo: [] });
  await newExpenseIn('Brisbane');
  await fillForm({ amount: '100.01' });
  await pressPayers('Casey');
  await fillPaid('Casey', '60');
  await chooseSharers('Casey', YOU);
  await chooseWay('By percentage');
  await fillPercentages(['Casey', '30'], [YOU, '70']);

  await openRow('Group');
  await pickGroup('Brisbane');

  expect(splitRows()).toEqual([
    'Group, Brisbane',
    'Paid by, Taylor (You) and Casey',
    'Split between, 2 people',
    'Split, By percentage',
  ]);
  expect(paidTexts(YOU, 'Casey')).toEqual(['', '60']);
  expect(percentageFields()).toEqual([
    'Casey percentage',
    'Taylor (You) percentage',
  ]);
  expect(percentageTexts('Casey', YOU)).toEqual(['30', '70']);
});

test('[LEDGER-50.5] clears the group, the payers, the split and the way when the switch is turned off', async () => {
  await startWithGroups(BRISBANE);
  await newExpenseIn('Brisbane');
  await choosePayers('Casey', 'Blake');
  await chooseSharers('Casey');
  await chooseWay('By percentage');
  await fillPercentage('Casey', '100');

  await setSplit(false);
  await setSplit(true);

  await expectList('Select Group');
  expect(listOptions('Select Group')).toEqual([['Brisbane', false]]);
  await pickGroup('Brisbane');
  expect(splitRows()).toEqual([
    'Group, Brisbane',
    'Paid by, Taylor (You)',
    'Split between, Everyone',
    'Split, Equally',
  ]);
  expect(paidFields()).toEqual([]);
  await chooseWay('By percentage');
  expect(percentageTexts(YOU, 'Casey', 'Blake')).toEqual(['', '', '']);
});

// The payers' amount fields

test('[LEDGER-249.1] shows no amount field of a payer while one person pays', async () => {
  await startWithGroups(BRISBANE);
  await newExpenseIn('Brisbane');
  await fillForm({ amount: '100.01' });

  expect(rowValue('Paid by')).toBe('Taylor (You)');
  expect(paidFields()).toEqual([]);
});

test('[LEDGER-249.1] puts an empty amount field for each of two payers between Paid by and Split between, hinting what each pays', async () => {
  await startWithGroups(BRISBANE);
  await newExpenseIn('Brisbane');
  await fillForm({ amount: '100.01' });

  await pressPayers('Casey');

  expect(paidFields()).toEqual(['Taylor (You) paid', 'Casey paid']);
  expect(paidTexts(YOU, 'Casey')).toEqual(['', '']);
  expect(paidHints(YOU, 'Casey')).toEqual(['50.01', '50.00']);
  expect(
    inTreeOrder(
      splitRow('Paid by'),
      paidField(YOU),
      paidField('Casey'),
      splitRow('Split between'),
    ),
  ).toBe(true);
  expect(paidField(YOU)).toHaveProp('keyboardType', 'decimal-pad');
  expect(paidField('Casey')).toHaveProp('keyboardType', 'decimal-pad');
});

test('[LEDGER-249.1] orders the amount fields as the payers were chosen', async () => {
  await startWithGroups(BRISBANE);
  await newExpenseIn('Brisbane');

  await choosePayers('Casey', 'Blake', YOU);

  expect(paidFields()).toEqual([
    'Casey paid',
    'Blake paid',
    'Taylor (You) paid',
  ]);
});

test.each(['', '12abc', '0'])(
  '[LEDGER-249.1] hints nothing in the payer fields while the amount is "%s"',
  async (amount) => {
    await startWithGroups(BRISBANE);
    await newExpenseIn('Brisbane');
    await fillForm({ amount: '100.01' });
    await pressPayers('Casey');
    expect(paidHints(YOU, 'Casey')).toEqual(['50.01', '50.00']);

    await fillForm({ amount });

    expect(paidFields()).toEqual(['Taylor (You) paid', 'Casey paid']);
    expect(paidHints(YOU, 'Casey')).toEqual([undefined, undefined]);
  },
);

test('[LEDGER-249.1] gives a payer taken out and chosen again an empty field, at the end', async () => {
  await startWithGroups(BRISBANE);
  await newExpenseIn('Brisbane');
  await fillForm({ amount: '100.01' });
  await pressPayers('Casey', 'Blake');
  await fillPaid('Casey', '60');
  await fillPaid('Blake', '10');

  await pressPayers('Casey', 'Casey');

  expect(paidFields()).toEqual([
    'Taylor (You) paid',
    'Blake paid',
    'Casey paid',
  ]);
  expect(paidTexts(YOU, 'Blake', 'Casey')).toEqual(['', '10', '']);
});

test('[LEDGER-249.1] drops what the payer left alone had typed', async () => {
  await startWithGroups(BRISBANE);
  await newExpenseIn('Brisbane');
  await fillForm({ amount: '100.01' });
  await pressPayers('Casey');
  await fillPaid(YOU, '60');

  await pressPayers('Casey');
  expect(rowValue('Paid by')).toBe('Taylor (You)');
  expect(paidFields()).toEqual([]);

  await pressPayers('Casey');
  expect(paidTexts(YOU, 'Casey')).toEqual(['', '']);
  expect(paidHints(YOU, 'Casey')).toEqual(['50.01', '50.00']);
});

test("[LEDGER-249.1] reads full-width digits and a comma in a payer's amount as the amount field does", async () => {
  await startWithGroups(BRISBANE);
  await newExpenseIn('Brisbane');
  await fillForm({ amount: '100.01' });
  await pressPayers('Casey');

  await fillPaid('Casey', '６０,５');

  expect(paidHint(YOU)).toBe('39.51');
});

test.each(['0', '0.0', '0.00', '０'])(
  '[LEDGER-249.1] takes "%s" in a payer field as an amount of 0, which leaves the rest to the other payer',
  async (zero) => {
    await startWithGroups(BRISBANE);
    await newExpenseIn('Brisbane');
    await fillForm({ amount: '100.01' });
    await pressPayers('Casey');

    await fillPaid('Casey', zero);

    expect(paidHint(YOU)).toBe('100.01');
    expect(paidNoticeText()).toBeUndefined();
  },
);

test('[LEDGER-249.1] hints nothing in an empty payer field while another holds text that is no amount', async () => {
  await startWithGroups(BRISBANE);
  await newExpenseIn('Brisbane');
  await fillForm({ amount: '100.01' });
  await pressPayers('Casey');

  await fillPaid('Casey', '12abc');
  expect(paidHint(YOU)).toBeUndefined();

  await fillPaid('Casey', '');
  expect(paidHints(YOU, 'Casey')).toEqual(['50.01', '50.00']);
});

// What each payer pays

test('[LEDGER-250.1] splits the amount evenly between payers with nothing typed, in their order', async () => {
  await startWithGroups(BRISBANE);
  await newExpenseIn('Brisbane');
  await fillForm({ amount: '100.01' });

  await pressPayers('Casey', 'Blake');

  expect(paidHints(YOU, 'Casey', 'Blake')).toEqual(['33.34', '33.34', '33.33']);
});

test('[LEDGER-250.1] leaves the other payers what a typed amount does not cover, and keeps it when the amount changes', async () => {
  await startWithGroups(BRISBANE);
  await newExpenseIn('Brisbane');
  await fillForm({ amount: '100.01' });
  await pressPayers('Casey', 'Blake');

  await fillPaid('Casey', '60');
  expect(paidHints(YOU, 'Blake')).toEqual(['20.01', '20.00']);

  await fillForm({ amount: '90' });
  expect(paidText('Casey')).toBe('60');
  expect(paidHints(YOU, 'Blake')).toEqual(['15.00', '15.00']);
});

test.each(['100.01', '120'])(
  '[LEDGER-250.1] leaves the other payers 0 when %s is typed for one payer of 100.01',
  async (typed) => {
    await startWithGroups(BRISBANE);
    await newExpenseIn('Brisbane');
    await fillForm({ amount: '100.01' });
    await pressPayers('Casey', 'Blake');

    await fillPaid('Casey', typed);

    expect(paidHints(YOU, 'Blake')).toEqual(['0.00', '0.00']);
  },
);

test("[LEDGER-250.1] splits a currency without decimals evenly in the payers' order", async () => {
  setRegionCurrency('JPY');
  await startWithGroups(BRISBANE);
  await newExpenseIn('Brisbane');
  await fillForm({ amount: '1000' });

  await choosePayers('Casey', YOU, 'Blake');

  expect(paidHints('Casey', YOU, 'Blake')).toEqual(['334', '333', '333']);
});

// Amounts paid that do not add up

test('[LEDGER-251.2] says by how much the amounts paid fall short, under the last payer field, in the secondary text colour, and disables Add until they add up', async () => {
  const colors = await textColors();
  await dinnerForTwoPayers();

  await fillPaid(YOU, '40');
  await fillPaid('Casey', '55');

  expect(paidNoticeText()).toBe('The amounts paid are $5.01 short.');
  expect(colorOf(paidNotice()!)).toEqual(colors.secondary);
  expect(
    inTreeOrder(paidField('Casey'), paidNotice()!, splitRow('Split between')),
  ).toBe(true);
  expect(formButton('Add').disabled).toBe(true);

  await fillPaid('Casey', '60.01');
  expect(paidNoticeText()).toBeUndefined();
  expect(formButton('Add').disabled).toBe(false);
});

test('[LEDGER-251.2] says by how much the amounts paid are over, in red, and disables Add', async () => {
  const colors = await textColors();
  await dinnerForTwoPayers();

  await fillPaid(YOU, '120');

  expect(paidNoticeText()).toBe('The amounts paid are $19.99 over.');
  expect(colorOf(paidNotice()!)).toEqual(colors.error);
  expect(formButton('Add').disabled).toBe(true);
});

test('[LEDGER-251.2] says nothing and lets Add be pressed while a payer with nothing typed takes the rest', async () => {
  await dinnerForTwoPayers();

  await fillPaid(YOU, '40');

  expect(paidHint('Casey')).toBe('60.01');
  expect(paidNoticeText()).toBeUndefined();
  expect(formButton('Add').disabled).toBe(false);
});

test('[LEDGER-251.2] says the whole amount is short when every payer typed 0', async () => {
  await dinnerForTwoPayers();

  await fillPaid(YOU, '0');
  await fillPaid('Casey', '0');

  expect(paidNoticeText()).toBe('The amounts paid are $100.01 short.');
  expect(formButton('Add').disabled).toBe(true);
});

test('[LEDGER-251.2] keeps the amounts typed when the amount changes, and says by how much they are then off', async () => {
  await dinnerForTwoPayers();
  await fillPaid(YOU, '40.01');
  await fillPaid('Casey', '60');
  expect(formButton('Add').disabled).toBe(false);

  await fillForm({ amount: '110' });

  expect(paidTexts(YOU, 'Casey')).toEqual(['40.01', '60']);
  expect(paidNoticeText()).toBe('The amounts paid are $9.99 short.');
  expect(formButton('Add').disabled).toBe(true);

  await fillForm({ amount: '95' });
  expect(paidNoticeText()).toBe('The amounts paid are $5.01 over.');
});

test.each([
  '12abc',
  '10.999',
  '-1',
  '1,234.56',
  '00',
  '-0',
  '.0',
  '0.000',
  '10000000000.00',
])(
  '[LEDGER-251.2] disables Add and says nothing while a payer field holds "%s"',
  async (typed) => {
    await dinnerForTwoPayers();
    await fillPaid(YOU, '40');
    expect(formButton('Add').disabled).toBe(false);

    await fillPaid('Casey', typed);

    expect(paidText('Casey')).toBe(typed);
    expect(paidNoticeText()).toBeUndefined();
    expect(formButton('Add').disabled).toBe(true);
  },
);

test.each(['', '0', '12abc'])(
  '[LEDGER-251.2] says nothing about the amounts paid while the amount of the form is "%s"',
  async (amount) => {
    await dinnerForTwoPayers();
    await fillPaid(YOU, '40');
    await fillPaid('Casey', '55');
    expect(paidNoticeText()).toBe('The amounts paid are $5.01 short.');

    await fillForm({ amount });

    expect(paidTexts(YOU, 'Casey')).toEqual(['40', '55']);
    expect(paidNoticeText()).toBeUndefined();
    expect(formButton('Add').disabled).toBe(true);
  },
);

test('[LEDGER-251.2] says by how much the amounts paid are off in Edit Expense, and disables Save', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addDinnerPaidBy([YOU, '40.01'], ['Casey', '60']);
  await openEditExpense(dinner.id);

  await fillPaid('Casey', '50');

  expect(paidNoticeText()).toBe('The amounts paid are $10.00 short.');
  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-251.2] says by how much the amounts paid Edit Expense opens with fall short once the amount changes, in the secondary text colour', async () => {
  const colors = await textColors();
  await startWithGroups(BRISBANE);
  const dinner = await addDinnerPaidBy([YOU, '40.01'], ['Casey', '60']);
  await openEditExpense(dinner.id);
  expect(paidNoticeText()).toBeUndefined();

  await fillForm({ amount: '110' });

  expect(paidNoticeText()).toBe('The amounts paid are $9.99 short.');
  expect(colorOf(paidNotice()!)).toEqual(colors.secondary);
  expect(formButton('Save').disabled).toBe(true);
});

test("[LEDGER-251.2] writes the difference in the form's currency", async () => {
  setRegionCurrency('JPY');
  await startWithGroups(BRISBANE);
  await newExpenseIn('Brisbane');
  await fillForm({ amount: '1000', title: 'Dinner' });
  await pressPayers('Casey');

  await fillPaid(YOU, '400');
  await fillPaid('Casey', '500');

  expect(paidNoticeText()).toBe('The amounts paid are ¥100 short.');
});

// The category when the form's space changes

test("[LEDGER-51.2] switches to the group's category of the same name when a group is chosen", async () => {
  await startWithGroups(BRISBANE);
  const brisbane = await storedGroup(file, 'Brisbane');
  await openNewExpense();
  await fillForm({ amount: '8.75', title: 'Socks', category: 'Shopping' });

  await chooseGroup('Brisbane');

  expect(formCategory()).toBe('Shopping');
  await choosePayer('Taylor (You)');
  await chooseSharers('Taylor (You)');
  await press('Add');
  expect((await onlyExpense()).category).toEqual(
    await categoryIn(file, brisbane.id, 'Shopping'),
  );
});

test('[LEDGER-51.2] matches category names whatever their case', async () => {
  await startWithGroups(BRISBANE);
  const brisbane = await storedGroup(file, 'Brisbane');
  await addCategory('Gym');
  await addCategory('GYM', brisbane.id);
  await openNewExpense();
  await chooseCategory('Gym');

  await chooseGroup('Brisbane');

  expect(formCategory()).toBe('GYM');
});

test("[LEDGER-51.2] switches to the group's Uncategorized when the group has no category of that name", async () => {
  await startWithGroups(BRISBANE);
  const brisbane = await storedGroup(file, 'Brisbane');
  await addCategory('Gym');
  await openNewExpense();
  await fillForm({ amount: '8.75', title: 'Spin class', category: 'Gym' });

  await chooseGroup('Brisbane');

  expect(formCategory()).toBe('Uncategorized');
  await choosePayer('Taylor (You)');
  await chooseSharers('Taylor (You)');
  await press('Add');
  expect((await onlyExpense()).category).toEqual(
    await categoryIn(file, brisbane.id, 'Uncategorized'),
  );
});

test("[LEDGER-51.2] switches to Uncategorized when the group's category of that name is archived", async () => {
  await startWithGroups(BRISBANE);
  const brisbane = await storedGroup(file, 'Brisbane');
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Casey'],
    category: 'Shopping',
  });
  await archiveGroupCategory(brisbane.id, 'Shopping');
  await openNewExpense();
  await chooseCategory('Shopping');

  await chooseGroup('Brisbane');

  expect(formCategory()).toBe('Uncategorized');
});

test("[LEDGER-51.2] switches to the other group's category of the same name when the group changes", async () => {
  await startWithGroups({ Brisbane: [], Tokyo: [] });
  const brisbane = await storedGroup(file, 'Brisbane');
  const tokyo = await storedGroup(file, 'Tokyo');
  await addCategory('Flights', brisbane.id);
  await addCategory('Flights', tokyo.id);
  await newExpenseIn('Brisbane');
  await fillForm({ amount: '420', title: 'Flight', category: 'Flights' });

  await openRow('Group');
  await pickGroup('Tokyo');

  expect(formCategory()).toBe('Flights');
  await choosePayer('Taylor (You)');
  await chooseSharers('Taylor (You)');
  await press('Add');
  expect((await onlyExpense()).category).toEqual(
    await categoryIn(file, tokyo.id, 'Flights'),
  );
});

test('[LEDGER-51.2] switches to the personal Uncategorized when the switch is turned off on a group category', async () => {
  await startWithGroups(BRISBANE);
  const brisbane = await storedGroup(file, 'Brisbane');
  const identity = await readIdentity();
  await addCategory('Flights', brisbane.id);
  await newExpenseIn('Brisbane');
  await fillForm({ amount: '420', title: 'Flight', category: 'Flights' });

  await setSplit(false);

  expect(formCategory()).toBe('Uncategorized');
  await press('Add');
  expect((await onlyExpense()).category).toEqual(
    await categoryIn(file, identity.personalSpaceId, 'Uncategorized'),
  );
});

// The category that follows the title, in a group and when the form's space changes

const typeTitle = (title: string) => fireEvent.changeText(titleField(), title);

test("[LEDGER-51.2] switches the category the form had before the title set one, when the group has no category of the merchant's", async () => {
  await startWithGroups(BRISBANE);
  const brisbane = await storedGroup(file, 'Brisbane');
  await editCategory('Entertainment', 'Fun', undefined, brisbane.id);
  await openNewExpense();
  await fillForm({ amount: '15.99', title: 'Netflix' });
  expect(formCategory()).toBe('Entertainment');

  await chooseGroup('Brisbane');

  expect(formCategory()).toBe('Food & Dining');
  await choosePayer('Taylor (You)');
  await chooseSharers('Taylor (You)');
  await press('Add');
  expect((await onlyExpense()).category).toEqual(
    await categoryIn(file, brisbane.id, 'Food & Dining'),
  );
});

test("[LEDGER-245.1] sets the group's category of the merchant on a new expense of the group", async () => {
  await startWithGroups(BRISBANE);
  const brisbane = await storedGroup(file, 'Brisbane');
  await newExpenseIn('Brisbane');

  await fillForm({ amount: '23.50', title: 'Uber' });

  expect(formCategory()).toBe('Transportation');
  await choosePayer('Taylor (You)');
  await chooseSharers('Taylor (You)');
  await press('Add');
  expect((await onlyExpense()).category).toEqual(
    await categoryIn(file, brisbane.id, 'Transportation'),
  );
});

test('[LEDGER-245.1] decides the category again in each space the form changes to', async () => {
  await startWithGroups(BRISBANE);
  const brisbane = await storedGroup(file, 'Brisbane');
  const identity = await readIdentity();
  await editCategory('Entertainment', 'Fun', undefined, brisbane.id);
  await openNewExpense();
  await fillForm({ amount: '15.99', title: 'Netflix' });
  const shown = [formCategory()];

  await chooseGroup('Brisbane');
  shown.push(formCategory());
  await setSplit(false);
  shown.push(formCategory());

  expect(shown).toEqual(['Entertainment', 'Food & Dining', 'Entertainment']);
  await press('Add');
  expect((await onlyExpense()).category).toEqual(
    await categoryIn(file, identity.personalSpaceId, 'Entertainment'),
  );
});

test("[LEDGER-245.1] sets the group's category of the merchant when the group is chosen after the title is typed", async () => {
  await startWithGroups(BRISBANE);
  const brisbane = await storedGroup(file, 'Brisbane');
  await editCategory('Entertainment', 'Fun');
  await openNewExpense();
  await fillForm({ amount: '15.99', title: 'Netflix' });
  expect(formCategory()).toBe('Food & Dining');

  await chooseGroup('Brisbane');

  expect(formCategory()).toBe('Entertainment');
  await choosePayer('Taylor (You)');
  await chooseSharers('Taylor (You)');
  await press('Add');
  expect((await onlyExpense()).category).toEqual(
    await categoryIn(file, brisbane.id, 'Entertainment'),
  );
});

test('[LEDGER-246.1] [LEDGER-51.2] keeps a category chosen from the list when the space changes under a title that names a merchant', async () => {
  await startWithGroups(BRISBANE);
  const brisbane = await storedGroup(file, 'Brisbane');
  await openNewExpense();
  await chooseCategory('Shopping');
  await fillForm({ amount: '15.99', title: 'Netflix' });

  await chooseGroup('Brisbane');

  expect(formCategory()).toBe('Shopping');
  await choosePayer('Taylor (You)');
  await chooseSharers('Taylor (You)');
  await press('Add');
  expect((await onlyExpense()).category).toEqual(
    await categoryIn(file, brisbane.id, 'Shopping'),
  );
});

test('[LEDGER-246.1] keeps a category added from + Add New Category when the title then names a merchant', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await addNewCategoryFromForm('Gym');

  await typeTitle('Netflix');

  expect(formCategory()).toBe('Gym');
});

test('[LEDGER-246.1] still follows the title after New Category is cancelled', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await openNewCategory();
  await fireEvent.changeText(screen.getByLabelText('Category name'), 'Gym');
  await settle();
  await pressOnBar('New Category', 'Cancel');
  await waitFor(() => expect(isNewCategoryOpen()).toBe(false));

  await typeTitle('Netflix');

  expect(formCategory()).toBe('Entertainment');
});

test('[LEDGER-246.1] [LEDGER-63.1] stops following the title once the category the title set is deleted, and says nothing of Uncategorized', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await typeTitle('Netflix');
  expect(formCategory()).toBe('Entertainment');
  await openCategorySheet();

  await removeCategoryInSheet('Entertainment', 'Delete');
  await closeCategorySheet();

  const shown = [formCategory()];
  for (const title of ['Uber', 'Lunch']) {
    await typeTitle(title);
    shown.push(formCategory());
  }
  expect(shown).toEqual(['Uncategorized', 'Uncategorized', 'Uncategorized']);
  expect(
    announcements().filter((message) => message.startsWith('Category set to')),
  ).toEqual(['Category set to Entertainment']);
});

test("[LEDGER-246.1] [LEDGER-51.2] keeps the group's Uncategorized when the space changes after the category the title set is deleted, and the title then names another merchant", async () => {
  await startWithGroups(BRISBANE);
  const brisbane = await storedGroup(file, 'Brisbane');
  await openNewExpense();
  await typeTitle('Netflix');
  expect(formCategory()).toBe('Entertainment');
  await openCategorySheet();
  await removeCategoryInSheet('Entertainment', 'Delete');
  await closeCategorySheet();
  expect(formCategory()).toBe('Uncategorized');

  await chooseGroup('Brisbane');
  const shown = [formCategory()];
  await typeTitle('Uber');
  shown.push(formCategory());

  expect(shown).toEqual(['Uncategorized', 'Uncategorized']);
  expect(
    announcements().filter((message) => message.startsWith('Category set to')),
  ).toEqual(['Category set to Entertainment']);
  await fillForm({ amount: '24.00' });
  await choosePayer('Taylor (You)');
  await chooseSharers('Taylor (You)');
  await press('Add');
  expect((await onlyExpense()).category).toEqual(
    await categoryIn(file, brisbane.id, 'Uncategorized'),
  );
});

test('[LEDGER-245.1] goes back to Uncategorized when the category the form opened with was deleted while the title set another', async () => {
  await startWithGroups(BRISBANE);
  const identity = await readIdentity();
  await openNewExpense();
  await typeTitle('Netflix');
  await openCategorySheet();

  await removeCategoryInSheet('Food & Dining', 'Delete');
  await closeCategorySheet();

  expect(formCategory()).toBe('Entertainment');
  await fillForm({ amount: '12.00', title: 'Lunch' });
  expect(formCategory()).toBe('Uncategorized');
  await press('Add');
  expect((await onlyExpense()).category).toEqual(
    await categoryIn(file, identity.personalSpaceId, 'Uncategorized'),
  );
});

test('[LEDGER-245.1] goes back to the category the form opened with when it was archived while the title set another', async () => {
  await startWithGroups(BRISBANE);
  await addExpense();
  const coffee = await onlyExpense();
  await openNewExpense();
  await typeTitle('Netflix');
  expect(formCategory()).toBe('Entertainment');
  await openCategorySheet();

  await removeCategoryInSheet('Food & Dining', 'Archive');
  await closeCategorySheet();

  expect(formCategory()).toBe('Entertainment');
  await fillForm({ amount: '12.00', title: 'Lunch' });
  expect(formCategory()).toBe('Food & Dining');
  await press('Add');
  const lunch = (await storedExpenses()).find(({ title }) => title === 'Lunch');
  expect(lunch?.category).toEqual(coffee.category);
});

test('[LEDGER-251.2] takes 0.00 for no amount in a payer field of a currency without decimals', async () => {
  setRegionCurrency('JPY');
  await startWithGroups(BRISBANE);
  await newExpenseIn('Brisbane');
  await fillForm({ amount: '1000', title: 'Dinner' });
  await chooseSharers('Blake');
  await pressPayers('Casey');
  await fillPaid(YOU, '400');
  expect(formButton('Add').disabled).toBe(false);

  await fillPaid('Casey', '0.00');

  expect(paidNoticeText()).toBeUndefined();
  expect(formButton('Add').disabled).toBe(true);
});

test("[LEDGER-251.2] writes the difference in the expense's currency in Edit Expense, whatever the phone's region", async () => {
  setRegionCurrency('JPY');
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    amount: '1000',
    payers: [
      [YOU, '400'],
      ['Casey', '600'],
    ],
    sharers: ['Blake'],
  });
  const dinner = await onlyExpense();
  setRegionCurrency('USD');
  await openEditExpense(dinner.id);

  await fillPaid('Casey', '500');

  expect(paidNoticeText()).toBe('The amounts paid are ¥100 short.');
});

// New Expense from a group's URL

test("[LEDGER-52.3] opens New Expense with the URL's group chosen, you as the payer, everyone in the split and Equally", async () => {
  await startWithGroups(BRISBANE);
  const brisbane = await storedGroup(file, 'Brisbane');
  await editCategory('Food & Dining', 'Meals', undefined, brisbane.id);

  await push(`/expenses/new?groupId=${brisbane.id}`);
  await expectForm('New Expense');

  expect(isSplitOn()).toBe(true);
  expect(splitRows()).toEqual([
    'Group, Brisbane',
    'Paid by, Taylor (You)',
    'Split between, Everyone',
    'Split, Equally',
  ]);
  await openRow('Split between');
  expect(listOptions('Split Between')).toEqual([
    ['Taylor (You)', true],
    ['Casey', true],
    ['Blake', true],
  ]);
  await closeList('Split Between');
  expect(formCategory()).toBe('Meals');
});

test("[LEDGER-52.3] opens New Expense as usual for an ID that is no group's", async () => {
  await startWithGroups(BRISBANE);

  await push(`/expenses/new?groupId=${NO_GROUP_ID}`);
  await expectForm('New Expense');

  expect(isSplitOn()).toBe(false);
  expect(formCategory()).toBe('Food & Dining');
});

test('[LEDGER-52.3] opens New Expense as usual for an archived group, which Select Group leaves out', async () => {
  await startWithGroups({ ...BRISBANE, Tokyo: [] });
  const brisbane = await storedGroup(file, 'Brisbane');
  await archiveGroup('Brisbane');

  await push(`/expenses/new?groupId=${brisbane.id}`);
  await expectForm('New Expense');

  expect(isSplitOn()).toBe(false);
  await setSplit(true);
  await expectList('Select Group');
  expect(listOptions('Select Group')).toEqual([['Tokyo', false]]);
});

// When Add or Save can be pressed

test('[LEDGER-53.1] disables Add while no group is chosen', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillForm({ amount: '8.75', title: 'Coffee' });

  await setSplit(true);
  await closeList('Select Group');

  expect(formButton('Add').disabled).toBe(true);
});

test('[LEDGER-53.1] disables Add while nobody pays', async () => {
  await startWithGroups(BRISBANE);
  await newExpenseIn('Brisbane');
  await fillForm({ amount: '8.75', title: 'Coffee' });
  await chooseSharers('Casey');
  expect(formButton('Add').disabled).toBe(false);

  await pressPayers(YOU);
  expect(rowValue('Paid by')).toBe('not selected');
  expect(formButton('Add').disabled).toBe(true);

  await pressPayers(YOU);
  expect(formButton('Add').disabled).toBe(false);
});

test('[LEDGER-53.1] disables Add while nobody is in the split', async () => {
  await startWithGroups(BRISBANE);
  await newExpenseIn('Brisbane');
  await fillForm({ amount: '8.75', title: 'Coffee' });
  expect(formButton('Add').disabled).toBe(false);

  await pressSharers(YOU, 'Casey', 'Blake');
  expect(rowValue('Split between')).toBe('Choose people');
  expect(formButton('Add').disabled).toBe(true);

  await pressSharers('Casey');
  expect(formButton('Add').disabled).toBe(false);
});

test("[LEDGER-53.1] disables Save when everyone is taken out of a group expense's split", async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addDinner();
  await openEditExpense(dinner.id);
  await fillForm({ title: 'Supper' });

  await pressSharers('Blake', 'Taylor (You)', 'Casey');

  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-53.1] disables Save in Edit Expense while nobody pays', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addDinner();
  await openEditExpense(dinner.id);
  await fillForm({ title: 'Supper' });
  expect(formButton('Save').disabled).toBe(false);

  await pressPayers('Casey');
  expect(rowValue('Paid by')).toBe('not selected');
  expect(formButton('Save').disabled).toBe(true);

  await pressPayers('Casey');
  expect(formButton('Save').disabled).toBe(false);
});

// Adding a group expense

test('[LEDGER-54.3] adds a group expense paid in full by the payer and split evenly in the order chosen', async () => {
  await startWithGroups(BRISBANE);
  const brisbane = await storedGroup(file, 'Brisbane');
  const ids = await memberIds(file, 'Brisbane');

  await addDinner();

  expect(await storedExpenses()).toEqual([
    {
      id: expect.any(String),
      title: 'Dinner',
      amountMinor: 10001,
      currency: 'USD',
      date: '2026-10-30',
      category: await categoryIn(file, brisbane.id, 'Food & Dining'),
      spaceId: brisbane.id,
      payments: allocation(ids, [['Casey', 10001]]),
      shares: allocation(ids, [
        ['Blake', 3334],
        ['Taylor', 3334],
        ['Casey', 3333],
      ]),
    },
  ]);
});

test('[LEDGER-54.3] leaves the payer out of the split when they are not chosen', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');

  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Taylor (You)',
    sharers: ['Casey', 'Blake'],
  });

  const dinner = await onlyExpense();
  expect(dinner.payments).toEqual(allocation(ids, [['Taylor', 10001]]));
  expect(dinner.shares).toEqual(
    allocation(ids, [
      ['Casey', 5001],
      ['Blake', 5000],
    ]),
  );
});

test('[LEDGER-54.3] adds a group expense that you neither paid nor share', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');

  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Blake'],
  });

  const dinner = await onlyExpense();
  expect(dinner.payments).toEqual(allocation(ids, [['Casey', 10001]]));
  expect(dinner.shares).toEqual(allocation(ids, [['Blake', 10001]]));
});

test('[LEDGER-54.3] stores what each of two payers pays in their order, split evenly when nothing is typed', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');

  const dinner = await addDinnerPaidBy([YOU, ''], ['Casey', '']);

  expect(dinner.amountMinor).toBe(10001);
  expect(dinner.payments).toEqual(
    allocation(ids, [
      ['Taylor', 5001],
      ['Casey', 5000],
    ]),
  );
  expect(dinner.shares).toEqual(allocation(ids, [['Blake', 10001]]));
});

test('[LEDGER-54.3] stores the amount typed for a payer and the rest for the other', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');

  const dinner = await addDinnerPaidBy([YOU, ''], ['Casey', '60']);

  expect(dinner.payments).toEqual(
    allocation(ids, [
      ['Taylor', 4001],
      ['Casey', 6000],
    ]),
  );
});

test.each([
  ['typed 0', [YOU, '0'], ['Casey', ''], 'Casey'],
  ['is left 0 by the other', [YOU, '100.01'], ['Casey', ''], 'Taylor'],
  [
    'typed 0 beside the whole amount',
    [YOU, '100.01'],
    ['Casey', '0'],
    'Taylor',
  ],
] as [string, [string, string], [string, string], string][])(
  '[LEDGER-54.3] leaves a payer who %s out of the payments',
  async (_case, first, second, onlyPayer) => {
    await startWithGroups(BRISBANE);
    const ids = await memberIds(file, 'Brisbane');

    const dinner = await addDinnerPaidBy(first, second);

    expect(dinner.payments).toEqual(allocation(ids, [[onlyPayer, 10001]]));
  },
);

test('[LEDGER-54.3] keeps a share of 0 when the amount is smaller than the number of people', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');

  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Casey', 'Blake'],
    amount: '0.01',
  });

  expect((await onlyExpense()).shares).toEqual(
    allocation(ids, [
      ['Casey', 1],
      ['Blake', 0],
    ]),
  );
});

test('[LEDGER-54.3] adds one group expense when Add is pressed twice before the save finishes', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Casey'],
  });
  const writes = holdWrites();
  const add = formButton('Add');

  await act(async () => {
    await add.press();
    await add.press();
  });
  await writes.release();
  await settle();

  await expectFormClosed();
  expect(await storedExpenses()).toHaveLength(1);
});

test('[LEDGER-26.1] stores nothing of a group expense whose save fails partway, at any write', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Blake', 'Taylor (You)', 'Casey'],
  });

  for (let written = 1; ; written += 1) {
    if (written > 50) throw new Error('The save never went through');
    const shown = alerts.shown().length;
    failWritesAfter(written);
    await press('Add');
    await waitFor(() =>
      expect(formTitle() === undefined || alerts.shown().length > shown).toBe(
        true,
      ),
    );
    if (formTitle() === undefined) break;
    expect(alerts.shown().at(-1)).toEqual(SAVE_FAILED);
    expect(await storedExpenses()).toEqual([]);
  }
  allowWrites();
  const dinner = await onlyExpense();
  expect(dinner.shares).toHaveLength(3);
  expect(dinner.payments).toHaveLength(1);
});

// Editing a group expense

test("[LEDGER-55.5] opens a group expense's Edit Expense with its group, payer, split and way, the switch and Group disabled", async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addDinner();

  await openEditExpense(dinner.id);

  expect(isSplitOn()).toBe(true);
  expect(isDisabled(splitSwitch())).toBe(true);
  expect(isRowDisabled('Group')).toBe(true);
  expect(splitRows()).toEqual([
    'Group, Brisbane',
    'Paid by, Casey',
    'Split between, Everyone',
    'Split, Equally',
  ]);
  await openRow('Split between');
  expect(listOptions('Split Between')).toEqual([
    ['Taylor (You)', true],
    ['Casey', true],
    ['Blake', true],
  ]);
});

test('[LEDGER-55.5] names the payer by their current name', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addDinner();
  await renameInGroup('Brisbane', 'Casey', 'Cass');

  await openEditExpense(dinner.id);

  expect(rowValue('Paid by')).toBe('Cass');
});

test('[LEDGER-55.5] opens with the payers in their stored order and empty payer fields when the payments are the even split', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addDinnerPaidBy(['Casey', ''], [YOU, '']);

  await openEditExpense(dinner.id);

  expect(rowValue('Paid by')).toBe('Casey and Taylor (You)');
  expect(paidFields()).toEqual(['Casey paid', 'Taylor (You) paid']);
  expect(paidTexts('Casey', YOU)).toEqual(['', '']);
  expect(paidHints('Casey', YOU)).toEqual(['50.01', '50.00']);
  await openRow('Paid by');
  expect(listOptions('Who Paid?')).toEqual([
    ['Taylor (You)', true],
    ['Casey', true],
    ['Blake', false],
  ]);
});

test('[LEDGER-55.5] opens with the stored amounts in the payer fields when the payments are not the even split', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addDinnerPaidBy([YOU, '40.01'], ['Casey', '60']);

  await openEditExpense(dinner.id);

  expect(rowValue('Paid by')).toBe('Taylor (You) and Casey');
  expect(paidTexts(YOU, 'Casey')).toEqual(['40.01', '60.00']);
  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-55.5] fills the payer fields when the even split is stored the other way round', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addDinnerPaidBy([YOU, '50'], ['Casey', '50.01']);

  await openEditExpense(dinner.id);

  expect(paidTexts(YOU, 'Casey')).toEqual(['50.00', '50.01']);
});

test("[LEDGER-55.5] lists the group's categories in a group expense's Edit Expense", async () => {
  await startWithGroups(BRISBANE);
  const brisbane = await storedGroup(file, 'Brisbane');
  await addCategory('Flights', brisbane.id);
  const dinner = await addDinner();
  await openEditExpense(dinner.id);

  await openCategoryList();

  expect(
    categoryOptions([...DEFAULT_NAMES, 'Flights']).map(([name]) => name),
  ).toEqual([...DEFAULT_NAMES, 'Flights']);
});

test('[LEDGER-56.8] splits a changed amount again in the stored order', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');
  const dinner = await addDinner();
  await openEditExpense(dinner.id);

  await fillForm({ amount: '100.00' });
  await press('Save');

  await expectFormClosed();
  const saved = await onlyExpense();
  expect(saved.id).toBe(dinner.id);
  expect(saved.spaceId).toBe(dinner.spaceId);
  expect(saved.payments).toEqual(allocation(ids, [['Casey', 10000]]));
  expect(saved.shares).toEqual(
    allocation(ids, [
      ['Blake', 3334],
      ['Taylor', 3333],
      ['Casey', 3333],
    ]),
  );
});

test('[LEDGER-56.8] changes the payer and keeps the split', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');
  const dinner = await addDinner();
  await openEditExpense(dinner.id);

  await choosePayer('Taylor (You)');
  await press('Save');

  const saved = await onlyExpense();
  expect(saved.payments).toEqual(allocation(ids, [['Taylor', 10001]]));
  expect(saved.shares).toEqual(dinner.shares);
});

test('[LEDGER-56.8] adds a second payer after the first and keeps the split', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');
  const dinner = await addDinner();
  await openEditExpense(dinner.id);

  await pressPayers(YOU);
  await press('Save');

  await expectFormClosed();
  const saved = await onlyExpense();
  expect(saved.payments).toEqual(
    allocation(ids, [
      ['Casey', 5001],
      ['Taylor', 5000],
    ]),
  );
  expect(saved.shares).toEqual(dinner.shares);
});

test('[LEDGER-56.8] splits a changed amount again between payers with nothing typed', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');
  const dinner = await addDinnerPaidBy(['Casey', ''], [YOU, '']);
  await openEditExpense(dinner.id);

  await fillForm({ amount: '90' });
  await press('Save');

  await expectFormClosed();
  expect((await onlyExpense()).payments).toEqual(
    allocation(ids, [
      ['Casey', 4500],
      ['Taylor', 4500],
    ]),
  );
});

test('[LEDGER-56.8] stores the amounts typed over the stored ones', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');
  const dinner = await addDinnerPaidBy([YOU, '40.01'], ['Casey', '60']);
  await openEditExpense(dinner.id);

  await fillPaid(YOU, '45.01');
  await fillPaid('Casey', '55');
  await press('Save');

  await expectFormClosed();
  expect((await onlyExpense()).payments).toEqual(
    allocation(ids, [
      ['Taylor', 4501],
      ['Casey', 5500],
    ]),
  );
});

test('[LEDGER-56.8] leaves a payer whose amount is changed to 0 out of the payments', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');
  const dinner = await addDinnerPaidBy([YOU, '40.01'], ['Casey', '60']);
  await openEditExpense(dinner.id);

  await fillPaid(YOU, '0');
  await fillPaid('Casey', '100.01');
  await press('Save');

  await expectFormClosed();
  expect((await onlyExpense()).payments).toEqual(
    allocation(ids, [['Casey', 10001]]),
  );
});

test('[LEDGER-56.8] puts someone added to the split at the end', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Blake', 'Taylor (You)'],
  });
  await openEditExpense((await onlyExpense()).id);

  await pressSharers('Casey');
  await press('Save');

  expect((await onlyExpense()).shares).toEqual(
    allocation(ids, [
      ['Blake', 3334],
      ['Taylor', 3334],
      ['Casey', 3333],
    ]),
  );
});

test('[LEDGER-56.8] moves someone taken out and chosen again to the end of the split', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');
  const dinner = await addDinner();
  await openEditExpense(dinner.id);

  await pressSharers('Blake', 'Blake');
  await fillForm({ title: 'Supper' });
  await press('Save');

  expect((await onlyExpense()).shares).toEqual(
    allocation(ids, [
      ['Taylor', 3334],
      ['Casey', 3334],
      ['Blake', 3333],
    ]),
  );
});

test('[LEDGER-57.2] turns a personal expense into a group expense, keeping its ID and currency', async () => {
  await startWithGroups(BRISBANE);
  const brisbane = await storedGroup(file, 'Brisbane');
  const ids = await memberIds(file, 'Brisbane');
  await addExpense();
  const coffee = await onlyExpense();
  await openEditExpense(coffee.id);

  await chooseGroup('Brisbane');
  await choosePayer('Taylor (You)');
  await chooseSharers('Taylor (You)', 'Casey');
  await press('Save');

  await expectFormClosed();
  expect(await storedExpenses()).toEqual([
    {
      ...coffee,
      spaceId: brisbane.id,
      category: await categoryIn(file, brisbane.id, 'Food & Dining'),
      payments: allocation(ids, [['Taylor', 875]]),
      shares: allocation(ids, [
        ['Taylor', 438],
        ['Casey', 437],
      ]),
    },
  ]);
});

test('[LEDGER-57.2] locks the switch when the expense turned into a group expense is opened again', async () => {
  await startWithGroups(BRISBANE);
  await addExpense();
  const coffee = await onlyExpense();
  await openEditExpense(coffee.id);
  await chooseGroup('Brisbane');
  await choosePayer('Taylor (You)');
  await chooseSharers('Taylor (You)');
  await press('Save');
  await expectFormClosed();

  await openEditExpense(coffee.id);

  expect(isSplitOn()).toBe(true);
  expect(isDisabled(splitSwitch())).toBe(true);
});

test('[LEDGER-58.1] keeps the order of the split after a restart, for the stored expense and its next save', async () => {
  const app = await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');
  const dinner = await addDinner();

  await restart(app);

  expect((await onlyExpense()).shares).toEqual(dinner.shares);
  await openEditExpense(dinner.id);
  await fillForm({ amount: '100.00' });
  await press('Save');
  expect((await onlyExpense()).shares).toEqual(
    allocation(ids, [
      ['Blake', 3334],
      ['Taylor', 3333],
      ['Casey', 3333],
    ]),
  );
});

// The split's fields are form fields

test('[LEDGER-59.5] asks before discarding when only the switch was turned on', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await setSplit(true);
  await closeList('Select Group');

  await press('Cancel');

  expect(alerts.shown()).toEqual([DISCARD_CHANGES]);
  expect(formTitle()).toBe('New Expense');
});

test('[LEDGER-59.5] closes without asking when the switch was turned on and off again', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await chooseGroup('Brisbane');
  await setSplit(false);

  await press('Cancel');

  await expectFormClosed();
  expect(alerts.shown()).toEqual([]);
});

test('[LEDGER-59.5] enables Save when only the payer changes, and disables it once the payer is changed back', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addDinner();
  await openEditExpense(dinner.id);

  await choosePayer('Taylor (You)');
  expect(formButton('Save').disabled).toBe(false);

  await choosePayer('Casey');
  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-59.5] enables Save when only a payer is added, and disables it once they are taken out again', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addDinner();
  await openEditExpense(dinner.id);

  await pressPayers(YOU);
  expect(formButton('Save').disabled).toBe(false);

  await pressPayers(YOU);
  expect(rowValue('Paid by')).toBe('Casey');
  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-59.5] enables Save, and asks before discarding, when only what the payers pay changes', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addDinnerPaidBy([YOU, '40.01'], ['Casey', '60']);
  await openEditExpense(dinner.id);

  await fillPaid('Casey', '50');
  await fillPaid(YOU, '50.01');
  expect(formButton('Save').disabled).toBe(false);
  await press('Cancel');
  expect(alerts.shown()).toEqual([DISCARD_CHANGES]);
});

test('[LEDGER-59.5] disables Save again once the payers pay what they paid, however it is typed', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addDinnerPaidBy([YOU, '40.01'], ['Casey', '60']);
  await openEditExpense(dinner.id);
  await fillPaid('Casey', '50');
  await fillPaid(YOU, '50.01');

  await fillPaid('Casey', '60');
  await fillPaid(YOU, '40.01');

  expect(paidNoticeText()).toBeUndefined();
  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-59.5] keeps Save disabled when the amount typed for a payer is what they paid anyway', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addDinnerPaidBy(['Casey', ''], [YOU, '']);
  await openEditExpense(dinner.id);
  expect(paidHints('Casey', YOU)).toEqual(['50.01', '50.00']);

  await fillPaid('Casey', '50.01');

  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-59.5] keeps Save disabled when the payers change places and each still pays the same', async () => {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    amount: '100.00',
    payers: [
      ['Casey', ''],
      [YOU, ''],
    ],
    sharers: ['Blake'],
  });
  const dinner = await onlyExpense();
  await openEditExpense(dinner.id);

  await pressPayers('Casey', 'Casey');

  expect(rowValue('Paid by')).toBe('Taylor (You) and Casey');
  expect(paidHints(YOU, 'Casey')).toEqual(['50.00', '50.00']);
  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-59.5] enables Save when the payers change places and the uneven cent goes to the other', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addDinnerPaidBy(['Casey', ''], [YOU, '']);
  await openEditExpense(dinner.id);

  await pressPayers('Casey', 'Casey');

  expect(rowValue('Paid by')).toBe('Taylor (You) and Casey');
  expect(paidHints(YOU, 'Casey')).toEqual(['50.01', '50.00']);
  expect(formButton('Save').disabled).toBe(false);
});

test('[LEDGER-59.5] counts text that is no amount in a payer field as a change, so Cancel asks before discarding', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addDinnerPaidBy(['Casey', ''], [YOU, '']);
  await openEditExpense(dinner.id);

  await fillPaid('Casey', '12abc');

  expect(formButton('Save').disabled).toBe(true);
  await press('Cancel');
  expect(alerts.shown()).toEqual([DISCARD_CHANGES]);
});

test('[LEDGER-59.5] enables Save, and asks before discarding, when only the people in the split change', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addDinner();
  await openEditExpense(dinner.id);

  await pressSharers('Blake');

  expect(formButton('Save').disabled).toBe(false);
  await press('Cancel');
  expect(alerts.shown()).toEqual([DISCARD_CHANGES]);
  expect(formTitle()).toBe('Edit Expense');
});

test('[LEDGER-59.5] keeps Save disabled when the people in the split change places and each share stays the same', async () => {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    amount: '60.00',
    payer: 'Casey',
    sharers: ['Blake', YOU, 'Casey'],
  });
  const dinner = await onlyExpense();
  await openEditExpense(dinner.id);

  await pressSharers('Blake', 'Blake');

  expect(resultLines()?.filter((_, index) => index % 3 === 1)).toEqual([
    '$20.00',
    '$20.00',
    '$20.00',
  ]);
  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-59.5] enables Save when the people in the split change places and the uneven cent goes to another', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addDinner();
  await openEditExpense(dinner.id);

  await pressSharers('Blake', 'Blake');

  expect(resultLines()?.filter((_, index) => index % 3 !== 2)).toEqual([
    YOU,
    '$33.34',
    'Casey',
    '$33.34',
    'Blake',
    '$33.33',
  ]);
  expect(formButton('Save').disabled).toBe(false);
});

test('[LEDGER-59.5] locks the switch, the rows under it and the payer fields while the expense is saved', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Casey'],
  });
  await pressPayers(YOU);
  const writes = holdWrites();

  await press('Add');

  expect(isDisabled(splitSwitch())).toBe(true);
  expect(isRowDisabled('Group')).toBe(true);
  expect(isRowDisabled('Paid by')).toBe(true);
  expect(paidField('Casey')).toBeDisabled();
  expect(paidField(YOU)).toBeDisabled();
  expect(isRowDisabled('Split between')).toBe(true);
  expect(isRowDisabled('Split')).toBe(true);
  await writes.release();
  await settle();
  await expectFormClosed();
});

// Former members

test('[LEDGER-60.5] locks the amount, the payer and the split when someone in the split was removed', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addDinner();
  await removeFromGroup('Brisbane', 'Blake');

  await openEditExpense(dinner.id);

  expect(amountField()).toBeDisabled();
  expect(isRowDisabled('Paid by')).toBe(true);
  expect(isRowDisabled('Split between')).toBe(true);
  expect(isRowDisabled('Split')).toBe(true);
  const lock = within(formScreen()).getByText(FORMER_MEMBER_LOCK);
  expect(inTreeOrder(amountField(), lock)).toBe(true);
  expect(titleField()).not.toBeDisabled();
});

test('[LEDGER-60.5] saves the other changes and keeps the payments and shares as they were', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addDinner();
  await removeFromGroup('Brisbane', 'Blake');
  await openEditExpense(dinner.id);

  await fillForm({ title: 'Supper', category: 'Entertainment' });
  await press('Save');

  await expectFormClosed();
  const saved = await onlyExpense();
  expect(saved.title).toBe('Supper');
  expect(saved.category.name).toBe('Entertainment');
  expect(saved.payments).toEqual(dinner.payments);
  expect(saved.shares).toEqual(dinner.shares);
});

test('[LEDGER-60.5] locks the amount, the payer and the split when the payer was removed, and still saves the other changes', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addDinner();
  await removeFromGroup('Brisbane', 'Casey');

  await openEditExpense(dinner.id);

  expect(amountField()).toBeDisabled();
  expect(isRowDisabled('Paid by')).toBe(true);
  expect(isRowDisabled('Split between')).toBe(true);
  expect(within(formScreen()).getByText(FORMER_MEMBER_LOCK)).toBeOnTheScreen();

  await fillForm({ title: 'Supper' });
  await press('Save');

  await expectFormClosed();
  const saved = await onlyExpense();
  expect(saved.title).toBe('Supper');
  expect(saved.payments).toEqual(dinner.payments);
  expect(saved.shares).toEqual(dinner.shares);
});

test('[LEDGER-60.5] unlocks them once the former member is added back', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addDinner();
  await removeFromGroup('Brisbane', 'Blake');
  await addToGroup('Brisbane', 'Blake');

  await openEditExpense(dinner.id);

  expect(amountField()).not.toBeDisabled();
  expect(isRowDisabled('Paid by')).toBe(false);
  expect(isRowDisabled('Split between')).toBe(false);
  expect(isRowDisabled('Split')).toBe(false);
  expect(within(formScreen()).queryByText(FORMER_MEMBER_LOCK)).toBeNull();
});

test('[LEDGER-60.5] locks the payer fields too, naming a removed payer by their stored name, and keeps the payments', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addDinnerPaidBy([YOU, '40.01'], ['Casey', '60']);
  await removeFromGroup('Brisbane', 'Casey');

  await openEditExpense(dinner.id);

  expect(rowValue('Paid by')).toBe('Taylor (You) and Casey');
  expect(isRowDisabled('Paid by')).toBe(true);
  expect(paidTexts(YOU, 'Casey')).toEqual(['40.01', '60.00']);
  expect(paidField(YOU)).toBeDisabled();
  expect(paidField('Casey')).toBeDisabled();

  await fillForm({ title: 'Supper' });
  await press('Save');

  await expectFormClosed();
  const saved = await onlyExpense();
  expect(saved.title).toBe('Supper');
  expect(saved.payments).toEqual(dinner.payments);
});

// Archived groups

test("[LEDGER-61.1] refuses to save an archived group's expense and keeps the form open", async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addDinner();
  await archiveGroup('Brisbane');
  await openEditExpense(dinner.id);
  await fillForm({ title: 'Supper' });

  await press('Save');

  expect(alerts.shown()).toEqual([HISTORICAL]);
  expect(formTitle()).toBe('Edit Expense');
  expect(titleField().props.value).toBe('Supper');
  expect(await storedExpenses()).toEqual([dinner]);
});

test('[LEDGER-61.1] saves the expense again once its group is restored', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addDinner();
  await archiveGroup('Brisbane');
  await restoreGroup('Brisbane');
  await openEditExpense(dinner.id);
  await fillForm({ title: 'Supper' });

  await press('Save');

  await expectFormClosed();
  expect((await onlyExpense()).title).toBe('Supper');
  expect(alerts.shown()).toEqual([]);
});

// + Add New Category

test('[LEDGER-62.2] opens New Category over New Expense from + Add New Category', async () => {
  const app = await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillForm({ amount: '8.75', title: 'Coffee' });

  await openNewCategory();

  expect(barTitled('New Category')).toBeDefined();
  expect(formTitle()).toBe('New Expense');
  expect(barAction('New Category', 'Cancel').disabled).toBe(false);
  expect(barAction('New Category', 'Add').disabled).toBe(true);
  expect(categorySheetTitle()).toBeUndefined();
  expect(app.getPathname()).toBe('/expenses/new');
});

test('[LEDGER-62.2] selects the new category and returns to the form with its inputs once it is added', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillForm({ amount: '8.75', title: 'Coffee' });

  await addNewCategoryFromForm('Gym');

  expect(formTitle()).toBe('New Expense');
  expect(amountField().props.value).toBe('8.75');
  expect(titleField().props.value).toBe('Coffee');
  expect(formCategory()).toBe('Gym');
  await openCategoryList();
  expect(categoryOptions([...DEFAULT_NAMES, 'Gym', ADD_NEW_CATEGORY])).toEqual([
    ...DEFAULT_NAMES.map((name) => [name, false] as const),
    ['Gym', true],
    [ADD_NEW_CATEGORY, false],
  ]);
});

test("[LEDGER-62.2] adds the category to the group when the form's space is a group", async () => {
  await startWithGroups(BRISBANE);
  const brisbane = await storedGroup(file, 'Brisbane');
  const identity = await readIdentity();
  await newExpenseIn('Brisbane');

  await addNewCategoryFromForm('Flights');

  expect(formCategory()).toBe('Flights');
  await expect(categoryIn(file, brisbane.id, 'Flights')).resolves.toMatchObject(
    { name: 'Flights' },
  );
  await expect(
    categoryIn(file, identity.personalSpaceId, 'Flights'),
  ).rejects.toThrow('No category named Flights');
});

test('[LEDGER-62.2] keeps New Category open and shows why on a name the space already uses', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await openNewCategory();
  await fireEvent.changeText(
    screen.getByLabelText('Category name'),
    'shopping',
  );

  await pressOnBar('New Category', 'Add');

  expect(isNewCategoryOpen()).toBe(true);
  expect(
    screen.getByText('A category with this name already exists.'),
  ).toBeOnTheScreen();
  expect(formCategory()).toBe('Food & Dining');
});

test.each([
  ['Cancel is pressed', () => pressOnBar('New Category', 'Cancel')],
  ['New Category is swiped down', () => swipeDown('New Category')],
])(
  '[LEDGER-62.2] keeps the category and the inputs, and adds nothing, when %s',
  async (_when, close) => {
    await startWithGroups(BRISBANE);
    const identity = await readIdentity();
    await openNewExpense();
    await fillForm({ amount: '8.75', title: 'Coffee' });
    await openNewCategory();
    await fireEvent.changeText(screen.getByLabelText('Category name'), 'Gym');
    await settle();

    await close();

    await waitFor(() => expect(isNewCategoryOpen()).toBe(false));
    expect(formTitle()).toBe('New Expense');
    expect(amountField().props.value).toBe('8.75');
    expect(titleField().props.value).toBe('Coffee');
    expect(formCategory()).toBe('Food & Dining');
    await expect(
      categoryIn(file, identity.personalSpaceId, 'Gym'),
    ).rejects.toThrow('No category named Gym');
  },
);

test("[LEDGER-63.1] switches to the personal Uncategorized when the form's category is deleted", async () => {
  await startWithGroups(BRISBANE);
  const identity = await readIdentity();
  await openNewExpense();
  await addNewCategoryFromForm('Gym');
  await openCategorySheet();

  await removeCategoryInSheet('Gym', 'Delete');
  await closeCategorySheet();

  expect(formCategory()).toBe('Uncategorized');
  await openCategoryList();
  expect(categoryOptions(DEFAULT_NAMES)).toEqual(
    DEFAULT_NAMES.map((name) => [name, name === 'Uncategorized'] as const),
  );
  await fillForm({ amount: '8.75', title: 'Spin class' });
  await press('Add');
  expect((await onlyExpense()).category).toEqual(
    await categoryIn(file, identity.personalSpaceId, 'Uncategorized'),
  );
});

test("[LEDGER-63.1] switches to the group's Uncategorized when the form's group category is deleted", async () => {
  await startWithGroups(BRISBANE);
  const brisbane = await storedGroup(file, 'Brisbane');
  await newExpenseIn('Brisbane');
  await addNewCategoryFromForm('Flights');
  await openCategorySheet(brisbane.id);

  await removeCategoryInSheet('Flights', 'Delete');
  await closeCategorySheet();

  expect(formCategory()).toBe('Uncategorized');
  await openCategoryList();
  expect(categoryOptions(DEFAULT_NAMES)).toEqual(
    DEFAULT_NAMES.map((name) => [name, name === 'Uncategorized'] as const),
  );
  await fillForm({ amount: '420', title: 'Flight' });
  await choosePayer('Taylor (You)');
  await chooseSharers('Taylor (You)');
  await press('Add');
  expect((await onlyExpense()).category).toEqual(
    await categoryIn(file, brisbane.id, 'Uncategorized'),
  );
});

// The category list and New Expense from a group

test('[LEDGER-17.5] ends the category list with + Add New Category', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();

  await openCategoryList();

  expect(categoryOptions([...DEFAULT_NAMES, ADD_NEW_CATEGORY])).toEqual([
    ...DEFAULT_NAMES.map((name) => [name, name === 'Food & Dining'] as const),
    [ADD_NEW_CATEGORY, false],
  ]);
});

test("[LEDGER-17.5] lists the chosen group's categories", async () => {
  await startWithGroups(BRISBANE);
  const brisbane = await storedGroup(file, 'Brisbane');
  await addCategory('Flights', brisbane.id);
  await editCategory('Shopping', 'Groceries', undefined, brisbane.id);
  const names = DEFAULT_NAMES.map((name) =>
    name === 'Shopping' ? 'Groceries' : name,
  );
  await newExpenseIn('Brisbane');

  await openCategoryList();

  expect(
    categoryOptions([
      ...DEFAULT_NAMES,
      'Groceries',
      'Flights',
      ADD_NEW_CATEGORY,
    ]).map(([name]) => name),
  ).toEqual([...names, 'Flights', ADD_NEW_CATEGORY]);
});

test("[LEDGER-17.5] leaves + Add New Category out of the list on an archived group's expense", async () => {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Taylor (You)', 'Casey'],
  });
  const dinner = await onlyExpense();
  await archiveGroup('Brisbane');
  await tapTab('Expenses');
  await settle();
  await openEditExpense(dinner.id);

  await openCategoryList();

  expect(
    categoryOptions([...DEFAULT_NAMES, ADD_NEW_CATEGORY]).map(([name]) => name),
  ).toEqual(DEFAULT_NAMES);
});

test('[LEDGER-17.5] keeps the form on a category archived while the form is open, and saves it', async () => {
  await startWithGroups(BRISBANE);
  await addCategory('Gym');
  await addExpense({ title: 'Yoga', category: 'Gym' });
  const yoga = await onlyExpense();
  await openEditExpense(yoga.id);
  await openCategorySheet();

  await removeCategoryInSheet('Gym', 'Archive');
  await closeCategorySheet();

  expect(formCategory()).toBe('Gym');
  await fillForm({ title: 'Spin class' });
  await press('Save');
  expect((await onlyExpense()).category).toEqual(yoga.category);
});

test('[LEDGER-17.5] keeps the form on a category whose expenses were moved away while the form is open', async () => {
  await startWithGroups(BRISBANE);
  await addCategory('Gym');
  await addExpense({ title: 'Yoga', category: 'Gym' });
  const yoga = await onlyExpense();
  await openEditExpense(yoga.id);
  await openCategorySheet();

  await moveExpensesInSheet('Gym', 'Shopping');
  await closeCategorySheet();

  expect(formCategory()).toBe('Gym');
  await fillForm({ title: 'Spin class' });
  await press('Save');
  expect((await onlyExpense()).category.id).toBe(yoga.category.id);
});

test("[LEDGER-14.3] starts New Expense from a group on the group's first category", async () => {
  await startWithGroups(BRISBANE);
  const brisbane = await storedGroup(file, 'Brisbane');
  await editCategory('Food & Dining', 'Meals', undefined, brisbane.id);
  await tapTab('Groups');
  await openGroup('Brisbane');

  const add = groupAddButton('Brisbane');
  expect(add).toBeDefined();
  await fireEvent.press(add!);
  await expectForm('New Expense');

  expect(formCategory()).toBe('Meals');
  await press('Cancel');
  await expectFormClosed();
  await tapTab('Expenses');
  await openNewExpense();
  expect(formCategory()).toBe('Food & Dining');
});

test('[LEDGER-21.2] adds a personal expense when the switch was turned on and off again', async () => {
  await startWithGroups(BRISBANE);
  const identity = await readIdentity();
  await openNewExpense();
  await chooseGroup('Brisbane');
  await setSplit(false);
  await fillForm({ amount: '8.75', title: 'Coffee run' });

  await press('Add');

  await expectFormClosed();
  const coffee = await onlyExpense();
  expect(coffee.spaceId).toBe(identity.personalSpaceId);
  const personal = [
    { participant: identity.personalParticipantId, amountMinor: 875 },
  ];
  expect(coffee.payments).toEqual(personal);
  expect(coffee.shares).toEqual(personal);
});
