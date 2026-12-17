import {
  startApprovalWorld,
  endApprovalWorld,
  on,
} from './sharing-approval-app';
import {
  HOUR,
  NOW,
  addExpense,
  giveKey,
  keyOf,
  ledgerOf,
  mark,
  randomId,
  refusals,
  renameGroup,
  repay,
  repaymentsOf,
  sentBy,
  setClock,
  storedContents,
  storedEvents,
  sync,
  titles,
  twoPhones,
  unsent,
  uploadAs,
  type Phone,
} from './sync-loop-app';
import {
  contentFor,
  join,
  newcomer,
  recordWith,
  sentSnapshot,
  takeSnapshot,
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

const invite = async (phone: Phone) => {
  const result = await on(phone, () =>
    phone.sharing.prepareInvite(phone.database, phone.tokyo),
  );
  expect(typeof result).toBe('object');
};
const at = (device: string, counter: number, ms = NOW) => ({
  device,
  ms,
  counter,
});

test.each([300_000, 300_001, HOUR])(
  '[SHARING-92.1] [SYNC-20.2] [SYNC-84.2] checks Brisbane before seeding Tokyo on the first Invite, with Dinner %i ms ahead',
  async (ahead) => {
    const { a, b, A, brisbane, tokyo, key } = await twoPhones();
    await addExpense(a, { group: tokyo, title: 'Lunch' });
    await repay(a, 'Taylor', 'Casey', 5000, tokyo);
    setClock(a, NOW + ahead);
    await addExpense(a);
    const [dinner] = await unsent(a);
    expect(dinner.content.stamp).toEqual(at(A, 0, NOW + ahead));
    // At one hour the group creation request itself has to correct the clock.
    if (ahead !== HOUR) setClock(a, NOW);
    const from = mark();
    await invite(a);
    const requests = await sentBy(a, from);
    expect(
      requests.every(
        (request) =>
          request.method === 'PUT' && !request.path.includes(brisbane),
      ),
    ).toBe(true);
    expect(
      requests
        .filter((request) => request.path === `/groups/${tokyo}`)
        .map((request) => Number(request.timestamp)),
    ).toEqual(ahead === HOUR ? [NOW + HOUR, NOW] : [NOW]);
    const pending = await unsent(a);
    const invites = await unsent(a, tokyo);
    expect(invites.map((event) => event.content.type)).toEqual(['invite']);
    // Opening the same active invite again leaves both queues alone.
    await invite(a);
    expect(await unsent(a)).toEqual(pending);
    expect((await unsent(a, tokyo)).map((event) => event.id)).toEqual([
      invites[0].id,
    ]);
    expect(await storedEvents(brisbane)).toHaveLength(0);
    await renameGroup(a, 'Japan', tokyo);
    const [, renamed] = await unsent(a, tokyo);
    const time = ahead === 300_000 ? NOW + ahead : NOW;
    expect({
      pending: pending.map((event) => [event.id, event.content.stamp]),
      invite: invites[0].content.stamp,
      rename: renamed.content,
    }).toEqual({
      pending: [[dinner.id, at(A, 0, time)]],
      invite: at(A, 16, time),
      rename: {
        version: 1,
        type: 'group',
        id: tokyo,
        stamp: at(A, 17, time),
        units: { name: { base: at(A, 1, time), value: 'Japan' } },
      },
    });
    await sync(a);
    await sync(b);
    expect(await storedContents(brisbane, key)).toEqual([
      { ...dinner.content, stamp: at(A, 0, time) },
    ]);
    expect(await titles(b)).toEqual(['Dinner']);
    expect(await refusals(b)).toEqual([]);
  },
);

test.each([0, HOUR])(
  '[SYNC-20.2] [SYNC-85.3] [SYNC-477.1] the first invite leaves a usable snapshot in record order, with a pending change %i ms ahead',
  async (ahead) => {
    const setup = await twoPhones();
    const { a, b, A, brisbane, tokyo } = setup;
    await addExpense(a, { group: tokyo, title: 'Lunch' });
    await addExpense(a, { group: tokyo, title: 'Coffee' });
    await repay(a, 'Taylor', 'Casey', 5000, tokyo);
    const ledger = await ledgerOf(a, tokyo);
    const [repayment] = await repaymentsOf(a, tokyo);
    expect(ledger.members).toHaveLength(3);
    expect(ledger.categories).toHaveLength(9);
    setClock(a, NOW + ahead);
    await addExpense(a);
    const [dinner] = await unsent(a);
    await invite(a);
    await sync(a, tokyo);
    expect(await storedEvents(brisbane)).toHaveLength(0);
    const c = await newcomer(setup, { member: false, key: false });
    await join(c, tokyo);
    const key = keyOf(a, tokyo);
    giveKey(c, tokyo, 1, key);
    await sentSnapshot(a, c, tokyo);
    const snapshot = await contentFor(c, key, tokyo);
    const result = await takeSnapshot(c, tokyo);
    const ordered = [
      tokyo,
      ...ledger.members.map((each) => each.id),
      ...ledger.categories.map((each) => each.id),
      ...['Coffee', 'Lunch'].map(
        (title) => ledger.expenses.find((each) => each.title === title)!.id,
      ),
      repayment.id,
    ];
    const initial = snapshot.records
      .filter((each) => each.seeded)
      .sort((left, right) => left.created.counter - right.created.counter);
    expect(initial.map((each) => each.id)).toEqual(ordered);
    expect(result).toEqual({ outcome: 'imported' });
    for (const [index, record] of initial.entries()) {
      expect(record.created).toEqual(at(A, index + 1));
      for (const unit of Object.values(record.units))
        expect(unit.stamp).toEqual(record.created);
    }
    expect(recordWith(snapshot, 'expense', 'title', 'Lunch')?.created).toEqual(
      at(A, 15),
    );
    expect(
      snapshot.records.find((each) => each.type === 'invite')?.created,
    ).toEqual(at(A, 17));
    expect(await ledgerOf(c, tokyo)).toEqual(ledger);
    expect(await repaymentsOf(c, tokyo)).toMatchObject([
      { id: repayment.id, amountMinor: 5000, needsReview: false },
    ]);
    expect(await unsent(a)).toEqual([
      { ...dinner, content: { ...dinner.content, stamp: at(A, 0) } },
    ]);
    await renameGroup(a, 'Japan', tokyo);
    expect((await unsent(a, tokyo))[0].content).toMatchObject({
      stamp: at(A, 18),
      units: { name: { base: at(A, 1) } },
    });
    await sync(a);
    await sync(b);
    expect(await titles(b)).toEqual(['Dinner']);
    expect(await refusals(a)).toEqual([]);
    expect(await refusals(b)).toEqual([]);
  },
);

test.each([false, true])(
  '[SYNC-20.2] [SYNC-85.3] first share starts after the latest remaining version (nine-minute stamp still held %s)',
  async (retained) => {
    const { a, b, A, B, brisbane, tokyo, key } = await twoPhones();
    const id = randomId();
    const high = NOW + 540_000;
    await uploadAs(b, key, [
      { version: 1, type: 'expense', id, deleted: true, stamp: at(B, 5) },
      {
        version: 1,
        stamp: at(B, 0, high),
        ...(retained
          ? { type: 'group', id: brisbane, units: { name: { value: 'Trip' } } }
          : { type: 'expense', id, units: { title: { value: 'Late' } } }),
      },
    ]);
    await sync(a);
    expect(await refusals(a)).toEqual([]);
    expect(await titles(a)).toEqual([]);
    expect((await ledgerOf(a)).name).toBe(retained ? 'Trip' : 'Brisbane');
    await invite(a);
    await renameGroup(a, 'Japan', tokyo);
    const [invitation, rename] = await unsent(a, tokyo);
    const time = retained ? high : NOW;
    const counter = retained ? 1 : 6;
    expect(rename.content).toMatchObject({
      stamp: at(A, counter + 14, time),
      units: { name: { base: at(A, counter, time) } },
    });
    expect(invitation.content.stamp).toEqual(at(A, counter + 13, time));
  },
);
