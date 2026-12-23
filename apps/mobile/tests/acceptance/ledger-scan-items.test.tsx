import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ActionSheetIOS } from 'react-native';
import { fireEvent, screen, within } from '@testing-library/react-native';
import type { Database } from '../../src/storage';
import {
  expectFormClosed,
  fillForm,
  formButton,
  formScreen,
  inTreeOrder,
  openEditExpense,
  phoneDatabase,
  press,
  resetPhone,
  setAppLanguage,
  setRegionCurrency,
  storedExpenses,
  watchAlerts,
} from './ledger-expense-app';
import { detailLines, linesIn, openDetails } from './ledger-expense-list-app';
import {
  ITEM_LIMIT,
  addItem,
  addItems,
  chooseGroup,
  chooseLeftOver,
  chooseWay,
  colorOf,
  discountField,
  discountText,
  fillDiscount,
  fillItem,
  isSplitOn,
  itemAmountField,
  itemCount,
  itemNameField,
  itemSentenceTexts,
  itemSentences,
  itemTexts,
  itemsFor,
  leftOver,
  memberIds,
  pressItemPeople,
  pressSharers,
  removeItem,
  rowValue,
  splitRow,
  startWithGroups,
  textColors,
} from './ledger-group-expense-app';
import { leaveAndComeBack } from './ledger-list-period-app';
import {
  DELI,
  DELI_FILLED,
  GROCER,
  GROCER_FILLED,
  NO_TOTAL,
  SIGN,
  doScan,
  formShows,
  openNewExpenseAtRest,
  page,
  receipt,
  scanButton,
  scanEnds,
  setScanning,
  showsReading,
} from './ledger-scan-app';
import {
  failAt,
  hold,
  letAllGo,
  resetScanner,
  userChooses,
} from './receipt-scanner-stand-in';
import { allowWrites, settle } from './shell-appearance-app';
import { invoiceCodes } from './taiwan-invoice-codes';

// The items of a scanned receipt on the form (LEDGER-615.1 to LEDGER-617.1, issue 493): what a
// scan puts under By item, what makes way for another receipt, and what the form says when the
// items do not come to the amount. Runs as ledger-scan-fill.test.tsx does: the text of made-up
// receipts goes through the app's own scan and the domain package's readReceipt, on iOS, on a phone
// database file of its own, in Taipei on 2026-10-30, in a region whose currency is USD unless the
// test sets another. The discount's own rules are in ledger-group-expense-discount.test.tsx.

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

const YOU = 'Taylor (You)';
const EVERYONE = [YOU, 'Casey', 'Blake'];
/** A test that draws 100 items. */
const LONG = 60_000;

let directory: string;
let file: string;
let alerts: ReturnType<typeof watchAlerts>;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-items-'));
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

// Receipts, all of them made up

type Row = readonly [string, string?];

/** The deli's receipt (LEDGER-580.1) with these rows in place of its items and its total. */
const deli = (total: string, ...items: Row[]) =>
  receipt({
    store: 'Harbour Deli',
    date: '14/10/2026',
    items: [...items],
    total,
  });
const SOUP: Row = ['Soup', '6.50'];
const RYE_BREAD: Row = ['Rye Bread', '4.00'];

const DELI_ITEMS = [
  ['Soup', '6.50'],
  ['Rye Bread', '4.00'],
];
const GROCER_ITEMS = [
  ['Olive Oil', '17.00'],
  ['Pears', '6.00'],
];
/** An invoice with the deli's receipt printed around its codes (LEDGER-602.1). */
const INVOICE = { ...DELI, codes: invoiceCodes() };
const INVOICE_ITEMS = [
  ['豆漿', '70.00'],
  ['蛋餅', '156.00'],
  ['咖啡', '110.00'],
];
/** An item's own money off, then a voucher and tax on everything. */
const VOUCHER_AND_TAX = deli(
  '8.25',
  SOUP,
  RYE_BREAD,
  ['Bakery Deal', '-1.00'],
  ['Subtotal', '9.50'],
  ['Voucher', '-2.00'],
  ['Sales Tax', '0.75'],
);
const SOUP_WITH_VOUCHER = deli('4.50', SOUP, ['Voucher', '-2.00']);
/** The bread's 4.00 was read as 3.00. */
const MISREAD = deli('10.50', SOUP, ['Rye Bread', '3.00']);
const TAXED = deli(
  '11.25',
  SOUP,
  RYE_BREAD,
  ['Subtotal', '10.50'],
  ['Sales Tax', '0.75'],
);

const mismatch = (amount: string) =>
  `There's a ${amount} mismatch. Items may be missing or misread.`;
const HINT = 'Items may be missing or misread.';

// The form

/** Starts with Brisbane and Tokyo, turns the setting on, and opens New Expense with no group. */
async function openForm() {
  await startWithGroups({ Brisbane: ['Casey', 'Blake'], Tokyo: ['Casey'] });
  await setScanning(true);
  await openNewExpenseAtRest();
}

/** Turns on Split with others, selects Brisbane and sets the split to By item. */
async function inBrisbaneByItem() {
  await chooseGroup('Brisbane');
  await chooseWay('By item');
}

async function openByItem() {
  await openForm();
  await inBrisbaneByItem();
}

/** Scans this receipt on a new form, and then splits it By item in Brisbane. */
async function scanThenByItem(...pages: Parameters<typeof doScan>[0]) {
  await openForm();
  await doScan(pages);
  await inBrisbaneByItem();
}

const canAdd = () => !formButton('Add').disabled;

/** No field of an item takes focus, and neither does the discount's. */
function expectNoFocus() {
  const fields = Array.from({ length: itemCount() }, (_, index) => [
    itemNameField(index + 1),
    itemAmountField(index + 1),
  ]).flat();
  for (const field of [...fields, discountField()!])
    expect(field.props.autoFocus).not.toBe(true);
}

const WHEN = ['before the scan', 'while the receipt is read'];

/** Scans this receipt, and does `change` before the scan or while the receipt is read. */
async function scanAround(
  when: string,
  pages: Parameters<typeof doScan>[0],
  change: () => Promise<void>,
) {
  if (when === WHEN[0]) await change();
  userChooses(pages);
  const reading = hold('recognize 0');
  await scanButton().tap();
  expect(showsReading()).toBe(true);
  if (when !== WHEN[0]) await change();
  reading();
  await scanEnds();
}

const across = <T extends readonly unknown[]>(cases: readonly T[]) =>
  WHEN.flatMap((when) => cases.map((each) => [when, ...each] as const));

// LEDGER-615.1: what a scan puts there

test('[LEDGER-615.1] [LEDGER-50.6] leaves the split alone, and has the items under By item once a group is chosen after the scan', async () => {
  await openForm();

  await doScan([DELI]);

  expect(formShows()).toEqual(DELI_FILLED);
  expect(isSplitOn()).toBe(false);
  await chooseGroup('Brisbane');
  expect(rowValue('Split')).toBe('Equally');
  await chooseWay('By item');
  expect(itemTexts()).toEqual(DELI_ITEMS);
  expect(itemsFor()).toEqual(['Everyone', 'Everyone']);
  expect(discountText()).toBe('');
  expect(leftOver()).toBeUndefined();
  expectNoFocus();
  expect(alerts.shown()).toEqual([]);
});

test('[LEDGER-615.1] leaves the split of a group Equally, with the items for when the user chooses By item', async () => {
  await openForm();
  await chooseGroup('Brisbane');

  await doScan([DELI]);

  expect(rowValue('Split')).toBe('Equally');
  expect(itemCount()).toBe(0);
  await chooseWay('By item');
  expect(itemTexts()).toEqual(DELI_ITEMS);
  expect(itemsFor()).toEqual(['Everyone', 'Everyone']);
});

test.each<[string, () => Promise<void>]>([
  ['no item', async () => undefined],
  [
    'an item without a name and an amount',
    async () => {
      await addItems(EVERYONE, { name: '   ', for: ['Casey'] });
      expect(itemsFor()).toEqual(['Casey']);
    },
  ],
])(
  '[LEDGER-615.1] fills in the items on a form that is By item already, with %s',
  async (_, prepare) => {
    await openByItem();
    await prepare();

    await doScan([DELI]);

    expect(rowValue('Split')).toBe('By item');
    expect(itemTexts()).toEqual(DELI_ITEMS);
    expect(itemsFor()).toEqual(['Everyone', 'Everyone']);
    expectNoFocus();
  },
);

test('[LEDGER-615.1] [LEDGER-617.1] takes the money off everything as the discount, and leaves the tax in what is left over, with nothing said', async () => {
  await scanThenByItem(VOUCHER_AND_TAX);

  expect(itemTexts()).toEqual([
    ['Soup', '6.50'],
    ['Rye Bread', '3.00'],
  ]);
  expect(discountText()).toBe('2.00');
  expect(leftOver()).toBe('Left over $0.75, Shared equally');
  expect(itemSentenceTexts()).toEqual([]);
});

test('[LEDGER-615.1] adds up all the money off everything in one discount', async () => {
  await scanThenByItem(
    deli(
      '6.55',
      SOUP,
      ['Rye Bread', '3.00'],
      ['Subtotal', '9.50'],
      ['Member 10% off', '-0.95'],
      ['Voucher', '-2.00'],
    ),
  );

  expect(itemTexts()).toEqual([
    ['Soup', '6.50'],
    ['Rye Bread', '3.00'],
  ]);
  expect(discountText()).toBe('2.95');
  expect(leftOver()).toBeUndefined();
  expect(itemSentenceTexts()).toEqual([]);
});

test('[LEDGER-615.1] leaves an amount or a name empty that was not read', async () => {
  await scanThenByItem(deli('14.50', SOUP, ['400123', '4.00'], ['Rye Bread']));

  expect(itemTexts()).toEqual([
    ['Soup', '6.50'],
    ['', '4.00'],
    ['Rye Bread', ''],
  ]);
  expect(itemNameField(2)).toHaveProp('placeholder', 'Item 2');
  expect(itemSentenceTexts()).toEqual([mismatch('$4.00')]);
});

test.each(
  across([
    ['a name', { name: 'Wine' }, undefined, ['Wine', '']],
    ['an amount', { amount: '0' }, undefined, ['', '0']],
    ['only a discount', {}, '1', ['', '']],
  ] as const),
)(
  '[LEDGER-615.1] keeps the items and the discount whole that the user typed %s: %s',
  async (when, _, item, discount, texts) => {
    await openByItem();

    await scanAround(when, [DELI], async () => {
      await addItem();
      await fillItem(1, item);
      if (discount !== undefined) await fillDiscount(discount);
    });

    expect(itemTexts()).toEqual([texts]);
    expect(discountText()).toBe(discount ?? '');
    expect(formShows()).toEqual(DELI_FILLED);
  },
);

test(
  '[LEDGER-615.1] [LEDGER-303.1] [LEDGER-612.1] [LEDGER-617.1] takes the first 100 of 101 items, and says by how much they are off below the discount',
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
    const pages = Array.from({ length: Math.ceil(rows.length / 17) }, (_, at) =>
      page(...rows.slice(at * 17, at * 17 + 17)),
    );

    await scanThenByItem(...pages);

    expect(itemTexts()).toEqual(
      Array.from({ length: 100 }, (_, index) => [`Bun ${index + 1}`, '1.00']),
    );
    expect(leftOver()).toBe('Left over $1.00, Shared equally');
    expect(itemSentenceTexts()).toEqual([mismatch('$1.00')]);
    expect(
      inTreeOrder(
        within(formScreen()).getByText(ITEM_LIMIT),
        discountField()!,
        itemSentences()[0],
        splitRow('Left over'),
      ),
    ).toBe(true);
  },
  LONG,
);

test('[LEDGER-615.1] [LEDGER-602.1] fills in the items of an invoice', async () => {
  setRegionCurrency('TWD');
  await scanThenByItem(INVOICE);

  expect(itemTexts()).toEqual(INVOICE_ITEMS);
  expect(itemsFor()).toEqual(['Everyone', 'Everyone', 'Everyone']);
  expect(discountText()).toBe('');
  expect(leftOver()).toBeUndefined();
});

test('[LEDGER-615.1] [LEDGER-610.1] [LEDGER-66.7] saves what a scan gave: whom the user chose for an item, the discount and the tax', async () => {
  await scanThenByItem(VOUCHER_AND_TAX);
  expect(itemsFor()).toEqual(['Everyone', 'Everyone']);
  const ids = await memberIds(file, 'Brisbane');

  await pressItemPeople(1, 'Casey', 'Blake');
  expect(itemsFor()).toEqual(['Taylor (You)', 'Everyone']);
  await press('Add');
  await expectFormClosed();

  const [expense] = await storedExpenses();
  expect(expense).toMatchObject({
    title: 'Harbour Deli',
    amountMinor: 825,
    currency: 'USD',
    shares: [
      { participant: ids.Taylor, amountMinor: 617 },
      { participant: ids.Casey, amountMinor: 104 },
      { participant: ids.Blake, amountMinor: 104 },
    ],
  });
  await openDetails('Harbour Deli');
  const lines = detailLines();
  expect(
    lines.slice(lines.indexOf('By item') + 1, lines.indexOf('Group')),
  ).toEqual([
    'Soup',
    'Taylor (You)',
    '$6.50',
    'Rye Bread',
    'Everyone',
    '$3.00',
    'Discount',
    '-$2.00',
    'Left over $0.75',
    'Shared equally',
  ]);
});

// LEDGER-616.1: another receipt

test('[LEDGER-616.1] has only the items of the second receipt, and no discount of the first', async () => {
  await openByItem();
  await doScan([SOUP_WITH_VOUCHER]);
  expect(itemTexts()).toEqual([['Soup', '6.50']]);
  expect(discountText()).toBe('2.00');

  await doScan([GROCER]);

  expect(formShows()).toEqual(GROCER_FILLED);
  expect(itemTexts()).toEqual(GROCER_ITEMS);
  expect(discountText()).toBe('');
});

test('[LEDGER-616.1] [LEDGER-602.1] has only the items of an invoice that is scanned after a receipt', async () => {
  setRegionCurrency('TWD');
  await openByItem();
  await doScan([SOUP_WITH_VOUCHER]);
  expect(itemTexts()).toEqual([['Soup', '6.50']]);

  await doScan([INVOICE]);

  expect(itemTexts()).toEqual(INVOICE_ITEMS);
  expect(discountText()).toBe('');
});

test('[LEDGER-616.1] takes the items of the first receipt off the form when the second has none', async () => {
  await openByItem();
  await doScan([SOUP_WITH_VOUCHER]);
  expect(itemCount()).toBe(1);

  await doScan([
    receipt({
      store: 'Elm Grocer',
      date: '20/10/2026',
      items: [],
      total: '23.00',
    }),
  ]);

  expect(itemCount()).toBe(0);
  expect(discountField()).toBeNull();
  expect(leftOver()).toBe('Left over $23.00, Shared equally');
});

test.each(
  across([
    [
      'a name',
      () => fillItem(1, { name: 'Broth' }),
      [['Broth', '6.50'], DELI_ITEMS[1]],
    ],
    [
      'an amount',
      () => fillItem(1, { amount: '7' }),
      [['Soup', '7'], DELI_ITEMS[1]],
    ],
    [
      'an amount, and back',
      async () => {
        await fillItem(1, { amount: '7' });
        await fillItem(1, { amount: '6.50' });
      },
      DELI_ITEMS,
    ],
    [
      'the number of items, with one less',
      () => removeItem(2),
      [DELI_ITEMS[0]],
    ],
    [
      'the number of items, with one more',
      () => addItem(),
      [...DELI_ITEMS, ['', '']],
    ],
    ['whom one is for', () => pressItemPeople(1, 'Blake'), DELI_ITEMS],
    [
      'the discount, and back',
      async () => {
        await fillDiscount('1');
        await fillDiscount('');
      },
      DELI_ITEMS,
    ],
  ] as [string, () => Promise<void>, string[][]][]),
)(
  '[LEDGER-616.1] keeps the items of the first receipt as the user left them, and takes none of the second, when the user changed %s: %s',
  async (when, _, change, texts) => {
    await openByItem();
    await doScan([DELI]);
    expect(itemTexts()).toEqual(DELI_ITEMS);

    await scanAround(when, [GROCER], change);

    expect(itemTexts()).toEqual(texts);
    expect(discountText()).toBe('');
    expect(formShows()).toEqual(GROCER_FILLED);
  },
);

test.each<[string, () => Promise<void>]>([
  ['the people sharing', () => pressSharers('Blake')],
  ['how what is left over is split', () => chooseLeftOver('In proportion')],
  ['the group', () => chooseGroup('Tokyo')],
  ['the split', () => chooseWay('Equally')],
])(
  '[LEDGER-616.1] takes the items of the second receipt after the user changed only %s',
  async (_, change) => {
    await openByItem();
    await doScan([MISREAD]);
    expect(leftOver()).toBe('Left over $1.00, Shared equally');

    await change();
    await doScan([GROCER]);
    if (rowValue('Split') !== 'By item') await chooseWay('By item');

    expect(itemTexts()).toEqual(GROCER_ITEMS);
    expect(itemsFor()).toEqual(['Everyone', 'Everyone']);
  },
);

test.each<[string, () => void]>([
  ['is cancelled', () => userChooses(null)],
  [
    'cannot be read',
    () => {
      userChooses([GROCER]);
      failAt('recognize 0');
    },
  ],
  ['gives a text of which nothing is read', () => userChooses([SIGN])],
  [
    'gives a text of which only a date after today is read',
    () => userChooses([receipt({ date: '31/10/2026', items: [['Total']] })]),
  ],
])(
  '[LEDGER-616.1] keeps the items of the first receipt when the second scan %s',
  async (_, prepare) => {
    await openByItem();
    await doScan([DELI]);
    expect(itemTexts()).toEqual(DELI_ITEMS);
    prepare();

    await scanButton().tap();
    await scanEnds();

    expect(itemTexts()).toEqual(DELI_ITEMS);
    expect(formShows()).toEqual(DELI_FILLED);
  },
);

// LEDGER-617.1: what the form says when the items do not come to the amount

test('[LEDGER-617.1] says between the discount and what is left over, in the secondary color, by how much the items are off, stops nothing, and says nothing once they come to the amount', async () => {
  const { secondary } = await textColors();
  await scanThenByItem(MISREAD);

  expect(itemSentenceTexts()).toEqual([mismatch('$1.00')]);
  expect(colorOf(itemSentences()[0])).toBe(secondary);
  expect(leftOver()).toBe('Left over $1.00, Shared equally');
  expect(
    inTreeOrder(discountField()!, itemSentences()[0], splitRow('Left over')),
  ).toBe(true);
  expect(canAdd()).toBe(true);

  await fillItem(2, { amount: '4' });
  expect(itemSentenceTexts()).toEqual([]);
});

test('[LEDGER-617.1] says nothing about the items while the split is another one', async () => {
  await scanThenByItem(MISREAD);
  expect(itemSentenceTexts()).toEqual([mismatch('$1.00')]);

  await chooseWay('Equally');

  expect(itemSentenceTexts()).toEqual([]);
});

test("[LEDGER-617.1] counts the tax that was read with the items, and goes by the form's amount once the user changes it", async () => {
  await scanThenByItem(TAXED);
  expect(leftOver()).toBe('Left over $0.75, Shared equally');
  expect(itemSentenceTexts()).toEqual([]);

  await fillForm({ amount: '11' });
  expect(leftOver()).toBe('Left over $0.50, Shared equally');
  expect(itemSentenceTexts()).toEqual([mismatch('$0.25')]);

  await fillForm({ amount: '12' });
  expect(leftOver()).toBe('Left over $1.50, Shared equally');
  expect(itemSentenceTexts()).toEqual([mismatch('$0.75')]);
});

test('[LEDGER-617.1] [LEDGER-302.2] says only that items may be missing or misread below the sentence that they are over', async () => {
  const { secondary, error } = await textColors();
  await scanThenByItem(
    deli('10.50', SOUP, ['Was 5.00 now', '4.00'], RYE_BREAD),
  );

  expect(itemCount()).toBe(3);
  expect(itemSentenceTexts()).toEqual(['The items are $4.00 over.', HINT]);
  expect(itemSentences().map(colorOf)).toEqual([error, secondary]);
  expect(inTreeOrder(discountField()!, ...itemSentences())).toBe(true);
  expect(canAdd()).toBe(false);

  await removeItem(2);
  expect(itemTexts()).toEqual(DELI_ITEMS);
  expect(itemSentenceTexts()).toEqual([]);
  expect(canAdd()).toBe(true);
});

test('[LEDGER-617.1] [LEDGER-614.1] says only that items may be missing or misread below the sentence that the discount is more than the items', async () => {
  await scanThenByItem(SOUP_WITH_VOUCHER);
  expect(itemTexts()).toEqual([['Soup', '6.50']]);
  expect(itemSentenceTexts()).toEqual([]);

  await fillItem(1, { amount: '1' });

  expect(itemSentenceTexts()).toEqual([
    'The discount is $1.00 more than the items.',
    HINT,
  ]);
});

test('[LEDGER-617.1] compares the items with the amount the user types when no total was read, and says nothing while it is no amount', async () => {
  await scanThenByItem(NO_TOTAL);
  expect(itemTexts()).toEqual(DELI_ITEMS);
  expect(formShows().amount).toBe('');
  expect(itemSentenceTexts()).toEqual([]);

  await fillForm({ amount: '12' });
  expect(itemSentenceTexts()).toEqual([mismatch('$1.50')]);
  await fillForm({ amount: '12abc' });
  expect(itemSentenceTexts()).toEqual([]);
  await fillForm({ amount: '10.50' });
  expect(itemSentenceTexts()).toEqual([]);
});

test.each<[string, () => Promise<void>]>([
  ["an item's amount", () => fillItem(2, { amount: '12abc' })],
  ['the discount', () => fillDiscount('12abc')],
])(
  '[LEDGER-617.1] says nothing while the field of %s holds text that is no amount',
  async (_, change) => {
    await scanThenByItem(MISREAD);
    expect(itemSentenceTexts()).toEqual([mismatch('$1.00')]);

    await change();

    expect(itemSentenceTexts()).toEqual([]);
  },
);

test('[LEDGER-617.1] goes on with items that the user adds and removes, until none of the receipt is left', async () => {
  await scanThenByItem(MISREAD);

  await addItems(EVERYONE, { amount: '0.40' });
  expect(itemSentenceTexts()).toEqual([mismatch('$0.60')]);
  await removeItem(2);
  expect(itemSentenceTexts()).toEqual([mismatch('$3.60')]);
  await removeItem(1);

  expect(itemTexts()).toEqual([['', '0.40']]);
  expect(itemSentenceTexts()).toEqual([]);
});

test('[LEDGER-617.1] says nothing about items that the user typed, before a scan and after one', async () => {
  await openByItem();
  await fillForm({ amount: '10.50' });
  await addItems(EVERYONE, { amount: '9.50' });
  expect(itemSentenceTexts()).toEqual([]);

  await doScan([DELI]);

  expect(itemTexts()).toEqual([['', '9.50']]);
  expect(leftOver()).toBe('Left over $1.00, Shared equally');
  expect(itemSentenceTexts()).toEqual([]);

  // A receipt's own items that come to the same 9.50 do have it.
  await removeItem(1);
  await doScan([MISREAD]);
  expect(leftOver()).toBe('Left over $1.00, Shared equally');
  expect(itemSentenceTexts()).toEqual([mismatch('$1.00')]);
});

test('[LEDGER-617.1] keeps the sentence with the items when another group is chosen, and says nothing on Edit Expense', async () => {
  await scanThenByItem(MISREAD);
  await chooseGroup('Tokyo');
  await chooseWay('By item');
  expect(itemSentenceTexts()).toEqual([mismatch('$1.00')]);

  await press('Add');
  await expectFormClosed();
  await openEditExpense((await storedExpenses())[0].id);

  expect(itemTexts()).toEqual([
    ['Soup', '6.50'],
    ['Rye Bread', '3.00'],
  ]);
  expect(leftOver()).toBe('Left over $1.00, Shared equally');
  expect(itemSentenceTexts()).toEqual([]);
});

// The words in Traditional Chinese

// The helpers of the form and the details go by their English names, so these read the screen.
test('[LEDGER-612.1] [LEDGER-614.1] [LEDGER-617.1] says in Traditional Chinese what the discount is, that it is more than the items and that the items are off', async () => {
  await scanThenByItem(MISREAD);
  await fillDiscount('0.50');

  await leaveAndComeBack(() => setAppLanguage('zh-Hant'));

  const field = screen.getByLabelText('折扣');
  expect(field).toHaveProp('value', '0.50');
  expect(
    screen.getAllByText('折扣', { includeHiddenElements: true }),
  ).toHaveLength(1);
  expect(linesIn(screen.container)).toContain(
    '有 US$1.50 對不上，可能有品項讀漏或讀錯。',
  );

  await fireEvent.changeText(field, '10');
  await settle();

  const lines = linesIn(screen.container);
  const over = lines.indexOf('折扣超出品項合計 US$0.50。');
  expect(lines.slice(over, over + 2)).toEqual([
    '折扣超出品項合計 US$0.50。',
    '可能有品項讀漏或讀錯。',
  ]);
});

test('[LEDGER-66.7] shows the discount on the details in Traditional Chinese', async () => {
  await scanThenByItem(VOUCHER_AND_TAX);
  await press('Add');
  await expectFormClosed();
  await openDetails('Harbour Deli');

  await leaveAndComeBack(() => setAppLanguage('zh-Hant'));

  const lines = linesIn(screen.container);
  const discount = lines.indexOf('折扣');
  expect(lines.slice(discount, discount + 3)).toEqual([
    '折扣',
    '-US$2.00',
    '剩餘 US$0.75',
  ]);
});
