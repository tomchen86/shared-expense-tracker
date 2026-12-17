import { waitFor } from '@testing-library/react-native';
import { balanceLines, showGroup } from './group-balances-app';
import { alertsShown } from './group-details-app';
import { addGroupExpense } from './ledger-group-expense-app';
import {
  SAVE_FAILED,
  deleteRepayment,
  fillRepayment,
  isRepaymentFormOpen,
  pressInRepayment,
  pushEditRepayment,
  recordRepayment,
  repaymentRowTitles,
} from './ledger-repayment-app';
import {
  announcements,
  expectDeleted,
  groupMenuBadged,
  noticeShown,
  showDeletedExpenses,
} from './ledger-trash-app';
import {
  goOffline,
  goOnline,
  mistakes,
  removeWorld,
  resetWorld,
} from './sharing-app';
import { syncs } from './sharing-decision-app';
import {
  LATER,
  YOU,
  appDatabase,
  eachTestGetsAPhone,
  groupId,
  members,
  unsent,
} from './sync-app';
import {
  OWE,
  OWED,
  PAYBACK,
  ROW,
  asRecordedBeforeSync,
  binned,
  erased,
  expectRepaymentsToReview,
  kept,
  repaid,
  repaymentEvent,
  storedIn,
  storedWithTrashIn,
  unbinned,
} from './sync-repayment-app';
import {
  apiEventIds,
  otherPhoneUploads,
  otherStamp,
  startEventApi,
  startSynced,
} from './sync-screens-app';
import { startHolding } from './sync-status-app';

// Runs on iOS. Each test starts the whole app as the sync screen tests do (sync-screens-app):
// Taylor is your name, Brisbane is a shared ledger of Taylor, Casey and Blake, and the phone
// syncs with an event API a test can take offline. The tests leave the phone's data as a
// build from before repayments synced, or an export file that was edited, left it, and read
// what a sync does with a stored repayment that differs from its record (SYNC-440.1) and
// with one whose event would be too large (SYNC-439.3).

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

eachTestGetsAPhone('sync-repayment-older-build-');

beforeEach(() => {
  resetWorld();
  startEventApi();
  startHolding();
});

afterEach(async () => {
  const wrong = mistakes();
  await removeWorld();
  expect(wrong).toEqual([]);
});

const GROUPS = { Brisbane: ['Casey', 'Blake'] };

/** Waits until the phone has no unsent event left. */
const expectAllUploaded = () =>
  waitFor(async () => expect(await unsent()).toEqual([]));

/** Brisbane has Dinner, 100.01 that Casey pays, split between Blake, Taylor and Casey, and its event is uploaded. */
async function dinnerUploaded() {
  const app = await startSynced(GROUPS);
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Dinner',
    payer: 'Casey',
    sharers: ['Blake', YOU, 'Casey'],
  });
  await expectAllUploaded();
  return app;
}

const unitsOf = async (id: string) =>
  (await kept('Brisbane', id))?.units as
    Record<string, { value: unknown; stamp: unknown }> | undefined;

/** What the phone stores of Brisbane's repayments, those in the trash too: ID, amount, date and whether it is in the trash. */
const storedValues = async () =>
  (await storedWithTrashIn('Brisbane')).map(
    ({ id, amountMinor, date, trashed }) => ({
      id,
      amountMinor,
      date,
      trashed,
    }),
  );

// A stored repayment that differs from its record, as a build from before repayments
// synced left it when it received another phone's repayment under an ID the phone had
// stored a repayment of its own with (SYNC-440.1)

/**
 * Dinner is uploaded, phone-b's events for its repayment are downloaded and applied, and
 * then the stored repayment is set back with `sql` (a statement on `repayments` for the ID
 * given as its one parameter) to what this phone had recorded itself: the record stays
 * the other phone's.
 */
async function storedBesideRecord(
  sql: string | null,
  events: () => Promise<unknown[]>,
) {
  await dinnerUploaded();
  const brisbane = await groupId('Brisbane');
  // Built once the app has started: the events name Brisbane's members.
  otherPhoneUploads(brisbane, ...(await events()));
  await syncs();
  await waitFor(async () => expect(await kept('Brisbane')).toBeDefined());
  if (sql !== null) await appDatabase().run(sql, [PAYBACK]);
  return brisbane;
}

test('[SYNC-440.1] makes a stored repayment what its whole record holds at the start of a sync, with no network: its amount, on its row and in your net, with no event and no mark', async () => {
  const brisbane = await storedBesideRecord(
    'UPDATE repayments SET amountMinor = 5000 WHERE id = ?',
    async () => [await repaid(otherStamp(LATER), { amountMinor: 6000 })],
  );
  expect(await storedValues()).toEqual([
    { id: PAYBACK, amountMinor: 5000, date: '2026-10-30', trashed: false },
  ]);
  const record = await kept('Brisbane');
  const events = apiEventIds(brisbane);
  goOffline();

  await syncs();

  await waitFor(async () =>
    expect(await storedValues()).toEqual([
      { id: PAYBACK, amountMinor: 6000, date: '2026-10-30', trashed: false },
    ]),
  );
  await showGroup('Brisbane');
  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([ROW]));
  expect(balanceLines('Brisbane')).toEqual(["You're owed: $26.66"]);
  expect(await unsent()).toEqual([]);
  expect(await kept('Brisbane')).toEqual(record);
  await expectRepaymentsToReview('Brisbane', []);
  goOnline();
  await syncs();
  expect(await unsent()).toEqual([]);
  expect(apiEventIds(brisbane)).toEqual(events);
});

test('[SYNC-440.1] [GROUPS-175.3] moves a stored repayment to Deleted Expenses when its record says it is in the trash: in no net, with no dot on Group actions', async () => {
  await storedBesideRecord(
    'UPDATE repayments SET trashOrder = NULL WHERE id = ?',
    async () => [
      await repaid(otherStamp(LATER)),
      binned(otherStamp(LATER, 1), otherStamp(LATER)),
    ],
  );
  expect(await storedValues()).toEqual([
    { id: PAYBACK, amountMinor: 5000, date: '2026-10-30', trashed: false },
  ]);

  await syncs();

  await waitFor(async () =>
    expect((await storedValues()).map(({ trashed }) => trashed)).toEqual([
      true,
    ]),
  );
  await showGroup('Brisbane');
  expect(repaymentRowTitles('Brisbane')).toEqual([]);
  expect(balanceLines('Brisbane')).toEqual(OWE);
  expect(groupMenuBadged('Brisbane')).toBe(false);
  await showDeletedExpenses('Brisbane');
  await expectDeleted([ROW]);
});

test('[SYNC-440.1] takes every value of a whole record that differs from the stored repayment: its date, its amount and currency, who paid and who received', async () => {
  // The record is phone-b's: Blake paid Casey 60.00 on the 31st.
  await storedBesideRecord(null, async () => [
    await repaid(
      otherStamp(LATER),
      { amountMinor: 6000, payer: (await members('Brisbane')).Blake },
      PAYBACK,
      '2026-10-31',
    ),
  ]);
  const ids = await members('Brisbane');
  // The stored one is what this phone had recorded: Taylor paid Blake 5000 JPY on the 29th.
  await appDatabase().run(
    `UPDATE repayments SET amountMinor = 5000, currency = 'JPY', payer = ?, receiver = ?,
       date = '2026-10-29' WHERE id = ?`,
    [ids.Taylor, ids.Blake, PAYBACK],
  );
  const whole = async () =>
    (await storedWithTrashIn('Brisbane')).map(
      ({ id, date, amountMinor, currency, payer, receiver, trashed }) => ({
        id,
        date,
        amountMinor,
        currency,
        payer,
        receiver,
        trashed,
      }),
    );
  const record = await kept('Brisbane');
  goOffline();

  await syncs();

  await waitFor(async () =>
    expect(await whole()).toEqual([
      {
        id: PAYBACK,
        date: '2026-10-31',
        amountMinor: 6000,
        currency: 'USD',
        payer: ids.Blake,
        receiver: ids.Casey,
        trashed: false,
      },
    ]),
  );
  await showGroup('Brisbane');
  await waitFor(() =>
    expect(repaymentRowTitles('Brisbane')).toEqual(['Blake paid Casey']),
  );
  // Blake's repayment is none of yours: your net is Dinner's alone.
  expect(balanceLines('Brisbane')).toEqual(OWE);
  expect(await unsent()).toEqual([]);
  expect(await kept('Brisbane')).toEqual(record);
});

test("[SYNC-440.1] brings a stored repayment out of the trash when its record says it is not in it: back on the group's screen and in your net, and off Deleted Expenses", async () => {
  // phone-b recorded it, moved it to the trash and restored it.
  await storedBesideRecord(
    'UPDATE repayments SET trashOrder = 1 WHERE id = ?',
    async () => [
      await repaid(otherStamp(LATER)),
      binned(otherStamp(LATER, 1), otherStamp(LATER)),
      unbinned(otherStamp(LATER, 2), otherStamp(LATER, 1)),
    ],
  );
  expect((await storedValues()).map(({ trashed }) => trashed)).toEqual([true]);
  goOffline();

  await syncs();

  await waitFor(async () =>
    expect(await storedValues()).toEqual([
      { id: PAYBACK, amountMinor: 5000, date: '2026-10-30', trashed: false },
    ]),
  );
  await showGroup('Brisbane');
  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([ROW]));
  expect(balanceLines('Brisbane')).toEqual(OWED);
  await showDeletedExpenses('Brisbane');
  await expectDeleted([]);
  expect(await unsent()).toEqual([]);
});

test('[SYNC-440.1] takes the units a record has, and keeps the stored value of the ones it lacks: the amount of the record, the stored date', async () => {
  const brisbane = await storedBesideRecord(
    "UPDATE repayments SET amountMinor = 5000, date = '2026-10-29' WHERE id = ?",
    async () => [await repaid(otherStamp(LATER), { amountMinor: 6000 })],
  );
  // As the build from before left a record that never became whole: it holds the money alone.
  await appDatabase().run(
    `UPDATE sync_records SET record = json_remove(record, '$.units.date', '$.units.trashed')
     WHERE type = 'repayment' AND id = ?`,
    [PAYBACK],
  );
  expect(Object.keys((await unitsOf(PAYBACK)) ?? {})).toEqual(['money']);
  const events = apiEventIds(brisbane);
  goOffline();

  await syncs();

  await waitFor(async () =>
    expect(await storedValues()).toEqual([
      { id: PAYBACK, amountMinor: 6000, date: '2026-10-29', trashed: false },
    ]),
  );
  expect(await unsent()).toEqual([]);
  expect(apiEventIds(brisbane)).toEqual(events);
});

test('[SYNC-440.1] removes a stored repayment whose record says the group deleted it for good, and writes no event for it', async () => {
  // Nothing to set back yet: the stored repayment is put back whole below.
  const brisbane = await storedBesideRecord(null, async () => [
    await repaid(otherStamp(LATER)),
  ]);
  const [row] = await appDatabase().all<Record<string, unknown>>(
    'SELECT * FROM repayments WHERE id = ?',
    [PAYBACK],
  );
  otherPhoneUploads(brisbane, erased(otherStamp(LATER, 1)));
  await syncs();
  await waitFor(async () => expect(await storedValues()).toEqual([]));
  // The build from before kept the tombstone in the record and left the stored repayment.
  const columns = Object.keys(row);
  await appDatabase().run(
    `INSERT INTO repayments (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
    columns.map((column) => row[column] as string | number | null),
  );
  expect(await storedValues()).toHaveLength(1);
  const events = apiEventIds(brisbane);

  await syncs();

  await waitFor(async () => expect(await storedValues()).toEqual([]));
  await showGroup('Brisbane');
  expect(repaymentRowTitles('Brisbane')).toEqual([]);
  expect(balanceLines('Brisbane')).toEqual(OWE);
  expect(await unsent()).toEqual([]);
  expect(apiEventIds(brisbane)).toEqual(events);
});

test('[LEDGER-413.1] [SYNC-440.1] takes the Undo notice of a repayment away at once when the sync that starts removes the repayment by its record’s tombstone', async () => {
  const brisbane = await storedBesideRecord(null, async () => [
    await repaid(otherStamp(LATER)),
  ]);
  const [row] = await appDatabase().all<Record<string, unknown>>(
    'SELECT * FROM repayments WHERE id = ?',
    [PAYBACK],
  );
  otherPhoneUploads(brisbane, erased(otherStamp(LATER, 1)));
  await syncs();
  await waitFor(async () => expect(await storedValues()).toEqual([]));
  // The build from before kept the tombstone in the record and left the stored repayment,
  // which this build shows until a sync starts.
  const columns = Object.keys(row);
  await appDatabase().run(
    `INSERT INTO repayments (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
    columns.map((column) => row[column] as string | number | null),
  );
  goOffline();

  // The delete's own sync starts, and SYNC-440.1 removes the stored repayment at its start.
  await deleteRepayment('Brisbane', ROW);

  // The notice came up (LEDGER-378.1).
  expect(announcements()).toContain(
    'Repayment deleted from Brisbane. Undo available.',
  );
  await waitFor(async () => expect(await storedValues()).toEqual([]));
  expect(noticeShown()).toBe(false);
});

/** When the phone last wrote the repayment (LEDGER-350.3): what Recently Edited sorts it by. */
async function lastChanged(id = PAYBACK) {
  const [row] = await appDatabase().all<{ changedAt: number | null }>(
    'SELECT changedAt FROM repayments WHERE id = ?',
    [id],
  );
  return row?.changedAt;
}

test.each([
  [
    'the latest stamp among the units of its record, when that is later than the time it held',
    LATER - 60_000,
    LATER + 30_000,
  ],
  [
    'the latest stamp among the units of its record, when the time it held lies between their stamps',
    LATER + 15_000,
    LATER + 30_000,
  ],
  [
    'the time it held, when that is later than every unit of its record',
    LATER + 60_000,
    LATER + 60_000,
  ],
])(
  '[SYNC-440.1] a stored repayment that takes the values of its record was last changed at %s',
  async (_what, held, after) => {
    // The record is phone-b's 60.00 at LATER, its date then changed at LATER+30000: the
    // money and whether it is in the trash are stamped LATER, the date LATER+30000.
    await storedBesideRecord(
      `UPDATE repayments SET amountMinor = 5000, changedAt = ${held} WHERE id = ?`,
      async () => [
        await repaid(otherStamp(LATER), { amountMinor: 6000 }),
        repaymentEvent(
          PAYBACK,
          otherStamp(LATER + 30_000),
          { date: '2026-10-31' },
          { date: otherStamp(LATER) },
        ),
      ],
    );
    expect(await lastChanged()).toBe(held);
    goOffline();

    await syncs();

    await waitFor(async () =>
      expect(
        (await storedValues()).map(({ amountMinor, date }) => ({
          amountMinor,
          date,
        })),
      ).toEqual([{ amountMinor: 6000, date: '2026-10-31' }]),
    );
    expect(await lastChanged()).toBe(after);
  },
);

test('[SYNC-440.1] leaves the time a stored repayment was last changed when it holds what its record holds already', async () => {
  await storedBesideRecord(
    `UPDATE repayments SET changedAt = ${LATER - 60_000} WHERE id = ?`,
    async () => [await repaid(otherStamp(LATER))],
  );
  const before = await storedValues();
  goOffline();

  await syncs();
  await showGroup('Brisbane');

  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([ROW]));
  expect(await storedValues()).toEqual(before);
  expect(await lastChanged()).toBe(LATER - 60_000);
});

test('[GROUPS-175.3] [SYNC-440.1] a repayment another phone moved to the trash, applied by this build and not seen yet, keeps the dot on Group actions through the syncs that start after', async () => {
  // Nothing is set back: the stored repayment is in the trash as its record says, unseen.
  await storedBesideRecord(null, async () => [
    await repaid(otherStamp(LATER)),
    binned(otherStamp(LATER, 1), otherStamp(LATER)),
  ]);
  await waitFor(async () =>
    expect((await storedValues()).map(({ trashed }) => trashed)).toEqual([
      true,
    ]),
  );
  await showGroup('Brisbane');
  await waitFor(() => expect(groupMenuBadged('Brisbane')).toBe(true));

  await syncs();
  goOffline();
  await syncs();

  await showGroup('Brisbane');
  expect(groupMenuBadged('Brisbane')).toBe(true);
  // Seen once Deleted Expenses lists it.
  await showDeletedExpenses('Brisbane');
  await expectDeleted([ROW]);
});

// A repayment whose event would be over 65,536 bytes: only an edited export file brings
// one, with a payer or receiver ID that long and no record (SYNC-439.3)

const LONG_ID = 'a'.repeat(70_000);

/**
 * Dinner is uploaded. With no network, Brisbane stores two repayments with no record and
 * no event: first 20.00 to Casey whose payer is an ID of 70,000 characters, then 50.00
 * that you paid Casey. Gives both, the long one first.
 */
async function storedWithALongId() {
  await dinnerUploaded();
  goOffline();
  await recordRepayment('Brisbane', { to: 'Casey', amount: '20.00' });
  const [long] = await storedIn('Brisbane');
  await recordRepayment('Brisbane', { to: 'Casey', amount: '50.00' });
  const plain = (await storedIn('Brisbane')).find(({ id }) => id !== long.id)!;
  for (const { id } of [long, plain]) await asRecordedBeforeSync(id);
  await appDatabase().run('UPDATE repayments SET payer = ? WHERE id = ?', [
    LONG_ID,
    long.id,
  ]);
  expect(await unsent()).toEqual([]);
  return { long, plain };
}

test('[SYNC-439.3] [SYNC-427.3] writes no event for a repayment whose event would be too large, shows no alert, and still writes and uploads the first event of the others, once', async () => {
  const { long, plain } = await storedWithALongId();
  const brisbane = await groupId('Brisbane');
  const uploadedBefore = apiEventIds(brisbane);
  const shown = alertsShown().length;
  const before = await storedValues();
  goOnline();

  await syncs();
  await expectAllUploaded();

  await waitFor(() =>
    expect(apiEventIds(brisbane)).toHaveLength(uploadedBefore.length + 1),
  );
  expect(Object.keys((await unitsOf(plain.id)) ?? {}).sort()).toEqual([
    'date',
    'money',
    'trashed',
  ]);
  expect(await unitsOf(long.id)).toBeUndefined();
  expect(await storedValues()).toEqual(before);
  expect(alertsShown()).toHaveLength(shown);
  const uploaded = apiEventIds(brisbane);

  await syncs();

  expect(await unsent()).toEqual([]);
  expect(apiEventIds(brisbane)).toEqual(uploaded);
  expect(await unitsOf(long.id)).toBeUndefined();
  expect(await storedValues()).toEqual(before);
  // It is still this group's repayment on this phone: its row shows the ID.
  await showGroup('Brisbane');
  await waitFor(() =>
    expect(repaymentRowTitles('Brisbane')).toEqual([
      ROW,
      `${LONG_ID} paid Casey`,
    ]),
  );
});

test('[LEDGER-348.1] [SYNC-27.3] does not save a change of a repayment whose event would be too large: it says the repayment could not be saved, and Edit Repayment stays open', async () => {
  const { long } = await storedWithALongId();
  const before = await storedValues();
  await pushEditRepayment(long.id);
  await fillRepayment({ amount: '30' });
  const shown = alertsShown().length;

  await pressInRepayment('Save');

  expect(alertsShown().slice(shown)).toEqual([SAVE_FAILED]);
  expect(isRepaymentFormOpen()).toBe(true);
  expect(await storedValues()).toEqual(before);
  expect(await unsent()).toEqual([]);
});

test('[SYNC-439.3] writes no event either for a repayment whose own ID makes its event too large, and still writes and uploads the first event of the other', async () => {
  await dinnerUploaded();
  const brisbane = await groupId('Brisbane');
  goOffline();
  await recordRepayment('Brisbane', { to: 'Casey', amount: '20.00' });
  const [recorded] = await storedIn('Brisbane');
  await recordRepayment('Brisbane', { to: 'Casey', amount: '50.00' });
  const plain = (await storedIn('Brisbane')).find(
    ({ id }) => id !== recorded.id,
  )!;
  for (const { id } of [recorded, plain]) await asRecordedBeforeSync(id);
  await appDatabase().run('UPDATE repayments SET id = ? WHERE id = ?', [
    LONG_ID,
    recorded.id,
  ]);
  const before = await storedValues();
  const uploaded = apiEventIds(brisbane);
  const shown = alertsShown().length;
  goOnline();

  await syncs();
  await expectAllUploaded();

  await waitFor(() =>
    expect(apiEventIds(brisbane)).toHaveLength(uploaded.length + 1),
  );
  expect(Object.keys((await unitsOf(plain.id)) ?? {}).sort()).toEqual([
    'date',
    'money',
    'trashed',
  ]);
  expect(await unitsOf(LONG_ID)).toBeUndefined();
  expect(await storedValues()).toEqual(before);
  expect(alertsShown()).toHaveLength(shown);
});
