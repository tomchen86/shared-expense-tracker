import { waitFor } from '@testing-library/react-native';
import { alertsShown, isOpen, pressAlertButton } from './group-details-app';
import { restart } from './ledger-expense-app';
import { linesIn } from './ledger-expense-list-app';
import {
  API,
  T,
  goOffline,
  goOnline,
  removeSecureStoreEntry,
  roomsAre,
  secureStoreEntries,
} from './sharing-app';
import { keepAnswersBack, revokedByAnotherPhone } from './sharing-invite-app';
import {
  BRISBANE_CARD,
  BRISBANE_ID,
  BRISBANE_LINK,
  CANCEL,
  CODE_A,
  CODE_B,
  NOT_SENT,
  NOT_SENT_OFFLINE,
  TITLE,
  TOKYO_LINK,
  WAITING,
  WAITING_TEXT,
  brisbaneInvites,
  cancellations,
  eachTestGetsAJoiningPhone,
  joinLines,
  openLink,
  pressInJoin,
  requestCard,
  rowsWith,
  send,
  startAs,
  tokyoInvites,
} from './sharing-join-app';
import {
  APPROVED_CARD,
  CHOOSE_CARD,
  DECLINED,
  INVALID,
  WAITING_CARD,
  asked,
  cardBecomes,
  closeJoin,
  memberApproves,
  memberRejects,
  phoneDevice,
} from './sharing-outcome-app';
import { comesToForeground, goesToBackground } from './sharing-refresh-app';
import { navigationBarTitles, tab, tapTab } from './shell-tabs-app';
import { setClock } from './sync-app';
import {
  REQUESTS,
  attemptsOn,
  comesToRest,
  gaps,
  msPass,
  openConnectionOn,
  pingsOn,
  roomCloses,
  roomTells,
  startRooms,
  untilMsAfter,
} from './sync-doorbell-app';

// Runs on iOS. Each test starts the whole app on Dana's phone, which sends a request to
// join Brisbane, as sharing-outcome.test.tsx does. Here the API has rooms (sync-doorbell-
// app): the phone connects for its request, a member's phone answers on the API behind
// `fetch` (sharing-outcome-app), and the test plays the room, which tells the phone that
// the requests changed. Join Group asks the API when it is opened, and not as time
// passes: no test opens the request again or leaves the app, unless it says so.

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

eachTestGetsAJoiningPhone('sharing-doorbell-waiting-');

beforeEach(() => {
  startRooms();
});

type Sent = { method: string; path: string };
const isAsking = ({ method, path }: Sent) =>
  method === 'GET' && /^\/invites\/[^/?]+\/request$/.test(path);

const WAITING_FOR_BRISBANE = [WAITING, 'Brisbane', WAITING_TEXT, CANCEL];
const HOUR = 3_600_000;

const hasBrisbane = () => rowsWith(BRISBANE_ID).length > 0;

/** Waits until Join Group shows exactly these lines. */
const expectJoinLines = (lines: string[]) =>
  waitFor(() => expect(joinLines()).toEqual(lines));

/** Waits until the last connection the app began for the request under code A is open, and resolves with it. */
async function expectConnected() {
  await waitFor(() => expect(attemptsOn(CODE_A).at(-1)?.state).toBe('open'));
  return attemptsOn(CODE_A).at(-1)!;
}

/**
 * Dana's phone has sent its request for Brisbane, Join Group stays open on "Waiting for
 * Approval", and the phone is connected for the request and has come to rest. Resolves
 * with the connection and how many times the phone has asked about the request by then.
 */
async function waitingOpen() {
  brisbaneInvites();
  const app = await startAs();
  await openLink(BRISBANE_LINK);
  await send();
  await expectJoinLines(WAITING_FOR_BRISBANE);
  const connection = await expectConnected();
  await comesToRest();
  return { app, connection, before: asked().length };
}

/** The same, with Join Group closed and the Groups tab shown. */
async function waitingClosed() {
  const { app, connection } = await waitingOpen();
  await closeJoin();
  await tapTab('Groups');
  await comesToRest();
  return { app, connection, before: asked().length };
}

/** Waits until the phone has joined Brisbane with no screen opened: the request's card gave way to the group's. */
async function expectJoinedQuietly() {
  await waitFor(() => expect(hasBrisbane()).toBe(true));
  await waitFor(() => expect(requestCard('Brisbane')).toBeUndefined());
  expect(navigationBarTitles(tab('Groups'))).toEqual(['Groups']);
  expect(isOpen(TITLE)).toBe(false);
}

describe('SHARING-393.2', () => {
  test('[SHARING-393.2] connects for a request once it waits for approval, with an upgrade the phone signs, and asks about it once as the connection opens', async () => {
    const { connection, before } = await waitingOpen();

    expect(connection.kind).toBe('invite');
    expect(connection.request).toMatchObject({
      url: `${API.replace('https', 'wss')}/invites/${CODE_A}/socket`,
      deviceId: phoneDevice(),
    });
    expect(attemptsOn(CODE_A)).toHaveLength(1);
    expect(before).toBe(1);
    expect(asked()[0].path).toBe(`/invites/${CODE_A}/request`);
    expect(joinLines()).toEqual(WAITING_FOR_BRISBANE);
  });

  test('[SHARING-393.2] [SYNC-370.2] asks at once when the room says the requests changed, joins the group a member approved it for with no screen opened, and connects to the group in place of the request', async () => {
    const { connection, before } = await waitingClosed();
    memberApproves();

    await roomTells(CODE_A, REQUESTS);

    await waitFor(() => expect(asked()).toHaveLength(before + 1));
    await expectJoinedQuietly();
    await waitFor(() => expect(connection.state).toBe('closed by the app'));
    await waitFor(() =>
      expect(attemptsOn(BRISBANE_ID).at(-1)?.state).toBe('open'),
    );
    await msPass(HOUR);
    expect(attemptsOn(CODE_A)).toHaveLength(1);
  });

  test('[SHARING-393.2] keeps a connection for each request that waits, and asks only about the one whose room says the requests changed', async () => {
    await waitingClosed();
    tokyoInvites();
    await openLink(TOKYO_LINK);
    await send();
    await expectJoinLines([WAITING, 'Tokyo', WAITING_TEXT, CANCEL]);
    await closeJoin();
    await waitFor(() => expect(attemptsOn(CODE_B).at(-1)?.state).toBe('open'));
    await comesToRest();
    expect(openConnectionOn(CODE_A)).toBeDefined();
    const before = asked().length;

    await roomTells(CODE_B, REQUESTS);
    await comesToRest();

    expect(
      asked()
        .slice(before)
        .map(({ path }) => path),
    ).toEqual([`/invites/${CODE_B}/request`]);
  });

  test('[SHARING-393.2] shows on the open Join Group that the request was declined as soon as the room says the requests changed, and connects no more for it', async () => {
    const { connection } = await waitingOpen();
    memberRejects();
    const told = Date.now();

    await roomTells(CODE_A, REQUESTS);

    await expectJoinLines(DECLINED);
    // Within the second, with nothing touched.
    expect(Date.now() - told).toBeLessThan(1_000);
    expect(connection.state).toBe('closed by the app');
    await msPass(HOUR);
    expect(attemptsOn(CODE_A)).toHaveLength(1);
  });

  test('[SHARING-393.2] shows that the invite is no longer valid when the room says the requests changed and the invite was revoked', async () => {
    const { connection } = await waitingOpen();
    revokedByAnotherPhone(CODE_A);
    const told = Date.now();

    await roomTells(CODE_A, REQUESTS);

    await expectJoinLines(INVALID);
    expect(Date.now() - told).toBeLessThan(1_000);
    expect(connection.state).toBe('closed by the app');
  });

  test('[SHARING-393.2] asks once and stays connected when the room says the requests changed and its own still waits', async () => {
    const { connection, before } = await waitingClosed();

    await roomTells(CODE_A, REQUESTS);
    await comesToRest();

    expect(asked()).toHaveLength(before + 1);
    expect(linesIn(requestCard('Brisbane')!)).toContain(WAITING_CARD);
    expect(connection.state).toBe('open');
    await msPass(20_000);
    expect(asked()).toHaveLength(before + 1);
    expect(alertsShown()).toEqual([]);
  });

  test('[SHARING-393.2] stays connected for a request that has to be chosen again, and asks on the next notice too', async () => {
    const { connection, before } = await waitingClosed();
    cardBecomes([
      ...BRISBANE_CARD.members,
      {
        id: 'e7a1c2d3-4b5f-4a6c-8d7e-9f0a1b2c3d4e',
        name: 'Dana',
        hasDevice: false,
      },
    ]);

    await roomTells(CODE_A, REQUESTS);
    await waitFor(() =>
      expect(linesIn(requestCard('Brisbane')!)).toContain(CHOOSE_CARD),
    );
    // Past the 5 seconds between two questions that notices start.
    await msPass(5_000);
    await roomTells(CODE_A, REQUESTS);
    await comesToRest();

    expect(asked()).toHaveLength(before + 2);
    expect(connection.state).toBe('open');
    expect(attemptsOn(CODE_A)).toHaveLength(1);
  });

  test('[SHARING-393.2] asks once more, after a question that is still under way has an answer, when the room says the requests changed meanwhile', async () => {
    const { before } = await waitingClosed();
    const answer = keepAnswersBack(isAsking);
    await roomTells(CODE_A, REQUESTS);
    const told = Date.now();
    await waitFor(() => expect(asked()).toHaveLength(before + 1));

    // The first question was answered "waiting" before the member approved.
    memberApproves();
    await roomTells(CODE_A, REQUESTS);
    await msPass(told + 6_000 - Date.now());
    // Its time has come, but the first question has no answer yet.
    expect(asked()).toHaveLength(before + 1);
    await answer();

    await waitFor(() => expect(asked()).toHaveLength(before + 2));
    await expectJoinedQuietly();
  });

  test('[SHARING-393.2] asks no more after a question that ended the waiting, though the room said the requests changed while it was under way', async () => {
    const { before } = await waitingClosed();
    memberApproves();
    const answer = keepAnswersBack(isAsking);
    await roomTells(CODE_A, REQUESTS);
    await waitFor(() => expect(asked()).toHaveLength(before + 1));
    await roomTells(CODE_A, REQUESTS);

    await answer();

    await expectJoinedQuietly();
    await msPass(60_000);
    expect(asked()).toHaveLength(before + 1);
  });

  test('[SHARING-393.2] lets 5 seconds pass between the starts of two questions that notices start: notices in between add one question, at the end of the 5 seconds', async () => {
    const { before } = await waitingClosed();
    await roomTells(CODE_A, REQUESTS);
    const told = Date.now();
    await waitFor(() => expect(asked()).toHaveLength(before + 1));

    await msPass(1_000);
    await roomTells(CODE_A, REQUESTS);
    await roomTells(CODE_A, REQUESTS);
    await msPass(told + 4_999 - Date.now());
    expect(asked()).toHaveLength(before + 1);

    await msPass(1);
    await comesToRest();
    expect(asked()).toHaveLength(before + 2);
    await msPass(60_000);
    expect(asked()).toHaveLength(before + 2);
  });

  test('[SHARING-393.2] still asks when the 5 seconds are up though the room closed the connection meanwhile: a request approved 2 seconds after a notice is found then, and the phone joins', async () => {
    const { before } = await waitingClosed();
    await roomTells(CODE_A, REQUESTS);
    const told = Date.now();
    await waitFor(() => expect(asked()).toHaveLength(before + 1));
    await msPass(2_000);

    // A member approves it: the room tells the phone and closes its connection at once
    // (SHARING-391.1), and the API takes no upgrade for a request that is no more.
    memberApproves();
    await roomTells(CODE_A, REQUESTS);
    roomsAre('none');
    await roomCloses(CODE_A);
    await msPass(told + 4_999 - Date.now());

    expect(asked()).toHaveLength(before + 1);
    expect(hasBrisbane()).toBe(false);

    await msPass(1);

    await waitFor(() => expect(asked()).toHaveLength(before + 2));
    await expectJoinedQuietly();
  });

  test('[SHARING-393.2] drops the question a notice is waiting to start when the app goes to the background, and asks as the app and the connection open on coming back', async () => {
    const { before } = await waitingClosed();
    await roomTells(CODE_A, REQUESTS);
    await waitFor(() => expect(asked()).toHaveLength(before + 1));
    await msPass(1_000);
    await roomTells(CODE_A, REQUESTS);

    await goesToBackground();
    await msPass(HOUR);

    expect(asked()).toHaveLength(before + 1);

    await comesToForeground();
    await expectConnected();
    await comesToRest();
    await msPass(60_000);

    // Once as the app opens (SHARING-210.2), once as the connection opens, and no third.
    expect(asked()).toHaveLength(before + 3);
  });

  test('[SHARING-393.2] closes the connection of a request that is approved and has not finished joining, and connects no more for it', async () => {
    const { connection } = await waitingClosed();
    // Approved, and the API has no snapshot for the phone to join with.
    memberApproves({ snapshot: false });

    await roomTells(CODE_A, REQUESTS);

    await waitFor(() =>
      expect(linesIn(requestCard('Brisbane')!)).toContain(APPROVED_CARD),
    );
    expect(hasBrisbane()).toBe(false);
    await waitFor(() => expect(connection.state).toBe('closed by the app'));
    await msPass(HOUR);
    expect(attemptsOn(CODE_A)).toHaveLength(1);
  });

  test('[SHARING-393.2] [SYNC-373.1] connects again a second after its connection is lost, and asks once as it is back: an approval given meanwhile is found', async () => {
    const { before } = await waitingClosed();

    await roomCloses(CODE_A);
    const lost = Date.now();
    memberApproves();
    await msPass(lost + 999 - Date.now());
    expect(attemptsOn(CODE_A)).toHaveLength(1);
    expect(asked()).toHaveLength(before);

    await msPass(1);
    await waitFor(() => expect(attemptsOn(CODE_A)).toHaveLength(2));

    await waitFor(() => expect(asked()).toHaveLength(before + 1));
    await expectJoinedQuietly();
    expect(alertsShown()).toEqual([]);
  });

  test('[SHARING-393.2] closes the connection in the background, tries none there, and connects and asks again when the app comes back', async () => {
    const { connection, before } = await waitingClosed();

    await goesToBackground();
    expect(connection.state).toBe('closed by the app');
    await msPass(HOUR);
    expect(attemptsOn(CODE_A)).toHaveLength(1);

    await comesToForeground();
    await expectConnected();
    await comesToRest();

    expect(attemptsOn(CODE_A)).toHaveLength(2);
    // Once as the app opens (SHARING-210.2), and once as the connection opens.
    expect(asked()).toHaveLength(before + 2);
  });

  test('[SHARING-393.2] connects and asks for a request it holds when the app starts', async () => {
    const { app, before } = await waitingClosed();

    await restart(app);
    // Starting the app puts the phone's clock back to another day.
    setClock(T);
    await expectConnected();
    await comesToRest();

    expect(attemptsOn(CODE_A)).toHaveLength(2);
    expect(asked()).toHaveLength(before + 2);
  });

  test('[SHARING-393.2] does not connect for a request that was not sent, and connects once it is', async () => {
    brisbaneInvites();
    await startAs();
    await openLink(BRISBANE_LINK);
    goOffline();
    await send();
    await expectJoinLines([NOT_SENT, NOT_SENT_OFFLINE, 'Try Again', CANCEL]);
    goOnline();

    await msPass(60_000);
    expect(attemptsOn(CODE_A)).toEqual([]);

    await send('Try Again');
    await expectJoinLines(WAITING_FOR_BRISBANE);

    await expectConnected();
    expect(attemptsOn(CODE_A)).toHaveLength(1);
  });

  test('[SHARING-393.2] closes the connection of a request its user cancels, and connects no more for it', async () => {
    const { connection } = await waitingOpen();

    await pressInJoin(CANCEL);
    await pressAlertButton(CANCEL);
    await waitFor(() => expect(cancellations()).toHaveLength(1));
    await waitFor(() => expect(requestCard('Brisbane')).toBeUndefined());

    await waitFor(() => expect(connection.state).toBe('closed by the app'));
    await msPass(HOUR);
    expect(attemptsOn(CODE_A)).toHaveLength(1);
  });

  test('[SHARING-393.2] sends no upgrade for a request from a phone whose authorization has lapsed', async () => {
    const { app } = await waitingClosed();
    for (const { key } of secureStoreEntries()) removeSecureStoreEntry(key);

    await restart(app);
    setClock(T);
    await msPass(HOUR);

    // The one attempt is the one made while the phone had its seed.
    expect(attemptsOn(CODE_A)).toHaveLength(1);
  });

  test('[SHARING-393.2] [SYNC-373.1] tries a refused connection for a request again after 1, 5 and 15 seconds, says nothing, and asks nothing for a refusal', async () => {
    roomsAre('none');
    brisbaneInvites();
    await startAs();
    await openLink(BRISBANE_LINK);
    await send();
    await expectJoinLines(WAITING_FOR_BRISBANE);
    await closeJoin();
    await waitFor(() => expect(attemptsOn(CODE_A)[0]?.state).toBe('refused'));
    const [attempt] = attemptsOn(CODE_A);
    const before = asked().length;

    await untilMsAfter(attempt, 30_000);

    // At 0, 1, 6 and 21 seconds.
    expect(gaps(attemptsOn(CODE_A))).toEqual([1_000, 5_000, 15_000]);
    expect(asked()).toHaveLength(before);
    expect(alertsShown()).toEqual([]);
  });

  test('[SHARING-393.2] [SYNC-374.1] sends a ping every 30 seconds on the connection of a request', async () => {
    const { connection, before } = await waitingClosed();

    await untilMsAfter(connection, 29_999);
    expect(pingsOn(connection)).toBe(0);
    await msPass(1);
    expect(connection.fromApp).toEqual(['ping']);
    await untilMsAfter(connection, 60_000);

    expect(connection.fromApp).toEqual(['ping', 'ping']);
    expect(openConnectionOn(CODE_A)).toBe(connection);
    expect(asked()).toHaveLength(before);
  });
});
