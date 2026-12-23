import { setTimeout as sleep } from 'node:timers/promises';
import {
  NO_ROUTE,
  T,
  expectPassed,
  expectRefused,
  registered,
  send,
  setTime,
  signedBy,
  type Phone,
} from './sharing-api';
import {
  MOST_MEMBER_DEVICES,
  approvalOf,
  approve,
  caseyAsked,
  expectApproved,
  isMemberDevice,
  reject,
} from './sharing-decisions-api';
import {
  CODE_A,
  CODE_B,
  bothInBrisbane,
  card,
  putInvite,
  taylorWithBrisbaneAndCasey,
} from './sharing-invites-api';
import {
  DANA,
  expectLeft,
  expectRotated,
  leave,
  removingDana,
  rotate,
} from './sharing-removal-api';
import {
  caseyAsksWithDanaIn,
  expectTakenOver,
  takeOver,
  takeoverOf,
} from './sharing-takeover-api';
import {
  brisbane,
  danaApproved,
  expectFinished,
  finish,
  finishOf,
  transferWorld,
  type TransferGroup,
} from './sharing-transfers-api';
import {
  BRISBANE,
  NOT_A_MEMBER,
  REQUEST,
  TOKYO,
  aMinuteLater,
  addMember,
  call,
  createGroup,
  download,
  event,
  events,
  expectCreated,
  expectGroupRefused,
  expectUploaded,
  upload,
  uploadBody,
  useSyncApi,
  wrongEpoch,
} from './sync-api';
import {
  DAY,
  THIRTY_DAYS,
  cleanUpAt,
  expectSnapshotNeeded,
} from './sync-cleanup-api';
import {
  NO_SNAPSHOT,
  ask,
  expectSnapshotRefused,
  expectStored,
  snapshotOf,
  uploadAll,
  uploadChunk,
} from './sync-snapshot-api';
import {
  LEDGER,
  REQUESTS,
  asApplicant,
  asMember,
  connect,
  expectClosedAfter,
  expectNotUpgraded,
  expectStillOpen,
  expectUpgraded,
  groupSocket,
  someoneAsks,
  someoneAsksUnderANewInvite,
  storingNothingElse,
  takenOutWithNoRequest,
  threeWithAnInvite,
  upgradeOn,
  useRoomSockets,
  watchQueries,
} from './sync-rooms-api';

// The room of a group (ADR-0050; docs/specs/sync/spec.md, SYNC-360.2 to 364.1): a member
// device keeps a connection to it, and the API tells the room when the group has new
// events. The tests open real connections to the Node entry file, as a phone would. The
// room tells a phone nothing but that something changed, so a test that says a
// connection is not told has something else sent to it afterwards and takes that as the
// next message.

useRoomSockets();
useSyncApi();

const tooManyRequests = (retryAfterMs: number) =>
  ({ error: 'too-many-requests', retryAfterMs }) as const;

/** `phone` uploads one new event to Brisbane, which gets the number `sequence`. */
async function uploadsOne(phone: Phone, sequence: number) {
  const sent = [event()];
  expectUploaded(await upload(phone, BRISBANE, sent), sent, [sequence]);
  return sent;
}

/** The refusal of a request whose signature does not match what the API received (SHARING-34.2). */
const SIGNATURE = { error: 'signature' } as const;

describe('SYNC-360.2', () => {
  test("[SYNC-360.2] connects a member device to its group's room, and keeps the connection open", async () => {
    const [taylor, casey] = await bothInBrisbane();

    const socket = await asMember(taylor, BRISBANE);

    await expectStillOpen(socket);
    await uploadsOne(casey, 1);
    expect(await socket.next()).toBe(LEDGER);
  });

  test('[SYNC-360.2] refuses an upgrade with no signature as any request with none, and connects the same upgrade once it is signed', async () => {
    const [taylor] = await bothInBrisbane();

    const { status, body } = await upgradeOn(undefined, groupSocket(BRISBANE));
    expectRefused({ status, body }, { error: 'signature' });

    expectUpgraded(await upgradeOn(taylor, groupSocket(BRISBANE)));
  });

  test('[SYNC-360.2] refuses a registered phone that is no member device, with the answer a group that does not exist gets', async () => {
    const [taylor, casey] = await taylorWithBrisbaneAndCasey();

    const noMember = await upgradeOn(casey, groupSocket(BRISBANE));
    const noGroup = await upgradeOn(casey, groupSocket(TOKYO));

    expectNotUpgraded(noMember, 403, NOT_A_MEMBER);
    expectNotUpgraded(noGroup, 403, NOT_A_MEMBER);
    // Brisbane's own member device is let in.
    expectUpgraded(await upgradeOn(taylor, groupSocket(BRISBANE)));
  });

  test.each([
    ['a group ID in capitals', groupSocket(BRISBANE.toUpperCase())],
    ['a group ID that is no version-4 UUID', groupSocket('brisbane')],
    ['a query', groupSocket(BRISBANE, '?after=0')],
  ])(
    '[SYNC-360.2] refuses an upgrade written with %s as malformed, from a member device and from any other',
    async (_, path) => {
      const [taylor, casey] = await taylorWithBrisbaneAndCasey();

      expectNotUpgraded(await upgradeOn(taylor, path), 400, REQUEST);
      // Malformed comes before "not a member".
      expectNotUpgraded(await upgradeOn(casey, path), 400, REQUEST);
      // The same path, written right, is taken.
      expectUpgraded(await upgradeOn(taylor, groupSocket(BRISBANE)));
    },
  );

  test('[SYNC-360.2] refuses an upgrade whose path ends in a bare ? for its signature, before any route: such a path cannot be signed (SHARING-18.1)', async () => {
    const [taylor, casey] = await taylorWithBrisbaneAndCasey();

    // Not "malformed": the checks of a signed request come first (SHARING-34.2).
    expectNotUpgraded(
      await upgradeOn(taylor, groupSocket(BRISBANE, '?')),
      401,
      SIGNATURE,
    );
    expectNotUpgraded(
      await upgradeOn(casey, groupSocket(BRISBANE, '?')),
      401,
      SIGNATURE,
    );
    // The same path with no ? is taken.
    expectUpgraded(await upgradeOn(taylor, groupSocket(BRISBANE)));
  });

  test("[SYNC-360.2] refuses a GET of the room's path that asks for no upgrade as malformed", async () => {
    const [taylor] = await bothInBrisbane();

    const plain = await upgradeOn(taylor, groupSocket(BRISBANE), {
      upgrade: false,
    });

    expectNotUpgraded(plain, 400, REQUEST);
    expectUpgraded(await upgradeOn(taylor, groupSocket(BRISBANE)));
  });

  test.each(['POST', 'PUT', 'DELETE'])(
    "[SYNC-360.2] takes a %s of the room's path for a request to a path with no route",
    async (method) => {
      const [taylor] = await bothInBrisbane();

      expectPassed(await call(taylor, { method, path: groupSocket(BRISBANE) }));
      // The path has a route for an upgrade.
      expectUpgraded(await upgradeOn(taylor, groupSocket(BRISBANE)));
    },
  );

  test('[SYNC-360.2] negotiates no compression when the upgrade asks for it', async () => {
    const [taylor] = await bothInBrisbane();

    const answer = await upgradeOn(taylor, groupSocket(BRISBANE), {
      headers: {
        'Sec-WebSocket-Extensions':
          'permessage-deflate; client_max_window_bits',
      },
    });

    expectUpgraded(answer);
    expect(answer.headers['sec-websocket-extensions']).toBeUndefined();
  });

  test("[SYNC-360.2] counts the upgrade as one of the phone's 60 requests a minute, and none of the pings after it", async () => {
    const [taylor] = await bothInBrisbane();
    // A minute after the registration, so that only what follows counts.
    aMinuteLater();
    for (let each = 0; each < 59; each += 1) {
      expectPassed(await send(signedBy(taylor, { path: NO_ROUTE })));
    }

    // The 60th request.
    const socket = await asMember(taylor, BRISBANE);
    for (let each = 0; each < 100; each += 1) socket.sendText('ping');
    expect(await socket.nextOf(100)).toEqual(Array(100).fill('pong'));

    expectRefused(
      await send(signedBy(taylor, { path: NO_ROUTE })),
      tooManyRequests(60_000),
    );
  });

  test('[SYNC-360.2] closes the connection a device had when the same device connects again, and tells the new one', async () => {
    const [taylor, casey] = await bothInBrisbane();
    const first = await asMember(taylor, BRISBANE);

    const second = await asMember(taylor, BRISBANE);

    await expectClosedAfter(first, []);
    await uploadsOne(casey, 1);
    expect(await second.next()).toBe(LEDGER);
  });

  test('[SYNC-360.2] keeps the connections of two member devices side by side', async () => {
    const [taylor, casey] = await bothInBrisbane();

    const taylors = await asMember(taylor, BRISBANE);
    const caseys = await asMember(casey, BRISBANE);

    await expectStillOpen(taylors);
    await expectStillOpen(caseys);
  });

  test('[SYNC-360.2] connects every one of the 20 member devices a group can have', async () => {
    const [taylor, casey] = await bothInBrisbane();
    const others = [casey];
    while (others.length < MOST_MEMBER_DEVICES - 1) {
      const phone = await registered();
      await addMember(BRISBANE, phone);
      others.push(phone);
    }

    const sockets = [];
    for (const phone of others) sockets.push(await asMember(phone, BRISBANE));
    await uploadsOne(taylor, 1);

    for (const socket of sockets) expect(await socket.next()).toBe(LEDGER);
  });

  test('[SYNC-360.2] connects a member device of a group that needs a new key', async () => {
    const { taylor, dana } = await threeWithAnInvite();
    expectLeft(await leave(dana, BRISBANE), dana);

    const socket = await asMember(taylor, BRISBANE);

    await expectStillOpen(socket);
  });
});

/** Tokyo as an approval names it: key epoch 1 and cursor 0. */
const TOKYO_MOVED: TransferGroup = { groupId: TOKYO, epoch: 1, cursor: 0 };

/**
 * The start of a transfer with Tokyo too, which Dana's phone created and Casey's phone is
 * a member device of: no event, key epoch 1.
 */
async function danaInTwoGroups() {
  const world = await transferWorld();
  expectCreated(await createGroup(world.dana, TOKYO), TOKYO);
  await addMember(TOKYO, world.casey);
  return world;
}

describe('SYNC-361.1', () => {
  test('[SYNC-361.1] tells the other member devices connected to the room, in one text message with no content, once an upload stored a new event', async () => {
    const { taylor, casey, dana } = await threeWithAnInvite();
    const caseys = await asMember(casey, BRISBANE);
    const danas = await asMember(dana, BRISBANE);

    await uploadsOne(taylor, 1);

    expect(await caseys.next()).toBe('{"type":"ledger"}');
    expect(await danas.next()).toBe('{"type":"ledger"}');
  });

  test('[SYNC-361.1] sends one notice for an upload of three events', async () => {
    const { taylor, casey } = await threeWithAnInvite();
    const caseys = await asMember(casey, BRISBANE);
    const sent = events(3);

    expectUploaded(await upload(taylor, BRISBANE, sent), sent, [1, 2, 3]);
    await someoneAsks();

    expect(await caseys.nextOf(2)).toEqual([LEDGER, REQUESTS]);
  });

  test('[SYNC-361.1] does not tell the device that uploaded', async () => {
    const { taylor, casey } = await threeWithAnInvite();
    const taylors = await asMember(taylor, BRISBANE);
    const caseys = await asMember(casey, BRISBANE);

    await uploadsOne(taylor, 1);
    expect(await caseys.next()).toBe(LEDGER);
    await someoneAsks();

    // The uploader's next message is about the request, not about its own upload.
    expect(await taylors.next()).toBe(REQUESTS);
  });

  test.each<[string, (casey: Phone) => Promise<void>]>([
    [
      'for another key epoch',
      async (casey) =>
        expectGroupRefused(
          await upload(casey, BRISBANE, [event()], 2),
          wrongEpoch(1),
        ),
    ],
    [
      'with a body that is no upload',
      async (casey) =>
        expectRefused(await uploadBody(casey, BRISBANE, '{}'), REQUEST),
    ],
    [
      'from a phone that is no member device',
      async () => {
        const stranger = await registered();
        expectGroupRefused(
          await upload(stranger, BRISBANE, [event()]),
          NOT_A_MEMBER,
        );
      },
    ],
  ])(
    '[SYNC-361.1] tells nobody of an upload it refuses: one %s',
    async (_, refusedUpload) => {
      const { taylor, casey } = await threeWithAnInvite();
      const taylors = await asMember(taylor, BRISBANE);

      await refusedUpload(casey);
      await someoneAsks();

      expect(await taylors.next()).toBe(REQUESTS);
    },
  );

  test('[SYNC-361.1] tells nobody of an upload that only repeats events the group has, and tells of one that brings a new event beside them', async () => {
    const { taylor, casey } = await threeWithAnInvite();
    const sent = await uploadsOne(casey, 1);
    const taylors = await asMember(taylor, BRISBANE);

    expectUploaded(await upload(casey, BRISBANE, sent), sent, [1]);
    await someoneAsks();
    expect(await taylors.next()).toBe(REQUESTS);

    const more = [...sent, event()];
    expectUploaded(await upload(casey, BRISBANE, more), more, [1, 2]);
    expect(await taylors.next()).toBe(LEDGER);
  });

  test('[SYNC-361.1] tells only the room of the group the events went to', async () => {
    const { taylor, casey } = await threeWithAnInvite();
    expectCreated(await createGroup(taylor, TOKYO), TOKYO);
    await addMember(TOKYO, casey);
    const inBrisbane = await asMember(taylor, BRISBANE);
    const inTokyo = await asMember(taylor, TOKYO);
    const sent = [event()];

    expectUploaded(await upload(casey, TOKYO, sent), sent, [1]);
    expect(await inTokyo.next()).toBe(LEDGER);
    await someoneAsks();

    // Brisbane's connection heard nothing of Tokyo's event.
    expect(await inBrisbane.next()).toBe(REQUESTS);
  });

  test('[SYNC-361.1] sends a connection that has a request, and is no member device, no notice of new events', async () => {
    const { taylor, casey } = await threeWithAnInvite();
    const { phone: evan, content } = await someoneAsks();
    const evans = await asApplicant(evan, CODE_A);
    const caseys = await asMember(casey, BRISBANE);

    await uploadsOne(taylor, 1);
    expect(await caseys.next()).toBe(LEDGER);
    expect((await reject(taylor, BRISBANE, evan, content)).status).toBe(200);

    // All it was ever sent is the notice of its own request's answer.
    await expectClosedAfter(evans, [REQUESTS]);
  });

  test('[SYNC-361.1] tells the other member devices of the events an approval stores, before it tells them of the request', async () => {
    const { taylor, casey, dana, P, S } = await caseyAsksWithDanaIn();
    const danas = await asMember(dana, BRISBANE);
    const approval = approvalOf(P, S);

    expectApproved(
      await approve(taylor, BRISBANE, casey, approval),
      casey,
      approval,
      [1],
    );

    expect(await danas.nextOf(2)).toEqual([LEDGER, REQUESTS]);
  });

  test('[SYNC-361.1] tells the member devices that stay of the events a takeover stores', async () => {
    const { taylor, casey, P, S } = await caseyAsksWithDanaIn();
    const evan = await registered();
    await addMember(BRISBANE, evan);
    const evans = await asMember(evan, BRISBANE);
    const takeover = takeoverOf(P, S, {
      remove: [DANA],
      staying: [taylor, evan],
    });

    expectTakenOver(
      await takeOver(taylor, BRISBANE, casey, takeover),
      casey,
      takeover,
      [1],
    );

    expect(await evans.nextOf(2)).toEqual([LEDGER, REQUESTS]);
  });

  test('[SYNC-361.1] tells the member devices that stay of the events a rotation stores', async () => {
    const { taylor, casey } = await threeWithAnInvite();
    const caseys = await asMember(casey, BRISBANE);
    const taylors = await asMember(taylor, BRISBANE);
    const rotation = removingDana(taylor, casey);

    expectRotated(await rotate(taylor, BRISBANE, rotation), rotation, [1]);

    expect(await caseys.next()).toBe(LEDGER);
    await someoneAsksUnderANewInvite(taylor);
    // The device that rotated is not told of its own events.
    expect(await taylors.next()).toBe(REQUESTS);
  });

  test('[SYNC-361.1] tells the member devices of each group of the events that finish a transfer', async () => {
    const world = await danaApproved();
    const taylors = await asMember(world.taylor, BRISBANE);
    const caseys = await asMember(world.casey, BRISBANE);
    const sent = finishOf();

    setTime(world.opened + 1_000);
    expectFinished(await finish(world.fresh, world.X, sent), sent, [[1]]);

    expect(await taylors.next()).toBe(LEDGER);
    expect(await caseys.next()).toBe(LEDGER);
  });

  test('[SYNC-361.1] tells the room of every group a finished transfer names, not the first one only', async () => {
    const world = await danaInTwoGroups();
    await danaApproved([brisbane(), TOKYO_MOVED], world);
    const inBrisbane = await asMember(world.taylor, BRISBANE);
    const inTokyo = await asMember(world.casey, TOKYO);
    // Tokyo first: the room of the request's second group is told too.
    const sent = finishOf(TOKYO, BRISBANE);

    setTime(T + 1_000);
    expectFinished(await finish(world.fresh, world.X, sent), sent, [[1], [1]]);

    expect(await inBrisbane.next()).toBe(LEDGER);
    expect(await inTokyo.next()).toBe(LEDGER);
  });

  test('[SYNC-361.1] answers an upload the same with nobody connected', async () => {
    const [taylor] = await bothInBrisbane();

    // `uploadsOne` checks the answer: the event's ID and its number, and nothing else.
    await uploadsOne(taylor, 1);
    const socket = await asMember(taylor, BRISBANE);
    await uploadsOne(taylor, 2);

    await expectStillOpen(socket);
    expect(socket.unread).toEqual([]);
  });
});

describe('SYNC-362.1', () => {
  test('[SYNC-362.1] tells the device a rotation removes, then closes its connection and refuses it, and leaves the others connected', async () => {
    const { taylor, casey, dana } = await threeWithAnInvite();
    const danas = await asMember(dana, BRISBANE);
    const caseys = await asMember(casey, BRISBANE);
    const rotation = removingDana(taylor, casey);

    expectRotated(await rotate(taylor, BRISBANE, rotation), rotation, [1]);

    await expectClosedAfter(danas, [LEDGER]);
    expectNotUpgraded(
      await upgradeOn(dana, groupSocket(BRISBANE)),
      403,
      NOT_A_MEMBER,
    );
    expect(await caseys.next()).toBe(LEDGER);
    await expectStillOpen(caseys);
  });

  test('[SYNC-362.1] tells the device a rotation removes, and closes its connection, when the rotation carries no event, and tells the devices that stay nothing', async () => {
    const { taylor, casey, dana } = await threeWithAnInvite();
    const danas = await asMember(dana, BRISBANE);
    const caseys = await asMember(casey, BRISBANE);
    const rotation = removingDana(taylor, casey, { events: [] });

    expectRotated(await rotate(taylor, BRISBANE, rotation), rotation, []);

    await expectClosedAfter(danas, [LEDGER]);
    await someoneAsksUnderANewInvite(taylor);
    expect(await caseys.next()).toBe(REQUESTS);
  });

  test('[SYNC-362.1] closes the connection of a device that leaves, and tells it nothing of its own request', async () => {
    const { casey, dana } = await threeWithAnInvite();
    const danas = await asMember(dana, BRISBANE);
    const caseys = await asMember(casey, BRISBANE);

    expectLeft(await leave(dana, BRISBANE), dana);

    await expectClosedAfter(danas, []);
    // The device that stays is told that the group has something for its next sync.
    expect(await caseys.next()).toBe(LEDGER);
    await expectStillOpen(caseys);
  });

  test('[SYNC-362.1] tells the device whose place a takeover gives away, then closes its connection and refuses it', async () => {
    const world = await caseyAsksWithDanaIn();
    const danas = await asMember(world.dana, BRISBANE);
    const takeover = takeoverOf(world.P, world.S, {
      remove: [DANA],
      staying: [world.taylor],
    });

    expectTakenOver(
      await takeOver(world.taylor, BRISBANE, world.casey, takeover),
      world.casey,
      takeover,
      [1],
    );

    await expectClosedAfter(danas, [LEDGER]);
    expectNotUpgraded(
      await upgradeOn(world.dana, groupSocket(BRISBANE)),
      403,
      NOT_A_MEMBER,
    );
  });

  test('[SYNC-362.1] tells the old device once a transfer is finished, then closes its connection, and connects the new one', async () => {
    const world = await danaApproved();
    const danas = await asMember(world.dana, BRISBANE);
    const sent = finishOf();

    setTime(world.opened + 1_000);
    expectFinished(await finish(world.fresh, world.X, sent), sent, [[1]]);

    await expectClosedAfter(danas, [LEDGER]);
    expectNotUpgraded(
      await upgradeOn(world.dana, groupSocket(BRISBANE)),
      403,
      NOT_A_MEMBER,
    );
    expectUpgraded(await upgradeOn(world.fresh, groupSocket(BRISBANE)));
  });

  test('[SYNC-362.1] tells the old device in the room of every group of a finished transfer, and closes each of its connections', async () => {
    const world = await danaInTwoGroups();
    await danaApproved([brisbane(), TOKYO_MOVED], world);
    const inBrisbane = await asMember(world.dana, BRISBANE);
    const inTokyo = await asMember(world.dana, TOKYO);
    const sent = finishOf(BRISBANE, TOKYO);

    setTime(T + 1_000);
    expectFinished(await finish(world.fresh, world.X, sent), sent, [[1], [1]]);

    await expectClosedAfter(inBrisbane, [LEDGER]);
    await expectClosedAfter(inTokyo, [LEDGER]);
    expectUpgraded(await upgradeOn(world.fresh, groupSocket(TOKYO)));
  });

  test("[SYNC-362.1] closes the connection of a group's last member device when it leaves and the group is deleted", async () => {
    const [taylor, casey] = await taylorWithBrisbaneAndCasey();
    const socket = await asMember(taylor, BRISBANE);
    // Another group's room, to see that only Brisbane's connection closes.
    expectCreated(await createGroup(casey, TOKYO), TOKYO);
    const inTokyo = await asMember(casey, TOKYO);

    expectLeft(await leave(taylor, BRISBANE), taylor);

    await expectClosedAfter(socket, []);
    await expectStillOpen(inTokyo);
  });

  test('[SYNC-362.1] leaves a device connected to the rooms of the other groups it is in', async () => {
    const { taylor, casey, dana } = await threeWithAnInvite();
    expectCreated(await createGroup(dana, TOKYO), TOKYO);
    const inBrisbane = await asMember(dana, BRISBANE);
    const inTokyo = await asMember(dana, TOKYO);
    const rotation = removingDana(taylor, casey);

    expectRotated(await rotate(taylor, BRISBANE, rotation), rotation, [1]);

    await expectClosedAfter(inBrisbane, [LEDGER]);
    await expectStillOpen(inTokyo);
  });

  test('[SYNC-362.1] sends no notice of new events to a device that is no member device any more though no request took it out, and closes its connection', async () => {
    const { taylor, casey, dana } = await threeWithAnInvite();
    const danas = await asMember(dana, BRISBANE);
    const caseys = await asMember(casey, BRISBANE);
    await takenOutWithNoRequest(BRISBANE, dana);

    await uploadsOne(taylor, 1);

    expect(await caseys.next()).toBe(LEDGER);
    await expectClosedAfter(danas, []);
    expectNotUpgraded(
      await upgradeOn(dana, groupSocket(BRISBANE)),
      403,
      NOT_A_MEMBER,
    );
  });

  test('[SYNC-362.1] sends no notice of requests to such a device either, and closes its connection', async () => {
    const { casey, dana } = await threeWithAnInvite();
    const danas = await asMember(dana, BRISBANE);
    const caseys = await asMember(casey, BRISBANE);
    await takenOutWithNoRequest(BRISBANE, dana);

    await someoneAsks();

    expect(await caseys.next()).toBe(REQUESTS);
    await expectClosedAfter(danas, []);
  });

  test('[SYNC-362.1] [SYNC-363.1] tells no room when the cleanup takes a device out as one that left: the devices that stay hear nothing of it, and its connection is closed at the next notice', async () => {
    // The device SYNC-152.1 takes out: approved, and 30 days later it has downloaded nothing.
    const asked = await caseyAsked();
    const { taylor, casey } = asked;
    const dana = await registered(DANA);
    await addMember(BRISBANE, dana);
    const approval = approvalOf(asked.P, asked.S);
    expectApproved(
      await approve(taylor, BRISBANE, casey, approval),
      casey,
      approval,
      [1],
    );
    const taylors = await asMember(taylor, BRISBANE);
    const caseys = await asMember(casey, BRISBANE);

    await cleanUpAt(T + THIRTY_DAYS + 1);
    setTime(T + THIRTY_DAYS + 1);

    expect(await isMemberDevice(BRISBANE, casey)).toBe(false);
    // Nothing reached Taylor's connection: the next thing on it is the answer to its ping.
    await expectStillOpen(taylors);

    expectSnapshotRefused(await ask(dana, BRISBANE), NO_SNAPSHOT);

    expect(await taylors.next()).toBe(LEDGER);
    await expectStillOpen(taylors);
    await expectClosedAfter(caseys, []);
  });
});

describe('SYNC-363.1', () => {
  /** The time the scenarios are at once the group's events are over 30 days old. */
  const LATER = T + 31 * DAY;

  /**
   * 「Casey 的手機落後了」: Brisbane's five events are cleared for their age, the group is
   * cleared to 5, and the API's time is LATER. Code A's invite ended 24 days before, so
   * Taylor's phone has made the one under code B at LATER: 「有人申請」 is under code B
   * in these scenarios. Nobody has been told anything yet.
   */
  async function caseyIsBehind() {
    const world = await threeWithAnInvite();
    const sent = events(5);
    expectUploaded(
      await upload(world.taylor, BRISBANE, sent),
      sent,
      [1, 2, 3, 4, 5],
    );
    await cleanUpAt(T + THIRTY_DAYS + 1);
    setTime(LATER);
    expect(
      (await putInvite(world.taylor, BRISBANE, CODE_B, card())).status,
    ).toBe(200);
    return world;
  }

  test('[SYNC-363.1] tells the member devices that stay when a device leaves, though the group has no new event', async () => {
    const { taylor, casey, dana } = await threeWithAnInvite();
    const taylors = await asMember(taylor, BRISBANE);
    const caseys = await asMember(casey, BRISBANE);
    const danas = await asMember(dana, BRISBANE);

    expectLeft(await leave(dana, BRISBANE), dana);

    expect(await taylors.next()).toBe(LEDGER);
    expect(await caseys.next()).toBe(LEDGER);
    await expectClosedAfter(danas, []);
  });

  test('[SYNC-363.1] tells each of the other member devices when a device is first told that it needs a snapshot, and not that device', async () => {
    const { taylor, casey, dana } = await caseyIsBehind();
    const taylors = await asMember(taylor, BRISBANE);
    const caseys = await asMember(casey, BRISBANE);
    const danas = await asMember(dana, BRISBANE);

    expectSnapshotNeeded(await download(casey, BRISBANE, 2));

    expect(await taylors.next()).toBe(LEDGER);
    expect(await danas.next()).toBe(LEDGER);
    await someoneAsks(CODE_B);
    expect(await caseys.next()).toBe(REQUESTS);
  });

  test('[SYNC-363.1] tells nobody when a device that waits for a snapshot is told so again, or asks for one that is not there', async () => {
    const { taylor, casey } = await caseyIsBehind();
    const taylors = await asMember(taylor, BRISBANE);
    expectSnapshotNeeded(await download(casey, BRISBANE, 2));
    expect(await taylors.next()).toBe(LEDGER);
    await someoneAsks(CODE_B);

    expectSnapshotNeeded(await download(casey, BRISBANE, 2));
    expectSnapshotRefused(await ask(casey, BRISBANE), NO_SNAPSHOT);
    await someoneAsks(CODE_B);

    expect(await taylors.nextOf(2)).toEqual([REQUESTS, REQUESTS]);
  });

  test('[SYNC-363.1] tells the other member devices again when a device asks once the API has stopped listing it: over 30 days after it was last told to wait, not at 30 days', async () => {
    const { taylor, casey } = await caseyIsBehind();
    const taylors = await asMember(taylor, BRISBANE);
    expectSnapshotNeeded(await download(casey, BRISBANE, 2));
    expect(await taylors.next()).toBe(LEDGER);

    // Exactly 30 days on it is still listed (SYNC-162.1): nothing new to tell. This answer
    // is now the last time it was told to wait.
    setTime(LATER + THIRTY_DAYS);
    expectSnapshotRefused(await ask(casey, BRISBANE), NO_SNAPSHOT);
    await expectStillOpen(taylors);

    setTime(LATER + 2 * THIRTY_DAYS + 1);
    expectSnapshotRefused(await ask(casey, BRISBANE), NO_SNAPSHOT);

    expect(await taylors.next()).toBe(LEDGER);
    await expectStillOpen(taylors);
  });

  test('[SYNC-363.1] tells the other member devices when a device that did not wait asks for a snapshot and has none', async () => {
    const { taylor, casey } = await threeWithAnInvite();
    const taylors = await asMember(taylor, BRISBANE);

    expectSnapshotRefused(await ask(casey, BRISBANE), NO_SNAPSHOT);

    expect(await taylors.next()).toBe(LEDGER);
  });

  test('[SYNC-363.1] tells the other member devices when a device is told to go on from where the group is cleared to', async () => {
    // Two member devices, both behind the cleared events.
    const [taylor, casey] = await bothInBrisbane();
    const sent = events(5);
    expectUploaded(await upload(taylor, BRISBANE, sent), sent, [1, 2, 3, 4, 5]);
    await cleanUpAt(T + THIRTY_DAYS + 1);
    setTime(LATER);
    expectSnapshotNeeded(await download(casey, BRISBANE, 2));
    const caseys = await asMember(casey, BRISBANE);

    const answer = await download(taylor, BRISBANE, 2);

    expect(answer).toEqual({
      status: 410,
      body: { error: 'continue', after: 5 },
    });
    expect(await caseys.next()).toBe(LEDGER);
  });

  test('[SYNC-363.1] tells the device a snapshot is for once the snapshot is complete, not before, not again, and nobody else: not the device that uploaded it, and not a third member device', async () => {
    const { taylor, casey, dana } = await caseyIsBehind();
    expectSnapshotNeeded(await download(casey, BRISBANE, 2));
    const taylors = await asMember(taylor, BRISBANE);
    const caseys = await asMember(casey, BRISBANE);
    const danas = await asMember(dana, BRISBANE);
    const S = snapshotOf(taylor, casey, { sequence: 5 });

    expectStored(await uploadChunk(BRISBANE, S, 0), S, 0);
    expectStored(await uploadChunk(BRISBANE, S, 1), S, 1);
    await someoneAsks(CODE_B);
    expectStored(await uploadChunk(BRISBANE, S, 2), S, 2);
    expectStored(await uploadChunk(BRISBANE, S, 2), S, 2);
    await someoneAsks(CODE_B);

    expect(await caseys.nextOf(3)).toEqual([REQUESTS, LEDGER, REQUESTS]);
    expect(await taylors.nextOf(2)).toEqual([REQUESTS, REQUESTS]);
    // "Every member connection but the sender's" would have told Dana's phone.
    expect(await danas.nextOf(2)).toEqual([REQUESTS, REQUESTS]);
  });

  test('[SYNC-363.1] sends no notice of a complete snapshot to a device that is connected for its request', async () => {
    const { taylor, casey, P, S } = await caseyAsked({ sequence: false });
    const caseys = await asApplicant(casey, CODE_A);

    await uploadAll(BRISBANE, S);
    expect((await reject(taylor, BRISBANE, casey, P)).status).toBe(200);

    await expectClosedAfter(caseys, [REQUESTS]);
  });
});

describe('SYNC-364.1', () => {
  test('[SYNC-364.1] answers each ping with a pong, on the connection that sent it and on no other', async () => {
    const { taylor, casey } = await threeWithAnInvite();
    const taylors = await asMember(taylor, BRISBANE);
    const caseys = await asMember(casey, BRISBANE);

    for (let each = 0; each < 5; each += 1) taylors.sendText('ping');

    expect(await taylors.nextOf(5)).toEqual(Array(5).fill('pong'));
    await someoneAsks();
    // The other connection heard none of them.
    expect(await caseys.next()).toBe(REQUESTS);
  });

  test.each<[string, string | Uint8Array]>([
    ['a notice of its own', LEDGER],
    ['a ping in capitals', 'PING'],
    ['a ping with a space after it', 'ping '],
    ['a pong', 'pong'],
    ['an empty text message', ''],
    ['a binary message that spells ping', new TextEncoder().encode('ping')],
    ['text of 2,000 bytes', 'x'.repeat(2_000)],
  ])(
    '[SYNC-364.1] closes a connection that sends %s, passes it to nobody, and leaves the others connected',
    async (_, message) => {
      const { taylor, casey } = await threeWithAnInvite();
      const taylors = await asMember(taylor, BRISBANE);
      const caseys = await asMember(casey, BRISBANE);

      if (typeof message === 'string') caseys.sendText(message);
      else caseys.sendBinary(message);

      await expectClosedAfter(caseys, []);
      await someoneAsks();
      expect(await taylors.next()).toBe(REQUESTS);
      await expectStillOpen(taylors);
      // The device that was closed may connect again.
      expectUpgraded(await upgradeOn(casey, groupSocket(BRISBANE)));
    },
  );

  test('[SYNC-364.1] asks the database nothing for connections that are open, for their pings, or for one that closes', async () => {
    const { taylor, casey } = await threeWithAnInvite();
    const taylors = await asMember(taylor, BRISBANE);
    const caseys = await asMember(casey, BRISBANE);
    const queries = await watchQueries();
    try {
      // What the watch shows of a request: the API asks the database for it.
      const before = await queries.seen();
      expectPassed(await send(signedBy(taylor, { path: NO_ROUTE })));
      const afterARequest = await queries.seen();
      expect(afterARequest).not.toEqual(before);

      for (let round = 0; round < 5; round += 1) {
        taylors.sendText('ping');
        caseys.sendText('ping');
        expect(await taylors.next()).toBe('pong');
        expect(await caseys.next()).toBe('pong');
        await sleep(100);
      }
      caseys.close();
      expect(await caseys.closed).toBe(true);
      await sleep(100);

      expect(await queries.seen()).toEqual(afterARequest);
    } finally {
      await queries.end();
    }
  });

  test('[SYNC-364.1] stores nothing for a connection, its pings, a message that closes it, or a notice, beyond the record of the upgrade', async () => {
    const { taylor, casey } = await threeWithAnInvite();

    await storingNothingElse(async () => {
      const taylors = await asMember(taylor, BRISBANE);
      const caseys = await asMember(casey, BRISBANE);
      taylors.sendText('ping');
      expect(await taylors.next()).toBe('pong');
      caseys.sendText('hello');
      expect(await caseys.closed).toBe(true);
      taylors.close();
      expect(await taylors.closed).toBe(true);
    });
  });

  test('[SYNC-364.1] keeps no notice for a device that connects after the events were stored', async () => {
    const { taylor, casey } = await threeWithAnInvite();
    await uploadsOne(casey, 1);

    const taylors = await asMember(taylor, BRISBANE);
    await someoneAsks();

    // Its first message is about what happened after it connected.
    expect(await taylors.next()).toBe(REQUESTS);
  });

  test('[SYNC-364.1] goes on telling the connections that are open after another one was refused or closed', async () => {
    const { taylor, casey, dana } = await threeWithAnInvite();
    const taylors = await asMember(taylor, BRISBANE);
    const stranger = await registered();
    expect(await connect(stranger, groupSocket(BRISBANE)).opened).toBe(false);
    const danas = await asMember(dana, BRISBANE);
    danas.close();
    expect(await danas.closed).toBe(true);

    await uploadsOne(casey, 1);

    expect(await taylors.next()).toBe(LEDGER);
  });
});

test('[SYNC-360.2] [SHARING-390.2] a request that was sent for the invite does not let its device connect as a member device', async () => {
  const { taylor } = await threeWithAnInvite();
  const { phone: evan } = await someoneAsks();
  // A member device is let in on this path.
  expectUpgraded(await upgradeOn(taylor, groupSocket(BRISBANE)));

  expectNotUpgraded(
    await upgradeOn(evan, groupSocket(BRISBANE)),
    403,
    NOT_A_MEMBER,
  );
});
