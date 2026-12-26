import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { listExpenses } from '../../src/ledger';
import { saveExpense } from '../../src/ledger/expenses';
import { listCategories } from '../../src/categories/repository';
import type { MapCenter } from '../../src/ledger/map-search';
import {
  close,
  inTheApp,
  newPhone,
  removePhones,
  resetPhones,
  type Phone,
} from './backup-app';
import {
  BEAN_BAR,
  BOTH,
  EMPTY,
  beanBar,
  dismissByAction,
  enter,
  formHolds,
  greenGrocer,
  leaveFormAndComeBack,
  marksNow,
  notificationLines,
  openByUrl,
  openFrom,
  startWith,
  storedNow,
} from './ledger-enter-payment-app';
import {
  DISCARD_CHANGES,
  addExpense,
  amountField,
  chooseCategory,
  chooseDate,
  expectForm,
  expectFormClosed,
  fillForm,
  formBarSides,
  formButton,
  formCategory,
  formCount,
  formScreen,
  inTreeOrder,
  noteField,
  openNewExpense,
  press,
  resetPhone,
  setRegionCurrency,
  swipeFormDown,
  titleField,
  watchAlerts,
} from './ledger-expense-app';
import {
  drawnTexts,
  expensesRoot,
  linesIn,
  listTotal,
} from './ledger-expense-list-app';
import { chooseGroup, setSplit } from './ledger-group-expense-app';
import {
  chooseLastMonth,
  choosePeriod,
  leaveAndComeBack,
} from './ledger-list-period-app';
import {
  UTC_OFFSET,
  at,
  bank,
  expectListed,
  expectRows,
  expense,
  failPayments,
  holdPayments,
  open,
  pending,
  record,
  resetPaymentReads,
  row,
  wallet,
  write,
} from './ledger-pending-payments-app';
import { MILL_RD, QUAY_ST, addressesShown } from './ledger-scan-store-app';
import {
  cancelStoreSheet,
  mapSearches,
  openStoreSheet,
  removeStore,
  resetMap,
  storeRowValue,
  storeSearchField,
} from './ledger-store-app';
import { announcements, wait } from './ledger-trash-app';
import { actionRecords, resetNotifications } from './payment-notifications-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { push } from './shell-tabs-app';

// New Expense opened from a pending payment: what it holds, how it closes, and what adding the
// expense does. Runs on iOS. Each test writes recorded payments, and expenses if it needs any, to
// a phone of its own and starts the app on it (ledger-enter-payment-app). Every notification, card
// and shop here is made up.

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

jest.mock('../../src/ledger/map-search', () => ({
  searchMapPlaces: (text: string, center?: MapCenter) =>
    jest
      .requireActual<typeof import('./ledger-store-app')>('./ledger-store-app')
      .searchMapPlacesForTests(text, center),
}));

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
  resetMap();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
  alerts = watchAlerts();
});

afterEach(async () => {
  jest.restoreAllMocks();
  await removePhones();
});

/** What a deli's payment says, as a bank prints the shop's name. */
const AT_THE_DELI = 'You spent $4.50 at HARBOUR DELI';

/** Writes an expense at each of these stores to `phone`, whose app is closed, the last the latest. */
const writeAt = (...stores: (typeof MILL_RD)[]) =>
  write(phone, {}, undefined, async (database, identity) => {
    const [category] = await listCategories(database, identity.personalSpaceId);
    for (const store of stores)
      await saveExpense(database, identity, {
        title: 'Lunch',
        amountMinor: 900,
        currency: 'USD',
        date: '2026-11-02',
        categoryId: category.id,
        store,
      });
  });

/** What the category button shows after the title is changed to `title`. */
async function categoryWith(title: string) {
  await fillForm({ title });
  return formCategory();
}

describe('a tap on the row of a pending payment', () => {
  test('[LEDGER-730.1] [LEDGER-723.2] opens New Expense from it, and saves nothing', async () => {
    await startWith(phone);

    await openFrom('Green Grocer');
    expect(formHolds()).toEqual({
      ...BEAN_BAR,
      title: 'Green Grocer',
      amount: '20.00',
      store: 'Green Grocer',
    });

    await swipeFormDown();
    await expectFormClosed();
    await expectRows(BOTH);
    expect(await storedNow()).toEqual([]);
  });

  test('[LEDGER-730.1] shows no field before the form holds what the payment says', async () => {
    await startWith(phone);
    const answer = holdPayments();

    await fireEvent.press(row('Bean Bar'));
    await settle();
    // Either the form has the payment already, or it shows no field yet: not an empty one.
    const titles = screen
      .queryAllByLabelText('Expense title')
      .map(({ props }) => String(props.value));
    expect(titles.filter((title) => title !== 'Bean Bar')).toEqual([]);

    await answer();
    await expectForm('New Expense');
    expect(formHolds()).toEqual(BEAN_BAR);
  });

  test.each([
    ['the same row', 'Green Grocer'],
    ['another row right after it', 'Bean Bar'],
  ])('[LEDGER-730.1] opens one form when %s is tapped', async (_, second) => {
    await startWith(phone);
    const rows = [row('Green Grocer'), row(second)];

    // Both before React renders what the first one does.
    await act(async () => {
      for (const tapped of rows) await fireEvent.press(tapped);
    });
    await expectForm('New Expense');

    expect(formCount()).toBe(1);
    expect(formHolds()).toMatchObject({
      title: 'Green Grocer',
      amount: '20.00',
    });
    await swipeFormDown();
    await expectFormClosed();
    await expectRows(BOTH);
  });

  test('[LEDGER-730.1] opens the form that the URL opens with the ID of either notification of the payment', async () => {
    await write(phone);
    const ids = record(
      phone,
      bank('You spent $4.50 today'),
      wallet('Bean Bar', { arrivedAt: at('12:05') }),
      greenGrocer(),
    );
    await open(phone);
    await expectRows(BOTH);

    for (const id of ids.slice(0, 2)) {
      await openByUrl(id);
      expect(formHolds()).toEqual(BEAN_BAR);
      await swipeFormDown();
      await expectFormClosed();
    }
  });
});

describe('what the form holds', () => {
  test('[LEDGER-732.1] [LEDGER-15.2] is the payment’s shop, amount, currency and day', async () => {
    setRegionCurrency('AUD');
    await startWith(
      phone,
      ['Green Grocer', 'BEAN BAR'],
      [
        wallet('BEAN BAR, Newtown', {
          amount: 'US$12.00',
          arrivedAt: at('12:00', '2026-11-16'),
        }),
        greenGrocer(),
      ],
    );

    await openFrom('BEAN BAR');
    expect(formHolds()).toEqual({
      ...BEAN_BAR,
      title: 'BEAN BAR',
      amount: '12.00',
      currency: 'USD',
      date: '2026-11-16',
      store: 'BEAN BAR',
    });
    expect(drawnTexts(formScreen(), 'USD')).toHaveLength(1);
    expect(addressesShown()).toEqual([]);

    await press('Add');
    await expectFormClosed();
    const [stored, ...others] = await inTheApp(listExpenses);
    expect(others).toEqual([]);
    expect(stored).toMatchObject({
      title: 'BEAN BAR',
      amountMinor: 1200,
      currency: 'USD',
      date: '2026-11-16',
      store: {
        name: 'BEAN BAR',
        address: null,
        latitude: null,
        longitude: null,
      },
    });
    expect(stored.note).toBeUndefined();
  });

  test('[LEDGER-732.1] has an amount in the decimals of its currency', async () => {
    await startWith(
      phone,
      ['阿明麵店'],
      [wallet('阿明麵店', { amount: 'JPY 1,200' })],
    );

    await openFrom('阿明麵店');

    expect(formHolds()).toEqual({
      ...BEAN_BAR,
      title: '阿明麵店',
      amount: '1200',
      currency: 'JPY',
      store: '阿明麵店',
    });
  });

  test.each([
    ['USD', 'You spent US$4.50. Available balance US$1,204.33'],
    ['AUD', 'You spent US$4.50 and earned €0.45 today'],
  ])(
    '[LEDGER-732.1] has no amount when it is not told, with %s at its left',
    async (currency, says) => {
      setRegionCurrency('AUD');
      await startWith(phone, [says], [bank(says)]);

      await openFrom(says);

      expect(formHolds()).toEqual({
        ...EMPTY,
        currency,
        category: 'Uncategorized',
      });
      expect(drawnTexts(formScreen(), currency)).toHaveLength(1);
    },
  );

  test('[LEDGER-732.1] has no title and no store when no shop is told', async () => {
    await startWith(
      phone,
      ['You spent $4.50 today'],
      [bank('You spent $4.50 today')],
    );

    await openFrom('You spent $4.50 today');

    expect(formHolds()).toEqual({ ...BEAN_BAR, title: '', store: 'None' });
  });

  test('[LEDGER-732.1] has the store used before of this name, with its address and its location', async () => {
    await writeAt(MILL_RD);
    record(phone, bank(AT_THE_DELI));
    await open(phone);
    await expectRows(['HARBOUR DELI']);

    await openFrom('HARBOUR DELI');
    expect(formHolds()).toMatchObject({
      title: 'HARBOUR DELI',
      store: 'Harbour Deli',
    });
    expect(addressesShown()).toEqual([MILL_RD.address]);

    await press('Add');
    await expectFormClosed();
    const entered = (await inTheApp(listExpenses)).find(
      ({ title }) => title === 'HARBOUR DELI',
    );
    expect(entered?.store).toEqual(MILL_RD);
  });

  test('[LEDGER-732.1] has the shop’s name alone when it has several branches', async () => {
    await writeAt(QUAY_ST, MILL_RD);
    record(phone, bank(AT_THE_DELI));
    await open(phone);
    await expectRows(['HARBOUR DELI']);

    await openFrom('HARBOUR DELI');

    expect(storeRowValue()).toBe('HARBOUR DELI');
    expect(addressesShown()).toEqual([]);
  });

  test('[LEDGER-732.1] names a merchant on the list as the list does, without guessing its branch', async () => {
    await writeAt({ ...MILL_RD, name: 'Starbucks' });
    record(phone, bank('You spent $4.50 at STARBUCKS 45678'));
    await open(phone);
    await expectRows(['STARBUCKS 45678']);

    await openFrom('STARBUCKS 45678');

    expect(formHolds()).toMatchObject({
      title: 'Starbucks',
      store: 'Starbucks',
    });
    expect(addressesShown()).toEqual([]);
  });

  test('[LEDGER-732.1] [LEDGER-739.1] has today for a day that is still to come after a flight west, and enters the payment all the same', async () => {
    await write(phone);
    record(phone, {
      ...wallet('Bean Bar'),
      arrivedAt: Date.parse('2026-11-17T22:00:00Z'),
      utcOffsetMinutes: 660,
    });
    await open(phone, Date.parse('2026-11-17T23:00:00Z'));
    await expectRows(['Bean Bar']);

    await openFrom('Bean Bar');
    expect(formHolds()).toEqual({ ...BEAN_BAR, date: '2026-11-17' });

    await press('Add');
    await expectFormClosed();
    await expectListed(['Nov 17, 2026', 'Bean Bar']);
  });

  test('[LEDGER-13.3] [LEDGER-15.2] [LEDGER-252.3] is in the form’s order, with Cancel and Add, and no field in focus', async () => {
    setRegionCurrency('AUD');
    await startWith(
      phone,
      ['Bean Bar'],
      [wallet('Bean Bar', { amount: 'US$4.50' })],
    );

    await openFrom('Bean Bar');

    expect(formBarSides()).toEqual({ left: ['Cancel'], right: ['Add'] });
    const [currency] = drawnTexts(formScreen(), 'USD');
    const [heading] = drawnTexts(formScreen(), 'NOTIFICATION');
    expect([currency, heading]).not.toContain(undefined);
    expect(
      inTreeOrder(titleField(), currency, amountField(), heading, noteField()),
    ).toBe(true);
    expect(formHolds()).toEqual(BEAN_BAR);
    for (const field of [titleField(), amountField(), noteField()])
      expect(field.props.autoFocus).toBeFalsy();
  });
});

describe('the form after one opened from a payment', () => {
  test('[LEDGER-14.4] [LEDGER-749.1] holds nothing of the payment', async () => {
    await startWith(phone);
    await openFrom('Bean Bar');
    await swipeFormDown();
    await expectFormClosed();

    await openNewExpense();

    expect(formHolds()).toEqual(EMPTY);
    expect(drawnTexts(formScreen(), 'NOTIFICATION')).toEqual([]);
    expect(drawnTexts(formScreen(), 'Everyday Card')).toEqual([]);
  });
});

describe('when Add can be tapped', () => {
  test('[LEDGER-20.2] [LEDGER-734.1] at once, when the payment tells everything', async () => {
    await startWith(phone);

    await openFrom('Bean Bar');

    expect(formButton('Add').disabled).toBe(false);
    await fillForm({ title: '  ' });
    expect(formButton('Add').disabled).toBe(true);
  });

  test('[LEDGER-20.2] once an amount is typed, when the payment tells none', async () => {
    await startWith(
      phone,
      ['Bean Bar'],
      [bank('You spent $4.50 and earned $0.45 at Bean Bar')],
    );

    await openFrom('Bean Bar');
    expect(formHolds()).toEqual({ ...BEAN_BAR, amount: '' });
    expect(formButton('Add').disabled).toBe(true);

    await fillForm({ amount: '4.50' });
    expect(formButton('Add').disabled).toBe(false);
  });

  test('[LEDGER-20.2] once a title is typed, when the payment tells no shop', async () => {
    await startWith(
      phone,
      ['You spent $4.50 today'],
      [bank('You spent $4.50 today')],
    );

    await openFrom('You spent $4.50 today');
    expect(formButton('Add').disabled).toBe(true);

    await fillForm({ title: 'Latte' });
    expect(formButton('Add').disabled).toBe(false);
  });
});

describe('the category of the form', () => {
  test('[LEDGER-733.1] is that of the last expense at the shop, whatever the title becomes', async () => {
    await startWith(phone, ['Bean Bar'], [beanBar()], {
      expenses: [
        expense('Bean Bar', { category: 'Shopping', date: '2026-11-01' }),
        expense('Taxi', { category: 'Transportation', date: '2026-11-02' }),
      ],
    });

    await openFrom('Bean Bar');

    expect(formCategory()).toBe('Shopping');
    expect(await categoryWith('Netflix')).toBe('Shopping');
  });

  test('[LEDGER-733.1] is Uncategorized for a shop not seen before, and follows a title that names a merchant', async () => {
    await startWith(phone);

    await openFrom('Bean Bar');

    expect(formCategory()).toBe('Uncategorized');
    expect(
      announcements().filter((text) => text.startsWith('Category set to')),
    ).toEqual([]);
    expect(await categoryWith('Netflix')).toBe('Entertainment');
    expect(await categoryWith('Lunch')).toBe('Uncategorized');
  });

  test('[LEDGER-733.1] is the shop’s in the group that is chosen, and the personal one again without it', async () => {
    await startWith(phone, ['Bean Bar'], [beanBar()], {
      name: 'Taylor',
      groups: [{ name: 'Brisbane', members: ['Casey'] }],
      expenses: [
        expense('Bean Bar', { category: 'Shopping', date: '2026-11-01' }),
        expense('Bean Bar', {
          group: 'Brisbane',
          category: 'Travel',
          date: '2026-11-02',
        }),
      ],
    });

    await openFrom('Bean Bar');
    expect(formCategory()).toBe('Shopping');

    await chooseGroup('Brisbane');
    await waitFor(() => expect(formCategory()).toBe('Travel'));

    await setSplit(false);
    await waitFor(() => expect(formCategory()).toBe('Shopping'));
  });

  test.each([
    ['the shop’s name', beanBar(), 'Bean Bar', 'Bean Bar'],
    [
      'nothing without a shop',
      bank('You spent $4.50 today'),
      'You spent $4.50 today',
      '',
    ],
  ])(
    '[LEDGER-733.1] [LEDGER-663.1] goes with a search for stores that begins with %s',
    async (_, notification, title, text) => {
      await startWith(phone, [title], [notification]);
      await openFrom(title);

      await openStoreSheet();

      expect(String(storeSearchField()!.props.value)).toBe(text);
      await cancelStoreSheet();
    },
  );
});

test('[LEDGER-732.1] [LEDGER-731.2] [LEDGER-733.1] holds no title and no store, and searches for none, when the shop’s name can hold the end of a card’s number', async () => {
  const row = 'BEAN BAR Card xx1234';
  const text = `Purchase of $4.50 at ${row}`;
  await startWith(phone, [row], [bank(text)]);

  await openFrom(row);

  expect(formHolds()).toEqual({ ...BEAN_BAR, title: '', store: 'None' });
  expect(notificationLines()).toEqual([text]);
  await openStoreSheet();
  expect(storeSearchField()!.props.value).toBe('');
  await cancelStoreSheet();
});

test('[LEDGER-732.1] [LEDGER-731.2] [LEDGER-710.2] [LEDGER-722.2] holds the shop alone, as its row does, when a card stands behind it', async () => {
  const text = 'You spent $4.50 at Bean Bar using Visa ending in 1234';
  await startWith(phone, ['Bean Bar'], [bank(text)]);
  expect(linesIn(row('Bean Bar'))).toEqual([
    'Bean Bar',
    '$4.50',
    'Uncategorized',
    'Pending',
  ]);

  await openFrom('Bean Bar');

  expect(formHolds()).toEqual(BEAN_BAR);
  expect(notificationLines()).toEqual([text]);
});

test('[SYNC-576.2] [LEDGER-733.1] has the map searched for the shop, and only once the user chooses Search Stores', async () => {
  await startWith(phone);
  await openFrom('Bean Bar');
  await wait(1000);
  await settle();
  expect(mapSearches()).toEqual([]);

  await openStoreSheet();
  await wait(1000);
  await settle();

  expect(mapSearches().map(({ text }) => text)).toEqual(['Bean Bar']);
  await cancelStoreSheet();
});

describe.each([
  ['Cancel', () => press('Cancel')],
  ['a swipe down', swipeFormDown],
])('%s on a form opened from a payment', (_, leave) => {
  test('[LEDGER-747.1] [LEDGER-734.1] closes it at once when nothing was changed, and leaves the payment pending', async () => {
    await startWith(phone);
    await openFrom('Bean Bar');

    await leave();

    await expectFormClosed();
    expect(alerts.shown()).toEqual([]);
    await expectRows(BOTH);
    expect(await storedNow()).toEqual([]);
    expect(await marksNow()).toEqual([]);
  });

  test('[LEDGER-747.1] asks before it discards changes, and then leaves the payment pending', async () => {
    await startWith(phone);
    await openFrom('Bean Bar');
    await fillForm({ title: 'Latte' });

    await leave();
    expect(alerts.shown()).toEqual([DISCARD_CHANGES]);
    expect(formHolds()).toEqual({ ...BEAN_BAR, title: 'Latte' });
    await alerts.choose('Discard');

    await expectFormClosed();
    expect(alerts.shown()).toHaveLength(1);
    await expectRows(BOTH);
    expect(await storedNow()).toEqual([]);
    expect(await marksNow()).toEqual([]);
  });
});

describe('a form that the user has not changed', () => {
  test('[LEDGER-734.1] asks once something is changed, and not once that is changed back', async () => {
    await startWith(phone);
    await openFrom('Bean Bar');

    await fillForm({ title: 'Latte' });
    await swipeFormDown();
    expect(alerts.shown()).toEqual([DISCARD_CHANGES]);
    await alerts.choose('Keep Editing');

    await fillForm({ title: 'Bean Bar' });
    await swipeFormDown();
    await expectFormClosed();
    expect(alerts.shown()).toHaveLength(1);
  });

  test('[LEDGER-734.1] has changes when the user takes off the store that the payment gave it', async () => {
    await startWith(phone);
    await openFrom('Bean Bar');

    await removeStore();
    await swipeFormDown();

    expect(alerts.shown()).toEqual([DISCARD_CHANGES]);
  });
});

describe('a URL whose payment is not pending', () => {
  test.each([
    ['no payment has', '00000000-0000-4000-8000-000000000000'],
    ['is none', 'bean-bar'],
    ['is not there', ''],
  ])(
    '[LEDGER-736.1] opens New Expense as + does for an ID that %s',
    async (_, id) => {
      await startWith(phone);

      await openByUrl(id);

      expect(formHolds()).toEqual(EMPTY);
      expect(notificationLines()).toBeUndefined();
      expect(formButton('Add').disabled).toBe(true);
      expect(alerts.shown()).toEqual([]);
    },
  );

  test('[LEDGER-736.1] opens New Expense as + does for a payment that is off the list', async () => {
    await write(phone, { expenses: [expense('Coffee', { amount: '6.20' })] });
    const ids = record(
      phone,
      beanBar(),
      greenGrocer(),
      wallet('Night Market', { amount: '$6.20', arrivedAt: at('14:00') }),
      wallet('Toy Shop', { amount: '$9.00', arrivedAt: at('14:30') }),
    );
    await open(phone);
    await expectRows(['Toy Shop', 'Green Grocer', 'Bean Bar']);
    await dismissByAction('Bean Bar');
    await expectRows(['Toy Shop', 'Green Grocer']);
    await enter('Green Grocer');
    await expectRows(['Toy Shop']);

    for (const id of ids.slice(0, 3)) {
      await openByUrl(id);
      expect(formHolds()).toEqual(EMPTY);
      expect(notificationLines()).toBeUndefined();
      await swipeFormDown();
      await expectFormClosed();
    }
    // The control: one that is pending still opens.
    await openByUrl(ids[3]);
    expect(formHolds().title).toBe('Toy Shop');
  });

  test('[LEDGER-736.1] opens New Expense as + does when the payments cannot be read', async () => {
    await write(phone);
    const [id] = record(phone, beanBar(), greenGrocer());
    await open(phone);
    await expectRows(BOTH);
    failPayments();

    await openByUrl(id);

    expect(formHolds()).toEqual(EMPTY);
    expect(notificationLines()).toBeUndefined();
    expect(alerts.shown()).toEqual([]);
    expect(screen.queryByRole('button', { name: 'Try Again' })).toBeNull();
  });

  test('[LEDGER-736.1] does not wait longer than 2 seconds for the payments, and takes no late answer', async () => {
    await write(phone);
    const [id] = record(phone, beanBar(), greenGrocer());
    await open(phone);
    await expectRows(BOTH);
    const answer = holdPayments();

    await push(`/expenses/new?payment=${id}`);
    await settle();
    await wait(2000);
    await expectForm('New Expense');
    expect(formHolds()).toEqual(EMPTY);

    await wait(1000);
    await answer();
    await settle();
    expect(formHolds()).toEqual(EMPTY);
    expect(notificationLines()).toBeUndefined();
    expect(drawnTexts(formScreen(), 'NOTIFICATION')).toEqual([]);
    expect(alerts.shown()).toEqual([]);
  });
});

test('[LEDGER-736.1] waits for the payments when they come within 2 seconds', async () => {
  await write(phone);
  const [id] = record(phone, beanBar(), greenGrocer());
  await open(phone);
  await expectRows(BOTH);
  const answer = holdPayments();

  await push(`/expenses/new?payment=${id}`);
  await settle();
  await wait(1500);
  await answer();

  await expectForm('New Expense');
  expect(formHolds()).toEqual(BEAN_BAR);
});

describe('a payment whose form is open', () => {
  test('[LEDGER-737.1] [LEDGER-738.1] is the one that Add enters, also with a notification that has joined it', async () => {
    await startWith(
      phone,
      ['Green Grocer', 'You spent $4.50 today'],
      [bank('You spent $4.50 today'), greenGrocer()],
    );
    await openFrom('You spent $4.50 today');
    await fillForm({ title: 'Latte' });

    await actionRecords(wallet('Bean Bar'), {
      at: at('12:05'),
      utcOffsetMinutes: UTC_OFFSET,
      regionCurrency: 'USD',
    });
    expect(formHolds()).toEqual({ ...BEAN_BAR, title: 'Latte', store: 'None' });

    await press('Add');
    await expectFormClosed();
    await expectListed(['Nov 18, 2026', pending('Green Grocer'), 'Latte']);
  });

  test('[LEDGER-737.1] is still the form’s when the user comes back to the app, and to the form', async () => {
    await startWith(phone);
    await openFrom('Bean Bar');
    await chooseCategory('Shopping');

    await leaveAndComeBack();
    await leaveFormAndComeBack();
    expect(formHolds()).toEqual({ ...BEAN_BAR, category: 'Shopping' });

    await press('Add');
    await expectFormClosed();
    await expectListed(['Nov 18, 2026', pending('Green Grocer'), 'Bean Bar']);
  });

  test('[LEDGER-737.1] is still the form’s when the payments can no longer be read', async () => {
    await startWith(phone);
    await openFrom('Bean Bar');

    failPayments();
    await leaveFormAndComeBack();
    expect(formHolds()).toEqual(BEAN_BAR);

    await press('Add');
    await expectFormClosed();
    resetPaymentReads();
    await addExpense({ title: 'Taxi', amount: '12.00' });
    await expectRows(['Green Grocer']);
  });
});

describe('adding the expense', () => {
  test('[LEDGER-738.1] [LEDGER-739.1] takes the payment off the list, also once the app is opened again', async () => {
    const app = await startWith(phone);

    await enter('Green Grocer');

    const left = ['Nov 18, 2026', pending('Bean Bar'), 'Green Grocer'];
    await expectListed(left);
    expect(await storedNow()).toEqual([
      ['Green Grocer', 2000, 'USD', '2026-11-18'],
    ]);
    await close(app);
    await open(phone);
    await expectListed(left);
  });

  test('[LEDGER-738.1] [LEDGER-117.2] goes to the month that the user chose, and leaves no row in the payment’s', async () => {
    await startWith(
      phone,
      ['Green Grocer'],
      [
        wallet('Night Market', {
          amount: '$6.20',
          arrivedAt: at('12:00', '2026-10-05'),
        }),
        greenGrocer(),
      ],
    );
    await chooseLastMonth('Expenses');
    await expectRows(['Night Market']);

    await openFrom('Night Market');
    expect(formHolds().date).toBe('2026-10-05');
    await chooseDate('2026-09-30');
    await press('Add');
    await expectFormClosed();
    await expectListed(['Sep 30, 2026', 'Night Market']);

    await choosePeriod('Expenses', 'All Time');
    await expectListed([
      'Nov 18, 2026',
      pending('Green Grocer'),
      'Sep 30, 2026',
      'Night Market',
    ]);
  });

  test('[LEDGER-726.2] counts the payment only once it is an expense', async () => {
    await startWith(phone, ['Bean Bar'], [beanBar()]);
    expect(listTotal()).toEqual(['—']);

    await openFrom('Bean Bar');
    expect(formHolds()).toMatchObject({ title: 'Bean Bar', amount: '4.50' });
    expect(drawnTexts(expensesRoot(), '—')).toHaveLength(1);

    await press('Add');
    await expectFormClosed();
    await waitFor(() => expect(listTotal()).toEqual(['$4.50']));
  });
});
