import {
  NOW,
  copyOfData,
  editExpense,
  endWorld,
  ledgerOf,
  renameGroup,
  restoreData,
  setApiTime,
  setClock,
  startWorld,
  storedContents,
  sync,
  twoPhones,
  unsent,
  uploadAs,
} from '../acceptance/sync-loop-app';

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

test.each(['Dinner', 'Lunch'])(
  'a date edit on %s keeps its counter while the later title frees its counter for a note',
  async (which) => {
    const setup = await twoPhones({
      expenses: ['Dinner', 'Lunch'],
      tokyoShared: true,
    });
    const { b, A, B, brisbane, tokyo, key } = setup;
    const { id } = (await ledgerOf(b)).expenses.find(
      (expense) => expense.title === 'Dinner',
    )!;
    const high = NOW + 300_000;
    const stamp = (counter: number) => ({ ms: high, counter, device: A });

    // Only Brisbane uploads. It keeps counters 0 and 2 on the API.
    setClock(setup.a, high);
    await editExpense(setup.a, 'Dinner', { title: 'Supper' });
    await renameGroup(setup.a, 'Tokyo one', tokyo);
    await editExpense(setup.a, 'Supper', { note: 'Window seat' });
    const copy = await copyOfData(setup.a);
    setClock(setup.a, NOW);
    await sync(setup.a);
    expect((await storedContents(brisbane, key)).map((e) => e?.stamp)).toEqual([
      stamp(0),
      stamp(2),
    ]);

    const a = await restoreData(setup.a, copy);
    setClock(a, NOW - 1);
    await sync(a, tokyo);
    setClock(a, NOW + 60_000);
    await editExpense(a, 'Supper', { note: 'Aisle' });
    setClock(a, NOW + 60_001);
    await editExpense(a, 'Supper', { title: 'Brunch' });

    setApiTime(high);
    setClock(a, high);
    setClock(b, high);
    await renameGroup(a, 'Tokyo two', tokyo);
    await editExpense(a, which === 'Dinner' ? 'Brunch' : 'Lunch', {
      date: '2026-10-29',
    });
    await renameGroup(a, 'Tokyo three', tokyo);
    await editExpense(a, 'Brunch', { title: 'Late brunch' });
    expect((await unsent(a)).slice(-2).map((e) => e.content.stamp)).toEqual([
      stamp(1),
      stamp(3),
    ]);

    // B's note falls strictly between 3/A and 4/A in either device order.
    const between = { ms: high, counter: B > A ? 3 : 4, device: B };
    await uploadAs(b, key, [
      {
        version: 1,
        type: 'expense',
        id,
        stamp: between,
        units: { note: { value: 'Other phone' } },
      },
    ]);
    await sync(a);
    await sync(b);

    // The date keeps 1. Brunch must pass 1 and 2, so Late brunch must
    // move too. Its old counter 3 now belongs to Aisle, the first write.
    const saved = (await storedContents(brisbane, key)).slice(-4);
    expect(saved.map((event) => event?.stamp)).toEqual([
      stamp(3),
      stamp(4),
      stamp(1),
      stamp(5),
    ]);
    expect(saved[3]).toMatchObject({ units: { title: { base: stamp(4) } } });
    for (const phone of [a, b]) {
      expect((await ledgerOf(phone)).expenses).toContainEqual(
        expect.objectContaining({
          id,
          title: 'Late brunch',
          note: 'Other phone',
        }),
      );
    }
  },
);
