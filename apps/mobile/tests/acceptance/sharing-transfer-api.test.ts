import {
  asks,
  endApprovalWorld,
  isMemberDevice,
  membersOn,
  on,
  phoneOf,
  startApprovalWorld,
  taylorInvites,
  type Inviting,
} from './sharing-approval-app';
import {
  MINUTE,
  NOW,
  addExpense,
  addPersonalExpense,
  apiSql,
  deviceId,
  keyEntry,
  keyOf,
  ledgerOf,
  secureStoreEntry,
  setApiTime,
  setClock,
  storedEvents,
  sync,
  titles,
  type Phone,
} from './sync-loop-app';

// Runs in Node against the real API (sharing-approval-app): a member makes a transfer
// code on the phone they have and moves to a new phone with it (ADR-0015, ADR-0048).
// Taylor's phone made Brisbane, Dana's phone joined it and is the one that is moved, and
// the new phone is one that has the app and nothing else. The phones do it through what
// the sharing capability gives the screen: `createTransferCode` and `moveWithTransferCode`.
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

// The phone's files, on this machine: what a transfer packs and what it downloads.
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

beforeEach(startApprovalWorld);
afterEach(endApprovalWorld);

const LATER = NOW + MINUTE;

interface Joined {
  invite: Inviting;
  taylor: Phone;
  dana: Phone;
  /** Dana's device ID. */
  D: string;
  brisbane: string;
}

/** Taylor's phone with Brisbane, and Dana's phone, which joined it as a new member. Every clock is at LATER. */
async function danaIn(): Promise<Joined> {
  const invite = await taylorInvites();
  const { taylor, brisbane } = invite;
  setApiTime(LATER);
  setClock(taylor, LATER);
  const dana = await phoneOf('Dana', invite);
  const D = await asks(dana, invite, { memberId: null });
  // Nothing unsent, and the cursor at the group's last number: an approval needs both.
  await sync(taylor);
  await sync(taylor);
  const request = (
    await on(taylor, () =>
      taylor.sharing.listReceivedJoinRequests(taylor.database, brisbane),
    )
  ).find(({ deviceId: by }) => by === D)!;
  expect(
    await on(taylor, () =>
      taylor.sharing.approveJoinRequest(taylor.database, brisbane, request),
    ),
  ).toEqual({ outcome: 'approved' });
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

/** The phone makes a transfer code, as Create Transfer Code does, and resolves with the code. */
async function makesCode(phone: Phone): Promise<string> {
  const made = await on(phone, () =>
    phone.sharing.createTransferCode(phone.database),
  );
  expect(made).toMatchObject({ outcome: 'created' });
  return (made as { code: string }).code;
}

/**
 * A phone that has the app and nothing else moves the old phone's data here with the
 * code, as Continue and then Replace do. Resolves with the phone as it is afterwards: its
 * local identity is the old phone's.
 */
async function movesTo(
  old: Phone,
  code: string,
  invite: Inviting,
): Promise<{ newer: Phone; N: string }> {
  const fresh = await phoneOf('Newer', invite);
  setClock(fresh, LATER);
  expect(
    await on(fresh, () =>
      fresh.sharing.moveWithTransferCode(
        fresh.database,
        code,
        (replace) => fresh.database.transaction(replace),
        async () => true,
      ),
    ),
  ).toEqual({ outcome: 'moved' });
  const newer = { ...fresh, identity: { ...old.identity } };
  return { newer, N: await deviceId(newer) };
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

describe('SHARING-341.1', () => {
  test('[SHARING-341.1] makes a code on another member’s phone after a transfer: its sync gets the key the new phone rotated to', async () => {
    const { invite, taylor, dana, brisbane } = await danaIn();
    const { newer } = await movesTo(dana, await makesCode(dana), invite);
    await sync(newer);
    await sync(newer);
    expect(await epochOf(brisbane)).toBe(2);
    // Taylor's phone has not synced since: it knows nothing of the new key.
    expect(secureStoreEntry(taylor, keyEntry(brisbane, 2))).toBeUndefined();

    await makesCode(taylor);

    expect(secureStoreEntry(taylor, keyEntry(brisbane, 2))).toBeDefined();
    expect(keyOf(taylor, brisbane, 2)).toEqual(keyOf(newer, brisbane, 2));
  });
});

describe('SHARING-360.1', () => {
  test('[SHARING-360.1] leaves the new phone the member the old phone was, with every phone’s ledger the same as before and the group under a new key', async () => {
    const { invite, taylor, dana, D, brisbane } = await danaIn();
    await addExpense(dana, { title: 'Supper' });
    await addPersonalExpense(dana, 'Coffee');
    await sync(dana);
    await sync(taylor);
    const before = await ledgerOf(taylor);
    const members = await membersOn(dana);

    const { newer, N } = await movesTo(dana, await makesCode(dana), invite);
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

  test('[SHARING-360.1] has, after its sync, what another member recorded between the code and the move', async () => {
    const { invite, taylor, dana } = await danaIn();
    const code = await makesCode(dana);
    await addExpense(taylor, { title: 'Taxi' });
    await sync(taylor);

    const { newer } = await movesTo(dana, code, invite);
    await sync(newer);
    await sync(newer);

    expect(await titles(newer)).toContain('Taxi');
  });

  test('[SHARING-360.1] syncs what each phone records afterwards, once each, under the new key', async () => {
    const { invite, taylor, dana, brisbane } = await danaIn();
    const { newer, N } = await movesTo(dana, await makesCode(dana), invite);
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

  test('[SHARING-360.1] leaves the old phone a read-only copy that knows it was moved, with no key, and its personal expenses as they were', async () => {
    const { invite, taylor, dana, brisbane } = await danaIn();
    await addPersonalExpense(dana, 'Coffee');
    const { newer } = await movesTo(dana, await makesCode(dana), invite);
    await sync(newer);
    await addExpense(taylor, { title: 'Tram' });
    await sync(taylor);

    await sync(dana);

    expect(await copyOn(dana, brisbane)).toMatchObject({
      reason: 'not-a-member',
      transferred: true,
    });
    expect(await titles(dana)).not.toContain('Tram');
    expect(secureStoreEntry(dana, keyEntry(brisbane, 1))).toBeUndefined();
    expect(await personalTitles(dana)).toEqual(['Coffee']);
    await addPersonalExpense(dana, 'Tea');
    expect(await personalTitles(dana)).toEqual(
      expect.arrayContaining(['Coffee', 'Tea']),
    );
  });

  test('[SHARING-360.1] gets the new key from the API when another member’s phone rotated first', async () => {
    const { invite, taylor, dana, brisbane } = await danaIn();
    const { newer } = await movesTo(dana, await makesCode(dana), invite);

    await sync(taylor);
    await sync(taylor);
    expect(await epochOf(brisbane)).toBe(2);
    await sync(newer);
    await sync(newer);

    expect(keyOf(newer, brisbane, 2)).toEqual(keyOf(taylor, brisbane, 2));
    expect(await ledgerOf(newer)).toEqual(await ledgerOf(taylor));
  });

  test('[SHARING-360.1] rotates the key itself in a group whose only member device it now is, and goes on uploading', async () => {
    const invite = await taylorInvites();
    const { taylor, brisbane } = invite;
    setApiTime(LATER);
    setClock(taylor, LATER);
    await sync(taylor);

    const { newer, N } = await movesTo(taylor, await makesCode(taylor), invite);
    await sync(newer);
    await sync(newer);

    expect(await epochOf(brisbane)).toBe(2);
    await addExpense(newer, { title: 'Lunch' });
    await sync(newer);
    const last = (await storedEvents(brisbane)).at(-1)!;
    expect(last).toMatchObject({ deviceId: N, epoch: 2 });
  });
});
