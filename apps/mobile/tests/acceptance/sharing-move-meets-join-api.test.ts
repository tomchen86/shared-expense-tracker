import { setTimeout as sleep } from 'node:timers/promises';
import { asks, hasGroup, membersOn, on, phoneOf } from './sharing-approval-app';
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
  transfers,
} from './sharing-move-app';
import {
  addExpense,
  addPersonalExpense,
  apiSql,
  deviceId,
  keyEntry,
  ledgerOf,
  loseAnswerOn,
  mark,
  memberIds,
  secureStoreEntry,
  sentBy,
  setClock,
  sync,
  titles,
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

/** The paths the phone has sent requests with `method` to, without the move's own ID. */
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

describe('SHARING-516.1 to 518.1', () => {
  /**
   * Dana's phone, which is in Brisbane and in Osaka, and the new phone, which has the
   * personal expense Tea and has asked to take over Dana in Brisbane.
   */
  async function danaAskedFor() {
    const world = await danaIn();
    const { invite, taylor, dana, brisbane } = world;
    const osaka = (await sharesGroup(dana, 'Osaka')).brisbane;
    await addPersonalExpense(dana, 'Coffee');
    const fresh = await phoneOf('Dana K.', invite);
    setClock(fresh, LATER);
    await addPersonalExpense(fresh, 'Tea');
    const { Dana } = await memberIds(taylor, brisbane);
    const N = await asks(fresh, invite, { memberId: Dana, takeover: true });
    return { ...world, osaka, fresh, N };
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

  test('[SHARING-517.1] replaces nothing when a member has approved the takeover before Replace, and the new phone goes on to join by it', async () => {
    const { taylor, dana, D, brisbane, osaka, fresh, N } = await danaAskedFor();

    const { received, sent } = await transfers(dana, fresh, {
      beforeReplace: async () => {
        await approves(taylor, brisbane, N);
        setClock(fresh, LATER);
      },
    });

    expect(received).toEqual({ outcome: 'member', groups: ['Brisbane'] });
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
  });

  test.each([
    ['the group keys are saved', 'beforeWrite'],
    ['the data is replaced', 'afterWrite'],
  ] as const)(
    '[SHARING-516.1] finishes the move, of every group, when a member answers the takeover only once %s: nothing is left to approve',
    async (_, moment) => {
      const { taylor, dana, brisbane, osaka, fresh, N } = await danaAskedFor();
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

  test('[SHARING-516.1] cancels a request that must choose again, which the API may hold as a takeover though the phone never got its answer', async () => {
    const { invite, taylor, dana, brisbane } = await danaIn();
    const osaka = (await sharesGroup(dana, 'Osaka')).brisbane;
    const { Casey } = await memberIds(taylor, brisbane);
    const fresh = await phoneOf('Dana K.', invite);
    setClock(fresh, LATER);
    const N = await asks(fresh, invite, { memberId: Casey });
    const casey = await phoneOf('Casey', invite);
    setClock(casey, LATER);
    await approves(
      taylor,
      brisbane,
      await asks(casey, invite, { memberId: Casey }),
    );
    expect(
      await on(casey, () =>
        casey.sharing.askJoinResult(casey.database, invite.code),
      ),
    ).toMatchObject({ outcome: 'joined' });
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
    expect(
      await on(fresh, () =>
        fresh.sharing.askJoinResult(fresh.database, invite.code),
      ),
    ).toEqual({ outcome: 'choose-again' });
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

  test('[SHARING-516.1] [SHARING-517.1] cancels every request to take over a member until one turns out to be approved, whichever member and group it is for', async () => {
    const { taylor, dana, D, brisbane, fresh, N } = await danaAskedFor();
    const { tokyo, Casey } = await tokyoWithCasey(taylor);
    setClock(fresh, LATER);
    await asks(fresh, tokyo, {
      groupName: 'Tokyo',
      memberId: Casey,
      takeover: true,
    });

    const { received, sent } = await transfers(dana, fresh, {
      beforeReplace: async () => {
        await approves(taylor, tokyo.brisbane, N);
        setClock(fresh, LATER);
      },
    });

    expect(received).toEqual({ outcome: 'member', groups: ['Tokyo'] });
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

    expect(received).toEqual({ outcome: 'failed', reason: 'not-written' });
    expect(sent).toEqual(STOPPED);
    expect(await finishesOf(fresh)).toEqual([]);
    expect(await personalTitles(fresh)).toEqual(['Tea']);
    expect(secureStoreEntry(fresh, keyEntry(brisbane, 1))).toBeUndefined();
    expect(await fresh.sharing.listJoinRequests(fresh.database)).toMatchObject([
      { code: invite.code, takeover: true, sent: 1 },
    ]);
    expect(await devicesIn(brisbane)).toContain(D);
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
    expect(await pathsOf(newer, 'DELETE')).toEqual([]);
  });
});
