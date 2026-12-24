import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ActionSheetIOS } from 'react-native';
import { within } from '@testing-library/react-native';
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
import { detailLines, openDetails } from './ledger-expense-list-app';
import { goBackFrom } from './group-details-app';
import { allowWrites, holdWrites, settle } from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';
import {
  addGroupExpense,
  addItem,
  addItems,
  chooseGroup,
  chooseLeftOver,
  chooseWay,
  colorOf,
  discountField,
  discountText,
  fillDiscount,
  fillGroupExpense,
  fillItem,
  fillLeftOverPercentages,
  fillPercentages,
  itemButton,
  itemCount,
  itemSentenceTexts,
  itemSentences,
  itemTexts,
  itemsFor,
  leftOver,
  memberIds,
  pressLeftOverSharers,
  pressSharers,
  removeFromGroup,
  removeItem,
  resultLines,
  resultTitle,
  rowValue,
  setSplit,
  splitRow,
  startWithGroups,
  textColors,
  type GroupExpenseInput,
  type ItemInput,
} from './ledger-group-expense-app';
import type { Database } from '../../src/storage';

// Money off all the items of an expense split By item (issue 493): the Discount row under Add
// Item, what it does to what is left over and to each share, what stops a save, and what the phone
// keeps of it. What a scan puts there is in ledger-scan-items.test.tsx, and what Android shows
// differently in ledger-group-expense-android.test.tsx. Runs as
// ledger-group-expense-item.test.tsx does: on iOS, on a phone database file of its own, in Taipei
// on 2026-10-30, in a region whose currency is USD, with Taylor saved as your name. The shares
// were worked out from LEDGER-610.1 with exact fractions, apart from the code.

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
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'group-discount-'));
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

/** Wine for 25, for you and Casey, and Steak for 70, for everyone: 95.00, or 75.00 with 20 off. */
const WINE: ItemInput = { name: 'Wine', amount: '25', for: [YOU, 'Casey'] };
const STEAK: ItemInput = { name: 'Steak', amount: '70' };
const DISCOUNTED = [3663, 3662, 2676];

/** Opens New Expense in Brisbane: Dinner for 100.01, split By item between everyone, with these items. */
async function newByItem(...items: ItemInput[]) {
  await startWithGroups({ ...BRISBANE, Tokyo: ['Casey'] });
  await openNewExpense();
  await fillForm({ amount: '100.01', title: 'Dinner' });
  await chooseGroup('Brisbane');
  await chooseWay('By item');
  await addItems(EVERYONE, ...items);
}

/** The same in a region whose currency is JPY, for `amount`. */
async function newYenByItem(amount: string, ...items: ItemInput[]) {
  setRegionCurrency('JPY');
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillForm({ amount, title: 'Dinner' });
  await chooseGroup('Brisbane');
  await chooseWay('By item');
  await addItems(EVERYONE, ...items);
}

/** Dinner in Brisbane for 100.01, paid by Casey, split By item with Wine, Steak and 20 off. */
const DINNER: GroupExpenseInput = {
  group: 'Brisbane',
  payer: 'Casey',
  sharers: EVERYONE,
  items: [WINE, STEAK],
  discount: '20',
};

/** Starts with Brisbane, adds Dinner, unless `input` says otherwise, and gives it as stored. */
async function addDinner(input: Partial<GroupExpenseInput> = {}) {
  const app = await startWithGroups(BRISBANE);
  await addGroupExpense({ ...DINNER, ...input });
  return { app, dinner: await onlyExpense() };
}

async function onlyExpense() {
  const expenses = await storedExpenses();
  expect(expenses).toHaveLength(1);
  return expenses[0];
}

/** The shares as stored, in order, as minor units. */
const amountsOf = (expense: { shares: readonly { amountMinor: number }[] }) =>
  expense.shares.map((share) => share.amountMinor);

/** The shares the RESULT block shows, top to bottom: the second of each person's three lines. */
const resultShares = () =>
  (resultLines() ?? []).filter((_, index) => index % 3 === 1);

const shownField = () => {
  const field = discountField();
  expect(field).not.toBeNull();
  return field!;
};

const canAdd = () => !formButton('Add').disabled;
const canSave = () => !formButton('Save').disabled;

// The row

test('[LEDGER-612.2] shows Discount under Add Item once there is an item, empty and hinting 0.00, above what is left over, and no field takes focus for it', async () => {
  await newByItem();
  expect(discountField()).toBeNull();

  await addItem();

  expect(discountText()).toBe('');
  expect(shownField()).toHaveProp('placeholder', '0.00');
  expect(shownField()).toHaveProp('keyboardType', 'decimal-pad');
  expect(shownField().props.autoFocus).not.toBe(true);
  // The word that is drawn beside it, which a screen reader reads as the field's alone.
  expect(
    within(formScreen()).getByText('Discount', { includeHiddenElements: true }),
  ).toBeDefined();
  expect(within(formScreen()).queryByText('Discount')).toBeNull();
  expect(leftOver()).toBe('Left over $100.01, Shared equally');
  expect(
    inTreeOrder(itemButton('Add Item')!, shownField(), splitRow('Left over')),
  ).toBe(true);
});

test.each(['20', '２０', '20,00'])(
  '[LEDGER-612.2] [LEDGER-293.3] takes %p off the items together: what is left over grows by it, and the items stay as they are',
  async (typed) => {
    await newByItem(WINE, STEAK);
    expect(leftOver()).toBe('Left over $5.01, Shared equally');

    await fillDiscount(typed);

    expect(leftOver()).toBe('Left over $25.01, Shared equally');
    expect(itemTexts()).toEqual([
      ['Wine', '25'],
      ['Steak', '70'],
    ]);
    expect(resultShares()).toEqual(['$36.63', '$36.62', '$26.76']);
    expect(canAdd()).toBe(true);
  },
);

test.each(['', '0', '0.00'])(
  '[LEDGER-612.2] [LEDGER-284.6] has no discount while the field holds %p: the shares are those of the items alone',
  async (typed) => {
    await newByItem(WINE, STEAK);
    await fillDiscount('20');

    await fillDiscount(typed);

    expect(leftOver()).toBe('Left over $5.01, Shared equally');
    expect(resultShares()).toEqual(['$37.51', '$37.50', '$25.00']);
    expect(canAdd()).toBe(true);
  },
);

test('[LEDGER-612.2] keeps the row while it holds something after the last item is removed, and drops it once it is cleared', async () => {
  await newByItem({ amount: '30' });
  await fillDiscount('5');

  await removeItem(1);
  expect(discountText()).toBe('5');

  await fillDiscount('');
  expect(discountField()).toBeNull();
});

test('[LEDGER-612.2] hints 0 in a currency without decimals', async () => {
  await newYenByItem('1000', {});

  expect(shownField()).toHaveProp('placeholder', '0');
});

test.each(['Equally', 'By percentage', 'By amount'] as const)(
  '[LEDGER-612.2] shows no Discount while the split is %s, and what it held once it is By item again',
  async (way) => {
    await newByItem({ amount: '30' });
    await fillDiscount('5');

    await chooseWay(way);
    expect(discountField()).toBeNull();

    await chooseWay('By item');
    expect(discountText()).toBe('5');
  },
);

// What is left over, and the shares

test('[LEDGER-293.3] works out what is left over again with each discount, under the row, and shows none once the discount is more than the items', async () => {
  await newByItem({ amount: '30' });
  expect(leftOver()).toBe('Left over $70.01, Shared equally');

  await fillDiscount('5');
  expect(leftOver()).toBe('Left over $75.01, Shared equally');
  expect(inTreeOrder(shownField(), splitRow('Left over'))).toBe(true);

  await fillDiscount('30');
  expect(leftOver()).toBe('Left over $100.01, Shared equally');

  await fillDiscount('30.01');
  expect(leftOver()).toBeUndefined();
});

test('[LEDGER-284.6] lowers what each person gets from the items in the same proportion, whatever way the rest is split, and rounds once', async () => {
  await newByItem(WINE, STEAK);
  await fillDiscount('20');
  expect(resultShares()).toEqual(['$36.63', '$36.62', '$26.76']);

  await pressLeftOverSharers(YOU);
  expect(resultShares()).toEqual(['$28.29', '$40.79', '$30.93']);

  await chooseLeftOver('In proportion');
  expect(resultShares()).toEqual(['$37.72', '$37.72', '$24.57']);

  await chooseLeftOver('By percentage');
  await fillLeftOverPercentages([YOU, '50'], ['Casey', '30'], ['Blake', '20']);
  expect(resultShares()).toEqual(['$40.80', '$35.79', '$23.42']);
});

test('[LEDGER-284.6] [LEDGER-293.3] shares the items less the discount when they come to the amount, with no Left over row', async () => {
  await newByItem({ amount: '70.01', for: [YOU] }, { amount: '50' });
  await fillDiscount('20');

  expect(leftOver()).toBeUndefined();
  expect(resultShares()).toEqual(['$72.23', '$13.89', '$13.89']);
  expect(canAdd()).toBe(true);
});

test('[LEDGER-296.2] [LEDGER-284.6] lets percentages of what is left over stop nothing once the items less the discount come to the amount', async () => {
  await newByItem({ amount: '40' });
  await fillDiscount('20');
  await chooseLeftOver('By percentage');
  await fillLeftOverPercentages([YOU, '70'], ['Casey', '20']);
  expect(canAdd()).toBe(false);

  await addItems(EVERYONE, { amount: '80.01' });

  expect(leftOver()).toBeUndefined();
  expect(resultShares()).toEqual(['$33.34', '$33.34', '$33.33']);
  expect(canAdd()).toBe(true);
});

test('[LEDGER-284.6] shares only what is left over when the discount takes all of the items', async () => {
  await newByItem({ amount: '30', for: ['Casey'] });
  await fillDiscount('30');

  expect(leftOver()).toBe('Left over $100.01, Shared equally');
  expect(resultShares()).toEqual(['$33.34', '$33.34', '$33.33']);
});

test('[LEDGER-284.6] takes a discount off in a currency without decimals', async () => {
  await newYenByItem(
    '1000',
    { amount: '500', for: [YOU, 'Casey'] },
    { amount: '400' },
  );
  await fillDiscount('100');

  expect(leftOver()).toBe('Left over ¥200, Shared equally');
  expect(resultShares()).toEqual(['¥408', '¥407', '¥185']);
});

// Items that are over the amount, and a discount that is over the items

test('[LEDGER-302.3] counts the discount when it says by how much the items are over, and lets Add be tapped once they come to the amount', async () => {
  await newByItem({ amount: '80' }, { amount: '30' });
  expect(itemSentenceTexts()).toEqual(['The items are $9.99 over.']);

  await fillDiscount('5');
  expect(itemSentenceTexts()).toEqual(['The items are $4.99 over.']);
  expect(
    inTreeOrder(itemButton('Add Item')!, shownField(), itemSentences()[0]),
  ).toBe(true);
  expect(leftOver()).toBeUndefined();
  expect(canAdd()).toBe(false);

  await fillDiscount('9.99');
  expect(itemSentenceTexts()).toEqual([]);
  expect(leftOver()).toBeUndefined();
  expect(canAdd()).toBe(true);
});

test('[LEDGER-614.1] says in red below the row by how much the discount is more than the items, and disables Add until it is not', async () => {
  const { error } = await textColors();
  await newByItem({ amount: '10' });

  await fillDiscount('12');

  expect(itemSentenceTexts()).toEqual([
    'The discount is $2.00 more than the items.',
  ]);
  expect(colorOf(itemSentences()[0])).toBe(error);
  expect(inTreeOrder(shownField(), itemSentences()[0])).toBe(true);
  expect(leftOver()).toBeUndefined();
  expect(resultTitle()).toBeNull();
  expect(canAdd()).toBe(false);

  await fillDiscount('10');
  expect(itemSentenceTexts()).toEqual([]);
  expect(leftOver()).toBe('Left over $100.01, Shared equally');
  expect(canAdd()).toBe(true);
});

test('[LEDGER-614.1] says it whatever the amount is, and says nothing of items that are over', async () => {
  await newByItem({ amount: '110' });
  await fillDiscount('120');
  expect(itemSentenceTexts()).toEqual([
    'The discount is $10.00 more than the items.',
  ]);

  await fillForm({ amount: '' });

  expect(itemSentenceTexts()).toEqual([
    'The discount is $10.00 more than the items.',
  ]);
});

test('[LEDGER-614.1] [LEDGER-302.3] takes a discount of more than the amount, as long as it is not more than the items', async () => {
  await newByItem({ amount: '95' });
  await fillForm({ amount: '35' });
  expect(canAdd()).toBe(false);

  await fillDiscount('60');

  expect(itemSentenceTexts()).toEqual([]);
  expect(leftOver()).toBeUndefined();
  expect(resultShares()).toEqual(['$11.67', '$11.67', '$11.66']);
  expect(canAdd()).toBe(true);
});

test('[LEDGER-614.1] counts no items as 0 once the last one is removed', async () => {
  await newByItem({ amount: '10' });
  await fillDiscount('5');
  expect(itemSentenceTexts()).toEqual([]);

  await removeItem(1);

  expect(itemSentenceTexts()).toEqual([
    'The discount is $5.00 more than the items.',
  ]);
  expect(canAdd()).toBe(false);
});

test('[LEDGER-614.1] says it in yen on Edit Expense, and disables Save', async () => {
  setRegionCurrency('JPY');
  const { dinner } = await addDinner({
    amount: '1000',
    items: [{ name: 'Sake', amount: '300' }],
    discount: '100',
  });
  await openEditExpense(dinner.id);

  await fillItem(1, { amount: '50' });

  expect(itemSentenceTexts()).toEqual([
    'The discount is ¥50 more than the items.',
  ]);
  expect(canSave()).toBe(false);
});

// One of the form's split fields

test('[LEDGER-613.2] leaves what is typed in it when the split, the people sharing, the amount or the items change', async () => {
  await newByItem({ amount: '30' });
  await fillDiscount('5');

  await chooseWay('Equally');
  await chooseWay('By item');
  expect(discountText()).toBe('5');
  await pressSharers('Blake');
  expect(discountText()).toBe('5');
  await fillForm({ amount: '90' });
  expect(discountText()).toBe('5');
  await addItems([YOU, 'Casey'], { amount: '20' });
  await removeItem(1);
  expect(itemTexts()).toEqual([['', '20']]);
  expect(discountText()).toBe('5');
});

/** Opens the Edit Expense of Dinner stored with Wine alone and 10 off. */
async function editWithTenOff() {
  const { dinner } = await addDinner({ items: [WINE], discount: '10' });
  await openEditExpense(dinner.id);
  expect(discountText()).toBe('10.00');
  expect(canSave()).toBe(false);
}

test('[LEDGER-613.2] counts another discount, and an empty one, as a change, and one only written in another way as none', async () => {
  await editWithTenOff();

  await fillDiscount('9');
  expect(canSave()).toBe(true);
  await fillDiscount('');
  expect(canSave()).toBe(true);
  await fillDiscount('10');
  expect(canSave()).toBe(false);

  await press('Cancel');
  await expectFormClosed();
  expect(alerts.shown()).toEqual([]);
});

test('[LEDGER-613.2] counts text that is no amount in it as a change, with Save disabled', async () => {
  await editWithTenOff();

  await fillDiscount('12abc');

  expect(canSave()).toBe(false);
  await press('Cancel');
  expect(alerts.shown()).toEqual([DISCARD_CHANGES]);
  expect(formTitle()).toBe('Edit Expense');
});

test.each(['12abc', '10.999', '-1', '00', '.0', '10000000000.00'])(
  '[LEDGER-613.2] disables Add without a sentence or a Left over row while it holds %p',
  async (typed) => {
    await newByItem({ amount: '40' });
    await fillDiscount('4');
    expect(leftOver()).toBe('Left over $64.01, Shared equally');
    expect(canAdd()).toBe(true);

    await fillDiscount(typed);

    expect(itemSentenceTexts()).toEqual([]);
    expect(leftOver()).toBeUndefined();
    expect(canAdd()).toBe(false);
  },
);

test.each([
  ['a discount', '5', true],
  ['a discount of more than the items', '50', false],
  ['text that is no amount', '12abc', false],
])(
  '[LEDGER-613.2] [LEDGER-614.1] [LEDGER-293.3] lets %s in it count for nothing under another split',
  async (_, typed, byItem) => {
    await newByItem({ amount: '40' });
    await fillDiscount(typed);
    expect(canAdd()).toBe(byItem);

    await chooseWay('Equally');
    expect(canAdd()).toBe(true);

    await chooseWay('By percentage');
    await fillPercentages([YOU, '50'], ['Casey', '50'], ['Blake', '0']);
    expect(canAdd()).toBe(true);

    await chooseWay('By amount');
    expect(leftOver()).toBe('Left over $100.01, Shared equally');
    expect(canAdd()).toBe(true);
  },
);

test('[LEDGER-613.2] [LEDGER-59.6] locks it while the expense is saved', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillGroupExpense(DINNER);
  expect(shownField()).toBeEnabled();
  const writes = holdWrites();

  await press('Add');

  expect(shownField()).toBeDisabled();
  await writes.release();
  await settle();
  await expectFormClosed();
});

test('[LEDGER-613.2] [LEDGER-60.6] locks it, with what is stored, when someone in the split was removed, and keeps the discount and the shares', async () => {
  const { dinner } = await addDinner();
  expect(amountsOf(dinner)).toEqual(DISCOUNTED);
  await removeFromGroup('Brisbane', 'Blake');
  await tapTab('Expenses');
  await openEditExpense(dinner.id);
  expect(discountText()).toBe('20.00');
  expect(shownField()).toBeDisabled();

  await fillForm({ title: 'Supper' });
  await press('Save');
  await expectFormClosed();

  const saved = await onlyExpense();
  expect(saved.title).toBe('Supper');
  expect(amountsOf(saved)).toEqual(DISCOUNTED);
  await openEditExpense(dinner.id);
  expect(discountText()).toBe('20.00');
});

// Another group, and the switch

test.each<[string, () => Promise<void>, string[]]>([
  ['another group is chosen', () => chooseGroup('Tokyo'), ['$50.01', '$50.00']],
  [
    'the switch is turned off and on again',
    async () => {
      await setSplit(false);
      await setSplit(true);
      await chooseGroup('Brisbane');
    },
    ['$33.34', '$33.34', '$33.33'],
  ],
])(
  '[LEDGER-50.6] keeps the discount with the items when %s',
  async (_, change, shares) => {
    await newByItem({ name: 'Wine', amount: '30', for: ['Casey'] });
    await fillDiscount('5');

    await change();

    expect(rowValue('Split')).toBe('Equally');
    await chooseWay('By item');
    expect(itemTexts()).toEqual([['Wine', '30']]);
    expect(itemsFor()).toEqual(['Everyone']);
    expect(discountText()).toBe('5');
    expect(leftOver()).toBe('Left over $75.01, Shared equally');
    expect(resultShares()).toEqual(shares);
  },
);

// What the phone keeps

test('[LEDGER-287.5] [LEDGER-54.3] [LEDGER-55.5] keeps the discount with the expense, the shares it gives included, when the app starts again', async () => {
  const { app, dinner } = await addDinner();
  const ids = await memberIds(file, 'Brisbane');
  expect(dinner.shares).toEqual(
    ['Taylor', 'Casey', 'Blake'].map((name, index) => ({
      participant: ids[name],
      amountMinor: DISCOUNTED[index],
    })),
  );

  await restart(app);
  await openEditExpense(dinner.id);

  expect(itemTexts()).toEqual([
    ['Wine', '25.00'],
    ['Steak', '70.00'],
  ]);
  expect(discountText()).toBe('20.00');
  expect(leftOver()).toBe('Left over $25.01, Shared equally');
  expect(resultShares()).toEqual(['$36.63', '$36.62', '$26.76']);
  expect(canSave()).toBe(false);
});

test('[LEDGER-287.5] [LEDGER-56.8] keeps the discount as Edit Expense leaves it: another one, and then none', async () => {
  const { dinner } = await addDinner();

  await openEditExpense(dinner.id);
  await fillDiscount('45');
  await press('Save');
  await expectFormClosed();
  // 95.00 less 45.00 is 50.00, so each gets 50/95 of the items, and a third of 50.01.
  expect(amountsOf(await onlyExpense())).toEqual([3553, 3553, 2895]);

  await openEditExpense(dinner.id);
  expect(discountText()).toBe('45.00');
  await fillDiscount('');
  await press('Save');
  await expectFormClosed();

  expect(amountsOf(await onlyExpense())).toEqual([3751, 3750, 2500]);
  await openEditExpense(dinner.id);
  expect(discountText()).toBe('');
});

test('[LEDGER-287.5] [LEDGER-66.7] keeps no discount of 0', async () => {
  const { dinner } = await addDinner({ discount: '0' });

  await openDetails('Dinner');
  expect(detailLines()).toContain('Left over $5.01');
  expect(detailLines()).not.toContain('Discount');
  await goBackFrom('Expense');
  await openEditExpense(dinner.id);

  expect(discountText()).toBe('');
});

test.each<[string, () => Promise<void>]>([
  ['Equally', () => chooseWay('Equally')],
  [
    'By percentage',
    async () => {
      await chooseWay('By percentage');
      await fillPercentages([YOU, '50'], ['Casey', '30'], ['Blake', '20']);
    },
  ],
  ['By amount', () => chooseWay('By amount')],
])(
  '[LEDGER-287.5] keeps no discount of an expense saved as %s',
  async (_, change) => {
    await startWithGroups(BRISBANE);
    await openNewExpense();
    await fillGroupExpense({ ...DINNER, items: [{ amount: '30' }] });
    expect(discountText()).toBe('20');

    await change();
    await press('Add');
    await expectFormClosed();
    await openEditExpense((await onlyExpense()).id);
    await chooseWay('By item');

    expect(itemCount()).toBe(0);
    expect(discountField()).toBeNull();
  },
);
