import { randomUUID } from 'node:crypto';
import { isGroupRefusal } from '@shared-expense/domain/api';
import {
  CASEY,
  T,
  TAYLOR,
  expectRefused,
  registered,
  send,
  setTime,
  signedBy,
  type Answer,
  type Phone,
} from './sharing-api';
import {
  BRISBANE,
  NOT_A_MEMBER,
  REQUEST,
  TOKYO,
  call,
  createGroup,
  download,
  event,
  expectCreated,
  expectGroupRefused,
  expectPage,
  expectUploaded,
  leavingGroupsAsTheyWere,
  relayedFrom,
  upload,
  useSyncApi,
} from './sync-api';
import { expectLeft, leave } from './sharing-removal-api';

// How many groups one phone may create (issue 309): a phone that has created five within
// 24 hours of the API's time is refused a sixth, so that no phone can fill the database
// with groups of 10 MiB each. Only creating counts: being a member device of a group, and
// uploading or downloading, do not.

useSyncApi();

const DAY = 86_400_000;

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
    // The one of T no longer counts; the one of T + 1,000 is now the first of five.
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

  test('[SYNC-378.1] still counts the groups the phone created after it has left them', async () => {
    const taylor = await registered(TAYLOR);
    const created = await createdMany(taylor, 5);
    setTime(T + 1_000);
    for (const groupId of created) {
      expectLeft(await leave(taylor, groupId), taylor);
    }

    expectTooManyGroups(await createGroup(taylor, randomUUID()), DAY - 1_000);
  });

  test('[SYNC-378.1] counts each phone on its own', async () => {
    const taylor = await registered(TAYLOR);
    const casey = await registered(CASEY);
    await createdMany(taylor, 5);

    await createdOne(casey);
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

  test('[SYNC-378.1] creates five of eight groups whose requests arrive together, and none of the other three', async () => {
    const taylor = await registered(TAYLOR);
    const ids = Array.from({ length: 8 }, () => randomUUID());

    const answers = await Promise.all(
      ids.map((groupId) => createGroup(taylor, groupId)),
    );

    const created = ids.filter((_, index) => answers[index]?.status === 200);
    const refused = ids.filter((_, index) => answers[index]?.status !== 200);
    expect(created).toHaveLength(5);
    for (const [index, groupId] of ids.entries()) {
      const answer = answers[index] as Answer;
      if (answer.status === 200) expectCreated(answer, groupId);
      else expectTooManyGroups(answer, DAY);
    }
    for (const groupId of refused) {
      expectGroupRefused(await download(taylor, groupId, 0), NOT_A_MEMBER);
    }
  });

  test('[SYNC-378.1] counts one group for requests of one phone to create it that arrive together', async () => {
    const taylor = await registered(TAYLOR);

    const answers = await Promise.all(
      Array.from({ length: 5 }, () => createGroup(taylor, BRISBANE)),
    );

    for (const answer of answers) expectCreated(answer, BRISBANE);
    await createdMany(taylor, 4);
    expectTooManyGroups(await createGroup(taylor, randomUUID()), DAY);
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
