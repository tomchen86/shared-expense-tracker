import { StyleSheet } from 'react-native';
import { act, fireEvent, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { readOnlyCopyOf } from '../../src/sync';
import {
  contentButtons,
  openArchivedGroup,
  openArchivedGroups,
} from './group-archive-app';
import {
  alertsShown,
  lastAlertButtons,
  membersShown,
  openMembers,
  openRenameMember,
  pressAlertButton,
  screenOf,
  tapMember,
  textsOn,
} from './group-details-app';
import { setAppLanguage } from './ledger-expense-app';
import { archiveGroup } from './ledger-group-expense-app';
import { leaveAndComeBack } from './ledger-list-period-app';
import {
  apiAnswersNext,
  apiLosesNextAnswer,
  goOffline,
  goOnline,
  mistakes,
  notificationsOn,
  notificationsWere,
  received,
  removeWorld,
  resetWorld,
  type NotificationSettings,
} from './sharing-app';
import { startDecisionApi, startWithInvite } from './sharing-decision-app';
import {
  closeInvite,
  keepAnswersBack,
  pressInvite,
  startAt,
  startInviteApi,
} from './sharing-invite-app';
import {
  NAMES,
  NEVER_ASKED,
  OFFLINE,
  OFF_NOTE,
  OPEN_SETTINGS,
  SAVING,
  TITLE,
  TRY_AGAIN,
  TURN_ON,
  UNABLE_TO_SAVE,
  UNCHANGED,
  WENT_WRONG,
  changing,
  notificationsPath,
  pressInSection,
  reading,
  section,
  settingsRequests,
  switches,
  turn,
  turnTogether,
} from './sharing-notifications-app';
import {
  TAYLOR_TOKEN,
  apiTakesPushTokens,
  expectReports,
  handOvers,
  handOversAtRest,
  promptIsShowing,
  promptsShown,
  resetPush,
  settingsOpened,
  systemPromptsAgain,
  systemSays,
  tapsNotification,
  tokenReads,
  userAnswers,
  userWillAnswer,
} from './sharing-push-app';
import { comesToForeground, goesToBackground } from './sharing-refresh-app';
import {
  REMOVE,
  REMOVE_FROM_GROUP,
  REMOVING,
  danaJoined,
  holdRemovals,
  releaseRemovals,
  startRemovalApi,
} from './sharing-removal-app';
import { settle } from './shell-appearance-app';
import { navigationBarTitles, navigationBars, tab } from './shell-tabs-app';
import {
  YOU,
  appDatabase,
  eachTestGetsAPhone,
  everything,
  groupId,
  leaveMembers,
  showMembers,
} from './sync-app';
import {
  apiDropsThisPhone,
  mark,
  setBuiltApiUrl,
  startEventApi,
  startSynced,
} from './sync-screens-app';

// Runs on iOS; what only Android has is in sharing-notifications-android.test.tsx. Each
// test starts the whole app on Taylor's phone, with Brisbane a shared ledger of Taylor,
// Casey and Blake, and opens its Members. The API keeps the phone's settings in each group
// (sharing-app), and the system's notifications are the stand-in of sharing-push-app: they
// are allowed, except in the tests that say otherwise.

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

eachTestGetsAPhone('sharing-notifications-');

beforeEach(() => {
  resetWorld();
  startEventApi();
  startDecisionApi();
  resetPush({ permission: 'allowed', token: TAYLOR_TOKEN });
  apiTakesPushTokens();
});

afterEach(async () => {
  const wrong = mistakes();
  await removeWorld();
  expect(wrong).toEqual([]);
});

const settings = (
  joinRequests: boolean,
  newExpenses: boolean,
  repayments: boolean,
): NotificationSettings => ({ joinRequests, newExpenses, repayments });

/** The section with its switches on or off as `settings` says, and nothing else. */
const showing = ({
  joinRequests,
  newExpenses,
  repayments,
}: NotificationSettings) => [
  TITLE,
  `Join Requests: ${joinRequests ? 'on' : 'off'}`,
  `New Expenses: ${newExpenses ? 'on' : 'off'}`,
  `Repayments: ${repayments ? 'on' : 'off'}`,
];

/** The section with the names of its rows and no switch. */
const NO_SWITCHES = [TITLE, ...NAMES];
/** The section over its rows while the system says that notifications are off, or was never asked. */
const OFF = [TITLE, OFF_NOTE, `[${OPEN_SETTINGS}]`, ...UNCHANGED.slice(1)];
const NOT_ASKED = [TITLE, NEVER_ASKED, `[${TURN_ON}]`, ...UNCHANGED.slice(1)];

const expectSection = (lines: string[]) =>
  waitFor(() => expect(section()).toEqual(lines));

/** Starts the app, opens Brisbane's Members, and gives the group's ID. */
async function inMembers() {
  await startSynced();
  await showMembers('Brisbane');
  return groupId('Brisbane');
}

/** Lets time pass on the phone's clock, timers and all. */
const millisecondsPass = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

/** The changes of settings the API received since `from`. */
const changes = (from = 0) => received().slice(from).filter(changing);

/** Lets time pass until `ms` milliseconds after the API received the last request `which` picks. */
async function passSince(which: typeof reading, ms: number) {
  const sent = received().filter(which).at(-1)!;
  await millisecondsPass(sent.at + ms - Date.now());
}

describe('GROUPS-215.1', () => {
  /** Members, which is open, has nothing of the section, and has asked for no settings since `from`. */
  async function expectNoSection(from: number) {
    await millisecondsPass(1_000);
    const texts = textsOn('Members');
    expect(texts).toContain('Casey');
    expect(texts.filter((text) => NO_SWITCHES.includes(text))).toEqual([]);
    expect(switches()).toEqual([]);
    expect(settingsRequests(from)).toEqual([]);
  }

  test("[GROUPS-215.1] a shared ledger's Members ends with the section: its title and three rows, each with a switch named after it", async () => {
    await inMembers();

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
  });

  test('[GROUPS-215.1] the section is below the sentence about the limit in a group of 20 members', async () => {
    await startSynced({
      Brisbane: Array.from({ length: 19 }, (_, index) => `Friend ${index + 1}`),
    });

    await showMembers('Brisbane');

    await expectSection(UNCHANGED);
    expect(textsOn('Members').slice(-5)).toEqual([
      'A shared group can have up to 20 members.',
      TITLE,
      ...NAMES,
    ]);
  });

  test('[GROUPS-215.1] [SHARING-460.2] a group that is not a shared ledger has no such section, and its settings are not asked for', async () => {
    await startSynced({ Brisbane: ['Casey', 'Blake'], Tokyo: ['Casey'] });
    await showMembers('Brisbane');
    await expectSection(UNCHANGED);
    await leaveMembers('Brisbane');
    const from = mark();

    await showMembers('Tokyo');

    await expectNoSection(from);
  });

  test('[GROUPS-215.1] [GROUPS-56.3] [SHARING-462.1] a shared ledger that was archived has the section below its members, which are no buttons, and a switch saves its setting', async () => {
    const brisbane = await inMembers();
    await leaveMembers('Brisbane');
    await archiveGroup('Brisbane');
    await openArchivedGroups();
    await openArchivedGroup('Brisbane');

    await openMembers('Brisbane');

    await expectSection(UNCHANGED);
    expect(textsOn('Members')).toEqual([
      YOU,
      'Casey',
      'Blake',
      TITLE,
      ...NAMES,
    ]);
    expect(contentButtons('Members')).toEqual([]);
    await turn('Repayments', false);
    await expectSection(showing(settings(true, false, false)));
    expect(notificationsOn(brisbane)).toEqual(settings(true, false, false));
  });

  test("[GROUPS-215.1] [GROUPS-27.3] [GROUPS-151.2] [SHARING-462.1] a switch saves its setting while the removal of a member's phone waits for its answer and the member list is locked", async () => {
    startRemovalApi();
    await startSynced();
    const brisbane = await danaJoined();
    await showMembers('Brisbane');
    await expectSection(UNCHANGED);
    const menu = await tapMember('Dana, Joined');
    await menu!.choose(REMOVE_FROM_GROUP);
    holdRemovals('rotation');
    await pressAlertButton(REMOVE);
    await waitFor(() => expect(membersShown()).toContain(`Dana, ${REMOVING}`));

    await turn('Repayments', false);

    await expectSection(showing(settings(true, false, false)));
    expect(notificationsOn(brisbane)).toEqual(settings(true, false, false));
    expect(membersShown()).toContain(`Dana, ${REMOVING}`);
    expect(await tapMember('Casey')).toBeUndefined();
    await releaseRemovals();
  });

  test('[GROUPS-215.1] [SHARING-460.2] a read-only copy has no such section, and its settings are not asked for', async () => {
    const brisbane = await inMembers();
    await expectSection(UNCHANGED);
    await leaveMembers('Brisbane');
    apiDropsThisPhone(brisbane);
    await leaveAndComeBack();
    await waitFor(async () =>
      expect(await readOnlyCopyOf(appDatabase(), brisbane)).toBeDefined(),
    );
    const from = mark();

    await showMembers('Brisbane');

    await expectNoSection(from);
  });

  test('[GROUPS-215.1] [SHARING-460.2] there is no such section in a build that names no API', async () => {
    await inMembers();
    await expectSection(UNCHANGED);
    await leaveMembers('Brisbane');
    setBuiltApiUrl(undefined);
    const from = mark();

    await showMembers('Brisbane');

    await expectNoSection(from);
  });

  test('[GROUPS-215.1] the section goes when the ledger becomes a read-only copy while Members is open', async () => {
    const brisbane = await inMembers();
    await expectSection(UNCHANGED);

    apiDropsThisPhone(brisbane);
    await leaveAndComeBack();

    await waitFor(() => expect(section()).toEqual([]));
    await expectNoSection(mark());
  });

  test('[GROUPS-215.1] no text of the section is cut at a number of lines, a size or the height of its row', async () => {
    resetPush({ permission: 'denied' });
    await startSynced();
    goOffline();
    await showMembers('Brisbane');
    const lines = [TITLE, OFF_NOTE, OPEN_SETTINGS, ...NAMES, OFFLINE];
    await expectSection([
      TITLE,
      OFF_NOTE,
      `[${OPEN_SETTINGS}]`,
      ...NAMES,
      OFFLINE,
      `[${TRY_AGAIN}]`,
    ]);

    for (const line of [...lines, TRY_AGAIN]) {
      const [text] = within(screenOf('Members')).getAllByText(line).slice(-1);
      expect(text.props.numberOfLines ?? 0).toBe(0);
      expect(text.props.allowFontScaling ?? true).toBe(true);
      expect(text.props.maxFontSizeMultiplier ?? 0).toBe(0);
      expect(text.props.adjustsFontSizeToFit ?? false).toBe(false);
      for (
        let view = text.parent;
        view && !/ScrollView/.test(String(view.type));
        view = view.parent
      ) {
        const { height, maxHeight } =
          StyleSheet.flatten(view.props.style) ?? {};
        expect([line, height, maxHeight]).toEqual([line, undefined, undefined]);
      }
    }
  });
});

describe('SHARING-460.2', () => {
  test('[SHARING-460.2] the rows have no switch until the API has answered, and then the settings it answers', async () => {
    await startSynced();
    const brisbane = await groupId('Brisbane');
    notificationsWere(brisbane, settings(false, true, true));
    const release = keepAnswersBack(reading);
    const from = mark();

    await showMembers('Brisbane');

    await expectSection(NO_SWITCHES);
    await waitFor(() =>
      expect(settingsRequests(from)).toEqual([
        ['GET', notificationsPath(brisbane)],
      ]),
    );
    await millisecondsPass(1_000);
    expect(section()).toEqual(NO_SWITCHES);
    await release();
    await expectSection(showing(settings(false, true, true)));
  });

  test('[SHARING-460.2] each opening asks once, and shows no switch from the time before', async () => {
    const brisbane = await inMembers();
    await expectSection(UNCHANGED);
    await leaveMembers('Brisbane');
    // As when the phone changed its settings and the answer never came.
    notificationsWere(brisbane, settings(true, true, false));
    const release = keepAnswersBack(reading);
    const from = mark();

    await showMembers('Brisbane');

    await waitFor(() =>
      expect(settingsRequests(from)).toEqual([
        ['GET', notificationsPath(brisbane)],
      ]),
    );
    await millisecondsPass(1_000);
    expect(section()).toEqual(NO_SWITCHES);
    await release();
    await expectSection(showing(settings(true, true, false)));
    await millisecondsPass(1_000);
    expect(settingsRequests(from)).toHaveLength(1);
  });

  test("[SHARING-460.2] [SHARING-462.1] back on a Members after a second one of the group changed a switch, the rows have none until the API has answered, and a change leaves the second one's as it is", async () => {
    const brisbane = await inMembers();
    await expectSection(UNCHANGED);
    await openRenameMember('Casey');
    // The tap leaves Rename Member open, and Members under it.
    await tapsNotification({ kind: 'new-expense', groupId: brisbane });
    const onTop = () => navigationBars(tab('Groups')).at(-1)!;
    const members = (
      onTop().props.headerRightBarButtonItems as {
        menu?: { items: { title?: string; menuId?: string }[] };
      }[]
    )
      .flatMap(({ menu }) => menu?.items ?? [])
      .find(({ title }) => title === 'Members');
    await fireEvent(onTop(), 'pressHeaderBarButtonMenuItem', {
      nativeEvent: { menuId: members!.menuId },
    });
    await settle();
    expect(navigationBarTitles(tab('Groups'))).toEqual([
      'Groups',
      'Brisbane',
      'Members',
      'Rename Member',
      'Brisbane',
      'Members',
    ]);
    // Only the screen on top is there for a role query.
    const [newExpenses] = await waitFor(() => {
      const found = within(tab('Groups')).getAllByRole('switch', {
        name: 'New Expenses',
      });
      expect(found).toHaveLength(1);
      return found;
    });
    await fireEvent(newExpenses, 'change', { nativeEvent: { value: true } });
    await waitFor(() =>
      expect(notificationsOn(brisbane)).toEqual(settings(true, true, true)),
    );
    await settle();
    const release = keepAnswersBack(reading);
    const from = mark();

    // Out of the second Members, the group's screen and Rename Member.
    for (let back = 0; back < 3; back += 1) {
      await act(async () => router.back());
      await settle();
    }

    expect(navigationBarTitles(tab('Groups'))).toEqual([
      'Groups',
      'Brisbane',
      'Members',
    ]);
    await millisecondsPass(1_000);
    expect(section()).toEqual(NO_SWITCHES);
    await release();
    await expectSection(showing(settings(true, true, true)));
    await turn('Repayments', false);
    await expectSection(showing(settings(true, true, false)));
    expect(settingsRequests(from)).toEqual([
      ['GET', notificationsPath(brisbane)],
      ['PUT', notificationsPath(brisbane), settings(true, true, false)],
    ]);
  });

  test('[SHARING-460.2] a group that becomes a shared ledger while Members is open gets the section, and asks once', async () => {
    startInviteApi();
    await startAt({ Tokyo: [] });
    await showMembers('Tokyo');
    expect(section()).toEqual([]);
    const tokyo = await groupId('Tokyo');

    await pressInvite();
    await closeInvite();

    await expectSection(UNCHANGED);
    await millisecondsPass(1_000);
    expect(settingsRequests()).toEqual([['GET', notificationsPath(tokyo)]]);
  });

  test('[SHARING-460.2] [SHARING-462.1] reading and changing the settings leaves the local data as it was', async () => {
    await startSynced();
    await showMembers('Brisbane');
    await leaveMembers('Brisbane');
    const before = everything();

    await showMembers('Brisbane');
    await expectSection(UNCHANGED);
    await turn('New Expenses', true);

    await expectSection(showing(settings(true, true, true)));
    expect(everything()).toEqual(before);
  });
});

describe('SHARING-461.1', () => {
  test('[SHARING-461.1] with no network the rows have no switch, a sentence and Try Again are below them, and Try Again asks again', async () => {
    await startSynced();
    goOffline();
    await showMembers('Brisbane');
    const failed = [...NO_SWITCHES, OFFLINE, `[${TRY_AGAIN}]`];
    await expectSection(failed);
    goOnline();
    const release = keepAnswersBack(reading);
    const from = mark();

    await pressInSection(TRY_AGAIN);

    await expectSection(NO_SWITCHES);
    await waitFor(() => expect(settingsRequests(from)).toHaveLength(1));
    await release();
    await expectSection(UNCHANGED);
    expect(settingsRequests(from)).toHaveLength(1);
    expect(alertsShown()).toEqual([]);
  });

  test.each([
    ['500', 500, ''],
    ['that this phone is not a member', 403, '{"error":"not-a-member"}'],
    ['an empty object', 200, '{}'],
    ['two of the settings', 200, '{"joinRequests":true,"newExpenses":false}'],
    [
      'a setting that is neither on nor off',
      200,
      '{"joinRequests":true,"newExpenses":false,"repayments":"true"}',
    ],
    ['no JSON', 200, 'true false true'],
  ])(
    '[SHARING-461.1] says that something went wrong when the API answers %s, with no switch and no alert',
    async (_, status, body) => {
      apiAnswersNext(reading, status, body);

      await inMembers();

      await expectSection([...NO_SWITCHES, WENT_WRONG, `[${TRY_AGAIN}]`]);
      expect(alertsShown()).toEqual([]);
      await pressInSection(TRY_AGAIN);
      await expectSection(UNCHANGED);
    },
  );

  test('[SHARING-461.1] gives a request up 60,000 milliseconds after it was sent, and says nothing before', async () => {
    keepAnswersBack(reading);
    await inMembers();
    await waitFor(() => expect(received().filter(reading)).toHaveLength(1));

    await passSince(reading, 59_999);
    await settle();
    expect(section()).toEqual(NO_SWITCHES);
    await passSince(reading, 60_000);

    await expectSection([...NO_SWITCHES, OFFLINE, `[${TRY_AGAIN}]`]);
    expect(received().filter(reading)).toHaveLength(1);
    expect(alertsShown()).toEqual([]);
  });
});

describe('SHARING-462.1', () => {
  test('[SHARING-462.1] sends the three settings with the one that was turned, shows Saving… until the API answers, and lets no other be turned meanwhile', async () => {
    const brisbane = await inMembers();
    await expectSection(UNCHANGED);
    const release = keepAnswersBack(changing);
    const from = mark();

    await turn('New Expenses', true);

    const saving = [
      TITLE,
      'Join Requests: on, disabled',
      'New Expenses: on, disabled',
      SAVING,
      'Repayments: on, disabled',
    ];
    await expectSection(saving);
    // What the native switches do with a tap while they are disabled: nothing.
    await turn('New Expenses', false);
    await turn('Repayments', false);
    await waitFor(() =>
      expect(settingsRequests(from)).toEqual([
        ['PUT', notificationsPath(brisbane), settings(true, true, true)],
      ]),
    );
    await millisecondsPass(1_000);
    expect(section()).toEqual(saving);
    expect(changes(from)).toHaveLength(1);
    await release();
    await expectSection(showing(settings(true, true, true)));
    expect(changes(from)).toHaveLength(1);
    expect(notificationsOn(brisbane)).toEqual(settings(true, true, true));
    expect(alertsShown()).toEqual([]);
  });

  test.each([
    [
      'Join Requests',
      settings(true, false, true),
      settings(false, false, true),
    ],
    ['Repayments', settings(true, false, true), settings(true, false, false)],
    [
      'Join Requests',
      settings(false, true, false),
      settings(true, true, false),
    ],
    [
      'New Expenses',
      settings(false, true, false),
      settings(false, false, false),
    ],
    ['Repayments', settings(false, true, false), settings(false, true, true)],
  ])(
    '[SHARING-462.1] turning %s changes that setting of %j and no other',
    async (name, before, after) => {
      await startSynced();
      const brisbane = await groupId('Brisbane');
      notificationsWere(brisbane, before);
      await showMembers('Brisbane');
      await expectSection(showing(before));

      const wasOn = showing(before).includes(`${name}: on`);
      await turn(name, !wasOn);

      await expectSection(showing(after));
      expect(notificationsOn(brisbane)).toEqual(after);
    },
  );

  test.each<[string, [name: string, on: boolean]]>([
    ['another switch', ['Repayments', false]],
    ['the same switch again', ['New Expenses', false]],
  ])(
    '[SHARING-462.1] a switch and %s turned in one moment are one change, of the first, and the switches show what the API has',
    async (_, second) => {
      const brisbane = await inMembers();
      await expectSection(UNCHANGED);
      const from = mark();

      await turnTogether(['New Expenses', true], second);

      await expectSection(showing(settings(true, true, true)));
      await millisecondsPass(1_000);
      expect(settingsRequests(from)).toEqual([
        ['PUT', notificationsPath(brisbane), settings(true, true, true)],
      ]);
      expect(section()).toEqual(showing(notificationsOn(brisbane)));
    },
  );

  test('[SHARING-462.1] shows the settings the API answers a change with', async () => {
    await inMembers();
    await expectSection(UNCHANGED);
    apiAnswersNext(changing, 200, JSON.stringify(settings(false, true, false)));

    await turn('New Expenses', true);

    await expectSection(showing(settings(false, true, false)));
  });

  test('[SHARING-462.1] [SHARING-460.2] closing Members does not stop a change, and opening it again asks once the change has been answered', async () => {
    const brisbane = await inMembers();
    await expectSection(UNCHANGED);
    const release = keepAnswersBack(changing);
    const from = mark();
    await turn('Repayments', false);
    await waitFor(() => expect(changes(from)).toHaveLength(1));
    const change = [
      'PUT',
      notificationsPath(brisbane),
      settings(true, false, false),
    ];

    await leaveMembers('Brisbane');
    await showMembers('Brisbane');

    await millisecondsPass(1_000);
    expect(section()).toEqual(NO_SWITCHES);
    expect(settingsRequests(from)).toEqual([change]);
    await release();
    await expectSection(showing(settings(true, false, false)));
    expect(settingsRequests(from)).toEqual([
      change,
      ['GET', notificationsPath(brisbane)],
    ]);
  });

  test('[SHARING-462.1] [SHARING-463.1] gives a change up 60,000 milliseconds after it was sent, says so, and shows what the API has', async () => {
    await inMembers();
    await expectSection(UNCHANGED);
    keepAnswersBack(changing);
    const from = mark();
    await turn('New Expenses', true);
    await waitFor(() => expect(changes(from)).toHaveLength(1));

    await passSince(changing, 59_999);
    await settle();
    expect(section()).toContain(SAVING);
    expect(alertsShown()).toEqual([]);
    await passSince(changing, 60_000);

    await waitFor(() =>
      expect(alertsShown()).toEqual([[UNABLE_TO_SAVE, OFFLINE]]),
    );
    // The API had stored it before its answer was lost.
    await expectSection(showing(settings(true, true, true)));
    expect(changes(from)).toHaveLength(1);
  });
});

describe('SHARING-463.1', () => {
  test('[SHARING-463.1] when the answer to a change is lost, says so and asks again: no switch until the answer, then what the API stored', async () => {
    await inMembers();
    await expectSection(UNCHANGED);
    apiLosesNextAnswer(changing);
    const release = keepAnswersBack(reading);
    const from = mark();

    await turn('New Expenses', true);

    await waitFor(() =>
      expect(alertsShown()).toEqual([[UNABLE_TO_SAVE, OFFLINE]]),
    );
    expect(lastAlertButtons()).toEqual(['OK']);
    await waitFor(() =>
      expect(settingsRequests(from).map(([method]) => method)).toEqual([
        'PUT',
        'GET',
      ]),
    );
    await expectSection(NO_SWITCHES);
    await release();
    await expectSection(showing(settings(true, true, true)));
  });

  test.each([
    ['500', 500, ''],
    ['that this phone is not a member', 403, '{"error":"not-a-member"}'],
    ['an empty object', 200, '{}'],
    ['two of the settings', 200, '{"joinRequests":true,"newExpenses":true}'],
  ])(
    '[SHARING-463.1] when the API answers a change with %s, says that something went wrong, shows what the API has, and does not send it again',
    async (_, status, body) => {
      await inMembers();
      await expectSection(UNCHANGED);
      apiAnswersNext(changing, status, body);
      const from = mark();

      await turn('New Expenses', true);

      await waitFor(() =>
        expect(alertsShown()).toEqual([[UNABLE_TO_SAVE, WENT_WRONG]]),
      );
      expect(lastAlertButtons()).toEqual(['OK']);
      await expectSection(UNCHANGED);
      await millisecondsPass(60_000);
      expect(settingsRequests(from).map(([method]) => method)).toEqual([
        'PUT',
        'GET',
      ]);
      expect(section()).toEqual(UNCHANGED);
    },
  );

  test('[SHARING-463.1] [SHARING-461.1] with no network shows one alert, and the rows without a switch until Try Again', async () => {
    await inMembers();
    await expectSection(UNCHANGED);
    goOffline();

    await turn('Repayments', false);

    await waitFor(() =>
      expect(alertsShown()).toEqual([[UNABLE_TO_SAVE, OFFLINE]]),
    );
    await expectSection([...NO_SWITCHES, OFFLINE, `[${TRY_AGAIN}]`]);
    goOnline();
    await pressInSection(TRY_AGAIN);
    await expectSection(UNCHANGED);
    expect(alertsShown()).toHaveLength(1);
  });

  test.each(['after', 'before'])(
    '[SHARING-463.1] shows no alert when Members was closed before the change failed, and opened again %s that',
    async (reopened) => {
      await inMembers();
      await expectSection(UNCHANGED);
      keepAnswersBack(changing);
      const from = mark();
      await turn('New Expenses', true);
      await waitFor(() => expect(changes(from)).toHaveLength(1));
      await leaveMembers('Brisbane');
      if (reopened === 'before') await showMembers('Brisbane');

      await passSince(changing, 60_000);
      await settle();

      expect(alertsShown()).toEqual([]);
      // The change has ended by now: Members asks, and shows what the API stored.
      if (reopened === 'after') await showMembers('Brisbane');
      await expectSection(showing(settings(true, true, true)));
      expect(alertsShown()).toEqual([]);
    },
  );
});

describe('SHARING-464.1', () => {
  test("[SHARING-464.1] [SHARING-412.2] says that notifications are off above the rows, opens the system's settings, and stops saying so when the user comes back having turned them on", async () => {
    resetPush({ permission: 'denied', token: TAYLOR_TOKEN });
    await inMembers();
    await expectSection(OFF);
    expect(settingsOpened()).toBe(0);

    await pressInSection(OPEN_SETTINGS);
    expect(settingsOpened()).toBe(1);
    await goesToBackground();
    systemSays('allowed');
    await comesToForeground();

    await expectSection(UNCHANGED);
    await expectReports({ token: TAYLOR_TOKEN });
    expect(settingsOpened()).toBe(1);
  });

  test('[SHARING-464.1] says so when the user comes back having turned them off', async () => {
    await inMembers();
    await expectSection(UNCHANGED);

    await goesToBackground();
    systemSays('denied');
    await comesToForeground();

    await expectSection(OFF);
  });

  test('[SHARING-464.1] [SHARING-410.2] the switches change the settings while notifications are off, and the user is not asked again', async () => {
    resetPush({ permission: 'denied' });
    // Android would show its prompt once more if the app asked.
    systemPromptsAgain();
    const brisbane = await inMembers();
    await expectSection(OFF);

    await turn('New Expenses', true);

    await expectSection([
      ...OFF.slice(0, 3),
      ...showing(settings(true, true, true)).slice(1),
    ]);
    expect(notificationsOn(brisbane)).toEqual(settings(true, true, true));
    expect(promptsShown()).toBe(0);
    expect(tokenReads()).toBe(0);
  });

  test('[SHARING-464.1] [SHARING-466.1] Members under Invite follows the answer to the prompt that Invite showed', async () => {
    resetPush();
    userWillAnswer("Don't Allow");
    await startWithInvite();
    await showMembers('Brisbane');
    await expectSection(NOT_ASKED);

    await pressInvite();
    await closeInvite();

    await expectSection(OFF);
    expect(promptsShown()).toBe(1);
  });
});

describe('SHARING-466.1', () => {
  test('[SHARING-466.1] [SHARING-410.2] [SHARING-411.3] Turn On Notifications asks, and once the user has allowed them the note is gone and the push token is handed', async () => {
    resetPush({ token: TAYLOR_TOKEN });
    userWillAnswer('later');
    await inMembers();
    await expectSection(NOT_ASKED);
    expect(promptsShown()).toBe(0);

    await pressInSection(TURN_ON);

    await waitFor(() => expect(promptIsShowing()).toBe(true));
    expect(section()).toEqual(NOT_ASKED);
    expect(handOvers()).toEqual([]);
    await userAnswers('Allow');
    await expectSection(UNCHANGED);
    await expectReports({ token: TAYLOR_TOKEN });
    expect(promptsShown()).toBe(1);
  });

  test("[SHARING-466.1] [SHARING-410.2] turning a switch on asks and saves the change without waiting for the answer; after Don't Allow the section says that notifications are off", async () => {
    resetPush();
    userWillAnswer('later');
    const brisbane = await inMembers();
    await expectSection(NOT_ASKED);

    await turn('New Expenses', true);

    await waitFor(() => expect(promptIsShowing()).toBe(true));
    const saved = showing(settings(true, true, true)).slice(1);
    await expectSection([...NOT_ASKED.slice(0, 3), ...saved]);
    expect(notificationsOn(brisbane)).toEqual(settings(true, true, true));
    await userAnswers("Don't Allow");
    await expectSection([...OFF.slice(0, 3), ...saved]);
    expect(promptsShown()).toBe(1);
    expect(tokenReads()).toBe(0);
  });
});

describe('SHARING-410.2', () => {
  test('[SHARING-410.2] neither opening Members nor turning a switch off asks; turning one on does', async () => {
    resetPush();
    await inMembers();
    await expectSection(NOT_ASKED);

    await turn('Join Requests', false);
    await expectSection([
      ...NOT_ASKED.slice(0, 3),
      ...showing(settings(false, false, true)).slice(1),
    ]);
    await millisecondsPass(1_000);
    expect(promptsShown()).toBe(0);
    await turn('Join Requests', true);

    await waitFor(() => expect(promptsShown()).toBe(1));
    await expectSection(UNCHANGED);
  });
});

describe('SHARING-411.3', () => {
  test('[SHARING-411.3] a switch turned on hands the push token each time while notifications are allowed, with no prompt, and one turned off hands none', async () => {
    await inMembers();
    await expectSection(UNCHANGED);
    const before = await handOversAtRest();

    await turn('New Expenses', true);

    await waitFor(() => expect(handOvers()).toHaveLength(before + 1));
    await expectSection(showing(settings(true, true, true)));
    await turn('New Expenses', false);
    await expectSection(UNCHANGED);
    expect(await handOversAtRest()).toBe(before + 1);
    await turn('Repayments', false);
    await expectSection(showing(settings(true, false, false)));
    await turn('Repayments', true);
    await waitFor(() => expect(handOvers()).toHaveLength(before + 2));
    expect(await handOversAtRest()).toBe(before + 2);
    expect(promptsShown()).toBe(0);
  });
});

describe('SHARING-470.1', () => {
  test('[SHARING-470.1] the section in Traditional Chinese: never asked, asked and refused, and a change being saved and one that cannot be', async () => {
    resetPush();
    userWillAnswer("Don't Allow");
    await inMembers();
    await expectSection(NOT_ASKED);

    await goesToBackground();
    setAppLanguage('zh-Hant');
    await comesToForeground();

    const rows = ['加入申請: on', '新支出: off', '還款: on'];
    await expectSection(['通知', '尚未開啟通知。', '[開啟通知]', ...rows]);
    await pressInSection('開啟通知');
    const off = ['通知', '通知已在系統設定中關閉。', '[前往系統設定]'];
    await expectSection([...off, ...rows]);
    const release = keepAnswersBack(changing);
    await turn('新支出', true);
    await expectSection([
      ...off,
      '加入申請: on, disabled',
      '新支出: on, disabled',
      '正在儲存…',
      '還款: on, disabled',
    ]);
    await release();
    await expectSection([...off, '加入申請: on', '新支出: on', '還款: on']);
    apiAnswersNext(changing, 500, '');
    await turn('新支出', false);
    await waitFor(() => expect(alertsShown()).toHaveLength(1));
    expect(alertsShown()[0]![0]).toBe('無法儲存設定');
  });
});
