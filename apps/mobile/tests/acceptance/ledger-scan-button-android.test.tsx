import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { screen } from '@testing-library/react-native';
import type { Database } from '../../src/storage';
import {
  listDialog,
  listDialogButtons,
  listDialogTitle,
  pressInListDialog,
} from './android-dialog-app';
import {
  expectFormClosed,
  formBarSides,
  openNewExpense,
  phoneDatabase,
  press,
  pressBack,
  resetPhone,
  restart,
  startExpenses,
  watchAlerts,
} from './ledger-expense-app';
import {
  DELI,
  DELI_FILLED,
  EMPTY,
  FILE,
  PHOTO,
  SCAN,
  doScreenReaderAction,
  formShows,
  headerIcons,
  doScan,
  openNewExpenseAtRest,
  opened,
  receipt,
  scanButton,
  scanButtonView,
  scanEnds,
  screenReaderOffers,
  setScanning,
  showsReading,
  stopButton,
} from './ledger-scan-app';
import {
  chooseGroup,
  chooseWay,
  discountText,
  itemTexts,
  itemsFor,
  leftOver,
  rowValue,
  startWithGroups,
} from './ledger-group-expense-app';
import { setShortcut, shortcutOn } from './ledger-list-period-app';
import { announcements } from './ledger-trash-app';
import {
  failAt,
  hold,
  holdsACopy,
  letAllGo,
  onAndroid,
  resetScanner,
  scanner,
  userChooses,
} from './receipt-scanner-stand-in';
import { iconNames, touchSize } from './shell-actions-app';
import { allowWrites, settle } from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';

// Android's own scan button (SHELL-114.1): an icon button whose long press opens the app's list
// dialog, which TalkBack also offers as actions; and one scan through it, from the switch in
// Settings to the filled form, and its items under By item (LEDGER-615.1); the form closed with Back (LEDGER-587.1); and the document camera
// that the switch has the system download (SHELL-113.1). The rules that are the same on iOS are
// tested there.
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
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-android-'));
  const file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabase(file);
  allowWrites();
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

async function openForm() {
  await startExpenses();
  await setScanning(true);
  await openNewExpenseAtRest();
}

test('[LEDGER-575.1] [SHELL-114.1] shows document_scanner left of Add, in the usual color of header icons and large enough to touch', async () => {
  await openForm();

  expect(formBarSides()).toEqual({ left: ['Cancel'], right: [SCAN, 'Add'] });
  const icons = Object.fromEntries(
    headerIcons().map(({ name, color }) => [name, color]),
  );
  expect(Object.keys(icons)).toEqual(['close', 'document_scanner', 'check']);
  expect(icons.document_scanner).toEqual(icons.close);
  expect(icons.document_scanner).not.toEqual(icons.check);
  const { width, height } = touchSize(scanButtonView());
  expect(width).toBeGreaterThanOrEqual(48);
  expect(height).toBeGreaterThanOrEqual(48);
});

test('[LEDGER-575.1] [SHELL-110.1] has neither the switch nor the button on Android 8.1', async () => {
  const app = await startExpenses();
  await setScanning(true);
  await openNewExpense();
  expect(formBarSides().right).toEqual([SCAN, 'Add']);

  onAndroid('ready', 27);
  await restart(app);
  await openNewExpense();
  expect(formBarSides().right).toEqual(['Add']);
  await press('Cancel');
  await expectFormClosed();
  await tapTab('Settings');
  await settle();
  expect(screen.getByText('Quarter')).toBeTruthy();
  expect(screen.queryByText('Scan Receipts')).toBeNull();
});

test('[LEDGER-576.1] [LEDGER-579.1] [LEDGER-580.2] scans with the camera on a tap, shows that it reads, and fills in the form', async () => {
  await openForm();
  userChooses([DELI]);
  const reading = hold('recognize 0');

  await scanButton().tap();

  expect(listDialog()).toBeUndefined();
  expect(opened()).toEqual(['camera']);
  expect(showsReading()).toBe(true);
  expect(iconNames(stopButton()!, 'android')).toEqual(['stop_circle']);
  expect(announcements()).toEqual(['Reading Receipt…']);
  reading();
  await scanEnds();
  expect(showsReading()).toBe(false);
  expect(formShows()).toEqual(DELI_FILLED);
  expect(alerts.shown()).toEqual([]);
});

test('[LEDGER-615.1] has the items, the money off and the tax of a scan under By item on Android', async () => {
  await startWithGroups({ Brisbane: ['Casey', 'Blake'] });
  await setScanning(true);
  await openNewExpenseAtRest();
  await doScan([
    receipt({
      store: 'Harbour Deli',
      date: '14/10/2026',
      items: [
        ['Soup', '6.50'],
        ['Rye Bread', '3.00'],
        ['Subtotal', '9.50'],
        ['Voucher', '-2.00'],
        ['Sales Tax', '0.75'],
      ],
      total: '8.25',
    }),
  ]);
  expect(formShows()).toEqual({ ...DELI_FILLED, amount: '8.25' });

  await chooseGroup('Brisbane');
  expect(rowValue('Split')).toBe('Equally');
  await chooseWay('By item');

  expect(itemTexts()).toEqual([
    ['Soup', '6.50'],
    ['Rye Bread', '3.00'],
  ]);
  expect(itemsFor()).toEqual(['Everyone', 'Everyone']);
  expect(discountText()).toBe('2.00');
  expect(leftOver()).toBe('Left over $0.75, Shared equally');
});

test('[LEDGER-577.1] opens a list dialog with a photo and a file when it is held', async () => {
  await openForm();

  await scanButton().hold();
  expect(listDialogTitle()).toBe(SCAN);
  expect(listDialogButtons()).toEqual([PHOTO, FILE, 'Cancel']);
  await pressInListDialog('Cancel');
  await settle();
  expect(listDialog()).toBeUndefined();
  expect(opened()).toEqual([]);
  expect(scanButton().disabled).toBe(false);

  for (const entry of [PHOTO, FILE]) {
    userChooses(null);
    await scanButton().choose(entry);
    expect(listDialog()).toBeUndefined();
    await scanEnds();
  }
  expect(opened()).toEqual(['photos', 'files']);
});

test('[LEDGER-577.1] offers TalkBack the photo and the file as actions of the button', async () => {
  await openForm();
  expect(screenReaderOffers()).toEqual([PHOTO, FILE]);

  for (const entry of [PHOTO, FILE]) {
    userChooses(null);
    await doScreenReaderAction(entry);
    expect(listDialog()).toBeUndefined();
    await scanEnds();
  }

  expect(opened()).toEqual(['photos', 'files']);
});

test('[LEDGER-578.1] lets neither a tap, holding it nor TalkBack start a second scan', async () => {
  await openForm();
  userChooses([DELI]);
  hold('recognize 0');
  await scanButton().choose(PHOTO);
  expect(scanButton().disabled).toBe(true);

  await scanButton().tap();
  expect(await scanButton().hold()).toEqual([]);
  // TalkBack may still list the actions of a disabled button.
  for (const entry of screenReaderOffers()) await doScreenReaderAction(entry);

  expect(opened()).toEqual(['photos']);
});

test.each([
  [
    'is not downloaded yet',
    'notDownloaded' as const,
    "The scanner isn't downloaded yet. Connect to the internet and try again in a moment, or choose a photo or a file.",
  ],
  [
    'is not to be had',
    'none' as const,
    "This phone can't scan with the camera. Choose a photo or a file instead.",
  ],
])(
  '[LEDGER-583.2] offers a photo and a file at every tap where the document camera %s',
  async (_, documentCamera, message) => {
    onAndroid(documentCamera);
    await openForm();

    for (const [entry, source] of [
      [PHOTO, 'photos'],
      [FILE, 'files'],
    ]) {
      await scanButton().tap();
      await scanEnds();
      expect(alerts.shown().at(-1)).toEqual(['Unable to Scan', message]);
      expect(
        alerts
          .buttons()
          .map(([text]) => text)
          .sort(),
      ).toEqual([PHOTO, FILE, 'Cancel'].sort());
      expect(formShows()).toEqual(EMPTY);
      userChooses(null);
      await alerts.choose(entry);
      await scanEnds();
      expect(opened().at(-1)).toBe(source);
    }
    expect(alerts.shown()).toHaveLength(2);
  },
);

test('[LEDGER-587.1] ends the scan itself when the form is closed with Back', async () => {
  await openForm();
  userChooses([DELI, DELI]);
  const reading = hold('recognize 0');
  await scanButton().choose(PHOTO);
  expect(holdsACopy()).toBe(true);

  await pressBack();
  await expectFormClosed();
  await settle();
  expect(holdsACopy()).toBe(false);

  reading();
  await settle();
  await settle();
  expect(scanner.calls).not.toContain('open 1');
});

test('[LEDGER-587.1] opens no camera once the form was closed with Back before the phone has said how it stands', async () => {
  await openForm();
  const answer = hold('find camera');
  await scanButton().tap();
  expect(scanner.calls).toContain('find camera');

  await pressBack();
  await expectFormClosed();
  answer();
  await settle();
  await settle();

  expect(opened()).toEqual([]);
});

// The download

const downloads = () =>
  scanner.calls.filter((call) => call === 'download camera').length;

test.each([
  ['does not answer', () => hold('download camera')],
  ['refuses', () => failAt('download camera')],
])(
  '[SHELL-113.1] asks once for the document camera as the switch is turned on, and does not wait when the system %s',
  async (_, prepare) => {
    onAndroid('notDownloaded');
    const app = await startExpenses();
    await tapTab('Settings');
    await settle();
    expect(downloads()).toBe(0);
    prepare();

    await setShortcut('Scan Receipts', true);
    expect(downloads()).toBe(1);
    expect(shortcutOn('Scan Receipts')).toBe(true);

    await restart(app);
    await tapTab('Settings');
    await settle();
    expect(shortcutOn('Scan Receipts')).toBe(true);
    expect(downloads()).toBe(1);

    await setShortcut('Scan Receipts', false);
    expect(downloads()).toBe(1);
    expect(alerts.shown()).toEqual([]);
  },
);

test('[SHELL-113.1] has the scan button on New Expense while the document camera is still being downloaded', async () => {
  onAndroid('notDownloaded');
  await startExpenses();
  hold('download camera');

  await setScanning(true);
  await openNewExpense();

  expect(downloads()).toBe(1);
  expect(formBarSides().right).toEqual([SCAN, 'Add']);
});
