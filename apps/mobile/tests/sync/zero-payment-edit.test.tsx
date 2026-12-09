import {
  expectFormClosed,
  fillForm,
  formButton,
  amountField,
  openEditExpense,
  press,
} from '../acceptance/ledger-expense-app';
import {
  isRowDisabled,
  pressPayers,
  removeFromGroup,
  rowValue,
  toggleSharers,
  openRow,
  closeList,
} from '../acceptance/ledger-group-expense-app';
import {
  LATER,
  MINUTE,
  at,
  changed,
  eachTestGetsAPhone,
  eventsOf,
  expenseTitled,
  groupId,
  members,
  receive,
  stamped,
  startShared,
} from '../acceptance/sync-app';
import { addDinner, moneyOf } from '../acceptance/sync-conflict-app';

// A shared ledger's expense can hold a payment of 0 that another phone wrote. The form
// takes it for no payer. These tests start as the sync acceptance tests do (sync-app):
// Brisbane is a shared ledger of Taylor, Casey and Blake, and Dinner is Casey's 100.01,
// split between Blake, Taylor and Casey.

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

eachTestGetsAPhone('zero-payment-');

const T120 = LATER + MINUTE;

/** The units each event carries. */
const unitsOf = (events: object[]) =>
  events.map(
    (event) => (event as { units: Record<string, { value: unknown }> }).units,
  );

/** Dinner after another phone made its payments Casey's 100.01 and `zero`'s 0. */
async function dinnerWithZeroFrom(
  zero: 'Taylor' | 'Blake',
  sharers?: string[],
) {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const ids = await members('Brisbane');
  await addDinner();
  const dinner = await expenseTitled('Dinner');
  const money = {
    ...(await moneyOf(10001, sharers ? { sharers } : {})),
    payments: [
      { participant: ids.Casey, amountMinor: 10001 },
      { participant: ids[zero], amountMinor: 0 },
    ],
  };
  await receive(
    brisbane,
    changed('expense', dinner.id, at(T120), { money }, { money: stamped(0) }),
  );
  return { ids, dinner, money };
}

test('writes the payments without the 0, on the phone and in the event alike, once the split changes', async () => {
  const { ids, dinner } = await dinnerWithZeroFrom('Taylor');
  await openEditExpense(dinner.id);
  await openRow('Split between');
  await toggleSharers('Blake');
  await closeList('Split Between');

  const events = await eventsOf(async () => {
    await press('Save');
    await expectFormClosed();
  });

  const casey = [{ participant: ids.Casey, amountMinor: 10001 }];
  expect(unitsOf(events)).toEqual([
    {
      money: expect.objectContaining({
        value: expect.objectContaining({ payments: casey }),
      }),
    },
  ]);
  expect((await expenseTitled('Dinner')).payments).toEqual(casey);

  // What the phone stores is what its record holds, so a later change of the title is
  // only that.
  await openEditExpense(dinner.id);
  const later = await eventsOf(async () => {
    await fillForm({ title: 'Supper' });
    await press('Save');
    await expectFormClosed();
  });
  expect(unitsOf(later).map(Object.keys)).toEqual([['title']]);
});

test('keeps the stored payments, 0 included, when the payer is taken out and chosen again', async () => {
  const { dinner, money } = await dinnerWithZeroFrom('Taylor');
  await openEditExpense(dinner.id);
  await pressPayers('Casey', 'Casey');
  await fillForm({ title: 'Supper' });

  const events = await eventsOf(async () => {
    await press('Save');
    await expectFormClosed();
  });

  expect(unitsOf(events).map(Object.keys)).toEqual([['title']]);
  expect((await expenseTitled('Supper')).payments).toEqual(money.payments);
});

test('does not lock the money for a former member whose only payment is 0', async () => {
  const { ids, dinner } = await dinnerWithZeroFrom('Blake', [
    'Taylor',
    'Casey',
  ]);
  await removeFromGroup('Brisbane', 'Blake');

  await openEditExpense(dinner.id);

  expect(rowValue('Paid by')).toBe('Casey');
  expect(isRowDisabled('Paid by')).toBe(false);
  expect(isRowDisabled('Split between')).toBe(false);
  expect(amountField()).not.toBeDisabled();

  await fillForm({ amount: '90' });
  expect(formButton('Save').disabled).toBe(false);
  await press('Save');
  await expectFormClosed();
  const saved = await expenseTitled('Dinner');
  expect(saved.amountMinor).toBe(9000);
  expect(saved.payments).toEqual([
    { participant: ids.Casey, amountMinor: 9000 },
  ]);
});

test('still locks the money for a former member with a share of 0', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const ids = await members('Brisbane');
  await addDinner();
  const dinner = await expenseTitled('Dinner');
  const money = {
    ...(await moneyOf(10001)),
    shares: [
      { participant: ids.Blake, amountMinor: 0 },
      { participant: ids.Taylor, amountMinor: 5001 },
      { participant: ids.Casey, amountMinor: 5000 },
    ],
  };
  await receive(
    brisbane,
    changed('expense', dinner.id, at(T120), { money }, { money: stamped(0) }),
  );
  await removeFromGroup('Brisbane', 'Blake');

  await openEditExpense(dinner.id);

  expect(isRowDisabled('Paid by')).toBe(true);
  expect(amountField()).toBeDisabled();
});
