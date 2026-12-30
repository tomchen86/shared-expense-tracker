import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { ActionSheetIOS } from 'react-native';
import {
  addBackAlert,
  alertsShown,
  expectClosed,
  expectMembers,
  largeTitle,
  lastAlertButtons,
  membersButton,
  membersShown,
  memberField,
  openGroup,
  openMemberField,
  pressAlertButton,
  pressOnBar,
  pressReturn,
  removeMember,
  renameMember,
  screenOf,
  tapMember,
  textsOn,
} from './group-details-app';
import { balanceButtons, showGroup } from './group-balances-app';
import { editExpense, inTreeOrder, restart } from './ledger-expense-app';
import {
  drawnTexts,
  holdTransactions,
  linesIn,
  shownInOrder,
} from './ledger-expense-list-app';
import { archiveGroup, groupCard } from './ledger-group-expense-app';
import {
  apiAnswersNext,
  goOffline,
  goOnline,
  mistakes,
  received,
  removeWorld,
  resetWorld,
  type Received,
} from './sharing-app';
import {
  ANSWERED,
  APPROVE,
  APPROVING,
  CANCEL,
  CATCHING_UP,
  CODE_A,
  D,
  DECLINE,
  DECLINING,
  DEVICES_FULL,
  E,
  EVAN_USER,
  GROUP_FULL,
  HAS_A_PHONE,
  INVITE_ENDING,
  IS_YOU,
  LEFT,
  MAY_SEE,
  NEW_MEMBER,
  NOTHING_TO_TAKE_OVER,
  NO_MEMBER,
  OFFLINE,
  SAME_NAME,
  TAKES_OVER,
  UNABLE_TO_APPROVE,
  UNABLE_TO_DECLINE,
  WEEK,
  WENT_WRONG,
  apiAnswersDecision,
  apiHolds,
  approvalOf,
  approvals,
  asks,
  chunks,
  expectJoinCount,
  groupRequests,
  holdDecisions,
  joinButton,
  lists,
  memberDevicesOn,
  pagesOf,
  rejections,
  releaseDecisions,
  requestHash,
  requestsOn,
  someBoxKey,
  startDecisionApi,
  startWithInvite,
  syncs,
  takeoverOf,
  takeovers,
  wantsToBe,
  wantsToTakeOver,
  withdraws,
} from './sharing-decision-app';
import {
  inviteBar,
  inviteScreen,
  keepAnswersBack,
  pressInvite,
} from './sharing-invite-app';
import { headingsDrawn, inLook, iosLook } from './heading-look';
import { holdWrites, settle } from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';
import {
  LATER,
  YOU,
  changed,
  created,
  eachTestGetsAPhone,
  everything,
  expenseTitled,
  leaveMembers,
  members,
  setClock,
  showMembers,
  unsent,
} from './sync-app';
import { addDinner, moneyOf, needsReview } from './sync-conflict-app';
import {
  OTHER_DEVICE,
  apiEventIds,
  deviceId,
  openedByThisPhone,
  apiReceivedAt,
  groupNeedsSnapshot,
  holdAnswers,
  lastSequence,
  otherPhoneUploads,
  otherStamp,
  releaseAnswers,
  startEventApi,
  startSynced,
} from './sync-screens-app';
import { HOUR, notApplied } from './sync-unapplied-app';

/** User IDs another phone's roster entry represents: lowercase version-4 UUIDs (SYNC-467.1). */
const USER_B = 'a5e70000-0000-4000-8000-00000000000b';
const USER_C = 'a5e70000-0000-4000-8000-00000000000c';

// Runs on iOS. Each test starts the whole app with Taylor saved as your name and Brisbane's
// members Taylor, Casey and Blake, a shared ledger that syncs and holds an invite another
// member's phone made (sharing-decision-app). Other phones' requests to join are put in
// the API; the tests open the app again or its Members, and approve or reject through the
// screens.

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

eachTestGetsAPhone('sharing-decision-');

beforeEach(() => {
  resetWorld();
  startEventApi();
  startDecisionApi();
});

afterEach(async () => {
  const wrong = mistakes();
  await removeWorld();
  expect(wrong).toEqual([]);
});

const DANA_ROW = `Dana, ${NEW_MEMBER}`;
const MEMBERS = [YOU, 'Casey', 'Blake', 'Add Member'];

/** Dana has asked, the app has synced since, and Brisbane's Members is open and shows her request. */
async function inMembersWithDana(choice: Parameters<typeof asks>[0] = {}) {
  const started = await startWithInvite();
  await asks(choice);
  await syncs();
  await showMembers('Brisbane');
  await waitFor(() =>
    expect(membersShown()[0]).toContain(', Wants to join as '),
  );
  return started;
}

/** Lets `seconds` pass on the phone's clock, with the app at work. */
const secondsPass = (seconds: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(seconds * 1_000);
  });

/** Lets an hour pass with the app open: whatever the app was going to send, it has sent. */
const anHourPasses = () => secondsPass(60 * 60);

/** A roster entry another phone wrote: its own device represents `memberId`. */
const otherPhoneRepresents = (memberId: string) =>
  created('device' as never, OTHER_DEVICE, otherStamp(LATER + 1_000), {
    member: { memberId, userId: USER_B, boxKey: someBoxKey() },
  });

/** A request that revokes an invite (SHARING-82.1). */
const isRevoke = ({ method, path }: Received) =>
  method === 'DELETE' && /^\/groups\/[^/?]+\/invites\/[^/?]+$/.test(path);

/** The API fails the phone's next requests to revoke an invite, so the invite and its requests stay (SHARING-284.1). */
const revokingFails = (times = 1) => {
  for (let count = 0; count < times; count += 1)
    apiAnswersNext(isRevoke, 500, '{}');
};

/** The API fails the phone's next request to list requests, so those it knows stay (SHARING-190.2). */
const listingFails = () => apiAnswersDecision('list', 500, {});

/** The API revokes the invite of code A when the phone asks next, and holds its requests no more (SHARING-82.1, SHARING-174.1). */
function revokingWorks(group: string, ...devices: string[]) {
  apiAnswersNext(isRevoke, 200, JSON.stringify({ code: CODE_A }));
  for (const device of devices) withdraws(group, device);
}

/** Casey's phone leaves, and Casey with it: another phone removed them and wrote so. */
const caseyLeaves = (group: string, casey: string) =>
  otherPhoneUploads(
    group,
    changed('member', casey, otherStamp(LATER + 2_000), { removed: true }),
    changed('device' as never, OTHER_DEVICE, otherStamp(LATER + 3_000), {
      member: null,
    }),
  );

/** The user ID this phone's local data holds. */
const ownUserId = () =>
  (JSON.parse((everything().local_identity ?? [])[0]) as { userId: string })
    .userId;

/** The row of a request that takes a member over, under the name Dana K. */
const takeoverRow = (member: string) => `Dana K., ${wantsToTakeOver(member)}`;

/**
 * Another phone represents Casey, Dana's new phone has asked to take Casey over, the app
 * has synced since, and Brisbane's Members is open and shows that request.
 */
async function inMembersWithATakeover() {
  const started = await startWithInvite();
  const ids = await members('Brisbane');
  otherPhoneUploads(started.brisbane, otherPhoneRepresents(ids.Casey));
  await asks({ name: 'Dana K.', memberId: ids.Casey, takeover: true });
  await syncs();
  await showMembers('Brisbane');
  await expectMembers([
    takeoverRow('Casey'),
    YOU,
    'Casey, Joined',
    'Blake',
    'Add Member',
  ]);
  return { ...started, ids };
}

describe('GROUPS-130.2', () => {
  test("[GROUPS-130.2] counts the requests to join on a shared ledger's screen, as a button that says where it leads", async () => {
    await startWithInvite();
    await asks();
    await syncs();
    await tapTab('Groups');
    await openGroup('Brisbane');

    await expectJoinCount('Brisbane', 1);
    expect(joinButton('Brisbane')!.props.accessibilityHint).toBe(
      'Opens Members',
    );
    expect(linesIn(joinButton('Brisbane')!)).toContain('›');

    await asks({ name: 'Evan', deviceId: E, userId: EVAN_USER });
    await syncs();

    await expectJoinCount('Brisbane', 2);
  });

  test('[GROUPS-130.2] [GROUPS-177.2] puts the button, when it is the only notice, under your net balance and above the cards', async () => {
    await startWithInvite();
    await addDinner();
    await asks();
    await syncs();
    await tapTab('Groups');
    await openGroup('Brisbane');

    await expectJoinCount('Brisbane', 1);
    const [period] = drawnTexts(screenOf('Brisbane'), 'Group Total');
    expect(
      inTreeOrder(
        largeTitle('Brisbane')!,
        period,
        balanceButtons('Brisbane')[0],
        joinButton('Brisbane')!,
        groupCard('Brisbane', 'Dinner'),
      ),
    ).toBe(true);
  });

  test('[GROUPS-130.2] opens Members, with the requests in it, when the button is pressed', async () => {
    await startWithInvite();
    await asks();
    await syncs();
    await tapTab('Groups');
    await openGroup('Brisbane');
    await expectJoinCount('Brisbane', 1);

    await fireEvent.press(joinButton('Brisbane')!);

    await expectMembers([DANA_ROW, ...MEMBERS]);
  });

  test('[GROUPS-130.2] shows no such button while nobody has asked', async () => {
    await startWithInvite();
    await tapTab('Groups');
    await openGroup('Brisbane');
    await settle();

    expect(joinButton('Brisbane')).toBeUndefined();
  });

  test('[GROUPS-130.2] sits under the number of expenses to review', async () => {
    const { brisbane } = await startWithInvite();
    // Offline, so that the stamp of the event can be read before it is uploaded.
    goOffline();
    await addDinner();
    const added = (await unsent()).at(-1)!;
    goOnline();
    await syncs();
    await waitFor(async () => expect(await unsent()).toEqual([]));
    const dinner = await expenseTitled('Dinner');
    // You change the amount offline. The other phone, which saw Dinner as it was added
    // and nothing since, changes it half a minute later: Dinner needs review.
    goOffline();
    await editExpense(dinner.id, { amount: '120.00' });
    otherPhoneUploads(
      brisbane,
      changed(
        'expense',
        dinner.id,
        otherStamp(Date.now() + 30_000),
        { money: await moneyOf(9000) },
        { money: added.content.stamp },
      ),
    );
    goOnline();
    await asks();
    await syncs();
    await waitFor(async () => expect(await unsent()).toEqual([]));

    await showGroup('Brisbane');

    const shown = [needsReview(1), '1 person wants to join'];
    await waitFor(() =>
      expect(shownInOrder(textsOn('Brisbane'), shown)).toEqual(shown),
    );
  });
});

test('[GROUPS-170.3] counts the changes that were not applied above the requests to join', async () => {
  const { brisbane } = await startWithInvite();
  // Offline, so that the event can be read before it is uploaded.
  goOffline();
  await addDinner();
  const added = (await unsent()).at(-1)!;
  holdAnswers('POST');
  goOnline();
  await syncs();
  await waitFor(() => expect(apiEventIds(brisbane)).toContain(added.id));
  // The API now says it received the phone's own event an hour before its stamp, which
  // the real API never does: the event comes back as one every phone refuses. It says so
  // before its answer to the upload reaches the phone, because the download that follows
  // a confirmed upload brings the event back in the same sync (SYNC-160.2).
  apiReceivedAt(brisbane, added.id, added.content.stamp.ms - HOUR);
  await releaseAnswers();
  await waitFor(async () => expect(await unsent()).toEqual([]));
  await asks();
  await syncs();

  await showGroup('Brisbane');

  await waitFor(() =>
    expect(
      textsOn('Brisbane').filter((text) => /( to join| applied)$/.test(text)),
    ).toEqual([notApplied(1), '1 person wants to join']),
  );
});

describe('GROUPS-131.3', () => {
  test('[GROUPS-131.3] lists each request above the members, with who asks and as whom', async () => {
    await startWithInvite();
    const { Casey } = await members('Brisbane');
    await asks();
    await asks({
      name: 'Evan',
      memberId: Casey,
      deviceId: E,
      userId: EVAN_USER,
    });
    await syncs();

    await showMembers('Brisbane');

    await expectMembers([DANA_ROW, `Evan, ${wantsToBe('Casey')}`, ...MEMBERS]);
    const lines = linesIn(screenOf('Members'));
    expect(lines).toContain('Requests');
    expect(lines.indexOf('Requests')).toBeGreaterThan(
      lines.indexOf('Invite with Link'),
    );
    expect(lines.indexOf('Requests')).toBeLessThan(lines.indexOf('Dana'));
    expect(lines.indexOf('Notifications')).toBeGreaterThan(
      lines.indexOf('Add Member'),
    );
  });

  test('[GROUPS-131.3] follows the member a request picked when they are renamed, and when they are removed', async () => {
    await startWithInvite();
    const { Casey } = await members('Brisbane');
    await asks({
      name: 'Evan',
      memberId: Casey,
      deviceId: E,
      userId: EVAN_USER,
    });
    await syncs();
    await showMembers('Brisbane');
    await expectMembers([`Evan, ${wantsToBe('Casey')}`, ...MEMBERS]);

    await renameMember('Casey', 'Casey Lee');

    await waitFor(() =>
      expect(membersShown()[0]).toBe(`Evan, ${wantsToBe('Casey Lee')}`),
    );

    await removeMember('Casey Lee');

    await waitFor(() => expect(membersShown()[0]).toBe(`Evan, ${LEFT}`));
  });

  test('[GROUPS-131.3] says of a request that takes a member over whom it takes over, and that the member left once they have', async () => {
    const { brisbane, ids } = await inMembersWithATakeover();

    expect(linesIn(screenOf('Members'))).toEqual(
      expect.arrayContaining(['Dana K.', wantsToTakeOver('Casey')]),
    );

    // Casey's phone leaves, and Casey with it. The API revoked the invite with that
    // (SHARING-500.1); while this phone can neither revoke it too (SHARING-284.1) nor list
    // the requests, the row stays.
    revokingFails();
    listingFails();
    otherPhoneUploads(
      brisbane,
      changed('member', ids.Casey, otherStamp(LATER + 2_000), {
        removed: true,
      }),
      changed('device' as never, OTHER_DEVICE, otherStamp(LATER + 3_000), {
        member: null,
      }),
    );
    await syncs();

    await waitFor(() => expect(membersShown()[0]).toBe(`Dana K., ${LEFT}`));
    expect(received().filter(isRevoke)).toHaveLength(1);
  });

  test('[GROUPS-131.3] [SHARING-194.2] lists a request that takes a member over no more once that member’s phone has left and the invite is revoked', async () => {
    const { brisbane, ids } = await inMembersWithATakeover();
    expect(membersShown()[0]).toBe(takeoverRow('Casey'));

    revokingWorks(brisbane, D);
    otherPhoneUploads(
      brisbane,
      changed('member', ids.Casey, otherStamp(LATER + 2_000), {
        removed: true,
      }),
      changed('device' as never, OTHER_DEVICE, otherStamp(LATER + 3_000), {
        member: null,
      }),
    );
    await syncs();

    await waitFor(() => expect(received().filter(isRevoke)).toHaveLength(1));
    await waitFor(() =>
      expect(linesIn(screenOf('Members'))).not.toContain('Requests'),
    );
  });

  test('[GROUPS-131.3] has no Requests while nobody has asked', async () => {
    await startWithInvite();

    await showMembers('Brisbane');

    await expectMembers(MEMBERS);
    const lines = linesIn(screenOf('Members')).filter((line) => line !== '›');
    expect(lines).toContain('Notifications');
    expect(lines.slice(0, lines.indexOf('Notifications'))).toEqual([
      'Invite with Link',
      ...MEMBERS,
    ]);
  });
});

describe('GROUPS-133.2', () => {
  const sheets = () =>
    jest.mocked(ActionSheetIOS.showActionSheetWithOptions).mock.calls;

  test('[GROUPS-133.2] opens one menu when a request is tapped twice before the phone has read its data', async () => {
    await inMembersWithDana();
    const before = sheets().length;
    const reads = holdTransactions();

    await fireEvent.press(membersButton(DANA_ROW));
    await fireEvent.press(membersButton(DANA_ROW));
    await settle();

    expect(sheets()).toHaveLength(before);
    expect(membersShown()[0]).toBe(DANA_ROW);
    await reads.release();
    await settle();
    expect(sheets()).toHaveLength(before + 1);
    expect(sheets().at(-1)![0]).toMatchObject({ title: 'Dana' });
  });

  test('[GROUPS-133.2] opens no menu when Members is closed before the phone has read its data', async () => {
    await inMembersWithDana();
    const before = sheets().length;
    const reads = holdTransactions();

    await fireEvent.press(membersButton(DANA_ROW));
    await pressOnBar('Members', 'Close');
    await expectClosed('Members');
    await reads.release();
    await settle();

    expect(sheets()).toHaveLength(before);
  });

  test('[GROUPS-133.2] says that something went wrong, with Decline and Cancel only, when the phone cannot read its data as a request is tapped', async () => {
    await inMembersWithDana();
    const before = sheets().length;
    const reads = holdTransactions();

    await fireEvent.press(membersButton(DANA_ROW));
    await reads.fail();
    await settle();

    expect(sheets()).toHaveLength(before + 1);
    expect(sheets().at(-1)![0]).toMatchObject({
      title: 'Dana',
      message: WENT_WRONG,
      options: [DECLINE, CANCEL],
    });
    // The control: once it can read again, the menu has Approve.
    const menu = await tapMember(DANA_ROW);
    await menu!.dismiss();
    expect(menu).toMatchObject({ items: [APPROVE, DECLINE, CANCEL] });
  });
});

describe('Members is locked', () => {
  const menusOfDana = () =>
    jest
      .mocked(ActionSheetIOS.showActionSheetWithOptions)
      .mock.calls.filter(([{ title }]) => title === 'Dana').length;

  /** Types "Evan" in Members' name field, and presses Return with every write held. */
  async function addsEvan() {
    await openMemberField();
    await fireEvent.changeText(memberField()!, 'Evan');
    const writes = holdWrites();
    await pressReturn(memberField()!);
    expect(membersShown()).not.toContain('Evan');
    return writes;
  }

  test('[GROUPS-27.3] opens no menu for a request while a member no phone represents is removed, and opens one again after it', async () => {
    await inMembersWithDana();
    const writes = holdWrites();
    await removeMember('Blake');

    expect(await tapMember(DANA_ROW)).toBeUndefined();

    await writes.release();
    await expectMembers([DANA_ROW, YOU, 'Casey', 'Add Member']);
    await settle();
    // A menu that only waited for the save would have opened by now.
    expect(menusOfDana()).toBe(0);
    expect(await tapMember(DANA_ROW)).toMatchObject({ title: 'Dana' });
  });

  test('[GROUPS-44.3] opens no menu for a request while a new member is saved, and opens one again after it', async () => {
    await inMembersWithDana();
    const writes = await addsEvan();

    expect(await tapMember(DANA_ROW)).toBeUndefined();

    await writes.release();
    await waitFor(() => expect(membersShown()).toContain('Evan'));
    await settle();
    expect(menusOfDana()).toBe(0);
    expect(await tapMember(DANA_ROW)).toMatchObject({ title: 'Dana' });
  });

  test('[GROUPS-44.3] does not open Invite while a new member is saved, and opens it after that', async () => {
    await inMembersWithDana();
    const writes = await addsEvan();

    await fireEvent.press(membersButton('Invite with Link'));
    await settle();

    expect(inviteBar()).toBeUndefined();
    await writes.release();
    await waitFor(() => expect(membersShown()).toContain('Evan'));
    await settle();
    expect(inviteBar()).toBeUndefined();
    await pressInvite();
  });
});

describe('GROUPS-132.2', () => {
  test("[GROUPS-132.2] opens an action sheet titled with the applicant's name, with Approve, Decline and Cancel", async () => {
    await inMembersWithDana();

    const menu = await tapMember(DANA_ROW);

    expect(menu).toMatchObject({
      title: 'Dana',
      message: MAY_SEE,
      items: [APPROVE, DECLINE, CANCEL],
      destructive: [DECLINE],
      cancel: CANCEL,
    });
    expect(alertsShown()).toEqual([]);
  });

  test('[GROUPS-132.2] does nothing when Cancel is chosen', async () => {
    await inMembersWithDana();
    const from = received().length;

    const menu = await tapMember(DANA_ROW);
    await menu!.choose(CANCEL);

    await expectMembers([DANA_ROW, ...MEMBERS]);
    expect(approvals(from)).toEqual([]);
    expect(rejections(from)).toEqual([]);
  });

  test('[GROUPS-132.2] [SHARING-194.2] says in the menu of a request that takes a member over whose phone loses access, with Approve, Decline and Cancel', async () => {
    await inMembersWithATakeover();

    const menu = await tapMember(takeoverRow('Casey'));

    expect(menu).toMatchObject({
      title: 'Dana K.',
      message: TAKES_OVER('Dana K.', 'Casey'),
      items: [APPROVE, DECLINE, CANCEL],
      destructive: [DECLINE],
      cancel: CANCEL,
    });
    expect(alertsShown()).toEqual([]);
  });

  test('[GROUPS-132.2] [SHARING-322.1] sends a takeover, and no approval, when Approve is chosen for such a request, and shows Approving… meanwhile', async () => {
    const { brisbane } = await inMembersWithATakeover();
    const shown = requestHash(brisbane);
    holdDecisions('takeover');
    const from = received().length;

    const menu = await tapMember(takeoverRow('Casey'));
    await menu!.choose(APPROVE);

    await waitFor(() => expect(takeovers(from)).toHaveLength(1));
    expect(approvals(from)).toEqual([]);
    expect(membersShown()[0]).toBe(`Dana K., ${APPROVING}`);
    const sent = takeoverOf(takeovers(from)[0]);
    expect(sent).toMatchObject({
      request: shown,
      epoch: 2,
      remove: [OTHER_DEVICE],
    });
    expect(sent.boxes).toHaveLength(1);
    expect(chunks(from).length).toBeGreaterThanOrEqual(1);

    await releaseDecisions();

    await expectMembers([YOU, 'Casey, Joined', 'Blake', 'Add Member']);
    expect(requestsOn(brisbane)).toEqual([]);
    expect(alertsShown()).toEqual([]);
  });

  test('[GROUPS-132.2] offers only Decline and Cancel for a request that takes over your own member', async () => {
    await startWithInvite();
    const { Taylor } = await members('Brisbane');
    await asks({ name: 'Dana K.', memberId: Taylor, takeover: true });
    await syncs();
    await showMembers('Brisbane');
    await expectMembers([takeoverRow('Taylor'), ...MEMBERS]);

    const menu = await tapMember(takeoverRow('Taylor'));

    expect(menu).toMatchObject({
      title: 'Dana K.',
      message: IS_YOU('Taylor'),
      items: [DECLINE, CANCEL],
    });
  });
});

describe('SHARING-190.2', () => {
  test('[SHARING-190.2] lists the requests after the download of a sync, when the app is opened again', async () => {
    const { brisbane } = await startWithInvite();
    await asks();
    const from = received().length;

    await syncs();

    await waitFor(() => {
      const sent = groupRequests(from);
      const download = sent.findIndex((line) =>
        line.startsWith(`GET /groups/${brisbane}/events`),
      );
      expect(download).toBeGreaterThanOrEqual(0);
      expect(sent.indexOf(`GET /groups/${brisbane}/requests`)).toBeGreaterThan(
        download,
      );
    });
    await tapTab('Groups');
    await openGroup('Brisbane');
    await expectJoinCount('Brisbane', 1);
  });

  test('[SHARING-190.2] lists the requests once the download that begins a sync is done, though the download after its upload gets no answer', async () => {
    const { brisbane } = await startWithInvite();
    goOffline();
    await addDinner();
    const added = (await unsent()).at(-1)!;
    await asks();
    const from = received().length;
    holdAnswers('POST');
    goOnline();
    await syncs();
    await waitFor(() => expect(apiEventIds(brisbane)).toContain(added.id));
    // The answer to the upload goes to the phone. The answer to the download that follows
    // it (SYNC-160.2) never comes: the two calls leave no moment between them in which
    // the phone could send that download and have it answered.
    const released = releaseAnswers();
    holdAnswers('GET');
    await released;
    await waitFor(async () => expect(await unsent()).toEqual([]));
    await settle();
    expect(lists(from)).toEqual([]);

    // The phone gives the download up (SYNC-97.1), and the sync ends.
    await secondsPass(60);

    await waitFor(() => expect(lists(from)).toHaveLength(1));
    await releaseAnswers();
    await tapTab('Groups');
    await openGroup('Brisbane');
    await expectJoinCount('Brisbane', 1);
  });

  test('[SHARING-190.2] lists them again when Members opens, without a sync', async () => {
    await startWithInvite();
    await asks();
    const from = received().length;

    await showMembers('Brisbane');

    await expectMembers([DANA_ROW, ...MEMBERS]);
    expect(lists(from)).toHaveLength(1);
  });

  test('[SHARING-190.2] goes on after the last device of a page while the API says more follow', async () => {
    const { brisbane } = await startWithInvite();
    await asks();
    await asks({ name: 'Evan', deviceId: E, userId: EVAN_USER });
    pagesOf(1);
    const from = received().length;

    await syncs();

    await waitFor(() =>
      expect(lists(from).map(({ path }) => path)).toEqual([
        `/groups/${brisbane}/requests`,
        `/groups/${brisbane}/requests?after=${D}`,
      ]),
    );
    await showMembers('Brisbane');
    await expectMembers([DANA_ROW, `Evan, ${NEW_MEMBER}`, ...MEMBERS]);
  });

  test('[SHARING-190.2] asks for no requests while the phone holds no invite that has not expired, and shows none', async () => {
    await startWithInvite();
    await asks();
    await syncs();
    await tapTab('Groups');
    await openGroup('Brisbane');
    await expectJoinCount('Brisbane', 1);
    setClock(LATER + WEEK);
    const expired = received().length;

    await syncs();
    await anHourPasses();

    expect(lists(expired)).toEqual([]);
    await expectJoinCount('Brisbane', 0);
  });

  test('[SHARING-190.2] asks for no requests of a shared ledger that never had an invite', async () => {
    await startSynced();
    const from = received().length;

    await syncs();
    await showMembers('Brisbane');
    await anHourPasses();

    expect(lists(from)).toEqual([]);
  });

  test.each([
    ['there is no network', () => goOffline()],
    [
      'the API answers with an error',
      () => apiAnswersDecision('list', 500, {}),
    ],
  ])(
    '[SHARING-190.2] keeps the requests it had, and says nothing, when %s',
    async (_case, fail) => {
      await inMembersWithDana();
      await leaveMembers('Brisbane');
      fail();

      await showMembers('Brisbane');

      await expectMembers([DANA_ROW, ...MEMBERS]);
      expect(alertsShown()).toEqual([]);
      goOnline();
    },
  );

  test('[SHARING-190.2] drops a request the API no longer lists', async () => {
    const { brisbane } = await inMembersWithDana();
    await leaveMembers('Brisbane');
    withdraws(brisbane);

    await syncs();
    await showMembers('Brisbane');

    await expectMembers(MEMBERS);
  });

  test('[SHARING-190.2] lists nothing for a shared ledger that is archived', async () => {
    await startWithInvite();
    await asks();
    await archiveGroup('Brisbane');
    const from = received().length;

    await syncs();
    await anHourPasses();

    expect(lists(from)).toEqual([]);
  });

  test('[SHARING-190.2] lists nothing while it is approving a request, and lists again once the API has answered', async () => {
    await inMembersWithDana();
    holdDecisions('approve');
    const pressed = received().length;
    const menu = await tapMember(DANA_ROW);
    await menu!.choose(APPROVE);
    await waitFor(() => expect(approvals(pressed)).toHaveLength(1));

    await syncs();
    await secondsPass(30);

    expect(lists(pressed)).toEqual([]);
    await releaseDecisions();
    await waitFor(() =>
      expect(lists(pressed).length).toBeGreaterThanOrEqual(1),
    );
    await expectMembers([YOU, 'Casey', 'Blake', 'Dana, Joined', 'Add Member']);
  });

  const isApproval = ({ method, path }: { method: string; path: string }) =>
    method === 'POST' && /\/requests\/[^/]+\/approval$/.test(path);

  test('[SHARING-190.2] [SHARING-202.1] does not let a list that was on its way when the approval began replace the requests while it approves, and lists again once the API has answered', async () => {
    await startWithInvite();
    await asks();
    await syncs();
    // Evan's request reaches the API after the phone listed: only the next list has it.
    await asks({ name: 'Evan', deviceId: E, userId: EVAN_USER });
    holdDecisions('list');
    const opened = received().length;
    await showMembers('Brisbane');
    await expectMembers([DANA_ROW, ...MEMBERS]);
    await waitFor(() => expect(lists(opened)).toHaveLength(1));
    const answerApproval = keepAnswersBack(isApproval);
    const menu = await tapMember(DANA_ROW);
    await menu!.choose(APPROVE);
    await waitFor(() => expect(approvals(opened)).toHaveLength(1));
    await waitFor(() => expect(membersShown()[0]).toBe(`Dana, ${APPROVING}`));

    // The list that Members sent as it opened is answered now, with Dana's and Evan's.
    await releaseDecisions();
    await settle();

    expect(membersShown()).toEqual([`Dana, ${APPROVING}`, ...MEMBERS]);

    await answerApproval();

    await expectMembers([
      `Evan, ${NEW_MEMBER}`,
      YOU,
      'Casey',
      'Blake',
      'Dana, Joined',
      'Add Member',
    ]);
  });
});

describe('SHARING-192.1', () => {
  test('[SHARING-192.1] shows only the request it can read, and rejects the other without asking', async () => {
    const { brisbane } = await startWithInvite();
    await asks();
    // The format version the phone knows, and bytes that do not open.
    apiHolds(brisbane, E, `01${'00'.repeat(296)}`);
    const unreadable = requestHash(brisbane, E);
    const from = received().length;

    await syncs();
    await showMembers('Brisbane');

    await expectMembers([DANA_ROW, ...MEMBERS]);
    expect(rejections(from).map(({ path }) => path)).toEqual([
      `/groups/${brisbane}/requests/${E}?request=${unreadable}`,
    ]);
    expect(requestsOn(brisbane)).toEqual([D]);
    expect(alertsShown()).toEqual([]);
  });
});

describe('SHARING-193.1', () => {
  test('[SHARING-193.1] has no request to show after a restart until it has listed them again', async () => {
    const { app } = await inMembersWithDana();
    await leaveMembers('Brisbane');
    goOffline();

    await restart(app);
    setClock(LATER);
    await showMembers('Brisbane');

    await expectMembers(MEMBERS);
    goOnline();
  });
});

describe('SHARING-194.2', () => {
  test('[SHARING-194.2] offers no Approve for a request whose member has a phone by now, and says why', async () => {
    const { brisbane } = await startWithInvite();
    const { Casey } = await members('Brisbane');
    await asks({ memberId: Casey });
    otherPhoneUploads(brisbane, otherPhoneRepresents(Casey));
    await syncs();
    await showMembers('Brisbane');
    await expectMembers([
      `Dana, ${wantsToBe('Casey')}`,
      YOU,
      'Casey, Joined',
      'Blake',
      'Add Member',
    ]);

    const menu = await tapMember(`Dana, ${wantsToBe('Casey')}`);

    expect(menu).toMatchObject({
      title: 'Dana',
      message: HAS_A_PHONE('Casey'),
      items: [DECLINE, CANCEL],
    });
  });

  test('[SHARING-194.2] offers no Approve for a request that picked your own member, which no roster entry names yet', async () => {
    await startWithInvite();
    const { Taylor } = await members('Brisbane');
    await asks({ memberId: Taylor });
    await syncs();
    await showMembers('Brisbane');
    await expectMembers([`Dana, ${wantsToBe('Taylor')}`, ...MEMBERS]);

    const menu = await tapMember(`Dana, ${wantsToBe('Taylor')}`);

    expect(menu).toMatchObject({
      title: 'Dana',
      message: IS_YOU('Taylor'),
      items: [DECLINE, CANCEL],
    });
  });

  test('[SHARING-194.2] offers no Approve for a request whose member was removed', async () => {
    await startWithInvite();
    const { Blake } = await members('Brisbane');
    await asks({ memberId: Blake });
    await syncs();
    await showMembers('Brisbane');
    await removeMember('Blake');
    await waitFor(() => expect(membersShown()[0]).toBe(`Dana, ${LEFT}`));

    const menu = await tapMember(`Dana, ${LEFT}`);

    expect(menu).toMatchObject({
      message: NO_MEMBER,
      items: [DECLINE, CANCEL],
    });
  });

  test("[SHARING-194.2] offers no Approve for a new member whose name is a member's", async () => {
    await inMembersWithDana({ name: ' casey ' });

    const menu = await tapMember(`casey, ${NEW_MEMBER}`);

    expect(menu).toMatchObject({
      message: SAME_NAME('Casey'),
      items: [DECLINE, CANCEL],
    });
  });

  test('[SHARING-194.2] offers no Approve for a new member of a group of 20, and offers it for one of its members', async () => {
    const others = Array.from(
      { length: 19 },
      (_, index) => `Member ${index + 1}`,
    );
    await startWithInvite({ Brisbane: others });
    const ids = await members('Brisbane');
    await asks();
    await asks({
      name: 'Evan',
      memberId: ids['Member 1'],
      deviceId: E,
      userId: EVAN_USER,
    });
    await syncs();
    await showMembers('Brisbane');
    await waitFor(() =>
      expect(membersShown().slice(0, 2)).toEqual([
        DANA_ROW,
        `Evan, ${wantsToBe('Member 1')}`,
      ]),
    );

    const full = await tapMember(DANA_ROW);
    const member = await tapMember(`Evan, ${wantsToBe('Member 1')}`);

    expect(full).toMatchObject({
      message: GROUP_FULL,
      items: [DECLINE, CANCEL],
    });
    expect(member).toMatchObject({
      message: MAY_SEE,
      items: [APPROVE, DECLINE, CANCEL],
    });
  });

  test('[SHARING-194.2] offers no Approve for a request that takes over a member no phone represents, and says why', async () => {
    await startWithInvite();
    const { Casey } = await members('Brisbane');
    await asks({ name: 'Dana K.', memberId: Casey, takeover: true });
    await syncs();
    await showMembers('Brisbane');
    await expectMembers([takeoverRow('Casey'), ...MEMBERS]);

    const menu = await tapMember(takeoverRow('Casey'));

    expect(menu).toMatchObject({
      title: 'Dana K.',
      message: NOTHING_TO_TAKE_OVER('Casey'),
      items: [DECLINE, CANCEL],
    });
  });

  test('[SHARING-194.2] offers no Approve for a plain request for a member whose phone carries this phone’s own user ID, and offers it for a takeover of that member', async () => {
    const { brisbane } = await startWithInvite();
    const { Casey } = await members('Brisbane');
    // A phone restored from this phone's export file represents Casey (ADR-0039).
    otherPhoneUploads(
      brisbane,
      created('device' as never, OTHER_DEVICE, otherStamp(LATER + 1_000), {
        member: {
          memberId: Casey,
          userId: ownUserId(),
          boxKey: someBoxKey(),
        },
      }),
    );
    await asks({ memberId: Casey });
    await asks({
      name: 'Dana K.',
      memberId: Casey,
      takeover: true,
      deviceId: E,
      userId: EVAN_USER,
    });
    await syncs();
    await showMembers('Brisbane');
    // No "Joined" for Casey: the entry carries this phone's own user ID (SYNC-251.2).
    await waitFor(() => expect(membersShown()).toContain('Casey'));
    expect(membersShown()).not.toContain('Casey, Joined');

    const plain = await tapMember(`Dana, ${wantsToBe('Casey')}`);

    expect(plain).toMatchObject({
      message: HAS_A_PHONE('Casey'),
      items: [DECLINE, CANCEL],
    });
    await plain!.choose(CANCEL);
    expect(await tapMember(takeoverRow('Casey'))).toMatchObject({
      items: [APPROVE, DECLINE, CANCEL],
    });
  });

  test('[SHARING-194.2] offers no Approve for a request that takes over a member who has left since, and says that the member is gone, while the invite is not revoked yet', async () => {
    const { brisbane, ids } = await inMembersWithATakeover();
    revokingFails();
    listingFails();
    otherPhoneUploads(
      brisbane,
      changed('member', ids.Casey, otherStamp(LATER + 2_000), {
        removed: true,
      }),
      changed('device' as never, OTHER_DEVICE, otherStamp(LATER + 3_000), {
        member: null,
      }),
    );
    await syncs();
    await waitFor(() => expect(membersShown()[0]).toBe(`Dana K., ${LEFT}`));

    const menu = await tapMember(`Dana K., ${LEFT}`);

    expect(menu).toMatchObject({
      message: NO_MEMBER,
      items: [DECLINE, CANCEL],
    });
  });
});

describe('SHARING-195.3', () => {
  test('[SHARING-195.3] sends the cursor it checked at when the app synced meanwhile, and says why it cannot approve once the API calls it behind', async () => {
    const { brisbane } = await startWithInvite();
    const { Casey } = await members('Brisbane');
    await asks({ memberId: Casey });
    await syncs();
    await showMembers('Brisbane');
    const row = `Dana, ${wantsToBe('Casey')}`;
    await expectMembers([row, ...MEMBERS]);
    holdDecisions('chunk');
    const from = received().length;
    const menu = await tapMember(row);
    await menu!.choose(APPROVE);
    await waitFor(() => expect(chunks(from).length).toBeGreaterThanOrEqual(1));
    const checkedAt = lastSequence(brisbane);

    // While the snapshot is on its way, another phone is approved as Casey, and the app
    // comes back to the front and syncs.
    otherPhoneUploads(brisbane, otherPhoneRepresents(Casey));
    await syncs();
    await releaseDecisions();

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([
        UNABLE_TO_APPROVE,
        HAS_A_PHONE('Casey'),
      ]),
    );
    expect(approvals(from).map((sent) => approvalOf(sent).cursor)).toEqual([
      checkedAt,
    ]);
    expect(lastSequence(brisbane)).toBe(checkedAt + 1);
    expect(requestsOn(brisbane)).toEqual([D]);
    expect(await unsent()).toEqual([]);
  });

  test('[SHARING-195.3] approves the content its menu was opened for: a request replaced since is answered as gone, and the new one is shown', async () => {
    const { brisbane } = await inMembersWithDana();
    const { Casey } = await members('Brisbane');
    const menu = await tapMember(DANA_ROW);
    const shown = requestHash(brisbane);
    await asks({ memberId: Casey });
    await syncs();
    const replaced = `Dana, ${wantsToBe('Casey')}`;
    await expectMembers([replaced, ...MEMBERS]);
    const from = received().length;

    await menu!.choose(APPROVE);

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([UNABLE_TO_APPROVE, ANSWERED]),
    );
    expect(approvals(from).map((sent) => approvalOf(sent).request)).toEqual([
      shown,
    ]);
    expect(requestHash(brisbane)).not.toBe(shown);
    await expectMembers([replaced, ...MEMBERS]);
  });
});

describe('SHARING-199.1', () => {
  test('[SHARING-199.1] lists the new member as joined once the API has approved, and no request', async () => {
    await inMembersWithDana();
    const from = received().length;

    const menu = await tapMember(DANA_ROW);
    await menu!.choose(APPROVE);

    await expectMembers([YOU, 'Casey', 'Blake', 'Dana, Joined', 'Add Member']);
    expect(approvals(from)).toHaveLength(1);
    expect(chunks(from).length).toBeGreaterThanOrEqual(1);
    expect(await unsent()).toEqual([]);
    expect(alertsShown()).toEqual([]);
  });

  test('[SHARING-199.1] marks the member a phone was approved as', async () => {
    await startWithInvite();
    const { Casey } = await members('Brisbane');
    await asks({ memberId: Casey });
    await syncs();
    await showMembers('Brisbane');
    await expectMembers([`Dana, ${wantsToBe('Casey')}`, ...MEMBERS]);

    const menu = await tapMember(`Dana, ${wantsToBe('Casey')}`);
    await menu!.choose(APPROVE);

    await expectMembers([YOU, 'Casey, Joined', 'Blake', 'Add Member']);
  });
});

describe('SHARING-200.2', () => {
  test('[SHARING-200.2] says to connect when there is no network, and keeps the request', async () => {
    await inMembersWithDana();
    goOffline();

    const menu = await tapMember(DANA_ROW);
    await menu!.choose(APPROVE);

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([UNABLE_TO_APPROVE, OFFLINE]),
    );
    await expectMembers([DANA_ROW, ...MEMBERS]);
    expect(await unsent()).toEqual([]);
    goOnline();
  });

  test('[SHARING-200.2] says the request was answered when the API no longer has it, and lists again', async () => {
    const { brisbane } = await inMembersWithDana();
    apiAnswersDecision('approve', 404, { error: 'no-request' });
    withdraws(brisbane);

    const menu = await tapMember(DANA_ROW);
    await menu!.choose(APPROVE);

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([UNABLE_TO_APPROVE, ANSWERED]),
    );
    await expectMembers(MEMBERS);
  });

  test('[SHARING-200.2] says the group is full when it has its 20 member devices', async () => {
    const { brisbane } = await inMembersWithDana();
    memberDevicesOn(brisbane, 20);

    const menu = await tapMember(DANA_ROW);
    await menu!.choose(APPROVE);

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([UNABLE_TO_APPROVE, DEVICES_FULL]),
    );
    await expectMembers([DANA_ROW, ...MEMBERS]);
  });

  test('[SHARING-200.2] says why it cannot approve, and sends nothing, when the sync before it brings the reason', async () => {
    const { brisbane } = await startWithInvite();
    const { Casey } = await members('Brisbane');
    await asks({ memberId: Casey });
    await syncs();
    await showMembers('Brisbane');
    const row = `Dana, ${wantsToBe('Casey')}`;
    await expectMembers([row, ...MEMBERS]);
    const menu = await tapMember(row);
    otherPhoneUploads(brisbane, otherPhoneRepresents(Casey));
    const from = received().length;

    await menu!.choose(APPROVE);

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([
        UNABLE_TO_APPROVE,
        HAS_A_PHONE('Casey'),
      ]),
    );
    expect(chunks(from)).toEqual([]);
    expect(approvals(from)).toEqual([]);
    expect(requestsOn(brisbane)).toEqual([D]);
  });

  test('[SHARING-200.2] says the request was answered, and sends nothing, when the sync before it brings the news that the invite was revoked', async () => {
    const { brisbane } = await inMembersWithDana();
    const menu = await tapMember(DANA_ROW);
    // Another member's phone has revoked the invite; the API holds no request of it any more.
    otherPhoneUploads(brisbane, {
      version: 1,
      stamp: otherStamp(LATER + 1_000),
      type: 'invite',
      id: CODE_A,
      deleted: true,
    });
    withdraws(brisbane);
    const from = received().length;

    await menu!.choose(APPROVE);

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([UNABLE_TO_APPROVE, ANSWERED]),
    );
    expect(chunks(from)).toEqual([]);
    expect(approvals(from)).toEqual([]);
    await expectMembers(MEMBERS);
  });

  test('[SHARING-200.2] says something went wrong for an answer it cannot read', async () => {
    await inMembersWithDana();
    apiAnswersDecision('approve', 500, {});

    const menu = await tapMember(DANA_ROW);
    await menu!.choose(APPROVE);

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([UNABLE_TO_APPROVE, WENT_WRONG]),
    );
    await expectMembers([DANA_ROW, ...MEMBERS]);
  });
});

describe('SHARING-201.1', () => {
  test('[SHARING-201.1] rejects the request on the API when Decline is chosen, and writes nothing', async () => {
    const { brisbane } = await inMembersWithDana();
    const shown = requestHash(brisbane);
    const from = received().length;

    const menu = await tapMember(DANA_ROW);
    await menu!.choose(DECLINE);

    await expectMembers(MEMBERS);
    expect(
      rejections(from).map(({ path, body }) => [path, body.length]),
    ).toEqual([[`/groups/${brisbane}/requests/${D}?request=${shown}`, 0]]);
    expect(requestsOn(brisbane)).toEqual([]);
    expect(await unsent()).toEqual([]);
    expect(alertsShown()).toEqual([]);
  });

  test.each<[string, () => void, string]>([
    ['there is no network', () => goOffline(), OFFLINE],
    [
      'another member answered it',
      () => apiAnswersDecision('reject', 404, { error: 'no-request' }),
      ANSWERED,
    ],
    [
      'the API answers with an error',
      () => apiAnswersDecision('reject', 500, {}),
      WENT_WRONG,
    ],
  ])(
    '[SHARING-201.1] says why it could not decline when %s',
    async (_case, fail, message) => {
      await inMembersWithDana();
      fail();

      const menu = await tapMember(DANA_ROW);
      await menu!.choose(DECLINE);

      await waitFor(() =>
        expect(alertsShown().at(-1)).toEqual([UNABLE_TO_DECLINE, message]),
      );
      goOnline();
    },
  );
});

describe('SHARING-201.1', () => {
  test('[SHARING-201.1] declines the content its menu was opened for: a request replaced since stays, and is shown', async () => {
    const started = await startWithInvite();
    const { Casey } = await members('Brisbane');
    await asks({ memberId: Casey });
    await syncs();
    await showMembers('Brisbane');
    const row = `Dana, ${wantsToBe('Casey')}`;
    await expectMembers([row, ...MEMBERS]);
    const menu = await tapMember(row);
    await asks();

    await menu!.choose(DECLINE);

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([UNABLE_TO_DECLINE, ANSWERED]),
    );
    expect(requestsOn(started.brisbane)).toEqual([D]);
    await expectMembers([DANA_ROW, ...MEMBERS]);
  });
});

describe('SHARING-202.1', () => {
  test('[SHARING-202.1] shows Approving… on the row, and opens no menu for any request, while it approves', async () => {
    await startWithInvite();
    await asks();
    await asks({ name: 'Evan', deviceId: E, userId: EVAN_USER });
    await syncs();
    await showMembers('Brisbane');
    await expectMembers([DANA_ROW, `Evan, ${NEW_MEMBER}`, ...MEMBERS]);
    holdDecisions('approve');

    const menu = await tapMember(DANA_ROW);
    await menu!.choose(APPROVE);
    await waitFor(() => expect(membersShown()[0]).toBe(`Dana, ${APPROVING}`));

    expect(await tapMember(`Evan, ${NEW_MEMBER}`)).toBeUndefined();
    expect(await tapMember(`Dana, ${APPROVING}`)).toBeUndefined();

    await releaseDecisions();
    await expectMembers([
      `Evan, ${NEW_MEMBER}`,
      YOU,
      'Casey',
      'Blake',
      'Dana, Joined',
      'Add Member',
    ]);
  });

  test('[SHARING-202.1] shows Declining… on the row while it declines', async () => {
    await inMembersWithDana();
    holdDecisions('reject');

    const menu = await tapMember(DANA_ROW);
    await menu!.choose(DECLINE);

    await waitFor(() => expect(membersShown()[0]).toBe(`Dana, ${DECLINING}`));
    await releaseDecisions();
    await expectMembers(MEMBERS);
  });

  test('[SHARING-202.1] shows no alert for a result that comes once Members is closed', async () => {
    await inMembersWithDana();
    apiAnswersDecision('approve', 500, {});
    holdDecisions('approve');
    const menu = await tapMember(DANA_ROW);
    await menu!.choose(APPROVE);
    await waitFor(() => expect(approvals()).toHaveLength(1));

    await leaveMembers('Brisbane');
    await releaseDecisions();

    expect(alertsShown()).toEqual([]);
    await showMembers('Brisbane');
    await expectMembers([DANA_ROW, ...MEMBERS]);
  });
});

describe('SHARING-204.1', () => {
  test('[SHARING-204.1] gives an approval up after 60 seconds without an answer', async () => {
    await inMembersWithDana();
    holdDecisions('approve');
    const menu = await tapMember(DANA_ROW);
    await menu!.choose(APPROVE);
    await waitFor(() => expect(approvals()).toHaveLength(1));

    await secondsPass(50);
    expect(alertsShown()).toEqual([]);
    expect(membersShown()[0]).toBe(`Dana, ${APPROVING}`);
    await secondsPass(15);

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([UNABLE_TO_APPROVE, OFFLINE]),
    );
    await releaseDecisions();
    expect(alertsShown()).toHaveLength(1);
  });

  test('[SHARING-204.1] gives a list up after 60 seconds without an answer: Members sends a new one when it opens again, and says nothing', async () => {
    await startWithInvite();
    await asks();
    holdDecisions('list');
    const from = received().length;
    await showMembers('Brisbane');
    await waitFor(() => expect(lists(from)).toHaveLength(1));

    await secondsPass(65);
    // Whatever the open Members has listed since is counted from here.
    const sent = lists(from).length;
    await leaveMembers('Brisbane');
    await showMembers('Brisbane');

    await waitFor(() => expect(lists(from)).toHaveLength(sent + 1));
    expect(alertsShown()).toEqual([]);
    await releaseDecisions();
    await expectMembers([DANA_ROW, ...MEMBERS]);
  });

  test('[SHARING-204.1] gives a rejection up after 60 seconds without an answer', async () => {
    await inMembersWithDana();
    holdDecisions('reject');
    const menu = await tapMember(DANA_ROW);
    await menu!.choose(DECLINE);

    await secondsPass(65);

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([UNABLE_TO_DECLINE, OFFLINE]),
    );
    await releaseDecisions();
  });
});

describe('SHARING-288.1', () => {
  /**
   * Blake was removed from Brisbane, and a phone asks to join as a new member under this
   * name. Members is open; the row of the request is the first one.
   */
  async function someoneAsksAfterBlakeLeft(name = ' blake ') {
    const started = await startWithInvite();
    const { Blake } = await members('Brisbane');
    await showMembers('Brisbane');
    await removeMember('Blake');
    await asks({ name });
    await syncs();
    const row = `${name.trim()}, ${NEW_MEMBER}`;
    await waitFor(() => expect(membersShown()[0]).toBe(row));
    return { ...started, row, blake: Blake };
  }

  test('[SHARING-288.1] asks whether to add a former member back before it approves a new member with his name, and sends nothing yet', async () => {
    const { row } = await someoneAsksAfterBlakeLeft();
    const menu = await tapMember(row);
    const from = received().length;
    const shown = alertsShown().length;

    await menu!.choose(APPROVE);

    expect(alertsShown().slice(shown)).toEqual([addBackAlert('Blake')]);
    expect(lastAlertButtons()).toEqual(['Cancel', 'Add Back']);
    expect(chunks(from)).toEqual([]);
    expect(approvals(from)).toEqual([]);
  });

  test('[SHARING-288.1] approves once Add Back is pressed, and the phone joins as the former member, not as a second one', async () => {
    const { row, blake } = await someoneAsksAfterBlakeLeft();
    const menu = await tapMember(row);
    const from = received().length;
    const shown = alertsShown().length;
    await menu!.choose(APPROVE);
    expect(alertsShown().slice(shown)).toEqual([addBackAlert('Blake')]);

    await pressAlertButton('Add Back');

    await waitFor(() => expect(approvals(from)).toHaveLength(1));
    await waitFor(() => expect(membersShown()).toContain('Blake, Joined'));
    expect(membersShown().join('\n')).not.toMatch(/^blake/m);
    expect((await members('Brisbane')).Blake).toBe(blake);
    expect(Object.keys(await members('Brisbane')).sort()).toEqual([
      'Blake',
      'Casey',
      'Taylor',
    ]);
  });

  test('[SHARING-288.1] sends nothing, and keeps the request, when Cancel is pressed', async () => {
    const { row } = await someoneAsksAfterBlakeLeft();
    const menu = await tapMember(row);
    const from = received().length;
    const shown = alertsShown().length;
    await menu!.choose(APPROVE);
    expect(alertsShown().slice(shown)).toEqual([addBackAlert('Blake')]);

    await pressAlertButton('Cancel');

    expect(chunks(from)).toEqual([]);
    expect(approvals(from)).toEqual([]);
    expect(membersShown()[0]).toBe(row);
    expect(await tapMember(row)).toMatchObject({
      items: [APPROVE, DECLINE, CANCEL],
    });
  });

  test("[SHARING-288.1] approves a new member whose name is no former member's without asking", async () => {
    const { row } = await someoneAsksAfterBlakeLeft('Blake L');
    const menu = await tapMember(row);
    const from = received().length;
    const shown = alertsShown().length;

    await menu!.choose(APPROVE);

    await waitFor(() => expect(approvals(from)).toHaveLength(1));
    expect(alertsShown().slice(shown)).toEqual([]);
  });

  test("[SHARING-288.1] does not approve, and says the name is a member's, once another phone has added the former member back", async () => {
    const { row, blake, brisbane } = await someoneAsksAfterBlakeLeft();
    const menu = await tapMember(row);
    const from = received().length;
    const shown = alertsShown().length;
    await menu!.choose(APPROVE);
    expect(alertsShown().slice(shown)).toEqual([addBackAlert('Blake')]);
    otherPhoneUploads(
      brisbane,
      changed('member', blake, otherStamp(LATER + 9_000), { removed: false }),
    );

    await pressAlertButton('Add Back');

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([
        UNABLE_TO_APPROVE,
        SAME_NAME('Blake'),
      ]),
    );
    expect(approvals(from)).toEqual([]);
  });

  /** What the phone holds of Brisbane's members named `name`, former ones too: each ID and whether it is removed. */
  const namedInBrisbane = (name: string) =>
    (everything().group_members as string[])
      .map(
        (row) =>
          JSON.parse(row) as { id: string; name: string; removed: number },
      )
      .filter((member) => member.name === name)
      .map(({ id, removed }) => ({ id, removed: removed === 1 }));

  test('[SHARING-288.1] asks about the former member who was removed last, and adds that one back, when two former members have the name', async () => {
    const { row, blake, brisbane } = await someoneAsksAfterBlakeLeft();
    const second = 'b1a4e000-0000-4000-8000-00000000000b';
    // Another phone added a second Blake and removed him, after this phone removed the first.
    otherPhoneUploads(
      brisbane,
      created('member', second, otherStamp(LATER + 60_000), {
        name: 'Blake',
        removed: false,
      }),
      changed('member', second, otherStamp(LATER + 61_000), { removed: true }),
    );
    await syncs();
    await leaveMembers('Brisbane');
    await showMembers('Brisbane');
    await waitFor(() => expect(membersShown()[0]).toBe(row));
    const menu = await tapMember(row);
    const from = received().length;
    const shown = alertsShown().length;

    await menu!.choose(APPROVE);
    expect(alertsShown().slice(shown)).toEqual([addBackAlert('Blake')]);
    await pressAlertButton('Add Back');

    await waitFor(() => expect(approvals(from)).toHaveLength(1));
    await waitFor(() => expect(membersShown()).toContain('Blake, Joined'));
    const blakes = namedInBrisbane('Blake');
    expect(blakes).toHaveLength(2);
    expect(blakes).toContainEqual({ id: blake, removed: true });
    expect(blakes).toContainEqual({ id: second, removed: false });
  });

  test('[SHARING-288.1] approves a new member without asking when only the sync before the approval brings a former member with the name', async () => {
    const { row, brisbane } = await someoneAsksAfterBlakeLeft('Evan');
    const former = 'e0a40000-0000-4000-8000-00000000000e';
    const menu = await tapMember(row);
    const from = received().length;
    const shown = alertsShown().length;
    // The phone has not downloaded these yet: the approval's own sync brings them.
    otherPhoneUploads(
      brisbane,
      created('member', former, otherStamp(LATER + 60_000), {
        name: 'Evan',
        removed: false,
      }),
      changed('member', former, otherStamp(LATER + 61_000), { removed: true }),
    );

    await menu!.choose(APPROVE);

    await waitFor(() => expect(approvals(from)).toHaveLength(1));
    await waitFor(() => expect(membersShown()).toContain('Evan, Joined'));
    expect(alertsShown().slice(shown)).toEqual([]);
    const evans = namedInBrisbane('Evan');
    expect(evans).toHaveLength(2);
    expect(evans).toContainEqual({ id: former, removed: true });
    expect(evans.filter(({ removed }) => !removed)).toHaveLength(1);
  });
});

describe('SHARING-323.1', () => {
  test('[SHARING-323.1] writes its own roster entry too, before the others, when the roster has none for this phone yet', async () => {
    const { brisbane, ids } = await inMembersWithATakeover();
    const from = received().length;

    const menu = await tapMember(takeoverRow('Casey'));
    await menu!.choose(APPROVE);

    await waitFor(() => expect(takeovers(from)).toHaveLength(1));
    // This phone's entry, the new phone's, and the old phone's, which names nobody from now on.
    const sent = takeoverOf(takeovers(from)[0]);
    expect(sent.events).toHaveLength(3);
    expect(sent.remove).toEqual([OTHER_DEVICE]);
    expect(apiEventIds(brisbane).slice(-3)).toEqual(
      sent.events.map(({ id }) => id),
    );
    // Opened with the new key, once the phone has stored it: whose entry each is, in order.
    const events = await waitFor(async () => {
      const all = await Promise.all(
        sent.events.map((event) => openedByThisPhone(brisbane, 2, event)),
      );
      expect(all.every((each) => each !== undefined)).toBe(true);
      return all;
    });
    expect(events).toMatchObject([
      {
        type: 'device',
        id: await deviceId(),
        units: { member: { value: { memberId: ids.Taylor } } },
      },
      {
        type: 'device',
        id: D,
        units: { member: { value: { memberId: ids.Casey } } },
      },
      {
        type: 'device',
        id: OTHER_DEVICE,
        units: { member: { value: null, base: otherStamp(LATER + 1_000) } },
      },
    ]);
    expect(events[0]!.units.member).not.toHaveProperty('base');
    expect(events[1]!.units.member).not.toHaveProperty('base');
    await expectMembers([YOU, 'Casey, Joined', 'Blake', 'Add Member']);
  });
});

describe('SHARING-322.1', () => {
  test('[SHARING-322.1] [SHARING-323.1] removes every other phone that represents the member, and writes for each that it represents nobody', async () => {
    const { brisbane, ids } = await inMembersWithATakeover();
    // A second phone represents Casey too, as two approvals that crossed would leave it.
    const SECOND = '5e0a1b2c-3d4e-4f5a-8b6c-7d8e9f0a1b2c';
    otherPhoneUploads(
      brisbane,
      created('device' as never, SECOND, otherStamp(LATER + 4_000), {
        member: {
          memberId: ids.Casey,
          userId: USER_C,
          boxKey: someBoxKey(),
        },
      }),
    );
    await syncs();
    const from = received().length;

    const menu = await tapMember(takeoverRow('Casey'));
    await menu!.choose(APPROVE);

    await waitFor(() => expect(takeovers(from)).toHaveLength(1));
    const sent = takeoverOf(takeovers(from)[0]);
    expect([...sent.remove].sort()).toEqual([OTHER_DEVICE, SECOND].sort());
    expect(sent.boxes).toHaveLength(1);
    // This phone's own entry, the new phone's, and one for each of the two phones that leave.
    expect(sent.events).toHaveLength(4);
    expect(requestsOn(brisbane)).toEqual([]);
    const events = await waitFor(async () => {
      const all = await Promise.all(
        sent.events.map((event) => openedByThisPhone(brisbane, 2, event)),
      );
      expect(all.every((each) => each !== undefined)).toBe(true);
      return all;
    });
    const stamps: Record<string, unknown> = {
      [OTHER_DEVICE]: otherStamp(LATER + 1_000),
      [SECOND]: otherStamp(LATER + 4_000),
    };
    // The two phones that leave, from the smaller device ID, each with the version it had.
    expect(events.slice(2)).toMatchObject(
      [OTHER_DEVICE, SECOND].sort().map((id) => ({
        type: 'device',
        id,
        units: { member: { value: null, base: stamps[id] } },
      })),
    );
    expect(events.slice(0, 2)).toMatchObject([
      { type: 'device', id: await deviceId() },
      {
        type: 'device',
        id: D,
        units: { member: { value: { memberId: ids.Casey } } },
      },
    ]);
  });
});

describe('SHARING-326.1, a member who left while the menu was open', () => {
  test('[SHARING-326.1] [SHARING-194.2] says that the member is gone, and sends nothing, when the sync before a takeover brings that the member left and the invite is not revoked yet', async () => {
    const { brisbane, ids } = await inMembersWithATakeover();
    const menu = await tapMember(takeoverRow('Casey'));
    revokingFails(3);
    caseyLeaves(brisbane, ids.Casey);
    const from = received().length;

    await menu!.choose(APPROVE);

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([UNABLE_TO_APPROVE, NO_MEMBER]),
    );
    expect(chunks(from)).toEqual([]);
    expect(takeovers(from)).toEqual([]);
  });

  test('[SHARING-326.1] says that the request was answered, and sends nothing, when the sync before a takeover brings that the member left and the invite is revoked', async () => {
    const { brisbane, ids } = await inMembersWithATakeover();
    const menu = await tapMember(takeoverRow('Casey'));
    revokingWorks(brisbane, D);
    caseyLeaves(brisbane, ids.Casey);
    const from = received().length;

    await menu!.choose(APPROVE);

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([UNABLE_TO_APPROVE, ANSWERED]),
    );
    expect(chunks(from)).toEqual([]);
    expect(takeovers(from)).toEqual([]);
    await waitFor(() =>
      expect(linesIn(screenOf('Members'))).not.toContain('Requests'),
    );
  });
});

describe('SHARING-194.2, an invite that is due to be revoked', () => {
  test('[SHARING-194.2] does not approve a plain request once another phone has left and the invite is not revoked yet, and says that the invite is no longer valid', async () => {
    const { brisbane } = await inMembersWithDana();
    const { Casey } = await members('Brisbane');
    const menu = await tapMember(DANA_ROW);
    // Another member's phone was in the group and has left since: the invite is older than that.
    revokingFails(3);
    otherPhoneUploads(
      brisbane,
      otherPhoneRepresents(Casey),
      changed('device' as never, OTHER_DEVICE, otherStamp(LATER + 3_000), {
        member: null,
      }),
    );
    const from = received().length;

    await menu!.choose(APPROVE);

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([UNABLE_TO_APPROVE, INVITE_ENDING]),
    );
    expect(chunks(from)).toEqual([]);
    expect(approvals(from)).toEqual([]);
    expect(requestsOn(brisbane)).toEqual([D]);
  });

  test('[SHARING-194.2] offers no Approve for another request under the invite once a takeover has made a phone leave and the invite is not revoked yet', async () => {
    const { brisbane, ids } = await inMembersWithATakeover();
    // A second phone asks to take Casey over too.
    await asks({
      name: 'Evan',
      memberId: ids.Casey,
      takeover: true,
      deviceId: E,
      userId: EVAN_USER,
    });
    await syncs();
    await waitFor(() =>
      expect(membersShown()).toContain(`Evan, ${wantsToTakeOver('Casey')}`),
    );
    revokingFails(6);
    const from = received().length;
    const menu = await tapMember(takeoverRow('Casey'));

    await menu!.choose(APPROVE);

    await waitFor(() => expect(takeovers(from)).toHaveLength(1));
    await waitFor(() =>
      expect(membersShown()[0]).toBe(`Evan, ${wantsToTakeOver('Casey')}`),
    );
    const other = await tapMember(`Evan, ${wantsToTakeOver('Casey')}`);
    expect(other).toMatchObject({
      message: INVITE_ENDING,
      items: [DECLINE, CANCEL],
    });
    expect(takeovers(from)).toHaveLength(1);
    // The API still holds the other request: the invite is not revoked.
    expect(requestsOn(brisbane)).toEqual([E]);
  });
});

describe('SHARING-490.1', () => {
  test('[SHARING-490.1] [SHARING-194.2] offers no Approve for a request under the invite of a phone the roster does not name, on a phone it names, while the invite is not revoked', async () => {
    const { brisbane } = await startWithInvite();
    const { Taylor } = await members('Brisbane');
    revokingFails(3);
    // What a move leaves (SHARING-353.1): an entry for this phone, and none for the one
    // that made the invite.
    otherPhoneUploads(
      brisbane,
      created('device' as never, await deviceId(), otherStamp(LATER + 1_000), {
        member: {
          memberId: Taylor,
          userId: ownUserId(),
          boxKey: someBoxKey(),
        },
      }),
    );
    await asks();
    await syncs();
    await showMembers('Brisbane');
    await waitFor(() => expect(membersShown()[0]).toBe(DANA_ROW));

    const menu = await tapMember(DANA_ROW);

    expect(menu).toMatchObject({
      message: INVITE_ENDING,
      items: [DECLINE, CANCEL],
    });
    // The API still holds the request: the invite is not revoked.
    expect(requestsOn(brisbane)).toEqual([D]);
  });
});

describe('SHARING-326.1', () => {
  test('[SHARING-326.1] says that the phone is still catching up, and what to do, when a takeover is approved while its ledger waits for a snapshot', async () => {
    const { brisbane } = await inMembersWithATakeover();
    groupNeedsSnapshot(brisbane);
    const from = received().length;

    const menu = await tapMember(takeoverRow('Casey'));
    await menu!.choose(APPROVE);

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([
        UNABLE_TO_APPROVE,
        CATCHING_UP('Casey'),
      ]),
    );
    expect(chunks(from)).toEqual([]);
    expect(takeovers(from)).toEqual([]);
    expect(membersShown()[0]).toBe(takeoverRow('Casey'));
    expect(requestsOn(brisbane)).toEqual([D]);
  });

  test('[SHARING-326.1] gives a takeover up after 60 seconds without an answer, and shows Approving… until then', async () => {
    await inMembersWithATakeover();
    holdDecisions('takeover');
    const from = received().length;
    const menu = await tapMember(takeoverRow('Casey'));
    await menu!.choose(APPROVE);
    await waitFor(() => expect(takeovers(from)).toHaveLength(1));

    await secondsPass(50);
    expect(alertsShown()).toEqual([]);
    expect(membersShown()[0]).toBe(`Dana K., ${APPROVING}`);
    await secondsPass(15);

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([UNABLE_TO_APPROVE, OFFLINE]),
    );
    await releaseDecisions();
    expect(alertsShown()).toHaveLength(1);
  });

  test('[SHARING-326.1] says that the phone is still catching up, not that it has no network, when a takeover is approved offline while its ledger already waits for a snapshot', async () => {
    const { brisbane } = await inMembersWithATakeover();
    groupNeedsSnapshot(brisbane);
    // The phone learns that it waits for a snapshot.
    await syncs();
    goOffline();
    const from = received().length;

    const menu = await tapMember(takeoverRow('Casey'));
    await menu!.choose(APPROVE);

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([
        UNABLE_TO_APPROVE,
        CATCHING_UP('Casey'),
      ]),
    );
    goOnline();
    expect(chunks(from)).toEqual([]);
    expect(takeovers(from)).toEqual([]);
    expect(membersShown()[0]).toBe(takeoverRow('Casey'));
  });

  test('[SHARING-326.1] says to connect to the internet when a takeover is approved with no network', async () => {
    const { brisbane } = await inMembersWithATakeover();
    goOffline();

    const menu = await tapMember(takeoverRow('Casey'));
    await menu!.choose(APPROVE);

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([UNABLE_TO_APPROVE, OFFLINE]),
    );
    goOnline();
    expect(membersShown()[0]).toBe(takeoverRow('Casey'));
    expect(requestsOn(brisbane)).toEqual([D]);
    expect(await unsent()).toEqual([]);
  });

  test('[SHARING-326.1] says that the request was answered when the API holds it no more, and lists the requests again', async () => {
    const { brisbane } = await inMembersWithATakeover();
    const menu = await tapMember(takeoverRow('Casey'));
    withdraws(brisbane);

    await menu!.choose(APPROVE);

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([UNABLE_TO_APPROVE, ANSWERED]),
    );
    await expectMembers([YOU, 'Casey, Joined', 'Blake', 'Add Member']);
  });

  test('[SHARING-326.1] says that something went wrong when the API answers a takeover with an error of its own', async () => {
    const { brisbane } = await inMembersWithATakeover();
    apiAnswersDecision('takeover', 500, {});
    const from = received().length;

    const menu = await tapMember(takeoverRow('Casey'));
    await menu!.choose(APPROVE);

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([UNABLE_TO_APPROVE, WENT_WRONG]),
    );
    expect(takeovers(from)).toHaveLength(1);
    expect(membersShown()[0]).toBe(takeoverRow('Casey'));
    expect(requestsOn(brisbane)).toEqual([D]);
  });
});

test('[SHELL-160.1] [SHELL-161.1] draws Requests and Notifications on Members, and Requests on Invite, as section headings', async () => {
  const look = await iosLook();
  await inMembersWithDana();
  const onMembers = headingsDrawn(
    screenOf('Members'),
    ['Requests', 'Notifications'],
    look,
  );

  await pressInvite();

  expect({
    onMembers,
    onInvite: headingsDrawn(inviteScreen(), ['Requests'], look),
  }).toEqual({
    onMembers: inLook(['Requests', 'Notifications'], look),
    onInvite: inLook(['Requests'], look),
  });
});
