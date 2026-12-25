import { Buffer } from 'node:buffer';
import { randomBytes } from 'node:crypto';
import { deriveKey, openBox, sealBox } from '@shared-expense/domain/crypto';
import {
  approvalsBy,
  asks,
  boxKeyOf,
  boxSecretOf,
  endApprovalWorld,
  hasGroup,
  isMemberDevice,
  on,
  phoneOf,
  requestOnApi,
  sendAs,
  startApprovalWorld,
  taylorInvites,
  type Inviting,
} from './sharing-approval-app';
import { DAY, cleanUpAt, requestsOf, waits } from './sync-catch-up-app';
import {
  MINUTE,
  Prepared,
  editExpense,
  sealed,
  uploadedContent,
  NOW,
  addExpense,
  answerNext,
  answerOn,
  asRecordedBeforeSync,
  apiSql,
  copyOfData,
  created,
  drewFromTheRandomSource,
  failSecureStoreDeletes,
  failSecureStoreReads,
  failSecureStoreReadsOf,
  failSecureStoreWrites,
  fromHex,
  goOffline,
  goOnline,
  importData,
  keyEntry,
  keyOf,
  ledgerOf,
  loseAnswerOn,
  loseAnswerTo,
  loseSeed,
  mark,
  memberIds,
  netsOf,
  noAnswerTo,
  opened,
  refusals,
  repay,
  repaymentsOf,
  requestHolds,
  restart,
  restoreData,
  saveKey,
  secureStoreEntries,
  secureStoreEntry,
  secureStoreWorks,
  sentBy,
  setApiTime,
  setClock,
  setEpoch,
  stampOf,
  storedEvents,
  sync,
  syncedRepaymentsOf,
  takeKey,
  titles,
  toHex,
  twoPhones,
  unsent,
  uploadAs,
  uploads,
  utf8,
  trySync,
  whenAnswered,
  writeKeyEntry,
  type Phone,
  type Sent,
} from './sync-loop-app';

// Runs in Node against the real API (sharing-approval-app): the phones of a shared ledger,
// each in the group because another approved it, remove one another, leave, rotate the
// group key and fetch the new one (ADR-0015, ADR-0041).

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

beforeEach(startApprovalWorld);
afterEach(endApprovalWorld);

const ROTATION = 'shared-expense/group-key/rotation/v1';
const LATER = NOW + MINUTE;

interface Joined {
  invite: Inviting;
  taylor: Phone;
  /** Taylor's device ID. */
  A: string;
  dana: Phone;
  /** Dana's device ID. */
  D: string;
  brisbane: string;
  /** Brisbane's group key of key epoch 1. */
  key: Uint8Array;
  /** The members' IDs by name, Dana's among them. */
  ids: Record<string, string>;
}

/** The request of `device` as Taylor's phone lists it, once that phone can approve. */
async function listedFor({ taylor, brisbane }: Inviting, device: string) {
  // Nothing unsent, and the cursor at the group's last number: an approval needs both.
  await sync(taylor);
  await sync(taylor);
  const request = (
    await on(taylor, () =>
      taylor.sharing.listReceivedJoinRequests(taylor.database, brisbane),
    )
  ).find(({ deviceId }) => deviceId === device);
  if (!request) throw new Error('Taylor’s phone lists no such request');
  return request;
}

/**
 * Asks to join through Taylor's invite as `name`, a new member unless `memberId` names one,
 * and has Taylor's phone approve it. With `join` false the phone does not ask for the
 * answer, so it has not joined yet.
 */
async function joins(
  invite: Inviting,
  name: string,
  { memberId = null as string | null, join = true } = {},
) {
  const { taylor, brisbane, code } = invite;
  const phone = await phoneOf(name, invite);
  const device = await asks(phone, invite, { memberId });
  const request = await listedFor(invite, device);
  expect(
    await on(taylor, () =>
      taylor.sharing.approveJoinRequest(taylor.database, brisbane, request),
    ),
  ).toEqual({ outcome: 'approved' });
  if (join) {
    expect(
      await on(phone, () => phone.sharing.askJoinResult(phone.database, code)),
    ).toMatchObject({ outcome: 'joined' });
    await sync(phone);
  }
  await sync(taylor);
  return { phone, device };
}

/** Taylor's phone with Brisbane, and Dana's phone, which joined it as a new member. Every clock is at LATER. */
async function danaIn(): Promise<Joined> {
  const invite = await taylorInvites();
  setApiTime(LATER);
  setClock(invite.taylor, LATER);
  const { phone: dana, device: D } = await joins(invite, 'Dana');
  setClock(dana, LATER);
  return {
    invite,
    taylor: invite.taylor,
    A: invite.A,
    dana,
    D,
    brisbane: invite.brisbane,
    key: invite.key,
    ids: await memberIds(invite.taylor),
  };
}

/** A new invite of Taylor's phone: the one from before a removal is revoked by then (SHARING-284.1). */
async function invitesAgain({
  invite,
  taylor,
  brisbane,
}: Joined): Promise<Inviting> {
  const again = await on(taylor, () =>
    taylor.sharing.prepareInvite(taylor.database, brisbane),
  );
  if (typeof again === 'string') throw new Error(`No invite: ${again}`);
  return { ...invite, code: again.code, secret: again.secret };
}

/**
 * A new phone asks through the invite to take `memberId` over, and Taylor's phone approves
 * it. The API revokes no invite for that (SHARING-500.1), and Taylor's phone gets no answer
 * when it revokes the invite next (SHARING-284.1): the invite is valid still.
 */
async function isTakenOver(
  { invite, taylor, brisbane }: Joined,
  memberId: string,
) {
  const newer = await phoneOf('Newer', invite);
  const device = await asks(newer, invite, { memberId, takeover: true });
  const request = await listedFor(invite, device);
  noAnswerTo('DELETE', 20);
  expect(
    await on(taylor, () =>
      taylor.sharing.approveJoinRequest(taylor.database, brisbane, request),
    ),
  ).toEqual({ outcome: 'approved' });
  expect((await sendAs(taylor, 'GET', `/invites/${invite.code}`)).status).toBe(
    200,
  );
}

const remove = ({ taylor, brisbane }: Joined, memberId: string) =>
  on(taylor, () =>
    taylor.sharing.removeMemberDevices(taylor.database, brisbane, memberId),
  );
const leave = (phone: Phone, brisbane: string) =>
  on(phone, () => phone.sharing.leaveSharedGroup(phone.database, brisbane));
const copyOn = (phone: Phone, brisbane: string) =>
  phone.sync.readOnlyCopyOf(phone.database, brisbane);

interface SentRotation {
  epoch: number;
  remove: string[];
  senderKey: string;
  boxes: { deviceId: string; box: string }[];
  events: { id: string; content: string }[];
}

const pathOf = ({ path }: Sent) => path.split('?')[0];
const lines = async (phone: Phone, from: number) =>
  (await sentBy(phone, from)).map(
    (request) => `${request.method} ${pathOf(request)}`,
  );

/** The rotations a phone has sent since `from`, each as its body reads. */
const rotationsBy = async (phone: Phone, from = 0): Promise<SentRotation[]> =>
  (await sentBy(phone, from))
    .filter(
      (request) =>
        request.method === 'POST' && pathOf(request).endsWith('/rotation'),
    )
    .map(
      ({ body }) =>
        JSON.parse(Buffer.from(body).toString('utf8')) as SentRotation,
    );

/** The questions for keys a phone has sent since `from`: what follows the path. */
const keyQuestionsBy = async (phone: Phone, from = 0) =>
  (await sentBy(phone, from))
    .filter(
      (request) =>
        request.method === 'GET' && pathOf(request).endsWith('/keys'),
    )
    .map(({ path }) => path.slice(path.indexOf('?')));

const rotationSalt = (previousKey: Uint8Array) =>
  deriveKey({ secret: previousKey, purpose: ROTATION });
const rotationContext = (groupId: string, device: string, epoch: number) =>
  utf8([ROTATION, groupId, device, String(epoch)].join('\n'));

/** What a rotation's box holds once `recipient` opens it as SHARING-272.1 says; undefined when it does not open. */
async function openedRotationBox(
  recipient: Phone,
  sealedBox: { senderKey: string; box: string },
  with_: {
    groupId: string;
    device: string;
    epoch: number;
    previous: Uint8Array | null;
  },
): Promise<unknown> {
  const result = openBox({
    recipientSecretKey: await boxSecretOf(recipient),
    senderPublicKey: fromHex(sealedBox.senderKey),
    context: rotationContext(with_.groupId, with_.device, with_.epoch),
    ...(with_.previous ? { salt: rotationSalt(with_.previous) } : {}),
    box: fromHex(sealedBox.box),
  });
  return result.ok
    ? (JSON.parse(Buffer.from(result.plaintext).toString('utf8')) as unknown)
    : undefined;
}

/** A box as `sender` would seal a group key for `recipient` at a rotation, with whatever a test changes. */
async function rotationBox(
  sender: Phone,
  recipient: Phone,
  world: {
    groupId: string;
    device: string;
    epoch: number;
    previous: Uint8Array;
  },
  content: unknown,
): Promise<string> {
  return toHex(
    sealBox({
      senderSecretKey: await boxSecretOf(sender),
      recipientPublicKey: fromHex(await boxKeyOf(recipient)),
      context: rotationContext(world.groupId, world.device, world.epoch),
      salt: rotationSalt(world.previous),
      nonce: new Uint8Array(randomBytes(24)),
      plaintext: utf8(JSON.stringify(content)),
    }),
  );
}

const namesOf = (people: { name: string }[]) => people.map(({ name }) => name);

describe('SHARING-270.2', () => {
  test('[SHARING-270.2] syncs, then removes the member’s phone and rotates the key in one request', async () => {
    const world = await danaIn();
    const { taylor, brisbane, A, D, ids } = world;
    const from = mark();

    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });

    const sentLines = await lines(taylor, from);
    expect(sentLines[0]).toBe(`GET /groups/${brisbane}/events`);
    expect(sentLines).toContain(`POST /groups/${brisbane}/rotation`);
    const [rotation] = await rotationsBy(taylor, from);
    expect(rotation.epoch).toBe(2);
    expect(rotation.remove).toEqual([D]);
    expect(rotation.boxes.map(({ deviceId }) => deviceId)).toEqual([A]);
    expect(await isMemberDevice(brisbane, D)).toBe(false);
    expect(await isMemberDevice(brisbane, A)).toBe(true);
  });

  test('[SHARING-270.2] removes a device though its own sync is told it needs a snapshot', async () => {
    const world = await danaIn();
    const { taylor, brisbane, D, ids } = world;
    answerNext('GET', 410, { error: 'snapshot-needed' });
    const from = mark();

    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });

    expect(await rotationsBy(taylor, from)).toHaveLength(1);
    expect(await isMemberDevice(brisbane, D)).toBe(false);
  });

  test('[SHARING-270.2] sends no rotation for a member whose phone has left already', async () => {
    const world = await danaIn();
    const { taylor, dana, brisbane, ids } = world;
    expect(await leave(dana, brisbane)).toEqual({ outcome: 'left' });
    const from = mark();

    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });

    // The one rotation is the one the sync made for the group (SHARING-275.2).
    const rotations = await rotationsBy(taylor, from);
    expect(rotations.map(({ remove: gone }) => gone)).toEqual([[]]);
    expect(namesOf((await ledgerOf(taylor)).members)).not.toContain('Dana');
  });
});

describe('SHARING-271.1', () => {
  test('[SHARING-271.1] says in events under the new key that the member is removed and that the phone represents nobody', async () => {
    const world = await danaIn();
    const { taylor, brisbane, A, D, key, ids } = world;
    const from = mark();

    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });

    const [rotation] = await rotationsBy(taylor, from);
    const newKey = keyOf(taylor, brisbane, 2);
    const read = (with_: Uint8Array, epoch: number) =>
      rotation.events.map(({ id, content }) => {
        const plaintext = opened(
          with_,
          { groupId: brisbane, eventId: id, deviceId: A, epoch },
          fromHex(content),
        );
        return plaintext === undefined
          ? undefined
          : (JSON.parse(Buffer.from(plaintext).toString('utf8')) as unknown);
      });
    expect(read(newKey, 2)).toMatchObject([
      {
        version: 1,
        type: 'member',
        id: ids.Dana,
        units: { removed: { value: true, base: expect.anything() } },
      },
      {
        version: 1,
        type: 'device',
        id: D,
        units: { member: { value: null, base: expect.anything() } },
      },
    ]);
    expect(read(key, 1)).toEqual([undefined, undefined]);
    expect(read(key, 2)).toEqual([undefined, undefined]);
  });

  test('[SHARING-271.1] sends an empty list of events when the group needs a rotation and no phone is leaving', async () => {
    const { taylor, brisbane, A, D } = await danaIn();
    // The API wants a rotation, and the roster has no phone that is not a member device.
    await apiSql()`UPDATE groups SET rotation_needed = true WHERE id = ${brisbane}`;
    const from = mark();

    await sync(taylor);

    const rotations = await rotationsBy(taylor, from);
    expect(rotations).toHaveLength(1);
    expect(rotations[0]).toMatchObject({ epoch: 2, remove: [], events: [] });
    expect(rotations[0].boxes.map(({ deviceId }) => deviceId).sort()).toEqual(
      [A, D].sort(),
    );
    expect(secureStoreEntry(taylor, keyEntry(brisbane, 2))).toBeDefined();
    expect(await isMemberDevice(brisbane, D)).toBe(true);
  });
});

describe('SHARING-272.1', () => {
  test('[SHARING-272.1] seals the new key for every phone that stays, itself among them, so that only a holder of the old key can open it', async () => {
    const world = await danaIn();
    const { invite, taylor, dana, brisbane, A, key, ids } = world;
    const { phone: evan, device: E } = await joins(invite, 'Evan', {
      memberId: ids.Casey,
    });
    const from = mark();

    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });

    const [rotation] = await rotationsBy(taylor, from);
    expect(rotation.boxes.map(({ deviceId }) => deviceId).sort()).toEqual(
      [A, E].sort(),
    );
    expect(rotation.senderKey).toBe(await boxKeyOf(taylor));
    const boxOf = (device: string) => ({
      senderKey: rotation.senderKey,
      box: rotation.boxes.find(({ deviceId }) => deviceId === device)!.box,
    });
    const newKey = toHex(keyOf(taylor, brisbane, 2));
    const right = { groupId: brisbane, device: E, epoch: 2, previous: key };

    expect(await openedRotationBox(evan, boxOf(E), right)).toEqual({
      keys: [{ epoch: 2, key: newKey }],
    });
    expect(
      await openedRotationBox(taylor, boxOf(A), { ...right, device: A }),
    ).toEqual({ keys: [{ epoch: 2, key: newKey }] });
    expect(newKey).not.toBe(toHex(key));
    expect(drewFromTheRandomSource(fromHex(newKey))).toBe(true);
    for (const { box } of rotation.boxes) {
      expect(drewFromTheRandomSource(fromHex(box).slice(1, 25))).toBe(true);
    }

    // Without the old key, or for another group, device or epoch, it does not open.
    for (const wrong of [
      { ...right, previous: null },
      { ...right, previous: new Uint8Array(randomBytes(32)) },
      { ...right, groupId: '00000000-0000-4000-8000-000000000000' },
      { ...right, device: A },
      { ...right, epoch: 3 },
    ]) {
      expect(await openedRotationBox(evan, boxOf(E), wrong)).toBeUndefined();
    }
    // The removed phone has no box, and opens none.
    for (const device of [A, E]) {
      expect(
        await openedRotationBox(dana, boxOf(device), { ...right, device }),
      ).toBeUndefined();
    }
  });

  test('[SHARING-272.1] makes another new key each time it prepares the request', async () => {
    const world = await danaIn();
    const { taylor, brisbane, A, key, ids } = world;
    const from = mark();
    answerNext('POST', 500, '');
    expect((await remove(world, ids.Dana)).outcome).not.toBe('removed');

    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });

    const rotations = await rotationsBy(taylor, from);
    expect(rotations).toHaveLength(2);
    const keys = [];
    for (const rotation of rotations) {
      const opened = (await openedRotationBox(
        taylor,
        { senderKey: rotation.senderKey, box: rotation.boxes[0].box },
        { groupId: brisbane, device: A, epoch: 2, previous: key },
      )) as { keys: { epoch: number; key: string }[] };
      keys.push(opened.keys[0].key);
    }
    expect(keys[0]).toMatch(/^[0-9a-f]{64}$/);
    expect(keys[1]).toMatch(/^[0-9a-f]{64}$/);
    expect(keys[1]).not.toBe(keys[0]);
    expect(toHex(keyOf(taylor, brisbane, 2))).toBe(keys[1]);
  });

  test('[SHARING-272.1] [SHARING-274.2] makes another new key, and new nonces, when one press of Remove prepares the request again after the API refused it for its member devices', async () => {
    const world = await danaIn();
    const { taylor, brisbane, A, D, key, ids } = world;
    // The sync before the rotation uploads nothing, so the rotation is the next POST. The
    // API's member devices, in the order of their IDs, are the ones the phone named: it
    // prepares the same request again.
    answerNext('POST', 409, { error: 'devices', devices: [A, D].sort() });
    const from = mark();

    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });

    const rotations = await rotationsBy(taylor, from);
    expect(rotations.map(({ remove: gone }) => gone)).toEqual([[D], [D]]);
    const sealed = rotations.map((rotation) => ({
      senderKey: rotation.senderKey,
      box: rotation.boxes.find(({ deviceId }) => deviceId === A)?.box ?? '',
    }));
    const keys = [];
    for (const box of sealed) {
      const opened = (await openedRotationBox(taylor, box, {
        groupId: brisbane,
        device: A,
        epoch: 2,
        previous: key,
      })) as { keys: { epoch: number; key: string }[] };
      keys.push(opened.keys[0].key);
    }
    expect(keys[0]).toMatch(/^[0-9a-f]{64}$/);
    expect(keys[1]).not.toBe(keys[0]);
    expect(toHex(keyOf(taylor, brisbane, 2))).toBe(keys[1]);
    const [first, second] = sealed.map(({ box }) =>
      toHex(fromHex(box).slice(1, 25)),
    );
    expect(second).not.toBe(first);
  });
});

describe('SHARING-273.1', () => {
  test('[SHARING-273.1] saves the new key, makes the member a former member, and uploads under the new key from then on', async () => {
    const world = await danaIn();
    const { taylor, brisbane, ids } = world;
    await addExpense(taylor, { title: 'Supper' });
    await sync(taylor);

    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });
    await sync(taylor);

    const ledger = await ledgerOf(taylor);
    expect(namesOf(ledger.members)).toEqual(['Taylor', 'Casey', 'Blake']);
    expect(namesOf(ledger.formerMembers)).toContain('Dana');
    expect(secureStoreEntry(taylor, keyEntry(brisbane, 2))).toBeDefined();
    expect(await unsent(taylor)).toEqual([]);

    const from = mark();
    await addExpense(taylor, { title: 'Lunch' });
    await sync(taylor);

    expect((await uploads(taylor, from)).at(-1)).toMatchObject({
      epoch: 2,
      status: 200,
    });
  });

  test('[SHARING-273.1] finds the key in its own box, and the member gone, after a rotation whose answer was lost', async () => {
    const world = await danaIn();
    const { taylor, brisbane, D, ids } = world;
    loseAnswerTo('POST');

    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'no-answer' });
    expect(await isMemberDevice(brisbane, D)).toBe(false);
    expect(secureStoreEntry(taylor, keyEntry(brisbane, 2))).toBeUndefined();

    await sync(taylor);

    expect(secureStoreEntry(taylor, keyEntry(brisbane, 2))).toBeDefined();
    expect(namesOf((await ledgerOf(taylor)).members)).toEqual([
      'Taylor',
      'Casey',
      'Blake',
    ]);
  });

  test('[SHARING-273.1] takes the removal for done when the secure store cannot take the new key, and gets the key from its own box once it can', async () => {
    const world = await danaIn();
    const { taylor, brisbane, D, ids } = world;
    failSecureStoreWrites(taylor, keyEntry(brisbane, 2));

    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });

    expect(await isMemberDevice(brisbane, D)).toBe(false);
    expect(secureStoreEntry(taylor, keyEntry(brisbane, 2))).toBeUndefined();
    failSecureStoreWrites(taylor, null);
    const from = mark();
    await sync(taylor);

    expect(await keyQuestionsBy(taylor, from)).toEqual(['?after=1']);
    expect(secureStoreEntry(taylor, keyEntry(brisbane, 2))).toBeDefined();
    expect(namesOf((await ledgerOf(taylor)).members)).toEqual([
      'Taylor',
      'Casey',
      'Blake',
    ]);
  });
});

describe('SHARING-274.2', () => {
  test('[SHARING-274.2] reports no answer when the network is gone, and keeps the member and the old key', async () => {
    const world = await danaIn();
    const { taylor, brisbane, D, ids } = world;
    goOffline();

    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'no-answer' });

    goOnline();
    expect(namesOf((await ledgerOf(taylor)).members)).toContain('Dana');
    expect(secureStoreEntry(taylor, keyEntry(brisbane, 2))).toBeUndefined();
    expect(await unsent(taylor)).toEqual([]);
    expect(await isMemberDevice(brisbane, D)).toBe(true);
  });

  test('[SHARING-274.2] fails for an answer it cannot read, and saves no new key', async () => {
    const world = await danaIn();
    const { taylor, brisbane, ids } = world;
    // The sync before the rotation uploads nothing, so the rotation is the next POST.
    answerNext('POST', 500, '');

    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'failed' });

    expect(secureStoreEntry(taylor, keyEntry(brisbane, 2))).toBeUndefined();
    expect(namesOf((await ledgerOf(taylor)).members)).toContain('Dana');
  });

  test('[SHARING-274.2] fetches the new key when the API refuses the rotation for its key epoch, and rotates again to the epoch after it with boxes sealed from that key', async () => {
    const world = await danaIn();
    const { taylor, dana, brisbane, A, D, key, ids } = world;
    // Another member's phone has rotated since Taylor's phone last looked: the API is at
    // key epoch 2, and hands Taylor's phone the box that phone sealed for it.
    const key2 = new Uint8Array(randomBytes(32));
    await setEpoch(brisbane, 2);
    const box = await rotationBox(
      dana,
      taylor,
      { groupId: brisbane, device: A, epoch: 2, previous: key },
      { keys: [{ epoch: 2, key: toHex(key2) }] },
    );
    const senderKey = await boxKeyOf(dana);
    whenAnswered('POST', async () =>
      answerNext('GET', 200, {
        keys: [{ epoch: 2, senderKey, box }],
        more: false,
      }),
    );
    const from = mark();

    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });

    const [first, second, ...more] = await rotationsBy(taylor, from);
    expect(more).toEqual([]);
    expect([first.epoch, second.epoch]).toEqual([2, 3]);
    expect(await keyQuestionsBy(taylor, from)).toEqual(['?after=1']);
    const own = second.boxes.find(({ deviceId }) => deviceId === A);
    const sealed = { senderKey: second.senderKey, box: own?.box ?? '' };
    const made = { groupId: brisbane, device: A, epoch: 3 };
    expect(
      await openedRotationBox(taylor, sealed, { ...made, previous: key2 }),
    ).toMatchObject({ keys: [{ epoch: 3 }] });
    expect(
      await openedRotationBox(taylor, sealed, { ...made, previous: key }),
    ).toBeUndefined();
    expect(await isMemberDevice(brisbane, D)).toBe(false);
  });

  test('[SHARING-274.2] [SHARING-272.1] fails with no rotation sent when the phone lacks the group key of its key epoch, and keeps the member', async () => {
    const world = await danaIn();
    const { taylor, brisbane, D, ids } = world;
    takeKey(taylor, brisbane, 1);
    const from = mark();

    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'failed' });

    expect(await rotationsBy(taylor, from)).toEqual([]);
    expect(namesOf((await ledgerOf(taylor)).members)).toContain('Dana');
    expect(await isMemberDevice(brisbane, D)).toBe(true);
  });

  test('[SHARING-274.2] gives up when the API refuses the rotation for its key epoch a third time', async () => {
    const world = await danaIn();
    const { taylor, brisbane, D, ids } = world;
    const from = mark();
    for (let times = 0; times < 3; times += 1)
      answerNext('POST', 409, { error: 'epoch', epoch: 1 });

    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'failed' });

    expect(await rotationsBy(taylor, from)).toHaveLength(3);
    expect(await isMemberDevice(brisbane, D)).toBe(true);
    expect(namesOf((await ledgerOf(taylor)).members)).toContain('Dana');
    expect(secureStoreEntry(taylor, keyEntry(brisbane, 2))).toBeUndefined();
  });
});

describe('SHARING-275.2', () => {
  test('[SHARING-275.2] rotates for the group at its next sync after a phone has left, and writes down who left', async () => {
    const world = await danaIn();
    const { taylor, dana, brisbane, A } = world;
    expect(await leave(dana, brisbane)).toEqual({ outcome: 'left' });
    const from = mark();

    await sync(taylor);

    const [rotation, ...more] = await rotationsBy(taylor, from);
    expect(more).toEqual([]);
    expect(rotation).toMatchObject({ epoch: 2, remove: [] });
    expect(rotation.boxes.map(({ deviceId }) => deviceId)).toEqual([A]);
    expect(rotation.events).toHaveLength(2);
    const ledger = await ledgerOf(taylor);
    expect(namesOf(ledger.members)).toEqual(['Taylor', 'Casey', 'Blake']);
    expect(namesOf(ledger.formerMembers)).toContain('Dana');
    expect(secureStoreEntry(taylor, keyEntry(brisbane, 2))).toBeDefined();
  });

  test('[SHARING-275.2] rotates when its upload is refused because the group needs a rotation, and uploads under the new key', async () => {
    const world = await danaIn();
    const { taylor, dana, brisbane } = world;
    // Dana's last change keeps Taylor's cursor behind, so its download gets a page.
    await addExpense(dana, { title: 'Taxi' });
    await sync(dana);
    expect(await leave(dana, brisbane)).toEqual({ outcome: 'left' });
    await addExpense(taylor, { title: 'Lunch' });
    const [lunch] = await unsent(taylor);
    const from = mark();

    await sync(taylor);

    expect(await rotationsBy(taylor, from)).toHaveLength(1);
    const sentUploads = await uploads(taylor, from);
    expect(sentUploads[0]).toMatchObject({ epoch: 1, status: 409 });
    expect(sentUploads.at(-1)).toMatchObject({ epoch: 2, status: 200 });
    // Lunch went up under the new key. What the phone has not sent yet is another event:
    // the deletion of the invite Dana's phone knew, revoked as this sync ended (SHARING-284.1).
    expect(sentUploads.at(-1)?.events.map(({ id }) => id)).toContain(lunch.id);
    expect((await unsent(taylor)).map(({ id }) => id)).not.toContain(lunch.id);
    expect(await titles(taylor)).toEqual(
      expect.arrayContaining(['Lunch', 'Taxi']),
    );
  });

  test('[SHARING-275.2] rotates no second time when the API says another phone has rotated: it asks for the key and syncs', async () => {
    const { taylor, dana, brisbane } = await danaIn();
    expect(await leave(dana, brisbane)).toEqual({ outcome: 'left' });
    answerNext('POST', 409, { error: 'epoch', epoch: 2 });
    const from = mark();

    await sync(taylor);

    expect(await rotationsBy(taylor, from)).toHaveLength(1);
    const sentLines = await lines(taylor, from);
    const rotation = sentLines.indexOf(`POST /groups/${brisbane}/rotation`);
    const keys = sentLines.indexOf(`GET /groups/${brisbane}/keys`, rotation);
    expect(rotation).toBeGreaterThan(-1);
    expect(keys).toBeGreaterThan(rotation);
    expect(
      sentLines.indexOf(`GET /groups/${brisbane}/events`, keys),
    ).toBeGreaterThan(keys);
  });

  test('[SHARING-275.2] [SHARING-272.1] sends no rotation, and syncs no more, while the phone lacks the group key of its key epoch', async () => {
    const { taylor, dana, brisbane } = await danaIn();
    expect(await leave(dana, brisbane)).toEqual({ outcome: 'left' });
    takeKey(taylor, brisbane, 1);
    const from = mark();

    await sync(taylor);

    expect(await rotationsBy(taylor, from)).toEqual([]);
    // The download that the API refused, since the group needs a rotation, and no other.
    expect(await lines(taylor, from)).toEqual([
      `GET /groups/${brisbane}/events`,
    ]);
  });

  test('[SHARING-275.2] asks for no key, and syncs again, when the rotation is refused for a key epoch whose key the phone holds', async () => {
    const { taylor, dana, brisbane } = await danaIn();
    expect(await leave(dana, brisbane)).toEqual({ outcome: 'left' });
    answerNext('POST', 409, { error: 'epoch', epoch: 1 });
    const from = mark();

    await sync(taylor);

    expect(await rotationsBy(taylor, from)).toHaveLength(1);
    expect(await keyQuestionsBy(taylor, from)).toEqual([]);
    const sentLines = await lines(taylor, from);
    const rotation = sentLines.indexOf(`POST /groups/${brisbane}/rotation`);
    expect(
      sentLines.indexOf(`GET /groups/${brisbane}/events`, rotation),
    ).toBeGreaterThan(rotation);
  });

  test('[SHARING-275.2] syncs no more, and keeps what it has not sent, when its rotation gets no answer; the next sync rotates', async () => {
    const { taylor, dana, brisbane } = await danaIn();
    expect(await leave(dana, brisbane)).toEqual({ outcome: 'left' });
    await addExpense(taylor, { title: 'Lunch' });
    const waiting = await unsent(taylor);
    noAnswerTo('POST');
    const from = mark();

    await sync(taylor);

    expect(await lines(taylor, from)).toEqual([
      `GET /groups/${brisbane}/events`,
      `POST /groups/${brisbane}/rotation`,
    ]);
    expect(await unsent(taylor)).toEqual(waiting);
    expect(secureStoreEntry(taylor, keyEntry(brisbane, 2))).toBeUndefined();

    const again = mark();
    await sync(taylor);

    expect(await rotationsBy(taylor, again)).toHaveLength(1);
    expect(secureStoreEntry(taylor, keyEntry(brisbane, 2))).toBeDefined();
    expect((await unsent(taylor)).map(({ id }) => id)).not.toContain(
      waiting[0].id,
    );
  });

  test('[SHARING-275.2] syncs no more, and keeps what it has not sent, when the API answers its rotation with a 500; the next sync rotates', async () => {
    const { taylor, dana, brisbane } = await danaIn();
    expect(await leave(dana, brisbane)).toEqual({ outcome: 'left' });
    await addExpense(taylor, { title: 'Lunch' });
    const waiting = await unsent(taylor);
    // The download is refused, since the group needs a rotation: the rotation is the next POST.
    answerNext('POST', 500, '');
    const from = mark();

    await sync(taylor);

    expect(await lines(taylor, from)).toEqual([
      `GET /groups/${brisbane}/events`,
      `POST /groups/${brisbane}/rotation`,
    ]);
    expect(await unsent(taylor)).toEqual(waiting);
    expect(secureStoreEntry(taylor, keyEntry(brisbane, 2))).toBeUndefined();

    const again = mark();
    await sync(taylor);

    expect(await rotationsBy(taylor, again)).toHaveLength(1);
    expect(secureStoreEntry(taylor, keyEntry(brisbane, 2))).toBeDefined();
    expect((await unsent(taylor)).map(({ id }) => id)).not.toContain(
      waiting[0].id,
    );
  });
});

describe('SHARING-276.3', () => {
  test('[SHARING-276.3] syncs, leaves on the API with a request that carries nothing, and keeps the group as a copy it left', async () => {
    const world = await danaIn();
    const { dana, brisbane, D } = world;
    const from = mark();

    expect(await leave(dana, brisbane)).toEqual({ outcome: 'left' });

    const sentLines = await lines(dana, from);
    expect(sentLines[0]).toBe(`GET /groups/${brisbane}/events`);
    expect(sentLines.at(-1)).toBe(`POST /groups/${brisbane}/leave`);
    expect((await sentBy(dana, from)).at(-1)!.body).toHaveLength(0);
    expect(await copyOn(dana, brisbane)).toEqual({ reason: 'left', unsent: 0 });
    expect(await isMemberDevice(brisbane, D)).toBe(false);
    expect(await hasGroup(dana)).toBe(true);
  });

  test('[SHARING-276.3] uploads what the phone had not sent before it leaves', async () => {
    const world = await danaIn();
    const { taylor, dana, brisbane } = world;
    goOffline();
    await addExpense(dana, { title: 'Taxi' });
    goOnline();

    expect(await leave(dana, brisbane)).toEqual({ outcome: 'left' });
    await sync(taylor);

    expect(await copyOn(dana, brisbane)).toEqual({ reason: 'left', unsent: 0 });
    expect(await titles(taylor)).toContain('Taxi');
  });

  test('[SHARING-276.3] becomes a copy of a phone that is no member when it was removed before it left', async () => {
    const world = await danaIn();
    const { dana, brisbane, ids } = world;
    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });

    expect(await leave(dana, brisbane)).toEqual({ outcome: 'left' });

    expect(await copyOn(dana, brisbane)).toMatchObject({
      reason: 'not-a-member',
    });
  });

  test('[SHARING-276.3] becomes a copy of a phone that is no member when the API refuses the leave itself: the phone was removed after its sync', async () => {
    const world = await danaIn();
    const { taylor, dana, brisbane, A, D } = world;
    // Taylor's phone removes it as soon as the API has answered the download of the sync
    // before the leave: that sync finds the phone a member, and the leave does not.
    let removed: number | undefined;
    whenAnswered('GET', async () => {
      const rotation = await sendAs(
        taylor,
        'POST',
        `/groups/${brisbane}/rotation`,
        {
          epoch: 2,
          remove: [D],
          senderKey: await boxKeyOf(taylor),
          boxes: [{ deviceId: A, box: randomBytes(120).toString('hex') }],
          events: [],
        },
      );
      removed = rotation.status;
    });
    const from = mark();

    expect(await leave(dana, brisbane)).toEqual({ outcome: 'left' });

    expect(removed).toBe(200);
    const requests = await sentBy(dana, from);
    expect(
      requests.map(({ method, path, status }) => [
        method,
        path.split('?')[0],
        status,
      ]),
    ).toEqual([
      ['GET', `/groups/${brisbane}/events`, 200],
      ['POST', `/groups/${brisbane}/leave`, 403],
    ]);
    expect(await copyOn(dana, brisbane)).toEqual({
      reason: 'not-a-member',
      unsent: 0,
    });
  });

  test('[SHARING-276.3] lets the phone that stays see the member gone once it has rotated', async () => {
    const world = await danaIn();
    const { taylor, dana, brisbane } = world;
    expect(await leave(taylor, brisbane)).toEqual({ outcome: 'left' });

    await sync(dana);

    const ledger = await ledgerOf(dana);
    expect(namesOf(ledger.members)).toEqual(['Casey', 'Blake', 'Dana']);
    expect(namesOf(ledger.formerMembers)).toContain('Taylor');
  });
});

describe('SHARING-277.1', () => {
  test('[SHARING-277.1] reports no answer when the network is gone, and stays a member', async () => {
    const world = await danaIn();
    const { dana, brisbane, D } = world;
    goOffline();

    expect(await leave(dana, brisbane)).toEqual({ outcome: 'no-answer' });

    goOnline();
    expect(await copyOn(dana, brisbane)).toBeUndefined();
    expect(await isMemberDevice(brisbane, D)).toBe(true);
  });

  test('[SHARING-277.1] fails for an answer it cannot read, and stays a member', async () => {
    const world = await danaIn();
    const { dana, brisbane } = world;
    answerNext('POST', 500, '');

    expect(await leave(dana, brisbane)).toEqual({ outcome: 'failed' });

    expect(await copyOn(dana, brisbane)).toBeUndefined();
  });

  test('[SHARING-277.1] becomes a copy at its next sync when the API took the leave and the answer was lost', async () => {
    const world = await danaIn();
    const { dana, brisbane } = world;
    loseAnswerTo('POST');

    expect(await leave(dana, brisbane)).toEqual({ outcome: 'no-answer' });
    expect(await copyOn(dana, brisbane)).toBeUndefined();

    await sync(dana);

    expect(await copyOn(dana, brisbane)).toMatchObject({
      reason: 'not-a-member',
    });
  });
});

/** Who pays and shares an expense that is added once Casey has left: Taylor and Dana are members still. */
const STILL_MEMBERS = { payer: 'Taylor', sharers: ['Taylor', 'Dana'] };

/** Taylor, Dana and Evan in Brisbane; Taylor's phone then removes Evan's, who was Casey. Dana has not synced since. */
async function evanRemoved() {
  const world = await danaIn();
  const { invite, taylor, ids } = world;
  const { phone: evan, device: E } = await joins(invite, 'Evan', {
    memberId: ids.Casey,
  });
  await sync(world.dana);
  expect(await remove(world, ids.Casey)).toEqual({ outcome: 'removed' });
  await sync(taylor);
  return { ...world, evan, E };
}

describe('SHARING-278.2', () => {
  test('[SHARING-278.2] [SHARING-276.3] [SYNC-486.1] leaving first gets the new key, then sends past a version barrier on the follow-up', async () => {
    const { dana, taylor, D, brisbane } = await evanRemoved();
    const key = keyOf(taylor, brisbane, 2);
    const prior = await storedEvents(brisbane);
    const cursor = prior.findLast((row) => row.epoch === 1)!.sequence;
    expect(prior.at(-1)?.epoch).toBe(2);
    setClock(dana, LATER + 1);
    await addExpense(dana, {
      title: 'Flight',
      note: 'Window seat',
      ...STILL_MEMBERS,
    });
    setClock(dana, LATER + 2);
    await editExpense(dana, 'Flight', { note: 'Aisle' });
    const [flight, edit] = await unsent(dana);
    const held = { ms: LATER + 300_000, counter: 0, device: D };
    expect(edit.content.stamp.ms).toBeLessThan(held.ms);
    const original = { ...flight.content, stamp: held };
    const envelope = {
      groupId: brisbane,
      epoch: 2,
      deviceId: D,
      eventId: flight.id,
    };
    await uploadAs(
      dana,
      key,
      [
        new Prepared(flight.id, sealed(key, envelope, original)),
        {
          version: 2,
          type: 'group',
          id: brisbane,
          stamp: held,
          units: { name: { value: 'Later' } },
        },
      ],
      { epoch: 2 },
    );
    const recovered = prior.at(-1)!.sequence + 1;
    // Epoch 2 is missing. The old upload key is unreadable until the box
    // arrives, so the initial sync cannot have attempted any of these IDs.
    failSecureStoreReadsOf(dana, keyEntry(brisbane, 1));
    whenAnswered('GET', async () =>
      whenAnswered('GET', async () => failSecureStoreReadsOf(dana, null)),
    );
    const start = mark();
    expect(await leave(dana, brisbane)).toEqual({ outcome: 'left' });
    const group = `/groups/${brisbane}`;
    const first = group + '/events?after=' + cursor;
    expect(
      (await sentBy(dana, start)).map((r) => [r.method, r.path, r.status]),
    ).toEqual([
      ['GET', first, 200],
      ['GET', group + '/keys?after=1', 200],
      ['GET', first, 200],
      ['POST', group + '/events', 200],
      ['GET', group + '/events?after=' + recovered, 200],
      ['POST', group + '/leave', 200],
    ]);
    const [post] = await uploads(dana, start);
    expect(post.epoch).toBe(2);
    expect(post.events.map((row) => row.id)).toEqual([flight.id, edit.id]);
    expect(await uploadedContent(dana, key, post, 0)).toEqual(original);
    expect(await uploadedContent(dana, key, post, 1)).toEqual({
      ...edit.content,
      units: { note: { value: 'Aisle', base: held } },
    });
    expect((await storedEvents(brisbane)).slice(-3)).toMatchObject([
      { sequence: recovered, deviceId: D, eventId: flight.id, epoch: 2 },
      { sequence: recovered + 1, epoch: 2 },
      { sequence: recovered + 2, deviceId: D, eventId: edit.id, epoch: 2 },
    ]);
    expect(await unsent(dana)).toEqual([]);
    expect(await copyOn(dana, brisbane)).toMatchObject({ reason: 'left' });
  });

  test('[SHARING-278.2] asks for the keys after its own epoch when a download stops at an event under a newer one, and syncs again', async () => {
    const { taylor, dana, brisbane } = await evanRemoved();
    const from = mark();

    await sync(dana);

    const sentLines = await lines(dana, from);
    const keys = sentLines.indexOf(`GET /groups/${brisbane}/keys`);
    expect(keys).toBeGreaterThan(0);
    expect(sentLines[0]).toBe(`GET /groups/${brisbane}/events`);
    expect(sentLines[keys + 1]).toBe(`GET /groups/${brisbane}/events`);
    expect(await keyQuestionsBy(dana, from)).toEqual(['?after=1']);
    expect(secureStoreEntry(dana, keyEntry(brisbane, 2))?.value).toBe(
      toHex(keyOf(taylor, brisbane, 2)),
    );
    expect(namesOf((await ledgerOf(dana)).formerMembers)).toContain('Casey');
  });

  test('[SHARING-278.2] asks for the key when its upload is refused for the key epoch, and sends the upload under it', async () => {
    const { dana } = await evanRemoved();
    // Dana's download stops before the events of epoch 2 and gets no key this time.
    whenAnswered('GET', async () => undefined);
    answerNext('GET', 200, { keys: [], more: false });
    await sync(dana);
    await addExpense(dana, { title: 'Taxi' });
    const from = mark();

    await sync(dana);

    expect(await keyQuestionsBy(dana, from)).toContain('?after=1');
    expect((await uploads(dana, from)).at(-1)).toMatchObject({
      epoch: 2,
      status: 200,
    });
    expect(await unsent(dana)).toEqual([]);
  });

  test('[SHARING-278.2] names the epoch it has reached the next time it asks, which lets the API drop the boxes before it', async () => {
    const world = await evanRemoved();
    const { dana, ids } = world;
    await sync(dana);
    const { phone: finn } = await joins(await invitesAgain(world), 'Finn', {
      memberId: ids.Blake,
    });
    expect(await hasGroup(finn)).toBe(true);
    expect(await remove(world, ids.Blake)).toEqual({ outcome: 'removed' });
    const from = mark();

    await sync(dana);

    expect(await keyQuestionsBy(dana, from)).toEqual(['?after=2']);
    expect(secureStoreEntry(dana, keyEntry(world.brisbane, 3))).toBeDefined();
  });

  test('[SHARING-278.2] asks for the key of the snapshot it waits for, and takes that snapshot in at the sync that follows', async () => {
    const { taylor, dana, brisbane } = await evanRemoved();
    await addExpense(taylor, { title: 'Lunch', ...STILL_MEMBERS });
    await sync(taylor);
    // 31 days on, the cleanup deletes what Dana's phone has not downloaded: it is behind,
    // and holds the key of epoch 1 only.
    const away = LATER + 31 * DAY;
    setApiTime(away);
    setClock(taylor, away);
    setClock(dana, away);
    await cleanUpAt(away);
    await sync(dana);
    expect(await waits(dana)).toBe(true);
    // Taylor's phone, which keeps up, uploads its snapshot under epoch 2.
    await sync(taylor);
    const from = mark();

    await sync(dana);

    const sent = await requestsOf(dana, from);
    const keys = sent.indexOf(`GET /groups/${brisbane}/keys?after=1`);
    expect(sent.indexOf('ask')).toBeGreaterThan(0);
    expect(keys).toBeGreaterThan(sent.indexOf('ask'));
    expect(sent.indexOf('get chunk 0')).toBeGreaterThan(keys);
    expect(await keyQuestionsBy(dana, from)).toEqual(['?after=1']);
    expect(secureStoreEntry(dana, keyEntry(brisbane, 2))?.value).toBe(
      toHex(keyOf(taylor, brisbane, 2)),
    );
    expect(await waits(dana)).toBe(false);
    expect(await titles(dana)).toContain('Lunch');
    expect(namesOf((await ledgerOf(dana)).formerMembers)).toContain('Casey');
  });

  test('[SHARING-278.2] syncs no more when the API holds no box for it', async () => {
    const { dana, brisbane } = await evanRemoved();
    whenAnswered('GET', async () => undefined);
    answerNext('GET', 200, { keys: [], more: false });
    const from = mark();

    await sync(dana);

    expect(await lines(dana, from)).toEqual([
      `GET /groups/${brisbane}/events`,
      `GET /groups/${brisbane}/keys`,
    ]);
    expect(secureStoreEntry(dana, keyEntry(brisbane, 2))).toBeUndefined();
  });

  test('[SHARING-278.2] opens the boxes of two rotations it missed in order, with one question', async () => {
    const world = await evanRemoved();
    const { taylor, dana, brisbane, ids } = world;
    const { phone: finn } = await joins(await invitesAgain(world), 'Finn', {
      memberId: ids.Blake,
    });
    expect(await hasGroup(finn)).toBe(true);
    expect(await remove(world, ids.Blake)).toEqual({ outcome: 'removed' });
    await sync(taylor);
    const from = mark();

    await sync(dana);

    expect(await keyQuestionsBy(dana, from)).toEqual(['?after=1']);
    // The box of epoch 3 opens only with the key of epoch 2, which came in the box before it.
    for (const epoch of [2, 3]) {
      expect(secureStoreEntry(dana, keyEntry(brisbane, epoch))?.value).toBe(
        toHex(keyOf(taylor, brisbane, epoch)),
      );
    }
    expect(namesOf((await ledgerOf(dana)).formerMembers)).toEqual(
      expect.arrayContaining(['Casey', 'Blake']),
    );
  });

  test('[SHARING-278.2] [SYNC-305.1] reads the keys it holds before it asks, once its local data went back and it waits for a snapshot under a newer key', async () => {
    const world = await danaIn();
    const { invite, taylor, brisbane, ids } = world;
    // The API takes 60 requests a minute from one device (SHARING-37.1), and three rounds
    // of an approval and a removal are more than that for Taylor's phone. Time moves on
    // between the rounds, on the API and on the phones.
    const minutesOn = (minutes: number, ...phones: Phone[]) => {
      setApiTime(LATER + minutes * MINUTE);
      for (const phone of phones) setClock(phone, LATER + minutes * MINUTE);
    };
    // Dana's phone at key epoch 1.
    const copy = await copyOfData(world.dana);
    // Two rotations, and Dana's phone fetches each key: when it asks after epoch 2, the API
    // drops the box of epoch 2.
    await joins(invite, 'Evan', { memberId: ids.Casey });
    expect(await remove(world, ids.Casey)).toEqual({ outcome: 'removed' });
    await sync(taylor);
    await sync(world.dana);
    minutesOn(2, taylor, world.dana);
    await joins(await invitesAgain(world), 'Finn', { memberId: ids.Blake });
    expect(await remove(world, ids.Blake)).toEqual({ outcome: 'removed' });
    await sync(taylor);
    await sync(world.dana);
    expect(secureStoreEntry(world.dana, keyEntry(brisbane, 3))).toBeDefined();
    // Its local data goes back, and the key is rotated once more while it is away.
    const dana = await restoreData(world.dana, copy);
    minutesOn(3, taylor, dana);
    await joins(await invitesAgain(world), 'Gina');
    expect(await remove(world, (await memberIds(taylor)).Gina)).toEqual({
      outcome: 'removed',
    });
    await addExpense(taylor, { title: 'Lunch', ...STILL_MEMBERS });
    await sync(taylor);
    // 31 days on, the cleanup deletes what Dana's phone would download: it needs a snapshot,
    // and the one Taylor's phone uploads is under key epoch 4.
    const away = LATER + 31 * DAY;
    setApiTime(away);
    setClock(taylor, away);
    setClock(dana, away);
    await cleanUpAt(away);
    await sync(dana);
    expect(await waits(dana)).toBe(true);
    await sync(taylor);
    const from = mark();

    await sync(dana);

    expect(await keyQuestionsBy(dana, from)).toEqual(['?after=3']);
    expect(secureStoreEntry(dana, keyEntry(brisbane, 4))?.value).toBe(
      toHex(keyOf(taylor, brisbane, 4)),
    );
    expect(await waits(dana)).toBe(false);
    expect(await titles(dana)).toContain('Lunch');
  });

  test('[SHARING-278.2] asks for the boxes after the last one it saved when the API says there are more', async () => {
    const world = await evanRemoved();
    const { taylor, dana, brisbane, D, ids } = world;
    await joins(await invitesAgain(world), 'Finn', { memberId: ids.Blake });
    expect(await remove(world, ids.Blake)).toEqual({ outcome: 'removed' });
    await sync(taylor);
    // The first page is the box of key epoch 2 alone, as the API keeps it, with more to come.
    const [first] = await apiSql()<{ sender_key: Buffer; box: Buffer }[]>`
      SELECT sender_key, box FROM group_key_boxes
      WHERE group_id = ${brisbane} AND device_id = ${D} AND epoch = 2`;
    whenAnswered('GET', async () => undefined);
    answerNext('GET', 200, {
      keys: [
        {
          epoch: 2,
          senderKey: first.sender_key.toString('hex'),
          box: first.box.toString('hex'),
        },
      ],
      more: true,
    });
    const from = mark();

    await sync(dana);

    expect(await keyQuestionsBy(dana, from)).toEqual(['?after=1', '?after=2']);
    // The second question follows the first at once, with no sync between them.
    const sentLines = await lines(dana, from);
    const keys = sentLines.indexOf(`GET /groups/${brisbane}/keys`);
    expect(sentLines[keys + 1]).toBe(`GET /groups/${brisbane}/keys`);
    for (const epoch of [2, 3]) {
      expect(secureStoreEntry(dana, keyEntry(brisbane, epoch))?.value).toBe(
        toHex(keyOf(taylor, brisbane, epoch)),
      );
    }
  });

  test('[SHARING-278.2] [SHARING-286.1] syncs no more when its question for the keys gets no answer, and asks again at the next sync', async () => {
    const { taylor, dana, brisbane } = await evanRemoved();
    whenAnswered('GET', async () => undefined);
    noAnswerTo('GET');
    const from = mark();

    await sync(dana);

    expect(await lines(dana, from)).toEqual([
      `GET /groups/${brisbane}/events`,
      `GET /groups/${brisbane}/keys`,
    ]);
    expect(secureStoreEntry(dana, keyEntry(brisbane, 2))).toBeUndefined();

    const again = mark();
    await sync(dana);

    expect(await keyQuestionsBy(dana, again)).toEqual(['?after=1']);
    expect(secureStoreEntry(dana, keyEntry(brisbane, 2))?.value).toBe(
      toHex(keyOf(taylor, brisbane, 2)),
    );
  });
});

describe('SHARING-279.1', () => {
  /** Dana's sync gets its page from the API and, for its question for keys, these boxes from the test. */
  async function danaIsHanded(
    world: Awaited<ReturnType<typeof evanRemoved>>,
    keys: { epoch: number; senderKey: string; box: string }[],
  ) {
    whenAnswered('GET', async () => undefined);
    answerNext('GET', 200, { keys, more: false });
    await sync(world.dana);
  }

  test.each([
    ['another sender key', 'senderKey'],
    ['a salt from another key', 'salt'],
    ['the device ID of another phone', 'device'],
    ['one changed bit', 'bit'],
    ['an empty object', 'empty'],
    ['no key at all', 'none'],
    ['the key of another epoch', 'epoch'],
    ['a key that is no key', 'short'],
    ['two keys', 'two'],
  ] as const)(
    '[SHARING-279.1] saves no key from a box with %s, and asks again at the next sync',
    async (_, what) => {
      const world = await evanRemoved();
      const { taylor, dana, brisbane, D, A, key } = world;
      const newKey = toHex(keyOf(taylor, brisbane, 2));
      const right = { groupId: brisbane, device: D, epoch: 2, previous: key };
      const good = { keys: [{ epoch: 2, key: newKey }] };
      const content: Record<string, unknown> = {
        empty: {},
        none: { keys: [] },
        epoch: { keys: [{ epoch: 3, key: newKey }] },
        short: { keys: [{ epoch: 2, key: 'abc' }] },
        two: {
          keys: [
            { epoch: 2, key: newKey },
            { epoch: 3, key: newKey },
          ],
        },
      };
      let box = await rotationBox(
        taylor,
        dana,
        {
          ...right,
          ...(what === 'salt' ? { previous: randomBytes(32) } : {}),
          ...(what === 'device' ? { device: A } : {}),
        },
        content[what] ?? good,
      );
      if (what === 'bit') {
        const bytes = fromHex(box);
        bytes[bytes.length - 1] ^= 1;
        box = toHex(bytes);
      }
      const senderKey =
        what === 'senderKey'
          ? await boxKeyOf(world.evan)
          : await boxKeyOf(taylor);

      await danaIsHanded(world, [{ epoch: 2, senderKey, box }]);

      expect(secureStoreEntry(dana, keyEntry(brisbane, 2))).toBeUndefined();
      const from = mark();
      whenAnswered('GET', async () => undefined);
      answerNext('GET', 200, { keys: [], more: false });
      await sync(dana);
      expect(await keyQuestionsBy(dana, from)).toEqual(['?after=1']);
    },
  );

  test('[SHARING-279.1] saves no key from a box of an epoch that does not follow its own', async () => {
    const world = await evanRemoved();
    const { taylor, dana, brisbane, D, key } = world;
    const box = await rotationBox(
      taylor,
      dana,
      { groupId: brisbane, device: D, epoch: 3, previous: key },
      { keys: [{ epoch: 3, key: toHex(randomBytes(32)) }] },
    );

    await danaIsHanded(world, [
      { epoch: 3, senderKey: await boxKeyOf(taylor), box },
    ]);

    expect(secureStoreEntry(dana, keyEntry(brisbane, 3))).toBeUndefined();
    expect(secureStoreEntry(dana, keyEntry(brisbane, 2))).toBeUndefined();
  });

  test('[SHARING-279.1] saves neither key when the first of two boxes does not open: the second is sealed from the key it then lacks', async () => {
    const { taylor, dana, brisbane, D } = await evanRemoved();
    const senderKey = await boxKeyOf(taylor);
    const third = await rotationBox(
      taylor,
      dana,
      {
        groupId: brisbane,
        device: D,
        epoch: 3,
        previous: keyOf(taylor, brisbane, 2),
      },
      { keys: [{ epoch: 3, key: toHex(randomBytes(32)) }] },
    );
    whenAnswered('GET', async () => undefined);
    answerNext('GET', 200, {
      keys: [
        { epoch: 2, senderKey, box: randomBytes(120).toString('hex') },
        { epoch: 3, senderKey, box: third },
      ],
      more: false,
    });

    await sync(dana);

    expect(secureStoreEntry(dana, keyEntry(brisbane, 2))).toBeUndefined();
    expect(secureStoreEntry(dana, keyEntry(brisbane, 3))).toBeUndefined();
  });

  test('[SHARING-279.1] saves no key from a box in a format version it does not know, and waits for an update of the app', async () => {
    const world = await evanRemoved();
    const { taylor, dana, brisbane, D, key } = world;
    const waitsForUpdate = async () =>
      (
        await dana.database.all<{ waitsForUpdate: number }>(
          'SELECT waitsForUpdate FROM sync_groups WHERE groupId = ?',
          [brisbane],
        )
      )[0].waitsForUpdate;
    const bytes = fromHex(
      await rotationBox(
        taylor,
        dana,
        { groupId: brisbane, device: D, epoch: 2, previous: key },
        { keys: [{ epoch: 2, key: toHex(keyOf(taylor, brisbane, 2)) }] },
      ),
    );
    bytes[0] = 2;
    expect(await waitsForUpdate()).toBe(0);

    await danaIsHanded(world, [
      { epoch: 2, senderKey: await boxKeyOf(taylor), box: toHex(bytes) },
    ]);

    expect(secureStoreEntry(dana, keyEntry(brisbane, 2))).toBeUndefined();
    expect(await waitsForUpdate()).toBe(1);
  });
});

describe('SHARING-280.1', () => {
  test('[SHARING-280.1] saves no key that does not open the event the phone stopped at, and passes no event', async () => {
    const world = await evanRemoved();
    const { taylor, dana, brisbane, D, key } = world;
    const wrongKey = toHex(randomBytes(32));
    const box = await rotationBox(
      taylor,
      dana,
      { groupId: brisbane, device: D, epoch: 2, previous: key },
      { keys: [{ epoch: 2, key: wrongKey }] },
    );
    whenAnswered('GET', async () => undefined);
    answerNext('GET', 200, {
      keys: [{ epoch: 2, senderKey: await boxKeyOf(taylor), box }],
      more: false,
    });

    await sync(dana);

    expect(secureStoreEntry(dana, keyEntry(brisbane, 2))).toBeUndefined();
    expect(await refusals(dana)).toEqual([]);
    expect(namesOf((await ledgerOf(dana)).members)).toContain('Casey');

    // The right key, from the API's own box, lets the events in.
    await sync(dana);
    expect(namesOf((await ledgerOf(dana)).formerMembers)).toContain('Casey');
  });
});

describe('SHARING-281.1', () => {
  test('[SHARING-281.1] joins from the snapshot it was approved with, and fetches the newer key when its first sync stops', async () => {
    const world = await danaIn();
    const { invite, taylor, brisbane, ids } = world;
    const { phone: evan } = await joins(invite, 'Evan', {
      memberId: ids.Casey,
      join: false,
    });
    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });
    await sync(taylor);
    const from = mark();

    expect(
      await on(evan, () =>
        evan.sharing.askJoinResult(evan.database, invite.code),
      ),
    ).toMatchObject({ outcome: 'joined' });
    await sync(evan);

    expect(await keyQuestionsBy(evan, from)).toContain('?after=1');
    expect(secureStoreEntry(evan, keyEntry(brisbane, 2))?.value).toBe(
      toHex(keyOf(taylor, brisbane, 2)),
    );
    expect(namesOf((await ledgerOf(evan)).formerMembers)).toContain('Dana');
  });

  /**
   * Evan's phone was approved and has not joined. Dana is removed since, so Brisbane is at
   * key epoch 2. The test dates the snapshot the approval left a day before the approval.
   * 30 days after the approval the cleanup has deleted that snapshot, and Evan's phone is
   * still a member device (SYNC-152.1): it asks and is told there is none, and Taylor's
   * phone, which keeps up, uploads another, under key epoch 2. Evan's handover still holds
   * the key of epoch 1 alone.
   */
  async function approvedBeforeARotation() {
    const world = await danaIn();
    const { invite, taylor, ids } = world;
    const { phone: evan, device: E } = await joins(invite, 'Evan', {
      memberId: ids.Casey,
      join: false,
    });
    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });
    await sync(taylor);
    await apiSql()`
      UPDATE group_snapshots SET started_at_ms = started_at_ms - ${DAY}
      WHERE recipient = ${E}`;
    const away = LATER + 30 * DAY;
    setApiTime(away);
    setClock(taylor, away);
    setClock(evan, away);
    await cleanUpAt(away);
    expect(
      await on(evan, () =>
        evan.sharing.askJoinResult(evan.database, invite.code),
      ),
    ).toMatchObject({ outcome: 'approved' });
    await sync(taylor);
    return { ...world, evan };
  }

  test('[SHARING-281.1] fetches the key after the one in its handover when its snapshot is under a newer key epoch, then takes the snapshot in', async () => {
    const { invite, taylor, evan, brisbane } = await approvedBeforeARotation();
    const from = mark();

    expect(
      await on(evan, () =>
        evan.sharing.askJoinResult(evan.database, invite.code),
      ),
    ).toMatchObject({ outcome: 'joined' });

    const sent = await requestsOf(evan, from);
    const keys = sent.indexOf(`GET /groups/${brisbane}/keys?after=1`);
    expect(sent).toContain('ask');
    expect(keys).toBeGreaterThan(sent.indexOf('ask'));
    expect(sent.indexOf('get chunk 0')).toBeGreaterThan(keys);
    expect(secureStoreEntry(evan, keyEntry(brisbane, 2))?.value).toBe(
      toHex(keyOf(taylor, brisbane, 2)),
    );
    expect(namesOf((await ledgerOf(evan)).formerMembers)).toContain('Dana');
  });

  test('[SHARING-281.1] takes no snapshot in, and has not joined, when the API holds no box for it', async () => {
    const { invite, evan, brisbane } = await approvedBeforeARotation();
    // The question for the snapshot gets its answer; the one for the keys gets no box.
    whenAnswered('GET', async () =>
      answerNext('GET', 200, { keys: [], more: false }),
    );
    const from = mark();

    expect(
      await on(evan, () =>
        evan.sharing.askJoinResult(evan.database, invite.code),
      ),
    ).toMatchObject({ outcome: 'approved' });

    const sent = await requestsOf(evan, from);
    expect(sent).toContain(`GET /groups/${brisbane}/keys?after=1`);
    expect(sent.filter((line) => line.startsWith('get chunk'))).toEqual([]);
    expect(secureStoreEntry(evan, keyEntry(brisbane, 2))).toBeUndefined();
    expect(await hasGroup(evan)).toBe(false);
  });
});

/**
 * Evan's phone, approved at key epoch 1, has not joined, and Dana and then Fay have been
 * removed since: Brisbane is at key epoch 3, and the snapshot the API holds for Evan's phone
 * is under key epoch 2. The one the approval left is gone: the test dates it 31 days back,
 * and the cleanup takes it. The invite is revoked by then (SHARING-500.1).
 */
async function evanBehindTwoRotations() {
  const joined = await danaIn();
  const { invite, taylor, brisbane } = joined;
  await joins(invite, 'Fay');
  const ids = await memberIds(taylor);
  const world = { ...joined, ids };
  const { phone: evan, device: E } = await joins(invite, 'Evan', {
    memberId: ids.Casey,
    join: false,
  });
  expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });
  await sync(taylor);
  await apiSql()`
    UPDATE group_snapshots SET started_at_ms = started_at_ms - ${31 * DAY}
    WHERE recipient = ${E}`;
  await cleanUpAt(LATER);
  const ask = (phone: Phone) =>
    on(phone, () => phone.sharing.askJoinResult(phone.database, invite.code));
  // It is told that there is no snapshot, and Taylor's phone uploads the new one.
  expect(await ask(evan)).toMatchObject({ outcome: 'approved' });
  await sync(taylor);
  expect(await remove(world, ids.Fay)).toEqual({ outcome: 'removed' });
  await sync(taylor);

  /** The key epochs of the keys of Brisbane in the phone's secure store. */
  const epochsHeld = (phone: Phone) =>
    secureStoreEntries(phone)
      .filter((name) => name.startsWith(`group-key.${brisbane}.`))
      .map((name) => Number(name.split('.').at(-1)))
      .sort();
  /** Tries to join, and gets no answer for the snapshot's first chunk. */
  const triesInVain = async (phone: Phone) => {
    loseAnswerOn('GET', `/groups/${brisbane}/snapshots/`);
    expect(await ask(phone)).toEqual(NO_ANSWER);
    // No requirement says that a try leaves these. It shows that the try got as far as the
    // later keys: without them, the test that follows would pass whatever the app deletes.
    expect(epochsHeld(phone)).toEqual([1, 2, 3]);
  };
  return { ...world, evan, E, ask, epochsHeld, triesInVain };
}
const NO_ANSWER = { outcome: 'approved', reason: 'no-answer' };

describe('SHARING-282.1', () => {
  test('[SHARING-282.1] takes a request that was approved for declined once another phone took its member over, under the same invite, and keeps none of its keys', async () => {
    const world = await danaIn();
    const { invite, brisbane, ids } = world;
    const { phone: evan } = await joins(invite, 'Evan', {
      memberId: ids.Casey,
      join: false,
    });
    // Its first try opens the box and stops at the snapshot.
    answerNext('GET', 500, '');
    expect(
      await on(evan, () =>
        evan.sharing.askJoinResult(evan.database, invite.code),
      ),
    ).toMatchObject({ outcome: 'approved' });
    expect(secureStoreEntry(evan, keyEntry(brisbane, 1))).toBeDefined();
    await isTakenOver(world, ids.Casey);

    expect(
      await on(evan, () =>
        evan.sharing.askJoinResult(evan.database, invite.code),
      ),
    ).toEqual({ outcome: 'declined' });

    expect(secureStoreEntry(evan, keyEntry(brisbane, 1))).toBeUndefined();
    expect(await hasGroup(evan)).toBe(false);
  });

  test('[SHARING-282.1] keeps no key of a later epoch either, which the first of two unfinished tries had fetched', async () => {
    const { evan, invite, ask, epochsHeld, triesInVain } =
      await evanBehindTwoRotations();
    await triesInVain(evan);
    await triesInVain(evan);

    answerOn('GET', `/invites/${invite.code}/request`, 200, { state: 'none' });
    expect(await ask(evan)).toEqual({ outcome: 'declined' });

    expect(epochsHeld(evan)).toEqual([]);
  });
});

describe('SHARING-214.1', () => {
  test('[SHARING-214.1] keeps no key of a later epoch that an earlier try had fetched, once the invite is gone, though the last try, in a new run of the app, got no answer about the snapshot', async () => {
    const world = await evanBehindTwoRotations();
    const { ids, ask, epochsHeld, triesInVain } = world;
    await triesInVain(world.evan);
    const evan = await restart(world.evan);
    // The question whether there is a snapshot.
    noAnswerTo('GET');
    expect(await ask(evan)).toEqual(NO_ANSWER);

    expect(await remove(world, ids.Casey)).toEqual({ outcome: 'removed' });
    expect(await ask(evan)).toEqual({ outcome: 'invalid' });

    expect(epochsHeld(evan)).toEqual([]);
  });
});

describe('SHARING-321.1', () => {
  /** An invite to Tokyo, another group of Taylor's. */
  async function toTokyo({ taylor, invite }: Joined): Promise<Inviting> {
    await taylor.groups.createGroup(taylor.database, 'Tokyo', taylor.identity);
    const [tokyo] = (await taylor.groups.listGroups(taylor.database)).filter(
      ({ name }) => name === 'Tokyo',
    );
    const other = await on(taylor, () =>
      taylor.sharing.prepareInvite(taylor.database, tokyo.id),
    );
    if (typeof other === 'string') throw new Error(`No invite: ${other}`);
    return { ...invite, ...other };
  }

  test('[SHARING-321.1] deletes the keys of later epochs too, which an unfinished join of the old identity had fetched, before it sends a request as a new one', async () => {
    const world = await evanBehindTwoRotations();
    const { invite, evan, E, epochsHeld, triesInVain } = world;
    await triesInVain(evan);
    await triesInVain(evan);
    await loseSeed(evan);

    expect(await asks(evan, await toTokyo(world))).not.toBe(E);

    expect(epochsHeld(evan)).toEqual([]);
    expect(secureStoreEntries(evan)).not.toContain(`join-keys.${invite.code}`);
  });

  test('[SHARING-321.1] sends no request as a new identity while the key of the latest epoch cannot be deleted, and leaves no key once it can', async () => {
    const world = await evanBehindTwoRotations();
    const { brisbane, evan, epochsHeld, triesInVain } = world;
    await triesInVain(evan);
    await triesInVain(evan);
    await loseSeed(evan);
    const tokyo = await toTokyo(world);
    failSecureStoreDeletes(evan, keyEntry(brisbane, 3));

    await expect(asks(evan, tokyo)).rejects.toThrow('The request was not sent');
    failSecureStoreDeletes(evan, null);
    await asks(evan, tokyo);

    expect(epochsHeld(evan)).toEqual([]);
  });
});

describe('SHARING-284.1', () => {
  test('[SHARING-284.1] revokes the invite the removed phone knows, writes its deletion, and makes a new one when asked', async () => {
    const world = await danaIn();
    const { invite, taylor, brisbane, ids } = world;
    const from = mark();

    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });
    await sync(taylor);

    expect(await lines(taylor, from)).toContain(
      `DELETE /groups/${brisbane}/invites/${invite.code}`,
    );
    expect(
      (await sendAs(taylor, 'GET', `/invites/${invite.code}`)).status,
    ).toBe(404);
    expect(await unsent(taylor)).toEqual([]);

    const again = await on(taylor, () =>
      taylor.sharing.prepareInvite(taylor.database, brisbane),
    );
    expect(again).toMatchObject({ code: expect.any(String) });
    expect((again as { code: string }).code).not.toBe(invite.code);
    const later = mark();
    await sync(taylor);
    await sync(taylor);
    expect(
      (await lines(taylor, later)).filter((line) => line.startsWith('DELETE ')),
    ).toEqual([]);
  });

  test('[SHARING-284.1] revokes the invite it holds once it has applied a removal by another phone, and deletes it though that phone revoked it first', async () => {
    const world = await danaIn();
    const { invite, taylor, dana, brisbane, ids } = world;
    await joins(invite, 'Evan', { memberId: ids.Casey });
    await sync(dana);
    const revocation = `/groups/${brisbane}/invites/${invite.code}`;
    // Dana's phone removes Evan's, and the invite is revoked on the API before Taylor's
    // phone syncs. No event about the invite has reached that phone: it holds it still.
    expect(
      await on(dana, () =>
        dana.sharing.removeMemberDevices(dana.database, brisbane, ids.Casey),
      ),
    ).toEqual({ outcome: 'removed' });
    expect((await sendAs(dana, 'DELETE', revocation)).status).toBe(200);
    const from = mark();
    const revocations = async () =>
      (await sentBy(taylor, from))
        .filter(
          ({ method, path }) => method === 'DELETE' && path === revocation,
        )
        .map(({ status }) => status);

    await sync(taylor);

    // The API answers that it is revoked, as for any invite that is valid no more (SHARING-82.1).
    expect(await revocations()).toEqual([200]);
    expect(await unsent(taylor)).toMatchObject([
      { content: { type: 'invite', id: invite.code, deleted: true } },
    ]);
    // The deletion goes up, and the phone asks to revoke no invite it holds no more.
    await sync(taylor);
    await sync(taylor);
    expect(await unsent(taylor)).toEqual([]);
    expect(await revocations()).toEqual([200]);
  });

  test('[SHARING-284.1] leaves no request to approve under the invite it revokes: an approval after a phone has left fails while the phone rotates and revokes, and the next one finds the request answered', async () => {
    const { invite, taylor, dana, brisbane } = await danaIn();
    const evan = await phoneOf('Evan', invite);
    const E = await asks(evan, invite);
    const request = await listedFor(invite, E);
    expect(await leave(dana, brisbane)).toEqual({ outcome: 'left' });
    const from = mark();
    const approve = () =>
      on(taylor, () =>
        taylor.sharing.approveJoinRequest(taylor.database, brisbane, request),
      );

    // The sync before the approval is refused: the group needs a rotation (SHARING-200.2).
    expect(await approve()).toEqual({ outcome: 'failed' });

    const sentLines = await lines(taylor, from);
    const rotation = sentLines.indexOf(`POST /groups/${brisbane}/rotation`);
    expect(sentLines[0]).toBe(`GET /groups/${brisbane}/events`);
    expect(rotation).toBeGreaterThan(0);
    expect(
      sentLines.indexOf(`DELETE /groups/${brisbane}/invites/${invite.code}`),
    ).toBeGreaterThan(rotation);
    expect(await requestOnApi(invite.code, E)).toBeUndefined();

    expect(await approve()).toEqual({ outcome: 'answered' });
    expect(await approvalsBy(taylor, from)).toEqual([]);
    expect(await isMemberDevice(brisbane, E)).toBe(false);
  });

  test('[SHARING-284.1] keeps the invite, with no deletion written, when the API does not answer that it is revoked, and asks again after the next sync', async () => {
    const world = await danaIn();
    const { invite, taylor, brisbane, ids } = world;
    const invitesHeld = async () =>
      (
        await taylor.database.all<{ id: string }>(
          'SELECT id FROM group_invites WHERE groupId = ?',
          [brisbane],
        )
      ).map(({ id }) => id);
    answerNext('DELETE', 500, '');

    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });

    expect(await invitesHeld()).toEqual([invite.code]);
    expect(await unsent(taylor)).toEqual([]);

    const from = mark();
    await sync(taylor);
    await sync(taylor);

    expect(await lines(taylor, from)).toContain(
      `DELETE /groups/${brisbane}/invites/${invite.code}`,
    );
    expect(await invitesHeld()).toEqual([]);
    expect(
      (await sendAs(taylor, 'GET', `/invites/${invite.code}`)).status,
    ).toBe(404);
  });

  test('[SHARING-284.1] [SHARING-109.3] keeps the invite, with no deletion written, when neither its revocation nor its card gets an answer, and asks again after the next sync', async () => {
    const world = await danaIn();
    const { invite, taylor, brisbane, ids } = world;
    const invitesHeld = async () =>
      (
        await taylor.database.all<{ id: string }>(
          'SELECT id FROM group_invites WHERE groupId = ?',
          [brisbane],
        )
      ).map(({ id }) => id);
    /** The cards sent since `from`, once the first is answered, or is sent if none will be. */
    const cardsSince = async (from: number, answered: boolean) => {
      const cards = async () =>
        (await sentBy(taylor, from)).filter(({ method }) => method === 'PUT');
      for (let turns = 0; turns < 5_000; turns += 1) {
        const [first] = await cards();
        if (first && (first.status !== undefined || !answered)) break;
        await new Promise((resolve) => setImmediate(resolve));
      }
      return (await cards()).map(({ status, reached }) => ({
        status,
        reached,
      }));
    };
    // In the app the card has followed Dana's phone, so the removal changes it (SHARING-109.3).
    const joined = mark();
    taylor.cards.refreshInviteCard(taylor.database, brisbane);
    expect(await cardsSince(joined, true)).toEqual([
      { status: 200, reached: true },
    ]);
    noAnswerTo('DELETE');
    noAnswerTo('PUT');
    const removing = mark();
    const stop = taylor.cards.watchInviteCards(taylor.database);

    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });

    expect(await cardsSince(removing, false)).toEqual([
      { status: undefined, reached: false },
    ]);
    stop();
    expect(await invitesHeld()).toEqual([invite.code]);
    expect(await unsent(taylor)).toEqual([]);

    const from = mark();
    await sync(taylor);
    await sync(taylor);

    expect(await lines(taylor, from)).toContain(
      `DELETE /groups/${brisbane}/invites/${invite.code}`,
    );
    expect(await invitesHeld()).toEqual([]);
    expect(
      (await sendAs(taylor, 'GET', `/invites/${invite.code}`)).status,
    ).toBe(404);
  });
});

describe('SHARING-500.1', () => {
  /** Dana's phone is in, and the invite it came through has expired: Brisbane has none. */
  async function danaInWithNoInvite() {
    const world = await danaIn();
    const now = NOW + 7 * DAY + MINUTE;
    setApiTime(now);
    setClock(world.taylor, now);
    setClock(world.dana, now);
    return { ...world, now };
  }

  const invites = (phone: Phone, brisbane: string) =>
    on(phone, () => phone.sharing.prepareInvite(phone.database, brisbane));
  /** The codes of the invites `phone` has asked the API to create since `from`, each with the answer it got. */
  const createdBy = async (phone: Phone, from: number) =>
    (await sentBy(phone, from))
      .filter(({ method }) => method === 'PUT')
      .map(({ path, status }) => ({ code: path.split('/').at(-1)!, status }));
  /** What the API answers a phone that reads the invite `code`: the card, or why not. */
  const reads = (phone: Phone, code: string) =>
    sendAs(phone, 'GET', `/invites/${code}`);
  const NO_INVITE = { status: 404, body: { error: 'no-invite' } };

  /** `phone` creates an invite, and the API's answer is lost: nobody has its link. Resolves with its code. */
  async function createsWithNoAnswer(phone: Phone, brisbane: string) {
    const from = mark();
    loseAnswerOn('PUT', `/groups/${brisbane}/invites/`);
    expect(await invites(phone, brisbane)).toBe('offline');
    const [{ code }] = await createdBy(phone, from);
    expect((await reads(phone, code)).status).toBe(200);
    return code;
  }

  test.each<[string, (world: Joined) => Promise<void>]>([
    [
      'is removed',
      async (world) =>
        expect(await remove(world, world.ids.Dana)).toEqual({
          outcome: 'removed',
        }),
    ],
    [
      'leaves',
      async ({ taylor, dana, brisbane }) => {
        expect(await leave(dana, brisbane)).toEqual({ outcome: 'left' });
        await sync(taylor);
      },
    ],
  ])(
    '[SHARING-500.1] once the phone whose invite nobody else knows of %s, another makes one at once, whose link works and goes on working, and the old code reads nothing',
    async (_, goes) => {
      const world = await danaInWithNoInvite();
      const { taylor, dana, brisbane } = world;
      const code = await createsWithNoAnswer(dana, brisbane);
      expect(await invites(taylor, brisbane)).toBe('exists');

      await goes(world);
      const made = await invites(taylor, brisbane);

      expect(made).not.toBe('exists');
      if (typeof made === 'string') throw new Error(`No invite: ${made}`);
      expect(made.code).not.toBe(code);
      expect(await reads(dana, code)).toEqual(NO_INVITE);
      await sync(taylor);
      await sync(taylor);
      expect((await reads(taylor, made.code)).status).toBe(200);
      expect(await invites(taylor, brisbane)).toMatchObject(made);
    },
  );

  test('[SHARING-500.1] [SHARING-106.4] a phone whose own invite got no answer makes another with a new code, once a third phone has left', async () => {
    const world = await danaIn();
    const { invite, taylor, dana, brisbane, ids } = world;
    const { phone: evan } = await joins(invite, 'Evan', {
      memberId: ids.Casey,
    });
    const now = NOW + 7 * DAY + MINUTE;
    setApiTime(now);
    for (const phone of [taylor, dana, evan]) setClock(phone, now);
    const code = await createsWithNoAnswer(dana, brisbane);
    expect(await leave(evan, brisbane)).toEqual({ outcome: 'left' });
    const from = mark();

    const made = await invites(dana, brisbane);

    if (typeof made === 'string') throw new Error(`No invite: ${made}`);
    expect(await createdBy(dana, from)).toEqual([
      { code, status: 404 },
      { code: made.code, status: 200 },
    ]);
    expect((await reads(taylor, made.code)).status).toBe(200);
  });

  /** The invites of Brisbane that `phone` holds and that are valid at `now`. */
  const held = async (phone: Phone, brisbane: string, now: number) =>
    (
      await phone.database.all<{ id: string }>(
        'SELECT id FROM group_invites WHERE groupId = ? AND expiresAtMs > ?',
        [brisbane, now],
      )
    ).map(({ id }) => id);

  /** `phone` syncs with the app open: it sends its invite's card when that is due (SHARING-109.3). */
  async function syncsInTheApp(phone: Phone, brisbane: string, now: number) {
    const stop = phone.cards.watchInviteCards(phone.database);
    await sync(phone);
    for (
      let turns = 0;
      turns < 5_000 && (await held(phone, brisbane, now)).length;
      turns += 1
    )
      await new Promise((resolve) => setImmediate(resolve));
    stop();
  }

  test('[SHARING-500.1] [SHARING-505.1] deletes an invite stamped later than the removal that revoked it, on the phone that made it and on the others', async () => {
    const world = await danaIn();
    const { invite, taylor, dana, brisbane, ids } = world;
    const { phone: casey } = await joins(invite, 'Casey', {
      memberId: ids.Casey,
    });
    const now = NOW + 7 * DAY + MINUTE;
    setApiTime(now);
    for (const phone of [taylor, dana]) setClock(phone, now);
    // Casey's phone is 2 minutes ahead, which the API lets pass (SHARING-34.2).
    setClock(casey, now + 2 * MINUTE);
    const made = await invites(casey, brisbane);
    if (typeof made === 'string') throw new Error(`No invite: ${made}`);
    setApiTime(now + MINUTE);
    setClock(taylor, now + MINUTE);
    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });
    expect(await reads(taylor, made.code)).toEqual(NO_INVITE);
    setClock(casey, now + 3 * MINUTE);

    await syncsInTheApp(casey, brisbane, now);

    expect(await held(casey, brisbane, now)).toEqual([]);
    await sync(casey);
    await sync(taylor);
    expect(await held(taylor, brisbane, now)).toEqual([]);
    const again = await invites(taylor, brisbane);
    if (typeof again === 'string') throw new Error(`No invite: ${again}`);
    expect(again.code).not.toBe(made.code);
    expect((await reads(casey, again.code)).status).toBe(200);
  });

  test('[SHARING-505.1] [SHARING-109.3] deletes an invite stamped later than the leaving of its member’s other phone, though the card is the same as before', async () => {
    const world = await danaIn();
    const { invite, taylor, dana, brisbane, key, ids } = world;
    // Another phone's event has Dana's second phone represent Dana too: it joined as Casey.
    const { phone: second, device: S } = await joins(invite, 'Second', {
      memberId: ids.Casey,
    });
    const now = NOW + 7 * DAY + MINUTE;
    setApiTime(now);
    for (const phone of [taylor, dana, second]) setClock(phone, now);
    await uploadAs(
      taylor,
      key,
      [
        {
          version: 1,
          stamp: await stampOf(taylor, now),
          type: 'device',
          id: S,
          units: {
            member: {
              value: {
                memberId: ids.Dana,
                userId: dana.identity.userId,
                boxKey: await boxKeyOf(second),
              },
            },
          },
        },
      ],
      { groupId: brisbane },
    );
    for (const phone of [taylor, dana, second]) await sync(phone);
    // Dana's first phone is 2 minutes ahead, which the API lets pass (SHARING-34.2).
    setClock(dana, now + 2 * MINUTE);
    const made = await invites(dana, brisbane);
    if (typeof made === 'string') throw new Error(`No invite: ${made}`);
    setApiTime(now + MINUTE);
    for (const phone of [taylor, second]) setClock(phone, now + MINUTE);
    expect(await leave(second, brisbane)).toEqual({ outcome: 'left' });
    await sync(taylor);
    expect(await reads(taylor, made.code)).toEqual(NO_INVITE);
    setClock(dana, now + 3 * MINUTE);
    const from = mark();

    await syncsInTheApp(dana, brisbane, now);

    expect(await held(dana, brisbane, now)).toEqual([]);
    expect(await createdBy(dana, from)).toEqual([
      { code: made.code, status: 404 },
    ]);
    await sync(dana);
    await sync(taylor);
    expect(await held(taylor, brisbane, now)).toEqual([]);
    const again = await invites(taylor, brisbane);
    if (typeof again === 'string') throw new Error(`No invite: ${again}`);
    expect(again.code).not.toBe(made.code);
    expect((await reads(dana, again.code)).status).toBe(200);
  });
});

describe('SHARING-285.1', () => {
  test('[SHARING-285.1] sends the keys and the member that left only as ciphertext', async () => {
    const world = await danaIn();
    const { taylor, dana, brisbane, key, ids } = world;
    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });
    await sync(taylor);
    const newKey = keyOf(taylor, brisbane, 2);
    const secrets = [
      toHex(key),
      toHex(newKey),
      toHex(deriveKey({ secret: key, purpose: ROTATION })),
      ids.Dana,
      'Dana',
      dana.identity.userId,
    ];

    for (const request of await sentBy(taylor)) {
      for (const text of secrets) {
        expect(requestHolds(request, text)).toBe(false);
      }
    }
  });
});

describe('SYNC-300.1', () => {
  test('[SYNC-300.1] makes the ledger a read-only copy on a phone that was removed, at its next sync', async () => {
    const world = await danaIn();
    const { dana, brisbane, ids } = world;
    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });
    expect(await copyOn(dana, brisbane)).toBeUndefined();

    await sync(dana);

    expect(await copyOn(dana, brisbane)).toEqual({
      reason: 'not-a-member',
      unsent: 0,
    });
    expect(await hasGroup(dana)).toBe(true);
  });

  test('[SYNC-300.1] is no copy after an answer that is not that refusal', async () => {
    const world = await danaIn();
    const { dana, brisbane } = world;

    for (const [status, body] of [
      [403, { error: 'something-else' }],
      [404, { error: 'not-a-member' }],
      [500, ''],
    ] as const) {
      answerNext('GET', status, body);
      await sync(dana);
      expect(await copyOn(dana, brisbane)).toBeUndefined();
    }
  });
});

describe('SYNC-302.1', () => {
  test('[SYNC-302.1] keeps what a removed phone had not uploaded, deletes its keys, and sends nothing more for the group', async () => {
    const world = await danaIn();
    const { dana, brisbane, ids } = world;
    goOffline();
    await addExpense(dana, { title: 'Taxi' });
    const waiting = await unsent(dana);
    expect(waiting).toHaveLength(1);
    goOnline();
    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });
    expect(secureStoreEntry(dana, keyEntry(brisbane, 1))).toBeDefined();

    await sync(dana);

    expect(await copyOn(dana, brisbane)).toEqual({
      reason: 'not-a-member',
      unsent: 1,
    });
    expect(await unsent(dana)).toEqual(waiting);
    expect(await titles(dana)).toContain('Taxi');
    expect(secureStoreEntry(dana, keyEntry(brisbane, 1))).toBeUndefined();

    const from = mark();
    await sync(dana);
    await sync(dana);
    expect(await lines(dana, from)).toEqual([]);
  });

  test('[SYNC-302.1] keeps a key the secure store cannot delete, deletes the other keys, and is a read-only copy all the same', async () => {
    const world = await evanRemoved();
    const { dana, brisbane, ids } = world;
    // Dana's phone takes the key of key epoch 2: it holds keys 1 and 2, at key epoch 2.
    await sync(dana);
    expect(secureStoreEntry(dana, keyEntry(brisbane, 2))).toBeDefined();
    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });
    failSecureStoreDeletes(dana, keyEntry(brisbane, 1));

    expect(await trySync(dana)).toBeUndefined();

    expect(await copyOn(dana, brisbane)).toMatchObject({
      reason: 'not-a-member',
    });
    expect(secureStoreEntry(dana, keyEntry(brisbane, 1))).toBeDefined();
    expect(secureStoreEntry(dana, keyEntry(brisbane, 2))).toBeUndefined();
  });
});

describe('SYNC-301.1', () => {
  test('[SYNC-301.1] makes the ledger a read-only copy on a phone whose seed is gone, with no request sent', async () => {
    const world = await danaIn();
    const { dana, brisbane } = world;
    await loseSeed(dana);
    const from = mark();

    await sync(dana);

    expect(await copyOn(dana, brisbane)).toMatchObject({ reason: 'lapsed' });
    expect(await lines(dana, from)).toEqual([]);
  });
});

describe('SYNC-304.1', () => {
  test('[SYNC-304.1] does not apply an event under a key epoch lower than one it has received, records it, and applies what follows', async () => {
    const { a, b, brisbane, key, B } = await twoPhones();
    const key2 = new Uint8Array(randomBytes(32));
    const stamp = (seconds: number) => ({
      ms: NOW + seconds * 1_000,
      counter: 0,
      device: B,
    });
    await uploadAs(b, key, [await created(b, 'Lunch', stamp(1))]);
    await setEpoch(brisbane, 2);
    await saveKey(a, brisbane, 2, key2);
    await uploadAs(b, key2, [await created(b, 'Taxi', stamp(2))], { epoch: 2 });
    // The highest epoch has to last from one sync to the next.
    await sync(a);
    // The API takes no upload under an old epoch; the test puts one in as it could not.
    await setEpoch(brisbane, 1);
    const [coffee] = await uploadAs(b, key, [
      await created(b, 'Coffee', stamp(3)),
    ]);
    await setEpoch(brisbane, 2);
    await uploadAs(b, key2, [await created(b, 'Supper', stamp(4))], {
      epoch: 2,
    });

    await sync(a);

    expect(await titles(a)).toEqual(['Lunch', 'Supper', 'Taxi']);
    expect(await refusals(a)).toMatchObject([
      {
        id: coffee,
        device: B,
        groupId: brisbane,
        reason: 'epoch',
        content: null,
      },
    ]);
  });

  test('[SYNC-304.1] keeps such an event out of the changes not applied though the phone itself uploaded it', async () => {
    const { a, brisbane, key, A } = await twoPhones();
    const key2 = new Uint8Array(randomBytes(32));
    const stamp = (seconds: number) => ({
      ms: NOW + seconds * 1_000,
      counter: 0,
      device: A,
    });
    await setEpoch(brisbane, 2);
    await saveKey(a, brisbane, 2, key2);
    await uploadAs(a, key2, [await created(a, 'Taxi', stamp(1))], { epoch: 2 });
    // The API takes no upload under an old epoch; the test puts one in as it could not.
    await setEpoch(brisbane, 1);
    const [coffee] = await uploadAs(a, key, [
      await created(a, 'Coffee', stamp(2)),
    ]);
    await setEpoch(brisbane, 2);

    await sync(a);

    expect(await titles(a)).toEqual(['Taxi']);
    expect(await refusals(a)).toMatchObject([
      { id: coffee, device: A, reason: 'epoch', content: null },
    ]);
    expect(await a.sync.listUnappliedChanges(a.database)).toEqual([]);
  });
});

// Coming back (ADR-0042)

/**
 * Dana's phone was removed and holds a read-only copy; meanwhile Taylor's phone added
 * Lunch. Dana's phone asks to join again under its own name, as a new member, and Taylor's
 * phone approves it by adding Dana back. `from` marks the requests before the approval.
 */
async function danaIsApprovedAgain() {
  const world = await danaIn();
  const { taylor, dana, D, brisbane, ids } = world;
  expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });
  await sync(taylor);
  await sync(dana);
  await addExpense(taylor, { title: 'Lunch' });
  await sync(taylor);
  const invite = await invitesAgain(world);
  // Join Group finds the copy from the invite's card and hands it over (SHARING-226.5).
  await asks(dana, invite, { copyGroupId: brisbane });
  const request = await listedFor(invite, D);
  const from = mark();
  expect(
    await on(taylor, () =>
      taylor.sharing.approveJoinRequest(
        taylor.database,
        brisbane,
        request,
        ids.Dana,
      ),
    ),
  ).toEqual({ outcome: 'approved' });
  return { ...world, invite, from };
}

describe('SHARING-196.2', () => {
  test('[SHARING-196.2] [SHARING-288.1] an approval that adds a former member back carries the change to his record and the roster entry that names him, and no new member', async () => {
    const { taylor, A, D, brisbane, ids, from } = await danaIsApprovedAgain();

    const [approval] = await approvalsBy(taylor, from);

    expect(approval.epoch).toBe(2);
    const key = keyOf(taylor, brisbane, 2);
    const sent = approval.events.map(({ id, content }) => {
      const plaintext = opened(
        key,
        { groupId: brisbane, eventId: id, deviceId: A, epoch: 2 },
        fromHex(content),
      );
      if (!plaintext) throw new Error('An event of the approval does not open');
      return JSON.parse(Buffer.from(plaintext).toString('utf8')) as {
        type: string;
        id: string;
        units: Record<string, { value: unknown; base?: unknown }>;
      };
    });
    expect(sent.map(({ type, id }) => [type, id])).toEqual([
      ['member', ids.Dana],
      ['device', D],
    ]);
    expect(sent[0].units).toEqual({
      removed: { value: false, base: expect.objectContaining({ device: A }) },
    });
    expect(sent[1].units.member.value).toMatchObject({ memberId: ids.Dana });
  });
});

describe('SHARING-289.6', () => {
  test('[SHARING-289.6] [SHARING-219.2] a removed phone that is approved again takes the snapshot in place of its copy, and is the member it was', async () => {
    const { taylor, dana, brisbane, ids, invite } = await danaIsApprovedAgain();

    expect(
      await on(dana, () =>
        dana.sharing.askJoinResult(dana.database, invite.code),
      ),
    ).toMatchObject({ outcome: 'joined' });
    await sync(dana);
    await sync(taylor);

    expect(await copyOn(dana, brisbane)).toBeUndefined();
    expect(await titles(dana)).toContain('Lunch');
    const ledger = await ledgerOf(dana);
    expect(namesOf(ledger.members).sort()).toEqual([
      'Blake',
      'Casey',
      'Dana',
      'Taylor',
    ]);
    expect(ledger.members.find(({ name }) => name === 'Dana')?.id).toBe(
      ids.Dana,
    );
    expect(namesOf(ledger.formerMembers)).not.toContain('Dana');
    expect(namesOf((await ledgerOf(taylor)).members).sort()).toEqual(
      namesOf(ledger.members).sort(),
    );
    // What the phone adds from now on reaches the group.
    await addExpense(dana, { title: 'Taxi' });
    await sync(dana);
    await sync(taylor);
    expect(await titles(taylor)).toContain('Taxi');
  });

  test('[SHARING-289.6] [SYNC-411.4] [SYNC-300.1] a phone removed before it knew keeps a store only it holds: the sync that learns of the removal writes no event for it, the copy counts nothing unsent, and once the phone is approved again the store reaches the group', async () => {
    const world = await danaIn();
    const { taylor, dana, D, brisbane, ids } = world;
    await addExpense(taylor, { title: 'Dinner' });
    await sync(taylor);
    await sync(dana);
    const dinner = async (phone: Phone) => {
      const expenses = await phone.expenses.listExpenses(
        phone.database,
        brisbane,
      );
      return expenses.find((expense) => expense.title === 'Dinner')!;
    };
    // As the app that did not sync stores left a store Dana's phone chose: in the
    // expense's row, with the stamp of that save.
    await dana.database.run(
      'UPDATE expenses SET storeName = ?, storeStamp = ? WHERE id = ?',
      [
        'Night market stall',
        JSON.stringify({ ms: LATER, counter: 7, device: D }),
        (await dinner(dana)).id,
      ],
    );
    const stall = {
      name: 'Night market stall',
      address: null,
      latitude: null,
      longitude: null,
    };
    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });
    await sync(taylor);

    // Dana's phone learns of the removal from its next sync.
    await sync(dana);

    expect(await copyOn(dana, brisbane)).toEqual({
      reason: 'not-a-member',
      unsent: 0,
    });
    expect((await dinner(dana)).store).toEqual(stall);

    const invite = await invitesAgain(world);
    await asks(dana, invite, { copyGroupId: brisbane });
    const request = await listedFor(invite, D);
    expect(
      await on(taylor, () =>
        taylor.sharing.approveJoinRequest(
          taylor.database,
          brisbane,
          request,
          ids.Dana,
        ),
      ),
    ).toEqual({ outcome: 'approved' });
    expect(
      await on(dana, () =>
        dana.sharing.askJoinResult(dana.database, invite.code),
      ),
    ).toMatchObject({ outcome: 'joined' });
    await sync(dana);
    await sync(taylor);

    expect((await dinner(dana)).store).toEqual(stall);
    expect((await dinner(taylor)).store).toEqual(stall);
    expect(await unsent(dana)).toEqual([]);
    expect(await refusals(taylor)).toEqual([]);
  });

  /** Taylor's phone removes Dana's, which learns of it from its next sync and holds a read-only copy. */
  async function danaRemoved(world: Joined) {
    expect(await remove(world, world.ids.Dana)).toEqual({ outcome: 'removed' });
    await sync(world.taylor);
    await sync(world.dana);
    expect(await copyOn(world.dana, world.brisbane)).toMatchObject({
      reason: 'not-a-member',
    });
  }

  /** Dana's phone asks again with its copy, Taylor's approves Dana, and the snapshot replaces the copy. */
  async function danaRejoins(world: Joined) {
    const { taylor, dana, D, brisbane, ids } = world;
    const invite = await invitesAgain(world);
    await asks(dana, invite, { copyGroupId: brisbane });
    const request = await listedFor(invite, D);
    expect(
      await on(taylor, () =>
        taylor.sharing.approveJoinRequest(
          taylor.database,
          brisbane,
          request,
          ids.Dana,
        ),
      ),
    ).toEqual({ outcome: 'approved' });
    expect(
      await on(dana, () =>
        dana.sharing.askJoinResult(dana.database, invite.code),
      ),
    ).toMatchObject({ outcome: 'joined' });
  }

  test('[SHARING-289.6] [LEDGER-354.4] [SYNC-427.3] a phone approved again keeps a repayment of its copy that the snapshot holds only partly: it takes the units the snapshot holds, sends those it lacks, and both phones end with the same repayment', async () => {
    const world = await danaIn();
    const { taylor, dana, ids, key } = world;
    await repay(dana, 'Dana', 'Taylor', 2000);
    const [{ id }] = await repaymentsOf(dana);
    await asRecordedBeforeSync(dana, id);
    // The API holds the repayment's money alone, 25.00, as Dana's phone sent it before
    // a sync that was cut short: its date and whether it is in the trash never left.
    await uploadAs(dana, key, [
      {
        version: 1,
        stamp: await stampOf(dana, LATER, 1),
        type: 'repayment',
        id,
        units: {
          money: {
            value: {
              amountMinor: 2500,
              currency: 'USD',
              payer: ids.Dana,
              receiver: ids.Taylor,
            },
          },
        },
      },
    ]);
    await sync(taylor);
    expect(await repaymentsOf(taylor)).toEqual([]);
    await danaRemoved(world);

    await danaRejoins(world);

    const kept = expect.objectContaining({
      id,
      date: '2026-10-30',
      amountMinor: 2500,
      currency: 'USD',
      payer: ids.Dana,
      receiver: ids.Taylor,
      trashed: false,
    });
    expect(await repaymentsOf(dana)).toEqual([kept]);
    await sync(dana);
    await sync(taylor);
    await sync(dana);
    expect(await syncedRepaymentsOf(taylor)).toEqual([kept]);
    expect(await syncedRepaymentsOf(dana)).toEqual(
      await syncedRepaymentsOf(taylor),
    );
    expect(await netsOf(dana)).toEqual(await netsOf(taylor));
    expect(await unsent(dana)).toEqual([]);
    expect(await refusals(taylor)).toEqual([]);
  });

  test('[SHARING-289.6] [LEDGER-354.4] [SYNC-427.3] a phone approved again keeps no repayment of its copy that the snapshot holds as deleted for good, and sends nothing for it', async () => {
    const world = await danaIn();
    const { taylor, dana, D, brisbane, key } = world;
    await repay(dana, 'Dana', 'Taylor', 2000);
    const [{ id }] = await repaymentsOf(dana);
    await sync(dana);
    await sync(taylor);
    expect(await repaymentsOf(taylor)).toHaveLength(1);
    // A build that deletes repayments for good, on Taylor's phone (the app does not, ADR-0058).
    await uploadAs(taylor, key, [
      {
        version: 1,
        stamp: await stampOf(taylor, LATER, 900),
        type: 'repayment',
        id,
        deleted: true,
      },
    ]);
    await sync(taylor);
    expect(await repaymentsOf(taylor)).toEqual([]);
    await danaRemoved(world);
    expect(await repaymentsOf(dana)).toHaveLength(1);

    await danaRejoins(world);

    expect(await repaymentsOf(dana)).toEqual([]);
    const from = (await storedEvents(brisbane)).length;
    await sync(dana);
    await sync(taylor);
    expect(
      (await storedEvents(brisbane))
        .slice(from)
        .filter(({ deviceId }) => deviceId === D),
    ).toEqual([]);
    expect(await repaymentsOf(dana)).toEqual([]);
    expect(await repaymentsOf(taylor)).toEqual([]);
    expect(await unsent(dana)).toEqual([]);
  });

  test('[SHARING-289.6] keeps the copy, with what it never sent, while its request waits', async () => {
    const world = await danaIn();
    const { taylor, dana, brisbane, ids } = world;
    goOffline();
    await addExpense(dana, { title: 'Snack' });
    goOnline();
    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });
    await sync(taylor);
    await sync(dana);
    const held = async () => ({
      copy: await copyOn(dana, brisbane),
      titles: await titles(dana),
      unsent: await unsent(dana),
    });
    const before = await held();
    expect(before.copy).toEqual({ reason: 'not-a-member', unsent: 1 });
    const invite = await invitesAgain(world);

    await asks(dana, invite, { copyGroupId: brisbane });
    expect(
      await on(dana, () =>
        dana.sharing.askJoinResult(dana.database, invite.code),
      ),
    ).toMatchObject({ outcome: 'waiting' });

    expect(await held()).toEqual(before);
  });

  /**
   * Dana's phone, approved again over its copy, asks for the answer: it opens the box,
   * saves the group key, and stops at the snapshot. `keys` says which of Brisbane's key
   * epochs 1 to 3 its secure store holds a key of, and `copy` what the phone has of Brisbane.
   */
  async function danaStopsAtTheSnapshot() {
    const world = await danaIsApprovedAgain();
    const { dana, brisbane, invite } = world;
    const keys = () =>
      [1, 2, 3].map(
        (epoch) =>
          secureStoreEntry(dana, keyEntry(brisbane, epoch)) !== undefined,
      );
    const copy = async () => ({
      copy: await copyOn(dana, brisbane),
      titles: await titles(dana),
      unsent: await unsent(dana),
    });
    const before = await copy();
    const ask = () =>
      on(dana, () => dana.sharing.askJoinResult(dana.database, invite.code));
    answerNext('GET', 500, '');
    expect(await ask()).toMatchObject({ outcome: 'approved' });
    expect(keys()).toEqual([false, true, false]);
    return { ...world, keys, copy, before, ask };
  }

  test('[SHARING-289.6] [SHARING-282.1] a phone that was approved again and taken over before it joined keeps none of the group’s keys, and its copy as it was', async () => {
    const world = await danaStopsAtTheSnapshot();
    const { ids, keys, copy, before, ask } = world;
    await isTakenOver(world, ids.Dana);

    expect(await ask()).toEqual({ outcome: 'declined' });

    expect(keys()).toEqual([false, false, false]);
    expect(await copy()).toEqual(before);
  });

  test('[SHARING-289.6] [SHARING-214.1] a phone that was approved again keeps none of the group’s keys, and its copy as it was, once a member has removed it and revoked its invite', async () => {
    const world = await danaStopsAtTheSnapshot();
    const { taylor, ids, invite, keys, copy, before, ask } = world;
    // The removal revokes the invite on the API (SHARING-500.1).
    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });
    await sync(taylor);
    expect(
      (await sendAs(taylor, 'GET', `/invites/${invite.code}`)).status,
    ).toBe(404);

    expect(await ask()).toEqual({ outcome: 'invalid' });

    expect(keys()).toEqual([false, false, false]);
    expect(await copy()).toEqual(before);
  });
});

describe('SYNC-305.1', () => {
  test('[SYNC-305.1] takes the key epoch of the events it opens once its local data went back to before a rotation, and asks for the next key from there', async () => {
    const world = await danaIn();
    const { invite, taylor, brisbane, ids } = world;
    // Dana's phone at key epoch 1.
    const copy = await copyOfData(world.dana);
    await joins(invite, 'Evan', { memberId: ids.Casey });
    await sync(world.dana);
    expect(await remove(world, ids.Casey)).toEqual({ outcome: 'removed' });
    await sync(taylor);
    await sync(world.dana);
    expect(secureStoreEntry(world.dana, keyEntry(brisbane, 2))?.value).toBe(
      toHex(keyOf(taylor, brisbane, 2)),
    );

    // Its local data goes back; the secure store keeps both keys.
    const dana = await restoreData(world.dana, copy);
    await sync(dana);
    await addExpense(dana, { title: 'Lunch', ...STILL_MEMBERS });
    const from = mark();
    await sync(dana);

    expect(
      (await uploads(dana, from)).map(({ epoch, status }) => [epoch, status]),
    ).toEqual([[2, 200]]);

    // The next rotation: the phone asks for the keys after the epoch it has reached.
    await joins(await invitesAgain(world), 'Finn', { memberId: ids.Blake });
    await sync(dana);
    expect(await remove(world, ids.Blake)).toEqual({ outcome: 'removed' });
    const asked = mark();
    await sync(dana);

    expect(await keyQuestionsBy(dana, asked)).toEqual(['?after=2']);
    expect(secureStoreEntry(dana, keyEntry(brisbane, 3))).toBeDefined();
  });

  test('[SYNC-305.1] keeps its key epoch when a page it downloads holds only events under a lower one', async () => {
    const world = await danaIn();
    const { taylor, dana, brisbane, key, ids } = world;
    const recordedEpoch = async () =>
      (
        await taylor.database.all<{ epoch: number }>(
          'SELECT epoch FROM sync_groups WHERE groupId = ?',
          [brisbane],
        )
      )[0].epoch;
    // Nothing unsent, so the removal's sync is one download.
    await sync(taylor);
    await sync(taylor);
    expect(await unsent(taylor)).toEqual([]);
    // Once that download is answered, and before the rotation, Dana's phone uploads more
    // than a page of events under key epoch 1 (PAGE_EVENT_LIMIT, 100). Taylor's phone then
    // holds the key of epoch 2, and the first page of the sync after the rotation holds
    // only those events; the page after it gets no answer.
    const dinners = 101;
    whenAnswered('GET', async () => {
      const events = [];
      for (let each = 0; each < dinners; each += 1)
        events.push(
          await created(
            dana,
            `Dinner ${each}`,
            await stampOf(dana, LATER, each),
          ),
        );
      await uploadAs(dana, key, events);
      whenAnswered('GET', async () => noAnswerTo('GET'));
    });
    const from = mark();

    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });

    const [rotation, ...more] = await rotationsBy(taylor, from);
    expect(more).toEqual([]);
    expect(rotation.epoch).toBe(2);
    const sentLines = await lines(taylor, from);
    const after = sentLines.slice(
      sentLines.indexOf(`POST /groups/${brisbane}/rotation`) + 1,
    );
    expect(after).toEqual([
      `GET /groups/${brisbane}/events`,
      `GET /groups/${brisbane}/events`,
    ]);
    // The rotation's two events follow Dana's under key epoch 1, and the phone stored the
    // first page, the first 100 of hers, and no more.
    expect(
      (await storedEvents(brisbane))
        .slice(-(dinners + 2))
        .map(({ epoch }) => epoch),
    ).toEqual([...new Array<number>(dinners).fill(1), 2, 2]);
    expect(
      (await titles(taylor)).filter((title) => title.startsWith('Dinner ')),
    ).toHaveLength(100);

    expect(await recordedEpoch()).toBe(2);
  });
});

describe('SYNC-301.1 while the secure store cannot be read', () => {
  test('[SYNC-301.1] makes no ledger a read-only copy while the secure store cannot be read, and syncs as usual once it can', async () => {
    const world = await danaIn();
    const { taylor, dana, brisbane } = world;
    await addExpense(taylor, { title: 'Lunch' });
    await sync(taylor);
    failSecureStoreReads(dana);
    const from = mark();

    await trySync(dana);

    expect(await copyOn(dana, brisbane)).toBeUndefined();
    expect(secureStoreEntry(dana, keyEntry(brisbane, 1))).toBeDefined();

    secureStoreWorks(dana);
    expect(await lines(dana, from)).toEqual([]);
    await sync(dana);

    expect(await copyOn(dana, brisbane)).toBeUndefined();
    expect(await titles(dana)).toContain('Lunch');
  });
});

describe('SYNC-302.1 in an export file, and before an approval', () => {
  test('[SYNC-302.1] [BACKUP-13.4] is still a read-only copy, for the same reason, after its export file is imported on the same phone, and sends nothing for it', async () => {
    const world = await danaIn();
    const { dana, brisbane, ids } = world;
    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });
    await sync(dana);
    expect(await copyOn(dana, brisbane)).toMatchObject({
      reason: 'not-a-member',
    });
    const file = await copyOfData(dana);

    await importData(dana, file);

    expect(await copyOn(dana, brisbane)).toMatchObject({
      reason: 'not-a-member',
    });
    const from = mark();
    await sync(dana);
    expect(await lines(dana, from)).toEqual([]);
  });

  test('[SYNC-302.1] [SHARING-195.3] uploads no snapshot and sends no approval when the sync before the approval makes the group a read-only copy', async () => {
    const world = await danaIn();
    const { invite, taylor, dana, brisbane, ids } = world;
    const evan = await phoneOf('Evan', invite);
    const E = await asks(evan, invite, { memberId: ids.Casey });
    const request = await listedFor(invite, E);
    // Dana's phone removes Taylor's, which does not know yet.
    await sync(dana);
    expect(
      await on(dana, () =>
        dana.sharing.removeMemberDevices(dana.database, brisbane, ids.Taylor),
      ),
    ).toEqual({ outcome: 'removed' });
    const from = mark();

    const result = await on(taylor, () =>
      taylor.sharing.approveJoinRequest(taylor.database, brisbane, request),
    );

    expect(result.outcome).not.toBe('approved');
    expect(await copyOn(taylor, brisbane)).toMatchObject({
      reason: 'not-a-member',
    });
    const sent = await lines(taylor, from);
    expect(sent.filter((line) => line.includes('/snapshots/'))).toEqual([]);
    expect(await approvalsBy(taylor, from)).toEqual([]);
    expect(await isMemberDevice(brisbane, E)).toBe(false);
  });
});

describe('SYNC-306.2', () => {
  test('[SYNC-306.2] deletes the keys above its key epoch too when a phone whose local data went back becomes a read-only copy', async () => {
    const world = await danaIn();
    const { invite, taylor, brisbane, ids } = world;
    // Dana's phone at key epoch 1.
    const copy = await copyOfData(world.dana);
    await joins(invite, 'Evan', { memberId: ids.Casey });
    await sync(world.dana);
    expect(await remove(world, ids.Casey)).toEqual({ outcome: 'removed' });
    await sync(taylor);
    await sync(world.dana);
    expect(secureStoreEntry(world.dana, keyEntry(brisbane, 2))).toBeDefined();
    // Its local data goes back to key epoch 1, and the secure store keeps both keys.
    // Taylor's phone removes it before it syncs again.
    const dana = await restoreData(world.dana, copy);
    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });

    await sync(dana);

    expect(await copyOn(dana, brisbane)).toMatchObject({
      reason: 'not-a-member',
    });
    expect(
      [1, 2, 3].map((epoch) =>
        secureStoreEntry(dana, keyEntry(brisbane, epoch)),
      ),
    ).toEqual([undefined, undefined, undefined]);
  });

  /** Dana's phone holds the keys of key epochs 1 and 2, and its local data is back at key epoch 1. */
  async function danaWentBack() {
    const world = await danaIn();
    const { invite, taylor, brisbane, ids } = world;
    const copy = await copyOfData(world.dana);
    await joins(invite, 'Evan', { memberId: ids.Casey });
    await sync(world.dana);
    expect(await remove(world, ids.Casey)).toEqual({ outcome: 'removed' });
    await sync(taylor);
    await sync(world.dana);
    expect(secureStoreEntry(world.dana, keyEntry(brisbane, 2))).toBeDefined();
    return { ...world, copy };
  }
  const keysHeld = (phone: Phone, brisbane: string) =>
    [1, 2, 3].filter((epoch) =>
      secureStoreEntry(phone, keyEntry(brisbane, epoch)),
    );

  test('[SYNC-306.2] keeps a key above its key epoch that the secure store cannot read, and every key above that one, when it becomes a read-only copy', async () => {
    const world = await danaWentBack();
    const { brisbane, ids } = world;
    const dana = await restoreData(world.dana, world.copy);
    writeKeyEntry(dana, brisbane, 3, toHex(randomBytes(32)));
    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });
    failSecureStoreReadsOf(dana, keyEntry(brisbane, 2));

    expect(await trySync(dana)).toBeUndefined();

    expect(await copyOn(dana, brisbane)).toMatchObject({
      reason: 'not-a-member',
    });
    expect(keysHeld(dana, brisbane)).toEqual([2, 3]);
  });

  test('[SYNC-306.2] keeps a key above its key epoch that the secure store cannot delete, and deletes the ones above it, when it becomes a read-only copy', async () => {
    const world = await danaWentBack();
    const { brisbane, ids } = world;
    const dana = await restoreData(world.dana, world.copy);
    writeKeyEntry(dana, brisbane, 3, toHex(randomBytes(32)));
    expect(await remove(world, ids.Dana)).toEqual({ outcome: 'removed' });
    failSecureStoreDeletes(dana, keyEntry(brisbane, 2));

    expect(await trySync(dana)).toBeUndefined();

    expect(await copyOn(dana, brisbane)).toMatchObject({
      reason: 'not-a-member',
    });
    expect(keysHeld(dana, brisbane)).toEqual([2]);
  });

  test('[SYNC-306.2] deletes the keys above its key epoch too when a sync finds the authorization of a phone whose local data went back lost', async () => {
    const world = await danaWentBack();
    const { brisbane } = world;
    const dana = await restoreData(world.dana, world.copy);
    await loseSeed(dana);
    expect(keysHeld(dana, brisbane)).toEqual([1, 2]);

    await sync(dana);

    expect(await copyOn(dana, brisbane)).toMatchObject({ reason: 'lapsed' });
    expect(keysHeld(dana, brisbane)).toEqual([]);
  });

  test('[SYNC-306.2] deletes the keys above the key epoch of the file when an import makes its shared ledger a read-only copy', async () => {
    const world = await danaWentBack();
    const { dana, brisbane, copy } = world;
    await loseSeed(dana);
    expect(keysHeld(dana, brisbane)).toEqual([1, 2]);

    await importData(dana, copy);

    expect(await copyOn(dana, brisbane)).toMatchObject({ reason: 'lapsed' });
    expect(keysHeld(dana, brisbane)).toEqual([]);
  });

  test('[SYNC-306.2] deletes a key above its key epoch too when the phone leaves, whatever the entry holds', async () => {
    const world = await danaIn();
    const { dana, brisbane } = world;
    writeKeyEntry(dana, brisbane, 2, 'not a key');
    expect(keysHeld(dana, brisbane)).toEqual([1, 2]);

    expect(await leave(dana, brisbane)).toEqual({ outcome: 'left' });

    expect(await copyOn(dana, brisbane)).toMatchObject({ reason: 'left' });
    expect(keysHeld(dana, brisbane)).toEqual([]);
  });
});
