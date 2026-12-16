import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ActionSheetIOS } from 'react-native';
import {
  expectFormClosed,
  fillForm,
  formButton,
  openEditExpense,
  openNewExpense,
  phoneDatabase,
  press,
  resetPhone,
  storedExpenses,
  watchAlerts,
} from '../acceptance/ledger-expense-app';
import {
  addGroupExpense,
  addNewCategoryFromForm,
  chooseGroup,
  chooseWay,
  fillPercentages,
  fillPaid,
  isRowDisabled,
  memberIds,
  paidField,
  paidFields,
  percentageFields,
  percentageText,
  pressPayers,
  rowValue,
  startWithGroups,
  storedGroup,
} from '../acceptance/ledger-group-expense-app';
import { allowWrites } from '../acceptance/shell-appearance-app';
import { tapTab } from '../acceptance/shell-tabs-app';
import { removeGroupMember } from '../../src/groups';
import type { Database } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';

// A member can leave a group while an expense form is open: another phone's removal is
// applied, and the form reads the group again when it comes back from a screen it
// opened. On that form they stay a member. Here the member is removed straight in the
// phone's database, and the form comes back from + Add New Category.

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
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

jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: {
    Success: 'success',
    Warning: 'warning',
    Error: 'error',
  },
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  selectionAsync: jest.fn(async () => undefined),
}));

const BRISBANE = { Brisbane: ['Casey', 'Blake'] };
const YOU = 'Taylor (You)';

let directory: string;
let file: string;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'payer-leaves-'));
  file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabase(file);
  allowWrites();
  resetPhone();
  watchAlerts();
  jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

/** Removes Casey from Brisbane behind the form, which then comes back from New Category. */
async function caseyLeavesBehindTheForm() {
  const ids = await memberIds(file, 'Brisbane');
  const group = await storedGroup(file, 'Brisbane');
  const database = openNodeDatabase(file);
  try {
    await removeGroupMember(database, group.id, ids.Casey);
  } finally {
    await database.close();
  }
  await addNewCategoryFromForm('Flights');
}

async function dinnerOfTwoPayers() {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    payers: [
      [YOU, '40.01'],
      ['Casey', '60'],
    ],
    sharers: ['Blake'],
  });
  const [dinner] = await storedExpenses();
  return dinner;
}

test.each([
  [
    'text that is no amount in a payer field',
    () => fillPaid('Casey', '12abc'),
    () => fillPaid('Casey', '60'),
  ],
  [
    'amounts paid that no longer add up',
    () => fillPaid('Casey', '50'),
    () => fillPaid('Casey', '60'),
  ],
  [
    'an amount that is no amount',
    () => fillForm({ amount: '12abc' }),
    () => fillForm({ amount: '100.01' }),
  ],
])(
  'leaves Edit Expense unlocked once a payer left behind it, with what its fields hold, and saves it with that payer: %s',
  async (_case, spoil, repair) => {
    const dinner = await dinnerOfTwoPayers();
    await openEditExpense(dinner.id);
    await fillForm({ title: 'Supper' });
    await spoil();
    expect(formButton('Save').disabled).toBe(true);

    await caseyLeavesBehindTheForm();

    // The form decided when it opened that its money is not locked, and what it reads
    // since does not lock it.
    expect(isRowDisabled('Paid by')).toBe(false);
    expect(paidField('Casey')).not.toBeDisabled();
    expect(formButton('Save').disabled).toBe(true);
    await repair();
    expect(formButton('Save').disabled).toBe(false);
    await press('Save');
    await expectFormClosed();
    const [saved] = await storedExpenses();
    expect(saved.title).toBe('Supper');
    expect(saved.amountMinor).toBe(dinner.amountMinor);
    expect(saved.payments).toEqual(dinner.payments);
    expect(saved.shares).toEqual(dinner.shares);
    // Casey is a former member in it now, so the next Edit Expense opens locked.
    await openEditExpense(dinner.id);
    expect(isRowDisabled('Paid by')).toBe(true);
    expect(paidField('Casey')).toBeDisabled();
  },
);

test('names a payer who left behind New Expense by their stored name', async () => {
  await startWithGroups(BRISBANE);
  await tapTab('Expenses');
  await openNewExpense();
  await chooseGroup('Brisbane');
  await pressPayers('Casey');

  await caseyLeavesBehindTheForm();

  expect(rowValue('Paid by')).toBe('Taylor (You) and Casey');
  expect(paidFields()).toEqual(['Taylor (You) paid', 'Casey paid']);
});

// Another phone's member event can give a member any ID (the sync format takes every
// non-empty string), also a name that every object has.
test.each(['constructor', 'toString', '__proto__'])(
  'splits by percentage with a member whose ID is %s',
  async (id) => {
    await startWithGroups(BRISBANE);
    const ids = await memberIds(file, 'Brisbane');
    const database = openNodeDatabase(file);
    try {
      await database.run('UPDATE group_members SET id = ? WHERE id = ?', [
        id,
        ids.Casey,
      ]);
    } finally {
      await database.close();
    }
    await tapTab('Expenses');
    await openNewExpense();
    await chooseGroup('Brisbane');

    await chooseWay('By percentage');

    expect(percentageFields()).toEqual([
      `${YOU} percentage`,
      'Casey percentage',
      'Blake percentage',
    ]);
    expect(percentageText('Casey')).toBe('');
    await fillForm({ title: 'Dinner', amount: '100.01' });
    await fillPercentages([YOU, '70'], ['Casey', '30']);
    await press('Add');
    await expectFormClosed();
    const [saved] = await storedExpenses();
    expect(saved.shares).toEqual([
      { participant: ids[YOU] ?? ids.Taylor, amountMinor: 7001 },
      { participant: id, amountMinor: 3000 },
      { participant: ids.Blake, amountMinor: 0 },
    ]);
    await openEditExpense(saved.id);
    expect(percentageText('Casey')).toBe('30');
  },
);
