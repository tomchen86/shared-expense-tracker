import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ActionSheetIOS } from 'react-native';
import { screen, within } from '@testing-library/react-native';
import type { Database } from '../../src/storage';
import {
  DISCARD_CHANGES,
  expectFormClosed,
  fillForm,
  formButton,
  formScreen,
  inTreeOrder,
  openEditExpense,
  openNewExpense,
  phoneDatabase,
  press,
  resetPhone,
  setAppLanguage,
  setRegionCurrency,
  storedExpenses,
  watchAlerts,
} from './ledger-expense-app';
import { linesIn } from './ledger-expense-list-app';
import {
  ITEM_LIMIT,
  addItem,
  addItems,
  chooseGroup,
  chooseWay,
  colorOf,
  discountField,
  discountText,
  fillDiscount,
  fillItem,
  isDisabled,
  isSplitOn,
  itemAmountField,
  itemButton,
  itemCount,
  itemNameField,
  itemSentenceTexts,
  itemSentences,
  itemTexts,
  itemsFor,
  removeItem,
  resultTitle,
  rowValue,
  setSplit,
  splitSwitch,
  startWithGroups,
  textColors,
  type ItemInput,
} from './ledger-group-expense-app';
import { leaveAndComeBack } from './ledger-list-period-app';
import {
  MISREAD,
  NAMELESS,
  NO_NAME,
  OVER,
  SOUP_WITH_VOUCHER,
  VOUCHER_ITEMS,
  VOUCHER_RECEIPT,
  addPersonal,
  addTheExpense,
  deli,
  expectNoFocus,
  itemsHeading,
  mismatch,
  openPersonalForm,
  scanPersonal,
  showsItems,
  storedItems,
  type Row,
} from './ledger-personal-items-app';
import {
  DELI,
  GROCER,
  doScan,
  formShows,
  openNewExpenseAtRest,
  page,
} from './ledger-scan-app';
import { letAllGo, resetScanner } from './receipt-scanner-stand-in';
import { allowWrites, holdWrites, settle } from './shell-appearance-app';

// The items of a personal expense on its form (LEDGER-630.1 to LEDGER-634.1): the section ITEMS
// below Split with others, what it says of a receipt's items, what they stop, what goes with the
// last of them, and what counts as a change. What is stored, brought into Edit Expense and shown
// on the details is in ledger-personal-items-stored.test.tsx.
//
// Runs as ledger-scan-items.test.tsx does: made-up receipts go through the app's own scan, on iOS,
// on a phone database file of its own, in Taipei on 2026-10-30, in a region whose currency is USD
// unless the test sets another.

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('./receipt-scanner-stand-in'),
);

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

const EVERYONE = ['Taylor (You)', 'Casey', 'Blake'];
const DELI_ITEMS = [
  ['Soup', '6.50'],
  ['Rye Bread', '4.00'],
];
const GROCER_ITEMS = [
  ['Olive Oil', '17.00'],
  ['Pears', '6.00'],
];
/** A test that draws 100 items. */
const LONG = 60_000;

let directory: string;
let file: string;
let alerts: ReturnType<typeof watchAlerts>;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'personal-items-'));
  file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabase(file);
  allowWrites();
  resetPhone();
  resetScanner();
  alerts = watchAlerts();
  jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation(() => undefined);
});

afterEach(async () => {
  letAllGo();
  await settle();
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

const canAdd = () => !formButton('Add').disabled;
const canSave = () => !formButton('Save').disabled;

/** New Expense for 8.75, Coffee run, in Brisbane and split By item, with these items. */
async function coffeeRunByItem(...items: ItemInput[]) {
  await startWithGroups({ Brisbane: ['Casey', 'Blake'] });
  await openNewExpense();
  await fillForm({ amount: '8.75', title: 'Coffee run' });
  await chooseGroup('Brisbane');
  await chooseWay('By item');
  await addItems(EVERYONE, ...items);
}

/** Opens the Edit Expense of the voucher expense (LEDGER-630.1). */
async function editVoucherExpense() {
  await openEditExpense(await addPersonal(VOUCHER_RECEIPT));
  expect(itemTexts()).toEqual(VOUCHER_ITEMS);
  expect(discountText()).toBe('2.00');
  expect(canSave()).toBe(false);
}

// LEDGER-630.1: where the items show, and when

test('[LEDGER-630.1] [LEDGER-615.2] [LEDGER-612.2] shows the items of a scan at once in a section ITEMS below Split with others, as By item has them but without For', async () => {
  await scanPersonal(VOUCHER_RECEIPT);

  expect(formShows()).toMatchObject({ title: 'Harbour Deli', amount: '8.25' });
  expect(isSplitOn()).toBe(false);
  expect(itemsHeading()).not.toBeNull();
  expect(itemTexts()).toEqual(VOUCHER_ITEMS);
  expect(discountText()).toBe('2.00');
  expect(itemsFor()).toEqual([]);
  expect(resultTitle()).toBeNull();
  expect(
    inTreeOrder(
      splitSwitch(),
      itemsHeading()!,
      itemButton('Remove item 1')!,
      itemNameField(1),
      itemAmountField(1),
      itemButton('Remove item 2')!,
      itemNameField(2),
      itemAmountField(2),
      itemButton('Add Item')!,
      discountField()!,
    ),
  ).toBe(true);
  expectNoFocus();
});

test('[LEDGER-630.1] shows nothing of items on New Expense and Edit Expense of an expense typed by hand, until a scan brings some', async () => {
  await openPersonalForm();
  await fillForm({ amount: '8.75', title: 'Coffee run' });
  expect(showsItems()).toBe(false);

  await openEditExpense(await addTheExpense());

  expect(showsItems()).toBe(false);
  await press('Cancel');
  await expectFormClosed();
  await openNewExpenseAtRest();
  await doScan([DELI]);
  expect(itemsHeading()).not.toBeNull();
});

test('[LEDGER-630.1] [LEDGER-300.3] adds an item after the others and focuses its name, and focuses nothing when the switch is turned on and off again', async () => {
  await scanPersonal(DELI);

  await addItem();

  expect(itemTexts()).toEqual([...DELI_ITEMS, ['', '']]);
  expect(itemNameField(3)).toHaveProp('placeholder', 'Item 3');
  expect(itemAmountField(3)).toHaveProp('placeholder', '0.00');
  expect(itemNameField(3).props.autoFocus).toBe(true);
  expect(itemAmountField(3).props.autoFocus).not.toBe(true);

  await setSplit(true);
  await setSplit(false);

  expect(itemTexts()).toEqual([...DELI_ITEMS, ['', '']]);
  expectNoFocus();
});

test('[LEDGER-630.1] [LEDGER-300.3] shows the items only under By item while Split with others is on, and under ITEMS again once it is off', async () => {
  await scanPersonal(DELI);
  expect(itemsHeading()).not.toBeNull();

  await setSplit(true);
  expect(showsItems()).toBe(false);
  await chooseGroup('Brisbane');
  expect(rowValue('Split')).toBe('Equally');
  expect(showsItems()).toBe(false);

  await chooseWay('By item');
  expect(itemTexts()).toEqual(DELI_ITEMS);
  expect(itemsFor()).toEqual(['Everyone', 'Everyone']);
  expect(itemsHeading()).toBeNull();

  await setSplit(false);
  expect(itemTexts()).toEqual(DELI_ITEMS);
  expect(itemsFor()).toEqual([]);
  expect(itemsHeading()).not.toBeNull();
});

test('[LEDGER-630.1] [LEDGER-50.6] shows the items typed under By item once Split with others is off, the one that is not filled in too', async () => {
  await coffeeRunByItem({ name: 'Wine', amount: '30', for: ['Casey'] }, {});
  expect(itemsFor()).toEqual(['Casey', 'Everyone']);

  await setSplit(false);

  expect(itemsHeading()).not.toBeNull();
  expect(itemTexts()).toEqual([
    ['Wine', '30'],
    ['', ''],
  ]);
  expect(itemsFor()).toEqual([]);
});

test('[LEDGER-630.1] removes the item pressed, and leaves the one after it and the discount', async () => {
  await scanPersonal(VOUCHER_RECEIPT);

  await removeItem(1);

  expect(itemTexts()).toEqual([['Rye Bread', '3.00']]);
  expect(discountText()).toBe('2.00');
});

test(
  '[LEDGER-630.1] [LEDGER-303.1] has the sentence about 100 items in the place of Add Item',
  async () => {
    const rows: Row[] = [
      ['Harbour Deli'],
      ['12 Quay St, Northcote VIC 3070'],
      ['14/10/2026 12:31'],
      ...Array.from({ length: 101 }, (_, index): Row => [
        `Bun ${index + 1}`,
        '1.00',
      ]),
      ['Total', '101.00'],
      ['Harbour Deli'],
    ];

    await scanPersonal(
      ...Array.from({ length: Math.ceil(rows.length / 17) }, (_, at) =>
        page(...rows.slice(at * 17, at * 17 + 17)),
      ),
    );

    expect(itemCount()).toBe(100);
    expect(itemButton('Add Item')).toBeUndefined();
    expect(
      inTreeOrder(
        itemAmountField(100),
        within(formScreen()).getByText(ITEM_LIMIT),
        discountField()!,
      ),
    ).toBe(true);
  },
  LONG,
);

test('[LEDGER-630.1] hints 0 in the fields of a currency without decimals', async () => {
  setRegionCurrency('JPY');
  await coffeeRunByItem({});

  await setSplit(false);

  expect(itemAmountField(1)).toHaveProp('placeholder', '0');
  expect(discountField()).toHaveProp('placeholder', '0');
});

// LEDGER-616.1: another receipt

test('[LEDGER-616.1] [LEDGER-630.1] has only the items of the second receipt, unless the user changed one of the first', async () => {
  await scanPersonal(SOUP_WITH_VOUCHER);
  expect(itemTexts()).toEqual([['Soup', '6.50']]);
  expect(discountText()).toBe('2.00');

  await doScan([GROCER]);

  expect(itemTexts()).toEqual(GROCER_ITEMS);
  expect(discountText()).toBe('');

  await doScan([SOUP_WITH_VOUCHER]);
  await fillItem(1, { name: 'Broth' });
  await doScan([GROCER]);

  expect(itemTexts()).toEqual([['Broth', '6.50']]);
  expect(discountText()).toBe('2.00');
  expect(formShows().amount).toBe('23.00');
});

// LEDGER-631.1: what the form says of a receipt's items

test('[LEDGER-631.1] [LEDGER-617.1] says below Discount, in the secondary color, that the items do not come to the amount, until they do', async () => {
  const { secondary } = await textColors();

  await scanPersonal(MISREAD);

  expect(itemSentenceTexts()).toEqual([mismatch('$1.00')]);
  expect(colorOf(itemSentences()[0])).toBe(secondary);
  expect(inTreeOrder(discountField()!, itemSentences()[0])).toBe(true);

  await fillItem(2, { amount: '4' });

  expect(itemSentenceTexts()).toEqual([]);
});

test('[LEDGER-631.1] gives the difference when the items are over the amount, by however much, and says nothing in red', async () => {
  const { secondary } = await textColors();
  await scanPersonal(OVER);

  expect(itemSentenceTexts()).toEqual([mismatch('$4.00')]);
  expect(colorOf(itemSentences()[0])).toBe(secondary);

  await removeItem(2);
  expect(itemSentenceTexts()).toEqual([]);

  await fillItem(1, { amount: '9999999999.99' });
  expect(itemSentenceTexts()).toEqual([mismatch('$9,999,999,993.49')]);
  expect(canAdd()).toBe(true);
});

test('[LEDGER-632.1] [LEDGER-302.3] saves an expense whose items are over the amount with all of them', async () => {
  await scanPersonal(OVER);
  expect(itemSentenceTexts()).toEqual([mismatch('$4.00')]);
  expect(canAdd()).toBe(true);

  await addTheExpense();

  expect((await storedExpenses())[0]).toMatchObject({
    title: 'Harbour Deli',
    amountMinor: 1050,
    currency: 'USD',
  });
  expect(await storedItems(file)).toEqual({
    items: [
      ['Soup', 650],
      ['Was now', 400],
      ['Rye Bread', 400],
    ],
    discounts: [],
  });
});

test('[LEDGER-631.1] [LEDGER-632.1] gives the difference when the discount is more than the items, says nothing in red, and saves the expense with both', async () => {
  const { secondary } = await textColors();
  await scanPersonal(SOUP_WITH_VOUCHER);
  expect(itemSentenceTexts()).toEqual([]);

  await fillItem(1, { amount: '1' });

  expect(itemSentenceTexts()).toEqual([mismatch('$5.50')]);
  expect(colorOf(itemSentences()[0])).toBe(secondary);
  expect(canAdd()).toBe(true);
  await addTheExpense();
  expect((await storedExpenses())[0]).toMatchObject({
    title: 'Harbour Deli',
    amountMinor: 450,
    currency: 'USD',
  });
  expect(await storedItems(file)).toEqual({
    items: [['Soup', 100]],
    discounts: [200],
  });
});

test('[LEDGER-631.1] counts the tax that was read, whether the amount has it or not', async () => {
  await scanPersonal(VOUCHER_RECEIPT);
  expect(itemsHeading()).not.toBeNull();
  expect(itemSentenceTexts()).toEqual([]);

  await fillForm({ amount: '7.50' });
  expect(itemSentenceTexts()).toEqual([]);

  await fillForm({ amount: '8' });
  expect(itemSentenceTexts()).toEqual([mismatch('$0.25')]);
});

test('[LEDGER-631.1] [LEDGER-618.1] says that an item of the receipt has no name, until it has one', async () => {
  await scanPersonal(NAMELESS);
  expect(itemSentenceTexts()).toEqual([NO_NAME]);

  await fillItem(2, { name: 'Rye Bread' });

  expect(itemSentenceTexts()).toEqual([]);
});

test('[LEDGER-631.1] [LEDGER-50.6] still says that a receipt scanned under By item does not come to the amount once Split with others is off', async () => {
  await openPersonalForm();
  await chooseGroup('Brisbane');
  await chooseWay('By item');
  await doScan([MISREAD]);

  await setSplit(false);

  expect(itemsHeading()).not.toBeNull();
  expect(itemSentenceTexts()).toEqual([mismatch('$1.00')]);
});

test.each<[string, { amount: string }, string | undefined]>([
  ['under the amount', { amount: '1' }, undefined],
  ['over the amount', { amount: '30' }, undefined],
  ['less than the discount', { amount: '12' }, '15'],
])(
  '[LEDGER-631.1] says nothing of items typed under By item that are %s, and lets them be saved',
  async (_, item, discount) => {
    await coffeeRunByItem(item);
    if (discount !== undefined) await fillDiscount(discount);

    await setSplit(false);

    expect(itemsHeading()).not.toBeNull();
    expect(itemSentenceTexts()).toEqual([]);
    expect(canAdd()).toBe(true);
  },
);

// LEDGER-632.1: what the items stop

test('[LEDGER-632.1] [LEDGER-302.3] disables Add while an amount field or Discount holds text that is no amount, but not once Split with others is on with another split', async () => {
  await scanPersonal(DELI);
  expect(canAdd()).toBe(true);

  for (const text of ['12abc', '10.999', '-1', '00', '10000000000.00']) {
    await fillItem(2, { amount: text });
    expect([text, canAdd()]).toEqual([text, false]);
    await fillItem(2, { amount: '' });
    expect([text, canAdd()]).toEqual([text, true]);
    await fillDiscount(text);
    expect([text, canAdd()]).toEqual([text, false]);
    await fillDiscount('');
    expect([text, canAdd()]).toEqual([text, true]);
  }

  await fillItem(2, { amount: '12abc' });
  await fillDiscount('12abc');
  await chooseGroup('Brisbane');

  expect(rowValue('Split')).toBe('Equally');
  expect(canAdd()).toBe(true);
});

// LEDGER-633.1: the last item takes the discount with it

test('[LEDGER-633.1] [LEDGER-613.2] takes the discount and the sentence off the form with the last item, for By item too', async () => {
  await scanPersonal(VOUCHER_RECEIPT);
  await fillItem(1, { amount: '1' });
  await removeItem(2);
  expect(itemTexts()).toEqual([['Soup', '1']]);
  expect(discountText()).toBe('2.00');
  expect(itemSentenceTexts()).toHaveLength(1);

  await removeItem(1);

  expect(showsItems()).toBe(false);
  expect(itemSentenceTexts()).toEqual([]);
  expect(canAdd()).toBe(true);
  await chooseGroup('Brisbane');
  await chooseWay('By item');
  expect(itemCount()).toBe(0);
  expect(discountField()).toBeNull();
});

test('[LEDGER-633.1] [LEDGER-615.2] lets the items of the next receipt in once the last item was removed', async () => {
  await scanPersonal(VOUCHER_RECEIPT);
  await removeItem(1);
  await removeItem(1);
  expect(showsItems()).toBe(false);

  await doScan([GROCER]);

  expect(itemsHeading()).not.toBeNull();
  expect(itemTexts()).toEqual(GROCER_ITEMS);
  expect(discountText()).toBe('');
});

test.each(['5', '12abc'])(
  '[LEDGER-633.1] keeps the discount %s that is left under By item without an item for By item, and neither shows it, lets it stop anything nor stores it on a personal expense',
  async (text) => {
    await coffeeRunByItem({ name: 'Latte', amount: '9' });
    await fillDiscount(text);
    await setSplit(false);
    expect(discountText()).toBe(text);
    await chooseGroup('Brisbane');
    await chooseWay('By item');
    await removeItem(1);
    expect(discountText()).toBe(text);

    await setSplit(false);

    expect(showsItems()).toBe(false);
    expect(canAdd()).toBe(true);
    await chooseGroup('Brisbane');
    await chooseWay('By item');
    expect(discountText()).toBe(text);

    await setSplit(false);
    await addTheExpense();

    expect(await storedItems(file)).toEqual({ items: [], discounts: [] });
  },
);

/** New Expense that is not shared, with a discount of 5 left under By item without an item. */
async function leaveADiscountUnderByItem() {
  await openPersonalForm();
  await chooseGroup('Brisbane');
  await chooseWay('By item');
  await addItem();
  await fillDiscount('5');
  await removeItem(1);
  await setSplit(false);
  expect(showsItems()).toBe(false);
}

test.each([
  ['its own discount', SOUP_WITH_VOUCHER, [['Soup', 650]], '2.00', [200]],
  [
    'no discount',
    DELI,
    [
      ['Soup', 650],
      ['Rye Bread', 400],
    ],
    '',
    [],
  ],
])(
  '[LEDGER-615.2] [LEDGER-633.1] lets the items of a receipt in past a discount that the form does not show, with %s in its place',
  async (_, scanned, items, discount, discounts) => {
    await leaveADiscountUnderByItem();

    await doScan([scanned]);

    expect(itemsHeading()).not.toBeNull();
    expect(discountText()).toBe(discount);
    await addTheExpense();
    expect(await storedItems(file)).toEqual({ items, discounts });
  },
);

test('[LEDGER-615.2] [LEDGER-633.1] leaves such a discount for By item when a scan gives no items, and there it keeps those of a receipt out', async () => {
  await leaveADiscountUnderByItem();

  await doScan([deli('10.50')]);

  expect(formShows().amount).toBe('10.50');
  expect(showsItems()).toBe(false);
  await chooseGroup('Brisbane');
  await chooseWay('By item');
  expect(discountText()).toBe('5');
  await doScan([DELI]);
  expect(itemCount()).toBe(0);
  expect(discountText()).toBe('5');
});

test('[LEDGER-633.1] [LEDGER-634.1] closes without asking when all that is left on the form is the discount of an item that is gone', async () => {
  await leaveADiscountUnderByItem();

  await press('Cancel');

  await expectFormClosed();
  expect(alerts.shown()).toEqual([]);
});

// LEDGER-634.1: what counts as a change

test('[LEDGER-634.1] asks before it discards a scan that only gave items', async () => {
  await scanPersonal(
    page(['Soup', '6.50'], ['Rye Bread', '4.00'], ['2 Items']),
  );
  expect(formShows()).toMatchObject({ title: '', amount: '' });
  expect(itemTexts()).toEqual(DELI_ITEMS);
  expect(itemsHeading()).not.toBeNull();
  // That no total was read (LEDGER-582.1).
  const ofTheScan = alerts.shown();
  expect(ofTheScan).toHaveLength(1);

  await press('Cancel');

  expect(alerts.shown()).toEqual([...ofTheScan, DISCARD_CHANGES]);
});

test('[LEDGER-634.1] [LEDGER-59.6] counts a changed name, amount or discount as a change on Edit Expense, and not once it says the same again, in whatever way', async () => {
  await editVoucherExpense();

  await fillItem(1, { name: 'Broth' });
  expect(canSave()).toBe(true);
  await fillItem(1, { name: ' Soup ' });
  expect(canSave()).toBe(false);

  await fillItem(1, { amount: '6' });
  expect(canSave()).toBe(true);
  await fillItem(1, { amount: '6.5' });
  expect(canSave()).toBe(false);

  for (const text of ['1', '']) {
    await fillDiscount(text);
    expect([text, canSave()]).toEqual([text, true]);
    await fillDiscount('2');
    expect([text, canSave()]).toEqual([text, false]);
  }
  await press('Cancel');
  await expectFormClosed();
  expect(alerts.shown()).toEqual([]);
});

test('[LEDGER-634.1] counts an item that is added as a change once it is filled in, and each item that is removed, the last one too', async () => {
  await editVoucherExpense();

  await addItem();
  expect(canSave()).toBe(false);
  await fillItem(3, { name: 'Pie' });
  expect(canSave()).toBe(true);
  await removeItem(3);
  expect(canSave()).toBe(false);

  await removeItem(2);
  expect(canSave()).toBe(true);
  await removeItem(1);
  expect(showsItems()).toBe(false);
  expect(canSave()).toBe(true);
  await press('Cancel');
  expect(alerts.shown()).toEqual([DISCARD_CHANGES]);
});

test.each([
  ['an amount field', () => fillItem(1, { amount: '12abc' })],
  ['Discount', () => fillDiscount('12abc')],
])(
  '[LEDGER-634.1] [LEDGER-632.1] counts text that is no amount in %s as a change, with Save disabled',
  async (_, fill) => {
    await editVoucherExpense();

    await fill();

    expect(canSave()).toBe(false);
    await press('Cancel');
    expect(alerts.shown()).toEqual([DISCARD_CHANGES]);
  },
);

test('[LEDGER-634.1] [LEDGER-25.1] locks the fields and the buttons of the items while the expense is saved', async () => {
  await scanPersonal(VOUCHER_RECEIPT);
  expect(itemTexts()).toEqual(VOUCHER_ITEMS);
  const writes = holdWrites();

  await press('Add');

  for (const item of [1, 2]) {
    expect(isDisabled(itemButton(`Remove item ${item}`)!)).toBe(true);
    expect(itemNameField(item)).toBeDisabled();
    expect(itemAmountField(item)).toBeDisabled();
  }
  expect(isDisabled(itemButton('Add Item')!)).toBe(true);
  expect(discountField()).toBeDisabled();
  await writes.release();
  await settle();
  await expectFormClosed();
});

// The words in Traditional Chinese

// The helpers of the form go by the English names, so this reads the screen.
test('[LEDGER-630.1] [LEDGER-631.1] says 品項 above the items in Traditional Chinese, and what is off below them', async () => {
  await scanPersonal(MISREAD);

  await leaveAndComeBack(() => setAppLanguage('zh-Hant'));

  const lines = linesIn(screen.container);
  expect(lines).toContain('品項');
  expect(lines).toContain('有 US$1.00 對不上，可能有品項讀漏或讀錯。');
});
