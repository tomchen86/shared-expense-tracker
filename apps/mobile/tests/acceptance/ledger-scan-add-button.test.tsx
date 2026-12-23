import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { act, fireEvent, screen } from '@testing-library/react-native';
import type { Database } from '../../src/storage';
import {
  chooseOnAddButton,
  elementsAt,
  holdAddButton,
  runAddButtonAction,
} from './add-button-app';
import {
  openArchivedGroup,
  openArchivedGroups,
  pressRestoreGroup,
} from './group-archive-app';
import { showGroup } from './group-balances-app';
import { expectOpen, isOpen } from './group-details-app';
import { addGroupButton, expectNewGroupOpen } from './groups-app';
import {
  addExpenseButton,
  expectForm,
  expectFormClosed,
  fillForm,
  formCount,
  formTitle,
  press,
  resetPhone,
  restart,
  setRegionCurrency,
  startExpenses,
  storedExpenses,
  watchAlerts,
} from './ledger-expense-app';
import {
  allowReads,
  holdReads,
  phoneDatabaseWithReads,
} from './ledger-expense-list-app';
import {
  archiveGroup,
  groupAddButton,
  rowValue,
  startWithGroups,
  storedGroup,
} from './ledger-group-expense-app';
import { leaveAndComeBack } from './ledger-list-period-app';
import {
  DELI,
  DELI_FILLED,
  EMPTY,
  FILE,
  GROCER,
  GROCER_FILLED,
  NO_TOTAL,
  PHOTO,
  SCAN,
  formComesToRest,
  formShows,
  openNewExpenseAtRest,
  opened,
  scanEnds,
  setScanning,
} from './ledger-scan-app';
import { cancelStoreSheet, openStoreSheet } from './ledger-store-app';
import { actionLabels } from './ledger-trash-app';
import {
  hold,
  letAllGo,
  onAndroid,
  resetScanner,
  userChooses,
} from './receipt-scanner-stand-in';
import { allowWrites, settle } from './shell-appearance-app';
import { nativeViews, push, tapTab } from './shell-tabs-app';
import { tapAddButton } from './swift-menu-app';

// Scanning from the + button (LEDGER-640.1 to LEDGER-644.1): what holding it offers, and the scan
// that starts on the New Expense which a choice opens. What a scan does there from then on is in
// ledger-scan-button.test.tsx and ledger-scan-fill.test.tsx, and Android's list dialog in
// ledger-scan-add-button-android.test.tsx.
//
// Runs on iOS. Each test starts the app on a phone database file of its own, in Taipei on
// 2026-10-30, in a region whose currency is USD, unless it says otherwise.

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
let file: string;
let alerts: ReturnType<typeof watchAlerts>;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-add-'));
  file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabaseWithReads(file);
  allowWrites();
  allowReads();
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

const WAYS = [SCAN, PHOTO, FILE];
const SOURCES = [
  [SCAN, 'camera'],
  [PHOTO, 'photos'],
  [FILE, 'files'],
] as const;

/** Starts the app with the setting on, on the Expenses tab. */
async function startScanning() {
  const app = await startExpenses();
  await setScanning(true);
  return app;
}

const brisbaneAdd = () => groupAddButton('Brisbane')!;

/** Holds a + button that offers nothing: New Expense opens as the finger is lifted. */
async function expectOnlyTheForm(button: Parameters<typeof holdAddButton>[0]) {
  expect(actionLabels(button)).toEqual([]);
  expect(await holdAddButton(button)).toEqual([]);
  await expectForm('New Expense');
  await press('Cancel');
  await expectFormClosed();
}

async function expectWays(button: Parameters<typeof holdAddButton>[0]) {
  expect(await holdAddButton(button)).toEqual(WAYS);
  expect(formTitle()).toBeUndefined();
  expect(opened()).toEqual([]);
}

// Where + offers to scan

test.each([
  {
    place: 'the Expenses tab',
    show: async () => undefined,
    add: addExpenseButton,
  },
  {
    place: 'a group’s screen',
    show: () => showGroup('Brisbane'),
    add: brisbaneAdd,
  },
  {
    place: 'a group’s screen that a search on the Expenses tab opens',
    show: async () => {
      if (isOpen('Brisbane')) return;
      const { id } = await storedGroup(file, 'Brisbane');
      await push(`/matched-group/${id}`);
      await expectOpen('Brisbane');
      await settle();
    },
    add: brisbaneAdd,
  },
])(
  '[LEDGER-640.1] [LEDGER-641.1] offers the three ways on $place while the setting is on, and opens the form at the end of a long press while it is off',
  async ({ show, add }) => {
    await startWithGroups({ Brisbane: ['Casey'] });
    await show();
    await expectOnlyTheForm(add());

    await setScanning(true);
    await show();
    await expectWays(add());

    await setScanning(false);
    await show();
    await expectOnlyTheForm(add());
  },
);

test('[LEDGER-640.1] offers nothing on a phone that cannot scan, nor before the phone has answered', async () => {
  const app = await startScanning();
  await expectWays(addExpenseButton());

  onAndroid('ready', 27);
  const tooOld = await restart(app);
  await expectOnlyTheForm(addExpenseButton());

  onAndroid('ready', 28);
  // More than one screen may ask.
  for (let asked = 0; asked < 9; asked += 1) hold('android');
  await restart(tooOld);
  await expectOnlyTheForm(addExpenseButton());

  letAllGo();
  await settle();
  await expectWays(addExpenseButton());
});

test('[LEDGER-640.1] offers the three ways only where the currency of New Expense has two decimal places', async () => {
  let app = await startScanning();
  const seen: [string | null, number][] = [];
  for (const currency of ['JPY', 'KWD', 'XAU', null]) {
    setRegionCurrency(currency);
    app = await restart(app);
    const offered = await holdAddButton(addExpenseButton());
    seen.push([currency, offered.length]);
    if (formTitle()) await press('Cancel');
  }
  expect(seen).toEqual([
    ['JPY', 0],
    ['KWD', 0],
    ['XAU', 3],
    [null, 3],
  ]);

  await leaveAndComeBack(() => setRegionCurrency('JPY'));
  await expectOnlyTheForm(addExpenseButton());
});

test('[LEDGER-640.1] offers nothing on Add group', async () => {
  await startWithGroups();
  await setScanning(true);
  await expectWays(addExpenseButton());
  await tapTab('Groups');

  expect(await holdAddButton(addGroupButton())).toEqual([]);

  await expectNewGroupOpen();
});

// Holding and tapping

test('[LEDGER-641.1] [LEDGER-643.1] [LEDGER-11.1] opens one form on a tap after the menu was left, and starts no scan on it', async () => {
  const app = await startScanning();
  const button = addExpenseButton();
  await expectWays(button);

  await tapAddButton(button);
  await tapAddButton(button);
  await expectForm('New Expense');
  await formComesToRest();

  expect(formCount()).toBe(1);
  expect(app.getPathname()).toBe('/expenses/new');
  expect(opened()).toEqual([]);
  await press('Cancel');
  await expectFormClosed();
});

test.each(SOURCES)(
  '[LEDGER-641.1] [LEDGER-642.1] has %s as an action of the button for VoiceOver',
  async (way, source) => {
    await startScanning();
    expect(elementsAt(addExpenseButton())).toEqual(['Add expense']);
    expect(actionLabels(addExpenseButton())).toEqual(WAYS);
    userChooses(null);

    await runAddButtonAction(addExpenseButton(), way);
    await expectForm('New Expense');
    await formComesToRest();

    expect(opened()).toEqual([source]);
  },
);

// The scan that a choice starts

test.each(SOURCES)(
  '[LEDGER-642.1] opens New Expense for %s, and its picker once the form has come to rest',
  async (way, source) => {
    await startScanning();
    userChooses(null);

    await chooseOnAddButton(addExpenseButton(), way);
    await expectForm('New Expense');
    expect(opened()).toEqual([]);

    await formComesToRest();
    expect(opened()).toEqual([source]);
  },
);

test('[LEDGER-642.1] opens the picker only once the form has read its data, when that comes last', async () => {
  await startScanning();
  userChooses(null);
  const reads = holdReads();

  await chooseOnAddButton(addExpenseButton(), PHOTO);
  for (const view of nativeViews(/^RNS(Modal)?Screen$/))
    await fireEvent(view, 'appear');
  await settle();
  expect(formTitle()).toBe('New Expense');
  expect(opened()).toEqual([]);

  allowReads();
  await reads.release();
  await expectForm('New Expense');
  expect(opened()).toEqual(['photos']);
});

test('[LEDGER-642.1] opens the picker also when the phone says last that it can scan', async () => {
  await startScanning();
  userChooses(null);
  // The form may ask again, or go by what + was told.
  for (let asked = 0; asked < 9; asked += 1) hold('android');

  await chooseOnAddButton(addExpenseButton(), PHOTO);
  await expectForm('New Expense');
  await formComesToRest();
  letAllGo();
  await settle();
  await settle();

  expect(opened()).toEqual(['photos']);
});

test('[LEDGER-642.1] [LEDGER-584.1] [LEDGER-23.1] leaves the empty form when the picker is closed, and closes it without a question', async () => {
  await startScanning();
  userChooses(null);

  await chooseOnAddButton(addExpenseButton(), PHOTO);
  await expectForm('New Expense');
  await formComesToRest();
  await scanEnds();

  expect(opened()).toEqual(['photos']);
  expect(formShows()).toEqual(EMPTY);
  await press('Cancel');
  await expectFormClosed();
  expect(alerts.shown()).toEqual([]);
  expect(await storedExpenses()).toEqual([]);
});

test.each([
  ['its screen on the Groups tab', () => showGroup('Brisbane')],
  [
    'its screen that a search opened',
    async () => {
      const { id } = await storedGroup(file, 'Brisbane');
      await push(`/matched-group/${id}`);
      await expectOpen('Brisbane');
      await settle();
    },
  ],
])(
  '[LEDGER-642.1] [GROUPS-64.1] fills in a form for the group after a choice on %s',
  async (_, show) => {
    await startWithGroups({ Brisbane: ['Casey'] });
    await setScanning(true);
    await show();
    userChooses([DELI]);

    await chooseOnAddButton(brisbaneAdd(), FILE);
    await expectForm('New Expense');
    await formComesToRest();
    await scanEnds();

    expect(opened()).toEqual(['files']);
    expect(rowValue('Group')).toBe('Brisbane');
    expect(formShows()).toEqual(DELI_FILLED);
  },
);

test('[LEDGER-642.1] [LEDGER-583.1] says over the empty form that the phone has no scanner, and gets to a photo from there', async () => {
  onAndroid('none');
  await startScanning();

  await chooseOnAddButton(addExpenseButton(), SCAN);
  await expectForm('New Expense');
  expect(alerts.shown()).toEqual([]);
  await formComesToRest();
  await scanEnds();

  expect(alerts.shown().map(([title]) => title)).toEqual(['Unable to Scan']);
  expect(formShows()).toEqual(EMPTY);
  userChooses(null);
  await alerts.choose(PHOTO);
  await scanEnds();
  expect(opened()).toEqual(['photos']);
});

test.each([
  ['before', true],
  ['after', false],
])(
  '[LEDGER-642.1] [LEDGER-643.1] [SHELL-61.1] opens the picker once after Try Again on a form that came to rest %s the error',
  async (_, restsFirst) => {
    await startScanning();
    userChooses(null);
    const reads = holdReads();
    await chooseOnAddButton(addExpenseButton(), PHOTO);
    if (restsFirst) await formComesToRest();
    await reads.fail();
    await settle();
    if (!restsFirst) await formComesToRest();
    expect(opened()).toEqual([]);

    allowReads();
    await fireEvent.press(screen.getByRole('button', { name: 'Try Again' }));
    await settle();
    await expectForm('New Expense');
    await scanEnds();
    expect(opened()).toEqual(['photos']);

    await press('Cancel');
    await expectFormClosed();
    await openNewExpenseAtRest();
    expect(opened()).toEqual(['photos']);
  },
);

// A choice made before the group's screen has read again

test('[SHELL-64.1] [GROUPS-64.1] [LEDGER-643.1] opens no form for a choice made before the screen reads that the group was archived, and no picker on the next form', async () => {
  await startWithGroups({ Brisbane: [] });
  await setScanning(true);
  await archiveGroup('Brisbane');
  await openArchivedGroups();
  await openArchivedGroup('Brisbane');
  await pressRestoreGroup('Brisbane');
  await archiveGroup('Brisbane');
  const reads = holdReads();

  await tapTab('Settings');
  await chooseOnAddButton(brisbaneAdd(), PHOTO);
  allowReads();
  await reads.release();
  await settle();
  expect(formTitle()).toBeUndefined();
  expect(groupAddButton('Brisbane')).toBeUndefined();

  await tapTab('Expenses');
  await openNewExpenseAtRest();
  expect(opened()).toEqual([]);
});

test('[SHELL-64.1] [LEDGER-642.1] [LEDGER-644.1] opens one form and its picker for a choice and a tap made before the screen reads that the group is still there', async () => {
  await startWithGroups({ Brisbane: [] });
  await setScanning(true);
  await showGroup('Brisbane');
  await tapTab('Expenses');
  const reads = holdReads();
  await tapTab('Groups');
  userChooses(null);

  await chooseOnAddButton(brisbaneAdd(), PHOTO);
  await tapAddButton(brisbaneAdd());
  await settle();
  expect(formTitle()).toBeUndefined();
  allowReads();
  await reads.release();
  await expectForm('New Expense');
  await formComesToRest();

  expect(formCount()).toBe(1);
  expect(rowValue('Group')).toBe('Brisbane');
  expect(opened()).toEqual(['photos']);
});

// Once, and only from the choice

test.each([
  ['was cancelled', () => userChooses(null), EMPTY],
  [
    'ended with an alert',
    () => userChooses([NO_TOTAL]),
    { ...DELI_FILLED, amount: '' },
  ],
  ['filled in the form', () => userChooses([DELI]), DELI_FILLED],
] as const)(
  '[LEDGER-643.1] starts no other scan once the one chosen %s, on this form or the next',
  async (_, prepare, filled) => {
    await startScanning();
    prepare();
    await chooseOnAddButton(addExpenseButton(), PHOTO);
    await expectForm('New Expense');
    await formComesToRest();
    await scanEnds();
    expect(formShows()).toEqual(filled);
    expect(opened()).toEqual(['photos']);

    await openStoreSheet();
    await cancelStoreSheet();
    // The system says once more that the form is there.
    await formComesToRest();
    await fillForm({ note: 'with Casey' });
    await settle();
    expect(opened()).toEqual(['photos']);

    await press('Cancel');
    await alerts.choose('Discard');
    await expectFormClosed();
    await openNewExpenseAtRest();
    expect(opened()).toEqual(['photos']);
    expect(formShows()).toEqual(EMPTY);
  },
);

test('[LEDGER-643.1] [LEDGER-642.1] starts a scan for each receipt chosen on +, each on its own form', async () => {
  await startScanning();
  userChooses([DELI]);
  await chooseOnAddButton(addExpenseButton(), PHOTO);
  await expectForm('New Expense');
  await formComesToRest();
  await scanEnds();
  expect(opened()).toEqual(['photos']);
  expect(formShows()).toEqual(DELI_FILLED);
  await press('Cancel');
  await alerts.choose('Discard');
  await expectFormClosed();

  userChooses([GROCER]);
  await chooseOnAddButton(addExpenseButton(), FILE);
  await expectForm('New Expense');
  await formComesToRest();
  await scanEnds();
  expect(opened()).toEqual(['photos', 'files']);
  expect(formShows()).toEqual(GROCER_FILLED);
});

test('[LEDGER-643.1] opens no camera when the form is closed before it has come to rest, nor on a form opened at once after it', async () => {
  await startScanning();

  await chooseOnAddButton(addExpenseButton(), SCAN);
  await expectForm('New Expense');
  await press('Cancel');
  await expectFormClosed();
  expect(opened()).toEqual([]);

  await openNewExpenseAtRest();
  expect(opened()).toEqual([]);
  // Nor later, by a timer.
  await act(async () => {
    jest.advanceTimersByTime(10_000);
  });
  await settle();
  expect(opened()).toEqual([]);
  expect(alerts.shown()).toEqual([]);
});

test('[LEDGER-643.1] opens no picker on the next form when the form was closed from its read error', async () => {
  await startScanning();
  const reads = holdReads();
  await chooseOnAddButton(addExpenseButton(), PHOTO);
  await reads.fail();
  await settle();
  expect(screen.getByRole('button', { name: 'Try Again' })).toBeTruthy();

  allowReads();
  await press('Cancel');
  await expectFormClosed();
  await openNewExpenseAtRest();
  expect(opened()).toEqual([]);
});

test('[LEDGER-643.1] opens no picker when the URL that the form had is opened again', async () => {
  const app = await startScanning();
  userChooses(null);
  await chooseOnAddButton(addExpenseButton(), PHOTO);
  await expectForm('New Expense');
  const early = app.getPathnameWithParams();
  await formComesToRest();
  await scanEnds();
  const late = app.getPathnameWithParams();
  expect(app.getPathname()).toBe('/expenses/new');
  await press('Cancel');
  await expectFormClosed();
  expect(opened()).toEqual(['photos']);

  for (const url of new Set([early, late])) {
    await push(url);
    await expectForm('New Expense');
    await formComesToRest();
    expect(opened()).toEqual(['photos']);
    await press('Cancel');
    await expectFormClosed();
  }
});

// A tap or another choice right after the choice

test.each([
  ['the Expenses tab', addExpenseButton, undefined],
  ['a group’s screen', brisbaneAdd, 'Brisbane'],
])(
  '[LEDGER-644.1] opens one form and still its picker when + is tapped right after a choice on %s',
  async (_, add, group) => {
    await startWithGroups({ Brisbane: ['Casey'] });
    await setScanning(true);
    if (group) await showGroup(group);
    const button = add();
    userChooses(null);

    await chooseOnAddButton(button, PHOTO);
    await tapAddButton(button);
    await expectForm('New Expense');
    expect(formCount()).toBe(1);
    expect(opened()).toEqual([]);

    await formComesToRest();
    expect(opened()).toEqual(['photos']);
    if (group) expect(rowValue('Group')).toBe(group);
    await scanEnds();
    await press('Cancel');
    await expectFormClosed();
    if (group) expect(isOpen(group)).toBe(true);
    expect(opened()).toEqual(['photos']);
  },
);

test('[LEDGER-644.1] [LEDGER-642.1] keeps the choice when + is tapped before the form has read its data', async () => {
  await startScanning();
  const button = addExpenseButton();
  userChooses(null);
  const reads = holdReads();

  await chooseOnAddButton(button, PHOTO);
  await tapAddButton(button);
  allowReads();
  await reads.release();
  await expectForm('New Expense');
  await formComesToRest();

  expect(formCount()).toBe(1);
  expect(opened()).toEqual(['photos']);
});

test('[LEDGER-644.1] opens one form, and only the picker chosen first, for two choices in a row', async () => {
  await startScanning();
  const button = addExpenseButton();
  userChooses(null);

  await chooseOnAddButton(button, PHOTO);
  await chooseOnAddButton(button, FILE);
  await expectForm('New Expense');
  expect(formCount()).toBe(1);
  await formComesToRest();
  await scanEnds();
  expect(opened()).toEqual(['photos']);

  await press('Cancel');
  await expectFormClosed();
  await openNewExpenseAtRest();
  expect(opened()).toEqual(['photos']);
});

test('[LEDGER-644.1] [LEDGER-643.1] leaves nothing of two choices for the next form when theirs is closed too early', async () => {
  await startScanning();
  const button = addExpenseButton();

  await chooseOnAddButton(button, PHOTO);
  await chooseOnAddButton(button, FILE);
  await expectForm('New Expense');
  expect(formCount()).toBe(1);
  await press('Cancel');
  await expectFormClosed();

  await openNewExpenseAtRest();
  expect(opened()).toEqual([]);
});
