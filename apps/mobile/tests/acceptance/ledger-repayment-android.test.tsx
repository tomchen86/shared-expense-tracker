import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { waitFor } from '@testing-library/react-native';
import {
  DISCARD_CHANGES,
  phoneDatabase,
  pressBack,
  resetPhone,
  setRegionCurrency,
  watchAlerts,
} from './ledger-expense-app';
import {
  allowWrites,
  holdWrites,
  resetTextSize,
  settle,
} from './shell-appearance-app';
import { isOpen } from './group-details-app';
import {
  addGroupExpense,
  memberIds,
  startWithGroups,
} from './ledger-group-expense-app';
import {
  cancelRepaymentList,
  fillRepayment,
  expectRepaymentFormClosed,
  isRepaymentFormOpen,
  isRepaymentListOpen,
  openNewRepayment,
  openRepaymentList,
  pressBackOnRepaymentList,
  pressInRepayment,
  recordRepayment,
  repaymentBarSides,
  repaymentForm,
  repaymentFormIsInATab,
  repaymentListOptions,
  repaymentRowIcons,
  repaymentRowNames,
  repaymentRowOn,
  repaymentRows,
  storedRepaymentValues,
  storedRepayments,
} from './ledger-repayment-app';
import type { Database } from '../../src/storage';

// Runs on Android only (apps/mobile/jest.config.cjs), as ledger-repayment-form.test.tsx
// and ledger-repayment-list.test.tsx do on iOS: a phone database file of its own, in
// Taipei on 2026-10-30, in a region whose currency is USD, with Taylor saved as your
// name. It checks what differs on Android: how New Repayment is presented, its lists
// as sheets, the back button, and the row's symbol.

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));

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

/** The ways Android shows a screen rising from the bottom. */
const FROM_THE_BOTTOM = ['slide_from_bottom', 'fade_from_bottom'];
const YOU = 'Taylor (You)';
const MEMBERS = [
  [YOU, false],
  ['Casey', false],
  ['Blake', false],
];

let directory: string;
let file: string;
let alerts: ReturnType<typeof watchAlerts>;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(
    path.join(os.tmpdir(), 'ledger-repayment-android-'),
  );
  file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabase(file);
  allowWrites();
  resetPhone();
  alerts = watchAlerts();
});

afterEach(() => {
  jest.restoreAllMocks();
  resetTextSize();
  fs.rmSync(directory, { recursive: true, force: true });
});

/** Starts with Brisbane and today's Dinner, 60.00 USD that Taylor pays, split between Taylor, Casey and Blake. */
async function startWithDinner() {
  await startWithGroups({ Brisbane: ['Casey', 'Blake'] });
  await addGroupExpense({
    group: 'Brisbane',
    amount: '60.00',
    payer: YOU,
    sharers: [YOU, 'Casey', 'Blake'],
  });
}

/** Starts with Dinner and opens Brisbane's New Repayment from its Balances. */
async function startOnForm() {
  await startWithDinner();
  await openNewRepayment('Brisbane');
}

test('[LEDGER-340.1] opens New Repayment as a full screen with its own header, rising from the bottom over the tab bar, on Android', async () => {
  await startOnForm();

  expect(FROM_THE_BOTTOM).toContain(repaymentForm().props.stackAnimation);
  // Android draws no title bar on a form sheet (react-native-screens), which would
  // leave the form without its Cancel and Add.
  expect(repaymentForm().props.stackPresentation).not.toBe('formSheet');
  expect(repaymentFormIsInATab()).toBe(false);
  expect(repaymentBarSides()).toEqual({ left: ['Cancel'], right: ['Add'] });
});

test('[LEDGER-341.2] opens To as a sheet titled To over the form, and keeps the choice when it is cancelled', async () => {
  await startOnForm();

  await openRepaymentList('To');

  expect(repaymentListOptions('To')).toEqual(MEMBERS);
  expect(isRepaymentFormOpen()).toBe(true);
  await cancelRepaymentList('To');
  expect(repaymentRows()).toEqual(['From, Taylor (You)', 'To, not selected']);
  expect(isRepaymentFormOpen()).toBe(true);
});

test('[LEDGER-341.2] closes the To sheet with Back, leaving the form open and the choice as it was', async () => {
  await startOnForm();
  await openRepaymentList('To');

  await pressBackOnRepaymentList('To');

  await waitFor(() => expect(isRepaymentListOpen('To')).toBe(false));
  expect(repaymentRows()).toEqual(['From, Taylor (You)', 'To, not selected']);
  expect(isRepaymentFormOpen()).toBe(true);
  expect(alerts.shown()).toEqual([]);
});

test('[LEDGER-341.2] opens From as a sheet titled From with you selected', async () => {
  await startOnForm();

  await openRepaymentList('From');

  expect(repaymentListOptions('From')).toEqual([
    [YOU, true],
    ['Casey', false],
    ['Blake', false],
  ]);
});

test('[LEDGER-344.1] saves the repayment chosen in the sheets on Android', async () => {
  await startOnForm();
  await fillRepayment({ from: 'Casey', to: YOU, amount: '20' });
  expect(repaymentRows()).toEqual(['From, Casey', 'To, Taylor (You)']);

  await pressInRepayment('Add');

  await expectRepaymentFormClosed();
  const ids = await memberIds(file, 'Brisbane');
  expect(await storedRepaymentValues(file)).toMatchObject([
    {
      date: '2026-10-30',
      amountMinor: 2000,
      currency: 'USD',
      payer: ids.Casey,
      receiver: ids.Taylor,
    },
  ]);
});

test('[LEDGER-342.2] [LEDGER-344.1] picks JPY in the Currency sheet on Android and saves the repayment in it', async () => {
  await startWithDinner();
  // Sushi, 3000 JPY that Casey pays for Taylor and Casey, gives Brisbane a second currency.
  setRegionCurrency('JPY');
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Sushi',
    amount: '3000',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
  });
  setRegionCurrency('USD');
  await openNewRepayment('Brisbane');
  expect(repaymentRows()).toEqual([
    'From, Taylor (You)',
    'To, not selected',
    'Currency, USD',
  ]);

  await openRepaymentList('Currency');
  expect(repaymentListOptions('Currency')).toEqual([
    ['JPY', false],
    ['USD', true],
  ]);
  await cancelRepaymentList('Currency');
  await fillRepayment({ to: 'Casey', currency: 'JPY', amount: '1500' });
  expect(repaymentRows()).toEqual([
    'From, Taylor (You)',
    'To, Casey',
    'Currency, JPY',
  ]);
  await pressInRepayment('Add');

  await expectRepaymentFormClosed();
  expect(await storedRepaymentValues(file)).toMatchObject([
    { amountMinor: 1500, currency: 'JPY' },
  ]);
});

test('[LEDGER-345.1] closes New Repayment with Back when nothing changed, back on Balances', async () => {
  await startOnForm();

  await pressBack();

  await expectRepaymentFormClosed();
  expect(alerts.shown()).toEqual([]);
  expect(isOpen('Balances')).toBe(true);
  expect(await storedRepayments(file)).toEqual([]);
});

test('[LEDGER-346.1] asks before Back discards a change, and Discard closes the form without saving', async () => {
  await startOnForm();
  await fillRepayment({ to: 'Casey', amount: '20' });

  await pressBack();
  expect(isRepaymentFormOpen()).toBe(true);
  expect(alerts.shown()).toEqual([DISCARD_CHANGES]);
  await alerts.choose('Discard');

  await expectRepaymentFormClosed();
  expect(await storedRepayments(file)).toEqual([]);
});

test('[LEDGER-347.1] keeps New Repayment open when Back is pressed while the repayment is being saved', async () => {
  await startOnForm();
  await fillRepayment({ to: 'Casey', amount: '20' });
  const writes = holdWrites();
  await pressInRepayment('Add');

  await pressBack();

  expect(isRepaymentFormOpen()).toBe(true);
  expect(alerts.shown()).toEqual([]);
  await writes.release();
  await settle();
  await expectRepaymentFormClosed();
  expect(await storedRepayments(file)).toHaveLength(1);
});

test('[LEDGER-350.3] draws the swap_horiz symbol on a repayment row on Android, which a screen reader does not read', async () => {
  await startWithDinner();

  await recordRepayment('Brisbane', { from: 'Casey', to: YOU, amount: '20' });

  await waitFor(() =>
    expect(repaymentRowNames('Brisbane')).toEqual([
      'Casey paid you, $20.00, Repayment, Oct 30, 2026',
    ]),
  );
  const row = repaymentRowOn('Brisbane', 'Casey paid you');
  await waitFor(() => expect(repaymentRowIcons(row)).toEqual(['swap_horiz']));
});
