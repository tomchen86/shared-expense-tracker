import {
  HOUR,
  NOW,
  everythingIn,
  setApiTime,
  twoPhones,
} from './sync-loop-app';
import {
  answerNext,
  endSnapshotWorld,
  faultsLeft,
  fetched,
  neverAnswer,
  neverAnswered,
  newcomer,
  noAnswerTo,
  seenMark,
  seenRequests,
  seenSince,
  sendSnapshot,
  sentSnapshot,
  startSnapshotWorld,
  takeSnapshot,
  whileItRuns,
  type PhoneTime,
  type Which,
} from './sync-snapshot-app';

// Runs in Node against the real API (sync-loop-app, sync-snapshot-app): what a phone does
// when the API answers a chunk of a snapshot with a status from 500 to 599 (SYNC-377.1).
// The phone's waits are faked, so a test lets 2 and 5 seconds pass a millisecond at a time;
// the requests the tests do not answer themselves reach the API as always.

jest.mock(
  'expo-secure-store',
  () =>
    jest
      .requireActual<typeof import('./sync-loop-app')>('./sync-loop-app')
      .secureStoreOfStartingPhone(),
  { virtual: true },
);

jest.mock(
  'expo-crypto',
  () =>
    jest.requireActual<typeof import('./sync-loop-app')>('./sync-loop-app')
      .randomSource,
  { virtual: true },
);

jest.mock('../../src/storage/expo', () => ({}));
jest.mock('../../src/storage/expo-files', () => ({}));

beforeEach(startSnapshotWorld);
afterEach(endSnapshotWorld);

/** Twelve expenses whose titles make the ledger's snapshot three chunks. */
const LONG_TITLES = Array.from({ length: 12 }, (_, index) =>
  String(index).padStart(2, '0').padEnd(60_000, 'x'),
);

const UPLOADED = expect.objectContaining({ outcome: 'uploaded' });
const FAILED = { outcome: 'failed' };
const IMPORTED = { outcome: 'imported' };

/** Taylor's phone, whose Brisbane makes a snapshot of three chunks, and the new phone it is for. */
async function threeChunks() {
  const setup = await twoPhones({ expenses: LONG_TITLES });
  return { ...setup, c: await newcomer(setup) };
}

/** The same, with the snapshot uploaded: the new phone has three chunks to download. */
async function threeChunksToDownload() {
  const world = await threeChunks();
  await sentSnapshot(world.a, world.c);
  return world;
}

/** The request times the requests for `which` since `from` are signed with, in order. */
const timesOf = (from: number, which: Which) =>
  seenRequests(from)
    .filter((request) => request.which === which)
    .map((request) => request.timestamp);

/** Waits until the phone has handed `count` requests of the snapshot API to the network since `from`. */
const untilSeen = (time: PhoneTime, from: number, count: number) =>
  time.until(
    () => seenSince(from).length >= count,
    `request ${count} of the snapshot API`,
  );

describe('SYNC-377.1', () => {
  test('[SYNC-377.1] sends an uploaded chunk again 2,000 ms after status 503, the same request signed anew, and goes on with the upload', async () => {
    const { a, c } = await threeChunks();
    answerNext('PUT', 1, 503, '');
    const from = seenMark();

    const result = await whileItRuns(
      a,
      () => sendSnapshot(a, c),
      async (time) => {
        await untilSeen(time, from, 2);
        await time.pass(1_999);
        expect(seenSince(from)).toEqual([0, 1]);
        await time.pass(1);
        expect(seenSince(from).slice(0, 3)).toEqual([0, 1, 1]);
      },
    );

    expect(result).toEqual(UPLOADED);
    expect(faultsLeft()).toBe(0);
    expect(seenSince(from)).toEqual([0, 1, 1, 2]);
    const [, first, again] = seenRequests(from);
    expect(again.method).toBe('PUT');
    expect(again.path).toBe(first.path);
    expect(again.body).toBe(first.body);
    expect(again.body.length).toBeGreaterThan(0);
    expect([first.timestamp, again.timestamp]).toEqual([NOW, NOW + 2_000]);
    expect(again.nonce).toMatch(/^[0-9a-f]{32}$/);
    expect(again.nonce).not.toBe(first.nonce);
    expect((await fetched(c))?.snapshotId).toBe(
      (result as { snapshotId: string }).snapshotId,
    );
  });

  test('[SYNC-377.1] sends an uploaded chunk a third time 5,000 ms after a second status from 500 to 599, and goes on once it is stored', async () => {
    const { a, c } = await threeChunks();
    answerNext('PUT', 1, 503, '');
    answerNext('PUT', 1, 500, '');
    const from = seenMark();

    const result = await whileItRuns(
      a,
      () => sendSnapshot(a, c),
      async (time) => {
        await untilSeen(time, from, 2);
        await time.pass(2_000);
        expect(seenSince(from)).toEqual([0, 1, 1]);
        await time.pass(4_999);
        expect(seenSince(from)).toEqual([0, 1, 1]);
        await time.pass(1);
        expect(seenSince(from).slice(0, 4)).toEqual([0, 1, 1, 1]);
      },
    );

    expect(result).toEqual(UPLOADED);
    expect(seenSince(from)).toEqual([0, 1, 1, 1, 2]);
    expect(timesOf(from, 1)).toEqual([NOW, NOW + 2_000, NOW + 7_000]);
    expect((await fetched(c))?.snapshotId).toBe(
      (result as { snapshotId: string }).snapshotId,
    );
  });

  test('[SYNC-377.1] [SYNC-118.2] reports a failure after a third status 503 for one uploaded chunk, sends nothing more of that snapshot, and uploads a new one later', async () => {
    const { a, c } = await threeChunks();
    answerNext('PUT', 1, 503, '');
    answerNext('PUT', 1, 503, '');
    answerNext('PUT', 1, 503, '');
    const from = seenMark();

    const result = await whileItRuns(
      a,
      () => sendSnapshot(a, c),
      async (time) => {
        await untilSeen(time, from, 2);
        await time.pass(2_000);
        expect(seenSince(from)).toEqual([0, 1, 1]);
        expect(time.ended()).toBe(false);
        await time.pass(5_000);
        expect(seenSince(from)).toEqual([0, 1, 1, 1]);
        expect(time.ended()).toBe(true);
        await time.pass(60_000);
      },
    );

    expect(result).toEqual(FAILED);
    expect(faultsLeft()).toBe(0);
    expect(seenSince(from)).toEqual([0, 1, 1, 1]);
    expect(await fetched(c)).toBeUndefined();

    const again = seenMark();
    const second = await sentSnapshot(a, c);
    expect(seenSince(again)).toEqual([0, 1, 2]);
    expect(seenRequests(again)[0].path).not.toBe(seenRequests(from)[0].path);
    expect((await fetched(c))?.snapshotId).toBe(second.snapshotId);
  });

  test('[SYNC-377.1] gives each chunk of an upload its own two sends again', async () => {
    const { a, c } = await threeChunks();
    answerNext('PUT', 0, 502, '');
    answerNext('PUT', 1, 503, '');
    answerNext('PUT', 1, 503, '');
    answerNext('PUT', 2, 504, '');
    const from = seenMark();

    const result = await whileItRuns(
      a,
      () => sendSnapshot(a, c),
      async (time) => {
        await untilSeen(time, from, 1);
        await time.pass(2_000);
        expect(seenSince(from).slice(0, 2)).toEqual([0, 0]);
        await untilSeen(time, from, 3);
        await time.pass(2_000);
        expect(seenSince(from)).toEqual([0, 0, 1, 1]);
        await time.pass(5_000);
        expect(seenSince(from).slice(0, 5)).toEqual([0, 0, 1, 1, 1]);
        await untilSeen(time, from, 6);
        await time.pass(2_000);
      },
    );

    expect(result).toEqual(UPLOADED);
    expect(faultsLeft()).toBe(0);
    expect(seenSince(from)).toEqual([0, 0, 1, 1, 1, 2, 2]);
    expect((await fetched(c))?.snapshotId).toBe(
      (result as { snapshotId: string }).snapshotId,
    );
  });

  test.each<[number, string]>([
    [500, ''],
    [502, 'oops'],
    [503, '{"error":"snapshots-full"}'],
    [504, ''],
    [599, ''],
  ])(
    '[SYNC-377.1] sends chunk 0 again after status %d, whatever the answer holds',
    async (status, body) => {
      const setup = await twoPhones({ expenses: ['Dinner'] });
      const { a } = setup;
      const c = await newcomer(setup);
      answerNext('PUT', 0, status, body);
      const from = seenMark();

      const result = await whileItRuns(
        a,
        () => sendSnapshot(a, c),
        async (time) => {
          await untilSeen(time, from, 1);
          await time.pass(1_999);
          expect(seenSince(from)).toEqual([0]);
          await time.pass(1);
          expect(seenSince(from)).toEqual([0, 0]);
        },
      );

      expect(result).toEqual(UPLOADED);
      expect(seenRequests(from)[1].path).toBe(seenRequests(from)[0].path);
    },
  );

  test('[SYNC-377.1] [SYNC-118.2] does not send a chunk again after status 499: the upload fails at once', async () => {
    const { a, c } = await threeChunks();
    answerNext('PUT', 0, 499, '');
    const from = seenMark();

    const result = await whileItRuns(
      a,
      () => sendSnapshot(a, c),
      async (time) => {
        await time.until(() => time.ended(), 'the upload to end');
        await time.pass(10_000);
      },
    );

    expect(result).toEqual(FAILED);
    expect(seenSince(from)).toEqual([0]);
    expect(seenRequests(from)[0].timestamp).toBe(NOW);
  });

  test.each<[string, number[], number[]]>([
    ['once, 2,000 ms after status 503', [503], [NOW, NOW + 2_000]],
    [
      'twice, 2,000 and then 5,000 ms after statuses 503 and 500',
      [503, 500],
      [NOW, NOW + 2_000, NOW + 7_000],
    ],
  ])(
    '[SYNC-377.1] asks for a downloaded chunk again %s, goes on with the download and takes the snapshot in',
    async (_case, statuses, times) => {
      const { c } = await threeChunksToDownload();
      for (const status of statuses) answerNext('GET', 1, status, '');
      const from = seenMark();

      const result = await whileItRuns(
        c,
        () => takeSnapshot(c),
        async (time) => {
          await untilSeen(time, from, 3);
          await time.pass(1_999);
          expect(seenSince(from)).toEqual(['ask', 0, 1]);
          await time.pass(1);
          expect(seenSince(from).slice(0, 4)).toEqual(['ask', 0, 1, 1]);
          if (statuses.length === 2) {
            await time.pass(4_999);
            expect(seenSince(from)).toEqual(['ask', 0, 1, 1]);
            await time.pass(1);
            expect(seenSince(from).slice(0, 5)).toEqual(['ask', 0, 1, 1, 1]);
          }
        },
      );

      expect(result).toEqual(IMPORTED);
      expect(seenSince(from)).toEqual([
        'ask',
        0,
        ...times.map(() => 1 as const),
        2,
      ]);
      expect(timesOf(from, 1)).toEqual(times);
      const asked = seenRequests(from).filter(({ which }) => which === 1);
      expect(new Set(asked.map(({ path }) => path)).size).toBe(1);
      expect(new Set(asked.map(({ nonce }) => nonce)).size).toBe(times.length);
    },
  );

  test('[SYNC-377.1] [SYNC-122.2] reports a failure after a third status 503 for one downloaded chunk, writes nothing, and starts over the next time', async () => {
    const { c } = await threeChunksToDownload();
    const before = everythingIn(c);
    answerNext('GET', 1, 503, '');
    answerNext('GET', 1, 503, '');
    answerNext('GET', 1, 503, '');
    const from = seenMark();

    const result = await whileItRuns(
      c,
      () => takeSnapshot(c),
      async (time) => {
        await untilSeen(time, from, 3);
        await time.pass(2_000);
        expect(seenSince(from)).toEqual(['ask', 0, 1, 1]);
        expect(time.ended()).toBe(false);
        await time.pass(5_000);
        expect(seenSince(from)).toEqual(['ask', 0, 1, 1, 1]);
        expect(time.ended()).toBe(true);
        await time.pass(60_000);
      },
    );

    expect(result).toEqual(FAILED);
    expect(faultsLeft()).toBe(0);
    expect(seenSince(from)).toEqual(['ask', 0, 1, 1, 1]);
    expect(everythingIn(c)).toEqual(before);

    const again = seenMark();
    expect(await takeSnapshot(c)).toEqual(IMPORTED);
    expect(seenSince(again)).toEqual(['ask', 0, 1, 2]);
  });

  test('[SYNC-377.1] [SYNC-122.2] does not ask again whether there is a snapshot after status 503: the import fails at once', async () => {
    const { c } = await threeChunksToDownload();
    const before = everythingIn(c);
    answerNext('GET', 'ask', 503, '');
    const from = seenMark();

    const result = await whileItRuns(
      c,
      () => takeSnapshot(c),
      async (time) => {
        await time.until(() => time.ended(), 'the import to end');
        await time.pass(10_000);
      },
    );

    expect(result).toEqual(FAILED);
    expect(seenSince(from)).toEqual(['ask']);
    expect(everythingIn(c)).toEqual(before);
  });

  test('[SYNC-377.1] changes nothing on the phone while it waits to send an uploaded chunk again', async () => {
    const { a, c } = await threeChunks();
    const before = everythingIn(a);
    answerNext('PUT', 1, 503, '');
    const from = seenMark();

    const result = await whileItRuns(
      a,
      () => sendSnapshot(a, c),
      async (time) => {
        await untilSeen(time, from, 2);
        await time.pass(1_000);
        expect(time.ended()).toBe(false);
        expect(seenSince(from)).toEqual([0, 1]);
        expect(everythingIn(a)).toEqual(before);
        await time.pass(1_000);
      },
    );

    expect(result).toEqual(UPLOADED);
    expect(everythingIn(a)).toEqual(before);
  });

  test('[SYNC-377.1] changes nothing on the phone while it waits to ask for a downloaded chunk again', async () => {
    const { c } = await threeChunksToDownload();
    const before = everythingIn(c);
    answerNext('GET', 1, 503, '');
    const from = seenMark();

    const result = await whileItRuns(
      c,
      () => takeSnapshot(c),
      async (time) => {
        await untilSeen(time, from, 3);
        await time.pass(1_000);
        expect(time.ended()).toBe(false);
        expect(seenSince(from)).toEqual(['ask', 0, 1]);
        expect(everythingIn(c)).toEqual(before);
        await time.pass(1_000);
      },
    );

    expect(result).toEqual(IMPORTED);
  });

  test('[SYNC-377.1] [SYNC-118.2] fails at once, with no third send, when the chunk it sends again gets no answer', async () => {
    const { a, c } = await threeChunks();
    answerNext('PUT', 1, 503, '');
    noAnswerTo('PUT', 1);
    const from = seenMark();

    const result = await whileItRuns(
      a,
      () => sendSnapshot(a, c),
      async (time) => {
        await untilSeen(time, from, 2);
        await time.pass(2_000);
        expect(seenSince(from)).toEqual([0, 1, 1]);
        expect(time.ended()).toBe(true);
        await time.pass(60_000);
      },
    );

    expect(result).toEqual(FAILED);
    expect(faultsLeft()).toBe(0);
    expect(seenSince(from)).toEqual([0, 1, 1]);
  });

  test('[SYNC-377.1] gives up the chunk it sends again when that has had no answer for 60 seconds of its own', async () => {
    const { a, c } = await threeChunks();
    answerNext('PUT', 1, 503, '');
    neverAnswer('PUT', 1);
    const from = seenMark();

    const result = await whileItRuns(
      a,
      () => sendSnapshot(a, c),
      async (time) => {
        await untilSeen(time, from, 2);
        await time.pass(2_000);
        expect(seenSince(from)).toEqual([0, 1, 1]);
        expect(neverAnswered()).toBe(1);
        // 60 seconds from when it was sent again, not from the first send.
        await time.pass(59_999);
        expect(time.ended()).toBe(false);
        await time.pass(1);
        expect(time.ended()).toBe(true);
      },
    );

    expect(result).toEqual(FAILED);
    expect(seenSince(from)).toEqual([0, 1, 1]);
  });

  test('[SYNC-377.1] [SYNC-118.2] reports that the snapshots are full when the chunk it sends again is refused for that, with no third send', async () => {
    const { a, c } = await threeChunks();
    answerNext('PUT', 1, 503, '');
    answerNext('PUT', 1, 413, { error: 'snapshots-full' });
    const from = seenMark();

    const result = await whileItRuns(
      a,
      () => sendSnapshot(a, c),
      async (time) => {
        await untilSeen(time, from, 2);
        await time.pass(2_000);
        expect(seenSince(from)).toEqual([0, 1, 1]);
        await time.pass(60_000);
      },
    );

    expect(result).toEqual({ outcome: 'snapshots-full' });
    expect(faultsLeft()).toBe(0);
    expect(seenSince(from)).toEqual([0, 1, 1]);
  });

  test('[SYNC-377.1] [SYNC-122.2] fails, with no third request, when the chunk it asks for again is refused because there is no snapshot', async () => {
    const { c } = await threeChunksToDownload();
    const before = everythingIn(c);
    answerNext('GET', 1, 503, '');
    answerNext('GET', 1, 404, { error: 'no-snapshot' });
    const from = seenMark();

    const result = await whileItRuns(
      c,
      () => takeSnapshot(c),
      async (time) => {
        await untilSeen(time, from, 3);
        await time.pass(2_000);
        expect(seenSince(from)).toEqual(['ask', 0, 1, 1]);
        await time.pass(60_000);
      },
    );

    expect(result).toEqual(FAILED);
    expect(faultsLeft()).toBe(0);
    expect(seenSince(from)).toEqual(['ask', 0, 1, 1]);
    expect(everythingIn(c)).toEqual(before);
  });

  test('[SYNC-377.1] waits as long as the API says when the chunk it sends again is refused for too many requests, and then goes on', async () => {
    const { a, c } = await threeChunks();
    answerNext('PUT', 1, 503, '');
    answerNext('PUT', 1, 429, {
      error: 'too-many-requests',
      retryAfterMs: 3_000,
    });
    const from = seenMark();

    const result = await whileItRuns(
      a,
      () => sendSnapshot(a, c),
      async (time) => {
        await untilSeen(time, from, 2);
        await time.pass(2_000);
        expect(seenSince(from)).toEqual([0, 1, 1]);
        await time.pass(2_999);
        expect(seenSince(from)).toEqual([0, 1, 1]);
        await time.pass(1);
        expect(seenSince(from).slice(0, 4)).toEqual([0, 1, 1, 1]);
      },
    );

    expect(result).toEqual(UPLOADED);
    expect(seenSince(from)).toEqual([0, 1, 1, 1, 2]);
    expect(timesOf(from, 1)).toEqual([NOW, NOW + 2_000, NOW + 5_000]);
    expect((await fetched(c))?.snapshotId).toBe(
      (result as { snapshotId: string }).snapshotId,
    );
  });

  test('[SYNC-377.1] does not count the send after a wait for too many requests as one of the two: a status 503 for it is followed by the 5,000 ms wait', async () => {
    const { a, c } = await threeChunks();
    answerNext('PUT', 1, 503, '');
    answerNext('PUT', 1, 429, {
      error: 'too-many-requests',
      retryAfterMs: 1_000,
    });
    answerNext('PUT', 1, 503, '');
    const from = seenMark();

    const result = await whileItRuns(
      a,
      () => sendSnapshot(a, c),
      async (time) => {
        await untilSeen(time, from, 2);
        await time.pass(2_000);
        expect(seenSince(from)).toEqual([0, 1, 1]);
        await time.pass(1_000);
        expect(seenSince(from)).toEqual([0, 1, 1, 1]);
        expect(time.ended()).toBe(false);
        await time.pass(4_999);
        expect(seenSince(from)).toEqual([0, 1, 1, 1]);
        await time.pass(1);
        expect(seenSince(from).slice(0, 5)).toEqual([0, 1, 1, 1, 1]);
      },
    );

    expect(result).toEqual(UPLOADED);
    expect(faultsLeft()).toBe(0);
    expect(seenSince(from)).toEqual([0, 1, 1, 1, 1, 2]);
    expect(timesOf(from, 1)).toEqual([
      NOW,
      NOW + 2_000,
      NOW + 3_000,
      NOW + 8_000,
    ]);
  });

  test('[SYNC-377.1] takes the API’s time when the chunk it sends again is refused for its clock, sends it once more at once, and goes on', async () => {
    const { a, c } = await threeChunks();
    answerNext('PUT', 1, 503, '');
    answerNext('PUT', 1, 401, {
      error: 'clock',
      serverTimeMs: NOW + 2_000 + HOUR,
    });
    const from = seenMark();

    const result = await whileItRuns(
      a,
      () => sendSnapshot(a, c),
      async (time) => {
        await untilSeen(time, from, 2);
        // From here on the API is an hour ahead of the phone.
        setApiTime(NOW + 2_000 + HOUR);
        await time.pass(2_000);
        expect(seenSince(from).slice(0, 4)).toEqual([0, 1, 1, 1]);
      },
    );

    expect(result).toEqual(UPLOADED);
    expect(seenSince(from)).toEqual([0, 1, 1, 1, 2]);
    expect(timesOf(from, 1)).toEqual([NOW, NOW + 2_000, NOW + 2_000 + HOUR]);
    expect(timesOf(from, 2)).toEqual([NOW + 2_000 + HOUR]);
  });
});
