import { setTimeout as sleep } from 'node:timers/promises';
import {
  asks,
  hasGroup,
  membersOn,
  on,
  phoneOf,
  taylorInvites,
  type Inviting,
} from './sharing-approval-app';
import {
  LATER,
  approves,
  copyOn,
  danaIn,
  danaKAsked,
  devicesIn,
  inAWorldOfMoves,
  personalTitles,
  sharesGroup,
  shown,
  transfers,
} from './sharing-move-app';
import {
  addExpense,
  addPersonalExpense,
  apiSql,
  beforeReaching,
  copyOfData,
  deviceId,
  keyEntry,
  ledgerOf,
  loseAnswerOn,
  mark,
  memberIds,
  noAnswerOn,
  secureStoreEntries,
  secureStoreEntry,
  sentBy,
  setApiTime,
  setClock,
  sync,
  titles,
  unsent,
  whenAnswered,
  type Phone,
} from './sync-loop-app';

// Runs in Node against the real API (sharing-move-app): the new phone of a move has asked to
// join a group with an invite link, and a member's phone approves it while the move goes on.
// The move itself, and an approval as a new member into a group of the move, are in
// sharing-transfer-api.test.ts.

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

jest.mock('../../src/storage/expo-files', () =>
  jest
    .requireActual<typeof import('./files-on-this-machine')>(
      './files-on-this-machine',
    )
    .filesOnThisMachine(),
);

inAWorldOfMoves();

const MOVED = { outcome: 'moved' };
const STOPPED = { outcome: 'failed', reason: 'stopped' };

/** Waits for what a phone does by itself, such as a join that goes on once a move has ended. */
async function comesTrue(holds: () => Promise<boolean>) {
  for (let tries = 0; tries < 200 && !(await holds()); tries += 1)
    await sleep(25);
  expect(await holds()).toBe(true);
}

/** The paths the phone has sent requests with `method` to. */
const pathsOf = async (phone: Phone, method: string) =>
  (await sentBy(phone))
    .filter((each) => each.method === method)
    .map(({ path }) => path);
const finishesOf = async (phone: Phone) =>
  (await pathsOf(phone, 'POST')).filter((path) => path.endsWith('/finish'));

/** The names of the group's members on the phone, and the one of them that is "you". */
async function membersAndYou(phone: Phone, groupId: string) {
  const members = await membersOn(phone, groupId);
  return {
    members: members.map(({ name }) => name),
    you: members
      .filter(({ userId }) => userId === phone.identity.userId)
      .map(({ name }) => name),
  };
}

/** Taylor's phone makes an invite for Brisbane, which has none that is valid. */
async function newLink(taylor: Phone, invite: Inviting): Promise<Inviting> {
  const made = await on(taylor, () =>
    taylor.sharing.prepareInvite(taylor.database, invite.brisbane),
  );
  if (typeof made === 'string') throw new Error(`No invite: ${made}`);
  return { ...invite, code: made.code, secret: made.secret };
}

/**
 * Taylor's phone approves the phone's request, unless it declines it or has approved it
 * already, and the phone asks what became of it, and joins. One answer stays on its way
 * until `arrives` is called, which resolves with how that ended: the content of the
 * snapshot, the last thing the phone asks for, or the result of the request, the first.
 */
async function startsToJoin(
  phone: Phone,
  invite: Inviting,
  {
    held = 'snapshot' as 'snapshot' | 'result',
    taylor = 'approves' as 'approves' | 'declines' | 'has approved',
  } = {},
) {
  const N = await deviceId(phone);
  if (taylor === 'approves') await approves(invite.taylor, invite.brisbane, N);
  if (taylor === 'declines')
    expect(
      await on(invite.taylor, async () =>
        invite.taylor.sharing.rejectJoinRequest(
          invite.taylor.database,
          invite.brisbane,
          await requestOf(invite.taylor, invite.brisbane, N),
        ),
      ),
    ).toMatchObject({ outcome: 'rejected' });
  setClock(phone, LATER);
  const asked = shown<void>();
  const arrived = shown<void>();
  whenAnswered(
    'GET',
    async () => {
      asked.show();
      await arrived.seen;
    },
    held === 'result'
      ? `/invites/${invite.code}/request`
      : `/groups/${invite.brisbane}/snapshots/`,
  );
  const joining = on(phone, () =>
    phone.sharing.askJoinResult(phone.database, invite.code),
  );
  await Promise.race([
    asked.seen,
    joining.then((ended) => {
      throw new Error(`Joining has ended: ${JSON.stringify(ended)}`);
    }),
  ]);
  return {
    arrives: () => {
      arrived.show();
      return joining;
    },
  };
}

/** The entries of the phone's secure store that are neither its seed nor a key of `ledgers`. */
const strayEntries = async (phone: Phone, ledgers: string[]) => {
  const id = await deviceId(phone);
  return secureStoreEntries(phone).filter(
    (name) =>
      !name.includes(id) &&
      !ledgers.some((ledger) => name.startsWith(`group-key.${ledger}.`)),
  );
};

/**
 * The phone imports the copy of the data. It is the phone started last, so these modules
 * are its own: what they keep in memory of its data hears of the import too.
 */
async function imports(phone: Phone, copy: string) {
  expect(jest.requireActual('../../src/sharing')).toBe(phone.sharing);
  const { importData } = jest.requireActual<
    typeof import('../../src/backup/import')
  >('../../src/backup/import');
  await on(phone, () =>
    importData(phone.database, copy, (replace) =>
      phone.database.transaction(replace),
    ),
  );
}

/** The request of `device` as the member's phone lists it. */
const requestOf = async (member: Phone, groupId: string, device: string) =>
  (
    await on(member, () =>
      member.sharing.listReceivedJoinRequests(member.database, groupId),
    )
  ).find((request) => request.deviceId === device)!;

/** The codes of the requests the API holds for the device. */
const requestsAtTheApi = async (device: string) =>
  (
    await apiSql()<{ code: string }[]>`
      SELECT code FROM invite_join_requests WHERE device_id = ${device}`
  ).map(({ code }) => code);

/** Other phones take the 20 places for requests of the invite, until the function this resolves with is called. */
async function othersAskForEveryPlace({ code }: Inviting) {
  await apiSql()`
    WITH others AS (
      INSERT INTO devices (id, public_key)
      SELECT gen_random_uuid(), sha256(place::text::bytea)
      FROM generate_series(1, 20) AS place
      RETURNING id
    )
    INSERT INTO invite_join_requests (code, device_id, received_at_ms, content)
    SELECT ${code}, id, ${LATER}, 'x' FROM others`;
  return () => apiSql()`
    DELETE FROM invite_join_requests WHERE code = ${code} AND content = 'x'`;
}

/** Tokyo, which Taylor and Casey have on their phones and Dana's phone is not in. */
async function tokyoWithCasey(taylor: Phone) {
  const tokyo = await sharesGroup(taylor, 'Tokyo');
  const casey = await phoneOf('Casey', tokyo);
  setClock(casey, LATER);
  await approves(taylor, tokyo.brisbane, await asks(casey, tokyo));
  expect(
    await on(casey, () =>
      casey.sharing.askJoinResult(casey.database, tokyo.code),
    ),
  ).toMatchObject({ outcome: 'joined' });
  await sync(casey, tokyo.brisbane);
  const { Casey } = await memberIds(taylor, tokyo.brisbane);
  return { tokyo, Casey };
}

/** What of a request the phone sends under the invite, as a new member unless told otherwise. */
type Asking = Parameters<typeof asks>[2];

/**
 * The phone opens the link and sends a request, whatever the API makes of it: resolves
 * with how that ended. `asks` is for one that the API takes.
 */
const sends = (
  phone: Phone,
  invite: Inviting,
  { name = 'Dana K.', copyGroupId = null }: Asking = {},
) =>
  on(phone, () =>
    phone.sharing.sendJoinRequest(
      phone.database,
      {
        code: invite.code,
        secret: invite.secret,
        groupName: 'Brisbane',
        name,
        memberId: null,
        sent: 0,
        copyGroupId,
      },
      phone.identity.userId,
      true,
      () => undefined,
    ),
  );

/** The phone cancels its request under the invite. It is the phone started last. */
async function cancels(phone: Phone, { code }: Inviting) {
  expect(jest.requireActual('../../src/sharing')).toBe(phone.sharing);
  const { cancelJoinRequest } = jest.requireActual<
    typeof import('../../src/sharing/join-requests')
  >('../../src/sharing/join-requests');
  const request = (await phone.sharing.listJoinRequests(phone.database)).find(
    (each) => each.code === code,
  );
  if (!request || request.code === null) throw new Error('No such request');
  return on(phone, () => cancelJoinRequest(phone.database, request));
}

/** Whether the group is a shared ledger on the phone, which the phone is in. */
const isLedger = async (phone: Phone, groupId: string) =>
  (await hasGroup(phone, groupId)) &&
  (await copyOn(phone, groupId)) === undefined;

const asksForResult = (phone: Phone, { code }: Inviting) =>
  on(phone, () => phone.sharing.askJoinResult(phone.database, code));

/** Lunch, added to the group on one phone, reaches the other. */
async function expectLunchReaches(from: Phone, to: Phone, groupId: string) {
  await addExpense(from, {
    title: 'Lunch',
    payer: 'Taylor',
    sharers: ['Taylor'],
    group: groupId,
  });
  await sync(from, groupId);
  await sync(to, groupId);
  expect(await titles(to, groupId)).toContain('Lunch');
}

describe('SHARING-515.1', () => {
  test('[SHARING-515.1] [SHARING-271.1] leaves neither the API nor any phone with the new phone in a group its old phone is not in, when its request there is approved before Replace', async () => {
    const { taylor, dana } = await danaIn();
    const tokyo = await sharesGroup(taylor, 'Tokyo');
    const fresh = await phoneOf('Dana K.', tokyo);
    setClock(fresh, LATER);
    const N = await asks(fresh, tokyo);

    const { received, sent, newer } = await transfers(dana, fresh, {
      beforeReplace: async () => {
        await approves(taylor, tokyo.brisbane, N);
        // Until the move is done, the approval stands: Taylor's phone shows the member.
        expect(
          (await membersOn(taylor, tokyo.brisbane)).map(({ name }) => name),
        ).toEqual(['Taylor', 'Dana K.']);
        setClock(fresh, LATER);
      },
    });

    expect([received, sent]).toEqual([MOVED, MOVED]);
    await sync(taylor, tokyo.brisbane);
    await sync(taylor, tokyo.brisbane);
    expect(await devicesIn(tokyo.brisbane)).toEqual([await deviceId(taylor)]);
    expect(await hasGroup(newer, tokyo.brisbane)).toBe(false);
    expect(await newer.sharing.listJoinRequests(newer.database)).toEqual([]);
    const { members, formerMembers } = await ledgerOf(taylor, tokyo.brisbane);
    expect(members.map(({ name }) => name)).toEqual(['Taylor']);
    expect(formerMembers.map(({ name }) => name)).toEqual(['Dana K.']);
  });
});

describe('requests that a takeover could answer', () => {
  /**
   * Dana's phone, which is in Brisbane and in Osaka, and the new phone, which has the
   * personal expense Tea and has asked to take over Dana in Brisbane. Unless `answered`,
   * the API has that request, and the phone does not know it.
   */
  async function danaAskedFor({ answered = true } = {}) {
    const world = await danaIn();
    const { invite, taylor, dana, brisbane } = world;
    const osaka = (await sharesGroup(dana, 'Osaka')).brisbane;
    await addPersonalExpense(dana, 'Coffee');
    const fresh = await phoneOf('Dana K.', invite);
    setClock(fresh, LATER);
    await addPersonalExpense(fresh, 'Tea');
    const { Dana } = await memberIds(taylor, brisbane);
    const N = await asks(fresh, invite, {
      memberId: Dana,
      takeover: true,
      answered,
    });
    return { ...world, osaka, fresh, N };
  }

  test.each([
    ['which the new phone does not know', false],
    ['which the new phone knows, though it has not joined yet', true],
  ])(
    '[SHARING-517.1] replaces nothing when a member has approved the takeover before Replace, %s, and the new phone goes on to join by it',
    async (_, known) => {
      const { invite, taylor, dana, D, brisbane, osaka, fresh, N } =
        await danaAskedFor();

      const { received, sent } = await transfers(dana, fresh, {
        beforeReplace: async () => {
          await approves(taylor, brisbane, N);
          setClock(fresh, LATER);
          if (!known) return;
          loseAnswerOn('GET', `/groups/${brisbane}/snapshot`);
          expect(
            await on(fresh, () =>
              fresh.sharing.askJoinResult(fresh.database, invite.code),
            ),
          ).toMatchObject({ outcome: 'approved' });
          setClock(fresh, LATER);
        },
      });

      expect(received).toMatchObject({
        outcome: 'member',
        groups: ['Brisbane'],
      });
      expect(sent).toEqual(STOPPED);
      expect(await finishesOf(fresh)).toEqual([]);
      expect(await personalTitles(fresh)).toEqual(['Tea']);
      expect(await hasGroup(fresh, osaka)).toBe(false);
      expect(secureStoreEntry(fresh, keyEntry(osaka, 1))).toBeUndefined();
      await comesTrue(() => hasGroup(fresh, brisbane));
      expect(await copyOn(fresh, brisbane)).toBeUndefined();
      expect(await membersAndYou(fresh, brisbane)).toEqual({
        members: ['Taylor', 'Casey', 'Blake', 'Dana'],
        you: ['Dana'],
      });
      await addExpense(fresh, { title: 'Lunch' });
      await sync(fresh);
      await sync(taylor);
      expect(await titles(taylor)).toContain('Lunch');
      expect(await devicesIn(brisbane)).toEqual(
        [await deviceId(taylor), N].sort(),
      );
      expect(await devicesIn(osaka)).toEqual([D]);
    },
  );

  test.each([
    ['once the group keys are saved', 'beforeWrite', true],
    ['once the data is replaced', 'afterWrite', true],
    [
      'once the data is replaced, though the new phone does not know that the API has it',
      'afterWrite',
      false,
    ],
  ] as const)(
    '[SHARING-516.1] finishes the move, of every group, when a member answers the takeover only %s: nothing is left to approve',
    async (_, moment, answered) => {
      const { taylor, dana, brisbane, osaka, fresh, N } = await danaAskedFor({
        answered,
      });
      await sync(taylor);
      const listed = await requestOf(taylor, brisbane, N);
      let answer: unknown;

      const { received, sent, newer } = await transfers(dana, fresh, {
        [moment]: async () => {
          answer = await on(taylor, () =>
            taylor.sharing.approveJoinRequest(
              taylor.database,
              brisbane,
              listed,
            ),
          );
          setClock(fresh, LATER);
        },
      });

      expect(answer).toEqual({ outcome: 'answered' });
      expect([received, sent]).toEqual([MOVED, MOVED]);
      for (const group of [brisbane, osaka])
        expect(await copyOn(newer, group)).toBeUndefined();
      await addExpense(newer, { title: 'Lunch' });
      await sync(newer);
      await sync(taylor);
      expect(await titles(taylor)).toContain('Lunch');
      expect(await membersAndYou(newer, brisbane)).toEqual({
        members: ['Taylor', 'Casey', 'Blake', 'Dana'],
        you: ['Dana'],
      });
      expect(await membersAndYou(taylor, brisbane)).toEqual({
        members: ['Taylor', 'Casey', 'Blake', 'Dana'],
        you: ['Taylor'],
      });
      expect(await devicesIn(brisbane)).toEqual(
        [await deviceId(taylor), N].sort(),
      );
      expect(await devicesIn(osaka)).toEqual([N]);
    },
  );

  /**
   * The new phone, which has the personal expense Tea, has asked to join Brisbane as Casey,
   * and Casey has got a phone since, as the invite's card says: once the new phone asks for
   * the result, its request must choose again.
   */
  async function caseyIsTaken() {
    const world = await danaIn();
    const { invite, taylor, dana, brisbane } = world;
    const osaka = (await sharesGroup(dana, 'Osaka')).brisbane;
    const { Casey } = await memberIds(taylor, brisbane);
    const fresh = await phoneOf('Dana K.', invite);
    setClock(fresh, LATER);
    await addPersonalExpense(fresh, 'Tea');
    const N = await asks(fresh, invite, { memberId: Casey });
    const casey = await phoneOf('Casey', invite);
    setClock(casey, LATER);
    await approves(
      taylor,
      brisbane,
      await asks(casey, invite, { memberId: Casey }),
    );
    expect(await asksForResult(casey, invite)).toMatchObject({
      outcome: 'joined',
    });
    // The invite's card says from now on that Casey has a phone (SHARING-109.3).
    const from = mark();
    await on(taylor, async () =>
      taylor.cards.refreshInviteCard(taylor.database, brisbane),
    );
    await comesTrue(async () =>
      (await sentBy(taylor, from)).some(
        ({ method, path, status }) =>
          method === 'PUT' &&
          path.endsWith(`/invites/${invite.code}`) &&
          status === 200,
      ),
    );
    setClock(fresh, LATER);
    return { ...world, osaka, fresh, N };
  }

  test('[SHARING-516.1] cancels a request that must choose again, which the API may hold as a takeover though the phone never got its answer', async () => {
    const { invite, taylor, dana, brisbane, osaka, fresh, N } =
      await caseyIsTaken();
    expect(await asksForResult(fresh, invite)).toEqual({
      outcome: 'choose-again',
    });
    const [stored] = await fresh.sharing.listJoinRequests(fresh.database);
    if (stored.code === null) throw new Error('The request has ended');
    loseAnswerOn('PUT', `/invites/${invite.code}/request`);
    await on(fresh, () =>
      fresh.sharing.sendJoinRequest(
        fresh.database,
        { ...stored, takeover: true },
        fresh.identity.userId,
        false,
        () => undefined,
        stored,
      ),
    );
    expect(await fresh.sharing.listJoinRequests(fresh.database)).toMatchObject([
      { code: invite.code, outcome: 'choose-again' },
    ]);
    const listed = await requestOf(taylor, brisbane, N);
    expect(listed).toMatchObject({ takeover: true });
    let answer: unknown;

    const { received, sent, newer } = await transfers(dana, fresh, {
      afterWrite: async () => {
        answer = await on(taylor, () =>
          taylor.sharing.approveJoinRequest(taylor.database, brisbane, listed),
        );
        setClock(fresh, LATER);
      },
    });

    expect(answer).toEqual({ outcome: 'answered' });
    expect([received, sent]).toEqual([MOVED, MOVED]);
    for (const group of [brisbane, osaka])
      expect(await copyOn(newer, group)).toBeUndefined();
  });

  /**
   * The new phone has asked to take over Dana in Brisbane, and then Casey in Tokyo, a group
   * that Dana's phone is not in.
   */
  async function asksForTwo() {
    const world = await danaAskedFor();
    const { taylor, fresh } = world;
    const { tokyo, Casey } = await tokyoWithCasey(taylor);
    setClock(fresh, LATER);
    await asks(fresh, tokyo, {
      groupName: 'Tokyo',
      memberId: Casey,
      takeover: true,
    });
    return { ...world, tokyo };
  }

  test('[SHARING-516.1] [SHARING-517.1] cancels every request to take over a member until one turns out to be approved, whichever member and group it is for', async () => {
    const { taylor, dana, D, brisbane, tokyo, fresh, N } = await asksForTwo();

    const { received, sent } = await transfers(dana, fresh, {
      beforeReplace: async () => {
        await approves(taylor, tokyo.brisbane, N);
        setClock(fresh, LATER);
      },
    });

    expect(received).toMatchObject({ outcome: 'member', groups: ['Tokyo'] });
    expect(sent).toEqual(STOPPED);
    expect(await personalTitles(fresh)).toEqual(['Tea']);
    await comesTrue(() => hasGroup(fresh, tokyo.brisbane));
    expect(await requestsAtTheApi(N)).toEqual([]);
    expect(await fresh.sharing.listJoinRequests(fresh.database)).toEqual([]);
    expect(await hasGroup(fresh, brisbane)).toBe(false);
    expect(await devicesIn(brisbane)).toEqual(
      [await deviceId(taylor), D].sort(),
    );
  });

  test('[SHARING-517.1] cancels no further request once one turns out to be approved', async () => {
    const { taylor, dana, brisbane, tokyo, fresh, N } = await asksForTwo();

    const { received } = await transfers(dana, fresh, {
      beforeReplace: async () => {
        await approves(taylor, brisbane, N);
        setClock(fresh, LATER);
      },
    });

    expect(received).toMatchObject({ outcome: 'member', groups: ['Brisbane'] });
    await comesTrue(() => hasGroup(fresh, brisbane));
    expect(await requestsAtTheApi(N)).toEqual([tokyo.code]);
    expect(await fresh.sharing.listJoinRequests(fresh.database)).toMatchObject([
      { code: tokyo.code, takeover: true },
    ]);
  });

  test('[SHARING-518.1] cancels no further request once one could not be cancelled', async () => {
    const { invite, dana, tokyo, fresh, N } = await asksForTwo();

    const { received, sent } = await transfers(dana, fresh, {
      beforeReplace: async () => {
        loseAnswerOn('DELETE', `/invites/${invite.code}/request`);
      },
    });

    expect(received).toMatchObject({ outcome: 'failed' });
    expect(sent).toEqual(STOPPED);
    expect(await personalTitles(fresh)).toEqual(['Tea']);
    expect(await requestsAtTheApi(N)).toEqual([tokyo.code]);
    expect(await fresh.sharing.listJoinRequests(fresh.database)).toMatchObject([
      { code: invite.code, takeover: true },
      { code: tokyo.code, takeover: true },
    ]);
  });

  test('[SHARING-518.1] replaces nothing when a takeover is asked for while the group keys are being saved', async () => {
    const { invite, taylor, dana, D, brisbane } = await danaIn();
    await addPersonalExpense(dana, 'Coffee');
    const fresh = await phoneOf('Dana K.', invite);
    setClock(fresh, LATER);
    await addPersonalExpense(fresh, 'Tea');
    const { Dana } = await memberIds(taylor, brisbane);

    const { received, sent } = await transfers(dana, fresh, {
      beforeWrite: async () => {
        await asks(fresh, invite, { memberId: Dana, takeover: true });
      },
    });

    expect(received).toMatchObject({ outcome: 'failed' });
    expect(sent).toEqual(STOPPED);
    expect(await finishesOf(fresh)).toEqual([]);
    expect(await personalTitles(fresh)).toEqual(['Tea']);
    expect(secureStoreEntry(fresh, keyEntry(brisbane, 1))).toBeUndefined();
    expect(await fresh.sharing.listJoinRequests(fresh.database)).toMatchObject([
      { code: invite.code, takeover: true, sent: 1 },
    ]);
    expect(await devicesIn(brisbane)).toContain(D);
  });

  test('[SHARING-518.1] replaces nothing when a request comes to need choosing again while the group keys are being saved', async () => {
    const { invite, dana, osaka, fresh } = await caseyIsTaken();
    let found: unknown;

    const { received, sent } = await transfers(dana, fresh, {
      beforeWrite: async () => {
        found = await asksForResult(fresh, invite);
      },
    });

    expect(found).toEqual({ outcome: 'choose-again' });
    expect(received).toMatchObject({ outcome: 'failed' });
    expect(sent).toEqual(STOPPED);
    expect(await finishesOf(fresh)).toEqual([]);
    expect(await personalTitles(fresh)).toEqual(['Tea']);
    expect(secureStoreEntry(fresh, keyEntry(osaka, 1))).toBeUndefined();
    expect(await fresh.sharing.listJoinRequests(fresh.database)).toMatchObject([
      { code: invite.code, outcome: 'choose-again' },
    ]);
  });

  /** How long an answer that Replace meets on its way still takes: longer than a move without it. */
  const STILL_ON_ITS_WAY = 1_000;

  test('[SHARING-525.1] [SHARING-516.1] cancels a takeover that is still being sent only once the API has answered, so that nothing is left to approve', async () => {
    const { invite, taylor, dana, brisbane } = await danaIn();
    const osaka = (await sharesGroup(dana, 'Osaka')).brisbane;
    const { Dana } = await memberIds(taylor, brisbane);
    const fresh = await phoneOf('Dana K.', invite);
    setClock(fresh, LATER);
    const onItsWay = shown<void>();
    const reaches = shown<void>();
    const path = `/invites/${invite.code}/request`;
    beforeReaching('PUT', path, async () => {
      onItsWay.show();
      await reaches.seen;
    });
    let sending: Promise<unknown> = Promise.resolve();
    let cancelledEarly: unknown;
    let left: unknown;
    let approval: unknown;
    const arrives = async () => {
      cancelledEarly ??= (await pathsOf(fresh, 'DELETE')).filter(
        (each) => each === path,
      );
      reaches.show();
      await sending;
    };

    const { received, sent, newer } = await transfers(dana, fresh, {
      beforeReplace: async () => {
        sending = asks(fresh, invite, { memberId: Dana, takeover: true });
        await onItsWay.seen;
        setTimeout(() => void arrives(), STILL_ON_ITS_WAY);
      },
      afterWrite: async () => {
        await arrives();
        await sync(taylor);
        const N = await deviceId(fresh);
        const listed = await requestOf(taylor, brisbane, N);
        left = listed;
        if (listed)
          approval = await on(taylor, () =>
            taylor.sharing.approveJoinRequest(
              taylor.database,
              brisbane,
              listed,
            ),
          );
        setClock(fresh, LATER);
      },
    });

    expect({ cancelledEarly, left, approval }).toEqual({
      cancelledEarly: [],
      left: undefined,
      approval: undefined,
    });
    expect([received, sent]).toEqual([MOVED, MOVED]);
    for (const group of [brisbane, osaka])
      expect(await copyOn(newer, group)).toBeUndefined();
    await expectLunchReaches(newer, taylor, brisbane);
  });

  test.each([
    ['finishes the move once the API answers', true],
    ['replaces nothing when the answer never comes', false],
  ])(
    '[SHARING-525.1] cancels no request twice that the user is cancelling at Replace, and %s',
    async (_, answered) => {
      const { invite, dana, fresh } = await danaAskedFor();
      const onItsWay = shown<void>();
      let cancelling: Promise<unknown> = Promise.resolve();
      whenAnswered(
        'DELETE',
        async () => {
          onItsWay.show();
          await sleep(STILL_ON_ITS_WAY);
          if (!answered) throw new TypeError('Network request failed');
        },
        `/invites/${invite.code}/request`,
      );

      const { received, sent } = await transfers(dana, fresh, {
        beforeReplace: async () => {
          cancelling = cancels(fresh, invite);
          await onItsWay.seen;
        },
      });

      expect(await cancelling).toMatchObject({
        kind: answered ? 'cancelled' : 'failed',
      });
      if (answered) expect([received, sent]).toEqual([MOVED, MOVED]);
      else {
        expect(received).toMatchObject({ outcome: 'failed' });
        expect(sent).toEqual(STOPPED);
        expect(await personalTitles(fresh)).toEqual(['Tea']);
      }
      expect(
        (await pathsOf(fresh, 'DELETE')).filter((path) =>
          path.startsWith('/invites/'),
        ),
      ).toHaveLength(1);
    },
  );

  test('[SHARING-525.1] [SHARING-517.1] replaces nothing, and joins, when the cancellation the user has started by Replace is answered with already a member', async () => {
    const { invite, taylor, dana, brisbane, osaka, fresh, N } =
      await danaAskedFor();
    const onItsWay = shown<void>();
    let cancelling: Promise<unknown> = Promise.resolve();
    whenAnswered(
      'DELETE',
      async () => {
        onItsWay.show();
        await sleep(STILL_ON_ITS_WAY);
      },
      `/invites/${invite.code}/request`,
    );

    const { received, sent } = await transfers(dana, fresh, {
      beforeReplace: async () => {
        await approves(taylor, brisbane, N);
        setClock(fresh, LATER);
        cancelling = cancels(fresh, invite);
        await onItsWay.seen;
      },
    });

    expect(await cancelling).toEqual({ kind: 'member' });
    expect(received).toMatchObject({ outcome: 'member', groups: ['Brisbane'] });
    expect(sent).toEqual(STOPPED);
    expect(await personalTitles(fresh)).toEqual(['Tea']);
    expect(await hasGroup(fresh, osaka)).toBe(false);
    expect(secureStoreEntry(fresh, keyEntry(osaka, 1))).toBeUndefined();
    expect(
      (await pathsOf(fresh, 'DELETE')).filter((path) =>
        path.startsWith('/invites/'),
      ),
    ).toHaveLength(1);
    await comesTrue(() => isLedger(fresh, brisbane));
    expect((await membersAndYou(fresh, brisbane)).you).toEqual(['Dana']);
  });

  test('[SHARING-516.1] cancels no request to join as a new member, and none that a member has declined', async () => {
    const { taylor, dana, fresh, N } = await danaKAsked();
    const { tokyo, Casey } = await tokyoWithCasey(taylor);
    setClock(fresh, LATER);
    await asks(fresh, tokyo, { memberId: Casey, takeover: true });
    const listed = await requestOf(taylor, tokyo.brisbane, N);
    expect(
      await on(taylor, () =>
        taylor.sharing.rejectJoinRequest(
          taylor.database,
          tokyo.brisbane,
          listed,
        ),
      ),
    ).toMatchObject({ outcome: 'rejected' });
    await on(fresh, () =>
      fresh.sharing.askJoinResult(fresh.database, tokyo.code),
    );
    expect(await fresh.sharing.listJoinRequests(fresh.database)).toMatchObject([
      { code: expect.any(String) },
      { code: null },
    ]);

    const { received, sent, newer } = await transfers(dana, fresh);

    expect([received, sent]).toEqual([MOVED, MOVED]);
    expect(
      (await pathsOf(newer, 'DELETE')).filter((path) =>
        path.startsWith('/invites/'),
      ),
    ).toEqual([]);
  });
});

describe('data replaced while the phone joins', () => {
  /**
   * Dana's phone is in Osaka, and has a read-only copy of Brisbane, whose expense Snack it
   * never sent. Taylor's phone, which removed it, has invited with a new link since.
   */
  async function danaWithACopy() {
    const world = await danaIn();
    const { invite, taylor, dana, brisbane } = world;
    const osaka = (await sharesGroup(dana, 'Osaka')).brisbane;
    await addExpense(dana, { title: 'Snack' });
    const { Dana } = await memberIds(taylor, brisbane);
    await on(taylor, () =>
      taylor.sharing.removeMemberDevices(taylor.database, brisbane, Dana),
    );
    await sync(dana);
    await sync(taylor);
    await expectSnackInACopy(dana, brisbane);
    return { ...world, osaka, link: await newLink(taylor, invite) };
  }

  /** On the phone, Brisbane is a read-only copy with Snack, which still waits to be sent. */
  async function expectSnackInACopy(phone: Phone, brisbane: string) {
    expect(await copyOn(phone, brisbane)).toMatchObject({
      reason: 'not-a-member',
    });
    expect(await titles(phone, brisbane)).toContain('Snack');
    expect(await unsent(phone, brisbane)).toHaveLength(1);
  }

  test.each([
    ['before the finish request is sent', true],
    ['once the move is done', false],
  ])(
    '[SHARING-519.1] [SHARING-523.1] [SHARING-515.1] leaves the read-only copy that the move brings, with its unsent expense, and keeps nothing of joining, when the snapshot arrives %s',
    async (_, early) => {
      const { taylor, dana, brisbane, osaka, link } = await danaWithACopy();
      const fresh = await phoneOf('Dana K.', link);
      setClock(fresh, LATER);
      const N = await asks(fresh, link);
      const { arrives } = await startsToJoin(fresh, link);
      let ended: unknown;

      const { received, sent, newer } = await transfers(dana, fresh, {
        afterWrite: async () => {
          if (early) ended = await arrives();
        },
      });
      if (!early) ended = await arrives();

      expect([received, sent]).toEqual([MOVED, MOVED]);
      expect(ended).not.toMatchObject({ outcome: 'joined' });
      await expectSnackInACopy(newer, brisbane);
      expect(await copyOn(newer, osaka)).toBeUndefined();
      expect(await strayEntries(newer, [osaka])).toEqual([]);
      expect(secureStoreEntry(newer, keyEntry(osaka, 1))).toBeDefined();
      expect(await devicesIn(brisbane)).toEqual([await deviceId(taylor)]);
      expect(await devicesIn(osaka)).toEqual([N]);
    },
  );

  test('[SHARING-519.1] lets the user join again after that: the form asks about the copy, and once the request is approved the group replaces it', async () => {
    const { taylor, dana, brisbane, link } = await danaWithACopy();
    const fresh = await phoneOf('Dana K.', link);
    setClock(fresh, LATER);
    await asks(fresh, link);
    const { arrives } = await startsToJoin(fresh, link);
    const { newer } = await transfers(dana, fresh, {
      afterWrite: async () => {
        await arrives();
      },
    });
    /** The link is opened: the form knows the copy, and what the copy would lose. */
    const opens = async (opened: Inviting) => {
      const { readJoinInvite } = jest.requireActual<
        typeof import('../../src/sharing/join-invite')
      >('../../src/sharing/join-invite');
      expect(
        await on(newer, () => readJoinInvite(newer.database, opened)),
      ).toMatchObject({
        kind: 'form',
        copy: { groupId: brisbane, own: false, unsent: 1 },
      });
      await asks(newer, opened, { name: 'Dana K.', copyGroupId: brisbane });
    };

    await opens(link);
    await expectSnackInACopy(newer, brisbane);
    // The new phone has left the group, so Taylor's phone rotates the key and ends the invite.
    await sync(taylor);
    await sync(taylor);
    setClock(newer, LATER);
    expect(
      await on(newer, () =>
        newer.sharing.askJoinResult(newer.database, link.code),
      ),
    ).toEqual({ outcome: 'invalid' });
    await expectSnackInACopy(newer, brisbane);
    const another = await newLink(taylor, link);
    await opens(another);
    await approves(taylor, brisbane, await deviceId(newer));
    setClock(newer, LATER);

    expect(
      await on(newer, () =>
        newer.sharing.askJoinResult(newer.database, another.code),
      ),
    ).toMatchObject({ outcome: 'joined' });
    expect(await copyOn(newer, brisbane)).toBeUndefined();
    expect(await titles(newer, brisbane)).not.toContain('Snack');
  });

  test.each([
    ['snapshot', 'before the finish request is sent', true],
    ['result', 'once the move is done', false],
  ] as const)(
    '[SHARING-519.1] [SHARING-515.1] joins no group that the data moved in has nothing of, when the %s arrives %s: neither the phone nor the API has the phone in it',
    async (held, _, early) => {
      const { taylor, dana, brisbane } = await danaIn();
      const tokyo = await sharesGroup(taylor, 'Tokyo');
      const fresh = await phoneOf('Dana K.', tokyo);
      setClock(fresh, LATER);
      const N = await asks(fresh, tokyo);
      const { arrives } = await startsToJoin(fresh, tokyo, { held });
      let ended: unknown;

      const { received, sent, newer } = await transfers(dana, fresh, {
        afterWrite: async () => {
          if (early) ended = await arrives();
        },
      });
      if (!early) ended = await arrives();

      expect([received, sent]).toEqual([MOVED, MOVED]);
      expect(ended).not.toMatchObject({ outcome: 'joined' });
      expect(await hasGroup(newer, tokyo.brisbane)).toBe(false);
      expect(await strayEntries(newer, [brisbane])).toEqual([]);
      expect(await devicesIn(tokyo.brisbane)).toEqual([await deviceId(taylor)]);
      expect(await devicesIn(brisbane)).toEqual(
        [await deviceId(taylor), N].sort(),
      );
    },
  );

  test('[SHARING-519.1] [SHARING-523.1] leaves a group that is moved in as a shared ledger its group key, and nothing else of joining', async () => {
    const { invite, taylor, dana, fresh, brisbane } = await danaKAsked();
    const { arrives } = await startsToJoin(fresh, invite);
    let ended: unknown;
    let key: unknown;
    let stray: unknown;

    const { received, sent, newer } = await transfers(dana, fresh, {
      afterWrite: async () => {
        ended = await arrives();
        key = secureStoreEntry(fresh, keyEntry(brisbane, 1));
        stray = await strayEntries(fresh, [brisbane]);
      },
    });

    expect(ended).not.toMatchObject({ outcome: 'joined' });
    expect(key).toBeDefined();
    expect(stray).toEqual([]);
    expect([received, sent]).toEqual([MOVED, MOVED]);
    expect(await copyOn(newer, brisbane)).toBeUndefined();
    expect((await membersAndYou(newer, brisbane)).you).toEqual(['Dana']);
    await addExpense(newer, { title: 'Lunch' });
    await sync(newer);
    await sync(taylor);
    expect(await titles(taylor)).toContain('Lunch');
  });

  /** The only request of the phone, sent under the invite, waits; the copy has Snack. */
  async function expectAskedAgain(phone: Phone, { code, brisbane }: Inviting) {
    expect(await phone.sharing.listJoinRequests(phone.database)).toMatchObject([
      { code, sent: 1, outcome: null },
    ]);
    expect(await requestsAtTheApi(await deviceId(phone))).toEqual([code]);
    await expectSnackInACopy(phone, brisbane);
  }

  test.each([
    ['is answered', true],
    ['has no answer yet', false],
  ])(
    '[SHARING-521.1] joins by no earlier approval once the user has asked again with the same link, when the finish request %s: the copy and the request stay',
    async (_, answered) => {
      const { taylor, dana, brisbane, link } = await danaWithACopy();
      const fresh = await phoneOf('Dana K.', link);
      setClock(fresh, LATER);
      await asks(fresh, link);
      const { arrives } = await startsToJoin(fresh, link);
      const { received, newer } = await transfers(dana, fresh, {
        afterWrite: async () => {
          if (!answered) loseAnswerOn('POST', '/transfers/');
        },
      });
      expect(received).toEqual(answered ? MOVED : { outcome: 'waiting' });
      expect(await devicesIn(brisbane)).toEqual([await deviceId(taylor)]);
      expect(await sends(newer, link, { copyGroupId: brisbane })).toMatchObject(
        { kind: 'request', request: { sent: 1 } },
      );

      expect(await arrives()).not.toMatchObject({ outcome: 'joined' });

      await expectAskedAgain(newer, link);
    },
  );

  test.each([
    ['approved', 'approves'],
    ['declined', 'declines'],
  ] as const)(
    '[SHARING-521.1] leaves the request that the user has sent again with the same link as it is when the phone hears that the earlier one was %s',
    async (_, taylor) => {
      const { dana, brisbane, link } = await danaWithACopy();
      const fresh = await phoneOf('Dana K.', link);
      setClock(fresh, LATER);
      await asks(fresh, link);
      const { arrives } = await startsToJoin(fresh, link, {
        held: 'result',
        taylor,
      });
      const { received, newer } = await transfers(dana, fresh);
      expect(received).toEqual(MOVED);
      expect(await sends(newer, link, { copyGroupId: brisbane })).toMatchObject(
        { kind: 'request', request: { sent: 1 } },
      );

      await arrives();

      await expectAskedAgain(newer, link);
    },
  );

  test.each([
    ['to sending the earlier one', 'PUT'],
    ['to cancelling the earlier one', 'DELETE'],
    ['that the earlier one still waits', 'GET'],
  ] as const)(
    '[SHARING-521.1] keeps the request that the user has made again with the same link, unsent as it is, when the answer %s arrives',
    async (_, method) => {
      const { taylor, dana } = await danaIn();
      const tokyo = await sharesGroup(taylor, 'Tokyo');
      const fresh = await phoneOf('Dana K.', tokyo);
      setClock(fresh, LATER);
      if (method !== 'PUT') await asks(fresh, tokyo);
      const path = `/invites/${tokyo.code}/request`;
      const onItsWay = shown<void>();
      const arrived = shown<void>();
      whenAnswered(
        method,
        async () => {
          onItsWay.show();
          await arrived.seen;
        },
        path,
      );
      const earlier = { PUT: sends, DELETE: cancels, GET: asksForResult }[
        method
      ](fresh, tokyo);
      await onItsWay.seen;
      const { received, newer } = await transfers(dana, fresh);
      expect(received).toEqual(MOVED);
      noAnswerOn('PUT', path);
      expect(await sends(newer, tokyo)).toMatchObject({
        kind: 'request',
        request: { sent: 0 },
      });

      arrived.show();
      await earlier;

      expect(
        await newer.sharing.listJoinRequests(newer.database),
      ).toMatchObject([{ code: tokyo.code, sent: 0 }]);
    },
  );

  test('[SHARING-521.1] keeps the request that the user has sent again with the same link, which the API has, when the refusal of the earlier one arrives', async () => {
    const { taylor, dana } = await danaIn();
    const tokyo = await sharesGroup(taylor, 'Tokyo');
    const fresh = await phoneOf('Dana K.', tokyo);
    setClock(fresh, LATER);
    const othersLeave = await othersAskForEveryPlace(tokyo);
    const path = `/invites/${tokyo.code}/request`;
    const onItsWay = shown<void>();
    const arrived = shown<void>();
    whenAnswered(
      'PUT',
      async () => {
        onItsWay.show();
        await arrived.seen;
      },
      path,
    );
    const earlier = sends(fresh, tokyo);
    await onItsWay.seen;
    const { received, newer } = await transfers(dana, fresh);
    expect(received).toEqual(MOVED);
    await othersLeave();
    expect(await sends(newer, tokyo)).toMatchObject({
      kind: 'request',
      request: { sent: 1 },
    });

    arrived.show();
    await earlier;

    // The first of the two was refused, and only that one.
    expect(
      (await sentBy(newer))
        .filter((each) => each.method === 'PUT' && each.path === path)
        .map(({ status }) => status),
    ).toEqual([409, 200]);
    expect(await newer.sharing.listJoinRequests(newer.database)).toMatchObject([
      { code: tokyo.code, sent: 1, outcome: null },
    ]);
    expect(await requestsAtTheApi(await deviceId(newer))).toEqual([tokyo.code]);
  });

  test('[SHARING-521.1] [SHARING-523.1] joins by the later request, with its group key, when the snapshot of the earlier one arrives meanwhile', async () => {
    const { taylor, dana } = await danaIn();
    const tokyo = await sharesGroup(taylor, 'Tokyo');
    const exported = await copyOfData(dana);
    await asks(dana, tokyo);
    const earlier = await startsToJoin(dana, tokyo);
    await imports(dana, exported);
    expect(await sends(dana, tokyo)).toMatchObject({ kind: 'member' });
    const later = await startsToJoin(dana, tokyo, { taylor: 'has approved' });

    expect(await earlier.arrives()).not.toMatchObject({ outcome: 'joined' });
    expect(await hasGroup(dana, tokyo.brisbane)).toBe(false);

    expect(await later.arrives()).toMatchObject({ outcome: 'joined' });
    expect(await dana.sharing.listJoinRequests(dana.database)).toEqual([]);
    expect(secureStoreEntry(dana, keyEntry(tokyo.brisbane, 1))).toBeDefined();
    await expectLunchReaches(dana, taylor, tokyo.brisbane);
  });

  test('[SHARING-522.1] goes on to join after an import that has nothing of the group: a takeover has ended the invite, and no link would lead into the group any more', async () => {
    const { taylor, dana } = await danaIn();
    const { tokyo, Casey } = await tokyoWithCasey(taylor);
    // The phone that imports is the one started last.
    const third = await phoneOf('Dana K.', tokyo);
    setClock(third, LATER);
    const osaka = (await sharesGroup(third, 'Osaka')).brisbane;
    const exported = await copyOfData(third);
    await asks(third, tokyo, { memberId: Casey, takeover: true });
    const { arrives } = await startsToJoin(third, tokyo);

    await imports(third, exported);

    expect(await arrives()).toMatchObject({ outcome: 'joined' });
    expect(await isLedger(third, tokyo.brisbane)).toBe(true);
    expect(await isLedger(third, osaka)).toBe(true);
    expect((await membersAndYou(third, tokyo.brisbane)).you).toEqual(['Casey']);
    await expectLunchReaches(third, taylor, tokyo.brisbane);
    expect(await hasGroup(dana, tokyo.brisbane)).toBe(false);
  });

  test('[SHARING-522.1] [SHARING-523.1] does not join after an import from before the phone had a device identity, and joins with the same link once a member approves it again', async () => {
    const { invite, taylor, brisbane } = await danaIn();
    const fresh = await phoneOf('Dana K.', invite);
    setClock(fresh, LATER);
    const exported = await copyOfData(fresh);
    const N = await asks(fresh, invite);
    const { arrives } = await startsToJoin(fresh, invite);

    await imports(fresh, exported);
    expect(await arrives()).not.toMatchObject({ outcome: 'joined' });

    expect(await hasGroup(fresh, brisbane)).toBe(false);
    expect(secureStoreEntry(fresh, keyEntry(brisbane, 1))).toBeUndefined();
    // The member that the first approval made has a phone, for everyone: this one.
    const { 'Dana K.': own } = await memberIds(taylor, brisbane);
    const again = await asks(fresh, invite, { memberId: own, takeover: true });
    expect(again).not.toBe(N);
    await approves(taylor, brisbane, again);
    setClock(fresh, LATER);
    expect(await asksForResult(fresh, invite)).toMatchObject({
      outcome: 'joined',
    });
    expect((await membersAndYou(fresh, brisbane)).you).toEqual(['Dana K.']);
  });

  test("[SHARING-522.1] [SHARING-523.1] does not join after an import of another phone's file that has nothing of the group: the API counts this phone, and the data is another one's", async () => {
    const { taylor, dana, brisbane } = await danaIn();
    const tokyo = await sharesGroup(taylor, 'Tokyo');
    const exported = await copyOfData(dana);
    const fresh = await phoneOf('Dana K.', tokyo);
    setClock(fresh, LATER);
    await asks(fresh, tokyo);
    const { arrives } = await startsToJoin(fresh, tokyo);

    await imports(fresh, exported);
    expect(await arrives()).not.toMatchObject({ outcome: 'joined' });

    expect(await hasGroup(fresh, tokyo.brisbane)).toBe(false);
    expect(
      secureStoreEntry(fresh, keyEntry(tokyo.brisbane, 1)),
    ).toBeUndefined();
    expect(await copyOn(fresh, brisbane)).toBeDefined();
  });

  test('[SHARING-522.1] goes on to join after an import of its own file from before a move, whose user ID is another one, as the member it was approved for', async () => {
    const invite = await taylorInvites();
    const { taylor, brisbane } = invite;
    setApiTime(LATER);
    setClock(taylor, LATER);
    const old = await phoneOf('Dana', invite);
    setClock(old, LATER);
    const osaka = (await sharesGroup(old, 'Osaka')).brisbane;
    const fresh = await phoneOf('Dana K.', invite);
    setClock(fresh, LATER);
    // The phone gets its device identity before it exports.
    const N = await asks(fresh, invite);
    expect(await cancels(fresh, invite)).toEqual({ kind: 'cancelled' });
    const exported = await copyOfData(fresh);
    const { received, newer } = await transfers(old, fresh);
    expect(received).toEqual(MOVED);
    expect(await deviceId(newer)).toBe(N);
    expect(newer.identity.userId).not.toBe(fresh.identity.userId);
    // An import is refused while the phone is in a shared ledger (BACKUP-28.1).
    await on(newer, () =>
      newer.sharing.leaveSharedGroup(newer.database, osaka),
    );
    expect(await copyOn(newer, osaka)).toMatchObject({ reason: 'left' });
    await asks(newer, invite, { name: 'Dana K.' });
    const { arrives } = await startsToJoin(newer, invite);

    await imports(newer, exported);
    expect(await arrives()).toMatchObject({ outcome: 'joined' });

    // The user ID is the file's again.
    expect(await isLedger(fresh, brisbane)).toBe(true);
    expect((await membersAndYou(fresh, brisbane)).you).toEqual(['Dana K.']);
    await expectLunchReaches(fresh, taylor, brisbane);
    expect((await membersAndYou(taylor, brisbane)).you).toEqual(['Taylor']);
  });

  test('[SHARING-522.1] [SHARING-519.1] joins nothing after a move, though the data moved in has the user ID that the phone had', async () => {
    const { taylor, dana, brisbane } = await danaIn();
    const tokyo = await sharesGroup(taylor, 'Tokyo');
    const started = await phoneOf('Dana K.', tokyo);
    setClock(started, LATER);
    // Dana's data was on this phone before, by an import, which made its ledger a copy.
    await imports(started, await copyOfData(dana));
    const fresh: Phone = { ...started, identity: { ...dana.identity } };
    await asks(fresh, tokyo, { name: 'Dana K.' });
    const { arrives } = await startsToJoin(fresh, tokyo);
    let ended: unknown;

    const { received, newer } = await transfers(dana, fresh, {
      afterWrite: async () => {
        ended = await arrives();
      },
    });

    expect(received).toEqual(MOVED);
    expect(ended).not.toMatchObject({ outcome: 'joined' });
    expect(await hasGroup(newer, tokyo.brisbane)).toBe(false);
    expect(await strayEntries(newer, [brisbane])).toEqual([]);
  });

  test.each([['a move'], ['an import']])(
    '[SHARING-523.1] keeps nothing of joining when a download gets no response after %s has replaced the data',
    async (by) => {
      const { taylor, dana, brisbane } = await danaIn();
      const tokyo = await sharesGroup(taylor, 'Tokyo');
      let phone = dana;
      if (by === 'a move') {
        phone = await phoneOf('Dana K.', tokyo);
        setClock(phone, LATER);
      }
      const exported = await copyOfData(phone);
      await asks(phone, tokyo);
      await approves(taylor, tokyo.brisbane, await deviceId(phone));
      setClock(phone, LATER);
      const asked = shown<void>();
      const replaced = shown<void>();
      whenAnswered(
        'GET',
        async () => {
          asked.show();
          await replaced.seen;
        },
        `/groups/${tokyo.brisbane}/snapshot`,
      );
      loseAnswerOn('GET', `/groups/${tokyo.brisbane}/snapshots/`);
      const joining = asksForResult(phone, tokyo);
      await asked.seen;
      let ended: unknown;

      if (by === 'a move')
        await transfers(dana, phone, {
          afterWrite: async () => {
            replaced.show();
            ended = await joining;
          },
        });
      else {
        await imports(phone, exported);
        replaced.show();
        ended = await joining;
      }

      expect(ended).not.toMatchObject({ outcome: 'joined' });
      expect(await hasGroup(phone, tokyo.brisbane)).toBe(false);
      expect(await strayEntries(phone, [brisbane])).toEqual([]);
      if (by === 'a move') return;
      // The approval still stands: the same link leads into the group (SHARING-520.1).
      expect(await sends(phone, tokyo)).toMatchObject({ kind: 'member' });
      expect(await asksForResult(phone, tokyo)).toMatchObject({
        outcome: 'joined',
      });
    },
  );

  /** Dana's phone deletes its copy of Brisbane, as Delete Group does. */
  async function deletesItsCopy(dana: Phone, brisbane: string) {
    await dana.sync.deleteReadOnlyCopy(dana.database, brisbane);
    expect(await hasGroup(dana, brisbane)).toBe(false);
  }

  test('[SHARING-519.1] [SHARING-140.2] leaves the read-only copy that an import brings, and joins with the same link once the user agrees to replace it', async () => {
    const { taylor, dana, D, brisbane, osaka, link } = await danaWithACopy();
    const exported = await copyOfData(dana);
    await deletesItsCopy(dana, brisbane);
    await asks(dana, link);
    const { arrives } = await startsToJoin(dana, link);

    await imports(dana, exported);
    expect(await arrives()).not.toMatchObject({ outcome: 'joined' });

    await expectSnackInACopy(dana, brisbane);
    expect(await strayEntries(dana, [osaka])).toEqual([]);
    // The API still has the approval: it says so to the same link, sent again.
    expect(
      await on(dana, () =>
        dana.sharing.sendJoinRequest(
          dana.database,
          {
            code: link.code,
            secret: link.secret,
            groupName: 'Brisbane',
            name: 'Dana',
            memberId: null,
            sent: 0,
            copyGroupId: brisbane,
          },
          dana.identity.userId,
          true,
          () => undefined,
        ),
      ),
    ).toMatchObject({ kind: 'member' });
    expect(
      await on(dana, () =>
        dana.sharing.askJoinResult(dana.database, link.code),
      ),
    ).toMatchObject({ outcome: 'joined' });
    expect(await copyOn(dana, brisbane)).toBeUndefined();
    expect(await titles(dana, brisbane)).not.toContain('Snack');
    expect(await devicesIn(brisbane)).toEqual(
      [await deviceId(taylor), D].sort(),
    );
  });

  test('[SHARING-519.1] leaves the read-only copy when the import comes once the whole snapshot is there, just before any of the transactions that follow, until the phone has joined', async () => {
    const { dana, brisbane, osaka, link } = await danaWithACopy();
    const exported = await copyOfData(dana);
    const { database } = dana;
    const transaction = database.transaction.bind(database);
    /**
     * Joins, and imports before the transaction number `nth` that the phone opens from the
     * last download on. Says whether it had joined by then, and nothing was imported.
     */
    const hadJoinedBefore = async (nth: number) => {
      await deletesItsCopy(dana, brisbane);
      await sends(dana, link);
      const { arrives } = await startsToJoin(dana, link, {
        taylor: nth === 1 ? 'approves' : 'has approved',
      });
      let opened = 0;
      let joined = false;
      database.transaction = async (work) => {
        opened += 1;
        if (opened === nth) {
          database.transaction = transaction;
          joined = await isLedger(dana, brisbane);
          if (!joined) await imports(dana, exported);
        }
        return transaction(work);
      };
      const ended = await arrives();
      database.transaction = transaction;
      // Fewer transactions than that: the phone has joined, and none is left to try.
      if (joined || opened < nth) return true;
      expect(ended).not.toMatchObject({ outcome: 'joined' });
      await expectSnackInACopy(dana, brisbane);
      expect(await strayEntries(dana, [osaka])).toEqual([]);
      return false;
    };

    let nth = 1;
    while (!(await hadJoinedBefore(nth))) nth += 1;

    expect(nth).toBeGreaterThan(1);
    expect(await isLedger(dana, brisbane)).toBe(true);
  }, 60_000);

  test('[SHARING-519.1] [SHARING-289.6] goes on to join, and replaces the copy as agreed, when the export file has the request', async () => {
    const { dana, brisbane, link } = await danaWithACopy();
    await asks(dana, link, { copyGroupId: brisbane });
    const exported = await copyOfData(dana);
    const { arrives } = await startsToJoin(dana, link);

    await imports(dana, exported);

    expect(await arrives()).toMatchObject({ outcome: 'joined' });
    expect(await copyOn(dana, brisbane)).toBeUndefined();
    expect(await titles(dana, brisbane)).not.toContain('Snack');
    expect(await dana.sharing.listJoinRequests(dana.database)).toEqual([]);
    await addExpense(dana, { title: 'Lunch' });
    await sync(dana);
    await sync(link.taylor);
    expect(await titles(link.taylor)).toContain('Lunch');
  });

  test('[SHARING-519.1] [SHARING-524.1] leaves a copy that the request in the export file does not record, and keeps the request', async () => {
    const { dana, brisbane, osaka, link } = await danaWithACopy();
    // As when none of the copy's members is on the invite's card (SHARING-226.5).
    await asks(dana, link, { copyGroupId: null });
    const exported = await copyOfData(dana);
    await deletesItsCopy(dana, brisbane);
    const { arrives } = await startsToJoin(dana, link);

    await imports(dana, exported);
    expect(await arrives()).toEqual({ outcome: 'approved', reason: 'failed' });

    await expectSnackInACopy(dana, brisbane);
    expect(await strayEntries(dana, [osaka])).toEqual([]);
    expect(await dana.sharing.listJoinRequests(dana.database)).toMatchObject([
      { code: link.code },
    ]);
  });

  test("[SHARING-519.1] does not join by a request under the same invite that another phone's export file brings", async () => {
    const { invite, brisbane } = await danaIn();
    const casey = await phoneOf('Casey', invite);
    setClock(casey, LATER);
    await asks(casey, invite);
    const exported = await copyOfData(casey);
    const fresh = await phoneOf('Dana K.', invite);
    setClock(fresh, LATER);
    await asks(fresh, invite);
    const { arrives } = await startsToJoin(fresh, invite);

    await imports(fresh, exported);
    expect(await arrives()).not.toMatchObject({ outcome: 'joined' });

    expect(await hasGroup(fresh, brisbane)).toBe(false);
    expect(secureStoreEntry(fresh, keyEntry(brisbane, 1))).toBeUndefined();
    expect(await fresh.sharing.listJoinRequests(fresh.database)).toMatchObject([
      { code: invite.code, name: 'Casey' },
    ]);
  });
});

describe('the same link after a refused finish', () => {
  test('[SHARING-218.2] [SHARING-219.2] joins by the approval that still stands, as the member it was given for, though the data moved in has another user ID', async () => {
    const { invite, taylor, dana, brisbane } = await danaIn();
    const casey = await phoneOf('Casey', invite);
    setClock(casey, LATER);
    const { Casey } = await memberIds(taylor, brisbane);
    await approves(
      taylor,
      brisbane,
      await asks(casey, invite, { memberId: Casey }),
    );
    await asksForResult(casey, invite);
    await sync(casey);
    const tokyo = await sharesGroup(taylor, 'Tokyo');
    const fresh = await phoneOf('Dana K.', tokyo);
    setClock(fresh, LATER);
    const N = await asks(fresh, tokyo);

    const { received, newer } = await transfers(dana, fresh, {
      beforeReplace: async () => {
        await approves(taylor, tokyo.brisbane, N);
        setClock(fresh, LATER);
      },
      // The key of Brisbane changes, so the API takes the move for stale.
      afterWrite: async () => {
        expect(
          await on(taylor, () =>
            taylor.sharing.removeMemberDevices(
              taylor.database,
              brisbane,
              Casey,
            ),
          ),
        ).toMatchObject({ outcome: 'removed' });
        setClock(fresh, LATER);
      },
    });
    expect(received).toEqual({ outcome: 'not-moved' });
    expect(await hasGroup(newer, tokyo.brisbane)).toBe(false);
    expect(await devicesIn(tokyo.brisbane)).toContain(N);

    expect(await sends(newer, tokyo, { name: 'Dana' })).toMatchObject({
      kind: 'member',
    });
    expect(await asksForResult(newer, tokyo)).toMatchObject({
      outcome: 'joined',
    });

    await expectLunchReaches(newer, taylor, tokyo.brisbane);
    await sync(newer, tokyo.brisbane);
    expect(await membersAndYou(newer, tokyo.brisbane)).toEqual({
      members: ['Taylor', 'Dana K.'],
      you: ['Dana K.'],
    });
    expect(await membersAndYou(taylor, tokyo.brisbane)).toEqual({
      members: ['Taylor', 'Dana K.'],
      you: ['Taylor'],
    });
  });
});
