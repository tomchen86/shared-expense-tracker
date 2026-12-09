import { Alert } from 'react-native';
import {
  close,
  dataIn,
  exportData,
  importFile,
  newPhone,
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
// repayment: the import's rules for each have to pass side by side. Set up as backup-split.test.tsx is.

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
