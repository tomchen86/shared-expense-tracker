import { Alert } from 'react-native';
import { waitFor } from '@testing-library/react-native';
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
  pressAlertButton,
  REPLACE,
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
  openNewExpense,
  press,
  resetPhone,
} from './ledger-expense-app';
import {
  addGroupExpense,
  amountText,
  chooseWay,
  discountText,
  fillGroupExpense,
  itemTexts,
  itemsFor,
  leftOver,
  leftOverPercentageText,
  percentageText,
  rowValue,
  type GroupExpenseInput,
} from './ledger-group-expense-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { detailLines, openDetails } from './ledger-expense-list-app';
import { selectedTab, tapTab } from './shell-tabs-app';

// How an expense was split, through an export and an import (issue 323). Runs as
// backup-import.test.tsx does: on iOS, on a development build, each test on phones of its
// own (backup-app), in Taipei at 2026-11-18 14:32, in a region whose currency is USD. The
// expenses split by percentage or By amount (issue 324) are added through the expense
// form, so the export files hold what the app itself stores of the way. The files that
// break a rule of By amount are made by changing the expense, its payments and its shares
// in such a file, and those tests name no table that holds the way. Where the app keeps a
// person's amount, percentage of what was left over or place among the people sharing it
// is its own business: when taking a share out of a file would take those along in one
// layout and leave them behind in another, the test accepts a refusal, or an import that
// shows nothing of them (NEVER_KEPT). The files a change of the shares cannot make (a
// percentage of what was left over changed, taken out or emptied; a second stored way) are
// made in the tables the app keeps the way in.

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

test('[BACKUP-13.4] [LEDGER-287.5] keeps how an expense was split through an export and an import on a new phone', async () => {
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

test('[BACKUP-16.8] imports expenses split by percentage with a former member in the split and with a percentage of 0', async () => {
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
  '[BACKUP-16.8] writes nothing and says the file cannot be used for an expense split by percentage with %s',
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

// By amount

const EVERYONE = [YOU, 'Casey', 'Blake'];

/**
 * Adds Brisbane's Lunch for 100.01 through the form: Casey pays, split By amount between
 * Taylor, Casey and Blake, with 20 typed for Taylor, unless `input` says otherwise.
 */
const addAmountLunch = (input: Partial<GroupExpenseInput> = {}) =>
  addGroupExpense({
    group: 'Brisbane',
    title: 'Lunch',
    payer: 'Casey',
    sharers: EVERYONE,
    amounts: ['20', '', ''],
    ...input,
  });

test('[BACKUP-13.4] [LEDGER-287.5] keeps how expenses split By amount were split, each way to split what was left over, through an export and an import on a new phone', async () => {
  const taylors = newPhone();
  await writeData(taylors, BRISBANE);
  const app = await startOn(taylors);
  await addAmountLunch({
    amounts: ['20', '10', ''],
    leftOver: { between: ['Casey', 'Blake'] },
  });
  await addAmountLunch({
    title: 'Tea',
    amounts: ['20', '10', ''],
    leftOver: { percentages: ['50', '30', '20'] },
  });
  await addAmountLunch({
    title: 'Cake',
    amounts: ['20', '10', ''],
    leftOver: 'In proportion',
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
  expect(sharesOf(now, idOf(now, 'Lunch'))).toEqual([2000, 4501, 3500]);
  expect(sharesOf(now, idOf(now, 'Tea'))).toEqual([5501, 3100, 1400]);
  expect(sharesOf(now, idOf(now, 'Cake'))).toEqual([6667, 3334, 0]);

  await openEditExpense(idOf(now, 'Lunch'));
  expect(rowValue('Split')).toBe('By amount');
  expect(EVERYONE.map(amountText)).toEqual(['20.00', '10.00', '']);
  expect(leftOver()).toBe('Left over $70.01, Shared equally');
  expect(rowValue('Between')).toBe('2 people');
  await press('Cancel');
  await expectFormClosed();

  await openEditExpense(idOf(now, 'Tea'));
  expect(rowValue('Split')).toBe('By amount');
  expect(EVERYONE.map(amountText)).toEqual(['20.00', '10.00', '']);
  expect(leftOver()).toBe('Left over $70.01, By percentage');
  expect(EVERYONE.map(leftOverPercentageText)).toEqual(['50', '30', '20']);
  await press('Cancel');
  await expectFormClosed();

  await openEditExpense(idOf(now, 'Cake'));
  expect(rowValue('Split')).toBe('By amount');
  expect(EVERYONE.map(amountText)).toEqual(['20.00', '10.00', '']);
  expect(leftOver()).toBe('Left over $70.01, In proportion');
});

test('[BACKUP-35.2] imports an expense split By amount whose left over was shared by a former member', async () => {
  const taylors = newPhone();
  await writeData(taylors, BRISBANE);
  const app = await startOn(taylors);
  await addAmountLunch({ leftOver: { between: ['Casey', 'Blake'] } });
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
  expect(sharesOf(now, idOf(now, 'Lunch'))).toEqual([2000, 4001, 4000]);
});

const LUNCH = "(SELECT id FROM expenses WHERE title = 'Lunch')";
/**
 * The table that holds, for an expense split By amount, the people sharing what was left
 * over and each one's percentage of it.
 */
const LEFT_OVER_PEOPLE = 'expense_left_over_people';
const SHARE_OF = (name: string) =>
  `expenseId = ${LUNCH} AND participant = ${MEMBER(name)}`;

test.each<[string, Partial<GroupExpenseInput>, number[], string]>([
  [
    "amounts that add up to more than the expense's amount",
    { sharers: [YOU, 'Casey'], amounts: ['70.01', '30'] },
    [7001, 3000],
    `UPDATE expenses SET amountMinor = 5000 WHERE id = ${LUNCH};
     UPDATE expense_payments SET amountMinor = 5000 WHERE expenseId = ${LUNCH};
     UPDATE expense_shares SET amountMinor = 2500 WHERE expenseId = ${LUNCH}`,
  ],
  [
    'everyone in the split stored as sharing what was left over',
    { amounts: ['', '', ''], leftOver: { between: ['Casey', 'Blake'] } },
    [0, 5001, 5000],
    `DELETE FROM expense_shares WHERE ${SHARE_OF('Taylor')};
     UPDATE expense_shares SET position = position - 1 WHERE expenseId = ${LUNCH}`,
  ],
  [
    'percentages of what was left over that add up to 110',
    {
      sharers: [YOU, 'Casey'],
      amounts: ['20', ''],
      leftOver: { percentages: ['60', '40'] },
    },
    [6801, 3200],
    `UPDATE ${LEFT_OVER_PEOPLE} SET percentage = 50 WHERE ${SHARE_OF('Casey')}`,
  ],
  [
    'percentages of what was left over that add up to 90',
    {
      sharers: [YOU, 'Casey'],
      amounts: ['20', ''],
      leftOver: { percentages: ['60', '40'] },
    },
    [6801, 3200],
    `UPDATE ${LEFT_OVER_PEOPLE} SET percentage = 30 WHERE ${SHARE_OF('Casey')}`,
  ],
  [
    'an empty percentage of what was left over under someone who is not in the split',
    {
      sharers: [YOU, 'Casey'],
      amounts: ['20', ''],
      leftOver: { percentages: ['60', '40'] },
    },
    [6801, 3200],
    `INSERT INTO ${LEFT_OVER_PEOPLE} (expenseId, participant, percentage)
       VALUES (${LUNCH}, ${MEMBER('Blake')}, NULL)`,
  ],
  [
    // Blake's stored percentage is 0, so the others still add up to 100.
    'no percentage of what was left over for someone in the split',
    { leftOver: { percentages: ['60', '40', ''] } },
    [6801, 3200, 0],
    `DELETE FROM ${LEFT_OVER_PEOPLE} WHERE ${SHARE_OF('Blake')}`,
  ],
  [
    'an empty percentage of what was left over for someone in the split',
    { leftOver: { percentages: ['60', '40', ''] } },
    [6801, 3200, 0],
    `UPDATE ${LEFT_OVER_PEOPLE} SET percentage = NULL WHERE ${SHARE_OF('Blake')}`,
  ],
  [
    // On its own, a stored Equally breaks no rule (BACKUP-16.8): the two ways together do.
    'another way stored for it as well',
    {},
    [4667, 2667, 2667],
    `INSERT INTO expense_splits (expenseId, way) VALUES (${LUNCH}, 'equally')`,
  ],
])(
  '[BACKUP-35.2] writes nothing and says the file cannot be used for an expense split By amount with %s',
  async (_what, input, shares, sql) => {
    const taylors = newPhone();
    await writeData(taylors, BRISBANE);
    const app = await startOn(taylors);
    await addAmountLunch(input);
    await close(app);
    const { file, data } = await exportFrom(taylors);
    expect(sharesOf(data, idOf(data, 'Lunch'))).toEqual(shares);
    await startOn(phone);
    const before = dataIn(phone.database);

    await chooseFile(edited(file, sql));

    expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
    expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
    expect(dataIn(phone.database)).toEqual(before);
  },
);

/** How Lunch was split, as its details say it: the lines from HOW IT WAS SPLIT up to Group. */
function howLunchWasSplit() {
  const lines = detailLines();
  return lines.slice(lines.indexOf('HOW IT WAS SPLIT'), lines.indexOf('Group'));
}

const BY_AMOUNT = ['HOW IT WAS SPLIT', 'Split', 'By amount'];

/**
 * Files where a share was taken out of, or put into, an expense split By amount. Where
 * the app stores what it keeps for a person apart from their share, the file now breaks
 * the rule named first and is refused. Where it stores it with the share, the change
 * took it along, the file breaks no rule, and the details of the imported Lunch read as
 * the last element says. The details show nothing kept under a person who is not in the
 * split, so the test also looks through the phone's data: apart from a payment, no row
 * names both Lunch and a member who is not in its split. Either way the phone never holds
 * what the rule forbids.
 */
const NEVER_KEPT: [
  string,
  Partial<GroupExpenseInput>,
  number[],
  string,
  string[],
][] = [
  [
    'an amount under someone who is not in the split',
    // Taylor pays, so the Lunch that is left with Casey alone in the split still has to
    // do with Taylor and stays on the Expenses list (LEDGER-64.5).
    { payer: YOU, sharers: [YOU, 'Casey'], amounts: ['20', ''] },
    [6001, 4000],
    `DELETE FROM expense_shares WHERE ${SHARE_OF('Taylor')};
     UPDATE expense_shares SET amountMinor = 10001, position = 0 WHERE ${SHARE_OF('Casey')}`,
    [...BY_AMOUNT, 'Left over $100.01', 'Shared equally'],
  ],
  [
    'someone sharing what was left over who is not in the split',
    { amounts: ['', '', ''], leftOver: { between: ['Casey'] } },
    [0, 10001, 0],
    `DELETE FROM expense_shares WHERE ${SHARE_OF('Casey')};
     UPDATE expense_shares SET amountMinor = 10001 WHERE ${SHARE_OF('Taylor')};
     UPDATE expense_shares SET position = 1 WHERE ${SHARE_OF('Blake')}`,
    [...BY_AMOUNT, 'Left over $100.01', 'Shared equally'],
  ],
  [
    'someone in the split who has no percentage of what was left over',
    {
      sharers: [YOU, 'Casey'],
      amounts: ['20', ''],
      leftOver: { percentages: ['60', '40'] },
    },
    [6801, 3200],
    `INSERT INTO expense_shares (expenseId, participant, amountMinor, position)
       VALUES (${LUNCH}, ${MEMBER('Blake')}, 0, 2)`,
    [
      ...BY_AMOUNT,
      YOU,
      '$20.00',
      'Left over $80.01',
      'By percentage',
      YOU,
      '60%',
      'Casey',
      '40%',
      'Blake',
      '0%',
    ],
  ],
  [
    'a percentage of what was left over under someone who is not in the split',
    { amounts: ['20', '', ''], leftOver: { percentages: ['60', '40', ''] } },
    [6801, 3200, 0],
    `DELETE FROM expense_shares WHERE ${SHARE_OF('Blake')}`,
    [
      ...BY_AMOUNT,
      YOU,
      '$20.00',
      'Left over $80.01',
      'By percentage',
      YOU,
      '60%',
      'Casey',
      '40%',
    ],
  ],
];

test.each(NEVER_KEPT)(
  '[BACKUP-35.2] never keeps %s for an expense split By amount: the file is refused, or imported without it',
  async (_what, input, shares, sql, kept) => {
    const taylors = newPhone();
    await writeData(taylors, BRISBANE);
    const app = await startOn(taylors);
    await addAmountLunch(input);
    await close(app);
    const { file, data } = await exportFrom(taylors);
    expect(sharesOf(data, idOf(data, 'Lunch'))).toEqual(shares);
    await startOn(phone);
    const before = dataIn(phone.database);

    await chooseFile(edited(file, sql));

    const alert = await nextAlert(1);
    if (alert[0] !== REPLACE) {
      expect(alert).toEqual(CANNOT_USE_FILE);
      expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
      expect(dataIn(phone.database)).toEqual(before);
      return;
    }
    await pressAlertButton('Replace');
    await waitFor(() => expect(selectedTab()).toBe('Expenses'));
    await settle();
    await openDetails('Lunch');
    expect(howLunchWasSplit()).toEqual(kept);
    const now = dataIn(phone.database);
    const lunch = idOf(now, 'Lunch');
    const inSplit = new Set(
      rowsOf<{ expenseId: string; participant: string }>(now, 'expense_shares')
        .filter((share) => share.expenseId === lunch)
        .map((share) => share.participant),
    );
    const outside = rowsOf<{ id: string }>(now, 'group_members')
      .map((member) => member.id)
      .filter((id) => !inSplit.has(id));
    expect(
      Object.entries(now)
        .filter(([table]) => table !== 'expense_payments')
        .filter(([, rows]) =>
          rows.some(
            (row) =>
              row.includes(lunch) && outside.some((id) => row.includes(id)),
          ),
        )
        .map(([table]) => table),
    ).toEqual([]);
  },
);

test('[BACKUP-35.2] imports an expense split By amount whose shares are not what its way gives, and keeps both', async () => {
  const taylors = newPhone();
  await writeData(taylors, BRISBANE);
  const app = await startOn(taylors);
  await addAmountLunch({ sharers: [YOU, 'Casey'], amounts: ['20', ''] });
  await close(app);
  const { file, data } = await exportFrom(taylors);
  expect(sharesOf(data, idOf(data, 'Lunch'))).toEqual([6001, 4000]);
  await startOn(phone);

  await importFile(
    edited(
      file,
      `UPDATE expense_shares SET amountMinor = 7001 WHERE ${SHARE_OF('Taylor')};
       UPDATE expense_shares SET amountMinor = 3000 WHERE ${SHARE_OF('Casey')}`,
    ),
  );

  const now = dataIn(phone.database);
  expect(sharesOf(now, idOf(now, 'Lunch'))).toEqual([7001, 3000]);
  await openEditExpense(idOf(now, 'Lunch'));
  expect(rowValue('Split')).toBe('By amount');
  expect([YOU, 'Casey'].map(amountText)).toEqual(['20.00', '']);
  expect(leftOver()).toBe('Left over $80.01, Shared equally');
});

// By item

/** Wine for 30.01, for Taylor and Casey. */
const WINE = { name: 'Wine', amount: '30.01', for: [YOU, 'Casey'] };

/**
 * Adds Brisbane's Lunch for 100.01 through the form: Casey pays, split By item between
 * Taylor, Casey and Blake, with Wine, unless `input` says otherwise.
 */
const addItemLunch = (input: Partial<GroupExpenseInput> = {}) =>
  addGroupExpense({
    group: 'Brisbane',
    title: 'Lunch',
    payer: 'Casey',
    sharers: EVERYONE,
    items: [WINE],
    ...input,
  });

const BY_ITEM = ['HOW IT WAS SPLIT', 'Split', 'By item'];

/** Wine for 25, for Taylor and Casey, and Steak for 70, for everyone, with 20 off. */
const WITH_A_DISCOUNT: Partial<GroupExpenseInput> = {
  items: [
    { name: 'Wine', amount: '25', for: [YOU, 'Casey'] },
    { name: 'Steak', amount: '70' },
  ],
  discount: '20',
};

test('[BACKUP-13.4] [LEDGER-287.5] keeps how an expense split By item was split, its items, who shares each and the way to split what was left over, through an export and an import on a new phone', async () => {
  const taylors = newPhone();
  await writeData(taylors, BRISBANE);
  const app = await startOn(taylors);
  await addItemLunch({
    items: [WINE, { amount: '12' }],
    leftOver: 'In proportion',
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
  expect(sharesOf(now, idOf(now, 'Lunch'))).toEqual([4525, 4524, 952]);

  await openEditExpense(idOf(now, 'Lunch'));
  expect(rowValue('Split')).toBe('By item');
  expect(itemTexts()).toEqual([
    ['Wine', '30.01'],
    ['', '12.00'],
  ]);
  expect(itemsFor()).toEqual(['Taylor (You) and Casey', 'Everyone']);
  expect(leftOver()).toBe('Left over $58.00, In proportion');
  await press('Cancel');
  await expectFormClosed();

  await openDetails('Lunch');
  expect(howLunchWasSplit()).toEqual([
    ...BY_ITEM,
    'Wine',
    'Taylor (You), Casey',
    '$30.01',
    'Item 2',
    'Everyone',
    '$12.00',
    'Left over $58.00',
    'In proportion',
  ]);
});

test('[BACKUP-44.4] imports an expense split By item with an item for a former member', async () => {
  const taylors = newPhone();
  await writeData(taylors, BRISBANE);
  const app = await startOn(taylors);
  await addItemLunch({
    items: [{ name: 'Wine', amount: '30.01', for: [YOU, 'Blake'] }],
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
  expect(sharesOf(now, idOf(now, 'Lunch'))).toEqual([3834, 2333, 3834]);
});

test('[BACKUP-44.4] imports an expense split By item with 100 items', async () => {
  const taylors = newPhone();
  await writeData(taylors, BRISBANE);
  const app = await startOn(taylors);
  await addItemLunch();
  await close(app);
  const { file } = await exportFrom(taylors);
  await startOn(phone);

  await importFile(
    edited(
      file,
      `WITH RECURSIVE item(position) AS (
         SELECT 2 UNION ALL SELECT position + 1 FROM item WHERE position < 100)
       INSERT INTO expense_split_items (expenseId, position, name, amountMinor)
         SELECT ${LUNCH}, position, 'Bread', 0 FROM item`,
    ),
  );

  const now = dataIn(phone.database);
  const lunch = idOf(now, 'Lunch');
  expect(sharesOf(now, lunch)).toEqual([3834, 3834, 2333]);
  expect(
    rowsOf<{ expenseId: string }>(now, 'expense_split_items').filter(
      (item) => item.expenseId === lunch,
    ),
  ).toHaveLength(100);
});

/** Steak for 50 beside Wine for 70.01: 120.01, which only a discount brings down to Lunch's 100.01. */
const LESS_20: Partial<GroupExpenseInput> = {
  sharers: [YOU, 'Casey'],
  items: [
    { name: 'Wine', amount: '70.01' },
    { name: 'Steak', amount: '50' },
  ],
  discount: '20',
};
/** The discount is on the row of expense_splits_by_amount that says By item (ADR-0090). */
const DISCOUNT_OF = (value: number) =>
  `UPDATE expense_splits_by_amount SET discountMinor = ${value} WHERE expenseId = ${LUNCH}`;

test("[BACKUP-44.4] imports items that come to the expense's amount once the discount is taken off", async () => {
  const taylors = newPhone();
  await writeData(taylors, BRISBANE);
  const app = await startOn(taylors);
  await addItemLunch(LESS_20);
  await close(app);
  const { file, data } = await exportFrom(taylors);
  await startOn(phone);

  await importFile(file);

  expect(dataIn(phone.database)).toEqual(data);
});

test('[BACKUP-110.2] [BACKUP-44.4] imports a discount that is more than the amount and not more than the items', async () => {
  const taylors = newPhone();
  await writeData(taylors, BRISBANE);
  const app = await startOn(taylors);
  await addItemLunch({
    amount: '35',
    items: [
      { name: 'Wine', amount: '25' },
      { name: 'Steak', amount: '70' },
    ],
    discount: '60',
  });
  await close(app);
  const { file, data } = await exportFrom(taylors);
  expect(sharesOf(data, idOf(data, 'Lunch'))).toEqual([1167, 1167, 1166]);
  await startOn(phone);

  await importFile(file);

  expect(dataIn(phone.database)).toEqual(data);
});

test('[BACKUP-13.4] [BACKUP-110.2] [LEDGER-287.5] keeps the discount of a split By item through an export and an import on a new phone', async () => {
  const taylors = newPhone();
  await writeData(taylors, BRISBANE);
  const app = await startOn(taylors);
  await addItemLunch(WITH_A_DISCOUNT);
  await close(app);
  const { file, data } = await exportFrom(taylors);
  await startOn(phone);

  await importFile(file);

  const now = dataIn(phone.database);
  expect(now).toEqual(data);
  expect(sharesOf(now, idOf(now, 'Lunch'))).toEqual([3663, 3662, 2676]);
  await openEditExpense(idOf(now, 'Lunch'));
  expect(discountText()).toBe('20.00');
  expect(leftOver()).toBe('Left over $25.01, Shared equally');
  await press('Cancel');
  await expectFormClosed();
  await openDetails('Lunch');
  expect(howLunchWasSplit()).toEqual([
    ...BY_ITEM,
    'Wine',
    'Taylor (You), Casey',
    '$25.00',
    'Steak',
    'Everyone',
    '$70.00',
    'Discount',
    '-$20.00',
    'Left over $25.01',
    'Shared equally',
  ]);
});

test.each<[string, string, () => Promise<void>]>([
  ['0 in Discount', '0', async () => undefined],
  [
    'something in Discount before the split became By amount',
    '5',
    () => chooseWay('By amount'),
  ],
])(
  '[BACKUP-110.2] [BACKUP-13.4] [LEDGER-287.5] imports an expense that was saved with %s, which has no discount',
  async (_what, discount, change) => {
    const taylors = newPhone();
    await writeData(taylors, BRISBANE);
    const app = await startOn(taylors);
    await tapTab('Expenses');
    await openNewExpense();
    await fillGroupExpense({
      group: 'Brisbane',
      title: 'Lunch',
      payer: 'Casey',
      sharers: EVERYONE,
      items: [WINE],
      discount,
    });
    await change();
    await press('Add');
    await expectFormClosed();
    await close(app);
    const { file, data } = await exportFrom(taylors);
    await startOn(phone);

    await importFile(file);

    expect(dataIn(phone.database)).toEqual(data);
  },
);

/** Lunch with every amount the largest there is, and this discount, which leaves at most 1. */
const LARGEST_WITH = (discount: number) =>
  `UPDATE expenses SET amountMinor = 999999999999 WHERE id = ${LUNCH};
   UPDATE expense_payments SET amountMinor = 999999999999 WHERE expenseId = ${LUNCH};
   UPDATE expense_shares SET amountMinor = 333333333333 WHERE expenseId = ${LUNCH};
   UPDATE expense_split_items SET amountMinor = 999999999999 WHERE expenseId = ${LUNCH};
   ${DISCOUNT_OF(discount)}`;

test('[BACKUP-110.2] imports the largest discount', async () => {
  const taylors = newPhone();
  await writeData(taylors, BRISBANE);
  const app = await startOn(taylors);
  await addItemLunch(WITH_A_DISCOUNT);
  await close(app);
  const { file } = await exportFrom(taylors);
  await startOn(phone);

  await importFile(edited(file, LARGEST_WITH(999_999_999_999)));

  await openDetails('Lunch');
  expect(howLunchWasSplit()).toEqual(
    expect.arrayContaining(['Discount', '-$9,999,999,999.99']),
  );
});

test.each<[string, string]>([
  ['a stored 0', DISCOUNT_OF(0)],
  ['one below 0', DISCOUNT_OF(-1)],
  ['one with a fraction', DISCOUNT_OF(19.5)],
  ['one past the largest amount', LARGEST_WITH(1_000_000_000_000)],
  ['one that is more than the items', DISCOUNT_OF(9501)],
  [
    'a stored 0, for an expense in the trash',
    `${DISCOUNT_OF(0)}; UPDATE expenses SET trashOrder = 1 WHERE id = ${LUNCH}`,
  ],
  [
    'one beside another split',
    `DELETE FROM expense_split_item_people WHERE expenseId = ${LUNCH};
     DELETE FROM expense_split_items WHERE expenseId = ${LUNCH};
     UPDATE expense_splits_by_amount SET way = 'amount' WHERE expenseId = ${LUNCH}`,
  ],
])(
  '[BACKUP-110.2] writes nothing and says the file cannot be used for a discount that is %s',
  async (_what, sql) => {
    const taylors = newPhone();
    await writeData(taylors, BRISBANE);
    const app = await startOn(taylors);
    await addItemLunch(WITH_A_DISCOUNT);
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

test.each<[string, Partial<GroupExpenseInput>, number[], string]>([
  [
    "items that add up to more than the expense's amount less a smaller discount",
    LESS_20,
    [5001, 5000],
    DISCOUNT_OF(1999),
  ],
  [
    "items that add up to more than the expense's amount",
    {
      sharers: [YOU, 'Casey'],
      items: [
        { name: 'Wine', amount: '70.01' },
        { name: 'Steak', amount: '30' },
      ],
    },
    [5001, 5000],
    `UPDATE expenses SET amountMinor = 5000 WHERE id = ${LUNCH};
     UPDATE expense_payments SET amountMinor = 5000 WHERE expenseId = ${LUNCH};
     UPDATE expense_shares SET amountMinor = 2500 WHERE expenseId = ${LUNCH}`,
  ],
  [
    'an item stored as for everyone in the split',
    { items: [{ amount: '100.01', for: ['Casey', 'Blake'] }] },
    [0, 5001, 5000],
    `DELETE FROM expense_shares WHERE ${SHARE_OF('Taylor')};
     UPDATE expense_shares SET position = position - 1 WHERE expenseId = ${LUNCH}`,
  ],
  // The rows below name the tables the app keeps a split By item in: a split By item is a
  // row of expense_splits_by_amount whose way is 'item', with its items in
  // expense_split_items, the people of each in expense_split_item_people, and its Left over
  // setting in LEFT_OVER_PEOPLE, as By amount's. An amount out of range and one person twice
  // in an item are refused by those tables' own CHECK and primary key (BACKUP-16.8).
  [
    // On its own, a stored Equally breaks no rule (BACKUP-16.8): the two ways together do.
    'another way stored for it as well',
    {},
    [3834, 3834, 2333],
    `INSERT INTO expense_splits (expenseId, way) VALUES (${LUNCH}, 'equally')`,
  ],
  [
    "By amount's amounts stored for it as well",
    {},
    [3834, 3834, 2333],
    `INSERT INTO expense_split_amounts (expenseId, participant, amountMinor)
       VALUES (${LUNCH}, ${MEMBER('Blake')}, 100)`,
  ],
  [
    'more than 100 stored items',
    {},
    [3834, 3834, 2333],
    `WITH RECURSIVE item(position) AS (
       SELECT 2 UNION ALL SELECT position + 1 FROM item WHERE position < 101)
     INSERT INTO expense_split_items (expenseId, position, name, amountMinor)
       SELECT ${LUNCH}, position, 'Bread', 0 FROM item`,
  ],
  [
    'an empty stored name',
    {},
    [3834, 3834, 2333],
    `UPDATE expense_split_items SET name = '' WHERE expenseId = ${LUNCH}`,
  ],
  // A name is empty once the form's trim leaves nothing of it (LEDGER-300.3).
  ...(
    [
      ['spaces', "'   '"],
      ['a tab', 'char(9)'],
      ['a full-width space', 'char(12288)'],
    ] as const
  ).map(
    ([what, name]): [string, Partial<GroupExpenseInput>, number[], string] => [
      `a stored name of only ${what}`,
      {},
      [3834, 3834, 2333],
      `UPDATE expense_split_items SET name = ${name} WHERE expenseId = ${LUNCH}`,
    ],
  ),
  [
    // Items go with a split By item only.
    'its way stored as By amount, its items kept',
    {},
    [3834, 3834, 2333],
    `UPDATE expense_splits_by_amount SET way = 'amount' WHERE expenseId = ${LUNCH}`,
  ],
  [
    'percentages of what was left over that add up to 110',
    {
      sharers: [YOU, 'Casey'],
      items: [{ name: 'Wine', amount: '20', for: [YOU] }],
      leftOver: { percentages: ['60', '40'] },
    },
    [6801, 3200],
    `UPDATE ${LEFT_OVER_PEOPLE} SET percentage = 50 WHERE ${SHARE_OF('Casey')}`,
  ],
  [
    'percentages of what was left over that add up to 90',
    {
      sharers: [YOU, 'Casey'],
      items: [{ name: 'Wine', amount: '20', for: [YOU] }],
      leftOver: { percentages: ['60', '40'] },
    },
    [6801, 3200],
    `UPDATE ${LEFT_OVER_PEOPLE} SET percentage = 30 WHERE ${SHARE_OF('Casey')}`,
  ],
  [
    // Blake's stored percentage is 0, so the others still add up to 100.
    'no percentage of what was left over for someone in the split',
    { leftOver: { percentages: ['60', '40', ''] } },
    [5701, 4300, 0],
    `DELETE FROM ${LEFT_OVER_PEOPLE} WHERE ${SHARE_OF('Blake')}`,
  ],
  [
    'an empty percentage of what was left over for someone in the split',
    { leftOver: { percentages: ['60', '40', ''] } },
    [5701, 4300, 0],
    `UPDATE ${LEFT_OVER_PEOPLE} SET percentage = NULL WHERE ${SHARE_OF('Blake')}`,
  ],
  [
    'everyone in the split stored as sharing what was left over',
    { items: [], leftOver: { between: ['Casey', 'Blake'] } },
    [0, 5001, 5000],
    `DELETE FROM expense_shares WHERE ${SHARE_OF('Taylor')};
     UPDATE expense_shares SET position = position - 1 WHERE expenseId = ${LUNCH}`,
  ],
  [
    'a percentage of what was left over under someone who is not in the split',
    {
      sharers: [YOU, 'Casey'],
      items: [{ name: 'Wine', amount: '20', for: [YOU] }],
      leftOver: { percentages: ['60', '40'] },
    },
    [6801, 3200],
    `INSERT INTO ${LEFT_OVER_PEOPLE} (expenseId, participant, percentage)
       VALUES (${LUNCH}, ${MEMBER('Blake')}, 0)`,
  ],
  [
    'an empty percentage of what was left over under someone who is not in the split',
    {
      sharers: [YOU, 'Casey'],
      items: [{ name: 'Wine', amount: '20', for: [YOU] }],
      leftOver: { percentages: ['60', '40'] },
    },
    [6801, 3200],
    `INSERT INTO ${LEFT_OVER_PEOPLE} (expenseId, participant, percentage)
       VALUES (${LUNCH}, ${MEMBER('Blake')}, NULL)`,
  ],
])(
  '[BACKUP-44.4] writes nothing and says the file cannot be used for an expense split By item with %s',
  async (_what, input, shares, sql) => {
    const taylors = newPhone();
    await writeData(taylors, BRISBANE);
    const app = await startOn(taylors);
    await addItemLunch(input);
    await close(app);
    const { file, data } = await exportFrom(taylors);
    expect(sharesOf(data, idOf(data, 'Lunch'))).toEqual(shares);
    await startOn(phone);
    const before = dataIn(phone.database);

    await chooseFile(edited(file, sql));

    expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
    expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
    expect(dataIn(phone.database)).toEqual(before);
  },
);

/**
 * The tables of `data`, apart from the payments, with a row that names both Lunch and a
 * member who is not in its split. A row names Lunch when it holds Lunch's ID or the ID of
 * a row that names Lunch, such as one of its items, so a row that puts a person under an
 * item is found whether it holds the expense's ID or the item's.
 */
function tablesNamingOutsiders(data: ReturnType<typeof dataIn>, lunch: string) {
  const inSplit = new Set(
    rowsOf<{ expenseId: string; participant: string }>(data, 'expense_shares')
      .filter((share) => share.expenseId === lunch)
      .map((share) => share.participant),
  );
  const outside = rowsOf<{ id: string }>(data, 'group_members')
    .map((member) => member.id)
    .filter((id) => !inSplit.has(id));
  const rows = Object.values(data).flat();
  const ofLunch = new Set([lunch]);
  for (let found = 0; found !== ofLunch.size;) {
    found = ofLunch.size;
    for (const row of rows) {
      const { id } = JSON.parse(row) as { id?: unknown };
      if (typeof id !== 'string' || ofLunch.has(id)) continue;
      if ([...ofLunch].some((known) => row.includes(known))) ofLunch.add(id);
    }
  }
  return Object.entries(data)
    .filter(([table]) => table !== 'expense_payments')
    .filter(([, tableRows]) =>
      tableRows.some(
        (row) =>
          [...ofLunch].some((known) => row.includes(known)) &&
          outside.some((id) => row.includes(id)),
      ),
    )
    .map(([table]) => table);
}

/**
 * Files where a share was taken out of, or put into, an expense split By item, as
 * NEVER_KEPT has them for By amount, and what the details of the imported Lunch say where
 * the file breaks no rule. Where the edited file still holds a row that names Lunch, or one
 * of its items, and someone who is no longer in its split, it breaks BACKUP-44.4 and must be
 * refused: an import that drops that row instead does not pass. Where the change took such
 * rows along with the share, the file breaks no rule about who is outside the split, and is
 * either refused for what it lacks or imported as the last element says. Where the last
 * element is null, the file breaks another rule of BACKUP-44.4 and must be refused: an
 * import does not pass. The item is for
 * Casey alone, so once Casey is out it names nobody left in the split, and no rule about an
 * item stored as for everyone (BACKUP-44.4) refuses the file in Casey's place. Taylor is in
 * every split, so Lunch stays on the Expenses list (LEDGER-64.5).
 */
const NEVER_KEPT_BY_ITEM: [
  string,
  Partial<GroupExpenseInput>,
  number[],
  string,
  string[] | null,
][] = [
  [
    'an item for someone who is not in the split',
    {
      payer: YOU,
      items: [{ name: 'Wine', amount: '30.01', for: ['Casey'] }],
    },
    [2334, 5334, 2333],
    `DELETE FROM expense_shares WHERE ${SHARE_OF('Casey')};
     UPDATE expense_shares SET amountMinor = 7668 WHERE ${SHARE_OF('Taylor')};
     UPDATE expense_shares SET position = 1 WHERE ${SHARE_OF('Blake')}`,
    [
      ...BY_ITEM,
      'Wine',
      'Everyone',
      '$30.01',
      'Left over $70.00',
      'Shared equally',
    ],
  ],
  [
    'someone sharing what was left over who is not in the split',
    { payer: YOU, items: [], leftOver: { between: ['Casey'] } },
    [0, 10001, 0],
    `DELETE FROM expense_shares WHERE ${SHARE_OF('Casey')};
     UPDATE expense_shares SET amountMinor = 10001 WHERE ${SHARE_OF('Taylor')};
     UPDATE expense_shares SET position = 1 WHERE ${SHARE_OF('Blake')}`,
    [...BY_ITEM, 'Left over $100.01', 'Shared equally'],
  ],
  [
    'someone in the split who has no percentage of what was left over',
    {
      sharers: [YOU, 'Casey'],
      items: [{ name: 'Wine', amount: '20', for: [YOU] }],
      leftOver: { percentages: ['60', '40'] },
    },
    [6801, 3200],
    `INSERT INTO expense_shares (expenseId, participant, amountMinor, position)
       VALUES (${LUNCH}, ${MEMBER('Blake')}, 0, 2)`,
    // Blake is now in the split with no percentage of what was left over (BACKUP-35.2).
    null,
  ],
];

test.each(NEVER_KEPT_BY_ITEM)(
  '[BACKUP-44.4] never keeps %s for an expense split By item: the file is refused where it still holds it, or imported without it',
  async (_what, input, shares, sql, kept) => {
    const taylors = newPhone();
    await writeData(taylors, BRISBANE);
    const app = await startOn(taylors);
    await addItemLunch(input);
    await close(app);
    const { file, data } = await exportFrom(taylors);
    expect(sharesOf(data, idOf(data, 'Lunch'))).toEqual(shares);
    expect(tablesNamingOutsiders(data, idOf(data, 'Lunch'))).toEqual([]);
    const changed = edited(file, sql);
    const stillNamed = tablesNamingOutsiders(
      dataIn(changed),
      idOf(data, 'Lunch'),
    );
    await startOn(phone);
    const before = dataIn(phone.database);

    await chooseFile(changed);

    const alert = await nextAlert(1);
    if (stillNamed.length > 0 || kept === null || alert[0] !== REPLACE) {
      expect(alert).toEqual(CANNOT_USE_FILE);
      expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
      expect(dataIn(phone.database)).toEqual(before);
      return;
    }
    await pressAlertButton('Replace');
    await waitFor(() => expect(selectedTab()).toBe('Expenses'));
    await settle();
    await openDetails('Lunch');
    expect(howLunchWasSplit()).toEqual(kept);
    const now = dataIn(phone.database);
    expect(tablesNamingOutsiders(now, idOf(now, 'Lunch'))).toEqual([]);
  },
);

test('[BACKUP-44.4] imports an expense split By item whose shares are not what its way gives, and keeps both', async () => {
  const taylors = newPhone();
  await writeData(taylors, BRISBANE);
  const app = await startOn(taylors);
  await addItemLunch({
    sharers: [YOU, 'Casey'],
    items: [{ name: 'Wine', amount: '20', for: [YOU] }],
  });
  await close(app);
  const { file, data } = await exportFrom(taylors);
  expect(sharesOf(data, idOf(data, 'Lunch'))).toEqual([6001, 4000]);
  await startOn(phone);

  await importFile(
    edited(
      file,
      `UPDATE expense_shares SET amountMinor = 7001 WHERE ${SHARE_OF('Taylor')};
       UPDATE expense_shares SET amountMinor = 3000 WHERE ${SHARE_OF('Casey')}`,
    ),
  );

  const now = dataIn(phone.database);
  expect(sharesOf(now, idOf(now, 'Lunch'))).toEqual([7001, 3000]);
  await openEditExpense(idOf(now, 'Lunch'));
  expect(rowValue('Split')).toBe('By item');
  expect(itemTexts()).toEqual([['Wine', '20.00']]);
  expect(itemsFor()).toEqual(['Taylor (You)']);
  expect(leftOver()).toBe('Left over $80.01, Shared equally');
});
