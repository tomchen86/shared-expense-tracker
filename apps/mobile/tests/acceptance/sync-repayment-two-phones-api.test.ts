import {
  MINUTE,
  NOW,
  T,
  addExpense,
  apiDatabaseHolds,
  asRecordedBeforeSync,
  changeRepayment,
  copyOfData,
  countedSize,
  failingAtWrite,
  goOffline,
  goOnline,
  mark,
  memberIds,
  netsOf,
  noAnswerTo,
  randomId,
  randomKey,
  refusals,
  repay,
  repaymentsOf,
  requestHolds,
  restoreData,
  restoreRepayment,
  saveKey,
  sent,
  setApiTime,
  setClock,
  setEpoch,
  stampOf,
  storedContents,
  storedEvents,
  sync,
  syncedRepaymentsOf,
  trashRepayment,
  trySync,
  twoPhones,
  unsent,
  uploadAs,
  uploads,
  type Phone,
} from './sync-loop-app';
import {
  endSnapshotWorld,
  sentSnapshot,
  startSnapshotWorld,
  takeSnapshot,
} from './sync-snapshot-app';

// Runs in Node against the real API (sync-loop-app): Taylor's and Casey's phones are member
// devices of Brisbane, which has Dinner, 100.01 USD that Casey paid, split between Blake,
// Taylor and Casey. Each phone records and changes repayments as its screens do, and the
// phones sync with the app's own sync. What a phone holds is read through what its
// capabilities export: its repayments, and each member's net as Balances works it out.

jest.mock(
  'expo-secure-store',
  () =>
    jest
      .requireActual<typeof import('./sync-loop-app')>('./sync-loop-app')
      .secureStoreOfStartingPhone(),
  { virtual: true },
);

jest.mock(
  'expo-crypto',
  () =>
    jest.requireActual<typeof import('./sync-loop-app')>('./sync-loop-app')
      .randomSource,
  { virtual: true },
);

jest.mock('../../src/storage/expo', () => ({}));
jest.mock('../../src/storage/expo-files', () => ({}));

beforeEach(startSnapshotWorld);
afterEach(endSnapshotWorld);

/** Syncs the phones in turn, twice each: enough for both to hold every event of the two. */
async function syncBoth(first: Phone, second: Phone) {
  await sync(first);
  await sync(second);
  await sync(first);
  await sync(second);
}

/** Two phones that both hold Brisbane and Dinner, and have synced. */
async function start() {
  const setup = await twoPhones({ expenses: ['Dinner'] });
  await syncBoth(setup.a, setup.b);
  return setup;
}

/** The ID of the only repayment the phone stores for Brisbane. */
async function onlyRepayment(phone: Phone) {
  const all = await phone.repayments.listRepayments(
    phone.database,
    phone.brisbane,
  );
  expect(all).toHaveLength(1);
  return all[0].id;
}

test('[SYNC-428.1] [SYNC-421.1] a repayment recorded on one phone is the same repayment on the other once both have synced, and both work out the same nets', async () => {
  const { a, b, brisbane } = await start();
  const ids = await memberIds(a);

  await repay(a, 'Taylor', 'Casey', 5000);
  await sync(a);
  await sync(b);

  const recorded = await a.repayments.listRepayments(a.database, brisbane);
  expect(recorded).toEqual([
    expect.objectContaining({
      spaceId: brisbane,
      date: '2026-10-30',
      amountMinor: 5000,
      currency: 'USD',
      payer: ids.Taylor,
      receiver: ids.Casey,
    }),
  ]);
  expect(await b.repayments.listRepayments(b.database, brisbane)).toEqual(
    recorded,
  );
  const nets = { Taylor: 1666, Casey: 1668, Blake: -3334 };
  expect(await netsOf(a)).toEqual(nets);
  expect(await netsOf(b)).toEqual(nets);
  expect(await unsent(a)).toEqual([]);
  expect(await refusals(b)).toEqual([]);
});

test('[SYNC-428.1] repayments recorded on two phones settle the group on both', async () => {
  const { a, b, brisbane } = await start();

  await repay(a, 'Taylor', 'Casey', 3334);
  await repay(b, 'Blake', 'Casey', 3334);
  await syncBoth(a, b);

  const held = await a.repayments.listRepayments(a.database, brisbane);
  expect(held).toHaveLength(2);
  expect(
    (await b.repayments.listRepayments(b.database, brisbane))
      .map(({ id }) => id)
      .sort(),
  ).toEqual(held.map(({ id }) => id).sort());
  const settled = { Taylor: 0, Casey: 0, Blake: 0 };
  expect(await netsOf(a)).toEqual(settled);
  expect(await netsOf(b)).toEqual(settled);
});

test('[SYNC-428.1] [SYNC-422.1] [SYNC-423.1] an edit on one phone and a delete on the other both reach both phones, and so does the restore after them', async () => {
  const { a, b } = await start();
  await repay(a, 'Taylor', 'Casey', 5000);
  await syncBoth(a, b);
  const id = await onlyRepayment(b);

  await changeRepayment(a, id, { amountMinor: 6000 });
  await trashRepayment(b, id);
  await syncBoth(a, b);

  const binned = await syncedRepaymentsOf(a);
  expect(binned).toEqual([
    expect.objectContaining({ id, amountMinor: 6000, trashed: true }),
  ]);
  expect(await syncedRepaymentsOf(b)).toEqual(binned);
  const without = { Taylor: -3334, Casey: 6668, Blake: -3334 };
  expect(await netsOf(a)).toEqual(without);
  expect(await netsOf(b)).toEqual(without);

  await restoreRepayment(a, id);
  await syncBoth(a, b);

  const restored = await syncedRepaymentsOf(a);
  expect(restored).toEqual([
    expect.objectContaining({ id, amountMinor: 6000, trashed: false }),
  ]);
  expect(await syncedRepaymentsOf(b)).toEqual(restored);
  const counted = { Taylor: 2666, Casey: 668, Blake: -3334 };
  expect(await netsOf(a)).toEqual(counted);
  expect(await netsOf(b)).toEqual(counted);
  expect(await refusals(a)).toEqual([]);
  expect(await refusals(b)).toEqual([]);
});

test.each([
  ['the phone with the earlier change syncs first', true],
  ['the phone with the later change syncs first', false],
])(
  '[SYNC-428.1] [SYNC-424.1] two phones that changed the amount offline keep the later amount on both, and the phone whose change was replaced marks it, when %s',
  async (_case, earlierFirst) => {
    const { a, b } = await start();
    await repay(a, 'Taylor', 'Casey', 5000);
    await syncBoth(a, b);
    const id = await onlyRepayment(b);

    goOffline();
    await changeRepayment(a, id, { amountMinor: 6000 });
    setClock(b, T + 120_000);
    await changeRepayment(b, id, { amountMinor: 9000 });
    goOnline();
    await (earlierFirst ? syncBoth(a, b) : syncBoth(b, a));

    const onA = await repaymentsOf(a);
    const onB = await repaymentsOf(b);
    expect(onA).toEqual([
      expect.objectContaining({ id, amountMinor: 9000, needsReview: true }),
    ]);
    expect(onB).toEqual([
      expect.objectContaining({ id, amountMinor: 9000, needsReview: false }),
    ]);
    expect(await netsOf(a)).toEqual(await netsOf(b));
  },
);

test('[SYNC-427.2] [SYNC-428.1] a repayment a phone stored before repayments synced is sent when it next syncs, once, and the other phone holds it', async () => {
  const { a, b, brisbane } = await start();
  await repay(a, 'Taylor', 'Casey', 5000);
  const id = await onlyRepayment(a);
  await asRecordedBeforeSync(a, id);
  expect(await unsent(a)).toEqual([]);
  const before = await a.repayments.listRepayments(a.database, brisbane);
  const from = (await storedEvents(brisbane)).length;

  await sync(a);
  await sync(a);
  await sync(b);

  const uploaded = (await storedEvents(brisbane)).slice(from);
  expect(uploaded).toHaveLength(1);
  expect(await a.repayments.listRepayments(a.database, brisbane)).toEqual(
    before,
  );
  expect(await b.repayments.listRepayments(b.database, brisbane)).toEqual(
    before,
  );
  expect(await netsOf(b)).toEqual({ Taylor: 1666, Casey: 1668, Blake: -3334 });
  expect(await unsent(a)).toEqual([]);
});

/** What Taylor pays Casey in the money unit of a repayment event: `amountMinor` USD. */
const moneyOf = async (phone: Phone, amountMinor: number) => {
  const ids = await memberIds(phone);
  return {
    amountMinor,
    currency: 'USD',
    payer: ids.Taylor,
    receiver: ids.Casey,
  };
};

/** An event of the repayment `id` that `device` wrote, with these units and no others, none with a base. */
const eventWith = (
  id: string,
  device: string,
  units: Record<string, unknown>,
) => ({
  version: 1,
  stamp: expect.objectContaining({ device }),
  type: 'repayment',
  id,
  units: Object.fromEntries(
    Object.entries(units).map(([unit, value]) => [unit, { value }]),
  ),
});

/** The contents of the events the phone has not sent, oldest first. */
const waitingOn = async (phone: Phone) =>
  (await unsent(phone)).map(({ content }) => content);

test('[SYNC-427.2] writes no event for a repayment stored before repayments synced while the download fails for lack of a network; writes it after a download, keeps it when the upload gets no answer, and sends that same event next', async () => {
  const { a, b, A, brisbane } = await start();
  await repay(a, 'Taylor', 'Casey', 5000);
  const id = await onlyRepayment(a);
  await asRecordedBeforeSync(a, id);

  goOffline();
  await trySync(a);

  expect(await unsent(a)).toEqual([]);

  // The download succeeds and the upload gets no answer: the event is written and waits.
  goOnline();
  noAnswerTo('POST');
  await trySync(a);

  const waiting = await unsent(a);
  expect(waiting.map(({ content }) => content)).toEqual([
    eventWith(id, A, {
      date: '2026-10-30',
      money: await moneyOf(a, 5000),
      trashed: false,
    }),
  ]);

  await sync(a);
  await sync(b);

  expect(
    (await storedEvents(brisbane)).map((event) => event.eventId),
  ).toContain(waiting[0].id);
  expect(await unsent(a)).toEqual([]);
  expect(await onlyRepayment(b)).toBe(id);
});

test.each([
  ['an event in a format version it does not know', 'version'],
  ['an event of a key epoch it has no key for', 'epoch'],
] as const)(
  '[SYNC-427.2] a sync whose download stops at %s writes no event for a repayment stored before repayments synced, and uploads none; it is sent once a download reads to the end',
  async (_, stop) => {
    const { a, b, A, brisbane, key } = await start();
    await repay(a, 'Taylor', 'Casey', 5000);
    const id = await onlyRepayment(a);
    await asRecordedBeforeSync(a, id);
    const second = randomKey();
    if (stop === 'version') {
      await uploadAs(b, key, [
        {
          version: 2,
          stamp: await stampOf(b, NOW),
          type: 'expense',
          id: randomId(),
          units: { title: { value: 'Newer' } },
          extra: true,
        },
      ]);
    } else {
      // The key was rotated, and Casey's phone uploads under the new key epoch.
      await setEpoch(brisbane, 2);
      await saveKey(b, brisbane, 2, second);
      await addExpense(b, { title: 'Lunch' });
      await sync(b);
    }
    const sentByA = async () =>
      (await storedEvents(brisbane)).filter(({ deviceId }) => deviceId === A);
    const from = mark();

    await sync(a);
    await sync(a);

    expect(await unsent(a)).toEqual([]);
    expect(await uploads(a, from)).toEqual([]);
    expect(await sentByA()).toEqual([]);
    expect(await repaymentsOf(a)).toEqual([
      expect.objectContaining({ id, amountMinor: 5000 }),
    ]);
    await sync(b);
    expect(await repaymentsOf(b)).toEqual([]);
    if (stop === 'epoch') {
      await saveKey(a, brisbane, 2, second);
      await sync(a);
      await sync(b);

      expect(await unsent(a)).toEqual([]);
      expect(await sentByA()).toHaveLength(1);
      expect(await onlyRepayment(b)).toBe(id);
      expect(await syncedRepaymentsOf(b)).toEqual(await syncedRepaymentsOf(a));
    }
  },
);

test('[SYNC-427.2] [SYNC-439.1] writes the first events of all the repayments stored before repayments synced or of none when the phone cannot write, never the record of one without its event, and writes them at a later sync', async () => {
  const { a, b, brisbane, key } = await start();
  await repay(a, 'Taylor', 'Casey', 5000);
  await repay(a, 'Blake', 'Casey', 1000);
  const ids = (await repaymentsOf(a)).map(({ id }) => id);
  expect(ids).toHaveLength(2);
  for (const id of ids) await asRecordedBeforeSync(a, id);
  expect(await unsent(a)).toEqual([]);
  const before = await repaymentsOf(a);
  const from = (await storedEvents(brisbane)).length;
  /** The repayments that have an event, waiting on the phone or on the API. */
  const withEvent = async () => {
    const waiting = (await unsent(a)).map(
      ({ content }) => (content as unknown as { id: string }).id,
    );
    const uploaded = (await storedContents(brisbane, key))
      .slice(from)
      .map((content) => (content as unknown as { id: string }).id);
    return ids.filter((id) => [...waiting, ...uploaded].includes(id));
  };
  /** The repayments the phone holds a record of. */
  const withRecord = async () => {
    const rows = await a.database.all<{ id: string }>(
      "SELECT id FROM sync_records WHERE type = 'repayment'",
    );
    return ids.filter((id) => rows.some((row) => row.id === id));
  };

  // The phone's nth write of a sync fails, and every write after it, while reads still
  // work: for each nth until a sync gets past writing the events, or until no write of a
  // sync fails any more.
  for (let nth = 1; ; nth += 1) {
    if ((await withEvent()).length !== 0) break;
    const failing = failingAtWrite(a.database, nth, { readsWork: true });
    await trySync(a, failing.database);
    if (!failing.failed()) break;
    // Never one repayment's event without the other's, and never a record without its event:
    // a repayment with a whole record and no event would never reach another phone.
    const events = await withEvent();
    expect([[], ids]).toContainEqual(events);
    expect(await withRecord()).toEqual(events);
    expect(await repaymentsOf(a)).toEqual(before);
  }
  expect(await withEvent()).toEqual(ids);
  expect(await withRecord()).toEqual(ids);
  await sync(a);
  await sync(a);
  await sync(b);

  expect(await unsent(a)).toEqual([]);
  expect((await storedEvents(brisbane)).slice(from)).toHaveLength(2);
  expect(await syncedRepaymentsOf(b)).toEqual(await syncedRepaymentsOf(a));
  expect(await netsOf(b)).toEqual(await netsOf(a));
  expect(await netsOf(b)).toEqual({ Taylor: 1666, Casey: 668, Blake: -2334 });
});

test("[SYNC-427.2] [SYNC-428.1] writes no new event for a repayment the API already has events of: local data put back to before it was sent takes the other phone's change and delete of it from the download", async () => {
  const setup = await start();
  const { b, brisbane } = setup;
  let { a } = setup;
  await repay(a, 'Taylor', 'Casey', 5000);
  const id = await onlyRepayment(a);
  await asRecordedBeforeSync(a, id);
  const backup = await copyOfData(a);
  await syncBoth(a, b);
  expect(await onlyRepayment(b)).toBe(id);
  await changeRepayment(b, id, { amountMinor: 6000 });
  await trashRepayment(b, id);
  await syncBoth(b, a);
  const from = (await storedEvents(brisbane)).length;

  a = await restoreData(a, backup);
  expect(await unsent(a)).toEqual([]);
  await syncBoth(a, b);

  expect(await storedEvents(brisbane)).toHaveLength(from);
  expect(await syncedRepaymentsOf(a)).toEqual([
    expect.objectContaining({ id, amountMinor: 6000, trashed: true }),
  ]);
  expect(await syncedRepaymentsOf(a)).toEqual(await syncedRepaymentsOf(b));
  expect(await netsOf(a)).toEqual({ Taylor: -3334, Casey: 6668, Blake: -3334 });
  expect(await netsOf(a)).toEqual(await netsOf(b));
});

// A repayment with no record that is changed before the phone's first download: the change
// writes only its own unit (SYNC-422.1, SYNC-423.1), and the sync writes the units the
// record still lacks after it has downloaded (SYNC-427.2).

test('[SYNC-427.2] [SYNC-423.1] [SYNC-428.1] a repayment with no record that is deleted before the phone has synced writes only the delete, then the date and the money after the download, and is whole and in the trash on both phones', async () => {
  const { a, b, A, brisbane } = await start();
  await repay(a, 'Taylor', 'Casey', 5000);
  const id = await onlyRepayment(a);
  await asRecordedBeforeSync(a, id);
  const from = (await storedEvents(brisbane)).length;

  await trashRepayment(a, id);

  const deleted = eventWith(id, A, { trashed: true });
  expect(await waitingOn(a)).toEqual([deleted]);

  // The download succeeds and the upload gets no answer: the rest is written and waits.
  noAnswerTo('POST');
  await trySync(a);

  expect(await waitingOn(a)).toEqual([
    deleted,
    eventWith(id, A, {
      date: '2026-10-30',
      money: await moneyOf(a, 5000),
    }),
  ]);

  await syncBoth(a, b);

  expect((await storedEvents(brisbane)).slice(from)).toHaveLength(2);
  expect(await unsent(a)).toEqual([]);
  expect(await syncedRepaymentsOf(b)).toEqual([
    expect.objectContaining({ id, amountMinor: 5000, trashed: true }),
  ]);
  expect(await syncedRepaymentsOf(a)).toEqual(await syncedRepaymentsOf(b));
  expect(await netsOf(a)).toEqual({ Taylor: -3334, Casey: 6668, Blake: -3334 });
  expect(await netsOf(a)).toEqual(await netsOf(b));
  expect(await refusals(b)).toEqual([]);
});

test('[SYNC-427.2] [SYNC-422.1] [SYNC-428.1] a repayment with no record whose amount is changed before the phone has synced writes only the money, then the date and that it is not in the trash after the download, and has the new amount on both phones', async () => {
  const { a, b, A, brisbane } = await start();
  await repay(a, 'Taylor', 'Casey', 5000);
  const id = await onlyRepayment(a);
  await asRecordedBeforeSync(a, id);
  const from = (await storedEvents(brisbane)).length;

  await changeRepayment(a, id, { amountMinor: 6000 });

  const changed = eventWith(id, A, { money: await moneyOf(a, 6000) });
  expect(await waitingOn(a)).toEqual([changed]);
  // It is still the group's repayment on this phone, with the new amount.
  expect(await netsOf(a)).toEqual({ Taylor: 2666, Casey: 668, Blake: -3334 });

  noAnswerTo('POST');
  await trySync(a);

  expect(await waitingOn(a)).toEqual([
    changed,
    eventWith(id, A, { date: '2026-10-30', trashed: false }),
  ]);

  await syncBoth(a, b);

  expect((await storedEvents(brisbane)).slice(from)).toHaveLength(2);
  expect(await repaymentsOf(b)).toEqual([
    expect.objectContaining({
      id,
      date: '2026-10-30',
      amountMinor: 6000,
      trashed: false,
      needsReview: false,
    }),
  ]);
  expect(await syncedRepaymentsOf(a)).toEqual(await syncedRepaymentsOf(b));
  expect(await netsOf(b)).toEqual({ Taylor: 2666, Casey: 668, Blake: -3334 });
  expect(await netsOf(a)).toEqual(await netsOf(b));
});

test('[SYNC-427.2] [SYNC-423.1] [SYNC-428.1] a repayment with no record, in the trash, that is restored before the phone has synced writes only the restore, then the date and the money after the download, and is counted on both phones', async () => {
  const { a, b, A, brisbane } = await start();
  await repay(a, 'Taylor', 'Casey', 5000);
  const id = await onlyRepayment(a);
  await trashRepayment(a, id);
  await asRecordedBeforeSync(a, id);
  expect(await unsent(a)).toEqual([]);
  const from = (await storedEvents(brisbane)).length;

  await restoreRepayment(a, id);

  const restored = eventWith(id, A, { trashed: false });
  expect(await waitingOn(a)).toEqual([restored]);

  noAnswerTo('POST');
  await trySync(a);

  expect(await waitingOn(a)).toEqual([
    restored,
    eventWith(id, A, {
      date: '2026-10-30',
      money: await moneyOf(a, 5000),
    }),
  ]);

  await syncBoth(a, b);

  expect((await storedEvents(brisbane)).slice(from)).toHaveLength(2);
  expect(await syncedRepaymentsOf(b)).toEqual([
    expect.objectContaining({ id, amountMinor: 5000, trashed: false }),
  ]);
  expect(await syncedRepaymentsOf(a)).toEqual(await syncedRepaymentsOf(b));
  expect(await netsOf(b)).toEqual({ Taylor: 1666, Casey: 1668, Blake: -3334 });
  expect(await netsOf(a)).toEqual(await netsOf(b));
});

test("[SYNC-427.2] [SYNC-422.1] [SYNC-428.1] a phone back on an old backup that changes only the date of a repayment before it downloads keeps the other phone's amount and delete of it: both end with its date, that amount, in the trash", async () => {
  const setup = await start();
  const { b, A, brisbane } = setup;
  let { a } = setup;
  await repay(a, 'Taylor', 'Casey', 5000);
  const id = await onlyRepayment(a);
  await asRecordedBeforeSync(a, id);
  const backup = await copyOfData(a);
  // Taylor's phone sends the repayment's first event; Casey changes the amount and deletes it.
  await syncBoth(a, b);
  expect(await onlyRepayment(b)).toBe(id);
  setClock(b, NOW + MINUTE);
  setApiTime(NOW + MINUTE);
  await changeRepayment(b, id, { amountMinor: 6000 });
  await trashRepayment(b, id);
  await syncBoth(b, a);
  expect(await syncedRepaymentsOf(a)).toEqual([
    expect.objectContaining({ id, amountMinor: 6000, trashed: true }),
  ]);
  const from = (await storedEvents(brisbane)).length;

  // Taylor's phone is back on the backup, where the repayment has no record, and changes
  // only its date before it has downloaded anything.
  a = await restoreData(a, backup);
  setClock(a, NOW + 2 * MINUTE);
  setClock(b, NOW + 2 * MINUTE);
  setApiTime(NOW + 2 * MINUTE);
  expect(await unsent(a)).toEqual([]);
  await changeRepayment(a, id, { date: '2026-10-29' });

  expect(await waitingOn(a)).toEqual([
    eventWith(id, A, { date: '2026-10-29' }),
  ]);

  await syncBoth(a, b);

  // The download made the record whole, so the sync wrote nothing more for it.
  expect((await storedEvents(brisbane)).slice(from)).toHaveLength(1);
  expect(await unsent(a)).toEqual([]);
  const held = await syncedRepaymentsOf(a);
  expect(held).toEqual([
    expect.objectContaining({
      id,
      date: '2026-10-29',
      amountMinor: 6000,
      trashed: true,
    }),
  ]);
  expect(await syncedRepaymentsOf(b)).toEqual(held);
  expect(await netsOf(a)).toEqual({ Taylor: -3334, Casey: 6668, Blake: -3334 });
  expect(await netsOf(a)).toEqual(await netsOf(b));
});

// A repayment whose event would be too large stays on its phone (SYNC-439.1) until its payer
// is changed to a member: then it is written and sent like any repayment with no record.

test('[SYNC-439.1] [SYNC-427.2] [SYNC-428.1] a repayment with no record whose payer ID is too long for an event stays on its phone alone through its syncs; once Edit Repayment makes a member its payer, the next sync writes its other units, and both phones hold it and work out the same nets', async () => {
  const { a, b, A, brisbane } = await start();
  const ids = await memberIds(a);
  await repay(a, 'Taylor', 'Casey', 2000);
  const id = await onlyRepayment(a);
  await asRecordedBeforeSync(a, id);
  await a.database.run('UPDATE repayments SET payer = ? WHERE id = ?', [
    'a'.repeat(70_000),
    id,
  ]);
  const from = (await storedEvents(brisbane)).length;

  await syncBoth(a, b);

  // Nothing was written or sent for it, and it is still this phone's.
  expect(await storedEvents(brisbane)).toHaveLength(from);
  expect(await unsent(a)).toEqual([]);
  expect(await repaymentsOf(b)).toEqual([]);
  expect(await repaymentsOf(a)).toEqual([
    expect.objectContaining({ id, amountMinor: 2000, trashed: false }),
  ]);
  expect(await netsOf(b)).toEqual({ Taylor: -3334, Casey: 6668, Blake: -3334 });

  await changeRepayment(a, id, { payer: ids.Blake });

  // The save writes the money alone (SYNC-422.1); the sync writes the rest after its download.
  const money = {
    amountMinor: 2000,
    currency: 'USD',
    payer: ids.Blake,
    receiver: ids.Casey,
  };
  expect(await waitingOn(a)).toEqual([eventWith(id, A, { money })]);

  await syncBoth(a, b);

  expect((await storedEvents(brisbane)).slice(from)).toHaveLength(2);
  expect(await unsent(a)).toEqual([]);
  expect(await repaymentsOf(b)).toEqual([
    expect.objectContaining({
      id,
      date: '2026-10-30',
      ...money,
      trashed: false,
      needsReview: false,
    }),
  ]);
  expect(await syncedRepaymentsOf(a)).toEqual(await syncedRepaymentsOf(b));
  expect(await netsOf(a)).toEqual({ Taylor: -3334, Casey: 4668, Blake: -1334 });
  expect(await netsOf(a)).toEqual(await netsOf(b));
});

test('[SYNC-439.1] [SYNC-27.3] counts room for the stamp of a repayment’s first event: writes the repayment whose event is 65,536 bytes so counted, and leaves one with a payer ID one letter longer on this phone', async () => {
  const { a, brisbane, key } = await start();
  const written = async () =>
    (await storedContents(brisbane, key)).filter(
      (event) => event?.type === 'repayment',
    );
  /** A repayment with no record, as recorded before repayments synced, with a payer ID of `length` letters. */
  const stored = async (length: number) => {
    const before = (await repaymentsOf(a)).map(({ id }) => id);
    await repay(a, 'Taylor', 'Casey', 2000);
    const { id } = (await repaymentsOf(a)).find(
      (each) => !before.includes(each.id),
    )!;
    await asRecordedBeforeSync(a, id);
    await a.database.run('UPDATE repayments SET payer = ? WHERE id = ?', [
      'a'.repeat(length),
      id,
    ]);
    return id;
  };
  // A payer ID of 100 letters first, to measure the event.
  await stored(100);
  await sync(a);
  const [measured] = await written();
  const fits = 100 + 65_536 - countedSize(measured!);
  const fitting = await stored(fits);
  const tooLong = await stored(fits + 1);

  await sync(a);
  await sync(a);

  const events = await written();
  expect(events.map((event) => event?.id)).toEqual([measured!.id, fitting]);
  expect(countedSize(events[1]!)).toBe(65_536);
  expect(await unsent(a)).toEqual([]);
  expect((await repaymentsOf(a)).map(({ id }) => id)).toContain(tooLong);
});

test('[SYNC-428.1] [SYNC-67.1] the API is sent and stores neither who paid whom nor how much: the event of a repayment opens only with the group key', async () => {
  const { a, A, brisbane, key } = await start();
  const ids = await memberIds(a);
  const from = mark();
  const stored = (await storedEvents(brisbane)).length;

  await repay(a, 'Taylor', 'Casey', 432109);
  await sync(a);

  const [event] = (await storedEvents(brisbane)).slice(stored);
  expect(event).toBeDefined();
  const [content] = (await storedContents(brisbane, key)).slice(stored);
  expect(content).toMatchObject({
    type: 'repayment',
    units: {
      money: {
        value: {
          amountMinor: 432109,
          currency: 'USD',
          payer: ids.Taylor,
          receiver: ids.Casey,
        },
      },
    },
  });
  expect(event.deviceId).toBe(A);
  for (const text of [ids.Taylor, ids.Casey, '432109']) {
    expect(await apiDatabaseHolds(text)).toBe(false);
    for (const request of sent().slice(from))
      expect(requestHolds(request, text)).toBe(false);
  }
});

test("[SYNC-424.1] marks a repayment for review when a snapshot the phone takes in holds its money under a later stamp than the phone's own change of it", async () => {
  const setup = await start();
  const { a, b } = setup;
  await repay(a, 'Taylor', 'Casey', 5000);
  await sync(a);
  await sync(b);
  const id = await onlyRepayment(a);
  expect(await onlyRepayment(b)).toBe(id);
  // Casey's phone changes the amount a minute later and syncs; Taylor's phone, with no
  // network, has changed it to 60.00 before that.
  setClock(b, NOW + MINUTE);
  setApiTime(NOW + MINUTE);
  await changeRepayment(b, id, { amountMinor: 9000 });
  await sync(b);
  await changeRepayment(a, id, { amountMinor: 6000 });
  setClock(a, NOW + MINUTE);
  await sentSnapshot(b, a);

  expect(await takeSnapshot(a)).toEqual({ outcome: 'imported' });

  expect(await repaymentsOf(a)).toEqual([
    expect.objectContaining({ id, amountMinor: 9000, needsReview: true }),
  ]);
  expect(await repaymentsOf(b)).toEqual([
    expect.objectContaining({ id, amountMinor: 9000, needsReview: false }),
  ]);
});

test("[SYNC-440.1] [SYNC-428.1] a repayment a phone stores beside another phone's record of the same ID, as a build from before repayments synced left it, becomes what the record holds when the phone next syncs: no event is written, and both phones hold the same repayment and work out the same nets", async () => {
  const { a, b, brisbane } = await start();
  await repay(b, 'Taylor', 'Casey', 6000);
  await syncBoth(b, a);
  const id = await onlyRepayment(a);
  // As that build left Taylor's phone: the record is the one Casey's phone sent, and the
  // stored repayment is the 50.00 Taylor's phone had recorded itself under the same ID.
  await a.database.run(
    'UPDATE repayments SET amountMinor = 5000 WHERE id = ?',
    [id],
  );
  expect(await netsOf(a)).toEqual({ Taylor: 1666, Casey: 1668, Blake: -3334 });
  const from = (await storedEvents(brisbane)).length;

  await syncBoth(a, b);

  expect(await storedEvents(brisbane)).toHaveLength(from);
  expect(await unsent(a)).toEqual([]);
  expect(await syncedRepaymentsOf(a)).toEqual([
    expect.objectContaining({ id, amountMinor: 6000, trashed: false }),
  ]);
  expect(await syncedRepaymentsOf(a)).toEqual(await syncedRepaymentsOf(b));
  expect(await netsOf(a)).toEqual({ Taylor: 2666, Casey: 668, Blake: -3334 });
  expect(await netsOf(a)).toEqual(await netsOf(b));
});
