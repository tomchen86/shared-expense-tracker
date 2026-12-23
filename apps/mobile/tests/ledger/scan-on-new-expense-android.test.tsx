import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import { fireEvent, within } from '@testing-library/react-native';
import { AppState } from 'react-native';
import {
  dateFieldView,
  expectFormClosed,
  openNewExpense,
  phoneDatabase,
  pressBack,
  resetPhone,
  startExpenses,
  watchAlerts,
} from '../acceptance/ledger-expense-app';
import {
  DELI,
  DELI_FILLED,
  NO_TOTAL,
  PHOTO,
  doScreenReaderAction,
  formShows,
  openNewExpenseAtRest,
  opened,
  scanButton,
  scanEnds,
  setScanning,
  showsReading,
} from '../acceptance/ledger-scan-app';
import {
  hold,
  letAllGo,
  onAndroid,
  resetScanner,
  userChooses,
} from '../acceptance/receipt-scanner-stand-in';
import {
  comesToForeground,
  goesToBackground,
} from '../acceptance/sharing-refresh-app';
import { allowWrites, settle } from '../acceptance/shell-appearance-app';
import { nativeViews } from '../acceptance/shell-tabs-app';
import type { Database } from '../../src/storage';

// As scan-on-new-expense.test.tsx, for what only Android does.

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
let alerts: ReturnType<typeof watchAlerts>;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(
    path.join(os.tmpdir(), 'scan-new-expense-android-'),
  );
  mockOpen = async () => phoneDatabase(path.join(directory, 'app.db'));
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

/** Starts to read a receipt with these pages, and gives what lets the reading end. */
async function startReading(pages: Parameters<typeof userChooses>[0]) {
  await startExpenses();
  await setScanning(true);
  await openNewExpenseAtRest();
  userChooses(pages);
  const readOn = hold('recognize 0');
  await scanButton().tap();
  expect(showsReading()).toBe(true);
  return readOn;
}

// Android shows no alert that comes while the app is in the background, not later either.
describe('a scan whose text is there while the app is in the background', () => {
  /** What the app has listening to AppState's change, and has not taken off. */
  const listeners = () => {
    const listen = jest.mocked(AppState.addEventListener);
    return listen.mock.results.filter(
      ({ value }) => value.remove.mock.calls.length === 0,
    ).length;
  };

  test('fills in the form and shows its alert once the user is back', async () => {
    const readOn = await startReading([NO_TOTAL]);
    const before = listeners();
    await goesToBackground();
    readOn();
    await settle();
    expect(alerts.shown()).toEqual([]);

    await comesToForeground();
    expect(alerts.shown().map(([title]) => title)).toEqual([
      'Unable to Read Total',
    ]);
    expect(formShows()).toEqual({ ...DELI_FILLED, amount: '' });
    expect(showsReading()).toBe(false);
    expect(listeners()).toBe(before);
  });

  test('says and leaves nothing when the form was closed meanwhile', async () => {
    const readOn = await startReading([NO_TOTAL]);
    await goesToBackground();
    const before = listeners();
    readOn();
    await settle();
    expect(listeners()).toBe(before + 1);

    await pressBack();
    await expectFormClosed();
    await settle();
    expect(listeners()).toBeLessThanOrEqual(before);
    await comesToForeground();
    expect(alerts.shown()).toEqual([]);
  });
});

// The dialog starts anew when it is given another date, and drops the day the user has tapped.
test('the date dialog keeps the day the user is choosing while a scan fills in the date', async () => {
  const readOn = await startReading([DELI]);
  await fireEvent.press(
    within(dateFieldView()).getByRole('button', { name: 'Date' }),
  );
  const dialog = () =>
    nativeViews(/ExpoUI/).find(({ props }) => props.initialDate !== undefined)!;
  const startsFrom = dialog().props.initialDate;

  readOn();
  await scanEnds();
  expect(formShows()).toEqual(DELI_FILLED);
  expect(dialog().props.initialDate).toBe(startsFrom);
});

// TalkBack offers the actions of a disabled button too.
test('a TalkBack action opens nothing on a form that has not finished opening', async () => {
  await startExpenses();
  await setScanning(true);
  await openNewExpense();
  expect(scanButton().disabled).toBe(true);
  await doScreenReaderAction(PHOTO);
  expect(opened()).toEqual([]);
});
