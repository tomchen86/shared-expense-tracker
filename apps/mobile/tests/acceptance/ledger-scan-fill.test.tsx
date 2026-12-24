import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { Database } from '../../src/storage';
import {
  DISCARD_CHANGES,
  chooseDate,
  expectFormClosed,
  fillForm,
  formButton,
  formCategory,
  phoneDatabase,
  press,
  resetPhone,
  setAppLanguage,
  setRegionCurrency,
  startExpenses,
  storedExpenses,
  watchAlerts,
} from './ledger-expense-app';
import {
  isSplitOn,
  memberIds,
  startWithGroups,
} from './ledger-group-expense-app';
import { leaveAndComeBack } from './ledger-list-period-app';
import {
  DELI,
  DELI_FILLED,
  EMPTY,
  GROCER,
  GROCER_FILLED,
  GROCER_ITEMS,
  SIGN,
  doScan,
  formShows,
  openNewExpenseAtRest,
  openNewExpenseIn,
  receipt,
  scanButton,
  saidFinished,
  scanEnds,
  setScanning,
  showsReading,
  stopReading,
} from './ledger-scan-app';
import { announcements } from './ledger-trash-app';
import {
  failAt,
  hold,
  letAllGo,
  resetScanner,
  userChooses,
} from './receipt-scanner-stand-in';
import { allowWrites, settle } from './shell-appearance-app';
import { invoiceCodes } from './taiwan-invoice-codes';

// What a scan fills in on New Expense (LEDGER-580.1, LEDGER-581.2), and what stays
// when the reading is stopped (LEDGER-587.1): the text of made-up receipts
// goes through the app's own scan and the domain package's readReceipt. So do the codes of made-up
// Taiwan e-invoices (LEDGER-602.1), through its readInvoice.
//
// Runs on iOS. Each test starts the app on a phone database file of its own, in Taipei on
// 2026-10-30, in a region whose currency is USD unless the test sets another.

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

let directory: string;
let file: string;
let alerts: ReturnType<typeof watchAlerts>;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-fill-'));
  file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabase(file);
  allowWrites();
  resetPhone();
  resetScanner();
  alerts = watchAlerts();
});

afterEach(async () => {
  letAllGo();
  await settle();
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

async function openForm() {
  await startExpenses();
  await setScanning(true);
  await openNewExpenseAtRest();
}

test('[LEDGER-580.1] fills in the total, the store and the date, says nothing and saves nothing until Add is tapped', async () => {
  await openForm();
  expect(formShows()).toEqual(EMPTY);

  await doScan([DELI]);

  expect(formShows()).toEqual(DELI_FILLED);
  expect(alerts.shown()).toEqual([]);
  expect(await storedExpenses()).toEqual([]);
  expect(formButton('Add').disabled).toBe(false);
  expect(saidFinished()).toBe(1);

  await press('Add');
  await expectFormClosed();
  expect(await storedExpenses()).toEqual([
    expect.objectContaining({
      title: 'Harbour Deli',
      amountMinor: 1050,
      currency: 'USD',
      date: '2026-10-14',
    }),
  ]);
});

/** Scans the deli's receipt, and does `change` before the scan or while the receipt is read. */
async function scanAround(when: string, change: () => Promise<void>) {
  if (when === 'before the scan') await change();
  userChooses([DELI]);
  const reading = hold('recognize 0');
  await scanButton().tap();
  expect(showsReading()).toBe(true);
  if (when !== 'before the scan') await change();
  reading();
  await scanEnds();
}

const WHEN = ['before the scan', 'while the receipt is read'];
const across = <T extends readonly unknown[]>(cases: readonly T[]) =>
  WHEN.flatMap((when) => cases.map((each) => [when, ...each] as const));

test.each(
  across([
    ['the title', { title: 'Lunch' }, { ...DELI_FILLED, title: 'Lunch' }],
    ['the amount', { amount: '12' }, { ...DELI_FILLED, amount: '12' }],
    ['only spaces', { title: '   ', amount: '  ' }, DELI_FILLED],
  ] as const),
)(
  '[LEDGER-580.1] keeps what was typed %s: %s',
  async (when, _, typed, shown) => {
    await openForm();

    await scanAround(when, () => fillForm(typed));

    expect(formShows()).toEqual(shown);
    expect(alerts.shown()).toEqual([]);
  },
);

test.each(
  across([
    [['2026-10-28']],
    // Today again is a choice too.
    [['2026-10-28', '2026-10-30']],
  ] as const),
)('[LEDGER-580.1] keeps the date chosen last %s: %j', async (when, dates) => {
  await openForm();

  await scanAround(when, async () => {
    for (const date of dates) await chooseDate(date);
  });

  expect(formShows()).toEqual({ ...DELI_FILLED, date: dates.at(-1) });
});

test('[LEDGER-580.1] keeps the note and the category that the user gave while the receipt is read', async () => {
  await openForm();

  await scanAround('while the receipt is read', () =>
    fillForm({ note: 'with Casey', category: 'Shopping' }),
  );

  expect(formShows()).toEqual(DELI_FILLED);
  expect(formCategory()).toBe('Shopping');
  await press('Add');
  await expectFormClosed();
  expect(await storedExpenses()).toEqual([
    expect.objectContaining({ title: 'Harbour Deli', note: 'with Casey' }),
  ]);
});

test.each([['31/10/2026'], ['30/10/2026']])(
  '[LEDGER-580.1] leaves the date at today for a receipt of %s',
  async (date) => {
    await openForm();

    await doScan([receipt({ store: 'Harbour Deli', date, total: '10.50' })]);

    expect(formShows()).toEqual({ ...DELI_FILLED, date: '2026-10-30' });
  },
);

test('[LEDGER-580.1] fills in as if typed: the category follows the title, and closing asks first', async () => {
  await openForm();
  expect(formCategory()).toBe('Food & Dining');

  await doScan([
    receipt({ store: 'Netflix', items: [['Plan', '15.99']], total: '15.99' }),
  ]);

  expect(formShows()).toEqual({ ...EMPTY, title: 'Netflix', amount: '15.99' });
  expect(formCategory()).toBe('Entertainment');
  expect(announcements()).toContain('Category set to Entertainment');
  await press('Cancel');
  expect(alerts.shown()).toEqual([DISCARD_CHANGES]);
});

test('[LEDGER-580.1] splits the total it fills in between the group’s members', async () => {
  await startWithGroups({ Brisbane: ['Casey'] });
  await setScanning(true);
  await openNewExpenseIn('Brisbane');
  expect(isSplitOn()).toBe(true);

  await doScan([DELI]);
  await press('Add');
  await expectFormClosed();

  const ids = await memberIds(file, 'Brisbane');
  const [expense] = await storedExpenses();
  expect(expense).toMatchObject({ title: 'Harbour Deli', amountMinor: 1050 });
  expect(expense.shares).toEqual(
    expect.arrayContaining([
      { participant: ids.Taylor, amountMinor: 525 },
      { participant: ids.Casey, amountMinor: 525 },
    ]),
  );
  expect(expense.shares).toHaveLength(2);
});

test('[LEDGER-580.1] says in Traditional Chinese that the reading has ended', async () => {
  await openForm();
  await leaveAndComeBack(() => setAppLanguage('zh-Hant'));
  userChooses([DELI]);

  await scanButton('掃描收據').tap();
  await settle();
  await settle();

  expect(announcements()).toContain('讀取完成');
  expect(saidFinished()).toBe(1);
});

// Another receipt

/** The grocer's receipt, but no store was read on it. */
const NO_STORE = receipt({
  date: '20/10/2026',
  items: GROCER_ITEMS,
  total: '23.00',
});
const NETFLIX = receipt({
  store: 'Netflix',
  items: [['Plan', '15.99']],
  total: '15.99',
});
/** Of this one, only the date is read, and it is after today. */
const ONLY_TOMORROW = receipt({ date: '31/10/2026', items: [['Total']] });

test.each([
  ['no store', NO_STORE, { ...GROCER_FILLED, title: '' }],
  [
    'no date',
    receipt({ store: 'Elm Grocer', items: GROCER_ITEMS, total: '23.00' }),
    { ...GROCER_FILLED, date: '2026-10-30' },
  ],
  [
    'a date after today',
    receipt({
      store: 'Elm Grocer',
      date: '31/10/2026',
      items: GROCER_ITEMS,
      total: '23.00',
    }),
    { ...GROCER_FILLED, date: '2026-10-30' },
  ],
])(
  '[LEDGER-581.2] keeps nothing of the first receipt when the second has %s',
  async (_, second, shown) => {
    await openForm();
    await doScan([DELI]);
    expect(formShows()).toEqual(DELI_FILLED);

    await doScan([second]);

    expect(formShows()).toEqual(shown);
    expect(alerts.shown()).toEqual([]);
    // Once for each receipt.
    expect(saidFinished()).toBe(2);
  },
);

test('[LEDGER-581.2] keeps nothing of the first receipt when only an item is read of the second', async () => {
  await openForm();
  await doScan([DELI]);
  expect(formShows()).toEqual(DELI_FILLED);

  await doScan([receipt({ items: [['Soup', '6.50'], ['Total']] })]);

  expect(formShows()).toEqual(EMPTY);
});

test('[LEDGER-581.2] has the first category again when the second receipt has no store', async () => {
  await openForm();
  const before = formCategory();
  await doScan([NETFLIX]);
  expect(formCategory()).toBe('Entertainment');

  await doScan([NO_STORE]);

  expect(formShows()).toEqual({ ...GROCER_FILLED, title: '' });
  expect(formCategory()).toBe(before);
});

test('[LEDGER-581.2] keeps the category that the user chose between two receipts', async () => {
  await openForm();
  await doScan([NETFLIX]);
  await fillForm({ category: 'Shopping' });

  await doScan([NO_STORE]);

  expect(formShows()).toEqual({ ...GROCER_FILLED, title: '' });
  expect(formCategory()).toBe('Shopping');
});

test.each(
  ['before the second scan', 'while the second is read'].flatMap((when) =>
    (
      [
        ['the title', { title: 'Lunch' }, []],
        ['the amount', { amount: '12' }, []],
        ['the date', { date: '2026-10-28' }, ['2026-10-28']],
        // The first receipt's date, but the user's own choice now.
        [
          'the date, and back,',
          { date: '2026-10-14' },
          ['2026-10-28', '2026-10-14'],
        ],
      ] as const
    ).map((each) => [when, ...each] as const),
  ),
)(
  '[LEDGER-581.2] keeps what the user changed %s, %s and takes the rest from the second receipt',
  async (when, _, changed, dates) => {
    const change = async () => {
      if (dates.length === 0) await fillForm(changed);
      for (const date of dates) await chooseDate(date);
    };
    await openForm();
    await doScan([DELI]);

    if (when === 'before the second scan') await change();
    userChooses([GROCER]);
    const reading = hold('recognize 0');
    await scanButton().tap();
    expect(showsReading()).toBe(true);
    if (when !== 'before the second scan') await change();
    reading();
    await scanEnds();

    expect(formShows()).toEqual({ ...GROCER_FILLED, ...changed });
  },
);

test('[LEDGER-587.1] keeps what the first receipt filled in when the reading of the second is stopped', async () => {
  await openForm();
  await doScan([DELI]);
  userChooses([GROCER]);
  const reading = hold('recognize 0');
  await scanButton().tap();
  expect(showsReading()).toBe(true);

  await stopReading();
  expect(formShows()).toEqual(DELI_FILLED);
  reading();
  await settle();
  await settle();

  expect(formShows()).toEqual(DELI_FILLED);
  // Once, for the first receipt.
  expect(saidFinished()).toBe(1);
});

test.each([
  ['is cancelled', () => userChooses(null), 0],
  [
    'cannot be read',
    () => {
      userChooses([GROCER]);
      failAt('recognize 0');
    },
    1,
  ],
  ['gives a text of which nothing is read', () => userChooses([SIGN]), 1],
  [
    'gives a text of which only a date after today is read',
    () => userChooses([ONLY_TOMORROW]),
    1,
  ],
])(
  '[LEDGER-581.2] keeps what the first receipt filled in when the second scan %s',
  async (_, prepare, messages) => {
    await openForm();
    await doScan([DELI]);
    prepare();

    await scanButton().tap();
    await scanEnds();

    expect(formShows()).toEqual(DELI_FILLED);
    expect(alerts.shown()).toHaveLength(messages);
    // Once, for the first receipt.
    expect(saidFinished()).toBe(1);
  },
);

// A Taiwan e-invoice

/** An invoice with the deli's receipt printed around its codes: another total and another date. */
const INVOICE = { ...DELI, codes: invoiceCodes({ date: '1151016' }) };
const INVOICE_FILLED = { title: '', amount: '336.00', date: '2026-10-16' };

async function openFormIn(currency: string) {
  setRegionCurrency(currency);
  await openForm();
}

test('[LEDGER-602.1] fills in the total and the date of an invoice, and leaves the title to the user', async () => {
  await openFormIn('TWD');

  await doScan([INVOICE]);

  expect(formShows()).toEqual(INVOICE_FILLED);
  expect(alerts.shown()).toEqual([]);
  expect(saidFinished()).toBe(1);
  expect(await storedExpenses()).toEqual([]);

  await fillForm({ title: 'Breakfast' });
  await press('Add');
  await expectFormClosed();
  expect(await storedExpenses()).toEqual([
    expect.objectContaining({
      title: 'Breakfast',
      amountMinor: 33600,
      currency: 'TWD',
      date: '2026-10-16',
    }),
  ]);
});

test('[LEDGER-602.1] leaves the date at today for an invoice of tomorrow', async () => {
  await openFormIn('TWD');

  await doScan([{ ...DELI, codes: invoiceCodes({ date: '1151031' }) }]);

  expect(formShows()).toEqual({ ...INVOICE_FILLED, date: '2026-10-30' });
});

test('[LEDGER-602.1] keeps nothing of the receipt that was scanned before an invoice', async () => {
  await openFormIn('TWD');
  await doScan([DELI]);
  expect(formShows()).toEqual(DELI_FILLED);

  await doScan([INVOICE]);

  expect(formShows()).toEqual(INVOICE_FILLED);
});

test('[LEDGER-602.1] keeps what was typed before an invoice is scanned', async () => {
  await openFormIn('TWD');
  await fillForm({ title: 'Lunch', amount: '12' });

  await doScan([INVOICE]);

  expect(formShows()).toEqual({
    title: 'Lunch',
    amount: '12',
    date: '2026-10-16',
  });
});

test('[LEDGER-602.1] keeps the date that was chosen before an invoice is scanned', async () => {
  await openFormIn('TWD');
  await chooseDate('2026-10-28');

  await doScan([INVOICE]);

  expect(formShows()).toEqual({ ...INVOICE_FILLED, date: '2026-10-28' });
});

test('[LEDGER-602.1] changes nothing for two invoices in one photo, and says that no total was read', async () => {
  await openFormIn('TWD');
  await doScan([INVOICE]);
  expect(formShows()).toEqual(INVOICE_FILLED);

  const two = [
    { number: 'ZZ10203041', total: '0000010E', date: '1151020' },
    { number: 'ZZ10203042', total: '0000015E', date: '1151021' },
  ];
  await doScan([{ ...DELI, codes: two.flatMap(invoiceCodes) }]);

  expect(formShows()).toEqual(INVOICE_FILLED);
  expect(alerts.shown()).toEqual([
    [
      'Unable to Read Total',
      'No total in TWD could be read from the receipt. Check the amount.',
    ],
  ]);
  // Once, for the invoice.
  expect(saidFinished()).toBe(1);
});

test('[LEDGER-583.2] says nothing about an invoice, and that a photo without one and without text could not be read', async () => {
  await openFormIn('TWD');
  await doScan([{ codes: INVOICE.codes }]);
  expect(formShows()).toEqual(INVOICE_FILLED);
  expect(alerts.shown()).toEqual([]);

  await doScan([{ codes: INVOICE.codes.slice(1) }]);

  expect(formShows()).toEqual(INVOICE_FILLED);
  expect(alerts.shown()).toEqual([
    ['Unable to Read Receipt', 'Try again, or enter the details yourself.'],
  ]);
});

test('[LEDGER-602.1] fills in what the text says when the form is in another currency', async () => {
  await openFormIn('USD');
  await doScan([INVOICE]);
  expect(formShows()).toEqual(DELI_FILLED);
});
