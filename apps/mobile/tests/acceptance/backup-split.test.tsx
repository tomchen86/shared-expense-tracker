import { Alert } from 'react-native';
import { listGroups, removeGroupMember } from '../../src/groups';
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
  type Phone,
} from './backup-app';
import {
  expectFormClosed,
  openEditExpense,
  press,
  resetPhone,
} from './ledger-expense-app';
import {
  addGroupExpense,
  percentageText,
  rowValue,
} from './ledger-group-expense-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
} from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';

// How an expense was split, through an export and an import (issue 323). Runs as
// backup-import.test.tsx does: on iOS, on a development build, each test on phones of its
// own (backup-app), in Taipei at 2026-11-18 14:32, in a region whose currency is USD. The
// expenses split by percentage are added through the expense form, so the export files
// hold what the app itself stores of the way.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('./backup-app')>('./backup-app')
      .openPhoneDatabase(),
}));

jest.mock(
  '../../src/storage/expo-files',
  () =>
    jest.requireActual<typeof import('./backup-app')>('./backup-app')
      .phoneFiles,
);

// Not virtual, as in the expense form tests.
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

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
});

afterEach(async () => {
  jest.restoreAllMocks();
  await removePhones();
});

const YOU = 'Taylor (You)';

/** Brisbane with Casey and Blake, on a phone whose name is Taylor. */
const BRISBANE = {
  name: 'Taylor',
  groups: [{ name: 'Brisbane', members: ['Casey', 'Blake'] }],
};

/** The ID of the expense titled `title` in what a phone database holds. */
const idOf = (data: ReturnType<typeof dataIn>, title: string) =>
  rowsOf<{ id: string; title: string }>(data, 'expenses').find(
    (expense) => expense.title === title,
  )!.id;

/** The shares of the expense `id` in what a phone database holds, in their order. */
const sharesOf = (data: ReturnType<typeof dataIn>, id: string) =>
  rowsOf<{ expenseId: string; amountMinor: number; position: number }>(
    data,
    'expense_shares',
  )
    .filter((share) => share.expenseId === id)
    .sort((a, b) => a.position - b.position)
    .map((share) => share.amountMinor);

test('[BACKUP-13.3] [LEDGER-287.1] keeps how an expense was split through an export and an import on a new phone', async () => {
  const taylors = newPhone();
  await writeData(taylors, BRISBANE);
  const app = await startOn(taylors);
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Lunch',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    percentages: ['70', '30'],
  });
  await tapTab('Settings');
  const exported = await exportData();
  const data = dataIn(taylors.database);
  await close(app);
  jest.mocked(Alert.alert).mockClear();
  await startOn(phone);

  await importFile(exported.copy);

  const now = dataIn(phone.database);
  expect(now).toEqual(data);
  const lunch = idOf(now, 'Lunch');
  expect(sharesOf(now, lunch)).toEqual([7001, 3000]);
  await openEditExpense(lunch);
  expect(rowValue('Split between')).toBe('2 people');
  expect(rowValue('Split')).toBe('By percentage');
  expect([YOU, 'Casey'].map(percentageText)).toEqual(['70', '30']);
  await press('Cancel');
  await expectFormClosed();
});

test('[BACKUP-16.4] imports expenses split by percentage with a former member in the split and with a percentage of 0', async () => {
  const taylors = newPhone();
  await writeData(taylors, BRISBANE);
  const app = await startOn(taylors);
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Lunch',
    payer: 'Casey',
    sharers: [YOU, 'Blake'],
    percentages: ['70', '30'],
  });
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Tea',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    percentages: ['100', ''],
  });
  await close(app);
  await writeData(taylors, {}, async (database) => {
    const [brisbane] = await listGroups(database);
    const blake = brisbane.members.find((member) => member.name === 'Blake')!;
    await removeGroupMember(database, brisbane.id, blake.id);
  });
  const { file, data } = await exportFrom(taylors);
  await startOn(phone);

  await importFile(file);

  const now = dataIn(phone.database);
  expect(now).toEqual(data);
  expect(sharesOf(now, idOf(now, 'Lunch'))).toEqual([7001, 3000]);
  expect(sharesOf(now, idOf(now, 'Tea'))).toEqual([10001, 0]);
  await openEditExpense(idOf(now, 'Tea'));
  expect(rowValue('Split')).toBe('By percentage');
  expect([YOU, 'Casey'].map(percentageText)).toEqual(['100', '0']);
});

/** The table that holds each person's percentage of an expense split by percentage. */
const PERCENTAGES = 'expense_split_percentages';
const OF_LUNCH = "expenseId = (SELECT id FROM expenses WHERE title = 'Lunch')";
const MEMBER = (name: string) =>
  `(SELECT id FROM group_members WHERE name = '${name}')`;

test.each([
  [
    'percentages that add up to 90',
    `UPDATE ${PERCENTAGES} SET percentage = 20 WHERE ${OF_LUNCH} AND participant = ${MEMBER('Casey')}`,
  ],
  [
    'a percentage under someone who is not in the split',
    `UPDATE ${PERCENTAGES} SET participant = ${MEMBER('Blake')} WHERE ${OF_LUNCH} AND participant = ${MEMBER('Casey')}`,
  ],
])(
  '[BACKUP-16.4] writes nothing and says the file cannot be used for an expense split by percentage with %s',
  async (_what, sql) => {
    const taylors = newPhone();
    await writeData(taylors, BRISBANE);
    const app = await startOn(taylors);
    await addGroupExpense({
      group: 'Brisbane',
      title: 'Lunch',
      payer: 'Casey',
      sharers: [YOU, 'Casey'],
      percentages: ['70', '30'],
    });
    await close(app);
    const { file } = await exportFrom(taylors);
    await startOn(phone);
    const before = dataIn(phone.database);

    await chooseFile(edited(file, sql));

    expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
    expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
    expect(dataIn(phone.database)).toEqual(before);
  },
);
