import { waitFor } from '@testing-library/react-native';
import type { SyncStamp } from '@shared-expense/domain';
import { snapshotRecords } from '../../src/sync/records';
import { restart, storedExpenses } from './ledger-expense-app';
import { listTotal } from './ledger-expense-list-app';
import { groupCardTitles } from './ledger-group-expense-app';
import {
  NO_DELETED,
  deletedLines,
  expectCards,
  showDeletedExpenses,
} from './ledger-trash-app';
import {
  balancesLines,
  groupTotals,
  openBalances,
  showGroup,
} from './group-balances-app';
import { expectTotals, openInsights } from './insights-app';
import { tapTab } from './shell-tabs-app';
import {
  BRISBANE,
  LATER,
  MINUTE,
  START,
  appDatabase,
  at,
  created,
  eachTestGetsAPhone,
  eventsOf,
  everything,
  groupId,
  members,
  receive,
  receiveEvents,
  refused,
  relayed,
  share,
  stamped,
  startShared,
} from './sync-app';
import { addDinner, expectToReview } from './sync-conflict-app';
import { HOUR, LUNCH, LUNCH_STAMP, lunchUnits } from './sync-unapplied-app';

// Runs on iOS. Each test starts the app as the other sync tests do (sync-app): Taylor is
// your name, Brisbane's members are Taylor, Casey and Blake, Brisbane becomes a shared
// ledger at 2026-10-30T04:00:00Z with phone-a as this phone's device ID, and the clock
// stands a minute later. The tests hand the app the events of a repayment that phone-b
// wrote, as its sync will (applySyncEvents). This app has no screen for a repayment yet
// (ADR-0058): it keeps what it received with the shared ledger's records, so the tests
// read it where another phone would get it from, the records of the snapshot the phone
// would make now (snapshotRecords).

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

/** T+120000, T+150000 and T+180000 of the sync spec's scenarios: LATER is T+60000. */
const T120 = LATER + MINUTE;
const T150 = LATER + 90_000;
const T180 = LATER + 2 * MINUTE;

/** The ID of "別支手機的還款". */
const PAYBACK = 'b0000000-0000-4000-8000-0000000000a1';

/** Its money: 5000 USD that Taylor pays Casey, unless `changes` says otherwise. */
async function paid(changes: Record<string, unknown> = {}) {
  const ids = await members('Brisbane');
  return {
    amountMinor: 5000,
    currency: 'USD',
    payer: ids.Taylor,
    receiver: ids.Casey,
    ...changes,
  };
}

/** An event of a repayment that changes units, each with the base given for it, if any. */
const repaymentEvent = (
  id: string,
  stamp: SyncStamp,
  values: Record<string, unknown>,
  bases: Record<string, SyncStamp> = {},
) => ({
  version: 1,
  stamp,
  type: 'repayment',
  id,
  units: Object.fromEntries(
    Object.entries(values).map(([name, value]) => [
      name,
      name in bases ? { value, base: bases[name] } : { value },
    ]),
  ),
});

/** The first event of phone-b's repayment: its three units, stamped T+120000/0/phone-b unless given. */
const repaid = async (
  stamp = at(T120),
  money: Record<string, unknown> = {},
  id = PAYBACK,
) =>
  repaymentEvent(id, stamp, {
    date: '2026-10-30',
    money: await paid(money),
    trashed: false,
  });

/** phone-b changes the repayment's amount to 6000, at T+180000 and on top of its first event. */
const raised = async (stamp = at(T180)) =>
  repaymentEvent(
    PAYBACK,
    stamp,
    { money: await paid({ amountMinor: 6000 }) },
    { money: at(T120) },
  );

const erased = (stamp = at(T180), id = PAYBACK) => ({
  version: 1,
  stamp,
  type: 'repayment',
  id,
  deleted: true,
});

/** The record with this ID in the snapshot the phone would make of the group now, if it has one. */
const kept = async (group: string, id = PAYBACK) =>
  (await snapshotRecords(appDatabase(), await groupId(group))).find(
    (record) => record.id === id,
  );

const DINNER_BALANCES = [
  'Taylor (You)',
  'Owes $33.34',
  'Paid $0.00 · Share $33.34',
  'Casey',
  'Is Owed $66.68',
  'Paid $100.01 · Share $33.33',
  'Blake',
  'Owes $33.34',
  'Paid $0.00 · Share $33.34',
];

test("[SYNC-389.1] keeps the repayment another phone recorded: its three units, each with the event's stamp", async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await addDinner();

  await receive(brisbane, await repaid());

  expect(await refused()).toEqual([]);
  expect(await kept('Brisbane')).toEqual({
    type: 'repayment',
    id: PAYBACK,
    units: {
      date: { value: '2026-10-30', stamp: at(T120) },
      money: { value: await paid(), stamp: at(T120) },
      trashed: { value: false, stamp: at(T120) },
    },
    created: at(T120),
    seeded: false,
  });
});

test('[SYNC-389.1] shows no repayment on the expense list or in Insights, and counts it in neither total', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await addDinner();
  const before = await storedExpenses();

  await receive(brisbane, await repaid());

  expect(await kept('Brisbane')).toBeDefined();
  expect(await storedExpenses()).toEqual(before);
  await tapTab('Expenses');
  await expectCards(['Dinner']);
  expect(listTotal()).toEqual(['$33.34']);
  await openInsights();
  await expectTotals(['$33.34']);
});

test("[SYNC-389.1] shows no repayment on the group's screen, and counts it neither in the group's total, in Balances nor among the expenses to review", async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await addDinner();

  await receive(brisbane, await repaid());

  expect(await kept('Brisbane')).toBeDefined();
  await expectToReview('Brisbane', []);
  expect(groupCardTitles('Brisbane')).toEqual(['Dinner']);
  expect(groupTotals('Brisbane')).toEqual(['Group Total: $100.01']);
  await openBalances('Brisbane');
  await waitFor(() => expect(balancesLines()).toEqual(DINNER_BALANCES));
});

test('[SYNC-389.1] shows no repayment on Deleted Expenses, in the trash or not', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await addDinner();

  await receive(brisbane, await repaid());
  await showDeletedExpenses('Brisbane');
  await waitFor(() => expect(deletedLines()).toEqual([NO_DELETED]));
  await receive(
    brisbane,
    repaymentEvent(PAYBACK, at(T150), { trashed: true }, { trashed: at(T120) }),
  );

  expect((await kept('Brisbane'))?.units).toMatchObject({
    trashed: { value: true, stamp: at(T150) },
  });
  expect(deletedLines()).toEqual([NO_DELETED]);
});

test('[SYNC-389.1] merges later events of the repayment unit by unit, and Balances stay as they were', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await addDinner();
  await receive(brisbane, await repaid());

  await receive(
    brisbane,
    await raised(),
    repaymentEvent(PAYBACK, at(T150), { trashed: true }, { trashed: at(T120) }),
  );

  expect(await refused()).toEqual([]);
  expect((await kept('Brisbane'))?.units).toEqual({
    date: { value: '2026-10-30', stamp: at(T120) },
    money: { value: await paid({ amountMinor: 6000 }), stamp: at(T180) },
    trashed: { value: true, stamp: at(T150) },
  });
  await showGroup('Brisbane');
  expect(groupTotals('Brisbane')).toEqual(['Group Total: $100.01']);
  await openBalances('Brisbane');
  await waitFor(() => expect(balancesLines()).toEqual(DINNER_BALANCES));
});

test("[SYNC-389.1] keeps a change that arrives before the repayment's first event, and the later amount once both are in", async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const higher = { value: await paid({ amountMinor: 6000 }), stamp: at(T180) };

  await receive(brisbane, await raised());

  expect(await refused()).toEqual([]);
  expect((await kept('Brisbane'))?.units).toEqual({ money: higher });

  await receive(brisbane, await repaid());

  expect((await kept('Brisbane'))?.units).toEqual({
    date: { value: '2026-10-30', stamp: at(T120) },
    money: higher,
    trashed: { value: false, stamp: at(T120) },
  });
});

test('[SYNC-389.1] keeps only the tombstone of a repayment deleted for good, whatever arrives after it', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await receive(brisbane, await repaid());

  await receive(brisbane, erased());
  await receive(brisbane, await raised(at(T180 + MINUTE)));

  expect(await refused()).toEqual([]);
  expect(await kept('Brisbane')).toMatchObject({
    type: 'repayment',
    id: PAYBACK,
    units: {},
    deleted: at(T180),
  });
});

test('[SYNC-389.1] [SYNC-31.2] keeps a repayment event that does not apply with its reason, stores nothing for it, and applies the event after it', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const ids = await members('Brisbane');
  const toSelf = 'b0000000-0000-4000-8000-0000000000a2';
  const unknownCurrency = 'b0000000-0000-4000-8000-0000000000a3';
  const ahead = 'b0000000-0000-4000-8000-0000000000a4';
  const events = [
    relayed(await repaid(at(T120), { receiver: ids.Taylor }, toSelf)),
    relayed(await repaid(at(T120, 1), { currency: 'XYZ' }, unknownCurrency)),
    relayed(await repaid(at(T120 + HOUR), {}, ahead), { receivedAtMs: T120 }),
    relayed(created('expense', LUNCH, LUNCH_STAMP, await lunchUnits())),
  ];

  await receiveEvents(brisbane, ...events);

  expect(await refused()).toEqual([
    { ...events[0], groupId: brisbane, reason: 'structure' },
    { ...events[1], groupId: brisbane, reason: 'currency' },
    { ...events[2], groupId: brisbane, reason: 'clock' },
  ]);
  for (const id of [toSelf, unknownCurrency, ahead]) {
    expect(await kept('Brisbane', id)).toBeUndefined();
  }
  expect((await storedExpenses()).map(({ title }) => title)).toEqual(['Lunch']);
});

test('[SYNC-389.1] leaves the local data as it is when the same events of a repayment arrive again, in either order', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const events = [relayed(await repaid()), relayed(await raised())];
  await receiveEvents(brisbane, ...events);
  const before = everything();
  expect((await kept('Brisbane'))?.units).toHaveProperty('date');

  await receiveEvents(brisbane, ...events);
  await receiveEvents(brisbane, events[1], events[0]);

  expect(everything()).toEqual(before);
});

test("[SYNC-389.1] [SYNC-15.1] stamps the phone's next change after a repayment event it applied, though its own clock is behind that event", async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const ahead = START + 6 * MINUTE;
  await receive(brisbane, await repaid(at(ahead)));

  const events = await eventsOf(addDinner);

  expect(events.map((event) => event.stamp)).toEqual([stamped(1, ahead)]);
});

test('[SYNC-389.1] still holds the repayment after a restart', async () => {
  const app = await startShared();
  const brisbane = await groupId('Brisbane');
  await receive(brisbane, await repaid());
  const before = await kept('Brisbane');
  expect(before).toMatchObject({ type: 'repayment', created: at(T120) });

  await restart(app);

  expect(await kept('Brisbane')).toEqual(before);
});

test("[SYNC-389.1] leaves another shared ledger's repayment as it is when this ledger's events name its ID, and stores nothing for them here", async () => {
  await startShared({ ...BRISBANE, Tokyo: ['Casey'] });
  const brisbane = await groupId('Brisbane');
  const tokyo = await share('Tokyo');
  await receive(tokyo, await repaid());
  const before = await kept('Tokyo');
  expect(before).toMatchObject({ type: 'repayment', id: PAYBACK });

  await receive(
    brisbane,
    await repaid(at(T150)),
    await raised(),
    erased(at(T180, 1)),
    created('expense', LUNCH, LUNCH_STAMP, await lunchUnits()),
  );

  expect(await kept('Tokyo')).toEqual(before);
  expect(await kept('Brisbane')).toBeUndefined();
  expect((await storedExpenses()).map(({ title }) => title)).toEqual(['Lunch']);
});
