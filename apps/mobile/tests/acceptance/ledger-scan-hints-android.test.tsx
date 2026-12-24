import { Alert } from 'react-native';
import { act } from '@testing-library/react-native';
import {
  elementsAt,
  holdAddButton,
  liftFromAddButton,
  runAddButtonAction,
  touchAddButton,
} from './add-button-app';
import {
  close,
  newPhone,
  removePhones,
  resetPhones,
  startOn,
  writeData,
  type Phone,
} from './backup-app';
import { pressInListDialog } from './android-dialog-app';
import { goBackFrom, openGroup } from './group-details-app';
import {
  addExpenseButton,
  expectForm,
  expectFormClosed,
  formCount,
  formTitle,
  openNewExpense,
  pressBack,
  resetPhone,
  setAppLanguage,
} from './ledger-expense-app';
import { setShortcut } from './ledger-list-period-app';
import {
  FILE,
  PHOTO,
  SCAN,
  doScreenReaderAction,
  opened,
  scanButton,
  scanEnds,
  screenReaderOffers,
} from './ledger-scan-app';
import { actionLabels, wait } from './ledger-trash-app';
import {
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
  hintButtons,
  hints,
  pressBesideHint,
} from './scan-hint-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { push, tapTab } from './shell-tabs-app';

// Android's hints that + and the scan button can be held (LEDGER-670.1 to LEDGER-673.1): Material's
// tooltip, its button, and the gestures beside it. tooltip-stand-in draws it as the phone would. The
// rest of these rules is tested on iOS.
//
// Runs on Android only, on phones of backup-app, in Taipei on 2026-11-18, in a region whose currency
// is USD.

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

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetScanner();
  onAndroid('ready');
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

/** Starts the app on the Expenses tab. */
async function start() {
  const app = await startOn(phone, { url: '/' });
  await comesToRest();
  return app;
}

async function turnOnInSettings() {
  await tapTab('Settings');
  await setShortcut('Scan Receipts', true);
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

test('[LEDGER-670.1] [LEDGER-671.1] [LEDGER-672.1] [LEDGER-673.1] shows each hint once on Android, until its OK is pressed', async () => {
  const app = await start();
  expect(hints()).toEqual([]);
  await seePlusHint();
  await wait(60_000);
  await settle();
  expect(hints()).toEqual([PLUS_HINT]);
  expect(hintButtons()).toEqual(['OK']);
  await closeHint();
  expect(hints()).toEqual([]);
  expect(formTitle()).toBeUndefined();

  await openNewExpense();
  expect(scanButton().disabled).toBe(true);
  expect(hints()).toEqual([]);
  await comesToRest();
  expect(hints()).toEqual([SCAN_HINT]);
  await wait(60_000);
  await settle();
  expect(hints()).toEqual([SCAN_HINT]);
  expect(hintButtons()).toEqual(['OK']);
  await closeHint();
  expect(hints()).toEqual([]);
  expect(formTitle()).toBe('New Expense');
  expect(opened()).toEqual([]);
  await comesToRest();
  expect(hints()).toEqual([]);
  await close(app);

  await start();
  expect(hints()).toEqual([]);
  await openNewExpense();
  await comesToRest();
  expect(hints()).toEqual([]);
});

test('[LEDGER-670.1] [LEDGER-671.1] [LEDGER-673.1] says both, and the button that closes them, in Traditional Chinese', async () => {
  const app = await start();
  await turnOnInSettings();
  await close(app);
  setAppLanguage('zh-Hant');

  await start();
  expect(hints()).toEqual(['長按即可掃描收據。']);
  expect(hintButtons()).toEqual(['好']);

  await push('/expenses/new');
  await settle();
  await comesToRest();
  expect(scanButton('掃描收據').disabled).toBe(false);
  expect(hints()).toEqual(['長按即可選擇照片或檔案。']);
  expect(hintButtons()).toEqual(['好']);
});

test('[LEDGER-670.1] [LEDGER-671.1] shows no hint on Android 8.1, and both once the phone has Android 9', async () => {
  let app = await start();
  await turnOnInSettings();
  await close(app);

  onAndroid('ready', 27);
  app = await start();
  expect(hints()).toEqual([]);
  await openNewExpense();
  await comesToRest();
  expect(hints()).toEqual([]);
  await close(app);

  onAndroid('ready', 28);
  await start();
  expect(hints()).toEqual([PLUS_HINT]);
  await seeScanHint();
});

test('[LEDGER-673.1] ends each hint on Android when another place is pressed, another tab is chosen, or its form is closed', async () => {
  await start();
  await seePlusHint();
  await tapTab('Settings');
  await settle();
  expect(hints()).toEqual([]);

  await tapTab('Expenses');
  await seeScanHint();
  await pressBack();
  await expectFormClosed();
  await comesToRest();
  expect(hints()).toEqual([]);
});

test('[LEDGER-673.1] [LEDGER-670.1] shows the hint on a group’s screen on Android, and ends it when the screen is left', async () => {
  await writeData(phone, { name: 'Taylor', groups: [{ name: 'Brisbane' }] });
  await start();
  await turnOnInSettings();
  await tapTab('Groups');
  await comesToRest();
  expect(hints()).toEqual([]);
  await openGroup('Brisbane');
  await comesToRest();
  expect(hints()).toEqual([PLUS_HINT]);

  await goBackFrom('Brisbane');
  expect(hints()).toEqual([]);
});

// A finger on the button closes the hint as it goes down. TalkBack's double tap has no finger.
const TAPS = [
  ['the first tap', pressBesideHint],
  ['TalkBack’s first double tap', async () => {}],
] as const;

test.each(TAPS)(
  '[LEDGER-673.1] [LEDGER-641.1] [LEDGER-11.1] opens one form with %s on + beside its hint on Android',
  async (_, fingerDown) => {
    await start();
    await seePlusHint();
    const button = addExpenseButton();
    expect(elementsAt(button)).toEqual(['Add expense']);
    expect(actionLabels(button)).toEqual([SCAN, PHOTO, FILE]);

    await fingerDown();
    await touchAddButton(button);
    await liftFromAddButton(button);
    await expectForm('New Expense');
    expect(formCount()).toBe(1);
    expect(hints()).toEqual([]);
  },
);

test('[LEDGER-673.1] [LEDGER-641.1] offers the three ways when + is held beside its hint on Android', async () => {
  await start();
  await seePlusHint();

  await pressBesideHint();
  expect(await holdAddButton(addExpenseButton())).toEqual([SCAN, PHOTO, FILE]);
  expect(hints()).toEqual([]);
  await pressInListDialog('Cancel');
  await comesToRest();
  expect(formTitle()).toBeUndefined();
  expect(hints()).toEqual([]);
});

test.each([PHOTO, FILE])(
  '[LEDGER-673.1] [LEDGER-642.1] [LEDGER-577.1] does %s for TalkBack beside each hint, and ends the hint',
  async (way) => {
    const source = way === PHOTO ? 'photos' : 'files';
    await start();
    await seePlusHint();
    userChooses(null);
    await runAddButtonAction(addExpenseButton(), way);
    await expectForm('New Expense');
    expect(hints()).toEqual([]);
    await comesToRest();
    await scanEnds();
    expect(opened()).toEqual([source]);
    expect(hints()).toEqual([]);
    await pressBack();
    await expectFormClosed();

    await seeScanHint();
    expect(screenReaderOffers()).toEqual([PHOTO, FILE]);
    await act(async () => userChooses(null));
    await doScreenReaderAction(way);
    expect(opened()).toEqual([source, source]);
    expect(hints()).toEqual([]);
  },
);

test.each(TAPS)(
  '[LEDGER-673.1] [LEDGER-576.1] starts the camera with %s on the scan button beside its hint on Android',
  async (_, fingerDown) => {
    await start();
    await seePlusHint();
    await seeScanHint();
    userChooses(null);

    await fingerDown();
    await scanButton().tap();
    expect(opened()).toEqual(['camera']);
    expect(hints()).toEqual([]);
    await scanEnds();
    await comesToRest();
    expect(hints()).toEqual([]);
    expect(formTitle()).toBe('New Expense');
  },
);

test('[LEDGER-673.1] [LEDGER-577.1] offers a photo and a file when the scan button is held beside its hint on Android', async () => {
  await start();
  await seePlusHint();
  await seeScanHint();
  userChooses(null);

  await pressBesideHint();
  expect(await scanButton().hold()).toEqual([PHOTO, FILE]);
  await pressInListDialog(PHOTO);
  await settle();
  expect(opened()).toEqual(['photos']);
  await scanEnds();
  await comesToRest();
  expect(hints()).toEqual([]);
});
