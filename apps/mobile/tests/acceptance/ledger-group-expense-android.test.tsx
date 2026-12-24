import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fireEvent, waitFor } from '@testing-library/react-native';
import {
  amountField,
  expectForm,
  expectFormClosed,
  categoryOptions,
  fillForm,
  formCategory,
  formTitle,
  inTreeOrder,
  openCategoryList,
  openEditExpense,
  storedExpenses,
  nameOf,
  openNewExpense,
  phoneDatabase,
  press,
  pressBack,
  resetPhone,
  titleField,
  watchAlerts,
} from './ledger-expense-app';
import { openDetails } from './ledger-expense-list-app';
import {
  IN_DELETED,
  deleteByAction,
  expenseHeaderButtons,
  expenseLines,
  openDeletedExpense,
  showDeletedExpenses,
} from './ledger-trash-app';
import { allowWrites, settle } from './shell-appearance-app';
import {
  nativeViews,
  navigationBarTitles,
  tab,
  tapTab,
} from './shell-tabs-app';
import { isOpen, openGroup } from './group-details-app';
import {
  ADD_NEW_CATEGORY,
  addGroupExpense,
  addItem,
  discountField,
  fillDiscount,
  fillItem,
  itemAmountField,
  itemButton,
  itemFields,
  itemForOptions,
  itemForRow,
  itemNameField,
  itemSentences,
  itemSentenceTexts,
  itemTexts,
  itemsFor,
  openItemFor,
  pressInItemFor,
  removeButtons,
  removeItem,
  addNewCategoryFromForm,
  archiveGroup,
  chooseGroup,
  choosePayer,
  chooseSharers,
  chooseLeftOver,
  chooseWay,
  amountField as splitAmountField,
  amountFields as splitAmountFields,
  amountNoticeText,
  fillAmounts,
  fillPercentage,
  leftOver,
  percentageField,
  percentageFields,
  percentageNoticeText,
  resultLines,
  paidFields,
  splitRow,
  togglePayers,
  closeList,
  detailBarsOn,
  editOn,
  expectDetailsOn,
  expectList,
  expectListClosed,
  groupAddButton,
  groupCard,
  isListOpen,
  isNewCategoryOpen,
  isSplitOn,
  listButtons,
  listOptions,
  openNewCategory,
  openRow,
  pressInList,
  rowValue,
  setSplit,
  startWithGroups,
  colorOf,
  percentageNotice,
  textColors,
} from './ledger-group-expense-app';
import type { Database } from '../../src/storage';

// Runs on Android only (apps/mobile/jest.config.cjs), as the group expense tests do
// on iOS: a phone database file of its own, in Taipei on 2026-10-30, in a region
// whose currency is USD, with Taylor saved as your name.

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));

// Not virtual, as in the iOS file.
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

// Material Symbols drawn as images come from the symbol font on the phone. Here
// each image is named after its symbol instead, as in the tab bar's tests.
jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

/** Brisbane, with Casey and Blake added after you. */
const BRISBANE = { Brisbane: ['Casey', 'Blake'] };

let directory: string;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'group-expenses-android-'));
  const file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabase(file);
  allowWrites();
  resetPhone();
  watchAlerts();
});

afterEach(() => {
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

const addDinner = () =>
  addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Blake', 'Taylor (You)', 'Casey'],
  });

test('[LEDGER-62.2] goes back to the form, with its inputs and category, when Back is pressed on New Category', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillForm({ amount: '8.75', title: 'Coffee' });
  await openNewCategory();

  await fireEvent(nativeViews(/^Modal$/).at(-1)!, 'requestClose');
  await settle();

  await waitFor(() => expect(isNewCategoryOpen()).toBe(false));
  expect(formTitle()).toBe('New Expense');
  expect(amountField().props.value).toBe('8.75');
  expect(titleField().props.value).toBe('Coffee');
  expect(formCategory()).toBe('Food & Dining');
});

test('[LEDGER-62.2] selects the category added from + Add New Category on Android', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillForm({ amount: '8.75', title: 'Coffee' });

  await addNewCategoryFromForm('Gym');

  expect(formTitle()).toBe('New Expense');
  expect(amountField().props.value).toBe('8.75');
  expect(formCategory()).toBe('Gym');
});

test('[LEDGER-46.2] opens Select Group when the switch is turned on, listing the unarchived groups', async () => {
  await startWithGroups({ Brisbane: [], Tokyo: [], Paris: [] });
  await archiveGroup('Tokyo');
  await tapTab('Expenses');
  await openNewExpense();

  await setSplit(true);

  await expectList('Select Group');
  expect(listOptions('Select Group')).toEqual([
    ['Brisbane', false],
    ['Paris', false],
  ]);
});

test('[LEDGER-46.2] keeps the switch on with no group when Select Group is cancelled', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await setSplit(true);

  await closeList('Select Group');

  expect(isSplitOn()).toBe(true);
  expect(rowValue('Group')).toBe('not selected');
});

test('[LEDGER-46.2] keeps the group and the payer when Select Group is cancelled after a group is chosen', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await chooseGroup('Brisbane');
  await choosePayer('Taylor (You)');

  await openRow('Group');
  await closeList('Select Group');

  expect(rowValue('Group')).toBe('Brisbane');
  expect(rowValue('Paid by')).toBe('Taylor (You)');
});

test('[LEDGER-46.2] shows only Cancel in Select Group when there are no groups', async () => {
  await startWithGroups();
  await openNewExpense();

  await setSplit(true);

  await expectList('Select Group');
  expect(listOptions('Select Group')).toEqual([]);
  expect(listButtons('Select Group')).toEqual(['Cancel']);
});

test('[LEDGER-48.3] keeps Who Paid? open as payers are pressed on Android, and keeps them when Done is pressed', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await chooseGroup('Brisbane');
  await openRow('Paid by');
  expect(listOptions('Who Paid?')).toEqual([
    ['Taylor (You)', true],
    ['Casey', false],
    ['Blake', false],
  ]);

  await togglePayers('Casey');
  expect(isListOpen('Who Paid?')).toBe(true);
  await togglePayers('Taylor (You)', 'Blake');
  expect(isListOpen('Who Paid?')).toBe(true);
  expect(listOptions('Who Paid?')).toEqual([
    ['Taylor (You)', false],
    ['Casey', true],
    ['Blake', true],
  ]);

  await closeList('Who Paid?');
  expect(rowValue('Paid by')).toBe('Casey and Blake');
  expect(paidFields()).toEqual(['Casey paid', 'Blake paid']);
});

test('[LEDGER-48.3] keeps the payers when Who Paid? is closed without a press on Android', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await chooseGroup('Brisbane');
  await choosePayer('Casey');

  await openRow('Paid by');
  await closeList('Who Paid?');

  expect(rowValue('Paid by')).toBe('Casey');
});

test("[LEDGER-17.5] leaves + Add New Category out of the list on an archived group's expense on Android", async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  const [dinner] = await storedExpenses();
  await archiveGroup('Brisbane');
  await tapTab('Expenses');
  await settle();
  await openEditExpense(dinner.id);

  await openCategoryList();

  expect(categoryOptions(['Food & Dining'])).toHaveLength(1);
  expect(categoryOptions([ADD_NEW_CATEGORY])).toEqual([]);
});

test('[LEDGER-101.3] closes a list with Back, keeping what the form had', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await chooseGroup('Brisbane');
  await choosePayer('Casey');
  await openRow('Paid by');

  await fireEvent(nativeViews(/^Modal$/).at(-1)!, 'requestClose');
  await settle();

  await expectListClosed('Who Paid?');
  expect(rowValue('Paid by')).toBe('Casey');
});

test('[LEDGER-101.3] keeps a payer pressed in Who Paid? when Back closes it', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await chooseGroup('Brisbane');
  await openRow('Paid by');
  await togglePayers('Casey');
  expect(isListOpen('Who Paid?')).toBe(true);

  await fireEvent(nativeViews(/^Modal$/).at(-1)!, 'requestClose');
  await settle();

  await expectListClosed('Who Paid?');
  expect(rowValue('Paid by')).toBe('Taylor (You) and Casey');
});

test('[LEDGER-101.3] keeps the people pressed in Split Between when Back closes it', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await chooseGroup('Brisbane');
  await openRow('Split between');
  await pressInList('Split Between', 'Casey');

  await fireEvent(nativeViews(/^Modal$/).at(-1)!, 'requestClose');
  await settle();

  await expectListClosed('Split Between');
  expect(rowValue('Split between')).toBe('2 people');
});

test('[LEDGER-101.3] opens the lists as sheets titled Select Group, Who Paid?, Split Between and Split, with Cancel or Done', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await chooseGroup('Brisbane');

  await openRow('Group');
  expect(listButtons('Select Group')).toContain('Cancel');
  await closeList('Select Group');

  await openRow('Paid by');
  expect(listButtons('Who Paid?')).toContain('Done');
  expect(listButtons('Who Paid?')).not.toContain('Cancel');
  await pressInList('Who Paid?', 'Casey');
  expect(isListOpen('Who Paid?')).toBe(true);
  await closeList('Who Paid?');
  expect(rowValue('Paid by')).toBe('Taylor (You) and Casey');

  await openRow('Split between');
  expect(listButtons('Split Between')).toContain('Done');
  await pressInList('Split Between', 'Casey');
  expect(isListOpen('Split Between')).toBe(true);
  await closeList('Split Between');
  expect(rowValue('Split between')).toBe('2 people');

  await openRow('Split');
  expect(listButtons('Split')).toContain('Cancel');
  expect(listButtons('Split')).not.toContain('Done');
  expect(listOptions('Split')).toEqual([
    ['Equally', true],
    ['By percentage', false],
    ['By amount', false],
    ['By item', false],
  ]);
  await pressInList('Split', 'By percentage');
  await expectListClosed('Split');
  expect(rowValue('Split')).toBe('By percentage');
});

test('[LEDGER-101.3] [LEDGER-282.3] leaves the way as it was when Cancel or Back closes the Split sheet', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await chooseGroup('Brisbane');
  await chooseWay('By percentage');

  await openRow('Split');
  expect(listOptions('Split')).toEqual([
    ['Equally', false],
    ['By percentage', true],
    ['By amount', false],
    ['By item', false],
  ]);
  await closeList('Split');
  expect(rowValue('Split')).toBe('By percentage');

  await openRow('Split');
  await fireEvent(nativeViews(/^Modal$/).at(-1)!, 'requestClose');
  await settle();

  await expectListClosed('Split');
  expect(rowValue('Split')).toBe('By percentage');
});

test('[LEDGER-47.5] [LEDGER-50.6] shows Split between Everyone and Split Equally once a group is chosen on Android', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();

  await chooseGroup('Brisbane');

  expect(rowValue('Paid by')).toBe('Taylor (You)');
  expect(rowValue('Split between')).toBe('Everyone');
  expect(rowValue('Split')).toBe('Equally');
  await openRow('Split between');
  expect(listOptions('Split Between')).toEqual([
    ['Taylor (You)', true],
    ['Casey', true],
    ['Blake', true],
  ]);
});

test('[LEDGER-283.2] [LEDGER-285.3] [LEDGER-286.3] [LEDGER-54.3] splits by percentage on Android: a field for each person, no sentence until one is typed, then the sentence in the secondary text colour until they add up, RESULT, and the shares stored', async () => {
  const colors = await textColors();
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillForm({ amount: '100.01', title: 'Dinner' });
  await chooseGroup('Brisbane');
  await chooseSharers('Taylor (You)', 'Casey');

  await chooseWay('By percentage');

  expect(percentageFields()).toEqual([
    'Taylor (You) percentage',
    'Casey percentage',
  ]);
  expect(percentageField('Casey')).toHaveProp('keyboardType', 'number-pad');
  expect(percentageNotice()).toBeNull();
  expect(resultLines()).toBeUndefined();

  await fillPercentage('Taylor (You)', '70');
  expect(percentageNoticeText()).toBe(
    'The percentages add up to 70%, not 100%.',
  );
  expect(colorOf(percentageNotice()!)).toEqual(colors.secondary);
  await fillPercentage('Casey', '30');

  expect(percentageNoticeText()).toBeUndefined();
  expect(resultLines()).toEqual([
    'Taylor (You)',
    '$70.01',
    'Is Owed $30.00',
    'Casey',
    '$30.00',
    'Owes $30.00',
  ]);
  await press('Add');
  await expectFormClosed();
  const [dinner] = await storedExpenses();
  expect(dinner.shares.map((share) => share.amountMinor)).toEqual([7001, 3000]);
});

/** Opens New Expense with 100.01 for Dinner in Brisbane, split By amount between everyone. */
async function newByAmount() {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillForm({ amount: '100.01', title: 'Dinner' });
  await chooseGroup('Brisbane');
  await chooseWay('By amount');
}

test('[LEDGER-291.1] [LEDGER-292.1] [LEDGER-293.3] [LEDGER-286.3] [LEDGER-54.3] splits By amount on Android: a field for each person, the sentence while they are over, Left over, RESULT, and the shares stored', async () => {
  await newByAmount();

  expect(rowValue('Split')).toBe('By amount');
  expect(splitAmountFields()).toEqual([
    'Taylor (You) amount',
    'Casey amount',
    'Blake amount',
  ]);
  expect(splitAmountField('Casey')).toHaveProp('keyboardType', 'decimal-pad');
  expect(leftOver()).toBe('Left over $100.01, Shared equally');
  expect(rowValue('Between')).toBe('Everyone');

  await fillAmounts(['Taylor (You)', '80'], ['Casey', '30']);
  expect(amountNoticeText()).toBe('The split amounts are $9.99 over.');
  expect(leftOver()).toBeUndefined();
  expect(resultLines()).toBeUndefined();

  await fillAmounts(['Taylor (You)', '20'], ['Casey', '10']);

  expect(amountNoticeText()).toBeUndefined();
  expect(leftOver()).toBe('Left over $70.01, Shared equally');
  expect(resultLines()).toEqual([
    'Taylor (You)',
    '$43.34',
    'Is Owed $56.67',
    'Casey',
    '$33.34',
    'Owes $33.34',
    'Blake',
    '$23.33',
    'Owes $23.33',
  ]);
  await press('Add');
  await expectFormClosed();
  const [dinner] = await storedExpenses();
  expect(dinner.shares.map((share) => share.amountMinor)).toEqual([
    4334, 3334, 2333,
  ]);
});

test('[LEDGER-298.1] opens the Left Over list as a sheet titled Left Over, with Cancel, that closes on a choice', async () => {
  await newByAmount();

  await openRow('Left over');

  expect(listButtons('Left Over')).toContain('Cancel');
  expect(listButtons('Left Over')).not.toContain('Done');
  expect(listOptions('Left Over')).toEqual([
    ['Shared equally', true],
    ['By percentage', false],
    ['In proportion', false],
  ]);
  await pressInList('Left Over', 'In proportion');
  await expectListClosed('Left Over');
  expect(leftOver()).toBe('Left over $100.01, In proportion');
});

test('[LEDGER-298.1] leaves the way left over is split as it was when Cancel or Back closes the Left Over sheet', async () => {
  await newByAmount();
  await chooseLeftOver('In proportion');

  await openRow('Left over');
  expect(listOptions('Left Over')).toEqual([
    ['Shared equally', false],
    ['By percentage', false],
    ['In proportion', true],
  ]);
  await closeList('Left Over');
  expect(leftOver()).toBe('Left over $100.01, In proportion');

  await openRow('Left over');
  await fireEvent(nativeViews(/^Modal$/).at(-1)!, 'requestClose');
  await settle();

  await expectListClosed('Left Over');
  expect(leftOver()).toBe('Left over $100.01, In proportion');
});

test('[LEDGER-298.1] opens Shared Between as a sheet with Done, which stays open as people are pressed', async () => {
  await newByAmount();

  await openRow('Between');

  expect(listButtons('Shared Between')).toContain('Done');
  expect(listButtons('Shared Between')).not.toContain('Cancel');
  expect(listOptions('Shared Between')).toEqual([
    ['Taylor (You)', true],
    ['Casey', true],
    ['Blake', true],
  ]);
  await pressInList('Shared Between', 'Casey');
  expect(isListOpen('Shared Between')).toBe(true);
  await closeList('Shared Between');
  expect(rowValue('Between')).toBe('2 people');
});

test('[LEDGER-298.1] keeps the people pressed in Shared Between when Back closes it', async () => {
  await newByAmount();
  await openRow('Between');
  await pressInList('Shared Between', 'Casey');

  await fireEvent(nativeViews(/^Modal$/).at(-1)!, 'requestClose');
  await settle();

  await expectListClosed('Shared Between');
  expect(rowValue('Between')).toBe('2 people');
});

/** Opens New Expense with 100.01 for Dinner in Brisbane, split By item between everyone, with no item yet. */
async function newByItem() {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillForm({ amount: '100.01', title: 'Dinner' });
  await chooseGroup('Brisbane');
  await chooseWay('By item');
}

test("[LEDGER-305.1] opens an item's Who Shares It? as a sheet with Done, which stays open as people are pressed", async () => {
  await newByItem();
  await addItem();

  await openItemFor(1);

  expect(listButtons('Who Shares It?')).toContain('Done');
  expect(listButtons('Who Shares It?')).not.toContain('Cancel');
  expect(itemForOptions(1)).toEqual([
    ['Taylor (You)', true],
    ['Casey', true],
    ['Blake', true],
  ]);
  await pressInItemFor(1, 'Blake');
  expect(isListOpen('Who Shares It?')).toBe(true);
  await closeList('Who Shares It?');
  expect(itemsFor()).toEqual(['Taylor (You) and Casey']);
});

test('[LEDGER-305.1] keeps the people pressed in Who Shares It? when Back closes it', async () => {
  await newByItem();
  await addItem();
  await openItemFor(1);
  await pressInItemFor(1, 'Blake');

  await fireEvent(nativeViews(/^Modal$/).at(-1)!, 'requestClose');
  await settle();

  await expectListClosed('Who Shares It?');
  expect(itemsFor()).toEqual(['Taylor (You) and Casey']);
});

test('[LEDGER-305.1] [LEDGER-300.3] adds and removes items on Android, under the names they have on iOS', async () => {
  await newByItem();
  await addItem();
  await fillItem(1, { name: 'Wine', amount: '30' });

  await addItem();

  expect(removeButtons()).toEqual(['Remove item 1', 'Remove item 2']);
  expect(itemFields()).toEqual([
    'Item 1 name',
    'Item 1 amount',
    'Item 2 name',
    'Item 2 amount',
  ]);
  expect(itemsFor()).toEqual(['Everyone', 'Everyone']);
  expect(
    inTreeOrder(
      itemNameField(1),
      itemAmountField(1),
      itemForRow(1),
      itemNameField(2),
      itemAmountField(2),
      itemForRow(2),
    ),
  ).toBe(true);

  await removeItem(1);

  expect(itemTexts()).toEqual([['', '']]);
  expect(removeButtons()).toEqual(['Remove item 1']);
  expect(leftOver()).toBe('Left over $100.01, Shared equally');
});

test('[LEDGER-612.2] [LEDGER-614.1] shows Discount on Android under Add Item and above what is left over, with a keyboard of digits, and what is wrong with it in the place of what is left over', async () => {
  await newByItem();
  expect(discountField()).toBeNull();
  await addItem();
  await fillItem(1, { amount: '30' });

  await fillDiscount('5');

  expect(discountField()).toHaveProp('keyboardType', 'decimal-pad');
  expect(leftOver()).toBe('Left over $75.01, Shared equally');
  expect(
    inTreeOrder(
      itemForRow(1),
      itemButton('Add Item')!,
      discountField()!,
      splitRow('Left over'),
    ),
  ).toBe(true);

  await fillDiscount('31');

  expect(itemSentenceTexts()).toEqual([
    'The discount is $1.00 more than the items.',
  ]);
  expect(leftOver()).toBeUndefined();
  expect(inTreeOrder(discountField()!, itemSentences()[0])).toBe(true);
});

test("[GROUPS-63.1] goes back to the group's screen when Back is pressed on the details", async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await tapTab('Groups');
  await openGroup('Brisbane');
  await fireEvent.press(groupCard('Brisbane', 'Dinner'));
  await expectDetailsOn('Groups', 'Dinner');

  await pressBack();

  await waitFor(() => expect(detailBarsOn('Groups')).toEqual([]));
  expect(isOpen('Brisbane')).toBe(true);
  expect(navigationBarTitles(tab('Groups'))).toEqual(['Groups', 'Brisbane']);
});

test("[GROUPS-64.1] opens New Expense for the group from the + button on the group's screen on Android", async () => {
  await startWithGroups(BRISBANE);
  await tapTab('Groups');
  await openGroup('Brisbane');

  const add = groupAddButton('Brisbane');
  expect(add).toBeDefined();
  await fireEvent.press(add!);

  await expectForm('New Expense');
  expect(rowValue('Group')).toBe('Brisbane');
});

test("[LEDGER-66.7] [LEDGER-72.2] puts Edit and, at its right, Expense actions on a group expense's details on Android", async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await tapTab('Expenses');
  await settle();

  await openDetails('Dinner');

  await waitFor(() =>
    expect(expenseHeaderButtons('Expenses').map(nameOf)).toEqual([
      'Edit',
      'Expense actions',
    ]),
  );
});

test("[LEDGER-67.2] disables the header's Edit and Expense actions on an archived group's expense on Android", async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await archiveGroup('Brisbane');
  await tapTab('Expenses');
  await settle();

  await openDetails('Dinner');

  expect(editOn('Expenses')?.disabled).toBe(true);
  expect(expenseHeaderButtons('Expenses').map(nameOf)).toEqual([
    'Edit',
    'Expense actions',
  ]);
  const [, actions] = expenseHeaderButtons('Expenses');
  expect(nameOf(actions)).toBe('Expense actions');
  expect(actions).toBeDisabled();
});

test('[LEDGER-242.2] puts no Expense actions on the read-only details of a group expense opened from Deleted Expenses on Android', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await tapTab('Expenses');
  await settle();
  await deleteByAction('Dinner');
  await showDeletedExpenses('Brisbane');

  await openDeletedExpense('Dinner');

  expect(expenseLines('Groups')).toContain(IN_DELETED);
  expect(expenseHeaderButtons('Groups').map(nameOf)).toEqual([]);
});
