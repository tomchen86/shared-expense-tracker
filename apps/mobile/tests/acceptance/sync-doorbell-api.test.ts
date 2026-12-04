import { setTimeout as sleep } from 'node:timers/promises';
import type { Doorbell } from '../../src/sharing';
import {
  asks,
  endApprovalWorld,
  hasGroup,
  linesBy,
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
  apiUrl,
  mark,
  memberIds,
  setApiTime,
  setClock,
  sync,
  titles,
  type Phone,
} from './sync-loop-app';

// Runs in Node against the real API (sharing-approval-app): phones that keep a
// connection to their group's room learn of each other's changes with nothing done on
// them (ADR-0050; docs/specs/sync/spec.md, SYNC-360.2 to 374.1; docs/specs/sharing/spec.md,
// SHARING-390.2 to 393.1). Taylor's phone made Brisbane and Dana's phone joined it. Each
// phone keeps its connections through what the sharing capability gives the app,
// `startDoorbell`, over Node's own WebSocket and the real API's room. A test never syncs
// a phone, lists its requests or asks about its request to see a change: it waits until
// the phone has it. Only `Date` is faked here, so the phone's intervals run on real time:
// a notice that comes within 5 seconds of the sync an earlier notice started is acted on
// when those 5 seconds are up (SYNC-372.1, SHARING-392.1, SHARING-393.2), and whether an
// earlier notice started one is not for a test to know. So a wait lasts 15 seconds, three
// times the interval, and a test may take two of them.

jest.setTimeout(60_000);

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

const NodeWebSocket = globalThis.WebSocket;

/**
 * `WebSocket` as React Native gives it to the app, over Node's: the third argument
 * carries the headers of the upgrade, which the phone signs (SYNC-370.2).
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

const doorbells: Doorbell[] = [];

beforeEach(async () => {
  await startApprovalWorld();
  globalThis.WebSocket = PhoneWebSocket as typeof WebSocket;
});
afterEach(async () => {
  for (const doorbell of doorbells.splice(0)) doorbell.stop();
  globalThis.WebSocket = NodeWebSocket;
  await endApprovalWorld();
});

const LATER = NOW + MINUTE;

/** From now on `phone` keeps its connections, as the app does while it is in front. */
async function staysConnected(phone: Phone) {
  doorbells.push(
    await on(phone, async () =>
      phone.sharing.startDoorbell(phone.database, { apiUrl: apiUrl() }),
    ),
  );
}

/**
 * Waits until `check` holds, for up to 15 seconds: well past the 5 seconds a phone may
 * hold a notice back, so a correct phone passes whichever notice came first.
 */
async function eventually(check: () => Promise<void>) {
  const end = performance.now() + 15_000;
  for (;;) {
    try {
      await check();
      return;
    } catch (error) {
      if (performance.now() > end) throw error;
      await sleep(50);
    }
  }
}

interface Joined {
  invite: Inviting;
  taylor: Phone;
  dana: Phone;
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
  return { invite, taylor, dana, brisbane };
}

/**
 * Both phones keep their connections, and Taylor's has shown that its own is up: it has
 * the expense Dana's phone uploaded since. Whether the sync of the connection opening or
 * one a notice started brought it is not known, so the next notice to Taylor's phone may
 * have to wait out the 5 seconds: `eventually` allows for that.
 */
async function bothConnected(): Promise<Joined> {
  const joined = await danaIn();
  await staysConnected(joined.taylor);
  await staysConnected(joined.dana);
  await addExpense(joined.dana, { title: 'Supper' });
  await sync(joined.dana);
  await eventually(async () =>
    expect(await titles(joined.taylor)).toContain('Supper'),
  );
  return joined;
}

test("[SYNC-361.1] [SYNC-372.1] a connected phone has another phone's expense once that phone has uploaded it, with nothing done on the phone itself", async () => {
  const { taylor, dana } = await bothConnected();

  await addExpense(dana, { title: 'Taxi' });
  await sync(dana);

  await eventually(async () =>
    expect(await titles(taylor)).toEqual(['Dinner', 'Supper', 'Taxi']),
  );
});

test('[SYNC-361.1] [SYNC-372.1] the phone that uploaded is told of the other phone’s upload in turn', async () => {
  const { taylor, dana } = await bothConnected();

  await addExpense(taylor, { title: 'Coffee' });
  await sync(taylor);

  await eventually(async () =>
    expect(await titles(dana)).toEqual(['Coffee', 'Dinner', 'Supper']),
  );
});

test("[SHARING-391.1] [SHARING-392.1] a connected member's phone lists the group's requests once another phone has asked to join, with nothing done on it", async () => {
  const { invite, taylor, brisbane } = await bothConnected();
  // A mark in the log every phone shares, which is what `linesBy` reads from.
  const from = mark();
  const evan = await phoneOf('Evan', invite);

  await asks(evan, invite, { memberId: null });

  await eventually(async () =>
    expect(await linesBy(taylor, from)).toContain(
      `GET /groups/${brisbane}/requests`,
    ),
  );
  expect(
    (await linesBy(taylor, from)).filter((line) => line.endsWith('/events')),
  ).toEqual([]);
});

test('[SHARING-391.1] [SHARING-393.2] a phone that waits for approval joins once a member has approved it, with nothing done on it', async () => {
  const { invite, taylor, brisbane } = await bothConnected();
  const evan = await phoneOf('Evan', invite);
  setClock(evan, LATER);
  const E = await asks(evan, invite, { memberId: null });
  await staysConnected(evan);
  await sync(taylor);
  await sync(taylor);
  const request = (
    await on(taylor, () =>
      taylor.sharing.listReceivedJoinRequests(taylor.database, brisbane),
    )
  ).find(({ deviceId: by }) => by === E)!;

  expect(
    await on(taylor, () =>
      taylor.sharing.approveJoinRequest(taylor.database, brisbane, request),
    ),
  ).toEqual({ outcome: 'approved' });

  await eventually(async () => expect(await hasGroup(evan)).toBe(true));
  await eventually(async () =>
    expect(await titles(evan)).toEqual(['Dinner', 'Supper']),
  );
});

test('[SYNC-362.1] [SYNC-372.1] a connected phone that a member removes from the group has a read-only copy of it at once, with nothing done on the phone itself', async () => {
  const { taylor, dana, brisbane } = await bothConnected();
  const { Dana } = await memberIds(taylor);

  expect(
    await on(taylor, () =>
      taylor.sharing.removeMemberDevices(taylor.database, brisbane, Dana),
    ),
  ).toEqual({ outcome: 'removed' });

  await eventually(async () =>
    expect(
      await dana.sync.readOnlyCopyOf(dana.database, brisbane),
    ).toMatchObject({ reason: 'not-a-member' }),
  );
});
