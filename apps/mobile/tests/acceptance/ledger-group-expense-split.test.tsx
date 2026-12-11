import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ActionSheetIOS } from 'react-native';
import {
  DISCARD_CHANGES,
  addExpense,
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
  chooseGroup,
  choosePayer,
  choosePayers,
  chooseSharers,
  chooseWay,
  colorOf,
  fillGroupExpense,
  fillPaid,
  fillPercentage,
  fillPercentages,
  isRowDisabled,
  listOptions,
  listStaysOpen,
  memberIds,
  openRow,
  paidNoticeText,
  paidText,
  percentageField,
  percentageFields,
  percentageNotice,
  percentageNoticeText,
  percentageText,
  pressPayers,
  pressSharers,
  removeFromGroup,
  resultLines,
  resultTitle,
  rowValue,
  setSplit,
  splitRow,
  startWithGroups,
  textColors,
} from './ledger-group-expense-app';
import { linesIn } from './ledger-expense-list-app';
import type { Database } from '../../src/storage';

// How a group expense is split (issue 323): the Split row and its two ways, the
// percentage field of each person in the split, the shares they come to, the RESULT
// block at the bottom of the form, and what the phone keeps of the way. Runs on iOS, as
// ledger-group-expense-form.test.tsx does, on a phone database file of its own, in
// Taipei on 2026-10-30, in a region whose currency is USD, with Taylor saved as your
// name. ledger-group-expense-android.test.tsx checks what Android shows differently.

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
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'group-split-'));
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

/** As newDinner between you and Casey, split by percentage with `yours` and `caseys` typed. */
async function newDinnerByPercentage(yours: string, caseys: string) {
  await newDinner(YOU, 'Casey');
  await chooseWay('By percentage');
  await fillPercentages([YOU, yours], ['Casey', caseys]);
}

/**
 * Adds Brisbane's Dinner for 100.01, paid by Casey, split by percentage between you
 * and Casey in that order: 70 and 30 unless `percentages` says otherwise, '' typing
 * nothing.
 */
async function addPercentDinner(percentages: string[] = ['70', '30']) {
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    percentages,
  });
  return onlyExpense();
}

/** What the percentage fields hold for each of `names` in order. */
const percentageTexts = (...names: string[]) => names.map(percentageText);

/** The shares the RESULT block shows, top to bottom: the second of each person's three lines. */
const resultShares = () =>
  (resultLines() ?? []).filter((_, index) => index % 3 === 1);

// The Split list

test('[LEDGER-282.3] lists Equally, By percentage, By amount and By item, marking Equally at first', async () => {
  await newDinner();

  await openRow('Split');

  expect(listOptions('Split')).toEqual([
    ['Equally', true],
    ['By percentage', false],
    ['By amount', false],
    ['By item', false],
  ]);
});

test('[LEDGER-282.3] chooses the way pressed, closes the list, and marks it when Split opens the list again', async () => {
  await newDinner();
  expect(listStaysOpen('Split')).toBe(false);

  await chooseWay('By percentage');

  expect(rowValue('Split')).toBe('By percentage');
  await openRow('Split');
  expect(listOptions('Split')).toEqual([
    ['Equally', false],
    ['By percentage', true],
    ['By amount', false],
    ['By item', false],
  ]);
});

test('[LEDGER-282.3] keeps what was typed for each person, the payers and the split when the way is changed and changed back', async () => {
  await newDinnerByPercentage('70', '30');
  await pressPayers('Casey');
  await fillPaid('Casey', '60');

  await chooseWay('Equally');
  expect(percentageFields()).toEqual([]);
  await chooseWay('By percentage');

  expect(percentageTexts(YOU, 'Casey')).toEqual(['70', '30']);
  expect(rowValue('Paid by')).toBe('Taylor (You) and Casey');
  expect(paidText('Casey')).toBe('60');
  expect(rowValue('Split between')).toBe('2 people');
});

// The percentage fields

test('[LEDGER-283.2] shows no percentage field while the way is Equally', async () => {
  await newDinner();

  expect(rowValue('Split')).toBe('Equally');
  expect(percentageFields()).toEqual([]);
  expect(linesIn(formScreen())).not.toContain('%');
});

test('[LEDGER-283.2] puts an empty percentage field for each person in the split under Split, in their order, hinting 0, with % beside it', async () => {
  await newDinner();

  await chooseWay('By percentage');

  expect(percentageFields()).toEqual([
    'Taylor (You) percentage',
    'Casey percentage',
    'Blake percentage',
  ]);
  expect(percentageTexts(YOU, 'Casey', 'Blake')).toEqual(['', '', '']);
  for (const name of [YOU, 'Casey', 'Blake']) {
    expect(percentageField(name)).toHaveProp('placeholder', '0');
    expect(percentageField(name)).toHaveProp('keyboardType', 'number-pad');
  }
  expect(
    inTreeOrder(
      splitRow('Split'),
      percentageField(YOU),
      percentageField('Casey'),
      percentageField('Blake'),
    ),
  ).toBe(true);
  expect(linesIn(formScreen()).filter((line) => line === '%')).toHaveLength(3);
});

test('[LEDGER-283.2] gives a field only to the people in the split, not to a payer who is not in it', async () => {
  await newDinner();
  await chooseWay('By percentage');

  await pressSharers(YOU);

  expect(rowValue('Paid by')).toBe('Taylor (You)');
  expect(percentageFields()).toEqual(['Casey percentage', 'Blake percentage']);
});

test('[LEDGER-283.2] drops what was typed for a person taken out of the split, and puts their empty field last when they are chosen again', async () => {
  await newDinner();
  await chooseWay('By percentage');
  await fillPercentages([YOU, '50'], ['Casey', '30'], ['Blake', '20']);

  await pressSharers(YOU, YOU);

  expect(percentageFields()).toEqual([
    'Casey percentage',
    'Blake percentage',
    'Taylor (You) percentage',
  ]);
  expect(percentageTexts('Casey', 'Blake', YOU)).toEqual(['30', '20', '']);
});

test('[LEDGER-283.2] drops what was typed for a person taken out and chosen again while the way is Equally', async () => {
  await newDinner();
  await chooseWay('By percentage');
  await fillPercentages([YOU, '50'], ['Casey', '30'], ['Blake', '20']);
  await chooseWay('Equally');

  await pressSharers('Casey', 'Casey');
  await chooseWay('By percentage');

  expect(percentageFields()).toEqual([
    'Taylor (You) percentage',
    'Blake percentage',
    'Casey percentage',
  ]);
  expect(percentageTexts(YOU, 'Blake', 'Casey')).toEqual(['50', '20', '']);
});

test('[LEDGER-283.2] [LEDGER-54.3] reads full-width digits as a percentage', async () => {
  await newDinnerByPercentage('７０', '30');
  const ids = await memberIds(file, 'Brisbane');

  expect(percentageNotice()).toBeNull();
  await press('Add');
  await expectFormClosed();

  expect((await onlyExpense()).shares).toEqual(
    allocation(ids, [
      ['Taylor', 7001],
      ['Casey', 3000],
    ]),
  );
});

test.each(['0', ''])(
  '[LEDGER-283.2] takes %p in a percentage field for 0',
  async (typed) => {
    await newDinnerByPercentage('100', typed);

    expect(percentageNotice()).toBeNull();
    expect(formButton('Add').disabled).toBe(false);
    expect(resultShares()).toEqual(['$100.01', '$0.00']);
  },
);

// What each person's share is

test('[LEDGER-284.5] splits the amount evenly in the order of the split while the way is Equally', async () => {
  await newDinner();

  expect(resultShares()).toEqual(['$33.34', '$33.34', '$33.33']);
});

test('[LEDGER-284.5] splits the amount by the percentages typed', async () => {
  await newDinnerByPercentage('70', '30');

  expect(resultShares()).toEqual(['$70.01', '$30.00']);
});

test('[LEDGER-284.5] gives the cent left over to the largest remainder: neither the first person nor the largest percentage', async () => {
  await newDinner(YOU, 'Casey');
  await fillForm({ amount: '1.11' });
  await chooseWay('By percentage');

  await fillPercentages([YOU, '55'], ['Casey', '45']);

  expect(resultShares()).toEqual(['$0.61', '$0.50']);
});

test('[LEDGER-284.5] keeps the percentages typed and works the shares out again when the amount changes', async () => {
  await newDinnerByPercentage('70', '30');

  await fillForm({ amount: '90' });

  expect(percentageTexts(YOU, 'Casey')).toEqual(['70', '30']);
  expect(resultShares()).toEqual(['$63.00', '$27.00']);
});

test('[LEDGER-284.5] splits an amount of a currency without decimals by percentage', async () => {
  setRegionCurrency('JPY');
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillForm({ amount: '1000', title: 'Dinner' });
  await chooseGroup('Brisbane');
  await chooseWay('By percentage');

  await fillPercentages([YOU, '33'], ['Casey', '33'], ['Blake', '34']);

  expect(resultShares()).toEqual(['¥330', '¥330', '¥340']);
});

// Percentages that do not add up to 100

test('[LEDGER-285.3] says nothing about the percentages, and disables Add, right after By percentage is chosen', async () => {
  await newDinner(YOU, 'Casey');
  expect(formButton('Add').disabled).toBe(false);

  await chooseWay('By percentage');

  expect(percentageNotice()).toBeNull();
  expect(formButton('Add').disabled).toBe(true);
});

test('[LEDGER-285.3] says what the percentages add up to under the last field, in the secondary text colour, once one is typed', async () => {
  const colors = await textColors();
  await newDinner(YOU, 'Casey');
  await chooseWay('By percentage');

  await fillPercentage(YOU, '70');

  expect(percentageNoticeText()).toBe(
    'The percentages add up to 70%, not 100%.',
  );
  expect(inTreeOrder(percentageField('Casey'), percentageNotice()!)).toBe(true);
  expect(colorOf(percentageNotice()!)).toEqual(colors.secondary);
  expect(formButton('Add').disabled).toBe(true);
});

test('[LEDGER-285.3] says the percentages add up to 0% once what was typed is cleared again', async () => {
  const colors = await textColors();
  await newDinner(YOU, 'Casey');
  await chooseWay('By percentage');

  await fillPercentage(YOU, '70');
  await fillPercentage(YOU, '');

  expect(percentageNoticeText()).toBe(
    'The percentages add up to 0%, not 100%.',
  );
  expect(colorOf(percentageNotice()!)).toEqual(colors.secondary);
  expect(formButton('Add').disabled).toBe(true);
});

test('[LEDGER-285.3] still says nothing when someone joins the split before a percentage is typed', async () => {
  await newDinner(YOU, 'Casey');
  await chooseWay('By percentage');

  await pressSharers('Blake');

  expect(percentageFields()).toEqual([
    'Taylor (You) percentage',
    'Casey percentage',
    'Blake percentage',
  ]);
  expect(percentageNotice()).toBeNull();
  expect(formButton('Add').disabled).toBe(true);
});

test('[LEDGER-285.3] counts a percentage typed as begun after its field leaves with the person: says the percentages add up to 0%', async () => {
  const colors = await textColors();
  await newDinner(YOU, 'Casey');
  await chooseWay('By percentage');
  await fillPercentage('Casey', '30');

  await pressSharers('Casey');

  expect(percentageFields()).toEqual(['Taylor (You) percentage']);
  expect(percentageText(YOU)).toBe('');
  expect(percentageNoticeText()).toBe(
    'The percentages add up to 0%, not 100%.',
  );
  expect(colorOf(percentageNotice()!)).toEqual(colors.secondary);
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
  '[LEDGER-285.3] says nothing again, and disables Add, once the percentages typed are dropped because %s',
  async (_what, dropThem) => {
    await startWithGroups({ ...BRISBANE, Tokyo: ['Casey'] });
    await tapTab('Expenses');
    await openNewExpense();
    await fillForm({ amount: '100.01', title: 'Dinner' });
    await chooseGroup('Brisbane');
    await chooseWay('By percentage');
    await fillPercentage(YOU, '100');

    await dropThem();
    await chooseWay('By percentage');

    expect(percentageText(YOU)).toBe('');
    expect(percentageNotice()).toBeNull();
    expect(formButton('Add').disabled).toBe(true);
  },
);

test('[LEDGER-285.3] says what the percentages add up to while they fall short, in the secondary text colour, and nothing once they reach 100', async () => {
  const colors = await textColors();
  await newDinnerByPercentage('70', '20');
  expect(percentageNoticeText()).toBe(
    'The percentages add up to 90%, not 100%.',
  );
  expect(colorOf(percentageNotice()!)).toEqual(colors.secondary);
  expect(formButton('Add').disabled).toBe(true);

  await fillPercentage('Casey', '30');

  expect(percentageNotice()).toBeNull();
  expect(formButton('Add').disabled).toBe(false);
});

test('[LEDGER-285.3] says what the percentages add up to in red when they go over 100, one field alone too', async () => {
  const colors = await textColors();
  await newDinnerByPercentage('70', '40');
  expect(percentageNoticeText()).toBe(
    'The percentages add up to 110%, not 100%.',
  );
  expect(colorOf(percentageNotice()!)).toEqual(colors.error);
  expect(formButton('Add').disabled).toBe(true);

  await fillPercentages([YOU, '150'], ['Casey', '']);

  expect(percentageNoticeText()).toBe(
    'The percentages add up to 150%, not 100%.',
  );
  expect(colorOf(percentageNotice()!)).toEqual(colors.error);
  expect(formButton('Add').disabled).toBe(true);
});

test.each(['7.5', '05', '00', '-1', 'abc', '1000', '30%'])(
  '[LEDGER-285.3] disables Add without the sentence while a percentage field holds %p',
  async (typed) => {
    await newDinnerByPercentage('70', typed);

    expect(percentageNotice()).toBeNull();
    expect(formButton('Add').disabled).toBe(true);
    expect(resultTitle()).toBeNull();

    await fillPercentage('Casey', '30');
    expect(formButton('Add').disabled).toBe(false);
  },
);

test('[LEDGER-285.3] says what the percentages add up to while the form has no amount', async () => {
  await newDinnerByPercentage('70', '20');

  await fillForm({ amount: '' });

  expect(percentageNoticeText()).toBe(
    'The percentages add up to 90%, not 100%.',
  );
});

test('[LEDGER-285.3] counts only the people still in the split', async () => {
  await newDinnerByPercentage('70', '30');
  expect(percentageNotice()).toBeNull();

  await pressSharers('Casey');

  expect(percentageNoticeText()).toBe(
    'The percentages add up to 70%, not 100%.',
  );
  expect(inTreeOrder(percentageField(YOU), percentageNotice()!)).toBe(true);
  expect(formButton('Add').disabled).toBe(true);
});

test('[LEDGER-285.3] [LEDGER-53.1] shows no field and no sentence, and disables Add, while nobody is in the split', async () => {
  await newDinner(YOU, 'Casey');
  await chooseWay('By percentage');

  await pressSharers(YOU, 'Casey');

  expect(percentageFields()).toEqual([]);
  expect(percentageNotice()).toBeNull();
  expect(formButton('Add').disabled).toBe(true);
});

test('[LEDGER-285.3] leaves Add enabled, with no sentence, while the way is Equally, whatever the percentage fields were left holding', async () => {
  await newDinnerByPercentage('70', 'abc');
  expect(formButton('Add').disabled).toBe(true);

  await chooseWay('Equally');

  expect(percentageNotice()).toBeNull();
  expect(formButton('Add').disabled).toBe(false);
  expect(resultShares()).toEqual(['$50.01', '$50.00']);
});

test('[LEDGER-285.3] disables Save in Edit Expense while the percentages do not add up to 100', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addPercentDinner();
  await openEditExpense(dinner.id);

  await fillPercentage('Casey', '20');

  expect(percentageNoticeText()).toBe(
    'The percentages add up to 90%, not 100%.',
  );
  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-285.3] counts the percentages Edit Expense opens with as typed: says what they add up to once someone leaves the split', async () => {
  const colors = await textColors();
  await startWithGroups(BRISBANE);
  const dinner = await addPercentDinner();
  await openEditExpense(dinner.id);
  expect(percentageNotice()).toBeNull();

  await pressSharers('Casey');

  expect(percentageNoticeText()).toBe(
    'The percentages add up to 70%, not 100%.',
  );
  expect(colorOf(percentageNotice()!)).toEqual(colors.secondary);
  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-285.3] counts the percentages Edit Expense opens with as typed after every field they were in leaves with its person: says the percentages add up to 0%', async () => {
  const colors = await textColors();
  await startWithGroups(BRISBANE);
  const dinner = await addPercentDinner();
  await openEditExpense(dinner.id);

  await pressSharers('Blake', YOU, 'Casey');

  expect(percentageFields()).toEqual(['Blake percentage']);
  expect(percentageText('Blake')).toBe('');
  expect(percentageNoticeText()).toBe(
    'The percentages add up to 0%, not 100%.',
  );
  expect(colorOf(percentageNotice()!)).toEqual(colors.secondary);
  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-285.3] says nothing in Edit Expense when By percentage is first chosen there, and disables Save', async () => {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
  });
  const dinner = await onlyExpense();
  await openEditExpense(dinner.id);

  await chooseWay('By percentage');

  expect(percentageFields()).toEqual([
    'Taylor (You) percentage',
    'Casey percentage',
  ]);
  expect(percentageNotice()).toBeNull();
  expect(formButton('Save').disabled).toBe(true);
});

// RESULT

test('[LEDGER-286.3] shows RESULT at the bottom of the form: each person in the split with their share and what they get back or owe', async () => {
  await newDinner();

  expect(resultLines()).toEqual([
    'Taylor (You)',
    '$33.34',
    'Is Owed $66.67',
    'Casey',
    '$33.34',
    'Owes $33.34',
    'Blake',
    '$33.33',
    'Owes $33.33',
  ]);
  expect(inTreeOrder(splitRow('Split'), resultTitle()!)).toBe(true);
});

test('[LEDGER-286.3] puts RESULT under the percentage fields', async () => {
  await newDinnerByPercentage('70', '30');

  expect(
    inTreeOrder(splitRow('Split'), percentageField('Casey'), resultTitle()!),
  ).toBe(true);
});

test('[LEDGER-286.3] lists a payer who is not in the split after the people in it, with a share of 0', async () => {
  await newDinner(YOU, 'Blake');

  await choosePayer('Casey');

  expect(resultLines()).toEqual([
    'Taylor (You)',
    '$50.01',
    'Owes $50.01',
    'Blake',
    '$50.00',
    'Owes $50.00',
    'Casey',
    '$0.00',
    'Is Owed $100.01',
  ]);
});

test('[LEDGER-286.3] says settled for someone who paid what their share is', async () => {
  await newDinner(YOU);

  expect(resultLines()).toEqual(['Taylor (You)', '$100.01', 'Settled up']);
});

test('[LEDGER-286.3] takes what each of two payers paid from what was typed for them', async () => {
  await newDinnerByPercentage('70', '30');

  await pressPayers('Casey');
  await fillPaid(YOU, '40.01');

  expect(resultLines()).toEqual([
    'Taylor (You)',
    '$70.01',
    'Owes $30.00',
    'Casey',
    '$30.00',
    'Is Owed $30.00',
  ]);
});

test('[LEDGER-286.3] leaves out a payer who pays 0 and is not in the split', async () => {
  await newDinner('Blake');
  await pressPayers('Casey');

  await fillPaid('Casey', '0');

  expect(resultLines()).toEqual([
    'Blake',
    '$100.01',
    'Owes $100.01',
    'Taylor (You)',
    '$0.00',
    'Is Owed $100.01',
  ]);
});

test('[LEDGER-286.3] shows no RESULT while the form has no amount', async () => {
  await newDinner();
  expect(resultTitle()).not.toBeNull();

  await fillForm({ amount: '' });
  expect(resultTitle()).toBeNull();

  await fillForm({ amount: '12abc' });
  expect(resultTitle()).toBeNull();
});

test('[LEDGER-286.3] shows no RESULT while nobody pays or nobody is in the split', async () => {
  await newDinner();

  await pressPayers(YOU);
  expect(resultTitle()).toBeNull();
  await pressPayers(YOU);
  expect(resultTitle()).not.toBeNull();

  await pressSharers(YOU, 'Casey', 'Blake');
  expect(resultTitle()).toBeNull();
});

test('[LEDGER-286.3] [LEDGER-251.2] shows no RESULT while the amounts paid do not add up to the amount', async () => {
  await newDinner();
  await pressPayers('Casey');
  await fillPaid(YOU, '40');

  await fillPaid('Casey', '55');
  expect(paidNoticeText()).toBe('The amounts paid are $5.01 short.');
  expect(resultTitle()).toBeNull();

  await fillPaid('Casey', '12abc');
  expect(resultTitle()).toBeNull();
});

test('[LEDGER-286.3] shows no RESULT while the percentages do not add up to 100', async () => {
  await newDinnerByPercentage('70', '20');

  expect(resultTitle()).toBeNull();
});

test('[LEDGER-286.3] shows no RESULT on a personal expense', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();

  await fillForm({ amount: '8.75', title: 'Coffee' });

  expect(resultTitle()).toBeNull();
});

test("[LEDGER-286.3] writes the shares and what comes of them in the form's currency", async () => {
  setRegionCurrency('JPY');
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillForm({ amount: '1000', title: 'Dinner' });

  await chooseGroup('Brisbane');

  expect(resultLines()).toEqual([
    'Taylor (You)',
    '¥334',
    'Is Owed ¥666',
    'Casey',
    '¥333',
    'Owes ¥333',
    'Blake',
    '¥333',
    'Owes ¥333',
  ]);
});

test('[LEDGER-286.3] [LEDGER-60.6] shows RESULT for an expense with someone removed from the group, by their stored name, with Split disabled', async () => {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Blake', YOU, 'Casey'],
  });
  const dinner = await onlyExpense();
  await removeFromGroup('Brisbane', 'Blake');
  await tapTab('Expenses');

  await openEditExpense(dinner.id);

  expect(isRowDisabled('Split')).toBe(true);
  expect(resultLines()).toEqual([
    'Blake',
    '$33.34',
    'Owes $33.34',
    'Taylor (You)',
    '$33.34',
    'Owes $33.34',
    'Casey',
    '$33.33',
    'Is Owed $66.68',
  ]);
});

// Saving

test('[LEDGER-54.3] stores the share of each person in the split by their percentage, in the order of the split', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');

  const dinner = await addPercentDinner();

  expect(dinner.payments).toEqual(allocation(ids, [['Casey', 10001]]));
  expect(dinner.shares).toEqual(
    allocation(ids, [
      ['Taylor', 7001],
      ['Casey', 3000],
    ]),
  );
});

test('[LEDGER-54.3] stores the cent left over with the largest remainder: neither the first person nor the largest percentage', async () => {
  await newDinner(YOU, 'Casey');
  const ids = await memberIds(file, 'Brisbane');
  await fillForm({ amount: '1.11' });
  await chooseWay('By percentage');
  await fillPercentages([YOU, '55'], ['Casey', '45']);

  await press('Add');
  await expectFormClosed();

  expect((await onlyExpense()).shares).toEqual(
    allocation(ids, [
      ['Taylor', 61],
      ['Casey', 50],
    ]),
  );
});

test('[LEDGER-54.3] keeps the share of 0 of a person whose percentage is 0', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');

  const dinner = await addPercentDinner(['100', '']);

  expect(dinner.shares).toEqual(
    allocation(ids, [
      ['Taylor', 10001],
      ['Casey', 0],
    ]),
  );
});

// Edit Expense

test('[LEDGER-55.5] opens an expense split by percentage with By percentage and the stored percentages, Save disabled', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addPercentDinner();

  await openEditExpense(dinner.id);

  expect(rowValue('Split between')).toBe('2 people');
  expect(rowValue('Split')).toBe('By percentage');
  expect(percentageFields()).toEqual([
    'Taylor (You) percentage',
    'Casey percentage',
  ]);
  expect(percentageTexts(YOU, 'Casey')).toEqual(['70', '30']);
  expect(percentageNotice()).toBeNull();
  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-55.5] opens an expense split evenly with Equally', async () => {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Blake', YOU, 'Casey'],
  });

  await openEditExpense((await onlyExpense()).id);

  expect(rowValue('Split between')).toBe('Everyone');
  expect(rowValue('Split')).toBe('Equally');
  expect(percentageFields()).toEqual([]);
});

test('[LEDGER-55.5] [LEDGER-59.5] fills 0 in the field of a person whose stored percentage is 0, and takes the field emptied for no change', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addPercentDinner(['100', '']);

  await openEditExpense(dinner.id);

  expect(percentageTexts(YOU, 'Casey')).toEqual(['100', '0']);
  expect(formButton('Save').disabled).toBe(true);

  await fillPercentage('Casey', '');
  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-56.8] stores the shares by percentage, and the way, when an expense split evenly is changed to By percentage', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
  });
  const dinner = await onlyExpense();
  await openEditExpense(dinner.id);

  await chooseWay('By percentage');
  await fillPercentages([YOU, '70'], ['Casey', '30']);
  await press('Save');
  await expectFormClosed();

  expect((await onlyExpense()).shares).toEqual(
    allocation(ids, [
      ['Taylor', 7001],
      ['Casey', 3000],
    ]),
  );
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By percentage');
  expect(percentageTexts(YOU, 'Casey')).toEqual(['70', '30']);
});

test('[LEDGER-56.8] splits a changed amount by the stored percentages', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');
  const dinner = await addPercentDinner();
  await openEditExpense(dinner.id);

  await fillForm({ amount: '90' });
  await press('Save');
  await expectFormClosed();

  const saved = await onlyExpense();
  expect(saved.payments).toEqual(allocation(ids, [['Casey', 9000]]));
  expect(saved.shares).toEqual(
    allocation(ids, [
      ['Taylor', 6300],
      ['Casey', 2700],
    ]),
  );
  await openEditExpense(dinner.id);
  expect(percentageTexts(YOU, 'Casey')).toEqual(['70', '30']);
});

test('[LEDGER-56.8] [LEDGER-287.4] splits evenly again, and forgets the percentages, when an expense split by percentage is changed to Equally', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');
  const dinner = await addPercentDinner();
  await openEditExpense(dinner.id);

  await chooseWay('Equally');
  await press('Save');
  await expectFormClosed();

  expect((await onlyExpense()).shares).toEqual(
    allocation(ids, [
      ['Taylor', 5001],
      ['Casey', 5000],
    ]),
  );
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('Equally');
  await chooseWay('By percentage');
  expect(percentageTexts(YOU, 'Casey')).toEqual(['', '']);
});

test('[LEDGER-56.8] stores a way changed alone, when the shares stay what they were', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    amount: '100.00',
  });
  const dinner = await onlyExpense();
  await openEditExpense(dinner.id);

  await chooseWay('By percentage');
  await fillPercentages([YOU, '50'], ['Casey', '50']);
  await press('Save');
  await expectFormClosed();

  expect((await onlyExpense()).shares).toEqual(
    allocation(ids, [
      ['Taylor', 5000],
      ['Casey', 5000],
    ]),
  );
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By percentage');
  expect(percentageTexts(YOU, 'Casey')).toEqual(['50', '50']);
});

test('[LEDGER-57.2] splits a personal expense turned into a group expense by percentage, and keeps the way', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');
  await addExpense({ amount: '8.75', title: 'Coffee run' });
  const coffee = await onlyExpense();
  await openEditExpense(coffee.id);

  await chooseGroup('Brisbane');
  await chooseSharers(YOU, 'Casey');
  await chooseWay('By percentage');
  await fillPercentages([YOU, '70'], ['Casey', '30']);
  await press('Save');
  await expectFormClosed();

  const saved = await onlyExpense();
  expect(saved.id).toBe(coffee.id);
  expect(saved.payments).toEqual(allocation(ids, [['Taylor', 875]]));
  expect(saved.shares).toEqual(
    allocation(ids, [
      ['Taylor', 613],
      ['Casey', 262],
    ]),
  );
  await openEditExpense(coffee.id);
  expect(rowValue('Split')).toBe('By percentage');
});

// What the phone keeps of the way

test('[LEDGER-287.4] keeps the way and the percentages when the app starts again', async () => {
  const app = await startWithGroups(BRISBANE);
  const dinner = await addPercentDinner();

  await restart(app);
  await openEditExpense(dinner.id);

  expect(rowValue('Split')).toBe('By percentage');
  expect(percentageTexts(YOU, 'Casey')).toEqual(['70', '30']);
});

test('[LEDGER-287.4] stores only the way chosen: percentages typed before going back to Equally are not kept', async () => {
  await newDinnerByPercentage('70', '30');
  const ids = await memberIds(file, 'Brisbane');

  await chooseWay('Equally');
  await press('Add');
  await expectFormClosed();

  const dinner = await onlyExpense();
  expect(dinner.shares).toEqual(
    allocation(ids, [
      ['Taylor', 5001],
      ['Casey', 5000],
    ]),
  );
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('Equally');
  await chooseWay('By percentage');
  expect(percentageTexts(YOU, 'Casey')).toEqual(['', '']);
});

// The way and the percentages are form fields

test('[LEDGER-59.5] enables Save, and asks before discarding, when only the way changes, and not once it is changed back', async () => {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
  });
  const dinner = await onlyExpense();
  await openEditExpense(dinner.id);

  await chooseWay('By percentage');
  await fillPercentages([YOU, '50'], ['Casey', '50']);

  expect(formButton('Save').disabled).toBe(false);
  await press('Cancel');
  expect(alerts.shown()).toEqual([DISCARD_CHANGES]);
  expect(formTitle()).toBe('Edit Expense');

  await chooseWay('Equally');
  expect(formButton('Save').disabled).toBe(true);
  await press('Cancel');
  await expectFormClosed();
  expect(alerts.shown()).toEqual([DISCARD_CHANGES]);
});

test('[LEDGER-59.5] enables Save when only a percentage changes, and disables it when it is changed back', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addPercentDinner();
  await openEditExpense(dinner.id);

  await fillPercentages([YOU, '60'], ['Casey', '40']);
  expect(formButton('Save').disabled).toBe(false);

  await fillPercentages([YOU, '70'], ['Casey', '30']);
  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-59.5] counts text that is no percentage as a change, with Save disabled', async () => {
  await startWithGroups(BRISBANE);
  const dinner = await addPercentDinner();
  await openEditExpense(dinner.id);

  await fillPercentage('Casey', 'abc');

  expect(formButton('Save').disabled).toBe(true);
  await press('Cancel');
  expect(alerts.shown()).toEqual([DISCARD_CHANGES]);
});

test('[LEDGER-59.5] locks Split and the percentage fields while the expense is saved', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    percentages: ['70', '30'],
  });
  const writes = holdWrites();

  await press('Add');

  expect(isRowDisabled('Split between')).toBe(true);
  expect(isRowDisabled('Split')).toBe(true);
  expect(percentageField(YOU)).toBeDisabled();
  expect(percentageField('Casey')).toBeDisabled();
  await writes.release();
  await settle();
  await expectFormClosed();
});

// Former members

test('[LEDGER-60.6] locks Split and the percentage fields, with their stored percentages, when someone in the split was removed, and keeps the shares and the way', async () => {
  await startWithGroups(BRISBANE);
  const ids = await memberIds(file, 'Brisbane');
  const dinner = await addPercentDinner();
  await removeFromGroup('Brisbane', 'Casey');
  await tapTab('Expenses');
  await openEditExpense(dinner.id);

  expect(rowValue('Split')).toBe('By percentage');
  expect(isRowDisabled('Split')).toBe(true);
  expect(percentageTexts(YOU, 'Casey')).toEqual(['70', '30']);
  expect(percentageField(YOU)).toBeDisabled();
  expect(percentageField('Casey')).toBeDisabled();

  await fillForm({ title: 'Supper' });
  await press('Save');
  await expectFormClosed();

  const saved = await onlyExpense();
  expect(saved.title).toBe('Supper');
  expect(saved.shares).toEqual(
    allocation(ids, [
      ['Taylor', 7001],
      ['Casey', 3000],
    ]),
  );
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By percentage');
});

test('[LEDGER-286.3] shows RESULT for two payers with nothing typed for either', async () => {
  await newDinner('Blake');

  await choosePayers(YOU, 'Casey');

  expect(resultLines()).toEqual([
    'Blake',
    '$100.01',
    'Owes $100.01',
    'Taylor (You)',
    '$0.00',
    'Is Owed $50.01',
    'Casey',
    '$0.00',
    'Is Owed $50.00',
  ]);
});
