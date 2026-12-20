import {
  HOUR,
  NOW,
  changeRepayment,
  copyOfData,
  downloads,
  editExpense,
  endWorld,
  giveKey,
  ledgerOf,
  loseAnswerOn,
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
  sentBy,
  setApiTime,
  setClock,
  setEpoch,
  startWorld,
  storedContents,
  storedEvents,
  sync,
  takeKey,
  titles,
  twoPhones,
  unsent,
  uploadAs,
  uploadedContent,
  uploads,
  whenAnswered,
  type Phone,
} from './sync-loop-app';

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

const HIGH = NOW + 300_000;
const stamp = (device: string, ms = HIGH, counter = 0) => ({
  ms,
  counter,
  device,
});
const ids = (events: readonly { id: string }[]) => events.map((row) => row.id);
const noteOn = async (phone: Phone) => (await ledgerOf(phone)).expenses[0].note;

async function expectDrained(...phones: Phone[]) {
  for (const phone of phones) {
    expect(await unsent(phone)).toEqual([]);
    expect(await refusals(phone)).toEqual([]);
  }
}

test.each([
  { miss: false, interrupt: false, firstPage: 'readable' },
  {
    miss: true,
    interrupt: false,
    firstPage: '[SYNC-73.2] missing the old key',
  },
  { miss: true, interrupt: true, firstPage: '[SYNC-73.2] missing the old key' },
])(
  '[SYNC-92.3] [SYNC-77.1] [SYNC-51.1] a restored title retried under epoch 2 yields to Brunch (first page $firstPage, restart before echo $interrupt)',
  async ({ miss, interrupt }) => {
    const { a, b, A, B, brisbane, key } = await twoPhones({
      expenses: ['Dinner'],
    });
    setClock(a, NOW + HOUR);
    await editExpense(a, 'Dinner', { title: 'Supper' });
    const [supper] = await unsent(a);
    expect(supper.content.stamp).toEqual(stamp(A, NOW + HOUR));
    const copy = await copyOfData(a);
    setClock(a, NOW);
    await sync(a);
    setClock(b, NOW + 120_000);
    setApiTime(NOW + 120_000);
    await editExpense(b, 'Dinner', { title: 'Brunch' });
    const [brunch] = await unsent(b);
    await sync(b);
    const original = await storedEvents(brisbane);
    expect(original).toMatchObject([
      { sequence: 1, eventId: supper.id, deviceId: A, epoch: 1 },
      { sequence: 2, eventId: brunch.id, deviceId: B, epoch: 1 },
    ]);
    expect(await storedContents(brisbane, key)).toEqual([
      { ...supper.content, stamp: stamp(A, NOW) },
      brunch.content,
    ]);
    expect(brunch.content.stamp).toEqual(stamp(B, NOW + 120_000));

    const restored = await restoreData(a, copy);
    const later = NOW + 180_000;
    setClock(restored, later);
    setApiTime(later);
    const current = randomKey();
    await setEpoch(brisbane, 2);
    await saveKey(restored, brisbane, 2, current);
    const path = '/groups/' + brisbane + '/events';
    if (miss) {
      takeKey(restored, brisbane, 1);
      whenAnswered('POST', async () => {
        // Restore only the old secure-store entry. The upload epoch stays 2.
        giveKey(restored, brisbane, 1, key);
        if (interrupt) loseAnswerOn('GET', path);
      });
    }
    const from = mark();
    await sync(restored);
    expect(
      (await sentBy(restored, from))
        .filter((r) => r.path === path || r.path.startsWith(path + '?'))
        .map((r) => [r.method, r.path, r.status]),
    ).toEqual([
      ['GET', path + '?after=0', 200],
      ['POST', path, 200],
      [
        'GET',
        path + (miss ? '?after=0' : '?after=2'),
        interrupt ? undefined : 200,
      ],
    ]);
    const [retry] = await uploads(restored, from);
    expect(retry.epoch).toBe(2);
    expect(ids(retry.events)).toEqual([supper.id]);
    expect(await uploadedContent(restored, current, retry, 0)).toEqual({
      ...supper.content,
      stamp: stamp(A, miss ? later : NOW),
    });
    expect(await unsent(restored)).toEqual([]);
    const last = interrupt ? await restart(restored) : restored;
    if (miss) {
      // A negative lookup may last through this sync. With the echo
      // interrupted, the first download after restart must still start at 0.
      const resume = mark();
      await sync(last);
      const cursors = await downloads(last, resume);
      if (interrupt) expect(cursors).toEqual(['after=0']);
      else expect([['after=0'], ['after=2']]).toContainEqual(cursors);
    }
    const end = mark();
    await sync(last);
    await sync(b);
    expect(await downloads(last, end)).toEqual(['after=2']);
    expect(await downloads(b, end)).toEqual(['after=2']);
    expect(await uploads(last, from)).toHaveLength(1);
    expect(await uploads(b, end)).toEqual([]);
    expect(await storedEvents(brisbane)).toEqual(original);
    await expectDrained(last, b);
    expect([await titles(last), await titles(b)]).toEqual([
      ['Brunch'],
      ['Brunch'],
    ]);
  },
);

// Only the upload sees the hour jump. Its first attempt reaches the API,
// which refuses it and supplies the corrected time for the retry.
function jumpAfterDownload(a: Phone, offset: number) {
  setApiTime(NOW - offset);
  whenAnswered('GET', async () => setClock(a, NOW + HOUR));
}

async function clockRetry(
  a: Phone,
  from: number,
  offset: number,
  eventIds: string[],
  retryStatus: 200 | undefined,
) {
  const posts = (await sentBy(a, from)).filter(
    (r) =>
      r.method === 'POST' && r.path === '/groups/' + a.brisbane + '/events',
  );
  expect(posts.map((r) => [Number(r.timestamp), r.reached, r.status])).toEqual([
    [NOW + HOUR, true, 401],
    [NOW - offset, retryStatus === 200, retryStatus],
  ]);
  const attempts = await uploads(a, from);
  expect(attempts.map((post) => ids(post.events))).toEqual([
    eventIds,
    eventIds,
  ]);
  return attempts;
}

test.each([
  { offset: 0, marker: false },
  { offset: 1, marker: false },
  { offset: 1, marker: true },
])(
  '[SYNC-85.3] [SYNC-87.2] [SYNC-92.3] a clock retry preserves a received note tied with a different event ID (offset $offset, independent stamp $marker)',
  async ({ offset, marker }) => {
    const setup = await twoPhones({ expenses: ['Dinner'], tokyoShared: true });
    const { b, A, B, brisbane, tokyo, key } = setup;
    const copy = await copyOfData(setup.a);
    setClock(setup.a, HIGH);
    await editExpense(setup.a, 'Dinner', { note: 'Window seat' });
    const [window] = await unsent(setup.a);
    expect(window.content.stamp).toEqual(stamp(A));
    setClock(setup.a, NOW);
    await sync(setup.a);
    const trip = {
      version: 1,
      type: 'group',
      id: brisbane,
      stamp: stamp(B),
      units: { name: { value: 'Trip' } },
    };
    const extra = marker ? await uploadAs(b, key, [trip]) : [];
    const a = await restoreData(setup.a, copy);
    setClock(a, HIGH);
    await editExpense(a, 'Dinner', { note: 'Aisle' });
    const [aisle] = await unsent(a);
    expect(aisle.id).not.toBe(window.id);
    expect(aisle.content.stamp).toEqual(stamp(A));
    setClock(a, NOW);
    await sync(a, tokyo);
    expect(await unsent(a)).toEqual([aisle]);
    const from = mark();
    jumpAfterDownload(a, offset);
    await sync(a);
    const attempts = await clockRetry(a, from, offset, [aisle.id], 200);
    expect(await uploadedContent(a, key, attempts[0], 0)).toEqual(
      aisle.content,
    );
    await sync(b);
    await sync(a);
    await expectDrained(a, b);
    expect((await storedEvents(brisbane)).map((row) => row.eventId)).toEqual([
      window.id,
      ...extra,
      aisle.id,
    ]);
    const saved = await storedContents(brisbane, key);
    const notes = [await noteOn(a), await noteOn(b)];
    // The next save must also follow the last stamp seen on A.
    await renameGroup(a, 'Holiday');
    const [next] = await unsent(a);
    await sync(a);
    await sync(b);
    await expectDrained(a, b);
    const winner = offset ? 'Aisle' : 'Window seat';
    const corrected = { ...aisle.content, stamp: stamp(A, HIGH + offset) };
    expect({
      retry: await uploadedContent(a, key, attempts[1], 0),
      saved,
      notes,
      next: next.content.stamp,
    }).toEqual({
      retry: corrected,
      saved: [window.content, ...(marker ? [trip] : []), corrected],
      notes: [winner, winner],
      next: stamp(A, HIGH + offset, 1),
    });
  },
);

test.each([
  { local: 'Aisle', early: false, saw: 'Window seat' },
  { local: 'Aisle', early: true, saw: 'Aisle' },
  { local: 'Zoo', early: false, saw: 'Zoo' },
])(
  '[SYNC-23.5] [SYNC-479.1] a save between pages still follows the displayed version after restart ($saw, opened early $early)',
  async ({ local, early, saw }) => {
    const setup = await twoPhones({ expenses: ['Dinner'], tokyoShared: true });
    const { b, A, B, key, brisbane, tokyo } = setup;
    const held = stamp(A);
    const raised = stamp(A, HIGH, 1);
    setClock(setup.a, HIGH);
    await editExpense(setup.a, 'Dinner', { note: 'Window seat' });
    const [window] = await unsent(setup.a);
    const copy = await copyOfData(setup.a);
    setClock(setup.a, NOW);
    await sync(setup.a);
    const a = await restoreData(setup.a, copy);
    setClock(a, NOW - 1);
    await sync(a, tokyo);
    expect((await unsent(a))[0].content.stamp).toEqual(stamp(A, NOW - 1));
    setClock(a, HIGH);
    await editExpense(a, 'Dinner', { note: local });
    setClock(a, HIGH + 1);
    setClock(b, HIGH + 1);
    setApiTime(HIGH + 1);
    await uploadAs(
      b,
      key,
      Array.from({ length: 100 }, (_, counter) => ({
        version: 1,
        type: 'group',
        id: brisbane,
        stamp: stamp(B, NOW, counter),
        units: { name: { value: 'Trip ' + counter } },
      })),
    );
    const [{ id }] = (await ledgerOf(a)).expenses;
    const open = async () =>
      (await a.expenses.readExpenseToEdit(a.database, id))!;
    const beforePage = early ? await open() : undefined;
    const from = mark();
    whenAnswered('GET', async () => noAnswerTo('GET'));
    await sync(a);
    expect(await downloads(a, from)).toEqual(['after=0', 'after=100']);
    expect(await uploads(a, from)).toEqual([]);
    expect((await unsent(a)).map((row) => row.content.stamp)).toEqual([
      held,
      held,
    ]);
    expect(await noteOn(a)).toBe(local === 'Zoo' ? 'Zoo' : 'Window seat');

    const { expense, units, split } = beforePage ?? (await open());
    expect(expense.note).toBe(saw);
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
      units,
      split,
    );
    const queue = await unsent(a);
    const [, second, front] = queue;
    expect(front.content).toMatchObject({
      stamp: stamp(A, HIGH + 1),
      units: { note: { value: 'Front row', base: held } },
    });
    const again = await restart(a);
    expect(await unsent(again)).toEqual(queue);
    const resume = mark();
    await sync(again);
    await sync(b);
    expect(await downloads(again, resume)).toEqual(['after=100', 'after=101']);
    expect((await uploads(again, resume)).map((p) => ids(p.events))).toEqual([
      ids(queue),
    ]);
    await expectDrained(again, b);
    const rows = await storedEvents(brisbane);
    expect(rows).toHaveLength(103);
    expect(
      rows.filter((row) => row.deviceId === A).map((row) => row.eventId),
    ).toEqual([window.id, second.id, front.id]);
    expect([await noteOn(again), await noteOn(b)]).toEqual([
      'Front row',
      'Front row',
    ]);
    const saved = await storedContents(brisbane, key);
    expect(saved[0]).toEqual(window.content);
    expect(saved.slice(-2)).toMatchObject([
      { stamp: raised, units: { note: { value: local, base: held } } },
      {
        stamp: stamp(A, HIGH + 1),
        units: {
          note: {
            value: 'Front row',
            base: saw === 'Window seat' ? held : raised,
          },
        },
      },
    ]);
  },
);

async function reviewsOn(phone: Phone) {
  const [card] = await phone.expenses.listExpensesForCards(phone.database);
  const [payment] = await phone.repayments.readRepaymentRows(
    phone.database,
    phone.brisbane,
    undefined,
  );
  return {
    amounts: [card.amountMinor, payment.amountMinor],
    yours: [card.yours?.amountMinor, payment.yours?.amountMinor],
  };
}

test.each([0, 1])(
  '[SYNC-130.2] [SYNC-424.2] [SYNC-484.1] a clock check alone cannot clear either ordinary overwrite after an unanswered retry (offset %i)',
  async (offset) => {
    const { a, b, A, B, tokyo, key, brisbane } = await twoPhones({
      expenses: ['Dinner'],
      tokyoShared: true,
    });
    await repay(a, 'Taylor', 'Casey', 5000);
    await sync(a);
    await sync(b);
    const [{ id }] = await repaymentsOf(a);
    setClock(a, HIGH);
    await editExpense(a, 'Dinner', { amountMinor: 12000 });
    await changeRepayment(a, id, { amountMinor: 7000 });
    setClock(a, NOW);
    await sync(a, tokyo);
    const own = await unsent(a);
    expect(own.map((row) => row.content.stamp)).toEqual([
      stamp(A),
      stamp(A, HIGH, 1),
    ]);
    setClock(b, HIGH + 1);
    await editExpense(b, 'Dinner', { amountMinor: 9000 });
    await changeRepayment(b, id, { amountMinor: 4000 });
    setClock(b, NOW + 1);
    setApiTime(NOW + 1);
    await sync(b);
    const theirs = [stamp(B, HIGH + 1), stamp(B, HIGH + 1, 1)];
    expect(
      (await storedContents(brisbane, key))
        .slice(1)
        .map((event) => event?.stamp),
    ).toEqual(theirs);

    const from = mark();
    jumpAfterDownload(a, offset);
    whenAnswered('POST', async () => noAnswerTo('POST'));
    await sync(a);
    const attempts = await clockRetry(a, from, offset, ids(own), undefined);
    expect(await storedEvents(brisbane)).toHaveLength(3);
    const waiting = await unsent(a);
    const corrected = [stamp(A, HIGH + 2), stamp(A, HIGH + 3)];
    expect(ids(waiting)).toEqual(ids(own));
    expect(waiting.map((row) => row.content.stamp)).toEqual(
      offset ? corrected : own.map((row) => row.content.stamp),
    );
    for (const i of [0, 1]) {
      expect(await uploadedContent(a, key, attempts[0], i)).toEqual(
        own[i].content,
      );
      expect(await uploadedContent(a, key, attempts[1], i)).toEqual(
        waiting[i].content,
      );
    }
    const before = await reviewsOn(a);
    const again = await restart(a);
    const after = await reviewsOn(again);
    expect(await unsent(again)).toEqual(waiting);

    // Even if A's amounts now win and hide the warnings, B's next changes
    // expose them. B saw both writes, so these changes cannot create a warning.
    await sync(again);
    await sync(b);
    await expectDrained(again, b);
    const delivered = await reviewsOn(again);
    setClock(b, HIGH + 10);
    await editExpense(b, 'Dinner', { amountMinor: 11000 });
    await changeRepayment(b, id, { amountMinor: 6000 });
    const bases = offset ? corrected : theirs;
    expect((await unsent(b)).map((row) => row.content)).toMatchObject([
      { units: { money: { base: bases[0] } } },
      { units: { money: { base: bases[1] } } },
    ]);
    setClock(b, NOW + 10);
    setApiTime(NOW + 10);
    await sync(b);
    await sync(again);
    await expectDrained(again, b);
    const exposed = await reviewsOn(again);
    const yours = [12000, 7000];
    const other = [9000, 4000];
    // A retained flag is visible only while the stored money differs.
    const visible = (amounts: number[]) =>
      amounts.map((value, i) => (value === yours[i] ? undefined : yours[i]));
    expect({
      before: before.yours,
      after,
      delivered,
      exposed,
    }).toEqual({
      before: visible(before.amounts),
      after: { amounts: before.amounts, yours: visible(before.amounts) },
      delivered: offset
        ? { amounts: yours, yours: [undefined, undefined] }
        : { amounts: other, yours },
      exposed: { amounts: [11000, 6000], yours },
    });
  },
);

test.each([false, true])(
  "[SYNC-484.1] [SYNC-96.3] [SYNC-14.2] [SYNC-384.1] amounts that arrive a page before a confirmed retry's originals are judged against the original stamps (restart before the originals %s)",
  async (relaunch) => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { b, A, B, brisbane, key } = setup;
    await repay(setup.a, 'Taylor', 'Casey', 5000);
    await sync(setup.a);
    await sync(b);
    const [{ id }] = await repaymentsOf(setup.a);
    setClock(setup.a, NOW + HOUR);
    await editExpense(setup.a, 'Dinner', { amountMinor: 14000 });
    await changeRepayment(setup.a, id, { amountMinor: 7000 });
    const own = await unsent(setup.a);
    const copy = await copyOfData(setup.a);

    // B's clock runs 180 s ahead of the API: its amounts are later than A's first
    // upload, yet reach the API before it, with 98 renames that fill page one.
    const ahead = NOW + 240_000;
    setClock(b, ahead);
    setApiTime(NOW + 60_000);
    await editExpense(b, 'Dinner', { amountMinor: 9000 });
    await changeRepayment(b, id, { amountMinor: 4000 });
    const theirs = await unsent(b);
    expect(theirs.map((row) => row.content.stamp)).toEqual([
      stamp(B, ahead),
      stamp(B, ahead, 1),
    ]);
    await sync(b);
    await uploadAs(
      b,
      key,
      Array.from({ length: 98 }, (_, i) => ({
        version: 1,
        type: 'group',
        id: brisbane,
        stamp: stamp(B, ahead, 2 + i),
        units: { name: { value: 'Trip ' + i } },
      })),
    );

    const original = NOW + 120_000;
    setClock(setup.a, original);
    setApiTime(original);
    await sync(setup.a);
    const stored = await storedEvents(brisbane);
    expect(stored.map((row) => row.eventId)).toEqual([
      expect.any(String),
      ...ids(theirs),
      ...Array.from({ length: 98 }, () => expect.any(String)),
      ...ids(own),
    ]);
    expect(
      (await storedContents(brisbane, key)).slice(-2).map((e) => e?.stamp),
    ).toEqual([stamp(A, original), stamp(A, original + 1)]);

    const a = await restoreData(setup.a, copy);
    const retried = NOW + 360_000;
    setClock(a, retried);
    setApiTime(retried);
    const current = randomKey();
    await setEpoch(brisbane, 2);
    await saveKey(a, brisbane, 2, current);
    takeKey(a, brisbane, 1);
    whenAnswered('POST', async () => {
      giveKey(a, brisbane, 1, key);
      // The download after the upload reads page one, and page two gets no answer.
      whenAnswered('GET', async () => noAnswerTo('GET'));
    });
    const from = mark();
    await sync(a);
    expect(await downloads(a, from)).toEqual([
      'after=1',
      'after=1',
      'after=101',
    ]);
    const [retry] = await uploads(a, from);
    expect([retry.status, ids(retry.events)]).toEqual([200, ids(own)]);
    for (const i of [0, 1])
      expect((await uploadedContent(a, current, retry, i))?.stamp).toEqual(
        stamp(A, retried + i),
      );
    expect(await unsent(a)).toEqual([]);
    const provisional = await reviewsOn(a);
    const last = relaunch ? await restart(a) : a;
    const relaunched = await reviewsOn(last);
    const end = mark();
    await sync(last);
    await sync(b);
    expect(await downloads(last, end)).toEqual(['after=101']);
    expect(await uploads(last, end)).toEqual([]);
    await expectDrained(last, b);
    expect(await storedEvents(brisbane)).toEqual(stored);
    const none = [undefined, undefined];
    expect({
      provisional,
      relaunched,
      settled: await reviewsOn(last),
      other: await reviewsOn(b),
    }).toEqual({
      provisional: { amounts: [14000, 7000], yours: none },
      relaunched: { amounts: [14000, 7000], yours: none },
      settled: { amounts: [9000, 4000], yours: [14000, 7000] },
      other: { amounts: [9000, 4000], yours: none },
    });
  },
);
