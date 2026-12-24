import {
  approvalsBy,
  asks,
  endApprovalWorld,
  isMemberDevice,
  membersOn,
  on,
  phoneOf,
  sendAs,
  startApprovalWorld,
  taylorInvites,
  type Inviting,
} from './sharing-approval-app';
import type { SyncStamp } from '@shared-expense/domain';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  HOUR,
  MINUTE,
  Prepared,
  answerNext,
  answerOn,
  downloads,
  everythingIn,
  goOffline,
  goOnline,
  loseAnswerOn,
  memberIds,
  noAnswerTo,
  refusals,
  restart,
  sentBy,
  editExpense,
  mark,
  unsent,
  uploadAs,
  uploads,
  uploadedContent,
  whenAnswered,
  sealed,
  renameGroup,
  NOW,
  addExpense,
  addPersonalExpense,
  apiSql,
  deviceId,
  keyEntry,
  keyOf,
  ledgerOf,
  secureStoreEntry,
  sent as everyRequest,
  setApiTime,
  setClock,
  storedContents,
  storedEvents,
  sync,
  titles,
  type Phone,
  type Upload,
} from './sync-loop-app';

// Runs in Node against the real API (sharing-approval-app): a member moves from the
// phone they have to a new one that shows its QR code (ADR-0015, ADR-0051). Taylor's
// phone made Brisbane, Dana's phone joined it and is the one that is moved, and the new
// phone is one that has the app and nothing else. The two phones run at once, each
// through what the sharing capability gives its side of the screen: `receiveMove` and
// `sendMove`. Their messages go through the real API's room, over Node's own WebSocket.
// No test here adds or removes a member device by hand.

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

// The phone's files, on this machine: what a move packs and what it receives.
jest.mock('../../src/storage/expo-files', () => {
  const fs = jest.requireActual<typeof import('node:fs')>('node:fs');
  const os = jest.requireActual<typeof import('node:os')>('node:os');
  const path = jest.requireActual<typeof import('node:path')>('node:path');
  const made: string[] = [];
  return {
    async createTemporaryDirectory() {
      made.push(fs.mkdtempSync(path.join(os.tmpdir(), 'transfer-api-')));
      return made.at(-1);
    },
    async removePath(target: string) {
      fs.rmSync(target, { recursive: true, force: true });
    },
    async removeTemporaryFiles() {
      for (const directory of made.splice(0))
        fs.rmSync(directory, { recursive: true, force: true });
    },
    async openDatabaseFile(file: string) {
      return jest
        .requireActual<typeof import('../../src/storage/node')>(
          '../../src/storage/node',
        )
        .openNodeDatabase(file);
    },
    async readFileBytes(file: string) {
      return new Uint8Array(fs.readFileSync(file));
    },
    async writeFileBytes(file: string, bytes: Uint8Array) {
      fs.writeFileSync(file, bytes);
    },
  };
});

const NodeWebSocket = globalThis.WebSocket;

/**
 * `WebSocket` as React Native gives it to the app, over Node's: the third argument
 * carries the headers of the upgrade, which the phone signs (SHARING-373.1, 377.1).
 */
class PhoneWebSocket extends NodeWebSocket {
  constructor(
    url: string | URL,
    protocols?: string | string[] | null,
    options?: { headers?: Record<string, string> },
  ) {
    super(url, {
      protocols: protocols ?? [],
      headers: options?.headers ?? {},
    } as unknown as string[]);
  }
}

beforeEach(async () => {
  await startApprovalWorld();
  globalThis.WebSocket = PhoneWebSocket as typeof WebSocket;
});
afterEach(async () => {
  globalThis.WebSocket = NodeWebSocket;
  await endApprovalWorld();
});

const LATER = NOW + MINUTE;

interface Joined {
  invite: Inviting;
  taylor: Phone;
  dana: Phone;
  /** Dana's device ID. */
  D: string;
  brisbane: string;
}

/** `member` approves the request of the device `applicant` as Requests does. */
async function approves(member: Phone, brisbane: string, applicant: string) {
  // Nothing unsent, and the cursor at the group's last number: an approval needs both.
  await sync(member);
  await sync(member);
  const request = (
    await on(member, () =>
      member.sharing.listReceivedJoinRequests(member.database, brisbane),
    )
  ).find(({ deviceId: by }) => by === applicant)!;
  expect(
    await on(member, () =>
      member.sharing.approveJoinRequest(member.database, brisbane, request),
    ),
  ).toEqual({ outcome: 'approved' });
}

/** Taylor's phone with Brisbane, and Dana's phone, which joined it as a new member. Every clock is at LATER. */
async function danaIn(): Promise<Joined> {
  const invite = await taylorInvites();
  const { taylor, brisbane } = invite;
  setApiTime(LATER);
  setClock(taylor, LATER);
  const dana = await phoneOf('Dana', invite);
  const D = await asks(dana, invite, { memberId: null });
  await approves(taylor, brisbane, D);
  expect(
    await on(dana, () =>
      dana.sharing.askJoinResult(dana.database, invite.code),
    ),
  ).toMatchObject({ outcome: 'joined' });
  setClock(dana, LATER);
  await sync(dana);
  await sync(taylor);
  return { invite, taylor, dana, D, brisbane };
}

/** A promise and the function that settles it, for what one phone's screen shows the other's user. */
function shown<V>() {
  let show!: (value: V) => void;
  const seen = new Promise<V>((resolve) => {
    show = resolve;
  });
  return { show, seen };
}

/** What a test has happen while the data is on its way to the new phone. */
interface Meanwhile {
  /** Once the data has arrived, before Replace is tapped. */
  beforeReplace?: () => Promise<void>;
  /** Once Replace is tapped, before the data is replaced. */
  beforeWrite?: () => Promise<void>;
  /** Once the data is replaced, before the finish request is sent. */
  afterWrite?: () => Promise<void>;
}

/**
 * The old phone moves to `fresh`, as the two sides of Move to a New Phone do it: the new
 * phone shows its pairing code and then its digits, the old phone is given the one as its
 * scanner reads it and the other as its user types them, and the new phone's user agrees
 * to replace its data. Resolves with how it ended on each side, and with the new phone as
 * it is once its data is replaced: its local identity is the old phone's.
 */
async function transfers(
  old: Phone,
  fresh: Phone,
  { beforeReplace, beforeWrite, afterWrite }: Meanwhile = {},
) {
  const pairing = shown<string>();
  const code = shown<string>();
  const receiving = on(fresh, () =>
    fresh.sharing.receiveMove(fresh.database, {
      showPairing: pairing.show,
      showCode: code.show,
      confirm: async () => {
        await beforeReplace?.();
        return true;
      },
      replaceLocalData: async (replace) => {
        await beforeWrite?.();
        await fresh.database.transaction(replace);
        await afterWrite?.();
      },
    }),
  );
  const sending = pairing.seen.then((read) =>
    on(old, () =>
      old.sharing.sendMove(old.database, read, { askCode: () => code.seen }),
    ),
  );
  const received = await receiving;
  const sent = await sending;
  const newer: Phone = { ...fresh, identity: { ...old.identity } };
  return { received, sent, newer, N: await deviceId(newer) };
}

/**
 * The old phone moves to a phone that has the app and nothing else, after `beforeReplace`
 * if a test has something happen first.
 */
async function movesTo(
  old: Phone,
  invite: Inviting,
  beforeReplace: (fresh: Phone) => Promise<void> = async () => undefined,
): Promise<{ newer: Phone; N: string }> {
  const fresh = await phoneOf('Newer', invite);
  setClock(fresh, LATER);
  const { received, sent, newer, N } = await transfers(old, fresh, {
    beforeReplace: () => beforeReplace(fresh),
  });
  expect(received).toEqual({ outcome: 'moved' });
  expect(sent).toEqual({ outcome: 'moved' });
  return { newer, N };
}

const epochOf = async (group: string) =>
  Number(
    (await apiSql()`SELECT epoch FROM groups WHERE id = ${group}`)[0].epoch,
  );

const copyOn = (phone: Phone, brisbane: string) =>
  phone.sync.readOnlyCopyOf(phone.database, brisbane);

const personalTitles = async (phone: Phone) =>
  (
    await phone.database.all<{ title: string }>(
      'SELECT title FROM expenses WHERE spaceId NOT IN (SELECT id FROM groups)',
    )
  ).map(({ title }) => title);

describe('SHARING-341.3', () => {
  test('[SHARING-341.3] moves another member’s phone after a move: its sync gets the key the new phone rotated to before it packs', async () => {
    const { invite, taylor, dana, brisbane } = await danaIn();
    const { newer } = await movesTo(dana, invite);
    await sync(newer);
    await sync(newer);
    expect(await epochOf(brisbane)).toBe(2);
    // Taylor's phone has not synced since: it knows nothing of the new key.
    expect(secureStoreEntry(taylor, keyEntry(brisbane, 2))).toBeUndefined();
    let keyBeforeReplace: Uint8Array | undefined;

    await movesTo(taylor, invite, async () => {
      // The bundle has arrived, and nothing is replaced yet: Taylor's phone still holds
      // its keys, the new one among them.
      keyBeforeReplace = keyOf(taylor, brisbane, 2);
    });

    expect(keyBeforeReplace).toEqual(keyOf(newer, brisbane, 2));
  });
});

describe('SHARING-360.2', () => {
  test('[SHARING-360.2] leaves the new phone the member the old phone was, with every phone’s ledger the same as before and the group under a new key', async () => {
    const { invite, taylor, dana, D, brisbane } = await danaIn();
    await addExpense(dana, { title: 'Supper' });
    await addPersonalExpense(dana, 'Coffee');
    await sync(dana);
    await sync(taylor);
    const before = await ledgerOf(taylor);
    const members = await membersOn(dana);

    const { newer, N } = await movesTo(dana, invite);
    await sync(newer);
    await sync(newer);
    await sync(taylor);
    await sync(taylor);

    expect(await ledgerOf(newer)).toEqual(before);
    expect(await ledgerOf(taylor)).toEqual(before);
    expect(before.members.map(({ name }) => name)).toEqual([
      'Taylor',
      'Casey',
      'Blake',
      'Dana',
    ]);
    expect(before.formerMembers).toEqual([]);
    // You are still Dana: her member keeps its ID and the user it had.
    expect(await membersOn(newer)).toEqual(members);
    expect(await isMemberDevice(brisbane, N)).toBe(true);
    expect(await isMemberDevice(brisbane, D)).toBe(false);
    expect(await epochOf(brisbane)).toBe(2);
    expect(await personalTitles(newer)).toContain('Coffee');
  });

  test('[SHARING-360.2] has, after its sync, what another member recorded between the bundle and Replace', async () => {
    const { invite, taylor, dana } = await danaIn();

    const { newer } = await movesTo(dana, invite, async () => {
      await addExpense(taylor, { title: 'Taxi' });
      await sync(taylor);
    });
    await sync(newer);
    await sync(newer);

    expect(await titles(newer)).toContain('Taxi');
  });

  test('[SHARING-360.2] syncs what each phone records afterwards, once each, under the new key', async () => {
    const { invite, taylor, dana, brisbane } = await danaIn();
    const { newer, N } = await movesTo(dana, invite);
    await sync(newer);
    await sync(taylor);
    const stored = (await storedEvents(brisbane)).length;

    await addExpense(newer, { title: 'Lunch' });
    await addExpense(taylor, { title: 'Tram' });
    for (const phone of [newer, taylor, newer, taylor]) await sync(phone);

    for (const phone of [newer, taylor]) {
      const all = await titles(phone);
      expect(all.filter((title) => title === 'Lunch')).toHaveLength(1);
      expect(all.filter((title) => title === 'Tram')).toHaveLength(1);
    }
    // Lunch and Tram, and what the rotation left each phone to send: both revoke the
    // invite Taylor's phone made before the old phone left the roster (SHARING-284.1).
    const added = (await storedEvents(brisbane)).slice(stored);
    expect(added.length).toBeGreaterThanOrEqual(2);
    expect(new Set(added.map(({ epoch }) => epoch))).toEqual(new Set([2]));
    expect(added.map(({ deviceId: by }) => by)).toContain(N);
    expect(added.map(({ deviceId: by }) => by)).toContain(
      await deviceId(taylor),
    );
  });

  test('[SHARING-360.2] [SHARING-383.1] leaves the old phone, as soon as the new one says it is done, a read-only copy that knows it was moved, with no key, and its personal expenses as they were', async () => {
    const { invite, taylor, dana, brisbane } = await danaIn();
    await addPersonalExpense(dana, 'Coffee');

    const { newer } = await movesTo(dana, invite);

    // The old phone synced when it was told: no sync of the test's own before this.
    expect(await copyOn(dana, brisbane)).toMatchObject({
      reason: 'not-a-member',
      transferred: true,
    });
    expect(secureStoreEntry(dana, keyEntry(brisbane, 1))).toBeUndefined();
    await sync(newer);
    await addExpense(taylor, { title: 'Tram' });
    await sync(taylor);
    await sync(dana);
    expect(await titles(dana)).not.toContain('Tram');
    expect(await personalTitles(dana)).toEqual(['Coffee']);
    await addPersonalExpense(dana, 'Tea');
    expect(await personalTitles(dana)).toEqual(
      expect.arrayContaining(['Coffee', 'Tea']),
    );
  });

  test('[SHARING-360.2] gets the new key from the API when another member’s phone rotated first', async () => {
    const { invite, taylor, dana, brisbane } = await danaIn();
    const { newer } = await movesTo(dana, invite);

    await sync(taylor);
    await sync(taylor);
    expect(await epochOf(brisbane)).toBe(2);
    await sync(newer);
    await sync(newer);

    expect(keyOf(newer, brisbane, 2)).toEqual(keyOf(taylor, brisbane, 2));
    expect(await ledgerOf(newer)).toEqual(await ledgerOf(taylor));
  });

  test('[SHARING-360.2] rotates the key itself in a group whose only member device it now is, and goes on uploading', async () => {
    const invite = await taylorInvites();
    const { taylor, brisbane } = invite;
    setApiTime(LATER);
    setClock(taylor, LATER);
    await sync(taylor);

    const { newer, N } = await movesTo(taylor, invite);
    await sync(newer);
    await sync(newer);

    expect(await epochOf(brisbane)).toBe(2);
    await addExpense(newer, { title: 'Lunch' });
    await sync(newer);
    const last = (await storedEvents(brisbane)).at(-1)!;
    expect(last).toMatchObject({ deviceId: N, epoch: 2 });
  });
});

/**
 * Brisbane with Taylor's and Dana's phones, and the new phone, which has asked to join it
 * as a new member. It has the invite link, and nobody has answered yet.
 */
async function danaKAsked() {
  const world = await danaIn();
  const fresh = await phoneOf('Dana K.', world.invite);
  setClock(fresh, LATER);
  const N = await asks(fresh, world.invite, { memberId: null });
  return { ...world, fresh, N };
}

describe('SHARING-352.3', () => {
  test('[SHARING-352.3] leaves the keys up to the last one that a join under way has saved, and no other key of the move, when the replacement fails, and the ledger it joins syncs', async () => {
    const { invite, taylor, dana, brisbane } = await danaIn();
    await dana.groups.createGroup(dana.database, 'Osaka', dana.identity);
    const osaka = (await dana.groups.listGroups(dana.database)).find(
      ({ name }) => name === 'Osaka',
    )!.id;
    expect(
      await on(dana, () => dana.sharing.prepareInvite(dana.database, osaka)),
    ).toMatchObject({ code: expect.any(String) });
    const joins = (phone: Phone, { code }: Inviting) =>
      on(phone, () => phone.sharing.askJoinResult(phone.database, code));
    const member = async (name: string) => {
      const phone = await phoneOf(name, invite);
      setClock(phone, LATER);
      await approves(taylor, brisbane, await asks(phone, invite));
      expect(await joins(phone, invite)).toMatchObject({ outcome: 'joined' });
      return phone;
    };
    /** The phone leaves Brisbane, and Dana's phone rotates its key to `epoch`. */
    const leaves = async (phone: Phone, epoch: number) => {
      await sync(phone);
      expect(
        await on(phone, () =>
          phone.sharing.leaveSharedGroup(phone.database, brisbane),
        ),
      ).toMatchObject({ outcome: 'left' });
      await sync(dana);
      await sync(dana);
      expect(secureStoreEntry(dana, keyEntry(brisbane, epoch))).toBeDefined();
    };
    const evan = await member('Evan');
    const fay = await member('Fay');
    await leaves(evan, 2);
    await sync(taylor);
    await sync(taylor);
    const made = await on(taylor, () =>
      taylor.sharing.prepareInvite(taylor.database, brisbane),
    );
    if (typeof made === 'string') throw new Error(`No invite: ${made}`);
    const second = { ...invite, code: made.code, secret: made.secret };
    const fresh = await phoneOf('Dana K.', second);
    setClock(fresh, LATER);
    await approves(
      taylor,
      brisbane,
      await asks(fresh, second, { memberId: null }),
    );

    // The join has saved its key, and the snapshot's content is on its way.
    const downloading = shown<void>();
    const arrives = shown<void>();
    whenAnswered('GET', async () => undefined);
    whenAnswered('GET', () => {
      downloading.show();
      return arrives.seen;
    });
    const joining = joins(fresh, second);
    await downloading.seen;
    const keys = () =>
      [
        keyEntry(brisbane, 1),
        keyEntry(brisbane, 2),
        keyEntry(brisbane, 3),
        keyEntry(osaka, 1),
      ].map((entry) => secureStoreEntry(fresh, entry) !== undefined);
    // An approval hands over the newest key only (SHARING-198.1).
    expect(keys()).toEqual([false, true, false, false]);
    // Dana's phone packs a key from before the join's, and one from after it.
    await leaves(fay, 3);
    let saved: boolean[] = [];

    const { received } = await transfers(dana, fresh, {
      beforeWrite: async () => {
        saved = keys();
        throw new Error('No room left on the phone');
      },
    });

    expect(received).toEqual({ outcome: 'failed', reason: 'not-written' });
    expect(saved).toEqual([true, true, true, true]);
    expect(keys()).toEqual([true, true, false, false]);
    arrives.show();
    expect(await joining).toEqual({ outcome: 'joined', groupId: brisbane });
    await addExpense(fresh, { title: 'Lunch' });
    await sync(fresh);
    await sync(taylor);
    expect(await titles(taylor)).toContain('Lunch');
  });
});

describe('SHARING-501.1', () => {
  /** Whom each of the group's members on `phone` has a phone as, by name: the user ID, or null. */
  const usersOn = async (phone: Phone) =>
    Object.fromEntries(
      (await membersOn(phone)).map(({ name, userId }) => [name, userId]),
    );
  /** Each phone has synced all there is, the rotation that the move calls for included. */
  async function settled(newer: Phone, taylor: Phone) {
    for (const phone of [newer, newer, taylor, taylor, newer, newer, taylor])
      await sync(phone);
  }
  /**
   * The new phone is Dana on both phones, and the member its request became is there with
   * no phone.
   */
  async function expectStillDana(
    { taylor, dana, D, brisbane, N }: Awaited<ReturnType<typeof danaKAsked>>,
    newer: Phone,
  ) {
    for (const phone of [newer, taylor]) {
      expect(await usersOn(phone)).toEqual({
        Taylor: taylor.identity.userId,
        Casey: null,
        Blake: null,
        Dana: dana.identity.userId,
        'Dana K.': null,
      });
      expect((await ledgerOf(phone)).formerMembers).toEqual([]);
      expect(await refusals(phone)).toEqual([]);
      expect(await copyOn(phone, brisbane)).toBeUndefined();
    }
    expect(await isMemberDevice(brisbane, N)).toBe(true);
    expect(await isMemberDevice(brisbane, D)).toBe(false);
  }
  /** The events of the new phone's own roster entry that it has uploaded. */
  const ownEntries = async (newer: Phone, brisbane: string, N: string) => {
    const uploaded = await storedEvents(brisbane);
    const contents = [
      await storedContents(brisbane, keyOf(newer, brisbane, 1)),
      await storedContents(brisbane, keyOf(newer, brisbane, 2)),
    ];
    return uploaded.filter(({ deviceId: by }, index) => {
      const event = contents[0][index] ?? contents[1][index];
      return by === N && event?.type === 'device' && event.id === N;
    });
  };

  test('[SHARING-501.1] [SHARING-502.1] finishes the move of a phone whose request to join was approved before the old phone packed its data, as the old phone’s member, and writes its entry once', async () => {
    const world = await danaKAsked();
    const { taylor, dana, fresh, brisbane, N } = world;
    await approves(taylor, brisbane, N);

    const { received, sent, newer } = await transfers(dana, fresh);

    expect([received, sent]).toEqual([
      { outcome: 'moved' },
      { outcome: 'moved' },
    ]);
    await settled(newer, taylor);
    await expectStillDana(world, newer);
    expect(await ownEntries(newer, brisbane, N)).toHaveLength(1);
  });

  test('[SHARING-501.1] finishes the move of a phone whose request to join is approved once its data has arrived, and tells it nothing', async () => {
    const world = await danaKAsked();
    const { taylor, dana, fresh, brisbane, N } = world;

    const { received, sent, newer } = await transfers(dana, fresh, {
      beforeReplace: async () => {
        await approves(taylor, brisbane, N);
        setClock(fresh, LATER + 1_000);
      },
    });

    expect([received, sent]).toEqual([
      { outcome: 'moved' },
      { outcome: 'moved' },
    ]);
    await settled(newer, taylor);
    await expectStillDana(world, newer);
  });

  test('[SHARING-502.1] goes back to the old phone’s member on every phone when the request is approved after Replace, while the finish cannot be sent', async () => {
    const world = await danaKAsked();
    const { taylor, dana, fresh, brisbane, N } = world;

    const { received, newer } = await transfers(dana, fresh, {
      beforeWrite: async () => goOffline(),
    });
    expect(received).toEqual({ outcome: 'waiting' });
    goOnline();
    setApiTime(LATER + 2 * MINUTE);
    setClock(taylor, LATER + 2 * MINUTE);
    await approves(taylor, brisbane, N);
    setApiTime(LATER + 3 * MINUTE);
    setClock(newer, LATER + 3 * MINUTE);

    await settled(newer, taylor);

    await expectStillDana(world, newer);
  });

  test('[SHARING-502.1] goes back to the old phone’s member on every phone when the phone that approves is 2 minutes ahead', async () => {
    const world = await danaKAsked();
    const { taylor, dana, fresh, brisbane, N } = world;

    const { received, newer } = await transfers(dana, fresh, {
      beforeReplace: async () => {
        setClock(taylor, LATER + 2 * MINUTE);
        await approves(taylor, brisbane, N);
        setClock(fresh, LATER + 1_000);
      },
    });

    expect(received).toEqual({ outcome: 'moved' });
    await settled(newer, taylor);
    await expectStillDana(world, newer);
  });

  test('[SHARING-502.1] goes back to the old phone’s member on every phone when the approval and the finish come on two pages', async () => {
    const world = await danaKAsked();
    const { taylor, dana, fresh, brisbane, N } = world;
    const { received, newer } = await transfers(dana, fresh, {
      beforeWrite: async () => goOffline(),
    });
    expect(received).toEqual({ outcome: 'waiting' });
    goOnline();
    setApiTime(LATER + 2 * MINUTE);
    setClock(taylor, LATER + 2 * MINUTE);
    await approves(taylor, brisbane, N);
    const approved = (await storedEvents(brisbane)).length;
    // More than a page holds (SYNC-57.3), between the approval's events and the finish's.
    for (const title of ['One', 'Two', 'Three', 'Four', 'Five'])
      await addExpense(taylor, { title, note: 'a'.repeat(60_000) });
    await sync(taylor);
    setApiTime(LATER + 3 * MINUTE);
    setClock(newer, LATER + 3 * MINUTE);
    const from = mark();

    await sync(newer);

    await settled(newer, taylor);
    await expectStillDana(world, newer);

    const finish = (await storedEvents(brisbane)).findIndex(
      ({ deviceId: by }) => by === N,
    );
    const pagesFrom = (await downloads(newer, from)).map((query) =>
      Number(new URLSearchParams(query).get('after')),
    );
    expect(
      pagesFrom.filter((cursor) => cursor >= approved && cursor <= finish),
    ).not.toEqual([]);
  });
});

describe('SHARING-503.1', () => {
  test('[SHARING-503.1] replaces nothing when the new phone finishes joining the group after Replace is tapped, and the ledger it joined goes on syncing', async () => {
    const { invite, taylor, dana, fresh, D, brisbane, N } = await danaKAsked();
    await addPersonalExpense(dana, 'Coffee');

    const { received, sent } = await transfers(dana, fresh, {
      beforeReplace: async () => {
        await approves(taylor, brisbane, N);
        setClock(fresh, LATER);
      },
      beforeWrite: async () => {
        expect(
          await on(fresh, () =>
            fresh.sharing.askJoinResult(fresh.database, invite.code),
          ),
        ).toMatchObject({ outcome: 'joined' });
      },
    });

    expect(received).toEqual({ outcome: 'member', groups: ['Brisbane'] });
    expect(sent).toEqual({ outcome: 'failed', reason: 'stopped' });
    expect(
      (await sentBy(fresh)).filter(({ path }) => path.endsWith('/finish')),
    ).toEqual([]);
    expect(await personalTitles(fresh)).toEqual([]);
    expect(await copyOn(fresh, brisbane)).toBeUndefined();
    expect(await isMemberDevice(brisbane, D)).toBe(true);
    await addExpense(fresh, { title: 'Lunch' });
    await sync(fresh);
    await sync(taylor);
    expect(await titles(taylor)).toContain('Lunch');
  });
});

describe('SHARING-504.1', () => {
  /** T+60,000 of the scenarios, when the phones move: their T is LATER, when Dana's phone has joined. */
  const AT = LATER + MINUTE;
  const MOVED = { outcome: 'moved' };
  const WAITING = { outcome: 'waiting' };

  /**
   * Brisbane with Taylor's and Dana's phones, after `before`, and the new phone, with every
   * clock and the API's time at AT.
   */
  async function ready(
    before: (dana: Phone) => Promise<void> = async () => undefined,
  ) {
    const world = await danaIn();
    await before(world.dana);
    const fresh = await phoneOf('Newer', world.invite);
    for (const phone of [world.taylor, world.dana, fresh]) setClock(phone, AT);
    setApiTime(AT);
    return { ...world, fresh };
  }

  /** The finish requests the phone has sent since `from`: the status it got, and each group's event. */
  async function finishes(
    phone: Phone,
    groups: string[] = [phone.brisbane],
    from = 0,
  ) {
    const requests = (await sentBy(phone, from)).filter(({ path }) =>
      /^\/transfers\/[^/]+\/finish$/.test(path),
    );
    return Promise.all(
      requests.map(async ({ status, body }) => {
        const { groups: listed } = JSON.parse(
          Buffer.from(body).toString('utf8'),
        ) as { groups: (Pick<Upload, 'events'> & { groupId: string })[] };
        const events = await Promise.all(
          groups.map(async (groupId) => {
            const { events: carried } = listed.find(
              (each) => each.groupId === groupId,
            )!;
            expect(carried).toHaveLength(1);
            const content = await uploadedContent(
              phone,
              keyOf(phone, groupId),
              { epoch: 1, events: carried } as Upload,
              0,
              groupId,
            );
            return { id: carried[0].id, stamp: content!.stamp };
          }),
        );
        return { status, events };
      }),
    );
  }

  /** The roster entry of the device `N` as the phone's local data has it: whom it represents, and since when. */
  const entryOn = (phone: Phone, N: string, groupId = phone.brisbane) =>
    everythingIn(phone)
      .sync_records.map(
        (row) =>
          JSON.parse(row) as Record<
            'type' | 'id' | 'groupId' | 'record',
            string
          >,
      )
      .filter(
        (row) =>
          row.type === 'device' && row.id === N && row.groupId === groupId,
      )
      .map(({ record }) => {
        const { member } = (
          JSON.parse(record) as {
            units: {
              member: { value: { memberId: string } | null; stamp: SyncStamp };
            };
          }
        ).units;
        return { memberId: member.value?.memberId, stamp: member.stamp };
      })[0];

  /** Taylor's phone has applied the new phone's roster entry with this stamp, so that it is Dana's phone there. */
  async function expectTaken(taylor: Phone, N: string, stamp: SyncStamp) {
    await sync(taylor);
    expect(await refusals(taylor)).toEqual([]);
    expect(entryOn(taylor, N)).toEqual({
      memberId: (await memberIds(taylor)).Dana,
      stamp,
    });
  }

  test('[SHARING-504.1] sends the event of a phone whose clock was an hour ahead at Replace again with a new stamp, which the phone keeps and the other phone applies', async () => {
    const { taylor, dana, fresh } = await ready();

    // Both phones run on the clock that was set last, so what the old phone makes of the
    // hour is not looked at.
    const { received, newer, N } = await transfers(dana, fresh, {
      beforeReplace: async () => setClock(fresh, AT + HOUR),
    });

    expect(received).toEqual(MOVED);
    const [first, again, ...more] = await finishes(newer);
    expect(more).toEqual([]);
    const { id } = first.events[0];
    const stamp = { ms: AT, counter: 0, device: N };
    expect(first).toEqual({
      status: 401,
      events: [{ id, stamp: { ms: AT + HOUR, counter: 0, device: N } }],
    });
    expect(again).toEqual({ status: 200, events: [{ id, stamp }] });
    expect(entryOn(newer, N)).toMatchObject({ stamp });
    // The sync that follows the move ends on the new phone's own clock.
    await sync(newer);
    await expectTaken(taylor, N, stamp);
  });

  test('[SHARING-504.1] sends the new stamp the first time when another request has corrected the clock since Replace', async () => {
    const { taylor, dana, fresh, brisbane } = await ready();
    const { received, newer, N } = await transfers(dana, fresh, {
      beforeReplace: async () => setClock(fresh, AT + HOUR),
      beforeWrite: async () => goOffline(),
    });
    expect(received).toEqual(WAITING);
    goOnline();
    setApiTime(AT + MINUTE);
    setClock(newer, AT + HOUR + MINUTE);
    const from = mark();
    // Refused for the clock, sent again, and refused since the move is not done.
    await on(newer, () =>
      newer.sharing.listReceivedJoinRequests(newer.database, brisbane),
    ).catch(() => undefined);
    expect((await sentBy(newer, from)).map(({ status }) => status)).toEqual([
      401, 403,
    ]);

    await sync(newer);

    const stamp = { ms: AT + MINUTE, counter: 0, device: N };
    expect(await finishes(newer, [brisbane], from)).toEqual([
      { status: 200, events: [{ id: expect.any(String), stamp }] },
    ]);
    await expectTaken(taylor, N, stamp);
  });

  test('[SHARING-504.1] [SYNC-86.3] keeps the stamp it sent, and checks it again at the next sync, when the request sent again is refused for the clock too', async () => {
    const { taylor, dana, fresh, brisbane } = await ready();
    const { received, newer, N } = await transfers(dana, fresh, {
      beforeReplace: async () => setClock(fresh, AT + HOUR),
      afterWrite: async () => {
        for (const serverTimeMs of [AT + HOUR / 2, AT])
          answerOn('POST', '/transfers/', 401, {
            error: 'clock',
            serverTimeMs,
          });
      },
    });
    expect(received).toEqual(WAITING);
    // Every place on the phone has the stamp of the request sent again: the record, the
    // event that waits, and the latest stamp, which the next change follows.
    const resent = { ms: AT + HOUR / 2, counter: 0, device: N };
    expect(entryOn(newer, N)).toMatchObject({ stamp: resent });
    await addExpense(newer, { title: 'Lunch' });
    expect(
      (await unsent(newer, brisbane)).map(({ content }) => content.stamp),
    ).toEqual([resent, { ...resent, counter: 1 }]);
    setApiTime(AT + MINUTE);
    setClock(newer, AT + HOUR + MINUTE);

    await sync(newer);

    const sent = await finishes(newer);
    expect(sent.map(({ status }) => status)).toEqual([401, 401, 200]);
    expect(new Set(sent.map(({ events }) => events[0].id)).size).toBe(1);
    expect(sent.map(({ events }) => events[0].stamp)).toEqual([
      { ms: AT + HOUR, counter: 0, device: N },
      resent,
      { ms: AT + MINUTE, counter: 0, device: N },
    ]);
    // Lunch, stamped while the clock was ahead, does not hold the new stamp back.
    await expectTaken(taylor, N, sent[2].events[0].stamp);
    expect(await titles(taylor)).toContain('Lunch');
  });

  test('[SHARING-504.1] replaces the stamp too when the refusal of an earlier request never reached the phone', async () => {
    const { taylor, dana, fresh } = await ready();
    const { received, newer, N } = await transfers(dana, fresh, {
      beforeReplace: async () => setClock(fresh, AT + HOUR),
      afterWrite: async () => loseAnswerOn('POST', '/transfers/'),
    });
    expect(received).toEqual(WAITING);
    setApiTime(AT + MINUTE);
    setClock(newer, AT + HOUR + MINUTE);

    await sync(newer);

    const sent = await finishes(newer);
    expect(sent.map(({ status }) => status)).toEqual([undefined, 401, 200]);
    const stamp = { ms: AT + MINUTE, counter: 0, device: N };
    expect(sent[2].events).toEqual([{ id: sent[0].events[0].id, stamp }]);
    await expectTaken(taylor, N, stamp);
  });

  test('[SHARING-504.1] replaces the stamp too when the request goes out again after too many requests, and the clock has gone back while the phone waited', async () => {
    const { taylor, dana, fresh } = await ready();
    const moving = transfers(dana, fresh, {
      beforeReplace: async () => setClock(fresh, AT + 9 * MINUTE),
      afterWrite: async () => {
        setClock(fresh, AT + 4.5 * MINUTE);
        answerOn('POST', '/transfers/', 429, {
          error: 'too-many-requests',
          retryAfterMs: 1_000,
        });
      },
    });
    const refused = () => everyRequest().some(({ status }) => status === 429);
    for (let tries = 0; tries < 300 && !refused(); tries += 1) await sleep(10);
    expect(refused()).toBe(true);
    // The phone waits by now: what it checked before that does not count.
    await sleep(200);
    setClock(fresh, AT);

    const { received, newer, N } = await moving;

    expect(received).toEqual(MOVED);
    const [first, again, ...more] = await finishes(newer);
    expect(more).toEqual([]);
    const { id } = first.events[0];
    const stamp = { ms: AT, counter: 0, device: N };
    expect(first).toEqual({
      status: 429,
      events: [{ id, stamp: { ms: AT + 9 * MINUTE, counter: 0, device: N } }],
    });
    expect(again).toEqual({ status: 200, events: [{ id, stamp }] });
    expect(entryOn(newer, N)).toMatchObject({ stamp });
    await expectTaken(taylor, N, stamp);
  });

  test('[SHARING-504.1] replaces the stamp of every group’s event, one after another', async () => {
    let tokyo = '';
    const { dana, fresh, brisbane } = await ready(async (phone) => {
      await phone.groups.createGroup(phone.database, 'Tokyo', phone.identity);
      tokyo = (await phone.groups.listGroups(phone.database)).find(
        ({ name }) => name === 'Tokyo',
      )!.id;
      expect(
        await on(phone, () =>
          phone.sharing.prepareInvite(phone.database, tokyo),
        ),
      ).toMatchObject({ code: expect.any(String) });
    });

    const { received, newer, N } = await transfers(dana, fresh, {
      beforeReplace: async () => setClock(fresh, AT + HOUR),
    });

    expect(received).toEqual(MOVED);
    const [first, again] = await finishes(newer, [brisbane, tokyo]);
    expect([first.status, again.status]).toEqual([401, 200]);
    expect(again.events.map(({ id }) => id)).toEqual(
      first.events.map(({ id }) => id),
    );
    // In the order the phone wrote them, which their first stamps tell.
    const later = Number(
      first.events[1].stamp.counter > first.events[0].stamp.counter,
    );
    expect(first.events.map(({ stamp }) => stamp.ms)).toEqual([
      AT + HOUR,
      AT + HOUR,
    ]);
    expect(again.events[1 - later].stamp).toEqual({
      ms: AT,
      counter: 0,
      device: N,
    });
    expect(again.events[later].stamp).toEqual({
      ms: AT + 1,
      counter: 0,
      device: N,
    });
  });

  test.each([
    ['keeps a stamp that is 5 minutes ahead', 5 * MINUTE, 5 * MINUTE],
    ['replaces one that is a millisecond more', 5 * MINUTE + 1, 0],
  ])('[SHARING-504.1] %s', async (_case, ahead, sentAhead) => {
    const { dana, fresh } = await ready();
    const { received, newer, N } = await transfers(dana, fresh, {
      beforeReplace: async () => setClock(fresh, AT + ahead),
      beforeWrite: async () => goOffline(),
    });
    expect(received).toEqual(WAITING);
    expect(entryOn(newer, N)).toMatchObject({ stamp: { ms: AT + ahead } });
    goOnline();
    setClock(newer, AT);
    const from = mark();

    await sync(newer);

    expect(await finishes(newer, undefined, from)).toEqual([
      {
        status: 200,
        events: [
          {
            id: expect.any(String),
            stamp: { ms: AT + sentAhead, counter: 0, device: N },
          },
        ],
      },
    ]);
  });

  test('[SHARING-504.1] sends the same event with the same stamp when the move was finished, its answer was lost, and the clock has jumped ahead since', async () => {
    const { taylor, dana, fresh, brisbane } = await ready();
    const { received, newer, N } = await transfers(dana, fresh, {
      afterWrite: async () => loseAnswerOn('POST', '/transfers/'),
    });
    expect(received).toEqual(WAITING);
    expect(await isMemberDevice(brisbane, N)).toBe(true);
    setApiTime(AT + MINUTE);
    setClock(newer, AT + HOUR + MINUTE);

    await sync(newer);

    const sent = await finishes(newer);
    const stamp = { ms: AT, counter: 0, device: N };
    const events = [{ id: sent[0].events[0].id, stamp }];
    expect(sent).toEqual([
      { status: undefined, events },
      { status: 401, events },
      { status: 200, events },
    ]);
    expect(await copyOn(newer, brisbane)).toBeUndefined();
    await sync(newer);
    expect(entryOn(newer, N)).toMatchObject({ stamp });
    await expectTaken(taylor, N, stamp);
  });

  test('[SHARING-504.1] leaves both phones with the stamp the API stored when it was between 5 and 10 minutes ahead', async () => {
    const { taylor, dana, fresh, brisbane } = await ready();
    const { received, newer, N } = await transfers(dana, fresh, {
      beforeReplace: async () => setClock(fresh, AT + 9 * MINUTE),
      afterWrite: async () => {
        setClock(fresh, AT + 4.5 * MINUTE);
        loseAnswerOn('POST', '/transfers/');
      },
    });
    expect(received).toEqual(WAITING);
    const stored = { ms: AT + 9 * MINUTE, counter: 0, device: N };
    const inTheApi = await storedContents(brisbane, keyOf(newer, brisbane));
    expect(inTheApi.at(-1)).toMatchObject({ id: N, stamp: stored });
    setClock(newer, AT + HOUR);

    await sync(newer);

    const last = (await finishes(newer)).at(-1)!;
    expect(last).toEqual({
      status: 200,
      events: [
        {
          id: (await finishes(newer))[0].events[0].id,
          stamp: { ms: AT, counter: 0, device: N },
        },
      ],
    });
    await sync(newer);
    expect(entryOn(newer, N)).toMatchObject({ stamp: stored });
    await expectTaken(taylor, N, stored);
  });
});

describe('SHARING-490.1', () => {
  /** Taylor's phone, Brisbane's only member device. It made the invite and has approved no request, so the roster has no entry for it. */
  async function taylorAlone(): Promise<Inviting> {
    const invite = await taylorInvites();
    setApiTime(LATER);
    setClock(invite.taylor, LATER);
    await sync(invite.taylor);
    return invite;
  }

  /** The codes of the invites the phone holds for Brisbane. */
  const invitesHeld = async (phone: Phone) =>
    (
      await phone.database.all<{ id: string }>(
        'SELECT id FROM group_invites WHERE groupId = ?',
        [phone.brisbane],
      )
    ).map(({ id }) => id);

  /** The phone makes an invite; its code. */
  async function invites(phone: Phone, group: string) {
    const made = await on(phone, () =>
      phone.sharing.prepareInvite(phone.database, group),
    );
    if (typeof made === 'string') throw new Error(`No invite: ${made}`);
    return made.code;
  }

  /** How each revocation of the invite that the phone has sent was answered: the status, or undefined for no answer. */
  const revocationsOf = async (code: string, phone: Phone) =>
    (await sentBy(phone))
      .filter(
        ({ method, path }) =>
          method === 'DELETE' && path.endsWith(`/invites/${code}`),
      )
      .map(({ status }) => status);

  test('[SHARING-490.1] revokes the invite of an only phone that moved, which no roster entry names, and not the one the new phone makes next', async () => {
    const invite = await taylorAlone();
    const { taylor, brisbane, code } = invite;

    const { newer } = await movesTo(taylor, invite);
    await sync(newer);
    await sync(newer);

    expect(await revocationsOf(code, newer)).toEqual([200]);
    expect(await invitesHeld(newer)).toEqual([]);
    // The event that deletes it has gone up.
    expect(await unsent(newer)).toEqual([]);
    expect(
      await storedContents(brisbane, keyOf(newer, brisbane, 2)),
    ).toContainEqual(
      expect.objectContaining({ type: 'invite', id: code, deleted: true }),
    );
    // The old phone still knows the link, which opens nothing now.
    expect(await sendAs(taylor, 'GET', `/invites/${code}`)).toEqual({
      status: 404,
      body: { error: 'no-invite' },
    });

    const next = await invites(newer, brisbane);
    await sync(newer);
    await sync(newer);
    expect(next).not.toBe(code);
    expect(await revocationsOf(next, newer)).toEqual([]);
    expect(await invitesHeld(newer)).toEqual([next]);
  });

  test('[SHARING-490.1] keeps that invite, with no deletion written, while its revocation gets no answer, and revokes it after a later sync, though the app has started again', async () => {
    const invite = await taylorAlone();
    const { taylor, code } = invite;
    noAnswerTo('DELETE', 2);

    const { newer } = await movesTo(taylor, invite);
    await sync(newer);

    expect(await revocationsOf(code, newer)).toContain(undefined);
    expect(await invitesHeld(newer)).toEqual([code]);
    expect(await unsent(newer)).toEqual([]);

    const again = await restart(newer);
    await sync(again);
    await sync(again);

    expect((await revocationsOf(code, again)).at(-1)).toBe(200);
    expect(await invitesHeld(again)).toEqual([]);
  });

  test('[SHARING-490.1] revokes an invite the old phone makes after it has sent its data', async () => {
    const invite = await taylorAlone();
    const { taylor, brisbane } = invite;
    // The link is turned off, so that the next one has a code of its own.
    await on(taylor, () =>
      // The phone started last is Taylor's, so these are its modules.
      jest
        .requireActual<typeof import('../../src/sharing/invites')>(
          '../../src/sharing/invites',
        )
        .revokeInvite(taylor.database, brisbane, invite.code),
    );
    await sync(taylor);
    let late = '';

    const { newer } = await movesTo(taylor, invite, async (fresh) => {
      // The old phone's clock is a minute on, so the invite is stamped later than the
      // entry the new phone writes for itself next.
      setClock(taylor, LATER + MINUTE);
      late = await invites(taylor, brisbane);
      await sync(taylor);
      setClock(fresh, LATER);
    });
    await sync(newer);
    await sync(newer);

    expect(await revocationsOf(late, newer)).toEqual([200]);
    expect(await invitesHeld(newer)).toEqual([]);
  });

  test('[SHARING-490.1] offers and gives no approval of a request under that invite while it is not revoked', async () => {
    const invite = await taylorAlone();
    const { taylor, brisbane } = invite;
    const evan = await phoneOf('Evan', invite);
    const E = await asks(evan, invite);
    // The new phone cannot revoke the invite for now.
    noAnswerTo('DELETE', 8);
    const { newer } = await movesTo(taylor, invite);
    await sync(newer);
    const request = (
      await on(newer, () =>
        newer.sharing.listReceivedJoinRequests(newer.database, brisbane),
      )
    ).find(({ deviceId: by }) => by === E)!;

    // What the request's menu asks before it shows Approve.
    expect(
      await on(newer, () =>
        // The phone started last is the new one, so these are its modules.
        jest
          .requireActual<typeof import('../../src/sharing/join-decisions')>(
            '../../src/sharing/join-decisions',
          )
          .joinRequestDecision(newer.database, brisbane, request),
      ),
    ).toMatchObject({ reason: 'revoking' });
    expect(
      await on(newer, () =>
        newer.sharing.approveJoinRequest(newer.database, brisbane, request),
      ),
    ).toMatchObject({ outcome: 'cannot-approve', reason: 'revoking' });

    expect(await approvalsBy(newer)).toEqual([]);
    expect(await isMemberDevice(brisbane, E)).toBe(false);
  });

  test('[SHARING-490.1] [SHARING-284.1] revokes the invite another member’s phone, which the roster names, made before a move, and keeps the one it makes after it', async () => {
    const { invite, taylor, dana, brisbane } = await danaIn();
    const { newer } = await movesTo(dana, invite);
    await sync(newer);
    // Dana's old phone, which has left, knew that link.
    expect(await revocationsOf(invite.code, newer)).toEqual([200]);
    await sync(taylor);
    const next = await invites(taylor, brisbane);
    expect(next).not.toBe(invite.code);
    await sync(taylor);

    await sync(newer);
    await sync(newer);

    expect(await invitesHeld(newer)).toEqual([next]);
    expect(await revocationsOf(next, newer)).toEqual([]);
  });
});

test.each([1, 2])(
  '[SHARING-341.3] [SYNC-486.1] move preflight first uploads on pass %i and cannot pack uncovered confirmations',
  async (pass) => {
    const { dana, D, brisbane } = await danaIn();
    const key = keyOf(dana, brisbane);
    setClock(dana, LATER + 1);
    await addExpense(dana, { title: 'Flight', note: 'Window seat' });
    const [flight] = await unsent(dana);
    setClock(dana, LATER + 2);
    await editExpense(dana, 'Flight', { note: 'Aisle' });
    await renameGroup(dana, 'Trip');
    const queue = await unsent(dana);
    const [, edit, trip] = queue;
    const held = { ms: LATER + 300_000, counter: 0, device: D };
    expect(edit.content.stamp.ms).toBeLessThan(held.ms);
    const original = { ...flight.content, stamp: held };
    const envelope = {
      deviceId: D,
      eventId: flight.id,
      groupId: brisbane,
      epoch: 1,
    };
    await uploadAs(dana, key, [
      new Prepared(flight.id, sealed(key, envelope, original)),
      {
        version: 2,
        type: 'group',
        id: brisbane,
        stamp: held,
        units: { name: { value: 'Later' } },
      },
    ]);
    const cursor = (await storedEvents(brisbane)).at(-2)!.sequence;
    const start = mark();
    // A response ends this sync without uploading. No response would end the move.
    if (pass === 2) answerNext('GET', 503, { error: 'unavailable' });
    // A valid pairing code is enough: the old phone must stop before opening the room.
    const pairing = 'semove1-' + 'a'.repeat(64) + '-' + 'b'.repeat(64);
    const result = await on(dana, () =>
      dana.sharing.sendMove(dana.database, pairing, {
        askCode: async () => {
          throw new Error('Unexpected room');
        },
      }),
    );
    expect(result).toEqual({ outcome: 'failed', reason: 'unsent' });
    const path = `/groups/${brisbane}/events`;
    const first = path + '?after=' + (cursor - 1);
    const blocked = path + '?after=' + cursor;
    expect(
      (await sentBy(dana, start)).map((r) => [r.method, r.path, r.status]),
    ).toEqual([
      ...(pass === 2 ? [['GET', first, 503]] : []),
      ['GET', first, 200],
      ['POST', path, 200],
      ['GET', blocked, 200],
      ...(pass === 1 ? [['GET', blocked, 200]] : []),
    ]);
    const batches = await uploads(dana, start);
    expect(batches.map((batch) => batch.events.map((row) => row.id))).toEqual([
      queue.map((row) => row.id),
    ]);
    expect(await uploadedContent(dana, key, batches[0], 0)).toEqual(original);
    expect(await uploadedContent(dana, key, batches[0], 1)).toEqual({
      ...edit.content,
      units: { note: { value: 'Aisle', base: held } },
    });
    expect(await uploadedContent(dana, key, batches[0], 2)).toEqual(
      trip.content,
    );
    expect(await unsent(dana)).toEqual([]);
    expect((await storedEvents(brisbane)).slice(-4)).toMatchObject([
      { sequence: cursor, deviceId: D, eventId: flight.id, epoch: 1 },
      { sequence: cursor + 1, epoch: 1 },
      { sequence: cursor + 2, deviceId: D, eventId: edit.id, epoch: 1 },
      { sequence: cursor + 3, deviceId: D, eventId: trip.id, epoch: 1 },
    ]);
  },
);
