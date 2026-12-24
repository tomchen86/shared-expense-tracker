import { Buffer } from 'node:buffer';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { ActionSheetIOS, Alert } from 'react-native';
import { decrypt } from '@shared-expense/domain/crypto';
import {
  addMember,
  alertsShown,
  expectClosed,
  expectMembers,
  goBackFrom,
  isOpen,
  lastAlertButtonStyles,
  membersButton,
  membersShown,
  pressAlertButton,
  removeMember,
  tapMember,
  textsOn,
} from './group-details-app';
import {
  expectInviteClosed,
  pressInvite,
  shownLink,
} from './sharing-invite-app';
import { BRISBANE_LINK } from './sharing-join-app';
import { holdTransactions } from './ledger-expense-list-app';
import { recordRepayment } from './ledger-repayment-app';
import {
  goOffline,
  mistakes,
  removeWorld,
  resetWorld,
  secureStoreEntries,
} from './sharing-app';
import {
  APPROVE,
  CODE_A,
  D,
  DECLINE,
  E,
  EVAN_USER,
  NEW_MEMBER,
  OFFLINE,
  WENT_WRONG,
  approvals,
  asks,
  rejections,
  startDecisionApi,
  startWithInvite,
  syncs,
} from './sharing-decision-app';
import {
  DANA_MEMBER,
  KEEPS_A_COPY,
  LEAVE,
  LEAVE_GROUP,
  LEAVING,
  LEFT_BANNER,
  NO_OTHER_PHONE,
  REMOVE,
  REMOVE_FROM_GROUP,
  REMOVING,
  UNABLE_TO_LEAVE,
  UNABLE_TO_REMOVE,
  apiAnswersRemoval,
  danaJoined,
  holdRemovals,
  keyQuestions,
  leaves,
  releaseRemovals,
  removeMessage,
  removeTitle,
  represents,
  revocations,
  rotations,
  startRemovalApi,
  type SentRotation,
} from './sharing-removal-app';
import { settle } from './shell-appearance-app';
import {
  LATER,
  YOU,
  appDatabase,
  changed,
  eachTestGetsAPhone,
  everything,
  groupId,
  groupNamed,
  leaveMembers,
  members,
  receive,
  showMembers,
  unsent,
} from './sync-app';
import {
  apiDropsThisPhone,
  apiEventIds,
  deviceId,
  download,
  eventRequests,
  groupIsFull,
  groupNeedsRotation,
  lunchCreated,
  mark,
  otherPhoneUploads,
  otherPhoneUploadsUnderEpoch2,
  otherStamp,
  startEventApi,
  startSynced,
} from './sync-screens-app';

/** User IDs another phone's roster entry represents: lowercase version-4 UUIDs (SYNC-467.1). */
const USER_E = 'a5e70000-0000-4000-8000-00000000000e';
const USER_F = 'a5e70000-0000-4000-8000-00000000000f';

// Runs on iOS. Each test starts the whole app with Taylor saved as your name and Brisbane's
// members Taylor, Casey and Blake, a shared ledger that syncs (sync-screens-app). Dana has
// joined from a phone of her own: the app has applied her member and her phone's roster
// entry. The tests remove her, or leave, through Members, against the API of
// sharing-removal-app (ADR-0041).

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

eachTestGetsAPhone('sharing-removal-');

beforeEach(() => {
  resetWorld();
  startEventApi();
  startDecisionApi();
  startRemovalApi();
});

afterEach(async () => {
  const wrong = mistakes();
  await removeWorld();
  expect(wrong).toEqual([]);
});

const DANA_ROW = 'Dana, Joined';
/** The alert of a change to a read-only copy's members (SYNC-460.1). */
const NO_MEMBER_CHANGE = [
  'Read-only Copy',
  "This group is a read-only copy. Its members can't be changed.",
];
const WITH_DANA = [YOU, 'Casey', 'Blake', DANA_ROW, 'Add Member'];
const WITHOUT_DANA = [YOU, 'Casey', 'Blake', 'Add Member'];

/** Dana has joined, and Brisbane's Members is open and lists her. */
async function inMembersWithDana() {
  await startSynced();
  const brisbane = await danaJoined();
  await showMembers('Brisbane');
  await expectMembers(WITH_DANA);
  return { brisbane, device: await deviceId() };
}

const EVAN_ROW = `Evan, ${NEW_MEMBER}`;

/** Dana has joined, Evan asks to join, and Brisbane's Members is open and shows both. */
async function inMembersWithDanaAndARequest() {
  await startWithInvite();
  await danaJoined();
  await asks({ name: 'Evan', deviceId: E, userId: EVAN_USER });
  await syncs();
  await showMembers('Brisbane');
  await expectMembers([EVAN_ROW, ...WITH_DANA]);
}

/** How many menus with this title have popped up. */
const menusOf = (title: string) =>
  jest
    .mocked(ActionSheetIOS.showActionSheetWithOptions)
    .mock.calls.filter(([options]) => options.title === title).length;

/** Chooses Remove from Group in Dana's menu: the confirmation is up. */
async function askToRemoveDana() {
  const menu = await tapMember(DANA_ROW);
  await menu!.choose(REMOVE_FROM_GROUP);
}

/** Chooses Leave Group in your own menu: the confirmation is up. */
async function askToLeave() {
  const menu = await tapMember(YOU);
  await menu!.choose(LEAVE_GROUP);
}

/** Lets `seconds` pass on the phone's clock, with the app at work. */
const secondsPass = (seconds: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(seconds * 1_000);
  });

const keyEntries = (group: string) =>
  secureStoreEntries()
    .map(({ key }) => key)
    .filter((key) => key.startsWith(`group-key.${group}.`))
    .sort();

describe('GROUPS-150.1', () => {
  test('[GROUPS-150.1] [GROUPS-26.2] asks before it removes a member another phone represents, and has sent nothing yet', async () => {
    await inMembersWithDana();
    const from = mark();
    const before = alertsShown().length;

    await askToRemoveDana();

    expect(alertsShown().slice(before)).toEqual([
      [removeTitle('Dana'), removeMessage('Dana')],
    ]);
    expect(lastAlertButtonStyles()).toEqual([
      ['Cancel', 'cancel'],
      [REMOVE, 'destructive'],
    ]);
    // Nothing of the removal: opening Members may still be asking the API something else.
    expect(rotations(from)).toEqual([]);
    expect(leaves(from)).toEqual([]);
    await expectMembers(WITH_DANA);
  });

  test('[GROUPS-150.1] removes nobody and sends nothing when Cancel is pressed', async () => {
    await inMembersWithDana();
    const from = mark();
    await askToRemoveDana();
    expect(alertsShown().at(-1)).toEqual([
      removeTitle('Dana'),
      removeMessage('Dana'),
    ]);

    await pressAlertButton('Cancel');

    await expectMembers(WITH_DANA);
    expect(rotations(from)).toEqual([]);
  });
});

describe('GROUPS-26.2', () => {
  test('[GROUPS-26.2] removes a member no phone represents at once, with no question and no request', async () => {
    await inMembersWithDana();
    const from = mark();
    const before = alertsShown().length;

    const menu = await tapMember('Blake');
    await menu!.choose(REMOVE_FROM_GROUP);

    await expectMembers([YOU, 'Casey', DANA_ROW, 'Add Member']);
    expect(alertsShown().slice(before)).toEqual([]);
    expect(rotations(from)).toEqual([]);
  });
});

describe('SHARING-270.2', () => {
  test('[SHARING-270.2] syncs, then sends one rotation that removes the member’s phone and boxes the key for this phone', async () => {
    const { brisbane, device } = await inMembersWithDana();
    await askToRemoveDana();
    const from = mark();

    await pressAlertButton(REMOVE);

    await waitFor(() => expect(rotations(from)).toHaveLength(1));
    expect(eventRequests(from)[0]).toBe(download(brisbane, 0));
    const [rotation] = rotations(from);
    expect(rotation.epoch).toBe(2);
    expect(rotation.remove).toEqual([D]);
    expect(rotation.boxes.map(({ deviceId: to }) => to)).toEqual([device]);
    expect(rotation.senderKey).toMatch(/^[0-9a-f]{64}$/);
  });

  test('[SHARING-270.2] changes nothing on the phone before the API has answered', async () => {
    const { brisbane } = await inMembersWithDana();
    await askToRemoveDana();
    const from = mark();
    holdRemovals('rotation');

    await pressAlertButton(REMOVE);
    await waitFor(() => expect(rotations(from)).toHaveLength(1));

    expect(
      (await groupNamed('Brisbane')).members.map(({ name }) => name),
    ).toEqual(['Taylor', 'Casey', 'Blake', 'Dana']);
    expect(await unsent()).toEqual([]);
    expect(keyEntries(brisbane)).toEqual([`group-key.${brisbane}.1`]);
    await releaseRemovals();
  });

  test('[SHARING-270.2] removes every phone that represents the member, and boxes the key for a phone that represents another', async () => {
    const { device } = await inMembersWithDana();
    const { Casey } = await members('Brisbane');
    const other = 'c0ffee00-0000-4000-8000-00000000000e';
    const third = 'c0ffee00-0000-4000-8000-00000000000f';
    await receive(
      await groupId('Brisbane'),
      represents(other, DANA_MEMBER, USER_E, LATER + 3_000),
      represents(third, Casey, USER_F, LATER + 4_000),
    );
    await askToRemoveDana();
    const from = mark();

    await pressAlertButton(REMOVE);

    await waitFor(() => expect(rotations(from)).toHaveLength(1));
    const [rotation] = rotations(from);
    expect([...rotation.remove].sort()).toEqual([D, other].sort());
    expect(rotation.boxes.map(({ deviceId: to }) => to).sort()).toEqual(
      [device, third].sort(),
    );
  });

  test('[SHARING-270.2] asks, and removes the phone, when its roster entry carries your own user ID', async () => {
    const { brisbane } = await inMembersWithDana();
    const { userId } = JSON.parse(
      (everything().local_identity as string[])[0],
    ) as { userId: string };
    expect(userId).toMatch(/^[0-9a-f-]{36}$/);
    await receive(brisbane, represents(D, DANA_MEMBER, userId, LATER + 3_000));
    await leaveMembers('Brisbane');
    await showMembers('Brisbane');
    const before = alertsShown().length;
    const from = mark();

    const menu = await tapMember(
      membersShown().find((row) => row.startsWith('Dana'))!,
    );
    await menu!.choose(REMOVE_FROM_GROUP);

    expect(alertsShown().slice(before)).toEqual([
      [removeTitle('Dana'), removeMessage('Dana')],
    ]);
    expect(rotations(from)).toEqual([]);

    await pressAlertButton(REMOVE);

    await waitFor(() => expect(rotations(from)).toHaveLength(1));
    expect(rotations(from)[0].remove).toEqual([D]);
  });
});

describe('SHARING-270.2: a group that is a read-only copy by then', () => {
  /** The names of Brisbane's members, as the phone stores them. */
  const brisbaneMembers = async () =>
    (await groupNamed('Brisbane')).members.map(({ name }) => name);

  test('[SHARING-270.2] sends no rotation once the sync before it made the group a read-only copy: it says the members of a read-only copy cannot change, and keeps Dana', async () => {
    const { brisbane } = await inMembersWithDana();
    await askToRemoveDana();
    const from = mark();
    const before = alertsShown().length;
    apiDropsThisPhone(brisbane);

    await pressAlertButton(REMOVE);

    await waitFor(() =>
      expect(alertsShown().slice(before)).toEqual([NO_MEMBER_CHANGE]),
    );
    expect(eventRequests(from)[0]).toBe(download(brisbane, 0));
    expect(rotations(from)).toEqual([]);
    expect(await brisbaneMembers()).toEqual([
      'Taylor',
      'Casey',
      'Blake',
      'Dana',
    ]);
    expect(await unsent()).toEqual([]);
  });

  test.each(['left', 'lapsed', 'not-a-member'])(
    '[SHARING-270.2] sends no rotation when the group became a read-only copy (%s) while the confirmation was up: it says the members of a read-only copy cannot change, and keeps Dana',
    async (reason) => {
      const { brisbane } = await inMembersWithDana();
      await askToRemoveDana();
      const from = mark();
      const before = alertsShown().length;
      // Under Members, which nothing tells to read again.
      await appDatabase().run(
        'UPDATE sync_groups SET readOnly = ? WHERE groupId = ?',
        [reason, brisbane],
      );

      await pressAlertButton(REMOVE);

      await waitFor(() =>
        expect(alertsShown().slice(before)).toEqual([NO_MEMBER_CHANGE]),
      );
      expect(rotations(from)).toEqual([]);
      expect(await brisbaneMembers()).toEqual([
        'Taylor',
        'Casey',
        'Blake',
        'Dana',
      ]);
      expect(await unsent()).toEqual([]);
    },
  );
});

describe('SHARING-271.1', () => {
  const bytes = (hex: string) => new Uint8Array(Buffer.from(hex, 'hex'));

  /**
   * What the events of a rotation that `device` sent hold, in order: each opened with the
   * group key the phone saved for the rotation's key epoch.
   */
  async function eventsIn(
    group: string,
    device: string,
    { epoch, events }: SentRotation,
  ) {
    const entry = `group-key.${group}.${epoch}`;
    await waitFor(() => expect(keyEntries(group)).toContain(entry));
    const key = secureStoreEntries().find((each) => each.key === entry)!.value;
    return events.map(({ id, content }) => {
      const opened = decrypt({
        key: bytes(key),
        ciphertext: bytes(content),
        associatedData: new Uint8Array(
          Buffer.from(
            ['shared-expense/event/v1', group, id, device, epoch].join('\n'),
            'utf8',
          ),
        ),
      });
      if (!opened.ok) throw new Error('An event of the rotation does not open');
      return JSON.parse(Buffer.from(opened.plaintext).toString('utf8')) as {
        type: string;
        id: string;
        units: Record<string, { value: unknown }>;
      };
    });
  }

  test('[SHARING-271.1] writes only the roster event of a phone that left while another phone still represents its member', async () => {
    const { brisbane, device } = await inMembersWithDana();
    const other = 'c0ffee00-0000-4000-8000-00000000000e';
    await receive(
      brisbane,
      represents(other, DANA_MEMBER, USER_E, LATER + 3_000),
    );
    // Dana's phone D has left: the API's member devices are this phone and her other one.
    groupNeedsRotation(brisbane, [device, other]);
    const from = mark();

    await syncs();

    await waitFor(() => expect(rotations(from)).toHaveLength(1));
    const [rotation] = rotations(from);
    expect(rotation.remove).toEqual([]);
    expect(rotation.boxes.map(({ deviceId: to }) => to).sort()).toEqual(
      [device, other].sort(),
    );
    const sent = await eventsIn(brisbane, device, rotation);
    expect(sent.map(({ type, id }) => [type, id])).toEqual([['device', D]]);
    expect(sent[0].units).toMatchObject({ member: { value: null } });
    await expectMembers(WITH_DANA);
  });

  test('[SHARING-271.1] writes no member event for a member another phone has marked as removed already', async () => {
    const { brisbane, device } = await inMembersWithDana();
    // Her phone represents her still, so she is a member all the same (SYNC-36.4).
    await receive(
      brisbane,
      changed('member', DANA_MEMBER, otherStamp(LATER + 3_000), {
        removed: true,
      }),
    );
    await expectMembers(WITH_DANA);
    await askToRemoveDana();
    const from = mark();

    await pressAlertButton(REMOVE);

    await waitFor(() => expect(rotations(from)).toHaveLength(1));
    const [rotation] = rotations(from);
    expect(rotation.remove).toEqual([D]);
    const sent = await eventsIn(brisbane, device, rotation);
    expect(sent.map(({ type, id }) => [type, id])).toEqual([['device', D]]);
    await expectMembers(WITHOUT_DANA);
  });
});

describe('GROUPS-151.2', () => {
  test('[GROUPS-151.2] shows Removing… on the member’s row and locks Members until the removal has ended', async () => {
    await inMembersWithDana();
    await askToRemoveDana();
    const from = mark();
    holdRemovals('rotation');

    await pressAlertButton(REMOVE);
    await waitFor(() => expect(rotations(from)).toHaveLength(1));

    await expectMembers([
      YOU,
      'Casey',
      'Blake',
      `Dana, ${REMOVING}`,
      'Add Member',
    ]);
    expect(await tapMember('Casey')).toBeUndefined();

    await releaseRemovals();
    await expectMembers(WITHOUT_DANA);
    expect(await tapMember('Casey')).toBeDefined();
  });

  test('[GROUPS-151.2] shows Leaving… on your row and locks Members until the leave has ended', async () => {
    await inMembersWithDana();
    await askToLeave();
    const from = mark();
    holdRemovals('leave');

    await pressAlertButton(LEAVE);
    await waitFor(() => expect(leaves(from)).toHaveLength(1));

    expect(membersShown()).toContain(`${YOU}, ${LEAVING}`);
    expect(await tapMember('Casey')).toBeUndefined();
    await releaseRemovals();
  });

  test('[GROUPS-151.2] shows the member as before, and unlocks Members, when the removal did not go through', async () => {
    await inMembersWithDana();
    await askToRemoveDana();
    apiAnswersRemoval('rotation', 500, {});

    await pressAlertButton(REMOVE);

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([UNABLE_TO_REMOVE, WENT_WRONG]),
    );
    await expectMembers(WITH_DANA);
    expect(await tapMember('Casey')).toBeDefined();
  });

  test('[GROUPS-151.2] [GROUPS-27.3] opens no menu for a request to join while a removal waits for its answer, and opens one again after it', async () => {
    await inMembersWithDanaAndARequest();
    await askToRemoveDana();
    const from = mark();
    // Refused, so that the invite is not revoked and Evan's request stays.
    apiAnswersRemoval('rotation', 500, {});
    holdRemovals('rotation');
    await pressAlertButton(REMOVE);
    await waitFor(() => expect(rotations(from)).toHaveLength(1));

    expect(await tapMember(EVAN_ROW)).toBeUndefined();

    await releaseRemovals();
    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([UNABLE_TO_REMOVE, WENT_WRONG]),
    );
    await expectMembers([EVAN_ROW, ...WITH_DANA]);
    expect(menusOf('Evan')).toBe(0);
    expect(await tapMember(EVAN_ROW)).toMatchObject({ title: 'Evan' });
  });

  test('[GROUPS-151.2] [GROUPS-27.3] opens no menu for a request to join while a leave waits for its answer, and opens one again after it', async () => {
    await inMembersWithDanaAndARequest();
    await askToLeave();
    const from = mark();
    // Refused, so that the phone is still on Members afterwards.
    apiAnswersRemoval('leave', 500, {});
    holdRemovals('leave');
    await pressAlertButton(LEAVE);
    await waitFor(() => expect(leaves(from)).toHaveLength(1));

    expect(await tapMember(EVAN_ROW)).toBeUndefined();

    await releaseRemovals();
    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([UNABLE_TO_LEAVE, WENT_WRONG]),
    );
    await expectMembers([EVAN_ROW, ...WITH_DANA]);
    expect(menusOf('Evan')).toBe(0);
    expect(await tapMember(EVAN_ROW)).toMatchObject({ title: 'Evan' });
  });
});

describe('GROUPS-133.2', () => {
  test('[GROUPS-133.2] opens no menu when Members is locked by the time the phone has read its data', async () => {
    await inMembersWithDanaAndARequest();
    const from = mark();
    apiAnswersRemoval('rotation', 500, {});
    holdRemovals('rotation');
    const reads = holdTransactions();

    await fireEvent.press(membersButton(EVAN_ROW));
    await askToRemoveDana();
    await pressAlertButton(REMOVE);
    await expectMembers([
      EVAN_ROW,
      YOU,
      'Casey',
      'Blake',
      `Dana, ${REMOVING}`,
      'Add Member',
    ]);
    await reads.release();
    // The removal has read what it needs too, and now waits for the API.
    await waitFor(() => expect(rotations(from)).toHaveLength(1));
    await settle();

    expect(menusOf('Evan')).toBe(0);
    await releaseRemovals();
    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([UNABLE_TO_REMOVE, WENT_WRONG]),
    );
    await expectMembers([EVAN_ROW, ...WITH_DANA]);
    expect(menusOf('Evan')).toBe(0);
    // The control: the tap that opened nothing does not keep the next one from it.
    expect(await tapMember(EVAN_ROW)).toMatchObject({ title: 'Evan' });
  });

  /** Leaves Brisbane, which the API will refuse, and holds its answer: Members is locked. */
  async function leaveWaits() {
    await askToLeave();
    const from = mark();
    apiAnswersRemoval('leave', 500, {});
    holdRemovals('leave');
    await pressAlertButton(LEAVE);
    await waitFor(() => expect(leaves(from)).toHaveLength(1));
    return { from, alertsBefore: alertsShown().length };
  }

  const answersTo = (from: number) => [...approvals(from), ...rejections(from)];

  /** The leave fails, and nothing but that is said; the request is as it was. */
  async function leaveFails(alertsBefore: number) {
    await releaseRemovals();
    await waitFor(() =>
      expect(alertsShown().slice(alertsBefore)).toEqual([
        [UNABLE_TO_LEAVE, WENT_WRONG],
      ]),
    );
    await settle();
    expect(membersShown()).toContain(EVAN_ROW);
  }

  // The app asks whether to leave once it has read the amounts. A request's menu can open
  // before that, and is then still open under the question.
  test.each([APPROVE, DECLINE])(
    '[GROUPS-133.2] does not answer a request when %s is chosen, while Members is locked, in a menu that was open before, and answers it after the lock',
    async (choice) => {
      await inMembersWithDanaAndARequest();
      const menu = await tapMember(EVAN_ROW);
      const { from, alertsBefore } = await leaveWaits();

      await menu!.choose(choice);
      await settle();

      expect(answersTo(from)).toEqual([]);
      await leaveFails(alertsBefore);
      expect(answersTo(from)).toEqual([]);
      const again = await tapMember(EVAN_ROW);
      expect(again).toMatchObject({ title: 'Evan' });
      await again!.choose(choice);
      await waitFor(() => expect(answersTo(from)).toHaveLength(1));
    },
  );

  /** After the lock, a request with a former member's name asks as usual. */
  async function approveAsksAgain() {
    const again = await tapMember(EVAN_ROW);
    expect(again).toMatchObject({ title: 'Evan' });
    const before = alertsShown().length;
    await again!.choose(APPROVE);
    expect(
      alertsShown()
        .slice(before)
        .map(([title]) => title),
    ).toEqual(['Add Evan Back?']);
  }

  test('[GROUPS-133.2] [SHARING-288.1] does not ask whether to add a former member back when Approve is chosen, while Members is locked, in a menu that was open before', async () => {
    await inMembersWithDanaAndARequest();
    await addMember('Evan');
    await removeMember('Evan');
    await expectMembers([EVAN_ROW, ...WITH_DANA]);
    const menu = await tapMember(EVAN_ROW);
    const { from, alertsBefore } = await leaveWaits();

    await menu!.choose(APPROVE);
    await settle();

    expect(alertsShown().slice(alertsBefore)).toEqual([]);
    expect(answersTo(from)).toEqual([]);
    await leaveFails(alertsBefore);
    expect(answersTo(from)).toEqual([]);
    await approveAsksAgain();
  });

  test('[GROUPS-133.2] [SHARING-288.1] does not approve a request when Add Back is pressed, while Members is locked, in an alert that was open before', async () => {
    await inMembersWithDanaAndARequest();
    await addMember('Evan');
    await removeMember('Evan');
    await expectMembers([EVAN_ROW, ...WITH_DANA]);
    await (await tapMember(EVAN_ROW))!.choose(APPROVE);
    expect(alertsShown().at(-1)![0]).toBe('Add Evan Back?');
    const addBack = jest
      .mocked(Alert.alert)
      .mock.lastCall![2]!.find(({ text }) => text === 'Add Back')!;
    const { from, alertsBefore } = await leaveWaits();

    await act(async () => addBack.onPress!());
    await settle();

    expect(answersTo(from)).toEqual([]);
    await leaveFails(alertsBefore);
    expect(answersTo(from)).toEqual([]);
    await approveAsksAgain();
  });
});

describe('SHARING-273.1', () => {
  test('[SHARING-273.1] saves the new key and lists the member no more once the API has rotated', async () => {
    const { brisbane } = await inMembersWithDana();
    await askToRemoveDana();
    const before = alertsShown().length;

    await pressAlertButton(REMOVE);

    await expectMembers(WITHOUT_DANA);
    expect(keyEntries(brisbane)).toEqual([
      `group-key.${brisbane}.1`,
      `group-key.${brisbane}.2`,
    ]);
    expect(
      (await groupNamed('Brisbane')).members.map(({ name }) => name),
    ).toEqual(['Taylor', 'Casey', 'Blake']);
    expect(Object.keys(await members('Brisbane'))).toContain('Dana');
    expect(await unsent()).toEqual([]);
    expect(alertsShown().slice(before)).toEqual([]);
  });
});

describe('SHARING-274.2', () => {
  test('[SHARING-274.2] says to connect when there is no network, and keeps the member', async () => {
    await inMembersWithDana();
    await askToRemoveDana();
    goOffline();

    await pressAlertButton(REMOVE);

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([UNABLE_TO_REMOVE, OFFLINE]),
    );
    await expectMembers(WITH_DANA);
    expect(await unsent()).toEqual([]);
  });

  test('[SHARING-274.2] prepares the rotation again from the member devices the API lists, and removes nobody when the phone has left already', async () => {
    const { device } = await inMembersWithDana();
    await askToRemoveDana();
    const from = mark();
    apiAnswersRemoval('rotation', 409, { error: 'devices', devices: [device] });
    const before = alertsShown().length;

    await pressAlertButton(REMOVE);

    await waitFor(() => expect(rotations(from)).toHaveLength(2));
    const [, second] = rotations(from);
    expect(second.remove).toEqual([]);
    expect(second.boxes.map(({ deviceId: to }) => to)).toEqual([device]);
    expect(second.events).toHaveLength(2);
    await expectMembers(WITHOUT_DANA);
    expect(alertsShown().slice(before)).toEqual([]);
  });

  test.each([
    ['its member devices', 'devices'],
    ['its key epoch', 'epoch'],
  ])(
    '[SHARING-274.2] sends no second rotation once the sync before it made the group a read-only copy, after a refusal for %s: it says the members of a read-only copy cannot change, and keeps Dana',
    async (_, refusal) => {
      const { brisbane, device } = await inMembersWithDana();
      await askToRemoveDana();
      const from = mark();
      holdRemovals('rotation');
      apiAnswersRemoval(
        'rotation',
        409,
        refusal === 'devices'
          ? { error: 'devices', devices: [device, D].sort() }
          : { error: 'epoch', epoch: 2 },
      );
      const before = alertsShown().length;

      await pressAlertButton(REMOVE);
      await waitFor(() => expect(rotations(from)).toHaveLength(1));
      apiDropsThisPhone(brisbane);
      await releaseRemovals();

      await waitFor(() =>
        expect(alertsShown().slice(before)).toEqual([NO_MEMBER_CHANGE]),
      );
      expect(rotations(from)).toHaveLength(1);
      expect(
        (await groupNamed('Brisbane')).members.map(({ name }) => name),
      ).toEqual(['Taylor', 'Casey', 'Blake', 'Dana']);
    },
  );

  test('[SHARING-274.2] gives up after three rotations the API refuses for its member devices', async () => {
    const { device } = await inMembersWithDana();
    await askToRemoveDana();
    const from = mark();
    for (let each = 0; each < 3; each += 1) {
      apiAnswersRemoval('rotation', 409, {
        error: 'devices',
        devices: [device, D].sort(),
      });
    }

    await pressAlertButton(REMOVE);

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([UNABLE_TO_REMOVE, WENT_WRONG]),
    );
    expect(rotations(from)).toHaveLength(3);
    await expectMembers(WITH_DANA);
  });

  test('[SHARING-274.2] sends no second rotation, and says something went wrong, when the API lists a phone the roster has no entry for after the sync', async () => {
    const { brisbane, device } = await inMembersWithDana();
    await askToRemoveDana();
    const from = mark();
    apiAnswersRemoval('rotation', 409, {
      error: 'devices',
      devices: [device, D, 'c0ffee00-0000-4000-8000-0000000000ff'].sort(),
    });
    const before = alertsShown().length;

    await pressAlertButton(REMOVE);

    await waitFor(() =>
      expect(alertsShown().slice(before)).toEqual([
        [UNABLE_TO_REMOVE, WENT_WRONG],
      ]),
    );
    expect(rotations(from)).toHaveLength(1);
    // It synced after the refusal, and its roster still had no entry for that phone.
    const sent = eventRequests(from).map((line) => line.split('?')[0]);
    const rotation = sent.indexOf(`POST /groups/${brisbane}/rotation`);
    expect(sent.indexOf(`GET /groups/${brisbane}/events`, rotation)).toBe(
      rotation + 1,
    );
    await expectMembers(WITH_DANA);
  });

  test('[SHARING-274.2] takes the removal for done when the API says no rotation is needed', async () => {
    await inMembersWithDana();
    await askToRemoveDana();
    const from = mark();
    apiAnswersRemoval('rotation', 409, { error: 'rotation-not-needed' });
    const before = alertsShown().length;

    await pressAlertButton(REMOVE);

    await waitFor(() => expect(eventRequests(from).length).toBeGreaterThan(1));
    expect(rotations(from)).toHaveLength(1);
    expect(alertsShown().slice(before)).toEqual([]);
  });

  test.each([
    ['a full group', 413, { error: 'group-full' }],
    ['an answer it cannot read', 500, {}],
  ])(
    '[SHARING-274.2] says something went wrong for %s, and saves no new key',
    async (_, status, body) => {
      const { brisbane } = await inMembersWithDana();
      await askToRemoveDana();
      apiAnswersRemoval('rotation', status, body);

      await pressAlertButton(REMOVE);

      await waitFor(() =>
        expect(alertsShown().at(-1)).toEqual([UNABLE_TO_REMOVE, WENT_WRONG]),
      );
      await expectMembers(WITH_DANA);
      expect(keyEntries(brisbane)).toEqual([`group-key.${brisbane}.1`]);
    },
  );
});

describe('SHARING-275.2', () => {
  test('[SHARING-275.2] rotates for the group when the API says it needs a rotation, and writes down who left', async () => {
    const { brisbane, device } = await inMembersWithDana();
    groupNeedsRotation(brisbane, [device]);
    const from = mark();
    const before = alertsShown().length;

    await syncs();

    await waitFor(() => expect(rotations(from)).toHaveLength(1));
    const [rotation] = rotations(from);
    expect(rotation.epoch).toBe(2);
    expect(rotation.remove).toEqual([]);
    expect(rotation.boxes.map(({ deviceId: to }) => to)).toEqual([device]);
    expect(rotation.events).toHaveLength(2);
    await expectMembers(WITHOUT_DANA);
    expect(keyEntries(brisbane)).toContain(`group-key.${brisbane}.2`);
    expect(alertsShown().slice(before)).toEqual([]);
  });

  test('[SHARING-275.2] sends no rotation when the API lists a device the phone’s roster does not name', async () => {
    const { brisbane, device } = await inMembersWithDana();
    groupNeedsRotation(brisbane, [
      device,
      'c0ffee00-0000-4000-8000-0000000000ff',
    ]);
    const from = mark();
    const before = alertsShown().length;

    await syncs();
    await secondsPass(5);

    expect(rotations(from)).toEqual([]);
    expect(alertsShown().slice(before)).toEqual([]);
    await expectMembers(WITH_DANA);
  });
});

describe('GROUPS-152.2', () => {
  test('[GROUPS-152.2] asks before leaving, and says what you still owe', async () => {
    const { brisbane } = await inMembersWithDana();
    otherPhoneUploads(brisbane, await lunchCreated());
    await syncs();
    const from = mark();

    await askToLeave();

    expect(alertsShown().at(-1)).toEqual([
      'Leave Brisbane?',
      `${KEEPS_A_COPY}\n\nYou owe: $15.00`,
    ]);
    expect(lastAlertButtonStyles()).toEqual([
      ['Cancel', 'cancel'],
      [LEAVE, 'destructive'],
    ]);
    expect(leaves(from)).toEqual([]);
  });

  test('[GROUPS-152.2] says what you owe and what you are owed on two lines when both are true', async () => {
    const { brisbane } = await inMembersWithDana();
    const lunch = await lunchCreated();
    const ids = await members('Brisbane');
    const sushi = await lunchCreated(otherStamp(LATER + 60_000));
    sushi.units.title.value = 'Sushi';
    sushi.units.money.value = {
      amountMinor: 3000,
      currency: 'JPY',
      payments: [{ participant: ids.Taylor, amountMinor: 3000 }],
      shares: [
        { participant: ids.Taylor, amountMinor: 1500 },
        { participant: ids.Casey, amountMinor: 1500 },
      ],
    };
    otherPhoneUploads(brisbane, lunch, sushi);
    await syncs();

    await askToLeave();

    expect(alertsShown().at(-1)).toEqual([
      'Leave Brisbane?',
      `${KEEPS_A_COPY}\n\nYou owe: $15.00\nYou're owed: ¥1,500`,
    ]);
  });

  test('[GROUPS-152.2] says nothing about money when you owe nothing and are owed nothing', async () => {
    await inMembersWithDana();

    await askToLeave();

    expect(alertsShown().at(-1)).toEqual(['Leave Brisbane?', KEEPS_A_COPY]);
  });

  test.each([
    ['part of what you owe', '5', '\n\nYou owe: $10.00'],
    ['all you owe', '15', ''],
  ])(
    '[GROUPS-152.2] counts a repayment of %s, recorded on this phone, in what the confirmation says you owe',
    async (_what, amount, owes) => {
      await startSynced();
      const brisbane = await danaJoined();
      // You owe Casey 15.00, half of Lunch.
      otherPhoneUploads(brisbane, await lunchCreated());
      await syncs();
      await recordRepayment('Brisbane', { to: 'Casey', amount });
      await goBackFrom('Brisbane');
      await showMembers('Brisbane');

      await askToLeave();

      expect(alertsShown().at(-1)).toEqual([
        'Leave Brisbane?',
        `${KEEPS_A_COPY}${owes}`,
      ]);
    },
  );

  test('[GROUPS-152.2] says that nobody else will have the expenses when no other phone has joined', async () => {
    await startSynced();
    await showMembers('Brisbane');
    await expectMembers(WITHOUT_DANA);

    await askToLeave();

    expect(alertsShown().at(-1)).toEqual([
      'Leave Brisbane?',
      `${KEEPS_A_COPY}\n\n${NO_OTHER_PHONE}`,
    ]);
  });

  test('[GROUPS-152.2] leaves nothing and sends nothing when Cancel is pressed', async () => {
    await inMembersWithDana();
    const from = mark();
    await askToLeave();
    expect(alertsShown().at(-1)?.[0]).toBe('Leave Brisbane?');

    await pressAlertButton('Cancel');

    expect(leaves(from)).toEqual([]);
    await expectMembers(WITH_DANA);
  });
});

describe('SHARING-276.3', () => {
  test('[SHARING-276.3] syncs, leaves on the API, closes Members and shows the group as a copy you left', async () => {
    const { brisbane } = await inMembersWithDana();
    await askToLeave();
    const from = mark();

    await pressAlertButton(LEAVE);

    await waitFor(() => expect(leaves(from)).toHaveLength(1));
    expect(eventRequests(from)[0]).toBe(download(brisbane, 0));
    const [leave] = leaves(from);
    expect(leave.path).toBe(`/groups/${brisbane}/leave`);
    expect(leave.body).toHaveLength(0);
    await expectClosed('Members');
    await waitFor(() => expect(textsOn('Brisbane')).toContain(LEFT_BANNER));
    expect(await unsent()).toEqual([]);
  });
});

describe('SHARING-277.1', () => {
  test('[SHARING-277.1] says to connect when there is no network, and stays a member', async () => {
    await inMembersWithDana();
    await askToLeave();
    goOffline();

    await pressAlertButton(LEAVE);

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([UNABLE_TO_LEAVE, OFFLINE]),
    );
    await expectMembers(WITH_DANA);
  });

  test('[SHARING-277.1] says something went wrong for an answer it cannot read, and stays a member', async () => {
    await inMembersWithDana();
    await askToLeave();
    apiAnswersRemoval('leave', 500, {});

    await pressAlertButton(LEAVE);

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([UNABLE_TO_LEAVE, WENT_WRONG]),
    );
    await expectMembers(WITH_DANA);
  });
});

describe('SHARING-284.1', () => {
  test('[SHARING-284.1] revokes the invite that was made before a phone left, and writes its deletion', async () => {
    const { brisbane } = await startWithInvite();
    await danaJoined();
    await showMembers('Brisbane');
    await expectMembers(WITH_DANA);
    await askToRemoveDana();
    // The app syncs as soon as it has written an event (SYNC-88.1). So the API keeps its
    // answer to the revocation back until the group is full, after the rotation: it then
    // takes no new event, and the deletion is still unsent when the test looks.
    holdRemovals('revoke');
    const from = mark();
    const before = alertsShown().length;

    await pressAlertButton(REMOVE);

    await waitFor(() =>
      expect(revocations(from)).toEqual([
        `/groups/${brisbane}/invites/${CODE_A}`,
      ]),
    );
    groupIsFull(brisbane, true);
    await releaseRemovals();
    await waitFor(async () =>
      expect(await unsent()).toMatchObject([
        {
          groupId: brisbane,
          content: { type: 'invite', id: CODE_A, deleted: true },
        },
      ]),
    );
    expect(alertsShown().slice(before)).toEqual([]);

    // The next sync uploads it.
    const [deletion] = await unsent();
    groupIsFull(brisbane, false);
    await syncs();
    await waitFor(() => expect(apiEventIds(brisbane)).toContain(deletion.id));
    await waitFor(async () => expect(await unsent()).toEqual([]));
  });

  test('[SHARING-284.1] deletes the invite and writes its deletion when the API refuses the revocation because there is no such invite', async () => {
    const { brisbane } = await startWithInvite();
    await danaJoined();
    await showMembers('Brisbane');
    await expectMembers(WITH_DANA);
    await askToRemoveDana();
    // As in the test above, the answer is kept back until the group is full.
    holdRemovals('revoke');
    apiAnswersRemoval('revoke', 404, { error: 'no-invite' });
    const from = mark();

    await pressAlertButton(REMOVE);

    const revoked = [`/groups/${brisbane}/invites/${CODE_A}`];
    await waitFor(() => expect(revocations(from)).toEqual(revoked));
    groupIsFull(brisbane, true);
    await releaseRemovals();
    await waitFor(async () =>
      expect(await unsent()).toMatchObject([
        {
          groupId: brisbane,
          content: { type: 'invite', id: CODE_A, deleted: true },
        },
      ]),
    );

    // The phone holds the invite no more: the next sync asks to revoke nothing.
    groupIsFull(brisbane, false);
    await syncs();
    await waitFor(async () => expect(await unsent()).toEqual([]));
    expect(revocations(from)).toEqual(revoked);
  });

  test('[SHARING-284.1] revokes no invite while no phone has left', async () => {
    await startWithInvite();
    await danaJoined();
    const from = mark();

    await syncs();
    await secondsPass(5);

    expect(revocations(from)).toEqual([]);
  });

  test('[SHARING-284.1] closes Invite, back to Members, when the invite it shows is revoked', async () => {
    const { brisbane } = await startWithInvite();
    await danaJoined();
    await showMembers('Brisbane');
    await expectMembers(WITH_DANA);
    await pressInvite();
    expect(shownLink()).toBe(BRISBANE_LINK);
    // Dana's phone has left: this phone rotates for the group, and revokes as that sync ends.
    groupNeedsRotation(brisbane, [await deviceId()]);
    const from = mark();
    const before = alertsShown().length;

    await syncs();

    await waitFor(() =>
      expect(revocations(from)).toEqual([
        `/groups/${brisbane}/invites/${CODE_A}`,
      ]),
    );
    await expectInviteClosed();
    expect(isOpen('Members')).toBe(true);
    expect(alertsShown().slice(before)).toEqual([]);
  });
});

describe('SHARING-286.1', () => {
  test('[SHARING-286.1] gives a rotation up after 60 seconds without an answer', async () => {
    await inMembersWithDana();
    await askToRemoveDana();
    const from = mark();
    holdRemovals('rotation');
    const before = alertsShown().length;

    await pressAlertButton(REMOVE);
    await waitFor(() => expect(rotations(from)).toHaveLength(1));
    await secondsPass(50);

    await expectMembers([
      YOU,
      'Casey',
      'Blake',
      `Dana, ${REMOVING}`,
      'Add Member',
    ]);
    expect(alertsShown().slice(before)).toEqual([]);

    await secondsPass(15);

    await waitFor(() =>
      expect(alertsShown().slice(before)).toEqual([
        [UNABLE_TO_REMOVE, OFFLINE],
      ]),
    );

    await releaseRemovals();
    await secondsPass(5);
    expect(alertsShown().slice(before)).toEqual([[UNABLE_TO_REMOVE, OFFLINE]]);
  });

  test('[SHARING-286.1] gives a leave up after 60 seconds without an answer', async () => {
    await inMembersWithDana();
    await askToLeave();
    const from = mark();
    holdRemovals('leave');

    await pressAlertButton(LEAVE);
    await waitFor(() => expect(leaves(from)).toHaveLength(1));
    await secondsPass(65);

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([UNABLE_TO_LEAVE, OFFLINE]),
    );
    await releaseRemovals();
  });

  test('[SHARING-286.1] [SHARING-278.2] gives a question for keys up after 60 seconds without an answer: that sync goes no further, and the next one does not wait for it', async () => {
    await startSynced();
    const brisbane = await groupId('Brisbane');
    // The download stops at an event under key epoch 2, whose key the phone lacks.
    otherPhoneUploadsUnderEpoch2(brisbane, '01');
    holdRemovals('keys');
    const ofBrisbane = (since: number) =>
      eventRequests(since)
        .map((line) => line.split('?')[0])
        .filter((line) => line.startsWith(`GET /groups/${brisbane}/`));
    const from = mark();
    const before = alertsShown().length;

    await syncs();
    await waitFor(() => expect(keyQuestions(from)).toHaveLength(1));
    await secondsPass(50);

    // At 50 seconds the question is still open: a sync asked for now waits for that one
    // to end (SYNC-90.2), so nothing more is sent for Brisbane.
    const again = mark();
    await syncs();
    expect(ofBrisbane(again)).toEqual([]);
    expect(keyEntries(brisbane)).toEqual([`group-key.${brisbane}.1`]);

    await secondsPass(15);

    // The first sync gave up with no key, and went no further than its question; the
    // sync asked for at 50 seconds then runs, and asks again.
    await waitFor(() =>
      expect(keyQuestions(again)).toEqual([`/groups/${brisbane}/keys?after=1`]),
    );
    expect(ofBrisbane(from)).toEqual([
      `GET /groups/${brisbane}/events`,
      `GET /groups/${brisbane}/keys`,
      `GET /groups/${brisbane}/events`,
      `GET /groups/${brisbane}/keys`,
    ]);
    expect(keyEntries(brisbane)).toEqual([`group-key.${brisbane}.1`]);
    expect(alertsShown().slice(before)).toEqual([]);
    await releaseRemovals();
  });
});
