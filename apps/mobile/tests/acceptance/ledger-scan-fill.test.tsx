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
  startExpenses,
  storedExpenses,
  watchAlerts,
} from './ledger-expense-app';
import {
  isSplitOn,
  memberIds,
  startWithGroups,
} from './ledger-group-expense-app';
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
  scanEnds,
  setScanning,
  showsReading,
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

// What a scan fills in on New Expense (LEDGER-580.1, LEDGER-581.1): the text of made-up receipts
// goes through the app's own scan and the domain package's readReceipt.
//
// Runs on iOS. Each test starts the app on a phone database file of its own, in Taipei on
// 2026-10-30, in a region whose currency is USD.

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

// Another receipt

test.each([
  [
    'no store',
    receipt({ date: '20/10/2026', items: GROCER_ITEMS, total: '23.00' }),
    { ...GROCER_FILLED, title: '' },
  ],
  [
    'no date',
    receipt({ store: 'Elm Grocer', items: GROCER_ITEMS, total: '23.00' }),
    { ...GROCER_FILLED, date: '2026-10-30' },
  ],
])(
  '[LEDGER-581.1] keeps nothing of the first receipt when the second has %s',
  async (_, second, shown) => {
    await openForm();
    await doScan([DELI]);
    expect(formShows()).toEqual(DELI_FILLED);

    await doScan([second]);

    expect(formShows()).toEqual(shown);
    expect(alerts.shown()).toEqual([]);
  },
);

test.each([
  ['the title', () => fillForm({ title: 'Lunch' }), { title: 'Lunch' }],
  ['the amount', () => fillForm({ amount: '12' }), { amount: '12' }],
  ['the date', () => chooseDate('2026-10-28'), { date: '2026-10-28' }],
])(
  '[LEDGER-581.1] keeps %s that the user changed after the first receipt, and takes the rest from the second',
  async (_, change, changed) => {
    await openForm();
    await doScan([DELI]);
    await change();

    await doScan([GROCER]);

    expect(formShows()).toEqual({ ...GROCER_FILLED, ...changed });
  },
);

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
])(
  '[LEDGER-581.1] keeps what the first receipt filled in when the second scan %s',
  async (_, prepare, messages) => {
    await openForm();
    await doScan([DELI]);
    prepare();

    await scanButton().tap();
    await scanEnds();

    expect(formShows()).toEqual(DELI_FILLED);
    expect(alerts.shown()).toHaveLength(messages);
  },
);
