import { waitFor, within } from '@testing-library/react-native';
import { listExpenses } from '../../src/ledger';
import {
  allowWrites,
  close,
  failWrites,
  failWritesAfter,
  holdWrites,
  inTheApp,
  newPhone,
  removePhones,
  resetPhones,
  type Phone,
} from './backup-app';
import {
  BEAN_BAR,
  BOTH,
  DISMISS_PAYMENT,
  UPDATE_FAILED,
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
  DISCARD_CHANGES,
  SAVE_FAILED,
  amountField,
  expectFormClosed,
  fillForm,
  formBarSides,
  formButton,
  formScreen,
  formTitle,
  isCategoryDisabled,
  noteField,
  openEditExpense,
  openNewExpense,
  presentedScreen,
  press,
  resetPhone,
  setPhoneLanguage,
  swipeFormDown,
  titleField,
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
import { noticeShown } from './ledger-trash-app';
import { actionRecords, resetNotifications } from './payment-notifications-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { navigationBars, tab } from './shell-tabs-app';

// New Expense opened from a pending payment: Dismiss Payment in place of Cancel, the texts of the
// notifications, and an Add that fails. Runs on iOS. Each test writes recorded payments, and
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

/** Whether everything on the form that could be used is disabled. */
const isLocked = () =>
  formButton('Dismiss Payment').disabled &&
  formButton('Add').disabled &&
  isCategoryDisabled() &&
  [titleField(), amountField(), noteField()].every(
    ({ props }) => props.editable === false,
  );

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

describe('Dismiss Payment', () => {
  test('[LEDGER-747.1] asks once, and Dismiss takes the payment off the list and closes the form', async () => {
    const app = await startWith(phone);
    await openFrom('Bean Bar');
    await fillForm({ title: 'Latte' });

    await press('Dismiss Payment');
    expect(alerts.shown()).toEqual([DISMISS_PAYMENT]);
    const styles = new Map(
      alerts.buttons().map(([text, style]) => [text, style]),
    );
    expect([...styles.keys()].sort()).toEqual([
      'Decide Later',
      'Dismiss',
      'Keep Editing',
    ]);
    expect([...styles].filter(([, style]) => style === 'destructive')).toEqual([
      ['Dismiss', 'destructive'],
    ]);

    await alerts.choose('Dismiss');
    await expectFormClosed();
    await expectRows(['Green Grocer']);
    expect(alerts.shown()).toHaveLength(1);
    expect(noticeShown()).toBe(false);
    expect(await storedNow()).toEqual([]);

    await close(app);
    await open(phone);
    await expectRows(['Green Grocer']);
  });

  test('[LEDGER-747.1] [LEDGER-741.1] dismisses the payment also with a notification that has joined it', async () => {
    await startWith(
      phone,
      ['Green Grocer', TODAY_AT_NOON],
      [bank(TODAY_AT_NOON), greenGrocer()],
    );
    await openFrom(TODAY_AT_NOON);
    await walletArrives('12:05');

    await press('Dismiss Payment');
    await alerts.choose('Dismiss');

    await expectFormClosed();
    await expectRows(['Green Grocer']);
  });

  test('[LEDGER-747.1] [LEDGER-749.1] is 略過付款 in Chinese, with the texts under 通知內容', async () => {
    setPhoneLanguage('zh-Hant-TW');
    await write(phone);
    const [id] = record(phone, beanBar(), greenGrocer());
    await open(phone);
    await waitFor(() => expect(rowsIn(tab('支出'), '待確認')).toHaveLength(2));

    await openByUrl(id, '新增支出');

    const bar = navigationBars().find(
      ({ props }) => props.title === '新增支出',
    )!;
    const left: { title?: string; accessibilityLabel?: string }[] =
      bar.props.headerLeftBarButtonItems ?? [];
    expect(
      left.map(({ title, accessibilityLabel }) => accessibilityLabel ?? title),
    ).toEqual(['略過付款']);
    const form = presentedScreen(bar)!;
    expect(within(form).queryAllByText('取消')).toEqual([]);
    expect(drawnTexts(form, '通知內容')).toHaveLength(1);
    expect(linesIn(form)).toContain('Everyday Card');
  });

  test('[LEDGER-747.1] leaves the form as it is on Keep Editing', async () => {
    await startWith(phone);
    await openFrom('Bean Bar');
    await fillForm({ title: 'Latte' });

    await press('Dismiss Payment');
    await alerts.choose('Keep Editing');

    expect(formHolds()).toEqual({ ...BEAN_BAR, title: 'Latte' });
    expect(formBarSides().left).toEqual(['Dismiss Payment']);
    await swipeFormDown();
    await alerts.choose('Discard');
    await expectFormClosed();
    await expectRows(BOTH);
  });

  test('[LEDGER-747.1] locks the form while the dismissal is saved', async () => {
    await startWith(phone);
    await openFrom('Bean Bar');
    expect(isLocked()).toBe(false);
    await press('Dismiss Payment');
    const writes = holdWrites();

    await alerts.choose('Dismiss');
    expect(isLocked()).toBe(true);
    await swipeFormDown();
    expect(formTitle()).toBe('New Expense');
    expect(alerts.shown()).toHaveLength(1);

    await writes.release();
    await expectFormClosed();
    await expectRows(['Green Grocer']);
  });

  test('[LEDGER-747.1] is disabled while the expense is saved', async () => {
    await startWith(phone);
    await openFrom('Bean Bar');
    const writes = holdWrites();

    await press('Add');
    expect(isLocked()).toBe(true);
    await swipeFormDown();
    expect(formTitle()).toBe('New Expense');
    expect(alerts.shown()).toEqual([]);

    await writes.release();
    await expectFormClosed();
    await expectRows(['Green Grocer']);
    expect(await storedNow()).toHaveLength(1);
  });

  test('[LEDGER-746.1] shows an alert when the dismissal cannot be saved, and keeps the form', async () => {
    await startWith(phone);
    await openFrom('Bean Bar');
    await fillForm({ title: 'Latte' });
    await press('Dismiss Payment');
    failWrites();

    await alerts.choose('Dismiss');

    expect(alerts.shown()).toEqual([DISMISS_PAYMENT, UPDATE_FAILED]);
    expect(formHolds()).toEqual({ ...BEAN_BAR, title: 'Latte' });
    expect(formButton('Dismiss Payment').disabled).toBe(false);
    expect(formButton('Add').disabled).toBe(false);

    allowWrites();
    await press('Dismiss Payment');
    await alerts.choose('Dismiss');
    await expectFormClosed();
    await expectRows(['Green Grocer']);
  });
});

describe('Decide Later', () => {
  test('[LEDGER-748.1] closes a form without changes, and leaves the payment pending', async () => {
    await startWith(phone);
    await openFrom('Bean Bar');

    await press('Dismiss Payment');
    await alerts.choose('Decide Later');

    await expectFormClosed();
    expect(alerts.shown()).toEqual([DISMISS_PAYMENT]);
    await expectRows(BOTH);
    expect(await storedNow()).toEqual([]);
  });

  test('[LEDGER-748.1] asks before it discards changes', async () => {
    await startWith(phone);
    await openFrom('Bean Bar');
    await fillForm({ title: 'Latte' });

    await press('Dismiss Payment');
    await alerts.choose('Decide Later');
    expect(alerts.shown()).toEqual([DISMISS_PAYMENT, DISCARD_CHANGES]);
    expect(formHolds().title).toBe('Latte');

    await alerts.choose('Discard');
    await expectFormClosed();
    await expectRows(BOTH);
    expect(await storedNow()).toEqual([]);
  });
});

describe('the texts of the notifications', () => {
  test('[LEDGER-749.1] are under NOTIFICATION, to be read and not to be changed', async () => {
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

  test('[LEDGER-749.1] are those of each notification of the payment, in the order of arrival', async () => {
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

  test('[LEDGER-749.1] have the longer text of an Android phone in place of the body, whole', async () => {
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

  test('[LEDGER-749.1] have no line for a text that is empty', async () => {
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

  test('[LEDGER-749.1] stay as they were when the form opened, until it closes', async () => {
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

  test('[LEDGER-749.1] [LEDGER-738.1] are nowhere on the expense that is added', async () => {
    await startWith(phone, ['Bean Bar'], [beanBar()]);
    await openFrom('Bean Bar');
    expect(notificationLines()).toContain('Everyday Card');
    await press('Add');
    await expectFormClosed();

    const [added] = await inTheApp(listExpenses);
    expect(added.note).toBeUndefined();
    expect(JSON.stringify(added)).not.toContain('Everyday Card');
    await openDetails('Bean Bar');
    expect(detailLines()).not.toContain('NOTIFICATION');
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
