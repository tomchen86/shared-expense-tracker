import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { act, screen } from '@testing-library/react-native';
import type { Database } from '../../src/storage';
import {
  chooseOnAddButton,
  elementsAt,
  holdAddButton,
  runAddButtonAction,
} from './add-button-app';
import {
  dismissListDialog,
  listDialog,
  listDialogButtons,
  listDialogTitle,
  pressInListDialog,
} from './android-dialog-app';
import { showGroup } from './group-balances-app';
import {
  addExpenseButton,
  expectForm,
  expectFormClosed,
  formCount,
  formTitle,
  pressBack,
  resetPhone,
  restart,
  setAppLanguage,
  startExpenses,
  watchAlerts,
} from './ledger-expense-app';
import {
  allowReads,
  holdReads,
  phoneDatabaseWithReads,
} from './ledger-expense-list-app';
import {
  groupAddButton,
  rowValue,
  startWithGroups,
} from './ledger-group-expense-app';
import { leaveAndComeBack } from './ledger-list-period-app';
import {
  DELI,
  DELI_FILLED,
  EMPTY,
  FILE,
  PHOTO,
  SCAN,
  formComesToRest,
  formShows,
  openNewExpenseAtRest,
  opened,
  scanEnds,
  setScanning,
} from './ledger-scan-app';
import { actionLabels } from './ledger-trash-app';
import {
  letAllGo,
  onAndroid,
  resetScanner,
  userChooses,
} from './receipt-scanner-stand-in';
import { allowWrites, settle } from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';
import { tapAddButton } from './swift-menu-app';

// Scanning from Android's + button (LEDGER-640.1 to LEDGER-644.1): the app's own list dialog on a
// long press, TalkBack's actions, and the scan that starts on the form. The rest of these rules is
// tested on iOS.
//
// Runs on Android only, in Taipei on 2026-10-30, in a region whose currency is USD.

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('./receipt-scanner-stand-in'),
);

// Not virtual, as in the iOS file.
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

// Material Symbols drawn as images come from the symbol font on the phone. Here
// each image is named after its symbol instead, as in the tab bar's tests.
jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

let directory: string;
let alerts: ReturnType<typeof watchAlerts>;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-add-android-'));
  const file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabaseWithReads(file);
  allowWrites();
  allowReads();
  resetPhone();
  resetScanner();
  onAndroid('ready');
  alerts = watchAlerts();
});

afterEach(async () => {
  letAllGo();
  await settle();
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

const WAYS = [SCAN, PHOTO, FILE];
const SOURCES = [
  [SCAN, 'camera'],
  [PHOTO, 'photos'],
  [FILE, 'files'],
] as const;

async function startScanning() {
  const app = await startExpenses();
  await setScanning(true);
  return app;
}

/** A long press ends as a tap: the form opens, and no dialog does. */
async function expectOnlyTheForm() {
  expect(actionLabels(addExpenseButton())).toEqual([]);
  expect(await holdAddButton(addExpenseButton())).toEqual([]);
  expect(listDialog()).toBeUndefined();
  await expectForm('New Expense');
  await pressBack();
  await expectFormClosed();
}

test('[LEDGER-640.1] [LEDGER-641.1] opens a list dialog with the three ways while the setting is on, and the form at the end of a long press while it is off', async () => {
  await startExpenses();
  await expectOnlyTheForm();

  await setScanning(true);
  for (const leave of [() => pressInListDialog('Cancel'), dismissListDialog]) {
    expect(await holdAddButton(addExpenseButton())).toEqual(WAYS);
    expect(listDialogTitle()).toBe('Add expense');
    expect(listDialogButtons()).toEqual([...WAYS, 'Cancel']);
    expect(formTitle()).toBeUndefined();
    await leave();
    await settle();
    expect(listDialog()).toBeUndefined();
    expect(formTitle()).toBeUndefined();
  }
  expect(opened()).toEqual([]);

  await setScanning(false);
  await expectOnlyTheForm();
});

test('[LEDGER-640.1] offers nothing on Android 8.1', async () => {
  const app = await startScanning();
  expect(await holdAddButton(addExpenseButton())).toEqual(WAYS);
  await pressInListDialog('Cancel');

  onAndroid('ready', 27);
  await restart(app);
  await expectOnlyTheForm();
});

test('[LEDGER-641.1] names the dialog and the three ways in Traditional Chinese', async () => {
  await startScanning();
  await leaveAndComeBack(() => setAppLanguage('zh-Hant'));

  const button = screen.getByRole('button', { name: '新增支出' });
  // The three rows, and Cancel last.
  expect(await holdAddButton(button)).toEqual([
    '掃描收據',
    '選擇照片',
    '選擇檔案',
    '取消',
  ]);
  expect(listDialogTitle()).toBe('新增支出');
});

test('[LEDGER-641.1] [LEDGER-643.1] [LEDGER-11.1] opens the form on a tap, without the dialog and without a scan', async () => {
  await startScanning();
  expect(await holdAddButton(addExpenseButton())).toEqual(WAYS);
  await pressInListDialog('Cancel');

  await openNewExpenseAtRest();

  expect(listDialog()).toBeUndefined();
  expect(formCount()).toBe(1);
  expect(opened()).toEqual([]);
});

test.each(SOURCES)(
  '[LEDGER-642.1] opens New Expense for %s, and its picker once the form has come to rest',
  async (way, source) => {
    await startScanning();
    userChooses(null);

    await chooseOnAddButton(addExpenseButton(), way);
    expect(listDialog()).toBeUndefined();
    await expectForm('New Expense');
    expect(opened()).toEqual([]);

    await formComesToRest();
    await scanEnds();
    expect(opened()).toEqual([source]);
    expect(formShows()).toEqual(EMPTY);
    expect(alerts.shown()).toEqual([]);
  },
);

test.each(SOURCES)(
  '[LEDGER-641.1] [LEDGER-642.1] has %s as an action of the button for TalkBack',
  async (way, source) => {
    await startScanning();
    expect(elementsAt(addExpenseButton())).toEqual(['Add expense']);
    expect(actionLabels(addExpenseButton())).toEqual(WAYS);
    userChooses(null);

    await runAddButtonAction(addExpenseButton(), way);
    expect(listDialog()).toBeUndefined();
    await expectForm('New Expense');
    await formComesToRest();

    expect(opened()).toEqual([source]);
  },
);

test('[LEDGER-642.1] [GROUPS-64.1] fills in a form for the group after a choice on its screen', async () => {
  await startWithGroups({ Brisbane: ['Casey'] });
  await setScanning(true);
  await showGroup('Brisbane');
  userChooses([DELI]);

  await chooseOnAddButton(groupAddButton('Brisbane')!, FILE);
  await expectForm('New Expense');
  await formComesToRest();
  await scanEnds();

  expect(opened()).toEqual(['files']);
  expect(rowValue('Group')).toBe('Brisbane');
  expect(formShows()).toEqual(DELI_FILLED);
});

test('[LEDGER-643.1] opens no camera when the form is closed with Back before it has come to rest, nor on a form opened at once after it', async () => {
  await startScanning();

  await chooseOnAddButton(addExpenseButton(), SCAN);
  await expectForm('New Expense');
  await pressBack();
  await expectFormClosed();
  expect(opened()).toEqual([]);

  await openNewExpenseAtRest();
  expect(opened()).toEqual([]);
  // Nor later, by a timer.
  await act(async () => {
    jest.advanceTimersByTime(10_000);
  });
  await settle();
  expect(opened()).toEqual([]);
});

test('[LEDGER-644.1] opens one form and still its picker when + is tapped right after a choice', async () => {
  await startWithGroups({ Brisbane: [] });
  await setScanning(true);
  await showGroup('Brisbane');
  await tapTab('Expenses');
  const reads = holdReads();
  await tapTab('Groups');
  const button = groupAddButton('Brisbane')!;
  userChooses(null);

  await chooseOnAddButton(button, PHOTO);
  await tapAddButton(button);
  allowReads();
  await reads.release();
  await expectForm('New Expense');
  await formComesToRest();

  expect(formCount()).toBe(1);
  expect(rowValue('Group')).toBe('Brisbane');
  expect(opened()).toEqual(['photos']);
});
