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
  NO_REQUEST,
  approvalOf,
  approve,
  caseyAsked,
  expectApproved,
  expectDecisionRefused,
  expectRejected,
  reject,
} from './sharing-decisions-api';
import {
  ALREADY_A_MEMBER,
  CODE_A,
  CODE_B,
  NO_INVITE,
  WEEK,
  cancelRequest,
  card,
  expectRequestAnswered,
  expectRequestRefused,
  expectRevoked,
  joinRequest,
  putInvite,
  revokeInvite,
  sendRequest,
  sendRequestBody,
} from './sharing-invites-api';
import {
  DANA,
  expectLeft,
  expectRotated,
  leave,
  removingDana,
  rotate,
  threeInBrisbane,
} from './sharing-removal-api';
import {
  caseyAsksWithDanaIn,
  expectTakenOver,
  takeOver,
  takeoverOf,
} from './sharing-takeover-api';
import {
  BRISBANE,
  REQUEST,
  TOKYO,
  aMinuteLater,
  addMember,
  call,
  createGroup,
  event,
  expectCreated,
  expectUploaded,
  upload,
  useSyncApi,
} from './sync-api';
import {
  LEDGER,
  REQUESTS,
  asApplicant,
  asMember,
  expectClosedAfter,
  expectNotUpgraded,
  expectStillOpen,
  expectUpgraded,
  inviteSocket,
  someoneAsks,
  upgradeOn,
  useRoomSockets,
} from './sync-rooms-api';

// A device that has a request under an invite keeps a connection to the room of that
// invite's group, and the API tells the room when the group's requests change (ADR-0050;
// docs/specs/sharing/spec.md, SHARING-390.2 and 391.1). The tests open real connections
// to the Node entry file. Where a connection must not be told, the test has something
// else sent to it afterwards, or reads all it was sent once the room has closed it.

useRoomSockets();
useSyncApi();

const tooManyRequests = (retryAfterMs: number) =>
  ({ error: 'too-many-requests', retryAfterMs }) as const;

/** The refusal of a request whose signature does not match what the API received (SHARING-34.2). */
const SIGNATURE = { error: 'signature' } as const;

/** `phone` uploads one new event to `groupId`, which gets the number `sequence`. */
async function uploadsOne(phone: Phone, sequence: number, groupId = BRISBANE) {
  const sent = [event()];
  expectUploaded(await upload(phone, groupId, sent), sent, [sequence]);
}

describe('SHARING-390.2', () => {
  test("[SHARING-390.2] connects a device that has a request under the invite to the room of the invite's group, and keeps the connection open", async () => {
    const { taylor, casey, P } = await caseyAsked();

    const socket = await asApplicant(casey, CODE_A);

    await expectStillOpen(socket);
    expectRejected(await reject(taylor, BRISBANE, casey, P), casey);
    expect(await socket.next()).toBe(REQUESTS);
  });

  test('[SHARING-390.2] refuses an upgrade with no signature as any request with none, and connects the same upgrade once it is signed', async () => {
    const { casey } = await caseyAsked();

    const { status, body } = await upgradeOn(undefined, inviteSocket(CODE_A));
    expectRefused({ status, body }, { error: 'signature' });

    expectUpgraded(await upgradeOn(casey, inviteSocket(CODE_A)));
  });

  test('[SHARING-390.2] refuses a registered device that has no request under the invite', async () => {
    const { casey } = await caseyAsked();
    const stranger = await registered();

    expectNotUpgraded(
      await upgradeOn(stranger, inviteSocket(CODE_A)),
      404,
      NO_REQUEST,
    );
    expectUpgraded(await upgradeOn(casey, inviteSocket(CODE_A)));
  });

  test("[SHARING-390.2] refuses a member device of the invite's group as a member already", async () => {
    const { taylor, casey } = await caseyAsked();

    expectNotUpgraded(
      await upgradeOn(taylor, inviteSocket(CODE_A)),
      409,
      ALREADY_A_MEMBER,
    );
    expectUpgraded(await upgradeOn(casey, inviteSocket(CODE_A)));
  });

  test('[SHARING-390.2] refuses a device once its request was approved: it is a member device', async () => {
    const { taylor, casey, P, S } = await caseyAsked();
    expectUpgraded(await upgradeOn(casey, inviteSocket(CODE_A)));
    const approval = approvalOf(P, S);
    expectApproved(
      await approve(taylor, BRISBANE, casey, approval),
      casey,
      approval,
      [1],
    );

    expectNotUpgraded(
      await upgradeOn(casey, inviteSocket(CODE_A)),
      409,
      ALREADY_A_MEMBER,
    );
  });

  test.each<
    [string, (world: Awaited<ReturnType<typeof caseyAsked>>) => Promise<void>]
  >([
    [
      'cancelled',
      async ({ casey }) =>
        expectRequestAnswered(await cancelRequest(casey, CODE_A), CODE_A),
    ],
    [
      'rejected',
      async ({ taylor, casey, P }) =>
        expectRejected(await reject(taylor, BRISBANE, casey, P), casey),
    ],
  ])(
    '[SHARING-390.2] refuses a device whose request was %s: it has none',
    async (_, end) => {
      const world = await caseyAsked();
      expectUpgraded(await upgradeOn(world.casey, inviteSocket(CODE_A)));

      await end(world);

      expectNotUpgraded(
        await upgradeOn(world.casey, inviteSocket(CODE_A)),
        404,
        NO_REQUEST,
      );
    },
  );

  test('[SHARING-390.2] has no invite under a code nobody made, or under one that was revoked, for a device with a request and for a member device alike', async () => {
    const { taylor, casey } = await caseyAsked();
    expectUpgraded(await upgradeOn(casey, inviteSocket(CODE_A)));

    expectNotUpgraded(
      await upgradeOn(casey, inviteSocket(CODE_B)),
      404,
      NO_INVITE,
    );
    expectRevoked(await revokeInvite(taylor, BRISBANE, CODE_A), CODE_A);

    expectNotUpgraded(
      await upgradeOn(casey, inviteSocket(CODE_A)),
      404,
      NO_INVITE,
    );
    // "No invite" comes before "a member already".
    expectNotUpgraded(
      await upgradeOn(taylor, inviteSocket(CODE_A)),
      404,
      NO_INVITE,
    );
  });

  test('[SHARING-390.2] connects a millisecond before the invite expires, and has no invite once it has', async () => {
    const { casey } = await caseyAsked();

    setTime(T + WEEK - 1);
    expectUpgraded(await upgradeOn(casey, inviteSocket(CODE_A)));

    setTime(T + WEEK);
    expectNotUpgraded(
      await upgradeOn(casey, inviteSocket(CODE_A)),
      404,
      NO_INVITE,
    );
  });

  test("[SHARING-390.2] refuses a device on another group's invite, under which it has no request", async () => {
    const { taylor, casey } = await caseyAsked();
    expectCreated(await createGroup(taylor, TOKYO), TOKYO);
    expect((await putInvite(taylor, TOKYO, CODE_B, card())).status).toBe(200);

    expectNotUpgraded(
      await upgradeOn(casey, inviteSocket(CODE_B)),
      404,
      NO_REQUEST,
    );
    expectUpgraded(await upgradeOn(casey, inviteSocket(CODE_A)));
  });

  test.each([
    ['a code one character short', inviteSocket('3q2-7wEjRWeJq83vEjRWe')],
    ['a code one character long', inviteSocket('3q2-7wEjRWeJq83vEjRWeAA')],
    [
      'a code whose last character 16 bytes cannot end in',
      inviteSocket('3q2-7wEjRWeJq83vEjRWeB'),
    ],
    ['a code with a dot in it', inviteSocket('3q2-7wEjRWe.q83vEjRWeA')],
    ['a query', inviteSocket(CODE_A, '?x=1')],
  ])(
    '[SHARING-390.2] refuses an upgrade written with %s as malformed',
    async (_, path) => {
      const { casey } = await caseyAsked();

      expectNotUpgraded(await upgradeOn(casey, path), 400, REQUEST);
      // The same upgrade, written right, is taken.
      expectUpgraded(await upgradeOn(casey, inviteSocket(CODE_A)));
    },
  );

  test('[SHARING-390.2] refuses an upgrade whose path ends in a bare ? for its signature, before any route: such a path cannot be signed (SHARING-18.1)', async () => {
    const { casey } = await caseyAsked();

    // Not "malformed": the checks of a signed request come first (SHARING-34.2).
    expectNotUpgraded(
      await upgradeOn(casey, inviteSocket(CODE_A, '?')),
      401,
      SIGNATURE,
    );
    // The same path with no ? is taken.
    expectUpgraded(await upgradeOn(casey, inviteSocket(CODE_A)));
  });

  test('[SHARING-390.2] finds an upgrade malformed before it looks for the invite, and before it looks at the device', async () => {
    const { taylor, casey } = await caseyAsked();

    // Before "no invite": a code nobody made, with a query.
    expectNotUpgraded(
      await upgradeOn(casey, inviteSocket(CODE_B, '?x=1')),
      400,
      REQUEST,
    );
    // Before "a member already": a member device, with a query.
    expectNotUpgraded(
      await upgradeOn(taylor, inviteSocket(CODE_A, '?x=1')),
      400,
      REQUEST,
    );
    // The same two, written right, get the reasons that come later.
    expectNotUpgraded(
      await upgradeOn(casey, inviteSocket(CODE_B)),
      404,
      NO_INVITE,
    );
    expectNotUpgraded(
      await upgradeOn(taylor, inviteSocket(CODE_A)),
      409,
      ALREADY_A_MEMBER,
    );
  });

  test('[SHARING-390.2] refuses a GET of the path that asks for no upgrade as malformed, and takes another method for a request to a path with no route', async () => {
    const { casey } = await caseyAsked();

    expectNotUpgraded(
      await upgradeOn(casey, inviteSocket(CODE_A), { upgrade: false }),
      400,
      REQUEST,
    );
    expectPassed(
      await call(casey, { method: 'POST', path: inviteSocket(CODE_A) }),
    );
    expectUpgraded(await upgradeOn(casey, inviteSocket(CODE_A)));
  });

  test('[SHARING-390.2] negotiates no compression when the upgrade asks for it', async () => {
    const { casey } = await caseyAsked();

    const answer = await upgradeOn(casey, inviteSocket(CODE_A), {
      headers: {
        'Sec-WebSocket-Extensions':
          'permessage-deflate; client_max_window_bits',
      },
    });

    expectUpgraded(answer);
    expect(answer.headers['sec-websocket-extensions']).toBeUndefined();
  });

  test("[SHARING-390.2] counts the upgrade as one of the device's 60 requests a minute, and none of the pings after it", async () => {
    const { casey } = await caseyAsked();
    // A minute after the registration and the request, so that only what follows counts.
    aMinuteLater();
    for (let each = 0; each < 59; each += 1) {
      expectPassed(await send(signedBy(casey, { path: NO_ROUTE })));
    }

    // The 60th request.
    const socket = await asApplicant(casey, CODE_A);
    for (let each = 0; each < 100; each += 1) socket.sendText('ping');
    expect(await socket.nextOf(100)).toEqual(Array(100).fill('pong'));

    expectRefused(
      await send(signedBy(casey, { path: NO_ROUTE })),
      tooManyRequests(60_000),
    );
  });

  test('[SHARING-390.2] closes the connection a device had when the same device connects again, and tells the new one', async () => {
    const { taylor, casey, P } = await caseyAsked();
    const first = await asApplicant(casey, CODE_A);

    const second = await asApplicant(casey, CODE_A);

    await expectClosedAfter(first, []);
    expectRejected(await reject(taylor, BRISBANE, casey, P), casey);
    expect(await second.next()).toBe(REQUESTS);
  });

  test('[SHARING-390.2] [SYNC-364.1] closes a connection of a device with a request that sends anything but a ping, and leaves the member devices connected', async () => {
    const { taylor, casey } = await caseyAsked();
    const taylors = await asMember(taylor, BRISBANE);
    const caseys = await asApplicant(casey, CODE_A);

    caseys.sendText(REQUESTS);

    await expectClosedAfter(caseys, []);
    await expectStillOpen(taylors);
    expect(taylors.unread).toEqual([]);
  });
});

describe('SHARING-391.1', () => {
  test("[SHARING-391.1] tells the member devices connected to the group's room, in one text message with no content, once a request is stored", async () => {
    const { taylor, dana } = await caseyAsksWithDanaIn();
    const taylors = await asMember(taylor, BRISBANE);
    const danas = await asMember(dana, BRISBANE);

    await someoneAsks();

    expect(await taylors.next()).toBe('{"type":"requests"}');
    expect(await danas.next()).toBe('{"type":"requests"}');
  });

  test('[SHARING-391.1] tells the member devices again when a device replaces its request, and not the device that sent it', async () => {
    const { taylor, casey } = await caseyAsked();
    const taylors = await asMember(taylor, BRISBANE);
    const caseys = await asApplicant(casey, CODE_A);
    const again = joinRequest();

    expectRequestAnswered(await sendRequest(casey, CODE_A, again), CODE_A);

    expect(await taylors.next()).toBe(REQUESTS);
    expectRejected(await reject(taylor, BRISBANE, casey, again), casey);
    // All the applicant was ever sent is the notice of the answer.
    await expectClosedAfter(caseys, [REQUESTS]);
  });

  test('[SHARING-391.1] tells the member devices when a device cancels its request, and closes that device’s connection without a notice', async () => {
    const { taylor, casey } = await caseyAsked();
    const taylors = await asMember(taylor, BRISBANE);
    const caseys = await asApplicant(casey, CODE_A);

    expectRequestAnswered(await cancelRequest(casey, CODE_A), CODE_A);

    expect(await taylors.next()).toBe(REQUESTS);
    await expectClosedAfter(caseys, []);
  });

  test('[SHARING-391.1] tells the device whose request a member rejects and then closes its connection, tells the other member devices, and not the one that rejected', async () => {
    const { taylor, casey, dana, P } = await caseyAsksWithDanaIn();
    const taylors = await asMember(taylor, BRISBANE);
    const danas = await asMember(dana, BRISBANE);
    const caseys = await asApplicant(casey, CODE_A);

    expectRejected(await reject(taylor, BRISBANE, casey, P), casey);

    await expectClosedAfter(caseys, [REQUESTS]);
    expect(await danas.next()).toBe(REQUESTS);
    await uploadsOne(dana, 1);
    // The next message of the device that rejected is about Dana's upload.
    expect(await taylors.next()).toBe(LEDGER);
  });

  test('[SHARING-391.1] tells the device whose request a member approves and then closes its connection, and not the device that approved', async () => {
    const { taylor, casey, dana, P, S } = await caseyAsksWithDanaIn();
    const taylors = await asMember(taylor, BRISBANE);
    const caseys = await asApplicant(casey, CODE_A);
    const approval = approvalOf(P, S);

    expectApproved(
      await approve(taylor, BRISBANE, casey, approval),
      casey,
      approval,
      [1],
    );

    await expectClosedAfter(caseys, [REQUESTS]);
    await uploadsOne(dana, 2);
    expect(await taylors.next()).toBe(LEDGER);
    expect(taylors.unread).toEqual([]);
  });

  test('[SHARING-391.1] tells the device whose request a takeover approves, and then closes its connection', async () => {
    const { taylor, casey, P, S } = await caseyAsksWithDanaIn();
    const caseys = await asApplicant(casey, CODE_A);
    const takeover = takeoverOf(P, S, { remove: [DANA], staying: [taylor] });

    expectTakenOver(
      await takeOver(taylor, BRISBANE, casey, takeover),
      casey,
      takeover,
      [1],
    );

    await expectClosedAfter(caseys, [REQUESTS]);
  });

  test("[SHARING-391.1] tells a device with a request nothing of what becomes of other devices' requests", async () => {
    const { taylor, casey, S } = await caseyAsked();
    const { phone: evan, content: evansRequest } = await someoneAsks();
    const evans = await asApplicant(evan, CODE_A);
    const taylors = await asMember(taylor, BRISBANE);

    // One request arrives and is cancelled, one is replaced, one rejected, one approved.
    const { phone: finn } = await someoneAsks();
    expectRequestAnswered(await cancelRequest(finn, CODE_A), CODE_A);
    const { phone: gail, content: gailsRequest } = await someoneAsks();
    const again = joinRequest();
    expectRequestAnswered(await sendRequest(casey, CODE_A, again), CODE_A);
    expectRejected(await reject(taylor, BRISBANE, gail, gailsRequest), gail);
    const approval = approvalOf(again, S);
    expectApproved(
      await approve(taylor, BRISBANE, casey, approval),
      casey,
      approval,
      [1],
    );
    // The member device heard of the four that it did not answer itself.
    expect(await taylors.nextOf(4)).toEqual(Array(4).fill(REQUESTS));

    expectRejected(await reject(taylor, BRISBANE, evan, evansRequest), evan);
    await expectClosedAfter(evans, [REQUESTS]);
  });

  test.each<
    [
      string,
      (world: Awaited<ReturnType<typeof caseyAsksWithDanaIn>>) => Promise<void>,
    ]
  >([
    [
      'a request with a body that is none',
      async ({ casey }) =>
        expectRequestRefused(
          await sendRequestBody(casey, CODE_A, '{}'),
          REQUEST,
        ),
    ],
    [
      'a request from a member device',
      async ({ dana }) =>
        expectRequestRefused(
          await sendRequest(dana, CODE_A, joinRequest()),
          ALREADY_A_MEMBER,
        ),
    ],
    [
      'a rejection that names another content',
      async ({ dana, casey }) =>
        expectDecisionRefused(
          await reject(dana, BRISBANE, casey, joinRequest()),
          NO_REQUEST,
        ),
    ],
    [
      'an approval with a body that is none',
      async ({ dana, casey }) =>
        expectDecisionRefused(
          await approve(dana, BRISBANE, casey, '{}'),
          REQUEST,
        ),
    ],
  ])(
    '[SHARING-391.1] tells nobody of %s, which it refuses',
    async (_, refused) => {
      const world = await caseyAsksWithDanaIn();
      const taylors = await asMember(world.taylor, BRISBANE);
      const caseys = await asApplicant(world.casey, CODE_A);

      await refused(world);
      await uploadsOne(world.dana, 1);

      expect(await taylors.next()).toBe(LEDGER);
      // The request is still there, and so is its device's connection.
      await expectStillOpen(caseys);
      expect(caseys.unread).toEqual([]);
    },
  );

  test("[SHARING-391.1] tells only the room of the request's group", async () => {
    const { taylor, dana } = await caseyAsksWithDanaIn();
    expectCreated(await createGroup(taylor, TOKYO), TOKYO);
    await addMember(TOKYO, dana);
    const inBrisbane = await asMember(taylor, BRISBANE);
    const inTokyo = await asMember(taylor, TOKYO);

    await someoneAsks();
    expect(await inBrisbane.next()).toBe(REQUESTS);
    await uploadsOne(dana, 1, TOKYO);

    // Tokyo's connection heard nothing of the request for Brisbane.
    expect(await inTokyo.next()).toBe(LEDGER);
  });

  test('[SHARING-391.1] tells every device with a request, and then closes its connection, when the invite is revoked, tells the other member devices, and not the one that revoked', async () => {
    const { taylor, casey, dana } = await caseyAsksWithDanaIn();
    const { phone: evan } = await someoneAsks();
    const caseys = await asApplicant(casey, CODE_A);
    const evans = await asApplicant(evan, CODE_A);
    const taylors = await asMember(taylor, BRISBANE);
    const danas = await asMember(dana, BRISBANE);

    expectRevoked(await revokeInvite(taylor, BRISBANE, CODE_A), CODE_A);

    await expectClosedAfter(caseys, [REQUESTS]);
    await expectClosedAfter(evans, [REQUESTS]);
    expectNotUpgraded(
      await upgradeOn(casey, inviteSocket(CODE_A)),
      404,
      NO_INVITE,
    );
    expect(await danas.next()).toBe(REQUESTS);
    await uploadsOne(dana, 1);
    expect(await taylors.next()).toBe(LEDGER);
  });

  test('[SHARING-391.1] tells nobody of an invite that is made: no member device, and not the one that made it', async () => {
    const [taylor, casey, dana] = await threeInBrisbane();
    const taylors = await asMember(taylor, BRISBANE);
    const caseys = await asMember(casey, BRISBANE);

    expect((await putInvite(dana, BRISBANE, CODE_A, card())).status).toBe(200);

    await someoneAsks();
    // The first thing each connection hears is that request, not the invite.
    expect(await taylors.next()).toBe(REQUESTS);
    expect(await caseys.next()).toBe(REQUESTS);
    await expectStillOpen(taylors);
    await expectStillOpen(caseys);
  });

  test('[SHARING-391.1] tells nobody of a revocation that changes nothing, and closes no connection', async () => {
    const { taylor, casey, dana } = await caseyAsksWithDanaIn();
    const taylors = await asMember(taylor, BRISBANE);
    const caseys = await asApplicant(casey, CODE_A);

    expectRevoked(await revokeInvite(dana, BRISBANE, CODE_B), CODE_B);
    await uploadsOne(dana, 1);

    expect(await taylors.next()).toBe(LEDGER);
    await expectStillOpen(caseys);
    expect(caseys.unread).toEqual([]);
  });

  test("[SHARING-391.1] tells the devices with a request, and keeps them connected, when a member device replaces the invite's card, and tells no member device of it", async () => {
    const { taylor, casey, dana, P } = await caseyAsksWithDanaIn();
    const { phone: evan } = await someoneAsks();
    const taylors = await asMember(taylor, BRISBANE);
    const caseys = await asApplicant(casey, CODE_A);
    const evans = await asApplicant(evan, CODE_A);

    // A card labelled with the cursor the stored one has replaces it (SHARING-78.1).
    expect((await putInvite(dana, BRISBANE, CODE_A, card(), 0)).status).toBe(
      200,
    );

    // Every device with a request under the invite, not the first one only.
    expect(await caseys.next()).toBe(REQUESTS);
    expect(await evans.next()).toBe(REQUESTS);
    await expectStillOpen(caseys);
    await expectStillOpen(evans);
    await uploadsOne(dana, 1);
    // The next message of the other member device is about the upload, not the card.
    expect(await taylors.next()).toBe(LEDGER);
    expectRejected(await reject(taylor, BRISBANE, casey, P), casey);
    await expectClosedAfter(caseys, [REQUESTS]);
  });

  test('[SHARING-391.1] tells nobody of a card the API does not take, one labelled with a lower cursor than the card it has', async () => {
    const { taylor, casey, dana, P } = await caseyAsksWithDanaIn();
    await uploadsOne(dana, 1);
    const caseys = await asApplicant(casey, CODE_A);
    expect((await putInvite(dana, BRISBANE, CODE_A, card(), 1)).status).toBe(
      200,
    );
    expect(await caseys.next()).toBe(REQUESTS);

    const kept = await putInvite(taylor, BRISBANE, CODE_A, card(), 0);
    expect(kept).toMatchObject({ status: 200, body: { cursor: 1 } });
    expectRejected(await reject(taylor, BRISBANE, casey, P), casey);

    // All it was sent after the card that was taken is the notice of its rejection.
    await expectClosedAfter(caseys, [REQUESTS]);
  });

  test("[SHARING-391.1] tells a device with a request, and then closes its connection, when the group's last member device leaves and the group is deleted", async () => {
    const { taylor, casey } = await caseyAsked();
    const { phone: evan } = await someoneAsks();
    const caseys = await asApplicant(casey, CODE_A);
    const evans = await asApplicant(evan, CODE_A);

    expectLeft(await leave(taylor, BRISBANE), taylor);

    await expectClosedAfter(caseys, [REQUESTS]);
    await expectClosedAfter(evans, [REQUESTS]);
    expectNotUpgraded(
      await upgradeOn(casey, inviteSocket(CODE_A)),
      404,
      NO_INVITE,
    );
  });
});

describe('SHARING-500.1', () => {
  type World = Record<'taylor' | 'casey' | 'dana', Phone>;

  test.each([
    [
      'is removed',
      async ({ taylor, casey }: World) => {
        const rotation = removingDana(taylor, casey);
        expectRotated(await rotate(taylor, BRISBANE, rotation), rotation, [1]);
      },
    ],
    [
      'leaves',
      async ({ dana }: World) => expectLeft(await leave(dana, BRISBANE), dana),
    ],
  ])(
    '[SHARING-500.1] tells every device with a request, and then closes its connection, when a member device %s, and tells the member devices of no change to the requests',
    async (_, goes) => {
      const [taylor, casey, dana] = await threeInBrisbane();
      // An earlier invite that was revoked is not the one that the departure ends.
      expect((await putInvite(taylor, BRISBANE, CODE_B, card())).status).toBe(
        200,
      );
      expectRevoked(await revokeInvite(taylor, BRISBANE, CODE_B), CODE_B);
      expect((await putInvite(taylor, BRISBANE, CODE_A, card())).status).toBe(
        200,
      );
      const world = { taylor, casey, dana };
      const { phone: evan } = await someoneAsks();
      const { phone: fay } = await someoneAsks();
      const evans = await asApplicant(evan, CODE_A);
      const fays = await asApplicant(fay, CODE_A);
      const caseys = await asMember(world.casey, BRISBANE);

      await goes(world);

      await expectClosedAfter(evans, [REQUESTS]);
      await expectClosedAfter(fays, [REQUESTS]);
      expectNotUpgraded(
        await upgradeOn(evan, inviteSocket(CODE_A)),
        404,
        NO_INVITE,
      );
      expect(await caseys.next()).toBe(LEDGER);
      await expectStillOpen(caseys);
    },
  );
});
