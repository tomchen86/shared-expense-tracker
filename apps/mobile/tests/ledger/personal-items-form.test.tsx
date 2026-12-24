import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { StyleSheet } from 'react-native';
import { act, within } from '@testing-library/react-native';
import {
  expectFormClosed,
  formButton,
  formScreen,
  phoneDatabase,
  press,
  resetPhone,
  watchAlerts,
} from '../acceptance/ledger-expense-app';
import {
  detailScreen,
  openDetails,
} from '../acceptance/ledger-expense-list-app';
import {
  addItem,
  chooseGroup,
  chooseWay,
  discountField,
  discountText,
  fillDiscount,
  itemAmountField,
  itemCount,
  itemNameField,
  itemTexts,
  removeItem,
  setSplit,
} from '../acceptance/ledger-group-expense-app';
import {
  SOUP_WITH_VOUCHER,
  VOUCHER_ITEMS,
  VOUCHER_RECEIPT,
  openPersonalForm,
  showsItems,
  storedItems,
} from '../acceptance/ledger-personal-items-app';
import { DELI, GROCER, doScan, formShows } from '../acceptance/ledger-scan-app';
import { letAllGo, resetScanner } from '../acceptance/receipt-scanner-stand-in';
import {
  allowWrites,
  holdWrites,
  settle,
} from '../acceptance/shell-appearance-app';
import { componentsIn } from '../acceptance/shell-tabs-app';
import type { Database } from '../../src/storage';

// The items on a personal expense's form and details: cases that the acceptance tests leave
// open. The receipts are made up.

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('../acceptance/receipt-scanner-stand-in'),
);

// Not virtual, as in the expense form's acceptance tests.
jest.mock('expo-localization', () => {
  const phone = () =>
    jest.requireActual<typeof import('../acceptance/ledger-expense-app')>(
      '../acceptance/ledger-expense-app',
    );
  return {
    ...jest.requireActual<object>('expo-localization'),
    getLocales: () => phone().phoneLocales(),
    getCalendars: () => phone().phoneCalendars(),
    useLocales: () => phone().phoneLocales(),
    useCalendars: () => phone().phoneCalendars(),
  };
});

let directory: string;
let file: string;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'personal-items-form-'));
  file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabase(file);
  allowWrites();
  resetPhone();
  resetScanner();
  watchAlerts();
});

afterEach(async () => {
  letAllGo();
  await settle();
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

const DELI_ITEMS = [
  ['Soup', '6.50'],
  ['Rye Bread', '4.00'],
];
const GROCER_ITEMS = [
  ['Olive Oil', '17.00'],
  ['Pears', '6.00'],
];

// A key or a press can reach the app late, once it has gone on: it comes from the field or the
// button as it was drawn before, so the tests keep what that one was given to do and use it later.

/**
 * What the app gave the button `name` to do, as it is drawn now. Pressing the button itself later
 * would prove nothing: React Native drops a press on one that is gone or disabled by then.
 */
const pressOf = (name: string): (() => void) =>
  componentsIn(
    formScreen(),
    (type) => typeof type === 'function' && type.name === 'Pressable',
  ).find(({ props }) => props.accessibilityLabel === name)!.props.onPress;

/**
 * Keeps the fields and buttons of the items as they are drawn now. What it gives back uses each of
 * them later, and says which ones changed the items or the discount then.
 */
function drawnNow() {
  const keyIn =
    ({ props: { onChangeText } }: ReturnType<typeof itemNameField>) =>
    () =>
      onChangeText('12');
  const late: [string, () => void][] = [
    ['Item 1 name', keyIn(itemNameField(1))],
    ['Item 1 amount', keyIn(itemAmountField(1))],
    ['Discount', keyIn(discountField()!)],
    ['Add Item', pressOf('Add Item')],
    ['Remove item 1', pressOf('Remove item 1')],
  ];
  const shown = () => JSON.stringify([itemTexts(), discountText()]);
  return async () => {
    const changed: string[] = [];
    for (const [name, use] of late) {
      const before = shown();
      await act(async () => use());
      await settle();
      if (shown() !== before) changed.push(name);
    }
    return changed;
  };
}

test("takes nothing typed or pressed for a receipt's items for the next one's", async () => {
  await openPersonalForm();
  await doScan([VOUCHER_RECEIPT]);
  const field = itemNameField(1);
  const typeAndPress = drawnNow();

  await doScan([GROCER]);
  // Compared here: Jest cannot write a field into its report.
  expect(itemNameField(1) === field).toBe(false);

  expect(await typeAndPress()).toEqual([]);
  expect(itemTexts()).toEqual(GROCER_ITEMS);
  expect(discountText()).toBe('');
  // Nor are they the user's now: another receipt's still take their place.
  await doScan([DELI]);
  expect(itemTexts()).toEqual(DELI_ITEMS);
});

test('saves what was typed just before Add, though React has not drawn it yet', async () => {
  await openPersonalForm();
  await doScan([VOUCHER_RECEIPT]);
  const add = formButton('Add');

  // One act(): on a busy phone the keys and the press can reach React in one batch.
  await act(async () => {
    itemNameField(1).props.onChangeText('Broth');
    discountField()!.props.onChangeText('1');
    await add.press();
  });
  await settle();

  await expectFormClosed();
  expect(await storedItems(file)).toEqual({
    items: [
      ['Broth', 650],
      ['Rye Bread', 300],
    ],
    discounts: [100],
  });
});

test('takes nothing typed or pressed once Add was tapped', async () => {
  await openPersonalForm();
  await doScan([VOUCHER_RECEIPT]);
  const typeAndPress = drawnNow();
  const writes = holdWrites();
  await press('Add');

  expect(await typeAndPress()).toEqual([]);
  await writes.fail();
  await settle();
  expect(itemTexts()).toEqual(VOUCHER_ITEMS);
  expect(discountText()).toBe('2.00');
});

test('keeps nothing typed in Discount as the last item was removed', async () => {
  await openPersonalForm();
  await doScan([SOUP_WITH_VOUCHER]);
  const { onChangeText } = discountField()!.props;
  await removeItem(1);
  expect(showsItems()).toBe(false);

  await act(async () => onChangeText('2.005'));
  await settle();

  await chooseGroup('Brisbane');
  await chooseWay('By item');
  expect(itemCount()).toBe(0);
  expect(discountField() === null).toBe(true);
});

// A discount that is left under By item, with no item there

async function openByItem() {
  await openPersonalForm();
  await chooseGroup('Brisbane');
  await chooseWay('By item');
  await addItem();
}

async function leaveADiscount() {
  await openByItem();
  await fillDiscount('5');
  await removeItem(1);
  expect(discountText()).toBe('5');
}

test("puts a receipt's items in the place of a discount left under By item, for By item as well", async () => {
  await leaveADiscount();
  await setSplit(false);

  await doScan([DELI]);
  await chooseGroup('Brisbane');
  await chooseWay('By item');

  expect(itemTexts()).toEqual(DELI_ITEMS);
  expect(discountText()).toBe('');
});

test("puts the next receipt's items in the place of those that replaced a discount left under By item", async () => {
  await leaveADiscount();
  await setSplit(false);
  await doScan([DELI]);
  expect(itemTexts()).toEqual(DELI_ITEMS);

  await doScan([GROCER]);

  expect(itemTexts()).toEqual(GROCER_ITEMS);
});

test("keeps a receipt's items out for a discount left under By item while the group's split is another one", async () => {
  await leaveADiscount();
  await chooseWay('Equally');

  await doScan([DELI]);
  expect(formShows().amount).toBe('10.50');
  await chooseWay('By item');

  expect(itemCount()).toBe(0);
  expect(discountText()).toBe('5');
});

test("keeps a receipt's items out for a discount below an item that is not filled in", async () => {
  await openByItem();
  await fillDiscount('1');
  await setSplit(false);

  await doScan([DELI]);

  expect(formShows().amount).toBe('10.50');
  expect(itemTexts()).toEqual([['', '']]);
  expect(discountText()).toBe('1');
});

// Jest lays nothing out: at the largest text on an iPhone SE, an amount beside a name that only
// shrinks left the name no width at all.
test('puts an amount below its name on the details once both do not fit in the row', async () => {
  await openPersonalForm();
  await doScan([DELI]);
  await press('Add');
  await settle();
  await openDetails('Harbour Deli');

  const inDetails = within(detailScreen());
  const name = StyleSheet.flatten(inDetails.getByText('Soup').props.style);
  const amount = inDetails.getByText('$6.50');
  const row = StyleSheet.flatten(amount.parent!.props.style);
  // The row breaks where the amount and the least width of the name do not fit in one line.
  expect(row).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap' });
  expect(name).toMatchObject({ flexBasis: '40%', flexGrow: 1 });
  // On its own line it still stands on the right.
  expect(StyleSheet.flatten(amount.props.style).marginLeft).toBe('auto');
});
