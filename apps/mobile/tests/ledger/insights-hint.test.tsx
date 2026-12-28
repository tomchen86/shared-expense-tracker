import { act, fireEvent } from '@testing-library/react-native';
import { applySeed, type Seed } from '../../src/shell/e2e-seed';
import { ensureLocalIdentity } from '../../src/shell/identity';
import type { Database } from '../../src/storage';
import {
  newPhone,
  removePhones,
  resetPhones,
  startOn,
  takePhone,
  writeData,
  type Phone,
} from '../acceptance/backup-app';
import { resetPhone } from '../acceptance/ledger-expense-app';
import {
  allowReads,
  cards,
  expensesRoot,
  holdReads,
  listTotal,
  listTotalButton,
  phoneDatabaseWithReads,
} from '../acceptance/ledger-expense-list-app';
import {
  capsuleRow,
  setAmounts,
  turnPaidByMe,
} from '../acceptance/ledger-list-filter-app';
import { typeSearch } from '../acceptance/ledger-list-find-app';
import { choosePeriod } from '../acceptance/ledger-list-period-app';
import { letAllGo, resetScanner } from '../acceptance/receipt-scanner-stand-in';
import {
  INSIGHTS_HINT,
  PLUS_HINT,
  closeHint,
  comesToRest,
  hints,
  timePasses,
} from '../acceptance/scan-hint-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from '../acceptance/shell-appearance-app';
import { nativeViews, tapTab } from '../acceptance/shell-tabs-app';
import { resetTips } from '../acceptance/tip-stand-in';

// What the acceptance tests of the hint beside the total leave open: an expense that arrives while a hint
// shows, what keeps the hint that + can be held back and what does not, and a total that is only partly
// in view. On iOS, on phones on which no hint has shown, on 2026-11-18.

type HostView = ReturnType<typeof listTotalButton>;

const TITLE_BAR = 96;
/** How high the title bar is now: on a phone it gets lower as a large title closes. */
let mockTitleBar = TITLE_BAR;
const mockBarListeners = new Set<() => void>();

/** The database as the app has it: the app hears of what is written through it. */
let mockAppDatabase: Database;
let mockOpen: () => Database;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () => (mockAppDatabase = mockOpen()),
}));

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('../acceptance/receipt-scanner-stand-in'),
);

jest.mock('../../src/ui/system-tip', () =>
  jest.requireActual('../acceptance/tip-stand-in'),
);

// As in list-filter-capsules.test.tsx: a test sends the native text change of the amounts directly.
jest.mock('@expo/ui/swift-ui', () => ({
  ...jest.requireActual('@expo/ui/swift-ui'),
  useNativeState: (value: string) => ({ value }),
}));

jest.mock('expo-router/react-navigation', () => {
  const { useSyncExternalStore } =
    jest.requireActual<typeof import('react')>('react');
  const subscribe = (listener: () => void) => {
    mockBarListeners.add(listener);
    return () => void mockBarListeners.delete(listener);
  };
  return {
    ...jest.requireActual<object>('expo-router/react-navigation'),
    useHeaderHeight: () => useSyncExternalStore(subscribe, () => mockTitleBar),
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

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  resetPhones();
  resetPhone();
  resetScanner();
  resetTips();
  allowReads();
  mockTitleBar = TITLE_BAR;
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
  mockOpen = () => phoneDatabaseWithReads(phone.database);
});

afterEach(async () => {
  letAllGo();
  await settle();
  jest.restoreAllMocks();
  await removePhones();
});

const spent = (count: number, date?: string): NonNullable<Seed['expenses']> =>
  Array.from({ length: count }, () => ({
    title: 'Groceries',
    amount: '10.00',
    date,
  }));

/** Starts the app on the Expenses tab of a phone that holds this; the tab has not come to rest. */
async function start(seed: Seed, { scans = false } = {}) {
  takePhone(phone);
  await writeData(phone, { ...seed, firstHints: true }, async (database) => {
    if (scans)
      await database.exec('UPDATE local_identity SET scansReceipts = 1');
  });
  await startOn(phone, { url: '/' });
  expect(hints()).toEqual([]);
}

/** One more expense is there, which this screen did not add. */
async function oneMoreArrives() {
  await act(async () => {
    const identity = await mockAppDatabase.transaction(ensureLocalIdentity);
    await applySeed(mockAppDatabase, identity, {
      expenses: spent(1),
      firstHints: true,
    });
  });
  await timePasses();
}

async function openTabAgain() {
  await tapTab('Settings');
  await tapTab('Expenses');
  await comesToRest();
}

/** Scrolls the list until this much of its top is out of sight. */
const scrollBy = (hidden: number) =>
  fireEvent.scroll(nativeViews(/^RCTScrollView$/, expensesRoot())[0], {
    nativeEvent: {
      contentOffset: { x: 0, y: hidden - TITLE_BAR },
      contentSize: { width: 400, height: 2000 },
      layoutMeasurement: { width: 400, height: 800 },
    },
  });

test('the hint of the total stays when one more expense arrives', async () => {
  await start({ expenses: spent(5) });
  await comesToRest();
  expect(hints()).toEqual([INSIGHTS_HINT]);
  await oneMoreArrives();
  expect(cards()).toHaveLength(6);
  expect(hints()).toEqual([INSIGHTS_HINT]);
});

test('the hint of + stays when the fifth expense arrives, and that of the total comes with the next visit', async () => {
  await start({ expenses: spent(4) }, { scans: true });
  await comesToRest();
  expect(hints()).toEqual([PLUS_HINT]);
  await oneMoreArrives();
  expect(cards()).toHaveLength(5);
  expect(hints()).toEqual([PLUS_HINT]);
  await closeHint();
  await timePasses();
  expect(hints()).toEqual([]);

  await openTabAgain();
  expect(hints()).toEqual([INSIGHTS_HINT]);
});

test.each([
  ['a search', () => typeSearch('Expenses', 'groceries')],
  ['the count of All Time', () => choosePeriod('Expenses', 'All Time')],
  [
    'a total that is scrolled away',
    async () => {
      await scrollBy(0);
      await scrollBy(600);
    },
  ],
])('%s keeps the hint of + back no longer', async (_, change) => {
  await start({ expenses: spent(5) }, { scans: true });
  await change();
  await timePasses();
  expect(hints()).toEqual([PLUS_HINT]);
});

test('a filter keeps the hint of + back no longer, though the count of five is not read yet', async () => {
  mockOpen = () => {
    const database = phoneDatabaseWithReads(phone.database);
    const all: Database['all'] = (sql, parameters) =>
      /LIMIT 5$/.test(sql)
        ? new Promise(() => {})
        : database.all(sql, parameters);
    return { ...database, all };
  };
  await start({ expenses: spent(5) }, { scans: true });
  await comesToRest();
  expect(hints()).toEqual([]);
  await turnPaidByMe(true);
  await timePasses();
  expect(hints()).toEqual([PLUS_HINT]);
});

test('no hint of the total shows over a search that is not answered yet', async () => {
  await start({ expenses: spent(5) });
  const reads = holdReads();
  await typeSearch('Expenses', 'groceries');
  await timePasses();
  expect(cards()).toHaveLength(5);
  expect(hints()).toEqual([]);
  await reads.release();
  await timePasses();
  expect(hints()).toEqual([]);
});

test('the hint of the total waits until the popover has closed in which the last amount was cleared', async () => {
  await start({ expenses: spent(5) });
  await setAmounts('Expenses', '1');
  const [popover] = capsuleRow(expensesRoot())!.queryAll(
    ({ props }) => typeof props.onIsPresentedChange === 'function',
  );
  const [capsule] = popover.queryAll(
    ({ props }) => typeof props.onButtonPress === 'function',
  );
  await fireEvent(capsule, 'buttonPress');
  const [lowest] = popover.queryAll(({ props }) => props.placeholder === 'Min');
  await fireEvent(lowest, 'textChange', { nativeEvent: { value: '' } });
  await timePasses();
  expect(hints()).toEqual([]);

  await fireEvent(popover, 'isPresentedChange', {
    nativeEvent: { isPresented: false },
  });
  await timePasses();
  expect(hints()).toEqual([INSIGHTS_HINT]);
});

const placed = (y: number) => ({ x: 0, y, width: 360, height: 44 });

test.each([
  ['the list is scrolled back', () => scrollBy(80)],
  [
    'a large title has closed',
    () =>
      act(async () => {
        mockTitleBar = TITLE_BAR - 1;
        for (const listener of mockBarListeners) listener();
      }),
  ],
  [
    'the total has moved down',
    (total: HostView) => fireEvent.layout(total, placed(61)),
  ],
])(
  'the hint waits while a part of the total is under the title bar, until %s',
  async (_, comesIntoView) => {
    await start({ expenses: spent(5) });
    // The system lays the top of the list out: the period row 20 down, and the total 60 further.
    const measured: HostView[] = [];
    for (let view = listTotalButton().parent; view; view = view.parent)
      if (view.props.onLayout) measured.push(view);
    const [total, row] = measured;
    await fireEvent.layout(row, placed(20));
    await fireEvent.layout(total, placed(60));
    await scrollBy(0);
    await scrollBy(81);
    await timePasses();
    expect(hints()).toEqual([]);

    await comesIntoView(total);
    await timePasses();
    expect(hints()).toEqual([INSIGHTS_HINT]);
  },
);

test('a total of 0.00 is an amount, and has the hint', async () => {
  await start({
    name: 'Taylor',
    groups: [{ name: 'Brisbane', members: ['Casey'] }],
    expenses: [
      ...spent(4, '2026-10-20'),
      {
        title: 'Dinner',
        amount: '30.00',
        group: 'Brisbane',
        paidBy: 'Taylor',
        splitBetween: ['Casey'],
      },
    ],
  });
  await comesToRest();
  expect(listTotal()).toEqual(['$0.00']);
  expect(hints()).toEqual([INSIGHTS_HINT]);
});

test('the total is the same button without its hint, with it and after it', async () => {
  await start({ expenses: spent(4) });
  await comesToRest();
  const button = listTotalButton();
  await oneMoreArrives();
  expect(hints()).toEqual([INSIGHTS_HINT]);
  expect(listTotalButton()).toBe(button);
  await closeHint();
  expect(listTotalButton()).toBe(button);
});
