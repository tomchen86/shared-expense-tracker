import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Alert } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { writeData } from '../acceptance/backup-app';
import {
  expectFormClosed,
  openNewExpense,
  press,
  resetPhone,
  restart,
  startExpenses,
  watchAlerts,
} from '../acceptance/ledger-expense-app';
import {
  expensesRoot,
  phoneDatabaseWithReads,
} from '../acceptance/ledger-expense-list-app';
import {
  DELI,
  openNewExpenseAtRest,
  scanButton,
  scanEnds,
  setScanning,
} from '../acceptance/ledger-scan-app';
import {
  hold,
  letAllGo,
  resetScanner,
  userChooses,
} from '../acceptance/receipt-scanner-stand-in';
import {
  FIRST_EXPENSE_HINT,
  INVITE_HINT,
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
import { nativeViews, tapTab } from '../acceptance/shell-tabs-app';
import { resetTips } from '../acceptance/tip-stand-in';
import type { Seed } from '../../src/shell/e2e-seed';
import type { Database } from '../../src/storage';

// What the acceptance tests of the hints leave open: the phone cannot save that one has shown, what
// happens before a screen has come to rest, what the hints cost a phone that awaits none, and a
// phone that reads or answers slowly.

let mockOpen: () => Promise<Database>;
let mockListRenders = 0;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('../acceptance/receipt-scanner-stand-in'),
);

jest.mock('../../src/ui/system-tip', () =>
  jest.requireActual('../acceptance/tip-stand-in'),
);

// Counts how often the Expenses tab draws its list.
jest.mock('../../src/ledger/list-period-ui', () => {
  const actual = jest.requireActual<
    typeof import('../../src/ledger/list-period-ui')
  >('../../src/ledger/list-period-ui');
  return {
    ...actual,
    PeriodList: (props: Parameters<typeof actual.PeriodList>[0]) => {
      mockListRenders += 1;
      return actual.PeriodList(props);
    },
  };
});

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

beforeEach(async () => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-hints-'));
  // The hints that say what can be done have shown, as after any seed without `firstHints`.
  const database = path.join(directory, 'app.db');
  await writeData({ database, temporary: directory }, {});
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

test('a phone that awaits no hint draws no list again for one, with the setting off or its hint seen', async () => {
  /** What the time in which a hint could come costs, once the user is back on the Expenses tab. */
  const rendersAtRest = async () => {
    await tapTab('Settings');
    await tapTab('Expenses');
    await settle();
    mockListRenders = 0;
    await timePasses();
    return mockListRenders;
  };
  await startExpenses();
  expect(await rendersAtRest()).toBe(0);

  await setScanning(true);
  // The counter does count: here the hint comes.
  expect(await rendersAtRest()).toBeGreaterThan(0);
  expect(hints()).toEqual([PLUS_HINT]);
  await closeHint();
  expect(await rendersAtRest()).toBe(0);
});

test('the hints of the Expenses tab cost reads, and draw the list as the total is scrolled away, only on a phone that has not shown them', async () => {
  /** What a phone that holds this does for the hint of the first expense and for that of the total. */
  const cost = async (name: string, seed: Seed) => {
    const database = path.join(directory, name);
    await writeData({ database, temporary: directory }, seed);
    const read = { any: 0, five: 0 };
    mockOpen = async () => {
      const phone = phoneDatabaseWithReads(database);
      const all: Database['all'] = (sql, parameters) => {
        if (/EXISTS \(SELECT 1 FROM expenses\)/.test(sql)) read.any += 1;
        if (/LIMIT 5$/.test(sql)) read.five += 1;
        return phone.all(sql, parameters);
      };
      return { ...phone, all };
    };
    const app = await startExpenses();
    const scrollTo = (y: number) =>
      fireEvent.scroll(nativeViews(/^RCTScrollView$/, expensesRoot())[0], {
        nativeEvent: {
          contentOffset: { x: 0, y },
          contentSize: { width: 400, height: 2000 },
          layoutMeasurement: { width: 400, height: 800 },
        },
      });
    await scrollTo(-96);
    await settle();
    mockListRenders = 0;
    await scrollTo(600);
    await settle();
    await app.unmount();
    return { ...read, draws: mockListRenders };
  };
  expect(await cost('shown.db', {})).toEqual({ any: 0, five: 0, draws: 0 });
  // The counters do count.
  const awaited = await cost('new.db', { firstHints: true });
  for (const count of Object.values(awaited)) expect(count).toBeGreaterThan(0);
});

test('a screen that comes back is waited for again', async () => {
  const app = await startExpenses();
  await setScanning(true);
  // More than one screen may ask whether the phone can scan.
  for (let asked = 0; asked < 9; asked += 1) hold('android');
  await restart(app);
  await comesToRest();
  await tapTab('Settings');
  await tapTab('Expenses');

  letAllGo();
  await settle();
  expect(hints()).toEqual([]);
  await timePasses();
  expect(hints()).toEqual([PLUS_HINT]);
});

test('the scan button says nothing while it scans, when the user was faster than its hint', async () => {
  await startExpenses();
  await setScanning(true);
  await openNewExpenseAtRest();
  userChooses([DELI]);
  const readOn = hold('recognize 0');
  await scanButton().tap();
  await timePasses();
  expect(scanButton().disabled).toBe(true);
  expect(hints()).toEqual([]);

  readOn();
  await scanEnds();
  await timePasses();
  expect(hints()).toEqual([SCAN_HINT]);
});

test.each([
  [
    'the Expenses tab',
    /EXISTS \(SELECT 1 FROM expenses\)/,
    async () => {},
    FIRST_EXPENSE_HINT,
  ],
  [
    'a group’s screen',
    /FROM group_members\s+WHERE groupId = \? AND removed = 1/,
    async () => {
      await tapTab('Groups');
      // Its title waits for the read too.
      await fireEvent.press(
        screen.getByRole('button', { name: 'Open Brisbane' }),
      );
      await settle();
    },
    INVITE_HINT,
  ],
])(
  'a slow read on %s brings no later hint first',
  async (_, slow, open, hint) => {
    const database = path.join(directory, 'new.db');
    await writeData(
      { database, temporary: directory },
      { name: 'Taylor', groups: [{ name: 'Brisbane' }], firstHints: true },
    );
    let held = 0;
    let readOn = () => {};
    const isRead = new Promise<void>((resolve) => {
      readOn = resolve;
    });
    mockOpen = async () => {
      const phone = phoneDatabaseWithReads(database);
      const all: Database['all'] = async (sql, parameters) => {
        if (slow.test(sql)) {
          held += 1;
          await isRead;
        }
        return phone.all(sql, parameters);
      };
      return { ...phone, all };
    };
    await startExpenses();
    await setScanning(true);
    await open();
    await comesToRest();
    expect(held).toBeGreaterThan(0);
    expect(hints()).toEqual([]);

    await act(async () => readOn());
    await timePasses();
    expect(hints()).toEqual([hint]);
  },
);

test('the hint of + shows on a screen long at rest, once the phone has said that it can scan', async () => {
  const app = await startExpenses();
  await setScanning(true);
  // More than one screen may ask whether the phone can scan.
  for (let asked = 0; asked < 9; asked += 1) hold('android');
  await restart(app);
  await comesToRest();
  await timePasses();
  expect(hints()).toEqual([]);

  letAllGo();
  await settle();
  await timePasses();
  expect(hints()).toEqual([PLUS_HINT]);
});
