import { act, fireEvent, waitFor, within } from '@testing-library/react-native';
import { pressInListDialog } from './android-dialog-app';
import { GROUP_ACTIONS, textsOn } from './group-details-app';
import { setAppLanguage, startExpenses } from './ledger-expense-app';
import { expensesRoot } from './ledger-expense-list-app';
import { addGroupExpense } from './ledger-group-expense-app';
import { typeSearch } from './ledger-list-find-app';
import {
  mistakes,
  notificationsOn,
  received,
  removeWorld,
  resetWorld,
} from './sharing-app';
import { startDecisionApi } from './sharing-decision-app';
import { keepAnswersBack } from './sharing-invite-app';
import {
  NAMES,
  NEVER_ASKED,
  OFF_NOTE,
  OPEN_SETTINGS,
  SAVING,
  TITLE,
  TURN_ON,
  UNCHANGED,
  changing,
  notificationsPath,
  pressInSection,
  reading,
  section,
  settingsRequests,
  switches,
  switchesIn,
  turn,
} from './sharing-notifications-app';
import {
  apiTakesPushTokens,
  categoriesAreOff,
  handOvers,
  promptsShown,
  pushCategories,
  resetPush,
  settingsOpened,
  systemSays,
  userWillAnswer,
} from './sharing-push-app';
import { comesToForeground, goesToBackground } from './sharing-refresh-app';
import { settle } from './shell-appearance-app';
import {
  navigationBarTitles,
  navigationBars,
  selectedTab,
  tab,
  tapTab,
} from './shell-tabs-app';
import { YOU, eachTestGetsAPhone, groupId, showMembers } from './sync-app';
import { startEventApi, startSynced } from './sync-screens-app';

// Runs on Android only (apps/mobile/jest.config.cjs), as sharing-notifications.test.tsx does
// on iOS: the section on Android, the notification categories the user can turn off one by
// one in the system's settings, and the categories themselves.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest.requireActual<typeof import('./sync-app')>('./sync-app').openPhone(),
}));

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

jest.mock(
  'expo-secure-store',
  () =>
    jest.requireActual<typeof import('./sharing-app')>('./sharing-app')
      .secureStore,
  { virtual: true },
);

jest.mock(
  'expo-crypto',
  () =>
    jest.requireActual<typeof import('./sharing-app')>('./sharing-app')
      .randomSource,
  { virtual: true },
);

jest.mock(
  '../../src/sharing/push',
  () =>
    jest.requireActual<typeof import('./sharing-push-app')>(
      './sharing-push-app',
    ).pushStandIn,
);

jest.mock('../../src/sharing/api-address', () => ({
  apiUrl: () =>
    jest
      .requireActual<typeof import('./sync-screens-app')>('./sync-screens-app')
      .builtApiUrl(),
}));

// Material Symbols drawn as images come from the symbol font on the phone. Here
// each image is named after its symbol instead, as in the tab bar's tests.
jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

eachTestGetsAPhone('sharing-notifications-android-');

beforeEach(() => {
  resetWorld();
  startEventApi();
  startDecisionApi();
  resetPush({ permission: 'allowed' });
  apiTakesPushTokens();
});

afterEach(async () => {
  const wrong = mistakes();
  await removeWorld();
  expect(wrong).toEqual([]);
});

const [REQUESTS, EXPENSES, REPAYMENTS] = UNCHANGED.slice(1);
const ENGLISH = {
  'join-requests': 'Join Requests',
  'new-expenses': 'New Expenses',
  repayments: 'Repayments',
};
const CHINESE = {
  'join-requests': '加入申請',
  'new-expenses': '新支出',
  repayments: '還款',
};

const expectSection = (lines: string[]) =>
  waitFor(() => expect(section()).toEqual(lines));

/** Starts the app and opens the Members of Brisbane, a shared ledger of Taylor, Casey and Blake. */
async function inMembers() {
  await startSynced();
  await showMembers('Brisbane');
  return groupId('Brisbane');
}

describe('GROUPS-215.1', () => {
  test('[GROUPS-215.1] [SHARING-462.1] the section is last in Members, and a switch saves its setting', async () => {
    const brisbane = await inMembers();
    await expectSection(UNCHANGED);
    expect(textsOn('Members').filter((text) => text !== '›')).toEqual([
      'Invite with Link',
      YOU,
      'Casey',
      'Blake',
      'Add Member',
      TITLE,
      ...NAMES,
    ]);

    await turn('New Expenses', true);

    await expectSection([TITLE, REQUESTS, 'New Expenses: on', REPAYMENTS]);
    expect(notificationsOn(brisbane)).toEqual({
      joinRequests: true,
      newExpenses: true,
      repayments: true,
    });
  });
});

describe('SHARING-460.2', () => {
  test('[SHARING-460.2] back on Members from another tab, where a second Members of the group turned a switch on, the rows have no switch until the API has answered, and then what it says', async () => {
    const brisbane = await inMembers();
    await expectSection(UNCHANGED);
    // The tab bar stays in reach while Members is open.
    await tapTab('Expenses');
    await addGroupExpense({
      group: 'Brisbane',
      payer: 'Casey',
      sharers: ['Casey'],
      title: 'Taxi',
      amount: '9',
    });
    await typeSearch('Expenses', 'taxi');
    await fireEvent.press(
      within(expensesRoot()).getByRole('button', {
        name: 'Brisbane, 1 expense',
      }),
    );
    await settle();
    // Both tabs have a screen of Brisbane now: this is the one that shows.
    await fireEvent.press(
      within(navigationBars(tab('Expenses')).at(-1)!).getByRole('button', {
        name: GROUP_ACTIONS,
      }),
    );
    await settle();
    await pressInListDialog('Members');
    await settle();
    expect(navigationBarTitles(tab('Expenses'))).toEqual([
      'Expenses',
      'Brisbane',
      'Members',
    ]);
    await waitFor(() =>
      expect(switchesIn(tab('Expenses'))).toEqual([
        REQUESTS,
        EXPENSES,
        REPAYMENTS,
      ]),
    );
    await fireEvent(switches(tab('Expenses'))[1], 'change', {
      nativeEvent: { value: true },
    });
    await waitFor(() =>
      expect(notificationsOn(brisbane).newExpenses).toBe(true),
    );
    await settle();
    const release = keepAnswersBack(reading);
    const from = received().length;

    await tapTab('Groups');

    expect(selectedTab()).toBe('Groups');
    expect(navigationBarTitles(tab('Groups')).at(-1)).toBe('Members');
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1_000);
    });
    expect(switchesIn(tab('Groups'))).toEqual([]);
    expect(settingsRequests(from)).toEqual([
      ['GET', notificationsPath(brisbane)],
    ]);
    await release();
    await waitFor(() =>
      expect(switchesIn(tab('Groups'))).toEqual([
        REQUESTS,
        'New Expenses: on',
        REPAYMENTS,
      ]),
    );
    expect(settingsRequests(from)).toHaveLength(1);
  });
});

describe('SHARING-465.1', () => {
  test("[SHARING-465.1] says in a kind's row that its category is off, with one button below the rows, until the user comes back having turned it on", async () => {
    categoriesAreOff('new-expenses');
    await inMembers();
    await expectSection([
      TITLE,
      REQUESTS,
      EXPENSES,
      OFF_NOTE,
      REPAYMENTS,
      `[${OPEN_SETTINGS}]`,
    ]);

    await pressInSection(OPEN_SETTINGS);
    expect(settingsOpened()).toBe(1);
    await goesToBackground();
    categoriesAreOff();
    await comesToForeground();

    await expectSection(UNCHANGED);
  });

  test('[SHARING-465.1] says so in each such row when the user comes back having turned two off, with one button', async () => {
    await inMembers();
    await expectSection(UNCHANGED);

    await goesToBackground();
    categoriesAreOff('repayments', 'join-requests');
    await comesToForeground();

    await expectSection([
      TITLE,
      REQUESTS,
      OFF_NOTE,
      EXPENSES,
      REPAYMENTS,
      OFF_NOTE,
      `[${OPEN_SETTINGS}]`,
    ]);
  });

  test('[SHARING-465.1] [SHARING-464.1] says so once, above the rows, while all notifications of the app are off', async () => {
    categoriesAreOff('new-expenses');
    systemSays('denied');

    await inMembers();

    await expectSection([
      TITLE,
      OFF_NOTE,
      `[${OPEN_SETTINGS}]`,
      REQUESTS,
      EXPENSES,
      REPAYMENTS,
    ]);
  });

  test("[SHARING-465.1] [SHARING-462.1] the switch of a kind whose category is off works as usual: Saving… takes the sentence's place until the API has answered", async () => {
    categoriesAreOff('new-expenses');
    const brisbane = await inMembers();
    await waitFor(() => expect(section()).toContain(OFF_NOTE));
    const release = keepAnswersBack(changing);

    await turn('New Expenses', true);

    await expectSection([
      TITLE,
      'Join Requests: on, disabled',
      'New Expenses: on, disabled',
      SAVING,
      'Repayments: on, disabled',
      `[${OPEN_SETTINGS}]`,
    ]);
    await release();
    await expectSection([
      TITLE,
      REQUESTS,
      'New Expenses: on',
      OFF_NOTE,
      REPAYMENTS,
      `[${OPEN_SETTINGS}]`,
    ]);
    expect(notificationsOn(brisbane).newExpenses).toBe(true);
  });
});

describe('SHARING-466.1', () => {
  test("[SHARING-466.1] Turn On Notifications asks once; after Don't Allow the section says that notifications are off", async () => {
    resetPush();
    userWillAnswer("Don't Allow");
    await inMembers();
    await expectSection([
      TITLE,
      NEVER_ASKED,
      `[${TURN_ON}]`,
      ...UNCHANGED.slice(1),
    ]);

    await pressInSection(TURN_ON);

    await expectSection([
      TITLE,
      OFF_NOTE,
      `[${OPEN_SETTINGS}]`,
      ...UNCHANGED.slice(1),
    ]);
    expect(promptsShown()).toBe(1);
  });
});

describe('SHARING-468.1', () => {
  test('[SHARING-468.1] each launch keeps the three categories, on a phone that was never asked and shares nothing too', async () => {
    resetPush();
    const app = await startExpenses();
    await waitFor(() => expect(pushCategories()).toEqual(ENGLISH));
    await app.unmount();
    await settle();
    // As on a phone whose app was replaced by one that has another category to keep.
    resetPush();

    await startExpenses();

    await waitFor(() => expect(pushCategories()).toEqual(ENGLISH));
    expect(promptsShown()).toBe(0);
    expect(received()).toEqual([]);
    expect(handOvers()).toEqual([]);
  });

  test("[SHARING-468.1] the categories follow the app's language when the user comes back to the app in another one", async () => {
    await startExpenses();
    await waitFor(() => expect(pushCategories()).toEqual(ENGLISH));

    await goesToBackground();
    setAppLanguage('zh-Hant');
    await comesToForeground();

    await waitFor(() => expect(pushCategories()).toEqual(CHINESE));
  });

  test("[SHARING-468.1] the categories follow the app's language when it changes while the app is open", async () => {
    await startExpenses();
    await waitFor(() => expect(pushCategories()).toEqual(ENGLISH));

    setAppLanguage('zh-Hant');
    // The app follows a change while it is open (SHELL-86.1): here, as it shows another screen.
    await tapTab('Groups');

    await waitFor(() => expect(pushCategories()).toEqual(CHINESE));
  });
});
