import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fireEvent, screen } from '@testing-library/react-native';
import type { Database } from '../../src/storage';
import {
  DISCARD_CHANGES,
  addExpense,
  addExpenseButton,
  expectForm,
  expectFormClosed,
  fillForm,
  formButton,
  formCurrency,
  formTitle,
  nameOf,
  openEditExpense,
  openNewExpense,
  phoneDatabase,
  press,
  resetPhone,
  restart,
  setAppLanguage,
  setRegionCurrency,
  swipeFormDown,
  startExpenses,
  storedExpenses,
  watchAlerts,
} from './ledger-expense-app';
import { startWithGroups } from './ledger-group-expense-app';
import { leaveAndComeBack } from './ledger-list-period-app';
import {
  DELI,
  DELI_FILLED,
  EMPTY,
  FILE,
  GROCER,
  GROCER_FILLED,
  IN_EUROS,
  NO_TOTAL,
  PHOTO,
  REFUND,
  SCAN,
  SIGN,
  doScan,
  findScanButton,
  formComesToRest,
  formShows,
  openNewExpenseAtRest,
  openNewExpenseIn,
  opened,
  rightOfHeader,
  saidFinished,
  scanButton,
  scanEnds,
  setScanning,
  showsReading,
  stopButton,
  stopReading,
} from './ledger-scan-app';
import { announcements, wait } from './ledger-trash-app';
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
import { iconNames } from './shell-actions-app';
import { allowWrites, holdWrites, settle } from './shell-appearance-app';
import { linesIn } from './ledger-expense-list-app';
import { nativeViews } from './shell-tabs-app';
import { tapAddButton } from './swift-menu-app';

// The scan button on New Expense, what it starts, and what a scan says (LEDGER-575.1 to
// LEDGER-579.1, LEDGER-582.1 to LEDGER-584.1, LEDGER-587.1). What a scan fills in is in
// ledger-scan-fill.test.tsx, and Android's own button in ledger-scan-button-android.test.tsx.
//
// Runs on iOS. Each test starts the app on a phone database file of its own, in Taipei on
// 2026-10-30, in a region whose currency is USD, unless it says otherwise. The phone below the
// app is the stand-in's: `onAndroid` makes it one whose document camera is Google's.

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('./receipt-scanner-stand-in'),
);

// Not virtual, as in ledger-expense-form.test.tsx.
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

let directory: string;
let alerts: ReturnType<typeof watchAlerts>;
/** What the database waits for before it answers a read. */
let reads: Promise<void>;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-button-'));
  const file = path.join(directory, 'app.db');
  reads = Promise.resolve();
  mockOpen = async () => {
    const database = await phoneDatabase(file);
    return {
      ...database,
      all: async (sql, parameters) => {
        await reads;
        return database.all(sql, parameters);
      },
    };
  };
  allowWrites();
  resetPhone();
  resetScanner();
  alerts = watchAlerts();
});

afterEach(async () => {
  letAllGo();
  await settle();
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

/** Starts the app, turns the setting on and opens New Expense. */
async function openForm() {
  const app = await startExpenses();
  await setScanning(true);
  await openNewExpenseAtRest();
  return app;
}

/** The last alert's title, its message, and the texts of its buttons in no order. */
const lastAlert = () => ({
  alert: alerts.shown().at(-1),
  buttons: alerts
    .buttons()
    .map(([text]) => text)
    .sort(),
});

const [DISCARD] = DISCARD_CHANGES;
const OK = ['OK'];
const OTHER_WAYS = [PHOTO, FILE, 'Cancel'].sort();
const TOTAL_NOT_READ = [
  'Unable to Read Total',
  'No total in USD could be read from the receipt. Check the amount.',
];
const NOT_READ = [
  'Unable to Read Receipt',
  'Try again, or enter the details yourself.',
];

// Where the button is

test.each([
  { from: 'the Expenses tab', open: openNewExpense },
  { from: 'a group’s screen', open: () => openNewExpenseIn('Brisbane') },
])(
  '[LEDGER-575.1] [SHELL-114.1] shows the scan button left of Add while the setting is on, on a form opened from $from',
  async ({ open }) => {
    await startWithGroups({ Brisbane: ['Casey'] });
    const look = async () => {
      await open();
      const seen = rightOfHeader();
      await press('Cancel');
      await expectFormClosed();
      return seen;
    };

    const off = await look();
    await setScanning(true);
    const on = await look();

    const add = { name: 'Add', icon: 'checkmark', variant: 'prominent' };
    const scan = { name: SCAN, icon: 'doc.viewfinder', variant: 'plain' };
    expect(off).toEqual([add]);
    expect(on).toEqual([scan, add]);
  },
);

test('[LEDGER-575.1] has no scan button on Edit Expense', async () => {
  await openForm();
  expect(findScanButton()).toBeDefined();
  await press('Cancel');
  await addExpense();
  const [{ id }] = await storedExpenses();

  await openEditExpense(id);

  expect(formTitle()).toBe('Edit Expense');
  expect(rightOfHeader().map(({ name }) => name)).toEqual(['Save']);
});

test('[LEDGER-575.1] has no scan button on a phone that cannot scan, nor before the phone has answered', async () => {
  const app = await openForm();
  expect(findScanButton()).toBeDefined();

  onAndroid('ready', 27);
  const tooOld = await restart(app);
  await openNewExpense();
  expect(rightOfHeader().map(({ name }) => name)).toEqual(['Add']);

  onAndroid('ready', 28);
  // More than one screen may ask.
  for (let asked = 0; asked < 9; asked += 1) hold('android');
  await restart(tooOld);
  await openNewExpense();
  expect(rightOfHeader().map(({ name }) => name)).toEqual(['Add']);

  letAllGo();
  await settle();
  expect(findScanButton()).toBeDefined();
});

test('[LEDGER-575.1] has a scan button only where the form’s currency has two decimal places', async () => {
  let app = await openForm();
  const seen: [string, boolean][] = [];
  for (const currency of ['JPY', 'KWD', 'XAU', null]) {
    setRegionCurrency(currency);
    app = await restart(app);
    await openNewExpense();
    seen.push([formCurrency(), findScanButton() !== undefined]);
  }
  expect(seen).toEqual([
    ['JPY', false],
    ['KWD', false],
    ['USD', true],
    ['USD', true],
  ]);

  // The form that is open stays in USD.
  await leaveAndComeBack(() => setRegionCurrency('JPY'));
  expect(formCurrency()).toBe('USD');
  expect(findScanButton()).toBeDefined();
});

// The two gestures

test('[LEDGER-576.1] opens the document camera on a tap, and no picker', async () => {
  await openForm();
  userChooses(null);

  await scanButton().tap();
  await scanEnds();

  expect(opened()).toEqual(['camera']);
});

test('[LEDGER-577.1] offers a photo and a file when it is held, and opens the one chosen', async () => {
  await openForm();

  expect(await scanButton().hold()).toEqual([PHOTO, FILE]);
  expect(opened()).toEqual([]);

  userChooses(null);
  await scanButton().choose(PHOTO);
  await scanEnds();
  expect(opened()).toEqual(['photos']);

  userChooses(null);
  await scanButton().choose(FILE);
  await scanEnds();
  expect(opened()).toEqual(['photos', 'files']);
});

// When it is disabled

test('[LEDGER-578.1] disables the button until the form has finished opening', async () => {
  await startExpenses();
  await setScanning(true);

  await openNewExpense();
  expect(scanButton().disabled).toBe(true);
  await scanButton().tap();
  expect(await scanButton().hold()).toEqual([]);
  expect(opened()).toEqual([]);

  await formComesToRest();
  expect(scanButton().disabled).toBe(false);
  userChooses(null);
  await scanButton().choose(PHOTO);
  expect(opened()).toEqual(['photos']);
});

test('[LEDGER-578.1] enables the button of a form that came to rest before its data was read', async () => {
  await startExpenses();
  await setScanning(true);
  let answer: () => void = () => undefined;
  reads = new Promise((resolve) => {
    answer = resolve;
  });
  await tapAddButton(addExpenseButton());
  await settle();

  for (const view of nativeViews(/^RNS(Modal)?Screen$/))
    await fireEvent(view, 'appear');
  await settle();
  expect(screen.queryByLabelText('Expense title')).toBeNull();

  answer();
  await expectForm('New Expense');
  await settle();
  expect(scanButton().disabled).toBe(false);
});

test.each([
  ['its text was read', () => userChooses([DELI])],
  ['it was cancelled', () => userChooses(null)],
  [
    'it could not be read',
    () => {
      userChooses([DELI]);
      failAt('open 0');
    },
  ],
])(
  '[LEDGER-578.1] disables the button from the tap on until the scan has ended because %s',
  async (_, end) => {
    onAndroid('ready');
    await openForm();
    end();
    const answer = hold('find camera');

    await scanButton().tap();
    expect(scanButton().disabled).toBe(true);
    await wait(4000);
    expect(scanButton().disabled).toBe(true);
    // Neither gesture does anything meanwhile.
    await scanButton().tap();
    expect(await scanButton().hold()).toEqual([]);

    const camera = hold('choose');
    answer();
    await settle();
    expect(opened()).toEqual(['camera']);
    expect(scanButton().disabled).toBe(true);
    camera();
    await scanEnds();

    expect(scanButton().disabled).toBe(false);
    expect(opened()).toEqual(['camera']);
    expect(await scanButton().hold()).toEqual([PHOTO, FILE]);
  },
);

test('[LEDGER-578.1] disables the button while the expense is being saved, and until it cannot be', async () => {
  await openForm();
  await fillForm({ title: 'Coffee run', amount: '8.75' });
  expect(scanButton().disabled).toBe(false);
  const writes = holdWrites();

  await press('Add');
  expect(formButton('Cancel').disabled).toBe(true);
  expect(scanButton().disabled).toBe(true);

  await writes.fail();
  await settle();
  expect(formButton('Cancel').disabled).toBe(false);
  expect(scanButton().disabled).toBe(false);
});

test('[LEDGER-578.1] gives the next form a button that works, while the closed one’s receipt is still being read', async () => {
  await openForm();
  userChooses([DELI]);
  const reading = hold('recognize 0');
  await scanButton().tap();
  expect(scanButton().disabled).toBe(true);
  const copies = hold('give back');
  await press('Cancel');
  await expectFormClosed();

  // Also while the closed one's copies are still being deleted.
  await openNewExpenseAtRest();
  expect(scanButton().disabled).toBe(false);

  userChooses(null);
  await scanButton().choose(PHOTO);
  copies();
  reading();
  await scanEnds();
  expect(opened()).toEqual(['camera', 'photos']);
});

// While it reads

test.each([
  ['its text is read', undefined],
  ['it cannot be read', new Error('no text')],
])(
  '[LEDGER-579.1] shows on top of the form that it reads a photo, until %s',
  async (_, error) => {
    await openForm();
    userChooses([DELI]);
    const picker = hold('choose');
    const reading = hold('recognize 0');

    await scanButton().choose(PHOTO);
    expect(opened()).toEqual(['photos']);
    expect(showsReading()).toBe(false);

    picker();
    await settle();
    expect(showsReading()).toBe(true);
    expect(iconNames(stopButton()!, 'ios')).toEqual(['stop.circle']);
    expect(announcements().filter((text) => /^Reading/.test(text))).toEqual([
      'Reading Receipt…',
    ]);

    reading(error);
    await scanEnds();
    expect(showsReading()).toBe(false);
    expect(announcements().filter((text) => /^Reading/.test(text))).toEqual([
      'Reading Receipt…',
    ]);
  },
);

test.each([
  ['the picker is closed', null],
  ['11 photos are chosen', Array.from({ length: 11 }, () => DELI)],
])('[LEDGER-579.1] never says that it reads when %s', async (_, chosen) => {
  await openForm();
  userChooses(chosen);
  const picker = hold('choose');
  const copies = hold('give back');

  await scanButton().choose(PHOTO);
  picker();
  await settle();
  // The scan has not ended while the copies are being deleted.
  expect(scanButton().disabled).toBe(true);
  expect(showsReading()).toBe(false);

  copies();
  await scanEnds();
  expect(showsReading()).toBe(false);
  expect(announcements()).not.toContain('Reading Receipt…');
});

test('[LEDGER-579.1] lets the user fill in the form and add the expense while it reads', async () => {
  await openForm();
  userChooses([DELI]);
  hold('recognize 0');
  await scanButton().tap();
  expect(showsReading()).toBe(true);

  await fillForm({ title: 'Coffee run', amount: '8.75' });
  await press('Add');
  await expectFormClosed();

  expect(await storedExpenses()).toEqual([
    expect.objectContaining({
      title: 'Coffee run',
      amountMinor: 875,
      currency: 'USD',
      date: '2026-10-30',
    }),
  ]);
});

test('[LEDGER-579.1] goes on reading while the user is in another app', async () => {
  await openForm();
  userChooses([DELI]);
  const reading = hold('recognize 0');
  await scanButton().tap();

  await leaveAndComeBack();
  expect(showsReading()).toBe(true);
  expect(scanButton().disabled).toBe(true);

  reading();
  await scanEnds();
  expect(formShows()).toEqual(DELI_FILLED);
});

// Ending it

test('[LEDGER-587.1] stops reading, and fills in and says nothing when the text comes after all', async () => {
  await openForm();
  await fillForm({ title: 'Lunch' });
  userChooses([DELI, GROCER]);
  const reading = hold('recognize 0');
  await scanButton().choose(PHOTO);
  expect(showsReading()).toBe(true);
  const copies = hold('give back');

  await stopReading();
  // At once, also while the copies are still being deleted.
  expect(showsReading()).toBe(false);
  expect(scanButton().disabled).toBe(false);

  copies();
  reading();
  await settle();
  await settle();
  expect(formShows()).toEqual({ ...EMPTY, title: 'Lunch' });
  expect(showsReading()).toBe(false);
  expect(scanButton().disabled).toBe(false);
  expect(alerts.shown()).toEqual([]);
  expect(saidFinished()).toBe(0);
  expect(scanner.calls).not.toContain('open 1');
  expect(holdsACopy()).toBe(false);
});

test('[LEDGER-587.1] scans another receipt after the reading of the first was stopped', async () => {
  await openForm();
  userChooses([DELI]);
  const reading = hold('recognize 0');
  await scanButton().tap();
  await stopReading();

  userChooses([GROCER]);
  const second = hold('recognize 0');
  await scanButton().choose(PHOTO);
  expect(showsReading()).toBe(true);
  // The first one's text comes while the second is being read.
  reading();
  await settle();
  expect(showsReading()).toBe(true);
  expect(scanButton().disabled).toBe(true);
  expect(formShows()).toEqual(EMPTY);

  second();
  await scanEnds();
  expect(formShows()).toEqual(GROCER_FILLED);
  expect(alerts.shown()).toEqual([]);
});

test.each([
  [
    'the expense is being saved',
    async () => {
      await fillForm({ title: 'Coffee run', amount: '8.75' });
      const writes = holdWrites();
      await press('Add');
      expect(showsReading()).toBe(false);
      return writes.release;
    },
  ],
  [
    'the form is closed with Cancel',
    async () => {
      await press('Cancel');
      await expectFormClosed();
      return async () => undefined;
    },
  ],
  [
    'a changed form is discarded',
    async () => {
      await fillForm({ title: 'Lunch' });
      await press('Cancel');
      await alerts.choose('Discard');
      await expectFormClosed();
      return async () => undefined;
    },
  ],
  [
    'the form is swiped down',
    async () => {
      await swipeFormDown();
      await expectFormClosed();
      return async () => undefined;
    },
  ],
])(
  '[LEDGER-587.1] ends the scan itself once %s, not only what it does to the form',
  async (_, leave) => {
    await openForm();
    userChooses([DELI, GROCER]);
    const reading = hold('recognize 0');
    await scanButton().choose(PHOTO);
    expect(holdsACopy()).toBe(true);

    const goOn = await leave();
    await settle();
    expect(holdsACopy()).toBe(false);

    reading();
    await settle();
    await settle();
    expect(scanner.calls).not.toContain('open 1');
    await goOn();
    await expectFormClosed();
    expect(alerts.shown().filter(([title]) => title !== DISCARD)).toEqual([]);
    expect(saidFinished()).toBe(0);
  },
);

test.each([
  [
    'Add was tapped',
    async () => {
      await fillForm({ title: 'Coffee run', amount: '8.75' });
      return () => press('Add');
    },
  ],
  ['the form was closed with Cancel', async () => () => press('Cancel')],
  ['the form was swiped down', async () => swipeFormDown],
])(
  '[LEDGER-587.1] opens no camera once %s before the phone has said how it stands',
  async (_, prepare) => {
    onAndroid('ready');
    await openForm();
    const leave = await prepare();
    const answer = hold('find camera');
    await scanButton().tap();
    expect(scanner.calls).toContain('find camera');

    await leave();
    await expectFormClosed();
    answer();
    await settle();
    await settle();

    expect(opened()).toEqual([]);
    expect(alerts.shown()).toEqual([]);
  },
);

test('[LEDGER-587.1] goes on reading when the user taps Cancel and then keeps editing', async () => {
  await openForm();
  await fillForm({ title: 'Lunch' });
  userChooses([DELI]);
  const reading = hold('recognize 0');
  await scanButton().tap();

  await press('Cancel');
  expect(alerts.shown().map(([title]) => title)).toEqual([DISCARD]);
  await alerts.choose('Keep Editing');
  expect(showsReading()).toBe(true);

  reading();
  await scanEnds();
  expect(formShows()).toEqual({ ...DELI_FILLED, title: 'Lunch' });
});

// What is said

test('[LEDGER-582.1] fills in the rest and says that no total could be read', async () => {
  await openForm();

  await doScan([NO_TOTAL]);

  expect(formShows()).toEqual({ ...DELI_FILLED, amount: '' });
  expect(alerts.shown()).toEqual([TOTAL_NOT_READ]);
  expect(lastAlert().buttons).toEqual(OK);
  // The alert says that the reading has ended.
  expect(saidFinished()).toBe(0);
});

test.each([
  ['a receipt in euros', IN_EUROS],
  ['a refund', REFUND],
  ['a shop’s sign', SIGN],
])(
  '[LEDGER-582.1] leaves the form as it is and says that no total could be read from %s',
  async (_, page) => {
    await openForm();
    await fillForm({ title: 'Lunch' });

    await doScan([page]);

    expect(formShows()).toEqual({ ...EMPTY, title: 'Lunch' });
    expect(alerts.shown()).toEqual([TOTAL_NOT_READ]);
    expect(lastAlert().buttons).toEqual(OK);
    await alerts.choose('OK');
    expect(formShows()).toEqual({ ...EMPTY, title: 'Lunch' });
  },
);

test('[LEDGER-582.1] reads the total in the form’s currency, and names that currency when there is none', async () => {
  setRegionCurrency('EUR');
  await openForm();
  expect(formCurrency()).toBe('EUR');

  await doScan([IN_EUROS]);
  expect(formShows()).toEqual(DELI_FILLED);
  expect(alerts.shown()).toEqual([]);

  await doScan([NO_TOTAL]);
  expect(formShows()).toEqual({ ...DELI_FILLED, amount: '' });
  expect(alerts.shown()).toEqual([
    [
      'Unable to Read Total',
      'No total in EUR could be read from the receipt. Check the amount.',
    ],
  ]);
});

const cannotUseTheCamera = () => {
  scanner.camera = false;
};
const REASONS: [string, () => void, string[], string[]][] = [
  [
    'its page cannot be opened',
    () => {
      userChooses([DELI]);
      failAt('open 0');
    },
    NOT_READ,
    OK,
  ],
  [
    'it has 11 pages',
    () => userChooses(Array.from({ length: 11 }, () => DELI)),
    ['Unable to Read Receipt', 'A receipt can have up to 10 pages.'],
    OK,
  ],
  [
    'the app may not use the camera',
    cannotUseTheCamera,
    [
      'Camera Access Needed',
      'To scan, allow camera access for this app in the Settings app, or choose a photo or a file.',
    ],
    OTHER_WAYS,
  ],
  [
    'the document camera is not downloaded yet',
    () => onAndroid('notDownloaded'),
    [
      'Unable to Scan',
      "The scanner isn't downloaded yet. Connect to the internet and try again in a moment, or choose a photo or a file.",
    ],
    OTHER_WAYS,
  ],
  [
    'the phone has no scanner',
    () => onAndroid('none'),
    [
      'Unable to Scan',
      "This phone can't scan with the camera. Choose a photo or a file instead.",
    ],
    OTHER_WAYS,
  ],
];

test.each(REASONS)(
  '[LEDGER-583.1] says once, and changes no field, that %s',
  async (_, prepare, alert, buttons) => {
    await openForm();
    await fillForm({ title: 'Lunch' });
    prepare();

    await scanButton().tap();
    await scanEnds();

    expect(alerts.shown()).toEqual([alert]);
    expect(lastAlert().buttons).toEqual(buttons);
    expect(formShows()).toEqual({ ...EMPTY, title: 'Lunch' });
    expect(showsReading()).toBe(false);
    expect(saidFinished()).toBe(0);
  },
);

test.each(REASONS.filter(([, , , buttons]) => buttons === OTHER_WAYS))(
  '[LEDGER-583.1] gets to a photo and to a file from its message that %s',
  async (_, prepare, alert) => {
    await openForm();
    prepare();

    await scanButton().tap();
    await scanEnds();
    await alerts.choose('Cancel');
    expect(alerts.shown()).toEqual([alert]);
    expect(opened()).toEqual([]);

    await scanButton().tap();
    await scanEnds();
    userChooses(null);
    await alerts.choose(FILE);
    await scanEnds();
    expect(opened()).toEqual(['files']);

    await scanButton().tap();
    await scanEnds();
    userChooses([DELI]);
    const reading = hold('recognize 0');
    await alerts.choose(PHOTO);
    // It is a scan like the others: the button waits for it and the form says that it reads.
    expect(scanButton().disabled).toBe(true);
    expect(showsReading()).toBe(true);
    reading();
    await scanEnds();
    expect(opened()).toEqual(['files', 'photos']);
    expect(formShows()).toEqual(DELI_FILLED);
    expect(alerts.shown()).toEqual([alert, alert, alert]);
  },
);

// Traditional Chinese

test('[LEDGER-575.1] [LEDGER-577.1] [LEDGER-579.1] [LEDGER-582.1] names the button, what it offers, the reading, its end and the missing total in Traditional Chinese', async () => {
  await openForm();
  await leaveAndComeBack(() => setAppLanguage('zh-Hant'));
  userChooses([IN_EUROS]);
  const reading = hold('recognize 0');

  expect(await scanButton('掃描收據').hold()).toEqual(['選擇照片', '選擇檔案']);
  await scanButton('掃描收據').tap();
  expect(linesIn(screen.container)).toContain('正在讀取收據…');
  expect(nameOf(stopButton()!)).toBe('停止讀取');
  expect(announcements()).toContain('正在讀取收據…');
  reading();
  await settle();
  await settle();

  expect(alerts.shown()).toEqual([
    ['無法讀取總額', '無法從收據讀出 USD 總額，請確認金額。'],
  ]);
  expect(lastAlert().buttons).toEqual(['好']);
});

const IN_CHINESE = [
  ['無法讀取收據', '請再試一次，或自行輸入。'],
  ['無法讀取收據', '一張收據最多可有 10 頁。'],
  [
    '需要相機使用權限',
    '如要掃描收據，請在「設定」中允許此應用程式使用相機，或改選照片或檔案。',
  ],
  [
    '無法掃描',
    '掃描功能還沒下載好。請連上網路，過一會兒再試，或改選照片或檔案。',
  ],
  ['無法掃描', '這部手機不能用相機掃描。請改選照片或檔案。'],
];

test.each(
  REASONS.map(
    ([reason, prepare, , buttons], index) =>
      [
        reason,
        prepare,
        IN_CHINESE[index],
        buttons === OK ? ['好'] : ['選擇照片', '選擇檔案', '取消'].sort(),
      ] as const,
  ),
)(
  '[LEDGER-583.1] says in Traditional Chinese that %s',
  async (_, prepare, alert, buttons) => {
    await openForm();
    await leaveAndComeBack(() => setAppLanguage('zh-Hant'));
    prepare();

    await scanButton('掃描收據').tap();
    await settle();

    expect(alerts.shown()).toEqual([alert]);
    expect(lastAlert().buttons).toEqual(buttons);
  },
);

// Nothing to say

test('[LEDGER-584.1] says nothing and changes nothing when the camera or a picker is closed', async () => {
  await openForm();
  await fillForm({ title: 'Lunch' });

  for (const start of [
    () => scanButton().tap(),
    () => scanButton().choose(PHOTO),
    () => scanButton().choose(FILE),
  ]) {
    userChooses(null);
    await start();
    await scanEnds();
  }

  expect(opened()).toEqual(['camera', 'photos', 'files']);
  expect(formShows()).toEqual({ ...EMPTY, title: 'Lunch' });
  expect(alerts.shown()).toEqual([]);
  expect(saidFinished()).toBe(0);
});

const LATE_ENDS: [string, typeof DELI, Error | undefined][] = [
  ['the text is read', DELI, undefined],
  ['a text without a total is read', NO_TOTAL, undefined],
  ['it cannot be read', DELI, new Error('no text')],
];

test.each(LATE_ENDS)(
  '[LEDGER-584.1] says nothing and fills nothing in on the next form when, after its form was closed, %s',
  async (_, chosen, error) => {
    await openForm();
    userChooses([chosen]);
    const reading = hold('recognize 0');
    await scanButton().tap();
    expect(showsReading()).toBe(true);
    await press('Cancel');
    await expectFormClosed();
    await openNewExpense();

    reading(error);
    await settle();
    await settle();

    expect(holdsACopy()).toBe(false);
    expect(formShows()).toEqual(EMPTY);
    expect(showsReading()).toBe(false);
    expect(
      announcements().filter((text) => /^Reading/.test(text)),
    ).toHaveLength(1);
    expect(alerts.shown()).toEqual([]);
  },
);

test.each(
  LATE_ENDS.flatMap(([end, chosen, error]) =>
    (['is being saved', 'has been saved'] as const).map(
      (when) => [end, when, chosen, error] as const,
    ),
  ),
)(
  '[LEDGER-584.1] says nothing and changes nothing when %s while the expense %s',
  async (_, when, chosen, error) => {
    await openForm();
    userChooses([chosen]);
    const reading = hold('recognize 0');
    await scanButton().tap();
    expect(showsReading()).toBe(true);
    await fillForm({ title: 'Coffee run', amount: '8.75' });
    const writes = when === 'is being saved' ? holdWrites() : undefined;
    await press('Add');
    if (!writes) await expectFormClosed();

    reading(error);
    await settle();
    await settle();
    expect(holdsACopy()).toBe(false);
    if (writes)
      expect(formShows()).toEqual({
        ...EMPTY,
        title: 'Coffee run',
        amount: '8.75',
      });

    await writes?.release();
    await expectFormClosed();
    expect(alerts.shown()).toEqual([]);
    expect(await storedExpenses()).toEqual([
      expect.objectContaining({
        title: 'Coffee run',
        amountMinor: 875,
        date: '2026-10-30',
      }),
    ]);
  },
);
