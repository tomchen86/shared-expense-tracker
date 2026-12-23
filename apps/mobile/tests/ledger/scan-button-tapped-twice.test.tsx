import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { act } from '@testing-library/react-native';
import {
  phoneDatabase,
  resetPhone,
  startExpenses,
  watchAlerts,
} from '../acceptance/ledger-expense-app';
import {
  DELI,
  EMPTY,
  formShows,
  openNewExpenseAtRest,
  opened,
  scanButton,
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
import { nativeViews } from '../acceptance/shell-tabs-app';
import type { Database } from '../../src/storage';

// A second tap can reach the app before the first one has disabled the button. It must start no
// scan of its own, and it must not take the first one out of the form's hands: the form then
// shows a scan it can still stop. Both taps run inside one act(), so that React renders neither
// before the other.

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
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-twice-'));
  mockOpen = async () => phoneDatabase(path.join(directory, 'app.db'));
  allowWrites();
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

test('two taps before the button is disabled start one scan, which the form can still stop', async () => {
  await startExpenses();
  await setScanning(true);
  await openNewExpenseAtRest();
  userChooses([DELI]);
  const reading = hold('recognize 0');
  const [menu] = nativeViews(/ExpoUI/).filter(
    ({ props }) => props.hasPrimaryAction,
  );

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
