import {
  HOUR,
  NOW,
  addCategory,
  addExpense,
  addMember,
  addPersonalExpense,
  asRecordedBeforeSync,
  changeRepayment,
  editExpense,
  loseAnswerTo,
  mark,
  moveToTrash,
  noAnswerTo,
  plaintextOf,
  randomKey,
  renameGroup,
  repay,
  repaymentsOf,
  restart,
  restoreFromTrash,
  restoreRepayment,
  saveKey,
  setClock,
  setEpoch,
  splitInBrisbane,
  storedEvents,
  sync,
  trashRepayment,
  twoPhones,
  unsent,
  uploads,
  whenAnswered,
  type Phone,
} from './sync-loop-app';
import {
  endSnapshotWorld,
  sentSnapshot,
  startSnapshotWorld,
  takeSnapshot,
} from './sync-snapshot-app';

// Runs in Node against the real API (sync-loop-app): what an upload says of the records
// its events add (ADR-0077). The API judges the whole body, so an upload that says it in a
// way of its own is refused, and its status shows it.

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

beforeEach(startSnapshotWorld);
afterEach(endSnapshotWorld);

/** The API's limit on a request's body (SHARING-48.2). */
const BODY_LIMIT = 1_048_576;

const EXPENSE = ['expense'];
const REPAYMENT = ['repayment'];
const BOTH = ['expense', 'repayment'];
const NOTHING = undefined;

/**
 * Each upload the phone sent since `from`: how many events it carries, what it says they
 * add, in the order of the alphabet, and the status of its answer.
 */
const said = async (phone: Phone, from: number) =>
  (await uploads(phone, from)).map(({ events, added, status }) => [
    events.length,
    added && [...added].sort(),
    status,
  ]);

/** The size of the largest event of an expense the phone saves (SYNC-27.3), as `sizeOf` counts. */
const LARGEST = 65_518;

const sizeOf = (event: Awaited<ReturnType<typeof unsent>>[number]) =>
  plaintextOf(event.content).length + 41;

/** Adds an expense on `a` for each of `sizes`, a millisecond apart: its event is that large. */
async function addExpensesOfSizes(
  { a, b }: Awaited<ReturnType<typeof twoPhones>>,
  sizes: (trial: { id: string }) => number[],
) {
  // Measured on the other phone: the events differ only in what is as long on both.
  await addExpense(b, { title: 'Big 0', note: 'a' });
  const [trial] = await unsent(b);
  for (const [index, bytes] of sizes(trial).entries()) {
    // A millisecond apart, so every stamp has counter 0 and is as long as the others.
    setClock(a, NOW + index + 1);
    await addExpense(a, {
      title: `Big ${index + 1}`,
      note: 'a'.repeat(1 + bytes - sizeOf(trial)),
    });
  }
}

describe('SYNC-520.1', () => {
  test('[SYNC-520.1] an upload of an expense the phone added says so', async () => {
    const { a } = await twoPhones();
    await addExpense(a);
    const from = mark();

    await sync(a);

    expect(await said(a, from)).toEqual([[1, EXPENSE, 200]]);
  });

  test('[SYNC-520.1] an upload of a repayment the phone recorded says so', async () => {
    const { a } = await twoPhones();
    await repay(a, 'Taylor', 'Casey', 5000);
    const from = mark();

    await sync(a);

    expect(await said(a, from)).toEqual([[1, REPAYMENT, 200]]);
  });

  test('[SYNC-520.1] [SYNC-22.4] an upload of an expense with a store says so', async () => {
    const { a } = await twoPhones();
    await addExpense(a, {
      store: {
        name: 'Noodle House',
        address: '12 River Street, Brisbane',
        latitude: -27.47,
        longitude: 153.02,
      },
    });
    const [dinner] = await unsent(a);
    expect(
      Object.keys((dinner.content as { units: object }).units),
    ).toHaveLength(7);
    const from = mark();

    await sync(a);

    expect(await said(a, from)).toEqual([[1, EXPENSE, 200]]);
  });

  test('[SYNC-520.1] an upload of several of both names each kind once', async () => {
    const { a } = await twoPhones();
    await addExpense(a);
    await repay(a, 'Taylor', 'Casey', 5000);
    await repay(a, 'Blake', 'Casey', 1000);
    await addExpense(a, { title: 'Lunch' });
    const from = mark();

    await sync(a);

    expect(await said(a, from)).toEqual([[4, BOTH, 200]]);
  });

  test('[SYNC-520.1] an upload of both kinds names them in one order, whichever was recorded first', async () => {
    const { a } = await twoPhones();
    await addExpense(a);
    await repay(a, 'Taylor', 'Casey', 5000);
    const from = mark();
    await sync(a);
    await repay(a, 'Blake', 'Casey', 1000);
    await addExpense(a, { title: 'Lunch' });
    await sync(a);

    expect(await said(a, from)).toEqual([
      [2, BOTH, 200],
      [2, BOTH, 200],
    ]);
    const [expenseFirst, repaymentFirst] = await uploads(a, from);
    // As they were sent, not sorted: the order would say which came first.
    expect(repaymentFirst.added).toEqual(expenseFirst.added);
  });

  test('[SYNC-520.1] a personal expense that becomes the ledger’s is one it adds', async () => {
    const { a } = await twoPhones();
    await addPersonalExpense(a, 'Coffee');
    await splitInBrisbane(a, 'Coffee');
    const from = mark();

    await sync(a);

    expect(await said(a, from)).toEqual([[1, EXPENSE, 200]]);
  });

  test('[SYNC-520.1] changes, the trash, the group’s name, members and categories add nothing', async () => {
    const { a } = await twoPhones();
    await addExpense(a);
    await repay(a, 'Taylor', 'Casey', 5000);
    const from = mark();
    await sync(a);
    const [repayment] = await repaymentsOf(a);

    // Every field of the expense changes at once: all but whether it is in the trash.
    await editExpense(a, 'Dinner', {
      title: 'Supper',
      amountMinor: 4200,
      date: '2026-10-29',
      note: 'By the river',
      category: 'Transportation',
    });
    await moveToTrash(a, 'Supper');
    await restoreFromTrash(a, 'Supper');
    await changeRepayment(a, repayment.id, {
      amountMinor: 2500,
      date: '2026-10-29',
    });
    await trashRepayment(a, repayment.id);
    await restoreRepayment(a, repayment.id);
    await renameGroup(a, 'Brisbane Trip');
    await addMember(a, 'Evan');
    await addCategory(a, 'Surfing');
    await sync(a);

    expect(await said(a, from)).toEqual([
      [2, BOTH, 200],
      [9, NOTHING, 200],
    ]);
  });

  test('[SYNC-520.1] an expense deleted before it went up is not one it adds, nor when it is restored later', async () => {
    const { a } = await twoPhones();
    const from = mark();
    await addExpense(a);
    await moveToTrash(a, 'Dinner');
    await sync(a);
    await restoreFromTrash(a, 'Dinner');
    await sync(a);
    await addExpense(a, { title: 'Lunch' });
    await sync(a);

    expect(await said(a, from)).toEqual([
      [2, NOTHING, 200],
      [1, NOTHING, 200],
      [1, EXPENSE, 200],
    ]);
  });

  test('[SYNC-520.1] an expense deleted and restored before it went up is one it adds', async () => {
    const { a } = await twoPhones();
    await addExpense(a);
    await moveToTrash(a, 'Dinner');
    await restoreFromTrash(a, 'Dinner');
    const from = mark();

    await sync(a);

    expect(await said(a, from)).toEqual([[3, EXPENSE, 200]]);
  });

  test('[SYNC-520.1] a repayment deleted before it went up is not one it adds, beside an expense that is', async () => {
    const { a } = await twoPhones();
    await repay(a, 'Taylor', 'Casey', 5000);
    const [repayment] = await repaymentsOf(a);
    await trashRepayment(a, repayment.id);
    await addExpense(a);
    const from = mark();

    await sync(a);

    expect(await said(a, from)).toEqual([[3, EXPENSE, 200]]);
  });

  test('[SYNC-520.1] [SYNC-427.3] a repayment only this phone had is one it adds, unless it is in the trash', async () => {
    const { a } = await twoPhones();
    await repay(a, 'Taylor', 'Casey', 5000);
    const [deleted] = await repaymentsOf(a);
    await trashRepayment(a, deleted.id);
    await asRecordedBeforeSync(a, deleted.id);
    const from = mark();
    await sync(a);

    await repay(a, 'Blake', 'Casey', 1000);
    const kept = (await repaymentsOf(a)).find(({ id }) => id !== deleted.id)!;
    await asRecordedBeforeSync(a, kept.id);
    await sync(a);

    expect(await said(a, from)).toEqual([
      [1, NOTHING, 200],
      [1, REPAYMENT, 200],
    ]);
  });

  test('[SYNC-520.1] each request speaks of its own events only', async () => {
    const { a } = await twoPhones();
    for (let index = 1; index <= 100; index += 1) {
      await renameGroup(a, `Trip ${index}`);
    }
    await addExpense(a);
    const from = mark();

    await sync(a);

    expect(await said(a, from)).toEqual([
      [100, NOTHING, 200],
      [1, EXPENSE, 200],
    ]);
  });

  test('[SYNC-520.1] [SYNC-78.2] an upload that had arrived is sent again without what it added', async () => {
    const { a } = await twoPhones();
    await addExpense(a);
    await repay(a, 'Taylor', 'Casey', 5000);
    loseAnswerTo('POST');
    const from = mark();
    await sync(a);
    await editExpense(a, 'Dinner', { title: 'Supper' });
    await sync(a);

    expect(await said(a, from)).toEqual([
      [2, BOTH, undefined],
      [3, NOTHING, 200],
    ]);
  });

  test('[SYNC-520.1] [SYNC-78.2] an upload that had never arrived is sent again with what it adds', async () => {
    const { a } = await twoPhones();
    await addExpense(a);
    noAnswerTo('POST');
    const from = mark();
    await sync(a);
    await editExpense(a, 'Dinner', { title: 'Supper' });
    await sync(a);

    expect(await said(a, from)).toEqual([
      [1, EXPENSE, undefined],
      [2, EXPENSE, 200],
    ]);
  });

  test('[SYNC-520.1] an expense a download brought back is not one it adds, also after a sync that could not upload and a relaunch', async () => {
    const { a } = await twoPhones();
    await addExpense(a);
    loseAnswerTo('POST');
    const from = mark();
    await sync(a);
    // This sync's download brings Dinner back; the one after it has nothing more to bring.
    noAnswerTo('POST');
    await sync(a);
    const again = await restart(a);
    await repay(again, 'Taylor', 'Casey', 5000);
    await sync(again);

    expect(await said(again, from)).toEqual([
      [1, EXPENSE, undefined],
      [1, NOTHING, undefined],
      [2, REPAYMENT, 200],
    ]);
  });

  test('[SYNC-520.1] [SYNC-79.1] an upload sent again under the key epoch the API names says it again', async () => {
    const { a, brisbane } = await twoPhones();
    await setEpoch(brisbane, 2);
    await saveKey(a, brisbane, 2, randomKey());
    await saveKey(a, brisbane, 3, randomKey());
    await addExpense(a);
    const from = mark();

    await sync(a);

    expect(await said(a, from)).toEqual([
      [1, EXPENSE, 409],
      [1, EXPENSE, 200],
    ]);
  });

  test('[SYNC-520.1] [SHARING-27.2] an upload sent again with the corrected time says it again', async () => {
    const { a } = await twoPhones();
    await addExpense(a);
    // The clock jumps an hour as the answer to the download arrives.
    whenAnswered('GET', async () => setClock(a, NOW + HOUR));
    const from = mark();

    await sync(a);

    expect(await said(a, from)).toEqual([
      [1, EXPENSE, 401],
      [1, EXPENSE, 200],
    ]);
  });

  test('[SYNC-520.1] [SYNC-161.1] an expense the API confirmed before is not one it adds when its event goes up again', async () => {
    const { a, b } = await twoPhones();
    await addExpense(a);
    // The upload is confirmed, and the download after it gets no answer.
    whenAnswered('POST', async () => noAnswerTo('GET'));
    const from = mark();
    await sync(a);
    await sync(b);
    await sentSnapshot(b, a);
    expect(await takeSnapshot(a)).toEqual({ outcome: 'imported' });
    expect(await unsent(a)).toHaveLength(1);

    await sync(a);

    expect(await said(a, from)).toEqual([
      [1, EXPENSE, 200],
      [1, NOTHING, 200],
    ]);
  });

  test('[SYNC-520.1] [SYNC-76.2] what an upload says it adds counts in its 1,048,576 bytes', async () => {
    const phones = await twoPhones();
    const { a, brisbane } = phones;
    // Seven of the largest events, and an eighth that, with nothing said of what they add,
    // would fill the body to the last byte or the one before.
    let sizes: number[] = [];
    await addExpensesOfSizes(phones, ({ id }) => {
      const envelope = JSON.stringify({ id, content: '' }).length;
      const taken =
        JSON.stringify({ epoch: 1, events: [] }).length +
        7 * (envelope + 2 * LARGEST + 1);
      const eighth = Math.floor((BODY_LIMIT - taken - envelope) / 2);
      sizes = [...Array.from({ length: 7 }, () => LARGEST), eighth];
      return sizes;
    });
    const events = await unsent(a);
    expect(events.map(sizeOf)).toEqual(sizes);
    const from = mark();

    await sync(a);

    expect(await said(a, from)).toEqual([
      [7, EXPENSE, 200],
      [1, EXPENSE, 200],
    ]);
    expect(
      (await storedEvents(brisbane)).map(({ eventId }) => eventId),
    ).toEqual(events.map(({ id }) => id));
  });

  test('[SYNC-520.1] [SYNC-76.2] an upload cut by its size says nothing of the repayment that goes up in the next one', async () => {
    const phones = await twoPhones();
    const { a } = phones;
    await addExpensesOfSizes(phones, () =>
      Array.from({ length: 8 }, () => LARGEST),
    );
    await repay(a, 'Taylor', 'Casey', 5000);
    const from = mark();

    await sync(a);

    expect(await said(a, from)).toEqual([
      [7, EXPENSE, 200],
      [2, BOTH, 200],
    ]);
  });
});
