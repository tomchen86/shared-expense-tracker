import { act, fireEvent, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { makeReadOnlyCopy } from '../../src/sync';
import { openArchivedGroup, openArchivedGroups } from './group-archive-app';
import {
  alertsShown,
  expectClosed,
  goBackFrom,
  isOpen,
  memberField,
  memberNameField,
  membersShown,
  openGroup,
  openMemberField,
  openMembers,
  openRenameMember,
  pressAlertButton,
  pressOnBar,
  screenOf,
  tapMember,
  textsOn,
} from './group-details-app';
import {
  fillForm,
  openNewExpense,
  restart,
  setAppLanguage,
  setPhoneLanguage,
  startExpenses,
  titleField,
} from './ledger-expense-app';
import { expensesRoot, linesIn } from './ledger-expense-list-app';
import {
  addGroupExpense,
  archiveGroup,
  groupCardTitles,
} from './ledger-group-expense-app';
import { typeSearch } from './ledger-list-find-app';
import { chooseLanguage, tabTitles } from './language-row-app';
import {
  apiLosesNextAnswer,
  goOffline,
  goOnline,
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
  closeInvite,
  inviteBar,
  inviteButton,
  invited,
  keepAnswersBack,
  shownLink,
} from './sharing-invite-app';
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
  promptsShown,
  pushArrives,
  expectReports,
  resetPush,
  tapsNotification,
  tokenBecomes,
  tokenReads,
  tokensHanded,
} from './sharing-push-app';
import { comesToForeground, goesToBackground } from './sharing-refresh-app';
import {
  LEAVE,
  LEAVE_GROUP,
  LEAVING,
  LEFT_BANNER,
  REMOVE,
  REMOVE_FROM_GROUP,
  REMOVING,
  UNABLE_TO_LEAVE,
  UNABLE_TO_REMOVE,
  apiAnswersRemoval,
  danaJoined,
  holdRemovals,
  releaseRemovals,
  startRemovalApi,
} from './sharing-removal-app';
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
  startSynced,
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

// The language selected for the app is the phone's, as in interface-language-choice.test.tsx.
jest.mock('../../src/ui/i18n/system-locales', () => {
  const phone = () =>
    jest.requireActual<typeof import('./ledger-expense-app')>(
      './ledger-expense-app',
    );
  return {
    androidLocaleSettings: () => null,
    chosenAppLanguage: () => phone().appLanguage(),
    chooseAppLanguage: (language: string | null) =>
      phone().setAppLanguage(language),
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

/** Searches for "taxi" on Expenses and opens Brisbane from there: Casey's own Taxi is on it, and Dinner is not. */
async function searchOpensBrisbane() {
  for (const title of ['Taxi', 'Dinner']) {
    await addGroupExpense({
      group: 'Brisbane',
      payer: 'Casey',
      sharers: ['Casey'],
      title,
      amount: '9',
    });
  }
  await typeSearch('Expenses', 'taxi');
  await fireEvent.press(
    within(expensesRoot()).getByRole('button', {
      name: 'Brisbane, 1 expense',
    }),
  );
  await settle();
  expect(selectedTab()).toBe('Expenses');
  expect(groupCardTitles('Brisbane')).toEqual(['Taxi']);
}

/** The Members of Brisbane, open over its screen, which `open` opens, on the Groups tab unless given. Dana, whom her own phone represents, is in it. Tokyo is a shared ledger too. */
async function inMembersWithDana(open = () => showMembers('Brisbane')) {
  startRemovalApi();
  const app = await startSynced(
    { Brisbane: ['Casey', 'Blake'], Tokyo: ['Casey'] },
    ['Brisbane', 'Tokyo'],
  );
  const brisbane = await danaJoined();
  await open();
  return { app, brisbane, tokyo: await groupId('Tokyo') };
}

/** Leaves Brisbane in Members; the API has the request and keeps its answer back. */
async function leaves() {
  const menu = await tapMember(YOU);
  await menu!.choose(LEAVE_GROUP);
  holdRemovals('leave');
  await pressAlertButton(LEAVE);
  await waitFor(() => expect(membersShown()).toContain(`${YOU}, ${LEAVING}`));
}

/** Lets a second pass, in which every screen that a tap opens or closes has done so. */
async function comesToRest() {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(1_000);
  });
  await settle();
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

  test('[SHARING-412.2] [SHARING-413.3] reports English again after losing the answer for Chinese and switching back', async () => {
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

describe('SHARING-436.1', () => {
  const english = { token: TAYLOR_TOKEN };
  const chinese = { token: TAYLOR_TOKEN, language: 'zh-Hant' };
  const ENGLISH = ['Groups', 'Expenses', 'Settings'];
  const CHINESE = ['群組', '支出', '設定'];

  /** Taylor's phone, with Brisbane and its token confirmed in English, on Settings. */
  async function reportedInEnglish() {
    resetPush({ permission: 'allowed', token: TAYLOR_TOKEN });
    await startWithInvite();
    await expectReports(english);
    await tapTab('Settings');
  }

  const leaveAndReturn = async () => {
    await goesToBackground();
    await comesToForeground();
  };

  test('[SHARING-436.1] hands the token once right after a language is chosen, and not again on return or for a choice that keeps the language', async () => {
    await reportedInEnglish();

    await chooseLanguage('繁體中文');

    await expectReports(english, chinese);
    expect(handOvers()[1].deviceId).toBe(handOvers()[0].deviceId);
    await leaveAndReturn();
    await expectReports(english, chinese);

    // 依照系統 on a phone whose first language is Traditional Chinese.
    setPhoneLanguage('zh-Hant-TW');
    await chooseLanguage('依照系統');
    expect(tabTitles()).toEqual(CHINESE);
    await expectReports(english, chinese);

    await chooseLanguage('English');
    await expectReports(english, chinese, english);

    // System, which changes the language back to the phone's.
    await chooseLanguage('System');
    expect(tabTitles()).toEqual(CHINESE);
    await expectReports(english, chinese, english, chinese);
    expect(promptsShown()).toBe(0);
  });

  test('[SHARING-436.1] [SHARING-412.2] hands a token the system has replaced at a choice that keeps the language', async () => {
    await reportedInEnglish();
    tokenBecomes(TAYLOR_TOKEN_2);

    await chooseLanguage('English');

    expect(tabTitles()).toEqual(ENGLISH);
    await expectReports(english, { token: TAYLOR_TOKEN_2 });
  });

  test('[SHARING-436.1] [SHARING-412.2] [SHARING-413.3] hands English again at a choice after the answer to the one in Chinese was lost', async () => {
    await reportedInEnglish();
    apiLosesNextAnswer(handingTheToken);
    await chooseLanguage('繁體中文');
    await expectReports(english, chinese);

    await chooseLanguage('English');

    await expectReports(english, chinese, english);
    await leaveAndReturn();
    await expectReports(english, chinese, english);
  });

  test('[SHARING-436.1] [SHARING-413.3] changes the language offline without an alert and hands the token at the next opening, not when the network is back', async () => {
    await reportedInEnglish();
    goOffline();

    await chooseLanguage('繁體中文');

    expect(tabTitles()).toEqual(CHINESE);
    await expectReports(english);
    goOnline();
    await settle();
    expect(alertsShown()).toEqual([]);
    await expectReports(english);

    await leaveAndReturn();
    await expectReports(english, chinese);
  });

  test('[SHARING-436.1] [SHARING-412.2] waits for the answer to the hand-over in progress before it hands the language changed back', async () => {
    await reportedInEnglish();
    let held = false;
    const answer = keepAnswersBack((request) => {
      if (!handingTheToken(request)) return false;
      held = true;
      return true;
    });
    await chooseLanguage('繁體中文');
    await expectReports(english, chinese);
    await waitFor(() => expect(held).toBe(true));

    await chooseLanguage('English');

    expect(tabTitles()).toEqual(ENGLISH);
    await expectReports(english, chinese);
    await answer();
    await expectReports(english, chinese, english);
  });

  test.each([
    ['are not allowed', 'denied'],
    ['have not been asked about yet', 'undetermined'],
  ] as const)(
    '[SHARING-436.1] reads no token and shows no prompt while notifications %s',
    async (_, permission) => {
      resetPush({ permission });
      await startWithInvite();
      await tapTab('Settings');

      await chooseLanguage('繁體中文');

      expect(tabTitles()).toEqual(CHINESE);
      await expectReports();
      expect(tokenReads()).toBe(0);
      expect(promptsShown()).toBe(0);
    },
  );

  test('[SHARING-436.1] reads no token on a phone with no shared ledger and no request', async () => {
    resetPush({ permission: 'allowed', token: TAYLOR_TOKEN });
    await startExpenses();
    await tapTab('Settings');

    await chooseLanguage('繁體中文');

    expect(tabTitles()).toEqual(CHINESE);
    await expectReports();
    expect(tokenReads()).toBe(0);
    expect(promptsShown()).toBe(0);
  });
});

describe('SHARING-415.1', () => {
  test('[SHARING-415.1] has the system show nothing for a push that arrives on a member phone that went through none of the moments that ask since it launched', async () => {
    const { brisbane } = await startWithInvite();
    await settle();

    expect(pushArrives(joinRequestTap(brisbane))).toBe('hidden');
  });
});

describe('SHARING-416.3', () => {
  test("[SHARING-416.3] a tap that brings the app back from the background opens the group's Members with the request, and the ledger syncs as on any opening, no more", async () => {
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

  test("[SHARING-416.3] a tap with the app open opens the group's Members, which lists the requests, and starts no sync", async () => {
    const { brisbane } = await startWithInvite();
    await tapTab('Expenses');
    await asks();
    const from = received().length;

    await tapsNotification(joinRequestTap(brisbane));

    await expectBrisbanesMembers();
    await waitFor(() => expect(membersShown()[0]).toBe(DANA_ROW));
    expect(downloads(brisbane, from)).toBe(0);
  });

  test("[SHARING-416.3] a tap while the group's screen shows opens Members over it, and no second screen of the group", async () => {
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

  test("[SHARING-416.3] a tap that launches the app opens the group's Members once the app has loaded", async () => {
    const { app, brisbane } = await startWithInvite();
    await asks();
    await app.unmount();
    await settle();

    await tapsNotification(joinRequestTap(brisbane));
    await startExpenses();

    await expectBrisbanesMembers();
    await waitFor(() => expect(membersShown()[0]).toBe(DANA_ROW));
  });

  test('[SHARING-416.3] opens Members with no such row and no alert when the request is gone', async () => {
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

  test("[SHARING-416.3] with Join Group open, a tap closes it and opens the group's Members, and a tap for a group this phone does not have leaves it open", async () => {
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

  test('[SHARING-416.3] opens no screen for a group this phone does not have, and opens Members for the one it has', async () => {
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

  test('[SHARING-416.3] opens no screen for a group that is archived on this phone', async () => {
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

  test('[SHARING-416.3] opens no screen for a group of which this phone holds a read-only copy', async () => {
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

  test('[SHARING-416.3] opens no screen for a group of this phone that is not a shared ledger', async () => {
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

describe('SHARING-510.1', () => {
  test.each(['Expenses', 'Settings'])(
    "[SHARING-510.1] [SHARING-416.3] with the group's Members open on the Groups tab, a tap while %s is selected shows that Members, with the request that came since: one step back from the group's screen is the Groups root",
    async (selected) => {
      const { brisbane } = await startWithInvite();
      await showMembers('Brisbane');
      await tapTab(selected);
      await asks();

      await tapsNotification(joinRequestTap(brisbane));

      await waitFor(() => expect(selectedTab()).toBe('Groups'));
      await comesToRest();
      await expectBrisbanesMembers();
      await waitFor(() => expect(membersShown()[0]).toBe(DANA_ROW));
      await pressOnBar('Members', 'Close');
      await expectClosed('Members');
      await expectBrisbanesScreen();
      await goBackFrom('Brisbane');
      expect(navigationBarTitles(tab('Groups'))).toEqual(['Groups']);
    },
  );

  test("[SHARING-510.1] a tap while the group's Members shows lists the requests again there, and leaves the name typed in it", async () => {
    const { brisbane } = await startWithInvite();
    await showMembers('Brisbane');
    await openMemberField();
    await fireEvent.changeText(memberField()!, 'Evan');
    await asks();
    const from = received().length;

    await tapsNotification(joinRequestTap(brisbane));

    await waitFor(() => expect(membersShown()[0]).toBe(DANA_ROW));
    await comesToRest();
    expect(memberField()?.props.value).toBe('Evan');
    expect(downloads(brisbane, from)).toBe(0);
    await pressOnBar('Members', 'Close');
    await expectClosed('Members');
    await expectBrisbanesScreen();
  });

  test('[SHARING-510.1] a tap while Invite is open over Members leaves it open, with the same QR code and the request that came since', async () => {
    const { brisbane } = await startWithInvite();
    const link = await invited('Brisbane');
    expect(inviteButton(DANA_ROW)).toBeUndefined();
    await asks();

    await tapsNotification(joinRequestTap(brisbane));

    await waitFor(() => expect(inviteButton(DANA_ROW)).toBeDefined());
    await comesToRest();
    expect(shownLink()).toBe(link);
    await closeInvite();
    await expectBrisbanesMembers();
  });

  test("[SHARING-510.1] a tap while Join Group is open over the group's Members closes it and shows that Members, with the request that came since", async () => {
    const { brisbane } = await startWithInvite();
    await showMembers('Brisbane');
    await receiveLink(HALF_LINK);
    await waitFor(() => expect(linesIn(screenOf(JOIN))).toEqual(CANNOT_USE));
    await asks();

    await tapsNotification(joinRequestTap(brisbane));

    await expectClosed(JOIN);
    await comesToRest();
    await expectBrisbanesMembers();
    await waitFor(() => expect(membersShown()[0]).toBe(DANA_ROW));
    await pressOnBar('Members', 'Close');
    await expectClosed('Members');
    await expectBrisbanesScreen();
  });

  test('[SHARING-510.1] taps on two notifications of one group open Members once', async () => {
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
});

describe('SHARING-511.1', () => {
  /** How many Members are open, on all tabs together. */
  const membersOpen = () =>
    navigationBarTitles().filter((title) => title === 'Members').length;

  test.each([
    [
      'another group',
      () => showMembers('Tokyo'),
      { Groups: ['Groups', 'Tokyo', 'Brisbane', 'Members'] },
    ],
    [
      'an archived group',
      async () => {
        await archiveGroup('Tokyo');
        await openArchivedGroups();
        await openArchivedGroup('Tokyo');
        await openMembers('Tokyo');
      },
      {
        Groups: ['Groups', 'Brisbane', 'Members'],
        Settings: ['Settings', 'Archived Groups', 'Tokyo'],
      },
    ],
  ])(
    "[SHARING-511.1] with the Members of %s open, a tap closes it, leaves the screen under it, and opens the group's Members over the group's screen",
    async (_, open, after) => {
      const { brisbane } = await startWithInvite({
        Brisbane: ['Casey', 'Blake'],
        Tokyo: ['Dana'],
      });
      await open();

      await tapsNotification(joinRequestTap(brisbane));

      await waitFor(() =>
        expect(navigationBarTitles(tab('Groups')).slice(-2)).toEqual([
          'Brisbane',
          'Members',
        ]),
      );
      await comesToRest();
      expect(membersOpen()).toBe(1);
      expect(selectedTab()).toBe('Groups');
      for (const [name, titles] of Object.entries(after))
        expect(navigationBarTitles(tab(name))).toEqual(titles);
      await waitFor(() => expect(membersShown()).toEqual(MEMBERS));
    },
  );

  test("[SHARING-511.1] with Invite open over another group's Members, a tap closes both and opens the group's Members over the group's screen", async () => {
    await startWithInvite({ Brisbane: ['Casey', 'Blake'], Tokyo: ['Casey'] }, [
      'Brisbane',
      'Tokyo',
    ]);
    const tokyo = await groupId('Tokyo');
    await invited('Brisbane');

    await tapsNotification(joinRequestTap(tokyo));

    const titles = () => navigationBarTitles(tab('Groups'));
    await waitFor(() =>
      expect(titles().slice(-2)).toEqual(['Tokyo', 'Members']),
    );
    await comesToRest();
    // Invite has a bar of its own, so an open one would be in this list too.
    expect(titles()).toEqual(['Groups', 'Brisbane', 'Tokyo', 'Members']);
    expect(inviteBar()).toBeUndefined();
    await waitFor(() =>
      expect(membersShown()).toEqual([YOU, 'Casey', 'Add Member']),
    );
  });

  test("[SHARING-511.1] with the group's Members open over the screen that a search on Expenses opened, a tap opens Members on the Groups tab, and leaves the search where it is, with no Members over it", async () => {
    const { brisbane } = await startWithInvite();
    await searchOpensBrisbane();
    await openMembers('Brisbane');

    await tapsNotification(joinRequestTap(brisbane));

    await waitFor(() => expect(selectedTab()).toBe('Groups'));
    await expectBrisbanesMembers();
    await comesToRest();
    expect(navigationBarTitles(tab('Expenses'))).toEqual([
      'Expenses',
      'Brisbane',
    ]);
    // The group's screen has both expenses, and the one that searches still only Taxi.
    expect(linesIn(tab('Groups'))).toEqual(
      expect.arrayContaining(['Taxi', 'Dinner']),
    );
    expect(linesIn(tab('Expenses'))).toContain('Taxi');
    expect(linesIn(tab('Expenses'))).not.toContain('Dinner');
  });

  test("[SHARING-511.1] with Rename Member open over the group's Members, a tap opens the group's screen and Members over it, and going back shows what was typed, with nothing asking to discard it", async () => {
    const { brisbane } = await startWithInvite();
    await showMembers('Brisbane');
    await openRenameMember('Casey');
    await fireEvent.changeText(memberNameField(), 'Casey Lee');
    const under = ['Groups', 'Brisbane', 'Members', 'Rename Member'];
    const titles = () => navigationBarTitles(tab('Groups'));

    await tapsNotification(joinRequestTap(brisbane));

    await waitFor(() =>
      expect(titles()).toEqual([...under, 'Brisbane', 'Members']),
    );
    await comesToRest();
    expect(titles()).toEqual([...under, 'Brisbane', 'Members']);
    // As Back does: two screens have each of these titles.
    await act(async () => router.back());
    await settle();
    expect(titles()).toEqual([...under, 'Brisbane']);
    await act(async () => router.back());
    await settle();
    expect(titles()).toEqual(under);
    expect(memberNameField().props.value).toBe('Casey Lee');
    expect(alertsShown()).toEqual([]);
  });

  test("[SHARING-511.1] a tap for another group while the user leaves the group in Members opens that group's Members at once, and the Members that could not be closed is still there after the API has refused", async () => {
    const { tokyo } = await inMembersWithDana();
    apiAnswersRemoval('leave', 500, {});
    await leaves();
    const under = ['Groups', 'Brisbane', 'Members'];
    const titles = () => navigationBarTitles(tab('Groups'));

    await tapsNotification(joinRequestTap(tokyo));

    await waitFor(() =>
      expect(titles()).toEqual([...under, 'Tokyo', 'Members']),
    );
    await releaseRemovals();
    await comesToRest();
    expect(titles()).toEqual([...under, 'Tokyo', 'Members']);
    await act(async () => router.back());
    await settle();
    await goBackFrom('Tokyo');
    expect(titles()).toEqual(under);
    await waitFor(() => expect(membersShown()).toContain(YOU));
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

describe('SHARING-467.4', () => {
  /** A tap that opens Brisbane's screen, then back on the Expenses root: the taps are heard. */
  async function heardThenBack(brisbane: string) {
    await tapTab('Expenses');
    await tapsNotification(expenseTap(brisbane));
    await expectBrisbanesScreen();
    await goBackFrom('Brisbane');
    await tapTab('Expenses');
  }

  test("[SHARING-467.4] a tap that brings the app back from the background opens the group's screen with the new expense, and the ledger syncs as on any opening, no more", async () => {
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

  test("[SHARING-467.4] a tap with the app open opens the group's screen and starts no sync", async () => {
    const { brisbane } = await startWithInvite();
    await tapTab('Expenses');
    const from = received().length;

    await tapsNotification(repaymentTap(brisbane));

    await expectBrisbanesScreen();
    await settle();
    expect(downloads(brisbane, from)).toBe(0);
  });

  test("[SHARING-467.4] a tap that launches the app opens the group's screen once the app has loaded", async () => {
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
    [
      "the group's screen is open on the Groups tab and Expenses is selected",
      repaymentTap,
      async () => {
        await openGroup('Brisbane');
        await tapTab('Expenses');
      },
    ],
    [
      "the group's Members is open on the Groups tab and Expenses is selected",
      expenseTap,
      async () => {
        await openGroup('Brisbane');
        await openMembers('Brisbane');
        await tapTab('Expenses');
      },
    ],
    [
      "the group's Members is open on the Groups tab and Settings is selected",
      repaymentTap,
      async () => {
        await openGroup('Brisbane');
        await openMembers('Brisbane');
        await tapTab('Settings');
      },
    ],
  ])(
    '[SHARING-467.4] when %s, a tap leaves one screen of the group, with no Members over it: one step back is the Groups root',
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

  test("[SHARING-467.4] with another group's Members open, a tap closes it and opens the group's screen", async () => {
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

  test("[SHARING-467.4] a form with something typed is still there after going back from the group's screen, and nothing asks to discard it", async () => {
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

  test("[SHARING-467.4] with Join Group open, a tap closes it and opens the group's screen, and a tap for a group this phone does not have leaves it open", async () => {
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

  test('[SHARING-467.4] a tap for an archived group opens its screen on the Settings tab', async () => {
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

  test("[SHARING-467.4] with an archived group's Members open over its screen, a tap leaves one screen of the group: one step back is Archived Groups", async () => {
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

  test.each<[string, () => Promise<void>]>([
    ["the group's screen that a search on Expenses opened", async () => {}],
    [
      "the group's Members over the screen that a search on Expenses opened",
      () => openMembers('Brisbane'),
    ],
  ])(
    "[SHARING-467.4] with %s showing, a tap opens the group's screen on the Groups tab, and leaves the search where it is, with no Members over it",
    async (_, open) => {
      const { brisbane } = await startWithInvite();
      await searchOpensBrisbane();
      await open();

      await tapsNotification(expenseTap(brisbane));

      await expectBrisbanesScreen();
      expect(isOpen('Members')).toBe(false);
      // The Groups tab's screen comes first of the two of that name.
      expect(groupCardTitles('Brisbane').sort()).toEqual(['Dinner', 'Taxi']);
      await goBackFrom('Brisbane');
      expect(navigationBarTitles(tab('Groups'))).toEqual(['Groups']);
      await tapTab('Expenses');
      expect(navigationBarTitles(tab('Expenses'))).toEqual([
        'Expenses',
        'Brisbane',
      ]);
      expect(groupCardTitles('Brisbane')).toEqual(['Taxi']);
    },
  );

  describe('while Members cannot be closed', () => {
    const titles = () => navigationBarTitles(tab('Groups'));

    /** Removes Dana in Members; the API has the request and keeps its answer back. */
    async function removesDana() {
      const menu = await tapMember('Dana, Joined');
      await menu!.choose(REMOVE_FROM_GROUP);
      holdRemovals('rotation');
      await pressAlertButton(REMOVE);
      await waitFor(() =>
        expect(membersShown()).toContain(`Dana, ${REMOVING}`),
      );
    }

    /** The tap has opened and closed nothing: Members is on top, over Brisbane's screen. */
    async function expectTheTapWaits() {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(1_000);
      });
      await settle();
      expect(titles()).toEqual(['Groups', 'Brisbane', 'Members']);
      expect(selectedTab()).toBe('Groups');
    }

    test('[SHARING-467.4] a tap while the user leaves the group waits for the answer, and then opens no screen of what is a read-only copy', async () => {
      const { brisbane } = await inMembersWithDana();
      await leaves();
      const before = alertsShown().length;

      await tapsNotification(expenseTap(brisbane));

      await expectTheTapWaits();
      expect(membersShown()).toContain(`${YOU}, ${LEAVING}`);
      await releaseRemovals();
      await expectBrisbanesScreen();
      await waitFor(() => expect(textsOn('Brisbane')).toContain(LEFT_BANNER));
      await settle();
      expect(titles()).toEqual(['Groups', 'Brisbane']);
      expect(alertsShown().slice(before)).toEqual([]);
    });

    test('[SHARING-467.4] a tap while the user leaves in Members over the screen that a search on Expenses opened waits too, and then opens nothing on the Groups tab', async () => {
      const { brisbane } = await inMembersWithDana(async () => {
        await searchOpensBrisbane();
        await openMembers('Brisbane');
      });
      await leaves();

      await tapsNotification(expenseTap(brisbane));

      const onExpenses = () => navigationBarTitles(tab('Expenses'));
      await act(async () => {
        await jest.advanceTimersByTimeAsync(1_000);
      });
      await settle();
      expect(onExpenses()).toEqual(['Expenses', 'Brisbane', 'Members']);
      expect(selectedTab()).toBe('Expenses');
      await releaseRemovals();
      await waitFor(() =>
        expect(onExpenses()).toEqual(['Expenses', 'Brisbane']),
      );
      await settle();
      expect(selectedTab()).toBe('Expenses');
      expect(titles()).toEqual(['Groups']);
      expect(textsOn('Brisbane')).toContain(LEFT_BANNER);
    });

    test("[SHARING-467.4] a tap while a member is being removed waits until that is done, and then closes Members: one step back from the group's screen is the Groups root", async () => {
      const { brisbane } = await inMembersWithDana();
      await removesDana();
      const before = alertsShown().length;

      await tapsNotification(repaymentTap(brisbane));

      await expectTheTapWaits();
      expect(membersShown()).toContain(`Dana, ${REMOVING}`);
      await releaseRemovals();
      await expectBrisbanesScreen();
      expect(alertsShown().slice(before)).toEqual([]);
      await goBackFrom('Brisbane');
      expect(titles()).toEqual(['Groups']);
    });

    test.each([
      ['leave', leaves, 'leave', UNABLE_TO_LEAVE],
      ['removal', removesDana, 'rotation', UNABLE_TO_REMOVE],
    ] as const)(
      "[SHARING-467.4] a tap during a %s that the API then refuses opens the group's screen, with the alert that says so and Members closed",
      async (_, begins, request, title) => {
        const { brisbane } = await inMembersWithDana();
        apiAnswersRemoval(request, 500, {});
        await begins();
        const before = alertsShown().length;

        await tapsNotification(expenseTap(brisbane));

        await expectTheTapWaits();
        await releaseRemovals();
        await expectBrisbanesScreen();
        expect(alertsShown().slice(before)).toEqual([
          [title, 'Something went wrong. Try again later.'],
        ]);
        expect(textsOn('Brisbane')).not.toContain(LEFT_BANNER);
        await goBackFrom('Brisbane');
        expect(titles()).toEqual(['Groups']);
      },
    );

    test.each([
      ['leave', leaves, 'leave', UNABLE_TO_LEAVE],
      ['removal', removesDana, 'rotation', UNABLE_TO_REMOVE],
    ] as const)(
      "[SHARING-467.4] a tap during a %s that the API never answers opens the group's screen once 60 seconds have passed, with the alert that says so and Members closed",
      async (_, begins, request, title) => {
        const { brisbane } = await inMembersWithDana();
        // Kept back for good: the phone gives up before it hears of it.
        apiAnswersRemoval(request, 500, {});
        await begins();
        const before = alertsShown().length;

        await tapsNotification(expenseTap(brisbane));

        await act(async () => {
          await jest.advanceTimersByTimeAsync(50_000);
        });
        await expectTheTapWaits();
        expect(alertsShown().slice(before)).toEqual([]);
        await act(async () => {
          await jest.advanceTimersByTimeAsync(15_000);
        });
        await expectBrisbanesScreen();
        const alerts = [[title, 'Connect to the internet and try again.']];
        expect(alertsShown().slice(before)).toEqual(alerts);
        await releaseRemovals();
        expect(titles()).toEqual(['Groups', 'Brisbane']);
        expect(alertsShown().slice(before)).toEqual(alerts);
      },
    );

    test("[SHARING-467.4] a tap for another group waits too, and then opens that group's screen, with Members closed", async () => {
      const { tokyo } = await inMembersWithDana();
      await leaves();

      await tapsNotification(expenseTap(tokyo));

      await expectTheTapWaits();
      await releaseRemovals();
      await waitFor(() => expect(titles().at(-1)).toBe('Tokyo'));
      await settle();
      expect(titles().at(-1)).toBe('Tokyo');
      expect(isOpen('Members')).toBe(false);
      expect(selectedTab()).toBe('Groups');
    });

    test('[SHARING-467.4] of two taps that wait, only the last one opens a screen', async () => {
      const { brisbane, tokyo } = await inMembersWithDana();
      await removesDana();

      await tapsNotification(expenseTap(tokyo));
      await tapsNotification(expenseTap(brisbane));

      await expectTheTapWaits();
      await releaseRemovals();
      await expectBrisbanesScreen();
      await settle();
      expect(titles()).toEqual(['Groups', 'Brisbane']);
    });

    test("[SHARING-467.4] of two taps that wait, the first one's screen never opens: none of it is under the last one's", async () => {
      // On the Groups tab only its root is open, so that a screen the first tap opened would stay there.
      const { brisbane, tokyo } = await inMembersWithDana(async () => {
        await searchOpensBrisbane();
        await openMembers('Brisbane');
      });
      apiAnswersRemoval('leave', 500, {});
      await leaves();

      await tapsNotification(expenseTap(tokyo));
      await tapsNotification(expenseTap(brisbane));

      await act(async () => {
        await jest.advanceTimersByTimeAsync(1_000);
      });
      await settle();
      expect(selectedTab()).toBe('Expenses');
      expect(titles()).toEqual(['Groups']);
      await releaseRemovals();
      await expectBrisbanesScreen();
      await settle();
      expect(titles()).toEqual(['Groups', 'Brisbane']);
      expect(isOpen('Members')).toBe(false);
      await goBackFrom('Brisbane');
      expect(titles()).toEqual(['Groups']);
    });

    test('[SHARING-467.4] [SHARING-416.3] a tap on a request to join takes the place of a tap that waits, and the Members it opens stays open', async () => {
      const { tokyo } = await inMembersWithDana();
      await leaves();
      await tapsNotification(expenseTap(tokyo));
      await expectTheTapWaits();

      await tapsNotification(joinRequestTap(tokyo));

      const onTop = () => titles().slice(-2);
      await waitFor(() => expect(onTop()).toEqual(['Tokyo', 'Members']));
      await releaseRemovals();
      await act(async () => {
        await jest.advanceTimersByTimeAsync(1_000);
      });
      await settle();
      expect(onTop()).toEqual(['Tokyo', 'Members']);
      expect(selectedTab()).toBe('Groups');
    });

    test('[SHARING-467.4] a tap that waits is forgotten when the app is closed: the next launch opens no screen', async () => {
      const { app, tokyo } = await inMembersWithDana();
      apiAnswersRemoval('leave', 500, {});
      await leaves();
      await tapsNotification(expenseTap(tokyo));
      await expectTheTapWaits();

      await restart(app);
      await releaseRemovals();

      await act(async () => {
        await jest.advanceTimersByTimeAsync(1_000);
      });
      await settle();
      expect(selectedTab()).toBe('Expenses');
      expect(navigationBarTitles(tab('Expenses'))).toEqual(['Expenses']);
      expect(titles()).toEqual(['Groups']);
      // A tap after that launch is heard.
      await tapsNotification(expenseTap(tokyo));
      await waitFor(() => expect(titles()).toEqual(['Groups', 'Tokyo']));
    });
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
  ])('[SHARING-467.4] opens no screen for %s', async (_, prepare) => {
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
