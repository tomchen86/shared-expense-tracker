import { newPhone, removePhones, resetPhones, type Phone } from './backup-app';
import {
  BOTH,
  dismissByAction,
  marksNow,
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
  formScreen,
  inTreeOrder,
  nameOf,
  noteField,
  pressBack,
  resetPhone,
  titleField,
  watchAlerts,
} from './ledger-expense-app';
import { androidLook, headingsDrawn, inLook } from './heading-look';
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
import { DISMISSED, noticeLines } from './ledger-trash-app';
import {
  recordingSwitchIs,
  resetNotifications,
} from './payment-notifications-app';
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
  // The list has the phone's payments also without the access to notifications (LEDGER-701.2).
  resetNotifications('android');
  recordingSwitchIs('on');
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

test('[LEDGER-730.1] [LEDGER-13.4] [LEDGER-273.2] opens New Expense from a payment on Android, with Cancel and Add', async () => {
  await startWith(phone);

  await openFrom('Bean Bar');

  expect(formBarSides()).toEqual({ left: ['Cancel'], right: ['Add'] });
  expect(titleField().props.value).toBe('Bean Bar');
  expect(amountField().props.value).toBe('4.50');
  expect(nameOf(categoryButton())).toBe('Category, Uncategorized');
  expect(nameOf(androidStoreRow()!)).toBe('Store, Bean Bar');
  expect(addressesShown()).toEqual([]);
  const [heading] = drawnTexts(formScreen(), 'Notification');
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

test('[LEDGER-747.1] [LEDGER-734.1] closes an unchanged form on Back, and leaves the payment pending', async () => {
  await startWith(phone);
  await openFrom('Bean Bar');

  await pressBack();

  await expectFormClosed();
  expect(alerts.shown()).toEqual([]);
  await expectRows(BOTH);
  expect(await storedNow()).toEqual([]);
  expect(await marksNow()).toEqual([]);
});

test('[LEDGER-747.1] asks before it discards changes on Back, and then leaves the payment pending', async () => {
  await startWith(phone);
  await openFrom('Bean Bar');
  await fillForm({ title: 'Latte' });

  await pressBack();
  expect(alerts.shown()).toEqual([DISCARD_CHANGES]);
  await alerts.choose('Discard');

  await expectFormClosed();
  await expectRows(BOTH);
  expect(await storedNow()).toEqual([]);
  expect(await marksNow()).toEqual([]);
});

test('[LEDGER-742.1] [LEDGER-744.1] [LEDGER-745.1] dismisses a payment on the list, and Undo brings it back, on Android', async () => {
  await startWith(phone);

  await dismissByAction('Bean Bar');
  await expectRows(['Green Grocer']);
  expect(noticeLines()).toEqual([DISMISSED, 'Undo']);

  await pressUndoDismissal('Bean Bar');
  await expectRows(BOTH);
});

test('[LEDGER-749.2] shows the longer text of a notification in place of its body, whole', async () => {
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

test('[SHELL-160.1] [SHELL-162.1] draws Notification above the texts as a section heading', async () => {
  const look = await androidLook();
  await startWith(phone);

  await openFrom('Bean Bar');

  expect(headingsDrawn(formScreen(), ['Notification'], look)).toEqual(
    inLook(['Notification'], look),
  );
});
