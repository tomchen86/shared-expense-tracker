import { Alert } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';
import {
  allowWrites,
  alertsShown,
  close,
  exportData,
  failWrites,
  importFile,
  newPhone,
  removePhones,
  REPLACE,
  resetPhones,
  startOn,
  type Phone,
} from './backup-app';
import {
  expectFormClosed,
  openNewExpense,
  press,
  resetPhone,
  setAppLanguage,
  setRegionCurrency,
} from './ledger-expense-app';
import { linesIn } from './ledger-expense-list-app';
import {
  leaveAndComeBack,
  setShortcut,
  shortcutOn,
} from './ledger-list-period-app';
import { SCAN, findScanButton } from './ledger-scan-app';
import {
  failAt,
  hold,
  letAllGo,
  onAndroid,
  resetScanner,
  scanner,
} from './receipt-scanner-stand-in';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { tab, tapTab } from './shell-tabs-app';

// The switch that puts the scan button on New Expense (SHELL-110.1 to SHELL-113.1). Runs on iOS,
// on phones of backup-app, which the tests can export from and import into; the module below the
// app is the stand-in's, and `onAndroid` makes the phone one whose document camera is Google's.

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

const SWITCH = 'Scan Receipts';
const FOOTER =
  'Adds a scan button to New Expense. Scans can be wrong, so check what was filled in. Receipts are read on this phone and are not uploaded.';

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

/** What Settings shows from the last switch of the PERIOD MENU section to the DATA heading. */
function betweenPeriodsAndData(quarter = 'Quarter', data = 'DATA') {
  const lines = linesIn(tab(data === 'DATA' ? 'Settings' : '設定'));
  return lines.slice(lines.indexOf(quarter), lines.indexOf(data) + 1);
}

/** Turns the switch the other way, as the system reports it, whatever comes of it. */
async function turnTo(on: boolean) {
  const control = screen.queryByRole('switch', { name: SWITCH });
  expect(control).toBeTruthy();
  await fireEvent(control!, 'change', { nativeEvent: { value: on } });
  await settle();
}

/** Whether New Expense has the scan button; ends on Settings. */
async function offersToScan() {
  await tapTab('Expenses');
  await openNewExpense();
  const found = findScanButton(SCAN) !== undefined;
  await press('Cancel');
  await expectFormClosed();
  await tapTab('Settings');
  await settle();
  return found;
}

const downloads = () =>
  scanner.calls.filter((call) => call === 'download camera').length;

test('[SHELL-110.1] shows the switch, off at first, with what it does, between the period menu and the data', async () => {
  await startOn(phone);

  expect(betweenPeriodsAndData()).toEqual(['Quarter', SWITCH, FOOTER, 'DATA']);
  expect(shortcutOn(SWITCH)).toBe(false);

  await leaveAndComeBack(() => setAppLanguage('zh-Hant'));
  expect(betweenPeriodsAndData('季度', '資料')).toEqual([
    '季度',
    '掃描收據',
    '在「新增支出」加上掃描按鈕。掃描可能讀錯，請核對帶入的內容。收據在這部手機上讀取，不會上傳。',
    '資料',
  ]);
  expect(screen.getByRole('switch', { name: '掃描收據' })).toBeTruthy();
});

test('[SHELL-110.1] shows nothing of it on a phone that cannot scan, nor before the phone has answered', async () => {
  onAndroid('ready', 27);
  const app = await startOn(phone);
  expect(betweenPeriodsAndData()).toEqual(['Quarter', 'DATA']);
  await close(app);

  onAndroid('ready', 28);
  // More than one screen may ask.
  for (let asked = 0; asked < 9; asked += 1) hold('android');
  await startOn(phone);
  expect(betweenPeriodsAndData()).toEqual(['Quarter', 'DATA']);

  letAllGo();
  await settle();
  expect(betweenPeriodsAndData()).toEqual(['Quarter', SWITCH, FOOTER, 'DATA']);
});

test('[SHELL-110.1] shows it only where the region’s currency has two decimal places', async () => {
  const seen: Record<string, string[]> = {};
  for (const currency of ['JPY', 'KWD', 'TWD']) {
    setRegionCurrency(currency);
    const app = await startOn(phone);
    seen[currency] = betweenPeriodsAndData();
    await close(app);
  }
  expect(seen).toEqual({
    JPY: ['Quarter', 'DATA'],
    KWD: ['Quarter', 'DATA'],
    TWD: ['Quarter', SWITCH, FOOTER, 'DATA'],
  });
});

test('[SHELL-111.1] applies at once and stays after a relaunch, on and off', async () => {
  let app = await startOn(phone);
  for (const on of [true, false]) {
    await setShortcut(SWITCH, on);
    expect(await offersToScan()).toBe(on);
    await close(app);
    app = await startOn(phone);
    expect(shortcutOn(SWITCH)).toBe(on);
    expect(await offersToScan()).toBe(on);
  }
  expect(alertsShown()).toEqual([]);
});

/** Exports from `from`, with the switch turned to `on` there when given. */
async function exportWith(from: Phone, on?: boolean) {
  const app = await startOn(from);
  if (on !== undefined) await setShortcut(SWITCH, on);
  const { copy } = await exportData();
  await close(app);
  return copy;
}

test.each([[true], [false]])(
  '[SHELL-111.1] brings the switch, on = %s, to another phone with an export and an import',
  async (on) => {
    const file = await exportWith(phone, on);
    const other = newPhone();
    const app = await startOn(other);
    await setShortcut(SWITCH, !on);

    await importFile(file);
    expect(alertsShown().map(([title]) => title)).toEqual([REPLACE]);
    await tapTab('Settings');
    await settle();
    expect(shortcutOn(SWITCH)).toBe(on);
    expect(await offersToScan()).toBe(on);

    await close(app);
    await startOn(other);
    expect(shortcutOn(SWITCH)).toBe(on);
  },
);

test('[SHELL-110.1] [SHELL-111.1] carries the switch through a phone that cannot scan', async () => {
  const file = await exportWith(phone, true);
  onAndroid('ready', 27);
  const old = newPhone();
  const app = await startOn(old);
  await importFile(file);
  await tapTab('Settings');
  await settle();
  expect(betweenPeriodsAndData()).toEqual(['Quarter', 'DATA']);
  expect(await offersToScan()).toBe(false);
  await close(app);
  const passedOn = await exportWith(old);

  onAndroid('ready');
  await startOn(newPhone());
  expect(shortcutOn(SWITCH)).toBe(false);
  await importFile(passedOn);
  await tapTab('Settings');
  await settle();
  expect(shortcutOn(SWITCH)).toBe(true);
  expect(await offersToScan()).toBe(true);
});

test('[SHELL-112.1] says that the switch could not be saved, leaves it as it was, and lets the user try again', async () => {
  await startOn(phone);
  expect(shortcutOn(SWITCH)).toBe(false);

  failWrites();
  await turnTo(true);
  expect(alertsShown()).toEqual([
    [
      'Unable to Save Settings',
      'Your settings could not be saved. Please try again.',
    ],
  ]);
  expect(shortcutOn(SWITCH)).toBe(false);
  expect(await offersToScan()).toBe(false);

  allowWrites();
  await turnTo(true);
  expect(alertsShown()).toHaveLength(1);
  expect(shortcutOn(SWITCH)).toBe(true);
  expect(await offersToScan()).toBe(true);
});

test.each([
  ['does not answer', () => hold('download camera')],
  ['refuses', () => failAt('download camera')],
])(
  '[SHELL-113.1] asks once for the document camera as the switch is turned on, and does not wait when the system %s',
  async (_, prepare) => {
    onAndroid('notDownloaded');
    const app = await startOn(phone);
    expect(downloads()).toBe(0);
    prepare();

    await setShortcut(SWITCH, true);
    expect(downloads()).toBe(1);
    expect(await offersToScan()).toBe(true);
    expect(alertsShown()).toEqual([]);

    await close(app);
    await startOn(phone);
    expect(shortcutOn(SWITCH)).toBe(true);
    const before = downloads();
    await setShortcut(SWITCH, false);
    expect(downloads()).toBe(before);
    expect(alertsShown()).toEqual([]);
  },
);
