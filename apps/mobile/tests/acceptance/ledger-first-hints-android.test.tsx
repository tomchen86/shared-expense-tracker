import { Alert } from 'react-native';
import type { Seed } from '../../src/shell/e2e-seed';
import { liftFromAddButton, touchAddButton } from './add-button-app';
import { listDialog } from './android-dialog-app';
import {
  close,
  newPhone,
  removePhones,
  resetPhones,
  startOn,
  writeData,
  type Phone,
} from './backup-app';
import { chooseGroupAction, expectOpen, openGroup } from './group-details-app';
import { expectInsights, insightsBars } from './insights-app';
import {
  ALL_HINTS,
  NOTHING,
  TAYLORS_GROUPS,
  endsWhileEachShows,
  hintsThatShow,
} from './hint-marks-app';
import {
  addExpenseButton,
  expectForm,
  formCount,
  formTitle,
  openNewExpense,
  resetPhone,
  setAppLanguage,
} from './ledger-expense-app';
import { expensesRoot, listTotal } from './ledger-expense-list-app';
import { storedGroup } from './ledger-group-expense-app';
import {
  chooseDateOption,
  closeFilters,
  openFilters,
  pressTotal,
} from './ledger-list-period-app';
import { opened, scanButton, scanEnds } from './ledger-scan-app';
import { wait } from './ledger-trash-app';
import {
  letAllGo,
  onAndroid,
  resetScanner,
  userChooses,
} from './receipt-scanner-stand-in';
import {
  FIRST_EXPENSE_HINT,
  FIRST_SCAN_HINT,
  INSIGHTS_HINT,
  INVITE_HINT,
  PLUS_HINT,
  closeHint,
  comesToRest,
  fingerDownOnGroupActions,
  fingerDownOnPlus,
  fingerDownOnScan,
  fingerDownOnTotal,
  hintButtons,
  hints,
  timePasses,
} from './scan-hint-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';

// Android's hints that say what can be done (LEDGER-770.1 to LEDGER-773.1, GROUPS-225.1): Material's
// tooltip, its button, and the first tap beside it. The rest of these rules is tested on iOS
// (ledger-first-hints.test.tsx).
//
// Runs on Android only, on phones of backup-app on which no hint has shown, in Taipei on 2026-11-18,
// in a region whose currency is USD.

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('./receipt-scanner-stand-in'),
);

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('./backup-app')>('./backup-app')
      .openPhoneDatabase(),
}));

jest.mock(
  '../../src/storage/expo-files',
  () =>
    jest.requireActual<typeof import('./backup-app')>('./backup-app')
      .phoneFiles,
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

// As in ledger-scan-hints-android.test.tsx: Android draws its icons from a font.
jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetScanner();
  onAndroid('ready');
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
});

afterEach(async () => {
  letAllGo();
  await settle();
  jest.restoreAllMocks();
  await removePhones();
});

/** What the phone holds, with the scan setting on; no hint has shown on it. */
const holds = (seed: Seed = {}) =>
  writeData(phone, { ...seed, firstHints: true }, (database) =>
    database.exec('UPDATE local_identity SET scansReceipts = 1'),
  );

const BRISBANE: Seed = { name: 'Taylor', groups: [{ name: 'Brisbane' }] };
const COFFEE = { title: 'Coffee run', amount: '8.75' };
const fiveCoffees = (date = '2026-11-18') =>
  Array.from({ length: 5 }, () => ({ ...COFFEE, date }));

async function start(url = '/') {
  const app = await startOn(phone, { url });
  await comesToRest();
  return app;
}

async function openBrisbane() {
  await openGroup('Brisbane');
  await comesToRest();
}

/** The hint that shows stays until its button is pressed, which does nothing else. */
async function staysUntilOK(hint: string) {
  expect(hints()).toEqual([hint]);
  await wait(60_000);
  await settle();
  expect(hints()).toEqual([hint]);
  expect(hintButtons()).toEqual(['OK']);
  await closeHint();
  expect(hints()).toEqual([]);
}

test('[LEDGER-770.1] [LEDGER-771.2] [LEDGER-772.1] [GROUPS-225.1] [LEDGER-672.3] [LEDGER-673.3] shows each of the three that need no expense once on Android, until its OK is pressed', async () => {
  await holds(BRISBANE);
  const app = await start();
  await staysUntilOK(FIRST_EXPENSE_HINT);
  expect(formTitle()).toBeUndefined();

  await openNewExpense();
  expect(hints()).toEqual([]);
  await comesToRest();
  await staysUntilOK(FIRST_SCAN_HINT);
  expect(formTitle()).toBe('New Expense');
  expect(opened()).toEqual([]);
  await close(app);

  const again = await start('/groups');
  await openBrisbane();
  await staysUntilOK(INVITE_HINT);
  expect(listDialog()).toBeUndefined();
  await close(again);

  await start();
  expect(hints()).toEqual([PLUS_HINT]);
  await tapTab('Groups');
  await comesToRest();
  await openBrisbane();
  expect(hints()).toEqual([]);
});

test('[LEDGER-672.3] [LEDGER-771.2] shows each hint once on Android though the phone ends the app while it shows, before anything else is saved', async () => {
  await holds(TAYLORS_GROUPS);

  const shown = await endsWhileEachShows(phone);
  expect(shown).toEqual(ALL_HINTS.map((hint) => [hint]));

  await start();
  expect(await hintsThatShow()).toEqual(NOTHING);
});

test('[LEDGER-770.1] [LEDGER-772.1] [LEDGER-773.1] [GROUPS-225.1] [LEDGER-673.3] says the four, and the button that closes them, in Traditional Chinese on Android', async () => {
  await holds(BRISBANE);
  setAppLanguage('zh-Hant');
  const { id } = await storedGroup(phone.database, 'Brisbane');
  const seen: [string[], string[]][] = [];
  for (const url of ['/', '/expenses/new', `/groups/${id}`]) {
    const app = await start(url);
    seen.push([hints(), hintButtons()]);
    await close(app);
  }
  await holds({ expenses: fiveCoffees() });
  await start();
  seen.push([hints(), hintButtons()]);
  expect(seen).toEqual([
    [['點一下 ＋，記第一筆支出。'], ['好']],
    [['拍下收據，會自動帶入金額和店家。'], ['好']],
    [['想邀請別人一起記，打開這個選單，再點「成員」。'], ['好']],
    [['點一下總額，看錢花在哪些分類。'], ['好']],
  ]);
});

test('[LEDGER-676.3] [LEDGER-673.3] [LEDGER-11.1] opens one form with the first tap on + beside its hint on Android', async () => {
  await holds();
  await start();
  expect(hints()).toEqual([FIRST_EXPENSE_HINT]);
  const button = addExpenseButton();
  await fingerDownOnPlus(button);
  await touchAddButton(button);
  await liftFromAddButton(button);
  await expectForm('New Expense');
  expect(formCount()).toBe(1);
  expect(hints()).toEqual([]);
});

test('[LEDGER-676.3] [LEDGER-673.3] [GROUPS-22.4] opens the menu of Group actions with the first tap on it beside its hint on Android', async () => {
  await holds({ ...BRISBANE, expenses: [COFFEE] });
  await start('/groups');
  await openBrisbane();
  expect(hints()).toEqual([INVITE_HINT]);

  await fingerDownOnGroupActions('Brisbane');
  expect(hints()).toEqual([]);
  await chooseGroupAction('Brisbane', 'Members');
  await expectOpen('Members');
});

test('[LEDGER-676.3] [LEDGER-673.3] [LEDGER-576.1] starts the camera with the first tap on the scan button beside what it does on Android', async () => {
  await holds({ expenses: [COFFEE] });
  await start('/expenses/new');
  expect(hints()).toEqual([FIRST_SCAN_HINT]);
  userChooses(null);
  await fingerDownOnScan();
  await scanButton().tap();
  expect(opened()).toEqual(['camera']);
  expect(hints()).toEqual([]);
  await scanEnds();
});

test('[LEDGER-773.1] [LEDGER-771.2] [LEDGER-673.3] shows the hint of the total before that of + on Android, until its OK is pressed', async () => {
  await holds({ expenses: fiveCoffees() });
  await start();
  await staysUntilOK(INSIGHTS_HINT);
  expect(insightsBars()).toEqual([]);

  await tapTab('Settings');
  await tapTab('Expenses');
  await comesToRest();
  expect(hints()).toEqual([PLUS_HINT]);
});

test('[LEDGER-676.3] [LEDGER-673.3] [LEDGER-35.7] opens Insights with the first tap on the total beside its hint on Android', async () => {
  await holds({ expenses: fiveCoffees() });
  await start();
  expect(hints()).toEqual([INSIGHTS_HINT]);
  await fingerDownOnTotal();
  await pressTotal(expensesRoot());
  await expectInsights();
  expect(insightsBars()).toHaveLength(1);
  expect(hints()).toEqual([]);
});

test('[LEDGER-773.1] [LEDGER-109.3] waits while Filters covers the list on Android', async () => {
  await holds({ expenses: fiveCoffees('2026-10-20') });
  // The hint of + shows beside the dash, and is over.
  const app = await start();
  expect(hints()).toEqual([PLUS_HINT]);
  await close(app);

  await start();
  await openFilters('Expenses');
  await chooseDateOption('This Year');
  await timePasses();
  expect(listTotal()).toEqual(['$43.75']);
  expect(hints()).toEqual([]);

  await closeFilters();
  await timePasses();
  expect(hints()).toEqual([INSIGHTS_HINT]);
});
