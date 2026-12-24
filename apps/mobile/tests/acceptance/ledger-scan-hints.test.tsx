import { Alert } from 'react-native';
import { act, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import {
  allowWrites,
  alertsShown,
  close,
  exportData,
  failWrites,
  fromBeforeScanHints,
  importFile,
  newPhone,
  pressAlertButton,
  removePhones,
  resetPhones,
  startOn,
  writeData,
  type Phone,
} from './backup-app';
import {
  elementsAt,
  holdAddButton,
  liftFromAddButton,
  runAddButtonAction,
  touchAddButton,
  chooseOnAddButton,
} from './add-button-app';
import { showGroup } from './group-balances-app';
import { goBackFrom, openGroup } from './group-details-app';
import {
  addExpenseButton,
  expectForm,
  expectFormClosed,
  fillForm,
  formCount,
  formTitle,
  openNewExpense,
  press,
  resetPhone,
  setAppLanguage,
  setRegionCurrency,
} from './ledger-expense-app';
import { groupAddButton } from './ledger-group-expense-app';
import { setShortcut } from './ledger-list-period-app';
import {
  FILE,
  NO_TOTAL,
  PHOTO,
  SCAN,
  opened,
  scanButton,
  scanEnds,
  setScanning,
} from './ledger-scan-app';
import { actionLabels, wait } from './ledger-trash-app';
import {
  hold,
  letAllGo,
  onAndroid,
  resetScanner,
  userChooses,
} from './receipt-scanner-stand-in';
import {
  PLUS_HINT,
  SCAN_HINT,
  closeHint,
  comesToRest,
  hints,
  pressBesideHint,
} from './scan-hint-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { push, tapTab } from './shell-tabs-app';

// The hints that + and the scan button can be held (LEDGER-670.1 to LEDGER-673.1): when each one
// shows, that it does so once, and what ends it. Android's own are in
// ledger-scan-hints-android.test.tsx.
//
// Runs on iOS, on phones of backup-app, which the tests can export from and import into, in Taipei on
// 2026-11-18, in a region whose currency is USD unless a test says otherwise.

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('./receipt-scanner-stand-in'),
);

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
  resetScanner();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
});

afterEach(async () => {
  letAllGo();
  await settle();
  jest.restoreAllMocks();
  await removePhones();
});

/** Starts the app on the Expenses tab, with the group Brisbane. */
async function start(on = phone) {
  const app = await startOn(on, { url: '/' });
  await comesToRest();
  return app;
}
const writeBrisbane = () =>
  writeData(phone, { name: 'Taylor', groups: [{ name: 'Brisbane' }] });

/** Turns the setting on in Settings, and stays there: no + has been seen with it on. */
async function turnOnInSettings() {
  await tapTab('Settings');
  await setShortcut('Scan Receipts', true);
}

/** A phone on which the setting was turned on, and the app closed in Settings. */
async function turnOnAndClose() {
  const app = await start();
  await turnOnInSettings();
  await close(app);
}

/** Turns the setting on, goes to the Expenses tab, and sees the hint of its + button. */
async function seePlusHint() {
  await turnOnInSettings();
  await tapTab('Expenses');
  await comesToRest();
  expect(hints()).toEqual([PLUS_HINT]);
}

/** Opens New Expense from there, and sees the hint of its scan button. */
async function seeScanHint() {
  await openNewExpense();
  await comesToRest();
  expect(hints()).toEqual([SCAN_HINT]);
}

async function closeForm() {
  await press('Cancel');
  await expectFormClosed();
  await comesToRest();
}

/** The hints that show on the Expenses tab, and on a New Expense opened from it. */
async function hintsOnBoth() {
  await tapTab('Expenses');
  await comesToRest();
  const onExpenses = hints();
  await openNewExpense();
  await comesToRest();
  const onForm = hints();
  await closeForm();
  return { onExpenses, onForm };
}
const NONE = { onExpenses: [], onForm: [] };

// When each one shows

test('[LEDGER-670.1] shows + its hint the first time that it offers to scan, and Add group none', async () => {
  await writeBrisbane();
  await start();
  expect(hints()).toEqual([]);

  await turnOnInSettings();
  await comesToRest();
  expect(hints()).toEqual([]);
  await tapTab('Groups');
  await comesToRest();
  expect(hints()).toEqual([]);

  await tapTab('Expenses');
  await comesToRest();
  expect(hints()).toEqual([PLUS_HINT]);
});

test('[LEDGER-670.1] [LEDGER-672.1] shows the hint on a group’s screen when that comes first, once it has come to rest, and then not on the Expenses tab', async () => {
  await writeBrisbane();
  await start();
  await turnOnInSettings();
  await tapTab('Groups');
  await openGroup('Brisbane');
  expect(groupAddButton('Brisbane')).toBeDefined();
  expect(hints()).toEqual([]);

  await comesToRest();
  expect(hints()).toEqual([PLUS_HINT]);

  await tapTab('Expenses');
  await comesToRest();
  expect(hints()).toEqual([]);
});

test('[LEDGER-670.1] [LEDGER-671.1] shows no hint where nothing can be scanned, nor before the phone has said that it can', async () => {
  await turnOnAndClose();

  setRegionCurrency('JPY');
  let app = await start();
  expect(await hintsOnBoth()).toEqual(NONE);
  await close(app);

  setRegionCurrency('USD');
  onAndroid('ready', 27);
  app = await start();
  expect(await hintsOnBoth()).toEqual(NONE);
  await close(app);

  onAndroid('ready', 28);
  // More than one screen may ask.
  for (let asked = 0; asked < 9; asked += 1) hold('android');
  await start();
  expect(hints()).toEqual([]);
  letAllGo();
  await comesToRest();
  expect(hints()).toEqual([PLUS_HINT]);
});

test('[LEDGER-670.1] [LEDGER-671.1] shows only the form’s hint while a form covers +, and that of + once the form has closed', async () => {
  await turnOnAndClose();
  // Neither button offers anything until the phone has answered, with the form at rest over +.
  for (let asked = 0; asked < 9; asked += 1) hold('android');
  await start();
  await openNewExpense();
  await comesToRest();
  expect(hints()).toEqual([]);

  letAllGo();
  await settle();
  await wait(1000);
  await settle();
  expect(scanButton().disabled).toBe(false);
  expect(hints()).toEqual([SCAN_HINT]);

  await closeForm();
  expect(hints()).toEqual([PLUS_HINT]);
});

test('[LEDGER-671.1] shows the scan button its own hint once it can be used, also when that of + has shown', async () => {
  await start();
  await seePlusHint();

  await openNewExpense();
  expect(scanButton().disabled).toBe(true);
  expect(hints()).toEqual([]);

  await comesToRest();
  expect(scanButton().disabled).toBe(false);
  expect(hints()).toEqual([SCAN_HINT]);
});

test.each([
  ['is closed without a photo', () => userChooses(null), []],
  [
    'ends with an alert',
    () => userChooses([NO_TOTAL]),
    ['Unable to Read Total'],
  ],
] as const)(
  '[LEDGER-671.1] [LEDGER-642.1] leaves the hint to the next New Expense when a scan chosen on + starts on this one and %s',
  async (_, prepare, titles) => {
    await start();
    await seePlusHint();
    prepare();
    // The picker stays open for a while.
    const picker = hold('choose');

    await chooseOnAddButton(addExpenseButton(), PHOTO);
    await expectForm('New Expense');
    await comesToRest();
    expect(opened()).toEqual(['photos']);
    expect(hints()).toEqual([]);

    picker();
    await scanEnds();
    await comesToRest();
    expect(alertsShown().map(([title]) => title)).toEqual(titles);
    expect(hints()).toEqual([]);

    await press('Cancel');
    if (titles.length > 0) await pressAlertButton('Discard');
    await expectFormClosed();
    await openNewExpense();
    await comesToRest();
    expect(hints()).toEqual([SCAN_HINT]);
  },
);

test('[LEDGER-670.1] [LEDGER-671.1] says both in Traditional Chinese', async () => {
  await turnOnAndClose();
  setAppLanguage('zh-Hant');
  await start();
  expect(hints()).toEqual(['長按即可掃描收據。']);

  await push('/expenses/new');
  await settle();
  await comesToRest();
  expect(scanButton('掃描收據').disabled).toBe(false);
  expect(hints()).toEqual(['長按即可選擇照片或檔案。']);
});

// Once

test('[LEDGER-672.1] shows neither again after the app was closed while it showed', async () => {
  const app = await start();
  await seePlusHint();
  await close(app);

  const again = await start();
  expect(hints()).toEqual([]);
  await seeScanHint();
  await close(again);

  await start();
  expect(await hintsOnBoth()).toEqual(NONE);
});

test('[LEDGER-672.1] shows neither again once the setting was off and is on', async () => {
  await writeBrisbane();
  await start();
  await seePlusHint();
  await seeScanHint();
  await closeForm();

  await setScanning(false);
  expect(await hintsOnBoth()).toEqual(NONE);
  await setScanning(true);

  expect(await hintsOnBoth()).toEqual(NONE);
  await showGroup('Brisbane');
  await comesToRest();
  expect(hints()).toEqual([]);
});

test('[LEDGER-672.1] takes to another phone which of the two were seen', async () => {
  const app = await start();
  await seePlusHint();
  await tapTab('Settings');
  await settle();
  const { copy } = await exportData();
  await close(app);

  const other = newPhone();
  const there = await start(other);
  await tapTab('Settings');
  await settle();
  await importFile(copy);
  await comesToRest();
  expect(hints()).toEqual([]);
  await seeScanHint();
  await close(there);

  await start(other);
  expect(await hintsOnBoth()).toEqual(NONE);
});

test('[LEDGER-672.1] shows both once after an import of a file from before the hints', async () => {
  const app = await start();
  await turnOnInSettings();
  const { copy } = await exportData();
  await close(app);

  await start(newPhone());
  await tapTab('Settings');
  await settle();
  await importFile(await fromBeforeScanHints(copy));
  await comesToRest();
  expect(hints()).toEqual([PLUS_HINT]);
  await seeScanHint();
  await closeForm();
  expect(await hintsOnBoth()).toEqual(NONE);
});

test('[LEDGER-672.1] says nothing when it cannot be saved that a hint was seen, and does not show it again', async () => {
  await start();
  await turnOnInSettings();
  failWrites();
  await tapTab('Expenses');
  await comesToRest();
  expect(hints()).toEqual([PLUS_HINT]);
  await seeScanHint();
  await closeForm();

  expect(await hintsOnBoth()).toEqual(NONE);
  expect(alertsShown()).toEqual([]);
  allowWrites();
});

// What ends it

test('[LEDGER-673.1] keeps each hint for as long as the user does nothing', async () => {
  await start();
  await seePlusHint();
  await wait(60_000);
  await settle();
  expect(hints()).toEqual([PLUS_HINT]);

  await seeScanHint();
  await wait(60_000);
  await settle();
  expect(hints()).toEqual([SCAN_HINT]);
});

test.each([
  ['it is closed', closeHint],
  ['another place is pressed', pressBesideHint],
])(
  '[LEDGER-673.1] [LEDGER-672.1] ends each hint when %s, and does nothing else',
  async (_, end) => {
    await start();
    await seePlusHint();
    await end();
    expect(hints()).toEqual([]);
    expect(formTitle()).toBeUndefined();
    await comesToRest();
    expect(hints()).toEqual([]);

    await seeScanHint();
    await end();
    expect(hints()).toEqual([]);
    expect(formTitle()).toBe('New Expense');
    expect(opened()).toEqual([]);
    await fillForm({ title: 'Coffee run' });
    await comesToRest();
    expect(hints()).toEqual([]);
  },
);

test('[LEDGER-673.1] ends the hint of + when another tab is chosen', async () => {
  await writeBrisbane();
  await start();
  await seePlusHint();
  await tapTab('Settings');
  await settle();
  expect(hints()).toEqual([]);

  await tapTab('Expenses');
  await comesToRest();
  expect(hints()).toEqual([]);
});

test.each([
  [
    'a form covers it',
    () => push('/repayments/new'),
    () => act(async () => router.back()),
  ],
  [
    'its screen is left',
    () => goBackFrom('Brisbane'),
    () => openGroup('Brisbane'),
  ],
])(
  '[LEDGER-673.1] ends the hint of a group’s + when %s',
  async (_, leave, comeBack) => {
    await writeBrisbane();
    await start();
    await turnOnInSettings();
    await tapTab('Groups');
    await openGroup('Brisbane');
    await comesToRest();
    expect(hints()).toEqual([PLUS_HINT]);

    await leave();
    await settle();
    expect(hints()).toEqual([]);

    await comeBack();
    await comesToRest();
    expect(groupAddButton('Brisbane')).toBeDefined();
    expect(hints()).toEqual([]);
  },
);

// The button beside its hint

// A finger on the button closes the hint as it goes down. A screen reader's double tap has no finger.
test.each([
  ['the first tap', pressBesideHint],
  ['a screen reader’s first double tap', async () => {}],
])(
  '[LEDGER-673.1] [LEDGER-641.1] [LEDGER-11.1] opens one form with %s on + beside its hint',
  async (_, fingerDown) => {
    await start();
    await seePlusHint();
    const button = addExpenseButton();
    expect(elementsAt(button)).toEqual(['Add expense']);

    await fingerDown();
    await touchAddButton(button);
    await liftFromAddButton(button);
    await expectForm('New Expense');
    expect(formCount()).toBe(1);
    expect(hints()).toEqual([]);
  },
);

test('[LEDGER-673.1] [LEDGER-641.1] offers the three ways when + is held beside its hint, and to a screen reader', async () => {
  await start();
  await seePlusHint();
  expect(actionLabels(addExpenseButton())).toEqual([SCAN, PHOTO, FILE]);

  await pressBesideHint();
  expect(await holdAddButton(addExpenseButton())).toEqual([SCAN, PHOTO, FILE]);
  expect(formTitle()).toBeUndefined();
  expect(hints()).toEqual([]);
});

test('[LEDGER-673.1] [LEDGER-642.1] scans from an action of + that a screen reader runs beside its hint', async () => {
  await start();
  await seePlusHint();
  userChooses(null);

  await runAddButtonAction(addExpenseButton(), PHOTO);
  await expectForm('New Expense');
  await comesToRest();
  expect(opened()).toEqual(['photos']);
  expect(hints()).toEqual([]);
});

test.each([
  ['a tap', () => scanButton().tap(), 'camera'],
  ['a photo chosen on it', () => scanButton().choose(PHOTO), 'photos'],
])(
  '[LEDGER-673.1] [LEDGER-576.1] [LEDGER-577.1] starts the scan with %s beside its hint, and ends the hint',
  async (_, use, source) => {
    await start();
    await seePlusHint();
    await seeScanHint();
    expect(await scanButton().hold()).toEqual([PHOTO, FILE]);
    userChooses(null);

    await use();
    expect(opened()).toEqual([source]);
    expect(hints()).toEqual([]);
    await scanEnds();
    await comesToRest();
    expect(hints()).toEqual([]);
    expect(screen.queryByLabelText('Expense title')).not.toBeNull();
  },
);
