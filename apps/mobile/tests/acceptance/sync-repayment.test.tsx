import { waitFor } from '@testing-library/react-native';
import { listRepayments } from '../../src/ledger';
import { snapshotRecords } from '../../src/sync/records';
import { storedExpenses } from './ledger-expense-app';
import { goBackFrom } from './group-details-app';
import { balanceLines, showGroup } from './group-balances-app';
import {
  addGroupExpense,
  removeFromGroup,
  startWithGroups,
} from './ledger-group-expense-app';
import {
  deleteRepayment,
  editRepayment,
  fillRepayment,
  openRepayment,
  pressEditRepayment,
  pressInRepayment,
  recordRepayment,
  repaymentLines,
  repaymentRowTitles,
  restoreRepayment,
  spend,
} from './ledger-repayment-app';
import {
  DELETED_EXPENSES,
  deletedCounts,
  expectDeleted,
  groupMenuBadged,
  groupMenuName,
  noticeShown,
  openDeletedExpenses,
  pressUndo,
} from './ledger-trash-app';
import {
  BRISBANE,
  LATER,
  MINUTE,
  PHONE,
  START,
  YOU,
  appDatabase,
  at,
  categoryOf,
  changed,
  created,
  eachTestGetsAPhone,
  eventsOf,
  everything,
  expectUnsentAreValid,
  expenseTitled,
  groupId,
  inStampOrder,
  members,
  receive,
  share,
  stamped,
  startShared,
  tryShare,
  unsent,
} from './sync-app';
import { allowWrites, failWritesAfter } from './shell-appearance-app';
import { addDinner } from './sync-conflict-app';
import {
  OWED,
  PAYBACK,
  ROW,
  T120,
  T150,
  T180,
  binned,
  changeTo60,
  kept,
  ninety,
  paid,
  recordTaylors,
  repaid,
  repaymentEvent,
  startWithDinner,
  storedIn,
  unbinned,
} from './sync-repayment-app';

// Runs on iOS. Each test starts the app as the group expense tests do, with Taylor
// saved as your name and Brisbane's members Taylor, Casey and Blake, makes Brisbane a
// shared ledger at 2026-10-30T04:00:00Z with phone-a as this phone's device ID, and
// leaves the clock a minute later (sync-app). The tests record, change, delete and
// restore a repayment on the repayment screens, read the events the phone wrote
// meanwhile, and hand the app events another phone, phone-b, wrote, as its sync will.
// Some record the repayment first and share Brisbane afterwards, as its first Invite does.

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

/** The records of repayments in the snapshot the phone would make of the group now. */
const repaymentRecords = async (group: string) =>
  (await snapshotRecords(appDatabase(), await groupId(group))).filter(
    ({ type }) => type === 'repayment',
  );

/** Every row the phone keeps for syncing that names `text`. */
async function syncRowsNaming(text: string) {
  const database = appDatabase();
  const tables = await database.all<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'sync!_%' ESCAPE '!' ORDER BY name",
  );
  expect(tables.map(({ name }) => name)).toContain('sync_records');
  const rows: string[] = [];
  for (const { name } of tables)
    for (const row of await database.all(`SELECT * FROM "${name}"`))
      rows.push(`${name}: ${JSON.stringify(row)}`);
  return rows.filter((row) => row.includes(text));
}

// The first Invite

test('[SYNC-420.1] gives each repayment of a group a record when the group becomes a shared ledger: three units under one new stamp, in the order they were recorded, the one in the trash too, and no event', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await recordRepayment('Brisbane', { to: 'Casey', amount: '20.00' });
  await recordRepayment('Brisbane', {
    from: 'Blake',
    to: 'Casey',
    amount: '10.00',
  });
  await deleteRepayment('Brisbane', 'Blake paid Casey');
  const stored = await listRepayments(appDatabase());
  const ids = await members('Brisbane');

  await share('Brisbane');

  expect(await unsent()).toEqual([]);
  const records = await repaymentRecords('Brisbane');
  expect(records).toHaveLength(2);
  const [first, second] = [
    records.find(({ units }) => 'trashed' in units && !units.trashed?.value),
    records.find(({ units }) => 'trashed' in units && units.trashed?.value),
  ];
  const own = expect.objectContaining({ ms: START, device: PHONE });
  expect(first).toEqual({
    type: 'repayment',
    id: expect.any(String),
    units: {
      date: { value: '2026-10-30', stamp: own },
      money: { value: await paid({ amountMinor: 2000 }), stamp: own },
      trashed: { value: false, stamp: own },
    },
    created: own,
    seeded: true,
  });
  expect(second).toMatchObject({
    type: 'repayment',
    units: {
      money: {
        value: await paid({ amountMinor: 1000, payer: ids.Blake }),
      },
      trashed: { value: true },
    },
    seeded: true,
  });
  for (const record of [first!, second!]) {
    const stamps = Object.values(record.units).map((unit) => unit?.stamp);
    expect(stamps).toEqual([record.created, record.created, record.created]);
  }
  expect(inStampOrder([first!.created, second!.created])).toBe(true);
  // The stored repayments are the ones on record, and nothing changed them.
  expect(stored.map(({ id }) => id)).toContain(first!.id);
  expect(await listRepayments(appDatabase())).toEqual(stored);
});

test('[SYNC-420.1] keeps nothing when a write fails while the group becomes a shared ledger, whichever write it is: the group is no shared ledger and no repayment has a record; once writes work, both get their three units', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await recordRepayment('Brisbane', { to: 'Casey', amount: '20.00' });
  await recordRepayment('Brisbane', {
    from: 'Blake',
    to: 'Casey',
    amount: '10.00',
  });
  await deleteRepayment('Brisbane', 'Blake paid Casey');
  const stored = await listRepayments(appDatabase());
  expect(stored).toHaveLength(2);
  const before = everything();
  const brisbane = await groupId('Brisbane');
  const shared = async () =>
    (
      await appDatabase().all('SELECT 1 FROM sync_groups WHERE groupId = ?', [
        brisbane,
      ])
    ).length > 0;
  const recordsOfRepayments = async () =>
    appDatabase().all<{ id: string }>(
      "SELECT id FROM sync_records WHERE type = 'repayment'",
    );

  // Each try lets one more write through, so some fail at a repayment's record: after the
  // group's and its expense's records, before the last stamp is saved.
  let failed = 0;
  for (let writesThrough = 0; writesThrough < 500; writesThrough += 1) {
    failWritesAfter(writesThrough);
    if ((await tryShare('Brisbane')) === undefined) break;
    failed += 1;
    expect(everything()).toEqual(before);
    expect(await shared()).toBe(false);
    expect(await recordsOfRepayments()).toEqual([]);
  }
  allowWrites();

  expect(failed).toBeGreaterThan(2);
  expect(await shared()).toBe(true);
  expect(await unsent()).toEqual([]);
  const records = await repaymentRecords('Brisbane');
  expect(records.map(({ id }) => id).sort()).toEqual(
    stored.map(({ id }) => id).sort(),
  );
  for (const record of records)
    expect(Object.keys(record.units).sort()).toEqual([
      'date',
      'money',
      'trashed',
    ]);
  expect(await listRepayments(appDatabase())).toEqual(stored);
});

test('[SYNC-420.1] gives a shared ledger no record of a repayment of another group, and none when the group has no repayment', async () => {
  await startWithGroups({ ...BRISBANE, Tokyo: ['Casey'] });
  await addGroupExpense({
    group: 'Tokyo',
    amount: '60.00',
    payer: YOU,
    sharers: [YOU, 'Casey'],
  });
  await recordRepayment('Tokyo', { from: 'Casey', to: YOU, amount: '20' });
  const before = await listRepayments(appDatabase());
  expect(before).toHaveLength(1);

  await share('Brisbane');

  expect(await repaymentRecords('Brisbane')).toEqual([]);
  expect(await syncRowsNaming(before[0].id)).toEqual([]);
  expect(await listRepayments(appDatabase())).toEqual(before);
});

// Recording

test('[SYNC-421.1] writes the first event of a repayment recorded in a shared ledger: its date, its money and not in the trash, none with a base', async () => {
  await startWithDinner();

  let id = '';
  const events = await eventsOf(async () => {
    ({ id } = await recordTaylors());
  });

  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(1),
      type: 'repayment',
      id,
      units: {
        date: { value: '2026-10-30' },
        money: { value: await paid() },
        trashed: { value: false },
      },
    },
  ]);
  await expectUnsentAreValid();
  expect(await kept('Brisbane', id)).toEqual({
    type: 'repayment',
    id,
    units: {
      date: { value: '2026-10-30', stamp: stamped(1) },
      money: { value: await paid(), stamp: stamped(1) },
      trashed: { value: false, stamp: stamped(1) },
    },
    created: stamped(1),
    seeded: false,
  });
});

test('[SYNC-421.1] writes the member ID a former member keeps as the payer', async () => {
  await startWithDinner();
  const ids = await members('Brisbane');
  await removeFromGroup('Brisbane', 'Blake');

  const events = await eventsOf(() =>
    recordRepayment('Brisbane', { from: 'Blake', to: 'Casey', amount: '10' }),
  );

  expect(events).toEqual([
    expect.objectContaining({
      type: 'repayment',
      units: {
        date: { value: '2026-10-30' },
        money: {
          value: await paid({ amountMinor: 1000, payer: ids.Blake }),
        },
        trashed: { value: false },
      },
    }),
  ]);
});

test('[SYNC-421.1] writes the amount in the units of the currency chosen on the form', async () => {
  await startWithDinner();
  // A second currency in Brisbane, so that New Repayment offers one to choose.
  await spend('Sushi', 'Casey', { amount: '3000', currency: 'JPY' });

  const events = await eventsOf(() =>
    recordTaylors({ currency: 'JPY', amount: '1500' }),
  );

  expect(events).toHaveLength(1);
  expect(events[0]).toMatchObject({
    type: 'repayment',
    units: {
      money: { value: await paid({ amountMinor: 1500, currency: 'JPY' }) },
    },
  });
});

test('[LEDGER-354.4] [SYNC-421.1] [SYNC-423.1] writes no event and keeps no record for a repayment of a group that is not shared, when it is recorded, changed, deleted and restored', async () => {
  await startShared({ ...BRISBANE, Tokyo: ['Casey'] });
  await addGroupExpense({
    group: 'Tokyo',
    amount: '60.00',
    payer: YOU,
    sharers: [YOU, 'Casey'],
  });
  const pending = await unsent();
  const tokyo = await groupId('Tokyo');
  const row = 'Casey paid you';

  const written = await eventsOf(async () => {
    await recordRepayment('Tokyo', { from: 'Casey', to: YOU, amount: '20' });
    await editRepayment('Tokyo', row, { amount: '15' });
    await goBackFrom('Repayment');
    await deleteRepayment('Tokyo', row);
    await pressUndo('repayment');
  });

  expect(written).toEqual([]);
  expect(await unsent()).toEqual(pending);
  const [repayment] = await storedIn('Tokyo');
  expect(repayment).toMatchObject({ amountMinor: 1500 });
  expect(await syncRowsNaming(repayment.id)).toEqual([]);
  expect(await syncRowsNaming(tokyo)).toEqual([]);
  await waitFor(() => expect(repaymentRowTitles('Tokyo')).toEqual([row]));
});

// Changing

test('[SYNC-422.1] writes only the money, on top of the stamp it had when the form opened, when only the amount is changed', async () => {
  await startWithDinner();
  const { id } = await recordTaylors();

  const events = await eventsOf(changeTo60);

  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(2),
      type: 'repayment',
      id,
      units: {
        money: { value: await paid({ amountMinor: 6000 }), base: stamped(1) },
      },
    },
  ]);
  expect(await storedIn('Brisbane')).toEqual([
    expect.objectContaining({ id, amountMinor: 6000, date: '2026-10-30' }),
  ]);
});

test('[LEDGER-374.2] [SYNC-422.1] a Save on Edit Repayment that changes nothing, the amount only typed another way, closes the form and writes nothing: no event, and the stored repayment and the time it was last changed stay', async () => {
  await startWithDinner();
  const { id } = await recordTaylors();
  const row = async () =>
    (
      await appDatabase().all<Record<string, unknown>>(
        'SELECT * FROM repayments WHERE id = ?',
        [id],
      )
    )[0];
  // Last changed a minute ago: a write now would give it another time.
  await appDatabase().run('UPDATE repayments SET changedAt = ? WHERE id = ?', [
    LATER - MINUTE,
    id,
  ]);
  const before = await row();
  const record = await kept('Brisbane', id);

  // "50" for "50.00": Save can be pressed, and no unit differs.
  const events = await eventsOf(() =>
    editRepayment('Brisbane', ROW, { amount: '50' }),
  );

  expect(events).toEqual([]);
  expect(await row()).toEqual(before);
  expect(await kept('Brisbane', id)).toEqual(record);
  expect(repaymentLines('Groups')).toEqual(
    expect.arrayContaining([ROW, '$50.00']),
  );
});

test('[SYNC-422.1] writes only the date when only the date is changed', async () => {
  await startWithDinner();
  const { id } = await recordTaylors();

  const events = await eventsOf(() =>
    editRepayment('Brisbane', ROW, { date: '2026-10-29' }),
  );

  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(2),
      type: 'repayment',
      id,
      units: { date: { value: '2026-10-29', base: stamped(1) } },
    },
  ]);
});

test('[SYNC-422.1] writes the whole money when who paid is changed', async () => {
  await startWithDinner();
  const { id } = await recordTaylors();
  const ids = await members('Brisbane');

  const events = await eventsOf(() =>
    editRepayment('Brisbane', ROW, { from: 'Blake' }),
  );

  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(2),
      type: 'repayment',
      id,
      units: {
        money: { value: await paid({ payer: ids.Blake }), base: stamped(1) },
      },
    },
  ]);
});

test('[SYNC-422.1] writes one event with both units when the date and the amount are changed', async () => {
  await startWithDinner();
  const { id } = await recordTaylors();

  const events = await eventsOf(() =>
    editRepayment('Brisbane', ROW, { date: '2026-10-29', amount: '60.00' }),
  );

  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(2),
      type: 'repayment',
      id,
      units: {
        date: { value: '2026-10-29', base: stamped(1) },
        money: { value: await paid({ amountMinor: 6000 }), base: stamped(1) },
      },
    },
  ]);
});

test('[SYNC-422.1] leaves a date another phone changed while Edit Repayment was open as it is, and writes only the amount the user changed', async () => {
  const brisbane = await startWithDinner();
  const { id } = await recordTaylors();
  await showGroup('Brisbane');
  await openRepayment('Brisbane', ROW);
  await pressEditRepayment();
  await receive(
    brisbane,
    repaymentEvent(id, at(T120), { date: '2026-10-29' }, { date: stamped(1) }),
  );
  await fillRepayment({ amount: '60.00' });

  const events = await eventsOf(() => pressInRepayment('Save'));

  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(1, T120),
      type: 'repayment',
      id,
      units: {
        money: { value: await paid({ amountMinor: 6000 }), base: stamped(1) },
      },
    },
  ]);
  expect(await storedIn('Brisbane')).toEqual([
    expect.objectContaining({ id, date: '2026-10-29', amountMinor: 6000 }),
  ]);
});

test('[SYNC-422.1] stores the amount on the form, on top of the stamp the money had when the form opened, when another phone changed the amount meanwhile', async () => {
  const brisbane = await startWithDinner();
  const { id } = await recordTaylors();
  await showGroup('Brisbane');
  await openRepayment('Brisbane', ROW);
  await pressEditRepayment();
  await receive(brisbane, await ninety(id));
  await fillRepayment({ amount: '60.00' });

  const events = await eventsOf(() => pressInRepayment('Save'));

  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(1, T120),
      type: 'repayment',
      id,
      units: {
        money: { value: await paid({ amountMinor: 6000 }), base: stamped(1) },
      },
    },
  ]);
  expect(await storedIn('Brisbane')).toEqual([
    expect.objectContaining({ id, amountMinor: 6000 }),
  ]);
});

test("[LEDGER-354.4] [SYNC-422.1] lets this phone change a repayment another phone recorded, and writes the change on top of that phone's stamp", async () => {
  const brisbane = await startWithDinner();
  await receive(brisbane, await repaid());

  const events = await eventsOf(changeTo60);

  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(1, T120),
      type: 'repayment',
      id: PAYBACK,
      units: {
        money: { value: await paid({ amountMinor: 6000 }), base: at(T120) },
      },
    },
  ]);
  await waitFor(() => expect(repaymentLines('Groups')).toContain('$60.00'));
});

// Deleting and restoring

test.each(['the Undo notice', 'Deleted Expenses'])(
  '[SYNC-423.1] writes a change of trashed alone when a repayment is deleted, and another when it is restored from %s, each on top of the one before',
  async (way) => {
    await startWithDinner();
    const { id } = await recordTaylors();
    const trashed = (value: boolean, counter: number) => ({
      version: 1,
      stamp: stamped(counter),
      type: 'repayment',
      id,
      units: { trashed: { value, base: stamped(counter - 1) } },
    });

    const deleted = await eventsOf(() => deleteRepayment('Brisbane', ROW));

    expect(deleted).toEqual([trashed(true, 2)]);

    const restored = await eventsOf(() =>
      way === 'the Undo notice'
        ? pressUndo('repayment')
        : restoreRepayment('Brisbane', ROW),
    );

    expect(restored).toEqual([trashed(false, 3)]);
    await showGroup('Brisbane');
    await waitFor(() => expect(balanceLines('Brisbane')).toEqual(OWED));
  },
);

test("[SYNC-423.1] restores a repayment another phone deleted with a change on top of that phone's stamp", async () => {
  const brisbane = await startWithDinner();
  await receive(brisbane, await repaid(), binned());

  const events = await eventsOf(() => restoreRepayment('Brisbane', ROW));

  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(1, T150),
      type: 'repayment',
      id: PAYBACK,
      units: { trashed: { value: false, base: at(T150) } },
    },
  ]);
});

test('[LEDGER-354.4] [SYNC-423.1] lets this phone delete a repayment another phone recorded: it goes to Deleted Expenses with an Undo notice, and the delete is written as an event', async () => {
  const brisbane = await startWithDinner();
  await receive(brisbane, await repaid());

  const events = await eventsOf(() => deleteRepayment('Brisbane', ROW));

  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(1, T120),
      type: 'repayment',
      id: PAYBACK,
      units: { trashed: { value: true, base: at(T120) } },
    },
  ]);
  expect(noticeShown()).toBe(true);
  await openDeletedExpenses('Brisbane');
  await expectDeleted([ROW]);
});

// SYNC-389.3: an ID that a repayment recorded on this phone has in another group, shared
// or not, is another group's. Phone-b's event with that ID changes nothing there and
// stores nothing in Brisbane.
test.each([
  ['a group that is not shared', false],
  ['another shared ledger', true],
])(
  "[SYNC-389.3] leaves a repayment this phone recorded in %s as it is when Brisbane's event names its ID, and stores nothing for it in Brisbane",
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

    await receive(
      brisbane,
      await repaid(at(LATER, 1), {}, before[0].id),
      await lunchCreated(),
    );

    expect(await listRepayments(appDatabase())).toEqual(before);
    expect(await kept('Brisbane', before[0].id)).toBeUndefined();
    expect((await storedExpenses()).map(({ title }) => title)).toContain(
      'Lunch',
    );
    await showGroup('Tokyo');
    await waitFor(() =>
      expect(repaymentRowTitles('Tokyo')).toEqual(['Casey paid you']),
    );
    await goBackFrom('Tokyo');
    await showGroup('Brisbane');
    expect(repaymentRowTitles('Brisbane')).toEqual([]);
  },
);

// The dot on Group actions

const NEW_DELETED = 'Group actions, new deleted expenses';

test('[LEDGER-379.1] [GROUPS-175.3] adds no dot and no count to the Group actions of a shared ledger for a repayment this phone deleted', async () => {
  await startWithDinner();
  await recordTaylors();

  await deleteRepayment('Brisbane', ROW);

  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([]));
  expect(groupMenuBadged('Brisbane')).toBe(false);
  expect(groupMenuName('Brisbane')).toBe('Group actions');
  expect(deletedCounts('Brisbane')).toEqual([]);
});

test('[GROUPS-175.3] adds the dot and counts a repayment another phone deleted, together with an expense it deleted', async () => {
  const brisbane = await startWithDinner();
  await receive(brisbane, await repaid());
  await showGroup('Brisbane');
  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([ROW]));
  expect(groupMenuBadged('Brisbane')).toBe(false);

  await receive(brisbane, binned());

  await waitFor(() => expect(groupMenuBadged('Brisbane')).toBe(true));
  expect(groupMenuName('Brisbane')).toBe(NEW_DELETED);
  expect(deletedCounts('Brisbane')).toEqual(['1']);

  const dinner = await expenseTitled('Dinner');
  await receive(
    brisbane,
    changed(
      'expense',
      dinner.id,
      at(T150, 1),
      { trashed: true },
      { trashed: stamped(0) },
    ),
  );

  await waitFor(() => expect(deletedCounts('Brisbane')).toEqual(['2']));
});

test('[GROUPS-175.3] counts a deleted repayment as seen once Deleted Expenses has listed it, and as new again when another phone restores it and deletes it again', async () => {
  const brisbane = await startWithDinner();
  await receive(brisbane, await repaid(), binned());
  await showGroup('Brisbane');
  await waitFor(() => expect(deletedCounts('Brisbane')).toEqual(['1']));

  await openDeletedExpenses('Brisbane');
  await expectDeleted([ROW]);
  await goBackFrom(DELETED_EXPENSES);

  await waitFor(() => expect(groupMenuBadged('Brisbane')).toBe(false));
  expect(groupMenuName('Brisbane')).toBe('Group actions');
  expect(deletedCounts('Brisbane')).toEqual([]);

  await receive(brisbane, unbinned());
  expect(deletedCounts('Brisbane')).toEqual([]);
  await receive(brisbane, binned(at(T180 + 1000), at(T180)));

  await waitFor(() => expect(deletedCounts('Brisbane')).toEqual(['1']));
  expect(groupMenuBadged('Brisbane')).toBe(true);
});
