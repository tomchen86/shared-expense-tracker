import { act, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert } from 'react-native';
import {
  alertsShown,
  expectMembers,
  goBackFrom,
  membersButton,
  membersShown,
  menuAfterPressing,
  pressAlertButton,
  screenOf,
  tapMember,
  textsOn,
} from '../acceptance/group-details-app';
import { addGroupExpense } from '../acceptance/ledger-group-expense-app';
import { noResultsTitle, typeSearch } from '../acceptance/ledger-list-find-app';
import {
  mistakes,
  notificationsOn,
  notificationsWere,
  removeWorld,
  resetWorld,
} from '../acceptance/sharing-app';
import {
  APPROVE,
  APPROVING,
  DECLINE,
  E,
  EVAN_USER,
  NEW_MEMBER,
  approvals,
  asks,
  holdDecisions,
  rejections,
  releaseDecisions,
  startDecisionApi,
  startWithInvite,
  syncs,
} from '../acceptance/sharing-decision-app';
import {
  inviteButton,
  keepAnswersBack,
  pressInvite,
} from '../acceptance/sharing-invite-app';
import {
  NAMES,
  OFF_NOTE,
  OPEN_SETTINGS,
  TITLE,
  UNCHANGED,
  changing,
  notificationsPath,
  reading,
  section,
  settingsRequests,
  switches,
  turn,
} from '../acceptance/sharing-notifications-app';
import {
  apiTakesPushTokens,
  categoriesAreOff,
  pushStandIn,
  resetPush,
  systemSays,
} from '../acceptance/sharing-push-app';
import {
  LEAVE,
  LEAVE_GROUP,
  LEAVING,
  LEFT_BANNER,
  UNABLE_TO_LEAVE,
  apiAnswersRemoval,
  danaJoined,
  holdRemovals,
  leaves,
  releaseRemovals,
  startRemovalApi,
} from '../acceptance/sharing-removal-app';
import { settle } from '../acceptance/shell-appearance-app';
import {
  navigationBarTitles,
  selectedTab,
  tab,
  tapTab,
} from '../acceptance/shell-tabs-app';
import {
  YOU,
  eachTestGetsAPhone,
  groupId,
  showMembers,
} from '../acceptance/sync-app';
import {
  mark,
  startEventApi,
  startSynced,
} from '../acceptance/sync-screens-app';

// Members while it is not the screen on top, and what its notification section makes of a
// system that answers one of two questions. Each test starts the whole app on Taylor's
// phone, with Brisbane a shared ledger.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest
      .requireActual<typeof import('../acceptance/sync-app')>(
        '../acceptance/sync-app',
      )
      .openPhone(),
}));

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

jest.mock(
  'expo-secure-store',
  () =>
    jest.requireActual<typeof import('../acceptance/sharing-app')>(
      '../acceptance/sharing-app',
    ).secureStore,
  { virtual: true },
);

jest.mock(
  'expo-crypto',
  () =>
    jest.requireActual<typeof import('../acceptance/sharing-app')>(
      '../acceptance/sharing-app',
    ).randomSource,
  { virtual: true },
);

jest.mock(
  '../../src/sharing/push',
  () =>
    jest.requireActual<typeof import('../acceptance/sharing-push-app')>(
      '../acceptance/sharing-push-app',
    ).pushStandIn,
);

jest.mock('../../src/sharing/api-address', () => ({
  apiUrl: () =>
    jest
      .requireActual<typeof import('../acceptance/sync-screens-app')>(
        '../acceptance/sync-screens-app',
      )
      .builtApiUrl(),
}));

eachTestGetsAPhone('members-screen-');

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

const titles = (name = 'Groups') => navigationBarTitles(tab(name));

const expectSection = (lines: string[]) =>
  waitFor(() => expect(section()).toEqual(lines));

const EXPENSES_ON = [
  TITLE,
  'Join Requests: on',
  'New Expenses: on',
  'Repayments: on',
];

test('a leave that is answered under another screen leaves that screen as it is, and Members closes once the user is back on it', async () => {
  startRemovalApi();
  await startSynced({ Brisbane: ['Casey', 'Blake'], Tokyo: ['Casey'] }, [
    'Brisbane',
    'Tokyo',
  ]);
  await addGroupExpense({
    group: 'Tokyo',
    payer: 'Casey',
    sharers: ['Casey'],
    title: 'Sushi',
    amount: '9',
  });
  const tokyo = await groupId('Tokyo');
  await danaJoined();
  await showMembers('Brisbane');
  const menu = await tapMember(YOU);
  await menu!.choose(LEAVE_GROUP);
  holdRemovals('leave');
  await pressAlertButton(LEAVE);
  await waitFor(() => expect(membersShown()).toContain(`${YOU}, ${LEAVING}`));
  await act(async () => router.push(`/groups/${tokyo}`));
  await settle();
  await typeSearch('Tokyo', 'taxi');
  const covered = ['Groups', 'Brisbane', 'Members', 'Tokyo'];
  expect(titles()).toEqual(covered);
  const noResults = noResultsTitle(screenOf('Tokyo'));
  expect(noResults).toMatch(/taxi/);

  await releaseRemovals();
  await settle();

  expect(titles()).toEqual(covered);
  expect(noResultsTitle(screenOf('Tokyo'))).toBe(noResults);
  await goBackFrom('Tokyo');
  await waitFor(() => expect(titles()).toEqual(['Groups', 'Brisbane']));
  await waitFor(() => expect(textsOn('Brisbane')).toContain(LEFT_BANNER));
});

test('a leave that is answered under another tab leaves that tab as it is, and closes Members on its own', async () => {
  startRemovalApi();
  await startSynced();
  await danaJoined();
  await showMembers('Brisbane');
  const menu = await tapMember(YOU);
  await menu!.choose(LEAVE_GROUP);
  holdRemovals('leave');
  await pressAlertButton(LEAVE);
  await waitFor(() => expect(membersShown()).toContain(`${YOU}, ${LEAVING}`));
  await tapTab('Expenses');
  await settle();
  expect(titles()).toEqual(['Groups', 'Brisbane', 'Members']);

  await releaseRemovals();
  await settle();

  expect(selectedTab()).toBe('Expenses');
  expect(titles('Expenses')).toEqual(['Expenses']);
  expect(titles()).toEqual(['Groups', 'Brisbane']);
});

/** Members of Brisbane, which Dana has joined and `name` asks to join. */
async function inMembersWithARequestOf(name: string) {
  startRemovalApi();
  await startWithInvite();
  await danaJoined();
  await asks({ name, deviceId: E, userId: EVAN_USER });
  await syncs();
  await showMembers('Brisbane');
  await waitFor(() =>
    expect(membersShown()).toContain(`${name}, ${NEW_MEMBER}`),
  );
}

/** Presses Leave, which the API will refuse, and holds the answer: Members is locked. */
async function leaveIsHeld() {
  const from = mark();
  apiAnswersRemoval('leave', 500, {});
  holdRemovals('leave');
  await pressAlertButton(LEAVE);
  await waitFor(() => expect(leaves(from)).toHaveLength(1));
}

/** The API refuses the leave, and Members can be used again. */
async function leaveIsRefused() {
  await releaseRemovals();
  await waitFor(() => expect(alertsShown().at(-1)![0]).toBe(UNABLE_TO_LEAVE));
  await settle();
}

const chooseLeave = async () => (await tapMember(YOU))!.choose(LEAVE_GROUP);

test('a request’s row says that it is disabled while Members is locked, and no longer after it', async () => {
  await inMembersWithARequestOf('Evan');
  const row = () => membersButton(`Evan, ${NEW_MEMBER}`);
  expect(row()).toBeEnabled();
  await chooseLeave();
  await leaveIsHeld();
  expect(row()).toBeDisabled();
  await leaveIsRefused();
  expect(row()).toBeEnabled();
});

// The question whether to leave shows once the amounts are read. A request's menu, or
// Invite, can open meanwhile, and is then still open under the question.
test.each([APPROVE, DECLINE])(
  '%s in a request’s menu that was open before Members was locked sends nothing, and works again after it',
  async (choice) => {
    await inMembersWithARequestOf('Evan');
    const menu = await tapMember(`Evan, ${NEW_MEMBER}`);
    await chooseLeave();
    await leaveIsHeld();
    const from = mark();

    await menu!.choose(choice);

    const answers = () => [...approvals(from), ...rejections(from)];
    expect(membersShown()).toContain(`Evan, ${NEW_MEMBER}`);
    await leaveIsRefused();
    expect(answers()).toEqual([]);
    const again = await tapMember(`Evan, ${NEW_MEMBER}`);
    await again!.choose(choice);
    await waitFor(() => expect(answers()).toHaveLength(1));
  },
);

test('Add Back in the question about a request that was open before Members was locked sends nothing', async () => {
  await inMembersWithARequestOf('Blake');
  await (await tapMember('Blake'))!.choose('Remove from Group');
  await expectMembers([
    `Blake, ${NEW_MEMBER}`,
    YOU,
    'Casey',
    'Dana, Joined',
    'Add Member',
  ]);
  await (await tapMember(`Blake, ${NEW_MEMBER}`))!.choose(APPROVE);
  expect(alertsShown().at(-1)![0]).toBe('Add Blake Back?');
  const addBack = jest
    .mocked(Alert.alert)
    .mock.lastCall![2]!.find(({ text }) => text === 'Add Back')!;
  await chooseLeave();
  await leaveIsHeld();
  const from = mark();

  await act(async () => addBack.onPress!());
  await settle();

  expect(membersShown()).toContain(`Blake, ${NEW_MEMBER}`);
  await leaveIsRefused();
  expect(approvals(from)).toEqual([]);
});

test('an approval already on its way goes on when Members is locked', async () => {
  await inMembersWithARequestOf('Evan');
  const from = mark();
  holdDecisions('approve');
  await (await tapMember(`Evan, ${NEW_MEMBER}`))!.choose(APPROVE);
  await waitFor(() => expect(approvals(from)).toHaveLength(1));
  await chooseLeave();
  await leaveIsHeld();
  expect(membersShown()).toContain(`Evan, ${APPROVING}`);

  await releaseDecisions();

  await waitFor(() =>
    expect(membersShown()).not.toContain(`Evan, ${APPROVING}`),
  );
  await leaveIsRefused();
  await waitFor(() => expect(membersShown()).toContain('Evan, Joined'));
});

test('Invite that is open when Members is locked opens no menu for a request either', async () => {
  await inMembersWithARequestOf('Evan');
  await chooseLeave();
  await pressInvite();
  const row = () => inviteButton(`Evan, ${NEW_MEMBER}`)!;
  expect(row()).toBeEnabled();
  await leaveIsHeld();

  expect(row()).toBeDisabled();
  expect(await menuAfterPressing(row())).toBeUndefined();

  await leaveIsRefused();
  expect(await menuAfterPressing(row())).toMatchObject({ title: 'Evan' });
});

/** Opens Rename Member over Brisbane's Members, which has shown its switches. */
async function renameOverMembers() {
  await showMembers('Brisbane');
  await expectSection(UNCHANGED);
  const menu = await tapMember('Casey');
  await menu!.choose('Rename');
  await settle();
}

test('Members that gets the focus back asks for the settings again, and has no switch of the old ones until the answer', async () => {
  await startSynced();
  const brisbane = await groupId('Brisbane');
  await renameOverMembers();
  // As a second Members does, which a tap on a notification can lead to.
  notificationsWere(brisbane, {
    joinRequests: true,
    newExpenses: true,
    repayments: true,
  });
  const from = mark();
  const answer = keepAnswersBack(reading);

  await goBackFrom('Rename Member');

  await expectSection([TITLE, ...NAMES]);
  expect(switches()).toEqual([]);
  expect(settingsRequests(from)).toEqual([
    ['GET', notificationsPath(brisbane)],
  ]);
  await answer();
  await expectSection(EXPENSES_ON);
  await turn('Repayments', false);
  await waitFor(() =>
    expect(notificationsOn(brisbane)).toEqual({
      joinRequests: true,
      newExpenses: true,
      repayments: false,
    }),
  );
});

test('coming back to Members from another tab asks for the settings again', async () => {
  await startSynced();
  const brisbane = await groupId('Brisbane');
  await showMembers('Brisbane');
  await expectSection(UNCHANGED);
  await tapTab('Expenses');
  await settle();
  const from = mark();
  const answer = keepAnswersBack(reading);

  await tapTab('Groups');

  await expectSection([TITLE, ...NAMES]);
  expect(settingsRequests(from)).toEqual([
    ['GET', notificationsPath(brisbane)],
  ]);
  await answer();
  await expectSection(UNCHANGED);
});

test('an answer to an earlier question does not bring its settings back once Members has asked again', async () => {
  await startSynced();
  const first = keepAnswersBack(reading);
  await showMembers('Brisbane');
  const menu = await tapMember('Casey');
  await menu!.choose('Rename');
  await settle();
  const second = keepAnswersBack(reading);
  await goBackFrom('Rename Member');

  await first();
  await settle();

  await expectSection([TITLE, ...NAMES]);
  await second();
  await expectSection(UNCHANGED);
});

test('Members that gets the focus back while it saves a change goes on showing it, and asks for nothing', async () => {
  await startSynced();
  await showMembers('Brisbane');
  await expectSection(UNCHANGED);
  const saved = keepAnswersBack(changing);
  await turn('New Expenses', true);
  const saving = section();
  expect(saving).toContain('New Expenses: on, disabled');
  const menu = await tapMember('Casey');
  await menu!.choose('Rename');
  await settle();
  const from = mark();

  await goBackFrom('Rename Member');

  await expectSection(saving);
  await saved();
  await expectSection(EXPENSES_ON);
  expect(settingsRequests(from)).toEqual([]);
});

test('that notifications are off is said when the categories cannot be read', async () => {
  systemSays('denied');
  jest
    .spyOn(pushStandIn, 'readPushCategoriesOff')
    .mockRejectedValue(new Error('no categories'));
  await startSynced();

  await showMembers('Brisbane');

  await expectSection([
    TITLE,
    OFF_NOTE,
    `[${OPEN_SETTINGS}]`,
    ...UNCHANGED.slice(1),
  ]);
});

test('that a category is off is said when the permission cannot be read', async () => {
  categoriesAreOff('new-expenses');
  jest
    .spyOn(pushStandIn, 'readPushPermission')
    .mockRejectedValue(new Error('no permission'));
  await startSynced();

  await showMembers('Brisbane');

  await expectSection([
    TITLE,
    'Join Requests: on',
    'New Expenses: off',
    OFF_NOTE,
    'Repayments: on',
    `[${OPEN_SETTINGS}]`,
  ]);
});
