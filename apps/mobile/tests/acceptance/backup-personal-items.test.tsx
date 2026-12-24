import { Alert } from 'react-native';
import {
  alertsShown,
  CANNOT_USE_FILE,
  chooseFile,
  close,
  dataIn,
  edited,
  exportFrom,
  fromBeforePersonalItems,
  importFile,
  newPhone,
  nextAlert,
  removePhones,
  resetPhones,
  rowsOf,
  startOn,
  taylorsExport,
  writeTaylorsData,
  type Data,
  type Phone,
} from './backup-app';
import {
  expectFormClosed,
  openEditExpense,
  press,
  resetPhone,
} from './ledger-expense-app';
import {
  detailLines,
  goBackFromDetails,
  openDetails,
} from './ledger-expense-list-app';
import {
  addItems,
  chooseGroup,
  chooseWay,
  discountText,
  fillDiscount,
  fillItem,
  itemTexts,
  setSplit,
} from './ledger-group-expense-app';
import {
  itemsHeading,
  linesUnderItems,
  showsItems,
} from './ledger-personal-items-app';
import { deleteByAction } from './ledger-trash-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';

// The items and the discount of a personal expense through an export and an import (BACKUP-113.1).
// Runs as backup-split.test.tsx does: on iOS, each test on phones of its own (backup-app), in
// Taipei at 2026-11-18 14:32, in a region whose currency is USD. What must be let in is saved
// through the expense form, so the files hold what the app itself stores; what must be refused is
// written in the two tables the app keeps the items and the discount in, with no constraint in
// the way. That a text in the place of a number, a U+0000 or bytes that are not UTF-8 are refused in every
// column is in the tests that walk all of them (BACKUP-53.2, BACKUP-63.1, BACKUP-64.1).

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

/** Brisbane's members: Blake was removed. */
const EVERYONE = ['Taylor (You)', 'Casey'];

const idOf = (data: Data, title: string) => {
  const found = rowsOf<{ id: string; title: string }>(data, 'expenses').find(
    (row) => row.title === title,
  );
  if (found === undefined) throw new Error(`No expense titled ${title}`);
  return found.id;
};

/** Opens Coffee run's Edit Expense, and types Latte 9.75, Scone and a discount of 1 as its items. */
async function giveCoffeeRunItems(data: Data) {
  await tapTab('Expenses');
  await openEditExpense(idOf(data, 'Coffee run'));
  await chooseGroup('Brisbane');
  await chooseWay('By item');
  await addItems(
    EVERYONE,
    { name: 'Latte', amount: '9.75' },
    { name: 'Scone' },
  );
  await fillDiscount('1');
  await setSplit(false);
  expect(itemTexts()).toEqual([
    ['Latte', '9.75'],
    ['Scone', ''],
  ]);
}

/** Taylor's data exported after Coffee run was saved with its items, changed as `change` does. */
async function exportWithItems(
  change: () => Promise<void> = async () => undefined,
  after: () => Promise<void> = async () => undefined,
) {
  const taylors = newPhone();
  await writeTaylorsData(taylors);
  const app = await startOn(taylors);
  await giveCoffeeRunItems(dataIn(taylors.database));
  await change();
  await press('Save');
  await expectFormClosed();
  await after();
  await close(app);
  return exportFrom(taylors);
}

/** The items and the discount in the tables the app keeps them in. */
const stored = (data: Data) => ({
  items: rowsOf<{ position: number; name: string | null; amountMinor: number }>(
    data,
    'personal_expense_items',
  )
    .sort((one, other) => one.position - other.position)
    .map(({ name, amountMinor }) => [name, amountMinor]),
  discounts: rowsOf<{ discountMinor: number }>(
    data,
    'personal_expense_discounts',
  ).map(({ discountMinor }) => discountMinor),
});

test('[BACKUP-113.1] [BACKUP-13.4] [LEDGER-635.1] keeps the items and the discount of a personal expense through an export and an import on a new phone', async () => {
  const { file, data } = await exportWithItems();
  expect(stored(data)).toEqual({
    items: [
      ['Latte', 975],
      ['Scone', 0],
    ],
    discounts: [100],
  });
  await startOn(phone);

  await importFile(file);

  const now = dataIn(phone.database);
  expect(now).toEqual(data);
  await tapTab('Expenses');
  await openDetails('Coffee run');
  expect(linesUnderItems(detailLines())).toEqual([
    'Latte',
    '$9.75',
    'Scone',
    '$0.00',
    'Discount',
    '-$1.00',
  ]);
  await goBackFromDetails();
  await openEditExpense(idOf(now, 'Coffee run'));
  expect(itemTexts()).toEqual([
    ['Latte', '9.75'],
    ['Scone', ''],
  ]);
  expect(discountText()).toBe('1.00');
});

test.each<
  [string, () => Promise<void>, () => Promise<void>, ReturnType<typeof stored>]
>([
  [
    'the largest amounts',
    async () => {
      await fillItem(1, { amount: '9999999999.99' });
      await fillItem(2, { amount: '9999999999.99' });
      await fillDiscount('9999999999.99');
    },
    async () => undefined,
    {
      items: [
        ['Latte', 999_999_999_999],
        ['Scone', 999_999_999_999],
      ],
      discounts: [999_999_999_999],
    },
  ],
  [
    'a discount that is more than the items',
    () => fillItem(1, { amount: '' }),
    async () => undefined,
    {
      items: [
        ['Latte', 0],
        ['Scone', 0],
      ],
      discounts: [100],
    },
  ],
  [
    'an item with no name',
    () => fillItem(1, { name: '' }),
    async () => undefined,
    {
      items: [
        [null, 975],
        ['Scone', 0],
      ],
      discounts: [100],
    },
  ],
  [
    'items, in the trash',
    async () => undefined,
    () => deleteByAction('Coffee run'),
    {
      items: [
        ['Latte', 975],
        ['Scone', 0],
      ],
      discounts: [100],
    },
  ],
])(
  '[BACKUP-113.1] [BACKUP-44.4] [BACKUP-110.2] imports a personal expense with %s, as the app saved it',
  async (_what, change, after, saved) => {
    const { file, data } = await exportWithItems(change, after);
    expect(stored(data)).toEqual(saved);
    await startOn(phone);

    await importFile(file);

    expect(dataIn(phone.database)).toEqual(data);
  },
);

// The files below are Taylor's data with these rows written in them.

const COFFEE_RUN = "(SELECT id FROM expenses WHERE title = 'Coffee run')";
const DINNER = "(SELECT id FROM expenses WHERE title = 'Dinner')";
const ITEMS = `
  INSERT INTO personal_expense_items (expenseId, position, name, amountMinor)
    VALUES (${COFFEE_RUN}, 1, 'Latte', 975), (${COFFEE_RUN}, 2, 'Scone', 0);
  INSERT INTO personal_expense_discounts (expenseId, discountMinor)
    VALUES (${COFFEE_RUN}, 100);`;
/** This many items more, each named Bun, without an amount. */
const MORE = (count: number) => `
  WITH RECURSIVE more(position) AS (
    SELECT 3 UNION ALL SELECT position + 1 FROM more WHERE position < ${count} + 2
  )
  INSERT INTO personal_expense_items (expenseId, position, name, amountMinor)
    SELECT ${COFFEE_RUN}, position, 'Bun', 0 FROM more;`;
const AMOUNT = (amount: number) =>
  `UPDATE personal_expense_items SET amountMinor = ${amount} WHERE position = 1;`;
const NAME = (name: string) =>
  `UPDATE personal_expense_items SET name = ${name} WHERE position = 1;`;
const DISCOUNT = (discount: number) =>
  `UPDATE personal_expense_discounts SET discountMinor = ${discount};`;

test('[BACKUP-113.1] [LEDGER-303.1] imports a personal expense with 100 items', async () => {
  const { file } = await taylorsExport();
  const withItems = edited(file, ITEMS + MORE(98));
  await startOn(phone);

  await importFile(withItems);

  const now = dataIn(phone.database);
  const { _export: exportedAt, ...tables } = dataIn(withItems);
  expect(exportedAt).toHaveLength(1);
  expect(now).toEqual(tables);
  expect(stored(now).items).toHaveLength(100);
  await openEditExpense(idOf(now, 'Coffee run'));
  expect(itemTexts()).toHaveLength(100);
}, 60_000);

test('[BACKUP-113.1] counts the items of each expense by themselves: 100 on one and one on another', async () => {
  const { file } = await taylorsExport();
  const withItems = edited(
    file,
    `${ITEMS + MORE(98)}
     INSERT INTO personal_expense_items (expenseId, position, name, amountMinor)
       SELECT id, 1, 'Ticket', 300 FROM expenses WHERE title = 'Train';`,
  );
  await startOn(phone);

  await importFile(withItems);

  expect(stored(dataIn(phone.database)).items).toHaveLength(101);
}, 60_000);

test.each<[string, string]>([
  ['an item below 0', AMOUNT(-1)],
  ['an item of 9.5', AMOUNT(9.5)],
  ['an item past the largest amount', AMOUNT(1_000_000_000_000)],
  ['a name that is empty', NAME("''")],
  ['a name of three spaces', NAME("'   '")],
  ['a name of a tab', NAME('char(9)')],
  ['a name of a full-width space', NAME('char(12288)')],
  ['a name with a line feed in it', NAME("'Lat' || char(10) || 'te'")],
  ['a name with a U+0085 in it', NAME("'Lat' || char(133) || 'te'")],
  ['a stored discount of 0', DISCOUNT(0)],
  ['a discount below 0', DISCOUNT(-1)],
  ['a discount of 1.5', DISCOUNT(1.5)],
  ['a discount past the largest amount', DISCOUNT(1_000_000_000_000)],
  ['a discount and no item', 'DELETE FROM personal_expense_items;'],
  ['101 items', MORE(99)],
  [
    'an item below 0, in the trash',
    `${AMOUNT(-1)} UPDATE expenses SET trashOrder = 9 WHERE id = ${COFFEE_RUN};`,
  ],
])(
  '[BACKUP-113.1] writes nothing and says the file cannot be used for a personal expense with %s',
  async (_what, sql) => {
    const { file } = await taylorsExport();
    await startOn(phone);
    const before = dataIn(phone.database);

    await chooseFile(edited(file, ITEMS + sql));

    expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
    expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
    expect(dataIn(phone.database)).toEqual(before);
  },
);

test.each<[string, string]>([
  ['items', 'DELETE FROM personal_expense_discounts;'],
  ['items and a discount', ''],
  ['only a discount', 'DELETE FROM personal_expense_items;'],
])(
  "[BACKUP-113.1] writes nothing and says the file cannot be used when a group's expense has %s stored as a personal expense's",
  async (_what, sql) => {
    const { file } = await taylorsExport();
    await startOn(phone);
    const before = dataIn(phone.database);

    await chooseFile(edited(file, ITEMS.replaceAll(COFFEE_RUN, DINNER) + sql));

    expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
    expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
    expect(dataIn(phone.database)).toEqual(before);
  },
);

test('[BACKUP-18.1] [LEDGER-635.1] imports a file exported before a personal expense could have items, with none on its expenses, which can have them from then on', async () => {
  const { file } = await taylorsExport();
  await startOn(phone);

  await importFile(await fromBeforePersonalItems(file));

  await tapTab('Expenses');
  await openDetails('Coffee run');
  expect(detailLines()).not.toContain('ITEMS');
  await goBackFromDetails();
  const data = dataIn(phone.database);
  await openEditExpense(idOf(data, 'Coffee run'));
  expect(showsItems()).toBe(false);
  await press('Cancel');
  await expectFormClosed();
  await giveCoffeeRunItems(data);
  expect(itemsHeading()).not.toBeNull();
  await press('Save');
  await expectFormClosed();
  await settle();
  expect(stored(dataIn(phone.database)).discounts).toEqual([100]);
});
