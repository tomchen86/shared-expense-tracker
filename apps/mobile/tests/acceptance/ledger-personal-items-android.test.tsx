import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { Database } from '../../src/storage';
import {
  expectFormClosed,
  formButton,
  formScreen,
  inTreeOrder,
  openEditExpense,
  phoneDatabase,
  press,
  resetPhone,
  watchAlerts,
} from './ledger-expense-app';
import {
  detailLines,
  detailScreen,
  goBackFromDetails,
  openDetails,
} from './ledger-expense-list-app';
import {
  addItem,
  chooseGroup,
  chooseWay,
  discountField,
  discountText,
  fillItem,
  itemAmountField,
  itemButton,
  itemNameField,
  itemSentenceTexts,
  itemSentences,
  itemTexts,
  itemsFor,
  removeItem,
  setSplit,
  splitSwitch,
} from './ledger-group-expense-app';
import {
  MISREAD,
  NOTHING_STORED,
  VOUCHER_ITEMS,
  VOUCHER_LINES,
  VOUCHER_RECEIPT,
  addPersonal,
  addTheExpense,
  expectNoFocus,
  itemsHeading,
  linesUnderItems,
  mismatch,
  scanPersonal,
  showsItems,
  storedItems,
} from './ledger-personal-items-app';
import { letAllGo, onAndroid, resetScanner } from './receipt-scanner-stand-in';
import { androidLook, headingsDrawn, inLook } from './heading-look';
import { allowWrites, settle } from './shell-appearance-app';

// The items of a personal expense on Android (LEDGER-630.2 to LEDGER-638.2): the same rows in the
// same order as on iOS, and the way through them from a scan to the details, Edit Expense and a
// group. Each rule is tested on iOS, in ledger-personal-items.test.tsx and
// ledger-personal-items-stored.test.tsx.
//
// Runs on Android only, in Taipei on 2026-10-30, in a region whose currency is USD.

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('./receipt-scanner-stand-in'),
);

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

let directory: string;
let file: string;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'personal-android-'));
  file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabase(file);
  allowWrites();
  resetPhone();
  resetScanner();
  onAndroid('ready');
  watchAlerts();
});

afterEach(async () => {
  letAllGo();
  await settle();
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

test('[LEDGER-630.2] [LEDGER-631.1] [LEDGER-633.1] has the items of a scan under Items on Android, below the switch and in the order a finger and TalkBack go through them, and nothing of them once the last is removed', async () => {
  await scanPersonal(MISREAD);

  expect(itemsHeading()).not.toBeNull();
  expect(itemsFor()).toEqual([]);
  expect(itemSentenceTexts()).toEqual([mismatch('$1.00')]);
  expect(itemAmountField(1)).toHaveProp('keyboardType', 'decimal-pad');
  expect(discountField()).toHaveProp('keyboardType', 'decimal-pad');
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
      itemSentences()[0],
    ),
  ).toBe(true);
  expectNoFocus();

  await addItem();
  expect(itemNameField(3).props.autoFocus).toBe(true);
  await setSplit(true);
  expect(showsItems()).toBe(false);
  await setSplit(false);
  expect(itemTexts()).toHaveLength(3);
  expectNoFocus();

  for (const item of [3, 2, 1]) await removeItem(item);
  expect(showsItems()).toBe(false);
});

test('[LEDGER-635.2] [LEDGER-636.1] [LEDGER-637.2] [LEDGER-638.2] keeps the items on Android: on the details, in Edit Expense, and with the split of a group', async () => {
  const id = await addPersonal(VOUCHER_RECEIPT);

  await openDetails('Harbour Deli');
  expect(linesUnderItems(detailLines())).toEqual(VOUCHER_LINES);
  await goBackFromDetails();

  await openEditExpense(id);
  expect(itemsHeading()).not.toBeNull();
  expect(itemTexts()).toEqual(VOUCHER_ITEMS);
  expect(discountText()).toBe('2.00');
  expect(formButton('Save').disabled).toBe(true);
  await fillItem(1, { name: 'Broth' });
  expect(formButton('Save').disabled).toBe(false);

  await chooseGroup('Brisbane');
  await chooseWay('By item');
  expect(itemTexts()).toEqual([['Broth', '6.50'], VOUCHER_ITEMS[1]]);
  expect(itemsFor()).toEqual(['Everyone', 'Everyone']);
  await press('Save');
  await expectFormClosed();

  expect(await storedItems(file)).toEqual(NOTHING_STORED);
  await openDetails('Harbour Deli');
  expect(detailLines()).toContain('Broth');
  expect(detailLines()).not.toContain('Items');
});

test('[SHELL-160.2] [SHELL-162.1] draws Items as a section heading on the form of a scan and on its details', async () => {
  const look = await androidLook();
  await scanPersonal(VOUCHER_RECEIPT);
  const onForm = headingsDrawn(formScreen(), ['Items'], look);
  await addTheExpense();

  await openDetails('Harbour Deli');

  expect({
    onForm,
    onDetails: headingsDrawn(detailScreen(), ['Items'], look),
  }).toEqual({
    onForm: inLook(['Items'], look),
    onDetails: inLook(['Items'], look),
  });
});
