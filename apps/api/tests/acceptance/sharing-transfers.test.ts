import { createHash, randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { SNAPSHOT_NEEDED_BY_HEADER } from '@shared-expense/domain/api';
import {
  NO_ROUTE,
  T,
  databaseContents,
  expectPassed,
  expectRefused,
  now,
  registered,
  send,
  setTime,
  signedBy,
  timesDeviceIdStored,
  timesStored,
  type Contents,
  type Phone,
} from './sharing-api';
import {
  MOST_MEMBER_DEVICES,
  approvalOf,
  approve as approveJoin,
  askResult,
  expectApproved as expectJoinApproved,
  expectHandover,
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
  revokeInvite,
  sendRequest,
} from './sharing-invites-api';
import { OPPOSITE, expectSettings, turn } from './sharing-notifications-api';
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
  LARGEST_TEXT,
  MOST_MESSAGES,
  NO_TRANSFER,
  SMALLEST_CHUNK,
  STALE,
  TAKEN,
  TEN_MINUTES,
  TRANSFER,
  USED,
  approvalPath,
  approvalRequest,
  approve,
  approveWith,
  asBytes,
  bothConnected,
  brisbane,
  bytes,
  bytesOf,
  connected,
  danaApproved,
  expectApproved,
  expectFinished,
  expectOpened,
  expectTransferRefused,
  expectUpgraded,
  fillGroup,
  finish,
  finishOf,
  finishPath,
  finishRequest,
  freshFinished,
  freshOpened,
  newId,
  open,
  openPath,
  socketPath,
  timesIdStored,
  transferWorld,
  upgrade,
  useTransferSockets,
  type TransferGroup,
  type TransferWorld,
} from './sharing-transfers-api';
import {
  BRISBANE,
  EMPTY_PAGE,
  GROUP_FULL,
  NOT_A_MEMBER,
  REQUEST,
  TOKYO,
  aMinuteLater,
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
  hexOf,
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

// Runs against the real API on PostgreSQL. A new phone opens a transfer under a move ID,
// an old phone approves it, the two pass the bundle through the transfer's room, and the
// new phone finishes it: one request puts the new device in the old one's place in every
// group (ADR-0051). Dana's phone is the old one, and X is the move ID. The room is the
// Node entry file's (ADR-0050): the tests open real WebSocket connections to it.

useTransferSockets();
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

/** Brisbane's member devices are exactly these of the world's phones. */
async function expectMembers(world: TransferWorld, ...members: Phone[]) {
  for (const phone of [world.taylor, world.casey, world.dana, world.fresh]) {
    expect(await isMemberDevice(BRISBANE, phone)).toBe(members.includes(phone));
  }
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

/** Tokyo as an approval names it. */
const tokyo = (epoch = 1, cursor = 0): TransferGroup => ({
  groupId: TOKYO,
  epoch,
  cursor,
});

/** The start with Tokyo too, which Dana's phone created: no event, key epoch 1. */
async function danaInTwoGroups(): Promise<TransferWorld> {
  const world = await transferWorld();
  expectCreated(await createGroup(world.dana, TOKYO), TOKYO);
  return world;
}

/**
 * The new phone asks to join `groupId`, which has `last` events, under an invite of its
 * own with `code`, and Taylor's phone approves it with one event. Resolves with the
 * approval and the snapshot that went with it.
 */
async function approvedToJoin(
  { taylor, fresh }: TransferWorld,
  { groupId = BRISBANE, code = CODE_A, last = 0 } = {},
) {
  expect((await putInvite(taylor, groupId, code, card())).status).toBe(200);
  const P = joinRequest();
  expectRequestAnswered(await sendRequest(fresh, code, P), code);
  const snapshot = snapshotOf(taylor, fresh, { sequence: last });
  await uploadSnapshot(groupId, snapshot);
  const approval = approvalOf(P, snapshot, { cursor: last });
  expectJoinApproved(
    await approveJoin(taylor, groupId, fresh, approval),
    fresh,
    approval,
    [last + 1],
  );
  return { approval, snapshot };
}

/** The refusal of a request over a device's limit, as SHARING-37.1 words it. */
const tooManyRequests = (retryAfterMs: number) =>
  ({ error: 'too-many-requests', retryAfterMs }) as const;

/** The text `size` bytes long. */
const textOf = (size: number) => 'x'.repeat(size);

describe('SHARING-335.2', () => {
  test("[SHARING-335.2] answers an opening, an approval and a finish as the domain package judges them, and each of the transfer API's own refusals under its status", async () => {
    const { taylor, casey, dana, fresh, X } = await freshOpened();
    const Z = newId();
    expectOpened(await open(casey, Z), T);

    expectTransferRefused(await open(casey, X), TAKEN);
    expectTransferRefused(await approve(dana, newId()), NO_TRANSFER);
    setTime(T + 500);
    expectApproved(await approve(dana, X), T + 500);
    setTime(T + 1_000);
    const sent = finishOf();
    expectFinished(await finish(fresh, X, sent), sent, [[1]]);
    expectTransferRefused(await approve(dana, X), USED);
    // Brisbane needs a rotation now: Taylor's phone cannot approve under it.
    expectTransferRefused(await approve(taylor, Z), STALE);
    setTime(T + TEN_MINUTES);
    expectTransferRefused(await approve(taylor, Z), EXPIRED);
  });
});

describe('SHARING-367.2', () => {
  test('[SHARING-367.2] opens a transfer for the phone that asks, and says it waits ten minutes for an approval', async () => {
    const { dana, fresh, X } = await transferWorld();

    const answer = await open(fresh, X);

    expectOpened(answer, T);
    expect(await timesIdStored(X)).toBeGreaterThan(0);
    // Nobody approved it: the new phone cannot finish it.
    expectTransferRefused(await finish(fresh, X, finishOf()), NO_TRANSFER);
    // Dana's phone can still approve it.
    setTime(T + 500);
    expectApproved(await approve(dana, X), T + 500);
  });

  test('[SHARING-367.2] answers the phone that opened it the same when it opens it again, before and after an approval, and changes nothing', async () => {
    const { casey, dana, fresh, X } = await freshOpened();
    setTime(T + 500);

    expectOpened(await leavingGroupsAsTheyWere(() => open(fresh, X)), T);
    expectApproved(await approve(dana, X), T + 500);
    setTime(T + 900);
    expectOpened(await leavingGroupsAsTheyWere(() => open(fresh, X)), T);

    // X is still the one Dana's phone approved.
    expectApproved(await approve(dana, X), T + 500);
    expectTransferRefused(await approve(casey, X), TAKEN);
  });

  test('[SHARING-367.2] deletes the earlier transfer of the phone, with its approval, when it opens another', async () => {
    const world = await danaApproved();
    const { dana, fresh, X } = world;
    const Y = newId();

    expectOpened(await open(fresh, Y), T + 500);

    expect(await timesIdStored(X)).toBe(0);
    expectTransferRefused(await finish(fresh, X, finishOf()), NO_TRANSFER);
    await expectMembers(world, world.taylor, world.casey, dana);
  });

  test("[SHARING-367.2] leaves another phone's transfer as it is", async () => {
    const { fresh, X } = await transferWorld();
    const other = await registered();
    const Z = newId();
    expectOpened(await open(other, Z), T);

    expectOpened(await open(fresh, X), T);

    expect(await timesIdStored(Z)).toBeGreaterThan(0);
    expectOpened(await open(other, Z), T);
  });

  test('[SHARING-367.2] refuses another phone that opens the same ID: the transfer is taken, and stays the one the new phone opened', async () => {
    const { casey, fresh, X } = await freshOpened();

    const answer = await leavingGroupsAsTheyWere(() => open(casey, X));

    expectTransferRefused(answer, TAKEN);
    expectOpened(await open(fresh, X), T);
  });

  test('[SHARING-367.2] opens a transfer for a member device too', async () => {
    const { casey } = await transferWorld();

    expectOpened(await open(casey, newId()), T);
  });
});

describe('SHARING-368.1', () => {
  test('[SHARING-368.1] records the approval of the old phone, and says the transfer can be finished for an hour', async () => {
    const { casey, dana, X } = await freshOpened();
    setTime(T + 500);

    const answer = await approve(dana, X, [brisbane(1, 0)]);

    expectApproved(answer, T + 500);
    // The approval is Dana's phone's, with Brisbane at key epoch 1 and cursor 0.
    expectTransferRefused(await approve(casey, X), TAKEN);
    expectApproved(await approve(dana, X, [brisbane(1, 0)]), T + 500);
  });

  test('[SHARING-368.1] changes no group: the old phone uploads and downloads as before, and the group needs no rotation', async () => {
    const world = await danaApproved();
    const { taylor, casey, dana } = world;
    const next = [event()];

    expectUploaded(await upload(dana, BRISBANE, next), next, [1]);
    expectPage(await download(dana, BRISBANE, 0), {
      events: [relayed(next[0], { sequence: 1, by: dana, at: T + 500 })],
      more: false,
    });
    await expectMembers(world, taylor, casey, dana);
    expect(await stateOf(taylor)).toEqual(wrongEpoch(1));
  });

  test('[SHARING-368.1] answers the phone that approved the same when it sends the same approval again', async () => {
    const { dana, X } = await danaApproved();
    setTime(T + 800);

    const again = await leavingGroupsAsTheyWere(() => approve(dana, X));

    expectApproved(again, T + 500);
  });

  test('[SHARING-368.1] answers the same approval the same after its group rotated its key: only a new approval is checked against the groups', async () => {
    const world = await danaApproved();
    await caseyRemoved(world);
    setTime(T + 800);

    expectApproved(await approve(world.dana, world.X), T + 500);
  });

  test('[SHARING-368.1] refuses the phone that approved when it sends other groups, and keeps the first approval', async () => {
    const { dana, X } = await danaApproved();

    const answer = await leavingGroupsAsTheyWere(() =>
      approve(dana, X, [brisbane(1, 1)]),
    );

    expectTransferRefused(answer, REQUEST);
    expectApproved(await approve(dana, X, [brisbane(1, 0)]), T + 500);
  });

  test('[SHARING-368.1] records an approval of two groups with the key epoch and the cursor of each', async () => {
    const { dana, fresh, X } = await transferWorld();
    const other = await registered();
    expectCreated(await createGroup(dana, TOKYO), TOKYO);
    await addMember(TOKYO, other);
    const removal = rotationOf([dana], { remove: [other.deviceId] });
    expectRotated(await rotate(dana, TOKYO, removal), removal, [1]);
    const two = [event(), event()];
    expectUploaded(await upload(dana, TOKYO, two, 2), two, [2, 3]);
    expectOpened(await open(fresh, X), T);
    const groups = [brisbane(1, 0), tokyo(2, 3)];
    setTime(T + 500);

    expectApproved(await approve(dana, X, groups), T + 500);

    expectApproved(await approve(dana, X, groups), T + 500);
    setTime(T + 1_000);
    const sent = finishOf(BRISBANE, TOKYO);
    expectFinished(await finish(fresh, X, sent), sent, [[1], [4]]);
    expect(await rowsHolding(BRISBANE, fresh.deviceId, 0, T + 1_000)).toBe(1);
    expect(await rowsHolding(TOKYO, fresh.deviceId, 3, T + 1_000)).toBe(1);
  });

  test('[SHARING-368.1] refuses a second phone that approves: the transfer is taken, and stays the first one’s', async () => {
    const { casey, dana, X } = await freshOpened();
    setTime(T + 500);
    expectApproved(await approve(casey, X), T + 500);

    const answer = await leavingGroupsAsTheyWere(() => approve(dana, X));

    expectTransferRefused(answer, TAKEN);
    expectApproved(await approve(casey, X), T + 500);
  });

  test('[SHARING-368.1] deletes the earlier approval of the old phone, with its transfer, when it approves another', async () => {
    const { dana, fresh, X } = await danaApproved();
    const other = await registered();
    const Y = newId();
    expectOpened(await open(other, Y), T + 500);

    expectApproved(await approve(dana, Y), T + 500);

    expect(await timesIdStored(X)).toBe(0);
    expectTransferRefused(await finish(fresh, X, finishOf()), NO_TRANSFER);
    expectApproved(await approve(dana, Y), T + 500);
  });

  test('[SHARING-368.1] keeps the earlier approval when the approval of another is refused', async () => {
    const { casey, dana, X } = await danaApproved();
    const other = await registered();
    const Y = newId();
    expectOpened(await open(other, Y), T + 500);
    expectApproved(await approve(casey, Y), T + 500);

    const answer = await leavingGroupsAsTheyWere(() => approve(dana, Y));

    expectTransferRefused(answer, TAKEN);
    expectApproved(await approve(dana, X), T + 500);
  });
});

describe('SHARING-311.2', () => {
  test('[SHARING-311.2] approves nothing that names fewer groups than the phone is in', async () => {
    const world = await danaInTwoGroups();
    const { dana, X } = await freshOpened(world);

    const answer = await leavingGroupsAsTheyWere(() => approve(dana, X));

    expectTransferRefused(answer, STALE);
    expectApproved(await approve(dana, X, [brisbane(), tokyo()]), T);
  });

  test.each([
    ['a group of another phone', 'Tokyo'],
    ['a group that does not exist', 'none'],
  ])(
    '[SHARING-311.2] approves nothing that names %s beside the groups the phone is in',
    async (_, which) => {
      const { casey, dana, X } = await freshOpened();
      expectCreated(await createGroup(casey, TOKYO), TOKYO);
      const extra = which === 'Tokyo' ? TOKYO : randomUUID();

      const answer = await leavingGroupsAsTheyWere(() =>
        approve(dana, X, [brisbane(), { groupId: extra, epoch: 1, cursor: 0 }]),
      );

      expectTransferRefused(answer, STALE);
      expectApproved(await approve(dana, X), T);
    },
  );

  test('[SHARING-311.2] approves nothing under another key epoch than the group has, or with a cursor past its last number', async () => {
    const world = await freshOpened();
    const { dana, X } = world;
    expectTransferRefused(
      await leavingGroupsAsTheyWere(() => approve(dana, X, [brisbane(1, 1)])),
      STALE,
    );
    await caseyRemoved(world);

    const answer = await leavingGroupsAsTheyWere(() =>
      approve(dana, X, [brisbane(1, 0)]),
    );

    expectTransferRefused(answer, STALE);
    // Under the epoch the group has, it approves.
    expectApproved(await approve(dana, X, [brisbane(2, 0)]), T);
  });

  test('[SHARING-311.2] approves nothing while one of its groups needs a rotation', async () => {
    const world = await transferWorld();
    expectLeft(await leave(world.casey, BRISBANE), world.casey);
    const { dana, X } = await freshOpened(world);

    const answer = await leavingGroupsAsTheyWere(() => approve(dana, X));

    expectTransferRefused(answer, STALE);
  });

  test('[SHARING-311.2] approves nothing for a phone that is in no group', async () => {
    const { X } = await freshOpened();
    const stranger = await registered();

    const answer = await leavingGroupsAsTheyWere(() => approve(stranger, X));

    expectTransferRefused(answer, STALE);
  });

  test("[SHARING-311.2] keeps the phone's earlier approval when the approval of another is stale", async () => {
    const world = await danaApproved();
    const { casey, dana, X } = world;
    await caseyRemoved(world);
    const other = await registered();
    const Y = newId();
    expectOpened(await open(other, Y), T + 500);

    const answer = await leavingGroupsAsTheyWere(() => approve(dana, Y));

    expectTransferRefused(answer, STALE);
    expect(await timesIdStored(X)).toBeGreaterThan(0);
    expectTransferRefused(await approve(casey, X), TAKEN);
  });
});

describe('SHARING-313.3', () => {
  test('[SHARING-313.3] has no transfer under an ID nobody opened: not to approve, to connect to, or to finish', async () => {
    const { dana, fresh, X } = await transferWorld();

    expectTransferRefused(await approve(dana, X), NO_TRANSFER);
    expectTransferRefused(await upgrade(fresh, X), NO_TRANSFER);
    expectTransferRefused(await finish(fresh, X, finishOf()), NO_TRANSFER);
  });

  test('[SHARING-313.3] has no transfer for the phone that opened it to approve, and leaves it unapproved', async () => {
    const { casey, dana, X } = await transferWorld();
    expectOpened(await open(casey, X), T);

    const answer = await leavingGroupsAsTheyWere(() => approve(casey, X));

    expectTransferRefused(answer, NO_TRANSFER);
    expectApproved(await approve(dana, X), T);
  });

  test('[SHARING-313.3] has no transfer to finish while nobody approved it', async () => {
    const world = await freshOpened();

    const answer = await leavingGroupsAsTheyWere(() =>
      finish(world.fresh, world.X, finishOf()),
    );

    expectTransferRefused(answer, NO_TRANSFER);
    await expectMembers(world, world.taylor, world.casey, world.dana);
  });

  test('[SHARING-313.3] has no transfer to finish for a phone that did not open it, and then finishes it for the one that did', async () => {
    const world = await danaApproved();
    const { taylor, casey, dana, fresh, X } = world;
    const stranger = await registered();

    for (const phone of [stranger, dana]) {
      const answer = await leavingGroupsAsTheyWere(() =>
        finish(phone, X, finishOf()),
      );
      expectTransferRefused(answer, NO_TRANSFER);
    }

    await expectMembers(world, taylor, casey, dana);
    const sent = finishOf();
    expectFinished(await finish(fresh, X, sent), sent, [[1]]);
  });

  test('[SHARING-313.3] says a transfer nobody approved within ten minutes expired: to approve, to connect to, and to open again', async () => {
    const { dana, fresh, X } = await freshOpened();
    setTime(T + TEN_MINUTES);

    expectTransferRefused(await approve(dana, X), EXPIRED);
    expectTransferRefused(await upgrade(fresh, X), EXPIRED);
    expectTransferRefused(await open(fresh, X), EXPIRED);
  });

  test('[SHARING-313.3] takes an approval in the last millisecond of the ten minutes', async () => {
    const { dana, X } = await freshOpened();
    setTime(T + TEN_MINUTES - 1);

    const answer = await approve(dana, X);

    expectApproved(answer, T + TEN_MINUTES - 1);
  });

  test('[SHARING-313.3] connects the new phone until an hour after the approval, and from then on says that it expired', async () => {
    const world = await danaApproved();
    const { fresh, X } = world;
    setTime(T + 500 + HOUR - 1);
    expectUpgraded(await upgrade(fresh, X));
    setTime(T + 500 + HOUR);

    expectTransferRefused(await upgrade(fresh, X), EXPIRED);
    expectTransferRefused(
      await leavingGroupsAsTheyWere(() => finish(fresh, X, finishOf())),
      EXPIRED,
    );

    await expectMembers(world, world.taylor, world.casey, world.dana);
  });

  test('[SHARING-313.3] says of a finished transfer that it was used: to approve, to connect to, and to open again', async () => {
    const world = await freshFinished();
    const { taylor, casey, dana, fresh, X } = world;

    expectTransferRefused(
      await leavingGroupsAsTheyWere(() => approve(dana, X)),
      USED,
    );
    expectTransferRefused(await upgrade(casey, X), USED);
    expectTransferRefused(
      await leavingGroupsAsTheyWere(() => open(fresh, X)),
      USED,
    );

    await expectMembers(world, taylor, casey, fresh);
  });

  test('[SHARING-313.3] says a transfer is stale once one of its groups has rotated its key', async () => {
    const world = await danaApproved();
    await caseyRemoved(world);

    const answer = await leavingGroupsAsTheyWere(() =>
      finish(world.fresh, world.X, finishOf()),
    );

    expectTransferRefused(answer, STALE);
    expect(await isMemberDevice(BRISBANE, world.dana)).toBe(true);
    expect(await isMemberDevice(BRISBANE, world.fresh)).toBe(false);
  });

  test('[SHARING-313.3] says a transfer is stale while one of its groups needs a rotation', async () => {
    const { casey, fresh, X } = await danaApproved();
    expectLeft(await leave(casey, BRISBANE), casey);

    const answer = await leavingGroupsAsTheyWere(() =>
      finish(fresh, X, finishOf()),
    );

    expectTransferRefused(answer, STALE);
  });

  test.each([
    ['joined another group', 'joined'],
    ['was removed from Brisbane', 'removed'],
  ])(
    '[SHARING-313.3] says a transfer is stale once the old phone %s',
    async (_, change) => {
      const { taylor, casey, dana, fresh, X } = await danaApproved();
      if (change === 'joined') {
        expectCreated(await createGroup(casey, TOKYO), TOKYO);
        await addMember(TOKYO, dana);
      } else {
        const removal = removingDana(taylor, casey);
        expectRotated(await rotate(taylor, BRISBANE, removal), removal, [1]);
      }

      const answer = await leavingGroupsAsTheyWere(() =>
        finish(fresh, X, finishOf()),
      );

      expectTransferRefused(answer, STALE);
    },
  );

  test.each([
    { scope: 'Brisbane', ids: [BRISBANE], retry: false },
    { scope: 'Tokyo and Brisbane', ids: [TOKYO, BRISBANE], retry: true },
  ])(
    '[SHARING-313.3] refuses the whole finish for $scope after the only member deletes and recreates Brisbane at epoch 1',
    async ({ ids, retry }) => {
      const dana = await registered(DANA);
      const fresh = await registered();
      const X = newId();
      const groups = ids.map((groupId) => ({ groupId, epoch: 1, cursor: 0 }));
      for (const id of ids) expectCreated(await createGroup(dana, id), id);
      expectOpened(await open(fresh, X), T);
      setTime(T + 500);
      expectApproved(await approve(dana, X, groups), T + 500);

      expectLeft(await leave(dana, BRISBANE), dana);
      expectGroupRefused(await download(dana, BRISBANE, 0), NOT_A_MEMBER);
      expectCreated(await createGroup(dana, BRISBANE), BRISBANE);
      setTime(T + 1_000);
      // An identical approval is a retry. It cannot renew the old approval.
      if (retry) expectApproved(await approve(dana, X, groups), T + 500);
      const inspect = async (id: string) => ({
        events: await download(dana, id, 0),
        devices: await call(dana, { path: `/groups/${id}/devices` }),
        epoch: await stateOf(dana, id),
        newcomer: await download(fresh, id, 0),
      });
      const before = await Promise.all(ids.map(inspect));
      for (const group of before) {
        expect(group).toEqual({
          devices: {
            status: 200,
            body: { devices: [{ deviceId: DANA, syncedAtMs: T + 1_000 }] },
          },
          epoch: wrongEpoch(1),
          events: { status: 200, body: EMPTY_PAGE },
          newcomer: { status: 403, body: NOT_A_MEMBER },
        });
      }

      // In the two-group case the unaffected group comes first.
      const sent = finishOf(...ids);
      const answer = await finish(fresh, X, sent);
      const after = await Promise.all(ids.map(inspect));
      const repeated = await approve(dana, X, groups);
      const Y = newId();
      expectOpened(await open(fresh, Y), T + 1_000);
      const approved = await approve(dana, Y, groups);
      const finished = await finish(fresh, Y, sent);
      expect({ answer, after }).toEqual({
        answer: { status: 409, body: STALE },
        after: before,
      });
      expectApproved(repeated, T + 500);
      expectApproved(approved, T + 1_000);
      expectFinished(
        finished,
        sent,
        ids.map(() => [1]),
      );
      for (const id of ids) {
        await expectRotationNeeded(fresh, id, fresh);
      }
    },
  );

  test('[SHARING-313.3] creating the same group again without deleting it does not invalidate the approval', async () => {
    const dana = await registered(DANA);
    const fresh = await registered();
    const X = newId();
    expectCreated(await createGroup(dana, BRISBANE), BRISBANE);
    expectOpened(await open(fresh, X), T);
    setTime(T + 500);
    expectApproved(await approve(dana, X), T + 500);
    expectCreated(await createGroup(dana, BRISBANE), BRISBANE);
    setTime(T + 1_000);
    const sent = finishOf();
    expectFinished(await finish(fresh, X, sent), sent, [[1]]);
    expectGroupRefused(await download(dana, BRISBANE, 0), NOT_A_MEMBER);
    expect(await stateOf(fresh)).toEqual(rotationNeeded(fresh));
  });

  test('[SHARING-313.3] says of a transfer that was finished and is two hours old that it was used', async () => {
    const { casey, X } = await freshFinished();
    setTime(T + 2 * HOUR);

    const answer = await upgrade(casey, X);

    expectTransferRefused(answer, USED);
  });
});

describe('SHARING-369.1', () => {
  test('[SHARING-369.1] connects the phone that opened the transfer and then the old phone, and keeps both connections open', async () => {
    const world = await freshOpened();

    const { receiver, sender } = await bothConnected(world);

    expect(receiver.isOpen).toBe(true);
    expect(sender.isOpen).toBe(true);
    sender.sendText('{"type":"stop"}');
    expect(await receiver.next()).toBe('{"type":"stop"}');
  });

  test('[SHARING-369.1] refuses an upgrade with no signature as any request with none, and connects the same upgrade once it is signed', async () => {
    const { fresh, X } = await freshOpened();

    const { status, body } = await upgrade(undefined, X);
    expectRefused({ status, body }, { error: 'signature' });

    expectUpgraded(await upgrade(fresh, X));
  });

  test('[SHARING-369.1] has no transfer for the sender while the phone that opened it is not connected', async () => {
    const { dana, fresh, X } = await freshOpened();

    expectTransferRefused(await upgrade(dana, X), NO_TRANSFER);

    await connected(fresh, X);
    expectUpgraded(await upgrade(dana, X));
  });

  test('[SHARING-369.1] refuses a second sender as taken, and leaves the first connected', async () => {
    const world = await freshOpened();
    const { receiver, sender } = await bothConnected(world);

    expectTransferRefused(await upgrade(world.casey, world.X), TAKEN);

    sender.sendText('{"type":"ready"}');
    expect(await receiver.next()).toBe('{"type":"ready"}');
    expect(sender.isOpen).toBe(true);
  });

  test('[SHARING-369.1] refuses the phone that opened it a second connection, and leaves the first open', async () => {
    const { dana, fresh, X } = await freshOpened();
    const receiver = await connected(fresh, X);

    expectTransferRefused(await upgrade(fresh, X), TAKEN);

    const sender = await connected(dana, X);
    sender.sendText('{"type":"done"}');
    expect(await receiver.next()).toBe('{"type":"done"}');
  });

  test('[SHARING-369.1] connects a phone that is in no group as the sender', async () => {
    const { fresh, X } = await freshOpened();
    await connected(fresh, X);
    const stranger = await registered();

    expectUpgraded(await upgrade(stranger, X));
  });

  test('[SHARING-369.1] negotiates no compression when the upgrade asks for it', async () => {
    const { fresh, X } = await freshOpened();

    const answer = await upgrade(fresh, X, {
      headers: {
        'Sec-WebSocket-Extensions':
          'permessage-deflate; client_max_window_bits',
      },
    });

    expectUpgraded(answer);
    expect(answer.headers['sec-websocket-extensions']).toBeUndefined();
  });

  test("[SHARING-369.1] counts the upgrade as one of the phone's 60 requests a minute, and none of the messages after it", async () => {
    const { dana, fresh, X } = await transferWorld();
    // A minute after the registrations, so that only what follows counts.
    aMinuteLater();
    expectOpened(await open(fresh, X), now());
    for (let each = 0; each < 58; each += 1) {
      expectPassed(await send(signedBy(fresh)));
    }

    // The 60th request.
    const receiver = await connected(fresh, X);
    const sender = await connected(dana, X);
    for (let each = 0; each < 100; each += 1) receiver.sendText('x');
    expect(await sender.nextOf(100)).toEqual(Array(100).fill('x'));

    expectRefused(await send(signedBy(fresh)), tooManyRequests(60_000));
  });
});

describe('SHARING-370.1', () => {
  test('[SHARING-370.1] passes each message to the other side as it is, text as text and binary as binary, in order', async () => {
    const { receiver, sender } = await bothConnected(await freshOpened());
    const hello = `{"type":"hello","boxKey":"${hexOf(bytes(32))}"}`;
    const chunk = bytes(300);

    sender.sendText(hello);
    expect(await receiver.next()).toBe(hello);
    receiver.sendText('{"type":"ready"}');
    expect(await sender.next()).toBe('{"type":"ready"}');
    sender.sendBinary(chunk);

    expect(asBytes(await receiver.next())).toEqual(Buffer.from(chunk));
  });

  test('[SHARING-370.1] reads no message: text that is not JSON and a binary message of zeros pass as they are', async () => {
    const { receiver, sender } = await bothConnected(await freshOpened());
    const zeros = new Uint8Array(SMALLEST_CHUNK);

    sender.sendText('not json');
    sender.sendBinary(zeros);

    expect(await receiver.next()).toBe('not json');
    expect(asBytes(await receiver.next())).toEqual(Buffer.from(zeros));
  });

  test.each([
    ['the old phone', 'sender'],
    ['the new phone', 'receiver'],
  ] as const)(
    '[SHARING-370.1] closes the other connection when %s closes its own',
    async (_, closing) => {
      const sockets = await bothConnected(await freshOpened());
      const other = closing === 'sender' ? sockets.receiver : sockets.sender;

      sockets[closing].close();

      await other.closed;
      expect(other.isOpen).toBe(false);
    },
  );

  test('[SHARING-370.1] passes on nothing the receiver sent before the sender connected', async () => {
    const { dana, fresh, X } = await freshOpened();
    const receiver = await connected(fresh, X);
    receiver.sendText('early');
    // The one wait: nothing tells a test that a message the room drops has reached it.
    // 200 ms lets 'early' arrive before the sender connects.
    await sleep(200);
    const sender = await connected(dana, X);

    sender.sendText('{"type":"stop"}');
    expect(await receiver.next()).toBe('{"type":"stop"}');
    receiver.sendText('{"type":"ready"}');

    // The first message the sender gets is the one sent after it connected.
    expect(await sender.next()).toBe('{"type":"ready"}');
  });

  test('[SHARING-370.1] lets both sides connect again after one closed: a closed connection does not hold its side', async () => {
    const world = await freshOpened();
    const { receiver, sender } = await bothConnected(world);
    sender.close();
    await receiver.closed;

    const again = await connected(world.fresh, world.X);
    const sender2 = await connected(world.dana, world.X);
    expect(again.isOpen).toBe(true);
    expect(sender2.isOpen).toBe(true);
  });
});

describe('SHARING-371.1', () => {
  test('[SHARING-371.1] passes the next binary message once the receiver has answered the one before', async () => {
    const { receiver, sender } = await bothConnected(await freshOpened());
    const first = bytes(300);
    const second = bytes(100);

    sender.sendBinary(first);
    expect(asBytes(await receiver.next())).toEqual(Buffer.from(first));
    receiver.sendText('{"type":"ack","index":0}');
    expect(await sender.next()).toBe('{"type":"ack","index":0}');
    sender.sendBinary(second);

    expect(asBytes(await receiver.next())).toEqual(Buffer.from(second));
    expect(receiver.isOpen).toBe(true);
    expect(sender.isOpen).toBe(true);
  });

  test('[SHARING-371.1] closes both connections when the sender sends a second binary message before the receiver answered, and passes only the first', async () => {
    const { receiver, sender } = await bothConnected(await freshOpened());
    const first = bytes(300);

    sender.sendBinary(first);
    sender.sendBinary(bytes(300));

    await receiver.closed;
    await sender.closed;
    expect(receiver.unread.map(asBytes)).toEqual([Buffer.from(first)]);
  });

  test('[SHARING-371.1] counts any message of the receiver as its answer', async () => {
    const { receiver, sender } = await bothConnected(await freshOpened());
    const first = bytes(300);
    const second = bytes(300);

    sender.sendBinary(first);
    expect(asBytes(await receiver.next())).toEqual(Buffer.from(first));
    receiver.sendText('x');
    expect(await sender.next()).toBe('x');
    sender.sendBinary(second);

    expect(asBytes(await receiver.next())).toEqual(Buffer.from(second));
  });

  test('[SHARING-371.1] passes a text message of 1,024 bytes and binary messages of 41 and of 262,144 bytes, and stays open', async () => {
    const { receiver, sender } = await bothConnected(await freshOpened());
    const smallest = bytes(SMALLEST_CHUNK);
    const largest = bytes(LARGEST_CHUNK);

    sender.sendText(textOf(LARGEST_TEXT));
    expect(await receiver.next()).toBe(textOf(LARGEST_TEXT));
    sender.sendBinary(smallest);
    expect(asBytes(await receiver.next())).toEqual(Buffer.from(smallest));
    receiver.sendText('{"type":"ack","index":0}');
    expect(await sender.next()).toBe('{"type":"ack","index":0}');
    sender.sendBinary(largest);
    expect(asBytes(await receiver.next())).toEqual(Buffer.from(largest));

    receiver.sendText('{"type":"done"}');
    expect(await sender.next()).toBe('{"type":"done"}');
  });

  test.each([
    ['a text message of 1,025 bytes', () => textOf(LARGEST_TEXT + 1)],
    ['a binary message of 40 bytes', () => bytes(SMALLEST_CHUNK - 1)],
    ['a binary message of 262,145 bytes', () => bytes(LARGEST_CHUNK + 1)],
  ])(
    '[SHARING-371.1] closes both connections when the sender sends %s, and passes none of it',
    async (_, message) => {
      const { receiver, sender } = await bothConnected(await freshOpened());
      // A message that passes first shows the connection worked before.
      sender.sendText('{"type":"start","count":1}');
      expect(await receiver.next()).toBe('{"type":"start","count":1}');

      const sent = message();
      if (typeof sent === 'string') sender.sendText(sent);
      else sender.sendBinary(sent);

      await receiver.closed;
      await sender.closed;
      expect(receiver.unread).toEqual([]);
    },
  );

  test('[SHARING-371.1] closes both connections when the receiver sends a binary message, and passes none of it', async () => {
    const { receiver, sender } = await bothConnected(await freshOpened());
    receiver.sendText('{"type":"ready"}');
    expect(await sender.next()).toBe('{"type":"ready"}');

    receiver.sendBinary(bytes(100));

    await sender.closed;
    await receiver.closed;
    expect(sender.unread).toEqual([]);
  });

  test('[SHARING-371.1] passes 300 messages of a connection and closes both at the 301st', async () => {
    const { receiver, sender } = await bothConnected(await freshOpened());
    for (let each = 0; each < MOST_MESSAGES; each += 1) sender.sendText('x');
    expect(await receiver.nextOf(MOST_MESSAGES)).toEqual(
      Array(MOST_MESSAGES).fill('x'),
    );

    sender.sendText('x');

    await receiver.closed;
    await sender.closed;
    expect(receiver.unread).toEqual([]);
  });

  test('[SHARING-371.1] closes both connections when the receiver sends a text message of 1,025 bytes, and passes none of it', async () => {
    const { receiver, sender } = await bothConnected(await freshOpened());
    receiver.sendText('{"type":"ready"}');
    expect(await sender.next()).toBe('{"type":"ready"}');

    receiver.sendText(textOf(LARGEST_TEXT + 1));

    await sender.closed;
    await receiver.closed;
    expect(sender.unread).toEqual([]);
  });

  test('[SHARING-371.1] passes 300 messages of the receiver and closes both connections at its 301st', async () => {
    const { receiver, sender } = await bothConnected(await freshOpened());
    for (let each = 0; each < MOST_MESSAGES; each += 1) receiver.sendText('x');
    expect(await sender.nextOf(MOST_MESSAGES)).toEqual(
      Array(MOST_MESSAGES).fill('x'),
    );

    receiver.sendText('x');

    await sender.closed;
    await receiver.closed;
    expect(sender.unread).toEqual([]);
  });
});

describe('SHARING-314.3', () => {
  test('[SHARING-314.3] puts the new phone in the place of the old one in one request: the group keeps key epoch 1 and needs a rotation', async () => {
    const world = await danaApproved();
    const { taylor, casey, fresh, X } = world;
    const sent = finishOf();
    setTime(T + 1_000);

    const answer = await finish(fresh, X, sent);

    expectFinished(answer, sent, [[1]]);
    await expectMembers(world, taylor, casey, fresh);
    await expectRotationNeeded(taylor, BRISBANE, taylor, casey, fresh);
  });

  test('[SHARING-314.3] gives the new phone the events it sent, under the key epoch the group has, and takes no upload from it before the rotation', async () => {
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

  test('[SHARING-314.3] refuses the old phone from the same moment: it can neither upload nor download', async () => {
    const { taylor, dana, sent } = await freshFinished();

    expectGroupRefused(await upload(dana, BRISBANE, [event()]), NOT_A_MEMBER);
    expectGroupRefused(await download(dana, BRISBANE, 0), NOT_A_MEMBER);
    expect((await everyEvent(taylor, BRISBANE)).map(({ id }) => id)).toEqual([
      sent.groups[0].events[0].id,
    ]);
  });

  test('[SHARING-314.3] lets the new phone rotate the key, with a box for itself, and takes its uploads under the new epoch', async () => {
    const world = await freshFinished();

    await freshRotated(world);

    const next = [event()];
    expectUploaded(await upload(world.fresh, BRISBANE, next, 2), next, [2]);
  });

  test("[SHARING-314.3] records the new phone's progress at the cursor of the approval, and keeps none of the old phone's", async () => {
    const world = await transferWorld();
    const { taylor, dana } = world;
    const three = [event(), event(), event()];
    expectUploaded(await upload(taylor, BRISBANE, three), three, [1, 2, 3]);
    await reach(dana, 3);
    expect(await rowsHolding(BRISBANE, DANA, 3)).toBe(1);

    const { fresh } = await freshFinished([brisbane(1, 2)], world, [[4]]);

    expect(await rowsHolding(BRISBANE, fresh.deviceId, 2, T + 1_000)).toBe(1);
    expect(await rowsHolding(BRISBANE, DANA, 3)).toBe(0);
  });

  test('[SHARING-314.3] moves every group of the approval, and answers the groups in the order of the request', async () => {
    const world = await danaApproved(
      [brisbane(), tokyo()],
      await danaInTwoGroups(),
    );
    const { taylor, casey, dana, fresh, X } = world;
    const sent = finishOf(TOKYO, BRISBANE);
    setTime(T + 1_000);

    expectFinished(await finish(fresh, X, sent), sent, [[1], [1]]);

    for (const groupId of [BRISBANE, TOKYO]) {
      expect(await isMemberDevice(groupId, fresh)).toBe(true);
      expect(await isMemberDevice(groupId, dana)).toBe(false);
    }
    expect(await stateOf(fresh, TOKYO)).toEqual(rotationNeeded(fresh));
    expect(await stateOf(fresh)).toEqual(rotationNeeded(taylor, casey, fresh));
  });

  test('[SHARING-314.3] keeps nothing of the old phone: its snapshot and its boxes go', async () => {
    const world = await transferWorld();
    const { taylor, casey } = world;
    const other = await registered();
    await addMember(BRISBANE, other);
    const first = rotationOf([taylor, casey, DANA], {
      remove: [other.deviceId],
    });
    expectRotated(await rotate(taylor, BRISBANE, first), first, [1]);
    const forDana = snapshotOf(taylor, DANA, { epoch: 2, sequence: 1 });
    await uploadSnapshot(BRISBANE, forDana);

    await freshFinished([brisbane(2, 1)], world, [[2]]);

    expect(await snapshotChunksStored(forDana)).toBe(0);
    const boxOf = (deviceId: string) =>
      bytesOf(first.boxes.find((each) => each.deviceId === deviceId)!.box);
    expect(await timesStored(boxOf(DANA))).toBe(0);
    expect(await timesStored(boxOf(taylor.deviceId))).toBe(1);
  });

  test('[SHARING-314.3] names an old phone that waited for a snapshot on no later page', async () => {
    const neededBy = async (phone: Phone, cursor: number) =>
      (await answerHeaders(phone, downloadOf(BRISBANE, cursor))).get(
        SNAPSHOT_NEEDED_BY_HEADER,
      );
    const world = await transferWorld();
    const { taylor, dana } = world;
    // Dana's phone asks for a snapshot the group does not store, so the API marks it (SYNC-162.1).
    expect(await ask(dana, BRISBANE)).toEqual({
      status: 404,
      body: NO_SNAPSHOT,
    });
    expect(await neededBy(taylor, 0)).toBe(DANA);

    await freshFinished([brisbane()], world);

    expect(await neededBy(taylor, 0)).toBeNull();
  });

  test('[SHARING-314.3] finishes in a group that has its 20 member devices', async () => {
    const world = await transferWorld();
    const others: Phone[] = [];
    for (let have = 3; have < MOST_MEMBER_DEVICES; have += 1) {
      const other = await registered();
      await addMember(BRISBANE, other);
      others.push(other);
    }
    expect(others).toHaveLength(17);

    const { dana, fresh } = await freshFinished([brisbane()], world);

    expect(await isMemberDevice(BRISBANE, fresh)).toBe(true);
    expect(await isMemberDevice(BRISBANE, dana)).toBe(false);
    expect(await isMemberDevice(BRISBANE, others[16])).toBe(true);
  });

  test("[SHARING-314.3] leaves the group's invite and its requests as they were", async () => {
    const world = await transferWorld();
    const { taylor } = world;
    const shown = card();
    expect((await putInvite(taylor, BRISBANE, CODE_A, shown)).status).toBe(200);
    const applicant = await registered();
    const Q = joinRequest();
    expectRequestAnswered(await sendRequest(applicant, CODE_A, Q), CODE_A);

    await freshFinished([brisbane()], world);

    expectCard(await readInvite(applicant, CODE_A), T + WEEK, shown);
    expectRequests(await listRequests(taylor, BRISBANE), [
      [CODE_A, applicant, Q],
    ]);
  });

  test('[SHARING-314.3] leaves the old phone its identity: it creates a group and uploads to it as before', async () => {
    const { dana } = await freshFinished();

    expectCreated(await createGroup(dana, TOKYO), TOKYO);
    const first = [event()];
    expectUploaded(await upload(dana, TOKYO, first), first, [1]);
  });
});

describe('SHARING-315.3', () => {
  test('[SHARING-315.3] [SHARING-313.3] leaves an approval to join as it was when it refuses the finish of the phone approved: one that names a group too many, and one that is stale', async () => {
    const world = await transferWorld();
    const { taylor, casey, dana, fresh, X } = world;
    const { approval, snapshot } = await approvedToJoin(world);
    await danaApproved([brisbane(1, 1)], world);
    const expectApprovalKept = async () => {
      expectHandover(
        await askResult(fresh, CODE_A),
        BRISBANE,
        taylor,
        approval,
      );
      expect(await snapshotChunksStored(snapshot)).toBe(snapshot.chunks.length);
    };
    const [forBrisbane] = finishOf().groups;
    const tooMany = [forBrisbane, { groupId: randomUUID(), events: [event()] }];

    expectTransferRefused(
      await leavingGroupsAsTheyWere(() =>
        finish(fresh, X, { groups: tooMany }),
      ),
      REQUEST,
    );
    await expectApprovalKept();

    // Casey's phone is removed as the new phone's approval waits: that revokes the invite
    // (SHARING-500.1), and the result can still be asked for (SHARING-183.1).
    const removal = rotationOf([taylor, dana, fresh], {
      remove: [casey.deviceId],
      events: [],
    });
    expectRotated(await rotate(taylor, BRISBANE, removal), removal, []);
    expectTransferRefused(
      await leavingGroupsAsTheyWere(() => finish(fresh, X, finishOf())),
      STALE,
    );
    await expectApprovalKept();
  });

  test('[SHARING-315.3] refuses a finish that names fewer groups than the approval, or one more, and then takes the right one', async () => {
    const world = await danaApproved(
      [brisbane(), tokyo()],
      await danaInTwoGroups(),
    );
    const { dana, fresh, X } = world;
    const [forBrisbane, forTokyo] = finishOf(BRISBANE, TOKYO).groups;
    const wrong = [
      [forBrisbane],
      [forBrisbane, forTokyo, { groupId: randomUUID(), events: [event()] }],
    ];

    for (const groups of wrong) {
      const answer = await leavingGroupsAsTheyWere(() =>
        finish(fresh, X, { groups }),
      );
      expectTransferRefused(answer, REQUEST);
    }

    for (const groupId of [BRISBANE, TOKYO]) {
      expect(await isMemberDevice(groupId, dana)).toBe(true);
      expect(await isMemberDevice(groupId, fresh)).toBe(false);
    }
    const right = finishOf(BRISBANE, TOKYO);
    expectFinished(await finish(fresh, X, right), right, [[1], [1]]);
  });

  test('[SHARING-315.3] refuses a finish from a phone that opened the transfer and is a member device already, and stores none of its events', async () => {
    const world = await transferWorld();
    const { casey, dana, X } = world;
    expectOpened(await open(casey, X), T);
    setTime(T + 500);
    expectApproved(await approve(dana, X), T + 500);
    const sent = finishOf();

    const answer = await leavingGroupsAsTheyWere(() => finish(casey, X, sent));

    expectTransferRefused(answer, ALREADY_A_MEMBER);
    await expectMembers(world, world.taylor, casey, dana);
    expect(await timesStored(bytesOf(sent.groups[0].events[0].content))).toBe(
      0,
    );
  });

  test('[SHARING-315.3] refuses a finish from a phone that is a member device already, though another device was approved and has not finished joining', async () => {
    const world = await transferWorld();
    const { taylor, casey, dana, X } = world;
    const evan = await registered();
    await approvedToJoin({ ...world, fresh: evan });
    expectOpened(await open(casey, X), T);
    expectApproved(await approve(dana, X, [brisbane(1, 1)]), T);
    const sent = finishOf();

    const answer = await leavingGroupsAsTheyWere(() => finish(casey, X, sent));

    expectTransferRefused(answer, ALREADY_A_MEMBER);
    await expectMembers(world, taylor, casey, dana);
    expect(await timesStored(bytesOf(sent.groups[0].events[0].content))).toBe(
      0,
    );
  });

  test.each([
    { joined: 'first', other: 'second', groups: [BRISBANE, TOKYO] },
    { joined: 'second', other: 'first', groups: [TOKYO, BRISBANE] },
  ])(
    '[SHARING-315.3] refuses a finish from a phone that has finished joining the $joined of its two groups, though it is only approved into the $other, and leaves that approval as it was',
    async ({ groups: [joinedGroup, otherGroup] }) => {
      const world = await danaInTwoGroups();
      const { taylor, dana, fresh, X } = world;
      await addMember(TOKYO, taylor);
      const code = (groupId: string) =>
        groupId === BRISBANE ? CODE_A : CODE_B;
      await approvedToJoin(world, {
        groupId: joinedGroup,
        code: code(joinedGroup),
      });
      const { approval } = await approvedToJoin(world, {
        groupId: otherGroup,
        code: code(otherGroup),
      });
      // A page ends the joining (SHARING-185.1).
      expectPage(await download(fresh, joinedGroup, 1), EMPTY_PAGE);
      await danaApproved([brisbane(1, 1), tokyo(1, 1)], world);
      const sent = finishOf(BRISBANE, TOKYO);

      const answer = await leavingGroupsAsTheyWere(() =>
        finish(fresh, X, sent),
      );

      expectTransferRefused(answer, ALREADY_A_MEMBER);
      for (const { groupId, events } of sent.groups) {
        expect(await isMemberDevice(groupId, dana)).toBe(true);
        expect(await timesStored(bytesOf(events[0].content))).toBe(0);
      }
      expectHandover(
        await askResult(fresh, code(otherGroup)),
        otherGroup,
        taylor,
        approval,
      );
    },
  );

  test('[SHARING-315.3] refuses a finish whose events the group has no room for, and takes one that fits', async () => {
    const world = await transferWorld();
    const { taylor, dana, fresh, X } = world;
    const last = await fillGroup(taylor, BRISBANE, 100);
    const opened = now();
    expectOpened(await open(fresh, X), opened);
    expectApproved(await approve(dana, X, [brisbane(1, last)]), opened);
    const sent = { groups: [{ groupId: BRISBANE, events: [event(200)] }] };

    const answer = await leavingGroupsAsTheyWere(() => finish(fresh, X, sent));

    expectTransferRefused(answer, GROUP_FULL);
    expect(await isMemberDevice(BRISBANE, dana)).toBe(true);
    expect(await isMemberDevice(BRISBANE, fresh)).toBe(false);
    const fits = { groups: [{ groupId: BRISBANE, events: [event(100)] }] };
    expectFinished(await finish(fresh, X, fits), fits, [[last + 1]]);
  });

  test('[SHARING-315.3] moves no group when one of them is full: the other stores no event either', async () => {
    const world = await danaInTwoGroups();
    const { dana, fresh, X } = world;
    const last = await fillGroup(dana, TOKYO, 100);
    const opened = now();
    expectOpened(await open(fresh, X), opened);
    expectApproved(
      await approve(dana, X, [brisbane(), tokyo(1, last)]),
      opened,
    );
    const sent = {
      groups: [
        { groupId: BRISBANE, events: [event(200)] },
        { groupId: TOKYO, events: [event(200)] },
      ],
    };

    const answer = await leavingGroupsAsTheyWere(() => finish(fresh, X, sent));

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

describe('SHARING-501.1', () => {
  const REFUSED = { status: 409, body: ALREADY_A_MEMBER };

  test.each([
    { order: 'before', first: true },
    { order: 'after', first: false },
  ])(
    '[SHARING-501.1] [SHARING-314.3] [SHARING-315.3] puts the move in the place of an approval to join that came $order the old phone approved the move, and keeps nothing of that approval',
    async ({ first }) => {
      const world = await transferWorld();
      const { taylor, casey, fresh, X } = world;
      const three = [event(), event(), event()];
      expectUploaded(await upload(taylor, BRISBANE, three), three, [1, 2, 3]);
      const early = first
        ? await approvedToJoin(world, { last: 3 })
        : undefined;
      await danaApproved([brisbane(1, 2)], world);
      const { approval, snapshot } =
        early ?? (await approvedToJoin(world, { last: 3 }));
      const sent = finishOf();
      setTime(T + 1_000);

      expectFinished(await finish(fresh, X, sent), sent, [[5]]);

      expect(await rowsHolding(BRISBANE, fresh.deviceId, 2, T + 1_000)).toBe(1);
      await expectMembers(world, taylor, casey, fresh);
      await expectRotationNeeded(taylor, BRISBANE, taylor, casey, fresh);
      expect(await snapshotChunksStored(snapshot)).toBe(0);
      expect(await timesStored(bytesOf(approval.box))).toBe(0);
      expect(await askResult(fresh, CODE_A)).toEqual(REFUSED);
    },
  );

  test('[SHARING-501.1] does so too once the invite is revoked and the key has been rotated, and keeps no box of that rotation for the new phone', async () => {
    const world = await transferWorld();
    const { taylor, casey, fresh } = world;
    const { approval } = await approvedToJoin(world);
    expect((await revokeInvite(taylor, BRISBANE, CODE_A)).status).toBe(200);
    const rotation = rotationOf([taylor, DANA, fresh], {
      remove: [casey.deviceId],
      events: [],
    });
    expectRotated(await rotate(taylor, BRISBANE, rotation), rotation, []);

    await freshFinished([brisbane(2, 1)], world, [[2]]);

    await expectMembers(world, taylor, fresh);
    const boxFor = ({ deviceId }: Phone) =>
      bytesOf(rotation.boxes.find((each) => each.deviceId === deviceId)!.box);
    expect(await timesStored(bytesOf(approval.box))).toBe(0);
    expect(await timesStored(boxFor(fresh))).toBe(0);
    expect(await timesStored(boxFor(taylor))).toBe(1);
  });

  test("[SHARING-501.1] [SHARING-458.1] gives the new phone the old phone's notification settings, not the ones it had by the approval", async () => {
    const world = await transferWorld();
    const { dana, fresh } = world;
    await approvedToJoin(world);
    await turn(fresh, BRISBANE, OPPOSITE);
    await turn(dana, BRISBANE, { repayments: false });

    await freshFinished([brisbane(1, 1)], world, [[2]]);

    await expectSettings(fresh, BRISBANE, { repayments: false });
  });

  test('[SHARING-501.1] does so in every group of the move', async () => {
    const world = await danaInTwoGroups();
    const { taylor, dana, fresh } = world;
    await addMember(TOKYO, taylor);
    await approvedToJoin(world);
    await approvedToJoin(world, { groupId: TOKYO, code: CODE_B });

    await freshFinished([brisbane(1, 1), tokyo(1, 1)], world, [[2], [2]]);

    for (const [groupId, code] of [
      [BRISBANE, CODE_A],
      [TOKYO, CODE_B],
    ]) {
      expect(await isMemberDevice(groupId, fresh)).toBe(true);
      expect(await isMemberDevice(groupId, dana)).toBe(false);
      expect(await askResult(fresh, code)).toEqual(REFUSED);
    }
  });
});

describe('SHARING-316.2', () => {
  test('[SHARING-316.2] answers the phone that finished a transfer the same when it sends the request again, and stores nothing twice', async () => {
    const { taylor, fresh, X, sent } = await freshFinished();
    setTime(T + 2_000);

    const again = await leavingGroupsAsTheyWere(() => finish(fresh, X, sent));

    expectFinished(again, sent, [[1]]);
    expect((await everyEvent(taylor, BRISBANE)).map(({ id }) => id)).toEqual([
      sent.groups[0].events[0].id,
    ]);
  });

  test('[SHARING-316.2] answers it the same after the key was rotated and two hours have passed, and the group needs no rotation again', async () => {
    const world = await freshFinished();
    const { taylor, fresh, X, sent } = world;
    await freshRotated(world);
    setTime(T + 2 * HOUR);

    const again = await leavingGroupsAsTheyWere(() => finish(fresh, X, sent));

    expectFinished(again, sent, [[1]]);
    expect(await stateOf(taylor)).toEqual(wrongEpoch(2));
  });

  test('[SHARING-316.2] refuses the phone that finished it when it sends another event, and stores none', async () => {
    const { fresh, X } = await freshFinished();
    const other = finishOf();

    const answer = await leavingGroupsAsTheyWere(() => finish(fresh, X, other));

    expectTransferRefused(answer, REQUEST);
    expect(await timesStored(bytesOf(other.groups[0].events[0].content))).toBe(
      0,
    );
  });

  test('[SHARING-316.2] has no transfer for another phone that sends the same finish', async () => {
    const { casey, X, sent } = await freshFinished();

    const answer = await leavingGroupsAsTheyWere(() => finish(casey, X, sent));

    expectTransferRefused(answer, NO_TRANSFER);
  });
});

describe('SHARING-317.1', () => {
  test('[SHARING-317.1] refuses the uploads and downloads of a phone a transfer replaced as it refuses a stranger’s, and says on them that a transfer replaced it', async () => {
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
    const { dana } = await freshFinished(
      [brisbane(), tokyo()],
      await danaInTwoGroups(),
    );

    expect(await replacedOn(dana, downloadOf(BRISBANE))).toBe(TRANSFER);
    expect(await replacedOn(dana, downloadOf(TOKYO))).toBe(TRANSFER);
  });

  test('[SHARING-317.1] still says so after a year of cleanups', async () => {
    const { dana } = await freshFinished();

    await cleanUpAt(T + 365 * DAY);
    setTime(T + 365 * DAY);

    expect(await replacedOn(dana, downloadOf(BRISBANE))).toBe(TRANSFER);
  });

  test('[SHARING-317.1] forgets it when the phone moves back in with a transfer: the phone it replaces is then the one that is told', async () => {
    const world = await freshFinished();
    const { dana, fresh } = world;
    await freshRotated(world);
    const Y = newId();
    expectOpened(await open(dana, Y), T + 1_000);
    expectApproved(await approve(fresh, Y, [brisbane(2, 1)]), T + 1_000);
    const back = finishOf();

    expectFinished(await finish(dana, Y, back), back, [[2]]);

    const forFresh = await callForHeaders(fresh, downloadOf(BRISBANE));
    expect(forFresh.status).toBe(403);
    expect(forFresh.headers.get(REPLACED)).toBe(TRANSFER);
    const forDana = await callForHeaders(dana, downloadOf(BRISBANE, 0));
    expect(forDana.status).toBe(200);
    expect(forDana.headers.get(REPLACED)).toBeNull();
  });

  test('[SHARING-317.1] keeps one kind for a phone and a group: taken over after it came back, the phone is told of the takeover', async () => {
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
    expectJoinApproved(
      await approveJoin(taylor, BRISBANE, dana, approval),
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
  test('[SYNC-49.3] answers a phone a transfer replaced as it answers one that never was a member device, and marks its answers with the header', async () => {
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
  test('[SYNC-61.6] keeps one row for the phone a transfer replaced, which does not name the phone that replaced it, and no other header of the request', async () => {
    const world = await danaApproved();
    const { dana, fresh, X } = world;
    await reach(dana, 0);
    const sent = finishOf();

    expectFinished(
      await call(fresh, finishRequest(X, sent), {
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

describe('SHARING-319.2', () => {
  test('[SHARING-319.2] refuses a transfer ID or a URL that is written wrongly, and opens nothing', async () => {
    const { dana, fresh, X } = await transferWorld();
    const approval = JSON.stringify({ groups: [brisbane()] });
    const requests = [
      { method: 'PUT', path: openPath(X.slice(1)) },
      { method: 'PUT', path: openPath(X.toUpperCase()) },
      { method: 'PUT', path: openPath(X, '?a=1') },
      { method: 'POST', path: approvalPath(X, '?a=1'), body: approval },
      {
        method: 'POST',
        path: finishPath(X, '?a=1'),
        body: JSON.stringify(finishOf()),
      },
    ];

    for (const request of requests) {
      const answer = await leavingGroupsAsTheyWere(() => call(fresh, request));
      expectTransferRefused(answer, REQUEST);
    }
    expectTransferRefused(await upgrade(fresh, X, { query: '?a=1' }), REQUEST);

    expect(await timesIdStored(X)).toBe(0);
    // Written rightly, the same opens X, and Dana's phone approves it.
    expectOpened(await open(fresh, X), T);
    expectApproved(await approve(dana, X), T);
  });

  test('[SHARING-319.2] refuses an opening that carries a body, and approvals and finishes whose body is written wrongly', async () => {
    const { dana, fresh, X } = await transferWorld();

    expectTransferRefused(
      await leavingGroupsAsTheyWere(() => open(fresh, X, '{}')),
      REQUEST,
    );
    expect(await timesIdStored(X)).toBe(0);
    expectOpened(await open(fresh, X), T);
    for (const body of ['not json', '{}', '{"groups":[]}']) {
      const answer = await leavingGroupsAsTheyWere(() =>
        approveWith(dana, X, body),
      );
      expectTransferRefused(answer, REQUEST);
    }
    setTime(T + 500);
    expectApproved(await approve(dana, X), T + 500);
    for (const body of ['{}', { ...finishOf(), token: 'a'.repeat(64) }]) {
      const answer = await leavingGroupsAsTheyWere(() =>
        finish(fresh, X, body),
      );
      expectTransferRefused(answer, REQUEST);
    }
    const sent = finishOf();
    expectFinished(await finish(fresh, X, sent), sent, [[1]]);
  });

  test('[SHARING-319.2] refuses a signed GET of the room that is not an upgrade, and connects the upgrade', async () => {
    const { fresh, X } = await freshOpened();

    const answer = await call(fresh, { path: socketPath(X) });

    expectTransferRefused(answer, REQUEST);
    expectUpgraded(await upgrade(fresh, X));
  });

  test('[SHARING-319.2] checks the signature before anything else, and answers the same request once it is signed', async () => {
    const { fresh, X } = await transferWorld();
    const path = openPath(X);

    expectRefused(await send({ method: 'PUT', path }), { error: 'signature' });

    expectOpened(await send(signedBy(fresh, { method: 'PUT', path })), T);
  });

  test('[SHARING-319.2] reports a body written wrongly before no such transfer', async () => {
    const { dana } = await transferWorld();

    const answer = await approveWith(dana, newId(), '{}');

    expectTransferRefused(answer, REQUEST);
  });

  test('[SHARING-319.2] reports an expired transfer before a taken one', async () => {
    const { casey, X } = await freshOpened();
    expectTransferRefused(await open(casey, X), TAKEN);
    setTime(T + TEN_MINUTES);

    const answer = await open(casey, X);

    expectTransferRefused(answer, EXPIRED);
  });

  test('[SHARING-319.2] reports a taken transfer before a stale approval', async () => {
    const { casey, dana, X } = await freshOpened();
    setTime(T + 500);
    expectApproved(await approve(casey, X), T + 500);

    const answer = await approve(dana, X, [brisbane(2, 0)]);

    expectTransferRefused(answer, TAKEN);
  });

  test('[SHARING-319.2] reports an approval sent again with other groups as written wrongly, even when those match the group now', async () => {
    const world = await danaApproved();
    await caseyRemoved(world);
    // The approval it sent is stale now, and the one it sends again matches the group.

    const answer = await approve(world.dana, world.X, [brisbane(2, 0)]);

    expectTransferRefused(answer, REQUEST);
  });

  test('[SHARING-319.2] reports an expired transfer before a stale one', async () => {
    const world = await danaApproved();
    await caseyRemoved(world);
    expectTransferRefused(
      await finish(world.fresh, world.X, finishOf()),
      STALE,
    );
    setTime(T + 500 + HOUR);

    const answer = await finish(world.fresh, world.X, finishOf());

    expectTransferRefused(answer, EXPIRED);
  });

  test('[SHARING-319.2] reports a stale transfer before a finish that names other groups', async () => {
    const { casey, fresh, X } = await danaApproved();
    expectLeft(await leave(casey, BRISBANE), casey);

    const answer = await leavingGroupsAsTheyWere(() =>
      finish(fresh, X, finishOf(BRISBANE, TOKYO)),
    );

    expectTransferRefused(answer, STALE);
  });

  test('[SHARING-319.2] reports a finish that names other groups before a sender that is a member device', async () => {
    const { casey, dana, X } = await transferWorld();
    expectOpened(await open(casey, X), T);
    expectApproved(await approve(dana, X), T);
    expectTransferRefused(await finish(casey, X, finishOf()), ALREADY_A_MEMBER);

    const answer = await leavingGroupsAsTheyWere(() =>
      finish(casey, X, finishOf(BRISBANE, TOKYO)),
    );

    expectTransferRefused(answer, REQUEST);
  });

  test('[SHARING-319.2] reports a sender that is a member device before a full group', async () => {
    const { taylor, casey, dana, X } = await transferWorld();
    const last = await fillGroup(taylor, BRISBANE, 100);
    const opened = now();
    expectOpened(await open(casey, X), opened);
    expectApproved(await approve(dana, X, [brisbane(1, last)]), opened);
    const sent = { groups: [{ groupId: BRISBANE, events: [event(200)] }] };

    const answer = await leavingGroupsAsTheyWere(() => finish(casey, X, sent));

    expectTransferRefused(answer, ALREADY_A_MEMBER);
  });
});

describe('SHARING-329.3', () => {
  test('[SHARING-329.3] stores nothing the room passed on: not the box key, the box, the chunk, nor a header of the upgrade', async () => {
    const { dana, fresh, X } = await freshOpened();
    const receiver = await connected(fresh, X);
    const sender = await connected(dana, X, { 'User-Agent': 'DanasPhone/1.0' });
    const B = bytes(32);
    const K = bytes(73);
    const C = bytes(300);

    sender.sendText(`{"type":"hello","boxKey":"${hexOf(B)}"}`);
    sender.sendText(`{"type":"key","box":"${hexOf(K)}"}`);
    sender.sendBinary(C);
    expect(await receiver.nextOf(2)).toHaveLength(2);
    expect(asBytes(await receiver.next())).toEqual(Buffer.from(C));

    for (const each of [B, K, C]) expect(await timesStored(each)).toBe(0);
    expect(await timesStored('DanasPhone')).toBe(0);
  });

  test('[SHARING-329.3] keeps of a finished transfer its ID, the phone that finished it and the events', async () => {
    const { fresh, X, sent } = await freshFinished();

    expect(await timesIdStored(X)).toBeGreaterThan(0);
    expect(await timesDeviceIdStored(fresh.deviceId)).toBeGreaterThan(0);
    expect(await timesStored(bytesOf(sent.groups[0].events[0].content))).toBe(
      1,
    );
  });

  test('[SHARING-329.3] stores nothing a refused finish carried', async () => {
    const { fresh, X } = await danaApproved();
    const sent = finishOf(BRISBANE, randomUUID());

    expectTransferRefused(await finish(fresh, X, sent), REQUEST);

    expect(await timesStored(bytesOf(sent.groups[1].events[0].content))).toBe(
      0,
    );
    // The transfer is still there for the right finish.
    const right = finishOf();
    expectFinished(await finish(fresh, X, right), right, [[1]]);
  });

  test('[SHARING-329.3] keeps nothing of a transfer that another replaced, as text or as its 32 bytes', async () => {
    const { fresh, X } = await danaApproved();
    expect(await timesIdStored(X)).toBeGreaterThan(0);

    expectOpened(await open(fresh, newId()), T + 500);

    expect(await timesIdStored(X)).toBe(0);
  });

  test("[SHARING-329.3] keeps a replaced transfer's ID out of the database, as text and as its 32 bytes, when another phone tries to open it again", async () => {
    const { fresh, X } = await danaApproved();
    const third = await registered();
    expectOpened(await open(fresh, newId()), T + 500);

    const again = await open(third, X);
    const stored = await timesIdStored(X);

    expect({ again, stored }).toEqual({
      again: { status: 404, body: NO_TRANSFER },
      stored: 0,
    });
  });

  /** The SHA-256 digests a move ID can have: of its 32 bytes, and of its 64 characters. */
  const digestsOf = (id: string) =>
    [bytesOf(id), id].map(
      (written) =>
        new Uint8Array(createHash('sha256').update(written).digest()),
    );

  /** Complete values as databaseContents renders them. A prefix or suffix could hide other data. */
  function digestValues(id: string) {
    return digestsOf(id).flatMap((digest) => {
      const bytes = Buffer.from(digest);
      const hex = bytes.toString('hex');
      return [
        `bytes:${hex}`,
        hex,
        hex.toUpperCase(),
        bytes.toString('base64'),
        bytes.toString('base64url'),
        bytes.toString('latin1'),
      ];
    });
  }

  /** How many stored values hold a SHA-256 digest of the move ID, however the digest is written. */
  async function timesDigestStored(id: string) {
    let times = 0;
    for (const digest of digestsOf(id)) times += await timesStored(digest);
    return times;
  }

  /**
   * The rows the database holds beyond those of `before`, whatever their table. A row
   * counts as often as it is there, so a second copy of a row is one more.
   */
  async function rowsAddedSince(before: Contents) {
    const left = Object.values(before).flat();
    const added: string[] = [];
    for (const row of Object.values(await databaseContents()).flat()) {
      const at = left.indexOf(row);
      if (at < 0) added.push(row);
      else left.splice(at, 1);
    }
    return added.map((row) =>
      Object.values(JSON.parse(row) as Record<string, unknown>).filter(
        (value) => value !== null,
      ),
    );
  }

  test('[SHARING-329.3] keeps the SHA-256 digest of a move ID from the start, and after the cleanup of an approved move whose group was deleted only that digest, in a row of its own, for good', async () => {
    const [dana, fresh] = [await registered(), await registered()];
    const group = randomUUID();
    expectCreated(await createGroup(dana, group), group);
    const before = await databaseContents();
    const X = newId();

    expectOpened(await open(fresh, X), T);
    const atStart = await timesDigestStored(X);
    setTime(T + 500);
    expectApproved(
      await approve(dana, X, [{ groupId: group, epoch: 1, cursor: 0 }]),
      T + 500,
    );
    expectLeft(await leave(dana, group), dana);
    // The approval still names the group, which is gone and is not created again.
    const namedByApproval = (await timesDeviceIdStored(group)) > 0;
    // No request is sent between the cleanup and the reading: one would add its record.
    await cleanUpAt(T + 500 + HOUR);
    const added = await rowsAddedSince(before);
    const kept = {
      id: await timesIdStored(X),
      digest: await timesDigestStored(X),
      group: await timesDeviceIdStored(group),
    };
    await cleanUpAt(T + 365 * DAY);
    const aYearLater = await timesDigestStored(X);
    setTime(T + 365 * DAY);
    const again = await open(fresh, X);

    expect({
      atStart,
      namedByApproval,
      kept,
      aYearLater,
      again,
    }).toEqual({
      atStart: 1,
      namedByApproval: true,
      kept: { id: 0, digest: 1, group: 0 },
      aYearLater: 1,
      again: { status: 404, body: NO_TRANSFER },
    });
    expect(digestValues(X).map((value) => [[value]])).toContainEqual(added);
  });

  test("[SHARING-329.3] [SYNC-322.2] keeps only the digest of a finished move's record once the cleanup deletes it, with what the move changed in its group and the record of the phone it replaced", async () => {
    const { taylor, dana, fresh, X, sent } = await freshFinished();
    expectLeft(await leave(fresh, BRISBANE), fresh);

    await cleanUpAt(T + 60_000);

    setTime(T + 60_000);
    expect({
      id: await timesIdStored(X),
      digest: await timesDigestStored(X),
    }).toEqual({ id: 0, digest: 1 });
    expect(await replacedOn(dana, downloadOf(BRISBANE))).toBe(TRANSFER);
    expect((await everyEvent(taylor, BRISBANE)).map(({ id }) => id)).toEqual([
      sent.groups[0].events[0].id,
    ]);
  });
});

describe('SHARING-336.2', () => {
  test('[SHARING-336.2] answers another method on a path of the transfer API as it answers a path with no route, and changes nothing', async () => {
    const world = await danaApproved();
    const { fresh, X } = world;
    const requests = [
      ...['GET', 'POST', 'DELETE', 'HEAD'].map((method) => ({
        method,
        path: openPath(X),
      })),
      ...['GET', 'PUT', 'DELETE', 'HEAD'].map((method) => ({
        method,
        path: approvalPath(X),
      })),
      ...['POST', 'PUT', 'DELETE', 'HEAD'].map((method) => ({
        method,
        path: socketPath(X),
      })),
      ...['GET', 'PUT', 'DELETE', 'HEAD'].map((method) => ({
        method,
        path: finishPath(X),
      })),
    ];
    expect(requests).toHaveLength(16);
    const noRoute = new Map<string, unknown>();
    for (const method of ['GET', 'POST', 'PUT', 'DELETE', 'HEAD']) {
      const answer = await call(fresh, { method, path: NO_ROUTE });
      expect(answer.status).toBe(404);
      noRoute.set(method, answer);
    }

    for (const request of requests) {
      const answer = await leavingGroupsAsTheyWere(() => call(fresh, request));
      expect(answer).toEqual(noRoute.get(request.method));
    }

    // X and the approval of Dana's phone are still there.
    expectApproved(await approve(world.dana, X), T + 500);
    await expectMembers(world, world.taylor, world.casey, world.dana);
    const sent = finishOf();
    expectFinished(await finish(fresh, X, sent), sent, [[1]]);
  });

  test('[SHARING-336.2] has no route for the chunks of a transfer, and refuses an unsigned GET /t as any unsigned request', async () => {
    const { fresh, X } = await freshOpened();
    const chunk = `/transfers/${X}/chunks/0`;
    const noRoute = await call(fresh, { path: NO_ROUTE });
    expect(noRoute.status).toBe(404);

    expect(await call(fresh, { path: chunk })).toEqual(noRoute);
    expect(
      await call(fresh, { method: 'PUT', path: chunk, body: '{}' }),
    ).toEqual(await call(fresh, { method: 'PUT', path: NO_ROUTE, body: '{}' }));
    expectRefused(await send({ path: '/t' }), { error: 'signature' });
  });
});

describe('SHARING-337.4', () => {
  /**
   * A group of `phones`, the first of which created it; a transfer `comer` opened; and the
   * approval of `old`, one of the phones, which names the group and `others` beside it.
   */
  async function groupWithApproval(
    phones: Phone[],
    old: Phone,
    comer: Phone,
    others: string[] = [],
  ) {
    const groupId = randomUUID();
    expectCreated(await createGroup(phones[0], groupId), groupId);
    for (const member of phones.slice(1)) await addMember(groupId, member);
    const id = newId();
    expectOpened(await open(comer, id), now());
    const groups = [groupId, ...others].map((each) => ({
      groupId: each,
      epoch: 1,
      cursor: 0,
    }));
    expectApproved(await approve(old, id, groups), now());
    return { groupId, id, groups };
  }

  const eventIds = async (phone: Phone, groupId: string) =>
    (await everyEvent(phone, groupId)).map(({ id }) => id);

  test('[SHARING-337.4] answers the same finish sent twice at the same moment the same, and moves the phone once', async () => {
    const owner = await registered();
    const servers = [await ownServer(), await ownServer()];

    for (let round = 0; round < 5; round += 1) {
      const [old, comer] = [await registered(), await registered()];
      const { groupId, id } = await groupWithApproval([owner, old], old, comer);
      const sent = finishOf(groupId);

      const answers = await Promise.all(
        servers.map((server) => callOn(server, comer, finishRequest(id, sent))),
      );

      for (const answer of answers) expectFinished(answer, sent, [[1]]);
      expect(await isMemberDevice(groupId, comer)).toBe(true);
      expect(await isMemberDevice(groupId, old)).toBe(false);
      expect(await isMemberDevice(groupId, owner)).toBe(true);
      expect(await eventIds(owner, groupId)).toEqual([
        sent.groups[0].events[0].id,
      ]);
    }
  });

  test('[SHARING-337.4] lets a finish and a rotation of the same group end as if one followed the other', async () => {
    const owner = await registered();
    const servers = [await ownServer(), await ownServer()];

    for (let round = 0; round < 5; round += 1) {
      const [member, old, comer] = [
        await registered(),
        await registered(),
        await registered(),
      ];
      const { groupId, id } = await groupWithApproval(
        [owner, member, old],
        old,
        comer,
      );
      const sent = finishOf(groupId);
      const removal = rotationOf([owner, old], {
        remove: [member.deviceId],
        events: [],
      });

      const [finished, rotated] = await Promise.all([
        callOn(servers[0], comer, finishRequest(id, sent)),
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

  test('[SHARING-337.4] lets a finish and the old phone approving another transfer end as if one followed the other', async () => {
    const owner = await registered();
    const servers = [await ownServer(), await ownServer()];

    for (let round = 0; round < 5; round += 1) {
      const [old, comer, other] = [
        await registered(),
        await registered(),
        await registered(),
      ];
      const { groupId, id, groups } = await groupWithApproval(
        [owner, old],
        old,
        comer,
      );
      const next = newId();
      expectOpened(await open(other, next), now());
      const sent = finishOf(groupId);

      const [finished, approved] = await Promise.all([
        callOn(servers[0], comer, finishRequest(id, sent)),
        callOn(servers[1], old, approvalRequest(next, { groups })),
      ]);

      const moved = finished.status === 200;
      if (moved) {
        // The finish came first: the old phone is in no group, so its approval is stale.
        expectFinished(finished, sent, [[1]]);
        expectTransferRefused(approved, STALE);
      } else {
        // The approval came first and deleted the one being finished.
        expectTransferRefused(finished, NO_TRANSFER);
        expectApproved(approved, now());
      }
      expect(await isMemberDevice(groupId, comer)).toBe(moved);
      expect(await isMemberDevice(groupId, old)).toBe(!moved);
    }
  });

  test('[SHARING-337.4] moves both groups of a transfer or neither when a phone leaves one of them at the same moment, and answers both requests', async () => {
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
      const { groupId, id } = await groupWithApproval(
        [owner, member, old],
        old,
        comer,
        [second],
      );
      const sent = finishOf(groupId, second);

      const [finished, left] = await Promise.all([
        callOn(servers[0], comer, finishRequest(id, sent)),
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

  test('[SHARING-337.4] records the approval of exactly one of two phones that approve the same transfer at the same moment', async () => {
    const owner = await registered();
    const servers = [await ownServer(), await ownServer()];

    for (let round = 0; round < 5; round += 1) {
      const [first, second, comer] = [
        await registered(),
        await registered(),
        await registered(),
      ];
      const groupId = randomUUID();
      expectCreated(await createGroup(owner, groupId), groupId);
      await addMember(groupId, first);
      await addMember(groupId, second);
      const id = newId();
      expectOpened(await open(comer, id), now());
      const groups = [{ groupId, epoch: 1, cursor: 0 }];
      const approvers = [first, second];

      const answers = await Promise.all(
        approvers.map((phone, index) =>
          callOn(servers[index], phone, approvalRequest(id, { groups })),
        ),
      );

      expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
      const won = answers.findIndex(({ status }) => status === 200);
      expectApproved(answers[won], now());
      expectTransferRefused(answers[1 - won], TAKEN);
      expectApproved(await approve(approvers[won], id, groups), now());
      expectTransferRefused(
        await approve(approvers[1 - won], id, groups),
        TAKEN,
      );
    }
  });
});
