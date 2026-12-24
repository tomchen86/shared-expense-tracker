import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { chooseOnAddButton } from '../acceptance/add-button-app';
import { showGroup } from '../acceptance/group-balances-app';
import {
  addExpenseButton,
  expectForm,
  expectFormClosed,
  formCount,
  press,
  resetPhone,
  startExpenses,
  watchAlerts,
} from '../acceptance/ledger-expense-app';
import {
  allowReads,
  failReads,
  holdReads,
  phoneDatabaseWithReads,
} from '../acceptance/ledger-expense-list-app';
import {
  chooseWay,
  groupAddButton,
  itemTexts,
  startWithGroups,
} from '../acceptance/ledger-group-expense-app';
import {
  DELI,
  EMPTY,
  FILE,
  GROCER,
  GROCER_FILLED,
  PHOTO,
  formComesToRest,
  formShows,
  openNewExpenseAtRest,
  opened,
  scanButton,
  scanEnds,
  scanMenu,
  setScanning,
  showsReading,
  stopReading,
} from '../acceptance/ledger-scan-app';
import {
  hold,
  holdsACopy,
  letAllGo,
  resetScanner,
  userChooses,
} from '../acceptance/receipt-scanner-stand-in';
import { allowWrites, settle } from '../acceptance/shell-appearance-app';
import { push, tapTab } from '../acceptance/shell-tabs-app';
import {
  menuOver,
  swiftButtons,
  tapAddButton,
} from '../acceptance/swift-menu-app';
import type { Database } from '../../src/storage';

// What the acceptance tests of the scan button leave open: orders of events that a user meets
// seldom. Those that are Android's are in scan-on-new-expense-android.test.tsx.

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('../acceptance/receipt-scanner-stand-in'),
);

// Not virtual, as in the expense form's acceptance tests.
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

let directory: string;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-new-expense-'));
  mockOpen = async () => phoneDatabaseWithReads(path.join(directory, 'app.db'));
  allowWrites();
  allowReads();
  resetPhone();
  resetScanner();
  watchAlerts();
});

afterEach(async () => {
  letAllGo();
  await settle();
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

// A second tap can reach the app before the first one has disabled the button. It must start no
// scan of its own, and it must not take the first one out of the form's hands: the form then
// shows a scan it can still stop. Both taps run inside one act(), so that React renders neither
// before the other.
test('two taps before the button is disabled start one scan, which the form can still stop', async () => {
  await startExpenses();
  await setScanning(true);
  await openNewExpenseAtRest();
  userChooses([DELI]);
  const reading = hold('recognize 0');
  const menu = scanMenu();

  await act(async () => {
    menu!.props.onPrimaryAction();
    menu!.props.onPrimaryAction();
  });
  await settle();
  expect(opened()).toHaveLength(1);
  expect(showsReading()).toBe(true);
  expect(scanButton().disabled).toBe(true);

  await stopReading();
  expect(holdsACopy()).toBe(false);
  reading();
  await settle();
  expect(formShows()).toEqual(EMPTY);
});

// The button can be used at once after Stop Reading, while the copies are still being deleted.
test('a scan that was stopped does not end the next one once its copies are gone', async () => {
  await startExpenses();
  await setScanning(true);
  await openNewExpenseAtRest();
  userChooses([DELI]);
  hold('recognize 0');
  await scanButton().tap();
  const deleted = hold('give back');
  await stopReading();

  userChooses([GROCER]);
  await scanButton().tap();
  deleted();
  await settle();
  await scanEnds();
  expect(formShows()).toEqual(GROCER_FILLED);
});

// The form that Try Again shows is a new one, and the system does not say again that it has opened.
test.each([
  ['before its data could not be read', true],
  ['while the read error showed', false],
])(
  'a form that finished opening %s can scan after Try Again',
  async (_, before) => {
    await startExpenses();
    await setScanning(true);
    const reads = holdReads();
    await tapAddButton(addExpenseButton());
    await settle();
    if (before) await formComesToRest();
    await reads.fail();
    await settle();
    expect(screen.getByText('Unable to Load Local Data')).toBeOnTheScreen();
    if (!before) await formComesToRest();
    allowReads();

    await fireEvent.press(screen.getByRole('button', { name: 'Try Again' }));
    await expectForm('New Expense');
    await settle();
    expect(scanButton().disabled).toBe(false);
  },
);

test('a form that has not finished opening cannot scan after Try Again', async () => {
  await startExpenses();
  await setScanning(true);
  await openNewExpenseAtRest();
  await press('Cancel');
  await expectFormClosed();
  failReads();
  await tapAddButton(addExpenseButton());
  await settle();
  allowReads();

  await fireEvent.press(screen.getByRole('button', { name: 'Try Again' }));
  await expectForm('New Expense');
  await settle();
  expect(scanButton().disabled).toBe(true);
  await formComesToRest();
  expect(scanButton().disabled).toBe(false);
});

// As after the notification of a request to join, whose group has an Add expense of its own. iOS
// does not say again that the first form has opened when the second one closes.
test('a form can scan again once a second one over it has closed', async () => {
  await startExpenses();
  await setScanning(true);
  await openNewExpenseAtRest();
  await push('/expenses/new?groupId=another');
  await settle();
  expect(formCount()).toBe(2);
  expect(scanButton().disabled).toBe(true);
  await formComesToRest();
  expect(scanButton().disabled).toBe(false);

  await press('Cancel');
  await waitFor(() => expect(formCount()).toBe(1));
  expect(scanButton().disabled).toBe(false);
});

test('the items of a scan chosen on + go to the form it opened, also while a second one covers it', async () => {
  await startWithGroups({ Brisbane: ['Casey'] });
  await setScanning(true);
  await showGroup('Brisbane');
  userChooses([DELI]);
  const reading = hold('recognize 0');
  await chooseOnAddButton(groupAddButton('Brisbane')!, FILE);
  await expectForm('New Expense');
  await formComesToRest();
  await push('/expenses/new');
  await settle();
  expect(formCount()).toBe(2);

  reading();
  await settle();
  expect(formShows()).toEqual(EMPTY);

  await press('Cancel');
  await waitFor(() => expect(formCount()).toBe(1));
  await chooseWay('By item');
  expect(itemTexts()).toEqual([
    ['Soup', '6.50'],
    ['Rye Bread', '4.00'],
  ]);
});

// Both choices wait for the same read, so New Expense is not there yet when the second one is made.
test('the first of two choices on + counts also while the group’s screen reads', async () => {
  await startWithGroups({ Brisbane: [] });
  await setScanning(true);
  await showGroup('Brisbane');
  await tapTab('Expenses');
  const reads = holdReads();
  await tapTab('Groups');
  const button = groupAddButton('Brisbane')!;
  userChooses(null);

  await chooseOnAddButton(button, PHOTO);
  await chooseOnAddButton(button, FILE);
  allowReads();
  await reads.release();
  await expectForm('New Expense');
  await formComesToRest();
  await scanEnds();

  expect(formCount()).toBe(1);
  expect(opened()).toEqual(['photos']);
  await press('Cancel');
  await expectFormClosed();
  await tapTab('Expenses');
  await openNewExpenseAtRest();
  expect(opened()).toEqual(['photos']);
});

test('each way to scan has its symbol in the menu of +', async () => {
  await startExpenses();
  await setScanning(true);
  expect(
    swiftButtons(menuOver(addExpenseButton())!).map(
      ({ props }) => props.systemImage,
    ),
  ).toEqual(['doc.viewfinder', 'photo.on.rectangle', 'folder']);
});
