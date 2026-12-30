import { waitFor, within } from '@testing-library/react-native';
import { listExpenses } from '../../src/ledger';
import {
  allowWrites,
  close,
  failWritesAfter,
  inTheApp,
  newPhone,
  removePhones,
  resetPhones,
  type Phone,
} from './backup-app';
import {
  BEAN_BAR,
  BOTH,
  beanBar,
  formHolds,
  greenGrocer,
  leaveFormAndComeBack,
  notificationLines,
  openByUrl,
  openFrom,
  startWith,
  storedNow,
} from './ledger-enter-payment-app';
import {
  SAVE_FAILED,
  expectFormClosed,
  fillForm,
  formScreen,
  formTitle,
  openEditExpense,
  openNewExpense,
  presentedScreen,
  press,
  resetPhone,
  setPhoneLanguage,
  swipeFormDown,
  watchAlerts,
} from './ledger-expense-app';
import {
  detailLines,
  drawnTexts,
  goBackFromDetails,
  linesIn,
  openDetails,
} from './ledger-expense-list-app';
import { chooseGroup } from './ledger-group-expense-app';
import { leaveAndComeBack } from './ledger-list-period-app';
import {
  UTC_OFFSET,
  at,
  bank,
  expectRows,
  open,
  record,
  resetPaymentReads,
  rowsIn,
  wallet,
  write,
} from './ledger-pending-payments-app';
import { actionRecords, resetNotifications } from './payment-notifications-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { headingsDrawn, inLook, iosLook } from './heading-look';
import { navigationBars, tab } from './shell-tabs-app';

// New Expense opened from a pending payment: the texts of the notifications, and an Add that fails. Runs on iOS. Each test writes recorded payments, and
// expenses if it needs any, to a phone of its own and starts the app on it
// (ledger-enter-payment-app). Every notification, card and shop here is made up.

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

/** The bank's sentence about a payment, with a title that names no shop. */
const cardPurchase = (body: string, rest = {}) =>
  bank(body, { title: 'Card purchase', ...rest });
const TODAY_AT_NOON = 'You spent $4.50 today';

/** Wallet's notification of the same payment, which arrives while the app is running. */
const walletArrives = (time: string) =>
  actionRecords(wallet('Bean Bar, Newtown'), {
    at: at(time),
    utcOffsetMinutes: UTC_OFFSET,
    regionCurrency: 'USD',
  });

describe('the texts of the notifications', () => {
  test('[LEDGER-749.2] are under Notification, to be read and not to be changed', async () => {
    await startWith(phone);

    await openFrom('Bean Bar');

    const texts = ['Everyday Card', 'Bean Bar, Newtown', '$4.50'];
    expect(notificationLines()).toEqual(texts);
    expect(drawnTexts(formScreen(), 'Wallet')).toEqual([]);
    for (const text of texts)
      expect(within(formScreen()).getAllByText(text).length).toBeGreaterThan(0);
    const fields = formScreen().queryAll(
      ({ type }) => String(type) === 'TextInput',
    );
    expect(fields.map(({ props }) => props.value)).not.toContain(
      'Everyday Card',
    );
  });

  test('[LEDGER-749.2] are under 通知內容 in Chinese', async () => {
    setPhoneLanguage('zh-Hant-TW');
    await write(phone);
    const [id] = record(phone, beanBar(), greenGrocer());
    await open(phone);
    await waitFor(() => expect(rowsIn(tab('支出'), '待確認')).toHaveLength(2));

    await openByUrl(id, '新增支出');

    const bar = navigationBars().find(
      ({ props }) => props.title === '新增支出',
    )!;
    const form = presentedScreen(bar)!;
    expect(drawnTexts(form, '通知內容')).toHaveLength(1);
    expect(linesIn(form)).toContain('Everyday Card');
  });

  test('[LEDGER-749.2] are those of each notification of the payment, in the order of arrival', async () => {
    await startWith(phone, BOTH, [
      cardPurchase(TODAY_AT_NOON),
      beanBar({ arrivedAt: at('12:05') }),
      greenGrocer(),
    ]);

    await openFrom('Bean Bar');

    expect(notificationLines()).toEqual([
      'Card purchase',
      TODAY_AT_NOON,
      'Everyday Card',
      'Bean Bar, Newtown',
      '$4.50',
    ]);
  });

  test('[LEDGER-749.2] have the longer text of an Android phone in place of the body, whole', async () => {
    await write(phone);
    const [id] = record(
      phone,
      cardPurchase('You spent $4.50…', {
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
    expect(drawnTexts(formScreen(), 'You spent $4.50…')).toEqual([]);
  });

  test('[LEDGER-749.2] have no line for a text that is empty', async () => {
    await write(phone);
    const [id] = record(phone, {
      app: 'Example Bank',
      title: '',
      subtitle: ' ',
      body: TODAY_AT_NOON,
    });
    await open(phone);

    await openByUrl(id);

    expect(notificationLines()).toEqual([TODAY_AT_NOON]);
  });

  test('[LEDGER-749.2] stay as they were when the form opened, until it closes', async () => {
    await startWith(phone, [TODAY_AT_NOON], [cardPurchase(TODAY_AT_NOON)], {
      name: 'Taylor',
      groups: [{ name: 'Brisbane', members: ['Casey'] }],
    });
    await openFrom(TODAY_AT_NOON);
    const asOpened = ['Card purchase', TODAY_AT_NOON];
    expect(notificationLines()).toEqual(asOpened);

    await fillForm({ title: 'Latte' });
    await chooseGroup('Brisbane');
    expect(notificationLines()).toEqual(asOpened);
    await leaveAndComeBack();
    expect(notificationLines()).toEqual(asOpened);
    await walletArrives('12:05');
    await leaveFormAndComeBack();
    expect(notificationLines()).toEqual(asOpened);
    expect(formHolds().title).toBe('Latte');
  });

  test('[LEDGER-749.2] [LEDGER-738.1] are nowhere on the expense that is added', async () => {
    await startWith(phone, ['Bean Bar'], [beanBar()]);
    await openFrom('Bean Bar');
    expect(notificationLines()).toContain('Everyday Card');
    await press('Add');
    await expectFormClosed();

    const [added] = await inTheApp(listExpenses);
    expect(added.note).toBeUndefined();
    expect(JSON.stringify(added)).not.toContain('Everyday Card');
    await openDetails('Bean Bar');
    expect(detailLines()).not.toContain('Notification');
    expect(detailLines()).not.toContain('Everyday Card');

    await openEditExpense(added.id);
    expect(formHolds()).toEqual({ ...BEAN_BAR, note: '' });
    expect(notificationLines()).toBeUndefined();
    await swipeFormDown();
    await expectFormClosed();
    await goBackFromDetails();

    await openNewExpense();
    expect(notificationLines()).toBeUndefined();
    expect(drawnTexts(formScreen(), 'Everyday Card')).toEqual([]);
  });
});

test('[LEDGER-738.1] [LEDGER-26.1] saves nothing when a write of Add fails, whichever it is, and one expense that has entered the payment once none does', async () => {
  const app = await startWith(phone);
  await openFrom('Green Grocer');

  // The first write fails, then the second, and so on, until the save goes through.
  for (let written = 0; formTitle() !== undefined; written += 1) {
    const shown = alerts.shown().length;
    failWritesAfter(written);
    await press('Add');
    await waitFor(() =>
      expect(formTitle() === undefined || alerts.shown().length > shown).toBe(
        true,
      ),
    );
    if (formTitle() === undefined) break;
    expect(alerts.shown().at(-1)).toEqual(SAVE_FAILED);
    expect(formHolds()).toEqual({
      ...BEAN_BAR,
      title: 'Green Grocer',
      amount: '20.00',
      store: 'Green Grocer',
    });
    expect(await storedNow()).toEqual([]);
    if (written === 0) {
      // The payment is still pending: its row opens the form again.
      await swipeFormDown();
      await expectFormClosed();
      await expectRows(BOTH);
      await openFrom('Green Grocer');
    }
    expect(written).toBeLessThan(50);
  }
  allowWrites();

  // At least the expense and its payment were written, so something failed partway.
  expect(alerts.shown().length).toBeGreaterThanOrEqual(2);
  await settle();
  await expectRows(['Bean Bar']);
  expect(await storedNow()).toEqual([
    ['Green Grocer', 2000, 'USD', '2026-11-18'],
  ]);
  await close(app);
  await open(phone);
  await expectRows(['Bean Bar']);
});

test('[SHELL-160.2] [SHELL-161.1] draws Notification above the texts as a section heading', async () => {
  const look = await iosLook();
  await startWith(phone);

  await openFrom('Bean Bar');

  expect(headingsDrawn(formScreen(), ['Notification'], look)).toEqual(
    inLook(['Notification'], look),
  );
});
