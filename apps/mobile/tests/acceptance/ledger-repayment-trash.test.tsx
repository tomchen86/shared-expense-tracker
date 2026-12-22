import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ActionSheetIOS } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import {
  addExpense,
  resetPhone,
  restart,
  setPhoneClock,
  watchAlerts,
} from './ledger-expense-app';
import {
  allowReads,
  holdReads,
  linesIn,
  phoneDatabaseWithReads,
  shownInOrder,
} from './ledger-expense-list-app';
import {
  allowWrites,
  failWrites,
  holdWrites,
  resetTextSize,
  settle,
} from './shell-appearance-app';
import {
  navigationBarTitles,
  push,
  selectedTab,
  tab,
  tapTab,
} from './shell-tabs-app';
import {
  NO_EXPENSES,
  chooseGroupAction,
  expectOpen,
  goBackFrom,
  screenOf,
} from './group-details-app';
import { openArchivedGroup, openArchivedGroups } from './group-archive-app';
import {
  addGroupExpense,
  archiveGroup,
  deleteFromGroup,
  groupCardTitles,
  groupLines,
  removeFromGroup,
  startWithGroups,
} from './ledger-group-expense-app';
import {
  EVERYONE_SETTLED,
  NO_SPENDING,
  allBalancesLines,
  balanceLines,
  balancesLines,
  closeBalances,
  groupRootCardLines,
  groupTotals,
  openBalances,
  showGroup,
} from './group-balances-app';
import { choosePeriod, periodName, totalLines } from './ledger-list-period-app';
import { chooseSort } from './ledger-list-find-app';
import { capsuleRow, choose } from './ledger-list-filter-app';
import {
  DELETED_EXPENSES,
  MOVED,
  NO_DELETED,
  TRASH_FAILED,
  announcements,
  deleteByAction,
  deletedCounts,
  deletedFrom,
  deletedLines,
  deletedTitles,
  expectDeleted,
  fakeScreenReader,
  groupMenuBadged,
  groupMenuName,
  noticeLines,
  noticeShown,
  olderExpanded,
  olderRow,
  openDeletedExpenses,
  openTrash,
  pressEmptyTrash,
  pressOlder,
  pressUndo,
  showDeletedExpenses,
  trashLines,
  trashRowCounts,
  undoButton,
  wait,
} from './ledger-trash-app';
import {
  BRISBANE,
  EDIT_REPAYMENT,
  REPAYMENT,
  REPAYMENT_IN_DELETED,
  REPAYMENT_NOT_FOUND,
  YOU,
  chooseRepaymentAction,
  deleteRepayment,
  deletedRepaymentNames,
  deletedRepaymentRows,
  editRepayment,
  expectRepaymentFormClosed,
  hasRepaymentActions,
  openDeletedRepayment,
  openNewRepayment,
  openRepayment,
  orderOf,
  pressInRepayment,
  pressRestoreRepayment,
  pushEditRepayment,
  recordRepayment,
  repay,
  repaymentDeletedAnnouncement,
  repaymentCurrency,
  repaymentBarItems,
  repaymentBarSides,
  repaymentBars,
  repaymentEdit,
  repaymentFields,
  repaymentLines,
  repaymentListOptions,
  repaymentRestore,
  repaymentRowOn,
  repaymentRowTitles,
  repaymentRows,
  repaymentRowsOn,
  restoreRepayment,
  spend,
  startWithCaseysRepayment,
  startWithDinner,
  storedRepayments,
} from './ledger-repayment-app';
import type { Database } from '../../src/storage';

// Runs on iOS; ledger-repayment-edit-android.test.tsx checks what differs on Android.
// Each test starts the app as the repayment list tests do: its own phone database
// file, in Taipei on 2026-10-30, in a region whose currency is USD, with Taylor saved
// as your name and Brisbane's members Taylor, Casey and Blake. It records a repayment
// through New Repayment, deletes it through Repayment actions on its details, and
// restores it with the Undo notice or from the group's Deleted Expenses. It reads
// whether a repayment is in the trash where the app shows it: the group's screen,
// its amounts, and Deleted Expenses.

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

const ROW = 'Casey paid you';
const ROW_NAME = 'Casey paid you, $20.00, Repayment, Oct 30, 2026';
/** What the Undo notice of a deleted repayment calls it (LEDGER-378.1). */
const NOTICE_OF = 'repayment';
const SAID = repaymentDeletedAnnouncement('Brisbane');

let directory: string;
let file: string;
let alerts: ReturnType<typeof watchAlerts>;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-repayment-trash-'));
  file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabaseWithReads(file);
  allowWrites();
  allowReads();
  resetPhone();
  fakeScreenReader(false);
  alerts = watchAlerts();
  jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
  resetTextSize();
  fs.rmSync(directory, { recursive: true, force: true });
});

/** The screen of Brisbane, on whichever tab shows it. */
const brisbane = () => screenOf('Brisbane');

/** Starts with Dinner and Casey's repayment, and deletes the repayment. Ends on Brisbane's screen, with the Undo notice. */
async function startWithDeleted() {
  const app = await startWithCaseysRepayment();
  await deleteRepayment('Brisbane', ROW);
  return app;
}

/** Opens Brisbane's Balances from its screen and reads the lines of its blocks. */
async function brisbaneBalances() {
  await showGroup('Brisbane');
  await openBalances('Brisbane');
  return balancesLines();
}

/** Sushi, 3000 JPY that Casey pays for Taylor and Casey. */
const addSushi = () =>
  spend('Sushi', 'Casey', {
    amount: '3000',
    sharers: [YOU, 'Casey'],
    currency: 'JPY',
  });

/** Puts the phone's clock `minutes` after the moment the app started at. */
const afterMinutes = (minutes: number) =>
  setPhoneClock(
    'Asia/Taipei',
    new Date(Date.parse('2026-10-30T04:00:00Z') + minutes * 60_000)
      .toISOString()
      .replace('.000Z', 'Z'),
  );

/** The two ways to take a repayment out of the trash; both end on Brisbane's screen. */
const WAYS_BACK = {
  'the Undo notice': () => pressUndo(NOTICE_OF),
  'Deleted Expenses': () => restoreRepayment('Brisbane', ROW),
};
type WayBack = keyof typeof WAYS_BACK;
const EACH_WAY_BACK = Object.keys(WAYS_BACK) as WayBack[];

// Delete

test("[LEDGER-377.1] moves a repayment to the trash from Repayment actions without asking, goes back to the group's screen, and stops counting it", async () => {
  await startWithCaseysRepayment();
  expect(balanceLines('Brisbane')).toEqual(["You're owed: $20.00"]);
  await openRepayment('Brisbane', ROW);

  await chooseRepaymentAction('Groups', 'Delete');

  expect(alerts.shown()).toEqual([]);
  await waitFor(() =>
    expect(navigationBarTitles(tab('Groups'))).toEqual(['Groups', 'Brisbane']),
  );
  await waitFor(() => expect(repaymentRowsOn('Brisbane')).toHaveLength(0));
  expect(groupCardTitles('Brisbane')).toEqual(['Dinner']);
  expect(balanceLines('Brisbane')).toEqual(["You're owed: $40.00"]);
});

test('[LEDGER-377.1] keeps the details open until the move is saved', async () => {
  await startWithCaseysRepayment();
  await openRepayment('Brisbane', ROW);
  const writes = holdWrites();

  await chooseRepaymentAction('Groups', 'Delete');

  expect(repaymentBars('Groups')).toHaveLength(1);
  expect(noticeShown()).toBe(false);
  await writes.release();
  await settle();
  await waitFor(() => expect(repaymentBars('Groups')).toHaveLength(0));
  expect(noticeShown()).toBe(true);
});

test('[LEDGER-377.1] moves once and goes back once when Delete is chosen again before the move is saved', async () => {
  await startWithCaseysRepayment();
  await openRepayment('Brisbane', ROW);
  const writes = holdWrites();

  await chooseRepaymentAction('Groups', 'Delete');
  await chooseRepaymentAction('Groups', 'Delete');
  await writes.release();
  await settle();

  await waitFor(() =>
    expect(navigationBarTitles(tab('Groups'))).toEqual(['Groups', 'Brisbane']),
  );
  expect(announcements()).toEqual([SAID]);
  expect(alerts.shown()).toEqual([]);
});

test('[LEDGER-377.1] keeps a deleted repayment in the trash, as it was, after the app starts again', async () => {
  const app = await startWithDeleted();

  await restart(app);
  await tapTab('Groups');
  await showGroup('Brisbane');

  await waitFor(() => expect(groupCardTitles('Brisbane')).toEqual(['Dinner']));
  expect(repaymentRowsOn('Brisbane')).toHaveLength(0);
  expect(balanceLines('Brisbane')).toEqual(["You're owed: $40.00"]);
  await openDeletedExpenses('Brisbane');
  await waitFor(() => expect(deletedRepaymentNames()).toEqual([ROW_NAME]));
});

test('[LEDGER-377.1] [LEDGER-76.2] [LEDGER-77.4] lists no deleted repayment on Trash and counts none at the Trash row', async () => {
  await startWithDeleted();

  await tapTab('Settings');
  await waitFor(() => expect(trashRowCounts()).toEqual(['0']));
  await openTrash();

  await waitFor(() => expect(trashLines()).toEqual([NO_DELETED]));
});

test('[LEDGER-377.1] [LEDGER-81.3] leaves a deleted repayment on Deleted Expenses when the trash is emptied', async () => {
  await startWithGroups(BRISBANE);
  await addExpense();
  await spend('Dinner', YOU);
  await repay({ from: 'Casey', to: YOU, amount: '20' });
  await deleteRepayment('Brisbane', ROW);
  await tapTab('Expenses');
  await deleteByAction('Coffee run');
  await openTrash();

  await pressEmptyTrash();
  await alerts.choose('Empty Trash');

  await waitFor(() => expect(trashLines()).toEqual([NO_DELETED]));
  await goBackFrom('Trash');
  await showDeletedExpenses('Brisbane');
  await waitFor(() => expect(deletedRepaymentNames()).toEqual([ROW_NAME]));
});

test('[LEDGER-370.1] shows only Repayment not found. at the URL of a repayment in the trash, without Edit and Repayment actions', async () => {
  await startWithCaseysRepayment();
  const [{ id }] = await storedRepayments(file);
  await deleteRepayment('Brisbane', ROW);

  await push(`/groups/repayments/${id}`);

  await waitFor(() => expect(repaymentBars('Groups')).toHaveLength(1));
  await waitFor(() =>
    expect(repaymentLines('Groups')).toEqual([REPAYMENT_NOT_FOUND]),
  );
  expect(repaymentEdit('Groups')).toBeUndefined();
  expect(hasRepaymentActions('Groups')).toBe(false);
});

test('[LEDGER-372.1] shows only Repayment not found. and Cancel in the Edit Repayment of a repayment in the trash', async () => {
  await startWithCaseysRepayment();
  const [{ id }] = await storedRepayments(file);
  await deleteRepayment('Brisbane', ROW);

  await pushEditRepayment(id);

  await waitFor(() =>
    expect(repaymentBarSides(EDIT_REPAYMENT)).toEqual({
      left: ['Cancel'],
      right: [],
    }),
  );
  expect(screen.queryByText(REPAYMENT_NOT_FOUND)).not.toBeNull();
  await pressInRepayment('Cancel');
  await expectRepaymentFormClosed();
});

// The Undo notice

test('[LEDGER-378.1] shows the Undo notice of a deleted repayment, Deleted from the group and Undo, and announces it', async () => {
  await startWithDeleted();

  await waitFor(() => expect(noticeShown()).toBe(true));
  const expected = [deletedFrom('Brisbane'), 'Undo'];
  expect(shownInOrder(noticeLines(), expected)).toEqual(expected);
  expect(noticeLines()).not.toContain(MOVED);
  expect(undoButton(NOTICE_OF)).not.toBeNull();
  expect(announcements()).toEqual([SAID]);
});

test('[LEDGER-378.1] [LEDGER-74.2] hides the notice 5 seconds after the move is saved, leaving the repayment in the trash', async () => {
  await startWithCaseysRepayment();
  await openRepayment('Brisbane', ROW);

  await chooseRepaymentAction('Groups', 'Delete');

  expect(noticeShown()).toBe(true);
  await wait(4900);
  expect(noticeShown()).toBe(true);
  await wait(100);
  expect(noticeShown()).toBe(false);
  await showDeletedExpenses('Brisbane');
  await waitFor(() => expect(deletedRepaymentNames()).toEqual([ROW_NAME]));
});

test("[LEDGER-378.1] puts the repayment back on the group's screen and in its amounts when Undo is pressed, without asking", async () => {
  await startWithDeleted();
  await waitFor(() => expect(noticeShown()).toBe(true));

  await pressUndo(NOTICE_OF);

  expect(alerts.shown()).toEqual([]);
  await waitFor(() => expect(noticeShown()).toBe(false));
  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([ROW]));
  expect(balanceLines('Brisbane')).toEqual(["You're owed: $20.00"]);
  await openDeletedExpenses('Brisbane');
  await waitFor(() => expect(deletedLines()).toEqual([NO_DELETED]));
});

test("[LEDGER-378.1] replaces the notice of a deleted repayment with an expense's when the expense is deleted while it shows, and leaves the repayment in the trash", async () => {
  await startWithDeleted();
  await waitFor(() => expect(undoButton(NOTICE_OF)).not.toBeNull());

  await deleteFromGroup('Brisbane', 'Dinner');

  await waitFor(() => expect(undoButton('Dinner')).not.toBeNull());
  expect(undoButton(NOTICE_OF)).toBeNull();
  await openDeletedExpenses('Brisbane');
  await expectDeleted(['Dinner', ROW]);
});

test("[LEDGER-378.1] replaces the notice of a personal expense with the repayment's when the repayment is deleted while it shows", async () => {
  await startWithGroups(BRISBANE);
  await addExpense();
  await spend('Dinner', YOU);
  await repay({ from: 'Casey', to: YOU, amount: '20' });
  await tapTab('Expenses');
  await deleteByAction('Coffee run');
  expect(screen.queryByText(MOVED)).not.toBeNull();

  await deleteRepayment('Brisbane', ROW);

  await waitFor(() => expect(undoButton(NOTICE_OF)).not.toBeNull());
  expect(undoButton('Coffee run')).toBeNull();
  expect(screen.queryByText(MOVED)).toBeNull();
  expect(screen.queryByText(deletedFrom('Brisbane'))).not.toBeNull();
});

test('[LEDGER-378.1] [LEDGER-74.2] hides the notice once its repayment is restored from Deleted Expenses', async () => {
  await startWithDeleted();
  await showDeletedExpenses('Brisbane');
  await openDeletedRepayment(ROW);
  expect(noticeShown()).toBe(true);

  await pressRestoreRepayment();

  await waitFor(() => expect(noticeShown()).toBe(false));
});

// Deleted Expenses

test('[LEDGER-379.1] [LEDGER-241.2] lists a deleted repayment on Deleted Expenses as the row the group showed, a button under its date, without No deleted expenses.', async () => {
  await startWithDeleted();

  await openDeletedExpenses('Brisbane');

  await waitFor(() => expect(deletedRepaymentNames()).toEqual([ROW_NAME]));
  const expected = ['Oct 30, 2026', ROW, '$20.00', 'Repayment'];
  expect(shownInOrder(deletedLines(), expected)).toEqual(expected);
  expect(deletedLines()).not.toContain(NO_DELETED);
  const [row] = deletedRepaymentRows();
  expect(row.props.accessibilityActions ?? []).toEqual([]);
});

test('[LEDGER-379.1] orders deleted repayments among the deleted expenses, the last moved in first, under one date', async () => {
  await startWithCaseysRepayment();
  await spend('Taxi', YOU, { amount: '25.00' });
  await showGroup('Brisbane');
  await deleteFromGroup('Brisbane', 'Dinner');
  await deleteRepayment('Brisbane', ROW);
  await deleteFromGroup('Brisbane', 'Taxi');

  await openDeletedExpenses('Brisbane');

  await expectDeleted(['Taxi', ROW, 'Dinner']);
  expect(deletedLines().filter((line) => line === 'Oct 30, 2026')).toHaveLength(
    1,
  );
});

test("[LEDGER-379.1] lists only the group's own repayments on its Deleted Expenses", async () => {
  await startWithGroups({ ...BRISBANE, Tokyo: ['Casey'] });
  await spend('Dinner', YOU);
  // A group's screen has no way into Balances before its first expense.
  await addGroupExpense({
    group: 'Tokyo',
    title: 'Ramen',
    amount: '12.00',
    payer: YOU,
    sharers: [YOU, 'Casey'],
  });
  await repay({ from: 'Casey', to: YOU, amount: '20' });
  await goBackFrom('Brisbane');
  await recordRepayment('Tokyo', { from: 'Casey', to: YOU, amount: '5' });
  await goBackFrom('Tokyo');
  await deleteRepayment('Brisbane', ROW);
  await goBackFrom('Brisbane');

  await showDeletedExpenses('Tokyo');
  await waitFor(() => expect(deletedLines()).toEqual([NO_DELETED]));
  await goBackFrom(DELETED_EXPENSES);
  await goBackFrom('Tokyo');
  await showDeletedExpenses('Brisbane');

  await expectDeleted([ROW]);
});

test('[LEDGER-379.1] [LEDGER-244.3] folds a repayment deleted over 30 days ago under Older, and shows it once Older is pressed', async () => {
  await startWithDeleted();
  await wait(5000);

  setPhoneClock('Asia/Taipei', '2026-11-30T04:01:00Z');
  await openDeletedExpenses('Brisbane');

  await waitFor(() => expect(olderRow()).toBeDefined());
  expect(olderExpanded()).toBe(false);
  expect(deletedTitles()).toEqual([]);
  await pressOlder();
  expect(deletedTitles()).toEqual([ROW]);
});

test('[LEDGER-379.1] [LEDGER-244.3] [LEDGER-377.1] lists a repayment deleted long after it was recorded above Older, by when it was deleted', async () => {
  await startWithCaseysRepayment();
  setPhoneClock('Asia/Taipei', '2026-11-30T04:01:00Z');
  expect(repaymentRowTitles('Brisbane')).toEqual([ROW]);

  await deleteRepayment('Brisbane', ROW);
  await showDeletedExpenses('Brisbane');

  await expectDeleted([ROW]);
  expect(olderRow()).toBeUndefined();
});

test("[LEDGER-379.1] lists a deleted repayment on an archived group's Deleted Expenses", async () => {
  await startWithDeleted();
  await goBackFrom('Brisbane');
  await archiveGroup('Brisbane');
  await openArchivedGroups();
  await openArchivedGroup('Brisbane');

  await openDeletedExpenses('Brisbane');

  await expectDeleted([ROW]);
});

test('[LEDGER-379.1] takes a repayment off Deleted Expenses once Undo restores it, without being opened again', async () => {
  await startWithDeleted();
  await openDeletedExpenses('Brisbane');
  await expectDeleted([ROW]);

  await pressUndo(NOTICE_OF);

  await waitFor(() => expect(deletedLines()).toEqual([NO_DELETED]));
});

test('[LEDGER-241.2] never shows No deleted expenses. while Deleted Expenses reads a trash that holds only a repayment', async () => {
  await startWithDeleted();
  const reads = holdReads();

  await chooseGroupAction('Brisbane', DELETED_EXPENSES);
  await settle();

  await expectOpen(DELETED_EXPENSES);
  expect(screen.queryByText(NO_DELETED)).toBeNull();
  await reads.release();
  await expectDeleted([ROW]);
  expect(screen.queryByText(NO_DELETED)).toBeNull();
});

test('[LEDGER-379.1] [GROUPS-175.3] adds no dot and no count to Group actions for a repayment this phone deleted', async () => {
  await startWithDeleted();

  await waitFor(() => expect(repaymentRowsOn('Brisbane')).toHaveLength(0));
  expect(groupMenuBadged('Brisbane')).toBe(false);
  expect(groupMenuName('Brisbane')).toBe('Group actions');
  expect(deletedCounts('Brisbane')).toEqual([]);
});

// The read-only details

test("[LEDGER-380.1] pushes a deleted repayment's read-only details from Deleted Expenses, with Restore above what its details showed, and neither Edit nor Repayment actions", async () => {
  await startWithDeleted();
  await showDeletedExpenses('Brisbane');

  await openDeletedRepayment(ROW);

  expect(selectedTab()).toBe('Groups');
  expect(navigationBarTitles(tab('Groups'))).toEqual([
    'Groups',
    'Brisbane',
    DELETED_EXPENSES,
    REPAYMENT,
  ]);
  expect(repaymentLines('Groups')).toEqual([
    REPAYMENT_IN_DELETED,
    'Restore',
    ROW,
    '$20.00',
    'Oct 30, 2026',
    'Group',
    'Brisbane',
  ]);
  expect(repaymentRestore()).toBeEnabled();
  expect(repaymentBarItems('Groups')).toEqual([]);
  expect(repaymentEdit('Groups')).toBeUndefined();
  expect(hasRepaymentActions('Groups')).toBe(false);
});

test('[LEDGER-380.1] pushes one read-only details when a repayment row on Deleted Expenses is pressed twice, and goes back to Deleted Expenses', async () => {
  await startWithDeleted();
  await showDeletedExpenses('Brisbane');
  await expectDeleted([ROW]);
  const [row] = deletedRepaymentRows();

  await fireEvent.press(row);
  await fireEvent.press(row);
  await settle();

  await waitFor(() => expect(repaymentBars('Groups')).toHaveLength(1));
  await goBackFrom(REPAYMENT);
  expect(navigationBarTitles(tab('Groups'))).toEqual([
    'Groups',
    'Brisbane',
    DELETED_EXPENSES,
  ]);
});

test('[LEDGER-380.1] never shows Repayment not found. while the read-only details read the repayment', async () => {
  await startWithDeleted();
  await showDeletedExpenses('Brisbane');
  await expectDeleted([ROW]);
  const reads = holdReads();

  await fireEvent.press(deletedRepaymentRows()[0]);
  await settle();

  await waitFor(() => expect(repaymentBars('Groups')).toHaveLength(1));
  expect(screen.queryByText(REPAYMENT_NOT_FOUND)).toBeNull();
  await reads.release();
  await waitFor(() => expect(repaymentLines('Groups')).toContain(ROW));
  expect(screen.queryByText(REPAYMENT_NOT_FOUND)).toBeNull();
});

test("[LEDGER-380.1] [LEDGER-376.1] shows Status on the read-only details of an archived group's repayment, on the Settings tab", async () => {
  await startWithDeleted();
  await goBackFrom('Brisbane');
  await archiveGroup('Brisbane');
  await openArchivedGroups();
  await openArchivedGroup('Brisbane');
  await openDeletedExpenses('Brisbane');

  await openDeletedRepayment(ROW, 'Settings');

  expect(selectedTab()).toBe('Settings');
  expect(repaymentLines('Settings').slice(-4)).toEqual([
    'Group',
    'Brisbane',
    'Status',
    'Archived · Read-only',
  ]);
});

test('[LEDGER-380.1] shows only Repayment not found., with no Restore, once Undo takes the repayment out of the trash', async () => {
  await startWithDeleted();
  await showDeletedExpenses('Brisbane');
  await openDeletedRepayment(ROW);

  await pressUndo(NOTICE_OF);

  await waitFor(() =>
    expect(repaymentLines('Groups')).toEqual([REPAYMENT_NOT_FOUND]),
  );
});

// Restore

test("[LEDGER-381.1] [LEDGER-350.3] restores a repayment from its read-only details without asking, back on the group's screen and in its amounts", async () => {
  await startWithDeleted();
  await showDeletedExpenses('Brisbane');
  await openDeletedRepayment(ROW);

  await pressRestoreRepayment();

  expect(alerts.shown()).toEqual([]);
  await waitFor(() => expect(repaymentBars('Groups')).toHaveLength(0));
  await waitFor(() => expect(deletedLines()).toEqual([NO_DELETED]));
  await goBackFrom(DELETED_EXPENSES);
  await waitFor(() =>
    expect(
      shownInOrder(groupLines('Brisbane'), [ROW, '$20.00', 'Repayment']),
    ).toEqual([ROW, '$20.00', 'Repayment']),
  );
  expect(repaymentRowTitles('Brisbane')).toEqual([ROW]);
  expect(balanceLines('Brisbane')).toEqual(["You're owed: $20.00"]);
});

test('[LEDGER-381.1] [LEDGER-350.3] puts a restored repayment back where it was saved within its day, and first under Recently Edited', async () => {
  await startWithDinner();
  afterMinutes(1);
  await repay({ from: 'Casey', to: YOU, amount: '20' });
  // Taxi is saved between the delete and the restore, so only the restore's own time
  // can put the repayment before it under Recently Edited.
  afterMinutes(2);
  await deleteRepayment('Brisbane', ROW);
  afterMinutes(3);
  await spend('Taxi', YOU, { amount: '25.00' });
  afterMinutes(4);

  await restoreRepayment('Brisbane', ROW);

  const order = () => orderOf(groupLines('Brisbane'), ['Dinner', 'Taxi']);
  await waitFor(() => expect(order()).toEqual(['Taxi', ROW, 'Dinner']));
  await chooseSort(brisbane(), 'Recently Edited');
  await waitFor(() => expect(order()).toEqual([ROW, 'Taxi', 'Dinner']));
});

test('[LEDGER-381.1] restores once and goes back once when Restore is pressed again before it is saved', async () => {
  await startWithDeleted();
  await showDeletedExpenses('Brisbane');
  await openDeletedRepayment(ROW);
  const writes = holdWrites();

  await pressRestoreRepayment();
  await pressRestoreRepayment();
  expect(repaymentBars('Groups')).toHaveLength(1);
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
  expect(alerts.shown()).toEqual([]);
  await goBackFrom(DELETED_EXPENSES);
  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([ROW]));
  expect(balanceLines('Brisbane')).toEqual(["You're owed: $20.00"]);
  expect(await storedRepayments(file)).toHaveLength(1);
});

test.each(EACH_WAY_BACK)(
  '[LEDGER-381.1] [LEDGER-378.1] brings a repayment that was edited back from %s as edited, with the same ID',
  async (way) => {
    await startWithCaseysRepayment();
    const [before] = await storedRepayments(file);
    await editRepayment('Brisbane', ROW, { amount: '15' });
    await goBackFrom(REPAYMENT);
    await deleteRepayment('Brisbane', ROW);
    await waitFor(() =>
      expect(balanceLines('Brisbane')).toEqual(["You're owed: $40.00"]),
    );

    await WAYS_BACK[way]();

    await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([ROW]));
    expect(linesIn(repaymentRowOn('Brisbane', ROW))).toEqual([
      ROW,
      '$15.00',
      'Repayment',
    ]);
    expect(balanceLines('Brisbane')).toEqual(["You're owed: $25.00"]);
    expect(await storedRepayments(file)).toMatchObject([
      { ...repaymentFields(before), amountMinor: 1500 },
    ]);
  },
);

test.each(EACH_WAY_BACK)(
  "[LEDGER-381.1] moves the group screen to the month of a repayment restored from %s when its date is outside the screen's period",
  async (way) => {
    await startWithDinner();
    await repay({ from: 'Casey', to: YOU, amount: '20', date: '2026-09-30' });
    await deleteRepayment('Brisbane', ROW);
    await choosePeriod('Brisbane', 'This Month');
    await waitFor(() => expect(periodName(brisbane())).toBe('October 2026'));

    await WAYS_BACK[way]();

    await waitFor(() => expect(periodName(brisbane())).toBe('September 2026'));
    expect(repaymentRowTitles('Brisbane')).toEqual([ROW]);
  },
);

test('[LEDGER-381.1] removes the filters of the group screen when a repayment is restored', async () => {
  await startWithCaseysRepayment();
  await spend('Taxi', 'Casey', { amount: '25.00' });
  await deleteRepayment('Brisbane', ROW);
  await choose('Brisbane', 'Paid by', 'Casey');
  await waitFor(() => expect(groupCardTitles('Brisbane')).toEqual(['Taxi']));

  await restoreRepayment('Brisbane', ROW);

  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([ROW]));
  expect(capsuleRow(brisbane())).toBeUndefined();
  expect(groupCardTitles('Brisbane')).toEqual(['Taxi', 'Dinner']);
});

test("[LEDGER-381.1] restores an archived group's repayment from its Deleted Expenses without asking, back on the archived group's screen", async () => {
  await startWithDeleted();
  await goBackFrom('Brisbane');
  await archiveGroup('Brisbane');
  await openArchivedGroups();
  await openArchivedGroup('Brisbane');
  await openDeletedExpenses('Brisbane');
  await openDeletedRepayment(ROW, 'Settings');

  await pressRestoreRepayment('Settings');

  expect(alerts.shown()).toEqual([]);
  await waitFor(() => expect(deletedLines()).toEqual([NO_DELETED]));
  await goBackFrom(DELETED_EXPENSES);
  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([ROW]));
});

// When the trash cannot be changed

test('[LEDGER-382.2] says Unable to Update Trash and keeps the details open when a Delete cannot be saved, then deletes on the next try', async () => {
  await startWithCaseysRepayment();
  await openRepayment('Brisbane', ROW);
  failWrites();

  await chooseRepaymentAction('Groups', 'Delete');

  await waitFor(() => expect(alerts.shown()).toEqual([TRASH_FAILED]));
  expect(repaymentBars('Groups')).toHaveLength(1);
  expect(repaymentLines('Groups')).toContain(ROW);
  expect(noticeShown()).toBe(false);
  // The details cover the group's screen, so its lines are read, not its rows.
  expect(groupLines('Brisbane')).toContain(ROW);
  expect(balanceLines('Brisbane')).toEqual(["You're owed: $20.00"]);

  allowWrites();
  await chooseRepaymentAction('Groups', 'Delete');

  await waitFor(() => expect(repaymentBars('Groups')).toHaveLength(0));
  await waitFor(() => expect(repaymentRowsOn('Brisbane')).toHaveLength(0));
  expect(noticeShown()).toBe(true);
});

test('[LEDGER-382.2] says Unable to Update Trash and keeps the notice when an Undo cannot be saved', async () => {
  await startWithDeleted();
  await waitFor(() => expect(undoButton(NOTICE_OF)).not.toBeNull());
  failWrites();

  await pressUndo(NOTICE_OF);

  await waitFor(() => expect(alerts.shown()).toEqual([TRASH_FAILED]));
  expect(undoButton(NOTICE_OF)).not.toBeNull();
  expect(repaymentRowsOn('Brisbane')).toHaveLength(0);
  expect(balanceLines('Brisbane')).toEqual(["You're owed: $40.00"]);
});

test('[LEDGER-382.2] [LEDGER-391.3] restores the repayment when Undo is pressed again after an Undo that could not be saved, once writes work', async () => {
  await startWithDeleted();
  await waitFor(() => expect(undoButton(NOTICE_OF)).not.toBeNull());
  failWrites();
  await pressUndo(NOTICE_OF);
  await waitFor(() => expect(alerts.shown()).toEqual([TRASH_FAILED]));
  allowWrites();

  // The first press is over; this one is a new Undo.
  await pressUndo(NOTICE_OF);

  await waitFor(() => expect(noticeShown()).toBe(false));
  expect(alerts.shown()).toEqual([TRASH_FAILED]);
  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([ROW]));
  expect(balanceLines('Brisbane')).toEqual(["You're owed: $20.00"]);
});

test('[LEDGER-382.2] says Unable to Update Trash and keeps the read-only details open when a Restore cannot be saved', async () => {
  await startWithDeleted();
  await showDeletedExpenses('Brisbane');
  await openDeletedRepayment(ROW);
  failWrites();

  await pressRestoreRepayment();

  await waitFor(() => expect(alerts.shown()).toEqual([TRASH_FAILED]));
  expect(repaymentBars('Groups')).toHaveLength(1);
  expect(repaymentLines('Groups')).toContain(REPAYMENT_IN_DELETED);
  allowWrites();
  await goBackFrom(REPAYMENT);
  await expectDeleted([ROW]);
});

// The group's amounts

test("[GROUPS-75.3] [GROUPS-71.3] leaves a deleted repayment out of your net balance, Balances and the group's card", async () => {
  await startWithCaseysRepayment();
  expect(balanceLines('Brisbane')).toEqual(["You're owed: $20.00"]);

  await deleteRepayment('Brisbane', ROW);

  await waitFor(() =>
    expect(balanceLines('Brisbane')).toEqual(["You're owed: $40.00"]),
  );
  expect(await brisbaneBalances()).toEqual([
    YOU,
    'Is Owed $40.00',
    'Paid $60.00 · Share $20.00',
    'Casey',
    'Owes $20.00',
    'Paid $0.00 · Share $20.00',
    'Blake',
    'Owes $20.00',
    'Paid $0.00 · Share $20.00',
  ]);
  await closeBalances();
  await goBackFrom('Brisbane');
  await waitFor(() =>
    expect(groupRootCardLines('Brisbane').slice(-2)).toEqual([
      'Your share: $20.00',
      "You're owed: $40.00",
    ]),
  );
});

test.each(EACH_WAY_BACK)(
  '[GROUPS-75.3] counts a repayment again once it is restored from %s',
  async (way) => {
    await startWithDeleted();
    await waitFor(() =>
      expect(balanceLines('Brisbane')).toEqual(["You're owed: $40.00"]),
    );

    await WAYS_BACK[way]();

    await waitFor(() =>
      expect(balanceLines('Brisbane')).toEqual(["You're owed: $20.00"]),
    );
    expect(await brisbaneBalances()).toEqual([
      YOU,
      'Is Owed $20.00',
      'Paid $60.00 · Share $20.00',
      'Repaid $0.00 · Received $20.00',
      'Casey',
      'Settled up',
      'Paid $0.00 · Share $20.00',
      'Repaid $20.00 · Received $0.00',
      'Blake',
      'Owes $20.00',
      'Paid $0.00 · Share $20.00',
    ]);
  },
);

test('[GROUPS-75.3] keeps counting the repayment that is left when another is deleted', async () => {
  await startWithCaseysRepayment();
  await repay({ from: 'Blake', to: YOU, amount: '5' });

  await deleteRepayment('Brisbane', ROW);

  await waitFor(() =>
    expect(balanceLines('Brisbane')).toEqual(["You're owed: $35.00"]),
  );
  expect(await brisbaneBalances()).toEqual([
    YOU,
    'Is Owed $35.00',
    'Paid $60.00 · Share $20.00',
    'Repaid $0.00 · Received $5.00',
    'Casey',
    'Owes $20.00',
    'Paid $0.00 · Share $20.00',
    'Blake',
    'Owes $15.00',
    'Paid $0.00 · Share $20.00',
    'Repaid $5.00 · Received $0.00',
  ]);
});

test('[GROUPS-75.3] [GROUPS-181.1] stops saying Everyone is settled up once one of the repayments that settled the group is deleted', async () => {
  await startWithCaseysRepayment();
  await repay({ from: 'Blake', to: YOU, amount: '20' });
  await openBalances('Brisbane');
  expect(allBalancesLines()).toContain(EVERYONE_SETTLED);
  await closeBalances();

  await deleteRepayment('Brisbane', 'Blake paid you');

  await openBalances('Brisbane');
  expect(allBalancesLines()).not.toContain(EVERYONE_SETTLED);
  expect(balancesLines().slice(-3)).toEqual([
    'Blake',
    'Owes $20.00',
    'Paid $0.00 · Share $20.00',
  ]);
});

test("[GROUPS-75.3] [GROUPS-73.4] drops a currency that only a deleted repayment uses from Balances and the group's card", async () => {
  await startWithDinner();
  await addSushi();
  await repay({ to: 'Casey', currency: 'JPY', amount: '1500' });
  await deleteFromGroup('Brisbane', 'Sushi');

  await deleteRepayment('Brisbane', 'You paid Casey');

  const lines = await brisbaneBalances();
  expect(lines).not.toContain('JPY');
  expect(lines).not.toContain('USD');
  expect(lines.filter((line) => line.includes('¥'))).toEqual([]);
  expect(lines.slice(0, 3)).toEqual([
    YOU,
    'Is Owed $40.00',
    'Paid $60.00 · Share $20.00',
  ]);
  await closeBalances();
  await goBackFrom('Brisbane');
  await waitFor(() =>
    expect(groupRootCardLines('Brisbane').slice(-2)).toEqual([
      'Your share: $20.00',
      "You're owed: $40.00",
    ]),
  );
});

test('[GROUPS-75.3] [GROUPS-71.3] lists no former member whom only a deleted repayment names in Balances', async () => {
  await startWithGroups(BRISBANE);
  await spend('Coffee', YOU, { amount: '20.00', sharers: [YOU] });
  await repay({ from: 'Blake', to: 'Casey', amount: '5' });
  await goBackFrom('Brisbane');
  await removeFromGroup('Brisbane', 'Blake');

  await deleteRepayment('Brisbane', 'Blake paid Casey');

  expect(await brisbaneBalances()).toEqual([
    YOU,
    'Settled up',
    'Paid $20.00 · Share $20.00',
    'Casey',
    'Settled up',
    'Paid $0.00 · Share $0.00',
  ]);
});

test("[GROUPS-75.3] [GROUPS-68.10] [GROUPS-73.4] shows no period row, total or net balance, and No spending yet on the card, once the group's expense and repayment are both in the trash", async () => {
  await startWithCaseysRepayment();
  await deleteFromGroup('Brisbane', 'Dinner');

  await deleteRepayment('Brisbane', ROW);

  await waitFor(() => expect(repaymentRowsOn('Brisbane')).toHaveLength(0));
  expect(periodName(brisbane())).toBeUndefined();
  expect(groupTotals('Brisbane')).toEqual([]);
  expect(balanceLines('Brisbane')).toEqual([]);
  expect(groupLines('Brisbane')).toContain(NO_EXPENSES);
  await goBackFrom('Brisbane');
  await waitFor(() =>
    expect(groupRootCardLines('Brisbane')).toContain(NO_SPENDING),
  );
});

test('[GROUPS-68.10] shows the period row and — again once the repayment of a group with no expense is restored', async () => {
  await startWithCaseysRepayment();
  await deleteFromGroup('Brisbane', 'Dinner');
  await deleteRepayment('Brisbane', ROW);
  await waitFor(() => expect(repaymentRowsOn('Brisbane')).toHaveLength(0));

  await pressUndo(NOTICE_OF);

  await waitFor(() => expect(periodName(brisbane())).toBe('Group Total'));
  expect(totalLines(brisbane())).toEqual(['—']);
});

test('[GROUPS-69.6] takes a deleted repayment out of your net balance, and counts it again once it is restored', async () => {
  await startWithDinner('Casey');
  await repay({ to: 'Casey', amount: '5' });
  await waitFor(() =>
    expect(balanceLines('Brisbane')).toEqual(['You owe: $15.00']),
  );

  await deleteRepayment('Brisbane', 'You paid Casey');
  await waitFor(() =>
    expect(balanceLines('Brisbane')).toEqual(['You owe: $20.00']),
  );
  await pressUndo(NOTICE_OF);

  await waitFor(() =>
    expect(balanceLines('Brisbane')).toEqual(['You owe: $15.00']),
  );
});

test('[GROUPS-71.3] shows no Repaid line for anyone once the only repayment is deleted, and the nets still add up to 0', async () => {
  await startWithDinner();
  await spend('Taxi', YOU, { amount: '20.00', sharers: ['Casey', 'Blake'] });
  await spend('Tickets', YOU, { amount: '20.00', sharers: ['Blake'] });
  await repay({ from: 'Casey', to: YOU, amount: '10' });

  await deleteRepayment('Brisbane', ROW);

  // +80.00, -30.00 and -50.00: the nets of the three expenses alone.
  expect(await brisbaneBalances()).toEqual([
    YOU,
    'Is Owed $80.00',
    'Paid $100.00 · Share $20.00',
    'Casey',
    'Owes $30.00',
    'Paid $0.00 · Share $30.00',
    'Blake',
    'Owes $50.00',
    'Paid $0.00 · Share $50.00',
  ]);
});

test("[GROUPS-73.4] shows what you owe on the group's card again once the repayment that settled it is deleted", async () => {
  await startWithDinner('Casey');
  await repay({ to: 'Casey', amount: '20' });
  await goBackFrom('Brisbane');
  await waitFor(() =>
    expect(groupRootCardLines('Brisbane').slice(-2)).toEqual([
      'Your share: $20.00',
      'Settled up',
    ]),
  );

  await deleteRepayment('Brisbane', 'You paid Casey');
  await goBackFrom('Brisbane');

  await waitFor(() =>
    expect(groupRootCardLines('Brisbane').slice(-2)).toEqual([
      'Your share: $20.00',
      'You owe: $20.00',
    ]),
  );
});

// New Repayment's lists

test('[LEDGER-341.2] leaves a former member whom only a deleted repayment names out of From and To, until it is restored', async () => {
  await startWithGroups(BRISBANE);
  // Coffee is Taylor's alone, so nothing but the repayment names Blake.
  await spend('Coffee', YOU, { amount: '20.00', sharers: [YOU] });
  await repay({ from: 'Blake', to: 'Casey', amount: '5' });
  await goBackFrom('Brisbane');
  await removeFromGroup('Brisbane', 'Blake');
  await deleteRepayment('Brisbane', 'Blake paid Casey');
  const names = (row: 'From' | 'To') =>
    repaymentListOptions(row).map(([name]) => name);

  await openNewRepayment('Brisbane');
  expect(names('From')).toEqual([YOU, 'Casey']);
  expect(names('To')).toEqual([YOU, 'Casey']);
  await pressInRepayment('Cancel');
  await expectRepaymentFormClosed();
  await closeBalances();
  await restoreRepayment('Brisbane', 'Blake paid Casey');

  await openNewRepayment('Brisbane');
  expect(names('From')).toEqual([YOU, 'Casey', 'Blake']);
  expect(names('To')).toEqual([YOU, 'Casey', 'Blake']);
});

test('[LEDGER-342.2] offers no currency that only a deleted repayment uses, until it is restored', async () => {
  await startWithDinner();
  await addSushi();
  await repay({ to: 'Casey', currency: 'JPY', amount: '1500' });
  await deleteFromGroup('Brisbane', 'Sushi');
  await deleteRepayment('Brisbane', 'You paid Casey');

  await openNewRepayment('Brisbane');
  expect(repaymentRows()).toEqual(['From, Taylor (You)', 'To, not selected']);
  expect(repaymentCurrency()).toBe('USD');
  await pressInRepayment('Cancel');
  await expectRepaymentFormClosed();
  await closeBalances();
  await restoreRepayment('Brisbane', 'You paid Casey');

  await openNewRepayment('Brisbane');
  expect(repaymentListOptions('Currency').map(([name]) => name)).toEqual([
    'JPY',
    'USD',
  ]);
});
