import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ActionSheetIOS } from 'react-native';
import {
  DISCARD_CHANGES,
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
import { allowWrites, holdWrites, settle } from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';
import {
  addGroupExpense,
  amountField,
  amountFields,
  amountNoticeText,
  amountText,
  chooseGroup,
  chooseLeftOver,
  choosePayer,
  chooseSharers,
  chooseWay,
  fillAmount,
  fillAmounts,
  fillGroupExpense,
  fillLeftOverPercentages,
  fillPercentage,
  hasRow,
  isRowDisabled,
  leftOver,
  leftOverPercentageField,
  leftOverPercentageFields,
  leftOverPercentageText,
  leftOverSharers,
  listOptions,
  listStaysOpen,
  memberIds,
  openRow,
  percentageFields,
  percentageNoticeText,
  percentageText,
  pressInList,
  pressLeftOverSharers,
  pressSharers,
  removeFromGroup,
  resultLines,
  resultTitle,
  rowValue,
  setSplit,
  splitRow,
  startWithGroups,
  closeList,
  type GroupExpenseInput,
  addItems,
  colorOf,
  percentageNotice,
  textColors,
} from './ledger-group-expense-app';
import { linesIn } from './ledger-expense-list-app';
import type { Database } from '../../src/storage';

// Splitting a group expense By amount (issue 324): an amount field for each person in the
// split, the Left over row with its three ways, who shares what is left over, each person's
// percentage of it, the shares all of that comes to, and what the phone keeps of it. Runs as
// ledger-group-expense-split.test.tsx does: on iOS, on a phone database file of its own, in
// Taipei on 2026-10-30, in a region whose currency is USD, with Taylor saved as your name.
// ledger-group-expense-android.test.tsx checks what Android shows differently.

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

let directory: string;
let file: string;
let alerts: ReturnType<typeof watchAlerts>;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'group-amount-'));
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

/** As newDinner between everyone, split By amount with each of `entries` typed: [name, text]. */
async function newByAmount(...entries: [string, string][]) {
  await newDinner();
  await chooseWay('By amount');
  await fillAmounts(...entries);
}

/** As newDinner between you and Casey, split By amount with `yours` and `caseys` typed. */
async function newByAmountForTwo(yours: string, caseys: string) {
  await newDinner(YOU, 'Casey');
  await chooseWay('By amount');
  await fillAmounts([YOU, yours], ['Casey', caseys]);
}

const EVERYONE = [YOU, 'Casey', 'Blake'];

/**
 * Adds Brisbane's Dinner for 100.01, paid by Casey, split By amount between you, Casey
 * and Blake in that order, with 20 typed for you and 10 for Casey, unless `input` says
 * otherwise.
 */
async function addAmountDinner(input: Partial<GroupExpenseInput> = {}) {
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: EVERYONE,
    amounts: ['20', '10', ''],
    ...input,
  });
  return onlyExpense();
}

/** Adds Brisbane's Dinner for 100.01, paid by Casey: 70.01 for you and 30 for Casey, which leaves nothing over. */
const addFilledDinner = () =>
  addAmountDinner({ sharers: [YOU, 'Casey'], amounts: ['70.01', '30'] });

const amountTexts = (...names: string[]) => names.map(amountText);
const leftOverPercentageTexts = (...names: string[]) =>
  names.map(leftOverPercentageText);

/** The shares the RESULT block shows, top to bottom: the second of each person's three lines. */
const resultShares = () =>
  (resultLines() ?? []).filter((_, index) => index % 3 === 1);

// The Split list and row

test('[LEDGER-282.3] [LEDGER-47.5] lists By amount after By percentage, and the Split row says By amount once it is chosen', async () => {
  await newDinner();
  await openRow('Split');
  expect(listOptions('Split')).toEqual([
    ['Equally', true],
    ['By percentage', false],
    ['By amount', false],
    ['By item', false],
  ]);

  await pressInList('Split', 'By amount');

  expect(rowValue('Split')).toBe('By amount');
  await openRow('Split');
  expect(listOptions('Split')).toEqual([
    ['Equally', false],
    ['By percentage', false],
    ['By amount', true],
    ['By item', false],
  ]);
});

test('[LEDGER-282.3] keeps what each way holds when the way is changed and changed back: the amounts, the way left over is split and its percentages, and the percentages of By percentage', async () => {
  await newByAmount([YOU, '20']);
  await chooseLeftOver('By percentage');
  await fillLeftOverPercentages([YOU, '50'], ['Casey', '30'], ['Blake', '20']);

  await chooseWay('By percentage');
  expect(amountFields()).toEqual([]);
  expect(leftOver()).toBeUndefined();
  expect(EVERYONE.map(percentageText)).toEqual(['', '', '']);
  await fillPercentage(YOU, '100');
  await chooseWay('By amount');

  expect(amountText(YOU)).toBe('20');
  expect(leftOver()).toBe('Left over $80.01, By percentage');
  expect(leftOverPercentageTexts(...EVERYONE)).toEqual(['50', '30', '20']);
  await chooseWay('By percentage');
  expect(percentageText(YOU)).toBe('100');
});

test('[LEDGER-283.2] [LEDGER-285.3] shows no percentage field while the way is By amount, and what was typed in them stops nothing', async () => {
  await newDinner(YOU, 'Casey');
  await chooseWay('By percentage');
  await fillPercentage(YOU, '70');
  await fillPercentage('Casey', 'abc');
  expect(formButton('Add').disabled).toBe(true);

  await chooseWay('By amount');

  expect(percentageFields()).toEqual([]);
  expect(percentageNoticeText()).toBeUndefined();
  expect(formButton('Add').disabled).toBe(false);
});

// The amount fields

test('[LEDGER-291.1] shows no amount field for the people in the split while the way is Equally or By percentage', async () => {
  await newDinner();

  expect(amountFields()).toEqual([]);
  await chooseWay('By percentage');
  expect(amountFields()).toEqual([]);
});

test('[LEDGER-291.1] puts an empty amount field for each person in the split under Split, in their order, hinting 0.00', async () => {
  await newDinner();

  await chooseWay('By amount');

  expect(amountFields()).toEqual([
    'Taylor (You) amount',
    'Casey amount',
    'Blake amount',
  ]);
  expect(amountTexts(...EVERYONE)).toEqual(['', '', '']);
  for (const name of EVERYONE) {
    expect(amountField(name)).toHaveProp('placeholder', '0.00');
    expect(amountField(name)).toHaveProp('keyboardType', 'decimal-pad');
  }
  expect(
    inTreeOrder(
      splitRow('Split'),
      amountField(YOU),
      amountField('Casey'),
      amountField('Blake'),
    ),
  ).toBe(true);
});

test('[LEDGER-291.1] gives an amount field only to the people in the split, not to a payer who is not in it', async () => {
  await newDinner();
  await chooseWay('By amount');

  await pressSharers(YOU);

  expect(rowValue('Paid by')).toBe('Taylor (You)');
  expect(amountFields()).toEqual(['Casey amount', 'Blake amount']);
});

test('[LEDGER-291.1] drops the amount typed for a person taken out of the split, and puts their empty field last when they are chosen again', async () => {
  await newByAmount([YOU, '50'], ['Casey', '30'], ['Blake', '20']);

  await pressSharers(YOU, YOU);

  expect(amountFields()).toEqual([
    'Casey amount',
    'Blake amount',
    'Taylor (You) amount',
  ]);
  expect(amountTexts('Casey', 'Blake', YOU)).toEqual(['30', '20', '']);
});

test('[LEDGER-291.1] drops the amount typed for a person taken out and chosen again while the way is another', async () => {
  await newByAmount([YOU, '50'], ['Casey', '30'], ['Blake', '20']);
  await chooseWay('Equally');

  await pressSharers('Casey', 'Casey');
  await chooseWay('By amount');

  expect(amountFields()).toEqual([
    'Taylor (You) amount',
    'Blake amount',
    'Casey amount',
  ]);
  expect(amountTexts(YOU, 'Blake', 'Casey')).toEqual(['50', '20', '']);
});

test('[LEDGER-291.1] reads full-width digits and a comma in an amount field', async () => {
  await newByAmountForTwo('２０,５', '');

  expect(leftOver()).toBe('Left over $79.51, Shared equally');
});

test.each(['0', '0.0', '0.00', '０'])(
  '[LEDGER-291.1] takes %p in an amount field for 0',
  async (typed) => {
    await newByAmountForTwo(typed, '');

    expect(amountNoticeText()).toBeUndefined();
    expect(leftOver()).toBe('Left over $100.01, Shared equally');
    expect(formButton('Add').disabled).toBe(false);
  },
);

test("[LEDGER-291.1] keeps what the amount fields hold when the form's amount changes", async () => {
  await newByAmount([YOU, '20']);

  await fillForm({ amount: '90' });

  expect(amountText(YOU)).toBe('20');
});

test('[LEDGER-291.1] hints 0 in the amount fields of a currency without decimals', async () => {
  setRegionCurrency('JPY');
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillForm({ amount: '1000', title: 'Dinner' });
  await chooseGroup('Brisbane');

  await chooseWay('By amount');

  for (const name of EVERYONE)
    expect(amountField(name)).toHaveProp('placeholder', '0');
});

// Amounts that add up to more than the form's amount

test('[LEDGER-292.1] says by how much the amounts are over under the last field, shows no Left over row, and disables Add', async () => {
  await newByAmountForTwo('80', '30');

  expect(amountNoticeText()).toBe('The split amounts are $9.99 over.');
  const lines = linesIn(formScreen());
  expect(lines.indexOf('The split amounts are $9.99 over.')).toBeGreaterThan(
    lines.indexOf('Casey'),
  );
  expect(leftOver()).toBeUndefined();
  expect(formButton('Add').disabled).toBe(true);
});

test("[LEDGER-292.1] says nothing and enables Add once the amounts add up to the form's amount, with no Left over row", async () => {
  await newByAmountForTwo('80', '30');

  await fillAmount(YOU, '70.01');

  expect(amountNoticeText()).toBeUndefined();
  expect(leftOver()).toBeUndefined();
  expect(formButton('Add').disabled).toBe(false);
});

test('[LEDGER-292.1] says one amount alone is over by a cent', async () => {
  await newByAmountForTwo('100.02', '');

  expect(amountNoticeText()).toBe('The split amounts are $0.01 over.');
  expect(formButton('Add').disabled).toBe(true);
});

test("[LEDGER-292.1] keeps the amounts typed and says they are over when the form's amount is lowered under them", async () => {
  await newByAmountForTwo('70.01', '30');

  await fillForm({ amount: '90' });

  expect(amountTexts(YOU, 'Casey')).toEqual(['70.01', '30']);
  expect(amountNoticeText()).toBe('The split amounts are $10.01 over.');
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
  '[LEDGER-292.1] disables Add without the sentence or a Left over row while an amount field holds %p',
  async (typed) => {
    await newByAmountForTwo('40', '');
    expect(formButton('Add').disabled).toBe(false);

    await fillAmount('Casey', typed);

    expect(amountNoticeText()).toBeUndefined();
    expect(leftOver()).toBeUndefined();
    expect(formButton('Add').disabled).toBe(true);
  },
);

test.each(['', '0', '12abc'])(
  "[LEDGER-292.1] says nothing about amounts that are over while the form's amount is %p",
  async (amount) => {
    await newByAmountForTwo('80', '30');
    expect(amountNoticeText()).toBe('The split amounts are $9.99 over.');

    await fillForm({ amount });

    expect(amountNoticeText()).toBeUndefined();
    expect(leftOver()).toBeUndefined();
    expect(formButton('Add').disabled).toBe(true);
  },
);

test('[LEDGER-292.1] lets what the amount fields hold stop nothing once the way is Equally', async () => {
  await newByAmountForTwo('80', '12abc');
  expect(formButton('Add').disabled).toBe(true);

  await chooseWay('Equally');

  expect(amountNoticeText()).toBeUndefined();
  expect(formButton('Add').disabled).toBe(false);
});

test('[LEDGER-292.1] disables Save in Edit Expense while the amounts are over', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addFilledDinner();
  await openEditExpense(dinner.id);

  await fillAmount('Casey', '40');

  expect(amountNoticeText()).toBe('The split amounts are $10.00 over.');
  expect(formButton('Save').disabled).toBe(true);
});

test("[LEDGER-292.1] writes by how much the amounts are over in the form's currency", async () => {
  setRegionCurrency('JPY');
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillForm({ amount: '1000', title: 'Dinner' });
  await chooseGroup('Brisbane');
  await chooseSharers(YOU, 'Casey');
  await chooseWay('By amount');

  await fillAmounts([YOU, '800'], ['Casey', '300']);

  expect(amountNoticeText()).toBe('The split amounts are ¥100 over.');
});

// The Left over row

test('[LEDGER-293.2] shows Left over with the whole amount, Shared equally, under the last amount field right after By amount is chosen', async () => {
  await newDinner();

  await chooseWay('By amount');

  expect(leftOver()).toBe('Left over $100.01, Shared equally');
  expect(inTreeOrder(amountField('Blake'), splitRow('Left over'))).toBe(true);
});

test('[LEDGER-293.2] works out what is left over again as amounts are typed', async () => {
  await newByAmount([YOU, '20']);
  expect(leftOver()).toBe('Left over $80.01, Shared equally');

  await fillAmount('Casey', '10');

  expect(leftOver()).toBe('Left over $70.01, Shared equally');
});

test('[LEDGER-293.2] lists Shared equally, By percentage and In proportion, marking Shared equally at first', async () => {
  await newByAmount([YOU, '20'], ['Casey', '10']);

  await openRow('Left over');

  expect(listOptions('Left Over')).toEqual([
    ['Shared equally', true],
    ['By percentage', false],
    ['In proportion', false],
  ]);
});

test('[LEDGER-293.2] chooses the way pressed for what is left over, closes the list, and marks it when the row opens the list again', async () => {
  await newByAmount([YOU, '20'], ['Casey', '10']);
  expect(listStaysOpen('Left Over')).toBe(false);

  await chooseLeftOver('In proportion');

  expect(leftOver()).toBe('Left over $70.01, In proportion');
  await openRow('Left over');
  expect(listOptions('Left Over')).toEqual([
    ['Shared equally', false],
    ['By percentage', false],
    ['In proportion', true],
  ]);
  await closeList('Left Over');
  expect(leftOver()).toBe('Left over $70.01, In proportion');
});

test('[LEDGER-293.2] hides the row while the amounts fill the amount, and brings it back with the way it had', async () => {
  await newByAmount([YOU, '20'], ['Casey', '10']);
  await chooseLeftOver('In proportion');

  await fillAmount('Blake', '70.01');
  expect(leftOver()).toBeUndefined();
  expect(amountNoticeText()).toBeUndefined();
  await fillAmount('Blake', '');

  expect(leftOver()).toBe('Left over $70.01, In proportion');
});

test("[LEDGER-293.2] works out what is left over from the form's new amount, keeping the amounts typed", async () => {
  await newByAmount([YOU, '20'], ['Casey', '10']);
  await chooseLeftOver('In proportion');

  await fillForm({ amount: '90' });

  expect(leftOver()).toBe('Left over $60.00, In proportion');
  expect(amountTexts(YOU, 'Casey')).toEqual(['20', '10']);
});

test("[LEDGER-293.2] shows no Left over row while the form's amount is empty", async () => {
  await newByAmount();

  await fillForm({ amount: '' });

  expect(amountFields()).toHaveLength(3);
  expect(leftOver()).toBeUndefined();
});

test('[LEDGER-293.2] shows neither amount fields nor a Left over row with nobody in the split, and disables Add', async () => {
  await newByAmount();

  await pressSharers(...EVERYONE);

  expect(amountFields()).toEqual([]);
  expect(leftOver()).toBeUndefined();
  expect(formButton('Add').disabled).toBe(true);
});

test('[LEDGER-293.2] writes what is left over of a currency without decimals', async () => {
  setRegionCurrency('JPY');
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillForm({ amount: '1000', title: 'Dinner' });
  await chooseGroup('Brisbane');
  await chooseWay('By amount');

  await fillAmount(YOU, '400');

  expect(leftOver()).toBe('Left over ¥600, Shared equally');
});

test("[LEDGER-293.2] writes what is left over in the expense's currency when the region's is another", async () => {
  setRegionCurrency('JPY');
  const app = await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    amount: '1000',
    payer: 'Casey',
    sharers: EVERYONE,
    amounts: ['400', '', ''],
  });
  const dinner = await onlyExpense();
  setRegionCurrency('USD');
  await restart(app);

  await openEditExpense(dinner.id);

  expect(leftOver()).toBe('Left over ¥600, Shared equally');
});

// Who shares what is left over

test('[LEDGER-294.1] shows Between, Everyone under the Left over row, and lists the people in the split, all marked', async () => {
  await newDinner();

  await chooseWay('By amount');

  expect(rowValue('Between')).toBe('Everyone');
  expect(inTreeOrder(splitRow('Left over'), splitRow('Between'))).toBe(true);
  await openRow('Between');
  expect(listOptions('Shared Between')).toEqual([
    ['Taylor (You)', true],
    ['Casey', true],
    ['Blake', true],
  ]);
});

test('[LEDGER-294.1] takes a person out of those who share what is left over, keeps the list open, and counts the rest on the row', async () => {
  await newByAmount();
  await openRow('Between');

  await pressInList('Shared Between', YOU);

  expect(listStaysOpen('Shared Between')).toBe(true);
  expect(listOptions('Shared Between')).toEqual([
    ['Taylor (You)', false],
    ['Casey', true],
    ['Blake', true],
  ]);
  await closeList('Shared Between');
  expect(rowValue('Between')).toBe('2 people');
});

test('[LEDGER-294.1] says 1 person when one person shares what is left over', async () => {
  await newByAmount();

  await pressLeftOverSharers(YOU, 'Blake');

  expect(rowValue('Between')).toBe('1 person');
  expect(await leftOverSharers()).toEqual(['Casey']);
});

test('[LEDGER-294.1] goes back to everyone when the only person who shares what is left over is taken out', async () => {
  await newByAmount();
  await pressLeftOverSharers(YOU, 'Blake');
  await openRow('Between');

  await pressInList('Shared Between', 'Casey');

  expect(listOptions('Shared Between')).toEqual([
    ['Taylor (You)', true],
    ['Casey', true],
    ['Blake', true],
  ]);
  await closeList('Shared Between');
  expect(rowValue('Between')).toBe('Everyone');
});

test('[LEDGER-294.1] says Everyone again once each person taken out is chosen again', async () => {
  await newByAmount();
  await pressLeftOverSharers(YOU);
  expect(rowValue('Between')).toBe('2 people');

  await pressLeftOverSharers(YOU);

  expect(rowValue('Between')).toBe('Everyone');
  expect(await leftOverSharers()).toEqual(['Taylor (You)', 'Casey', 'Blake']);
});

test('[LEDGER-294.1] lets a person taken out of those who share what is left over share it again once they are taken out of the split and chosen again', async () => {
  await newByAmount();
  await pressLeftOverSharers(YOU);
  expect(rowValue('Between')).toBe('2 people');

  await pressSharers(YOU);
  await pressSharers(YOU);

  expect(rowValue('Between')).toBe('Everyone');
  expect(await leftOverSharers()).toEqual(['Casey', 'Blake', 'Taylor (You)']);
});

test('[LEDGER-294.1] lists the people in the order of the split', async () => {
  await newDinner('Blake', YOU, 'Casey');
  await chooseWay('By amount');

  await openRow('Between');

  expect(listOptions('Shared Between').map(([name]) => name)).toEqual([
    'Blake',
    'Taylor (You)',
    'Casey',
  ]);
});

test('[LEDGER-294.1] lets a person who joins the split share what is left over', async () => {
  await newDinner(YOU, 'Casey');
  await chooseWay('By amount');
  await pressLeftOverSharers(YOU);
  expect(rowValue('Between')).toBe('1 person');

  await pressSharers('Blake');

  expect(rowValue('Between')).toBe('2 people');
  expect(await leftOverSharers()).toEqual(['Casey', 'Blake']);
});

test('[LEDGER-294.1] goes back to everyone when the only person who shares what is left over is taken out of the split', async () => {
  await newByAmount();
  await pressLeftOverSharers(YOU, 'Blake');

  await pressSharers('Casey');

  expect(rowValue('Between')).toBe('Everyone');
  expect(await leftOverSharers()).toEqual(['Taylor (You)', 'Blake']);
});

test('[LEDGER-294.1] shows no Between while what is left over is split another way, and keeps who shares it', async () => {
  await newByAmount();
  await pressLeftOverSharers(YOU);

  await chooseLeftOver('In proportion');
  expect(hasRow('Between')).toBe(false);
  await chooseLeftOver('Shared equally');

  expect(rowValue('Between')).toBe('2 people');
});

// Each person's percentage of what is left over

test('[LEDGER-295.1] puts an empty field for each person under the Left over row once By percentage is chosen for it, hinting 0, with % beside it and no Between', async () => {
  await newByAmount();

  await chooseLeftOver('By percentage');

  expect(leftOver()).toBe('Left over $100.01, By percentage');
  expect(leftOverPercentageFields()).toEqual([
    'Taylor (You) percentage of left over',
    'Casey percentage of left over',
    'Blake percentage of left over',
  ]);
  expect(leftOverPercentageTexts(...EVERYONE)).toEqual(['', '', '']);
  for (const name of EVERYONE) {
    expect(leftOverPercentageField(name)).toHaveProp('placeholder', '0');
    expect(leftOverPercentageField(name)).toHaveProp(
      'keyboardType',
      'number-pad',
    );
  }
  expect(
    inTreeOrder(
      splitRow('Left over'),
      leftOverPercentageField(YOU),
      leftOverPercentageField('Casey'),
      leftOverPercentageField('Blake'),
    ),
  ).toBe(true);
  expect(linesIn(formScreen()).filter((line) => line === '%')).toHaveLength(3);
  expect(hasRow('Between')).toBe(false);
});

test('[LEDGER-295.1] keeps the percentages of what is left over apart from those of By percentage', async () => {
  await newByAmount();
  await chooseLeftOver('By percentage');
  await fillLeftOverPercentages([YOU, '50'], ['Casey', '30'], ['Blake', '20']);

  await chooseWay('By percentage');

  expect(EVERYONE.map(percentageText)).toEqual(['', '', '']);
  expect(leftOverPercentageFields()).toEqual([]);
});

test('[LEDGER-295.1] drops the percentage of what is left over typed for a person taken out of the split, and puts their empty field last when they are chosen again', async () => {
  await newByAmount();
  await chooseLeftOver('By percentage');
  await fillLeftOverPercentages([YOU, '50'], ['Casey', '30'], ['Blake', '20']);

  await pressSharers(YOU, YOU);

  expect(leftOverPercentageFields()).toEqual([
    'Casey percentage of left over',
    'Blake percentage of left over',
    'Taylor (You) percentage of left over',
  ]);
  expect(leftOverPercentageTexts('Casey', 'Blake', YOU)).toEqual([
    '30',
    '20',
    '',
  ]);
});

test('[LEDGER-295.1] keeps the percentages of what is left over while their fields are not shown', async () => {
  await newByAmount();
  await chooseLeftOver('By percentage');
  await fillLeftOverPercentages([YOU, '50'], ['Casey', '30'], ['Blake', '20']);

  await chooseLeftOver('Shared equally');
  expect(leftOverPercentageFields()).toEqual([]);
  await chooseLeftOver('By percentage');

  expect(leftOverPercentageTexts(...EVERYONE)).toEqual(['50', '30', '20']);
});

// Percentages of what is left over that do not add up to 100

/** As newByAmountForTwo with 20 typed for you, and what is left over split by percentage. */
async function newWithLeftOverByPercentage(yours: string, caseys: string) {
  await newByAmountForTwo('20', '');
  await chooseLeftOver('By percentage');
  await fillLeftOverPercentages(
    ...(
      [
        [YOU, yours],
        ['Casey', caseys],
      ] as [string, string][]
    ).filter(([, typed]) => typed !== ''),
  );
}

test('[LEDGER-296.2] says nothing about the percentages of what is left over, and disables Add, right after By percentage is chosen for it', async () => {
  await newWithLeftOverByPercentage('', '');

  expect(percentageNotice()).toBeNull();
  expect(formButton('Add').disabled).toBe(true);
});

test('[LEDGER-296.2] says what the percentages of what is left over add up to under their last field, in the secondary text colour, once one is typed', async () => {
  const colors = await textColors();
  await newWithLeftOverByPercentage('70', '');

  expect(percentageNoticeText()).toBe(
    'The percentages add up to 70%, not 100%.',
  );
  const lines = linesIn(formScreen());
  expect(
    lines.indexOf('The percentages add up to 70%, not 100%.'),
  ).toBeGreaterThan(lines.lastIndexOf('%'));
  expect(colorOf(percentageNotice()!)).toEqual(colors.secondary);
  expect(formButton('Add').disabled).toBe(true);
});

test('[LEDGER-296.2] says what the percentages of what is left over add up to while they fall short, in the secondary text colour, and nothing once they add up to 100', async () => {
  const colors = await textColors();
  await newWithLeftOverByPercentage('70', '20');
  expect(percentageNoticeText()).toBe(
    'The percentages add up to 90%, not 100%.',
  );
  expect(colorOf(percentageNotice()!)).toEqual(colors.secondary);
  expect(formButton('Add').disabled).toBe(true);

  await fillLeftOverPercentages(['Casey', '30']);

  expect(percentageNoticeText()).toBeUndefined();
  expect(formButton('Add').disabled).toBe(false);
});

test('[LEDGER-296.2] says what the percentages of what is left over add up to in red when they go over 100', async () => {
  const colors = await textColors();
  await newWithLeftOverByPercentage('70', '40');

  expect(percentageNoticeText()).toBe(
    'The percentages add up to 110%, not 100%.',
  );
  expect(colorOf(percentageNotice()!)).toEqual(colors.error);
  expect(formButton('Add').disabled).toBe(true);
});

test('[LEDGER-296.2] counts a percentage of what is left over typed By amount as begun once the way is By item', async () => {
  const colors = await textColors();
  await newWithLeftOverByPercentage('70', '');
  await fillLeftOverPercentages([YOU, '']);

  await chooseWay('By item');
  await addItems([YOU, 'Casey'], { amount: '20' });

  expect(percentageNoticeText()).toBe(
    'The percentages add up to 0%, not 100%.',
  );
  expect(colorOf(percentageNotice()!)).toEqual(colors.secondary);
  expect(formButton('Add').disabled).toBe(true);
});

test('[LEDGER-296.2] counts a percentage of what is left over typed as begun after its field leaves with the person: says they add up to 0%', async () => {
  const colors = await textColors();
  await newWithLeftOverByPercentage('', '30');

  await pressSharers('Casey');

  expect(leftOverPercentageFields()).toEqual([
    'Taylor (You) percentage of left over',
  ]);
  expect(leftOverPercentageText(YOU)).toBe('');
  expect(percentageNoticeText()).toBe(
    'The percentages add up to 0%, not 100%.',
  );
  expect(colorOf(percentageNotice()!)).toEqual(colors.secondary);
  expect(formButton('Add').disabled).toBe(true);
});

test('[LEDGER-296.2] counts the percentages of what is left over apart from those of By percentage: says nothing when only those were typed', async () => {
  await newDinner(YOU, 'Casey');
  await chooseWay('By percentage');
  await fillPercentage(YOU, '70');

  await chooseWay('By amount');
  await fillAmounts([YOU, '20']);
  await chooseLeftOver('By percentage');

  expect(leftOverPercentageTexts(YOU, 'Casey')).toEqual(['', '']);
  expect(percentageNotice()).toBeNull();
  expect(formButton('Add').disabled).toBe(true);
});

test.each<[string, () => Promise<void>]>([
  ['another group is chosen', () => chooseGroup('Tokyo')],
  [
    'the switch is turned off and on and the group chosen again',
    async () => {
      await setSplit(false);
      await chooseGroup('Brisbane');
    },
  ],
])(
  '[LEDGER-296.2] says nothing again, and disables Add, once the percentages of what is left over are dropped because %s',
  async (_what, dropThem) => {
    await startWithGroups({ ...BRISBANE, Tokyo: ['Casey'] });
    await tapTab('Expenses');
    await openNewExpense();
    await fillForm({ amount: '100.01', title: 'Dinner' });
    await chooseGroup('Brisbane');
    await chooseWay('By amount');
    await fillAmounts([YOU, '20']);
    await chooseLeftOver('By percentage');
    await fillLeftOverPercentages([YOU, '70']);

    await dropThem();
    await chooseWay('By amount');
    await fillAmounts([YOU, '20']);
    await chooseLeftOver('By percentage');

    expect(leftOverPercentageText(YOU)).toBe('');
    expect(percentageNotice()).toBeNull();
    expect(formButton('Add').disabled).toBe(true);
  },
);

test('[LEDGER-296.2] counts the percentages of what is left over Edit Expense opens with as typed: says what they add up to once someone leaves the split', async () => {
  const colors = await textColors();
  await startWithGroups(BRISBANE);
  const dinner = await addAmountDinner({
    sharers: [YOU, 'Casey'],
    amounts: ['20', ''],
    leftOver: { percentages: ['70', '30'] },
  });
  await openEditExpense(dinner.id);
  expect(percentageNotice()).toBeNull();

  await pressSharers('Casey');

  expect(leftOverPercentageFields()).toEqual([
    'Taylor (You) percentage of left over',
  ]);
  expect(percentageNoticeText()).toBe(
    'The percentages add up to 70%, not 100%.',
  );
  expect(colorOf(percentageNotice()!)).toEqual(colors.secondary);
  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-296.2] counts the percentages of what is left over Edit Expense opens with as typed after every field they were in leaves with its person: says they add up to 0%', async () => {
  const colors = await textColors();
  await startWithGroups(BRISBANE);
  const dinner = await addAmountDinner({
    sharers: [YOU, 'Casey'],
    amounts: ['20', ''],
    leftOver: { percentages: ['70', '30'] },
  });
  await openEditExpense(dinner.id);

  await pressSharers('Blake', YOU, 'Casey');

  expect(leftOverPercentageFields()).toEqual(['Blake percentage of left over']);
  expect(leftOverPercentageText('Blake')).toBe('');
  expect(percentageNoticeText()).toBe(
    'The percentages add up to 0%, not 100%.',
  );
  expect(colorOf(percentageNotice()!)).toEqual(colors.secondary);
  expect(formButton('Save').disabled).toBe(true);
});

test.each(['7.5', '05', '-1', 'abc', '1000'])(
  '[LEDGER-296.2] disables Add without the sentence while a field for a percentage of what is left over holds %p',
  async (typed) => {
    await newWithLeftOverByPercentage('70', '30');
    expect(formButton('Add').disabled).toBe(false);

    await fillLeftOverPercentages(['Casey', typed]);

    expect(percentageNoticeText()).toBeUndefined();
    expect(formButton('Add').disabled).toBe(true);
  },
);

test('[LEDGER-296.2] lets the percentages of what is left over stop nothing once the amounts leave nothing over', async () => {
  await newWithLeftOverByPercentage('70', 'abc');
  expect(formButton('Add').disabled).toBe(true);

  await fillAmount('Casey', '80.01');

  expect(leftOver()).toBeUndefined();
  expect(leftOverPercentageFields()).toEqual([]);
  expect(percentageNoticeText()).toBeUndefined();
  expect(formButton('Add').disabled).toBe(false);
});

test('[LEDGER-296.2] lets the percentages of what is left over stop nothing once it is split another way', async () => {
  await newWithLeftOverByPercentage('70', '20');
  expect(formButton('Add').disabled).toBe(true);

  await chooseLeftOver('Shared equally');

  expect(percentageNoticeText()).toBeUndefined();
  expect(formButton('Add').disabled).toBe(false);
});

// The shares

test('[LEDGER-284.5] gives each person their amount and an equal part of what is left over, the odd cents to the first in the split', async () => {
  await newByAmount([YOU, '20.01']);

  expect(leftOver()).toBe('Left over $80.00, Shared equally');
  expect(resultShares()).toEqual(['$46.68', '$26.67', '$26.66']);
});

test('[LEDGER-284.5] gives the odd cents of what is left over to the first in the split, not the first of the group', async () => {
  await newDinner('Blake', YOU, 'Casey');
  await chooseWay('By amount');

  await fillAmounts([YOU, '20.01']);

  expect(leftOver()).toBe('Left over $80.00, Shared equally');
  expect(resultShares()).toEqual(['$26.67', '$46.68', '$26.66']);
});

test('[LEDGER-284.5] gives the odd unit of what is left over in proportion to the first in the split when the amounts are the same', async () => {
  setRegionCurrency('JPY');
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillForm({ amount: '201', title: 'Dinner' });
  await chooseGroup('Brisbane');
  await chooseSharers('Casey', YOU);
  await chooseWay('By amount');
  await fillAmounts(['Casey', '100'], [YOU, '100']);

  await chooseLeftOver('In proportion');

  expect(leftOver()).toBe('Left over ¥1, In proportion');
  expect(resultShares()).toEqual(['¥101', '¥100']);
});

test('[LEDGER-284.5] splits By amount as Equally does while no amount is typed', async () => {
  await newByAmount();

  expect(resultShares()).toEqual(['$33.34', '$33.34', '$33.33']);
});

test('[LEDGER-284.5] shares what is left over only between the people chosen for it', async () => {
  await newByAmount([YOU, '20']);

  await pressLeftOverSharers(YOU);

  expect(resultShares()).toEqual(['$20.00', '$40.01', '$40.00']);
});

test('[LEDGER-284.5] splits what is left over by percentage, the odd cent to the largest remainder', async () => {
  await newByAmountForTwo('98.90', '');
  await chooseLeftOver('By percentage');

  await fillLeftOverPercentages([YOU, '55'], ['Casey', '45']);

  expect(leftOver()).toBe('Left over $1.11, By percentage');
  expect(resultShares()).toEqual(['$99.51', '$0.50']);
});

test("[LEDGER-284.5] splits what is left over in proportion to each person's amount, the odd cent to the largest remainder, and nothing to a person without an amount", async () => {
  await newByAmount([YOU, '20'], ['Casey', '10']);

  await chooseLeftOver('In proportion');

  expect(resultShares()).toEqual(['$66.67', '$33.34', '$0.00']);
});

test('[LEDGER-284.5] splits what is left over equally when In proportion is chosen with no amount typed', async () => {
  await newByAmount([YOU, '20'], ['Casey', '10']);
  await chooseLeftOver('In proportion');

  await fillAmounts([YOU, ''], ['Casey', '']);

  expect(leftOver()).toBe('Left over $100.01, In proportion');
  expect(resultShares()).toEqual(['$33.34', '$33.34', '$33.33']);
});

test('[LEDGER-284.5] counts an amount of 0 as an empty field', async () => {
  await newByAmount([YOU, '20'], ['Casey', '10'], ['Blake', '0']);

  await chooseLeftOver('In proportion');

  expect(resultShares()).toEqual(['$66.67', '$33.34', '$0.00']);
});

test("[LEDGER-284.5] gives each person just their amount when the amounts add up to the form's amount", async () => {
  await newByAmountForTwo('70.01', '30');

  expect(leftOver()).toBeUndefined();
  expect(resultShares()).toEqual(['$70.01', '$30.00']);
});

test("[LEDGER-284.5] works the shares out again from the form's new amount, with the amounts typed", async () => {
  await newByAmount([YOU, '20'], ['Casey', '10']);
  await chooseLeftOver('In proportion');

  await fillForm({ amount: '90' });

  expect(amountTexts(YOU, 'Casey')).toEqual(['20', '10']);
  expect(leftOver()).toBe('Left over $60.00, In proportion');
  expect(resultShares()).toEqual(['$60.00', '$30.00', '$0.00']);
});

test('[LEDGER-284.5] splits an amount of a currency without decimals By amount, in proportion', async () => {
  setRegionCurrency('JPY');
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillForm({ amount: '1000', title: 'Dinner' });
  await chooseGroup('Brisbane');
  await chooseWay('By amount');
  await fillAmounts([YOU, '200'], ['Casey', '100']);

  await chooseLeftOver('In proportion');

  expect(leftOver()).toBe('Left over ¥700, In proportion');
  expect(resultShares()).toEqual(['¥667', '¥333', '¥0']);
});

// RESULT

test('[LEDGER-286.3] shows RESULT under the Left over row for a split By amount', async () => {
  await newByAmount([YOU, '20'], ['Casey', '10']);
  await choosePayer('Casey');

  await chooseLeftOver('In proportion');

  expect(resultLines()).toEqual([
    'Taylor (You)',
    '$66.67',
    'Owes $66.67',
    'Casey',
    '$33.34',
    'Is Owed $66.67',
    'Blake',
    '$0.00',
    'Settled up',
  ]);
  expect(inTreeOrder(splitRow('Left over'), resultTitle()!)).toBe(true);
});

test('[LEDGER-286.3] shows no RESULT while a split By amount cannot be worked out', async () => {
  await newByAmount([YOU, '120']);
  expect(resultTitle()).toBeNull();

  await fillAmount(YOU, '12abc');
  expect(resultTitle()).toBeNull();

  await fillAmount(YOU, '20');
  expect(resultTitle()).not.toBeNull();
  await chooseLeftOver('By percentage');
  await fillLeftOverPercentages([YOU, '70'], ['Casey', '20']);
  expect(resultTitle()).toBeNull();
});

// Another group, and the switch

test('[LEDGER-50.5] goes back to Equally with empty amount fields, Left over shared equally between everyone and empty percentages of it when another group is chosen', async () => {
  await startWithGroups({ ...BRISBANE, Tokyo: ['Casey'] });
  await openNewExpense();
  await fillForm({ amount: '100.01', title: 'Dinner' });
  await chooseGroup('Brisbane');
  await chooseWay('By amount');
  await fillAmount('Casey', '10');
  await chooseLeftOver('By percentage');
  await fillLeftOverPercentages(['Casey', '100']);

  await chooseGroup('Tokyo');

  expect(rowValue('Split')).toBe('Equally');
  await chooseWay('By amount');
  expect(amountTexts(YOU, 'Casey')).toEqual(['', '']);
  expect(leftOver()).toBe('Left over $100.01, Shared equally');
  expect(rowValue('Between')).toBe('Everyone');
  await chooseLeftOver('By percentage');
  expect(leftOverPercentageTexts(YOU, 'Casey')).toEqual(['', '']);
});

test.each<[string, () => Promise<void>]>([
  [
    'Tokyo is chosen and then Brisbane again',
    async () => {
      await chooseGroup('Tokyo');
      await chooseGroup('Brisbane');
    },
  ],
  [
    'the switch is turned off and on and Brisbane chosen again',
    async () => {
      await setSplit(false);
      await chooseGroup('Brisbane');
    },
  ],
])(
  '[LEDGER-50.5] drops the amounts and the percentages of what is left over when %s',
  async (_what, leaveAndComeBack) => {
    await startWithGroups({ ...BRISBANE, Tokyo: ['Casey'] });
    await openNewExpense();
    await fillForm({ amount: '100.01', title: 'Dinner' });
    await chooseGroup('Brisbane');
    await chooseWay('By amount');
    await fillAmount('Casey', '10');
    await chooseLeftOver('By percentage');
    await fillLeftOverPercentages(['Casey', '100']);

    await leaveAndComeBack();

    expect(rowValue('Split')).toBe('Equally');
    await chooseWay('By amount');
    expect(amountTexts(...EVERYONE)).toEqual(['', '', '']);
    expect(leftOver()).toBe('Left over $100.01, Shared equally');
    await chooseLeftOver('By percentage');
    expect(leftOverPercentageTexts(...EVERYONE)).toEqual(['', '', '']);
  },
);

test('[LEDGER-50.5] keeps the amounts, the way and who shares what is left over when the same group is chosen again', async () => {
  await newByAmount(['Casey', '10']);
  await pressLeftOverSharers('Blake');

  await chooseGroup('Brisbane');

  expect(rowValue('Split')).toBe('By amount');
  expect(amountText('Casey')).toBe('10');
  expect(leftOver()).toBe('Left over $90.01, Shared equally');
  expect(rowValue('Between')).toBe('2 people');
});

// Add

test('[LEDGER-54.3] stores each share as the amount typed and an equal part of what is left over', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');

  const dinner = await addAmountDinner({ amounts: ['20.01', '', ''] });

  expect(dinner.payments).toEqual(allocation(ids, [['Casey', 10001]]));
  expect(dinner.shares).toEqual(
    allocation(ids, [
      ['Taylor', 4668],
      ['Casey', 2667],
      ['Blake', 2666],
    ]),
  );
});

test('[LEDGER-54.3] stores the shares of what is left over in proportion, and a share of 0 for a person who gets nothing', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');

  const dinner = await addAmountDinner({ leftOver: 'In proportion' });

  expect(dinner.shares).toEqual(
    allocation(ids, [
      ['Taylor', 6667],
      ['Casey', 3334],
      ['Blake', 0],
    ]),
  );
});

test("[LEDGER-54.3] stores the amounts typed as the shares when they add up to the form's amount", async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');

  const dinner = await addFilledDinner();

  expect(dinner.shares).toEqual(
    allocation(ids, [
      ['Taylor', 7001],
      ['Casey', 3000],
    ]),
  );
});

// Edit Expense

test('[LEDGER-55.5] opens an expense split By amount with the stored amounts and the way left over was split, Save disabled, and the fields of By percentage empty', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addAmountDinner({ leftOver: 'In proportion' });

  await openEditExpense(dinner.id);

  expect(rowValue('Split between')).toBe('Everyone');
  expect(rowValue('Split')).toBe('By amount');
  expect(amountTexts(...EVERYONE)).toEqual(['20.00', '10.00', '']);
  expect(leftOver()).toBe('Left over $70.01, In proportion');
  expect(hasRow('Between')).toBe(false);
  expect(formButton('Save').disabled).toBe(true);
  await chooseWay('By percentage');
  expect(EVERYONE.map(percentageText)).toEqual(['', '', '']);
});

test('[LEDGER-55.5] opens an expense whose left over was shared by some with those people marked', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addAmountDinner({
    amounts: ['20', '', ''],
    leftOver: { between: ['Casey', 'Blake'] },
  });

  await openEditExpense(dinner.id);

  expect(leftOver()).toBe('Left over $80.01, Shared equally');
  expect(rowValue('Between')).toBe('2 people');
  expect(formButton('Save').disabled).toBe(true);
  expect(await leftOverSharers()).toEqual(['Casey', 'Blake']);
});

test('[LEDGER-55.5] opens an expense whose left over was split by percentage with the stored percentages, 0 as 0', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addAmountDinner({
    amounts: ['20', '', ''],
    leftOver: { percentages: ['100', '', ''] },
  });

  await openEditExpense(dinner.id);

  expect(leftOver()).toBe('Left over $80.01, By percentage');
  expect(leftOverPercentageTexts(...EVERYONE)).toEqual(['100', '0', '0']);
  expect(percentageNoticeText()).toBeUndefined();
  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-55.5] opens an expense whose amounts left nothing over with no Left over row, and shares what a larger amount leaves equally between everyone', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addFilledDinner();

  await openEditExpense(dinner.id);

  expect(amountTexts(YOU, 'Casey')).toEqual(['70.01', '30.00']);
  expect(leftOver()).toBeUndefined();
  expect(formButton('Save').disabled).toBe(true);
  await fillForm({ amount: '110' });
  expect(leftOver()).toBe('Left over $9.99, Shared equally');
  expect(rowValue('Between')).toBe('Everyone');
});

// Save

test('[LEDGER-56.8] [LEDGER-287.4] changes an expense split evenly to By amount', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
  });
  const dinner = await onlyExpense();
  await openEditExpense(dinner.id);
  await chooseWay('By amount');
  expect(amountTexts(YOU, 'Casey')).toEqual(['', '']);
  expect(resultShares()).toEqual(['$50.01', '$50.00']);

  await fillAmount(YOU, '20.01');
  await press('Save');
  await expectFormClosed();

  expect((await onlyExpense()).shares).toEqual(
    allocation(ids, [
      ['Taylor', 6001],
      ['Casey', 4000],
    ]),
  );
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By amount');
  expect(amountTexts(YOU, 'Casey')).toEqual(['20.01', '']);
  expect(leftOver()).toBe('Left over $80.00, Shared equally');
});

test('[LEDGER-56.8] works the shares of an expense split By amount out again when only its amount changes, with the stored amounts', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');
  const dinner = await addAmountDinner({ leftOver: 'In proportion' });
  await openEditExpense(dinner.id);

  await fillForm({ amount: '90' });
  await press('Save');
  await expectFormClosed();

  expect((await onlyExpense()).shares).toEqual(
    allocation(ids, [
      ['Taylor', 6000],
      ['Casey', 3000],
      ['Blake', 0],
    ]),
  );
  await openEditExpense(dinner.id);
  expect(amountTexts(...EVERYONE)).toEqual(['20.00', '10.00', '']);
  expect(leftOver()).toBe('Left over $60.00, In proportion');
});

// What the phone keeps of the way

test('[LEDGER-287.4] keeps the amounts, the way left over is split and who shares it when the app starts again', async () => {
  const app = await startWithGroups(BRISBANE);
  const dinner = await addAmountDinner({
    leftOver: { between: ['Casey', 'Blake'] },
  });

  await restart(app);
  await openEditExpense(dinner.id);

  expect(rowValue('Split')).toBe('By amount');
  expect(amountTexts(...EVERYONE)).toEqual(['20.00', '10.00', '']);
  expect(leftOver()).toBe('Left over $70.01, Shared equally');
  expect(rowValue('Between')).toBe('2 people');
  expect(await leftOverSharers()).toEqual(['Casey', 'Blake']);
});

test('[LEDGER-287.4] keeps only the way chosen for what is left over: not who shared it, nor its percentages', async () => {
  await newByAmount([YOU, '20']);
  await pressLeftOverSharers('Blake');
  await chooseLeftOver('By percentage');
  await fillLeftOverPercentages([YOU, '50'], ['Casey', '30'], ['Blake', '20']);
  await chooseLeftOver('In proportion');
  await press('Add');
  await expectFormClosed();

  await openEditExpense((await onlyExpense()).id);

  expect(leftOver()).toBe('Left over $80.01, In proportion');
  await chooseLeftOver('Shared equally');
  expect(rowValue('Between')).toBe('Everyone');
  await chooseLeftOver('By percentage');
  expect(leftOverPercentageTexts(...EVERYONE)).toEqual(['', '', '']);
});

test('[LEDGER-287.4] keeps nothing of how left over was to be split when the amounts leave nothing over', async () => {
  await newByAmountForTwo('70.01', '');
  await chooseLeftOver('In proportion');
  await fillAmount('Casey', '30');
  await press('Add');
  await expectFormClosed();

  await openEditExpense((await onlyExpense()).id);
  await fillForm({ amount: '110' });

  expect(leftOver()).toBe('Left over $9.99, Shared equally');
  expect(rowValue('Between')).toBe('Everyone');
});

test('[LEDGER-287.4] keeps no amount for a person whose field held 0', async () => {
  await newByAmountForTwo('20', '0');
  await press('Add');
  await expectFormClosed();

  await openEditExpense((await onlyExpense()).id);

  expect(amountTexts(YOU, 'Casey')).toEqual(['20.00', '']);
});

test('[LEDGER-287.4] keeps none of the amounts typed for an expense saved as Equally', async () => {
  await newByAmountForTwo('20', '10');
  await chooseWay('Equally');
  await press('Add');
  await expectFormClosed();

  await openEditExpense((await onlyExpense()).id);

  expect(rowValue('Split')).toBe('Equally');
  await chooseWay('By amount');
  expect(amountTexts(YOU, 'Casey')).toEqual(['', '']);
});

// What counts as a change

test('[LEDGER-59.5] counts a changed amount of a person as a change, and not once it is changed back', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addAmountDinner();
  await openEditExpense(dinner.id);
  expect(formButton('Save').disabled).toBe(true);

  await fillAmount('Casey', '15');
  expect(formButton('Save').disabled).toBe(false);

  await fillAmount('Casey', '10');
  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-59.5] counts no change when an amount is only written another way, or 0 is typed in an empty field', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addAmountDinner();
  await openEditExpense(dinner.id);

  await fillAmounts([YOU, '20'], ['Blake', '0']);

  expect(formButton('Save').disabled).toBe(true);
  await press('Cancel');
  await expectFormClosed();
  expect(alerts.shown()).toEqual([]);
});

test('[LEDGER-59.5] counts the people in the split chosen again in another order as no change', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addAmountDinner({
    amount: '60.00',
    amounts: ['', '', ''],
  });
  await openEditExpense(dinner.id);

  await pressSharers(YOU);
  await pressSharers(YOU);

  expect(resultShares()).toEqual(['$20.00', '$20.00', '$20.00']);
  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-59.5] counts another way to split what is left over, or other people sharing it, as a change', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addAmountDinner();
  await openEditExpense(dinner.id);

  await chooseLeftOver('In proportion');
  expect(formButton('Save').disabled).toBe(false);
  await chooseLeftOver('Shared equally');
  expect(formButton('Save').disabled).toBe(true);

  await pressLeftOverSharers('Blake');
  expect(formButton('Save').disabled).toBe(false);
  await pressLeftOverSharers('Blake');
  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-59.5] counts what a way not chosen for what is left over still holds as no change', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addAmountDinner();
  await openEditExpense(dinner.id);

  await chooseLeftOver('By percentage');
  await fillLeftOverPercentages([YOU, '100']);
  expect(formButton('Save').disabled).toBe(false);

  await chooseLeftOver('Shared equally');
  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-59.5] counts text that is no amount in an amount field as a change, with Save disabled', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addAmountDinner();
  await openEditExpense(dinner.id);

  await fillAmount('Blake', '12abc');

  expect(formButton('Save').disabled).toBe(true);
  await press('Cancel');
  expect(alerts.shown()).toEqual([DISCARD_CHANGES]);
  expect(formTitle()).toBe('Edit Expense');
});

test('[LEDGER-59.5] locks the amount fields, the Left over row and Between while the expense is saved', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: EVERYONE,
    amounts: ['20', '10', ''],
  });
  const writes = holdWrites();

  await press('Add');

  expect(isRowDisabled('Split')).toBe(true);
  for (const name of EVERYONE) expect(amountField(name)).toBeDisabled();
  expect(isRowDisabled('Left over')).toBe(true);
  expect(isRowDisabled('Between')).toBe(true);
  await writes.release();
  await settle();
  await expectFormClosed();
});

test('[LEDGER-59.5] locks the fields for the percentages of what is left over while the expense is saved', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: EVERYONE,
    amounts: ['20', '10', ''],
    leftOver: { percentages: ['50', '30', '20'] },
  });
  const writes = holdWrites();

  await press('Add');

  expect(isRowDisabled('Left over')).toBe(true);
  for (const name of EVERYONE)
    expect(leftOverPercentageField(name)).toBeDisabled();
  await writes.release();
  await settle();
  await expectFormClosed();
});

// Former members

test('[LEDGER-60.6] locks the amount fields, the Left over row and Between, with what is stored, when someone in the split was removed, and keeps the shares and the way', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');
  const dinner = await addAmountDinner({
    amounts: ['20', '', '5'],
    leftOver: { between: ['Casey', 'Blake'] },
  });
  await removeFromGroup('Brisbane', 'Blake');
  await tapTab('Expenses');
  await openEditExpense(dinner.id);

  expect(rowValue('Split')).toBe('By amount');
  expect(isRowDisabled('Split')).toBe(true);
  expect(amountTexts(...EVERYONE)).toEqual(['20.00', '', '5.00']);
  for (const name of EVERYONE) expect(amountField(name)).toBeDisabled();
  expect(leftOver()).toBe('Left over $75.01, Shared equally');
  expect(isRowDisabled('Left over')).toBe(true);
  expect(rowValue('Between')).toBe('2 people');
  expect(isRowDisabled('Between')).toBe(true);

  await fillForm({ title: 'Supper' });
  await press('Save');
  await expectFormClosed();

  const saved = await onlyExpense();
  expect(saved.title).toBe('Supper');
  expect(saved.shares).toEqual(
    allocation(ids, [
      ['Taylor', 2000],
      ['Casey', 3751],
      ['Blake', 4250],
    ]),
  );
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By amount');
  expect(amountTexts(...EVERYONE)).toEqual(['20.00', '', '5.00']);
  expect(leftOver()).toBe('Left over $75.01, Shared equally');
  expect(rowValue('Between')).toBe('2 people');
});

test('[LEDGER-60.6] locks the fields for the percentages of what is left over, with the stored percentages, when someone in the split was removed', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addAmountDinner({
    amounts: ['20', '', ''],
    leftOver: { percentages: ['50', '30', '20'] },
  });
  await removeFromGroup('Brisbane', 'Blake');
  await tapTab('Expenses');

  await openEditExpense(dinner.id);

  expect(leftOver()).toBe('Left over $80.01, By percentage');
  expect(isRowDisabled('Left over')).toBe(true);
  expect(leftOverPercentageTexts(...EVERYONE)).toEqual(['50', '30', '20']);
  for (const name of EVERYONE)
    expect(leftOverPercentageField(name)).toBeDisabled();
});
