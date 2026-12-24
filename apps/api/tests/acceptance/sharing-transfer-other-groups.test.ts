import { randomUUID } from 'node:crypto';
import {
  now,
  registered,
  setTime,
  timesStored,
  type Phone,
} from './sharing-api';
import {
  NONE,
  askResult,
  bytesOf,
  expectHandover,
  isMemberDevice,
} from './sharing-decisions-api';
import {
  CODE_B,
  CODE_C,
  WEEK,
  expectCard,
  readInvite,
} from './sharing-invites-api';
import {
  expectLeft,
  expectRotated,
  leave,
  rotate,
  rotationNeeded,
  rotationOf,
} from './sharing-removal-api';
import { REPLACED, TAKEOVER } from './sharing-takeover-api';
import {
  HOUR,
  STALE,
  approve,
  approvedToJoin,
  approvedToTakeOver,
  brisbane,
  danaApproved,
  expectApproved,
  expectFinished,
  expectOpened,
  expectTransferRefused,
  fillGroup,
  finish,
  finishOf,
  freshFinished,
  newId,
  open,
  transferWorld,
  type TransferWorld,
} from './sharing-transfers-api';
import {
  BRISBANE,
  GROUP_FULL,
  NOT_A_MEMBER,
  TOKYO,
  addMember,
  callForHeaders,
  createGroup,
  download,
  event,
  eventsPath,
  expectCreated,
  expectUploaded,
  leavingGroupsAsTheyWere,
  upload,
  uploadOf,
  useSyncApi,
} from './sync-api';
import {
  LEDGER,
  asMember,
  expectClosedAfter,
  expectNotUpgraded,
  groupSocket,
  upgradeOn,
  useRoomSockets,
} from './sync-rooms-api';
import { chunksStored } from './sync-snapshot-api';

// The new phone of a move may have been approved into a group that its user's old phone is
// not in, and not have joined it yet. It replaces its data before it finishes the move, so
// it never will: the finish takes it out there, as if it had left (SHARING-515.1). What the
// finish does with a request that still waits there is in sharing-transfer-requests.test.ts.

useRoomSockets();
useSyncApi();

/** The move's world with Tokyo, which Taylor's phone created, Casey's phone is in and Dana's is not. */
async function withTokyo(): Promise<TransferWorld> {
  const world = await transferWorld();
  expectCreated(await createGroup(world.taylor, TOKYO), TOKYO);
  await addMember(TOKYO, world.casey);
  return world;
}

const intoTokyo = { groupId: TOKYO, code: CODE_B };

/** Tokyo's member devices are exactly `devices`, it is at `epoch`, and it needs a rotation. */
async function expectTokyoNeedsRotation(
  taylor: Phone,
  devices: Phone[],
  epoch = 1,
) {
  expect(await upload(taylor, TOKYO, [event()], epoch)).toEqual({
    status: 409,
    body: rotationNeeded(...devices),
  });
}

describe('SHARING-515.1', () => {
  test('[SHARING-515.1] takes the phone that finishes a move out of every other group it was approved into and has not joined, as if it had left: one group needs a rotation and keeps its invite, and one that has no other phone is deleted', async () => {
    const world = await withTokyo();
    const { taylor, casey, dana, fresh } = world;
    const paris = randomUUID();
    expectCreated(await createGroup(taylor, paris), paris);
    const { approval, snapshot, shown } = await approvedToJoin(
      world,
      intoTokyo,
    );
    await approvedToJoin(world, { groupId: paris, code: CODE_C });
    expectLeft(await leave(taylor, paris), taylor);

    await freshFinished([brisbane()], world);

    expect(await isMemberDevice(BRISBANE, fresh)).toBe(true);
    expect(await isMemberDevice(TOKYO, dana)).toBe(false);
    await expectTokyoNeedsRotation(taylor, [taylor, casey]);
    expect(await chunksStored(snapshot)).toBe(0);
    expect(await timesStored(bytesOf(approval.box))).toBe(0);
    const refused = await callForHeaders(fresh, uploadOf(TOKYO, [event()]));
    expect(refused.status).toBe(403);
    expect(refused.body).toEqual(NOT_A_MEMBER);
    expect(refused.headers.get(REPLACED)).toBeNull();
    expect(await askResult(fresh, CODE_B)).toEqual(NONE);
    const other = await registered();
    expectCard(await readInvite(other, CODE_B), world.opened + WEEK, shown);
    expectCreated(await createGroup(taylor, paris), paris);
    expect(await isMemberDevice(paris, fresh)).toBe(false);
    const first = [event()];
    expectUploaded(await upload(taylor, paris, first), first, [1]);
  });

  test('[SHARING-515.1] does so for a phone approved to take over a member, whose phone stays out', async () => {
    const world = await withTokyo();
    const { taylor, casey, fresh } = world;
    await approvedToTakeOver(
      world,
      { remove: [casey], staying: [taylor] },
      intoTokyo,
    );

    await freshFinished([brisbane()], world);

    await expectTokyoNeedsRotation(taylor, [taylor], 2);
    const told = [];
    for (const phone of [casey, fresh]) {
      const { status, body, headers } = await callForHeaders(phone, {
        path: `${eventsPath(TOKYO)}?after=0`,
      });
      told.push({ status, body, replaced: headers.get(REPLACED) });
    }
    expect(told).toEqual([
      { status: 403, body: NOT_A_MEMBER, replaced: TAKEOVER },
      { status: 403, body: NOT_A_MEMBER, replaced: null },
    ]);
  });

  test('[SHARING-515.1] changes nothing in a group the phone has finished joining', async () => {
    const world = await withTokyo();
    const { taylor, casey, fresh } = world;
    await approvedToJoin(world, intoTokyo);
    expect((await download(fresh, TOKYO, 0)).status).toBe(200);

    await freshFinished([brisbane()], world);

    for (const phone of [taylor, casey, fresh]) {
      expect(await isMemberDevice(TOKYO, phone)).toBe(true);
    }
    // It takes an upload under key epoch 1: it needs no rotation.
    const sent = [event()];
    expectUploaded(await upload(fresh, TOKYO, sent), sent, [2]);
  });

  test('[SHARING-515.1] [SHARING-315.3] leaves the approval as it was when the finish is stale, and the next move of the same phones ends it', async () => {
    const world = await withTokyo();
    const { taylor, casey, dana, fresh, X } = world;
    const { approval } = await approvedToJoin(world, intoTokyo);
    await danaApproved([brisbane()], world);
    const removal = rotationOf([taylor, dana], {
      remove: [casey.deviceId],
      events: [],
    });
    expectRotated(await rotate(taylor, BRISBANE, removal), removal, []);

    expectTransferRefused(
      await leavingGroupsAsTheyWere(() => finish(fresh, X, finishOf())),
      STALE,
    );

    expectHandover(await askResult(fresh, CODE_B), TOKYO, taylor, approval);
    const Y = newId();
    expectOpened(await open(fresh, Y), now());
    expectApproved(await approve(dana, Y, [brisbane(2)]), now());
    const sent = finishOf();
    expectFinished(await finish(fresh, Y, sent), sent, [[1]]);
    await expectTokyoNeedsRotation(taylor, [taylor, casey]);
  });

  test('[SHARING-515.1] [SHARING-315.3] leaves the approval as it was when a group of the move is full, and ends it with the finish that fits', async () => {
    const world = await withTokyo();
    const { taylor, casey, fresh, X } = world;
    const last = await fillGroup(taylor, BRISBANE, 100);
    const { approval } = await approvedToJoin(world, intoTokyo);
    await danaApproved([brisbane(1, last)], world);

    expectTransferRefused(
      await leavingGroupsAsTheyWere(() => finish(fresh, X, finishOf())),
      GROUP_FULL,
    );

    expectHandover(await askResult(fresh, CODE_B), TOKYO, taylor, approval);
    const fits = { groups: [{ groupId: BRISBANE, events: [event(100)] }] };
    expectFinished(await finish(fresh, X, fits), fits, [[last + 1]]);
    await expectTokyoNeedsRotation(taylor, [taylor, casey]);
  });

  test('[SHARING-515.1] [SHARING-316.2] leaves a group the phone was approved into since when the same finish is sent again', async () => {
    const world = await withTokyo();
    const { taylor, casey, fresh, X } = world;
    await approvedToJoin(world, intoTokyo);
    const { sent } = await freshFinished([brisbane()], world);
    const rotation = rotationOf([taylor, casey], { events: [] });
    expectRotated(await rotate(taylor, TOKYO, rotation), rotation, []);
    const { approval } = await approvedToJoin(world, {
      ...intoTokyo,
      last: 1,
      epoch: 2,
      invites: false,
    });
    setTime(world.opened + 2 * HOUR);

    const again = await leavingGroupsAsTheyWere(() => finish(fresh, X, sent));

    expectFinished(again, sent, [[1]]);
    expect(await isMemberDevice(TOKYO, fresh)).toBe(true);
    expectHandover(await askResult(fresh, CODE_B), TOKYO, taylor, approval);
  });

  test("[SHARING-515.1] closes the connection the phone has in that group's room, with no notice, and tells the other member phones there once", async () => {
    const world = await withTokyo();
    const { taylor, fresh } = world;
    const paris = randomUUID();
    expectCreated(await createGroup(taylor, paris), paris);
    await approvedToJoin(world, intoTokyo);
    await approvedToJoin(world, { groupId: paris, code: CODE_C });
    expectLeft(await leave(taylor, paris), taylor);
    const inTokyo = await asMember(fresh, TOKYO);
    const inParis = await asMember(fresh, paris);
    const member = await asMember(taylor, TOKYO);

    await freshFinished([brisbane()], world);

    await expectClosedAfter(inTokyo, []);
    await expectClosedAfter(inParis, []);
    const told = [await member.next()];
    member.sendText('ping');
    told.push(await member.next());
    expect(told).toEqual([LEDGER, 'pong']);
    expectNotUpgraded(
      await upgradeOn(fresh, groupSocket(TOKYO)),
      403,
      NOT_A_MEMBER,
    );
  });
});
