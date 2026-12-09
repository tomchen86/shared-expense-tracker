import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ActionSheetIOS, Alert } from 'react-native';
import {
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import {
  addExpense,
  setPhoneClock,
  expectForm,
  formBarSides,
  formScreen,
  formTitle,
  nameOf,
  press,
  resetPhone,
  restart,
  storedExpenses,
  swipeFormDown,
  titleField,
} from './ledger-expense-app';
import {
  EMPTY_LIST,
  NOT_FOUND,
  NO_EXPENSE_ID,
  allowReads,
  card,
  drawnTexts,
  expensesRoot,
  holdReads,
  linesIn,
  phoneDatabaseWithReads,
  readOut,
  shownInOrder,
  startExpensesAt,
} from './ledger-expense-list-app';
import {
  DELETED_EXPENSES,
  IN_DELETED,
  IN_TRASH,
  MOVED,
  NO_DELETED,
  OLDER,
  TRASH_FAILED,
  actionLabels,
  announcements,
  chooseExpenseAction,
  deleteByAction,
  deletedAnnouncement,
  deletedCard,
  deletedCards,
  deletedFrom,
  deletedLines,
  deletedTitles,
  expectCards,
  expectDeleted,
  expectTrash,
  expenseBarItems,
  expenseBars,
  expenseLines,
  fakeScreenReader,
  hasExpenseActions,
  noticeLines,
  noticeShown,
  noticeView,
  openDeletedExpense,
  openDeletedExpenses,
  olderExpanded,
  olderRow,
  openTrash,
  pressOlder,
  pressEmptyTrash,
  pressRestoreOn,
  pressUndo,
  restoreFromDeleted,
  showDeletedExpenses,
  trashButtonNames,
  trashLines,
  trashRow,
  trashRowCounts,
  undoButton,
} from './ledger-trash-app';
import { localData } from './groups-app';
import {
  NO_EXPENSES,
  alertsShown,
  chooseGroupAction,
  expectOpen,
  goBackFrom,
  openGroup,
  pressAlertButton,
} from './group-details-app';
import {
  contentButtons,
  openArchivedGroup,
  openArchivedGroups,
  pressRestoreGroup,
} from './group-archive-app';
import {
  SHARED_HISTORY,
  SHARED_HISTORY_TEXT,
  addGroupExpense,
  archiveGroup,
  deleteFromGroup,
  detailLinesOn,
  editOn,
  expectDetailsOn,
  groupCard,
  groupCardTitles,
  groupLines,
  startWithGroups,
  storedGroup,
} from './ledger-group-expense-app';
import { showGroup } from './group-balances-app';
import { renameGroupTo } from './sync-app';
import { iconNames } from './shell-actions-app';
import {
  allowWrites,
  failWrites,
  holdWrites,
  settle,
} from './shell-appearance-app';
import { navigationBarTitles, push, tab, tapTab } from './shell-tabs-app';
import type { Database } from '../../src/storage';

// Runs on iOS. Each test starts the app as the group expense tests do: its own phone
// database file, in Taipei on 2026-10-30, in a region whose currency is USD, with
// Taylor saved as your name and Brisbane's members Taylor, Casey and Blake. It adds
// group expenses through New Expense and moves them to the trash through their
// cards' Delete expense action, on the expense list or the group's screen; swiping a
// card to show Delete is a gesture only the E2E flow makes (ADR-0008). A test can
// hold the app's reads to see a screen before its data.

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
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'group-trash-'));
  file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabaseWithReads(file);
  allowWrites();
  allowReads();
  resetPhone();
  fakeScreenReader(false);
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

const YOU = 'Taylor (You)';

/** Adds Brisbane's Dinner for 100.01: Casey pays, split between Blake, Taylor and Casey in that order. */
const addDinner = () =>
  addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Blake', YOU, 'Casey'],
  });

/** Adds Brisbane's Taxi for 25.00, which you have no part in: Casey pays, for Blake alone. */
const addTaxi = () =>
  addGroupExpense({
    group: 'Brisbane',
    title: 'Taxi',
    amount: '25.00',
    payer: 'Casey',
    sharers: ['Blake'],
  });

/** Adds Brisbane's Dinner for 60.00: Taylor pays, split between Taylor, Casey and Blake. */
const addTaylorsDinner = () =>
  addGroupExpense({
    group: 'Brisbane',
    amount: '60.00',
    payer: YOU,
    sharers: [YOU, 'Casey', 'Blake'],
  });

async function idOf(title: string) {
  const expense = (await storedExpenses()).find(
    (candidate) => candidate.title === title,
  );
  if (expense === undefined) throw new Error(`No expense titled ${title}`);
  return expense;
}

/** Moves the card titled `title` on the expense list to the trash, from the Expenses tab. */
async function deleteFromList(title: string) {
  await tapTab('Expenses');
  await settle();
  await deleteByAction(title);
}

// Delete on a group expense's card and details

test("[LEDGER-71.3] offers Delete expense on a group expense's card on the group's screen", async () => {
  await startWithGroups(BRISBANE);
  await addDinner();

  await showGroup('Brisbane');

  await waitFor(() =>
    expect(actionLabels(groupCard('Brisbane', 'Dinner'))).toContain(
      'Delete expense',
    ),
  );
});

test('[LEDGER-71.3] moves group expenses to the trash from their cards without asking, also one you have no part in, and keeps them there after a restart', async () => {
  const app = await startWithGroups(BRISBANE);
  await addDinner();
  await addTaxi();
  await showGroup('Brisbane');
  await waitFor(() =>
    expect(groupCardTitles('Brisbane')).toEqual(['Taxi', 'Dinner']),
  );

  await deleteFromGroup('Brisbane', 'Taxi');
  await waitFor(() => expect(groupCardTitles('Brisbane')).toEqual(['Dinner']));
  await deleteFromList('Dinner');

  expect(alertsShown()).toEqual([]);
  await waitFor(() => expect(linesIn(expensesRoot())).toContain(EMPTY_LIST));
  await showGroup('Brisbane');
  await waitFor(() => expect(groupLines('Brisbane')).toContain(NO_EXPENSES));
  expect(groupCardTitles('Brisbane')).toEqual([]);

  await restart(app);
  await waitFor(() => expect(linesIn(expensesRoot())).toContain(EMPTY_LIST));
  await tapTab('Groups');
  await openGroup('Brisbane');
  await waitFor(() => expect(groupLines('Brisbane')).toContain(NO_EXPENSES));
});

test('[LEDGER-64.5] leaves a group expense in the trash off the expense list', async () => {
  await startWithGroups(BRISBANE);
  await addExpense();
  await addDinner();
  await tapTab('Expenses');
  await expectCards(['Dinner', 'Coffee run']);

  await deleteByAction('Dinner');

  await expectCards(['Coffee run']);
});

test("[LEDGER-71.3] shows only Expense not found. at the Groups tab's URL of a group expense in the trash", async () => {
  const app = await startWithGroups(BRISBANE);
  await addDinner();
  const { id } = await idOf('Dinner');
  await deleteFromList('Dinner');
  await app.unmount();
  await settle();

  await startExpensesAt(`/groups/expenses/${id}`);

  await waitFor(() => expect(detailLinesOn('Groups')).toEqual([NOT_FOUND]));
  expect(editOn('Groups')).toBeUndefined();
  expect(hasExpenseActions('Groups')).toBe(false);
});

test('[LEDGER-71.3] shows only Expense not found. on details left open on another tab once their group expense moves to the trash', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await showGroup('Brisbane');
  await fireEvent.press(groupCard('Brisbane', 'Dinner'));
  await expectDetailsOn('Groups', 'Dinner');

  await deleteFromList('Dinner');
  await tapTab('Groups');
  await settle();

  await waitFor(() => expect(detailLinesOn('Groups')).toEqual([NOT_FOUND]));
  expect(editOn('Groups')).toBeUndefined();
  expect(hasExpenseActions('Groups')).toBe(false);
});

test("[LEDGER-72.2] moves a group expense to the trash from its details on the group's screen, and goes back to the group", async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await showGroup('Brisbane');
  await fireEvent.press(groupCard('Brisbane', 'Dinner'));
  await expectDetailsOn('Groups', 'Dinner');

  await chooseExpenseAction('Groups', 'Delete');

  expect(alertsShown()).toEqual([]);
  await waitFor(() =>
    expect(navigationBarTitles(tab('Groups'))).toEqual(['Groups', 'Brisbane']),
  );
  await waitFor(() => expect(groupLines('Brisbane')).toContain(NO_EXPENSES));
  expect(noticeShown()).toBe(true);
});

test("[LEDGER-67.2] offers no Delete expense on an archived group's expense cards until the group is restored", async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await archiveGroup('Brisbane');
  await tapTab('Expenses');
  await waitFor(() =>
    expect(linesIn(card('Dinner'))).toContain('Brisbane · Archived'),
  );
  expect(actionLabels(card('Dinner'))).not.toContain('Delete expense');
  await openArchivedGroups();
  await openArchivedGroup('Brisbane');
  await waitFor(() => expect(groupCardTitles('Brisbane')).toEqual(['Dinner']));
  expect(actionLabels(groupCard('Brisbane', 'Dinner'))).not.toContain(
    'Delete expense',
  );

  await pressRestoreGroup('Brisbane');

  await waitFor(() =>
    expect(actionLabels(groupCard('Brisbane', 'Dinner'))).toContain(
      'Delete expense',
    ),
  );
  await tapTab('Expenses');
  await waitFor(() =>
    expect(actionLabels(card('Dinner'))).toContain('Delete expense'),
  );
});

// Undo

test("[LEDGER-75.5] puts group expenses back on the group's screen, and on the expense list if they are yours, when Undo is pressed", async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await addTaxi();
  await showGroup('Brisbane');
  await waitFor(() =>
    expect(groupCardTitles('Brisbane')).toEqual(['Taxi', 'Dinner']),
  );

  await deleteFromGroup('Brisbane', 'Taxi');
  await pressUndo('Taxi');
  await waitFor(() =>
    expect(groupCardTitles('Brisbane')).toEqual(['Taxi', 'Dinner']),
  );
  await deleteFromGroup('Brisbane', 'Dinner');
  await pressUndo('Dinner');

  await waitFor(() =>
    expect(groupCardTitles('Brisbane')).toEqual(['Taxi', 'Dinner']),
  );
  await tapTab('Expenses');
  await expectCards(['Dinner']);
});

// The Undo notice of a group expense

test("[LEDGER-73.3] says Deleted from the group on the Undo notice of a group expense, deleted on the group's screen, the expense list or its details, and announces it", async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  const expected = [deletedFrom('Brisbane'), 'Undo'];
  const said = deletedAnnouncement('Dinner', 'Brisbane');

  await showGroup('Brisbane');
  await deleteFromGroup('Brisbane', 'Dinner');
  await waitFor(() => expect(noticeShown()).toBe(true));
  expect(shownInOrder(noticeLines(), expected)).toEqual(expected);
  expect(noticeLines()).not.toContain(MOVED);
  expect(undoButton('Dinner')).not.toBeNull();
  expect(announcements()).toEqual([said]);
  await pressUndo('Dinner');

  await deleteFromList('Dinner');
  await waitFor(() => expect(noticeShown()).toBe(true));
  expect(shownInOrder(noticeLines(), expected)).toEqual(expected);
  expect(noticeLines()).not.toContain(MOVED);
  await pressUndo('Dinner');

  await showGroup('Brisbane');
  await waitFor(() => expect(groupCardTitles('Brisbane')).toEqual(['Dinner']));
  await fireEvent.press(groupCard('Brisbane', 'Dinner'));
  await expectDetailsOn('Groups', 'Dinner');
  await chooseExpenseAction('Groups', 'Delete');
  await waitFor(() => expect(noticeShown()).toBe(true));
  expect(shownInOrder(noticeLines(), expected)).toEqual(expected);
  expect(noticeLines()).not.toContain(MOVED);
  expect(announcements()).toEqual([said, said, said]);
});

test('[LEDGER-73.3] keeps the group name the notice was saved with when the group is renamed while it shows', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await deleteFromList('Dinner');
  await waitFor(() => expect(noticeShown()).toBe(true));

  await renameGroupTo('Brisbane', 'Sydney');

  expect(undoButton('Dinner')).not.toBeNull();
  expect(screen.queryByText(deletedFrom('Brisbane'))).not.toBeNull();
  expect(screen.queryByText(deletedFrom('Sydney'))).toBeNull();
});

test('[LEDGER-73.3] keeps the line of the Undo notice on one line for a long group name, with Undo whole, and announces the whole name', async () => {
  const name = 'a'.repeat(200);
  await startWithGroups({ [name]: ['Casey'] });
  await addGroupExpense({ group: name, payer: YOU, sharers: [YOU, 'Casey'] });

  await deleteFromList('Dinner');

  await waitFor(() => expect(noticeShown()).toBe(true));
  const shown = drawnTexts(noticeView(), deletedFrom(name));
  expect(shown).toHaveLength(1);
  expect(shown[0].props.numberOfLines).toBe(1);
  expect(within(undoButton('Dinner')!).getByText('Undo')).toBeOnTheScreen();
  expect(announcements()).toEqual([deletedAnnouncement('Dinner', name)]);
});

test('[LEDGER-73.3] changes the line of the notice from Moved to Trash to Deleted from the group when a group expense is deleted while it shows', async () => {
  await startWithGroups(BRISBANE);
  await addExpense();
  await addDinner();
  await deleteFromList('Coffee run');
  expect(screen.queryByText(MOVED)).not.toBeNull();

  await deleteByAction('Dinner');

  await waitFor(() => expect(undoButton('Dinner')).not.toBeNull());
  expect(undoButton('Coffee run')).toBeNull();
  expect(screen.queryByText(MOVED)).toBeNull();
  expect(screen.queryByText(deletedFrom('Brisbane'))).not.toBeNull();
});

test('[LEDGER-74.2] hides the notice once its group expense is restored from Deleted Expenses', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await deleteFromList('Dinner');
  await showDeletedExpenses('Brisbane');
  await openDeletedExpense('Dinner');
  expect(noticeShown()).toBe(true);

  await pressRestoreOn('Groups');

  await waitFor(() => expect(noticeShown()).toBe(false));
});

// Trash holds personal expenses only

test('[LEDGER-76.2] counts only the personal expenses in the trash at the Trash row', async () => {
  await startWithGroups(BRISBANE);
  await addExpense();
  await addDinner();
  await deleteFromList('Coffee run');
  await deleteFromList('Dinner');

  await tapTab('Settings');

  await waitFor(() => expect(trashRowCounts()).toEqual(['1']));
  expect(nameOf(trashRow())).toBe('Trash, 1');
});

test('[LEDGER-76.2] shows 0 at the Trash row while the trash holds only a group expense', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await deleteFromList('Dinner');

  await tapTab('Settings');

  await waitFor(() => expect(trashRowCounts()).toEqual(['0']));
  expect(nameOf(trashRow())).toBe('Trash, 0');
});

test("[LEDGER-77.4] lists no group expense on Trash, whether it was deleted on the expense list or the group's screen", async () => {
  await startWithGroups(BRISBANE);
  await addExpense();
  await addDinner();
  await addTaxi();
  await deleteFromList('Coffee run');
  await deleteFromList('Dinner');
  await showGroup('Brisbane');
  await deleteFromGroup('Brisbane', 'Taxi');

  await openTrash();

  await expectTrash(['Coffee run']);
});

test('[LEDGER-77.4] shows only No deleted expenses. on Trash while the trash holds only a group expense', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await deleteFromList('Dinner');

  await openTrash();

  await waitFor(() => expect(trashLines()).toEqual([NO_DELETED]));
});

test('[LEDGER-78.5] shows only Expense not found. at the Trash URL of a group expense in the trash, with no Restore and no Expense actions', async () => {
  const app = await startWithGroups(BRISBANE);
  await addDinner();
  const { id } = await idOf('Dinner');
  await deleteFromList('Dinner');
  await app.unmount();
  await settle();

  await startExpensesAt(`/settings/trash/${id}`);

  await waitFor(() => expect(expenseBars('Settings')).toHaveLength(1));
  await waitFor(() => expect(expenseLines('Settings')).toEqual([NOT_FOUND]));
  expect(hasExpenseActions('Settings')).toBe(false);
});

test('[LEDGER-81.3] deletes only the personal expenses when the trash is emptied, and leaves the group expense on its Deleted Expenses with its payments and shares', async () => {
  await startWithGroups(BRISBANE);
  await addExpense();
  await addDinner();
  await deleteFromList('Coffee run');
  await deleteFromList('Dinner');
  await openTrash();
  await expectTrash(['Coffee run']);

  await pressEmptyTrash();
  await pressAlertButton('Empty Trash');

  await waitFor(() => expect(trashLines()).toEqual([NO_DELETED]));
  expect(trashButtonNames()).not.toContain('Empty Trash');
  expect((await storedExpenses()).map((expense) => expense.title)).toEqual([
    'Dinner',
  ]);
  const stored = localData(file);
  expect(stored.expense_payments).toHaveLength(1);
  expect(stored.expense_shares).toHaveLength(3);
  await goBackFrom('Trash');
  await showDeletedExpenses('Brisbane');
  await expectDeleted(['Dinner']);
});

test('[LEDGER-81.3] shows no Empty Trash while the trash holds only group expenses', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await deleteFromList('Dinner');

  await openTrash();

  await waitFor(() => expect(trashLines()).toEqual([NO_DELETED]));
  expect(trashButtonNames()).not.toContain('Empty Trash');
});

// Deleted Expenses in Group actions

test('[GROUPS-174.2] pushes Deleted Expenses onto the Groups tab when it is chosen in Group actions, and goes back to the group from it', async () => {
  await startWithGroups(BRISBANE);
  await showGroup('Brisbane');

  await chooseGroupAction('Brisbane', DELETED_EXPENSES);

  await expectOpen(DELETED_EXPENSES);
  expect(navigationBarTitles(tab('Groups'))).toEqual([
    'Groups',
    'Brisbane',
    DELETED_EXPENSES,
  ]);
  await goBackFrom(DELETED_EXPENSES);
  expect(navigationBarTitles(tab('Groups'))).toEqual(['Groups', 'Brisbane']);
});

test("[GROUPS-174.2] puts no Deleted Expenses row in the group's list", async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await addTaxi();

  await showGroup('Brisbane');

  await waitFor(() =>
    expect(groupCardTitles('Brisbane')).toEqual(['Taxi', 'Dinner']),
  );
  expect(
    contentButtons('Brisbane').filter((button) =>
      nameOf(button).startsWith(DELETED_EXPENSES),
    ),
  ).toEqual([]);
  expect(groupLines('Brisbane')).not.toContain(DELETED_EXPENSES);
});

test("[GROUPS-174.2] [LEDGER-241.2] opens an archived group's Deleted Expenses on the Settings tab, with its expenses in the trash", async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await deleteFromList('Dinner');
  await archiveGroup('Brisbane');
  await openArchivedGroups();
  await openArchivedGroup('Brisbane');

  await chooseGroupAction('Brisbane', DELETED_EXPENSES);

  await expectOpen(DELETED_EXPENSES);
  expect(navigationBarTitles(tab('Settings'))).toEqual([
    'Settings',
    'Archived Groups',
    'Brisbane',
    DELETED_EXPENSES,
  ]);
  await expectDeleted(['Dinner']);
});

// Deleted Expenses

test("[LEDGER-241.2] lists the group's expenses in the trash on its Deleted Expenses, the last moved in first, wherever they were deleted", async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await addTaxi();
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Lunch',
    amount: '30.00',
    payer: YOU,
    sharers: [YOU, 'Casey'],
  });
  await showGroup('Brisbane');
  await deleteFromGroup('Brisbane', 'Dinner');
  await deleteFromList('Lunch');
  await showGroup('Brisbane');
  await deleteFromGroup('Brisbane', 'Taxi');

  await openDeletedExpenses('Brisbane');

  await expectDeleted(['Taxi', 'Lunch', 'Dinner']);
  const lines = deletedLines();
  expect(lines).not.toContain('Add expense');
  expect(lines.some((line) => /^Group Total/.test(line))).toBe(false);
  expect(
    contentButtons(DELETED_EXPENSES).map((button) => nameOf(button)),
  ).not.toContain('Empty Trash');
});

test("[LEDGER-241.2] shows a card on Deleted Expenses as the group's screen does: the full amount and Paid by, read as one button, with no Delete", async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await deleteFromList('Dinner');

  await showDeletedExpenses('Brisbane');

  await expectDeleted(['Dinner']);
  const expected = ['Dinner', '$100.01', 'Food & Dining', 'Paid by Casey'];
  expect(linesIn(deletedCard('Dinner'))).toEqual(expected);
  const read = [...expected, 'Oct 30, 2026'];
  expect(shownInOrder([readOut(deletedCard('Dinner'))], read)).toEqual(read);
  expect(actionLabels(deletedCard('Dinner'))).not.toContain('Delete expense');
});

test('[LEDGER-241.2] shows the date above each run of cards of one day on Deleted Expenses, as Trash does', async () => {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Taxi',
    amount: '25.00',
    date: '2026-10-29',
    payer: YOU,
    sharers: [YOU, 'Casey'],
  });
  await addDinner();
  await deleteFromList('Taxi');
  await deleteFromList('Dinner');

  await showDeletedExpenses('Brisbane');

  await expectDeleted(['Dinner', 'Taxi']);
  const expected = ['Oct 30, 2026', 'Dinner', 'Oct 29, 2026', 'Taxi'];
  expect(shownInOrder(deletedLines(), expected)).toEqual(expected);
});

test('[LEDGER-241.2] lists a group expense you have no part in on Deleted Expenses at its full amount', async () => {
  await startWithGroups(BRISBANE);
  await addTaxi();
  await showGroup('Brisbane');
  await deleteFromGroup('Brisbane', 'Taxi');

  await openDeletedExpenses('Brisbane');

  await expectDeleted(['Taxi']);
  expect(linesIn(deletedCard('Taxi'))).toContain('$25.00');
});

test("[LEDGER-241.2] lists only the group's own expenses on its Deleted Expenses, not another group's nor a personal one", async () => {
  await startWithGroups({ ...BRISBANE, Tokyo: ['Casey'] });
  await addExpense();
  await addDinner();
  await addGroupExpense({
    group: 'Tokyo',
    title: 'Ramen',
    amount: '12.00',
    payer: YOU,
    sharers: [YOU, 'Casey'],
  });
  await deleteFromList('Coffee run');
  await deleteFromList('Dinner');
  await deleteFromList('Ramen');

  await showDeletedExpenses('Brisbane');
  await expectDeleted(['Dinner']);
  await goBackFrom(DELETED_EXPENSES);
  await goBackFrom('Brisbane');
  await showDeletedExpenses('Tokyo');

  await expectDeleted(['Ramen']);
});

test('[LEDGER-241.2] shows only No deleted expenses. once Undo takes the last expense out, without being opened again', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await deleteFromList('Dinner');
  await showDeletedExpenses('Brisbane');
  await expectDeleted(['Dinner']);

  await pressUndo('Dinner');

  await waitFor(() => expect(deletedLines()).toEqual([NO_DELETED]));
  expect(deletedCards()).toEqual([]);
});

test('[LEDGER-241.2] shows a group expense deleted on another tab while Deleted Expenses stays open', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Lunch',
    amount: '30.00',
    payer: YOU,
    sharers: [YOU, 'Casey'],
  });
  await deleteFromList('Dinner');
  await showDeletedExpenses('Brisbane');
  await expectDeleted(['Dinner']);

  await deleteFromList('Lunch');
  await tapTab('Groups');

  await expectDeleted(['Lunch', 'Dinner']);
});

test('[LEDGER-241.2] never shows No deleted expenses. while Deleted Expenses reads the expenses', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await deleteFromList('Dinner');
  await showGroup('Brisbane');
  const reads = holdReads();

  await chooseGroupAction('Brisbane', DELETED_EXPENSES);
  await settle();

  await expectOpen(DELETED_EXPENSES);
  expect(screen.queryByText(NO_DELETED)).toBeNull();
  await reads.release();
  await expectDeleted(['Dinner']);
  expect(screen.queryByText(NO_DELETED)).toBeNull();
});

// Read-only details from Deleted Expenses

test("[LEDGER-242.2] [LEDGER-80.2] pushes a group expense's read-only details from Deleted Expenses, with what its details show, and neither Edit nor Expense actions", async () => {
  await startWithGroups(BRISBANE);
  await addTaylorsDinner();
  await deleteFromList('Dinner');
  await showDeletedExpenses('Brisbane');

  await openDeletedExpense('Dinner');

  expect(navigationBarTitles(tab('Groups'))).toEqual([
    'Groups',
    'Brisbane',
    DELETED_EXPENSES,
    'Expense',
  ]);
  const expected = [
    IN_DELETED,
    'Restore',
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
    YOU,
    '$60.00',
    'SPLIT',
    YOU,
    '$20.00',
    'Casey',
    '$20.00',
    'Blake',
    '$20.00',
    'Group',
    'Brisbane',
  ];
  await waitFor(() =>
    expect(shownInOrder(expenseLines('Groups'), expected)).toEqual(expected),
  );
  expect(expenseLines('Groups')).not.toContain(IN_TRASH);
  expect(expenseBarItems('Groups')).toEqual([]);
  expect(hasExpenseActions('Groups')).toBe(false);
});

test('[LEDGER-242.2] shows how an expense split by percentage was split on its read-only details', async () => {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    percentages: ['70', '30'],
  });
  await deleteFromList('Dinner');
  await showDeletedExpenses('Brisbane');

  await openDeletedExpense('Dinner');

  const expected = [
    IN_DELETED,
    'Restore',
    'Dinner',
    'SPLIT',
    YOU,
    '$70.01',
    'Casey',
    '$30.00',
    'HOW IT WAS SPLIT',
    'Split',
    'By percentage',
    YOU,
    '70%',
    'Casey',
    '30%',
    'Group',
    'Brisbane',
  ];
  await waitFor(() =>
    expect(shownInOrder(expenseLines('Groups'), expected)).toEqual(expected),
  );
});

test('[LEDGER-242.2] pushes one read-only details when a card on Deleted Expenses is pressed twice, and goes back to Deleted Expenses', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await deleteFromList('Dinner');
  await showDeletedExpenses('Brisbane');
  await expectDeleted(['Dinner']);
  const shown = deletedCard('Dinner');

  await fireEvent.press(shown);
  await fireEvent.press(shown);
  await settle();

  await waitFor(() => expect(expenseBars('Groups')).toHaveLength(1));
  await goBackFrom('Expense');
  expect(navigationBarTitles(tab('Groups'))).toEqual([
    'Groups',
    'Brisbane',
    DELETED_EXPENSES,
  ]);
});

test('[LEDGER-242.2] never shows Expense not found. while the read-only details from Deleted Expenses load', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await deleteFromList('Dinner');
  await showDeletedExpenses('Brisbane');
  await expectDeleted(['Dinner']);
  const reads = holdReads();

  await fireEvent.press(deletedCard('Dinner'));
  await settle();

  expect(screen.queryByText(NOT_FOUND)).toBeNull();
  await reads.release();
  await waitFor(() => expect(expenseLines('Groups')).toContain('Dinner'));
  expect(screen.queryByText(NOT_FOUND)).toBeNull();
});

test("[LEDGER-242.2] shows Status but not Shared history on the read-only details of an archived group's expense, on the Settings tab", async () => {
  await startWithGroups(BRISBANE);
  await addTaylorsDinner();
  await deleteFromList('Dinner');
  await archiveGroup('Brisbane');
  await openArchivedGroups();
  await openArchivedGroup('Brisbane');
  await openDeletedExpenses('Brisbane');

  await openDeletedExpense('Dinner', 'Settings');

  const expected = ['Group', 'Brisbane', 'Status', 'Archived · Read-only'];
  await waitFor(() =>
    expect(shownInOrder(expenseLines('Settings'), expected)).toEqual(expected),
  );
  expect(expenseLines('Settings')).not.toContain(SHARED_HISTORY);
  expect(expenseLines('Settings')).not.toContain(SHARED_HISTORY_TEXT);
});

test('[LEDGER-242.2] shows only Expense not found., with no Restore, once Undo takes the expense out of the trash', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await deleteFromList('Dinner');
  await showDeletedExpenses('Brisbane');
  await openDeletedExpense('Dinner');

  await pressUndo('Dinner');

  await waitFor(() => expect(expenseLines('Groups')).toEqual([NOT_FOUND]));
});

// Restore on Deleted Expenses

test("[LEDGER-243.1] restores a group expense from Deleted Expenses without asking, back on the group's screen, the expense list and the group's total", async () => {
  await startWithGroups(BRISBANE);
  await addTaylorsDinner();
  await deleteFromList('Dinner');
  await showDeletedExpenses('Brisbane');
  await openDeletedExpense('Dinner');

  await pressRestoreOn('Groups');

  expect(alertsShown()).toEqual([]);
  await waitFor(() => expect(expenseBars('Groups')).toHaveLength(0));
  await waitFor(() => expect(deletedLines()).toEqual([NO_DELETED]));
  await goBackFrom(DELETED_EXPENSES);
  await waitFor(() => expect(groupCardTitles('Brisbane')).toEqual(['Dinner']));
  expect(groupLines('Brisbane')).toContain('$60.00');
  await tapTab('Expenses');
  await expectCards(['Dinner']);
});

test("[LEDGER-243.1] restores a group expense you have no part in to the group's screen, not the expense list", async () => {
  await startWithGroups(BRISBANE);
  await addTaxi();
  await showGroup('Brisbane');
  await deleteFromGroup('Brisbane', 'Taxi');

  await restoreFromDeleted('Brisbane', 'Taxi');

  await waitFor(() => expect(groupCardTitles('Brisbane')).toEqual(['Taxi']));
  await tapTab('Expenses');
  await waitFor(() => expect(linesIn(expensesRoot())).toContain(EMPTY_LIST));
});

test('[LEDGER-243.1] restores once and goes back once when Restore is pressed again before it is saved', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await deleteFromList('Dinner');
  await showDeletedExpenses('Brisbane');
  await openDeletedExpense('Dinner');
  const writes = holdWrites();

  await pressRestoreOn('Groups');
  await pressRestoreOn('Groups');
  expect(expenseBars('Groups')).toHaveLength(1);
  await writes.release();
  await settle();

  await waitFor(() =>
    expect(navigationBarTitles(tab('Groups'))).toEqual([
      'Groups',
      'Brisbane',
      DELETED_EXPENSES,
    ]),
  );
  await waitFor(() => expect(deletedLines()).toEqual([NO_DELETED]));
});

test("[LEDGER-243.1] restores an archived group's expense from its Deleted Expenses without asking, back read-only on the archived group's screen", async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await deleteFromList('Dinner');
  await archiveGroup('Brisbane');
  await openArchivedGroups();
  await openArchivedGroup('Brisbane');
  await openDeletedExpenses('Brisbane');
  await openDeletedExpense('Dinner', 'Settings');

  await pressRestoreOn('Settings');

  expect(alertsShown()).toEqual([]);
  await waitFor(() => expect(deletedLines()).toEqual([NO_DELETED]));
  await goBackFrom(DELETED_EXPENSES);
  await waitFor(() => expect(groupCardTitles('Brisbane')).toEqual(['Dinner']));
  const shown = groupCard('Brisbane', 'Dinner');
  expect(linesIn(shown)).toContain('Paid by Casey');
  expect(actionLabels(shown)).not.toContain('Delete expense');
});

test('[LEDGER-82.1] says Unable to Update Trash and keeps the read-only details open when a Restore on Deleted Expenses cannot be saved', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await deleteFromList('Dinner');
  await showDeletedExpenses('Brisbane');
  await openDeletedExpense('Dinner');
  failWrites();

  await pressRestoreOn('Groups');

  await waitFor(() => expect(alertsShown()).toEqual([TRASH_FAILED]));
  expect(expenseBars('Groups')).toHaveLength(1);
  expect((await idOf('Dinner')).trashOrder).toBeDefined();
});

// Older on Deleted Expenses

test('[LEDGER-244.2] folds an expense not written for over 30 days under Older, at the end, and shows it once Older is pressed', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await addTaxi();
  await deleteFromList('Dinner');
  setPhoneClock('Asia/Taipei', '2026-11-28T04:00:00Z');
  await showGroup('Brisbane');
  await deleteFromGroup('Brisbane', 'Taxi');

  setPhoneClock('Asia/Taipei', '2026-11-29T03:59:00Z');
  await openDeletedExpenses('Brisbane');
  await expectDeleted(['Taxi', 'Dinner']);
  expect(olderRow()).toBeUndefined();
  await goBackFrom(DELETED_EXPENSES);

  setPhoneClock('Asia/Taipei', '2026-11-29T04:01:00Z');
  await openDeletedExpenses('Brisbane');

  await waitFor(() => expect(olderRow()).toBeDefined());
  expect(olderExpanded()).toBe(false);
  expect(deletedTitles()).toEqual(['Taxi']);
  await pressOlder();
  expect(deletedTitles()).toEqual(['Taxi', 'Dinner']);
  const lines = deletedLines();
  expect(lines.indexOf('Taxi')).toBeLessThan(lines.indexOf(OLDER));
  expect(lines.indexOf(OLDER)).toBeLessThan(lines.indexOf('Dinner'));
});

test('[LEDGER-244.2] keeps the order of each side of Older, the last moved in first', async () => {
  await startWithGroups(BRISBANE);
  for (const title of ['A', 'B', 'C', 'D'])
    await addGroupExpense({
      group: 'Brisbane',
      title,
      amount: '10.00',
      payer: YOU,
      sharers: [YOU, 'Casey'],
    });
  await deleteFromList('A');
  await deleteFromList('B');
  setPhoneClock('Asia/Taipei', '2026-12-09T04:00:00Z');
  await deleteFromList('C');
  await deleteFromList('D');

  await showDeletedExpenses('Brisbane');

  await waitFor(() => expect(olderRow()).toBeDefined());
  expect(deletedTitles()).toEqual(['D', 'C']);
  await pressOlder();
  expect(deletedTitles()).toEqual(['D', 'C', 'B', 'A']);
  expect(
    deletedLines().filter((line) => ['A', 'B', 'C', 'D', OLDER].includes(line)),
  ).toEqual(['D', 'C', OLDER, 'B', 'A']);
});

test('[LEDGER-244.2] makes Older a button that a screen reader hears as folded or unfolded, folded at first, and folds and unfolds it on each press', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await deleteFromList('Dinner');
  setPhoneClock('Asia/Taipei', '2026-12-09T04:00:00Z');

  await showDeletedExpenses('Brisbane');

  await waitFor(() => expect(olderRow()).toBeDefined());
  expect(deletedLines()[0]).toBe(OLDER);
  expect(olderExpanded()).toBe(false);
  expect(deletedTitles()).toEqual([]);
  await pressOlder();
  expect(olderExpanded()).toBe(true);
  expect(deletedTitles()).toEqual(['Dinner']);
  await pressOlder();
  expect(olderExpanded()).toBe(false);
  expect(deletedTitles()).toEqual([]);
});

test('[LEDGER-244.2] draws chevron.right at the end of Older while it is folded, and chevron.down once it is unfolded, on iOS', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await deleteFromList('Dinner');
  setPhoneClock('Asia/Taipei', '2026-12-09T04:00:00Z');
  await showDeletedExpenses('Brisbane');
  await waitFor(() => expect(olderRow()).toBeDefined());

  expect(iconNames(olderRow()!, 'ios')).toEqual(['chevron.right']);
  await pressOlder();
  expect(iconNames(olderRow()!, 'ios')).toEqual(['chevron.down']);
});

test('[LEDGER-244.2] starts the dates again under Older, even when the last card above it is of the same day', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await addTaxi();
  await deleteFromList('Dinner');
  setPhoneClock('Asia/Taipei', '2026-12-09T04:00:00Z');
  await showGroup('Brisbane');
  await deleteFromGroup('Brisbane', 'Taxi');
  await openDeletedExpenses('Brisbane');
  await waitFor(() => expect(olderRow()).toBeDefined());

  await pressOlder();

  await expectDeleted(['Taxi', 'Dinner']);
  const expected = ['Oct 30, 2026', 'Taxi', OLDER, 'Oct 30, 2026', 'Dinner'];
  expect(shownInOrder(deletedLines(), expected)).toEqual(expected);
});

test('[LEDGER-244.2] folds Older again each time Deleted Expenses opens', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await deleteFromList('Dinner');
  setPhoneClock('Asia/Taipei', '2026-12-09T04:00:00Z');
  await showDeletedExpenses('Brisbane');
  await waitFor(() => expect(olderRow()).toBeDefined());
  await pressOlder();
  expect(deletedTitles()).toEqual(['Dinner']);

  await goBackFrom(DELETED_EXPENSES);
  await openDeletedExpenses('Brisbane');

  await waitFor(() => expect(olderRow()).toBeDefined());
  expect(olderExpanded()).toBe(false);
  expect(deletedTitles()).toEqual([]);
});

test('[LEDGER-244.2] keeps Older unfolded while Deleted Expenses stays open and shows an expense deleted meanwhile', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Lunch',
    amount: '30.00',
    payer: YOU,
    sharers: [YOU, 'Casey'],
  });
  await deleteFromList('Dinner');
  setPhoneClock('Asia/Taipei', '2026-12-09T04:00:00Z');
  await showDeletedExpenses('Brisbane');
  await waitFor(() => expect(olderRow()).toBeDefined());
  await pressOlder();

  await deleteFromList('Lunch');
  await tapTab('Groups');

  await expectDeleted(['Lunch', 'Dinner']);
  expect(olderExpanded()).toBe(true);
  const lines = deletedLines();
  expect(lines.indexOf('Lunch')).toBeLessThan(lines.indexOf(OLDER));
});

test('[LEDGER-244.2] takes an expense restored and deleted again out from under Older', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await deleteFromList('Dinner');
  setPhoneClock('Asia/Taipei', '2026-12-09T04:00:00Z');
  await showDeletedExpenses('Brisbane');
  await waitFor(() => expect(olderRow()).toBeDefined());
  await pressOlder();
  await openDeletedExpense('Dinner');
  await pressRestoreOn('Groups');
  await waitFor(() => expect(deletedLines()).toEqual([NO_DELETED]));
  await goBackFrom(DELETED_EXPENSES);

  await deleteFromGroup('Brisbane', 'Dinner');
  await openDeletedExpenses('Brisbane');

  await expectDeleted(['Dinner']);
  expect(olderRow()).toBeUndefined();
});

// Edit Expense at the URL of an expense in the trash, or of no expense

/** The lines Edit Expense shows, top to bottom, once it is open. */
async function expectEditNotFound() {
  await waitFor(() => expect(formTitle()).toBe('Edit Expense'));
  await waitFor(() => expect(linesIn(formScreen())).toEqual([NOT_FOUND]));
  expect(within(formScreen()).queryByLabelText('Expense title')).toBeNull();
  expect(formBarSides()).toEqual({ left: ['Cancel'], right: [] });
}

test('[LEDGER-85.1] shows only Expense not found. and Cancel on the Edit Expense of an expense in the trash, and saves nothing', async () => {
  await startWithGroups(BRISBANE);
  await addExpense();
  const { id } = await idOf('Coffee run');
  await deleteFromList('Coffee run');
  const before = await storedExpenses();

  await push(`/expenses/${id}/edit`);

  await expectEditNotFound();
  await press('Cancel');
  await waitFor(() => expect(formTitle()).toBeUndefined());
  expect(alertsShown()).toEqual([]);
  expect(await storedExpenses()).toEqual(before);
});

test('[LEDGER-85.1] shows only Expense not found. on the Edit Expense of a group expense in the trash, and keeps it there when swiped down', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  const dinner = await idOf('Dinner');
  await deleteFromList('Dinner');
  const { id: brisbane } = await storedGroup(file, 'Brisbane');

  await push(`/expenses/${dinner.id}/edit`);

  await expectEditNotFound();
  expect(screen.queryByLabelText('Split with others')).toBeNull();
  await swipeFormDown();
  await waitFor(() => expect(formTitle()).toBeUndefined());
  const stored = await idOf('Dinner');
  expect(stored.trashOrder).toBeDefined();
  expect(stored.spaceId).toBe(brisbane);
  expect(stored).toEqual({ ...dinner, trashOrder: stored.trashOrder });
});

test('[LEDGER-85.1] shows only Expense not found. and Cancel on the Edit Expense of an ID that is no expense', async () => {
  await startWithGroups(BRISBANE);

  await push(`/expenses/${NO_EXPENSE_ID}/edit`);

  await expectEditNotFound();
});

test('[LEDGER-85.1] never shows Expense not found. while Edit Expense reads the expense', async () => {
  await startWithGroups(BRISBANE);
  await addExpense();
  const { id } = await idOf('Coffee run');
  const reads = holdReads();

  await push(`/expenses/${id}/edit`);
  await settle();

  expect(screen.queryByText(NOT_FOUND)).toBeNull();
  await reads.release();
  await expectForm('Edit Expense');
  expect(titleField().props.value).toBe('Coffee run');
  expect(screen.queryByText(NOT_FOUND)).toBeNull();
});
