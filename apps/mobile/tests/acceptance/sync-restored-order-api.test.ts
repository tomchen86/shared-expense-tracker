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
  endWorld,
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
  setEpoch,
  setClock,
  startWorld,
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
import { whileItRuns } from './sync-snapshot-app';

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

beforeEach(startWorld);
afterEach(endWorld);

test.each([
  { position: 100, interrupt: false, deleted: false },
  { position: 101, interrupt: false, deleted: false },
  { position: 101, interrupt: true, deleted: false },
  { position: 101, interrupt: true, deleted: true },
])(
  '[SYNC-92.3] [SYNC-28.3] keeps the received winner when its own title comes back at $position (restart $interrupt, permanent deletion $deleted)',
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

test('[SYNC-479.1] [SYNC-96.2] a later page owns the next edit too, even after a restart between the two pages', async () => {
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
  await sync(setup.a);
  expect((await storedContents(brisbane, key)).slice(99)).toEqual(
    original.map((each) => each.content),
  );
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
  expect(await uploadedContent(a, key, retry, 0)).toEqual(original[0].content);
  expect(await uploadedContent(a, key, retry, 1)).toEqual(original[1].content);
  expect(await storedEvents(brisbane)).toHaveLength(101);
  await sync(b);
  for (const phone of [a, b])
    expect((await ledgerOf(phone)).expenses[0].note).toBe('Aisle');
  await editExpense(a, 'Dinner', { note: 'Exit row' });
  expect((await unsent(a))[0].content).toMatchObject({
    units: { note: { base: stamp(A, HIGH + 1) } },
  });
});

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

test.each([false, true])(
  '[SYNC-479.1] [SYNC-133.1] [SYNC-424.1] preserves both own money versions (B saw the raised amounts before editing %s)',
  async (sawLater) => {
    const setup = await twoPhones({ expenses: ['Dinner'], tokyoShared: true });
    const { A, b, tokyo, brisbane, key } = setup;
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
    await sync(a);
    await sync(b);
    const values = async (phone: Phone) => [
      (await ledgerOf(phone)).expenses[0].amountMinor,
      (await repaymentsOf(phone))[0].amountMinor,
    ];
    const after = [await values(a), await values(b)];

    // In both cases B's bases are later than the provisional stamps. Only
    // the phone that saw A's raised amounts names those new versions.
    const saved = await storedContents(brisbane, key);
    expect((await storedEvents(brisbane)).map((row) => row.eventId)).toEqual(
      ids(initial),
    );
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
        [14000, 7000],
        [14000, 7000],
      ],
    });
    expect((await storedContents(brisbane, key)).slice(4)).toMatchObject([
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

test.each(['key', 'version'] as const)(
  '[SYNC-480.1] [SYNC-481.1] [SYNC-73.2] [SYNC-74.2] [SYNC-76.2] the %s barrier never clears, but only the first sync withholds the suffix',
  async (blocker) => {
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
    const kept = (await storedEvents(brisbane)).map((row) => row.eventId);
    await sync(a, tokyo);
    expect(await unsent(a, tokyo)).toEqual([]);
    expect((await storedEvents(tokyo)).map((row) => row.eventId)).toEqual([
      other.id,
    ]);

    const again = await restart(a);
    const next = mark();
    await sync(again);
    const second = await sentIds(again, next);
    const after = await unsent(again);
    const last = mark();
    await renameGroup(again, 'Journey');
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
      lastId,
    ]);
    expect((await storedContents(brisbane, current)).slice(2, 4)).toEqual([
      {
        ...edit.content,
        stamp: stamp(A, BETWEEN),
        units: { note: { value: 'Aisle', base: held } },
      },
      rename.content,
    ]);
    expect(await refusals(again)).toEqual([]);
    expect(await titles(again)).toEqual(['Dinner']);
    if (blocker === 'key') {
      await sync(b);
      expect(await ledgerOf(b)).toMatchObject({
        name: 'Journey',
        expenses: [{ title: 'Supper', note: 'Window seat' }],
      });
      expect(await refusals(b)).toEqual([]);
    }
    expect({ prefix, kept, waiting: ids(waiting), second, after }).toEqual({
      prefix: [[first.id]],
      kept: [first.id, expect.any(String)],
      waiting: [edit.id, rename.id],
      second: [[edit.id, rename.id]],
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

test('[SYNC-480.1] [SYNC-481.1] [SYNC-78.2] [SYNC-97.1] no upload gets an answer in time, but the extra wait still ends and no event is confirmed', async () => {
  const { a, brisbane, key, queue, held } = await blockedBy('version');
  const [first, edit, rename] = queue;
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
  const again = await restart(a);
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
});

test('[SYNC-479.1] [SYNC-70.1] the final page and the replacement of a checked edit commit together at every write failure', async () => {
  const { a, b, A, B, brisbane, tokyo, key, held } = await windowSeat();
  setClock(a, BETWEEN);
  await editExpense(a, 'Dinner', { note: 'Aisle' });
  await sync(a, tokyo);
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
  // No round stores the edit on the API, so each can start with that same
  // unanswered second page and absence from the log.
  noAnswerTo('POST', 500);
  let phone = a;
  let failed = 0;
  let complete = false;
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
    const retry = mark();
    await sync(phone);
    const [cursor] = await downloads(phone, retry);
    if (cursor === 'after=100') {
      expect(ledger).toEqual(before);
      expect(pending).toEqual(original);
      expect(await uploads(phone, atStart)).toHaveLength(1);
      failed += 1;
    } else {
      expect(cursor).toBe('after=101');
      expect(ledger.name).toBe('Trip 99');
      expect(pending).toEqual(await unsent(phone));
    }
    if (!broken.failed()) {
      complete = true;
      break;
    }
  }
  expect(complete).toBe(true);
  expect(failed).toBeGreaterThan(0);
  expect(await storedEvents(brisbane)).toHaveLength(101);
  expect(await unsent(phone)).toEqual([
    original[0],
    {
      ...original[1],
      content: {
        ...original[1].content,
        stamp: stamp(A, HIGH, 1),
        units: { note: { value: 'Aisle', base: held } },
      },
    },
  ]);
  expect((await ledgerOf(phone)).expenses[0].note).toBe('Aisle');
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
