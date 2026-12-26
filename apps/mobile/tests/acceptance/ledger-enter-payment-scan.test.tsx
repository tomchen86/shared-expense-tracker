import { newPhone, removePhones, resetPhones, type Phone } from './backup-app';
import {
  BEAN_BAR,
  formHolds,
  greenGrocer,
  notificationLines,
  openFrom,
  startWith,
} from './ledger-enter-payment-app';
import { resetPhone } from './ledger-expense-app';
import { itemTexts } from './ledger-group-expense-app';
import {
  NO_AMOUNT,
  bank,
  resetPaymentReads,
} from './ledger-pending-payments-app';
import {
  DELI,
  GROCER,
  doScan,
  formComesToRest,
  setScanning,
} from './ledger-scan-app';
import { resetNotifications } from './payment-notifications-app';
import { letAllGo, resetScanner } from './receipt-scanner-stand-in';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';

// A receipt scanned on New Expense that was opened from a pending payment. The texts of made-up
// receipts go through the app's own scan. Runs on iOS. Each test writes recorded payments to a
// phone of its own and starts the app on it (ledger-enter-payment-app).

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('./ledger-pending-payments-app')>(
        './ledger-pending-payments-app',
      )
      .openPhoneDatabaseWithPayments(),
}));

jest.mock(
  '../../src/storage/expo-files',
  () =>
    jest.requireActual<typeof import('./backup-app')>('./backup-app')
      .phoneFiles,
);

jest.mock(
  '../../src/ledger/recorded-notifications',
  () =>
    jest.requireActual<typeof import('./payment-notifications-app')>(
      './payment-notifications-app',
    ).notificationFiles,
);

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('./receipt-scanner-stand-in'),
);

// Not virtual, as in the expense form tests.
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

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  resetPhones();
  resetPhone();
  resetNotifications();
  resetScanner();
  resetPaymentReads();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
});

afterEach(async () => {
  letAllGo();
  await settle();
  jest.restoreAllMocks();
  await removePhones();
});

const DELI_ITEMS = [
  ['Soup', '6.50'],
  ['Rye Bread', '4.00'],
];

test('[LEDGER-735.1] [LEDGER-749.1] leaves everything that the payment filled in as it is, and adds the items', async () => {
  await startWith(phone);
  await setScanning(true);
  await openFrom('Bean Bar');
  await formComesToRest();

  await doScan([DELI]);

  expect(formHolds()).toEqual(BEAN_BAR);
  expect(itemTexts()).toEqual(DELI_ITEMS);
  expect(notificationLines()).toEqual([
    'Everyday Card',
    'Bean Bar, Newtown',
    '$4.50',
  ]);
});

test('[LEDGER-735.1] fills in the title and the amount that the payment left empty, and the next scan does so again', async () => {
  await startWith(
    phone,
    ['Green Grocer', NO_AMOUNT],
    [bank(NO_AMOUNT), greenGrocer()],
  );
  await setScanning(true);
  await openFrom(NO_AMOUNT);
  await formComesToRest();

  await doScan([DELI]);
  expect(formHolds()).toMatchObject({
    title: 'Harbour Deli',
    amount: '10.50',
    date: '2026-11-18',
  });

  await doScan([GROCER]);
  expect(formHolds()).toMatchObject({
    title: 'Elm Grocer',
    amount: '23.00',
    date: '2026-11-18',
  });
  expect(notificationLines()).toEqual([NO_AMOUNT]);
});
