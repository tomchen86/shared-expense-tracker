import { randomUUID } from 'node:crypto';
import { T, registered, setTime, timesStored, type Phone } from './sharing-api';
import {
  NO_REQUEST,
  approvalOf,
  approve as approveJoin,
  expectDecisionRefused,
  expectRequests,
  isMemberDevice,
  listRequests,
  reject,
} from './sharing-decisions-api';
import {
  ALREADY_A_MEMBER,
  CODE_A,
  CODE_B,
  CODE_C,
  WEEK,
  cancelRequest,
  card,
  expectCard,
  expectInvite,
  expectRequestAnswered,
  joinRequest,
  putInvite,
  readInvite,
  sendRequest,
} from './sharing-invites-api';
import {
  expectRotated,
  listed,
  rotate,
  rotationNeeded,
  rotationOf,
} from './sharing-removal-api';
import { takeOver, takeoverOf } from './sharing-takeover-api';
import {
  brisbane,
  danaApproved,
  expectFinished,
  expectTransferRefused,
  fillGroup,
  finish,
  finishOf,
  freshFinished,
  transferWorld,
} from './sharing-transfers-api';
import {
  BRISBANE,
  GROUP_FULL,
  REQUEST,
  TOKYO,
  addMember,
  call,
  createGroup,
  download,
  event,
  expectCreated,
  expectUploaded,
  leavingGroupsAsTheyWere,
  upload,
  useSyncApi,
  wrongEpoch,
} from './sync-api';
import {
  LEDGER,
  REQUESTS,
  asApplicant,
  asMember,
  expectStillOpen,
  inviteSocket,
  someoneAsks,
  upgradeOn,
  useRoomSockets,
} from './sync-rooms-api';
import { snapshotOf, uploadAll } from './sync-snapshot-api';

// A phone that has requests waiting can still be moved to, into the groups it asked to join
// or into others. The finish then deletes its requests in every group (SHARING-420.2) and
// closes the connections it kept for them, telling nobody of a request (SHARING-422.2).

useRoomSockets();
useSyncApi();

// The request, including which member the applicant asks to take over, is
// opaque to the API. Send the very same content's digest in both decisions.
async function requestIn(
  group: string,
  code: string,
  member: Phone,
  applicant: Phone,
) {
  const shown = card();
  expectInvite(await putInvite(member, group, code, shown), code, T + WEEK);
  const content = joinRequest();
  expectRequestAnswered(await sendRequest(applicant, code, content), code);
  expectRequests(await listRequests(member, group), [
    [code, applicant, content],
  ]);
  return { content, shown };
}

const twoGroups = [brisbane(), { groupId: TOKYO, epoch: 1, cursor: 0 }];

async function requestsInTwoGroups() {
  const world = await transferWorld();
  const { dana, taylor, fresh } = world;
  expectCreated(await createGroup(dana, TOKYO), TOKYO);
  await addMember(TOKYO, taylor);
  const { content: P } = await requestIn(BRISBANE, CODE_A, taylor, fresh);
  const { content: Q } = await requestIn(TOKYO, CODE_B, taylor, fresh);
  return { world, P, Q };
}

test("[SHARING-420.2] removes the finishing phone's requests in the groups of the move and in another group, where the other phone's request stays and the removed one can no longer be approved", async () => {
  const { world, P, Q } = await requestsInTwoGroups();
  const { taylor, fresh } = world;
  const paris = randomUUID();
  expectCreated(await createGroup(taylor, paris), paris);
  const { content: R } = await requestIn(paris, CODE_C, taylor, fresh);
  const other = await registered();
  const theirs = joinRequest();
  expectRequestAnswered(await sendRequest(other, CODE_C, theirs), CODE_C);
  const snapshot = snapshotOf(taylor, fresh);
  await uploadAll(paris, snapshot);

  await freshFinished(twoGroups, world);

  const first = await listRequests(taylor, BRISBANE);
  const second = await listRequests(taylor, TOKYO);
  const third = await listRequests(taylor, paris);
  const approval = await approveJoin(
    taylor,
    paris,
    fresh,
    approvalOf(R, snapshot),
  );
  const empty = { status: 200, body: { requests: [], more: false } };
  expect({
    first,
    second,
    approval,
    stored: [await timesStored(P), await timesStored(Q), await timesStored(R)],
  }).toEqual({
    first: empty,
    second: empty,
    approval: { status: 404, body: NO_REQUEST },
    stored: [0, 0, 0],
  });
  expectRequests(third, [[CODE_C, other, theirs]]);
  // Taylor's phone is the group's only member device, and nobody left: it takes an upload.
  const sent = [event()];
  expectUploaded(await upload(taylor, paris, sent), sent, [1]);
  expect(await isMemberDevice(paris, fresh)).toBe(false);
});

test('[SHARING-420.2] [SHARING-316.2] leaves a request the phone has sent since when the same finish is sent again', async () => {
  const world = await transferWorld();
  const { taylor, fresh, X } = world;
  const paris = randomUUID();
  expectCreated(await createGroup(taylor, paris), paris);
  await requestIn(BRISBANE, CODE_A, taylor, fresh);
  await requestIn(paris, CODE_C, taylor, fresh);
  const { sent } = await freshFinished([brisbane()], world);
  const later = joinRequest();
  expectRequestAnswered(await sendRequest(fresh, CODE_C, later), CODE_C);

  const again = await finish(fresh, X, sent);

  expectFinished(again, sent, [[1]]);
  expectRequests(await listRequests(taylor, paris), [[CODE_C, fresh, later]]);
});

test('[SHARING-420.2] [SHARING-315.3] a refusal leaves the requests, including one in a group processed before a full group', async () => {
  const { world, P, Q } = await requestsInTwoGroups();
  const { taylor, fresh, X } = world;
  await fillGroup(taylor, TOKYO);
  await danaApproved(twoGroups, world);
  expectTransferRefused(
    await leavingGroupsAsTheyWere(() => finish(fresh, X, finishOf(BRISBANE))),
    REQUEST,
  );
  expectTransferRefused(
    await leavingGroupsAsTheyWere(() =>
      finish(fresh, X, finishOf(BRISBANE, TOKYO)),
    ),
    GROUP_FULL,
  );
  expectRequests(await listRequests(taylor, BRISBANE), [[CODE_A, fresh, P]]);
  expectRequests(await listRequests(taylor, TOKYO), [[CODE_B, fresh, Q]]);
});

test.each([
  { when: 'before rotation', rotated: false, cancelled: false },
  { when: 'after rotation', rotated: true, cancelled: false },
  { when: 'after cancellation and rotation', rotated: true, cancelled: true },
])(
  '[SHARING-420.2] [SHARING-174.1] [SHARING-302.1] no request to list, approve or take over for the finishing phone $when',
  async ({ rotated, cancelled }) => {
    const world = await transferWorld();
    const { taylor, casey, fresh, dana } = world;
    const { content: P, shown } = await requestIn(
      BRISBANE,
      CODE_A,
      taylor,
      fresh,
    );
    const other = await registered();
    const Q = joinRequest();
    expectRequestAnswered(await sendRequest(other, CODE_A, Q), CODE_A);
    if (cancelled) {
      expectRequestAnswered(await cancelRequest(fresh, CODE_A), CODE_A);
    }
    await freshFinished([brisbane()], world);
    const members = [taylor, casey, fresh];
    expect(await upload(taylor, BRISBANE, [event()])).toEqual({
      status: 409,
      body: rotationNeeded(...members),
    });
    // A rotation is possible before the phone revokes the invite. At that point
    // neither the rotation check nor an incomplete snapshot can stop a takeover.
    if (rotated) {
      setTime(T + 2_000);
      const rotation = rotationOf(members, { events: [] });
      expectRotated(await rotate(taylor, BRISBANE, rotation), rotation, []);
    }
    const epoch = rotated ? 2 : 1;
    const snapshot = snapshotOf(taylor, fresh, { epoch, sequence: 1 });
    await uploadAll(BRISBANE, snapshot);
    const state = async () => ({
      devices: await call(taylor, { path: `/groups/${BRISBANE}/devices` }),
      // A well-formed rotation naming all current devices but skipping an
      // epoch gives the current one even while uploads require a rotation.
      epoch: await rotate(taylor, BRISBANE, rotationOf(members, { epoch: 9 })),
      events: await download(taylor, BRISBANE, 0),
    });
    expectCard(await readInvite(other, CODE_A), T + WEEK, shown);
    const before = await state();
    expect(before.devices).toEqual({
      status: 200,
      body: {
        devices: listed(...members).map((deviceId) => ({
          deviceId,
          syncedAtMs: deviceId === fresh.deviceId ? T + 1_000 : null,
        })),
      },
    });
    expect(before.epoch).toEqual({ status: 409, body: wrongEpoch(epoch) });
    expect((await download(dana, BRISBANE, 0)).status).toBe(403);
    // The first download set Taylor's progress. Take the comparison from here.
    const unchanged = await state();
    const requests = await listRequests(taylor, BRISBANE);
    const approval = await approveJoin(
      taylor,
      BRISBANE,
      fresh,
      approvalOf(P, snapshot, { epoch, cursor: 1 }),
    );
    const takeover = await takeOver(
      taylor,
      BRISBANE,
      fresh,
      takeoverOf(
        P,
        snapshot,
        { remove: [fresh], staying: [taylor, casey] },
        { epoch: epoch + 1, cursor: 1 },
      ),
    );
    const after = await state();
    const missing = { status: 404, body: NO_REQUEST };
    expect({ approval, takeover, after }).toEqual({
      approval: missing,
      takeover: missing,
      after: unchanged,
    });
    expectRequests(requests, [[CODE_A, other, Q]]);
    expectRequests(await listRequests(taylor, BRISBANE), [[CODE_A, other, Q]]);
    expect(await timesStored(P)).toBe(0);
    // Last, so that a rejection that found a request cannot hide it from the checks above.
    expectDecisionRefused(await reject(taylor, BRISBANE, fresh, P), NO_REQUEST);
  },
);

test('[SHARING-422.2] closes the connection the finishing phone kept for its request, with no notice, and tells the member phones of the ledger only', async () => {
  const world = await transferWorld();
  const { taylor, fresh } = world;
  await requestIn(BRISBANE, CODE_A, taylor, fresh);
  const other = await registered();
  expectRequestAnswered(
    await sendRequest(other, CODE_A, joinRequest()),
    CODE_A,
  );
  const waiting = await asApplicant(fresh, CODE_A);
  const otherWaiting = await asApplicant(other, CODE_A);
  const member = await asMember(taylor, BRISBANE);

  await freshFinished([brisbane()], world);
  const closed = await waiting.closed;
  const unread = waiting.unread;
  // Each pong marks the end of one action's notices. An extra request notice
  // from the finish would otherwise look like the next applicant's notice.
  const told = [await member.next()];
  member.sendText('ping');
  told.push(await member.next());
  await someoneAsks();
  told.push(await member.next());
  member.sendText('ping');
  told.push(await member.next());
  const again = await upgradeOn(fresh, inviteSocket(CODE_A));

  expect({
    closed,
    unread,
    told,
    again: { status: again.status, body: again.body },
  }).toEqual({
    closed: true,
    unread: [],
    told: [LEDGER, 'pong', REQUESTS, 'pong'],
    again: { status: 409, body: ALREADY_A_MEMBER },
  });
  // Another phone's request is still waiting, and its connection got nothing.
  await expectStillOpen(otherWaiting);
});

test('[SHARING-422.2] closes, with no notice, the connection the finishing phone kept in each of the two groups of the move', async () => {
  const { world } = await requestsInTwoGroups();
  const { fresh } = world;
  const first = await asApplicant(fresh, CODE_A);
  const second = await asApplicant(fresh, CODE_B);

  await freshFinished(twoGroups, world);

  const closed = [await first.closed, await second.closed];
  const again = [];
  for (const code of [CODE_A, CODE_B]) {
    const { status, body } = await upgradeOn(fresh, inviteSocket(code));
    again.push({ status, body });
  }
  expect({ closed, unread: [first.unread, second.unread], again }).toEqual({
    closed: [true, true],
    unread: [[], []],
    again: [
      { status: 409, body: ALREADY_A_MEMBER },
      { status: 409, body: ALREADY_A_MEMBER },
    ],
  });
});

test('[SHARING-422.2] closes, with no notice, the connection the finishing phone kept for a request in a group the move does not list, and tells nobody there', async () => {
  const world = await transferWorld();
  const { taylor, fresh } = world;
  const paris = randomUUID();
  expectCreated(await createGroup(taylor, paris), paris);
  await requestIn(paris, CODE_C, taylor, fresh);
  const other = await registered();
  expectRequestAnswered(
    await sendRequest(other, CODE_C, joinRequest()),
    CODE_C,
  );
  const waiting = await asApplicant(fresh, CODE_C);
  const otherWaiting = await asApplicant(other, CODE_C);
  const member = await asMember(taylor, paris);

  await freshFinished([brisbane()], world);

  const closed = await waiting.closed;
  const unread = waiting.unread;
  // A notice that the finish sent would come before the pong, or be taken for the next
  // applicant's.
  member.sendText('ping');
  const told = [await member.next()];
  await someoneAsks(CODE_C);
  told.push(await member.next());
  member.sendText('ping');
  told.push(await member.next());
  const again = await upgradeOn(fresh, inviteSocket(CODE_C));
  expect({
    closed,
    unread,
    told,
    again: { status: again.status, body: again.body },
  }).toEqual({
    closed: true,
    unread: [],
    told: ['pong', REQUESTS, 'pong'],
    again: { status: 404, body: NO_REQUEST },
  });
  await expectStillOpen(otherWaiting);
});

test('[SHARING-422.2] [SHARING-315.3] keeps connections open without notices on refusal, including rollback when the second group is full', async () => {
  const { world } = await requestsInTwoGroups();
  const { taylor, fresh, X } = world;
  await fillGroup(taylor, TOKYO);
  const waiting = await asApplicant(fresh, CODE_A);
  const second = await asApplicant(fresh, CODE_B);
  const member = await asMember(taylor, BRISBANE);
  await danaApproved(twoGroups, world);

  expectTransferRefused(await finish(fresh, X, finishOf(BRISBANE)), REQUEST);

  await expectStillOpen(waiting);

  // Brisbane comes first in the request and has room: only Tokyo is full.
  expectTransferRefused(
    await finish(fresh, X, finishOf(BRISBANE, TOKYO)),
    GROUP_FULL,
  );

  // A notice or a close sent for Brisbane would come before the answer to the ping.
  await expectStillOpen(waiting);
  await expectStillOpen(second);
  await expectStillOpen(member);
});
