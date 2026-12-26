import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { makeReadOnlyCopy, readOnlyCopyOf } from '../../src/sync';
import { contentButton } from './group-archive-app';
import { alertsShown, openGroup, pressAlertButton } from './group-details-app';
import { createGroup } from './groups-app';
import { openFrom } from './ledger-enter-payment-app';
import { expectFormClosed, fillForm, press } from './ledger-expense-app';
import { chooseGroup } from './ledger-group-expense-app';
import {
  expectListed,
  expectRows,
  pending,
} from './ledger-pending-payments-app';
import { deleteByAction } from './ledger-trash-app';
import { actionRecords, resetNotifications } from './payment-notifications-app';
import { T, goOffline, goOnline } from './sharing-app';
import {
  BRISBANE_ID,
  BRISBANE_LINK,
  CASEY_ID,
  JOIN_AS,
  SEND,
  WAITING,
  brisbaneInvites,
  eachTestGetsAJoiningPhone,
  joinLines,
  openLink,
  pressInJoin,
  rowsWith,
  send,
  startAs,
} from './sharing-join-app';
import {
  NEW_MEMBER_ID,
  UNCATEGORIZED,
  closeJoin,
  comesBack,
  memberApproves,
  memberRemovesThePhone,
  memberUploadsSnapshot,
} from './sharing-outcome-app';
import { settle } from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';
import { appDatabase, expenseTitled, share } from './sync-app';

// Runs on iOS. Dana's phone has entered payments as expenses of Brisbane, another phone's shared
// ledger (sharing-join-app, sharing-outcome-app), is removed from it and joins it again: whether
// the payments are on the expense list is then for the group's expenses to say (LEDGER-740.1).
// Every notification, card and shop here is made up.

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

eachTestGetsAJoiningPhone('sharing-entered-payments-');

beforeEach(resetNotifications);

const MINUTE = 60_000;
const TODAY = 'Nov 18, 2026';

/** Dana's phone joins Brisbane. */
async function joinsBrisbane() {
  brisbaneInvites();
  await startAs();
  await openLink(BRISBANE_LINK);
  await send();
  await closeJoin();
  memberApproves();
  await comesBack();
  await waitFor(() => expect(rowsWith(BRISBANE_ID).length).toBeGreaterThan(0));
}

/** Bean Bar's payment of 4.50 USD today, and Green Grocer's of 20.00 USD an hour later. */
async function twoPayments() {
  const wallet = (subtitle: string, body: string, ms: number) =>
    actionRecords(
      { app: 'Wallet', title: 'Everyday Card', subtitle, body },
      { at: T - ms, utcOffsetMinutes: 480, regionCurrency: 'USD' },
    );
  await wallet('Bean Bar, Newtown', '$4.50', 90 * MINUTE);
  await wallet('Green Grocer', '$20.00', 30 * MINUTE);
  await tapTab('Expenses');
  await expectRows(['Green Grocer', 'Bean Bar']);
}

/** Taps the row of `payment`, and adds the expense to `group` as `title`. Gives its ID. */
async function enterIn(group: string, title: string, payment: string) {
  await openFrom(payment);
  await fillForm({ title });
  await chooseGroup(group);
  await press('Add');
  await expectFormClosed();
  return (await expenseTitled(title)).id;
}

/** Fruit as a snapshot holds it: 20.00 that you paid, split between you and Casey. */
const fruitOnTheGroup = (id: string) => ({
  id,
  units: {
    title: 'Fruit',
    date: '2026-11-18',
    note: null,
    category: { id: UNCATEGORIZED, name: 'Uncategorized', color: '#757575' },
    money: {
      amountMinor: 2000,
      currency: 'USD',
      payments: [{ participant: NEW_MEMBER_ID, amountMinor: 2000 }],
      shares: [
        { participant: NEW_MEMBER_ID, amountMinor: 1000 },
        { participant: CASEY_ID, amountMinor: 1000 },
      ],
    },
    trashed: false,
  },
});

/** The group whose ID is `id` becomes a read-only copy, as when Dana's phone is removed from it. */
async function becomesACopy(id: string) {
  await act(async () => {
    await makeReadOnlyCopy(appDatabase(), id, 'not-a-member');
  });
  await settle();
}

async function deleteTheCopy(group = 'Brisbane') {
  await tapTab('Groups');
  await openGroup(group);
  await fireEvent.press(contentButton(group, 'Delete Copy'));
  await settle();
  await pressAlertButton('Delete');
}

/** Dana's phone joins Brisbane again, which has Fruit and not the expenses `gone`. */
async function joinsAgain(fruit: string, gone: readonly string[] = []) {
  await tapTab('Settings');
  await openLink(BRISBANE_LINK);
  await waitFor(() => expect(joinLines()).toContain(JOIN_AS));
  const shown = alertsShown().length;
  await pressInJoin(SEND);
  // With the copy, the phone asks whether its expenses may go.
  if (alertsShown().length > shown) await pressAlertButton(SEND);
  await waitFor(() => expect(joinLines()).toContain(WAITING));
  await closeJoin();
  memberApproves({
    expenses: [fruitOnTheGroup(fruit)],
    tombstones: gone.map((id) => `expense ${id}`),
  });
  await comesBack();
  await waitFor(async () => {
    expect(rowsWith(BRISBANE_ID).length).toBeGreaterThan(0);
    expect(await readOnlyCopyOf(appDatabase(), BRISBANE_ID)).toBeUndefined();
  });
  await tapTab('Expenses');
}

test('[LEDGER-740.1] [SYNC-164.2] shows the payment of an expense that a snapshot says is deleted for good, and not that of one it has', async () => {
  await joinsBrisbane();
  await twoPayments();
  goOffline();
  const fruit = await enterIn('Brisbane', 'Fruit', 'Green Grocer');
  const coffee = await enterIn('Brisbane', 'Coffee', 'Bean Bar');
  await expectListed([TODAY, 'Coffee', 'Fruit']);

  // The group has had both since, and another phone deleted Coffee for good. The API has cleared
  // the events of that, and holds a later snapshot.
  memberUploadsSnapshot(5, {
    expenses: [fruitOnTheGroup(fruit)],
    tombstones: [`expense ${coffee}`],
  });
  goOnline();
  await comesBack();

  await expectListed([TODAY, pending('Bean Bar'), 'Fruit']);
});

test.each([
  ['its read-only copy is there', undefined],
  ['its copy was deleted before', deleteTheCopy],
])(
  '[LEDGER-740.1] [SHARING-289.6] goes by the expenses that the group has once the phone has joined it again while %s',
  async (_, before) => {
    await joinsBrisbane();
    await twoPayments();
    // The group has them, though the phone hears no answer to that.
    goOffline();
    const fruit = await enterIn('Brisbane', 'Fruit', 'Green Grocer');
    const coffee = await enterIn('Brisbane', 'Coffee', 'Bean Bar');
    await expectListed([TODAY, 'Coffee', 'Fruit']);
    goOnline();
    memberRemovesThePhone();
    await becomesACopy(BRISBANE_ID);
    await before?.();
    await tapTab('Expenses');
    await expectRows([]);

    await joinsAgain(fruit, [coffee]);
    await expectListed([TODAY, pending('Bean Bar'), 'Fruit']);

    await deleteByAction('Fruit');
    await expectListed([TODAY, pending('Green Grocer'), pending('Bean Bar')]);
  },
);

test('[LEDGER-740.1] leaves the payment of another group’s expense, whose copy was deleted, off the list when the phone joins a group again', async () => {
  await joinsBrisbane();
  await twoPayments();
  goOffline();
  await tapTab('Groups');
  await createGroup('Tokyo');
  const tokyo = await share('Tokyo');
  await tapTab('Expenses');
  const fruit = await enterIn('Brisbane', 'Fruit', 'Green Grocer');
  await enterIn('Tokyo', 'Tea', 'Bean Bar');
  await expectListed([TODAY, 'Tea', 'Fruit']);
  await becomesACopy(tokyo);
  await deleteTheCopy('Tokyo');
  goOnline();
  memberRemovesThePhone();
  await becomesACopy(BRISBANE_ID);
  await deleteTheCopy();
  await tapTab('Expenses');
  await expectRows([]);

  await joinsAgain(fruit);

  await expectListed([TODAY, 'Fruit']);
});
