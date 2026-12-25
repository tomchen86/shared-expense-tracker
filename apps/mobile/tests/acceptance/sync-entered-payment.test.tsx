import { Buffer } from 'node:buffer';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { listExpenses, listRecordedPayments } from '../../src/ledger';
import {
  applySyncEvents,
  makeReadOnlyCopy,
  type ReceivedSyncEvent,
} from '../../src/sync';
import { contentButton } from './group-archive-app';
import { openGroup, pressAlertButton } from './group-details-app';
import {
  dismissByAction,
  notificationLines,
  openFrom,
  pressUndoDismissal,
} from './ledger-enter-payment-app';
import {
  SAVE_FAILED,
  chooseCategory,
  expectFormClosed,
  fillForm,
  openNewExpense,
  press,
  swipeFormDown,
  titleField,
  amountField,
  formTitle,
  watchAlerts,
} from './ledger-expense-app';
import { chooseGroup } from './ledger-group-expense-app';
import {
  expectListed,
  expectRows,
  pending,
} from './ledger-pending-payments-app';
import { chooseStore } from './ledger-store-app';
import { deleteByAction } from './ledger-trash-app';
import {
  actionRecords,
  appConnection,
  resetNotifications,
} from './payment-notifications-app';
import {
  mistakes,
  received,
  removeWorld,
  resetWorld,
  type Received,
} from './sharing-app';
import { settle } from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';
import {
  LATER,
  START,
  appDatabase,
  at,
  categoryOf,
  changed,
  created,
  deletePermanently,
  deleted,
  eachTestGetsAPhone,
  everything,
  expenseTitled,
  groupId,
  members,
  relayed,
  startShared,
  unsent,
} from './sync-app';
import { comesToRest, msPass, startRooms } from './sync-doorbell-app';
import {
  apiEvent,
  apiEventIds,
  mark,
  plaintextByThisPhone,
  startEventApi,
  startSynced,
} from './sync-screens-app';
import { asRefused, lastUnsent } from './sync-unapplied-app';

// Runs on iOS. Payments that were entered or dismissed on Taylor's phone, on which Brisbane is a
// shared ledger with the members Taylor, Casey and Blake: what another phone does to the expense
// that entered one, what becomes of it with a read-only copy, and that nothing of it is sent. The
// phones are those of sync-app, on which the API gets nothing, and of sync-screens-app. The
// snapshot is looked into in sync-payment-notifications-api.test.ts. Every notification, card and
// shop here is made up.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('./payment-notifications-app')>(
        './payment-notifications-app',
      )
      .openDatabaseWith(async () =>
        jest
          .requireActual<typeof import('./sync-app')>('./sync-app')
          .openPhone(),
      ),
}));

jest.mock(
  '../../src/ledger/recorded-notifications',
  () =>
    jest.requireActual<typeof import('./payment-notifications-app')>(
      './payment-notifications-app',
    ).notificationFiles,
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

jest.mock(
  'expo-secure-store',
  () =>
    jest.requireActual<typeof import('./sharing-app')>('./sharing-app')
      .secureStore,
  { virtual: true },
);

jest.mock(
  'expo-crypto',
  () =>
    jest.requireActual<typeof import('./sharing-app')>('./sharing-app')
      .randomSource,
  { virtual: true },
);

jest.mock('../../src/sharing/api-address', () => ({
  apiUrl: () =>
    jest
      .requireActual<typeof import('./sync-screens-app')>('./sync-screens-app')
      .builtApiUrl(),
}));

jest.mock('../../src/ledger/map-search', () => ({
  searchMapPlaces: async () => [],
}));

eachTestGetsAPhone('sync-entered-payment-');

beforeEach(() => {
  resetNotifications();
  resetWorld();
});

afterEach(async () => {
  const wrong = mistakes();
  await removeWorld();
  expect(wrong).toEqual([]);
});

const MINUTE = 60_000;
const TODAY = 'Oct 30, 2026';
const BOTH = ['Green Grocer', 'Bean Bar'];

/** Bean Bar's payment of 4.50 USD today, and Green Grocer's of 20.00 USD an hour later. */
async function twoPayments() {
  const wallet = (subtitle: string, body: string, ms: number) =>
    actionRecords(
      { app: 'Wallet', title: 'Everyday Card', subtitle, body },
      { at: START - ms, utcOffsetMinutes: 480, regionCurrency: 'USD' },
    );
  await wallet('Bean Bar, Newtown', '$4.50', 90 * MINUTE);
  await wallet('Green Grocer', '$20.00', 30 * MINUTE);
  await expectRows(BOTH);
}

/** Taps the row of `payment`, and adds the expense to Brisbane as `title`. Gives its ID. */
async function enterInBrisbane(title: string, payment: string) {
  await openFrom(payment);
  await fillForm({ title });
  await chooseGroup('Brisbane');
  await press('Add');
  await expectFormClosed();
  return (await expenseTitled(title)).id;
}

/** Brisbane, whose ID is `id`, becomes a read-only copy, as when Taylor is removed from it. */
async function becomesACopy(id: string) {
  await act(async () => {
    await makeReadOnlyCopy(appDatabase(), id, 'not-a-member');
  });
  await settle();
}

/** Deletes the read-only copy of Brisbane on its screen, and goes back to Expenses. */
async function deleteTheCopy() {
  await tapTab('Groups');
  await openGroup('Brisbane');
  await fireEvent.press(contentButton('Brisbane', 'Delete Copy'));
  await settle();
  await pressAlertButton('Delete');
  await tapTab('Expenses');
}

/** Hands the app these events, in one go, on the connection that it has opened itself. */
async function receiveEvents(id: string, ...events: ReceivedSyncEvent[]) {
  await act(async () => {
    await applySyncEvents(appConnection(), id, events);
  });
  await settle();
}

/** Hands the app these contents, each as the API relays it. */
const receive = (id: string, ...contents: unknown[]) =>
  receiveEvents(id, ...contents.map((content) => relayed(content)));

const GONE = [TODAY, pending('Bean Bar'), 'Fruit'];
const BACK = [TODAY, pending('Green Grocer'), pending('Bean Bar')];

describe('LEDGER-740.1', () => {
  test('[LEDGER-740.1] [LEDGER-727.2] [SYNC-30.1] shows the payment while another phone has its expense in the trash or has deleted it for good', async () => {
    await startShared();
    const brisbane = await groupId('Brisbane');
    await twoPayments();
    const fruit = await enterInBrisbane('Fruit', 'Green Grocer');
    await expectListed(GONE);
    const trashed = (value: boolean, ms: number) =>
      receive(
        brisbane,
        changed('expense', fruit, at(LATER + ms), { trashed: value }),
      );

    await trashed(true, 10_000);
    await expectListed(BACK);
    await trashed(false, 20_000);
    await expectListed(GONE);
    await receive(brisbane, deleted('expense', fruit, at(LATER + 30_000)));
    await expectListed(BACK);
  });

  test('[LEDGER-740.1] [SYNC-351.1] shows the payment again when the event that adds its expense is not applied', async () => {
    await startShared();
    const brisbane = await groupId('Brisbane');
    await twoPayments();
    await enterInBrisbane('Fruit', 'Green Grocer');
    await expectListed(GONE);

    await receiveEvents(brisbane, asRefused(await lastUnsent()));

    await expectListed(BACK);
  });

  test('[LEDGER-740.1] [GROUPS-158.2] keeps the payment off the list after Delete Copy, but not one whose expense was in the trash', async () => {
    await startShared();
    const brisbane = await groupId('Brisbane');
    await twoPayments();
    const fruit = await enterInBrisbane('Fruit', 'Green Grocer');
    await enterInBrisbane('Coffee', 'Bean Bar');
    await expectListed([TODAY, 'Coffee', 'Fruit']);
    await deleteByAction('Coffee');
    await becomesACopy(brisbane);
    await expectListed(GONE);

    await deleteTheCopy();

    await expectListed([TODAY, pending('Bean Bar')]);
    // Of Fruit and Brisbane, the phone keeps only that Fruit entered the payment.
    const kept = Object.values(everything())
      .flat()
      .filter((row) => row.includes(fruit) || row.includes(brisbane));
    expect(kept).toHaveLength(1);
  });

  test('[LEDGER-740.1] [GROUPS-158.2] shows the payment of a personal expense that is deleted for good after Delete Copy, and not that of the group’s', async () => {
    await startShared();
    const brisbane = await groupId('Brisbane');
    await twoPayments();
    await enterInBrisbane('Fruit', 'Green Grocer');
    await openFrom('Bean Bar');
    await fillForm({ title: 'Coffee' });
    await press('Add');
    await expectFormClosed();
    await becomesACopy(brisbane);
    await deleteTheCopy();
    await expectListed([TODAY, 'Coffee']);

    await deleteByAction('Coffee');
    await deletePermanently('Coffee');
    await tapTab('Expenses');

    await expectListed([TODAY, pending('Bean Bar')]);
  });
});

describe('LEDGER-738.1', () => {
  test('[LEDGER-738.1] [LEDGER-26.1] saves nothing of a group’s expense, and leaves nothing to upload, when it cannot be saved that the expense has entered the payment', async () => {
    const alerts = watchAlerts();
    await startShared();
    await twoPayments();
    const before = await listExpenses(appDatabase());
    const toUpload = await unsent();
    await appDatabase().run(
      "CREATE TRIGGER disk_full BEFORE INSERT ON entered_payments BEGIN SELECT RAISE(ABORT, 'disk full'); END",
    );

    await openFrom('Green Grocer');
    await chooseGroup('Brisbane');
    await press('Add');
    await waitFor(() => expect(alerts.shown()).toEqual([SAVE_FAILED]));

    expect(formTitle()).toBe('New Expense');
    expect(await listExpenses(appDatabase())).toEqual(before);
    expect(await unsent()).toEqual(toUpload);
    await swipeFormDown();
    await alerts.choose('Discard');
    await expectFormClosed();
    await expectRows(BOTH);
  });
});

describe('LEDGER-737.1', () => {
  test('[LEDGER-737.1] [LEDGER-739.1] [LEDGER-749.1] enters the payment that the form was opened from, though another phone’s expense has taken it off the list meanwhile', async () => {
    await startShared();
    const brisbane = await groupId('Brisbane');
    const ids = await members('Brisbane');
    const category = await categoryOf('Brisbane', 'Food & Dining');
    await twoPayments();
    await openFrom('Bean Bar');
    await fillForm({ title: 'Latte' });

    await receive(
      brisbane,
      created(
        'expense',
        'b0000000-0000-4000-8000-000000000001',
        at(LATER + 10_000),
        {
          title: 'Coffee',
          date: '2026-10-30',
          note: null,
          category,
          money: {
            amountMinor: 450,
            currency: 'USD',
            payments: [{ participant: ids.Taylor, amountMinor: 450 }],
            shares: [
              { participant: ids.Taylor, amountMinor: 225 },
              { participant: ids.Casey, amountMinor: 225 },
            ],
          },
          trashed: false,
        },
      ),
    );
    await expectRows(['Green Grocer']);
    expect(formTitle()).toBe('New Expense');
    expect(titleField().props.value).toBe('Latte');
    expect(amountField().props.value).toBe('4.50');
    expect(notificationLines()).toEqual([
      'Everyday Card',
      'Bean Bar, Newtown',
      '$4.50',
    ]);

    await press('Add');
    await expectFormClosed();
    await expectListed([TODAY, pending('Green Grocer'), 'Latte', 'Coffee']);
  });
});

describe('SYNC-578.1', () => {
  beforeEach(() => {
    startEventApi();
    startRooms();
  });

  const textOf = ({ body, ...request }: Received) =>
    `${JSON.stringify(request)}\n${Buffer.from(body).toString('utf8')}`;

  test('[SYNC-578.1] sends nothing and leaves nothing to upload when a payment is dismissed, shown again and dismissed on New Expense', async () => {
    await startSynced();
    await twoPayments();
    await comesToRest();
    const from = mark();

    await dismissByAction('Bean Bar');
    await expectRows(['Green Grocer']);
    await pressUndoDismissal('Bean Bar');
    await expectRows(BOTH);
    await openFrom('Bean Bar');
    await press('Dismiss Payment');
    await pressAlertButton('Dismiss');
    await expectFormClosed();
    await expectRows(['Green Grocer']);
    await msPass(30_000);
    await comesToRest();

    expect(received().slice(from)).toEqual([]);
    expect(await unsent()).toEqual([]);
  });

  test('[SYNC-578.1] [SYNC-576.2] sends an expense that entered a payment as one typed in by hand, and nothing else of the payment', async () => {
    await startSynced();
    const brisbane = await groupId('Brisbane');
    await twoPayments();
    const ids = (await listRecordedPayments(appDatabase())).map(({ id }) => id);
    expect(ids).toHaveLength(2);

    await openFrom('Bean Bar');
    await chooseGroup('Brisbane');
    await chooseCategory('Shopping');
    await press('Add');
    await expectFormClosed();
    await openNewExpense();
    await fillForm({ title: 'Bean Bar', amount: '4.50' });
    await chooseStore('Bean Bar');
    await chooseGroup('Brisbane');
    await chooseCategory('Shopping');
    await press('Add');
    await expectFormClosed();
    await comesToRest();
    expect(await unsent()).toEqual([]);

    const events = (
      await Promise.all(
        apiEventIds(brisbane).map((id) =>
          plaintextByThisPhone(brisbane, 1, apiEvent(brisbane, id)!),
        ),
      )
    ).map((text) => JSON.parse(text!) as Record<string, unknown>);
    const expenses = events.filter(({ type }) => type === 'expense');
    expect(expenses).toHaveLength(2);
    const [entered, typed] = expenses.map(({ id, stamp, ...fields }) => {
      expect([id, stamp]).not.toContain(undefined);
      return fields;
    });
    expect(entered).toEqual(typed);
    expect(entered.units).toMatchObject({
      title: { value: 'Bean Bar' },
      store: { value: { name: 'Bean Bar' } },
      note: { value: null },
      money: { value: { amountMinor: 450, currency: 'USD' } },
    });

    const all = [...received().map(textOf), JSON.stringify(events)].join('\n');
    for (const text of ['Everyday Card', 'Newtown', 'Wallet', ...ids])
      expect(all).not.toContain(text);
  });
});
