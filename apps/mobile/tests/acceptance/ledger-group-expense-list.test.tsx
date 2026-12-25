import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ActionSheetIOS } from 'react-native';
import { fireEvent, waitFor, within } from '@testing-library/react-native';
import {
  addExpense,
  inTreeOrder,
  phoneDatabase,
  resetPhone,
  restart,
  setRegionCurrency,
  storedExpenses,
  watchAlerts,
} from './ledger-expense-app';
import {
  EMPTY_LIST,
  NOT_FOUND,
  card,
  cardTitles,
  cards,
  colorDots,
  detailLines,
  detailScreen,
  dotColors,
  drawnTexts,
  emojiIn,
  emojiTexts,
  expensesRoot,
  isUnread,
  linesIn,
  opacityIn,
  openDetails,
  readOut,
  inOneRow,
  shownInOrder,
  startExpensesAt,
  listTotal,
  expectOneFadingLine,
} from './ledger-expense-list-app';
import {
  IN_DELETED,
  actionLabels,
  deleteByAction,
  expenseBarItems,
  expenseLines,
  expenseMenuItems,
  openDeletedExpense,
  showDeletedExpenses,
} from './ledger-trash-app';
import { allowWrites, settle } from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';
import {
  expectClosed,
  groupNameField,
  openGroup,
  openRenameGroup,
  pressOnBar,
  goBackFrom,
} from './group-details-app';
import {
  SHARED_HISTORY,
  SHARED_HISTORY_TEXT,
  addGroupExpense,
  archiveGroup,
  archiveGroupCategory,
  detailLinesOn,
  editOn,
  expectDetailsOn,
  groupCard,
  groupCardTitles,
  removeFromGroup,
  renameInGroup,
  restoreGroup,
  startWithGroups,
  storedGroup,
  type GroupExpenseInput,
} from './ledger-group-expense-app';
import type { Database } from '../../src/storage';

// Runs on iOS. Each test starts the app as the group expense form tests do: its own
// phone database file, in Taipei on 2026-10-30, in a region whose currency is USD,
// with Taylor saved as your name. It adds group expenses through New Expense and
// reads the expense list and the details on the Expenses tab.

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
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

/** Brisbane, with Casey and Blake added after you. */
const BRISBANE = { Brisbane: ['Casey', 'Blake'] };

let directory: string;
let file: string;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'group-expense-list-'));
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

/** Adds Brisbane's Dinner for 100.01: Casey pays, split between Blake, Taylor and Casey in that order. */
const addDinner = () =>
  addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Blake', 'Taylor (You)', 'Casey'],
  });

/** Shows the expense list, after any change made on another tab. */
async function showExpenses() {
  await tapTab('Expenses');
  await settle();
}

/** Renames the group from its Rename Group, then goes back to the Groups root. */
async function renameGroup(from: string, to: string) {
  await tapTab('Groups');
  await openGroup(from);
  await openRenameGroup(from);
  await fireEvent.changeText(groupNameField(), to);
  await pressOnBar('Rename Group', 'Save');
  await expectClosed('Rename Group');
  await goBackFrom(to);
}

// The hint

test('[LEDGER-32.4] says there are no expenses when the only group expense has nothing of yours', async () => {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Blake'],
  });

  await showExpenses();

  expect(within(expensesRoot()).getByText(EMPTY_LIST)).toBeOnTheScreen();
  expect(cards()).toEqual([]);
});

test('[LEDGER-32.4] shows the card of a group expense you share instead of the hint', async () => {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Casey', 'Taylor (You)'],
  });

  await showExpenses();

  await waitFor(() => expect(cardTitles()).toEqual(['Dinner']));
  expect(within(expensesRoot()).queryByText(EMPTY_LIST)).toBeNull();
});

// Which group expenses the list shows

test('[LEDGER-64.5] lists a group expense you share', async () => {
  await startWithGroups(BRISBANE);

  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Taylor (You)', 'Casey'],
  });

  await showExpenses();
  await waitFor(() => expect(cardTitles()).toEqual(['Dinner']));
});

test('[LEDGER-64.5] lists a group expense you only paid', async () => {
  await startWithGroups(BRISBANE);

  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Taylor (You)',
    sharers: ['Casey', 'Blake'],
  });

  await showExpenses();
  await waitFor(() => expect(cardTitles()).toEqual(['Dinner']));
});

test('[LEDGER-64.5] lists a group expense in which your share is 0', async () => {
  await startWithGroups(BRISBANE);

  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Casey', 'Taylor (You)'],
    amount: '0.01',
  });

  await showExpenses();
  await waitFor(() => expect(cardTitles()).toEqual(['Dinner']));
});

test('[LEDGER-64.5] leaves out a group expense you neither paid nor share', async () => {
  await startWithGroups(BRISBANE);
  await addExpense();

  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Blake'],
  });

  await showExpenses();
  expect(await storedExpenses()).toHaveLength(2);
  await waitFor(() => expect(cardTitles()).toEqual(['Coffee run']));
});

test('[LEDGER-64.5] lists group expenses with personal ones, newest date first', async () => {
  await startWithGroups(BRISBANE);
  await addExpense({ title: 'Coffee run', date: '2026-10-02' });
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Taylor (You)'],
    title: 'Dinner',
    date: '2026-10-03',
  });

  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Taylor (You)'],
    title: 'Taxi',
    date: '2026-10-01',
  });

  await showExpenses();
  await waitFor(() =>
    expect(cardTitles()).toEqual(['Dinner', 'Coffee run', 'Taxi']),
  );
});

test("[LEDGER-64.5] keeps listing an archived group's expense", async () => {
  await startWithGroups(BRISBANE);
  await addDinner();

  await archiveGroup('Brisbane');

  await showExpenses();
  await waitFor(() => expect(cardTitles()).toEqual(['Dinner']));
});

// The card

test("[LEDGER-65.4] shows the group's name at the right of the category, reads it before the date, with your share as the amount", async () => {
  await startWithGroups(BRISBANE);

  await addDinner();

  await showExpenses();
  const expected = ['Dinner', '$33.34', 'Food & Dining', 'Brisbane'];
  await waitFor(() =>
    expect(shownInOrder(linesIn(card('Dinner')), expected)).toEqual(expected),
  );
  expect(cards()).toHaveLength(1);
  expect(linesIn(card('Dinner'))).not.toContain('Oct 30, 2026');
  const shown = within(card('Dinner'));
  expect(
    inOneRow(shown.getByText('Food & Dining'), shown.getByText('Brisbane')),
  ).toBe(true);
  expectOneFadingLine(shown.getByText('Brisbane'));
  const read = [...expected, 'Oct 30, 2026'];
  expect(shownInOrder([readOut(card('Dinner'))], read)).toEqual(read);
});

test('[LEDGER-65.4] shows $0.00 on the card of a group expense you only paid', async () => {
  await startWithGroups(BRISBANE);

  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Taylor (You)',
    sharers: ['Casey', 'Blake'],
  });

  await showExpenses();
  await waitFor(() =>
    expect(shownInOrder(linesIn(card('Dinner')), ['Dinner', '$0.00'])).toEqual([
      'Dinner',
      '$0.00',
    ]),
  );
});

test('[LEDGER-65.4] counts only your share of a group expense in the total above the cards', async () => {
  await startWithGroups(BRISBANE);
  await addExpense();

  await addDinner();

  await showExpenses();
  await waitFor(() => expect(listTotal()).toEqual(['$42.09']));
});

test('[LEDGER-65.4] marks the group as archived on the card until the group is restored', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();

  await archiveGroup('Brisbane');
  await showExpenses();

  await waitFor(() =>
    expect(linesIn(card('Dinner'))).toContain('Brisbane · Archived'),
  );
  await restoreGroup('Brisbane');
  await showExpenses();
  await waitFor(() => expect(linesIn(card('Dinner'))).toContain('Brisbane'));
  expect(linesIn(card('Dinner'))).not.toContain('Brisbane · Archived');
});

test("[LEDGER-65.4] shows the group's new name on the card", async () => {
  await startWithGroups(BRISBANE);
  await addDinner();

  await renameGroup('Brisbane', 'Sydney');
  await showExpenses();

  await waitFor(() => expect(linesIn(card('Dinner'))).toContain('Sydney'));
  expect(linesIn(card('Dinner'))).not.toContain('Brisbane');
});

test("[LEDGER-71.3] offers Delete expense on a group expense's card, as on a personal expense's", async () => {
  await startWithGroups(BRISBANE);
  await addExpense();
  await addDinner();

  await showExpenses();

  await waitFor(() =>
    expect(actionLabels(card('Coffee run'))).toContain('Delete expense'),
  );
  expect(actionLabels(card('Dinner'))).toContain('Delete expense');
});

test("[LEDGER-65.4] [LEDGER-33.6] draws the category's emoji and dot on a group expense's card, and <name> (Archived) once the group's category is archived", async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await showExpenses();

  const shown = card('Dinner');
  expect(dotColors(shown)).toEqual(['#D81B60']);
  const [dot] = colorDots(shown);
  const [emoji] = emojiTexts(shown);
  expect(emojiIn(shown)).toEqual(['🍽️']);
  expect(inTreeOrder(emoji, drawnTexts(shown, 'Dinner')[0])).toBe(true);
  expect(inTreeOrder(dot, drawnTexts(shown, 'Food & Dining')[0])).toBe(true);
  expect(isUnread(dot)).toBe(true);

  const { id } = await storedGroup(file, 'Brisbane');
  await archiveGroupCategory(id, 'Food & Dining');

  const expected = ['Dinner', '$33.34', 'Food & Dining (Archived)', 'Brisbane'];
  await waitFor(() =>
    expect(shownInOrder(linesIn(card('Dinner')), expected)).toEqual(expected),
  );
  expect(shownInOrder([readOut(card('Dinner'))], expected)).toEqual(expected);
  expect(dotColors(card('Dinner'))).toEqual(['#D81B60']);
  const [archivedDot] = colorDots(card('Dinner'));
  expect(opacityIn(expensesRoot(), archivedDot)).toBe(1);
});

// The details

test('[LEDGER-66.7] shows what you paid, your share, what you are owed, then each payment and share', async () => {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Taylor (You)',
    sharers: ['Taylor (You)', 'Casey', 'Blake'],
    amount: '60.00',
  });
  await showExpenses();

  await openDetails('Dinner');

  const expected = [
    'Dinner',
    '$60.00',
    'Oct 30, 2026',
    'Food & Dining',
    'YOUR POSITION',
    'You paid',
    '$60.00',
    'Your share',
    '$20.00',
    'You are owed',
    '$40.00',
    'PAID BY',
    'Taylor (You)',
    '$60.00',
    'SPLIT',
    'Taylor (You)',
    '$20.00',
    'Casey',
    '$20.00',
    'Blake',
    '$20.00',
    'HOW IT WAS SPLIT',
    'Split',
    'Equally',
    'Group',
    'Brisbane',
  ];
  expect(shownInOrder(detailLines(), expected)).toEqual(expected);
  expect(detailLines()).not.toContain('DETAILS');
});

test('[LEDGER-66.7] says what you owe when someone else paid', async () => {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Taylor (You)', 'Casey', 'Blake'],
    amount: '60.00',
  });
  await showExpenses();

  await openDetails('Dinner');

  const expected = [
    'You paid',
    '$0.00',
    'Your share',
    '$20.00',
    'You owe',
    '$20.00',
    'PAID BY',
    'Casey',
    '$60.00',
  ];
  expect(shownInOrder(detailLines(), expected)).toEqual(expected);
  expect(detailLines()).not.toContain('You are owed');
});

test('[LEDGER-66.7] lists each of two payers with what they paid, in the stored order, and counts your part as You paid', async () => {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    payers: [
      ['Casey', '60'],
      ['Taylor (You)', '40.01'],
    ],
    sharers: ['Taylor (You)', 'Blake'],
  });
  await showExpenses();

  await openDetails('Dinner');

  const expected = [
    'You paid',
    '$40.01',
    'Your share',
    '$50.01',
    'You owe',
    '$10.00',
    'PAID BY',
    'Casey',
    '$60.00',
    'Taylor (You)',
    '$40.01',
    'SPLIT',
    'Taylor (You)',
    '$50.01',
    'Blake',
    '$50.00',
  ];
  await waitFor(() =>
    expect(shownInOrder(detailLines(), expected)).toEqual(expected),
  );
});

test('[LEDGER-66.7] says Settled up when what you paid is your share', async () => {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Taylor (You)',
    sharers: ['Taylor (You)'],
    amount: '20.00',
  });
  await showExpenses();

  await openDetails('Dinner');

  const expected = [
    'You paid',
    '$20.00',
    'Your share',
    '$20.00',
    'Settled up',
    '$0.00',
  ];
  expect(shownInOrder(detailLines(), expected)).toEqual(expected);
});

test("[LEDGER-66.7] shows $0.00 and Settled up on the details of a group expense you have no part in, opened from the group's screen", async () => {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Blake'],
  });
  await tapTab('Groups');
  await openGroup('Brisbane');
  await waitFor(() => expect(groupCardTitles('Brisbane')).toEqual(['Dinner']));

  await fireEvent.press(groupCard('Brisbane', 'Dinner'));
  await expectDetailsOn('Groups', 'Dinner');

  const expected = [
    'You paid',
    '$0.00',
    'Your share',
    '$0.00',
    'Settled up',
    '$0.00',
  ];
  expect(shownInOrder(detailLinesOn('Groups'), expected)).toEqual(expected);
});

test('[LEDGER-66.7] lists the split in its stored order by current names, a former member by their name', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await renameInGroup('Brisbane', 'Casey', 'Cass');
  await removeFromGroup('Brisbane', 'Blake');
  await showExpenses();

  await openDetails('Dinner');

  const expected = [
    'SPLIT',
    'Blake',
    '$33.34',
    'Taylor (You)',
    '$33.34',
    'Cass',
    '$33.33',
    'Group',
  ];
  expect(shownInOrder(detailLines(), expected)).toEqual(expected);
  expect(detailLines()).not.toContain('Former member');
});

/** Adds Brisbane's Dinner for 100.01: Casey pays, split by percentage, Taylor 70 and Casey 30. */
const addPercentDinner = () =>
  addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Taylor (You)', 'Casey'],
    percentages: ['70', '30'],
  });

/** The details' lines from the line `from` up to, not including, the line `to`. */
function detailLinesBetween(from: string, to: string) {
  const lines = detailLines();
  return lines.slice(lines.indexOf(from), lines.indexOf(to));
}

test('[LEDGER-66.7] shows how an expense split by percentage was split, between SPLIT and Group', async () => {
  await startWithGroups(BRISBANE);
  await addPercentDinner();
  await showExpenses();

  await openDetails('Dinner');

  expect(detailLinesBetween('PAID BY', 'Group')).toEqual([
    'PAID BY',
    'Casey',
    '$100.01',
    'SPLIT',
    'Taylor (You)',
    '$70.01',
    'Casey',
    '$30.00',
    'HOW IT WAS SPLIT',
    'Split',
    'By percentage',
    'Taylor (You)',
    '70%',
    'Casey',
    '30%',
  ]);
});

test('[LEDGER-66.7] names the people in how it was split by their current names, a former member by their name', async () => {
  await startWithGroups(BRISBANE);
  await addPercentDinner();
  await renameInGroup('Brisbane', 'Casey', 'Cass');
  await removeFromGroup('Brisbane', 'Cass');
  await showExpenses();

  await openDetails('Dinner');

  expect(detailLinesBetween('HOW IT WAS SPLIT', 'Group')).toEqual([
    'HOW IT WAS SPLIT',
    'Split',
    'By percentage',
    'Taylor (You)',
    '70%',
    'Cass',
    '30%',
  ]);
});

test('[LEDGER-66.7] shows a percentage of 0 in how it was split', async () => {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Taylor (You)', 'Casey'],
    percentages: ['100', ''],
  });
  await showExpenses();

  await openDetails('Dinner');

  expect(detailLinesBetween('SPLIT', 'Group')).toEqual([
    'SPLIT',
    'Taylor (You)',
    '$100.01',
    'Casey',
    '$0.00',
    'HOW IT WAS SPLIT',
    'Split',
    'By percentage',
    'Taylor (You)',
    '100%',
    'Casey',
    '0%',
  ]);
});

test('[LEDGER-66.7] says that an expense split evenly was split Equally, with no percentages', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await showExpenses();

  await openDetails('Dinner');

  expect(detailLinesBetween('SPLIT', 'Group')).toEqual([
    'SPLIT',
    'Blake',
    '$33.34',
    'Taylor (You)',
    '$33.34',
    'Casey',
    '$33.33',
    'HOW IT WAS SPLIT',
    'Split',
    'Equally',
  ]);
});

test('[LEDGER-242.2] shows Equally with no percentages on read-only details opened from Deleted Expenses', async () => {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Taylor (You)',
    sharers: ['Taylor (You)', 'Casey', 'Blake'],
    amount: '60.00',
  });
  await showExpenses();
  await deleteByAction('Dinner');
  await showDeletedExpenses('Brisbane');

  await openDeletedExpense('Dinner');

  const lines = expenseLines('Groups');
  expect(lines).toContain(IN_DELETED);
  const split = lines.slice(lines.indexOf('SPLIT'), lines.indexOf('Group') + 1);
  expect(split).toEqual([
    'SPLIT',
    'Taylor (You)',
    '$20.00',
    'Casey',
    '$20.00',
    'Blake',
    '$20.00',
    'HOW IT WAS SPLIT',
    'Split',
    'Equally',
    'Group',
  ]);
});

/**
 * Adds Brisbane's Dinner for 100.01: Casey pays, split By amount between Taylor, Casey
 * and Blake in that order, 20 for Taylor and 10 for Casey, unless `input` says otherwise.
 */
const addAmountDinner = (input: Partial<GroupExpenseInput> = {}) =>
  addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Taylor (You)', 'Casey', 'Blake'],
    amounts: ['20', '10', ''],
    ...input,
  });

test('[LEDGER-66.7] shows how an expense split By amount was split: the amounts, then what was left over and the way it was split', async () => {
  await startWithGroups(BRISBANE);
  await addAmountDinner();
  await showExpenses();

  await openDetails('Dinner');

  expect(detailLinesBetween('SPLIT', 'Group')).toEqual([
    'SPLIT',
    'Taylor (You)',
    '$43.34',
    'Casey',
    '$33.34',
    'Blake',
    '$23.33',
    'HOW IT WAS SPLIT',
    'Split',
    'By amount',
    'Taylor (You)',
    '$20.00',
    'Casey',
    '$10.00',
    'Left over $70.01',
    'Shared equally',
  ]);
});

test('[LEDGER-66.7] names who shared what was left over, by their current names, when not everyone did', async () => {
  await startWithGroups(BRISBANE);
  await addAmountDinner({ leftOver: { between: ['Casey', 'Blake'] } });
  await showExpenses();
  await openDetails('Dinner');
  expect(detailLinesBetween('Left over $70.01', 'Group')).toEqual([
    'Left over $70.01',
    'Shared equally',
    'Between',
    'Casey, Blake',
  ]);
  await goBackFrom('Expense');

  await renameInGroup('Brisbane', 'Casey', 'Cass');
  await removeFromGroup('Brisbane', 'Blake');
  await showExpenses();
  await openDetails('Dinner');

  expect(detailLinesBetween('Left over $70.01', 'Group')).toEqual([
    'Left over $70.01',
    'Shared equally',
    'Between',
    'Cass, Blake',
  ]);
});

test("[LEDGER-66.7] shows each person's percentage of what was left over", async () => {
  await startWithGroups(BRISBANE);
  await addAmountDinner({ leftOver: { percentages: ['50', '30', '20'] } });
  await showExpenses();

  await openDetails('Dinner');

  expect(detailLinesBetween('Left over $70.01', 'Group')).toEqual([
    'Left over $70.01',
    'By percentage',
    'Taylor (You)',
    '50%',
    'Casey',
    '30%',
    'Blake',
    '20%',
  ]);
});

test('[LEDGER-66.7] says that what was left over was split In proportion, with nothing under it', async () => {
  await startWithGroups(BRISBANE);
  await addAmountDinner({ leftOver: 'In proportion' });
  await showExpenses();

  await openDetails('Dinner');

  expect(detailLinesBetween('HOW IT WAS SPLIT', 'Group')).toEqual([
    'HOW IT WAS SPLIT',
    'Split',
    'By amount',
    'Taylor (You)',
    '$20.00',
    'Casey',
    '$10.00',
    'Left over $70.01',
    'In proportion',
  ]);
});

test('[LEDGER-66.7] shows no Left over when the amounts left nothing over', async () => {
  await startWithGroups(BRISBANE);
  await addAmountDinner({
    sharers: ['Taylor (You)', 'Casey'],
    amounts: ['70.01', '30'],
  });
  await showExpenses();

  await openDetails('Dinner');

  expect(detailLinesBetween('HOW IT WAS SPLIT', 'Group')).toEqual([
    'HOW IT WAS SPLIT',
    'Split',
    'By amount',
    'Taylor (You)',
    '$70.01',
    'Casey',
    '$30.00',
  ]);
});

test("[LEDGER-66.7] writes the amounts and what was left over in the expense's currency", async () => {
  setRegionCurrency('JPY');
  const app = await startWithGroups(BRISBANE);
  await addAmountDinner({
    amount: '1000',
    amounts: ['200', '100', ''],
    leftOver: 'In proportion',
  });
  setRegionCurrency('USD');
  await restart(app);
  await showExpenses();

  await openDetails('Dinner');

  expect(detailLinesBetween('HOW IT WAS SPLIT', 'Group')).toEqual([
    'HOW IT WAS SPLIT',
    'Split',
    'By amount',
    'Taylor (You)',
    '¥200',
    'Casey',
    '¥100',
    'Left over ¥700',
    'In proportion',
  ]);
});

/**
 * Adds Brisbane's Dinner for 100.01: Casey pays, split By item between Taylor, Casey and
 * Blake in that order, with Wine for 30.01 for Taylor and Casey, unless `input` says
 * otherwise.
 */
const addItemDinner = (input: Partial<GroupExpenseInput> = {}) =>
  addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Taylor (You)', 'Casey', 'Blake'],
    items: [{ name: 'Wine', amount: '30.01', for: ['Taylor (You)', 'Casey'] }],
    ...input,
  });

/** Wine, and an item without a name for 12, for everyone. */
const WINE_AND_ANOTHER = [
  { name: 'Wine', amount: '30.01', for: ['Taylor (You)', 'Casey'] },
  { amount: '12' },
];

test('[LEDGER-66.7] shows how an expense split By item was split: each item with who shares it and its amount, one without a name by its number, then what was left over', async () => {
  await startWithGroups(BRISBANE);
  await addItemDinner({ items: WINE_AND_ANOTHER });
  await showExpenses();

  await openDetails('Dinner');

  expect(detailLinesBetween('SPLIT', 'Group')).toEqual([
    'SPLIT',
    'Taylor (You)',
    '$38.34',
    'Casey',
    '$38.34',
    'Blake',
    '$23.33',
    'HOW IT WAS SPLIT',
    'Split',
    'By item',
    'Wine',
    'Taylor (You), Casey',
    '$30.01',
    'Item 2',
    'Everyone',
    '$12.00',
    'Left over $58.00',
    'Shared equally',
  ]);
});

test('[LEDGER-66.7] names the people an item was for by their current names, a former member by their name, and still says Everyone for an item that was for everyone in the split', async () => {
  await startWithGroups(BRISBANE);
  await addItemDinner({ items: WINE_AND_ANOTHER });
  await renameInGroup('Brisbane', 'Casey', 'Cass');
  await removeFromGroup('Brisbane', 'Cass');
  await showExpenses();

  await openDetails('Dinner');

  expect(detailLinesBetween('By item', 'Left over $58.00')).toEqual([
    'By item',
    'Wine',
    'Taylor (You), Cass',
    '$30.01',
    'Item 2',
    'Everyone',
    '$12.00',
  ]);
});

test("[LEDGER-66.7] names the people an item was for in the split's order", async () => {
  await startWithGroups(BRISBANE);
  await addItemDinner({
    sharers: ['Blake', 'Taylor (You)', 'Casey'],
    items: [{ name: 'Wine', amount: '30.01', for: ['Taylor (You)', 'Blake'] }],
  });
  await showExpenses();

  await openDetails('Dinner');

  expect(detailLinesBetween('By item', 'Left over $70.00')).toEqual([
    'By item',
    'Wine',
    'Blake, Taylor (You)',
    '$30.01',
  ]);
});

test.each<[string, GroupExpenseInput['leftOver'], string[]]>([
  [
    'who shared it when not everyone did',
    { between: ['Casey', 'Blake'] },
    ['Shared equally', 'Between', 'Casey, Blake'],
  ],
  [
    "each person's percentage of it",
    { percentages: ['50', '30', '20'] },
    ['By percentage', 'Taylor (You)', '50%', 'Casey', '30%', 'Blake', '20%'],
  ],
  ['In proportion, with nothing under it', 'In proportion', ['In proportion']],
])(
  '[LEDGER-66.7] shows, after the items of an expense split By item, what was left over and %s',
  async (_, leftOver, lines) => {
    await startWithGroups(BRISBANE);
    await addItemDinner({ leftOver });
    await showExpenses();

    await openDetails('Dinner');

    expect(detailLinesBetween('HOW IT WAS SPLIT', 'Group')).toEqual([
      'HOW IT WAS SPLIT',
      'Split',
      'By item',
      'Wine',
      'Taylor (You), Casey',
      '$30.01',
      'Left over $70.00',
      ...lines,
    ]);
  },
);

test('[LEDGER-66.7] shows no Left over when the items left nothing over', async () => {
  await startWithGroups(BRISBANE);
  await addItemDinner({
    items: [
      { name: 'Wine', amount: '70.01' },
      { name: 'Steak', amount: '30' },
    ],
  });
  await showExpenses();

  await openDetails('Dinner');

  expect(detailLinesBetween('HOW IT WAS SPLIT', 'Group')).toEqual([
    'HOW IT WAS SPLIT',
    'Split',
    'By item',
    'Wine',
    'Everyone',
    '$70.01',
    'Steak',
    'Everyone',
    '$30.00',
  ]);
});

test('[LEDGER-66.7] shows only what was left over for an expense split By item with no item', async () => {
  await startWithGroups(BRISBANE);
  await addItemDinner({ items: [] });
  await showExpenses();

  await openDetails('Dinner');

  expect(detailLinesBetween('HOW IT WAS SPLIT', 'Group')).toEqual([
    'HOW IT WAS SPLIT',
    'Split',
    'By item',
    'Left over $100.01',
    'Shared equally',
  ]);
});

test("[LEDGER-66.7] writes the items' amounts and what was left over in the expense's currency", async () => {
  setRegionCurrency('JPY');
  const app = await startWithGroups(BRISBANE);
  await addItemDinner({
    amount: '1000',
    items: [{ name: 'Sake', amount: '301', for: ['Taylor (You)', 'Casey'] }],
  });
  setRegionCurrency('USD');
  await restart(app);
  await showExpenses();

  await openDetails('Dinner');

  expect(detailLinesBetween('HOW IT WAS SPLIT', 'Group')).toEqual([
    'HOW IT WAS SPLIT',
    'Split',
    'By item',
    'Sake',
    'Taylor (You), Casey',
    '¥301',
    'Left over ¥699',
    'Shared equally',
  ]);
});

test('[LEDGER-66.7] shows the discount of an expense split By item with a minus sign, between its items and what they leave over once it is taken off', async () => {
  await startWithGroups(BRISBANE);
  await addItemDinner({
    items: [
      { name: 'Wine', amount: '25', for: ['Taylor (You)', 'Casey'] },
      { name: 'Steak', amount: '70' },
    ],
    discount: '20',
  });
  await showExpenses();

  await openDetails('Dinner');

  expect(detailLinesBetween('SPLIT', 'Group')).toEqual([
    'SPLIT',
    'Taylor (You)',
    '$36.63',
    'Casey',
    '$36.62',
    'Blake',
    '$26.76',
    'HOW IT WAS SPLIT',
    'Split',
    'By item',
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

test('[LEDGER-66.7] ends with the discount when the items leave nothing over once it is taken off', async () => {
  await startWithGroups(BRISBANE);
  await addItemDinner({
    items: [
      { name: 'Wine', amount: '70.01' },
      { name: 'Steak', amount: '50' },
    ],
    discount: '20',
  });
  await showExpenses();

  await openDetails('Dinner');

  expect(detailLinesBetween('By item', 'Group')).toEqual([
    'By item',
    'Wine',
    'Everyone',
    '$70.01',
    'Steak',
    'Everyone',
    '$50.00',
    'Discount',
    '-$20.00',
  ]);
});

test("[LEDGER-66.7] writes the discount in the expense's currency", async () => {
  setRegionCurrency('JPY');
  const app = await startWithGroups(BRISBANE);
  await addItemDinner({
    amount: '1000',
    items: [{ name: 'Sake', amount: '1100' }],
    discount: '100',
  });
  setRegionCurrency('USD');
  await restart(app);
  await showExpenses();

  await openDetails('Dinner');

  expect(detailLinesBetween('By item', 'Group')).toEqual([
    'By item',
    'Sake',
    'Everyone',
    '¥1,100',
    'Discount',
    '-¥100',
  ]);
});

test('[LEDGER-66.7] shows the note after the Group row', async () => {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Taylor (You)'],
    note: 'Birthday',
  });
  await showExpenses();

  await openDetails('Dinner');

  const expected = ['Group', 'Brisbane', 'NOTE', 'Birthday'];
  expect(shownInOrder(detailLines(), expected)).toEqual(expected);
});

test("[LEDGER-66.7] opens a group expense's details from its URL", async () => {
  const app = await startWithGroups(BRISBANE);
  await addDinner();
  const [dinner] = await storedExpenses();
  await app.unmount();
  await settle();

  await startExpensesAt(`/expenses/${dinner.id}`);

  await expectDetailsOn('Expenses', 'Dinner');
  expect(detailLinesOn('Expenses')).toContain('YOUR POSITION');
  expect(detailLinesOn('Expenses')).not.toContain(NOT_FOUND);
});

test("[LEDGER-66.7] [LEDGER-72.2] puts Expense actions, with Delete in red, at the right of Edit on a group expense's details", async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await showExpenses();

  await openDetails('Dinner');

  expect(expenseBarItems('Expenses')).toEqual([
    {
      menu: 'Expense actions',
      icon: 'ellipsis.circle',
      items: [{ title: 'Delete', destructive: true }],
    },
    { button: 'Edit', variant: 'plain' },
  ]);
});

test("[LEDGER-66.7] [LEDGER-37.3] shows the category's color dot on a group expense's details, and <name> (Archived) once the group's category is archived", async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  const { id } = await storedGroup(file, 'Brisbane');
  await archiveGroupCategory(id, 'Food & Dining');

  await openDetails('Dinner');

  const expected = ['Food & Dining (Archived)', 'Group', 'Brisbane'];
  expect(shownInOrder(detailLines(), expected)).toEqual(expected);
  expect(dotColors(detailScreen())).toEqual(['#D81B60']);
  const [dot] = colorDots(detailScreen());
  const details = within(detailScreen());
  expect(inTreeOrder(dot, details.getByText('Food & Dining (Archived)'))).toBe(
    true,
  );
  expect(isUnread(dot)).toBe(true);
  expect(opacityIn(detailScreen(), dot)).toBe(1);
});

// Archived groups

test("[LEDGER-67.2] shows the shared history notice and the status of an archived group's expense, with Edit disabled", async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await archiveGroup('Brisbane');
  await showExpenses();

  await openDetails('Dinner');

  const expected = [
    'Dinner',
    '$100.01',
    SHARED_HISTORY,
    SHARED_HISTORY_TEXT,
    'YOUR POSITION',
    'Group',
    'Brisbane',
    'Status',
    'Archived · Read-only',
  ];
  expect(shownInOrder(detailLines(), expected)).toEqual(expected);
  expect(editOn('Expenses')?.disabled).toBe(true);
  expect(expenseMenuItems('Expenses')).toEqual([
    { title: 'Delete', disabled: true },
  ]);
});

test('[LEDGER-67.2] shows no notice or status once the group is restored, and Edit and Delete can be used again', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await archiveGroup('Brisbane');
  await restoreGroup('Brisbane');
  await showExpenses();

  await openDetails('Dinner');

  expect(detailLines()).not.toContain(SHARED_HISTORY);
  expect(detailLines()).not.toContain('Status');
  expect(editOn('Expenses')?.disabled).toBe(false);
  expect(expenseMenuItems('Expenses')).toEqual([
    { title: 'Delete', disabled: false },
  ]);
});
