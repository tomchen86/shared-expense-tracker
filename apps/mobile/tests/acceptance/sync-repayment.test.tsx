import { waitFor } from '@testing-library/react-native';
import { listRepayments } from '../../src/ledger';
import { saveGroupKey } from '../../src/sync';
import { snapshotRecords } from '../../src/sync/records';
import { makeSnapshot } from '../../src/sync/snapshot-ledger';
import { storedExpenses } from './ledger-expense-app';
import { balanceLines, showGroup } from './group-balances-app';
import { addGroupExpense, startWithGroups } from './ledger-group-expense-app';
import { goBackFrom } from './group-details-app';
import {
  REPAYMENT,
  deleteRepayment,
  editRepayment,
  recordRepayment,
  repaymentRowTitles,
  restoreRepayment,
} from './ledger-repayment-app';
import {
  deletedCounts,
  expectDeleted,
  groupMenuBadged,
  groupMenuName,
  openDeletedExpenses,
  pressUndo,
} from './ledger-trash-app';
import { emptySecureStore } from './sharing-app';
import {
  BRISBANE,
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
  share,
  startShared,
  unsent,
} from './sync-app';

// Runs on iOS. Each test starts the app as the group expense tests do, with Taylor
// saved as your name and Brisbane's members Taylor, Casey and Blake, makes Brisbane a
// shared ledger at 2026-10-30T04:00:00Z with phone-a as this phone's device ID, and
// leaves the clock a minute later (sync-app). It records a repayment in New
// Repayment, reads the events the phone wrote meanwhile, and hands the app an event
// another phone, phone-b, wrote, as its sync will. One test records the repayment
// first and shares Brisbane afterwards, as its first Invite does. Two tests give the
// phone Brisbane's group key and make the snapshot it uploads after Invite and hands a
// phone it approves.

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

// The secure store the group key is read from, as in sync-read-only-copy.test.tsx.
jest.mock(
  'expo-secure-store',
  () =>
    jest.requireActual<typeof import('./sharing-app')>('./sharing-app')
      .secureStore,
  { virtual: true },
);

eachTestGetsAPhone('sync-repayment-');
beforeEach(emptySecureStore);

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

/** Every row of every table the phone keeps for syncing, as text: its records, stamps, events and what it still has to send. */
async function syncTables() {
  const database = appDatabase();
  const tables = await database.all<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'sync!_%' ESCAPE '!' ORDER BY name",
  );
  expect(tables.map(({ name }) => name)).toContain('sync_records');
  const rows: string[] = [];
  for (const { name } of tables)
    for (const row of await database.all(`SELECT * FROM "${name}"`))
      rows.push(`${name}: ${JSON.stringify(row)}`);
  return rows;
}

/** The records of the snapshot this phone makes of the shared ledger, once it holds the group's key. */
async function snapshotRecordsOf(group: string) {
  const database = appDatabase();
  await saveGroupKey(database, {
    groupId: group,
    epoch: 1,
    key: new Uint8Array(32).fill(7),
  });
  const snapshot = await database.transaction((tx) => makeSnapshot(tx, group));
  if (snapshot.outcome !== 'made')
    throw new Error(`No snapshot: ${snapshot.outcome}`);
  // The snapshot was read: it holds the group's own record.
  expect(snapshot.content.records.map(({ id }) => id)).toContain(group);
  return snapshot.content.records;
}

test('[LEDGER-354.1] gives a repayment recorded before the group was shared no record, stamp or event when the group becomes a shared ledger', async () => {
  await startWithGroups({ Brisbane: ['Casey', 'Blake'] });
  await addGroupExpense({
    group: 'Brisbane',
    amount: '60.00',
    payer: YOU,
    sharers: [YOU, 'Casey', 'Blake'],
  });
  await recordRepayment('Brisbane', { from: 'Casey', to: YOU, amount: '20' });
  const [repayment] = await listRepayments(appDatabase());
  expect(repayment).toBeDefined();

  const brisbane = await share('Brisbane');

  expect(await unsent()).toEqual([]);
  // A snapshot holds the records these tables keep for the ledger (SYNC-114.3), so it
  // has no repayment either. The group itself is there: the tables were read.
  const rows = await syncTables();
  expect(rows.some((row) => row.includes(brisbane))).toBe(true);
  expect(rows.filter((row) => row.includes(repayment.id))).toEqual([]);
  expect(rows.filter((row) => /repayment/i.test(row))).toEqual([]);
  const records = await snapshotRecordsOf(brisbane);
  expect(records.filter(({ id }) => id === repayment.id)).toEqual([]);
  expect(JSON.stringify(records)).not.toContain(repayment.id);
  expect(await listRepayments(appDatabase())).toEqual([repayment]);
  await showGroup('Brisbane');
  await waitFor(() =>
    expect(balanceLines('Brisbane')).toEqual(["You're owed: $20.00"]),
  );
});

test('[LEDGER-354.1] leaves a repayment recorded in a shared ledger out of the snapshot this phone makes of it', async () => {
  await startWithGroups({ Brisbane: ['Casey', 'Blake'] });
  await addGroupExpense({
    group: 'Brisbane',
    amount: '60.00',
    payer: YOU,
    sharers: [YOU, 'Casey', 'Blake'],
  });
  const brisbane = await share('Brisbane');
  await recordRepayment('Brisbane', { from: 'Casey', to: YOU, amount: '20' });
  const [repayment] = await listRepayments(appDatabase());
  expect(repayment).toBeDefined();

  // Nothing waits to be sent, so the phone makes a snapshot.
  const records = await snapshotRecordsOf(brisbane);

  expect(records.filter(({ id }) => id === repayment.id)).toEqual([]);
  expect(JSON.stringify(records)).not.toContain(repayment.id);
  expect(records.length).toBeGreaterThan(1);
  expect(await listRepayments(appDatabase())).toEqual([repayment]);
});

// SYNC-389.2: an ID that a repayment recorded on this phone has in another group, shared
// or not, is another group's. Phone-b's event with that ID changes nothing there and
// stores nothing in Brisbane.
test.each([
  ['a group that is not shared', false],
  ['another shared ledger', true],
])(
  "[SYNC-389.2] leaves a repayment this phone recorded in %s as it is when Brisbane's event names its ID, and stores nothing for it in Brisbane",
  async (_name, shared) => {
    await startShared({ ...BRISBANE, Tokyo: ['Casey'] });
    if (shared) await share('Tokyo');
    // A group's screen has no way into Balances before its first expense.
    await addGroupExpense({
      group: 'Tokyo',
      amount: '60.00',
      payer: YOU,
      sharers: [YOU, 'Casey'],
    });
    await recordRepayment('Tokyo', { from: 'Casey', to: YOU, amount: '20' });
    const before = await listRepayments(appDatabase());
    expect(before).toHaveLength(1);
    const brisbane = await groupId('Brisbane');
    const ids = await members('Brisbane');

    await receive(
      brisbane,
      {
        version: 1,
        stamp: at(LATER, 1),
        type: 'repayment',
        id: before[0].id,
        units: {
          date: { value: '2026-10-30' },
          money: {
            value: {
              amountMinor: 5000,
              currency: 'USD',
              payer: ids.Taylor,
              receiver: ids.Casey,
            },
          },
          trashed: { value: false },
        },
      },
      await lunchCreated(),
    );

    expect(await listRepayments(appDatabase())).toEqual(before);
    expect(
      (await snapshotRecords(appDatabase(), brisbane)).filter(
        ({ id }) => id === before[0].id,
      ),
    ).toEqual([]);
    expect((await storedExpenses()).map(({ title }) => title)).toContain(
      'Lunch',
    );
    await waitFor(() =>
      expect(repaymentRowTitles('Tokyo')).toEqual(['Casey paid you']),
    );
  },
);

// Editing, deleting and restoring a repayment stay on this phone

const ROW = 'Casey paid you';

test('[LEDGER-383.1] writes no event when a repayment of a shared ledger is edited, and counts the change on this phone', async () => {
  await startWithARepayment();
  const pending = await unsent();
  const tables = await syncTables();

  const written = await eventsOf(() =>
    editRepayment('Brisbane', ROW, { amount: '15' }),
  );

  expect(written).toEqual([]);
  expect(await unsent()).toEqual(pending);
  expect(await syncTables()).toEqual(tables);
  await goBackFrom(REPAYMENT);
  await waitFor(() =>
    expect(balanceLines('Brisbane')).toEqual(["You're owed: $25.00"]),
  );
});

test.each(['the Undo notice', 'Deleted Expenses'])(
  '[LEDGER-383.1] writes no event when a repayment of a shared ledger is deleted and then restored from %s',
  async (way) => {
    await startWithARepayment();
    const pending = await unsent();
    const tables = await syncTables();

    const deleted = await eventsOf(() => deleteRepayment('Brisbane', ROW));
    expect(deleted).toEqual([]);
    expect(await syncTables()).toEqual(tables);
    await waitFor(() =>
      expect(balanceLines('Brisbane')).toEqual(["You're owed: $40.00"]),
    );
    const restored = await eventsOf(() =>
      way === 'the Undo notice'
        ? pressUndo('repayment')
        : restoreRepayment('Brisbane', ROW),
    );

    expect(restored).toEqual([]);
    expect(await unsent()).toEqual(pending);
    expect(await syncTables()).toEqual(tables);
    await waitFor(() =>
      expect(balanceLines('Brisbane')).toEqual(["You're owed: $20.00"]),
    );
  },
);

test("[LEDGER-383.1] keeps a deleted repayment in the trash when another phone's event is applied", async () => {
  await startWithARepayment();
  await deleteRepayment('Brisbane', ROW);

  await receive(await groupId('Brisbane'), await lunchCreated());

  // Dinner leaves Taylor owed 40.00, and Lunch takes 15.00 of it: the repayment counts for nothing.
  await showGroup('Brisbane');
  await waitFor(() =>
    expect(balanceLines('Brisbane')).toEqual(["You're owed: $25.00"]),
  );
  expect(repaymentRowTitles('Brisbane')).toEqual([]);
  await openDeletedExpenses('Brisbane');
  await expectDeleted([ROW]);
});

test('[LEDGER-379.1] [GROUPS-175.2] adds no dot and no count to the Group actions of a shared ledger for a repayment this phone deleted', async () => {
  await startWithARepayment();

  await deleteRepayment('Brisbane', ROW);

  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([]));
  expect(groupMenuBadged('Brisbane')).toBe(false);
  expect(groupMenuName('Brisbane')).toBe('Group actions');
  expect(deletedCounts('Brisbane')).toEqual([]);
});
