import { randomUUID } from 'node:crypto';
import { isGroupRefusal } from '@shared-expense/domain/api';
import type { NodeServer } from '../../src/node';
import {
  CASEY,
  T,
  TAYLOR,
  databaseContents,
  expectRefused,
  registered,
  send,
  setTime,
  signedBy,
  timesDeviceIdStored,
  type Answer,
  type Phone,
} from './sharing-api';
import {
  BRISBANE,
  NOT_A_MEMBER,
  REQUEST,
  TOKYO,
  addMember,
  call,
  callOn,
  createGroup,
  download,
  event,
  expectCreated,
  expectGroupRefused,
  expectPage,
  expectUploaded,
  leavingGroupsAsTheyWere,
  ownServer,
  relayedFrom,
  upload,
  useSyncApi,
} from './sync-api';
import { cleanUpAt, valuesAddedSince } from './sync-cleanup-api';
import { expectLeft, leave } from './sharing-removal-api';

// How many groups one phone may create (issue 309): a phone with five records of creating
// a group within 24 hours of the API's time is refused a sixth, so that no phone can fill
// the database with groups of 10 MiB each. A record holds the phone and the API's time,
// and no group ID, so it outlives the group; the cleanup deletes it once it is 24 hours
// old. Only creating counts: being a member device of a group, and uploading or
// downloading, do not.

useSyncApi();

const DAY = 86_400_000;

/**
 * How many times the tests of requests that arrive together run their round, each a day
 * after the one before, so that the phone starts every round with no record that counts.
 * One device's requests already take turns while the API checks them, so the requests of
 * a round rarely overlap where the limit is checked: an API that counts and then creates
 * in separate steps, with no lock, passes most single rounds and fails these.
 */
const ROUNDS_OF_EIGHT = 500;
const ROUNDS_OF_THE_FIFTH = 50;
/**
 * Rounds in which two phones create the same five IDs together. A request refused because
 * the other phone created the ID can count wrongly only when the two met in the database,
 * which happens in some rounds and not others.
 */
const ROUNDS_OF_THE_SAME_IDS = 30;

/** Long enough for the rounds above on a busy machine. */
const ROUNDS_TIMEOUT = 120_000;

/** The refusal of a sixth group, with how long the phone has to wait. */
const tooManyGroups = (retryAfterMs: number) => ({
  error: 'too-many-groups',
  retryAfterMs,
});

/** The answer is the event API's refusal for too many groups, with this wait (429). */
function expectTooManyGroups(answer: Answer, retryAfterMs: number) {
  expect(answer).toEqual({
    status: 429,
    body: tooManyGroups(retryAfterMs),
  });
  expect(isGroupRefusal(answer.body)).toBe(true);
}

/** `phone` creates a new group under a new ID, which the API creates; resolves with the ID. */
async function createdOne(phone: Phone): Promise<string> {
  const groupId = randomUUID();
  expectCreated(await createGroup(phone, groupId), groupId);
  return groupId;
}

/** `phone` creates `count` new groups at the API's time now; resolves with their IDs. */
async function createdMany(phone: Phone, count: number): Promise<string[]> {
  const ids: string[] = [];
  for (let made = 0; made < count; made += 1) ids.push(await createdOne(phone));
  return ids;
}

/**
 * `phone` creates new groups one after another at the API's time now until the API refuses
 * one for too many groups; resolves with how many it created. Every record that counts is
 * of this time, so the refusal waits a whole day.
 */
async function createdUntilRefused(phone: Phone): Promise<number> {
  for (let made = 0; made <= 5; made += 1) {
    const groupId = randomUUID();
    const answer = await createGroup(phone, groupId);
    if (answer.status !== 200) {
      expectTooManyGroups(answer, DAY);
      return made;
    }
    expectCreated(answer, groupId);
  }
  throw new Error('The API let a phone create a sixth group within a day');
}

describe('SYNC-378.1', () => {
  test('[SYNC-378.1] refuses the sixth group a phone creates within 24 hours, tells how long to wait, and creates nothing', async () => {
    const taylor = await registered(TAYLOR);
    const casey = await registered(CASEY);
    for (const at of [T, T + 1_000, T + 2_000, T + 3_000, T + 4_000]) {
      setTime(at);
      await createdOne(taylor);
    }
    setTime(T + 10_000);
    const sixth = randomUUID();

    const answer = await leavingGroupsAsTheyWere(() =>
      createGroup(taylor, sixth),
    );

    expectTooManyGroups(answer, DAY - 10_000);
    // No group came of it: Taylor's phone is no member device of it, and the ID is free.
    expectGroupRefused(await download(taylor, sixth, 0), NOT_A_MEMBER);
    expectCreated(await createGroup(casey, sixth), sixth);
  });

  test('[SYNC-378.1] lets the phone create one again once the first of the five is 24 hours old, and not before', async () => {
    const taylor = await registered(TAYLOR);
    for (const at of [T, T + 1_000, T + 2_000, T + 3_000, T + 4_000]) {
      setTime(at);
      await createdOne(taylor);
    }
    const sixth = randomUUID();

    setTime(T + DAY - 1);
    expectTooManyGroups(await createGroup(taylor, sixth), 1);

    setTime(T + DAY);
    expectCreated(await createGroup(taylor, sixth), sixth);
    // The record of T no longer counts; the one of T + 1,000 is now the first of five.
    expectTooManyGroups(await createGroup(taylor, randomUUID()), 1_000);
  });

  test('[SYNC-378.1] answers a member device that creates its own group again, at the limit, and changes nothing', async () => {
    const taylor = await registered(TAYLOR);
    const [first] = await createdMany(taylor, 5);
    setTime(T + 1_000);

    const again = await leavingGroupsAsTheyWere(() =>
      createGroup(taylor, first as string),
    );

    expectCreated(again, first as string);
    expectTooManyGroups(await createGroup(taylor, randomUUID()), DAY - 1_000);
  });

  test("[SYNC-378.1] refuses a phone at the limit another phone's group for not being a member, not for too many groups", async () => {
    const taylor = await registered(TAYLOR);
    const casey = await registered(CASEY);
    expectCreated(await createGroup(casey, TOKYO), TOKYO);
    await createdMany(taylor, 5);

    expectGroupRefused(await createGroup(taylor, TOKYO), NOT_A_MEMBER);
  });

  test('[SYNC-378.1] does not count a request to create a group that it refused, whatever the reason', async () => {
    const taylor = await registered(TAYLOR);
    const casey = await registered(CASEY);
    expectCreated(await createGroup(casey, TOKYO), TOKYO);
    for (let sent = 0; sent < 3; sent += 1) {
      expectRefused(await createGroup(taylor, randomUUID(), '{}'), REQUEST);
    }
    for (let sent = 0; sent < 2; sent += 1) {
      expectGroupRefused(await createGroup(taylor, TOKYO), NOT_A_MEMBER);
    }

    // Five groups, all created.
    await createdMany(taylor, 5);
  });

  test('[SYNC-378.1] does not count a refusal for too many groups', async () => {
    const taylor = await registered(TAYLOR);
    await createdMany(taylor, 4);
    setTime(T + 1_000);
    await createdOne(taylor);
    setTime(T + 2_000);
    for (let sent = 0; sent < 3; sent += 1) {
      expectTooManyGroups(await createGroup(taylor, randomUUID()), DAY - 2_000);
    }

    // The four of T are 24 hours old; the one of T + 1,000 and four new ones make five.
    setTime(T + DAY);
    await createdMany(taylor, 4);
    expectTooManyGroups(await createGroup(taylor, randomUUID()), 1_000);
  });

  test('[SYNC-378.1] still counts the groups the phone created after it has left them and they are deleted', async () => {
    const taylor = await registered(TAYLOR);
    const created = await createdMany(taylor, 5);
    setTime(T + 1_000);
    for (const groupId of created) {
      expectLeft(await leave(taylor, groupId), taylor);
    }
    // It was the only member device of each, so each group is gone (SHARING-255.1).
    for (const groupId of created) {
      expect(await timesDeviceIdStored(groupId)).toBe(0);
    }

    expectTooManyGroups(await createGroup(taylor, randomUUID()), DAY - 1_000);
  });

  test('[SYNC-378.1] counts each phone on its own', async () => {
    const taylor = await registered(TAYLOR);
    const casey = await registered(CASEY);
    await createdMany(taylor, 5);

    await createdOne(casey);
  });

  test('[SYNC-378.1] does not count the groups of another phone that the phone is a member device of and uploads to', async () => {
    const taylor = await registered(TAYLOR);
    const casey = await registered(CASEY);
    const caseys = await createdMany(casey, 5);
    for (const groupId of caseys) {
      await addMember(groupId, taylor);
      const a = event();
      expectUploaded(await upload(taylor, groupId, [a]), [a], [1]);
      expectPage(await download(taylor, groupId, 0), {
        events: relayedFrom(1, [a], { by: taylor, at: T }),
        more: false,
      });
    }

    await createdMany(taylor, 5);
    // Casey's phone, which created them, is at the limit.
    expectTooManyGroups(await createGroup(casey, randomUUID()), DAY);
  });

  test("[SYNC-378.1] counts from the API's time, not from the request time", async () => {
    const taylor = await registered(TAYLOR);
    for (let made = 0; made < 5; made += 1) {
      const groupId = randomUUID();
      const answer = await call(taylor, {
        method: 'PUT',
        path: `/groups/${groupId}`,
        timestampMs: T - 60_000,
      });
      expectCreated(answer, groupId);
    }
    setTime(T + 1_000);

    expectTooManyGroups(await createGroup(taylor, randomUUID()), DAY - 1_000);
  });

  test('[SYNC-378.1] leaves uploads and downloads of a phone at the limit as they are', async () => {
    const taylor = await registered(TAYLOR);
    expectCreated(await createGroup(taylor, BRISBANE), BRISBANE);
    await createdMany(taylor, 4);
    expectTooManyGroups(await createGroup(taylor, randomUUID()), DAY);
    const a = event();

    expectUploaded(await upload(taylor, BRISBANE, [a]), [a], [1]);
    expectPage(await download(taylor, BRISBANE, 0), {
      events: relayedFrom(1, [a], { by: taylor, at: T }),
      more: false,
    });
  });

  test(
    '[SYNC-378.1] creates five of eight groups whose requests arrive together, round after round, and none of the other three',
    async () => {
      const taylor = await registered(TAYLOR);
      const casey = await registered(CASEY);
      const createdPerRound: number[] = [];
      const otherAnswers: Answer[] = [];
      let firstRefused: string[] = [];

      for (let round = 0; round < ROUNDS_OF_EIGHT; round += 1) {
        setTime(T + round * DAY);
        const ids = Array.from({ length: 8 }, () => randomUUID());

        const answers = await Promise.all(
          ids.map((groupId) => createGroup(taylor, groupId)),
        );

        const created = answers.filter((answer) => answer.status === 200);
        createdPerRound.push(created.length);
        for (const [index, answer] of answers.entries()) {
          if (answer.status === 200)
            expectCreated(answer, ids[index] as string);
          else otherAnswers.push(answer);
        }
        if (round === 0) {
          firstRefused = ids.filter(
            (_, index) => answers[index]?.status !== 200,
          );
        }
      }

      expect(createdPerRound.filter((count) => count !== 5)).toEqual([]);
      for (const answer of otherAnswers) expectTooManyGroups(answer, DAY);
      // The three IDs of the first round that were refused have no group: Casey's phone
      // creates each.
      expect(firstRefused).toHaveLength(3);
      for (const groupId of firstRefused) {
        expectCreated(await createGroup(casey, groupId), groupId);
      }
    },
    ROUNDS_TIMEOUT,
  );

  test(
    "[SYNC-378.1] counts one record for requests that create the phone's fifth group together, round after round",
    async () => {
      const taylor = await registered(TAYLOR);
      const fifthAnswers: { round: number; status: number }[] = [];

      for (let round = 0; round < ROUNDS_OF_THE_FIFTH; round += 1) {
        setTime(T + round * DAY);
        await createdMany(taylor, 4);
        const fifth = randomUUID();

        const answers = await Promise.all(
          Array.from({ length: 5 }, () => createGroup(taylor, fifth)),
        );

        for (const answer of answers) {
          if (answer.status !== 200) {
            fifthAnswers.push({ round, status: answer.status });
          } else expectCreated(answer, fifth);
        }
        expectTooManyGroups(await createGroup(taylor, randomUUID()), DAY);
      }

      expect(fifthAnswers).toEqual([]);
    },
    ROUNDS_TIMEOUT,
  );

  test(
    '[SYNC-378.1] [SYNC-47.2] counts no record for a phone whose request for a group ID another phone created together with it was refused, round after round',
    async () => {
      const taylor = await registered(TAYLOR);
      const casey = await registered(CASEY);
      // A server each, so that the two phones' requests for one ID really meet in the
      // database: through one server they mostly queue for its connections.
      const [forTaylor, forCasey] = await Promise.all([
        ownServer(),
        ownServer(),
      ]);
      const created = (server: NodeServer, phone: Phone, groupId: string) =>
        callOn(server, phone, { method: 'PUT', path: `/groups/${groupId}` });
      const miscounted: {
        round: number;
        taylorWon: number;
        taylorAfter: number;
        caseyAfter: number;
      }[] = [];

      for (let round = 0; round < ROUNDS_OF_THE_SAME_IDS; round += 1) {
        setTime(T + round * DAY);
        const ids = Array.from({ length: 5 }, () => randomUUID());

        const answers = await Promise.all(
          ids.flatMap((groupId) => [
            created(forTaylor, taylor, groupId),
            created(forCasey, casey, groupId),
          ]),
        );

        let taylorWon = 0;
        for (const [index, groupId] of ids.entries()) {
          const byTaylor = answers[index * 2] as Answer;
          const byCasey = answers[index * 2 + 1] as Answer;
          const [won, lost] =
            byTaylor.status === 200 ? [byTaylor, byCasey] : [byCasey, byTaylor];
          expectCreated(won, groupId);
          expectGroupRefused(lost, NOT_A_MEMBER);
          if (won === byTaylor) taylorWon += 1;
        }
        const taylorAfter = await createdUntilRefused(taylor);
        const caseyAfter = await createdUntilRefused(casey);
        if (taylorAfter !== 5 - taylorWon || caseyAfter !== taylorWon) {
          miscounted.push({ round, taylorWon, taylorAfter, caseyAfter });
        }
      }

      expect(miscounted).toEqual([]);
    },
    ROUNDS_TIMEOUT,
  );
});

describe('SYNC-47.2', () => {
  test('[SYNC-47.2] lets the other phone have each of five IDs that two phones create together when one of them is at the limit', async () => {
    const taylor = await registered(TAYLOR);
    const casey = await registered(CASEY);
    await createdMany(taylor, 5);

    for (const groupId of Array.from({ length: 5 }, () => randomUUID())) {
      const [taylors, caseys] = await Promise.all([
        createGroup(taylor, groupId),
        createGroup(casey, groupId),
      ]);

      expectCreated(caseys, groupId);
      if (taylors.status === 429) expectTooManyGroups(taylors, DAY);
      else expectGroupRefused(taylors, NOT_A_MEMBER);
      expectPage(await download(casey, groupId, 0), {
        events: [],
        more: false,
      });
      expectGroupRefused(await download(taylor, groupId, 0), NOT_A_MEMBER);
    }
  });

  test('[SYNC-47.2] creates no group when both phones that create one ID together are at the limit', async () => {
    const taylor = await registered(TAYLOR);
    const casey = await registered(CASEY);
    await createdMany(taylor, 5);
    await createdMany(casey, 5);

    const answers = await Promise.all([
      createGroup(taylor, TOKYO),
      createGroup(casey, TOKYO),
    ]);

    for (const answer of answers) expectTooManyGroups(answer, DAY);
    setTime(T + DAY);
    expectCreated(await createGroup(casey, TOKYO), TOKYO);
  });
});

describe('SYNC-379.1', () => {
  test('[SYNC-379.1] deletes the record of creating a group once it is 24 hours old, not a millisecond before', async () => {
    const taylor = await registered(TAYLOR);
    const before = await databaseContents();
    setTime(T + 5_000);
    expectCreated(await createGroup(taylor, TOKYO), TOKYO);
    setTime(T + 6_000);
    expectLeft(await leave(taylor, TOKYO), taylor);

    // The records of the two requests are gone by then (SYNC-143.1); the record of
    // creating Tokyo is not.
    await cleanUpAt(T + 5_000 + DAY - 1);
    const aDayLess = await valuesAddedSince(before);
    await cleanUpAt(T + 5_000 + DAY);
    const aDay = await valuesAddedSince(before);

    expect(aDayLess.size).toBeGreaterThan(0);
    expect(aDay).toEqual(new Set());
  });

  test('[SYNC-379.1] leaves [SYNC-378.1] the count of a phone that created five groups within 24 hours as it is', async () => {
    const taylor = await registered(TAYLOR);
    await createdMany(taylor, 5);
    const sixth = randomUUID();

    await cleanUpAt(T + DAY - 1);
    setTime(T + DAY - 1);
    expectTooManyGroups(await createGroup(taylor, sixth), 1);
    await cleanUpAt(T + DAY);
    setTime(T + DAY);
    expectCreated(await createGroup(taylor, sixth), sixth);
  });
});

describe('SHARING-42.2', () => {
  test('[SHARING-42.2] keeps no group ID with the record of creating a group, which still counts once the group is deleted', async () => {
    const casey = await registered(CASEY);
    expectCreated(await createGroup(casey, TOKYO), TOKYO);
    expect(await timesDeviceIdStored(TOKYO)).toBeGreaterThan(0);

    expectLeft(await leave(casey, TOKYO), casey);

    expect(await timesDeviceIdStored(TOKYO)).toBe(0);
    await createdMany(casey, 4);
    expectTooManyGroups(await createGroup(casey, randomUUID()), DAY);
  });
});

describe('SYNC-60.3', () => {
  test('[SYNC-60.3] refuses a request to create a group that is written wrongly for that before too many groups, and a refusal for too many groups uses its nonce', async () => {
    const taylor = await registered(TAYLOR);
    await createdMany(taylor, 5);
    setTime(T + 1_000);
    const groupId = randomUUID();

    expectRefused(await createGroup(taylor, groupId, '{}'), REQUEST);
    expectRefused(
      await call(taylor, {
        method: 'PUT',
        path: `/groups/${groupId}?name=Osaka`,
      }),
      REQUEST,
    );
    const request = signedBy(taylor, {
      method: 'PUT',
      path: `/groups/${groupId}`,
    });
    expectTooManyGroups(await send(request), DAY - 1_000);
    expectRefused(await send(request), { error: 'replayed' });
  });
});
