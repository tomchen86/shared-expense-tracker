import {
  ActionSheetIOS,
  Alert,
  AppState,
  type AlertOptions,
  type AppStateStatus,
} from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import {
  alertsShown,
  chooseFile,
  dataIn,
  exportData,
  importFile,
  pressAlertButton,
  removePhones,
  resetPhones,
  startOn,
  type Phone,
} from '../acceptance/backup-app';
import { isOpen } from '../acceptance/group-details-app';
import { resetPhone } from '../acceptance/ledger-expense-app';
import { leaveAndComeBack } from '../acceptance/ledger-list-period-app';
import {
  API,
  T,
  apiAnswersNext,
  apiRefusesNext,
  failSecureStoreWrites,
  mistakes,
  received,
  removeWorld,
  resetWorld,
  roomsAre,
} from '../acceptance/sharing-app';
import { startDecisionApi } from '../acceptance/sharing-decision-app';
import {
  keepAnswersBack,
  secondsPass,
  startInviteApi,
} from '../acceptance/sharing-invite-app';
import { forgetLinks } from '../acceptance/sharing-invite-link-app';
import {
  BRISBANE_LINK,
  CODE_A,
  TITLE,
  WAITING,
  WENT_WRONG,
  brisbaneInvites,
  brisbaneInvitesWithTwoPhones,
  cancellations,
  isCancelling,
  isSending,
  joinLines,
  joined,
  openLink,
  pressInJoin,
  requestCard,
  send,
  sendings,
} from '../acceptance/sharing-join-app';
import {
  asked,
  closeJoin,
  memberApproves,
  memberRemovesThePhone,
} from '../acceptance/sharing-outcome-app';
import {
  comesToForeground,
  goesToBackground,
} from '../acceptance/sharing-refresh-app';
import { apiTakesPushTokens, resetPush } from '../acceptance/sharing-push-app';
import { startRemovalApi } from '../acceptance/sharing-removal-app';
import {
  CODE_FIELD,
  CONNECT,
  CONTINUE,
  FINISHING,
  MOVE,
  MOVE_COMPLETE,
  PASTE_FIELD,
  REPLACE,
  SHOW,
  UNABLE_TO_MOVE,
  WAITING_FOR_NEW,
  alertNumber,
  canPress,
  danaSendsData,
  danasBundle,
  danasPhone,
  finishes,
  isFinish,
  moveField,
  moveLines,
  newPhoneShowsQr,
  noNetworkFor,
  openMove,
  peerLeaves,
  peerSends,
  pressInMove,
  qrCodes,
  receiving,
  roomMistakes,
  startNewPhone,
  startTransferApi,
  typeIn,
  until,
} from '../acceptance/sharing-transfer-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from '../acceptance/shell-appearance-app';
import { tapTab } from '../acceptance/shell-tabs-app';
import { REQUESTS, roomTells } from '../acceptance/sync-doorbell-app';
import { startEventApi } from '../acceptance/sync-screens-app';

// How the screens of the new phone meet a request to join that is under way when all its
// data is replaced, beyond the acceptance tests of docs/specs/sharing/spec.md: how long a
// move waits, what Join Group may still do while the move goes on, and what it shows of a
// join that an import did not end; also when an alert that no tap raises shows on Android,
// and what the cards on Groups show of what no screen has started. The phone and the API are those of
// sharing-transfer-receive.test.tsx.

/** What an import's last statement, which takes the file off the app's connection, waits for. */
let mockDetaches: Promise<void> | undefined;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () => {
    const database = await jest
      .requireActual<typeof import('../acceptance/backup-app')>(
        '../acceptance/backup-app',
      )
      .openPhoneDatabase();
    return {
      ...database,
      exec: async (sql: string) => {
        if (sql.startsWith('DETACH')) await mockDetaches;
        return database.exec(sql);
      },
    };
  },
}));

jest.mock(
  '../../src/storage/expo-files',
  () =>
    jest.requireActual<typeof import('../acceptance/backup-app')>(
      '../acceptance/backup-app',
    ).phoneFiles,
);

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

jest.mock(
  'expo-camera',
  () =>
    jest.requireActual<typeof import('../acceptance/sharing-transfer-app')>(
      '../acceptance/sharing-transfer-app',
    ).camera,
  { virtual: true },
);

jest.mock(
  'expo-keep-awake',
  () =>
    jest.requireActual<typeof import('../acceptance/sharing-transfer-app')>(
      '../acceptance/sharing-transfer-app',
    ).keepAwake,
  { virtual: true },
);

const apiUrlBefore = process.env.EXPO_PUBLIC_API_URL;

beforeEach(() => {
  mockDetaches = undefined;
  // A test that failed may have left the app in the background.
  (AppState as { currentState: AppStateStatus }).currentState = 'active';
  jest.clearAllMocks();
  jest.useFakeTimers({ now: T });
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetWorld();
  startEventApi();
  startDecisionApi();
  startRemovalApi();
  startTransferApi();
  resetPush({ permission: 'denied' });
  apiTakesPushTokens();
  forgetLinks();
  process.env.EXPO_PUBLIC_API_URL = API;
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
});

afterEach(async () => {
  const wrong = [...mistakes(), ...roomMistakes()];
  jest.restoreAllMocks();
  if (apiUrlBefore === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = apiUrlBefore;
  await removePhones();
  await removeWorld();
  expect(wrong).toEqual([]);
});

/** The names of the groups in the phone's local data. */
const groupsOn = (phone: Phone) =>
  dataIn(phone.database).groups.map(
    (row) => (JSON.parse(row) as { name: string }).name,
  );

/**
 * The new phone shows its QR code, and Join Group asks to take over Casey in Brisbane;
 * once `asks` has run, Join Group is closed and Dana's data, which has Osaka, comes in:
 * the app asks whether to replace what is on this phone.
 */
async function asksWhetherToReplace(asks: () => Promise<unknown>) {
  roomsAre('open');
  const dana = await danasBundle({
    shared: { Osaka: ['Taylor', 'Casey', 'Blake'] },
  });
  const { phone } = await startNewPhone({ name: 'Sam' });
  startInviteApi();
  brisbaneInvitesWithTwoPhones();
  await openMove();
  await pressInMove(SHOW);
  await waitFor(() => expect(qrCodes()).toHaveLength(1));
  await openLink(BRISBANE_LINK);
  await pressInJoin(joined('Casey'));
  await asks();
  await closeJoin();
  const before = alertsShown().length;
  await danaSendsData(dana);
  expect((await alertNumber(before + 1))[0]).toBe(REPLACE);
  return { phone, before: before + 1 };
}

const isAsking = ({ method, path }: { method: string; path: string }) =>
  method === 'GET' && /^\/invites\/[^/]+\/request$/.test(path);

const isSnapshot = ({ method, path }: { method: string; path: string }) =>
  method === 'GET' && /^\/groups\/[^/]+\/snapshots\//.test(path);

const TOO_MANY = (retryAfterMs: number) => ({
  error: 'too-many-requests',
  retryAfterMs,
});

test('a move waits for the sending of a takeover as long as it takes, here three minutes, and cancels the request only then', async () => {
  let first!: () => Promise<void>;
  const { phone, before } = await asksWhetherToReplace(async () => {
    apiRefusesNext(isSending, TOO_MANY(60_000));
    // The API takes 55 seconds to say to wait, and never answers the sending after that.
    first = keepAnswersBack(
      (each) => isSending(each) && sendings().length === 1,
    );
    keepAnswersBack((each) => isSending(each) && sendings().length === 2);
    await pressInJoin('Send Request');
  });
  await pressAlertButton('Replace');
  await secondsPass(55);
  await first();

  await secondsPass(115);

  expect(sendings()).toHaveLength(2);
  expect(moveLines()).toContain(FINISHING);
  expect(cancellations()).toEqual([]);
  expect(finishes()).toEqual([]);
  await secondsPass(10);
  await waitFor(() => expect(finishes()).toHaveLength(1));
  expect(cancellations()).toHaveLength(1);
  await waitFor(() => expect(groupsOn(phone)).toEqual(['Osaka']));
  expect(alertsShown()).toHaveLength(before);
});

test('a move cancels nothing once the API has refused the takeover that it waited for', async () => {
  let refused!: () => Promise<void>;
  const { phone, before } = await asksWhetherToReplace(async () => {
    apiAnswersNext(isSending, 409, JSON.stringify({ error: 'requests-full' }));
    refused = keepAnswersBack(isSending);
    await pressInJoin('Send Request');
  });
  await pressAlertButton('Replace');
  await settle();
  expect(moveLines()).toContain(FINISHING);

  await refused();

  await waitFor(() => expect(groupsOn(phone)).toEqual(['Osaka']));
  expect(cancellations()).toEqual([]);
  expect(alertsShown()).toHaveLength(before);
});

test('a move waits while the user’s own cancellation is to be sent again later, and goes by what that one comes to', async () => {
  const { phone, before } = await asksWhetherToReplace(async () => {
    await send();
    await waitFor(() => expect(joinLines()[0]).toBe(WAITING));
    apiRefusesNext(isCancelling, TOO_MANY(30_000));
    await pressInJoin('Cancel Request');
    await pressAlertButton('Cancel Request');
    await until(() => cancellations().length > 0, 'the cancellation');
  });
  await pressAlertButton('Replace');

  await secondsPass(25);

  expect(moveLines()).toContain(FINISHING);
  expect(cancellations()).toHaveLength(1);
  expect(finishes()).toEqual([]);
  await secondsPass(10);
  await waitFor(() => expect(finishes()).toHaveLength(1));
  // The refused one and the one sent again are the user's: the move sent none.
  expect(cancellations()).toHaveLength(2);
  await waitFor(() => expect(groupsOn(phone)).toEqual(['Osaka']));
  expect(alertsShown()).toHaveLength(before);
});

test('Try Again sends nothing for a request that the move has cancelled behind Join Group, though the move is not over', async () => {
  let online!: () => void;
  const { phone } = await asksWhetherToReplace(async () => {
    online = noNetworkFor(isSending);
    await send();
  });
  online();
  // Opened from elsewhere while the app asks, so it is there before the move cancels.
  await openLink(BRISBANE_LINK);
  const finished = keepAnswersBack(isFinish);
  await pressAlertButton('Replace');
  await until(() => finishes().length > 0, 'the request that finishes');
  expect(cancellations()).toHaveLength(1);

  await pressInJoin('Try Again');

  await waitFor(() =>
    expect(alertsShown().at(-1)).toEqual([
      'Unable to Send Request',
      WENT_WRONG,
    ]),
  );
  expect(sendings()).toEqual([]);
  await finished();
  await waitFor(() => expect(groupsOn(phone)).toEqual(['Osaka']));
  expect(sendings()).toEqual([]);
});

test('Join Group opens the group when a join that an import did not end has ended, though it was opened only after the import', async () => {
  roomsAre('open');
  const { phone } = await startNewPhone({ name: 'Sam' });
  startInviteApi();
  brisbaneInvites();
  await openLink(BRISBANE_LINK);
  await send();
  await waitFor(() => expect(joinLines()[0]).toBe(WAITING));
  await closeJoin();
  await tapTab('Settings');
  const exported = await exportData();
  memberApproves();
  const snapshotComes = keepAnswersBack(isSnapshot);
  await roomTells(CODE_A, REQUESTS);
  await until(() => received().some(isSnapshot), 'the snapshot');
  await importFile(exported.copy);
  await tapTab('Groups');
  await fireEvent.press(requestCard('Brisbane')!);
  await waitFor(() => expect(joinLines()[0]).toBe(WAITING));

  await snapshotComes();

  await waitFor(() => expect(groupsOn(phone)).toEqual(['Brisbane']));
  await waitFor(() => expect(isOpen(TITLE)).toBe(false));
  expect(isOpen('Brisbane')).toBe(true);
});

test('the phone says that it has not joined only once the import is over', async () => {
  roomsAre('open');
  await startNewPhone({ name: 'Sam' });
  // The file is from before the phone had a device identity.
  const exported = await exportData();
  startInviteApi();
  brisbaneInvites();
  await openLink(BRISBANE_LINK);
  await send();
  await waitFor(() => expect(joinLines()[0]).toBe(WAITING));
  await closeJoin();
  await tapTab('Settings');
  memberApproves();
  const snapshotComes = keepAnswersBack(isSnapshot);
  await roomTells(CODE_A, REQUESTS);
  await until(() => received().some(isSnapshot), 'the snapshot');
  // The app shows the new data already while the import's last statement takes its time.
  let detach!: () => void;
  mockDetaches = new Promise((resolve) => {
    detach = resolve;
  });
  await importFile(exported.copy);
  const before = alertsShown().length;

  await snapshotComes();
  await settle();

  expect(alertsShown()).toHaveLength(before);
  detach();
  await waitFor(() => expect(alertsShown()).toHaveLength(before + 1));
  expect(alertsShown().at(-1)?.[0]).toBe('Unable to Join Group');
});

test('the same link asks for a new request after an import, though the one sent before it has no answer yet', async () => {
  roomsAre('open');
  await startNewPhone({ name: 'Sam' });
  const exported = await exportData();
  startInviteApi();
  brisbaneInvites();
  await openLink(BRISBANE_LINK);
  const first = keepAnswersBack(
    (each) => isSending(each) && sendings().length === 1,
  );
  await pressInJoin('Send Request');
  await closeJoin();
  await tapTab('Settings');
  await importFile(exported.copy);

  await openLink(BRISBANE_LINK);
  await send();

  await waitFor(() => expect(joinLines()[0]).toBe(WAITING));
  expect(sendings()).toHaveLength(2);
  await first();
  expect(joinLines()[0]).toBe(WAITING);
});

test('a request that an answer ends shows as declined, with no alert, though an import has replaced the data since the question', async () => {
  roomsAre('open');
  const { phone } = await startNewPhone({ name: 'Sam' });
  startInviteApi();
  brisbaneInvites();
  await openLink(BRISBANE_LINK);
  await send();
  await waitFor(() => expect(joinLines()[0]).toBe(WAITING));
  await closeJoin();
  const online = noNetworkFor(({ path }) =>
    /^\/groups\/.*\/snapshot$/.test(path),
  );
  memberApproves();
  await roomTells(CODE_A, REQUESTS);
  await waitFor(() =>
    expect(dataIn(phone.database).join_requests).toEqual([
      expect.stringContaining('"approved"'),
    ]),
  );
  online();
  await tapTab('Settings');
  const exported = await exportData();
  memberRemovesThePhone();
  const answered = keepAnswersBack(isAsking);
  const from = asked().length;
  await leaveAndComeBack();
  await until(() => asked().length > from, 'the question');
  const before = alertsShown().length;
  await importFile(exported.copy);
  const shown = alertsShown().length;

  await answered();

  await waitFor(() =>
    expect(dataIn(phone.database).join_requests).toEqual([
      expect.stringContaining('"declined"'),
    ]),
  );
  await settle();
  // The import's own question is the one alert since.
  expect(shown).toBe(before + 1);
  expect(alertsShown()).toHaveLength(shown);
});

/**
 * Alerts as Android shows them: the next one closes the one that is open, and only that
 * one's `onDismiss` hears of it.
 */
function alertsAsOnAndroid() {
  let open: AlertOptions | undefined;
  jest
    .mocked(Alert.alert)
    .mockImplementation((_title, _text, _buttons, own) => {
      const before = open;
      open = own;
      before?.onDismiss?.();
    });
}

/**
 * A phone, on Settings, that has asked to join Brisbane. The export file is from before it
 * had a device identity, so a join that goes on after its import comes to nothing, and the
 * phone says so.
 */
async function asksToJoin() {
  roomsAre('open');
  const { phone } = await startNewPhone({ name: 'Sam' });
  const exported = await exportData();
  startInviteApi();
  brisbaneInvites();
  await openLink(BRISBANE_LINK);
  await send();
  await waitFor(() => expect(joinLines()[0]).toBe(WAITING));
  await closeJoin();
  await tapTab('Settings');
  return { phone, exported };
}

/** A member approves, and the phone waits for the snapshot, which comes with what this resolves with. */
async function startsToJoin() {
  memberApproves();
  const snapshotComes = keepAnswersBack(isSnapshot);
  await roomTells(CODE_A, REQUESTS);
  await until(() => received().some(isSnapshot), 'the snapshot');
  return snapshotComes;
}

const NOT_JOINED = 'Unable to Join Group';

test('on Android, the alert about a join that closes the question of a second import leaves the data as it is, and Import Data can be pressed again', async () => {
  alertsAsOnAndroid();
  const { exported } = await asksToJoin();
  const snapshotComes = await startsToJoin();
  await importFile(exported.copy);
  await tapTab('Settings');
  const before = alertsShown().length;
  await chooseFile(exported.copy);
  expect((await alertNumber(before + 1))[0]).toBe(REPLACE);

  await snapshotComes();

  expect((await alertNumber(before + 2))[0]).toBe(NOT_JOINED);
  await pressAlertButton('OK');
  await chooseFile(exported.copy);
  expect((await alertNumber(before + 3))[0]).toBe(REPLACE);
});

test('on Android, the alert about a join that closes the question of a move ends the move as Cancel does', async () => {
  alertsAsOnAndroid();
  const dana = await danasBundle({ shared: { Osaka: ['Taylor', 'Casey'] } });
  const { phone, exported } = await asksToJoin();
  const snapshotComes = await startsToJoin();
  await importFile(exported.copy);
  await tapTab('Settings');
  await openMove();
  await pressInMove(SHOW);
  await waitFor(() => expect(qrCodes()).toHaveLength(1));
  const before = alertsShown().length;
  await danaSendsData(dana);
  expect((await alertNumber(before + 1))[0]).toBe(REPLACE);
  expect(canPress(SHOW)).toBe(false);

  await snapshotComes();

  expect((await alertNumber(before + 2))[0]).toBe(NOT_JOINED);
  await waitFor(() => expect(canPress(SHOW)).toBe(true));
  expect(finishes()).toEqual([]);
  expect(groupsOn(phone)).toEqual([]);
});

test('a phone whose join ends in the background says so once the user is back, and not before', async () => {
  const { exported } = await asksToJoin();
  const snapshotComes = await startsToJoin();
  await importFile(exported.copy);
  const before = alertsShown().length;
  await goesToBackground();

  await snapshotComes();
  await settle();

  expect(alertsShown()).toHaveLength(before);
  await comesToForeground();
  expect((await alertNumber(before + 1))[0]).toBe(NOT_JOINED);
  await goesToBackground();
  await comesToForeground();
  expect(alertsShown()).toHaveLength(before + 1);
});

test('a phone whose move is refused in the background says so once the user is back, and not before', async () => {
  const { before } = await asksWhetherToReplace(async () => undefined);
  apiAnswersNext(isFinish, 409, JSON.stringify({ error: 'transfer-stale' }));
  const refused = keepAnswersBack(isFinish);
  await pressAlertButton('Replace');
  await until(() => finishes().length > 0, 'the request that finishes');
  await goesToBackground();

  await refused();
  await settle();

  expect(alertsShown()).toHaveLength(before);
  await comesToForeground();
  expect((await alertNumber(before + 1))[0]).toBe(
    "Shared Groups Weren't Moved",
  );
});

test('a phone that gets the last of the data in the background asks once the user is back, though the old phone has gone meanwhile', async () => {
  roomsAre('open');
  const dana = await danasBundle({ shared: { Osaka: ['Taylor', 'Casey'] } });
  const { phone } = await startNewPhone({ name: 'Sam' });
  await openMove();
  await pressInMove(SHOW);
  await waitFor(() => expect(qrCodes()).toHaveLength(1));
  const before = alertsShown().length;
  await goesToBackground();

  await danaSendsData(dana);
  await waitFor(() => expect(moveLines()).toContain(receiving(100)));
  await peerLeaves();

  expect(alertsShown()).toHaveLength(before);
  await comesToForeground();
  expect((await alertNumber(before + 1))[0]).toBe(REPLACE);
  await pressAlertButton('Replace');
  await waitFor(() => expect(groupsOn(phone)).toEqual(['Osaka']));
  expect(alertsShown()).toHaveLength(before + 1);
});

test('a move that stops in the background after Replace says so once the user is back, and not before', async () => {
  const { phone, before } = await asksWhetherToReplace(async () => {
    await send();
    await waitFor(() => expect(joinLines()[0]).toBe(WAITING));
  });
  // The cancellation gets no answer, so the move stops at the time limit.
  keepAnswersBack(isCancelling);
  await pressAlertButton('Replace');
  await until(() => cancellations().length > 0, 'the cancellation');
  await goesToBackground();

  await secondsPass(65);

  // The move is over already: only what it says waits.
  expect(moveLines()).not.toContain(FINISHING);
  expect(alertsShown()).toHaveLength(before);
  await comesToForeground();
  expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_MOVE, CONNECT]);
  await waitFor(() => expect(canPress(SHOW)).toBe(true));
  expect(groupsOn(phone)).toEqual([]);
});

test('an old phone whose move is done in the background says so once the user is back, and not before', async () => {
  roomsAre('open');
  const dana = await danasPhone();
  await startOn(dana.phone);
  await settle();
  await openMove();
  const peer = newPhoneShowsQr();
  await typeIn(PASTE_FIELD, peer.pairing);
  await pressInMove(CONTINUE);
  await waitFor(() => expect(moveField(CODE_FIELD)).toBeDefined());
  await typeIn(CODE_FIELD, peer.code);
  await pressInMove(MOVE);
  await waitFor(() => expect(moveLines()).toEqual([WAITING_FOR_NEW]));
  const before = alertsShown().length;
  await goesToBackground();

  await peerSends({ type: 'done' });
  await waitFor(() => expect(moveLines()).not.toContain(WAITING_FOR_NEW));
  await settle();

  expect(alertsShown()).toHaveLength(before);
  await comesToForeground();
  expect(await alertNumber(before + 1)).toEqual(MOVE_COMPLETE);
});

test('the card of a takeover goes from an open Groups when the move cancels it, though the move then replaces nothing', async () => {
  const { before } = await asksWhetherToReplace(async () => {
    await send();
    await waitFor(() => expect(joinLines()[0]).toBe(WAITING));
  });
  await tapTab('Groups');
  expect(requestCard('Brisbane')).toBeDefined();
  failSecureStoreWrites();

  await pressAlertButton('Replace');

  expect((await alertNumber(before + 1))[0]).toBe('Unable to Move Data');
  expect(cancellations()).toHaveLength(1);
  await waitFor(() => expect(requestCard('Brisbane')).toBeUndefined());
});

test('the card of a request goes from an open Groups when a join that an import did not end has ended', async () => {
  const { phone } = await asksToJoin();
  const exported = await exportData();
  const snapshotComes = await startsToJoin();
  await importFile(exported.copy);
  await tapTab('Groups');
  expect(requestCard('Brisbane')).toBeDefined();

  await snapshotComes();

  await waitFor(() => expect(groupsOn(phone)).toEqual(['Brisbane']));
  await waitFor(() =>
    expect(
      screen.queryByRole('button', { name: 'Open Brisbane' }),
    ).not.toBeNull(),
  );
  await waitFor(() => expect(requestCard('Brisbane')).toBeUndefined());
});
