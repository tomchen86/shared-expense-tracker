import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ActionSheetIOS } from 'react-native';
import { within } from '@testing-library/react-native';
import {
  DISCARD_CHANGES,
  amountField as formAmountField,
  expectFormClosed,
  fillForm,
  formButton,
  formScreen,
  formTitle,
  inTreeOrder,
  openEditExpense,
  openNewExpense,
  phoneDatabase,
  press,
  resetPhone,
  restart,
  setRegionCurrency,
  storedExpenses,
  watchAlerts,
} from './ledger-expense-app';
import { detailLines, openDetails } from './ledger-expense-list-app';
import { allowWrites, holdWrites, settle } from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';
import { goBackFrom } from './group-details-app';
import {
  ITEM_LIMIT,
  addGroupExpense,
  addItem,
  addItems,
  amountFields,
  amountText,
  chooseGroup,
  chooseLeftOver,
  choosePayer,
  chooseSharers,
  chooseWay,
  closeList,
  fillGroupExpense,
  fillItem,
  fillLeftOverPercentages,
  hasRow,
  isDisabled,
  isItemForDisabled,
  isRowDisabled,
  itemAmountField,
  itemButton,
  itemCount,
  itemFields,
  itemForOptions,
  itemForRow,
  itemForStaysOpen,
  itemNameField,
  itemPeople,
  itemTexts,
  itemsFor,
  itemsNoticeText,
  leftOver,
  leftOverPercentageFields,
  leftOverPercentageText,
  leftOverSharers,
  listOptions,
  memberIds,
  openItemFor,
  openRow,
  percentageNoticeText,
  pressInItemFor,
  pressInList,
  pressItemPeople,
  pressLeftOverSharers,
  pressSharers,
  removeButtons,
  removeFromGroup,
  removeItem,
  resultLines,
  resultTitle,
  rowValue,
  setSplit,
  splitRow,
  startWithGroups,
  type GroupExpenseInput,
  type ItemInput,
} from './ledger-group-expense-app';
import type { Database } from '../../src/storage';

// Splitting a group expense By item (issue 325): the items with their names, amounts and
// who shares each, Add Item and Remove item, the sentence when the items are over, the
// limit of 100 items, the Left over row that By item shares with By amount, the shares all
// of that comes to, and what the phone keeps of it. Runs as
// ledger-group-expense-amount.test.tsx does: on iOS, on a phone database file of its own,
// in Taipei on 2026-10-30, in a region whose currency is USD, with Taylor saved as your
// name. ledger-group-expense-android.test.tsx checks what Android shows differently, and
// ledger-group-expense-list.test.tsx what the details show.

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

/** Brisbane, with Casey and Blake added after you. */
const BRISBANE = { Brisbane: ['Casey', 'Blake'] };
const YOU = 'Taylor (You)';
const EVERYONE = [YOU, 'Casey', 'Blake'];

/** The tests that put 100 items on the form press and type a few hundred times. */
const LONG = 180_000;

let directory: string;
let file: string;
let alerts: ReturnType<typeof watchAlerts>;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'group-item-'));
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

/**
 * Starts with Brisbane and opens New Expense in it: Dinner for 100.01, paid by you.
 * The split is between `sharers` in that order, or, with none given, between everyone
 * as the form has it once the group is chosen: Taylor, Casey, Blake.
 */
async function newDinner(...sharers: string[]) {
  await startWithGroups(BRISBANE);
  await tapTab('Expenses');
  await openNewExpense();
  await fillForm({ amount: '100.01', title: 'Dinner' });
  await chooseGroup('Brisbane');
  if (sharers.length > 0) await chooseSharers(...sharers);
}

/** As newDinner between everyone, split By item, with each of `items` added. */
async function newByItem(...items: ItemInput[]) {
  await newDinner();
  await chooseWay('By item');
  await addItems(EVERYONE, ...items);
}

/** As newDinner between `sharers` in that order, split By item, with each of `items` added. */
async function newByItemBetween(sharers: string[], ...items: ItemInput[]) {
  await newDinner(...sharers);
  await chooseWay('By item');
  await addItems(sharers, ...items);
}

/**
 * In a region whose currency is JPY, starts with Brisbane and opens New Expense in it:
 * Dinner for `amount`, split By item between `sharers` in that order, with each of
 * `items` added.
 */
async function newYenByItem(
  amount: string,
  sharers: string[],
  ...items: ItemInput[]
) {
  setRegionCurrency('JPY');
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillForm({ amount, title: 'Dinner' });
  await chooseGroup('Brisbane');
  await chooseSharers(...sharers);
  await chooseWay('By item');
  await addItems(sharers, ...items);
}

/** Wine for 30.01, for you and Casey. */
const WINE: ItemInput = { name: 'Wine', amount: '30.01', for: [YOU, 'Casey'] };
/** Wine, and an item without a name for 12, for everyone: 58.00 of 100.01 is left over. */
const WINE_AND_ANOTHER: ItemInput[] = [WINE, { amount: '12' }];
/**
 * Wine for 20, for you and Casey, and Steak for 15, for you: you get 25.00 of them, Casey
 * 10.00. Weighed by what each gets, not by how many items each shares: 2 to 1 would be the
 * same either way, 25 to 10 is not.
 */
const WINE_AND_STEAK: ItemInput[] = [
  { name: 'Wine', amount: '20', for: [YOU, 'Casey'] },
  { name: 'Steak', amount: '15', for: [YOU] },
];
/** Wine for 70.01 and Steak for 30, both for everyone: nothing of 100.01 is left over. */
const ALL_OF_IT: ItemInput[] = [
  { name: 'Wine', amount: '70.01' },
  { name: 'Steak', amount: '30' },
];

/**
 * Adds Brisbane's Dinner for 100.01, paid by Casey, split By item between you, Casey and
 * Blake in that order, with Wine and another item, unless `input` says otherwise.
 */
async function addItemDinner(input: Partial<GroupExpenseInput> = {}) {
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: EVERYONE,
    items: WINE_AND_ANOTHER,
    ...input,
  });
  return onlyExpense();
}

/** The shares the RESULT block shows, top to bottom: the second of each person's three lines. */
const resultShares = () =>
  (resultLines() ?? []).filter((_, index) => index % 3 === 1);

/** The form's button named `name`, such as Add Item, which it must show. */
function shownButton(name: string) {
  const button = itemButton(name);
  if (button === undefined) throw new Error(`No ${name} on the form`);
  return button;
}

/** The form's line that says by how much the items are over, or that it holds 100 items. */
const formLine = (text: string | RegExp) =>
  within(formScreen()).getByText(text);
const OVER = /^The items are /;

/** The people's amount fields of By amount: on a form split By item, none. */
const peopleAmountFields = () =>
  amountFields().filter((name) => !/^Item \d+ amount$/.test(name));

/** The details' lines after HOW IT WAS SPLIT up to Group. */
function howItWasSplit() {
  const lines = detailLines();
  return lines.slice(
    lines.indexOf('HOW IT WAS SPLIT') + 1,
    lines.indexOf('Group'),
  );
}

// The Split list and row

test('[LEDGER-282.3] [LEDGER-47.5] lists By item after By amount, and the Split row says By item once it is chosen', async () => {
  await newDinner();

  await chooseWay('By item');

  expect(rowValue('Split')).toBe('By item');
  await openRow('Split');
  expect(listOptions('Split')).toEqual([
    ['Equally', false],
    ['By percentage', false],
    ['By amount', false],
    ['By item', true],
  ]);
});

test('[LEDGER-282.3] keeps the items and who shares each when the way is changed and changed back, and shows none of them under By amount', async () => {
  await newByItem({ name: 'Wine', amount: '30', for: [YOU, 'Casey'] });

  await chooseWay('By amount');

  expect(itemFields()).toEqual([]);
  expect(itemButton('Add Item')).toBeUndefined();
  expect(peopleAmountFields()).toEqual([
    'Taylor (You) amount',
    'Casey amount',
    'Blake amount',
  ]);
  expect(EVERYONE.map(amountText)).toEqual(['', '', '']);
  await chooseWay('By item');
  expect(itemTexts()).toEqual([['Wine', '30']]);
  expect(itemsFor()).toEqual(['Taylor (You) and Casey']);
});

test('[LEDGER-282.3] [LEDGER-293.3] keeps one way to split what is left over for By amount and By item', async () => {
  await newByItem({ name: 'Wine', amount: '30', for: [YOU, 'Casey'] });

  await chooseLeftOver('In proportion');

  expect(leftOver()).toBe('Left over $70.01, In proportion');
  await chooseWay('By amount');
  expect(leftOver()).toBe('Left over $100.01, In proportion');
});

test('[LEDGER-282.3] [LEDGER-293.3] [LEDGER-294.1] [LEDGER-295.1] keeps one set of people sharing what is left over, and one set of its percentages, for By amount and By item', async () => {
  await newByItem({ amount: '30' });

  await pressLeftOverSharers(YOU);
  await chooseWay('By amount');

  expect(leftOver()).toBe('Left over $100.01, Shared equally');
  expect(rowValue('Between')).toBe('2 people');
  expect(await leftOverSharers()).toEqual(['Casey', 'Blake']);

  await chooseLeftOver('By percentage');
  await fillLeftOverPercentages([YOU, '50'], ['Casey', '30'], ['Blake', '20']);
  await chooseWay('By item');

  expect(leftOver()).toBe('Left over $70.01, By percentage');
  expect(EVERYONE.map(leftOverPercentageText)).toEqual(['50', '30', '20']);
});

// The items

test('[LEDGER-300.3] shows no item, only Add Item under Split, right after By item is chosen', async () => {
  await newDinner();

  await chooseWay('By item');

  expect(itemFields()).toEqual([]);
  expect(removeButtons()).toEqual([]);
  expect(itemsFor()).toEqual([]);
  expect(inTreeOrder(splitRow('Split'), shownButton('Add Item'))).toBe(true);
});

test('[LEDGER-300.3] adds an item with Remove item 1, an empty name hinting Item 1, an empty amount hinting 0.00 and For, Everyone, above Add Item', async () => {
  await newByItem();

  await addItem();

  expect(removeButtons()).toEqual(['Remove item 1']);
  expect(itemFields()).toEqual(['Item 1 name', 'Item 1 amount']);
  expect(itemTexts()).toEqual([['', '']]);
  expect(itemNameField(1)).toHaveProp('placeholder', 'Item 1');
  expect(itemAmountField(1)).toHaveProp('placeholder', '0.00');
  expect(itemAmountField(1)).toHaveProp('keyboardType', 'decimal-pad');
  expect(itemsFor()).toEqual(['Everyone']);
  expect(
    inTreeOrder(
      splitRow('Split'),
      shownButton('Remove item 1'),
      itemNameField(1),
      itemAmountField(1),
      itemForRow(1),
      shownButton('Add Item'),
    ),
  ).toBe(true);
});

test('[LEDGER-300.3] adds a second empty item for everyone under the first, which keeps what it holds', async () => {
  await newByItem({ name: 'Wine', amount: '30' });

  await addItem();

  expect(itemTexts()).toEqual([
    ['Wine', '30'],
    ['', ''],
  ]);
  expect(itemNameField(2)).toHaveProp('placeholder', 'Item 2');
  expect(itemAmountField(2)).toHaveProp('placeholder', '0.00');
  expect(itemsFor()).toEqual(['Everyone', 'Everyone']);
  expect(
    inTreeOrder(
      itemForRow(1),
      shownButton('Remove item 2'),
      itemNameField(2),
      itemAmountField(2),
      itemForRow(2),
      shownButton('Add Item'),
    ),
  ).toBe(true);
});

test('[LEDGER-300.3] focuses the name field of each item Add Item adds, and not its amount field', async () => {
  await newByItem();

  await addItem();
  expect(itemNameField(1).props.autoFocus).toBe(true);
  expect(itemAmountField(1).props.autoFocus).not.toBe(true);

  await addItem();
  expect(itemNameField(2).props.autoFocus).toBe(true);
  expect(itemAmountField(2).props.autoFocus).not.toBe(true);
});

test('[LEDGER-300.3] focuses no item field when By item is chosen again after Add Item', async () => {
  await newByItem();
  await addItem();
  await chooseWay('Equally');

  await chooseWay('By item');

  expect(itemFields()).toEqual(['Item 1 name', 'Item 1 amount']);
  expect(itemNameField(1).props.autoFocus).not.toBe(true);
  expect(itemAmountField(1).props.autoFocus).not.toBe(true);
});

test('[LEDGER-300.3] focuses none of the stored items when Edit Expense opens', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addItemDinner();

  await openEditExpense(dinner.id);

  expect(itemCount()).toBe(2);
  for (const item of [1, 2]) {
    expect(itemNameField(item).props.autoFocus).not.toBe(true);
    expect(itemAmountField(item).props.autoFocus).not.toBe(true);
  }
});

test('[LEDGER-300.3] removes the item pressed: those after it move up with what they hold and who shares them, under new numbers', async () => {
  await newByItem(
    { name: 'Wine', amount: '30' },
    { amount: '5' },
    { name: 'Cake', amount: '12', for: ['Casey'] },
  );

  await removeItem(2);

  expect(itemTexts()).toEqual([
    ['Wine', '30'],
    ['Cake', '12'],
  ]);
  expect(itemsFor()).toEqual(['Everyone', 'Casey']);
  expect(removeButtons()).toEqual(['Remove item 1', 'Remove item 2']);
});

test('[LEDGER-300.3] leaves only Add Item when the only item is removed', async () => {
  await newByItem({ name: 'Wine', amount: '30' });

  await removeItem(1);

  expect(itemFields()).toEqual([]);
  expect(removeButtons()).toEqual([]);
  expect(itemsFor()).toEqual([]);
  expect(itemButton('Add Item')).toBeDefined();
});

test.each(['Equally', 'By percentage', 'By amount'] as const)(
  '[LEDGER-300.3] shows no item field, Remove item, For or Add Item while the way is %s',
  async (way) => {
    await newByItem({ name: 'Wine', amount: '30' });

    await chooseWay(way);

    expect(itemFields()).toEqual([]);
    expect(removeButtons()).toEqual([]);
    expect(itemsFor()).toEqual([]);
    expect(itemButton('Add Item')).toBeUndefined();
  },
);

test('[LEDGER-300.3] [LEDGER-66.7] stores the name of an item without the spaces around it, and no name for one of spaces only', async () => {
  await startWithGroups(BRISBANE);
  await addItemDinner({
    items: [
      { name: '  Wine  ', amount: '30' },
      { name: '   ', amount: '5' },
    ],
  });

  await openDetails('Dinner');

  expect(howItWasSplit()).toEqual([
    'Split',
    'By item',
    'Wine',
    'Everyone',
    '$30.00',
    'Item 2',
    'Everyone',
    '$5.00',
    'Left over $65.01',
    'Shared equally',
  ]);
});

test("[LEDGER-300.3] reads full-width digits and a comma in an item's amount field", async () => {
  await newByItem({ amount: '２０,５' });

  expect(leftOver()).toBe('Left over $79.51, Shared equally');
});

test.each(['0', '0.0', '0.00', '０'])(
  "[LEDGER-300.3] takes %p in an item's amount field for 0",
  async (typed) => {
    await newByItem({ amount: typed });

    expect(itemsNoticeText()).toBeUndefined();
    expect(leftOver()).toBe('Left over $100.01, Shared equally');
    expect(formButton('Add').disabled).toBe(false);
  },
);

test("[LEDGER-300.3] keeps the items as they are when the form's amount changes, and the amount as typed", async () => {
  await newByItem({ name: 'Wine', amount: '30' });

  await fillForm({ amount: '90' });

  expect(itemTexts()).toEqual([['Wine', '30']]);
  expect(formAmountField()).toHaveProp('value', '90');
});

test("[LEDGER-300.3] hints 0 in an item's amount field of a currency without decimals", async () => {
  await newYenByItem('1000', EVERYONE);

  await addItem();

  expect(itemAmountField(1)).toHaveProp('placeholder', '0');
});

// Who shares an item

test("[LEDGER-301.1] lists the people in the split in an item's Who Shares It?, all marked at first", async () => {
  await newByItem({});

  await openItemFor(1);

  expect(itemForOptions(1)).toEqual([
    ['Taylor (You)', true],
    ['Casey', true],
    ['Blake', true],
  ]);
});

test('[LEDGER-301.1] takes a person out of an item, keeps the list open, and names the two it is for on the row', async () => {
  await newByItem({});
  await openItemFor(1);

  await pressInItemFor(1, 'Blake');

  expect(itemForStaysOpen(1)).toBe(true);
  expect(itemForOptions(1)).toEqual([
    ['Taylor (You)', true],
    ['Casey', true],
    ['Blake', false],
  ]);
  await closeList('Who Shares It?');
  expect(itemsFor()).toEqual(['Taylor (You) and Casey']);
});

test('[LEDGER-301.1] names the one person an item is for', async () => {
  await newByItem({ for: [YOU, 'Casey'] });

  await pressItemPeople(1, YOU);

  expect(itemsFor()).toEqual(['Casey']);
});

test('[LEDGER-301.1] goes back to everyone when the only person an item is for is taken out', async () => {
  await newByItem({ for: ['Casey'] });
  await openItemFor(1);

  await pressInItemFor(1, 'Casey');

  expect(itemForOptions(1)).toEqual([
    ['Taylor (You)', true],
    ['Casey', true],
    ['Blake', true],
  ]);
  await closeList('Who Shares It?');
  expect(itemsFor()).toEqual(['Everyone']);
});

test('[LEDGER-301.1] says Everyone again once each person taken out of an item is chosen again', async () => {
  await newByItem({ for: [YOU, 'Casey'] });
  await openItemFor(1);

  await pressInItemFor(1, 'Blake');

  expect(itemForOptions(1)).toEqual([
    ['Taylor (You)', true],
    ['Casey', true],
    ['Blake', true],
  ]);
  await closeList('Who Shares It?');
  expect(itemsFor()).toEqual(['Everyone']);
});

test('[LEDGER-301.1] counts the people an item is for when they are three or more and not everyone', async () => {
  await startWithGroups({ Brisbane: ['Casey', 'Blake', 'Dana'] });
  await tapTab('Expenses');
  await openNewExpense();
  await fillForm({ amount: '100.01', title: 'Dinner' });
  await chooseGroup('Brisbane');
  await chooseWay('By item');
  await addItem();

  await pressItemPeople(1, 'Dana');

  expect(itemsFor()).toEqual(['3 people']);
});

test("[LEDGER-301.1] lists the people, and names those an item is for, in the split's order", async () => {
  const sharers = ['Blake', YOU, 'Casey'];
  await newByItemBetween(sharers, {});
  await openItemFor(1);
  expect(itemForOptions(1).map(([name]) => name)).toEqual(sharers);

  await pressInItemFor(1, 'Casey');
  await closeList('Who Shares It?');

  expect(itemsFor()).toEqual(['Blake and Taylor (You)']);
});

test('[LEDGER-301.1] lets each item have its own people', async () => {
  await newByItem({}, {});

  await pressItemPeople(1, 'Blake');

  expect(itemsFor()).toEqual(['Taylor (You) and Casey', 'Everyone']);
});

// Each of these checks the shares as well as the For rows: what an item comes to follows the
// people it is for, not only its label.

test('[LEDGER-301.1] gives a person who joins the split the items that are for everyone, and no other', async () => {
  await newByItemBetween(
    [YOU, 'Casey'],
    { amount: '30' },
    { amount: '30.01', for: ['Casey'] },
  );
  expect(resultShares()).toEqual(['$35.00', '$65.01']);

  await pressSharers('Blake');

  expect(itemsFor()).toEqual(['Everyone', 'Casey']);
  expect(await itemPeople(1)).toEqual([YOU, 'Casey', 'Blake']);
  expect(resultShares()).toEqual(['$23.34', '$53.34', '$23.33']);
});

test('[LEDGER-301.1] takes a person taken out of the split out of every item, makes an item left with nobody one for everyone, and treats them as new when they are chosen again', async () => {
  await newByItem(
    { amount: '20', for: [YOU, 'Casey'] },
    { amount: '30.01', for: ['Casey'] },
    { amount: '10' },
  );

  await pressSharers('Casey');
  expect(itemsFor()).toEqual(['Taylor (You)', 'Everyone', 'Everyone']);
  expect(resultShares()).toEqual(['$60.01', '$40.00']);

  await pressSharers('Casey');
  expect(itemsFor()).toEqual(['Taylor (You)', 'Everyone', 'Everyone']);
  expect(await itemPeople(2)).toEqual([YOU, 'Blake', 'Casey']);
  expect(await itemPeople(3)).toEqual([YOU, 'Blake', 'Casey']);
  expect(resultShares()).toEqual(['$46.67', '$26.67', '$26.67']);
});

test('[LEDGER-301.1] says Everyone once the people an item is for are all who are left in the split, and gives it to a person who joins after that', async () => {
  await newByItem({ amount: '30.01', for: [YOU, 'Casey'] });

  await pressSharers('Blake');
  expect(itemsFor()).toEqual(['Everyone']);
  expect(resultShares()).toEqual(['$50.01', '$50.00']);

  await pressSharers('Blake');
  expect(itemsFor()).toEqual(['Everyone']);
  expect(await itemPeople(1)).toEqual([YOU, 'Casey', 'Blake']);
  expect(resultShares()).toEqual(['$33.34', '$33.34', '$33.33']);
});

test('[LEDGER-301.1] takes a person taken out of the split out of the items while the way is another', async () => {
  await newByItem({ amount: '30.01', for: [YOU, 'Casey'] });
  await chooseWay('Equally');

  await pressSharers('Casey');
  await chooseWay('By item');

  expect(itemsFor()).toEqual(['Taylor (You)']);
  expect(resultShares()).toEqual(['$65.01', '$35.00']);
});

// Items that add up to more than the form's amount

test('[LEDGER-302.3] says by how much the items are over under Add Item, shows no Left over row, and disables Add', async () => {
  await newByItem({ amount: '80' }, { amount: '30' });

  expect(itemsNoticeText()).toBe('The items are $9.99 over.');
  expect(inTreeOrder(shownButton('Add Item'), formLine(OVER))).toBe(true);
  expect(leftOver()).toBeUndefined();
  expect(formButton('Add').disabled).toBe(true);
});

test("[LEDGER-302.3] says nothing and enables Add once the items add up to the form's amount, with no Left over row", async () => {
  await newByItem({ amount: '80' }, { amount: '30' });

  await fillItem(1, { amount: '70.01' });

  expect(itemsNoticeText()).toBeUndefined();
  expect(leftOver()).toBeUndefined();
  expect(formButton('Add').disabled).toBe(false);
});

test('[LEDGER-302.3] says nothing once an item is removed and the rest are under the amount', async () => {
  await newByItem({ amount: '80' }, { amount: '30' });

  await removeItem(2);

  expect(itemsNoticeText()).toBeUndefined();
  expect(leftOver()).toBe('Left over $20.01, Shared equally');
  expect(formButton('Add').disabled).toBe(false);
});

test("[LEDGER-302.3] keeps the items and the amount typed, and says the items are over, when the form's amount is lowered under them", async () => {
  await newByItem({ amount: '70.01' }, { amount: '30' });

  await fillForm({ amount: '90' });

  expect(itemTexts()).toEqual([
    ['', '70.01'],
    ['', '30'],
  ]);
  expect(formAmountField()).toHaveProp('value', '90');
  expect(itemsNoticeText()).toBe('The items are $10.01 over.');
  expect(formButton('Add').disabled).toBe(true);
});

test.each([
  '12abc',
  '10.999',
  '-1',
  '00',
  '-0',
  '.0',
  '0.000',
  '10000000000.00',
])(
  "[LEDGER-302.3] disables Add without the sentence or a Left over row while an item's amount field holds %p",
  async (typed) => {
    await newByItem({ amount: '40' }, {});
    expect(formButton('Add').disabled).toBe(false);

    await fillItem(2, { amount: typed });

    expect(itemsNoticeText()).toBeUndefined();
    expect(leftOver()).toBeUndefined();
    expect(formButton('Add').disabled).toBe(true);
  },
);

test.each(['', '0', '12abc'])(
  "[LEDGER-302.3] says nothing about items that are over while the form's amount is %p",
  async (amount) => {
    await newByItem({ amount: '80' }, { amount: '30' });
    expect(itemsNoticeText()).toBe('The items are $9.99 over.');

    await fillForm({ amount });

    expect(itemsNoticeText()).toBeUndefined();
    expect(leftOver()).toBeUndefined();
    expect(formButton('Add').disabled).toBe(true);
  },
);

test('[LEDGER-302.3] lets what the items hold stop nothing once the way is Equally', async () => {
  await newByItem({ amount: '80' }, { amount: '12abc' });
  expect(formButton('Add').disabled).toBe(true);

  await chooseWay('Equally');

  expect(itemsNoticeText()).toBeUndefined();
  expect(formButton('Add').disabled).toBe(false);
});

test('[LEDGER-302.3] disables Save in Edit Expense while the items are over', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addItemDinner({ items: ALL_OF_IT });
  await openEditExpense(dinner.id);

  await fillItem(2, { amount: '40' });

  expect(itemsNoticeText()).toBe('The items are $10.00 over.');
  expect(formButton('Save').disabled).toBe(true);
});

test("[LEDGER-302.3] writes by how much the items are over in the form's currency", async () => {
  await newYenByItem('1000', EVERYONE, { amount: '800' }, { amount: '300' });

  expect(itemsNoticeText()).toBe('The items are ¥100 over.');
});

// At most 100 items

test(
  '[LEDGER-303.1] [LEDGER-302.3] [LEDGER-293.3] shows Add Item up to 99 items; at 100 shows the sentence under the last item in its place, with the Left over row or the sentence about items that are over under it; and shows Add Item again once an item is removed',
  async () => {
    await newByItem();
    for (let item = 1; item <= 99; item += 1) await addItem();
    expect(itemCount()).toBe(99);
    expect(itemButton('Add Item')).toBeDefined();
    expect(within(formScreen()).queryByText(ITEM_LIMIT)).toBeNull();

    await addItem();

    expect(itemCount()).toBe(100);
    expect(itemButton('Add Item')).toBeUndefined();
    expect(
      inTreeOrder(itemForRow(100), formLine(ITEM_LIMIT), splitRow('Left over')),
    ).toBe(true);
    expect(leftOver()).toBe('Left over $100.01, Shared equally');
    await fillItem(1, { amount: '200' });
    expect(itemsNoticeText()).toBe('The items are $99.99 over.');
    expect(inTreeOrder(formLine(ITEM_LIMIT), formLine(OVER))).toBe(true);

    await removeItem(100);

    expect(itemCount()).toBe(99);
    expect(itemButton('Add Item')).toBeDefined();
    expect(within(formScreen()).queryByText(ITEM_LIMIT)).toBeNull();
  },
  LONG,
);

test(
  '[LEDGER-303.1] [LEDGER-284.6] [LEDGER-66.7] stores 100 items for everyone with the shares Equally gives, all of them on the details and in Edit Expense, which shows no Add Item',
  async () => {
    await startWithGroups(BRISBANE);
    const ids = await memberIds(file, 'Brisbane');

    const dinner = await addItemDinner({
      payer: YOU,
      items: Array.from({ length: 100 }, () => ({ amount: '1' })),
    });

    expect(dinner.shares).toEqual(
      allocation(ids, [
        ['Taylor', 3334],
        ['Casey', 3334],
        ['Blake', 3333],
      ]),
    );
    await openDetails('Dinner');
    expect(howItWasSplit()).toEqual([
      'Split',
      'By item',
      ...Array.from({ length: 100 }, (_, index) => [
        `Item ${index + 1}`,
        'Everyone',
        '$1.00',
      ]).flat(),
      'Left over $0.01',
      'Shared equally',
    ]);
    await goBackFrom('Expense');
    await openEditExpense(dinner.id);
    expect(itemCount()).toBe(100);
    expect(itemButton('Add Item')).toBeUndefined();
    expect(within(formScreen()).queryByText(ITEM_LIMIT)).not.toBeNull();
  },
  LONG,
);

// The Left over row

test('[LEDGER-293.3] [LEDGER-294.1] shows Left over with the whole amount, Shared equally, under Add Item, and Between, Everyone under it, while By item has no item', async () => {
  await newByItem();

  expect(leftOver()).toBe('Left over $100.01, Shared equally');
  expect(rowValue('Between')).toBe('Everyone');
  expect(
    inTreeOrder(
      shownButton('Add Item'),
      splitRow('Left over'),
      splitRow('Between'),
    ),
  ).toBe(true);
});

test('[LEDGER-293.3] works out what is left over again as items are added, filled and removed, and hides the row while the items fill the amount', async () => {
  await newByItem({ amount: '30' });
  expect(leftOver()).toBe('Left over $70.01, Shared equally');

  await addItems(EVERYONE, { amount: '70.01' });
  expect(leftOver()).toBeUndefined();

  await removeItem(2);
  expect(leftOver()).toBe('Left over $70.01, Shared equally');
});

test("[LEDGER-293.3] [LEDGER-295.1] lists the three ways for what By item leaves over, and puts each person's field under the row once By percentage is chosen", async () => {
  await newByItem({ amount: '30' });
  await openRow('Left over');
  expect(listOptions('Left Over')).toEqual([
    ['Shared equally', true],
    ['By percentage', false],
    ['In proportion', false],
  ]);

  await pressInList('Left Over', 'By percentage');

  expect(leftOver()).toBe('Left over $70.01, By percentage');
  expect(leftOverPercentageFields()).toEqual([
    'Taylor (You) percentage of left over',
    'Casey percentage of left over',
    'Blake percentage of left over',
  ]);
  expect(hasRow('Between')).toBe(false);
});

test('[LEDGER-296.2] says what the percentages of what By item leaves over add up to while they fall short, and disables Add', async () => {
  await newByItemBetween([YOU, 'Casey'], { amount: '20' });
  await chooseLeftOver('By percentage');

  await fillLeftOverPercentages([YOU, '70'], ['Casey', '20']);

  expect(percentageNoticeText()).toBe(
    'The percentages add up to 90%, not 100%.',
  );
  expect(formButton('Add').disabled).toBe(true);
  await fillLeftOverPercentages(['Casey', '30']);
  expect(percentageNoticeText()).toBeUndefined();
  expect(formButton('Add').disabled).toBe(false);
});

test('[LEDGER-296.2] lets the percentages of what By item leaves over stop nothing once the items leave nothing over', async () => {
  await newByItemBetween([YOU, 'Casey'], { amount: '20' });
  await chooseLeftOver('By percentage');
  await fillLeftOverPercentages([YOU, '70'], ['Casey', '20']);
  expect(formButton('Add').disabled).toBe(true);

  await addItems([YOU, 'Casey'], { amount: '80.01' });

  expect(leftOver()).toBeUndefined();
  expect(leftOverPercentageFields()).toEqual([]);
  expect(percentageNoticeText()).toBeUndefined();
  expect(formButton('Add').disabled).toBe(false);
});

test('[LEDGER-293.3] keeps the items, for everyone, with no Left over row and Add disabled, while nobody is in the split', async () => {
  await newByItem({ amount: '30' });

  await pressSharers(...EVERYONE);

  expect(itemTexts()).toEqual([['', '30']]);
  expect(itemsFor()).toEqual(['Everyone']);
  expect(leftOver()).toBeUndefined();
  expect(formButton('Add').disabled).toBe(true);
});

// The shares

test('[LEDGER-284.6] splits an item equally between the people it is for, and what is left over between everyone, rounding once: the odd cents to the largest fractions', async () => {
  await newByItem({ amount: '30.01', for: [YOU, 'Casey'] });

  expect(leftOver()).toBe('Left over $70.00, Shared equally');
  // 3833.83…, 3833.83… and 2333.33… cents.
  expect(resultShares()).toEqual(['$38.34', '$38.34', '$23.33']);
});

/** Dinner between Blake, you and Casey in that order, with one item for all of 100.01, for Blake and you. */
const newItemForBlakeAndYou = () =>
  newByItemBetween(['Blake', YOU, 'Casey'], {
    amount: '100.01',
    for: ['Blake', YOU],
  });

test("[LEDGER-284.6] gives the odd cent of an item to the first of its people in the split's order, not the first of the group, and 0 to a person it is not for", async () => {
  await newItemForBlakeAndYou();

  expect(leftOver()).toBeUndefined();
  expect(resultShares()).toEqual(['$50.01', '$50.00', '$0.00']);
});

test("[LEDGER-284.6] gives the odd cent of an item by the split's order whatever the order its people were pressed in", async () => {
  await newItemForBlakeAndYou();

  await pressItemPeople(1, 'Blake', 'Blake');

  expect(itemsFor()).toEqual(['Blake and Taylor (You)']);
  expect(resultShares()).toEqual(['$50.01', '$50.00', '$0.00']);
});

test('[LEDGER-284.6] rounds once across the items, not each item on its own, as Equally does when every item is for everyone', async () => {
  await newDinner(YOU, 'Casey');
  await fillForm({ amount: '0.03' });
  await chooseWay('By item');

  await addItems(
    [YOU, 'Casey'],
    { amount: '0.01' },
    { amount: '0.01' },
    { amount: '0.01' },
  );

  expect(leftOver()).toBeUndefined();
  expect(resultShares()).toEqual(['$0.02', '$0.01']);
});

test('[LEDGER-284.6] splits what is left over in proportion to what each person gets from the items, the odd cent to the largest remainder, and nothing to a person no item is for', async () => {
  await newByItem(...WINE_AND_STEAK);

  await chooseLeftOver('In proportion');

  expect(leftOver()).toBe('Left over $65.01, In proportion');
  // 100.01 in proportion to 25 and 10: 71.435… and 28.574…
  expect(resultShares()).toEqual(['$71.44', '$28.57', '$0.00']);
});

test("[LEDGER-284.6] gives the odd unit of what is left over in proportion to the first in the split when two people get the same from the items, whatever the items' order", async () => {
  await newYenByItem(
    '201',
    ['Casey', YOU],
    { amount: '100', for: [YOU] },
    { amount: '100', for: ['Casey'] },
  );

  await chooseLeftOver('In proportion');

  expect(leftOver()).toBe('Left over ¥1, In proportion');
  expect(resultShares()).toEqual(['¥101', '¥100']);
});

test('[LEDGER-284.6] splits what is left over equally when In proportion is chosen with no item, or with items whose amounts are all 0', async () => {
  await newByItem();
  await chooseLeftOver('In proportion');
  expect(leftOver()).toBe('Left over $100.01, In proportion');
  expect(resultShares()).toEqual(['$33.34', '$33.34', '$33.33']);

  await addItems(EVERYONE, { name: 'Bread', for: ['Casey'] });

  expect(leftOver()).toBe('Left over $100.01, In proportion');
  expect(resultShares()).toEqual(['$33.34', '$33.34', '$33.33']);
});

test('[LEDGER-284.6] splits what is left over In proportion with no item between everyone in the split, not those kept for Shared equally', async () => {
  await newByItem();
  await pressLeftOverSharers(YOU);
  expect(resultShares()).toEqual(['$0.00', '$50.01', '$50.00']);

  await chooseLeftOver('In proportion');

  expect(resultShares()).toEqual(['$33.34', '$33.34', '$33.33']);
});

test('[LEDGER-284.6] [LEDGER-294.1] shares what By item leaves over only between the people chosen for it', async () => {
  await newByItem({ amount: '20', for: [YOU] });

  await pressLeftOverSharers(YOU);

  expect(resultShares()).toEqual(['$20.00', '$40.01', '$40.00']);
});

test('[LEDGER-284.6] [LEDGER-295.1] splits what By item leaves over by percentage, the odd cent to the largest remainder', async () => {
  await newByItemBetween([YOU, 'Casey'], { amount: '98.90', for: [YOU] });

  await chooseLeftOver('By percentage');
  await fillLeftOverPercentages([YOU, '55'], ['Casey', '45']);

  expect(resultShares()).toEqual(['$99.51', '$0.50']);
});

test('[LEDGER-284.6] [LEDGER-295.1] rounds once across the items and what is left over By percentage, not each on its own', async () => {
  await newByItemBetween([YOU, 'Casey'], { amount: '0.01' });
  await fillForm({ amount: '0.02' });

  await chooseLeftOver('By percentage');
  await fillLeftOverPercentages([YOU, '50'], ['Casey', '50']);

  expect(leftOver()).toBe('Left over $0.01, By percentage');
  expect(resultShares()).toEqual(['$0.01', '$0.01']);
});

test("[LEDGER-284.6] gives each person just what they get from the items when the items add up to the form's amount", async () => {
  await newByItem({ amount: '70.01' }, { amount: '30', for: ['Casey'] });

  expect(leftOver()).toBeUndefined();
  expect(resultShares()).toEqual(['$23.34', '$53.34', '$23.33']);
});

test("[LEDGER-284.6] works the shares out again from the form's new amount, with the items as they are", async () => {
  await newByItem(...WINE_AND_STEAK);
  await chooseLeftOver('In proportion');

  await fillForm({ amount: '90' });

  expect(itemTexts()).toEqual([
    ['Wine', '20'],
    ['Steak', '15'],
  ]);
  expect(itemsFor()).toEqual(['Taylor (You) and Casey', 'Taylor (You)']);
  expect(leftOver()).toBe('Left over $55.00, In proportion');
  expect(resultShares()).toEqual(['$64.29', '$25.71', '$0.00']);
});

test('[LEDGER-284.6] splits an amount of a currency without decimals By item', async () => {
  await newYenByItem('1000', EVERYONE, { amount: '301', for: [YOU, 'Casey'] });

  expect(leftOver()).toBe('Left over ¥699, Shared equally');
  expect(resultShares()).toEqual(['¥384', '¥383', '¥233']);
});

// RESULT

test('[LEDGER-286.3] shows RESULT under the items, Add Item and the Left over row for a split By item', async () => {
  await newByItem(...WINE_AND_STEAK);
  await choosePayer('Casey');

  await chooseLeftOver('In proportion');

  expect(resultLines()).toEqual([
    'Taylor (You)',
    '$71.44',
    'Owes $71.44',
    'Casey',
    '$28.57',
    'Is Owed $71.44',
    'Blake',
    '$0.00',
    'Settled up',
  ]);
  expect(
    inTreeOrder(
      itemForRow(2),
      shownButton('Add Item'),
      splitRow('Left over'),
      resultTitle()!,
    ),
  ).toBe(true);
});

test('[LEDGER-286.3] shows no RESULT while a split By item cannot be worked out', async () => {
  await newByItem({ amount: '120' });
  expect(resultTitle()).toBeNull();

  await fillItem(1, { amount: '12abc' });
  expect(resultTitle()).toBeNull();

  await fillItem(1, { amount: '20' });
  expect(resultTitle()).not.toBeNull();
});

// Another group, and the switch

/** New Expense for 100.01 in Brisbane, split By item with Wine for 30, for Casey; Tokyo has you and Casey. */
async function newWineForCasey() {
  await startWithGroups({ ...BRISBANE, Tokyo: ['Casey'] });
  await openNewExpense();
  await fillForm({ amount: '100.01', title: 'Dinner' });
  await chooseGroup('Brisbane');
  await chooseWay('By item');
  await addItems(EVERYONE, { name: 'Wine', amount: '30', for: ['Casey'] });
}

test('[LEDGER-50.6] [LEDGER-300.3] goes back to Equally, and keeps the items for everyone in the split, when another group is chosen', async () => {
  await newWineForCasey();

  await chooseGroup('Tokyo');

  expect(rowValue('Split')).toBe('Equally');
  await chooseWay('By item');
  expect(itemTexts()).toEqual([['Wine', '30']]);
  expect(itemsFor()).toEqual(['Everyone']);
  expect(await itemPeople(1)).toEqual([YOU, 'Casey']);
  expect(leftOver()).toBe('Left over $70.01, Shared equally');
});

test('[LEDGER-50.6] keeps By item, the items and who shares each when the same group is chosen again', async () => {
  await newWineForCasey();

  await chooseGroup('Brisbane');

  expect(rowValue('Split')).toBe('By item');
  expect(itemTexts()).toEqual([['Wine', '30']]);
  expect(itemsFor()).toEqual(['Casey']);
});

test('[LEDGER-50.6] [LEDGER-300.3] keeps the items, for everyone in the split, when the switch is turned off and on', async () => {
  await newWineForCasey();

  await setSplit(false);
  await setSplit(true);
  await chooseGroup('Brisbane');
  expect(rowValue('Split')).toBe('Equally');
  await chooseWay('By item');

  expect(itemTexts()).toEqual([['Wine', '30']]);
  expect(itemsFor()).toEqual(['Everyone']);
});

// Add

test('[LEDGER-54.3] stores each share as what the person gets from the items and an equal part of what is left over, rounded once', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');

  const dinner = await addItemDinner();

  expect(dinner.payments).toEqual(allocation(ids, [['Casey', 10001]]));
  expect(dinner.shares).toEqual(
    allocation(ids, [
      ['Taylor', 3834],
      ['Casey', 3834],
      ['Blake', 2333],
    ]),
  );
});

test('[LEDGER-54.3] stores a share of 0 for a person in the split whom no item is for, when the items leave nothing over', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');

  const dinner = await addItemDinner({
    items: [{ amount: '100.01', for: [YOU, 'Casey'] }],
  });

  expect(dinner.shares).toEqual(
    allocation(ids, [
      ['Taylor', 5001],
      ['Casey', 5000],
      ['Blake', 0],
    ]),
  );
});

// Edit Expense

/** What Edit Expense shows of Wine and another item, stored with what is left over In proportion. */
function expectWineAndAnother() {
  expect(rowValue('Split')).toBe('By item');
  expect(itemTexts()).toEqual([
    ['Wine', '30.01'],
    ['', '12.00'],
  ]);
  expect(itemNameField(2)).toHaveProp('placeholder', 'Item 2');
  expect(itemsFor()).toEqual(['Taylor (You) and Casey', 'Everyone']);
  expect(leftOver()).toBe('Left over $58.00, In proportion');
}

test('[LEDGER-55.5] opens an expense split By item with the stored items, who shares each and the way left over was split, Save disabled, and the fields of By amount empty', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addItemDinner({ leftOver: 'In proportion' });

  await openEditExpense(dinner.id);

  expect(rowValue('Split between')).toBe('Everyone');
  expectWineAndAnother();
  expect(hasRow('Between')).toBe(false);
  expect(formButton('Save').disabled).toBe(true);
  await chooseWay('By amount');
  expect(EVERYONE.map(amountText)).toEqual(['', '', '']);
  expect(leftOver()).toBe('Left over $100.01, In proportion');
});

test('[LEDGER-55.5] opens an expense split By item whose left over was shared by some with those people marked', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addItemDinner({
    items: [{ name: 'Wine', amount: '20', for: [YOU] }],
    leftOver: { between: ['Casey', 'Blake'] },
  });

  await openEditExpense(dinner.id);

  expect(itemsFor()).toEqual(['Taylor (You)']);
  expect(leftOver()).toBe('Left over $80.01, Shared equally');
  expect(rowValue('Between')).toBe('2 people');
  expect(formButton('Save').disabled).toBe(true);
  expect(await leftOverSharers()).toEqual(['Casey', 'Blake']);
});

test('[LEDGER-55.5] opens a stored item that has a name and no amount with an empty amount field', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addItemDinner({
    items: [{ name: 'Bread' }, { name: 'Wine', amount: '20' }],
  });

  await openEditExpense(dinner.id);

  expect(itemTexts()).toEqual([
    ['Bread', ''],
    ['Wine', '20.00'],
  ]);
  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-55.5] opens an expense whose items left nothing over with no Left over row, and shares what a larger amount leaves equally between everyone', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addItemDinner({ items: ALL_OF_IT });

  await openEditExpense(dinner.id);

  expect(itemTexts()).toEqual([
    ['Wine', '70.01'],
    ['Steak', '30.00'],
  ]);
  expect(leftOver()).toBeUndefined();
  expect(formButton('Save').disabled).toBe(true);
  await fillForm({ amount: '110' });
  expect(leftOver()).toBe('Left over $9.99, Shared equally');
  expect(rowValue('Between')).toBe('Everyone');
});

// Save

test('[LEDGER-56.8] [LEDGER-287.5] changes an expense split evenly to By item', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
  });
  const dinner = await onlyExpense();
  await openEditExpense(dinner.id);
  await chooseWay('By item');

  await addItems([YOU, 'Casey'], { name: 'Wine', amount: '20.01', for: [YOU] });
  await press('Save');
  await expectFormClosed();

  expect((await onlyExpense()).shares).toEqual(
    allocation(ids, [
      ['Taylor', 6001],
      ['Casey', 4000],
    ]),
  );
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By item');
  expect(itemTexts()).toEqual([['Wine', '20.01']]);
  expect(itemsFor()).toEqual(['Taylor (You)']);
  expect(leftOver()).toBe('Left over $80.00, Shared equally');
});

test('[LEDGER-56.8] works the shares of an expense split By item out again when only its amount changes, with the stored items', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');
  const dinner = await addItemDinner({
    items: WINE_AND_STEAK,
    leftOver: 'In proportion',
  });
  await openEditExpense(dinner.id);

  await fillForm({ amount: '90' });
  await press('Save');
  await expectFormClosed();

  expect((await onlyExpense()).shares).toEqual(
    allocation(ids, [
      ['Taylor', 6429],
      ['Casey', 2571],
      ['Blake', 0],
    ]),
  );
  await openEditExpense(dinner.id);
  expect(itemTexts()).toEqual([
    ['Wine', '20.00'],
    ['Steak', '15.00'],
  ]);
  expect(leftOver()).toBe('Left over $55.00, In proportion');
});

// What the phone keeps of the way

test('[LEDGER-287.5] keeps the items, who shares each and the way left over is split when the app starts again', async () => {
  const app = await startWithGroups(BRISBANE);
  const dinner = await addItemDinner({ leftOver: 'In proportion' });

  await restart(app);
  await openEditExpense(dinner.id);

  expectWineAndAnother();
});

test('[LEDGER-287.5] keeps no item that has neither a name nor an amount', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addItemDinner({ items: [{}, { amount: '20' }, {}] });

  await openEditExpense(dinner.id);

  expect(itemTexts()).toEqual([['', '20.00']]);
});

test('[LEDGER-287.5] keeps an item that has a name and no amount, and none that has an amount of 0 and no name', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addItemDinner({
    items: [{ name: 'Bread' }, { amount: '0' }],
  });

  await openEditExpense(dinner.id);

  expect(itemTexts()).toEqual([['Bread', '']]);
});

test('[LEDGER-287.5] keeps none of the items of an expense saved as Equally', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: EVERYONE,
    items: [{ amount: '30' }],
  });
  await chooseWay('Equally');
  await press('Add');
  await expectFormClosed();
  const dinner = await onlyExpense();

  await openEditExpense(dinner.id);

  expect(rowValue('Split')).toBe('Equally');
  await chooseWay('By item');
  expect(itemCount()).toBe(0);
});

test('[LEDGER-287.5] keeps nothing of how left over was to be split when the items leave nothing over', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: EVERYONE,
    items: [{ amount: '70.01' }],
    leftOver: 'In proportion',
  });
  await addItems(EVERYONE, { amount: '30' });
  await press('Add');
  await expectFormClosed();
  const dinner = await onlyExpense();

  await openEditExpense(dinner.id);
  await fillForm({ amount: '110' });

  expect(leftOver()).toBe('Left over $9.99, Shared equally');
  expect(rowValue('Between')).toBe('Everyone');
});

// What counts as a change

/** Opens the Edit Expense of Dinner stored with Wine alone: 30.01, for you and Casey. */
async function editWineDinner() {
  await startWithGroups(BRISBANE);
  const dinner = await addItemDinner({ items: [WINE] });
  await openEditExpense(dinner.id);
  expect(formButton('Save').disabled).toBe(true);
}

test('[LEDGER-59.6] counts a changed name of an item as a change, and not once it is changed back or differs only in the spaces around it', async () => {
  await editWineDinner();

  await fillItem(1, { name: 'Red wine' });
  expect(formButton('Save').disabled).toBe(false);

  await fillItem(1, { name: 'Wine' });
  expect(formButton('Save').disabled).toBe(true);

  await fillItem(1, { name: ' Wine ' });
  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-59.6] counts a changed amount of an item, or other people sharing it, as a change, and not once it is put back', async () => {
  await editWineDinner();

  await fillItem(1, { amount: '30' });
  expect(formButton('Save').disabled).toBe(false);
  await fillItem(1, { amount: '30.01' });
  expect(formButton('Save').disabled).toBe(true);

  await pressItemPeople(1, 'Casey');
  expect(formButton('Save').disabled).toBe(false);
  await pressItemPeople(1, 'Casey');
  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-59.6] counts other people sharing an item as a change though every share stays what it was', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addItemDinner({
    items: [WINE, { name: 'Bread', for: ['Casey'] }],
  });
  await openEditExpense(dinner.id);
  const shares = resultShares();
  expect(formButton('Save').disabled).toBe(true);

  await pressItemPeople(2, 'Casey');

  expect(itemsFor()).toEqual(['Taylor (You) and Casey', 'Everyone']);
  expect(resultShares()).toEqual(shares);
  expect(formButton('Save').disabled).toBe(false);
});

test("[LEDGER-59.6] counts no change when an item's amount is only written another way", async () => {
  await editWineDinner();

  await fillItem(1, { amount: '３０.０１' });

  expect(formButton('Save').disabled).toBe(true);
  await press('Cancel');
  await expectFormClosed();
  expect(alerts.shown()).toEqual([]);
});

test('[LEDGER-59.6] counts an added item with neither a name nor an amount as no change, and as one once it has a name', async () => {
  await editWineDinner();

  await addItem();
  expect(formButton('Save').disabled).toBe(true);

  await fillItem(2, { name: 'Bread' });
  expect(formButton('Save').disabled).toBe(false);

  await fillItem(2, { name: '' });
  expect(formButton('Save').disabled).toBe(true);
  await press('Cancel');
  await expectFormClosed();
  expect(alerts.shown()).toEqual([]);
});

test('[LEDGER-59.6] counts a removed item as a change', async () => {
  await editWineDinner();

  await removeItem(1);

  expect(formButton('Save').disabled).toBe(false);
  await press('Cancel');
  expect(alerts.shown()).toEqual([DISCARD_CHANGES]);
  expect(formTitle()).toBe('Edit Expense');
});

test("[LEDGER-59.6] counts text that is no amount in an item's amount field as a change, with Save disabled", async () => {
  await editWineDinner();

  await fillItem(1, { amount: '12abc' });

  expect(formButton('Save').disabled).toBe(true);
  await press('Cancel');
  expect(alerts.shown()).toEqual([DISCARD_CHANGES]);
  expect(formTitle()).toBe('Edit Expense');
});

test('[LEDGER-59.6] locks Remove item, the fields and For of an item, Add Item, the Left over row and Between while the expense is saved', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: EVERYONE,
    items: [{ name: 'Wine', amount: '30' }],
  });
  const writes = holdWrites();

  await press('Add');

  expect(isRowDisabled('Split')).toBe(true);
  expect(isDisabled(shownButton('Remove item 1'))).toBe(true);
  expect(itemNameField(1)).toBeDisabled();
  expect(itemAmountField(1)).toBeDisabled();
  expect(isItemForDisabled(1)).toBe(true);
  expect(isDisabled(shownButton('Add Item'))).toBe(true);
  expect(isRowDisabled('Left over')).toBe(true);
  expect(isRowDisabled('Between')).toBe(true);
  await writes.release();
  await settle();
  await expectFormClosed();
});

// Former members

test('[LEDGER-60.6] locks the items, Add Item, the Left over row and Between, with what is stored, when someone in the split was removed, and keeps the shares and the way', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');
  const dinner = await addItemDinner({
    items: [{ name: 'Wine', amount: '30.01', for: [YOU, 'Blake'] }],
  });
  await removeFromGroup('Brisbane', 'Blake');
  await tapTab('Expenses');
  await openEditExpense(dinner.id);

  const expectStored = () => {
    expect(rowValue('Split')).toBe('By item');
    expect(itemTexts()).toEqual([['Wine', '30.01']]);
    expect(itemsFor()).toEqual(['Taylor (You) and Blake']);
    expect(leftOver()).toBe('Left over $70.00, Shared equally');
    expect(rowValue('Between')).toBe('Everyone');
  };
  expectStored();
  expect(isRowDisabled('Split')).toBe(true);
  expect(isDisabled(shownButton('Remove item 1'))).toBe(true);
  expect(itemNameField(1)).toBeDisabled();
  expect(itemAmountField(1)).toBeDisabled();
  expect(isItemForDisabled(1)).toBe(true);
  expect(isDisabled(shownButton('Add Item'))).toBe(true);
  expect(isRowDisabled('Left over')).toBe(true);
  expect(isRowDisabled('Between')).toBe(true);

  await fillForm({ title: 'Supper' });
  await press('Save');
  await expectFormClosed();

  const saved = await onlyExpense();
  expect(saved.title).toBe('Supper');
  expect(saved.shares).toEqual(
    allocation(ids, [
      ['Taylor', 3834],
      ['Casey', 2333],
      ['Blake', 3834],
    ]),
  );
  await openEditExpense(dinner.id);
  expectStored();
});
