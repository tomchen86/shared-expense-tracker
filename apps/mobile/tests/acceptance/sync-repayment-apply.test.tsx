import { waitFor } from '@testing-library/react-native';
import { restart, storedExpenses } from './ledger-expense-app';
import { linesIn, listTotal } from './ledger-expense-list-app';
import { groupLines } from './ledger-group-expense-app';
import { chooseSort } from './ledger-list-find-app';
import {
  REPAYMENT,
  REPAYMENT_NOT_FOUND,
  deleteRepayment,
  editRepayment,
  openRepayment,
  orderOf,
  repaymentLines,
  repaymentRowNames,
  repaymentRowOn,
  repaymentRowTitles,
} from './ledger-repayment-app';
import {
  DELETED_EXPENSES,
  NO_DELETED,
  deletedLines,
  expectCards,
  expectDeleted,
  noticeShown,
  showDeletedExpenses,
} from './ledger-trash-app';
import { goBackFrom, screenOf } from './group-details-app';
import {
  EVERYONE_SETTLED,
  allBalancesLines,
  balanceLines,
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
  setClock,
  share,
  stamped,
  startShared,
} from './sync-app';
import { addDinner, reviewButton } from './sync-conflict-app';
import { DUPLICATE } from './sync-duplicate-app';
import {
  DINNER_BALANCES,
  OWE,
  OWED,
  PAYBACK,
  REPAID_BALANCES,
  ROW,
  STRANGER,
  T120,
  T150,
  T180,
  asRecordedBeforeSync,
  binned,
  erased,
  kept,
  paid,
  raised,
  recordTaylors,
  repaid,
  repaymentEvent,
  startWithDinner,
  storedIn,
  storedWithTrashIn,
  unbinned,
} from './sync-repayment-app';
import { HOUR, LUNCH, LUNCH_STAMP, lunchUnits } from './sync-unapplied-app';

// Runs on iOS. Each test starts the app as the other sync tests do (sync-app): Taylor is
// your name, Brisbane's members are Taylor, Casey and Blake, Brisbane becomes a shared
// ledger at 2026-10-30T04:00:00Z with phone-a as this phone's device ID, and the clock
// stands a minute later. The tests hand the app the events of a repayment that phone-b
// wrote, as its sync will (applySyncEvents), and read the group's screens, the repayments
// the phone stores for the group, and the records of the snapshot it would make now.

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

test("[SYNC-389.3] stores the repayment another phone recorded: its three units with the event's stamp, and the group's repayment", async () => {
  const brisbane = await startWithDinner();
  const ids = await members('Brisbane');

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
  expect(await storedIn('Brisbane')).toEqual([
    expect.objectContaining({
      id: PAYBACK,
      spaceId: brisbane,
      date: '2026-10-30',
      amountMinor: 5000,
      currency: 'USD',
      payer: ids.Taylor,
      receiver: ids.Casey,
    }),
  ]);
});

test("[SYNC-389.3] shows the repayment's row and counts it in your net and in Balances, on the group's screen that is open", async () => {
  const brisbane = await startWithDinner();
  await showGroup('Brisbane');
  await waitFor(() => expect(balanceLines('Brisbane')).toEqual(OWE));
  expect(repaymentRowTitles('Brisbane')).toEqual([]);

  await receive(brisbane, await repaid());

  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([ROW]));
  expect(linesIn(repaymentRowOn('Brisbane', ROW))).toEqual([
    ROW,
    '$50.00',
    'Repayment',
  ]);
  expect(balanceLines('Brisbane')).toEqual(OWED);
  await openBalances('Brisbane');
  await waitFor(() => expect(balancesLines()).toEqual(REPAID_BALANCES));
});

test('[SYNC-389.3] [LEDGER-353.2] counts a received repayment in no total: not on the expense list, in Insights or over the group’s cards, and among nothing to review', async () => {
  const brisbane = await startWithDinner();
  const before = await storedExpenses();

  await receive(brisbane, await repaid());

  expect(await storedIn('Brisbane')).toHaveLength(1);
  expect(await storedExpenses()).toEqual(before);
  await showGroup('Brisbane');
  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([ROW]));
  expect(groupTotals('Brisbane')).toEqual(['Group Total: $100.01']);
  expect(reviewButton('Brisbane')).toBeUndefined();
  await tapTab('Expenses');
  await expectCards(['Dinner']);
  expect(listTotal()).toEqual(['$33.34']);
  await openInsights();
  await expectTotals(['$33.34']);
});

test('[SYNC-389.3] [GROUPS-181.1] says Settled up, and Everyone is settled up, once the repayments another phone recorded settle everyone', async () => {
  const brisbane = await startWithDinner();
  const ids = await members('Brisbane');

  await receive(
    brisbane,
    await repaid(at(T120), { amountMinor: 3334 }),
    await repaid(
      at(T120, 1),
      { amountMinor: 3334, payer: ids.Blake },
      'b0000000-0000-4000-8000-0000000000a2',
    ),
  );

  await showGroup('Brisbane');
  await waitFor(() => expect(balanceLines('Brisbane')).toEqual(['Settled up']));
  await openBalances('Brisbane');
  await waitFor(() => expect(allBalancesLines()).toContain(EVERYONE_SETTLED));
  expect(
    balancesLines().filter((line) => /^(Owes|Is Owed|Settled up)/.test(line)),
  ).toEqual(['Settled up', 'Settled up', 'Settled up']);
});

test("[SYNC-389.3] [LEDGER-350.3] merges a later change of the amount: the row and your net follow, its place within the day stays, and its last change is the event's time, not the clock's", async () => {
  const brisbane = await startWithDinner();
  await receive(brisbane, await repaid());
  // Lunch is saved on this phone at T+240000, after the repayment arrived.
  setClock(LATER + 3 * MINUTE);
  await addDinner('Lunch');
  setClock(LATER + 9 * MINUTE);

  await receive(brisbane, await raised());

  expect(await refused()).toEqual([]);
  expect((await kept('Brisbane'))?.units).toEqual({
    date: { value: '2026-10-30', stamp: at(T120) },
    money: { value: await paid({ amountMinor: 6000 }), stamp: at(T180) },
    trashed: { value: false, stamp: at(T120) },
  });
  await showGroup('Brisbane');
  const order = () => orderOf(groupLines('Brisbane'), ['Dinner', 'Lunch']);
  await waitFor(() => expect(order()).toEqual(['Lunch', ROW, 'Dinner']));
  expect(linesIn(repaymentRowOn('Brisbane', ROW))).toContain('$60.00');
  // Dinner and Lunch leave Taylor owing 66.68; 60.00 of it is paid back.
  expect(balanceLines('Brisbane')).toEqual(['You owe: $6.68']);
  // Lunch was written at T+240000 and the repayment's change is stamped T+180000: under
  // Recently Edited the repayment stays behind Lunch, though it was applied later.
  await chooseSort(screenOf('Brisbane'), 'Recently Edited');
  await waitFor(() => expect(order()).toEqual(['Lunch', ROW, 'Dinner']));
});

test("[SYNC-389.3] [LEDGER-350.3] never moves the repayment's last change earlier: an event stamped before this phone's own later change stores its date, and the repayment stays ahead of Lunch under Recently Edited", async () => {
  const brisbane = await startWithDinner();
  await receive(brisbane, await repaid());
  // Lunch is saved on this phone at T+240000.
  setClock(LATER + 3 * MINUTE);
  await addDinner('Lunch');
  // This phone changes the repayment's amount at T+600000.
  setClock(LATER + 9 * MINUTE);
  await editRepayment('Brisbane', ROW, { amount: '60.00' });
  await goBackFrom(REPAYMENT);
  await chooseSort(screenOf('Brisbane'), 'Recently Edited');
  const order = () => orderOf(groupLines('Brisbane'), ['Dinner', 'Lunch']);
  await waitFor(() => expect(order()).toEqual([ROW, 'Lunch', 'Dinner']));

  await receive(
    brisbane,
    repaymentEvent(
      PAYBACK,
      at(T180),
      { date: '2026-10-29' },
      { date: at(T120) },
    ),
  );

  expect(await refused()).toEqual([]);
  expect(await storedIn('Brisbane')).toEqual([
    expect.objectContaining({
      id: PAYBACK,
      date: '2026-10-29',
      amountMinor: 6000,
    }),
  ]);
  await showGroup('Brisbane');
  await waitFor(() =>
    expect(repaymentRowNames('Brisbane')[0]).toMatch(
      /^You paid Casey, \$60\.00, Repayment, Oct 29, 2026/,
    ),
  );
  // Its last change stays T+600000, later than Lunch's T+240000, not the event's T+180000.
  expect(order()).toEqual([ROW, 'Lunch', 'Dinner']);
});

test('[SYNC-389.3] changes only the unit an event holds of a repayment the group stores and whose record lacks its money: the date, then in the trash and out, while its amount, currency, payer and receiver stay as stored and your net follows', async () => {
  const brisbane = await startWithDinner();
  const ids = await members('Brisbane');
  const { id } = await recordTaylors();
  await asRecordedBeforeSync(id);
  const money = {
    amountMinor: 5000,
    currency: 'USD',
    payer: ids.Taylor,
    receiver: ids.Casey,
  };

  await receive(brisbane, repaymentEvent(id, at(T120), { date: '2026-10-29' }));

  expect(await refused()).toEqual([]);
  expect(Object.keys((await kept('Brisbane', id))?.units ?? {})).toEqual([
    'date',
  ]);
  expect(await storedWithTrashIn('Brisbane')).toEqual([
    expect.objectContaining({
      id,
      date: '2026-10-29',
      ...money,
      trashed: false,
    }),
  ]);
  await showGroup('Brisbane');
  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([ROW]));
  expect(linesIn(repaymentRowOn('Brisbane', ROW))).toContain('$50.00');
  expect(balanceLines('Brisbane')).toEqual(OWED);

  await receive(brisbane, repaymentEvent(id, at(T150), { trashed: true }));

  expect(Object.keys((await kept('Brisbane', id))?.units ?? {}).sort()).toEqual(
    ['date', 'trashed'],
  );
  expect(await storedWithTrashIn('Brisbane')).toEqual([
    expect.objectContaining({
      id,
      date: '2026-10-29',
      ...money,
      trashed: true,
    }),
  ]);
  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([]));
  expect(balanceLines('Brisbane')).toEqual(OWE);

  await receive(brisbane, unbinned(at(T180), at(T150), id));

  expect(await storedWithTrashIn('Brisbane')).toEqual([
    expect.objectContaining({
      id,
      date: '2026-10-29',
      ...money,
      trashed: false,
    }),
  ]);
  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([ROW]));
  expect(linesIn(repaymentRowOn('Brisbane', ROW))).toContain('$50.00');
  expect(balanceLines('Brisbane')).toEqual(OWED);
});

test("[SYNC-389.3] moves the repayment to the top of Deleted Expenses without an Undo notice when another phone deletes it, and back to the group's screen when it restores it", async () => {
  const brisbane = await startWithDinner();
  await receive(brisbane, await repaid());
  await showGroup('Brisbane');
  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([ROW]));

  await receive(brisbane, binned());

  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([]));
  expect(balanceLines('Brisbane')).toEqual(OWE);
  expect(noticeShown()).toBe(false);
  await showDeletedExpenses('Brisbane');
  await expectDeleted([ROW]);

  await receive(brisbane, unbinned());

  await waitFor(() => expect(deletedLines()).toEqual([NO_DELETED]));
  await goBackFrom(DELETED_EXPENSES);
  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([ROW]));
  expect(balanceLines('Brisbane')).toEqual(OWED);
});

test("[SYNC-389.3] keeps a change that arrives before the repayment's first event, shows nothing until its units are complete, and then the later amount", async () => {
  const brisbane = await startWithDinner();
  const higher = { value: await paid({ amountMinor: 6000 }), stamp: at(T180) };

  await receive(brisbane, await raised());

  expect(await refused()).toEqual([]);
  expect((await kept('Brisbane'))?.units).toEqual({ money: higher });
  expect(await storedIn('Brisbane')).toEqual([]);
  await showGroup('Brisbane');
  await waitFor(() => expect(balanceLines('Brisbane')).toEqual(OWE));
  expect(repaymentRowTitles('Brisbane')).toEqual([]);

  await receive(brisbane, await repaid());

  expect((await kept('Brisbane'))?.units).toEqual({
    date: { value: '2026-10-30', stamp: at(T120) },
    money: higher,
    trashed: { value: false, stamp: at(T120) },
  });
  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([ROW]));
  expect(linesIn(repaymentRowOn('Brisbane', ROW))).toContain('$60.00');
  expect(balanceLines('Brisbane')).toEqual(["You're owed: $26.66"]);
});

test('[SYNC-389.3] removes a repayment deleted for good: its open details say Repayment not found, only its tombstone is kept, and nothing that arrives later brings it back', async () => {
  const brisbane = await startWithDinner();
  await receive(brisbane, await repaid());
  await showGroup('Brisbane');
  await openRepayment('Brisbane', ROW);

  await receive(brisbane, erased());

  await waitFor(() =>
    expect(repaymentLines('Groups')).toEqual([REPAYMENT_NOT_FOUND]),
  );
  await receive(brisbane, await raised(at(T180 + MINUTE)));
  expect(await refused()).toEqual([]);
  expect(await kept('Brisbane')).toMatchObject({
    type: 'repayment',
    id: PAYBACK,
    units: {},
    deleted: at(T180),
  });
  expect(await storedIn('Brisbane')).toEqual([]);
  await goBackFrom(REPAYMENT);
  await waitFor(() => expect(balanceLines('Brisbane')).toEqual(OWE));
  expect(repaymentRowTitles('Brisbane')).toEqual([]);
  await showDeletedExpenses('Brisbane');
  await waitFor(() => expect(deletedLines()).toEqual([NO_DELETED]));
});

test.each([
  ['restores it', false],
  ['deletes it for good', true],
])(
  "[SYNC-389.3] takes away this phone's Undo notice of a deleted repayment when an applied event %s",
  async (_what, forGood) => {
    const brisbane = await startWithDinner();
    const { id } = await recordTaylors();
    await deleteRepayment('Brisbane', ROW);
    await waitFor(() => expect(noticeShown()).toBe(true));

    await receive(
      brisbane,
      forGood ? erased(at(T180), id) : unbinned(at(T180), stamped(2), id),
    );

    await waitFor(() => expect(noticeShown()).toBe(false));
    expect(repaymentRowTitles('Brisbane')).toEqual(forGood ? [] : [ROW]);
  },
);

test('[SYNC-389.3] [SYNC-31.2] keeps a repayment event that does not apply with its reason, stores nothing for it, and applies the event after it', async () => {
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
  expect(await storedIn('Brisbane')).toEqual([]);
  expect((await storedExpenses()).map(({ title }) => title)).toEqual(['Lunch']);
});

test('[SYNC-389.3] leaves the local data as it is when the same events of a repayment arrive again, in either order', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const events = [relayed(await repaid()), relayed(await raised())];
  await receiveEvents(brisbane, ...events);
  const before = everything();
  expect(await storedIn('Brisbane')).toEqual([
    expect.objectContaining({ id: PAYBACK, amountMinor: 6000 }),
  ]);

  await receiveEvents(brisbane, ...events);
  await receiveEvents(brisbane, events[1], events[0]);

  expect(everything()).toEqual(before);
});

test("[SYNC-389.3] [SYNC-15.1] stamps the phone's next change after a repayment event it applied, though its own clock is behind that event", async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const ahead = START + 6 * MINUTE;
  await receive(brisbane, await repaid(at(ahead)));

  const events = await eventsOf(addDinner);

  expect(events.map((event) => event.stamp)).toEqual([stamped(1, ahead)]);
});

test('[SYNC-389.3] still holds and shows the repayment after a restart', async () => {
  const app = await startShared();
  const brisbane = await groupId('Brisbane');
  await addDinner();
  await receive(brisbane, await repaid());
  const before = await kept('Brisbane');
  expect(before).toMatchObject({ type: 'repayment', created: at(T120) });

  await restart(app);

  expect(await kept('Brisbane')).toEqual(before);
  await showGroup('Brisbane');
  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([ROW]));
  expect(balanceLines('Brisbane')).toEqual(OWED);
});

test('[SYNC-389.3] applies and counts a repayment whose payer is no member of the group', async () => {
  const brisbane = await startWithDinner();

  await receive(brisbane, await repaid(at(T120), { payer: STRANGER }));

  expect(await refused()).toEqual([]);
  expect(await storedIn('Brisbane')).toEqual([
    expect.objectContaining({ id: PAYBACK, payer: STRANGER }),
  ]);
  await showGroup('Brisbane');
  await openBalances('Brisbane');
  // Casey is owed 66.68 for Dinner and has received 50.00 of it.
  await waitFor(() => expect(balancesLines()).toContain('Is Owed $16.68'));
  expect(balancesLines()).not.toEqual(DINNER_BALANCES);
});

test('[SYNC-389.3] keeps two repayments with the same date and money as two, and marks neither as a possible duplicate', async () => {
  const brisbane = await startWithDinner();

  await receive(
    brisbane,
    await repaid(),
    await repaid(at(T120, 1), {}, 'b0000000-0000-4000-8000-0000000000a2'),
  );

  await showGroup('Brisbane');
  await waitFor(() =>
    expect(repaymentRowTitles('Brisbane')).toEqual([ROW, ROW]),
  );
  expect(groupLines('Brisbane')).not.toContain(DUPLICATE);
  expect(reviewButton('Brisbane')).toBeUndefined();
  expect(balanceLines('Brisbane')).toEqual(["You're owed: $66.66"]);
});

test("[SYNC-389.3] leaves another shared ledger's repayment as it is when this ledger's events name its ID, and stores nothing for them here", async () => {
  await startShared({ ...BRISBANE, Tokyo: ['Casey'] });
  const brisbane = await groupId('Brisbane');
  const tokyo = await share('Tokyo');
  await receive(tokyo, await repaid());
  const before = await kept('Tokyo');
  const stored = await storedIn('Tokyo');
  expect(before).toMatchObject({ type: 'repayment', id: PAYBACK });
  expect(stored).toEqual([expect.objectContaining({ id: PAYBACK })]);

  await receive(
    brisbane,
    await repaid(at(T120 + 30_000)),
    await raised(),
    erased(at(T180, 1)),
    created('expense', LUNCH, LUNCH_STAMP, await lunchUnits()),
  );

  expect(await kept('Tokyo')).toEqual(before);
  expect(await storedIn('Tokyo')).toEqual(stored);
  expect(await kept('Brisbane')).toBeUndefined();
  expect(await storedIn('Brisbane')).toEqual([]);
  expect((await storedExpenses()).map(({ title }) => title)).toEqual(['Lunch']);
});
