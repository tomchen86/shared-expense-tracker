import { listExpenses } from '../../src/ledger';
import {
  close,
  inTheApp,
  newPhone,
  removePhones,
  resetPhones,
  type Phone,
} from './backup-app';
import {
  BOTH,
  beanBar,
  dismissByAction,
  enter,
  greenGrocer,
  openFrom,
  startWith,
} from './ledger-enter-payment-app';
import {
  addExpense,
  chooseDate,
  expectFormClosed,
  fillForm,
  openEditExpense,
  press,
  resetPhone,
  watchAlerts,
} from './ledger-expense-app';
import {
  chooseGroup,
  choosePayer,
  chooseSharers,
} from './ledger-group-expense-app';
import {
  at,
  bank,
  expectListed,
  open,
  pending,
  record,
  resetPaymentReads,
  wallet,
} from './ledger-pending-payments-app';
import { removeStore } from './ledger-store-app';
import {
  chooseExpenseAction,
  deleteByAction,
  fakeScreenReader,
  openTrash,
  openTrashed,
  pressEmptyTrash,
  pressRestore,
} from './ledger-trash-app';
import { resetNotifications } from './payment-notifications-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
} from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';

// Which pending payment an expense keeps off the list once Add on New Expense has entered it, and
// when the payment shows again. What another phone does to the expense is in
// sync-entered-payment.test.tsx. Runs on iOS. Each test writes recorded payments, and expenses if
// it needs any, to a phone of its own and starts the app on it (ledger-enter-payment-app). Every
// notification, card and shop here is made up.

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
  fakeScreenReader(false);
  alerts = watchAlerts();
});

afterEach(async () => {
  jest.restoreAllMocks();
  await removePhones();
});

const TODAY = 'Nov 18, 2026';
const YESTERDAY = 'Nov 17, 2026';

/** Green Grocer's payment, of the same amount as Bean Bar's. */
const equal = () => greenGrocer({ amount: '$4.50' });

const nightMarket = (arrivedAt: number) =>
  wallet('Night Market', { amount: '$6.20', arrivedAt });

/** The ID of the one expense that is stored and not in the trash. */
async function onlyId() {
  const [only, ...others] = await inTheApp(listExpenses);
  expect(others).toEqual([]);
  return only.id;
}

async function restore(title: string) {
  await openTrash();
  await openTrashed(title);
  await pressRestore();
  await tapTab('Expenses');
}

describe('an expense that entered a payment', () => {
  test('[LEDGER-739.1] [LEDGER-738.1] takes off this one of two equal payments, whatever it is called', async () => {
    await startWith(phone, BOTH, [beanBar(), equal()]);

    await openFrom('Green Grocer');
    await fillForm({ title: 'Snack' });
    await removeStore();
    await press('Add');
    await expectFormClosed();
    await expectListed([TODAY, pending('Bean Bar'), 'Snack']);

    await addExpense({ title: 'Coffee', amount: '4.50' });
    await expectListed([TODAY, 'Coffee', 'Snack']);
  });

  test('[LEDGER-739.1] still takes off only this one after its amount and its day are those of another payment, and when it is a group’s that does not involve you', async () => {
    await startWith(
      phone,
      ['Green Grocer', 'Bean Bar', 'Night Market'],
      [nightMarket(at('12:00', '2026-11-17')), beanBar(), equal()],
      {
        name: 'Taylor',
        groups: [{ name: 'Brisbane', members: ['Casey', 'Blake'] }],
      },
    );
    await enter('Green Grocer');
    await expectListed([
      TODAY,
      pending('Bean Bar'),
      'Green Grocer',
      YESTERDAY,
      pending('Night Market'),
    ]);
    const id = await onlyId();

    await openEditExpense(id);
    await fillForm({ amount: '6.20' });
    await chooseDate('2026-11-17');
    await press('Save');
    await expectFormClosed();
    await expectListed([
      TODAY,
      pending('Bean Bar'),
      YESTERDAY,
      pending('Night Market'),
      'Green Grocer',
    ]);

    await openEditExpense(id);
    await chooseGroup('Brisbane');
    await choosePayer('Casey');
    await chooseSharers('Blake');
    await press('Save');
    await expectFormClosed();
    await expectListed([
      TODAY,
      pending('Bean Bar'),
      YESTERDAY,
      pending('Night Market'),
    ]);
  });

  test('[LEDGER-739.1] keeps its payment off the list when an earlier notification of it is stored late', async () => {
    const app = await startWith(phone, BOTH, [
      wallet('Bean Bar', { arrivedAt: at('12:05') }),
      greenGrocer(),
    ]);
    await openFrom('Bean Bar');
    await fillForm({ title: 'Snack', amount: '4.80' });
    await press('Add');
    await expectFormClosed();
    const left = [TODAY, pending('Green Grocer'), 'Snack'];
    await expectListed(left);
    await close(app);

    record(phone, bank('You spent $4.50 today', { arrivedAt: at('12:00') }));
    await open(phone);

    await expectListed(left);
  });

  test('[LEDGER-716.2] keeps its payment off the list with another amount, beside a dismissed one', async () => {
    await startWith(
      phone,
      ['Night Market', ...BOTH],
      [beanBar(), greenGrocer(), nightMarket(at('14:00'))],
    );
    await dismissByAction('Bean Bar');

    await openFrom('Green Grocer');
    await fillForm({ amount: '18.00' });
    await press('Add');
    await expectFormClosed();

    await expectListed([TODAY, pending('Night Market'), 'Green Grocer']);
  });

  test('[LEDGER-720.2] leaves to an expense added by hand the payment that is neither dismissed nor entered', async () => {
    await startWith(
      phone,
      ['Night Market', ...BOTH],
      [beanBar(), equal(), wallet('Night Market', { arrivedAt: at('14:00') })],
    );
    await dismissByAction('Bean Bar');
    await enter('Green Grocer');
    await expectListed([TODAY, pending('Night Market'), 'Green Grocer']);

    await addExpense({ title: 'Coffee', amount: '4.50' });

    await expectListed([TODAY, 'Coffee', 'Green Grocer']);
  });
});

describe('a payment whose expense is in the trash or deleted for good', () => {
  test('[LEDGER-740.1] shows again, until the expense is restored', async () => {
    await startWith(phone);
    await enter('Green Grocer');
    await expectListed([TODAY, pending('Bean Bar'), 'Green Grocer']);

    await deleteByAction('Green Grocer');
    await expectListed([TODAY, pending('Green Grocer'), pending('Bean Bar')]);

    await restore('Green Grocer');
    await expectListed([TODAY, pending('Bean Bar'), 'Green Grocer']);
  });

  test.each([
    [
      'Delete Permanently',
      async () => {
        await openTrash();
        await openTrashed('Green Grocer');
        await chooseExpenseAction('Settings', 'Delete Permanently');
        await alerts.choose('Delete');
      },
    ],
    [
      'Empty Trash',
      async () => {
        await openTrash();
        await pressEmptyTrash();
        await alerts.choose('Empty Trash');
      },
    ],
  ])(
    '[LEDGER-740.1] shows again after %s, also once the app is opened again',
    async (_, deleteForGood) => {
      const app = await startWith(phone);
      await enter('Green Grocer');
      await deleteByAction('Green Grocer');
      const both = [TODAY, pending('Green Grocer'), pending('Bean Bar')];
      await expectListed(both);

      await deleteForGood();
      await tapTab('Expenses');
      await expectListed(both);

      await close(app);
      await open(phone);
      await expectListed(both);
    },
  );

  test('[LEDGER-740.1] can be entered again, and stays off the list while either of the two expenses is there', async () => {
    await startWith(phone, BOTH, [beanBar(), equal()]);
    await enter('Green Grocer');
    await deleteByAction('Green Grocer');
    await expectListed([TODAY, pending('Green Grocer'), pending('Bean Bar')]);

    await openFrom('Green Grocer');
    await fillForm({ title: 'Snack' });
    await press('Add');
    await expectFormClosed();
    await expectListed([TODAY, pending('Bean Bar'), 'Snack']);
    await restore('Green Grocer');
    await expectListed([TODAY, pending('Bean Bar'), 'Snack', 'Green Grocer']);

    await deleteByAction('Snack');
    await expectListed([TODAY, pending('Bean Bar'), 'Green Grocer']);
  });

  test('[LEDGER-740.1] can be taken off by another expense meanwhile', async () => {
    await startWith(phone);
    await enter('Green Grocer');
    await deleteByAction('Green Grocer');
    await expectListed([TODAY, pending('Green Grocer'), pending('Bean Bar')]);

    await addExpense({ title: 'Fruit', amount: '20.00' });

    await expectListed([TODAY, pending('Bean Bar'), 'Fruit']);
  });
});
