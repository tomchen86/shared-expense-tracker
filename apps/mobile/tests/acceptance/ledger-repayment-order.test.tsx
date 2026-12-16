import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ActionSheetIOS } from 'react-native';
import { act, waitFor } from '@testing-library/react-native';
import { setRepaymentTrashed } from '../../src/ledger/repayments';
import { addExpense, resetPhone, watchAlerts } from './ledger-expense-app';
import {
  allowReads,
  holdReads,
  phoneDatabaseWithReads,
} from './ledger-expense-list-app';
import {
  allowWrites,
  failWritesAfter,
  resetTextSize,
  settle,
} from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';
import { goBackFrom, screenOf, textsOn } from './group-details-app';
import {
  deleteFromGroup,
  groupCardTitles,
  groupLines,
  startWithGroups,
} from './ledger-group-expense-app';
import { balanceLines, showGroup } from './group-balances-app';
import { capsuleRow, choose } from './ledger-list-filter-app';
import {
  DELETED_EXPENSES,
  NO_DELETED,
  TRASH_FAILED,
  deleteByAction,
  expectDeleted,
  fakeScreenReader,
  openDeletedExpenses,
  openTrash,
  pressEmptyTrash,
  pressUndo,
  restoreFromDeleted,
  showDeletedExpenses,
  trashLines,
  undoButton,
} from './ledger-trash-app';
import {
  BRISBANE,
  REPAYMENT,
  REPAYMENT_IN_DELETED,
  REPAYMENT_NOT_FOUND,
  YOU,
  deleteRepayment,
  isRepaymentFormOpen,
  openDeletedRepayment,
  openRepayment,
  orderOf,
  pressRestoreRepayment,
  repay,
  repaymentBars,
  repaymentEdit,
  repaymentLines,
  repaymentRowTitles,
  spend,
  startWithCaseysRepayment,
  storedRepayments,
} from './ledger-repayment-app';
import type { Database } from '../../src/storage';

// Runs on iOS. Each test starts the app as the repayment trash tests do: its own phone
// database file, in Taipei on 2026-10-30, in a region whose currency is USD, with Taylor
// saved as your name and Brisbane's members Taylor, Casey and Blake, which is no shared
// ledger. These are the orders and the failed save that a wrong way of keeping a
// repayment's place, of counting the trash or of saving a restore would get wrong while
// the other repayment tests still passed: each needs one more expense, or one more write,
// than those tests have. The last two press Edit on a repayment's details before they
// have read again.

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
/** What the Undo notice of a deleted repayment calls it (LEDGER-378.1). */
const NOTICE_OF = 'repayment';

const READ_ERROR = [
  'Unable to Load Local Data',
  'Your data was not changed.',
  'Try Again',
];

let directory: string;
let file: string;
let alerts: ReturnType<typeof watchAlerts>;
/** The app's own connection to the phone database, for what a test changes behind a screen. */
let phone: Database;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-repayment-order-'));
  file = path.join(directory, 'app.db');
  mockOpen = async () => (phone = phoneDatabaseWithReads(file));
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

// A repayment's place within its day

test('[LEDGER-350.3] keeps a repayment after the nearest expense saved before it, not the earliest, once the expense saved just before it is deleted for good', async () => {
  await startWithGroups(BRISBANE);
  await spend('Dinner', YOU);
  await spend('Lunch', YOU, { amount: '30.00' });
  // A personal expense, the last one saved before the repayment.
  await tapTab('Expenses');
  await addExpense();
  await repay({ from: 'Casey', to: YOU, amount: '20' });
  await spend('Taxi', YOU, { amount: '25.00' });
  await showGroup('Brisbane');
  const order = () =>
    orderOf(groupLines('Brisbane'), ['Dinner', 'Lunch', 'Taxi']);
  await waitFor(() =>
    expect(order()).toEqual(['Taxi', ROW, 'Lunch', 'Dinner']),
  );

  await tapTab('Expenses');
  await deleteByAction('Coffee run');
  await openTrash();
  await pressEmptyTrash();
  await alerts.choose('Empty Trash');
  await waitFor(() => expect(trashLines()).toEqual([NO_DELETED]));

  await showGroup('Brisbane');
  await waitFor(() => expect(groupCardTitles('Brisbane')).toHaveLength(3));
  // Two of the group's expenses were saved before Coffee run: the repayment now follows
  // Lunch, the later of them, so it stays above Lunch and Dinner both.
  expect(order()).toEqual(['Taxi', ROW, 'Lunch', 'Dinner']);
});

// The order of Deleted Expenses

test('[LEDGER-379.1] lists an expense deleted last above a repayment deleted before it, though an expense deleted earlier was restored in between', async () => {
  await startWithCaseysRepayment();
  await spend('Lunch', YOU, { amount: '30.00' });
  await spend('Taxi', YOU, { amount: '25.00' });
  await showGroup('Brisbane');
  await deleteFromGroup('Brisbane', 'Dinner');
  await deleteFromGroup('Brisbane', 'Lunch');
  await deleteRepayment('Brisbane', ROW);
  // The repayment is now the last one moved in; of the expenses, Dinner alone is left there.
  await restoreFromDeleted('Brisbane', 'Lunch');

  await deleteFromGroup('Brisbane', 'Taxi');

  await openDeletedExpenses('Brisbane');
  await expectDeleted(['Taxi', ROW, 'Dinner']);
});

// A restore whose second write fails

/** Dinner, Taxi that Casey paid, and Casey's repayment in the trash; Brisbane's screen is filtered to what Casey paid. */
async function startDeletedBehindAFilter() {
  await startWithCaseysRepayment();
  await spend('Taxi', 'Casey', { amount: '25.00' });
  await deleteRepayment('Brisbane', ROW);
  await choose('Brisbane', 'Paid by', 'Casey');
  await waitFor(() => expect(groupCardTitles('Brisbane')).toEqual(['Taxi']));
}

test('[LEDGER-382.2] [LEDGER-381.1] leaves the repayment in the trash, the filter in place and the amounts as they were when a Restore saves its first write and fails on the next', async () => {
  await startDeletedBehindAFilter();
  const net = balanceLines('Brisbane');
  await showDeletedExpenses('Brisbane');
  await openDeletedRepayment(ROW);
  // The restore itself is written; taking the filter away, in the same save, is not.
  failWritesAfter(1);

  await pressRestoreRepayment();

  await waitFor(() => expect(alerts.shown()).toEqual([TRASH_FAILED]));
  expect(repaymentBars('Groups')).toHaveLength(1);
  expect(repaymentLines('Groups')).toContain(REPAYMENT_IN_DELETED);
  allowWrites();
  await goBackFrom(REPAYMENT);
  await expectDeleted([ROW]);
  await goBackFrom(DELETED_EXPENSES);
  expect(capsuleRow(screenOf('Brisbane'))).toBeDefined();
  expect(groupCardTitles('Brisbane')).toEqual(['Taxi']);
  expect(balanceLines('Brisbane')).toEqual(net);
  // With the filter taken away by hand, the repayment is still not on the screen.
  await choose('Brisbane', 'Paid by', 'Casey');
  await waitFor(() =>
    expect(groupCardTitles('Brisbane')).toEqual(['Taxi', 'Dinner']),
  );
  expect(repaymentRowTitles('Brisbane')).toEqual([]);
});

test('[LEDGER-382.2] [LEDGER-378.1] leaves the repayment in the trash and the amounts as they were when an Undo saves its first write and fails on the next', async () => {
  // Behind a filter, as the Restore above: the Undo's next write takes the filter away.
  await startDeletedBehindAFilter();
  await waitFor(() => expect(undoButton(NOTICE_OF)).not.toBeNull());
  const net = balanceLines('Brisbane');
  failWritesAfter(1);

  await pressUndo(NOTICE_OF);

  await waitFor(() => expect(alerts.shown()).toEqual([TRASH_FAILED]));
  expect(undoButton(NOTICE_OF)).not.toBeNull();
  allowWrites();
  expect(capsuleRow(screenOf('Brisbane'))).toBeDefined();
  expect(groupCardTitles('Brisbane')).toEqual(['Taxi']);
  expect(balanceLines('Brisbane')).toEqual(net);
  // With the filter taken away by hand, the repayment is still not on the screen.
  await choose('Brisbane', 'Paid by', 'Casey');
  await waitFor(() =>
    expect(groupCardTitles('Brisbane')).toEqual(['Taxi', 'Dinner']),
  );
  expect(repaymentRowTitles('Brisbane')).toEqual([]);
  await openDeletedExpenses('Brisbane');
  await expectDeleted([ROW]);
});

// Edit pressed before the details have read again

test('[SHELL-64.1] opens no Edit Repayment from details pressed before they read that the repayment moved to the trash', async () => {
  await startWithCaseysRepayment();
  const [{ id }] = await storedRepayments(file);
  await openRepayment('Brisbane', ROW);
  // Held before the move: the details read again as soon as it is saved.
  const reads = holdReads();
  await act(async () => {
    await setRepaymentTrashed(phone, id, true);
  });
  expect(repaymentLines('Groups')).toContain(ROW);

  await repaymentEdit('Groups')!.press();
  await settle();
  await reads.release();
  await settle();

  expect(isRepaymentFormOpen()).toBe(false);
  await waitFor(() =>
    expect(repaymentLines('Groups')).toEqual([REPAYMENT_NOT_FOUND]),
  );
  expect(alerts.shown()).toEqual([]);
});

test('[SHELL-64.1] [SHELL-60.1] opens no Edit Repayment and shows the read error when the read that Edit waits for fails', async () => {
  await startWithCaseysRepayment();
  await openRepayment('Brisbane', ROW);
  const reads = holdReads();

  await repaymentEdit('Groups')!.press();
  await settle();
  await reads.fail();
  await settle();

  expect(isRepaymentFormOpen()).toBe(false);
  await waitFor(() => expect(textsOn(REPAYMENT)).toEqual(READ_ERROR));
  expect(alerts.shown()).toEqual([]);
});
