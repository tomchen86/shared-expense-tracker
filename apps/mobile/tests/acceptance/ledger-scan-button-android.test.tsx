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
  formBarSides,
  openNewExpense,
  phoneDatabase,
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
  openNewExpenseAtRest,
  opened,
  scanButton,
  scanButtonView,
  scanEnds,
  screenReaderOffers,
  setScanning,
  showsReading,
  stopButton,
} from './ledger-scan-app';
import { announcements } from './ledger-trash-app';
import {
  hold,
  letAllGo,
  onAndroid,
  resetScanner,
  userChooses,
} from './receipt-scanner-stand-in';
import { iconNames, touchSize } from './shell-actions-app';
import { allowWrites, settle } from './shell-appearance-app';

// Android's own scan button (SHELL-114.1): an icon button whose long press opens the app's list
// dialog, which TalkBack also offers as actions; and one scan through it, from the switch in
// Settings to the filled form. The rules that are the same on iOS are tested there.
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
  expect(screen.queryByText('Scan Receipts')).toBeNull();
});

test('[LEDGER-576.1] [LEDGER-579.1] [LEDGER-580.1] scans with the camera on a tap, shows that it reads, and fills in the form', async () => {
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
  '[LEDGER-583.1] offers a photo and a file at every tap where the document camera %s',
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
