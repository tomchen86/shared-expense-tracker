import { act, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import {
  goBackFrom,
  membersShown,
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
import { startDecisionApi } from '../acceptance/sharing-decision-app';
import { keepAnswersBack } from '../acceptance/sharing-invite-app';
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
  danaJoined,
  holdRemovals,
  releaseRemovals,
  startRemovalApi,
} from '../acceptance/sharing-removal-app';
import { settle } from '../acceptance/shell-appearance-app';
import { navigationBarTitles, tab, tapTab } from '../acceptance/shell-tabs-app';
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

const titles = () => navigationBarTitles(tab('Groups'));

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
