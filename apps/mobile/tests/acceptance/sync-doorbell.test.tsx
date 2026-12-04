import { waitFor } from '@testing-library/react-native';
import { readDeviceIdentity } from '../../src/sharing';
import { readOnlyCopyOf } from '../../src/sync';
import { alertsShown, openGroup } from './group-details-app';
import { restart } from './ledger-expense-app';
import { addGroupExpense, archiveGroup } from './ledger-group-expense-app';
import { leaveAndComeBack } from './ledger-list-period-app';
import { expectCards } from './ledger-trash-app';
import {
  API,
  failSecureStoreReads,
  fetchCalls,
  mistakes,
  removeSecureStoreEntry,
  removeWorld,
  resetWorld,
  roomsAnswerPings,
  roomsAre,
  secureStoreEntries,
  secureStoreWorks,
  settled,
} from './sharing-app';
import {
  becomesInactive,
  comesToForeground,
  goesToBackground,
} from './sharing-refresh-app';
import { settle } from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';
import {
  YOU,
  appDatabase,
  eachTestGetsAPhone,
  groupId,
  unsent,
} from './sync-app';
import {
  LEDGER,
  attemptsOn,
  attemptsSoFar,
  comesToRest,
  gaps,
  msPass,
  openConnectionOn,
  pingsOn,
  roomCloses,
  roomTakes,
  roomTells,
  roomsConnected,
  startRooms,
  untilMsAfter,
} from './sync-doorbell-app';
import {
  apiDropsThisPhone,
  deviceId,
  download,
  eventRequests,
  holdAnswers,
  lunchCreated,
  mark,
  mostAtOnce,
  otherPhoneUploads,
  releaseAnswers,
  setBuiltApiUrl,
  shareAsInvited,
  startEventApi,
  startSynced,
} from './sync-screens-app';

// Runs on iOS. Each test starts the whole app as sync-screens.test.tsx does: Taylor's
// phone, with Brisbane a shared ledger that syncs. Here the API has rooms (sync-doorbell-
// app), unless a test takes them away: the app connects by itself, and the test plays the
// room, which tells the app that the ledger changed, closes the connection, or refuses
// it. No test opens the app again, saves or pulls down to see a change, unless it says so.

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

// Where the build says the API is, which a test can take away (SYNC-93.1).
jest.mock('../../src/sharing/api-address', () => ({
  apiUrl: () =>
    jest
      .requireActual<typeof import('./sync-screens-app')>('./sync-screens-app')
      .builtApiUrl(),
}));

eachTestGetsAPhone('sync-doorbell-');

beforeEach(() => {
  resetWorld();
  startEventApi();
  startRooms();
});

afterEach(async () => {
  const wrong = mistakes();
  await removeWorld();
  expect(wrong).toEqual([]);
});

const BRISBANE = { Brisbane: ['Casey', 'Blake'] };
const WITH_TOKYO = { ...BRISBANE, Tokyo: ['Dana'] };
const HOUR = 3_600_000;

/** Adds Brisbane's Dinner for 100.01: Casey pays, split between Blake, Taylor and Casey. */
const addDinner = () =>
  addGroupExpense({
    group: 'Brisbane',
    title: 'Dinner',
    payer: 'Casey',
    sharers: ['Blake', YOU, 'Casey'],
  });

const downloads = (from: number) =>
  eventRequests(from).filter((request) => request.startsWith('GET '));

/**
 * `startSynced`, and the app has come to rest. The app connects as Brisbane becomes a
 * shared ledger and syncs as that connection opens: both are behind every mark a test
 * takes next, so neither is counted among what the app does after it starts again.
 */
async function startedAtRest(...args: Parameters<typeof startSynced>) {
  const first = await startSynced(...args);
  await comesToRest();
  return first;
}

/** Waits until the last connection to `name`'s room that the app began since `from` is open, and resolves with it. */
async function expectConnected(name: string, from = 0) {
  await waitFor(() =>
    expect(attemptsOn(name, from).at(-1)?.state).toBe('open'),
  );
  return attemptsOn(name, from).at(-1)!;
}

/**
 * The app has started again with its shared ledgers, is connected to Brisbane's room and
 * has come to rest. Resolves with Brisbane's ID, its connection, and the marks to read
 * later requests and later attempts from.
 */
async function connected(
  groups: Record<string, readonly string[]> = BRISBANE,
  shared: readonly string[] = ['Brisbane'],
) {
  const first = await startedAtRest(groups, shared);
  const brisbane = await groupId('Brisbane');
  const attempts = attemptsSoFar();
  const opened = mark();
  const app = await restart(first);
  const connection = await expectConnected(brisbane, attempts);
  // Whatever the app syncs as it opens and connects has ended.
  await waitFor(() => expect(downloads(opened).length).toBeGreaterThan(0));
  await comesToRest();
  return { app, brisbane, connection, attempts, from: mark() };
}

/**
 * The app has started again while the API has no room, so its first attempt was refused,
 * and has come to rest. Resolves with Brisbane's ID, that attempt, and the same marks.
 */
async function notConnected() {
  roomsAre('none');
  const first = await startedAtRest();
  const brisbane = await groupId('Brisbane');
  const attempts = attemptsSoFar();
  const opened = mark();
  const app = await restart(first);
  await waitFor(() =>
    expect(attemptsOn(brisbane, attempts)[0]?.state).toBe('refused'),
  );
  await waitFor(() => expect(downloads(opened).length).toBeGreaterThan(0));
  await comesToRest();
  const [attempt] = attemptsOn(brisbane, attempts);
  return { app, brisbane, attempt, attempts, from: mark() };
}

describe('SYNC-370.1', () => {
  test("[SYNC-370.1] connects to the room of each shared ledger when the app starts, with an upgrade signed as the phone's requests are, and to no other group's", async () => {
    const first = await startedAtRest({ ...WITH_TOKYO, Osaka: [] }, [
      'Brisbane',
      'Tokyo',
    ]);
    const brisbane = await groupId('Brisbane');
    const tokyo = await groupId('Tokyo');
    const attempts = attemptsSoFar();

    await restart(first);
    const connection = await expectConnected(brisbane, attempts);
    await expectConnected(tokyo, attempts);

    expect(roomsConnected(attempts)).toEqual([brisbane, tokyo].sort());
    expect(connection.kind).toBe('group');
    // The room opens only for the signature of a registered device, made at the API's time.
    expect(connection.request).toMatchObject({
      url: `${API.replace('https', 'wss')}/groups/${brisbane}/socket`,
      deviceId: await deviceId(),
    });
    expect(attemptsOn(brisbane, attempts)).toHaveLength(1);
  });

  test('[SYNC-370.1] connects an archived shared ledger too', async () => {
    const first = await startedAtRest();
    const brisbane = await groupId('Brisbane');
    await archiveGroup('Brisbane');
    const attempts = attemptsSoFar();

    await restart(first);

    await expectConnected(brisbane, attempts);
  });

  test('[SYNC-370.1] opens no connection and makes no device identity on a phone with no shared ledger, and connects a group once it becomes one, with no restart', async () => {
    const first = await startedAtRest(WITH_TOKYO, []);
    await restart(first);
    await leaveAndComeBack();
    await msPass(HOUR);

    expect(attemptsSoFar()).toBe(0);
    expect(fetchCalls()).toBe(0);
    expect(await settled(readDeviceIdentity(appDatabase()))).toEqual({
      status: 'none',
    });

    const tokyo = await shareAsInvited('Tokyo');

    await expectConnected(tokyo);
    expect(roomsConnected()).toEqual([tokyo]);
  });

  test('[SYNC-370.1] keeps one connection for a ledger while its user saves, syncs and moves between its screens', async () => {
    const { brisbane, attempts } = await connected();

    await addDinner();
    await waitFor(async () => expect(await unsent()).toEqual([]));
    await tapTab('Groups');
    await openGroup('Brisbane');
    await msPass(20_000);

    expect(attemptsOn(brisbane, attempts)).toHaveLength(1);
    expect(openConnectionOn(brisbane)).toBeDefined();
  });

  test('[SYNC-370.1] closes every connection when the app goes to the background, tries none there, and connects again when it comes back', async () => {
    const { brisbane, connection, attempts } = await connected(WITH_TOKYO, [
      'Brisbane',
      'Tokyo',
    ]);
    const tokyo = await groupId('Tokyo');

    await goesToBackground();

    expect(connection.state).toBe('closed by the app');
    expect(roomsConnected()).toEqual([]);
    await msPass(HOUR);
    expect(attemptsOn(brisbane, attempts)).toHaveLength(1);
    expect(attemptsOn(tokyo, attempts)).toHaveLength(1);

    await comesToForeground();

    await expectConnected(brisbane, attempts);
    await expectConnected(tokyo, attempts);
    expect(attemptsOn(brisbane, attempts)).toHaveLength(2);
    expect(attemptsOn(tokyo, attempts)).toHaveLength(2);
  });

  test('[SYNC-370.1] keeps its connection while the app is inactive and has not gone to the background', async () => {
    const { brisbane, connection, attempts } = await connected();

    await becomesInactive();
    await msPass(20_000);
    await comesToForeground();
    await msPass(20_000);

    expect(connection.state).toBe('open');
    expect(attemptsOn(brisbane, attempts)).toHaveLength(1);
  });

  test('[SYNC-370.1] opens no connection in a build that names no API, and connects in one that does', async () => {
    const first = await startedAtRest();
    const brisbane = await groupId('Brisbane');
    setBuiltApiUrl(undefined);
    const attempts = attemptsSoFar();

    const second = await restart(first);
    await msPass(HOUR);

    expect(attemptsSoFar()).toBe(attempts);

    setBuiltApiUrl(API);
    await restart(second);

    await expectConnected(brisbane, attempts);
  });

  test('[SYNC-370.1] closes the connection of a ledger that becomes a read-only copy, and does not connect it again', async () => {
    const { brisbane, connection, attempts } = await connected();
    apiDropsThisPhone(brisbane);

    // The sync the notice starts is told that this phone is no member device.
    await roomTells(brisbane, LEDGER);

    await waitFor(() => expect(connection.state).toBe('closed by the app'));
    await msPass(HOUR);
    await leaveAndComeBack();
    await msPass(HOUR);
    expect(attemptsOn(brisbane, attempts)).toHaveLength(1);
  });

  test('[SYNC-370.1] sends no upgrade from a phone whose authorization has lapsed', async () => {
    const { app, brisbane, attempts } = await connected();
    const seed = secureStoreEntries().find(
      ({ key }) => !key.startsWith('group-key.'),
    )!;
    removeSecureStoreEntry(seed.key);

    await restart(app);
    await msPass(HOUR);
    await leaveAndComeBack();
    await msPass(HOUR);

    // The one attempt is the one made while the phone had its seed.
    expect(attemptsOn(brisbane, attempts)).toHaveLength(1);
  });

  test('[SYNC-370.1] [SYNC-373.1] sends no upgrade while the secure store cannot be read, takes that for an attempt that failed, and connects at a later try once it can be read, with no restart', async () => {
    const { app, brisbane, attempts } = await connected();
    failSecureStoreReads();

    await restart(app);
    await msPass(3_000);

    // The one attempt is the one made before the store stopped answering.
    expect(attemptsOn(brisbane, attempts)).toHaveLength(1);

    secureStoreWorks();
    // The tries are 1, 5, 15 and then 60 seconds apart: one comes within the minute.
    await msPass(60_000);

    const again = await expectConnected(brisbane, attempts);
    expect(attemptsOn(brisbane, attempts)).toHaveLength(2);
    expect(again.request.deviceId).toBe(await deviceId());
  });
});

describe('SYNC-372.1', () => {
  test('[SYNC-372.1] syncs the ledger once, at once, when its room says the ledger changed, and no other ledger', async () => {
    const { brisbane, from } = await connected(WITH_TOKYO, [
      'Brisbane',
      'Tokyo',
    ]);

    await roomTells(brisbane, LEDGER);

    await waitFor(() =>
      expect(eventRequests(from)).toEqual([download(brisbane)]),
    );
    await msPass(HOUR);
    expect(eventRequests(from)).toEqual([download(brisbane)]);
  });

  test("[SYNC-372.1] shows another phone's expense on the open list once the room says the ledger changed, with nothing touched", async () => {
    const { brisbane } = await connected();
    await tapTab('Expenses');
    await expectCards([]);
    otherPhoneUploads(brisbane, await lunchCreated());

    await roomTells(brisbane, LEDGER);

    await expectCards(['Lunch']);
    expect(alertsShown()).toEqual([]);
  });

  test('[SYNC-372.1] starts no second sync beside one that is running: one more follows it', async () => {
    const { brisbane, from } = await connected();
    holdAnswers();
    await addDinner();
    await waitFor(() => expect(eventRequests(from)).toHaveLength(1));

    await roomTells(brisbane, LEDGER);
    expect(eventRequests(from)).toHaveLength(1);
    await releaseAnswers();

    // The sync of the save: a download, the upload, a download. Then the notice's.
    await waitFor(() => expect(downloads(from)).toHaveLength(3));
    expect(eventRequests(from)).toHaveLength(4);
    expect(mostAtOnce(brisbane)).toBe(1);
    await msPass(HOUR);
    expect(eventRequests(from)).toHaveLength(4);
  });

  test('[SYNC-372.1] lets 5 seconds pass between the starts of two syncs that notices start: notices in between add one sync, at the end of the 5 seconds', async () => {
    const { brisbane, from } = await connected();
    await roomTells(brisbane, LEDGER);
    const started = Date.now();
    await waitFor(() => expect(downloads(from)).toHaveLength(1));

    await msPass(1_000);
    await roomTells(brisbane, LEDGER);
    await roomTells(brisbane, LEDGER);
    await roomTells(brisbane, LEDGER);
    await msPass(started + 4_999 - Date.now());
    expect(downloads(from)).toHaveLength(1);

    await msPass(1);
    await settle();
    expect(downloads(from)).toHaveLength(2);
    await msPass(HOUR);
    expect(downloads(from)).toHaveLength(2);
  });

  test('[SYNC-372.1] syncs at once on a notice that comes 5 seconds after the last one started a sync', async () => {
    const { brisbane, from } = await connected();
    await roomTells(brisbane, LEDGER);
    const started = Date.now();
    await waitFor(() => expect(downloads(from)).toHaveLength(1));

    await msPass(started + 5_000 - Date.now());
    await roomTells(brisbane, LEDGER);

    expect(downloads(from)).toHaveLength(2);
  });

  test('[SYNC-372.1] counts the 5 seconds for each ledger on its own', async () => {
    const { brisbane, from } = await connected(WITH_TOKYO, [
      'Brisbane',
      'Tokyo',
    ]);
    const tokyo = await groupId('Tokyo');
    await roomTells(brisbane, LEDGER);
    await waitFor(() => expect(downloads(from)).toHaveLength(1));

    await msPass(1_000);
    await roomTells(tokyo, LEDGER);

    expect(downloads(from)).toEqual([download(brisbane), download(tokyo)]);
  });

  test('[SYNC-372.1] [SYNC-362.1] still syncs when the 5 seconds are up though the room closed the connection meanwhile: a phone taken out of the group 2 seconds after a notice learns it then', async () => {
    const { brisbane, from } = await connected();
    await roomTells(brisbane, LEDGER);
    const started = Date.now();
    await waitFor(() => expect(downloads(from)).toHaveLength(1));
    await msPass(2_000);

    // A member removes this phone: the room tells it and closes its connection at once
    // (SYNC-362.1), and the API takes no upgrade from it any more.
    apiDropsThisPhone(brisbane);
    await roomTells(brisbane, LEDGER);
    roomsAre('none');
    await roomCloses(brisbane);
    await msPass(started + 4_999 - Date.now());

    expect(downloads(from)).toHaveLength(1);
    expect(await readOnlyCopyOf(appDatabase(), brisbane)).toBeUndefined();

    await msPass(1);

    await waitFor(async () =>
      expect(await readOnlyCopyOf(appDatabase(), brisbane)).toMatchObject({
        reason: 'not-a-member',
      }),
    );
    expect(downloads(from)).toHaveLength(2);
  });

  test('[SYNC-372.1] drops the sync a notice is waiting to start when the app goes to the background: the sync of the connection it opens on coming back is the only one', async () => {
    const { brisbane, attempts, from } = await connected();
    await roomTells(brisbane, LEDGER);
    await waitFor(() => expect(downloads(from)).toHaveLength(1));
    await msPass(1_000);
    await roomTells(brisbane, LEDGER);

    await goesToBackground();
    await msPass(HOUR);

    expect(downloads(from)).toHaveLength(1);

    await comesToForeground();
    await expectConnected(brisbane, attempts);
    await waitFor(() => expect(downloads(from)).toHaveLength(2));
    await msPass(HOUR);

    expect(downloads(from)).toHaveLength(2);
  });

  test.each([
    ['text that is no notice', 'hello'],
    ['a notice of a kind it does not know', '{"type":"events"}'],
    ['a notice with content', '{"type":"ledger","groupId":"x"}'],
    ['an answer to a ping it did not send', 'pong'],
  ])(
    '[SYNC-372.1] does nothing with %s, keeps the connection, and syncs on the notice after it',
    async (_, text) => {
      const { brisbane, connection, from } = await connected();
      const calls = fetchCalls();

      await roomTells(brisbane, text);
      await msPass(10_000);

      expect(fetchCalls()).toBe(calls);
      expect(eventRequests(from)).toEqual([]);
      expect(connection.state).toBe('open');

      await roomTells(brisbane, LEDGER);
      await waitFor(() =>
        expect(eventRequests(from)).toEqual([download(brisbane)]),
      );
    },
  );

  test('[SYNC-372.1] shows no alert when the sync a notice starts gets no answer', async () => {
    const { brisbane, from } = await connected();
    holdAnswers();

    await roomTells(brisbane, LEDGER);
    await waitFor(() => expect(downloads(from)).toHaveLength(1));
    await msPass(61_000);

    expect(alertsShown()).toEqual([]);
    await releaseAnswers();
  });
});

describe('SYNC-373.1', () => {
  test('[SYNC-373.1] tries a connection that is refused again after 1, 5 and 15 seconds, and then every 60 seconds', async () => {
    const { brisbane, attempt, attempts } = await notConnected();

    await untilMsAfter(attempt, 200_000);

    // At 0, 1, 6, 21, 81 and 141 seconds; the next would be at 201.
    expect(gaps(attemptsOn(brisbane, attempts))).toEqual([
      1_000, 5_000, 15_000, 60_000, 60_000,
    ]);
    await msPass(1_000);
    expect(gaps(attemptsOn(brisbane, attempts)).at(-1)).toBe(60_000);
    expect(attemptsOn(brisbane, attempts)).toHaveLength(7);
  });

  test('[SYNC-373.1] says nothing while it cannot connect, and saves, uploads and syncs as before', async () => {
    const { brisbane, attempt, attempts, from } = await notConnected();

    await addDinner();
    await waitFor(async () => expect(await unsent()).toEqual([]));
    await untilMsAfter(attempt, 30_000);

    expect(attemptsOn(brisbane, attempts).length).toBeGreaterThan(1);
    expect(alertsShown()).toEqual([]);
    expect(
      eventRequests(from).filter((sent) => sent.startsWith('POST')),
    ).toEqual([`POST /groups/${brisbane}/events`]);
  });

  test('[SYNC-373.1] syncs the ledger once when an attempt after a refused one is taken, and not again while the connection stays', async () => {
    const { brisbane, attempt, attempts, from } = await notConnected();
    roomsAre('open');

    await untilMsAfter(attempt, 999);
    expect(eventRequests(from)).toEqual([]);
    await msPass(1);
    await expectConnected(brisbane, attempts);

    await waitFor(() =>
      expect(eventRequests(from)).toEqual([download(brisbane)]),
    );
    await msPass(HOUR);
    expect(eventRequests(from)).toEqual([download(brisbane)]);
    expect(attemptsOn(brisbane, attempts)).toHaveLength(2);
  });

  test('[SYNC-373.1] connects again a second after its connection is lost, and syncs once when it is back: what the other phone uploaded meanwhile shows', async () => {
    const { brisbane, attempts, from } = await connected();
    await tapTab('Expenses');

    await roomCloses(brisbane);
    const lost = Date.now();
    otherPhoneUploads(brisbane, await lunchCreated());
    await msPass(lost + 999 - Date.now());
    expect(attemptsOn(brisbane, attempts)).toHaveLength(1);
    expect(eventRequests(from)).toEqual([]);

    await msPass(1);
    await expectConnected(brisbane, attempts);

    expect(attemptsOn(brisbane, attempts)).toHaveLength(2);
    await expectCards(['Lunch']);
    expect(downloads(from)).toHaveLength(1);
    expect(alertsShown()).toEqual([]);
  });

  test('[SYNC-373.1] goes on with 5, 15 and 60 seconds when each connection it gets is lost before it has lasted 60 seconds', async () => {
    const { brisbane, connection, attempts } = await connected();
    const lost: number[] = [];
    const loseIt = async () => {
      await roomCloses(brisbane);
      lost.push(Date.now());
    };

    await untilMsAfter(connection, 30_000);
    await loseIt();
    for (const wait of [1_000, 5_000, 15_000]) {
      await msPass(lost.at(-1)! + wait - Date.now());
      const next = await expectConnected(brisbane, attempts);
      await untilMsAfter(next, 59_999);
      await loseIt();
    }
    await msPass(lost.at(-1)! + 60_000 - Date.now());
    await expectConnected(brisbane, attempts);

    const began = attemptsOn(brisbane, attempts).map(
      ({ request }) => request.at,
    );
    expect(began.slice(1).map((at, index) => at - lost[index])).toEqual([
      1_000, 5_000, 15_000, 60_000,
    ]);
  });

  test('[SYNC-373.1] starts again from 1 second once a connection has lasted 60 seconds', async () => {
    const { brisbane, connection, attempts } = await connected();
    await untilMsAfter(connection, 10_000);
    await roomCloses(brisbane);
    await msPass(1_000);
    const second = await expectConnected(brisbane, attempts);

    await untilMsAfter(second, 60_000);
    await roomCloses(brisbane);
    const lost = Date.now();
    await msPass(999);
    expect(attemptsOn(brisbane, attempts)).toHaveLength(2);
    await msPass(1);

    const third = await expectConnected(brisbane, attempts);
    expect(third.request.at - lost).toBe(1_000);
  });

  test('[SYNC-373.1] tries at once, and counts from 1 second again, when the app comes back from the background', async () => {
    const { brisbane, attempt, attempts } = await notConnected();
    // Far enough for the next try to be 60 seconds away.
    await untilMsAfter(attempt, 30_000);
    const before = attemptsOn(brisbane, attempts).length;
    expect(before).toBe(4);

    await goesToBackground();
    await msPass(HOUR);
    expect(attemptsOn(brisbane, attempts)).toHaveLength(before);
    await comesToForeground();
    await msPass(1_000);

    const since = attemptsOn(brisbane, attempts).slice(before);
    expect(since).toHaveLength(2);
    expect(gaps(since)).toEqual([1_000]);
  });
});

describe('SYNC-374.1', () => {
  test('[SYNC-374.1] sends a ping every 30 seconds while the connection is open, and starts nothing on the answer', async () => {
    const { connection, from } = await connected();
    const calls = fetchCalls();

    await untilMsAfter(connection, 29_999);
    expect(pingsOn(connection)).toBe(0);
    await msPass(1);
    expect(connection.fromApp).toEqual(['ping']);
    await msPass(29_999);
    expect(pingsOn(connection)).toBe(1);
    await msPass(1);
    expect(connection.fromApp).toEqual(['ping', 'ping']);

    expect(connection.state).toBe('open');
    expect(fetchCalls()).toBe(calls);
    expect(eventRequests(from)).toEqual([]);
  });

  test('[SYNC-374.1] takes a connection for lost when 10 seconds pass with no answer to a ping, closes it and connects again a second later', async () => {
    const { brisbane, connection, attempts } = await connected();
    roomsAnswerPings(false);

    await untilMsAfter(connection, 39_999);
    expect(connection.fromApp).toEqual(['ping']);
    expect(connection.state).toBe('open');
    await msPass(1);
    expect(connection.state).toBe('closed by the app');

    roomsAnswerPings(true);
    await msPass(1_000);
    const next = await expectConnected(brisbane, attempts);
    expect(next.request.at - connection.request.at).toBe(41_000);
  });

  test('[SYNC-374.1] keeps a connection whose answer comes just inside the 10 seconds', async () => {
    const { brisbane, connection, attempts } = await connected();
    roomsAnswerPings(false);

    await untilMsAfter(connection, 39_999);
    await roomTells(brisbane, 'pong');
    await untilMsAfter(connection, 59_999);

    expect(connection.state).toBe('open');
    expect(attemptsOn(brisbane, attempts)).toHaveLength(1);
    await msPass(1);
    expect(connection.fromApp).toEqual(['ping', 'ping']);
  });

  test('[SYNC-374.1] does not take a notice for the answer to its ping', async () => {
    const { brisbane, connection, from } = await connected();
    roomsAnswerPings(false);

    await untilMsAfter(connection, 35_000);
    await roomTells(brisbane, LEDGER);
    await waitFor(() => expect(downloads(from)).toHaveLength(1));
    expect(connection.state).toBe('open');
    await untilMsAfter(connection, 40_000);

    expect(connection.state).toBe('closed by the app');
  });

  test('[SYNC-374.1] [SYNC-373.1] gives up an attempt that has no answer after 10 seconds, and tries again a second later, then 5 seconds after the next', async () => {
    roomsAre('silent');
    const first = await startedAtRest();
    const brisbane = await groupId('Brisbane');
    const attempts = attemptsSoFar();
    await restart(first);
    await waitFor(() => expect(attemptsOn(brisbane, attempts)).toHaveLength(1));
    const [attempt] = attemptsOn(brisbane, attempts);

    await untilMsAfter(attempt, 9_999);
    expect(attempt.state).toBe('connecting');
    await msPass(1);
    expect(attempt.state).toBe('closed by the app');
    await untilMsAfter(attempt, 10_999);
    expect(attemptsOn(brisbane, attempts)).toHaveLength(1);
    await untilMsAfter(attempt, 30_000);

    // At 0; given up at 10, again at 11; given up at 21, again at 26.
    expect(gaps(attemptsOn(brisbane, attempts))).toEqual([11_000, 15_000]);
  });
});

describe('SYNC-371.1', () => {
  /** The app has started again on Brisbane as a shared ledger; resolves with the marks from before it did. */
  async function startsAgain(
    groups: Record<string, readonly string[]> = BRISBANE,
    shared: readonly string[] = ['Brisbane'],
  ) {
    const first = await startedAtRest(groups, shared);
    const brisbane = await groupId('Brisbane');
    const attempts = attemptsSoFar();
    const from = mark();
    const app = await restart(first);
    await waitFor(() => expect(attemptsOn(brisbane, attempts)).toHaveLength(1));
    const [attempt] = attemptsOn(brisbane, attempts);
    return { app, brisbane, attempts, from, attempt };
  }

  test('[SYNC-371.1] [SYNC-89.4] syncs a ledger once when the app starts and its connection is taken at once: the sync that opens the app is the one of the connection', async () => {
    const { brisbane, attempts, from } = await startsAgain();

    await expectConnected(brisbane, attempts);
    await waitFor(() =>
      expect(eventRequests(from)).toEqual([download(brisbane)]),
    );
    await msPass(HOUR);

    expect(eventRequests(from)).toEqual([download(brisbane)]);
  });

  test('[SYNC-371.1] [SYNC-89.4] downloads only once the connection is taken, not while the upgrade has no answer', async () => {
    roomsAre('silent');
    const { brisbane, attempt, from } = await startsAgain();

    await untilMsAfter(attempt, 1_000);
    expect(eventRequests(from)).toEqual([]);
    await roomTakes(brisbane);

    expect(attempt.state).toBe('open');
    await waitFor(() =>
      expect(eventRequests(from)).toEqual([download(brisbane)]),
    );
    await msPass(HOUR);
    expect(eventRequests(from)).toEqual([download(brisbane)]);
  });

  test('[SYNC-371.1] starts the sync that opens the app at once when the upgrade is refused', async () => {
    roomsAre('none');
    const { brisbane, attempt, from } = await startsAgain();

    await waitFor(() =>
      expect(eventRequests(from)).toEqual([download(brisbane)]),
    );

    expect(attempt.state).toBe('refused');
    // Before the next try, a second later, and long before the 2 seconds are over.
    expect(Date.now() - attempt.request.at).toBeLessThan(1_000);
  });

  test('[SYNC-371.1] waits 2 seconds for an upgrade that has no answer, and then syncs without it', async () => {
    roomsAre('silent');
    const { brisbane, attempt, from } = await startsAgain();

    await untilMsAfter(attempt, 1_999);
    expect(eventRequests(from)).toEqual([]);
    await msPass(1);

    await waitFor(() =>
      expect(eventRequests(from)).toEqual([download(brisbane)]),
    );
    expect(attempt.state).toBe('connecting');
  });

  test('[SYNC-371.1] syncs once more when the connection is taken after the 2 seconds', async () => {
    roomsAre('silent');
    const { brisbane, attempt, from } = await startsAgain();
    await untilMsAfter(attempt, 3_000);
    await waitFor(() => expect(downloads(from)).toHaveLength(1));

    await roomTakes(brisbane);

    await waitFor(() => expect(downloads(from)).toHaveLength(2));
    await msPass(HOUR);
    expect(downloads(from)).toHaveLength(2);
  });

  test('[SYNC-371.1] lets each ledger wait for its own connection', async () => {
    roomsAre('silent');
    const { brisbane, attempt, from, attempts } = await startsAgain(
      WITH_TOKYO,
      ['Brisbane', 'Tokyo'],
    );
    const tokyo = await groupId('Tokyo');
    await waitFor(() => expect(attemptsOn(tokyo, attempts)).toHaveLength(1));

    await roomTakes(brisbane);
    await waitFor(() =>
      expect(eventRequests(from)).toEqual([download(brisbane)]),
    );
    await untilMsAfter(attempt, 1_999);
    expect(eventRequests(from)).toEqual([download(brisbane)]);
    await msPass(1);

    await waitFor(() =>
      expect(eventRequests(from)).toEqual([
        download(brisbane),
        download(tokyo),
      ]),
    );
  });

  test('[SYNC-371.1] [SYNC-89.4] syncs a ledger once when the app comes back from the background and its new connection is taken', async () => {
    const { brisbane, attempts } = await connected();
    await goesToBackground();
    const from = mark();

    await comesToForeground();
    await expectConnected(brisbane, attempts);
    await comesToRest();
    await msPass(HOUR);

    expect(eventRequests(from)).toEqual([download(brisbane)]);
  });

  test('[SYNC-371.1] syncs a group once as its connection is taken after it became a shared ledger', async () => {
    const first = await startedAtRest(WITH_TOKYO, ['Brisbane']);
    await restart(first);
    await comesToRest();
    const from = mark();

    const tokyo = await shareAsInvited('Tokyo');
    await expectConnected(tokyo);
    await comesToRest();

    expect(downloads(from)).toEqual([download(tokyo)]);
  });

  test('[SYNC-371.1] does not wait on a phone whose authorization has lapsed: its ledger is a read-only copy at once', async () => {
    const { app, brisbane, attempts } = await connected();
    const seed = secureStoreEntries().find(
      ({ key }) => !key.startsWith('group-key.'),
    )!;
    removeSecureStoreEntry(seed.key);

    await restart(app);
    const started = Date.now();
    await waitFor(async () =>
      expect(await readOnlyCopyOf(appDatabase(), brisbane)).toMatchObject({
        reason: 'lapsed',
      }),
    );

    expect(Date.now() - started).toBeLessThan(2_000);
    expect(attemptsOn(brisbane, attempts)).toHaveLength(1);
  });
});

describe('SYNC-89.4', () => {
  test('[SYNC-89.4] sends the API nothing and opens no connection for two hours with its connection up and no notice: it only pings', async () => {
    const { brisbane, connection, attempts, from } = await connected();
    const calls = fetchCalls();

    await msPass(HOUR);
    await tapTab('Groups');
    await tapTab('Expenses');
    await msPass(HOUR);

    expect(fetchCalls()).toBe(calls);
    expect(eventRequests(from)).toEqual([]);
    expect(attemptsOn(brisbane, attempts)).toHaveLength(1);
    expect(connection.state).toBe('open');
    expect(pingsOn(connection)).toBeGreaterThanOrEqual(239);
    expect(new Set(connection.fromApp)).toEqual(new Set(['ping']));
  });
});
