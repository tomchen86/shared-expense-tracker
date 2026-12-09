import { Alert } from 'react-native';
import {
  alertsShown,
  CANNOT_USE_FILE,
  chooseFile,
  close,
  dataIn,
  edited,
  exportData,
  exportFrom,
  importFile,
  newPhone,
  nextAlert,
  removePhones,
  resetPhones,
  rowsOf,
  startOn,
  writeData,
} from '../acceptance/backup-app';
import { resetPhone } from '../acceptance/ledger-expense-app';
import { addGroupExpense } from '../acceptance/ledger-group-expense-app';
import { recordRepayment } from '../acceptance/ledger-repayment-app';
import {
  STARBUCKS_101,
  addExpenseAt,
  resetMap,
} from '../acceptance/ledger-store-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
} from '../acceptance/shell-appearance-app';
import { tapTab } from '../acceptance/shell-tabs-app';
import type { MapCenter } from '../../src/ledger/map-search';

// One export file that holds an expense with a store, one split by percentage and a
// repayment: the import's rules for each have to pass side by side. Then the import's rules
// for a split By amount that only a file made by hand breaks. Set up as backup-split.test.tsx is.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('../acceptance/backup-app')>(
        '../acceptance/backup-app',
      )
      .openPhoneDatabase(),
}));

jest.mock(
  '../../src/storage/expo-files',
  () =>
    jest.requireActual<typeof import('../acceptance/backup-app')>(
      '../acceptance/backup-app',
    ).phoneFiles,
);

jest.mock('../../src/ledger/map-search', () => ({
  searchMapPlaces: (text: string, center?: MapCenter) =>
    jest
      .requireActual<typeof import('../acceptance/ledger-store-app')>(
        '../acceptance/ledger-store-app',
      )
      .searchMapPlacesForTests(text, center),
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

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetMap();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await removePhones();
});

test('imports a file that holds a store, a percentage split and a repayment', async () => {
  const taylors = newPhone();
  await writeData(taylors, {
    name: 'Taylor',
    groups: [{ name: 'Brisbane', members: ['Casey', 'Blake'] }],
  });
  const app = await startOn(taylors, { url: '/' });
  await addExpenseAt(STARBUCKS_101, { title: 'Coffee' });
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Lunch',
    payer: 'Casey',
    sharers: ['Taylor (You)', 'Casey'],
    percentages: ['70', '30'],
  });
  await recordRepayment('Brisbane', {
    to: 'Casey',
    amount: '20',
    date: '2026-11-14',
  });
  await tapTab('Settings');
  const exported = await exportData();
  const data = dataIn(taylors.database);
  await close(app);
  jest.mocked(Alert.alert).mockClear();
  const phone = newPhone();
  await startOn(phone);

  await importFile(exported.copy);

  const now = dataIn(phone.database);
  expect(now).toEqual(data);
  expect(rowsOf(now, 'expenses')).toContainEqual(
    expect.objectContaining({ storeName: STARBUCKS_101.name }),
  );
  expect(rowsOf(now, 'expense_splits')).toMatchObject([{ way: 'percentage' }]);
  expect(rowsOf(now, 'expense_split_percentages')).toHaveLength(2);
  expect(rowsOf(now, 'repayments')).toMatchObject([{ amountMinor: 2000 }]);
});

// Files made by hand from one that holds a Lunch split By amount between Taylor and Casey,
// 20 for Taylor, the rest by percentage: 60 and 40.

const LUNCH = "(SELECT id FROM expenses WHERE title = 'Lunch')";
const CASEYS = `expenseId = ${LUNCH} AND participant = (SELECT id FROM group_members WHERE name = 'Casey')`;

async function fileWithLunch(sql: string) {
  const taylors = newPhone();
  await writeData(taylors, {
    name: 'Taylor',
    groups: [{ name: 'Brisbane', members: ['Casey', 'Blake'] }],
  });
  const app = await startOn(taylors);
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Lunch',
    payer: 'Casey',
    sharers: ['Taylor (You)', 'Casey'],
    amounts: ['20', ''],
    leftOver: { percentages: ['60', '40'] },
  });
  await close(app);
  const { file } = await exportFrom(taylors);
  return edited(file, sql);
}

test.each([
  [
    'percentages of what was left over that do not add up to 100',
    `UPDATE expense_left_over_people SET percentage = 30 WHERE ${CASEYS}`,
  ],
  [
    'someone in the split with no percentage of what was left over',
    `UPDATE expense_left_over_people SET percentage = 100
       WHERE expenseId = ${LUNCH} AND NOT (${CASEYS});
     DELETE FROM expense_left_over_people WHERE ${CASEYS}`,
  ],
  [
    'a percentage of what was left over that is NULL',
    `UPDATE expense_left_over_people SET percentage = 100
       WHERE expenseId = ${LUNCH} AND NOT (${CASEYS});
     UPDATE expense_left_over_people SET percentage = NULL WHERE ${CASEYS}`,
  ],
  [
    'a second way stored for the expense',
    `INSERT INTO expense_splits (expenseId, way) VALUES (${LUNCH}, 'equally')`,
  ],
])('refuses a file with %s for a split By amount', async (_what, sql) => {
  const file = await fileWithLunch(sql);
  const phone = newPhone();
  await startOn(phone);
  const before = dataIn(phone.database);

  await chooseFile(file);

  expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
  expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
  expect(dataIn(phone.database)).toEqual(before);
});

test('imports a file whose left over people are not used by the way of what was left over', async () => {
  const file = await fileWithLunch(
    `UPDATE expense_splits_by_amount SET leftOver = 'proportion' WHERE expenseId = ${LUNCH}`,
  );
  const phone = newPhone();
  await startOn(phone);

  await importFile(file);

  const now = dataIn(phone.database);
  expect(rowsOf(now, 'expense_splits_by_amount')).toMatchObject([
    { leftOver: 'proportion' },
  ]);
  expect(rowsOf(now, 'expense_left_over_people')).toHaveLength(2);
});
