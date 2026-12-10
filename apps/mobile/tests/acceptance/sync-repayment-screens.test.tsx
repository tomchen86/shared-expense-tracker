import { waitFor } from '@testing-library/react-native';
import {
  EVERYONE_SETTLED,
  allBalancesLines,
  balanceLines,
  balancesLines,
  closeBalances,
  openBalances,
  showGroup,
} from './group-balances-app';
import { alertsShown } from './group-details-app';
import {
  REPAYMENT_NOT_FOUND,
  SAVE_FAILED,
  chooseInRepayment,
  expectRepaymentFormClosed,
  fillRepayment,
  hasRepaymentActions,
  isRepaymentFormOpen,
  openDeletedRepayment,
  openNewRepayment,
  openRepayment,
  pressEditRepayment,
  pressInRepayment,
  repaymentAmountField,
  repaymentButton,
  repaymentEdit,
  repaymentLines,
  repaymentListOptions,
  repaymentRestore,
  repaymentRowNames,
  repaymentRowTitles,
  repaymentRows,
} from './ledger-repayment-app';
import { showDeletedExpenses } from './ledger-trash-app';
import {
  at,
  changed,
  created,
  eachTestGetsAPhone,
  eventsOf,
  members,
  receive,
  stamped,
} from './sync-app';
import {
  DINNER_BALANCES,
  PAYBACK,
  ROW,
  STRANGER,
  T120,
  T150,
  T180,
  binned,
  erased,
  kept,
  paid,
  raised,
  repaid,
  repaymentEvent,
  startWithDinner,
  storedIn,
  unbinned,
} from './sync-repayment-app';

// Runs on iOS. Brisbane is a shared ledger of Taylor, Casey and Blake with Dinner, phone-a
// is this phone and the clock stands at T+60000 (sync-app, sync-repayment-app). The tests
// hand the app events of another phone, phone-b, while a repayment's screens are open, and
// events of a repayment whose payer is no member of Brisbane.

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

eachTestGetsAPhone('sync-repayment-screens-');

/** The row of a repayment the ID that is no member pays Casey. */
const STRANGER_ROW = `${STRANGER} paid Casey`;

/** phone-b's repayment of 50.00 that the ID that is no member pays Casey, at T+120000. */
const strangerPaid = () => repaid(at(T120), { payer: STRANGER });

/** An event that makes that ID Brisbane's member Dana, at T+180000. */
const danaJoined = () =>
  created('member', STRANGER, at(T180), { name: 'Dana', removed: false });

/** Dinner and phone-b's repayment that Taylor pays Casey 50.00; Brisbane's screen is open. */
async function startWithPayback() {
  const brisbane = await startWithDinner();
  await receive(brisbane, await repaid());
  await showGroup('Brisbane');
  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([ROW]));
  return brisbane;
}

/** Opens Edit Repayment of phone-b's repayment from its details. */
async function openEdit() {
  await openRepayment('Brisbane', ROW);
  await pressEditRepayment();
}

// A payer who is no member

test('[LEDGER-389.1] shows the ID of a payer who is no member of the group on the repayment’s row, in its accessible name and on its details', async () => {
  const brisbane = await startWithDinner();

  await receive(brisbane, await strangerPaid());

  await showGroup('Brisbane');
  await waitFor(() =>
    expect(repaymentRowTitles('Brisbane')).toEqual([STRANGER_ROW]),
  );
  expect(repaymentRowNames('Brisbane')).toEqual([
    `${STRANGER_ROW}, $50.00, Repayment, Oct 30, 2026`,
  ]);
  await openRepayment('Brisbane', STRANGER_ROW);
  expect(repaymentLines('Groups').slice(0, 2)).toEqual([
    STRANGER_ROW,
    '$50.00',
  ]);
});

test('[LEDGER-389.1] lists that ID last in From on Edit Repayment, selected, and saves it again as the payer', async () => {
  const brisbane = await startWithDinner();
  await receive(brisbane, await strangerPaid());
  await showGroup('Brisbane');
  await openRepayment('Brisbane', STRANGER_ROW);

  await pressEditRepayment();

  expect(repaymentRows()).toContain(`From, ${STRANGER}`);
  expect(repaymentListOptions('From').at(-1)).toEqual([STRANGER, true]);
  await fillRepayment({ amount: '60.00' });
  await pressInRepayment('Save');
  await expectRepaymentFormClosed();
  expect(await storedIn('Brisbane')).toEqual([
    expect.objectContaining({
      id: PAYBACK,
      payer: STRANGER,
      amountMinor: 6000,
    }),
  ]);
});

test('[LEDGER-389.1] does not offer that ID in New Repayment', async () => {
  const brisbane = await startWithDinner();
  await receive(brisbane, await strangerPaid());

  await openNewRepayment('Brisbane');

  for (const row of ['From', 'To'] as const) {
    const names = repaymentListOptions(row).map(([name]) => name);
    expect(names.length).toBeGreaterThan(0);
    expect(names).not.toContain(STRANGER);
  }
});

test('[LEDGER-389.1] [GROUPS-196.1] shows the name instead once the member’s own event arrives, on the row and in Balances that are open', async () => {
  const brisbane = await startWithDinner();
  await receive(brisbane, await strangerPaid());
  await showGroup('Brisbane');
  await waitFor(() =>
    expect(repaymentRowTitles('Brisbane')).toEqual([STRANGER_ROW]),
  );
  await openBalances('Brisbane');
  expect(balancesLines()).toContain(STRANGER);

  await receive(brisbane, danaJoined());

  await waitFor(() => expect(balancesLines()).toContain('Dana'));
  expect(balancesLines()).not.toContain(STRANGER);
  expect(balancesLines().slice(-4)).toEqual([
    'Dana',
    'Is Owed $50.00',
    'Paid $0.00 · Share $0.00',
    'Repaid $50.00 · Received $0.00',
  ]);
  await closeBalances();
  expect(repaymentRowTitles('Brisbane')).toEqual(['Dana paid Casey']);
});

test('[GROUPS-196.1] lists that ID in Balances after the members, with its net and what it repaid, so the nets still add up to nothing', async () => {
  const brisbane = await startWithDinner();
  await receive(brisbane, await strangerPaid());
  await showGroup('Brisbane');
  await waitFor(() =>
    expect(repaymentRowTitles('Brisbane')).toEqual([STRANGER_ROW]),
  );
  // Your own net counts what you paid and received alone.
  expect(balanceLines('Brisbane')).toEqual(['You owe: $33.34']);

  await openBalances('Brisbane');

  expect(balancesLines()).toEqual([
    'Taylor (You)',
    'Owes $33.34',
    'Paid $0.00 · Share $33.34',
    'Casey',
    'Is Owed $16.68',
    'Paid $100.01 · Share $33.33',
    'Repaid $0.00 · Received $50.00',
    'Blake',
    'Owes $33.34',
    'Paid $0.00 · Share $33.34',
    STRANGER,
    'Is Owed $50.00',
    'Paid $0.00 · Share $0.00',
    'Repaid $50.00 · Received $0.00',
  ]);
});

test('[GROUPS-196.1] [GROUPS-181.1] does not say Everyone is settled up while that ID has a net, though your own net says Settled up', async () => {
  const brisbane = await startWithDinner();
  const ids = await members('Brisbane');
  // Blake and Taylor each repay their share, and the ID that is no member pays Casey 50.00 more.
  await receive(
    brisbane,
    await repaid(at(T120), { amountMinor: 3334 }, PAYBACK),
    await repaid(
      at(T120, 1),
      { amountMinor: 3334, payer: ids.Blake },
      'b0000000-0000-4000-8000-0000000000a2',
    ),
    await repaid(
      at(T120, 2),
      { payer: STRANGER },
      'b0000000-0000-4000-8000-0000000000a3',
    ),
  );
  await showGroup('Brisbane');
  await waitFor(() => expect(balanceLines('Brisbane')).toEqual(['Settled up']));

  await openBalances('Brisbane');

  expect(allBalancesLines()).not.toContain(EVERYONE_SETTLED);
  expect(balancesLines().slice(-4)).toEqual([
    STRANGER,
    'Is Owed $50.00',
    'Paid $0.00 · Share $0.00',
    'Repaid $50.00 · Received $0.00',
  ]);
});

test('[GROUPS-196.1] [GROUPS-181.1] lists two IDs that are no members and owe each other after the former members, in the order of their UTF-16 code units, and does not say Everyone is settled up', async () => {
  const brisbane = await startWithDinner();
  const ids = await members('Brisbane');
  // By UTF-16 code units the upper-case D comes before the lower-case c, which a
  // comparison by language would put first, and so would the order of payer and receiver.
  const receiver = 'D0000000-0000-4000-8000-0000000000d9';
  // Taylor and Blake each repay their share, Blake is removed, and STRANGER pays the other ID.
  await receive(
    brisbane,
    await repaid(at(T120), { amountMinor: 3334 }, PAYBACK),
    await repaid(
      at(T120, 1),
      { amountMinor: 3334, payer: ids.Blake },
      'b0000000-0000-4000-8000-0000000000a2',
    ),
    changed('member', ids.Blake, at(T120, 2), { removed: true }),
    await repaid(
      at(T120, 3),
      { payer: STRANGER, receiver },
      'b0000000-0000-4000-8000-0000000000a3',
    ),
  );
  await showGroup('Brisbane');
  await waitFor(() => expect(balanceLines('Brisbane')).toEqual(['Settled up']));

  await openBalances('Brisbane');

  expect(allBalancesLines()).not.toContain(EVERYONE_SETTLED);
  expect(balancesLines()).toEqual([
    'Taylor (You)',
    'Settled up',
    'Paid $0.00 · Share $33.34',
    'Repaid $33.34 · Received $0.00',
    'Casey',
    'Settled up',
    'Paid $100.01 · Share $33.33',
    'Repaid $0.00 · Received $66.68',
    'Blake',
    'Settled up',
    'Paid $0.00 · Share $33.34',
    'Repaid $33.34 · Received $0.00',
    receiver,
    'Owes $50.00',
    'Paid $0.00 · Share $0.00',
    'Repaid $0.00 · Received $50.00',
    STRANGER,
    'Is Owed $50.00',
    'Paid $0.00 · Share $0.00',
    'Repaid $50.00 · Received $0.00',
  ]);
});

test('[GROUPS-196.1] does not list that ID once its only repayment is in the trash', async () => {
  const brisbane = await startWithDinner();
  await receive(brisbane, await strangerPaid(), binned());
  await showGroup('Brisbane');

  await openBalances('Brisbane');

  expect(balancesLines()).toEqual(DINNER_BALANCES);
});

// Screens that are open while another phone's events are applied

test('[LEDGER-390.1] follows the repayment on its open details: a changed amount, Repayment not found while it is in the trash, and its lines again once it is restored', async () => {
  const brisbane = await startWithPayback();
  await openRepayment('Brisbane', ROW);

  await receive(brisbane, await raised(at(T150)));

  await waitFor(() =>
    expect(repaymentLines('Groups').slice(0, 2)).toEqual([ROW, '$60.00']),
  );

  await receive(brisbane, binned(at(T180), at(T120)));

  await waitFor(() =>
    expect(repaymentLines('Groups')).toEqual([REPAYMENT_NOT_FOUND]),
  );
  expect(repaymentEdit('Groups')).toBeUndefined();
  expect(hasRepaymentActions('Groups')).toBe(false);

  await receive(brisbane, unbinned(at(T180 + 1000), at(T180)));

  await waitFor(() =>
    expect(repaymentLines('Groups').slice(0, 2)).toEqual([ROW, '$60.00']),
  );
});

test('[LEDGER-390.1] shows Repayment not found, and no Restore, on read-only details that are open when another phone restores the repayment', async () => {
  const brisbane = await startWithPayback();
  await receive(brisbane, binned());
  await showDeletedExpenses('Brisbane');
  await openDeletedRepayment(ROW);

  await receive(brisbane, unbinned());

  await waitFor(() =>
    expect(repaymentLines('Groups')).toEqual([REPAYMENT_NOT_FOUND]),
  );
  expect(() => repaymentRestore()).toThrow();
});

test('[LEDGER-390.1] leaves an open Edit Repayment as it is when another phone changes the amount: the field and Save stay as they were', async () => {
  const brisbane = await startWithPayback();
  await openEdit();
  expect(repaymentAmountField().props.value).toBe('50.00');

  await receive(brisbane, await raised(at(T150)));

  await waitFor(async () =>
    expect(await storedIn('Brisbane')).toEqual([
      expect.objectContaining({ amountMinor: 6000 }),
    ]),
  );
  expect(repaymentAmountField().props.value).toBe('50.00');
  expect(repaymentButton('Save').disabled).toBe(true);
});

test('[LEDGER-390.1] saves a member another phone removed while New Repayment was open as the payer, a former member now', async () => {
  const brisbane = await startWithDinner();
  const ids = await members('Brisbane');
  await openNewRepayment('Brisbane');
  await chooseInRepayment('From', 'Blake');

  await receive(
    brisbane,
    changed('member', ids.Blake, at(T120), { removed: true }),
  );

  await fillRepayment({ to: 'Casey', amount: '10' });
  expect(repaymentRows()).toContain('From, Blake');
  await pressInRepayment('Add');
  await expectRepaymentFormClosed();
  await closeBalances();
  expect(await storedIn('Brisbane')).toEqual([
    expect.objectContaining({ payer: ids.Blake, amountMinor: 1000 }),
  ]);
  await waitFor(() =>
    expect(repaymentRowTitles('Brisbane')).toEqual(['Blake paid Casey']),
  );
});

test('[LEDGER-390.1] [SYNC-422.1] saves the change made on an Edit Repayment that was open when another phone deleted the repayment: only the money is written, and it stays in the trash', async () => {
  const brisbane = await startWithPayback();
  await openEdit();
  await receive(brisbane, binned());
  await fillRepayment({ amount: '60.00' });

  const events = await eventsOf(async () => {
    await pressInRepayment('Save');
    await expectRepaymentFormClosed();
  });

  expect(events).toEqual([
    repaymentEvent(
      PAYBACK,
      stamped(1, T150),
      { money: await paid({ amountMinor: 6000 }) },
      { money: at(T120) },
    ),
  ]);
  await waitFor(() =>
    expect(repaymentLines('Groups')).toEqual([REPAYMENT_NOT_FOUND]),
  );
  expect((await kept('Brisbane'))?.units).toMatchObject({
    money: { value: await paid({ amountMinor: 6000 }) },
    trashed: { value: true },
  });
  expect(repaymentRowTitles('Brisbane')).toEqual([]);
});

test('[LEDGER-390.1] cannot save on an Edit Repayment that was open when the repayment was deleted for good: it says so, keeps the form, and writes nothing', async () => {
  const brisbane = await startWithPayback();
  await openEdit();
  await receive(brisbane, erased(at(T150)));
  await fillRepayment({ amount: '60.00' });
  const shown = alertsShown().length;

  const events = await eventsOf(() => pressInRepayment('Save'));

  expect(alertsShown().slice(shown)).toEqual([SAVE_FAILED]);
  expect(isRepaymentFormOpen()).toBe(true);
  expect(repaymentAmountField().props.value).toBe('60.00');
  expect(events).toEqual([]);
  expect(await storedIn('Brisbane')).toEqual([]);
});
