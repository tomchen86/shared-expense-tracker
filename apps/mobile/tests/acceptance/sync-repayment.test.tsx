import { waitFor } from '@testing-library/react-native';
import { listRepayments } from '../../src/ledger';
import { balanceLines, showGroup } from './group-balances-app';
import { addGroupExpense } from './ledger-group-expense-app';
import { recordRepayment, repaymentRowTitles } from './ledger-repayment-app';
import {
  LATER,
  YOU,
  appDatabase,
  at,
  categoryOf,
  created,
  eachTestGetsAPhone,
  eventsOf,
  groupId,
  members,
  receive,
  startShared,
  unsent,
} from './sync-app';

// Runs on iOS. Each test starts the app as the group expense tests do, with Taylor
// saved as your name and Brisbane's members Taylor, Casey and Blake, makes Brisbane a
// shared ledger at 2026-10-30T04:00:00Z with phone-a as this phone's device ID, and
// leaves the clock a minute later (sync-app). It records a repayment in New
// Repayment, reads the events the phone wrote meanwhile, and hands the app an event
// another phone, phone-b, wrote, as its sync will.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest.requireActual<typeof import('./sync-app')>('./sync-app').openPhone(),
}));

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

eachTestGetsAPhone('sync-repayment-');

/** The ID of Lunch, an expense another phone adds. */
const LUNCH = 'b0000000-0000-4000-8000-000000000001';

/** Starts with shared Brisbane and its Dinner, 60.00 USD that Taylor pays, split between all three, then records that Casey paid Taylor 20.00; returns the events the repayment made the phone write. */
async function startWithARepayment() {
  await startShared();
  await addGroupExpense({
    group: 'Brisbane',
    amount: '60.00',
    payer: YOU,
    sharers: [YOU, 'Casey', 'Blake'],
  });
  return eventsOf(() =>
    recordRepayment('Brisbane', { from: 'Casey', to: YOU, amount: '20' }),
  );
}

/** Lunch for 30.00 as another phone adds it: Casey pays, split between Taylor and Casey. */
async function lunchCreated() {
  const ids = await members('Brisbane');
  return created('expense', LUNCH, at(LATER), {
    title: 'Lunch',
    date: '2026-10-30',
    note: null,
    category: await categoryOf('Brisbane', 'Food & Dining'),
    money: {
      amountMinor: 3000,
      currency: 'USD',
      payments: [{ participant: ids.Casey, amountMinor: 3000 }],
      shares: [
        { participant: ids.Taylor, amountMinor: 1500 },
        { participant: ids.Casey, amountMinor: 1500 },
      ],
    },
    trashed: false,
  });
}

test('[LEDGER-354.1] writes no event for a repayment recorded in a shared ledger, and counts it on this phone', async () => {
  await startShared();
  await addGroupExpense({
    group: 'Brisbane',
    amount: '60.00',
    payer: YOU,
    sharers: [YOU, 'Casey', 'Blake'],
  });
  const pending = await unsent();

  const written = await eventsOf(() =>
    recordRepayment('Brisbane', { from: 'Casey', to: YOU, amount: '20' }),
  );

  expect(written).toEqual([]);
  expect(await unsent()).toEqual(pending);
  expect(await listRepayments(appDatabase())).toHaveLength(1);
  await waitFor(() =>
    expect(repaymentRowTitles('Brisbane')).toEqual(['Casey paid you']),
  );
  expect(balanceLines('Brisbane')).toEqual(["You're owed: $20.00"]);
});

test("[LEDGER-354.1] keeps the repayment when another phone's event is applied, and counts both in the nets", async () => {
  await startWithARepayment();
  const before = await listRepayments(appDatabase());
  expect(before).toHaveLength(1);

  await receive(await groupId('Brisbane'), await lunchCreated());

  expect(await listRepayments(appDatabase())).toEqual(before);
  await showGroup('Brisbane');
  await waitFor(() =>
    expect(balanceLines('Brisbane')).toEqual(["You're owed: $5.00"]),
  );
  expect(repaymentRowTitles('Brisbane')).toEqual(['Casey paid you']);
});
