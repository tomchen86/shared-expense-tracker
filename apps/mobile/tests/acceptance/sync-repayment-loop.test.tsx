import { waitFor } from '@testing-library/react-native';
import { balanceLines, showGroup } from './group-balances-app';
import { goBackFrom, textsOn } from './group-details-app';
import { inTreeOrder, nameOf, restart } from './ledger-expense-app';
import { drawnTexts, linesIn } from './ledger-expense-list-app';
import { addGroupExpense } from './ledger-group-expense-app';
import { leaveAndComeBack } from './ledger-list-period-app';
import {
  REPAYMENT,
  deleteRepayment,
  deletedRepaymentRows,
  editRepayment,
  openRepayment,
  recordRepayment,
  repaymentRowOn,
  repaymentRowTitles,
  restoreRepayment,
} from './ledger-repayment-app';
import {
  DELETED_EXPENSES,
  expectDeleted,
  groupMenuBadged,
  pressUndo,
  showDeletedExpenses,
} from './ledger-trash-app';
import {
  apiIsAhead,
  goOffline,
  goOnline,
  mistakes,
  removeWorld,
  resetWorld,
} from './sharing-app';
import { syncs } from './sharing-decision-app';
import { iconsIn } from './shell-actions-app';
import {
  LATER,
  MINUTE,
  START,
  YOU,
  eachTestGetsAPhone,
  groupId,
  inStampOrder,
  members,
  setClock,
  unsent,
} from './sync-app';
import {
  OWE,
  OWED,
  PAYBACK,
  ROW,
  BLOCK_90_60,
  asReceivedBeforeSync,
  asRecordedBeforeSync,
  binned,
  erased,
  expectRepaymentsToReview,
  kept,
  paid,
  repaid,
  repaymentBlock,
  repaymentEvent,
  storedIn,
  storedWithTrashIn,
} from './sync-repayment-app';
import {
  apiDropsThisPhone,
  apiEventIds,
  holdAnswers,
  otherPhoneUploads,
  otherStamp,
  releaseAnswers,
  setBuiltApiUrl,
  startEventApi,
  startSynced,
} from './sync-screens-app';
import {
  CLOCK_ICON,
  NOT_SENT,
  hasClock,
  startHolding,
} from './sync-status-app';

// Runs on iOS. Each test starts the whole app as the sync screen tests do (sync-screens-app):
// Taylor is your name, Brisbane is a shared ledger of Taylor, Casey and Blake, Tokyo with
// Dana is not shared, and the phone syncs with an event API a test can take offline or hold
// back. The tests read the rows of repayments whose events are not uploaded, and what the
// start of a sync does with repayments a build from before repayments synced left behind.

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

eachTestGetsAPhone('sync-repayment-loop-');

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

const WITH_TOKYO = { Brisbane: ['Casey', 'Blake'], Tokyo: ['Dana'] };

/** Waits until the phone has no unsent event left. */
const expectAllUploaded = () =>
  waitFor(async () => expect(await unsent()).toEqual([]));

/** Brisbane has Dinner, 100.01 that Casey pays, split between Blake, Taylor and Casey, and its event is uploaded. */
async function dinnerUploaded(groups = WITH_TOKYO) {
  const app = await startSynced(groups);
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Dinner',
    payer: 'Casey',
    sharers: ['Blake', YOU, 'Casey'],
  });
  await expectAllUploaded();
  return app;
}

/** Records in Brisbane that you paid Casey 50.00. Ends on Brisbane's screen. */
const repay = () =>
  recordRepayment('Brisbane', { to: 'Casey', amount: '50.00' });

/** Brisbane's row of the repayment that you paid Casey. */
const row = () => repaymentRowOn('Brisbane', ROW);

/** Dinner is uploaded and, with no network, you record that you paid Casey 50.00. */
async function repaymentUnsent() {
  const app = await dinnerUploaded();
  goOffline();
  await repay();
  return app;
}

/** The same, and the repayment's event is uploaded. */
async function repaymentUploaded() {
  const app = await dinnerUploaded();
  await repay();
  await expectAllUploaded();
  await waitFor(() => expect(hasClock(row())).toBe(false));
  return app;
}

// The clock on the row of a repayment that is not uploaded

test('[LEDGER-388.1] draws a clock between who paid whom and the amount on the row of a repayment that is not uploaded, and reads Not sent yet after the date', async () => {
  await repaymentUnsent();

  await waitFor(() => expect(hasClock(row())).toBe(true));

  expect(linesIn(row())).toEqual([ROW, '$50.00', 'Repayment']);
  expect(nameOf(row())).toBe(
    `${ROW}, $50.00, Repayment, Oct 30, 2026, ${NOT_SENT}`,
  );
  const clock = iconsIn(row(), 'ios').find(
    ({ name }) => name === CLOCK_ICON.ios,
  )!;
  expect(
    inTreeOrder(
      drawnTexts(row(), ROW)[0],
      clock.view,
      drawnTexts(row(), '$50.00')[0],
    ),
  ).toBe(true);
});

test('[LEDGER-388.1] takes the clock away once the upload is confirmed, on the screen that is open', async () => {
  await dinnerUploaded();
  holdAnswers('POST');

  await repay();

  await waitFor(() => expect(hasClock(row())).toBe(true));

  await releaseAnswers();
  await expectAllUploaded();

  await waitFor(() => expect(hasClock(row())).toBe(false));
  expect(nameOf(row())).toBe(`${ROW}, $50.00, Repayment, Oct 30, 2026`);
});

test('[LEDGER-388.1] draws the clock again after a change of an uploaded repayment that is not uploaded, and on its row in Deleted Expenses once it is deleted', async () => {
  await repaymentUploaded();
  goOffline();

  await editRepayment('Brisbane', ROW, { amount: '60.00' });
  await goBackFrom(REPAYMENT);

  await waitFor(() => expect(hasClock(row())).toBe(true));

  await deleteRepayment('Brisbane', ROW);
  await showDeletedExpenses('Brisbane');

  await expectDeleted([ROW]);
  const [deleted] = deletedRepaymentRows();
  expect(hasClock(deleted)).toBe(true);
  expect(nameOf(deleted)).toContain(NOT_SENT);
});

test('[LEDGER-388.1] still draws the clock after a restart', async () => {
  const app = await repaymentUnsent();

  await restart(app);
  await showGroup('Brisbane');

  await waitFor(() => expect(hasClock(row())).toBe(true));
});

test('[LEDGER-388.1] draws no clock on a repayment another phone recorded, nor on one of a group that is not shared', async () => {
  await dinnerUploaded();
  await addGroupExpense({
    group: 'Tokyo',
    title: 'Ramen',
    payer: 'Dana',
    sharers: [YOU, 'Dana'],
  });
  goOffline();
  await recordRepayment('Tokyo', { to: 'Dana', amount: '5' });
  await goBackFrom('Tokyo');
  goOnline();
  otherPhoneUploads(await groupId('Brisbane'), await repaid(otherStamp(LATER)));

  await syncs();

  await showGroup('Brisbane');
  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([ROW]));
  expect(hasClock(row())).toBe(false);
  expect(nameOf(row())).not.toContain(NOT_SENT);
  await goBackFrom('Brisbane');
  await showGroup('Tokyo');
  await waitFor(() =>
    expect(repaymentRowTitles('Tokyo')).toEqual(['You paid Dana']),
  );
  expect(hasClock(repaymentRowOn('Tokyo', 'You paid Dana'))).toBe(false);
});

test('[LEDGER-388.1] draws no clock in a build that names no API, where the event of a new repayment stays unsent for good', async () => {
  await dinnerUploaded();
  setBuiltApiUrl(undefined);

  await repay();

  expect(await unsent()).toHaveLength(1);
  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([ROW]));
  expect(hasClock(row())).toBe(false);
  expect(nameOf(row())).not.toContain(NOT_SENT);
});

test('[LEDGER-388.1] draws no clock on a repayment of a read-only copy whose event was never sent', async () => {
  await repaymentUnsent();
  await waitFor(() => expect(hasClock(row())).toBe(true));
  goOnline();
  apiDropsThisPhone(await groupId('Brisbane'));

  await leaveAndComeBack();
  await showGroup('Brisbane');

  await waitFor(() =>
    expect(textsOn('Brisbane')).toContain(
      '1 change made on this phone was never sent to the group.',
    ),
  );
  expect(hasClock(row())).toBe(false);
  expect(nameOf(row())).not.toContain(NOT_SENT);
});

// The start of a sync

/** The record units of the repayment `id` in the snapshot the phone would make of Brisbane now. */
const unitsOf = async (id: string) =>
  (await kept('Brisbane', id))?.units as
    Record<string, { value: unknown; stamp: unknown }> | undefined;

test('[SYNC-427.2] writes nothing for the repayments a build from before repayments synced stored while no download succeeds; once one has, writes the first event of each in the order they were recorded, the one in the trash in the trash, and uploads them once; and leaves a group that is not shared alone', async () => {
  await dinnerUploaded();
  const brisbane = await groupId('Brisbane');
  await addGroupExpense({
    group: 'Tokyo',
    title: 'Ramen',
    payer: 'Dana',
    sharers: [YOU, 'Dana'],
  });
  goOffline();
  await recordRepayment('Brisbane', { to: 'Casey', amount: '20.00' });
  const [first] = await storedIn('Brisbane');
  await recordRepayment('Brisbane', {
    from: 'Blake',
    to: 'Casey',
    amount: '10.00',
  });
  const second = (await storedIn('Brisbane')).find(
    ({ id }) => id !== first.id,
  )!;
  await deleteRepayment('Brisbane', 'Blake paid Casey');
  await goBackFrom('Brisbane');
  await recordRepayment('Tokyo', { to: 'Dana', amount: '5' });
  await goBackFrom('Tokyo');
  for (const { id } of [first, second]) await asRecordedBeforeSync(id);
  expect(await unsent()).toEqual([]);
  const before = await storedIn('Brisbane');
  const uploadedBefore = apiEventIds(brisbane);

  // With no network the download fails: the sync writes nothing, and they keep no record.
  await syncs();

  expect(await unsent()).toEqual([]);
  expect(await unitsOf(first.id)).toBeUndefined();
  expect(await unitsOf(second.id)).toBeUndefined();
  await showGroup('Brisbane');
  expect(hasClock(row())).toBe(false);

  goOnline();
  await syncs();
  await expectAllUploaded();

  const uploaded = apiEventIds(brisbane);
  expect(uploaded).toHaveLength(uploadedBefore.length + 2);
  const one = await unitsOf(first.id);
  const two = await unitsOf(second.id);
  expect(one).toEqual({
    date: { value: '2026-10-30', stamp: expect.anything() },
    money: {
      value: expect.objectContaining({ amountMinor: 2000 }),
      stamp: one?.date.stamp,
    },
    trashed: { value: false, stamp: one?.date.stamp },
  });
  expect(two).toEqual({
    date: { value: '2026-10-30', stamp: expect.anything() },
    money: {
      value: expect.objectContaining({
        amountMinor: 1000,
        payer: second.payer,
      }),
      stamp: two?.date.stamp,
    },
    trashed: { value: true, stamp: two?.date.stamp },
  });
  expect(inStampOrder([one?.date.stamp, two?.date.stamp] as never)).toBe(true);
  expect(await storedIn('Brisbane')).toEqual(before);

  await syncs();

  expect(await unsent()).toEqual([]);
  expect(apiEventIds(brisbane)).toEqual(uploaded);
  expect(await storedIn('Brisbane')).toEqual(before);
});

// A repayment with no record that is changed before a download: the change writes only the
// unit it changed, with no base (SYNC-422.1, SYNC-423.1), and the sync writes the units the
// record still lacks once it has downloaded (SYNC-427.2).

/** Dinner is uploaded; with no network, Brisbane stores that you paid Casey 50.00, with no record and no event. Gives the stored repayment. */
async function storedWithNoRecord(inTrash = false) {
  await dinnerUploaded();
  goOffline();
  await repay();
  if (inTrash) await deleteRepayment('Brisbane', ROW);
  const [stored] = await storedIn('Brisbane');
  await asRecordedBeforeSync(stored.id);
  expect(await unsent()).toEqual([]);
  expect(await unitsOf(stored.id)).toBeUndefined();
  return stored;
}

/** The contents of the events the phone has not sent, oldest first. */
const waiting = async () => (await unsent()).map(({ content }) => content);

/** An event of the repayment `id` with these units and no others, none with a base. */
const eventWith = (id: string, units: Record<string, unknown>) => ({
  version: 1,
  stamp: expect.anything(),
  type: 'repayment',
  id,
  units: Object.fromEntries(
    Object.entries(units).map(([unit, value]) => [unit, { value }]),
  ),
});

/**
 * With a network again, syncs until nothing waits. Expects that the API then has two events
 * more than `before`, the change's and the rest's, that the record of the repayment `id` then has its three
 * units, `early` with the stamp the change gave them and the others with one later stamp,
 * and that another sync writes nothing.
 */
async function expectTheRestAfterDownload(
  id: string,
  before: string[],
  early: string[],
) {
  const brisbane = await groupId('Brisbane');
  const changed = await unitsOf(id);
  expect(Object.keys(changed ?? {}).sort()).toEqual([...early].sort());

  goOnline();
  await syncs();
  await expectAllUploaded();

  const uploaded = apiEventIds(brisbane);
  expect(uploaded).toHaveLength(before.length + 2);
  const units = await unitsOf(id);
  expect(Object.keys(units ?? {}).sort()).toEqual(['date', 'money', 'trashed']);
  const late = ['date', 'money', 'trashed'].filter(
    (unit) => !early.includes(unit),
  );
  for (const unit of early) expect(units?.[unit]).toEqual(changed?.[unit]);
  for (const unit of late) {
    expect(units?.[unit].stamp).toEqual(units?.[late[0]].stamp);
    expect(
      inStampOrder([units?.[early[0]].stamp, units?.[unit].stamp] as never),
    ).toBe(true);
    expect(units?.[unit].stamp).not.toEqual(units?.[early[0]].stamp);
  }

  await syncs();

  expect(await unsent()).toEqual([]);
  expect(apiEventIds(brisbane)).toEqual(uploaded);
  return units!;
}

test('[SYNC-427.2] [SYNC-423.1] writes only that it is in the trash, with no base, when a repayment with no record is deleted before a download, and only the date and the money after the download', async () => {
  const { id } = await storedWithNoRecord();
  const before = apiEventIds(await groupId('Brisbane'));

  await deleteRepayment('Brisbane', ROW);

  expect(await waiting()).toEqual([eventWith(id, { trashed: true })]);
  expect((await storedIn('Brisbane')).map((each) => each.id)).toEqual([id]);
  await showDeletedExpenses('Brisbane');
  await waitFor(() => expect(deletedRepaymentRows()).toHaveLength(1));
  await goBackFrom(DELETED_EXPENSES);

  const units = await expectTheRestAfterDownload(id, before, ['trashed']);

  expect(units).toMatchObject({
    date: { value: '2026-10-30' },
    money: { value: await paid() },
    trashed: { value: true },
  });
  expect(await storedWithTrashIn('Brisbane')).toEqual([
    expect.objectContaining({ id, amountMinor: 5000, trashed: true }),
  ]);
});

test('[SYNC-423.1] writes the Undo of that delete on top of the delete, while the repayment still has no other unit', async () => {
  const { id } = await storedWithNoRecord();

  await deleteRepayment('Brisbane', ROW);
  expect(await waiting()).toEqual([eventWith(id, { trashed: true })]);
  const [deleted] = await unsent();
  await pressUndo('repayment');

  expect(await waiting()).toEqual([
    eventWith(id, { trashed: true }),
    {
      version: 1,
      stamp: expect.anything(),
      type: 'repayment',
      id,
      units: {
        trashed: {
          value: false,
          base: (deleted.content as { stamp: unknown }).stamp,
        },
      },
    },
  ]);
  expect(Object.keys((await unitsOf(id)) ?? {})).toEqual(['trashed']);
  await showGroup('Brisbane');
  await waitFor(() => expect(balanceLines('Brisbane')).toEqual(OWED));
});

test('[SYNC-427.2] [SYNC-422.1] writes only the money, with no base, when the amount of a repayment with no record is changed before a download: it stays on the screen and in your net, and the date and that it is not in the trash are written after the download', async () => {
  const { id } = await storedWithNoRecord();
  const before = apiEventIds(await groupId('Brisbane'));

  await editRepayment('Brisbane', ROW, { amount: '60.00' });
  await goBackFrom(REPAYMENT);

  expect(await waiting()).toEqual([
    eventWith(id, { money: await paid({ amountMinor: 6000 }) }),
  ]);
  // Its record lacks two units, and it is still the group's repayment (SYNC-389.3).
  await waitFor(() => expect(linesIn(row())).toContain('$60.00'));
  expect(balanceLines('Brisbane')).toEqual(["You're owed: $26.66"]);

  const units = await expectTheRestAfterDownload(id, before, ['money']);

  expect(units).toMatchObject({
    date: { value: '2026-10-30' },
    money: { value: await paid({ amountMinor: 6000 }) },
    trashed: { value: false },
  });
  // The amount is this phone's own change, and nothing replaced it.
  await expectRepaymentsToReview('Brisbane', []);
});

test('[SYNC-427.2] [SYNC-423.1] writes only that it is out of the trash, with no base, when a repayment with no record is restored before a download, and only the date and the money after the download', async () => {
  const { id } = await storedWithNoRecord(true);
  const before = apiEventIds(await groupId('Brisbane'));

  await restoreRepayment('Brisbane', ROW);

  expect(await waiting()).toEqual([eventWith(id, { trashed: false })]);
  await waitFor(() => expect(balanceLines('Brisbane')).toEqual(OWED));

  const units = await expectTheRestAfterDownload(id, before, ['trashed']);

  expect(units).toMatchObject({
    money: { value: await paid() },
    trashed: { value: false },
  });
});

test('[SYNC-427.2] [SYNC-422.1] writes nothing more after the download for a repayment whose date was changed before it, when the download brings its other units: the date stays, and the amount and the delete are the other phone’s', async () => {
  const { id } = await storedWithNoRecord();
  const brisbane = await groupId('Brisbane');
  // The API has the repayment's events, as after this phone went back to older local data:
  // its first event, and the other phone's change of the amount and delete of it.
  otherPhoneUploads(
    brisbane,
    await repaid(otherStamp(START), {}, id),
    repaymentEvent(id, otherStamp(START, 1), {
      money: await paid({ amountMinor: 6000 }),
      trashed: true,
    }),
  );
  const before = apiEventIds(brisbane);

  await editRepayment('Brisbane', ROW, { date: '2026-10-29' });
  await goBackFrom(REPAYMENT);

  expect(await waiting()).toEqual([eventWith(id, { date: '2026-10-29' })]);

  goOnline();
  await syncs();
  await expectAllUploaded();
  await syncs();

  expect(apiEventIds(brisbane)).toHaveLength(before.length + 1);
  const units = await unitsOf(id);
  expect(units).toMatchObject({
    date: { value: '2026-10-29' },
    money: {
      value: await paid({ amountMinor: 6000 }),
      stamp: otherStamp(START, 1),
    },
    trashed: { value: true, stamp: otherStamp(START, 1) },
  });
  expect(await storedWithTrashIn('Brisbane')).toEqual([
    expect.objectContaining({
      id,
      date: '2026-10-29',
      amountMinor: 6000,
      trashed: true,
    }),
  ]);
  await showGroup('Brisbane');
  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([]));
  expect(balanceLines('Brisbane')).toEqual(OWE);
});

test('[SYNC-389.3] [SYNC-427.2] keeps a repayment with no record on the screen when a download brings only its amount: it takes that amount, keeps its date, and the sync writes only the date and that it is not in the trash', async () => {
  const { id } = await storedWithNoRecord();
  const brisbane = await groupId('Brisbane');
  otherPhoneUploads(
    brisbane,
    repaymentEvent(id, otherStamp(LATER), {
      money: await paid({ amountMinor: 6000 }),
    }),
  );
  const before = apiEventIds(brisbane);

  goOnline();
  await syncs();
  await expectAllUploaded();

  expect(apiEventIds(brisbane)).toHaveLength(before.length + 1);
  const units = await unitsOf(id);
  expect(units).toMatchObject({
    date: { value: '2026-10-30' },
    money: {
      value: await paid({ amountMinor: 6000 }),
      stamp: otherStamp(LATER),
    },
    trashed: { value: false },
  });
  expect(units?.date.stamp).toEqual(units?.trashed.stamp);
  expect(units?.date.stamp).not.toEqual(otherStamp(LATER));
  expect(await storedIn('Brisbane')).toEqual([
    expect.objectContaining({ id, date: '2026-10-30', amountMinor: 6000 }),
  ]);
  await showGroup('Brisbane');
  await waitFor(() => expect(linesIn(row())).toContain('$60.00'));
  expect(balanceLines('Brisbane')).toEqual(["You're owed: $26.66"]);
  // The amount is the other phone's: this phone made no change of its own to mark.
  await expectRepaymentsToReview('Brisbane', []);
});

test('[SYNC-389.3] [SYNC-427.2] has stored that merge before the upload is answered: the downloaded amount and its own date, with only the date and that it is not in the trash waiting', async () => {
  const { id } = await storedWithNoRecord();
  const brisbane = await groupId('Brisbane');
  const ids = await members('Brisbane');
  otherPhoneUploads(
    brisbane,
    repaymentEvent(id, otherStamp(LATER), {
      money: await paid({ amountMinor: 6000 }),
    }),
  );
  const before = apiEventIds(brisbane);
  // The upload reaches the API and its answer never comes, so no download follows it.
  holdAnswers('POST');

  goOnline();
  await syncs();
  await waitFor(() =>
    expect(apiEventIds(brisbane)).toHaveLength(before.length + 1),
  );

  expect(await waiting()).toEqual([
    eventWith(id, { date: '2026-10-30', trashed: false }),
  ]);
  expect(await storedWithTrashIn('Brisbane')).toEqual([
    expect.objectContaining({
      id,
      date: '2026-10-30',
      amountMinor: 6000,
      currency: 'USD',
      payer: ids.Taylor,
      receiver: ids.Casey,
      trashed: false,
    }),
  ]);
  await showGroup('Brisbane');
  await waitFor(() => expect(linesIn(row())).toContain('$60.00'));
  expect(balanceLines('Brisbane')).toEqual(["You're owed: $26.66"]);

  await releaseAnswers();
  await expectAllUploaded();
});

test('[SYNC-427.2] stores the repayments a build from before repayments synced had received, at the start of a sync: the complete one alone, with its row and in your net, and writes no event for it', async () => {
  await dinnerUploaded();
  const brisbane = await groupId('Brisbane');
  const half = 'b0000000-0000-4000-8000-0000000000a2';
  const gone = 'b0000000-0000-4000-8000-0000000000a3';
  otherPhoneUploads(
    brisbane,
    await repaid(otherStamp(LATER)),
    // One whose units never became complete, and one deleted for good.
    repaymentEvent(half, otherStamp(LATER, 1), { money: await paid() }),
    await repaid(otherStamp(LATER, 2), {}, gone),
    erased(otherStamp(LATER, 3), gone),
  );
  await syncs();
  await asReceivedBeforeSync('Brisbane');
  const record = await kept('Brisbane');
  expect(record).toBeDefined();
  const events = apiEventIds(brisbane);

  await syncs();

  expect((await storedIn('Brisbane')).map(({ id }) => id)).toEqual([PAYBACK]);
  await showGroup('Brisbane');
  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([ROW]));
  expect(balanceLines('Brisbane')).toEqual(OWED);
  expect(await unsent()).toEqual([]);
  expect(apiEventIds(brisbane)).toEqual(events);
  expect(await kept('Brisbane')).toEqual(record);
});

test('[SYNC-427.2] [GROUPS-175.3] stores one that was received in the trash in Deleted Expenses, counted in no net and with no dot on Group actions', async () => {
  await dinnerUploaded();
  otherPhoneUploads(
    await groupId('Brisbane'),
    await repaid(otherStamp(LATER)),
    binned(otherStamp(LATER, 1), otherStamp(LATER)),
  );
  await syncs();
  await asReceivedBeforeSync('Brisbane');

  await syncs();

  await showGroup('Brisbane');
  expect(repaymentRowTitles('Brisbane')).toEqual([]);
  expect(balanceLines('Brisbane')).toEqual(OWE);
  expect(groupMenuBadged('Brisbane')).toBe(false);
  await showDeletedExpenses('Brisbane');
  await expectDeleted([ROW]);
});

// The stamp of the phone's own change of the money

test("[SYNC-424.1] compares a downloaded event with the stamp a check gave this phone's change of a repayment's amount, not with the one it was written under", async () => {
  await dinnerUploaded();
  const brisbane = await groupId('Brisbane');
  // Offline, so that the stamp of the event can be read before it is uploaded.
  goOffline();
  await repay();
  const [recorded] = await unsent();
  expect(recorded?.content).toMatchObject({ type: 'repayment' });
  goOnline();
  await leaveAndComeBack();
  await expectAllUploaded();
  // Another phone makes it 90.00 half a minute from now, having seen it as it was recorded.
  otherPhoneUploads(
    brisbane,
    repaymentEvent(
      recorded.content.id,
      otherStamp(Date.now() + 30_000),
      { money: await paid({ amountMinor: 9000 }) },
      { money: recorded.content.stamp },
    ),
  );
  // The phone's clock runs an hour ahead of the API's when you change the amount, so the
  // event is stamped an hour ahead: later than the other phone's until the check replaces it.
  setClock(Date.now() + 60 * MINUTE);
  apiIsAhead(-60 * MINUTE);

  await editRepayment('Brisbane', ROW, { amount: '60.00' });
  await goBackFrom(REPAYMENT);
  await expectAllUploaded();

  await waitFor(async () =>
    expect(await storedIn('Brisbane')).toEqual([
      expect.objectContaining({ amountMinor: 9000 }),
    ]),
  );
  await expectRepaymentsToReview('Brisbane', [ROW]);
  await openRepayment('Brisbane', ROW);
  await waitFor(() => expect(repaymentBlock()).toEqual(BLOCK_90_60));
});
