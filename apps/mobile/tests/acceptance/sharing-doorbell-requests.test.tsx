import { ActionSheetIOS } from 'react-native';
import { fireEvent, waitFor } from '@testing-library/react-native';
import {
  alertsShown,
  expectMembers,
  goBackFrom,
  membersShown,
  menuAfterPressing,
  openGroup,
  tapMember,
} from './group-details-app';
import { holdTransactions } from './ledger-expense-list-app';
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
  ANSWERED,
  APPROVE,
  APPROVING,
  CANCEL,
  D,
  DECLINE,
  MAY_SEE,
  SAME_NAME,
  UNABLE_TO_DECLINE,
  apiHolds,
  inviteEvent,
  sealedRequest,
  someBoxKey,
  approvalOf,
  rejections,
  requestHash,
  requestsOn,
  wantsToBe,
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
import {
  closeInvite,
  inviteButton,
  inviteLines,
  pressInvite,
  shownLink,
} from './sharing-invite-app';
import { BRISBANE_LINK, CODE_B, S2 } from './sharing-join-app';
import { tapTab } from './shell-tabs-app';
import { YOU, eachTestGetsAPhone, members, showMembers } from './sync-app';
import {
  REQUESTS,
  attemptsOn,
  comesToRest,
  msPass,
  roomCloses,
  roomTells,
  startRooms,
} from './sync-doorbell-app';
import {
  otherPhoneUploads,
  shareAsInvited,
  startEventApi,
} from './sync-screens-app';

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

describe('Requests on Invite', () => {
  async function openWith(rows: string[]) {
    await showMembers('Brisbane');
    await expectMembers([...rows, ...MEMBERS]);
    await comesToRest();
    await pressInvite();
    await comesToRest();
    expect(shownLink()).toBe(BRISBANE_LINK);
  }

  // The disclosure on a request row belongs to that row (GROUPS-131.3).
  // Only Invite with Link on Members loses its disclosure.
  const requestLines = () => inviteLines().filter((line) => line !== '›');

  async function menuFor(row: string) {
    const button = inviteButton(row);
    expect(button).toBeDefined();
    return menuAfterPressing(button!);
  }

  test('[SHARING-432.1] a room notice adds a request below the expiry, then a withdrawal removes it without closing Invite', async () => {
    const { brisbane } = await connected();
    await openWith([]);
    const read = () => {
      const lines = requestLines();
      expect(shownLink()).toBe(BRISBANE_LINK);
      const revoke = lines.indexOf('Revoke Link');
      expect(revoke).toBeGreaterThanOrEqual(0);
      return {
        afterRevoke: lines.slice(revoke + 1),
        actionable: !!inviteButton(DANA_ROW),
      };
    };
    const before = read();
    const refresh = async () => {
      const from = received().length;
      await roomTells(brisbane, REQUESTS);
      await waitFor(() =>
        expect(lists(from).map(({ path }) => path)).toEqual([
          `/groups/${brisbane}/requests`,
        ]),
      );
      await comesToRest();
      return read();
    };
    await asks();
    const arrived = await refresh();
    await msPass(5000);
    withdraws(brisbane);
    const gone = await refresh();

    const empty = { afterRevoke: [], actionable: false };
    expect([before, arrived, gone]).toEqual([
      empty,
      { afterRevoke: ['Requests', 'Dana', NEW_MEMBER], actionable: true },
      empty,
    ]);
  });

  test('[SHARING-432.1] only Brisbane requests appear with its QR code even when Tokyo has requests too', async () => {
    const { brisbane } = await connected({
      Brisbane: ['Casey', 'Blake'],
      Tokyo: [],
    });
    const tokyo = await shareAsInvited('Tokyo');
    otherPhoneUploads(tokyo, inviteEvent(CODE_B, S2));
    await asks();
    apiHolds(
      tokyo,
      E,
      sealedRequest(
        E,
        {
          name: 'Evan',
          memberId: null,
          userId: EVAN_USER,
          boxKey: someBoxKey(),
        },
        { code: CODE_B, secret: S2 },
      ),
      CODE_B,
    );
    await syncs();
    await comesToRest();
    await tapTab('Groups');
    await openGroup('Tokyo');
    await expectJoinCount('Tokyo', 1);
    await goBackFrom('Tokyo');
    await showMembers('Brisbane');
    await expectMembers([DANA_ROW, ...MEMBERS]);
    await pressInvite();
    expect(requestsOn(brisbane)).toEqual([D]);
    expect(shownLink()).toBe(BRISBANE_LINK);
    expect(requestLines().slice(-3)).toEqual(['Requests', 'Dana', NEW_MEMBER]);
    expect(inviteButton(DANA_ROW)).toBeDefined();
    expect(inviteLines()).not.toContain('Evan');
    expect(inviteButton(`Evan, ${NEW_MEMBER}`)).toBeUndefined();
  });

  test('[SHARING-432.1] [SHARING-433.1] cancels, then approves only the second request and keeps the first with the QR code', async () => {
    const { brisbane } = await connected();
    const { Casey } = await members('Brisbane');
    await asks();
    await asks({
      name: 'Evan',
      memberId: Casey,
      deviceId: E,
      userId: EVAN_USER,
    });
    await syncs();
    const evan = `Evan, ${wantsToBe('Casey')}`;
    await openWith([DANA_ROW, evan]);
    const shown = requestHash(brisbane, E);
    const from = received().length;
    const menu = await menuFor(evan);
    expect(requestLines().slice(-5)).toEqual([
      'Requests',
      'Dana',
      NEW_MEMBER,
      'Evan',
      wantsToBe('Casey'),
    ]);
    expect(menu).toMatchObject({
      title: 'Evan',
      message: MAY_SEE,
      items: [APPROVE, DECLINE, CANCEL],
      destructive: [DECLINE],
      cancel: CANCEL,
    });
    await menu!.choose(CANCEL);
    expect(approvals(from)).toEqual([]);
    expect(rejections(from)).toEqual([]);
    expect(inviteButton(DANA_ROW)).toBeDefined();
    expect(shownLink()).toBe(BRISBANE_LINK);
    const again = await menuFor(evan);
    expect(again?.title).toBe('Evan');
    holdDecisions('approve');
    try {
      await again!.choose(APPROVE);
      await waitFor(() => expect(approvals(from)).toHaveLength(1));
      expect(approvals(from)[0].path).toBe(
        `/groups/${brisbane}/requests/${E}/approval`,
      );
      expect(approvalOf(approvals(from)[0]).request).toBe(shown);
      expect(inviteButton(`Evan, ${APPROVING}`)).toBeDefined();
      expect(await menuFor(DANA_ROW)).toBeUndefined();
      expect(shownLink()).toBe(BRISBANE_LINK);
    } finally {
      await releaseDecisions();
    }
    await waitFor(() => expect(inviteLines().includes('Evan')).toBe(false));
    expect(requestsOn(brisbane)).toEqual([D]);
    expect(inviteButton(DANA_ROW)).toBeDefined();
    expect(shownLink()).toBe(BRISBANE_LINK);
    expect(approvals(from)).toHaveLength(1);
    expect(rejections(from)).toEqual([]);
  });

  test('[SHARING-433.1] an old menu cannot decline a replacement request from the same phone', async () => {
    const { brisbane } = await connected();
    const { Casey } = await members('Brisbane');
    await asks();
    await syncs();
    await openWith([DANA_ROW]);
    const shown = requestHash(brisbane);
    const menu = await menuFor(DANA_ROW);
    expect(menu?.title).toBe('Dana');
    await asks({ memberId: Casey });
    await syncs();
    const replacement = `Dana, ${wantsToBe('Casey')}`;
    await waitFor(() => expect(inviteButton(replacement)).toBeDefined());
    expect(requestHash(brisbane)).not.toBe(shown);
    const from = received().length;
    await menu!.choose(DECLINE);
    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([UNABLE_TO_DECLINE, ANSWERED]),
    );
    expect(rejections(from).map(({ path }) => path)).toEqual([
      `/groups/${brisbane}/requests/${D}?request=${shown}`,
    ]);
    expect(approvals(from)).toEqual([]);
    expect(requestsOn(brisbane)).toEqual([D]);
    expect(inviteButton(replacement)).toBeDefined();
    expect(shownLink()).toBe(BRISBANE_LINK);
  });

  test('[SHARING-433.1] a pending request menu does not appear on Members after Invite is closed', async () => {
    await connected();
    await asks();
    await syncs();
    await openWith([DANA_ROW]);
    const button = inviteButton(DANA_ROW);
    expect(button).toBeDefined();
    const sheets = jest.mocked(ActionSheetIOS.showActionSheetWithOptions).mock
      .calls;
    const before = sheets.length;
    const reads = holdTransactions();
    try {
      await fireEvent.press(button!);
      await closeInvite();
    } finally {
      await reads.release();
    }
    await comesToRest();
    expect(sheets).toHaveLength(before);
    await expectMembers([DANA_ROW, ...MEMBERS]);
    expect((await tapMember(DANA_ROW))?.title).toBe('Dana');
    expect(sheets).toHaveLength(before + 1);
  });

  test('[SHARING-433.1] offers no approval when the requested new name is already taken', async () => {
    await connected();
    await asks({ name: ' casey ' });
    await syncs();
    const row = `casey, ${NEW_MEMBER}`;
    await openWith([row]);
    expect(await menuFor(row)).toMatchObject({
      title: 'casey',
      message: SAME_NAME('Casey'),
      items: [DECLINE, CANCEL],
    });
    expect(shownLink()).toBe(BRISBANE_LINK);
  });
});
