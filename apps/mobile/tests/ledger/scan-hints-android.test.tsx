import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { StyleSheet } from 'react-native';
import { screen, within } from '@testing-library/react-native';
import {
  dismissListDialog,
  listDialog,
} from '../acceptance/android-dialog-app';
import { writeData } from '../acceptance/backup-app';
import {
  expectClosed,
  expectOpen,
  pressOnBar,
} from '../acceptance/group-details-app';
import {
  addExpense,
  openNewExpense,
  resetPhone,
  restart,
  startExpenses,
} from '../acceptance/ledger-expense-app';
import {
  listTotalButton,
  phoneDatabaseWithReads,
} from '../acceptance/ledger-expense-list-app';
import {
  formComesToRest,
  scanButton,
  setScanning,
} from '../acceptance/ledger-scan-app';
import {
  hold,
  letAllGo,
  onAndroid,
  resetScanner,
} from '../acceptance/receipt-scanner-stand-in';
import {
  INSIGHTS_HINT,
  PLUS_HINT,
  SCAN_HINT,
  closeHint,
  comesToRest,
  hints,
  timePasses,
} from '../acceptance/scan-hint-app';
import { allowWrites, settle } from '../acceptance/shell-appearance-app';
import {
  HALF_LINK,
  TITLE as JOIN_GROUP,
  forgetLinks,
  receiveLink,
} from '../acceptance/sharing-invite-link-app';
import { nativeViews } from '../acceptance/shell-tabs-app';
import type { Database } from '../../src/storage';

// What the acceptance tests of the hints leave open on Android: Join Group, which is a screen of its
// own there and no route, that a button without a hint has nothing over it, what a tooltip stands at,
// which decides whether a narrow screen has room for it, and that the total stays the same button.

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

// The symbol font is not there to draw the icons with.
jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

let directory: string;

beforeEach(async () => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-hints-android-'));
  // The hints that say what can be done have shown, as after any seed without `firstHints`.
  const database = path.join(directory, 'app.db');
  await writeData({ database, temporary: directory }, {});
  mockOpen = async () => phoneDatabaseWithReads(path.join(directory, 'app.db'));
  allowWrites();
  resetPhone();
  resetScanner();
  onAndroid('ready');
  forgetLinks();
});

afterEach(async () => {
  letAllGo();
  await settle();
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

/** The user follows an invite link; one without its end needs no network. */
async function openInvite() {
  await receiveLink(HALF_LINK);
  await expectOpen(JOIN_GROUP);
  await timePasses();
}

async function closeInvite() {
  await pressOnBar(JOIN_GROUP, 'Close');
  await expectClosed(JOIN_GROUP);
  await timePasses();
}

/** What lies over a button for its hint, whether that shows or not. */
const tooltips = () =>
  nativeViews(/ExpoUI/).filter(({ props }) => 'tooltipShown' in props);

test('Join Group ends the hint of + and that of the scan button', async () => {
  await startExpenses();
  await setScanning(true);
  await comesToRest();
  expect(hints()).toEqual([PLUS_HINT]);
  await openInvite();
  expect(hints()).toEqual([]);
  await closeInvite();
  expect(hints()).toEqual([]);

  await openNewExpense();
  await comesToRest();
  expect(hints()).toEqual([SCAN_HINT]);
  await openInvite();
  expect(hints()).toEqual([]);
  await closeInvite();
  expect(hints()).toEqual([]);
});

test('Join Group keeps the hint of + back until it has closed', async () => {
  const app = await startExpenses();
  await setScanning(true);
  // More than one screen may ask whether the phone can scan.
  for (let asked = 0; asked < 9; asked += 1) hold('android');
  await restart(app);
  await openInvite();
  letAllGo();
  await timePasses();
  expect(hints()).toEqual([]);

  await closeInvite();
  expect(hints()).toEqual([PLUS_HINT]);
});

test('the hint of the scan button waits while the list is open that holding the button opens', async () => {
  await startExpenses();
  await setScanning(true);
  await openNewExpense();
  await formComesToRest();
  await scanButton().hold();
  expect(listDialog()).toBeDefined();
  await timePasses();
  expect(hints()).toEqual([]);

  await dismissListDialog();
  await timePasses();
  expect(hints()).toEqual([SCAN_HINT]);
});

test('nothing lies over + and the scan button while they cannot be held', async () => {
  await startExpenses();
  await comesToRest();
  expect(tooltips()).toEqual([]);

  await setScanning(true);
  await comesToRest();
  expect(tooltips()).toHaveLength(1);
});

/** The view that the one tooltip lies in, and which part of that it covers. */
function tooltipPlace() {
  expect(tooltips()).toHaveLength(1);
  let cover = tooltips()[0];
  while (cover.props.pointerEvents !== 'none') cover = cover.parent!;
  return { at: cover.parent!, cover: StyleSheet.flatten(cover.props.style) };
}

/** The view that the one tooltip stands at: the one that its cover fills. */
function standsAt() {
  const { at, cover } = tooltipPlace();
  expect(cover).toEqual(StyleSheet.absoluteFill);
  return at;
}

test('the tooltip of the scan button stands at the buttons on the right of the bar up to the last, that of + at + alone', async () => {
  await startExpenses();
  await setScanning(true);
  await comesToRest();
  expect(hints()).toEqual([PLUS_HINT]);
  expect(standsAt()).toBe(screen.getByRole('button', { name: 'Add expense' }));

  // At the scan button alone, whose right edge is 64 dp from the screen's, a tooltip of 320 dp would
  // run off a screen of 360 dp.
  await openNewExpense();
  await comesToRest();
  expect(hints()).toEqual([SCAN_HINT]);
  const buttons = within(standsAt()).getAllByRole('button');
  expect(buttons.map(({ props }) => props.accessibilityLabel)).toEqual([
    'Scan Receipt',
    'Add',
  ]);
});

test('the total is the same button without its hint, with it and after it, and the tooltip stands at its middle', async () => {
  const database = path.join(directory, 'new.db');
  const seed = { expenses: Array(4).fill({ title: 'Tea', amount: '3.00' }) };
  await writeData(
    { database, temporary: directory },
    { ...seed, firstHints: true },
  );
  mockOpen = async () => phoneDatabaseWithReads(database);
  await startExpenses();
  await comesToRest();
  const button = listTotalButton();
  expect(tooltips()).toEqual([]);

  await addExpense();
  await timePasses();
  expect(hints()).toEqual([INSIGHTS_HINT]);
  expect(listTotalButton()).toBe(button);
  const { cover, at } = tooltipPlace();
  expect(at).toBe(button);
  expect(cover).toMatchObject({ position: 'absolute', left: '50%', width: 1 });

  await closeHint();
  expect(listTotalButton()).toBe(button);
});
