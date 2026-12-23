import {
  HOUR,
  NOW,
  addExpense,
  downloads,
  editExpense,
  endWorld,
  loseAnswerTo,
  mark,
  moveToTrash,
  noAnswerTo,
  plaintextOf,
  randomKey,
  repay,
  restart,
  restoreFromTrash,
  saveKey,
  setClock,
  setEpoch,
  startWorld,
  storedEvents,
  sync,
  twoPhones,
  unsent,
  uploadAs,
  uploads,
  whenAnswered,
  type Phone,
} from '../acceptance/sync-loop-app';

// Runs in Node against the real API: what an upload says its events add, where that has to
// survive a relaunch and where it changes between two requests with the same events.

jest.mock(
  'expo-secure-store',
  () =>
    jest
      .requireActual<typeof import('../acceptance/sync-loop-app')>(
        '../acceptance/sync-loop-app',
      )
      .secureStoreOfStartingPhone(),
  { virtual: true },
);

jest.mock(
  'expo-crypto',
  () =>
    jest.requireActual<typeof import('../acceptance/sync-loop-app')>(
      '../acceptance/sync-loop-app',
    ).randomSource,
  { virtual: true },
);

beforeEach(startWorld);
afterEach(endWorld);

const BODY_LIMIT = 1_048_576;

/** How many events each upload since `from` has, what it says they add, and its answer. */
const said = async (phone: Phone, from: number) =>
  (await uploads(phone, from)).map(({ events, added, status }) => [
    events.length,
    added,
    status,
  ]);

test('an event a page brought back is known as the page is stored: the next page does not come, and the app is started again', async () => {
  const { a, b, B, brisbane, key } = await twoPhones();
  await addExpense(a);
  loseAnswerTo('POST');
  const from = mark();
  await sync(a);
  // Dinner's event and 99 of these fill the first page. Its cursor is stored with it, so
  // no later download brings Dinner's event again.
  await uploadAs(
    b,
    key,
    Array.from({ length: 100 }, (_, counter) => ({
      version: 1,
      type: 'group',
      id: brisbane,
      stamp: { ms: NOW, counter, device: B },
      units: { name: { value: `Trip ${counter}` } },
    })),
  );

  whenAnswered('GET', async () => noAnswerTo('GET'));
  await sync(a);
  const again = await restart(a);
  await sync(again);

  expect((await downloads(again, from)).slice(0, 4)).toEqual([
    'after=0',
    'after=0',
    'after=100',
    'after=100',
  ]);
  expect(await said(again, from)).toEqual([
    [1, ['expense'], undefined],
    [1, undefined, 200],
  ]);
});

test.each([
  'an expense and then a repayment',
  'a repayment and then an expense',
])('an upload of %s names the two in the same order', async (order) => {
  const { a } = await twoPhones();
  const steps = [() => addExpense(a), () => repay(a, 'Taylor', 'Casey', 5_000)];
  if (order.startsWith('a repayment')) steps.reverse();
  for (const step of steps) await step();
  const from = mark();

  await sync(a);

  expect(await said(a, from)).toEqual([[2, ['expense', 'repayment'], 200]]);
});

test('an upload sent again under another key epoch says what its events add by then', async () => {
  const { a, brisbane } = await twoPhones();
  await setEpoch(brisbane, 2);
  await saveKey(a, brisbane, 2, randomKey());
  await saveKey(a, brisbane, 3, randomKey());
  await addExpense(a);
  await moveToTrash(a, 'Dinner');
  whenAnswered('POST', () => restoreFromTrash(a, 'Dinner'));
  const from = mark();

  await sync(a);

  expect((await said(a, from)).slice(0, 2)).toEqual([
    [2, undefined, 409],
    [2, ['expense'], 200],
  ]);
});

test('an upload sent again with the corrected time leaves out what no longer fits beside what it says', async () => {
  const { a, b, brisbane } = await twoPhones();
  await addExpense(a);
  await sync(a);
  const sizeOf = ({ content }: Awaited<ReturnType<typeof unsent>>[number]) =>
    2 * (plaintextOf(content).length + 41);
  // Lunch and its move to the trash, measured on the other phone, where they are as long.
  await addExpense(b, { title: 'Lunch', note: 'a' });
  await moveToTrash(b, 'Lunch');
  const lunch = await unsent(b);

  // Eight long notes for Dinner. Lunch and its move to the trash fill what is left of the
  // body, to its last byte or the one before, while it says that they add nothing.
  for (let index = 1; index <= 8; index += 1) {
    setClock(a, NOW + index);
    await editExpense(a, 'Dinner', { note: `${index}${'a'.repeat(64_000)}` });
  }
  const events = [...(await unsent(a)), ...lunch];
  const taken =
    JSON.stringify({
      epoch: 1,
      events: events.map(({ id }) => ({ id, content: '' })),
    }).length + events.reduce((bytes, event) => bytes + sizeOf(event), 0);
  setClock(a, NOW + 9);
  await addExpense(a, {
    title: 'Lunch',
    note: 'a'.repeat(1 + Math.floor((BODY_LIMIT - taken) / 2)),
  });
  setClock(a, NOW + 10);
  await moveToTrash(a, 'Lunch');
  const written = await unsent(a);

  // The clock jumps an hour before the upload, and Lunch is restored while it is away.
  whenAnswered('GET', async () => setClock(a, NOW + HOUR));
  whenAnswered('POST', () => restoreFromTrash(a, 'Lunch'));
  let marks: { sent: number }[] = [];
  whenAnswered('POST', async () => {
    marks = await a.database.all(
      'SELECT sent FROM sync_outbox ORDER BY position',
    );
  });
  const from = mark();
  await sync(a);

  expect(await said(a, from)).toEqual([
    [10, undefined, 401],
    [9, ['expense'], 200],
    [2, undefined, 200],
  ]);
  const sizes = (await uploads(a, from)).map(({ bytes }) => bytes);
  expect(sizes[0]).toBeGreaterThanOrEqual(BODY_LIMIT - 1);
  expect(Math.max(...sizes)).toBeLessThanOrEqual(BODY_LIMIT);
  // The event left out counts as never sent, as the one written meanwhile does.
  expect(marks.map(({ sent }) => sent)).toEqual([
    ...Array.from({ length: 9 }, () => 1),
    0,
    0,
  ]);
  expect(
    (await storedEvents(brisbane)).slice(1, 11).map(({ eventId }) => eventId),
  ).toEqual(written.map(({ id }) => id));
});
