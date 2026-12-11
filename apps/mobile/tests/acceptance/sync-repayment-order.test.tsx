import { waitFor } from '@testing-library/react-native';
import { showGroup } from './group-balances-app';
import { alertsShown } from './group-details-app';
import { deleteFromGroup, groupLines } from './ledger-group-expense-app';
import {
  deleteRepayment,
  openDeletedRepayment,
  orderOf,
  pressRestoreRepayment,
} from './ledger-repayment-app';
import {
  TRASH_FAILED,
  expectDeleted,
  openDeletedExpenses,
  restoreFromDeleted,
  showDeletedExpenses,
} from './ledger-trash-app';
import { allowWrites, failWritesAfter, settle } from './shell-appearance-app';
import {
  at,
  changed,
  deleted,
  eachTestGetsAPhone,
  expenseTitled,
  receive,
  stamped,
  unsent,
} from './sync-app';
import { addDinner } from './sync-conflict-app';
import {
  ROW,
  T120,
  recordTaylors,
  startWithDinner,
  storedWithTrashIn,
} from './sync-repayment-app';

// Runs on iOS. Brisbane is a shared ledger of Taylor, Casey and Blake with Dinner, phone-a
// is this phone and the clock stands at T+60000 (sync-app, sync-repayment-app). The tests
// hand the app events of another phone, phone-b, that delete an expense for good or move one
// to the trash, and read where that leaves a repayment: within its day on the group's
// screen, and on Deleted Expenses. ledger-repayment-order.test.tsx has the same orders for
// what the user does on this phone. The last test restores a repayment here, as a failed
// save that ledger-repayment-order.test.tsx cannot have: there the group is no shared
// ledger, so the restore writes no event.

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

eachTestGetsAPhone('sync-repayment-order-');

test('[LEDGER-350.3] keeps a repayment after the nearest expense saved before it that stays, once an event of another phone deletes for good the expense saved just before it', async () => {
  const brisbane = await startWithDinner();
  await addDinner('Lunch');
  await addDinner('Supper');
  await recordTaylors();
  await addDinner('Taxi');
  const supper = await expenseTitled('Supper');
  await showGroup('Brisbane');
  const order = () =>
    orderOf(groupLines('Brisbane'), ['Dinner', 'Lunch', 'Supper', 'Taxi']);
  await waitFor(() =>
    expect(order()).toEqual(['Taxi', ROW, 'Supper', 'Lunch', 'Dinner']),
  );

  await receive(brisbane, deleted('expense', supper.id, at(T120)));

  // Not below every expense, as a repayment that follows none is, and not right above
  // Dinner, the earliest of the two that were saved before Supper.
  await waitFor(() =>
    expect(order()).toEqual(['Taxi', ROW, 'Lunch', 'Dinner']),
  );
});

test('[LEDGER-379.1] lists an expense that an event of another phone moves to the trash above a repayment deleted before it, though an expense deleted earlier was restored in between', async () => {
  const brisbane = await startWithDinner();
  await addDinner('Lunch');
  await addDinner('Taxi');
  await recordTaylors();
  const taxi = await expenseTitled('Taxi');
  await showGroup('Brisbane');
  await deleteFromGroup('Brisbane', 'Dinner');
  await deleteFromGroup('Brisbane', 'Lunch');
  await deleteRepayment('Brisbane', ROW);
  // The repayment is now the last one moved in; of the expenses, Dinner alone is left there.
  await restoreFromDeleted('Brisbane', 'Lunch');

  await receive(
    brisbane,
    changed('expense', taxi.id, at(T120), { trashed: true }),
  );

  await openDeletedExpenses('Brisbane');
  await expectDeleted(['Taxi', ROW, 'Dinner']);
});

test('[LEDGER-382.2] [SYNC-423.1] leaves a repayment of a shared ledger in the trash, with no event to send, when its Restore fails at any of its writes, and writes the one event once it saves', async () => {
  await startWithDinner();
  const { id } = await recordTaylors();
  await deleteRepayment('Brisbane', ROW);
  await showDeletedExpenses('Brisbane');
  await openDeletedRepayment(ROW);
  const before = await unsent();
  const inTrash = async () =>
    (await storedWithTrashIn('Brisbane')).find(
      (repayment) => repayment.id === id,
    )?.trashed;

  // Each try lets one more write through, so one try fails at the event once the restore
  // itself is written.
  let failed = 0;
  for (let writesThrough = 0; writesThrough < 50; writesThrough += 1) {
    const shown = alertsShown().length;
    failWritesAfter(writesThrough);
    await pressRestoreRepayment();
    await settle();
    allowWrites();
    if (alertsShown().length === shown) break;
    failed += 1;
    expect(alertsShown().slice(shown)).toEqual([TRASH_FAILED]);
    expect(await inTrash()).toBe(true);
    expect(await unsent()).toEqual(before);
  }

  expect(failed).toBeGreaterThan(1);
  expect(await inTrash()).toBe(false);
  // Dinner, the repayment and its move to the trash took the stamps before it.
  expect(
    (await unsent()).slice(before.length).map(({ content }) => content),
  ).toEqual([
    {
      version: 1,
      stamp: stamped(3),
      type: 'repayment',
      id,
      units: { trashed: { value: false, base: stamped(2) } },
    },
  ]);
});
