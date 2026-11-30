import { randomBytes, randomUUID } from 'node:crypto';
import { SNAPSHOT_NEEDED_BY_HEADER } from '@shared-expense/domain/api';
import {
  NO_ROUTE,
  T,
  expectRefused,
  registered,
  send,
  setTime,
  signedBy,
  timesDeviceIdStored,
  timesStored,
  type Phone,
} from './sharing-api';
import {
  MOST_MEMBER_DEVICES,
  approvalOf,
  approve,
  expectApproved,
  expectRequests,
  isMemberDevice,
  listRequests,
  requestsPath,
} from './sharing-decisions-api';
import {
  ALREADY_A_MEMBER,
  CODE_A,
  CODE_B,
  WEEK,
  card,
  expectCard,
  expectRequestAnswered,
  inviteBody,
  invitePath,
  joinRequest,
  putInvite,
  readInvite,
  sendRequest,
} from './sharing-invites-api';
import {
  DANA,
  expectLeft,
  expectRemovalRefused,
  expectRotated,
  keysPath,
  leave,
  leaveRequest,
  otherDevices,
  removingDana,
  rotate,
  rotationNeeded,
  rotationOf,
  rotationRequest,
} from './sharing-removal-api';
import {
  REPLACED,
  TAKEOVER,
  expectTakenOver,
  replacedOn,
  takeOver,
  takeoverOf,
} from './sharing-takeover-api';
import {
  EXPIRED,
  HOUR,
  LARGEST_CHUNK,
  MOST_CHUNKS,
  MOST_GUESSES,
  NO_TRANSFER,
  SMALLEST_CHUNK,
  STALE,
  TRANSFER,
  USED,
  askFor,
  brisbane,
  bytesOf,
  chunkBody,
  chunkPath,
  chunksStored,
  danaAboutToMove,
  danaUploaded,
  downloadChunk,
  expectChunk,
  expectFinished,
  expectStored,
  expectTransferRefused,
  expectWaiting,
  fillGroup,
  finish,
  finishOf,
  finishPath,
  finishRequest,
  freshFinished,
  idOf,
  putChunk,
  timesIdStored,
  tooManyGuesses,
  transferOf,
  transferPath,
  unknownId,
  uploadAll,
  uploadChunk,
  type TransferWorld,
} from './sharing-transfers-api';
import {
  BRISBANE,
  GROUP_FULL,
  NOT_A_MEMBER,
  REQUEST,
  TOKYO,
  addMember,
  answerHeaders,
  call,
  callForHeaders,
  callOn,
  createGroup,
  download,
  event,
  eventsPath,
  everyEvent,
  expectCreated,
  expectGroupRefused,
  expectPage,
  expectUploaded,
  leavingGroupsAsTheyWere,
  ownServer,
  relayed,
  rowsHolding,
  upload,
  uploadOf,
  useSyncApi,
  wrongEpoch,
} from './sync-api';
import { DAY, cleanUpAt, reach } from './sync-cleanup-api';
import {
  NO_SNAPSHOT,
  ask,
  chunksStored as snapshotChunksStored,
  snapshotOf,
  snapshotPath,
  uploadAll as uploadSnapshot,
} from './sync-snapshot-api';

// Runs against the real API on PostgreSQL. An old phone parks its encrypted bundle on the
// API under a transfer ID, and a new phone fetches it and finishes the transfer: one
// request puts the new device in the old one's place in every group (ADR-0048). Dana's
// phone is the old one, and X is its transfer.

useSyncApi();

/** The request that downloads the group's events after `cursor`. */
const downloadOf = (groupId: string, cursor = 0) => ({
  path: `${eventsPath(groupId)}?after=${cursor}`,
});

/** What the group answers a member device that uploads a new event under an epoch no group reaches. */
const stateOf = async (phone: Phone, groupId = BRISBANE) =>
  (await upload(phone, groupId, [event()], Number.MAX_SAFE_INTEGER)).body;

/** The group takes no upload until its key is rotated, and names these member devices. */
async function expectRotationNeeded(
  phone: Phone,
  groupId: string,
  ...devices: (Phone | string)[]
) {
  expect(await upload(phone, groupId, [event()])).toEqual({
    status: 409,
    body: rotationNeeded(...devices),
  });
}

/** Taylor's phone removes Casey's with a rotation that carries no event: Brisbane is at key epoch 2. */
async function caseyRemoved({ taylor, casey, dana }: TransferWorld) {
  const removal = rotationOf([taylor, dana], {
    remove: [casey.deviceId],
    events: [],
  });
  expectRotated(await rotate(taylor, BRISBANE, removal), removal, []);
}

/** The new phone rotates the key of Brisbane, which it has just moved into, with no event. */
async function freshRotated({ taylor, casey, fresh }: TransferWorld) {
  const rotation = rotationOf([taylor, casey, fresh], { events: [] });
  expectRotated(await rotate(fresh, BRISBANE, rotation), rotation, []);
}

/** Tokyo, which Dana's phone created, as a transfer names it. */
const tokyo = (epoch = 1, cursor = 0) => ({ groupId: TOKYO, epoch, cursor });

/** The start with Tokyo too, which Dana's phone created, and X naming both groups. */
async function danaInTwoGroups(): Promise<TransferWorld> {
  const world = await danaAboutToMove();
  expectCreated(await createGroup(world.dana, TOKYO), TOKYO);
  return {
    ...world,
    X: transferOf(world.dana, { groups: [brisbane(), tokyo()] }),
  };
}

/** `phone` is told "no such transfer" this many times, each for another ID. */
async function guessWrong(phone: Phone, times: number = MOST_GUESSES) {
  for (let each = 0; each < times; each += 1) {
    expectTransferRefused(await askFor(phone, unknownId()), NO_TRANSFER);
  }
}

describe('SHARING-309.1', () => {
  test('[SHARING-309.1] starts a transfer with chunk 0, and says when it expires: an hour later', async () => {
    const { X } = await danaAboutToMove();

    const answer = await uploadChunk(X, 0);

    expectStored(answer, 0, T + HOUR);
    expect(await timesStored(X.chunks[0])).toBe(1);
    expect(await timesIdStored(X.id)).toBeGreaterThan(0);
    // It has two chunks: the second completes it.
    expectStored(await uploadChunk(X, 1), 1, T + HOUR);
    expectWaiting(await askFor(X.by, X.id), 2);
  });

  test("[SHARING-309.1] replaces the device's earlier transfer when it starts another: the first is gone with its chunks", async () => {
    const { dana, fresh, X } = await danaUploaded();
    const Y = transferOf(dana);

    expectStored(await uploadChunk(Y, 0), 0, T + HOUR);

    expect(await timesIdStored(X.id)).toBe(0);
    expect(await chunksStored(X)).toBe(0);
    expectTransferRefused(await askFor(fresh, X.id), NO_TRANSFER);
  });

  test("[SHARING-309.1] leaves another device's transfer as it is", async () => {
    const { casey, fresh, X } = await danaAboutToMove();
    const Z = transferOf(casey);
    await uploadAll(Z);

    expectStored(await uploadChunk(X, 0), 0, T + HOUR);

    expect(await chunksStored(Z)).toBe(2);
    expectWaiting(await askFor(fresh, Z.id), 2);
  });

  test('[SHARING-309.1] records each group a transfer names with its key epoch and its cursor', async () => {
    const { dana, fresh } = await danaAboutToMove();
    const other = await registered();
    expectCreated(await createGroup(dana, TOKYO), TOKYO);
    await addMember(TOKYO, other);
    const removal = rotationOf([dana], { remove: [other.deviceId] });
    expectRotated(await rotate(dana, TOKYO, removal), removal, [1]);
    const two = [event(), event()];
    expectUploaded(await upload(dana, TOKYO, two, 2), two, [2, 3]);
    const X = transferOf(dana, { groups: [brisbane(), tokyo(2, 3)] });

    expectStored(await uploadChunk(X, 0), 0, T + HOUR);

    expectStored(await uploadChunk(X, 1), 1, T + HOUR);
    const sent = finishOf(X);
    setTime(T + 1_000);
    expectFinished(await finish(fresh, X.id, sent), sent, [[1], [4]]);
    expect(await rowsHolding(BRISBANE, fresh.deviceId, 0, T + 1_000)).toBe(1);
    expect(await rowsHolding(TOKYO, fresh.deviceId, 3, T + 1_000)).toBe(1);
  });
});

describe('SHARING-310.1', () => {
  test('[SHARING-310.1] stores a later chunk in the transfer that was started, and answers with the same expiry', async () => {
    const { X } = await danaAboutToMove();
    expectStored(await uploadChunk(X, 0), 0, T + HOUR);
    setTime(T + 500);

    const answer = await uploadChunk(X, 1);

    expectStored(answer, 1, T + HOUR);
    expect(await chunksStored(X)).toBe(2);
  });

  test('[SHARING-310.1] stores a chunk once: sent again with other content, it is answered the same and keeps what it had', async () => {
    const { fresh, X } = await danaUploaded();
    const other = new Uint8Array(randomBytes(300));

    const again = await uploadChunk(X, 0, {
      content: Buffer.from(other).toString('hex'),
    });

    expectStored(again, 0, T + HOUR);
    expect(await timesStored(X.chunks[0])).toBe(1);
    expect(await timesStored(other)).toBe(0);
    expectChunk(await downloadChunk(fresh, X.id, 0), X.chunks[0]);
  });

  test('[SHARING-310.1] refuses a chunk that says another count or other groups than chunk 0, or whose index is not below the count', async () => {
    const { fresh, X } = await danaAboutToMove();
    expectStored(await uploadChunk(X, 0), 0, T + HOUR);
    const wrong = [
      () => uploadChunk(X, 1, { count: 3 }),
      () => uploadChunk(X, 1, { groups: [brisbane(1, 1)] }),
      () => uploadChunk(X, 2),
    ];

    for (const attempt of wrong) {
      expectTransferRefused(await leavingGroupsAsTheyWere(attempt), REQUEST);
    }

    expect(await chunksStored(X)).toBe(1);
    expectTransferRefused(await askFor(fresh, X.id), NO_TRANSFER);
  });

  test('[SHARING-310.1] has no transfer for a later chunk of one nobody started, nor for any chunk of one another device started', async () => {
    const { casey, dana, X } = await danaAboutToMove();
    const never = transferOf(dana);

    expectTransferRefused(await uploadChunk(never, 1), NO_TRANSFER);

    expectStored(await uploadChunk(X, 0), 0, T + HOUR);
    for (const index of [0, 1]) {
      expectTransferRefused(
        await leavingGroupsAsTheyWere(() => uploadChunk(X, index, {}, casey)),
        NO_TRANSFER,
      );
    }
    expect(await chunksStored(X)).toBe(1);
    expectStored(await uploadChunk(X, 1), 1, T + HOUR);
  });

  test('[SHARING-310.1] takes no chunk of a transfer an hour after its start', async () => {
    const { X } = await danaAboutToMove();
    expectStored(await uploadChunk(X, 0), 0, T + HOUR);
    setTime(T + HOUR);

    const answer = await leavingGroupsAsTheyWere(() => uploadChunk(X, 1));

    expectTransferRefused(answer, EXPIRED);
  });

  test('[SHARING-310.1] takes no chunk of a transfer that was finished', async () => {
    const { X } = await freshFinished();

    const answer = await leavingGroupsAsTheyWere(() => uploadChunk(X, 1));

    expectTransferRefused(answer, USED);
  });
});

describe('SHARING-311.1', () => {
  test('[SHARING-311.1] starts no transfer that names fewer groups than the device is in', async () => {
    const { dana, X } = await danaAboutToMove();
    expectCreated(await createGroup(dana, TOKYO), TOKYO);

    const answer = await leavingGroupsAsTheyWere(() => uploadChunk(X, 0));

    expectTransferRefused(answer, STALE);
    expect(await timesIdStored(X.id)).toBe(0);
    expect(await chunksStored(X)).toBe(0);
  });

  test('[SHARING-311.1] starts no transfer that names a group the device is not in, or one that does not exist', async () => {
    const { casey, dana } = await danaAboutToMove();
    expectCreated(await createGroup(casey, TOKYO), TOKYO);

    for (const groupId of [TOKYO, randomUUID()]) {
      const X = transferOf(dana, {
        groups: [brisbane(), { groupId, epoch: 1, cursor: 0 }],
      });

      const answer = await leavingGroupsAsTheyWere(() => uploadChunk(X, 0));

      expectTransferRefused(answer, STALE);
      expect(await timesIdStored(X.id)).toBe(0);
    }
  });

  test('[SHARING-311.1] starts no transfer under another key epoch than the group has, or with a cursor past its last number', async () => {
    const world = await danaAboutToMove();
    const { dana } = world;
    const pastTheEnd = transferOf(dana, { groups: [brisbane(1, 1)] });
    expectTransferRefused(
      await leavingGroupsAsTheyWere(() => uploadChunk(pastTheEnd, 0)),
      STALE,
    );
    await caseyRemoved(world);

    const answer = await leavingGroupsAsTheyWere(() => uploadChunk(world.X, 0));

    expectTransferRefused(answer, STALE);
    // Under the epoch the group has, it starts.
    const current = transferOf(dana, { groups: [brisbane(2)] });
    expectStored(await uploadChunk(current, 0), 0, T + HOUR);
  });

  test('[SHARING-311.1] starts no transfer while one of its groups needs a rotation', async () => {
    const { casey, X } = await danaAboutToMove();
    expectLeft(await leave(casey, BRISBANE), casey);

    const answer = await leavingGroupsAsTheyWere(() => uploadChunk(X, 0));

    expectTransferRefused(answer, STALE);
  });

  test('[SHARING-311.1] starts no transfer for a device that is in no group', async () => {
    const { fresh } = await danaAboutToMove();
    const mine = transferOf(fresh);

    const answer = await leavingGroupsAsTheyWere(() => uploadChunk(mine, 0));

    expectTransferRefused(answer, STALE);
  });

  test("[SHARING-311.1] keeps the device's earlier transfer when the one that would replace it is refused", async () => {
    const world = await danaUploaded();
    const { dana, X } = world;
    await caseyRemoved(world);
    const Y = transferOf(dana);

    const answer = await leavingGroupsAsTheyWere(() => uploadChunk(Y, 0));

    expectTransferRefused(answer, STALE);
    expect(await timesIdStored(X.id)).toBeGreaterThan(0);
    expect(await chunksStored(X)).toBe(2);
  });
});

describe('SHARING-312.1', () => {
  test('[SHARING-312.1] tells a registered device how many chunks a transfer has and gives it each, as often as it asks, and changes nothing', async () => {
    const { fresh, X } = await danaUploaded();

    for (let round = 0; round < 2; round += 1) {
      await leavingGroupsAsTheyWere(async () => {
        expectWaiting(await askFor(fresh, X.id), 2);
        expectChunk(await downloadChunk(fresh, X.id, 0), X.chunks[0]);
        expectChunk(await downloadChunk(fresh, X.id, 1), X.chunks[1]);
      });
    }
  });

  test('[SHARING-312.1] refuses the download of a chunk whose index is not below the count', async () => {
    const { fresh, X } = await danaUploaded();
    expectChunk(await downloadChunk(fresh, X.id, 1), X.chunks[1]);

    const answer = await leavingGroupsAsTheyWere(() =>
      downloadChunk(fresh, X.id, 2),
    );

    expectTransferRefused(answer, REQUEST);
  });

  test('[SHARING-312.1] answers any registered device that has the ID: a member device of the group, and the device that started it', async () => {
    const { casey, dana, X } = await danaUploaded();

    expectWaiting(await askFor(casey, X.id), 2);
    expectWaiting(await askFor(dana, X.id), 2);
  });
});

describe('SHARING-313.1', () => {
  test('[SHARING-313.1] has no transfer under an ID nobody started: not to ask for, to download, or to finish', async () => {
    const { fresh, X } = await danaAboutToMove();

    expectTransferRefused(await askFor(fresh, X.id), NO_TRANSFER);
    expectTransferRefused(await downloadChunk(fresh, X.id, 0), NO_TRANSFER);
    expectTransferRefused(await finish(fresh, X.id, finishOf(X)), NO_TRANSFER);
  });

  test('[SHARING-313.1] has no transfer while one lacks a chunk', async () => {
    const { dana, fresh, X } = await danaAboutToMove();
    expectStored(await uploadChunk(X, 0), 0, T + HOUR);

    expectTransferRefused(await askFor(fresh, X.id), NO_TRANSFER);
    expectTransferRefused(await downloadChunk(fresh, X.id, 0), NO_TRANSFER);
    expectTransferRefused(await finish(fresh, X.id, finishOf(X)), NO_TRANSFER);

    expect(await isMemberDevice(BRISBANE, dana)).toBe(true);
    expect(await isMemberDevice(BRISBANE, fresh)).toBe(false);
  });

  test('[SHARING-313.1] answers for a transfer until an hour after its start, and from then on says that it expired', async () => {
    const { dana, fresh, X } = await danaUploaded();
    setTime(T + HOUR - 1);
    expectWaiting(await askFor(fresh, X.id), 2);
    setTime(T + HOUR);
    const requests = [
      () => askFor(fresh, X.id),
      () => downloadChunk(fresh, X.id, 0),
      () => finish(fresh, X.id, finishOf(X)),
    ];

    for (const attempt of requests) {
      expectTransferRefused(await leavingGroupsAsTheyWere(attempt), EXPIRED);
    }

    expect(await isMemberDevice(BRISBANE, dana)).toBe(true);
    expect(await isMemberDevice(BRISBANE, fresh)).toBe(false);
  });

  test('[SHARING-313.1] says of a finished transfer that it was used, to another device and to the one that finished it', async () => {
    const { taylor, casey, dana, fresh, X, sent } = await freshFinished();
    const requests = [
      () => askFor(casey, X.id),
      () => downloadChunk(casey, X.id, 0),
      () => finish(casey, X.id, sent),
      () => askFor(fresh, X.id),
    ];

    for (const attempt of requests) {
      expectTransferRefused(await leavingGroupsAsTheyWere(attempt), USED);
    }

    for (const member of [taylor, casey, fresh]) {
      expect(await isMemberDevice(BRISBANE, member)).toBe(true);
    }
    expect(await isMemberDevice(BRISBANE, dana)).toBe(false);
  });

  test('[SHARING-313.1] says a transfer is stale once one of its groups has rotated its key', async () => {
    const world = await danaUploaded();
    const { dana, fresh, X } = world;
    await caseyRemoved(world);

    expectTransferRefused(
      await leavingGroupsAsTheyWere(() => askFor(fresh, X.id)),
      STALE,
    );
    expectTransferRefused(
      await leavingGroupsAsTheyWere(() => finish(fresh, X.id, finishOf(X))),
      STALE,
    );

    expect(await isMemberDevice(BRISBANE, dana)).toBe(true);
    expect(await isMemberDevice(BRISBANE, fresh)).toBe(false);
  });

  test('[SHARING-313.1] says a transfer is stale while one of its groups needs a rotation', async () => {
    const { casey, fresh, X } = await danaUploaded();
    expectLeft(await leave(casey, BRISBANE), casey);

    const answer = await leavingGroupsAsTheyWere(() => askFor(fresh, X.id));

    expectTransferRefused(answer, STALE);
  });

  test('[SHARING-313.1] says a transfer is stale once the old device is in another group', async () => {
    const { casey, dana, fresh, X } = await danaUploaded();
    expectCreated(await createGroup(casey, TOKYO), TOKYO);
    await addMember(TOKYO, dana);

    const answer = await leavingGroupsAsTheyWere(() => askFor(fresh, X.id));

    expectTransferRefused(answer, STALE);
  });

  test('[SHARING-313.1] says a transfer is stale once the old device was removed from one of its groups', async () => {
    const { taylor, casey, fresh, X } = await danaUploaded();
    const removal = removingDana(taylor, casey);
    expectRotated(await rotate(taylor, BRISBANE, removal), removal, [1]);

    const answer = await leavingGroupsAsTheyWere(() => askFor(fresh, X.id));

    expectTransferRefused(answer, STALE);
  });

  test('[SHARING-313.1] says of a transfer that was finished and is an hour old that it was used', async () => {
    const { casey, X } = await freshFinished();
    setTime(T + HOUR);

    const answer = await leavingGroupsAsTheyWere(() => askFor(casey, X.id));

    expectTransferRefused(answer, USED);
  });
});

describe('SHARING-314.1', () => {
  test('[SHARING-314.1] puts the new device in the place of the old one in one request: the group needs a rotation, and the chunks are gone', async () => {
    const { taylor, casey, dana, fresh, X } = await danaUploaded();
    const sent = finishOf(X);
    setTime(T + 1_000);

    const answer = await finish(fresh, X.id, sent);

    expectFinished(answer, sent, [[1]]);
    for (const member of [taylor, casey, fresh]) {
      expect(await isMemberDevice(BRISBANE, member)).toBe(true);
    }
    expect(await isMemberDevice(BRISBANE, dana)).toBe(false);
    await expectRotationNeeded(taylor, BRISBANE, taylor, casey, fresh);
    expect(await chunksStored(X)).toBe(0);
  });

  test('[SHARING-314.1] gives the new device the events it sent, under the key epoch the group has, and takes no upload from it before the rotation', async () => {
    const { taylor, casey, fresh, sent } = await freshFinished();

    expectPage(await download(fresh, BRISBANE, 0), {
      events: [
        relayed(sent.groups[0].events[0], {
          sequence: 1,
          by: fresh,
          at: T + 1_000,
          epoch: 1,
        }),
      ],
      more: false,
    });
    await expectRotationNeeded(fresh, BRISBANE, taylor, casey, fresh);
  });

  test('[SHARING-314.1] refuses the old device from the same moment: it can neither upload nor download', async () => {
    const { taylor, dana, sent } = await freshFinished();

    expectGroupRefused(await upload(dana, BRISBANE, [event()]), NOT_A_MEMBER);
    expectGroupRefused(await download(dana, BRISBANE, 0), NOT_A_MEMBER);
    expect((await everyEvent(taylor, BRISBANE)).map(({ id }) => id)).toEqual([
      sent.groups[0].events[0].id,
    ]);
  });

  test('[SHARING-314.1] lets the new device rotate the key, with a box for itself, and takes its uploads under the new epoch', async () => {
    const world = await freshFinished();

    await freshRotated(world);

    const next = [event()];
    expectUploaded(await upload(world.fresh, BRISBANE, next, 2), next, [2]);
  });

  test("[SHARING-314.1] records the new device's progress at the cursor the transfer named, and keeps none of the old device's", async () => {
    const { taylor, dana, fresh } = await danaAboutToMove();
    const three = [event(), event(), event()];
    expectUploaded(await upload(taylor, BRISBANE, three), three, [1, 2, 3]);
    await reach(dana, 3);
    expect(await rowsHolding(BRISBANE, DANA, 3)).toBe(1);
    const X = transferOf(dana, { groups: [brisbane(1, 2)] });
    await uploadAll(X);
    const sent = finishOf(X);
    setTime(T + 1_000);

    expectFinished(await finish(fresh, X.id, sent), sent, [[4]]);

    expect(await rowsHolding(BRISBANE, fresh.deviceId, 2, T + 1_000)).toBe(1);
    expect(await rowsHolding(BRISBANE, DANA, 3)).toBe(0);
  });

  test('[SHARING-314.1] moves every group of the transfer, and answers the groups in the order of the request', async () => {
    const { taylor, casey, dana, fresh, X } = await danaInTwoGroups();
    await uploadAll(X);
    const sent = finishOf(X, {
      groups: [
        { groupId: TOKYO, events: [event()] },
        { groupId: BRISBANE, events: [event()] },
      ],
    });

    expectFinished(await finish(fresh, X.id, sent), sent, [[1], [1]]);

    for (const groupId of [BRISBANE, TOKYO]) {
      expect(await isMemberDevice(groupId, fresh)).toBe(true);
      expect(await isMemberDevice(groupId, dana)).toBe(false);
    }
    expect(await stateOf(fresh, TOKYO)).toEqual(rotationNeeded(fresh));
    expect(await stateOf(fresh)).toEqual(rotationNeeded(taylor, casey, fresh));
  });

  test('[SHARING-314.1] keeps nothing of the old device: its snapshot and its boxes go', async () => {
    const { taylor, casey, dana, fresh } = await danaAboutToMove();
    const other = await registered();
    await addMember(BRISBANE, other);
    const first = rotationOf([taylor, casey, DANA], {
      remove: [other.deviceId],
    });
    expectRotated(await rotate(taylor, BRISBANE, first), first, [1]);
    const forDana = snapshotOf(taylor, DANA, { epoch: 2, sequence: 1 });
    await uploadSnapshot(BRISBANE, forDana);
    const X = transferOf(dana, { groups: [brisbane(2, 1)] });
    await uploadAll(X);
    const sent = finishOf(X);

    expectFinished(await finish(fresh, X.id, sent), sent, [[2]]);

    expect(await snapshotChunksStored(forDana)).toBe(0);
    expect(
      await timesStored(
        bytesOf(first.boxes.find((each) => each.deviceId === DANA)!.box),
      ),
    ).toBe(0);
    expect(
      await timesStored(
        bytesOf(
          first.boxes.find((each) => each.deviceId === taylor.deviceId)!.box,
        ),
      ),
    ).toBe(1);
  });

  test('[SHARING-314.1] names an old device that waited for a snapshot on no later page', async () => {
    const neededBy = async (phone: Phone, cursor: number) =>
      (await answerHeaders(phone, downloadOf(BRISBANE, cursor))).get(
        SNAPSHOT_NEEDED_BY_HEADER,
      );
    const { taylor, dana, fresh, X } = await danaAboutToMove();
    // Dana's phone asks for a snapshot the group does not store, so the API marks it (SYNC-162.1).
    expect(await ask(dana, BRISBANE)).toEqual({
      status: 404,
      body: NO_SNAPSHOT,
    });
    expect(await neededBy(taylor, 0)).toBe(DANA);
    await uploadAll(X);
    const sent = finishOf(X);

    expectFinished(await finish(fresh, X.id, sent), sent, [[1]]);

    expect(await neededBy(taylor, 0)).toBeNull();
  });

  test('[SHARING-314.1] finishes in a group that has its 20 member devices', async () => {
    const { dana, fresh, X } = await danaAboutToMove();
    const others: Phone[] = [];
    for (let have = 3; have < MOST_MEMBER_DEVICES; have += 1) {
      const other = await registered();
      await addMember(BRISBANE, other);
      others.push(other);
    }
    expect(others).toHaveLength(17);
    await uploadAll(X);
    const sent = finishOf(X);

    expectFinished(await finish(fresh, X.id, sent), sent, [[1]]);

    expect(await isMemberDevice(BRISBANE, fresh)).toBe(true);
    expect(await isMemberDevice(BRISBANE, dana)).toBe(false);
    expect(await isMemberDevice(BRISBANE, others[16])).toBe(true);
  });

  test("[SHARING-314.1] leaves the group's invite and its requests as they were", async () => {
    const { taylor, fresh, X } = await danaAboutToMove();
    const shown = card();
    expect((await putInvite(taylor, BRISBANE, CODE_A, shown)).status).toBe(200);
    const applicant = await registered();
    const Q = joinRequest();
    expectRequestAnswered(await sendRequest(applicant, CODE_A, Q), CODE_A);
    await uploadAll(X);
    const sent = finishOf(X);

    expectFinished(await finish(fresh, X.id, sent), sent, [[1]]);

    expectCard(await readInvite(applicant, CODE_A), T + WEEK, shown);
    expectRequests(await listRequests(taylor, BRISBANE), [
      [CODE_A, applicant, Q],
    ]);
  });

  test('[SHARING-314.1] leaves the old device its identity: it creates a group and uploads to it as before', async () => {
    const { dana } = await freshFinished();

    expectCreated(await createGroup(dana, TOKYO), TOKYO);
    const first = [event()];
    expectUploaded(await upload(dana, TOKYO, first), first, [1]);
  });
});

describe('SHARING-315.1', () => {
  test('[SHARING-315.1] has no transfer for a finish whose token is not the one of the ID, and moves nothing', async () => {
    const { dana, fresh, X } = await danaUploaded();
    const sent = finishOf(X, { token: randomBytes(32).toString('hex') });

    const answer = await finish(fresh, X.id, sent);

    expectTransferRefused(answer, NO_TRANSFER);
    expect(await isMemberDevice(BRISBANE, dana)).toBe(true);
    expect(await isMemberDevice(BRISBANE, fresh)).toBe(false);
    expect(await chunksStored(X)).toBe(2);
    expect(await timesStored(bytesOf(sent.groups[0].events[0].content))).toBe(
      0,
    );
    // The transfer is still there for the right token.
    const right = finishOf(X);
    expectFinished(await finish(fresh, X.id, right), right, [[1]]);
  });

  test('[SHARING-315.1] refuses a finish that names fewer groups than the transfer, or one more', async () => {
    const { dana, fresh, X } = await danaInTwoGroups();
    await uploadAll(X);
    const [forBrisbane, forTokyo] = finishOf(X).groups;
    const wrong = [
      [forBrisbane],
      [forBrisbane, forTokyo, { groupId: randomUUID(), events: [event()] }],
    ];

    for (const groups of wrong) {
      const answer = await leavingGroupsAsTheyWere(() =>
        finish(fresh, X.id, finishOf(X, { groups })),
      );

      expectTransferRefused(answer, REQUEST);
    }
    for (const groupId of [BRISBANE, TOKYO]) {
      expect(await isMemberDevice(groupId, dana)).toBe(true);
      expect(await isMemberDevice(groupId, fresh)).toBe(false);
    }
    const right = finishOf(X);
    expectFinished(await finish(fresh, X.id, right), right, [[1], [1]]);
  });

  test('[SHARING-315.1] refuses a finish from a member device of one of the groups, and from the device that started the transfer, and leaves the transfer for the new phone', async () => {
    const { casey, dana, fresh, X } = await danaUploaded();

    for (const phone of [casey, dana]) {
      const answer = await leavingGroupsAsTheyWere(() =>
        finish(phone, X.id, finishOf(X)),
      );

      expectTransferRefused(answer, ALREADY_A_MEMBER);
    }

    expect(await isMemberDevice(BRISBANE, dana)).toBe(true);
    const sent = finishOf(X);
    expectFinished(await finish(fresh, X.id, sent), sent, [[1]]);
  });

  test('[SHARING-315.1] refuses a finish whose events the group has no room for', async () => {
    const { taylor, dana, fresh } = await danaAboutToMove();
    const last = await fillGroup(taylor, BRISBANE, 100);
    const X = transferOf(dana, { groups: [brisbane(1, last)] });
    await uploadAll(X);
    const sent = finishOf(X, {
      groups: [{ groupId: BRISBANE, events: [event(200)] }],
    });

    const answer = await leavingGroupsAsTheyWere(() =>
      finish(fresh, X.id, sent),
    );

    expectTransferRefused(answer, GROUP_FULL);
    expect(await isMemberDevice(BRISBANE, dana)).toBe(true);
    expect(await isMemberDevice(BRISBANE, fresh)).toBe(false);
    // An event that fits finishes it.
    const fits = finishOf(X, {
      groups: [{ groupId: BRISBANE, events: [event(100)] }],
    });
    expectFinished(await finish(fresh, X.id, fits), fits, [[last + 1]]);
  });

  test('[SHARING-315.1] moves no group when one of them is full: the other stores no event either', async () => {
    const { dana, fresh } = await danaAboutToMove();
    expectCreated(await createGroup(dana, TOKYO), TOKYO);
    const last = await fillGroup(dana, TOKYO, 100);
    const X = transferOf(dana, { groups: [brisbane(), tokyo(1, last)] });
    await uploadAll(X);
    const sent = finishOf(X, {
      groups: [
        { groupId: BRISBANE, events: [event(200)] },
        { groupId: TOKYO, events: [event(200)] },
      ],
    });

    const answer = await leavingGroupsAsTheyWere(() =>
      finish(fresh, X.id, sent),
    );

    expectTransferRefused(answer, GROUP_FULL);
    expect(await timesStored(bytesOf(sent.groups[0].events[0].content))).toBe(
      0,
    );
    for (const groupId of [BRISBANE, TOKYO]) {
      expect(await isMemberDevice(groupId, dana)).toBe(true);
      expect(await isMemberDevice(groupId, fresh)).toBe(false);
    }
  });
});

describe('SHARING-316.1', () => {
  test('[SHARING-316.1] answers the device that finished a transfer the same when it sends the request again, and stores nothing twice', async () => {
    const { taylor, fresh, X, sent } = await freshFinished();
    setTime(T + 2_000);

    const again = await leavingGroupsAsTheyWere(() =>
      finish(fresh, X.id, sent),
    );

    expectFinished(again, sent, [[1]]);
    expect((await everyEvent(taylor, BRISBANE)).map(({ id }) => id)).toEqual([
      sent.groups[0].events[0].id,
    ]);
  });

  test('[SHARING-316.1] answers it the same after the key was rotated and the hour has passed, and the group needs no rotation again', async () => {
    const world = await freshFinished();
    const { taylor, fresh, X, sent } = world;
    await freshRotated(world);
    setTime(T + 2 * HOUR);

    const again = await leavingGroupsAsTheyWere(() =>
      finish(fresh, X.id, sent),
    );

    expectFinished(again, sent, [[1]]);
    expect(await stateOf(taylor)).toEqual(wrongEpoch(2));
  });

  test('[SHARING-316.1] refuses the device that finished it when it sends another event, and stores none', async () => {
    const { fresh, X } = await freshFinished();
    const other = finishOf(X);

    const answer = await leavingGroupsAsTheyWere(() =>
      finish(fresh, X.id, other),
    );

    expectTransferRefused(answer, REQUEST);
    expect(await timesStored(bytesOf(other.groups[0].events[0].content))).toBe(
      0,
    );
  });

  test('[SHARING-316.1] has no transfer for the device that finished it when its token is not the one of the ID, and refuses other groups as written wrongly', async () => {
    const { fresh, X, sent } = await freshFinished();

    expectTransferRefused(
      await finish(fresh, X.id, {
        ...sent,
        token: randomBytes(32).toString('hex'),
      }),
      NO_TRANSFER,
    );
    expectTransferRefused(
      await leavingGroupsAsTheyWere(() =>
        finish(fresh, X.id, {
          ...sent,
          groups: [
            ...sent.groups,
            { groupId: randomUUID(), events: [event()] },
          ],
        }),
      ),
      REQUEST,
    );
  });
});

describe('SHARING-317.1', () => {
  test('[SHARING-317.1] refuses the uploads and downloads of a device a transfer replaced as it refuses a stranger’s, and says on them that a transfer replaced it', async () => {
    const { dana } = await freshFinished();
    const stranger = await registered();
    const requests = [uploadOf(BRISBANE, [event()]), downloadOf(BRISBANE)];

    for (const request of requests) {
      const replaced = await callForHeaders(dana, request);
      const never = await callForHeaders(stranger, request);

      expect(replaced.status).toBe(403);
      expect(replaced.body).toEqual(NOT_A_MEMBER);
      expect(replaced.headers.get(REPLACED)).toBe(TRANSFER);
      expect({ status: never.status, body: never.body }).toEqual({
        status: 403,
        body: NOT_A_MEMBER,
      });
      expect(never.headers.get(REPLACED)).toBeNull();
    }
  });

  test('[SHARING-317.1] refuses its other requests about the group as no member device, without the header, and changes nothing', async () => {
    const { dana } = await freshFinished();
    const json = (body: unknown) => JSON.stringify(body);
    const requests = [
      { path: snapshotPath(BRISBANE) },
      {
        method: 'PUT',
        path: invitePath(BRISBANE, CODE_B),
        body: inviteBody(card()),
      },
      { path: requestsPath(BRISBANE) },
      {
        method: 'POST',
        path: `/groups/${BRISBANE}/rotation`,
        body: json(rotationOf([dana])),
      },
      { path: keysPath(BRISBANE, '?after=1') },
      { path: `/groups/${BRISBANE}/devices` },
      leaveRequest(BRISBANE),
    ];
    expect(requests).toHaveLength(7);

    for (const request of requests) {
      const answer = await leavingGroupsAsTheyWere(() =>
        callForHeaders(dana, request),
      );

      expect(answer.status).toBe(403);
      expect(answer.body).toEqual(NOT_A_MEMBER);
      expect(answer.headers.get(REPLACED)).toBeNull();
    }
  });

  test('[SHARING-317.1] says so about every group of the transfer', async () => {
    const { dana, fresh, X } = await danaInTwoGroups();
    await uploadAll(X);
    const sent = finishOf(X);
    expectFinished(await finish(fresh, X.id, sent), sent, [[1], [1]]);

    expect(await replacedOn(dana, downloadOf(BRISBANE))).toBe(TRANSFER);
    expect(await replacedOn(dana, downloadOf(TOKYO))).toBe(TRANSFER);
  });

  test('[SHARING-317.1] still says so after a year of cleanups', async () => {
    const { dana } = await freshFinished();

    await cleanUpAt(T + 365 * DAY);
    setTime(T + 365 * DAY);

    expect(await replacedOn(dana, downloadOf(BRISBANE))).toBe(TRANSFER);
  });

  test('[SHARING-317.1] forgets it when the device moves back in with a transfer: the device it replaces is then the one that is told', async () => {
    const world = await freshFinished();
    const { dana, fresh } = world;
    await freshRotated(world);
    const Y = transferOf(fresh, { groups: [brisbane(2, 1)] });
    await uploadAll(Y);
    const back = finishOf(Y);

    expectFinished(await finish(dana, Y.id, back), back, [[2]]);

    const forFresh = await callForHeaders(fresh, downloadOf(BRISBANE));
    expect(forFresh.status).toBe(403);
    expect(forFresh.headers.get(REPLACED)).toBe(TRANSFER);
    const forDana = await callForHeaders(dana, downloadOf(BRISBANE, 1));
    expect(forDana.status).toBe(200);
    expect(forDana.headers.get(REPLACED)).toBeNull();
  });

  test('[SHARING-317.1] keeps one kind for a device and a group: taken over after it came back, the device is told of the takeover', async () => {
    const world = await freshFinished();
    const { taylor, casey, dana, fresh } = world;
    await freshRotated(world);
    expect((await putInvite(taylor, BRISBANE, CODE_A, card())).status).toBe(
      200,
    );
    const again = joinRequest();
    expectRequestAnswered(await sendRequest(dana, CODE_A, again), CODE_A);
    const forDana = snapshotOf(taylor, dana, { epoch: 2, sequence: 1 });
    await uploadSnapshot(BRISBANE, forDana);
    const approval = approvalOf(again, forDana, { cursor: 1, epoch: 2 });
    expectApproved(
      await approve(taylor, BRISBANE, dana, approval),
      dana,
      approval,
      [2],
    );
    const other = await registered();
    const asked = joinRequest();
    expectRequestAnswered(await sendRequest(other, CODE_A, asked), CODE_A);
    const forOther = snapshotOf(taylor, other, { epoch: 2, sequence: 2 });
    await uploadSnapshot(BRISBANE, forOther);
    const takeover = takeoverOf(
      asked,
      forOther,
      { remove: [dana], staying: [taylor, casey, fresh] },
      { cursor: 2, epoch: 3 },
    );

    expectTakenOver(
      await takeOver(taylor, BRISBANE, other, takeover),
      other,
      takeover,
      [3],
    );

    expect(await replacedOn(dana, downloadOf(BRISBANE))).toBe(TAKEOVER);
  });
});

describe('SYNC-49.3', () => {
  test('[SYNC-49.3] answers a device a transfer replaced as it answers one that never was a member device, and marks its answers with the header', async () => {
    const { dana } = await freshFinished();
    const stranger = await registered();

    const replaced = [
      await callForHeaders(dana, uploadOf(BRISBANE, [event()])),
      await callForHeaders(dana, downloadOf(BRISBANE)),
    ];
    const never = [
      await callForHeaders(stranger, uploadOf(BRISBANE, [event()])),
      await callForHeaders(stranger, downloadOf(BRISBANE)),
    ];

    expect(replaced.map(({ status, body }) => ({ status, body }))).toEqual(
      never.map(({ status, body }) => ({ status, body })),
    );
    for (const answer of replaced) {
      expect(answer.status).toBe(403);
      expect(answer.body).toEqual(NOT_A_MEMBER);
    }
    expect(replaced.map(({ headers }) => headers.get(REPLACED))).toEqual([
      TRANSFER,
      TRANSFER,
    ]);
    expect(never.map(({ headers }) => headers.get(REPLACED))).toEqual([
      null,
      null,
    ]);
  });
});

describe('SYNC-61.6', () => {
  test('[SYNC-61.6] keeps one row for the device a transfer replaced, which does not name the device that replaced it, and no other header of the request', async () => {
    const { dana, fresh, X } = await danaUploaded();
    await reach(dana, 0);
    const sent = finishOf(X);

    expectFinished(
      await call(fresh, finishRequest(X.id, sent), {
        'User-Agent': 'NewPhone/1.0',
      }),
      sent,
      [[1]],
    );

    expect(await rowsHolding(BRISBANE, DANA)).toBe(1);
    expect(await rowsHolding(BRISBANE, DANA, fresh.deviceId)).toBe(0);
    expect(await timesStored('NewPhone')).toBe(0);
  });
});

describe('SHARING-318.1', () => {
  test('[SHARING-318.1] stops a device that was told "no such transfer" 10 times within an hour, and says how long until the first of them is an hour old', async () => {
    const { fresh, X } = await danaAboutToMove();
    for (let each = 0; each < MOST_GUESSES; each += 1) {
      setTime(T + each * 1_000);
      expectTransferRefused(await askFor(fresh, unknownId()), NO_TRANSFER);
    }
    await uploadAll(X);
    setTime(T + 10_000);

    const answer = await leavingGroupsAsTheyWere(() => askFor(fresh, X.id));

    expectTransferRefused(answer, tooManyGuesses(3_590_000));
  });

  test('[SHARING-318.1] answers the device again once the first of the 10 is an hour old, and not a millisecond before', async () => {
    const { dana, fresh } = await danaAboutToMove();
    await guessWrong(fresh);
    setTime(T + 3_000_000);
    const Y = transferOf(dana);
    await uploadAll(Y);
    setTime(T + HOUR - 1);
    expectTransferRefused(await askFor(fresh, Y.id), tooManyGuesses(1));
    setTime(T + HOUR);

    expectWaiting(await askFor(fresh, Y.id), 2);
  });

  test('[SHARING-318.1] counts a download and a finish that found no transfer, and stops a finish too', async () => {
    const { dana, fresh, X } = await danaUploaded();
    for (let each = 0; each < 4; each += 1) {
      expectTransferRefused(await askFor(fresh, unknownId()), NO_TRANSFER);
    }
    for (let each = 0; each < 3; each += 1) {
      expectTransferRefused(
        await downloadChunk(fresh, unknownId(), 0),
        NO_TRANSFER,
      );
    }
    for (let each = 0; each < 3; each += 1) {
      const token = randomBytes(32);
      expectTransferRefused(
        await finish(fresh, idOf(token), finishOf({ ...X, token })),
        NO_TRANSFER,
      );
    }

    const answer = await leavingGroupsAsTheyWere(() =>
      finish(fresh, X.id, finishOf(X)),
    );

    expectTransferRefused(answer, tooManyGuesses(HOUR));
    expect(await isMemberDevice(BRISBANE, dana)).toBe(true);
    expect(await isMemberDevice(BRISBANE, fresh)).toBe(false);
  });

  test('[SHARING-318.1] counts no other answer: nine misses and five asks for an expired transfer leave the device free to ask', async () => {
    const { casey, fresh, X } = await danaAboutToMove();
    const Y = transferOf(casey);
    await uploadAll(Y);
    setTime(T + HOUR);
    await guessWrong(fresh, 9);
    for (let each = 0; each < 5; each += 1) {
      expectTransferRefused(await askFor(fresh, Y.id), EXPIRED);
    }
    await uploadAll(X);

    expectWaiting(await askFor(fresh, X.id), 2);
  });

  test('[SHARING-318.1] counts each device by itself, and neither counts nor stops the upload of a chunk', async () => {
    const { casey, fresh, X } = await danaUploaded();
    await guessWrong(fresh);

    expectWaiting(await askFor(casey, X.id), 2);
    expectTransferRefused(await uploadChunk(transferOf(fresh), 1), NO_TRANSFER);
  });
});

describe('SHARING-319.1', () => {
  test('[SHARING-319.1] refuses a transfer ID, a chunk index or a URL that is written wrongly', async () => {
    const { fresh, X } = await danaUploaded();
    expectWaiting(await askFor(fresh, X.id), 2);
    const paths = [
      transferPath(X.id.slice(1)),
      transferPath(X.id.toUpperCase()),
      chunkPath(X.id, '01'),
      chunkPath(X.id, 256),
      chunkPath(X.id, '-1'),
      transferPath(X.id, '?a=1'),
      chunkPath(X.id, 0, '?a=1'),
    ];

    for (const path of paths) {
      const answer = await leavingGroupsAsTheyWere(() => call(fresh, { path }));

      expectTransferRefused(answer, REQUEST);
    }
  });

  test('[SHARING-319.1] refuses a chunk and a finish whose body is written wrongly, and starts no transfer', async () => {
    const { dana, fresh, X } = await danaAboutToMove();
    const chunks = [
      'not json',
      '{}',
      JSON.stringify(chunkBody(X, 0, { count: 257 })),
    ];
    const finishes = ['{}', { ...finishOf(X), token: 'a'.repeat(63) }];

    for (const body of chunks) {
      const answer = await leavingGroupsAsTheyWere(() =>
        putChunk(dana, X.id, 0, body),
      );
      expectTransferRefused(answer, REQUEST);
    }
    for (const body of finishes) {
      const answer = await leavingGroupsAsTheyWere(() =>
        finish(fresh, X.id, body),
      );
      expectTransferRefused(answer, REQUEST);
    }

    expect(await timesIdStored(X.id)).toBe(0);
    // Written rightly, chunk 0 starts X.
    expectStored(await uploadChunk(X, 0), 0, T + HOUR);
  });

  test('[SHARING-319.1] takes chunks of 41 and of 262,144 bytes in a transfer of 256, and refuses one of 40 and one of 262,145 bytes', async () => {
    const { dana } = await danaAboutToMove();
    const X = transferOf(dana, {
      sizes: [SMALLEST_CHUNK, LARGEST_CHUNK],
      count: MOST_CHUNKS,
    });
    const sized = (size: number) => ({
      content: randomBytes(size).toString('hex'),
    });

    expectStored(await uploadChunk(X, 0), 0, T + HOUR);
    expectStored(await uploadChunk(X, 1), 1, T + HOUR);
    expectStored(
      await uploadChunk(X, 255, sized(SMALLEST_CHUNK)),
      255,
      T + HOUR,
    );

    for (const size of [SMALLEST_CHUNK - 1, LARGEST_CHUNK + 1]) {
      const answer = await leavingGroupsAsTheyWere(() =>
        uploadChunk(X, 2, sized(size)),
      );
      expectTransferRefused(answer, REQUEST);
    }
    expect(await chunksStored(X)).toBe(2);
  });

  test('[SHARING-319.1] checks the signature before anything else, and answers the same request once it is signed', async () => {
    const { fresh, X } = await danaUploaded();
    const path = transferPath(X.id);

    expectRefused(await send({ path }), { error: 'signature' });

    expect(await send(signedBy(fresh, { path }))).toEqual({
      status: 200,
      body: { count: 2 },
    });
  });

  test('[SHARING-319.1] reports a request written wrongly before too many guesses', async () => {
    const { fresh, X } = await danaUploaded();
    await guessWrong(fresh);
    expectTransferRefused(await askFor(fresh, X.id), tooManyGuesses(HOUR));

    const answer = await downloadChunk(fresh, X.id, 256);

    expectTransferRefused(answer, REQUEST);
  });

  test('[SHARING-319.1] counts no request that is written wrongly as a guess', async () => {
    const { fresh, X } = await danaUploaded();
    for (let each = 0; each < 12; each += 1) {
      expectTransferRefused(
        await call(fresh, { path: transferPath(unknownId().slice(1)) }),
        REQUEST,
      );
    }

    expectWaiting(await askFor(fresh, X.id), 2);
  });

  test('[SHARING-319.1] reports a finish with a wrong token as no transfer, and one from a member device as that, before a full group', async () => {
    const { taylor, casey, dana } = await danaAboutToMove();
    const last = await fillGroup(taylor, BRISBANE, 100);
    const X = transferOf(dana, { groups: [brisbane(1, last)] });
    await uploadAll(X);
    const sent = finishOf(X, {
      groups: [{ groupId: BRISBANE, events: [event(200)] }],
    });

    expectTransferRefused(
      await finish(casey, X.id, {
        ...sent,
        token: randomBytes(32).toString('hex'),
      }),
      NO_TRANSFER,
    );
    expectTransferRefused(
      await leavingGroupsAsTheyWere(() => finish(casey, X.id, sent)),
      ALREADY_A_MEMBER,
    );
  });

  test('[SHARING-319.1] reports a finish of an expired transfer with a wrong token as no transfer', async () => {
    const { fresh, X } = await danaUploaded();
    setTime(T + HOUR);
    expectTransferRefused(await askFor(fresh, X.id), EXPIRED);

    const answer = await finish(
      fresh,
      X.id,
      finishOf(X, { token: randomBytes(32).toString('hex') }),
    );

    expectTransferRefused(answer, NO_TRANSFER);
  });

  test('[SHARING-319.1] has no transfer for one that lacks a chunk and is an hour old: it does not say that it expired', async () => {
    const { fresh, X } = await danaAboutToMove();
    expectStored(await uploadChunk(X, 0), 0, T + HOUR);
    setTime(T + HOUR);
    // The chunk it lacks is refused as expired, so the transfer is still stored.
    expectTransferRefused(await uploadChunk(X, 1), EXPIRED);

    const answer = await askFor(fresh, X.id);

    expectTransferRefused(answer, NO_TRANSFER);
  });

  test('[SHARING-319.1] reports a transfer that expired and is stale as expired', async () => {
    const world = await danaUploaded();
    const { fresh, X } = world;
    await caseyRemoved(world);
    expectTransferRefused(await askFor(fresh, X.id), STALE);
    setTime(T + HOUR);

    const answer = await leavingGroupsAsTheyWere(() => askFor(fresh, X.id));

    expectTransferRefused(answer, EXPIRED);
  });

  test('[SHARING-319.1] reports a stale transfer before a finish that names other groups', async () => {
    const { casey, fresh, X } = await danaUploaded();
    expectLeft(await leave(casey, BRISBANE), casey);
    const sent = finishOf(X);

    const answer = await leavingGroupsAsTheyWere(() =>
      finish(fresh, X.id, {
        ...sent,
        groups: [...sent.groups, { groupId: TOKYO, events: [event()] }],
      }),
    );

    expectTransferRefused(answer, STALE);
  });

  test('[SHARING-319.1] reports a finish that names other groups before a sender that is a member device', async () => {
    const { casey, X } = await danaUploaded();
    const sent = finishOf(X);
    expectTransferRefused(await finish(casey, X.id, sent), ALREADY_A_MEMBER);

    const answer = await leavingGroupsAsTheyWere(() =>
      finish(casey, X.id, {
        ...sent,
        groups: [...sent.groups, { groupId: TOKYO, events: [event()] }],
      }),
    );

    expectTransferRefused(answer, REQUEST);
  });

  test('[SHARING-319.1] reports a chunk of an expired transfer as expired before one that says another count than chunk 0', async () => {
    const { X } = await danaAboutToMove();
    expectStored(await uploadChunk(X, 0), 0, T + HOUR);
    expectTransferRefused(await uploadChunk(X, 1, { count: 3 }), REQUEST);
    setTime(T + HOUR);

    const answer = await leavingGroupsAsTheyWere(() =>
      uploadChunk(X, 1, { count: 3 }),
    );

    expectTransferRefused(answer, EXPIRED);
  });

  test('[SHARING-319.1] reports an expired transfer before the download of a chunk past its count', async () => {
    const { fresh, X } = await danaUploaded();
    expectTransferRefused(await downloadChunk(fresh, X.id, 2), REQUEST);
    setTime(T + HOUR);

    const answer = await downloadChunk(fresh, X.id, 2);

    expectTransferRefused(answer, EXPIRED);
  });

  test('[SHARING-319.1] reports a used transfer before one that expired, a chunk past its count, and a chunk that says another count', async () => {
    const { casey, X } = await freshFinished();
    setTime(T + HOUR);

    expectTransferRefused(await downloadChunk(casey, X.id, 2), USED);
    expectTransferRefused(await uploadChunk(X, 1, { count: 3 }), USED);
  });
});

describe('SHARING-329.1', () => {
  test('[SHARING-329.1] stores the transfer ID and each chunk once, and neither the token nor another header', async () => {
    const { dana, X } = await danaAboutToMove();

    for (const index of [0, 1]) {
      expectStored(
        await putChunk(dana, X.id, index, JSON.stringify(chunkBody(X, index)), {
          'User-Agent': 'DanasPhone/1.0',
        }),
        index,
        T + HOUR,
      );
    }

    expect(await timesIdStored(X.id)).toBeGreaterThan(0);
    expect(await timesStored(X.chunks[0])).toBe(1);
    expect(await timesStored(X.chunks[1])).toBe(1);
    expect(await timesStored(X.token)).toBe(0);
    expect(await timesStored('DanasPhone')).toBe(0);
  });

  test('[SHARING-329.1] keeps of a finished transfer its ID, the device that finished it and the events, and neither the token nor a chunk', async () => {
    const { fresh, X, sent } = await freshFinished();

    expect(await timesStored(X.token)).toBe(0);
    expect(await chunksStored(X)).toBe(0);
    expect(await timesIdStored(X.id)).toBeGreaterThan(0);
    expect(await timesDeviceIdStored(fresh.deviceId)).toBeGreaterThan(0);
    expect(await timesStored(bytesOf(sent.groups[0].events[0].content))).toBe(
      1,
    );
  });

  test('[SHARING-329.1] stores nothing a refused finish carried: not its token, not its event', async () => {
    const { fresh, X } = await danaUploaded();
    const token = new Uint8Array(randomBytes(32));
    const sent = finishOf({ ...X, token });

    expectTransferRefused(await finish(fresh, X.id, sent), NO_TRANSFER);

    expect(await timesStored(token)).toBe(0);
    expect(await timesStored(bytesOf(sent.groups[0].events[0].content))).toBe(
      0,
    );
  });
});

describe('SHARING-336.1', () => {
  test('[SHARING-336.1] answers another method on a path of the transfer API as it answers a path with no route, and takes the right one', async () => {
    const { dana, fresh, X } = await danaUploaded();
    const requests = [
      ...['POST', 'PUT', 'DELETE', 'HEAD'].map((method) => ({
        method,
        path: transferPath(X.id),
      })),
      ...['POST', 'DELETE', 'HEAD'].map((method) => ({
        method,
        path: chunkPath(X.id, 0),
      })),
      ...['GET', 'PUT', 'DELETE', 'HEAD'].map((method) => ({
        method,
        path: finishPath(X.id),
      })),
    ];
    expect(requests).toHaveLength(11);

    for (const request of requests) {
      const answer = await leavingGroupsAsTheyWere(() => call(fresh, request));
      const noRoute = await call(fresh, { ...request, path: NO_ROUTE });
      expect(noRoute.status).toBe(404);
      expect(answer).toEqual(noRoute);
    }

    expect(await chunksStored(X)).toBe(2);
    expect(await isMemberDevice(BRISBANE, dana)).toBe(true);
    expectWaiting(await askFor(fresh, X.id), 2);
    expectChunk(await downloadChunk(fresh, X.id, 0), X.chunks[0]);
    const sent = finishOf(X);
    expectFinished(await finish(fresh, X.id, sent), sent, [[1]]);
  });
});

describe('SHARING-337.1', () => {
  /**
   * A group of `phones`, the first of which created it, and the complete transfer of
   * `old`, one of them, which names `groups` beside it.
   */
  async function groupWithTransfer(
    phones: Phone[],
    old: Phone,
    others: string[] = [],
  ) {
    const groupId = randomUUID();
    expectCreated(await createGroup(phones[0], groupId), groupId);
    for (const member of phones.slice(1)) await addMember(groupId, member);
    const transfer = transferOf(old, {
      groups: [groupId, ...others].map((id) => ({
        groupId: id,
        epoch: 1,
        cursor: 0,
      })),
    });
    await uploadAll(transfer);
    return { groupId, transfer };
  }

  const eventIds = async (phone: Phone, groupId: string) =>
    (await everyEvent(phone, groupId)).map(({ id }) => id);

  test('[SHARING-337.1] lets exactly one of two devices that finish the same transfer at the same moment through', async () => {
    const owner = await registered();
    const servers = [await ownServer(), await ownServer()];

    for (let round = 0; round < 5; round += 1) {
      const old = await registered();
      const comers = [await registered(), await registered()];
      const { groupId, transfer } = await groupWithTransfer([owner, old], old);
      const sent = comers.map(() => finishOf(transfer));

      const answers = await Promise.all(
        comers.map((phone, index) =>
          callOn(
            servers[index],
            phone,
            finishRequest(transfer.id, sent[index]),
          ),
        ),
      );

      expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
      const won = answers.findIndex(({ status }) => status === 200);
      expectFinished(answers[won], sent[won], [[1]]);
      expectTransferRefused(answers[1 - won], USED);
      expect(await isMemberDevice(groupId, comers[won])).toBe(true);
      expect(await isMemberDevice(groupId, comers[1 - won])).toBe(false);
      expect(await isMemberDevice(groupId, old)).toBe(false);
      expect(await eventIds(owner, groupId)).toEqual([
        sent[won].groups[0].events[0].id,
      ]);
    }
  });

  test('[SHARING-337.1] lets a finish and a rotation of the same group end as if one followed the other', async () => {
    const owner = await registered();
    const servers = [await ownServer(), await ownServer()];

    for (let round = 0; round < 5; round += 1) {
      const [member, old, comer] = [
        await registered(),
        await registered(),
        await registered(),
      ];
      const { groupId, transfer } = await groupWithTransfer(
        [owner, member, old],
        old,
      );
      const sent = finishOf(transfer);
      const removal = rotationOf([owner, old], {
        remove: [member.deviceId],
        events: [],
      });

      const [finished, rotated] = await Promise.all([
        callOn(servers[0], comer, finishRequest(transfer.id, sent)),
        callOn(servers[1], owner, rotationRequest(groupId, removal)),
      ]);

      if (finished.status === 200) {
        expectFinished(finished, sent, [[1]]);
        expectRemovalRefused(rotated, otherDevices(owner, member, comer));
        expect(await isMemberDevice(groupId, comer)).toBe(true);
        expect(await isMemberDevice(groupId, old)).toBe(false);
        expect(await isMemberDevice(groupId, member)).toBe(true);
      } else {
        expectRotated(rotated, removal, []);
        expectTransferRefused(finished, STALE);
        expect(await isMemberDevice(groupId, old)).toBe(true);
        expect(await isMemberDevice(groupId, comer)).toBe(false);
        expect(await isMemberDevice(groupId, member)).toBe(false);
      }
    }
  });

  test('[SHARING-337.1] moves both groups of a transfer or neither when a device leaves one of them at the same moment, and answers both requests', async () => {
    const owner = await registered();
    const servers = [await ownServer(), await ownServer()];

    for (let round = 0; round < 5; round += 1) {
      const [member, old, comer] = [
        await registered(),
        await registered(),
        await registered(),
      ];
      const second = randomUUID();
      expectCreated(await createGroup(old, second), second);
      const { groupId, transfer } = await groupWithTransfer(
        [owner, member, old],
        old,
        [second],
      );
      const sent = finishOf(transfer);

      const [finished, left] = await Promise.all([
        callOn(servers[0], comer, finishRequest(transfer.id, sent)),
        callOn(servers[1], member, leaveRequest(groupId)),
      ]);

      expectLeft(left, member);
      const moved = finished.status === 200;
      if (moved) expectFinished(finished, sent, [[1], [1]]);
      else expectTransferRefused(finished, STALE);
      for (const each of [groupId, second]) {
        expect(await isMemberDevice(each, comer)).toBe(moved);
        expect(await isMemberDevice(each, old)).toBe(!moved);
      }
    }
  });

  test('[SHARING-337.1] lets a finish and the old device starting another transfer end as if one followed the other', async () => {
    const owner = await registered();
    const servers = [await ownServer(), await ownServer()];

    for (let round = 0; round < 5; round += 1) {
      const [old, comer] = [await registered(), await registered()];
      const { groupId, transfer } = await groupWithTransfer([owner, old], old);
      const sent = finishOf(transfer);
      const next = transferOf(old, { groups: transfer.groups });

      const [finished, started] = await Promise.all([
        callOn(servers[0], comer, finishRequest(transfer.id, sent)),
        callOn(servers[1], old, {
          method: 'PUT',
          path: chunkPath(next.id, 0),
          body: JSON.stringify(chunkBody(next, 0)),
        }),
      ]);

      const moved = finished.status === 200;
      if (moved) {
        // The finish came first: the old device is in no group, so it starts nothing.
        expectFinished(finished, sent, [[1]]);
        expectTransferRefused(started, STALE);
      } else {
        // The new transfer came first and replaced the one being finished.
        expectTransferRefused(finished, NO_TRANSFER);
        expect(started.status).toBe(200);
        expect(await chunksStored(next)).toBe(1);
      }
      expect(await chunksStored(transfer)).toBe(0);
      expect(await isMemberDevice(groupId, comer)).toBe(moved);
      expect(await isMemberDevice(groupId, old)).toBe(!moved);
    }
  });
});
