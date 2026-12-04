import { waitFor } from '@testing-library/react-native';
import {
  alertsShown,
  expectMembers,
  membersShown,
  openGroup,
  tapMember,
} from './group-details-app';
import { archiveGroup } from './ledger-group-expense-app';
import {
  fetchCalls,
  goOffline,
  goOnline,
  mistakes,
  received,
  removeWorld,
  resetWorld,
  roomsAre,
} from './sharing-app';
import {
  APPROVE,
  E,
  EVAN_USER,
  NEW_MEMBER,
  approvals,
  asks,
  expectJoinCount,
  groupRequests,
  holdDecisions,
  lists,
  releaseDecisions,
  startDecisionApi,
  startWithInvite,
  syncs,
  withdraws,
} from './sharing-decision-app';
import { tapTab } from './shell-tabs-app';
import { YOU, eachTestGetsAPhone, showMembers } from './sync-app';
import {
  REQUESTS,
  attemptsOn,
  comesToRest,
  msPass,
  roomCloses,
  roomTells,
  startRooms,
} from './sync-doorbell-app';
import { shareAsInvited, startEventApi } from './sync-screens-app';

// Runs on iOS. Each test starts the whole app as sharing-decision.test.tsx does: Taylor's
// phone, with Brisbane a shared ledger that syncs and holds an invite another member's
// phone made. Here the API has rooms (sync-doorbell-app): the app is connected to
// Brisbane's, other phones' requests to join are put in the API, and the test plays the
// room, which tells the app that the requests changed. No screen asks the API by itself
// as time passes: a list a test sees is one the notice started, unless the test opens a
// screen again or syncs and says so.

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

jest.mock('../../src/sharing/api-address', () => ({
  apiUrl: () =>
    jest
      .requireActual<typeof import('./sync-screens-app')>('./sync-screens-app')
      .builtApiUrl(),
}));

eachTestGetsAPhone('sharing-doorbell-requests-');

beforeEach(() => {
  resetWorld();
  startEventApi();
  startDecisionApi();
  startRooms();
});

afterEach(async () => {
  const wrong = mistakes();
  await removeWorld();
  expect(wrong).toEqual([]);
});

const DANA_ROW = `Dana, ${NEW_MEMBER}`;
const MEMBERS = [YOU, 'Casey', 'Blake', 'Add Member'];

/** Waits until the app's last connection to `name`'s room is open. */
const expectConnected = (name: string) =>
  waitFor(() => expect(attemptsOn(name).at(-1)?.state).toBe('open'));

/**
 * The app is started with Brisbane's invite, is connected to Brisbane's room, shows the
 * Expenses tab and has come to rest. Resolves with Brisbane's ID and the number of
 * requests the API has received by then.
 */
async function connected(groups?: Parameters<typeof startWithInvite>[0]) {
  const { brisbane } = await startWithInvite(groups);
  await tapTab('Expenses');
  await expectConnected(brisbane);
  await comesToRest();
  return { brisbane, from: received().length };
}

describe('SHARING-392.1', () => {
  test("[SHARING-392.1] lists the ledger's requests once, at once, when its room says they changed, and starts no sync", async () => {
    const { brisbane, from } = await connected();
    await asks();

    await roomTells(brisbane, REQUESTS);

    await waitFor(() => expect(lists(from)).toHaveLength(1));
    expect(groupRequests(from)).toEqual([`GET /groups/${brisbane}/requests`]);
    // The request is there when the group's screen is opened: the screen asks nothing.
    await tapTab('Groups');
    await openGroup('Brisbane');
    await expectJoinCount('Brisbane', 1);
    expect(groupRequests(from)).toEqual([`GET /groups/${brisbane}/requests`]);
  });

  test("[SHARING-392.1] counts a request on the group's open screen as soon as the room says the requests changed", async () => {
    const { brisbane } = await connected();
    await tapTab('Groups');
    await openGroup('Brisbane');
    await expectJoinCount('Brisbane', 0);
    await asks();
    const from = received().length;
    const shown = Date.now();

    await roomTells(brisbane, REQUESTS);

    await waitFor(() => expect(lists(from)).toHaveLength(1));
    await expectJoinCount('Brisbane', 1);
    // Within the second, with nothing touched.
    expect(Date.now() - shown).toBeLessThan(1_000);
  });

  test('[SHARING-392.1] shows a request in the open Members when the room says so, and takes it away when the room says so again after it was withdrawn', async () => {
    const { brisbane } = await connected();
    await showMembers('Brisbane');
    await expectMembers(MEMBERS);
    await comesToRest();
    await asks();
    const shown = Date.now();

    await roomTells(brisbane, REQUESTS);
    await expectMembers([DANA_ROW, ...MEMBERS]);
    expect(Date.now() - shown).toBeLessThan(1_000);

    // Past the 5 seconds between two lists that notices start.
    await msPass(5_000);
    withdraws(brisbane);
    const withdrawn = Date.now();
    await roomTells(brisbane, REQUESTS);

    await expectMembers(MEMBERS);
    expect(Date.now() - withdrawn).toBeLessThan(1_000);
  });

  test('[SHARING-392.1] lists nothing for a ledger that holds no invite, and lists for the one that does', async () => {
    const { brisbane, from } = await connected({
      Brisbane: ['Casey', 'Blake'],
      Tokyo: ['Dana'],
    });
    const tokyo = await shareAsInvited('Tokyo');
    await expectConnected(tokyo);
    await comesToRest();
    const shared = received().length;

    await roomTells(tokyo, REQUESTS);
    await msPass(1_000);
    expect(lists(shared)).toEqual([]);

    await roomTells(brisbane, REQUESTS);
    await waitFor(() => expect(lists(from)).toHaveLength(1));
    expect(lists(from)[0].path).toBe(`/groups/${brisbane}/requests`);
  });

  test('[SHARING-392.1] lists nothing for an archived ledger', async () => {
    const { brisbane, from } = await connected();
    await roomTells(brisbane, REQUESTS);
    await waitFor(() => expect(lists(from)).toHaveLength(1));
    await archiveGroup('Brisbane');
    await comesToRest();
    const archived = received().length;

    await msPass(5_000);
    await roomTells(brisbane, REQUESTS);
    await msPass(1_000);

    expect(lists(archived)).toEqual([]);
  });

  test('[SHARING-392.1] lists nothing while the phone is approving a request, and the room is heard again afterwards', async () => {
    const { brisbane } = await connected();
    await asks();
    await syncs();
    await expectConnected(brisbane);
    await showMembers('Brisbane');
    await waitFor(() =>
      expect(membersShown()[0]).toContain(', Wants to join as '),
    );
    holdDecisions('approve');
    const pressed = received().length;
    const menu = await tapMember(DANA_ROW);
    await menu!.choose(APPROVE);
    await waitFor(() => expect(approvals(pressed)).toHaveLength(1));

    await roomTells(brisbane, REQUESTS);
    await msPass(1_000);

    expect(lists(pressed)).toEqual([]);
    await releaseDecisions();

    // Once the approval is done, the room is heard again.
    await waitFor(() => expect(membersShown()).not.toContain(DANA_ROW));
    await tapTab('Expenses');
    await comesToRest();
    await msPass(5_000);
    const done = received().length;
    await roomTells(brisbane, REQUESTS);
    await waitFor(() => expect(lists(done)).toHaveLength(1));
  });

  test('[SHARING-392.1] lets 5 seconds pass between the starts of two lists that notices start: notices in between add one list, at the end of the 5 seconds', async () => {
    const { brisbane, from } = await connected();
    await roomTells(brisbane, REQUESTS);
    const started = Date.now();
    await waitFor(() => expect(lists(from)).toHaveLength(1));

    await msPass(1_000);
    await roomTells(brisbane, REQUESTS);
    await roomTells(brisbane, REQUESTS);
    await msPass(started + 4_999 - Date.now());
    expect(lists(from)).toHaveLength(1);

    await msPass(1);
    await comesToRest();
    expect(lists(from)).toHaveLength(2);
    await msPass(60_000);
    expect(lists(from)).toHaveLength(2);
  });

  test('[SHARING-392.1] still lists when the 5 seconds are up though the connection was lost meanwhile and no new one opens', async () => {
    const { brisbane, from } = await connected();
    await roomTells(brisbane, REQUESTS);
    const started = Date.now();
    await waitFor(() => expect(lists(from)).toHaveLength(1));
    await msPass(1_000);
    await asks();

    await roomTells(brisbane, REQUESTS);
    roomsAre('none');
    await roomCloses(brisbane);
    await msPass(started + 4_999 - Date.now());

    expect(lists(from)).toHaveLength(1);

    await msPass(1);
    await comesToRest();

    expect(lists(from)).toHaveLength(2);
    await tapTab('Groups');
    await openGroup('Brisbane');
    await expectJoinCount('Brisbane', 1);
  });

  test('[SHARING-392.1] lists once more, after a list that is still under way has ended, when the room says the requests changed meanwhile', async () => {
    const { brisbane, from } = await connected();
    holdDecisions('list');
    await roomTells(brisbane, REQUESTS);
    const started = Date.now();
    await waitFor(() => expect(lists(from)).toHaveLength(1));

    await roomTells(brisbane, REQUESTS);
    await msPass(started + 6_000 - Date.now());
    // Its time has come, but the first list has no answer yet.
    expect(lists(from)).toHaveLength(1);

    await asks();
    await releaseDecisions();
    await waitFor(() => expect(lists(from)).toHaveLength(2));
    await tapTab('Groups');
    await openGroup('Brisbane');
    await expectJoinCount('Brisbane', 1);
  });

  test('[SHARING-392.1] says nothing and keeps its requests when the list a notice starts fails, and lists on the next notice', async () => {
    const { brisbane, from } = await connected();
    await asks();
    await roomTells(brisbane, REQUESTS);
    await waitFor(() => expect(lists(from)).toHaveLength(1));
    goOffline();
    const calls = fetchCalls();

    await msPass(5_000);
    await roomTells(brisbane, REQUESTS);
    await comesToRest();

    // It tried, and the API never got it.
    expect(fetchCalls()).toBeGreaterThan(calls);
    expect(lists(from)).toHaveLength(1);
    expect(alertsShown()).toEqual([]);
    await tapTab('Groups');
    await openGroup('Brisbane');
    await expectJoinCount('Brisbane', 1);

    // Away from the group's screen, so that what follows is seen on opening it again.
    await tapTab('Expenses');
    goOnline();
    await asks({ name: 'Evan', deviceId: E, userId: EVAN_USER });
    await msPass(5_000);
    const again = received().length;
    await roomTells(brisbane, REQUESTS);

    await waitFor(() => expect(lists(again)).toHaveLength(1));
    await tapTab('Groups');
    await expectJoinCount('Brisbane', 2);
    expect(alertsShown()).toEqual([]);
  });
});
