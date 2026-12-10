import * as expensesModule from '../../src/ledger/expenses';
import {
  expectFormClosed,
  fillForm,
  openEditExpense,
  press,
} from '../acceptance/ledger-expense-app';
import {
  addGroupExpense,
  rowValue,
} from '../acceptance/ledger-group-expense-app';
import {
  LATER,
  MINUTE,
  YOU,
  appDatabase,
  at,
  changed,
  eachTestGetsAPhone,
  expenseTitled,
  groupId,
  members,
  receive,
  stamped,
  startShared,
} from '../acceptance/sync-app';

// The way the form opens with is the one its read of the expense found (LEDGER-56.8): a
// replacement that arrives after that read and before the form first renders is one made
// while the form was open, and a save of the title alone stores nothing of the form's way.
// Set up as sync-split.test.tsx is, whose helpers these follow.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest
      .requireActual<typeof import('../acceptance/sync-app')>(
        '../acceptance/sync-app',
      )
      .openPhone(),
}));

jest.mock('expo-localization', () => {
  const phone = () =>
    jest.requireActual<typeof import('../acceptance/ledger-expense-app')>(
      '../acceptance/ledger-expense-app',
    );
  return {
    ...jest.requireActual<object>('expo-localization'),
    getLocales: () => phone().phoneLocales(),
    getCalendars: () => phone().phoneCalendars(),
    useLocales: () => phone().phoneLocales(),
    useCalendars: () => phone().phoneCalendars(),
  };
});

eachTestGetsAPhone('split-open-race-');

test('another phone replaces who paid between the form read and its first render; a title-only save', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    percentages: ['70', '30'],
  });
  const dinner = await expenseTitled('Dinner');
  const ids = await members('Brisbane');
  // Phone-b makes Taylor the payer of the same 100.01, shares as they were.
  const event = await changed(
    'expense',
    dinner.id,
    at(LATER + MINUTE),
    {
      money: {
        amountMinor: 10001,
        currency: 'USD',
        payments: [{ participant: ids.Taylor, amountMinor: 10001 }],
        shares: [
          { participant: ids.Taylor, amountMinor: 7001 },
          { participant: ids.Casey, amountMinor: 3000 },
        ],
      },
    },
    { money: stamped(0) },
  );
  const original = expensesModule.readExpenseToEdit;
  const spy = jest.spyOn(expensesModule, 'readExpenseToEdit');
  spy.mockImplementationOnce(async (database, id) => {
    const read = await original(database, id);
    await receive(brisbane, event);
    expect(
      await appDatabase().all(
        'SELECT way FROM expense_splits WHERE expenseId = ?',
        [id],
      ),
    ).toEqual([]);
    return read;
  });
  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('By percentage');
  await fillForm({ title: 'Supper' });
  await press('Save');
  await expectFormClosed();
  spy.mockRestore();

  await openEditExpense(dinner.id);
  expect(rowValue('Split')).toBe('not selected');
});
