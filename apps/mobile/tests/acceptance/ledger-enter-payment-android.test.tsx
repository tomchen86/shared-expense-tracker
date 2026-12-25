import {
  close,
  holdWrites,
  newPhone,
  removePhones,
  resetPhones,
  type Phone,
} from './backup-app';
import {
  BOTH,
  DISMISS_PAYMENT,
  dismissByAction,
  notificationLines,
  openByUrl,
  openFrom,
  pressUndoDismissal,
  startWith,
  storedNow,
} from './ledger-enter-payment-app';
import {
  DISCARD_CHANGES,
  amountField,
  categoryButton,
  expectFormClosed,
  fillForm,
  formBarSides,
  formButton,
  formScreen,
  formTitle,
  inTreeOrder,
  nameOf,
  noteField,
  press,
  pressBack,
  resetPhone,
  titleField,
  watchAlerts,
} from './ledger-expense-app';
import { drawnTexts } from './ledger-expense-list-app';
import {
  bank,
  expectRows,
  open,
  record,
  resetPaymentReads,
  write,
} from './ledger-pending-payments-app';
import { addressesShown } from './ledger-scan-store-app';
import { androidStoreRow } from './ledger-store-app';
import { DISMISSED, noticeLines, noticeShown } from './ledger-trash-app';
import { resetNotifications } from './payment-notifications-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
} from './shell-appearance-app';

// Runs on Android only (apps/mobile/jest.config.cjs). Both platforms share the list and the form,
// so the tests on iOS check the rules; this file checks what Android draws and hears itself: the
// header, the Store row, the back button and the texts of the notifications. Every notification,
// card and shop here is made up.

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

// Material Symbols drawn as images come from the symbol font on the phone, as in the tab bar's tests.
jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

let phone: Phone;
let alerts: ReturnType<typeof watchAlerts>;

beforeEach(() => {
  jest.clearAllMocks();
  resetPhones();
  resetPhone();
  resetNotifications();
  resetPaymentReads();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
  alerts = watchAlerts();
});

afterEach(async () => {
  jest.restoreAllMocks();
  await removePhones();
});

test('[LEDGER-730.1] [LEDGER-13.3] [LEDGER-273.2] opens New Expense from a payment on Android, with Dismiss Payment and Add', async () => {
  await startWith(phone);

  await openFrom('Bean Bar');

  expect(formBarSides()).toEqual({ left: ['Dismiss Payment'], right: ['Add'] });
  expect(titleField().props.value).toBe('Bean Bar');
  expect(amountField().props.value).toBe('4.50');
  expect(nameOf(categoryButton())).toBe('Category, Uncategorized');
  expect(nameOf(androidStoreRow()!)).toBe('Store, Bean Bar');
  expect(addressesShown()).toEqual([]);
  const [heading] = drawnTexts(formScreen(), 'NOTIFICATION');
  expect(
    inTreeOrder(
      titleField(),
      amountField(),
      androidStoreRow()!,
      heading,
      categoryButton(),
      noteField(),
    ),
  ).toBe(true);
});

test('[LEDGER-734.1] [LEDGER-748.1] closes an unchanged form on Back, and leaves the payment pending', async () => {
  await startWith(phone);
  await openFrom('Bean Bar');

  await pressBack();

  await expectFormClosed();
  expect(alerts.shown()).toEqual([]);
  await expectRows(BOTH);
  expect(await storedNow()).toEqual([]);
});

test('[LEDGER-748.1] asks before it discards changes on Back, and then leaves the payment pending', async () => {
  await startWith(phone);
  await openFrom('Bean Bar');
  await fillForm({ title: 'Latte' });

  await pressBack();
  expect(alerts.shown()).toEqual([DISCARD_CHANGES]);
  await alerts.choose('Discard');

  await expectFormClosed();
  await expectRows(BOTH);
});

test('[LEDGER-747.1] keeps the form open on Back while the dismissal is saved, and closes it once it is', async () => {
  const app = await startWith(phone);
  await openFrom('Bean Bar');
  await press('Dismiss Payment');
  expect(alerts.shown()).toEqual([DISMISS_PAYMENT]);
  const writes = holdWrites();
  await alerts.choose('Dismiss');

  await pressBack();
  expect(formTitle()).toBe('New Expense');
  expect(formButton('Dismiss Payment').disabled).toBe(true);
  expect(formButton('Add').disabled).toBe(true);
  expect(alerts.shown()).toHaveLength(1);

  await writes.release();
  await expectFormClosed();
  await expectRows(['Green Grocer']);
  expect(noticeShown()).toBe(false);
  await close(app);
  await open(phone);
  await expectRows(['Green Grocer']);
});

test('[LEDGER-742.1] [LEDGER-744.1] [LEDGER-745.1] dismisses a payment on the list, and Undo brings it back, on Android', async () => {
  await startWith(phone);

  await dismissByAction('Bean Bar');
  await expectRows(['Green Grocer']);
  expect(noticeLines()).toEqual([DISMISSED, 'Undo']);

  await pressUndoDismissal('Bean Bar');
  await expectRows(BOTH);
});

test('[LEDGER-749.1] shows the longer text of a notification in place of its body, whole', async () => {
  await write(phone);
  const [id] = record(
    phone,
    bank('You spent $4.50…', {
      title: 'Card purchase',
      longText: 'You spent $4.50 at Bean Bar.\nAvailable balance $1,204.33',
    }),
  );
  await open(phone);

  await openByUrl(id);

  expect(notificationLines()).toEqual([
    'Card purchase',
    'You spent $4.50 at Bean Bar.',
    'Available balance $1,204.33',
  ]);
});
