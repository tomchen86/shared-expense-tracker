import {
  HOUR,
  NOW,
  Prepared,
  addExpense,
  answerNext,
  changeRepayment,
  failingAtWrite,
  copyOfData,
  downloads,
  editExpense,
  sentBy,
  ledgerOf,
  loseAnswerTo,
  mark,
  noAnswerTo,
  randomKey,
  refusals,
  renameGroup,
  repay,
  repaymentsOf,
  restart,
  restoreData,
  saveKey,
  sealed,
  setApiTime,
  setStoredBytes,
  setEpoch,
  setClock,
  storedContents,
  storedEvents,
  sync,
  titles,
  trySync,
  twoPhones,
  unsent,
  uploadAs,
  uploadedContent,
  uploads,
  whenAnswered,
  type Phone,
} from './sync-loop-app';
import {
  AWAY,
  cleanUpAt,
  everyClockAt,
  keepCurrent,
} from './sync-catch-up-app';
import {
  on,
  startApprovalWorld,
  endApprovalWorld,
} from './sharing-approval-app';
import {
  sendSnapshot,
  sentSnapshot,
  takeSnapshot,
  whileItRuns,
} from './sync-snapshot-app';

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

beforeEach(startApprovalWorld);
afterEach(endApprovalWorld);

test.each([
  { position: 100, interrupt: false, deleted: false },
  { position: 101, interrupt: false, deleted: false },
  { position: 101, interrupt: true, deleted: false },
  { position: 101, interrupt: true, deleted: true },
])(
  '[SYNC-92.3] [SYNC-28.4] keeps the received winner when its own title comes back at $position (restart $interrupt, permanent deletion $deleted)',
  async ({ position, interrupt, deleted }) => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { b, A, B, brisbane, key } = setup;
    const [{ id }] = (await ledgerOf(b)).expenses;
    setClock(setup.a, NOW + HOUR);
    await editExpense(setup.a, 'Dinner', { title: 'Supper' });
    const [supper] = await unsent(setup.a);
    const copy = await copyOfData(setup.a);

    // B's title beats N, but loses to the stamp A will give Supper on page one
    // after the restore, three minutes later. Only the page boundary varies.
    const brunch = { ms: NOW + 120_000, counter: 0, device: B };
    await uploadAs(b, key, [
      {
        version: 1,
        type: 'expense',
        id,
        stamp: brunch,
        ...(deleted
          ? { deleted: true }
          : { units: { title: { value: 'Brunch' } } }),
      },
      ...Array.from({ length: position - 2 }, (_, index) => ({
        version: 1,
        type: 'group',
        id: brisbane,
        stamp: { ...brunch, counter: index + 1 },
        units: { name: { value: `Trip ${index + 1}` } },
      })),
    ]);
    setClock(setup.a, NOW);
    await sync(setup.a);
    const expected = deleted ? [] : ['Brunch'];
    expect(await titles(setup.a)).toEqual(expected);
    expect((await storedEvents(brisbane)).at(-1)).toMatchObject({
      sequence: position,
      eventId: supper.id,
      deviceId: A,
    });
    expect((await storedContents(brisbane, key)).at(-1)?.stamp).toEqual({
      ms: NOW,
      counter: 0,
      device: A,
    });
    const later = NOW + 180_000;
    setApiTime(later);
    let a = await restoreData(setup.a, copy);
    setClock(a, later);
    const from = mark();
    if (interrupt) {
      whenAnswered('GET', async () => noAnswerTo('GET'));
      await sync(a);
      expect(await downloads(a, from)).toEqual(['after=0', 'after=100']);
      expect((await unsent(a))[0].content.stamp.ms).toBe(later);
      expect(await titles(a)).toEqual(deleted ? [] : ['Supper']);
      a = await restart(a);
    }
    await sync(a);
    expect(await downloads(a, from)).toEqual([
      'after=0',
      ...(interrupt ? ['after=100'] : []),
      ...(position === 101 ? ['after=100'] : []),
      `after=${position}`,
    ]);
    setClock(b, later);
    await sync(b);
    expect(await titles(b)).toEqual(expected);
    expect(await unsent(a)).toEqual([]);
    expect(await storedEvents(brisbane)).toHaveLength(position);
    expect(await titles(a)).toEqual(expected);
    if (!deleted) {
      await editExpense(a, 'Brunch', { title: 'Late brunch' });
      expect((await unsent(a))[0].content).toMatchObject({
        units: { title: { base: brunch } },
      });
    }
  },
);

const HIGH = NOW + 300_000;
const BETWEEN = NOW + 60_000;
const stamp = (device: string, ms = HIGH, counter = 0) => ({
  ms,
  counter,
  device,
});
const ids = (events: readonly { id: string }[]) => events.map(({ id }) => id);

/** A restored copy as in the long-note case of SYNC-96.2. Only Tokyo has synced since. */
async function windowSeat(renames = 0) {
  const setup = await twoPhones({ expenses: ['Dinner'], tokyoShared: true });
  const { A, brisbane, tokyo, key } = setup;
  setClock(setup.a, HIGH);
  for (let i = 0; i < renames; i += 1)
    await renameGroup(setup.a, `Trip ${i + 1}`);
  await editExpense(setup.a, 'Dinner', { note: 'Window seat' });
  const before = await unsent(setup.a);
  const copy = await copyOfData(setup.a);
  setClock(setup.a, NOW);
  await sync(setup.a);
  expect(await storedContents(brisbane, key)).toEqual(
    before.map((event) => event.content),
  );
  const a = await restoreData(setup.a, copy);
  setClock(a, NOW - 1);
  await sync(a, tokyo);
  const replaced = stamp(A, NOW - 1 + renames);
  expect((await unsent(a)).at(-1)?.content.stamp).toEqual(replaced);
  return { ...setup, a, before, replaced, held: stamp(A, HIGH, renames) };
}

test.each([
  { renames: 10, time: BETWEEN, checked: false },
  { renames: 10, time: BETWEEN, checked: true },
  { renames: 0, time: HIGH, checked: true },
  { renames: 10, time: NOW + 420_000, checked: false },
])(
  '[SYNC-479.1] [SYNC-96.2] [SYNC-86.2] Window seat then Aisle at $time (checked through Tokyo $checked, $renames renames)',
  async ({ renames, time, checked }) => {
    const { a, b, A, key, brisbane, tokyo, held, replaced, before } =
      await windowSeat(renames);
    setClock(a, time);
    setClock(b, time);
    setApiTime(time);
    await editExpense(a, 'Dinner', { note: 'Aisle' });
    const last = (await unsent(a)).at(-1)!;
    expect(last.content).toMatchObject({
      stamp: stamp(A, time),
      units: { note: { value: 'Aisle', base: replaced } },
    });
    if (checked) await sync(a, tokyo);
    const from = mark();
    await sync(a);
    await sync(b);
    const expected = time > HIGH ? stamp(A, time) : stamp(A, HIGH, renames + 1);
    const ordered = [...ids(before), last.id];
    expect((await storedEvents(brisbane)).map((row) => row.eventId)).toEqual(
      ordered,
    );
    expect(
      (await uploads(a, from)).flatMap((batch) => ids(batch.events)),
    ).toEqual(ordered);
    const stored = await storedContents(brisbane, key);
    expect(stored.slice(0, -1)).toEqual(before.map((event) => event.content));
    for (const phone of [a, b]) expect(await refusals(phone)).toEqual([]);
    expect({
      stored: stored.at(-1),
      onA: (await ledgerOf(a)).expenses[0].note,
      onB: (await ledgerOf(b)).expenses[0].note,
    }).toEqual({
      stored: {
        ...last.content,
        stamp: expected,
        units: { note: { value: 'Aisle', base: held } },
      },
      onA: 'Aisle',
      onB: 'Aisle',
    });
    expect(await ledgerOf(a)).toEqual(await ledgerOf(b));
    await editExpense(a, 'Dinner', { note: 'Exit row' });
    expect((await unsent(a)).map((event) => event.content)).toMatchObject([
      {
        stamp: stamp(A, expected.ms, expected.counter + 1),
        units: { note: { base: expected } },
      },
    ]);
  },
);

test('[SYNC-479.1] moves an overlapping chain once per save, skipping occupied counters but not jumping past a later unrelated write', async () => {
  const { a, b, A, brisbane, tokyo, key, before, held } = await windowSeat();
  const [{ id }] = (await ledgerOf(a)).expenses;
  // The competing title loses to the whole edit once it moves.
  setClock(b, BETWEEN + 1);
  await editExpense(b, 'Dinner', { title: 'Brunch' });
  await sync(b);
  setApiTime(HIGH);
  setClock(a, HIGH);
  setClock(b, HIGH);
  await editExpense(a, 'Dinner', { title: 'Supper', note: 'Aisle' });
  await editExpense(a, 'Supper', { title: 'Late supper' });
  await renameGroup(a, 'Japan', tokyo); // counter 2 is taken
  await editExpense(a, 'Late supper', { date: '2026-10-29' }); // counter 3, unrelated unit
  const [other] = await unsent(a, tokyo);
  setClock(a, HIGH + 500);
  await renameGroup(a, 'Trip');
  const [original, both, title, date, trip] = await unsent(a);
  expect(
    [both, title, other, date, trip].map((each) => each.content.stamp),
  ).toEqual([
    held,
    stamp(A, HIGH, 1),
    stamp(A, HIGH, 2),
    stamp(A, HIGH, 3),
    stamp(A, HIGH + 500),
  ]);
  if (both.content.type !== 'expense' || !('units' in both.content))
    throw new Error('Expected the expense edit');
  const originalTitle = both.content.units.title?.base;
  expect(originalTitle).toBeDefined();
  const from = mark();
  await sync(a);
  await sync(b);
  expect(
    (await uploads(a, from)).flatMap((batch) => ids(batch.events)),
  ).toEqual(ids([original, both, title, date, trip]));
  expect(
    (await storedEvents(brisbane))
      .filter((row) => row.deviceId === A)
      .map((row) => row.eventId),
  ).toEqual(ids([original, both, title, date, trip]));
  expect(await unsent(a, tokyo)).toEqual([other]);
  expect(
    (await storedContents(brisbane, key)).filter(
      (each) => each?.stamp.device === A,
    ),
  ).toEqual([
    before[0].content,
    {
      version: 1,
      type: 'expense',
      id,
      stamp: stamp(A, HIGH, 1),
      units: {
        title: { value: 'Supper', base: originalTitle },
        note: { value: 'Aisle', base: held },
      },
    },
    {
      version: 1,
      type: 'expense',
      id,
      stamp: stamp(A, HIGH, 4),
      units: { title: { value: 'Late supper', base: stamp(A, HIGH, 1) } },
    },
    date.content,
    trip.content,
  ]);
  for (const phone of [a, b])
    expect((await ledgerOf(phone)).expenses[0]).toMatchObject({
      title: 'Late supper',
      note: 'Aisle',
      date: '2026-10-29',
    });
  setClock(a, HIGH);
  await editExpense(a, 'Late supper', { title: 'Dinner', note: 'Exit row' });
  expect((await unsent(a))[0].content).toMatchObject({
    stamp: stamp(A, HIGH + 500, 1),
    units: {
      title: { base: stamp(A, HIGH, 4) },
      note: { base: stamp(A, HIGH, 1) },
    },
  });
});

test.each(['ordinary', 'different base', 'out of order'])(
  '[SYNC-479.1] [SYNC-96.2] a later page owns the next edit too, even after a restart (%s)',
  async (variant) => {
    const setup = await twoPhones({ tokyoShared: true, expenses: ['Dinner'] });
    const { A, B, b, key, brisbane, tokyo } = setup;
    await uploadAs(
      b,
      key,
      Array.from({ length: 99 }, (_, counter) => ({
        version: 1,
        type: 'group',
        id: brisbane,
        stamp: stamp(B, NOW, counter),
        units: { name: { value: `Trip ${counter}` } },
      })),
    );
    setClock(setup.a, HIGH);
    await editExpense(setup.a, 'Dinner', { note: 'Window seat' });
    setClock(setup.a, HIGH + 1);
    await editExpense(setup.a, 'Dinner', { note: 'Aisle' });
    const original = await unsent(setup.a);
    const copy = await copyOfData(setup.a);
    setClock(setup.a, NOW + 1);
    const accepted = original.map((each) => each.content);
    if (variant === 'ordinary') await sync(setup.a);
    else {
      // Same ID and value. A stale form can name the seeded note independently
      // of the preceding edit. An accepted fallback can also lose to that edit.
      const first = original[0].content;
      if (first.type !== 'expense' || !('units' in first))
        throw new Error('Expected a note');
      const seed = first.units.note?.base;
      expect(seed).toBeDefined();
      accepted[1] = {
        version: 1,
        type: 'expense',
        id: first.id,
        stamp:
          variant === 'out of order' ? stamp(A, BETWEEN) : stamp(A, HIGH + 1),
        units: {
          note: {
            value: 'Aisle',
            base: variant === 'out of order' ? stamp(A) : seed,
          },
        },
      };
      await uploadAs(
        setup.a,
        key,
        original.map(
          ({ id }, i) =>
            new Prepared(
              id,
              sealed(
                key,
                { groupId: brisbane, eventId: id, deviceId: A, epoch: 1 },
                accepted[i],
              ),
            ),
        ),
      );
    }
    expect((await storedContents(brisbane, key)).slice(99)).toEqual(accepted);
    let a = await restoreData(setup.a, copy);
    setClock(a, NOW - 1);
    await sync(a, tokyo);
    expect((await unsent(a)).map((each) => each.content.stamp)).toEqual([
      stamp(A, NOW - 1),
      stamp(A, NOW),
    ]);
    setClock(a, BETWEEN);
    const from = mark();
    whenAnswered('GET', async () => noAnswerTo('GET'));
    await sync(a);
    expect(await downloads(a, from)).toEqual(['after=0', 'after=100']);
    expect(await uploads(a, from)).toEqual([]);
    expect(ids(await unsent(a))).toEqual(ids(original));
    a = await restart(a);
    await sync(a);
    expect(await downloads(a, from)).toEqual([
      'after=0',
      'after=100',
      'after=100',
      'after=101',
    ]);
    const [retry] = await uploads(a, from);
    expect(ids(retry.events)).toEqual(ids(original));
    expect(await storedEvents(brisbane)).toHaveLength(101);
    await sync(b);
    const lost = variant === 'out of order';
    const winner = lost ? 'Window seat' : 'Aisle';
    const notes = [];
    for (const phone of [a, b]) {
      notes.push((await ledgerOf(phone)).expenses[0].note);
      expect(await refusals(phone)).toEqual([]);
    }
    expect({ retry: await openedBatch(a, key, retry), notes }).toEqual({
      retry: original.map((row, i) => ({ ...row, content: accepted[i] })),
      notes: [winner, winner],
    });
    await editExpense(a, 'Dinner', { note: 'Exit row' });
    expect((await unsent(a))[0].content).toMatchObject({
      units: { note: { base: stamp(A, lost ? HIGH : HIGH + 1) } },
    });
  },
);

async function openedBatch(
  a: Phone,
  key: Uint8Array,
  batch: Awaited<ReturnType<typeof uploads>>[number],
) {
  return Promise.all(
    batch.events.map(async ({ id }, i) => ({
      id,
      groupId: a.brisbane,
      content: await uploadedContent(a, key, batch, i),
    })),
  );
}

async function unansweredUpload(reached: boolean) {
  const {
    a: original,
    b,
    brisbane,
    key,
  } = await twoPhones({ expenses: ['Dinner'] });
  let a = original;
  setClock(a, HIGH);
  await editExpense(a, 'Dinner', { note: 'Window seat' });
  const [saved] = await unsent(a);
  setClock(a, NOW);
  if (reached) loseAnswerTo('POST');
  else noAnswerTo('POST');
  await sync(a);
  expect(await storedContents(brisbane, key)).toEqual(
    reached ? [saved.content] : [],
  );
  expect(await unsent(a)).toEqual([saved]);
  a = await restart(a);
  setApiTime(NOW - 1);
  const from = mark();
  whenAnswered('GET', async () => setClock(a, NOW + HOUR));
  await sync(a);
  const attempts = await uploads(a, from);
  expect(attempts.map((each) => each.status)).toEqual([401, 200]);
  expect(await downloads(a, from)).toEqual([
    'after=0',
    reached ? 'after=1' : 'after=0',
  ]);
  expect(attempts.map((upload) => ids(upload.events))).toEqual([
    [saved.id],
    [saved.id],
  ]);
  expect((await storedEvents(brisbane)).map((row) => row.eventId)).toEqual([
    saved.id,
  ]);
  await sync(b);
  for (const phone of [a, b]) {
    expect((await ledgerOf(phone)).expenses[0].note).toBe('Window seat');
    expect(await refusals(phone)).toEqual([]);
  }
  expect({
    retry: await uploadedContent(a, key, attempts[1], 0),
    stored: await storedContents(brisbane, key),
  }).toEqual({ retry: saved.content, stored: [saved.content] });
  await editExpense(a, 'Dinner', { note: 'Aisle' });
  expect((await unsent(a))[0].content).toMatchObject({
    units: { note: { base: saved.content.stamp } },
  });
}

test('[SYNC-87.2] [SYNC-96.2] a clock refusal of a retry keeps the stamp downloaded after the first reply was lost', async () =>
  unansweredUpload(true));
test('[SYNC-87.2] [SYNC-86.2] the original upload never arrived and the download is empty, but the retry still keeps its stamp after a clock refusal', async () =>
  unansweredUpload(false));

async function waitingAmounts() {
  const setup = await twoPhones({ expenses: ['Dinner'], tokyoShared: true });
  const { b, tokyo } = setup;
  setClock(setup.a, HIGH);
  await editExpense(setup.a, 'Dinner', { amountMinor: 12000 });
  await repay(setup.a, 'Taylor', 'Casey', 5000);
  const [{ id }] = await repaymentsOf(setup.a);
  const copy = await copyOfData(setup.a);
  setClock(setup.a, NOW);
  await sync(setup.a);
  await sync(b);

  const beforeNewAmounts = await copyOfData(b);
  const a = await restoreData(setup.a, copy);
  setClock(a, NOW - 1);
  await sync(a, tokyo);
  setClock(a, BETWEEN);
  await editExpense(a, 'Dinner', { amountMinor: 14000 });
  await changeRepayment(a, id, { amountMinor: 7000 });
  const initial = await unsent(a);
  return { ...setup, a, id, initial, beforeNewAmounts };
}

async function amountsOn(phone: Phone) {
  const [card] = await phone.expenses.listExpensesForCards(phone.database);
  const [payment] = await repaymentsOf(phone);
  return [
    card.amountMinor,
    payment.amountMinor,
    card.yours?.amountMinor,
    payment.needsReview,
  ];
}

async function provisional() {
  const setup = await waitingAmounts();
  const { a, b, A, B, key } = setup;
  await padPage(b, key, B, 99);
  await interruptAt100(a);
  expect(await amountsOn(a)).toEqual([12000, 5000, 14000, true]);
  const again = await restart(a);
  expect((await unsent(again)).map((row) => row.content.stamp)).toEqual([
    stamp(A),
    stamp(A, HIGH, 1),
    stamp(A, BETWEEN),
    stamp(A, BETWEEN, 1),
  ]);
  expect(await amountsOn(again)).toEqual([12000, 5000, 14000, true]);
  return { ...setup, a: again };
}

test.each([
  { pages: 1, sawLater: false },
  { pages: 1, sawLater: true },
  { pages: 2, sawLater: false },
  { pages: 2, sawLater: true },
])(
  '[SYNC-479.1] [SYNC-133.1] [SYNC-424.2] [SYNC-130.2] [SYNC-484.1] preserves both own money versions ($pages pages, B saw the raised amounts before editing $sawLater)',
  async ({ pages, sawLater }) => {
    const { a, b, A, brisbane, key, initial, id, beforeNewAmounts } =
      await (pages === 1 ? waitingAmounts() : provisional());
    const from = mark();
    await sync(a);
    if (pages === 2)
      expect(await downloads(a, from)).toEqual(['after=100', 'after=101']);
    await sync(b);
    const values = async (phone: Phone) => [
      (await ledgerOf(phone)).expenses[0].amountMinor,
      (await repaymentsOf(phone))[0].amountMinor,
    ];
    const after = [await amountsOn(a), await amountsOn(b)];

    // In both cases B's bases are later than the provisional stamps. Only
    // the phone that saw A's raised amounts names those new versions.
    const saved = (await storedContents(brisbane, key)).filter(
      (event) => event?.stamp.device === A,
    );
    expect(
      (await storedEvents(brisbane))
        .filter((row) => row.deviceId === A)
        .map((row) => row.eventId),
    ).toEqual(ids(initial));
    const other = sawLater ? b : await restoreData(b, beforeNewAmounts);
    setApiTime(HIGH + 1);
    setClock(other, HIGH + 1);
    setClock(a, HIGH + 1);
    await editExpense(other, 'Dinner', { amountMinor: 9000 });
    await changeRepayment(other, id, { amountMinor: 4000 });
    await sync(other);
    await sync(a);
    const [expense] = await a.expenses.listExpensesForCards(a.database);
    const [repayment] = await repaymentsOf(a);
    expect(await values(a)).toEqual([9000, 4000]);
    expect(await values(other)).toEqual([9000, 4000]);
    expect({
      expense: expense.yours?.amountMinor,
      repayment: repayment.needsReview,
      after,
    }).toEqual({
      expense: sawLater ? undefined : 14000,
      repayment: !sawLater,
      after: [
        [14000, 7000, undefined, false],
        [14000, 7000, undefined, false],
      ],
    });
    expect((await storedContents(brisbane, key)).slice(-2)).toMatchObject([
      { units: { money: { base: stamp(A, HIGH, sawLater ? 2 : 0) } } },
      { units: { money: { base: stamp(A, HIGH, sawLater ? 3 : 1) } } },
    ]);
    expect(saved.slice(2)).toMatchObject([
      {
        stamp: stamp(A, HIGH, 2),
        units: { money: { base: stamp(A), value: { amountMinor: 14000 } } },
      },
      {
        stamp: stamp(A, HIGH, 3),
        units: {
          money: { base: stamp(A, HIGH, 1), value: { amountMinor: 7000 } },
        },
      },
    ]);
  },
);

test.each(['keep', 'use mine', 'edit'])(
  '[SYNC-484.1] [SYNC-425.1] settlement respects an intervening choice for both warnings (%s)',
  async (action) => {
    const { a, b, A, id, brisbane, key, initial, beforeNewAmounts } =
      await provisional();
    const [expense] = await a.expenses.listExpensesForCards(a.database);
    setClock(a, HIGH + 1);
    setClock(b, HIGH + 1);
    setApiTime(HIGH + 1);
    if (action === 'keep') {
      await keepCurrent(a, 'Dinner');
      await a.repayments.keepCurrentRepaymentMoney(a.database, id);
    } else if (action === 'use mine') {
      const { restoreOwnMoney } = jest.requireActual<
        typeof import('../../src/ledger/review')
      >('../../src/ledger/review');
      await restoreOwnMoney(a.database, expense.id);
      await a.repayments.restoreOwnRepaymentMoney(a.database, id);
    } else {
      await editExpense(a, 'Dinner', { amountMinor: 16000 });
      await changeRepayment(a, id, { amountMinor: 8000 });
    }
    const queue = await unsent(a);
    expect(ids(queue.slice(0, 4))).toEqual(ids(initial));
    expect(queue).toHaveLength(action === 'keep' ? 4 : 6);
    expect((await amountsOn(a)).slice(2)).toEqual([undefined, false]);
    await sync(a);
    await sync(b);
    expect(
      (await storedEvents(brisbane))
        .filter((row) => row.deviceId === A)
        .map((row) => row.eventId),
    ).toEqual(ids(queue));
    if (action !== 'keep')
      expect((await storedContents(brisbane, key)).slice(-2)).toEqual(
        queue.slice(4).map((row) => row.content),
      );
    const values = action === 'edit' ? [16000, 8000] : [14000, 7000];
    expect(await amountsOn(a)).toEqual([...values, undefined, false]);
    // A subsequent unseen overwrite exposes which own versions survived.
    setClock(b, HIGH + 2);
    const other = await restoreData(b, beforeNewAmounts);
    await editExpense(other, 'Dinner', { amountMinor: 9000 });
    await changeRepayment(other, id, { amountMinor: 4000 });
    await sync(other);
    await sync(a);
    expect(await amountsOn(a)).toEqual([
      9000,
      4000,
      action === 'keep' ? undefined : values[0],
      action !== 'keep',
    ]);
  },
);

test('[SYNC-484.1] a real overwrite on page one survives settlement even behind a later winner', async () => {
  const { a, b, B, key, id, brisbane } = await waitingAmounts();
  setClock(b, HIGH + 1);
  setApiTime(HIGH + 1);
  await editExpense(b, 'Dinner', { amountMinor: 9000 });
  await changeRepayment(b, id, { amountMinor: 4000 });
  await sync(b);
  await editExpense(b, 'Dinner', { amountMinor: 8000 });
  await changeRepayment(b, id, { amountMinor: 3000 });
  await sync(b);
  await padPage(b, key, B, 95);
  await interruptAt100(a);
  const again = await restart(a);
  expect(await amountsOn(again)).toEqual([8000, 3000, 14000, true]);
  await sync(again);
  await sync(b);
  expect(await amountsOn(again)).toEqual([8000, 3000, 14000, true]);
  expect(
    (await storedContents(brisbane, key))
      .slice(-2)
      .map((row) => row?.stamp.counter),
  ).toEqual([2, 3]);
});

/** Sequence 1 is A's old note. Sequence 2 blocks only the download. */
async function blockedBy(blocker: 'key' | 'version') {
  const setup = await windowSeat();
  const { a, b, B, brisbane, key, tokyo } = setup;
  setClock(a, BETWEEN);
  setClock(b, BETWEEN);
  setApiTime(BETWEEN);
  await editExpense(a, 'Dinner', { note: 'Aisle' });
  await renameGroup(a, 'Trip');
  await renameGroup(a, 'Japan', tokyo);
  const queue = await unsent(a);
  const [other] = await unsent(a, tokyo);
  const barrier = {
    version: blocker === 'version' ? 2 : 1,
    type: 'expense',
    id: (await ledgerOf(b)).expenses[0].id,
    stamp: stamp(B, NOW),
    units: { title: { value: 'Supper' } },
  };
  const second = randomKey();
  const current = blocker === 'key' ? randomKey() : key;
  if (blocker === 'key') {
    await setEpoch(brisbane, 2);
    await uploadAs(b, second, [barrier], { epoch: 2 });
    await saveKey(b, brisbane, 2, second);
    await setEpoch(brisbane, 3);
    await saveKey(a, brisbane, 3, current);
    await saveKey(b, brisbane, 3, current);
  } else await uploadAs(b, key, [barrier]);
  return { ...setup, queue, other, current, second };
}

const sentIds = async (phone: Phone, from: number) =>
  (await uploads(phone, from)).map((batch) => ids(batch.events));

test.each([
  { blocker: 'key', rule: '[SYNC-73.2]' },
  { blocker: 'version', rule: '[SYNC-74.2]' },
] as const)(
  '[SYNC-480.1] [SYNC-481.1] $rule [SYNC-76.2] [SYNC-160.2] the $blocker barrier never clears, but only the first sync withholds the suffix',
  async ({ blocker }) => {
    const {
      a,
      b,
      A,
      brisbane,
      tokyo,
      queue: [first, edit, rename],
      other,
      current,
      held,
    } = await blockedBy(blocker);
    const from = mark();
    await sync(a);
    const waiting = await unsent(a);
    const prefix = await sentIds(a, from);
    expect(await downloads(a, from)).toEqual(['after=0', 'after=1']);
    const kept = (await storedEvents(brisbane)).map((row) => row.eventId);
    await sync(a, tokyo);
    expect(await unsent(a, tokyo)).toEqual([]);
    expect((await storedEvents(tokyo)).map((row) => row.eventId)).toEqual([
      other.id,
    ]);

    const again = await restart(a);
    await renameGroup(again, 'Journey');
    const journey = (await unsent(again)).at(-1)!;
    const next = mark();
    await sync(again);
    const second = await sentIds(again, next);
    expect(await downloads(again, next)).toEqual(['after=1', 'after=1']);
    const after = await unsent(again);
    const last = mark();
    await renameGroup(again, 'Holiday');
    const lastId = (await unsent(again)).at(-1)!.id;
    await sync(again);
    expect(await downloads(again, last)).toEqual(['after=1', 'after=1']);
    expect(await sentIds(again, last)).toEqual([[lastId]]);
    expect(await unsent(again)).toEqual([]);
    expect((await storedEvents(brisbane)).map((row) => row.eventId)).toEqual([
      first.id,
      expect.any(String),
      edit.id,
      rename.id,
      journey.id,
      lastId,
    ]);
    expect((await storedContents(brisbane, current)).slice(2, 5)).toEqual([
      {
        ...edit.content,
        stamp: stamp(A, BETWEEN),
        units: { note: { value: 'Aisle', base: held } },
      },
      rename.content,
      journey.content,
    ]);
    expect(await refusals(again)).toEqual([]);
    expect(await titles(again)).toEqual(['Dinner']);
    if (blocker === 'key') {
      await sync(b);
      expect(await ledgerOf(b)).toMatchObject({
        name: 'Holiday',
        expenses: [{ title: 'Supper', note: 'Window seat' }],
      });
      expect(await refusals(b)).toEqual([]);
    }
    expect({ prefix, kept, waiting: ids(waiting), second, after }).toEqual({
      prefix: [[first.id]],
      kept: [first.id, expect.any(String)],
      waiting: [edit.id, rename.id],
      second: [[edit.id, rename.id, journey.id]],
      after: [],
    });
  },
);

test('[SYNC-481.1] [SYNC-479.1] a key arrives before the second upload and the original note is no longer queued', async () => {
  const {
    a,
    b,
    A,
    brisbane,
    second,
    current,
    held,
    queue: [, edit, rename],
  } = await blockedBy('key');
  await sync(a);
  const again = await restart(a);
  await saveKey(again, brisbane, 2, second);
  await sync(again);
  await sync(b);
  expect((await storedContents(brisbane, current)).slice(2)).toEqual([
    {
      ...edit.content,
      stamp: stamp(A, HIGH, 1),
      units: { note: { value: 'Aisle', base: held } },
    },
    rename.content,
  ]);
  for (const phone of [again, b])
    expect(await ledgerOf(phone)).toMatchObject({
      name: 'Trip',
      expenses: [{ title: 'Supper', note: 'Aisle' }],
    });
});

test.each([NOW - 1, NOW])(
  '[SYNC-480.1] [SYNC-481.1] one wait when the next counter would be 300001 ms ahead, then sync at %i',
  async (time) => {
    const { a, b, A, brisbane, key, held, before } = await windowSeat();
    await editExpense(a, 'Dinner', { note: 'Aisle' });
    await renameGroup(a, 'Trip');
    const [first, edit, rename] = await unsent(a);
    expect(edit.content.stamp).toEqual(stamp(A, NOW - 1, 1));
    const from = mark();
    await sync(a);
    const waiting = ids(await unsent(a));
    const firstStored = await storedContents(brisbane, key);
    const again = await restart(a);
    setClock(again, time);
    await sync(again);
    await sync(b);
    const stillAhead = time < NOW;
    const expected = stillAhead ? edit.content.stamp : stamp(A, HIGH, 1);
    expect(await storedContents(brisbane, key)).toEqual([
      before[0].content,
      {
        ...edit.content,
        stamp: expected,
        units: { note: { value: 'Aisle', base: held } },
      },
      rename.content,
    ]);
    for (const phone of [again, b]) {
      expect(await ledgerOf(phone)).toMatchObject({
        name: 'Trip',
        expenses: [{ note: stillAhead ? 'Window seat' : 'Aisle' }],
      });
      expect(await refusals(phone)).toEqual([]);
    }
    expect(await unsent(again)).toEqual([]);
    expect({ waiting, firstStored, sent: await sentIds(again, from) }).toEqual({
      waiting: [edit.id, rename.id],
      firstStored: [before[0].content],
      sent: [[first.id], [edit.id, rename.id]],
    });
  },
);

test.each([false, true])(
  '[SYNC-480.1] [SYNC-481.1] [SYNC-78.2] [SYNC-97.1] no answer in time, the extra wait ends without confirmation (restart from the in-flight copy %s)',
  async (restoreInterrupted) => {
    const { a, brisbane, key, queue, held } = await blockedBy('version');
    const [first, edit, rename] = queue;
    let interrupted!: string;
    const from = mark();
    // The API accepts the prefix. Withhold the reply past the actual request
    // deadline, then let it through too late to confirm anything.
    let arrived!: () => void;
    const accepted = new Promise<void>((resolve) => {
      arrived = resolve;
    });
    let release!: () => void;
    const delayed = new Promise<void>((resolve) => {
      release = resolve;
    });
    whenAnswered('POST', async () => {
      arrived();
      await delayed;
    });
    await whileItRuns(
      a,
      () => sync(a).finally(arrived),
      async ({ pass, ended }) => {
        try {
          await accepted;
          if (restoreInterrupted) interrupted = await copyOfData(a);
          await pass(59_999);
          expect(ended()).toBe(false);
          await pass(1);
          expect(ended()).toBe(true);
        } finally {
          release();
        }
      },
    );
    loseAnswerTo('POST', 2);
    expect(ids(await unsent(a))).toEqual(ids(queue));
    const again = restoreInterrupted
      ? await restoreData(a, interrupted)
      : await restart(a);
    expect(ids(await unsent(again))).toEqual(ids(queue));
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await sync(again);
      expect(ids(await unsent(again))).toEqual(ids(queue));
    }
    const attempts = await uploads(again, from);
    expect(await downloads(again, from)).toEqual([
      'after=0',
      'after=1',
      'after=1',
    ]);
    const saved = await storedContents(brisbane, key);
    expect(saved.slice(2)).toEqual([
      { ...edit.content, units: { note: { value: 'Aisle', base: held } } },
      rename.content,
    ]);
    for (const batch of attempts.slice(1)) {
      expect(await uploadedContent(again, key, batch, 0)).toEqual(saved[0]);
      expect(await uploadedContent(again, key, batch, 1)).toEqual(saved[2]);
      expect(await uploadedContent(again, key, batch, 2)).toEqual(saved[3]);
    }
    const next = mark();
    await sync(again);
    expect(await sentIds(again, next)).toEqual([ids(queue)]);
    expect(await unsent(again)).toEqual([]);
    expect(await storedContents(brisbane, key)).toEqual(saved);
    expect(attempts.map((each) => ids(each.events))).toEqual([
      [first.id],
      ids(queue),
      ids(queue),
    ]);
  },
);

test('[SYNC-479.1] [SYNC-70.1] the final page and the replacement of a checked edit commit together at every write failure', async () => {
  const {
    a,
    b,
    A,
    B,
    brisbane,
    tokyo,
    key,
    held,
    before: api,
  } = await windowSeat();
  setClock(a, BETWEEN);
  await editExpense(a, 'Dinner', { note: 'Aisle' });
  await sync(a, tokyo);
  const checked = await unsent(a);
  await uploadAs(
    b,
    key,
    Array.from({ length: 100 }, (_, counter) => ({
      version: 1,
      type: 'group',
      id: brisbane,
      stamp: stamp(B, NOW, counter),
      units: { name: { value: `Trip ${counter}` } },
    })),
  );
  const from = mark();
  whenAnswered('GET', async () => noAnswerTo('GET'));
  await sync(a);
  expect(await downloads(a, from)).toEqual(['after=0', 'after=100']);
  expect(await uploads(a, from)).toEqual([]);
  const copy = await copyOfData(a);
  const original = await unsent(a);
  expect(original.map((row) => row.content.stamp)).toEqual([
    held,
    stamp(A, BETWEEN),
  ]);
  const before = await ledgerOf(a);
  expect(before.name).toBe('Trip 98');
  expect(before.expenses[0].note).toBe('Window seat');
  const settled = {
    ...before,
    name: 'Trip 99',
    expenses: [{ ...before.expenses[0], note: 'Aisle' }],
  };
  const repaired = [
    original[0],
    {
      ...original[1],
      content: {
        ...original[1].content,
        stamp: stamp(A, HIGH, 1),
        units: { note: { value: 'Aisle', base: held } },
      },
    },
  ];
  expect(original[0]).toEqual(api[0]);
  expect(ids(original)).toEqual(ids(checked));
  expect(original[1].content).toMatchObject({
    units: { note: { value: 'Aisle', base: held } },
  });
  // No round stores the edit on the API, so each can start with that same
  // unanswered second page and absence from the log.
  noAnswerTo('POST', 500);
  let phone = a;
  let failed = 0;
  let complete = false;
  // Exercise every interruption even on a phone which never moves Aisle.
  // Compare each observation with the two independent expected states below.
  const observations = [];
  for (let nth = 1; nth <= 500; nth += 1) {
    phone = await restoreData(phone, copy);
    const time = BETWEEN + nth * 61_000;
    setApiTime(time);
    setClock(phone, time);
    const broken = failingAtWrite(phone.database, nth);
    const atStart = mark();
    await trySync(phone, broken.database);
    const ledger = await ledgerOf(phone);
    const pending = await unsent(phone);
    const premature = await uploads(phone, atStart);
    const retry = mark();
    await sync(phone);
    const [cursor] = await downloads(phone, retry);
    const retried = await uploads(phone, retry);
    expect(retried).toHaveLength(1);
    observations.push({
      nth,
      cursor,
      ledger,
      pending,
      sent: await Promise.all(
        premature.map((batch) => openedBatch(phone, key, batch)),
      ),
      retry: await openedBatch(phone, key, retried[0]),
      afterQueue: await unsent(phone),
      afterLedger: await ledgerOf(phone),
    });
    if (cursor === 'after=100') failed += 1;
    if (!broken.failed()) {
      complete = true;
      break;
    }
  }
  expect(complete).toBe(true);
  expect(failed).toBeGreaterThan(0);
  expect(await storedEvents(brisbane)).toHaveLength(101);
  expect(observations.at(-1)?.cursor).toBe('after=101');
  expect(observations.at(-1)?.sent).toHaveLength(1);
  for (const [index, { cursor, sent, ...state }] of observations.entries()) {
    expect(['after=100', 'after=101']).toContain(cursor);
    const rolledBack = cursor === 'after=100';
    if (rolledBack) expect(sent).toEqual([]);
    else {
      expect(sent.length).toBeLessThanOrEqual(1);
      for (const post of sent) expect(post).toEqual(repaired);
    }
    expect(state).toEqual({
      nth: index + 1,
      ledger: rolledBack ? before : settled,
      pending: rolledBack ? original : repaired,
      retry: repaired,
      afterQueue: repaired,
      afterLedger: settled,
    });
  }
});

test('[SYNC-479.1] [SYNC-23.5] moves a save from an older form, keeping the version it saw and the already later save based on it', async () => {
  const { a, b, A, brisbane, key, held, replaced } = await windowSeat();
  setClock(a, BETWEEN);
  const [{ id }] = (await ledgerOf(a)).expenses;
  const opened = (await a.expenses.readExpenseToEdit(a.database, id))!;
  const { expense } = opened;
  await editExpense(a, 'Dinner', { note: 'Aisle' });
  // A different expense's note is the same unit name in the same ledger.
  await addExpense(a, { title: 'Lunch', note: 'In the garden' });
  await a.expenses.saveExpense(
    a.database,
    a.identity,
    { ...expense, categoryId: expense.category.id, note: 'Front row' },
    expense,
    {
      groupId: brisbane,
      payerId: expense.payments[0].participant,
      participants: expense.shares.map((share) => share.participant),
    },
    opened.units,
    opened.split,
  );
  setClock(a, HIGH + 1);
  await editExpense(a, 'Dinner', { note: 'Exit row' });
  const queue = await unsent(a);
  const [, aisle, lunch, front, exit] = queue;
  expect(front.content).toMatchObject({
    units: { note: { value: 'Front row', base: replaced } },
  });
  expect(exit.content).toMatchObject({
    stamp: stamp(A, HIGH + 1),
    units: { note: { base: front.content.stamp } },
  });
  setApiTime(HIGH + 1);
  setClock(b, HIGH + 1);
  await sync(a);
  await sync(b);
  for (const phone of [a, b]) {
    const expenses = (await ledgerOf(phone)).expenses;
    expect(expenses.find((each) => each.id === id)?.note).toBe('Exit row');
    expect(expenses.find((each) => each.title === 'Lunch')?.note).toBe(
      'In the garden',
    );
  }
  expect((await storedEvents(brisbane)).map((row) => row.eventId)).toEqual(
    ids(queue),
  );
  expect((await storedContents(brisbane, key)).slice(1)).toEqual([
    {
      ...aisle.content,
      stamp: stamp(A, HIGH, 1),
      units: { note: { value: 'Aisle', base: held } },
    },
    lunch.content,
    {
      ...front.content,
      stamp: stamp(A, HIGH, 2),
      units: { note: { value: 'Front row', base: held } },
    },
    {
      ...exit.content,
      units: { note: { value: 'Exit row', base: stamp(A, HIGH, 2) } },
    },
  ]);
});

test('[SYNC-479.1] [SYNC-13.1] moving the note cannot displace a still later change on the other phone or undo a permanent deletion', async () => {
  const { a, b, A, B, brisbane, key } = await windowSeat();
  const [{ id }] = (await ledgerOf(a)).expenses;
  setClock(a, BETWEEN);
  await editExpense(a, 'Dinner', { note: 'Aisle' });
  await uploadAs(b, key, [
    {
      version: 1,
      type: 'expense',
      id,
      stamp: stamp(B, HIGH + 1),
      units: { note: { value: 'Gate 9' } },
    },
  ]);
  await sync(a);
  await sync(b);
  for (const phone of [a, b])
    expect((await ledgerOf(phone)).expenses[0].note).toBe('Gate 9');
  await uploadAs(b, key, [
    {
      version: 1,
      type: 'expense',
      id,
      stamp: stamp(B, HIGH + 2),
      deleted: true,
    },
  ]);
  await sync(a);
  await sync(b);
  for (const phone of [a, b]) expect(await titles(phone)).toEqual([]);
  expect((await storedContents(brisbane, key))[2]).toMatchObject({
    stamp: stamp(A, HIGH, 1),
    units: { note: { value: 'Aisle', base: stamp(A) } },
  });
});

test('[SYNC-69.3] [SYNC-480.1] [SYNC-481.1] an empty page promising more does not prove absence or cause a second hold', async () => {
  const { a, b, A, B, brisbane, key, held } = await windowSeat();
  setClock(a, BETWEEN);
  await editExpense(a, 'Dinner', { note: 'Aisle' });
  const [first, edit] = await unsent(a);
  await uploadAs(
    b,
    key,
    Array.from({ length: 100 }, (_, counter) => ({
      version: 1,
      type: 'group',
      id: brisbane,
      stamp: stamp(B, NOW, counter),
      units: { name: { value: `Trip ${counter}` } },
    })),
  );
  const from = mark();
  whenAnswered('GET', async () =>
    answerNext('GET', 200, { events: [], more: true }),
  );
  // The download following the prefix must not make the app upload again
  // during the same sync, even when it reaches the end this time.
  await sync(a);
  const waiting = ids(await unsent(a));
  const afterFirst = await downloads(a, from);
  await sync(a);
  await sync(b);
  expect(afterFirst).toEqual(['after=0', 'after=100', 'after=100']);
  expect((await ledgerOf(a)).name).toBe('Trip 99');
  expect({
    waiting,
    sent: await sentIds(a, from),
    last: (await storedContents(brisbane, key)).at(-1),
  }).toEqual({
    waiting: [edit.id],
    sent: [[first.id], [edit.id]],
    last: {
      ...edit.content,
      stamp: stamp(A, HIGH, 1),
      units: { note: { base: held, value: 'Aisle' } },
    },
  });
  for (const phone of [a, b])
    expect((await ledgerOf(phone)).expenses[0].note).toBe('Aisle');
});

test('[SYNC-479.1] one two-unit save stays whole when only the note was overtaken and another phone changed the title in between', async () => {
  const { a, b, A, brisbane, key, held } = await windowSeat();
  setClock(a, BETWEEN);
  await editExpense(a, 'Dinner', { title: 'Supper', note: 'Aisle' });
  const [, saved] = await unsent(a);
  setClock(b, BETWEEN + 30_000);
  await editExpense(b, 'Dinner', { title: 'Brunch' });
  await sync(b);
  await sync(a);
  await sync(b);
  const stored = await storedEvents(brisbane);
  expect(stored).toHaveLength(3);
  expect(stored[2].eventId).toEqual(saved.id);
  const last = (await storedContents(brisbane, key))[2];
  for (const phone of [a, b])
    expect((await ledgerOf(phone)).expenses[0]).toMatchObject({
      title: 'Supper',
      note: 'Aisle',
    });
  expect(last).toMatchObject({
    stamp: stamp(A, HIGH, 1),
    units: { title: { value: 'Supper' }, note: { value: 'Aisle', base: held } },
  });
});

test.each([299_999, 300_000])(
  '[SYNC-479.1] [SYNC-480.1] a full counter %i ms ahead needs the next millisecond, with the same five-minute limit',
  async (ahead) => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { b, A, brisbane, key } = setup;
    await editExpense(setup.a, 'Dinner', { note: 'Window seat' });
    const [first] = await unsent(setup.a);
    const copy = await copyOfData(setup.a);
    // Give the API the last possible counter under this very ID. The restored
    // phone still has its earlier copy, with counter zero.
    const held = stamp(A, NOW + ahead, Number.MAX_SAFE_INTEGER);
    const original = { ...first.content, stamp: held };
    const envelope = {
      groupId: brisbane,
      eventId: first.id,
      deviceId: A,
      epoch: 1,
    };
    await uploadAs(setup.a, key, [
      new Prepared(first.id, sealed(key, envelope, original)),
    ]);
    const a = await restoreData(setup.a, copy);
    setClock(a, NOW);
    await editExpense(a, 'Dinner', { note: 'Aisle' });
    const [, edit] = await unsent(a);
    const from = mark();
    await sync(a);
    setClock(a, NOW + 1);
    await sync(a);
    await sync(b);
    expect((await storedEvents(brisbane)).map((each) => each.eventId)).toEqual([
      first.id,
      edit.id,
    ]);
    expect({
      uploads: await sentIds(a, from),
      contents: await storedContents(brisbane, key),
    }).toEqual({
      uploads:
        ahead === 300_000 ? [[first.id], [edit.id]] : [[first.id, edit.id]],
      contents: [
        original,
        {
          ...edit.content,
          stamp: stamp(A, NOW + ahead + 1),
          units: { note: { base: held, value: 'Aisle' } },
        },
      ],
    });
    for (const phone of [a, b])
      expect((await ledgerOf(phone)).expenses[0].note).toBe('Aisle');
  },
);

async function padPage(b: Phone, key: Uint8Array, B: string, count = 100) {
  await uploadAs(
    b,
    key,
    Array.from({ length: count }, (_, counter) => ({
      version: 1,
      type: 'group',
      id: b.brisbane,
      stamp: stamp(B, NOW, counter),
      units: { name: { value: 'Trip ' + counter } },
    })),
  );
}

async function interruptAt100(a: Phone) {
  const from = mark();
  whenAnswered('GET', async () => noAnswerTo('GET'));
  await sync(a);
  expect(await downloads(a, from)).toEqual(['after=0', 'after=100']);
  expect(await uploads(a, from)).toEqual([]);
}

test('[SYNC-479.1] [SYNC-96.2] two forms name different notes even when the first page makes their stamps equal', async () => {
  const { a, b, A, B, key, brisbane, held, replaced, before } =
    await windowSeat();
  const [{ id }] = (await ledgerOf(a)).expenses;
  const open = async () =>
    (await a.expenses.readExpenseToEdit(a.database, id))!;
  const save = async (
    { expense, units, split }: Awaited<ReturnType<typeof open>>,
    note: string,
  ) =>
    a.expenses.saveExpense(
      a.database,
      a.identity,
      { ...expense, categoryId: expense.category.id, note },
      expense,
      {
        groupId: brisbane,
        payerId: expense.payments[0].participant,
        participants: expense.shares.map((share) => share.participant),
      },
      units,
      split,
    );
  const windowForm = await open();
  setClock(a, HIGH);
  await editExpense(a, 'Dinner', { note: 'Aisle' });
  const aisleForm = await open();
  setClock(a, HIGH + 1);
  setClock(b, HIGH + 1);
  setApiTime(HIGH + 1);
  await save(windowForm, 'Front row');
  await save(aisleForm, 'Exit row');
  const queue = await unsent(a);
  const [, aisle, front, exit] = queue;
  expect(queue.slice(1).map((row) => row.content)).toMatchObject([
    { stamp: held, units: { note: { base: replaced } } },
    { stamp: stamp(A, HIGH + 1), units: { note: { base: replaced } } },
    { stamp: stamp(A, HIGH + 1, 1), units: { note: { base: held } } },
  ]);
  await padPage(b, key, B);
  await interruptAt100(a);
  expect((await unsent(a)).map((row) => row.content.stamp)).toEqual([
    held,
    held,
    front.content.stamp,
    exit.content.stamp,
  ]);
  const again = await restart(a);
  const from = mark();
  await sync(again);
  await sync(b);
  expect(await downloads(again, from)).toEqual(['after=100', 'after=101']);
  expect(await sentIds(again, from)).toEqual([ids(queue)]);
  const raised = stamp(A, HIGH, 1);
  const expected = [
    before[0],
    {
      ...aisle,
      content: {
        ...aisle.content,
        stamp: raised,
        units: { note: { value: 'Aisle', base: held } },
      },
    },
    {
      ...front,
      content: {
        ...front.content,
        units: { note: { value: 'Front row', base: held } },
      },
    },
    {
      ...exit,
      content: {
        ...exit.content,
        units: { note: { value: 'Exit row', base: raised } },
      },
    },
  ];
  expect(
    await openedBatch(again, key, (await uploads(again, from))[0]),
  ).toEqual(expected);
  expect((await storedContents(brisbane, key)).slice(101)).toEqual(
    expected.slice(1).map((event) => event.content),
  );
  for (const phone of [again, b])
    expect((await ledgerOf(phone)).expenses[0].note).toBe('Exit row');
});

test('[SYNC-479.1] [SYNC-13.1] settlement cannot replay a raised note over a tombstone from the previous page', async () => {
  const { a, b, A, B, key, brisbane, held } = await windowSeat();
  const [{ id }] = (await ledgerOf(a)).expenses;
  setClock(a, BETWEEN);
  await editExpense(a, 'Dinner', { note: 'Aisle' });
  const [first, edit] = await unsent(a);
  await uploadAs(b, key, [
    {
      type: 'expense',
      id,
      version: 1,
      stamp: stamp(B, NOW - 1),
      deleted: true,
    },
  ]);
  await padPage(b, key, B, 99);
  await interruptAt100(a);
  expect(await titles(a)).toEqual([]);
  const again = await restart(a);
  const from = mark();
  await sync(again);
  await sync(b);
  for (const phone of [again, b]) expect(await titles(phone)).toEqual([]);
  expect(await sentIds(again, from)).toEqual([[first.id, edit.id]]);
  expect(
    (await storedEvents(brisbane)).slice(101).map((row) => row.eventId),
  ).toEqual([edit.id]);
  expect((await storedContents(brisbane, key)).at(-1)).toEqual({
    ...edit.content,
    stamp: stamp(A, HIGH, 1),
    units: { note: { value: 'Aisle', base: held } },
  });
});

test.each([false, true])(
  '[SYNC-87.2] [SYNC-86.2] Tokyo checked a never-sent event before its first clock refusal (mixed with an unanswered ID %s)',
  async (mixed) => {
    const { a, b, A, key, tokyo, brisbane } = await twoPhones({
      tokyoShared: true,
    });
    setClock(a, HIGH);
    if (mixed) {
      await addExpense(a, { title: 'Lunch' });
      setClock(a, NOW);
      noAnswerTo('POST');
      await sync(a);
      setClock(a, HIGH);
    }
    await addExpense(a);
    const queue = await unsent(a);
    expect(queue.at(-1)?.content.stamp).toEqual(stamp(A, HIGH, mixed ? 1 : 0));
    setClock(a, NOW);
    const check = mark();
    await sync(a, tokyo);
    expect(await downloads(a, check, tokyo)).toEqual(['after=0']);
    expect(await uploads(a, check)).toEqual([]);
    expect(await unsent(a)).toEqual(queue);
    const again = await restart(a);
    setApiTime(NOW - 1);
    whenAnswered('GET', async () => setClock(again, NOW + HOUR));
    const from = mark();
    await sync(again);
    const attempts = await uploads(again, from);
    expect(attempts.map((post) => post.status)).toEqual([401, 200]);
    expect(await openedBatch(again, key, attempts[0])).toEqual(queue);
    const next = queue.map((row) =>
      row === queue.at(-1)
        ? {
            ...row,
            content: {
              ...row.content,
              stamp: stamp(A, mixed ? HIGH + 1 : NOW - 1),
            },
          }
        : row,
    );
    await sync(b);
    expect(await titles(b)).toEqual(mixed ? ['Dinner', 'Lunch'] : ['Dinner']);
    expect(await unsent(again)).toEqual([]);
    expect({
      retry: await openedBatch(again, key, attempts[1]),
      stored: await storedContents(brisbane, key),
    }).toEqual({ retry: next, stored: next.map((row) => row.content) });
  },
);

test('[SYNC-481.1] [SYNC-86.2] recovering the key after an unanswered fallback cannot raise Aisle even when it never arrived', async () => {
  const {
    a,
    b,
    brisbane,
    current,
    second,
    held,
    queue: [first, edit, rename],
  } = await blockedBy('key');
  const from = mark();
  await sync(a);
  noAnswerTo('POST');
  await sync(a);
  const again = await restart(a);
  await saveKey(again, brisbane, 2, second);
  await sync(again);
  await sync(b);
  const expected = [
    {
      ...edit,
      content: {
        ...edit.content,
        units: { note: { value: 'Aisle', base: held } },
      },
    },
    rename,
  ];
  const attempts = await uploads(again, from);
  expect(attempts.map((post) => ids(post.events))).toEqual([
    [first.id],
    ids(expected),
    ids(expected),
  ]);
  for (const post of attempts.slice(1))
    expect(await openedBatch(again, current, post)).toEqual(expected);
  expect((await storedContents(brisbane, current)).slice(2)).toEqual(
    expected.map((row) => row.content),
  );
  for (const phone of [again, b])
    expect(await ledgerOf(phone)).toMatchObject({
      name: 'Trip',
      expenses: [{ title: 'Supper', note: 'Window seat' }],
    });
});

const gaps = [
  { path: 'snapshot', rule: '[SYNC-127.4]' },
  {
    path: 'continue',
    rule: '[SYNC-171.1] [SYNC-173.2] [SYNC-138.1] [SYNC-139.1]',
  },
];

/** B has read through the last page but the last cursor it sent was 100. */
async function skipHistory(a: Phone, b: Phone, path: string) {
  const from = mark();
  await sync(b);
  expect(await downloads(b, from)).toEqual(['after=0', 'after=100']);
  expect((await ledgerOf(b)).name).toBe('Trip 99');
  const through = (await storedEvents(a.brisbane)).at(-1)!.sequence;
  if (path === 'snapshot') {
    expect(await sentSnapshot(b, a)).toMatchObject({ sequence: through });
    expect(await takeSnapshot(a)).toEqual({ outcome: 'imported' });
  } else {
    everyClockAt({ a, b }, AWAY);
    await cleanUpAt(AWAY);
    expect(await storedEvents(a.brisbane)).toEqual([]);
    // Asking sets B's waiting flag without advancing its recorded progress.
    expect(await takeSnapshot(b)).toEqual({ outcome: 'none' });
    const atGap = mark();
    whenAnswered('GET', async () => noAnswerTo('GET'));
    await sync(a);
    expect((await sentBy(a, atGap)).map((r) => [r.path, r.status])).toEqual([
      [`/groups/${a.brisbane}/events?after=100`, 410],
      [`/groups/${a.brisbane}/events?after=${through}`, undefined],
    ]);
  }
  return through;
}

/** Only A's saves, in the API's sequence order, including the decrypted bases. */
async function storedBy(group: string, device: string, key: Uint8Array) {
  const contents = await storedContents(group, key);
  return (await storedEvents(group))
    .map(({ sequence, eventId, deviceId, epoch }, i) => ({
      sequence,
      id: eventId,
      deviceId,
      epoch,
      content: contents[i],
    }))
    .filter((row) => row.deviceId === device);
}

const storedAt = (
  event: { id: string; content: unknown },
  deviceId: string,
  sequence: number,
) => ({
  id: event.id,
  content: event.content,
  deviceId,
  epoch: 1,
  sequence,
});

test.each(gaps)(
  '[SYNC-485.1] $rule [SYNC-115.1] $path skips an unread page permanently before the first eligible upload',
  async ({ path }) => {
    const { a, b, A, B, key, brisbane, before, held } = await windowSeat();
    setClock(a, BETWEEN);
    await editExpense(a, 'Dinner', { note: 'Aisle' });
    await renameGroup(a, 'Journey');
    const [, edit, rename] = await unsent(a);
    await padPage(b, key, B);
    await interruptAt100(a);
    const pending = await unsent(a);
    expect(pending.map((event) => event.content.stamp)).toEqual([
      held,
      stamp(A, BETWEEN),
      stamp(A, BETWEEN, 1),
    ]);
    expect(await skipHistory(a, b, path)).toBe(101);
    expect(await unsent(a)).toEqual(pending);
    const again = await restart(a);
    const start = mark();
    expect(await sendSnapshot(again, b)).toEqual({ outcome: 'unsent-events' });
    expect(await sentBy(again, start)).toEqual([]);
    noAnswerTo('POST');
    await sync(again);
    const expected = [
      before[0],
      {
        ...edit,
        content: {
          ...edit.content,
          units: { note: { value: 'Aisle', base: held } },
        },
      },
      rename,
    ];
    expect(await unsent(again)).toEqual(expected);
    const last = await restart(again);
    await sync(last);
    const posted = await uploads(last, start);
    expect(posted.map((batch) => ids(batch.events))).toEqual([
      ids(expected),
      ids(expected),
    ]);
    for (const post of posted)
      expect(await openedBatch(last, key, post)).toEqual(expected);
    expect(await downloads(last, start)).toEqual([
      'after=101',
      'after=101',
      'after=101',
    ]);
    expect(await unsent(last)).toEqual([]);
    const kept = path === 'snapshot';
    const finalCursor = kept ? 103 : 104;
    expect(posted.map((batch) => batch.status)).toEqual([undefined, 200]);
    expect(await storedBy(brisbane, A, key)).toEqual([
      storedAt(expected[0], A, kept ? 1 : 102),
      storedAt(expected[1], A, finalCursor - 1),
      storedAt(expected[2], A, finalCursor),
    ]);
    expect(await storedEvents(brisbane)).toHaveLength(kept ? 103 : 3);
    await sync(b);
    for (const phone of [last, b])
      expect(await ledgerOf(phone)).toMatchObject({
        name: 'Journey',
        expenses: [{ note: 'Window seat' }],
      });
    expect(await ledgerOf(last)).toEqual(await ledgerOf(b));
    const end = mark();
    await sync(last);
    await sync(b);
    for (const phone of [last, b]) {
      expect(await downloads(phone, end)).toEqual(['after=' + finalCursor]);
      expect(await uploads(phone, end)).toEqual([]);
    }
  },
);

test.each(gaps)(
  '[SYNC-485.1] [SYNC-161.1] $rule a $path gap requeues a confirmed prefix ahead of the waiting suffix',
  async ({ path }) => {
    const { a, b, A, B, key, held, before, brisbane } = await windowSeat();
    setClock(a, BETWEEN);
    await addExpense(a, { title: 'Lunch' });
    await editExpense(a, 'Dinner', { note: 'Aisle' });
    const [, lunch, edit] = await unsent(a);
    expect(lunch.content.stamp).toEqual(stamp(A, BETWEEN));
    expect(edit.content.stamp).toEqual(stamp(A, BETWEEN, 1));
    await padPage(b, key, B);
    whenAnswered('GET', async () =>
      answerNext('GET', 200, { events: [], more: true }),
    );
    whenAnswered('POST', async () => noAnswerTo('GET'));
    const from = mark();
    await sync(a);
    expect(await downloads(a, from)).toEqual([
      'after=0',
      'after=100',
      'after=100',
    ]);
    const [prefix] = await uploads(a, from);
    expect(prefix.status).toBe(200);
    const first = await openedBatch(a, key, prefix);
    const waiting = ids(await unsent(a));
    const initial = await storedBy(brisbane, A, key);
    const through = await skipHistory(a, b, path);
    const again = await restart(a);
    const expected = [
      lunch,
      {
        ...edit,
        content: {
          ...edit.content,
          units: { note: { value: 'Aisle', base: held } },
        },
      },
    ];
    expect(await unsent(again)).toEqual(expected);
    const next = mark();
    await sync(again);
    const reads = await downloads(again, next);
    const retry = await uploads(again, next);
    expect(retry.map((post) => [post.status, ids(post.events)])).toEqual([
      [200, ids(expected)],
    ]);
    expect(await openedBatch(again, key, retry[0])).toEqual(expected);
    await sync(b);
    const kept = path === 'snapshot';
    const peer = await ledgerOf(b);
    expect(peer.name).toBe('Trip 99');
    expect(await titles(b)).toEqual(['Dinner', 'Lunch']);
    expect(peer.expenses.find((item) => item.title === 'Dinner')?.note).toBe(
      'Window seat',
    );
    // Continue changes only the cursor. A did not receive B's last rename.
    expect(await ledgerOf(again)).toEqual(
      kept ? peer : { ...peer, name: 'Trip 98' },
    );
    expect(await unsent(again)).toEqual([]);
    const stored = await storedBy(brisbane, A, key);
    const count = (await storedEvents(brisbane)).length;
    const end = mark();
    await sync(again);
    await sync(b);
    const cursors = [await downloads(again, end), await downloads(b, end)];
    for (const phone of [again, b])
      expect(await uploads(phone, end)).toEqual([]);
    const finalCursor = kept ? 103 : 104;
    expect({
      first,
      waiting,
      initial,
      through,
      reads,
      stored,
      count,
      cursors,
    }).toEqual({
      first: [before[0], lunch],
      waiting: [edit.id],
      initial: [storedAt(before[0], A, 1), storedAt(lunch, A, 102)],
      through: 102,
      reads: ['after=102', 'after=102'],
      stored: [
        ...(kept ? [storedAt(before[0], A, 1)] : []),
        storedAt(lunch, A, kept ? 102 : 103),
        storedAt(expected[1], A, finalCursor),
      ],
      count: kept ? 103 : 2,
      cursors: [['after=' + finalCursor], ['after=' + finalCursor]],
    });
  },
);

test('[SYNC-486.1] [SYNC-479.1] [SHARING-276.3] leaving after a complete download still puts Aisle after Window seat', async () => {
  const { a, b, A, key, brisbane, held, before } = await windowSeat();
  setClock(a, BETWEEN);
  await editExpense(a, 'Dinner', { note: 'Aisle' });
  const [, edit] = await unsent(a);
  expect(edit.content.stamp).toEqual(stamp(A, BETWEEN));
  const from = mark();
  expect(
    await on(a, () => a.sharing.leaveSharedGroup(a.database, brisbane)),
  ).toEqual({ outcome: 'left' });
  const events = `/groups/${brisbane}/events`;
  expect(
    (await sentBy(a, from)).map((r) => [r.method, r.path, r.status]),
  ).toEqual([
    ['GET', events + '?after=0', 200],
    ['POST', events, 200],
    ['GET', events + '?after=1', 200],
    ['POST', `/groups/${brisbane}/leave`, 200],
  ]);
  expect(await unsent(a)).toEqual([]);
  const [post] = await uploads(a, from);
  const raised = {
    ...edit,
    content: {
      ...edit.content,
      stamp: stamp(A, HIGH, 1),
      units: { note: { value: 'Aisle', base: held } },
    },
  };
  await sync(b);
  expect({
    upload: await openedBatch(a, key, post),
    stored: await storedBy(brisbane, A, key),
    notes: [
      (await ledgerOf(a)).expenses[0].note,
      (await ledgerOf(b)).expenses[0].note,
    ],
  }).toEqual({
    upload: [before[0], raised],
    stored: [storedAt(before[0], A, 1), storedAt(raised, A, 2)],
    notes: ['Aisle', 'Aisle'],
  });
});

test.each([false, true])(
  '[SYNC-486.1] [SHARING-276.3] [SYNC-90.2] the sync before leaving sends the eligible suffix even behind a queued ordinary sync (coalesced %s)',
  async (coalesced) => {
    const { a, b, A, B, brisbane, key, held, before } = await windowSeat();
    setClock(a, BETWEEN);
    await editExpense(a, 'Dinner', { note: 'Aisle' });
    await renameGroup(a, 'Trip');
    const queue = await unsent(a);
    const [, edit, rename] = queue;
    expect(edit.content.stamp).toEqual(stamp(A, BETWEEN));
    if (coalesced) await padPage(b, key, B, 99);
    await uploadAs(b, key, [
      {
        version: 2,
        type: 'group',
        id: brisbane,
        stamp: stamp(B, NOW, 100),
        units: { name: { value: 'New' } },
      },
    ]);
    const leave = () =>
      on(a, () => a.sharing.leaveSharedGroup(a.database, brisbane));
    const from = mark();
    if (coalesced) {
      // The running download fails. Only the already queued turn can send.
      let queued!: Promise<void>;
      let leaving!: ReturnType<typeof leave>;
      whenAnswered('GET', async () => {
        queued = sync(a);
        leaving = leave();
        noAnswerTo('GET');
      });
      // A first page with more events forces a second GET in the running sync.
      await sync(a);
      await queued;
      expect(await leaving).toEqual({ outcome: 'left' });
    } else expect(await leave()).toEqual({ outcome: 'left' });
    expect(await downloads(a, from)).toEqual(
      coalesced
        ? ['after=0', 'after=100', 'after=100', 'after=100']
        : ['after=0', 'after=1'],
    );
    const posts = await uploads(a, from);
    expect(posts.map((batch) => ids(batch.events))).toEqual([ids(queue)]);
    expect(await openedBatch(a, key, posts[0])).toEqual([
      before[0],
      {
        ...edit,
        content: {
          ...edit.content,
          units: { note: { base: held, value: 'Aisle' } },
        },
      },
      rename,
    ]);
    expect((await sentBy(a, from)).at(-1)?.path).toBe(
      '/groups/' + brisbane + '/leave',
    );
    expect(await unsent(a)).toEqual([]);
  },
);

test.each(['download failure', 'full group', 'lost upload reply'])(
  '[SHARING-276.3] [SYNC-486.1] leaving still goes ahead with unconfirmed writes in the copy after %s',
  async (failure) => {
    const { a, brisbane, before } = await windowSeat();
    await editExpense(a, 'Dinner', { note: 'Aisle' });
    await addExpense(a, { title: 'Taxi' });
    const queue = await unsent(a);
    expect(queue).toHaveLength(3);
    if (failure === 'download failure') noAnswerTo('GET');
    else if (failure === 'full group')
      await setStoredBytes(brisbane, 10_485_760);
    else loseAnswerTo('POST');
    const from = mark();
    expect(
      await on(a, () => a.sharing.leaveSharedGroup(a.database, brisbane)),
    ).toEqual({ outcome: 'left' });
    expect((await sentBy(a, from)).at(-1)?.path).toBe(
      '/groups/' + brisbane + '/leave',
    );
    expect(ids(await unsent(a))).toEqual(ids(queue));
    expect(await titles(a)).toEqual(['Dinner', 'Taxi']);
    expect((await storedEvents(brisbane)).map((row) => row.eventId)).toEqual(
      ids(failure === 'lost upload reply' ? queue : before),
    );
    const posts = await uploads(a, from);
    expect(posts.map((batch) => ids(batch.events))).toEqual(
      failure === 'download failure' ? [] : [ids(queue)],
    );
    if (failure === 'full group') expect(posts[0].status).toBe(413);
  },
);
