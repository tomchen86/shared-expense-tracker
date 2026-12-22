import { act, waitFor } from '@testing-library/react-native';
import { makeReadOnlyCopy } from '../../src/sync';
import { openArchivedGroup, openArchivedGroups } from './group-archive-app';
import {
  alertsShown,
  expectClosed,
  goBackFrom,
  isOpen,
  membersShown,
  openGroup,
  openMembers,
  pressOnBar,
  screenOf,
} from './group-details-app';
import {
  fillForm,
  openNewExpense,
  setAppLanguage,
  startExpenses,
  titleField,
} from './ledger-expense-app';
import { linesIn } from './ledger-expense-list-app';
import { archiveGroup } from './ledger-group-expense-app';
import {
  apiLosesNextAnswer,
  mistakes,
  received,
  removeWorld,
  resetWorld,
} from './sharing-app';
import {
  CANNOT_USE,
  HALF_LINK,
  TITLE as JOIN,
  forgetLinks,
  receiveLink,
} from './sharing-invite-link-app';
import {
  NEW_MEMBER,
  asks,
  groupRequests,
  startDecisionApi,
  startWithInvite,
  withdraws,
} from './sharing-decision-app';
import {
  TAYLOR_TOKEN,
  apiTakesPushTokens,
  handOverOf,
  handOvers,
  handingTheToken,
  pushArrives,
  expectReports,
  resetPush,
  tapsNotification,
  tokenBecomes,
  tokenReads,
  tokensHanded,
} from './sharing-push-app';
import { comesToForeground, goesToBackground } from './sharing-refresh-app';
import { settle } from './shell-appearance-app';
import {
  navigationBarTitles,
  selectedTab,
  tab,
  tapTab,
} from './shell-tabs-app';
import {
  YOU,
  appDatabase,
  eachTestGetsAPhone,
  groupId,
  showMembers,
} from './sync-app';
import {
  lunchCreated,
  otherPhoneUploads,
  startEventApi,
} from './sync-screens-app';

// Runs on iOS. Each test starts the whole app on Taylor's phone as
// sharing-decision.test.tsx does: Brisbane is a shared ledger that syncs and holds an
// invite another member's phone made, and other phones' requests to join are put in the
// API. The user taps a notification through the stand-in of sharing-push-app; the system
// says notifications are not allowed, so that the app hands no push token, except in the
// tests that say it allows them.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest.requireActual<typeof import('./sync-app')>('./sync-app').openPhone(),
}));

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

eachTestGetsAPhone('sharing-push-members-');

beforeEach(() => {
  resetWorld();
  forgetLinks();
  startEventApi();
  startDecisionApi();
  resetPush({ permission: 'denied' });
  apiTakesPushTokens();
});

afterEach(async () => {
  const wrong = mistakes();
  await removeWorld();
  expect(wrong).toEqual([]);
});

const TAYLOR_TOKEN_2 = 'ExponentPushToken[Taylor2Taylor2Taylor2T]';
const DANA_ROW = `Dana, ${NEW_MEMBER}`;
const MEMBERS = [YOU, 'Casey', 'Blake', 'Add Member'];
/** The ID of a group this phone does not have. */
const NO_SUCH_GROUP = 'c4a1e2d3-5b6f-4a7c-9d8e-0f1a2b3c4d5e';

const joinRequestTap = (groupId: string) => ({ kind: 'join-request', groupId });
const expenseTap = (groupId: string) => ({ kind: 'new-expense', groupId });
const repaymentTap = (groupId: string) => ({ kind: 'new-repayment', groupId });

/** How many times the app has downloaded the group's events since `from`. */
const downloads = (groupId: string, from: number) =>
  groupRequests(from).filter((line) =>
    line.startsWith(`GET /groups/${groupId}/events`),
  ).length;

/**
 * Waits until Brisbane's Members is open over Brisbane's screen on the Groups tab, which
 * shows its group's name under Members.
 */
async function expectBrisbanesMembers() {
  await waitFor(() => {
    const titles = navigationBarTitles(tab('Groups'));
    expect(titles).toEqual(['Groups', 'Brisbane', 'Members']);
  });
  await waitFor(() =>
    expect(membersShown().slice(-MEMBERS.length)).toEqual(MEMBERS),
  );
}

/** Waits until Brisbane's screen shows on the Groups tab, over the Groups root, with nothing over it. */
async function expectBrisbanesScreen() {
  await waitFor(() => {
    expect(navigationBarTitles(tab('Groups'))).toEqual(['Groups', 'Brisbane']);
    expect(selectedTab()).toBe('Groups');
  });
}

/**
 * A positive control for a test that expects no screen: a tap for Brisbane opens its
 * Members while the phone is in it. Leaves the app on the Expenses root, as before.
 */
async function heardThenBackOnExpenses(brisbane: string) {
  await tapTab('Expenses');
  await tapsNotification(joinRequestTap(brisbane));
  await expectBrisbanesMembers();
  await pressOnBar('Members', 'Close');
  await expectClosed('Members');
  await waitFor(() => expect(isOpen('Brisbane')).toBe(true));
  await goBackFrom('Brisbane');
  await tapTab('Expenses');
}

describe('SHARING-412.2', () => {
  const english = { token: TAYLOR_TOKEN };
  const chinese = { token: TAYLOR_TOKEN, language: 'zh-Hant' };

  test('[SHARING-412.2] [SHARING-423.1] a member with no request reports a change on return, then only a new token in that same language', async () => {
    resetPush({ permission: 'allowed', token: TAYLOR_TOKEN });
    await startWithInvite();
    await expectReports(english);
    await goesToBackground();
    setAppLanguage('zh-Hant');
    await comesToForeground();
    await expectReports(english, chinese);
    await goesToBackground();
    await comesToForeground();
    await expectReports(english, chinese);
    await goesToBackground();
    tokenBecomes(TAYLOR_TOKEN_2);
    await comesToForeground();
    await expectReports(english, chinese, {
      token: TAYLOR_TOKEN_2,
      language: 'zh-Hant',
    });
  });

  test('[SHARING-412.2] [SHARING-413.2] reports English again after losing the answer for Chinese and switching back', async () => {
    resetPush({ permission: 'allowed', token: TAYLOR_TOKEN });
    await startWithInvite();
    await expectReports(english);
    apiLosesNextAnswer(handingTheToken);
    await goesToBackground();
    setAppLanguage('zh-Hant');
    await comesToForeground();
    await expectReports(english, chinese);
    await goesToBackground();
    setAppLanguage('en');
    await comesToForeground();
    await expectReports(english, chinese, english);
    await goesToBackground();
    await comesToForeground();
    await expectReports(english, chinese, english);
  });

  test('[SHARING-412.2] a member phone that has no request hands its token when the app opens with notifications allowed, and again once the token has changed', async () => {
    resetPush({ permission: 'allowed', token: TAYLOR_TOKEN });

    await startWithInvite();

    await waitFor(() => expect(handOvers()).toHaveLength(1));
    tokenBecomes(TAYLOR_TOKEN_2);
    await goesToBackground();
    await comesToForeground();
    await waitFor(() => expect(handOvers()).toHaveLength(2));
    expect(tokensHanded()).toEqual([
      handOverOf(TAYLOR_TOKEN),
      handOverOf(TAYLOR_TOKEN_2),
    ]);
  });

  test('[SHARING-412.2] a phone whose groups are a read-only copy and a group that is no shared ledger reads no push token when the app opens, though the token changed', async () => {
    resetPush({ permission: 'allowed', token: TAYLOR_TOKEN });
    const { brisbane } = await startWithInvite({
      Brisbane: ['Casey', 'Blake'],
      Tokyo: [],
    });
    await waitFor(() => expect(handOvers()).toHaveLength(1));
    await act(async () => {
      await makeReadOnlyCopy(appDatabase(), brisbane, 'not-a-member');
    });
    await settle();
    tokenBecomes(TAYLOR_TOKEN_2);
    const read = tokenReads();

    await goesToBackground();
    await comesToForeground();
    await settle();

    expect(handOvers()).toHaveLength(1);
    expect(tokenReads()).toBe(read);
  });
});

describe('SHARING-415.1', () => {
  test('[SHARING-415.1] has the system show nothing for a push that arrives on a member phone that went through none of the moments that ask since it launched', async () => {
    const { brisbane } = await startWithInvite();
    await settle();

    expect(pushArrives(joinRequestTap(brisbane))).toBe('hidden');
  });
});

describe('SHARING-416.2', () => {
  test("[SHARING-416.2] a tap that brings the app back from the background opens the group's Members with the request, and the ledger syncs as on any opening, no more", async () => {
    const { brisbane } = await startWithInvite();
    await tapTab('Expenses');
    // What an opening without a tap does.
    let from = received().length;
    await goesToBackground();
    await comesToForeground();
    await settle();
    const usual = downloads(brisbane, from);
    await asks();
    from = received().length;

    await goesToBackground();
    await tapsNotification(joinRequestTap(brisbane));
    await comesToForeground();

    await expectBrisbanesMembers();
    await waitFor(() => expect(membersShown()[0]).toBe(DANA_ROW));
    await settle();
    expect(usual).toBeGreaterThan(0);
    expect(downloads(brisbane, from)).toBe(usual);
    expect(alertsShown()).toEqual([]);
    // Members is over Brisbane's screen: closing it shows that screen.
    await pressOnBar('Members', 'Close');
    await expectClosed('Members');
    await waitFor(() =>
      expect(navigationBarTitles(tab('Groups'))).toEqual([
        'Groups',
        'Brisbane',
      ]),
    );
  });

  test("[SHARING-416.2] a tap with the app open opens the group's Members, which lists the requests, and starts no sync", async () => {
    const { brisbane } = await startWithInvite();
    await tapTab('Expenses');
    await asks();
    const from = received().length;

    await tapsNotification(joinRequestTap(brisbane));

    await expectBrisbanesMembers();
    await waitFor(() => expect(membersShown()[0]).toBe(DANA_ROW));
    expect(downloads(brisbane, from)).toBe(0);
  });

  test("[SHARING-416.2] a tap while the group's screen shows opens Members over it, and no second screen of the group", async () => {
    const { brisbane } = await startWithInvite();
    await asks();
    await tapTab('Groups');
    await openGroup('Brisbane');

    await tapsNotification(joinRequestTap(brisbane));

    await expectBrisbanesMembers();
    await pressOnBar('Members', 'Close');
    await expectClosed('Members');
    await expectBrisbanesScreen();
  });

  test("[SHARING-416.2] a tap that launches the app opens the group's Members once the app has loaded", async () => {
    const { app, brisbane } = await startWithInvite();
    await asks();
    await app.unmount();
    await settle();

    await tapsNotification(joinRequestTap(brisbane));
    await startExpenses();

    await expectBrisbanesMembers();
    await waitFor(() => expect(membersShown()[0]).toBe(DANA_ROW));
  });

  test('[SHARING-416.2] opens Members with no such row and no alert when the request is gone', async () => {
    const { brisbane } = await startWithInvite();
    await tapTab('Expenses');
    await asks();
    withdraws(brisbane);

    await tapsNotification(joinRequestTap(brisbane));

    await expectBrisbanesMembers();
    await waitFor(() => expect(membersShown()).toEqual(MEMBERS));
    await settle();
    expect(membersShown()).toEqual(MEMBERS);
    expect(alertsShown()).toEqual([]);
  });

  test('[SHARING-416.2] taps on two notifications of one group open Members once', async () => {
    const { brisbane } = await startWithInvite();
    await tapTab('Expenses');
    await asks();

    await tapsNotification(joinRequestTap(brisbane));
    await expectBrisbanesMembers();
    await tapsNotification(joinRequestTap(brisbane));
    await settle();

    await expectBrisbanesMembers();
    await pressOnBar('Members', 'Close');
    await expectClosed('Members');
    await waitFor(() =>
      expect(navigationBarTitles(tab('Groups'))).toEqual([
        'Groups',
        'Brisbane',
      ]),
    );
  });

  test("[SHARING-416.2] with Join Group open, a tap closes it and opens the group's Members, and a tap for a group this phone does not have leaves it open", async () => {
    const { brisbane } = await startWithInvite();
    await tapTab('Expenses');
    await asks();
    await receiveLink(HALF_LINK);
    await waitFor(() => expect(linesIn(screenOf(JOIN))).toEqual(CANNOT_USE));

    await tapsNotification(joinRequestTap(NO_SUCH_GROUP));
    await settle();
    expect(isOpen(JOIN)).toBe(true);
    await tapsNotification(joinRequestTap(brisbane));

    await expectClosed(JOIN);
    await expectBrisbanesMembers();
    await waitFor(() => expect(membersShown()[0]).toBe(DANA_ROW));
  });

  test('[SHARING-416.2] opens no screen for a group this phone does not have, and opens Members for the one it has', async () => {
    const { brisbane } = await startWithInvite();
    await tapTab('Expenses');

    await tapsNotification(joinRequestTap(NO_SUCH_GROUP));
    await settle();

    expect(isOpen('Members')).toBe(false);
    expect(selectedTab()).toBe('Expenses');
    expect(alertsShown()).toEqual([]);
    // A positive control: the tap is heard.
    await tapsNotification(joinRequestTap(brisbane));
    await expectBrisbanesMembers();
  });

  test('[SHARING-416.2] opens no screen for a group that is archived on this phone', async () => {
    const { brisbane } = await startWithInvite({
      Brisbane: ['Casey', 'Blake'],
      Tokyo: [],
    });
    await heardThenBackOnExpenses(brisbane);
    await archiveGroup('Brisbane');
    await tapTab('Expenses');

    await tapsNotification(joinRequestTap(brisbane));
    await settle();

    expect(isOpen('Members')).toBe(false);
    expect(selectedTab()).toBe('Expenses');
    expect(alertsShown()).toEqual([]);
  });

  test('[SHARING-416.2] opens no screen for a group of which this phone holds a read-only copy', async () => {
    const { brisbane } = await startWithInvite();
    await heardThenBackOnExpenses(brisbane);
    await act(async () => {
      await makeReadOnlyCopy(appDatabase(), brisbane, 'not-a-member');
    });
    await settle();

    await tapsNotification(joinRequestTap(brisbane));
    await settle();

    expect(isOpen('Members')).toBe(false);
    expect(selectedTab()).toBe('Expenses');
    expect(alertsShown()).toEqual([]);
  });

  test('[SHARING-416.2] opens no screen for a group of this phone that is not a shared ledger', async () => {
    const { brisbane } = await startWithInvite({
      Brisbane: ['Casey', 'Blake'],
      Tokyo: [],
    });
    const tokyo = await groupId('Tokyo');
    await heardThenBackOnExpenses(brisbane);

    await tapsNotification(joinRequestTap(tokyo));
    await settle();

    expect(isOpen('Members')).toBe(false);
    expect(selectedTab()).toBe('Expenses');
    expect(alertsShown()).toEqual([]);
  });
});

describe('SHARING-418.2', () => {
  test('[SHARING-418.2] a tap on a notification of another kind opens no screen, though it names a group whose Members a request to join opens', async () => {
    const { brisbane } = await startWithInvite();
    await heardThenBackOnExpenses(brisbane);

    await tapsNotification({ kind: 'new-comment', groupId: brisbane });
    await settle();

    expect(isOpen('Members')).toBe(false);
    expect(selectedTab()).toBe('Expenses');
    expect(alertsShown()).toEqual([]);
  });
});

describe('SHARING-467.1', () => {
  /** A tap that opens Brisbane's screen, then back on the Expenses root: the taps are heard. */
  async function heardThenBack(brisbane: string) {
    await tapTab('Expenses');
    await tapsNotification(expenseTap(brisbane));
    await expectBrisbanesScreen();
    await goBackFrom('Brisbane');
    await tapTab('Expenses');
  }

  test("[SHARING-467.1] a tap that brings the app back from the background opens the group's screen with the new expense, and the ledger syncs as on any opening, no more", async () => {
    const { brisbane } = await startWithInvite();
    await tapTab('Expenses');
    // What an opening without a tap does.
    let from = received().length;
    await goesToBackground();
    await comesToForeground();
    await settle();
    const usual = downloads(brisbane, from);
    otherPhoneUploads(brisbane, await lunchCreated());
    from = received().length;

    await goesToBackground();
    await tapsNotification(expenseTap(brisbane));
    await comesToForeground();

    await expectBrisbanesScreen();
    await waitFor(() =>
      expect(linesIn(screenOf('Brisbane'))).toContain('Lunch'),
    );
    await settle();
    expect(usual).toBeGreaterThan(0);
    expect(downloads(brisbane, from)).toBe(usual);
    expect(alertsShown()).toEqual([]);
  });

  test("[SHARING-467.1] a tap with the app open opens the group's screen and starts no sync", async () => {
    const { brisbane } = await startWithInvite();
    await tapTab('Expenses');
    const from = received().length;

    await tapsNotification(repaymentTap(brisbane));

    await expectBrisbanesScreen();
    await settle();
    expect(downloads(brisbane, from)).toBe(0);
  });

  test("[SHARING-467.1] a tap that launches the app opens the group's screen once the app has loaded", async () => {
    const { app, brisbane } = await startWithInvite();
    await app.unmount();
    await settle();

    await tapsNotification(repaymentTap(brisbane));
    await startExpenses();

    await expectBrisbanesScreen();
  });

  test.each([
    ["the group's screen shows", expenseTap, () => openGroup('Brisbane')],
    [
      "the group's Members is open over its screen",
      repaymentTap,
      async () => {
        await openGroup('Brisbane');
        await openMembers('Brisbane');
      },
    ],
  ])(
    '[SHARING-467.1] when %s, a tap leaves one screen of the group, with no Members over it: one step back is the Groups root',
    async (_, tapped, open) => {
      const { brisbane } = await startWithInvite();
      await heardThenBack(brisbane);
      await tapTab('Groups');
      await open();

      await tapsNotification(tapped(brisbane));

      await expectBrisbanesScreen();
      await goBackFrom('Brisbane');
      expect(navigationBarTitles(tab('Groups'))).toEqual(['Groups']);
    },
  );

  test("[SHARING-467.1] with another group's Members open, a tap closes it and opens the group's screen", async () => {
    const { brisbane } = await startWithInvite({
      Brisbane: ['Casey', 'Blake'],
      Tokyo: ['Casey'],
    });
    await showMembers('Tokyo');

    await tapsNotification(expenseTap(brisbane));

    await waitFor(() =>
      expect(navigationBarTitles(tab('Groups')).at(-1)).toBe('Brisbane'),
    );
    expect(isOpen('Members')).toBe(false);
    expect(selectedTab()).toBe('Groups');
  });

  test("[SHARING-467.1] a form with something typed is still there after going back from the group's screen, and nothing asks to discard it", async () => {
    const { brisbane } = await startWithInvite();
    await tapTab('Expenses');
    await openNewExpense();
    await fillForm({ title: 'Taxi' });

    await tapsNotification(expenseTap(brisbane));

    await waitFor(() => expect(isOpen('Brisbane')).toBe(true));
    expect(alertsShown()).toEqual([]);
    await goBackFrom('Brisbane');
    await waitFor(() => expect(titleField().props.value).toBe('Taxi'));
    expect(alertsShown()).toEqual([]);
  });

  test("[SHARING-467.1] with Join Group open, a tap closes it and opens the group's screen, and a tap for a group this phone does not have leaves it open", async () => {
    const { brisbane } = await startWithInvite();
    await tapTab('Expenses');
    await receiveLink(HALF_LINK);
    await waitFor(() => expect(linesIn(screenOf(JOIN))).toEqual(CANNOT_USE));

    await tapsNotification(expenseTap(NO_SUCH_GROUP));
    await settle();
    expect(isOpen(JOIN)).toBe(true);
    await tapsNotification(expenseTap(brisbane));

    await expectClosed(JOIN);
    await expectBrisbanesScreen();
  });

  test('[SHARING-467.1] a tap for an archived group opens its screen on the Settings tab', async () => {
    const { brisbane } = await startWithInvite();
    await archiveGroup('Brisbane');
    await tapTab('Expenses');

    await tapsNotification(repaymentTap(brisbane));

    await waitFor(() =>
      expect(navigationBarTitles(tab('Settings')).at(-1)).toBe('Brisbane'),
    );
    expect(selectedTab()).toBe('Settings');
    expect(linesIn(screenOf('Brisbane'))).toContain('Restore Group');
    expect(isOpen('Members')).toBe(false);
    expect(alertsShown()).toEqual([]);
  });

  test("[SHARING-467.1] with an archived group's Members open over its screen, a tap leaves one screen of the group: one step back is Archived Groups", async () => {
    const { brisbane } = await startWithInvite();
    await archiveGroup('Brisbane');
    await openArchivedGroups();
    await openArchivedGroup('Brisbane');
    await openMembers('Brisbane');

    await tapsNotification(expenseTap(brisbane));

    await waitFor(() => expect(isOpen('Members')).toBe(false));
    await settle();
    expect(selectedTab()).toBe('Settings');
    expect(navigationBarTitles(tab('Settings'))).toEqual([
      'Settings',
      'Archived Groups',
      'Brisbane',
    ]);
    expect(alertsShown()).toEqual([]);
  });

  test.each<[string, (brisbane: string) => Promise<string>]>([
    ['a group this phone does not have', async () => NO_SUCH_GROUP],
    [
      'a group of which this phone holds a read-only copy',
      async (brisbane) => {
        await act(async () => {
          await makeReadOnlyCopy(appDatabase(), brisbane, 'not-a-member');
        });
        await settle();
        return brisbane;
      },
    ],
    [
      'a group of this phone that is not a shared ledger',
      () => groupId('Tokyo'),
    ],
  ])('[SHARING-467.1] opens no screen for %s', async (_, prepare) => {
    const { brisbane } = await startWithInvite({
      Brisbane: ['Casey', 'Blake'],
      Tokyo: [],
    });
    await heardThenBack(brisbane);
    const group = await prepare(brisbane);
    await tapTab('Expenses');

    for (const tapped of [expenseTap, repaymentTap]) {
      await tapsNotification(tapped(group));
      await settle();

      expect(selectedTab()).toBe('Expenses');
      expect(navigationBarTitles(tab('Groups'))).toEqual(['Groups']);
      expect(alertsShown()).toEqual([]);
    }
  });
});
