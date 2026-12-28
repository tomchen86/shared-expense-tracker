import { Alert } from 'react-native';
import { act } from '@testing-library/react-native';
import { router } from 'expo-router';
import {
  alertsShown,
  close,
  exportData,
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
  touchAddButton,
  chooseOnAddButton,
} from './add-button-app';
import { showGroup } from './group-balances-app';
import {
  expectClosed,
  expectOpen,
  goBackFrom,
  openGroup,
  pressOnBar,
} from './group-details-app';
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
import { listTotal } from './ledger-expense-list-app';
import { groupAddButton, rowValue } from './ledger-group-expense-app';
import { leaveAndComeBack, setShortcut } from './ledger-list-period-app';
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
  FIRST_SCAN_HINT,
  PLUS_HINT,
  SCAN_HINT,
  closeHint,
  comesToRest,
  fingerDownOnPlus,
  fingerDownOnScan,
  hints,
  pressBesideHint,
  timePasses,
} from './scan-hint-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import {
  HALF_LINK,
  TITLE as JOIN_GROUP,
  forgetLinks,
  receiveLink,
} from './sharing-invite-link-app';
import { becomesInactive, comesToForeground } from './sharing-refresh-app';
import { push, tapTab } from './shell-tabs-app';
import { hasIOS16, resetTips } from './tip-stand-in';

// The hints that + and the scan button can be held (LEDGER-670.2 to LEDGER-677.2): when each one
// shows, that it does so once, and what ends it. Android's own are in
// ledger-scan-hints-android.test.tsx, and the hints that say what can be done in
// ledger-first-hints.test.tsx: here those have shown before.
//
// Runs on iOS, on phones of backup-app, which the tests can export from and import into, in Taipei on
// 2026-11-18, in a region whose currency is USD unless a test says otherwise.

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('./receipt-scanner-stand-in'),
);

jest.mock('../../src/ui/system-tip', () =>
  jest.requireActual('./tip-stand-in'),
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

beforeEach(async () => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetScanner();
  resetTips();
  forgetLinks();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = await seenPhone();
});

/** A phone on which the hints that say what can be done have shown (LEDGER-771.2, ADR-0018). */
async function seenPhone() {
  const seen = newPhone();
  await writeData(seen, {});
  return seen;
}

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

/** iOS does not tell the screen under a form that the form has closed. */
async function closeForm() {
  await press('Cancel');
  await expectFormClosed();
  await timePasses();
}

/** The user follows an invite link; one without its end needs no network. */
async function openInvite() {
  await receiveLink(HALF_LINK);
  await expectOpen(JOIN_GROUP);
  await timePasses();
}

/** Nor does iOS tell the screen under Join Group. */
async function closeInvite() {
  await pressOnBar(JOIN_GROUP, 'Close');
  await expectClosed(JOIN_GROUP);
  await timePasses();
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

test('[LEDGER-670.2] shows + its hint the first time that it offers to scan, and Add group none', async () => {
  // Five expenses of today, and yet nothing beside their total: that hint has shown too.
  await writeData(phone, {
    name: 'Taylor',
    groups: [{ name: 'Brisbane' }],
    expenses: Array.from({ length: 5 }, () => ({
      title: 'Coffee run',
      amount: '8.75',
      date: '2026-11-18',
    })),
  });
  await start();
  expect(listTotal()).toEqual(['$43.75']);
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

test('[LEDGER-670.2] [LEDGER-672.3] shows the hint on a group’s screen when that comes first, once it has come to rest, and then not on the Expenses tab', async () => {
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

test('[LEDGER-670.2] [LEDGER-671.2] shows no hint where nothing can be scanned, nor before the phone has said that it can', async () => {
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

test('[LEDGER-670.2] [LEDGER-671.2] shows only the form’s hint while a form covers +, and that of + once the form has closed', async () => {
  await turnOnAndClose();
  // Neither button offers anything until the phone has answered, with the form at rest over +.
  for (let asked = 0; asked < 9; asked += 1) hold('android');
  await start();
  await openNewExpense();
  await comesToRest();
  expect(hints()).toEqual([]);

  letAllGo();
  await timePasses();
  expect(scanButton().disabled).toBe(false);
  expect(hints()).toEqual([SCAN_HINT]);

  await closeForm();
  expect(hints()).toEqual([PLUS_HINT]);
});

test.each([
  ['+', async () => {}, PLUS_HINT],
  [
    'the scan button',
    async () => {
      await openNewExpense();
      await comesToRest();
    },
    SCAN_HINT,
  ],
])(
  '[LEDGER-670.2] [LEDGER-671.2] keeps the hint of %s back while Join Group covers it',
  async (_, open, hint) => {
    await turnOnAndClose();
    for (let asked = 0; asked < 9; asked += 1) hold('android');
    await start();
    await open();
    await openInvite();

    letAllGo();
    await timePasses();
    expect(hints()).toEqual([]);

    await closeInvite();
    expect(hints()).toEqual([hint]);
  },
);

test('[LEDGER-671.2] shows the scan button its own hint once it can be used, also when that of + has shown', async () => {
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
  '[LEDGER-671.2] [LEDGER-642.1] leaves the hint to the next New Expense when a scan chosen on + starts on this one and %s',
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

test('[LEDGER-670.2] [LEDGER-671.2] says both in Traditional Chinese', async () => {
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

test('[LEDGER-677.2] shows neither on iOS 16, and both once the iPhone has iOS 17', async () => {
  await turnOnAndClose();
  hasIOS16(true);
  const app = await start();
  expect(await hintsOnBoth()).toEqual(NONE);
  await close(app);

  hasIOS16(false);
  await start();
  expect(await hintsOnBoth()).toEqual({
    onExpenses: [PLUS_HINT],
    onForm: [SCAN_HINT],
  });
});

// Once

test('[LEDGER-672.3] shows neither again after the app was closed while it showed', async () => {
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

test('[LEDGER-672.3] shows neither again once the setting was off and is on', async () => {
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

test('[LEDGER-672.3] takes to another phone which of the two were seen', async () => {
  const app = await start();
  await seePlusHint();
  await tapTab('Settings');
  await settle();
  const { copy } = await exportData();
  await close(app);

  const other = await seenPhone();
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

test('[LEDGER-672.3] [LEDGER-771.2] shows each one once more after an import of a file from before the hints, also where all were seen', async () => {
  // No hint to add the first expense, for the file has one.
  await writeData(phone, {
    expenses: [{ title: 'Coffee run', amount: '8.75' }],
  });
  await start();
  await turnOnInSettings();
  const { copy } = await exportData();
  await tapTab('Expenses');
  await comesToRest();
  expect(hints()).toEqual([PLUS_HINT]);
  await seeScanHint();
  await closeForm();

  await tapTab('Settings');
  await settle();
  await importFile(await fromBeforeScanHints(copy));
  await comesToRest();
  expect(hints()).toEqual([PLUS_HINT]);
  await openNewExpense();
  await comesToRest();
  expect(hints()).toEqual([FIRST_SCAN_HINT]);
  await closeForm();
  await seeScanHint();
  await closeForm();
  expect(await hintsOnBoth()).toEqual(NONE);
});

// What ends it

/** The user presses nothing, and then a system alert comes over the app and goes. */
async function doesNothing() {
  await wait(60_000);
  await settle();
  await becomesInactive();
  await comesToForeground();
}

test('[LEDGER-673.3] keeps each hint for as long as the user does nothing, through a system alert too', async () => {
  await start();
  await seePlusHint();
  await doesNothing();
  expect(hints()).toEqual([PLUS_HINT]);

  await seeScanHint();
  await doesNothing();
  expect(hints()).toEqual([SCAN_HINT]);
});

test.each([
  ['it is closed', closeHint],
  ['another place is pressed', pressBesideHint],
])(
  '[LEDGER-673.3] [LEDGER-672.3] ends each hint when %s, and does nothing else',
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

// On iOS a press on another tab or on Cancel closes the hint first, so a link or the like is what
// takes the user away from one that shows.
const back = () => act(async () => router.back());
test.each([
  [
    'a link opens another tab',
    () => push('/settings'),
    async () => {
      await tapTab('Groups');
      await comesToRest();
    },
  ],
  [
    'a form covers it',
    () => push('/repayments/new'),
    async () => {
      await back();
      await timePasses();
    },
  ],
  ['Join Group covers it', openInvite, closeInvite],
  [
    'its screen is left',
    () => goBackFrom('Brisbane'),
    async () => {
      await openGroup('Brisbane');
      await comesToRest();
    },
  ],
])(
  '[LEDGER-673.3] ends the hint of a group’s + when %s',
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
    expect(groupAddButton('Brisbane')).toBeDefined();
    expect(hints()).toEqual([]);
  },
);

test.each([
  [
    'its form is closed',
    closeForm,
    async () => {
      await openNewExpense();
      await comesToRest();
    },
  ],
  ['Join Group covers it', openInvite, closeInvite],
])(
  '[LEDGER-673.3] ends the hint of the scan button when %s',
  async (_, leave, comeBack) => {
    await start();
    await seePlusHint();
    await seeScanHint();

    await leave();
    expect(hints()).toEqual([]);

    await comeBack();
    expect(scanButton().disabled).toBe(false);
    expect(hints()).toEqual([]);
  },
);

test('[LEDGER-673.3] ends the hint of + when + stops offering to scan', async () => {
  await start();
  await seePlusHint();
  await leaveAndComeBack(() => setRegionCurrency('JPY'));
  expect(actionLabels(addExpenseButton())).toEqual([]);
  expect(hints()).toEqual([]);
});

// The button beside its hint. The hint is there as the finger comes down.

test('[LEDGER-676.3] [LEDGER-673.3] [LEDGER-641.1] [LEDGER-11.1] opens one form with the first tap on + beside its hint', async () => {
  await start();
  await seePlusHint();
  const button = addExpenseButton();
  expect(elementsAt(button)).toEqual(['Add expense']);

  await fingerDownOnPlus(button);
  expect(hints()).toEqual([]);
  await touchAddButton(button);
  await liftFromAddButton(button);
  await expectForm('New Expense');
  expect(formCount()).toBe(1);
  expect(hints()).toEqual([]);
});

test('[LEDGER-676.3] [LEDGER-673.3] [GROUPS-64.1] opens the group’s form with the first tap on its + beside the hint', async () => {
  await writeBrisbane();
  await start();
  await turnOnInSettings();
  await tapTab('Groups');
  await openGroup('Brisbane');
  await comesToRest();
  expect(hints()).toEqual([PLUS_HINT]);
  const button = groupAddButton('Brisbane')!;

  await fingerDownOnPlus(button);
  expect(hints()).toEqual([]);
  await touchAddButton(button);
  await liftFromAddButton(button);
  await expectForm('New Expense');
  expect(rowValue('Group')).toBe('Brisbane');
  expect(hints()).toEqual([]);
});

test('[LEDGER-676.3] [LEDGER-673.3] [LEDGER-641.1] [LEDGER-642.1] offers the three ways with the first long press on + beside its hint, and starts the one chosen', async () => {
  await start();
  await seePlusHint();
  const button = addExpenseButton();

  await fingerDownOnPlus(button);
  expect(hints()).toEqual([]);
  expect(await holdAddButton(button)).toEqual([SCAN, PHOTO, FILE]);
  expect(formTitle()).toBeUndefined();
  expect(hints()).toEqual([]);

  userChooses(null);
  await chooseOnAddButton(button, PHOTO);
  await expectForm('New Expense');
  await comesToRest();
  expect(opened()).toEqual(['photos']);
  expect(hints()).toEqual([]);
});

test.each([
  ['tap', () => scanButton().tap(), 'camera'],
  [
    'long press',
    async () => {
      expect(await scanButton().hold()).toEqual([PHOTO, FILE]);
      expect(opened()).toEqual([]);
      await scanButton().choose(PHOTO);
    },
    'photos',
  ],
])(
  '[LEDGER-676.3] [LEDGER-673.3] [LEDGER-576.1] [LEDGER-577.1] does what it does without a hint at the first %s on the scan button',
  async (_, use, source) => {
    await start();
    await seePlusHint();
    await seeScanHint();
    userChooses(null);

    await fingerDownOnScan();
    expect(hints()).toEqual([]);
    await use();
    expect(opened()).toEqual([source]);
    await scanEnds();
    await comesToRest();
    expect(hints()).toEqual([]);
    expect(formTitle()).toBe('New Expense');
  },
);
