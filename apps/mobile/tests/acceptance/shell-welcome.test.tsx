import { Alert } from 'react-native';
import {
  alertsShown,
  close,
  exportData,
  failWrites,
  allowWrites,
  importFile,
  newPhone,
  removePhones,
  resetPhones,
  writeData,
  writeTaylorsData,
  type Phone,
} from './backup-app';
import {
  resetPhone,
  setAppLanguage,
  setRegionCurrency,
} from './ledger-expense-app';
import { leaveAndComeBack } from './ledger-list-period-app';
import { wait } from './ledger-trash-app';
import {
  hold as holdRecording,
  recordingSwitchIs,
  resetNotifications,
} from './payment-notifications-app';
import {
  hold as holdScanner,
  letAllGo,
  resetScanner,
} from './receipt-scanner-stand-in';
import { FIRST_EXPENSE_HINT, comesToRest, hints } from './scan-hint-app';
import {
  WHOLE_LINK,
  TITLE as JOIN_GROUP,
  forgetLinks,
  inviteLinksOpen,
  receiveLink,
} from './sharing-invite-link-app';
import { pressOnBar } from './group-details-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { TAB_NAMES, selectedTab, tabs, tapTab } from './shell-tabs-app';
import {
  OPENING_MS,
  beginLaunch,
  hasTabBar,
  holdWelcome,
  isLoading,
  isWelcomed,
  launch,
  launchWithLink,
  onThePage,
  pageWith,
  resetWelcome,
  swipeDownOnThePage,
  tapContinue,
  welcomeCanBeRead,
  welcomeCanBeSaved,
} from './shell-welcome-app';
import { resetTips } from './tip-stand-in';

// The welcome page (SHELL-140.1 to SHELL-147.1): who sees it, what it has, and what ends it. Android's
// own is in shell-welcome-android.test.tsx; its look, its voice and the largest text are checked on a
// phone (SHELL-148.1, SHELL-149.1).
//
// Runs on iOS, on phones of backup-app, in a region whose currency is USD, in a build that names the
// shortcuts, on an iPhone with iOS 27 that never had recording on, unless a test says otherwise.

jest.mock(
  '../../src/shell/welcome-mark',
  () =>
    jest.requireActual<typeof import('./shell-welcome-app')>(
      './shell-welcome-app',
    ).welcomeMark,
);

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('./shell-welcome-app')>(
        './shell-welcome-app',
      )
      .openPhoneDatabase(),
}));

jest.mock(
  '../../src/storage/expo-files',
  () =>
    jest.requireActual<typeof import('./backup-app')>('./backup-app')
      .phoneFiles,
);

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('./receipt-scanner-stand-in'),
);

jest.mock('../../src/ui/system-tip', () =>
  jest.requireActual('./tip-stand-in'),
);

jest.mock('../../src/ledger/recording-shortcuts', () =>
  jest.requireActual('./recording-shortcuts-stand-in'),
);

jest.mock(
  '../../src/ledger/recorded-notifications',
  () =>
    jest.requireActual<typeof import('./payment-notifications-app')>(
      './payment-notifications-app',
    ).notificationFiles,
);

// Not virtual, as in the expense form tests.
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

const ALL = ['add', 'share', 'scan', 'record'] as const;

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetScanner();
  resetTips();
  resetNotifications();
  recordingSwitchIs('untouched');
  resetWelcome();
  forgetLinks();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
});

afterEach(async () => {
  allowWrites();
  letAllGo();
  await settle();
  jest.restoreAllMocks();
  await removePhones();
});

/** The app shows its screens, on this tab, and no welcome page. */
function expectApp(tab = 'Expenses') {
  expect(isWelcomed()).toBe(false);
  expect(tabs().map(({ props }) => props.title)).toEqual(TAB_NAMES);
  expect(selectedTab()).toBe(tab);
}

/** Launches the app, and goes to Settings, past the page if it shows. */
async function openSettings(on: Phone) {
  const app = await launch(on);
  if (isWelcomed()) await tapContinue();
  await tapTab('Settings');
  await settle();
  return app;
}

/** A file from a phone that has nothing of its user's own. */
async function emptyFile() {
  const app = await openSettings(newPhone());
  const { copy } = await exportData();
  await close(app);
  return copy;
}

// Who sees it

test('[SHELL-140.1] [SHELL-143.1] welcomes a new user, until Continue is tapped, and never again', async () => {
  const app = await launch(phone);
  expect(isWelcomed()).toBe(true);

  await tapContinue();
  expectApp();
  await close(app);

  const again = await beginLaunch(phone);
  await wait(OPENING_MS * 2);
  await settle();
  expectApp();
  await close(again);
});

test('[SHELL-140.1] shows nothing but the loading indicator until the app knows whether the page was passed', async () => {
  const release = holdWelcome();
  await beginLaunch(phone);
  await wait(OPENING_MS * 2);
  await settle();
  expect(isLoading()).toBe(true);
  expect(hasTabBar()).toBe(false);
  expect(isWelcomed()).toBe(false);

  await release();
  expect(isLoading()).toBe(false);
  expect(isWelcomed()).toBe(true);
});

test.each([
  ['a name', { name: 'Taylor' }, false],
  ['a group', { name: 'Taylor', groups: [{ name: 'Brisbane' }] }, true],
  [
    'an expense',
    { expenses: [{ title: 'Coffee run', amount: '8.75' }] },
    false,
  ],
  [
    'an expense in the trash',
    { expenses: [{ title: 'Coffee run', amount: '8.75', trashed: true }] },
    false,
  ],
])(
  '[SHELL-140.1] welcomes nobody whose data has only %s, as after an update',
  async (_, seed, isNameless) => {
    await writeData(phone, seed, async (database) => {
      if (isNameless)
        await database.exec("UPDATE local_identity SET name = ''");
    });
    await launch(phone);
    expectApp();
  },
);

test('[SHELL-140.1] welcomes somebody who has only set the appearance and scanning', async () => {
  await writeData(phone, {}, (database) =>
    database.exec(
      "UPDATE local_identity SET appearance = 'dark', scansReceipts = 1",
    ),
  );
  await launch(phone);
  expect(isWelcomed()).toBe(true);
});

test('[SHELL-140.1] welcomes the user again when the app was closed before Continue', async () => {
  await close(await launch(phone));
  await launch(phone);
  expect(isWelcomed()).toBe(true);
});

test('[SHELL-140.1] [SHELL-143.1] shows no page after an import with nothing in it, but at the next launch where Continue was never tapped', async () => {
  const file = await emptyFile();
  await writeTaylorsData(phone);
  const app = await openSettings(phone);
  await importFile(file);
  expectApp();
  await close(app);

  await launch(phone);
  expect(isWelcomed()).toBe(true);
});

test('[SHELL-143.1] shows no page after an import with nothing in it where Continue was tapped', async () => {
  const file = await emptyFile();
  const app = await openSettings(phone);
  await importFile(file);
  expectApp();
  await close(app);

  await launch(phone);
  expectApp();
});

// What it has

test.each(['en', 'zh-Hant'] as const)(
  '[SHELL-141.1] [SHELL-142.1] has its title, four rows and its button, in %s',
  async (language) => {
    setAppLanguage(language);
    await launch(phone);
    expect(onThePage(language)).toEqual(pageWith(ALL, language));

    await tapContinue(language);
    expect(isWelcomed(language)).toBe(false);
  },
);

test.each([
  ['with iOS 26.5', 'USD', null, ['add', 'share', 'scan']],
  ['in a region with yen', 'JPY', 'untouched', ['add', 'share', 'record']],
  ['that can do neither', 'KWD', null, ['add', 'share']],
] as const)(
  '[SHELL-142.1] leaves out what an iPhone %s cannot do',
  async (_, currency, recording, rows) => {
    setRegionCurrency(currency);
    recordingSwitchIs(recording);
    await launch(phone);
    expect(onThePage()).toEqual(pageWith(rows));
  },
);

test('[SHELL-142.1] has the rows for which the phone answers while the local data opens', async () => {
  for (let asked = 0; asked < 9; asked += 1) holdScanner('android');
  const release = holdRecording('asking for the switch');
  await beginLaunch(phone);
  await wait(OPENING_MS / 3);
  letAllGo();
  await release();
  expect(isLoading()).toBe(true);

  await wait(OPENING_MS);
  await settle();
  expect(onThePage()).toEqual(pageWith(ALL));
});

test('[SHELL-142.1] waits for no answer, adds no row for a late one, and has it after the next launch', async () => {
  for (let asked = 0; asked < 9; asked += 1) holdScanner('android');
  const release = holdRecording('asking for the switch');
  const app = await launch(phone);
  expect(onThePage()).toEqual(pageWith(['add', 'share']));

  letAllGo();
  await release();
  await wait(1000);
  await settle();
  expect(onThePage()).toEqual(pageWith(['add', 'share']));
  await close(app);

  await launch(phone);
  expect(onThePage()).toEqual(pageWith(ALL));
});

test('[SHELL-142.1] keeps its rows when the phone changes its region', async () => {
  await launch(phone);
  expect(onThePage()).toEqual(pageWith(ALL));
  await leaveAndComeBack(() => setRegionCurrency('JPY'));
  expect(onThePage()).toEqual(pageWith(ALL));
});

// What does not end it, and what waits for its end

test('[LEDGER-770.1] [LEDGER-670.2] [SHELL-143.1] shows the first hint of the app only after Continue', async () => {
  await launch(phone);
  // The screens can be there under the page, and at rest.
  if (hasTabBar()) await comesToRest();
  await wait(60_000);
  await settle();
  expect(isWelcomed()).toBe(true);
  expect(hints()).toEqual([]);

  await tapContinue();
  await comesToRest();
  expect(hints()).toEqual([FIRST_EXPENSE_HINT]);
});

test('[SHELL-144.1] stays at a swipe down', async () => {
  await launch(phone);
  expect(isWelcomed()).toBe(true);
  await swipeDownOnThePage();
  expect(isWelcomed()).toBe(true);
  await tapContinue();
  expectApp();
});

test('[SHELL-145.1] opens Join Group only after Continue when an invite link launches the app', async () => {
  await launchWithLink(phone, WHOLE_LINK);
  await wait(1000);
  await settle();
  expect(isWelcomed()).toBe(true);
  expect(inviteLinksOpen()).toBe(0);

  await tapContinue();
  expect(inviteLinksOpen()).toBe(1);
  expectApp();
});

test('[SHELL-145.1] opens Join Group only after Continue when an invite link comes while the page is open', async () => {
  await launch(phone);
  await receiveLink(WHOLE_LINK);
  await wait(1000);
  await settle();
  expect(onThePage()).toEqual(pageWith(ALL));
  expect(inviteLinksOpen()).toBe(0);

  await tapContinue();
  expect(inviteLinksOpen()).toBe(1);
  await pressOnBar(JOIN_GROUP, 'Close');
  await settle();
  expect(inviteLinksOpen()).toBe(0);
  expectApp();
});

test.each([
  [
    'launches the app',
    () => launchWithLink(phone, 'shared-expense-tracker:///settings'),
  ],
  [
    'comes while the page is open',
    async () => {
      await launch(phone);
      await receiveLink('shared-expense-tracker:///settings');
    },
  ],
])(
  '[SHELL-145.1] leads to its screen after Continue when a link %s',
  async (_, open) => {
    await open();
    expect(isWelcomed()).toBe(true);
    await tapContinue();
    expectApp('Settings');
  },
);

// A phone that cannot keep it

test('[SHELL-146.1] welcomes nobody when it cannot be read whether the page was passed', async () => {
  welcomeCanBeRead(false);
  const app = await launch(phone);
  expectApp();
  expect(alertsShown()).toEqual([]);
  await close(app);

  welcomeCanBeRead(true);
  await launch(phone);
  expect(isWelcomed()).toBe(true);
});

test('[SHELL-147.1] closes the page at Continue when nothing can be saved, until the next launch', async () => {
  const app = await launch(phone);
  expect(isWelcomed()).toBe(true);
  welcomeCanBeSaved(false);
  failWrites();
  await tapContinue();
  expectApp();
  await tapTab('Settings');
  await tapTab('Expenses');
  await wait(1000);
  await settle();
  expectApp();
  expect(alertsShown()).toEqual([]);
  await close(app);

  welcomeCanBeSaved(true);
  allowWrites();
  const again = await launch(phone);
  expect(isWelcomed()).toBe(true);
  await tapContinue();
  await close(again);

  await launch(phone);
  expectApp();
});
