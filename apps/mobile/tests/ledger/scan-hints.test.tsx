import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Alert } from 'react-native';
import {
  expectFormClosed,
  openNewExpense,
  press,
  resetPhone,
  startExpenses,
  watchAlerts,
} from '../acceptance/ledger-expense-app';
import { phoneDatabaseWithReads } from '../acceptance/ledger-expense-list-app';
import { setScanning } from '../acceptance/ledger-scan-app';
import { letAllGo, resetScanner } from '../acceptance/receipt-scanner-stand-in';
import {
  PLUS_HINT,
  SCAN_HINT,
  closeHint,
  comesToRest,
  hints,
  timePasses,
} from '../acceptance/scan-hint-app';
import {
  allowWrites,
  failWrites,
  settle,
} from '../acceptance/shell-appearance-app';
import { resetTips } from '../acceptance/tip-stand-in';
import type { Database } from '../../src/storage';

// What the acceptance tests of the hints leave open: the phone cannot save that one has shown.

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('../acceptance/receipt-scanner-stand-in'),
);

jest.mock('../../src/ui/system-tip', () =>
  jest.requireActual('../acceptance/tip-stand-in'),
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
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-hints-'));
  mockOpen = async () => phoneDatabaseWithReads(path.join(directory, 'app.db'));
  allowWrites();
  resetPhone();
  resetScanner();
  resetTips();
  watchAlerts();
});

afterEach(async () => {
  allowWrites();
  letAllGo();
  await settle();
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

test('a hint whose showing could not be saved still shows only once while the app runs, and says nothing', async () => {
  await startExpenses();
  await setScanning(true);
  failWrites();

  await comesToRest();
  expect(hints()).toEqual([PLUS_HINT]);
  await closeHint();
  await openNewExpense();
  await comesToRest();
  expect(hints()).toEqual([SCAN_HINT]);
  await press('Cancel');
  await expectFormClosed();

  await timePasses();
  expect(hints()).toEqual([]);
  await openNewExpense();
  await comesToRest();
  expect(hints()).toEqual([]);
  expect(Alert.alert).not.toHaveBeenCalled();
});
