import {
  expectFormClosed,
  fillForm,
  openNewExpense,
  press,
} from './ledger-expense-app';
import { holdReadsInTurn } from './ledger-expense-list-app';
import {
  closeList,
  expectList,
  expectListClosed,
  listOptions,
  openRow,
  pressInList,
  rowValue,
  setSplit,
} from './ledger-group-expense-app';
import {
  YOU,
  at,
  changed,
  eachTestGetsAPhone,
  expenseTitled,
  groupId,
  members,
  receive,
  startShared,
} from './sync-app';
import { T120 } from './sync-repayment-app';

// Runs on Android only (apps/mobile/jest.config.cjs), where Select Group is a sheet over the
// form: choosing a group makes the form read the local data, and the sheet's closing brings
// the form back into focus, which reads it again. Brisbane is a shared ledger of Taylor,
// Casey and Blake, phone-a is this phone (sync-app), and another phone removes Blake.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest.requireActual<typeof import('./sync-app')>('./sync-app').openPhone(),
}));

// Not virtual, as in ledger-expense-form.test.tsx.
jest.mock('expo-localization', () => {
  const phone = () =>
    jest.requireActual<typeof import('./ledger-expense-app')>(
      './ledger-expense-app',
    );
  return {
    ...jest.requireActual<object>('expo-localization'),
    getLocales: () => phone().phoneLocales(),
    getCalendars: () => phone().phoneCalendars(),
    useLocales: () => phone().phoneLocales(),
    useCalendars: () => phone().phoneCalendars(),
  };
});

// Material Symbols drawn as images come from the symbol font on the phone. Here
// each image is named after its symbol instead, as in the tab bar's tests.
jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

eachTestGetsAPhone('sync-expense-member-gaps-android-');

/** The names a list of the expense form offers, top to bottom, read with the list open and closed again. */
async function offeredIn(
  row: 'Paid by' | 'Split between',
  list: 'Who Paid?' | 'Split Between',
) {
  await openRow(row);
  const options = listOptions(list);
  await closeList(list);
  return options;
}

test('[LEDGER-412.1] [LEDGER-50.5] lists no member removed before the group was chosen, when the read of the choice ends before the read on the form’s return from Select Group', async () => {
  await startShared({ Brisbane: ['Casey', 'Blake'] });
  const brisbane = await groupId('Brisbane');
  const ids = await members('Brisbane');
  await openNewExpense();
  await fillForm({ amount: '100.00', title: 'Lunch' });
  // On Android the switch opens Select Group (LEDGER-46.2); the form read as it lost focus.
  await setSplit(true);
  await expectList('Select Group');
  await receive(
    brisbane,
    changed('member', ids.Blake, at(T120), { removed: true }),
  );
  const reads = holdReadsInTurn();

  await pressInList('Select Group', 'Brisbane');
  // The read of the choice started first, then the read on the form's return: as many each.
  const both = reads.held();
  expect(both).toBeGreaterThan(0);
  expect(both % 2).toBe(0);
  // The read of the choice ends, and the form draws Brisbane with what it read before.
  await reads.release(both / 2);
  // Then the read on the form's return.
  await reads.release(both / 2);
  await expectListClosed('Select Group');

  expect(rowValue('Split between')).toBe('Everyone');
  expect(await offeredIn('Paid by', 'Who Paid?')).toEqual([
    [YOU, true],
    ['Casey', false],
  ]);
  expect(await offeredIn('Split between', 'Split Between')).toEqual([
    [YOU, true],
    ['Casey', true],
  ]);
  await press('Add');
  await expectFormClosed();
  const lunch = await expenseTitled('Lunch');
  expect(lunch.shares).toEqual([
    { participant: ids.Taylor, amountMinor: 5000 },
    { participant: ids.Casey, amountMinor: 5000 },
  ]);
});
