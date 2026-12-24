import {
  asks,
  endApprovalWorld,
  on,
  phoneOf,
  startApprovalWorld,
  taylorInvites,
  type Inviting,
} from './sharing-approval-app';
import {
  MINUTE,
  NOW,
  apiSql,
  deviceId,
  keyOf,
  setApiTime,
  setClock,
  sync,
  type Phone,
} from './sync-loop-app';

// The tests of moving to a new phone run the code of both phones in Node against the real
// API (sharing-approval-app): each phone goes through what the sharing capability gives its
// side of the screen, `receiveMove` and `sendMove`, and their messages go through the real
// API's room, over Node's own WebSocket.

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

/** Each test starts its own API and leaves nothing: call it at the top of a test file. */
export function inAWorldOfMoves() {
  beforeEach(async () => {
    await startApprovalWorld();
    globalThis.WebSocket = PhoneWebSocket as typeof WebSocket;
  });
  afterEach(async () => {
    globalThis.WebSocket = NodeWebSocket;
    await endApprovalWorld();
  });
}

/** The time of both phones and the API once Dana's phone has joined. */
export const LATER = NOW + MINUTE;

export interface Joined {
  invite: Inviting;
  taylor: Phone;
  dana: Phone;
  /** Dana's device ID. */
  D: string;
  brisbane: string;
}

/** `member` approves the request of the device `applicant` as Requests does. */
export async function approves(
  member: Phone,
  groupId: string,
  applicant: string,
) {
  // Nothing unsent, and the cursor at the group's last number: an approval needs both.
  await sync(member, groupId);
  await sync(member, groupId);
  const request = (
    await on(member, () =>
      member.sharing.listReceivedJoinRequests(member.database, groupId),
    )
  ).find(({ deviceId: by }) => by === applicant)!;
  expect(
    await on(member, () =>
      member.sharing.approveJoinRequest(member.database, groupId, request),
    ),
  ).toEqual({ outcome: 'approved' });
}

/** Taylor's phone with Brisbane, and Dana's phone, which joined it as a new member. Every clock is at LATER. */
export async function danaIn(): Promise<Joined> {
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
export function shown<V>() {
  let show!: (value: V) => void;
  const seen = new Promise<V>((resolve) => {
    show = resolve;
  });
  return { show, seen };
}

/** What a test has happen while the data is on its way to the new phone. */
export interface Meanwhile {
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
export async function transfers(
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
export async function movesTo(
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

/** The group's key epoch at the API. */
export const epochOf = async (group: string) =>
  Number(
    (await apiSql()`SELECT epoch FROM groups WHERE id = ${group}`)[0].epoch,
  );

/** Why the phone's copy of the group is read-only, when it is. */
export const copyOn = (phone: Phone, groupId: string) =>
  phone.sync.readOnlyCopyOf(phone.database, groupId);

/** The titles of the phone's personal expenses. */
export const personalTitles = async (phone: Phone) =>
  (
    await phone.database.all<{ title: string }>(
      'SELECT title FROM expenses WHERE spaceId NOT IN (SELECT id FROM groups)',
    )
  ).map(({ title }) => title);

/**
 * Brisbane with Taylor's and Dana's phones, and the new phone, which has asked to join it
 * as a new member. It has the invite link, and nobody has answered yet.
 */
export async function danaKAsked() {
  const world = await danaIn();
  const fresh = await phoneOf('Dana K.', world.invite);
  setClock(fresh, LATER);
  const N = await asks(fresh, world.invite, { memberId: null });
  return { ...world, fresh, N };
}

/** Another group of `phone`, a shared ledger with an invite of its own. */
export async function sharesGroup(
  phone: Phone,
  name: string,
): Promise<Inviting> {
  await phone.groups.createGroup(phone.database, name, phone.identity);
  const { id } = (await phone.groups.listGroups(phone.database)).find(
    (group) => group.name === name,
  )!;
  const invite = await on(phone, () =>
    phone.sharing.prepareInvite(phone.database, id),
  );
  if (typeof invite === 'string') throw new Error(`No invite: ${invite}`);
  return {
    taylor: phone,
    A: await deviceId(phone),
    brisbane: id,
    code: invite.code,
    secret: invite.secret,
    key: keyOf(phone, id),
  };
}

/** The member devices the API counts in the group; none when it has no such group. */
export const devicesIn = async (groupId: string) =>
  (
    await apiSql()<{ id: string }[]>`
      SELECT device_id AS id FROM group_members WHERE group_id = ${groupId}
      ORDER BY device_id`
  ).map(({ id }) => id);
