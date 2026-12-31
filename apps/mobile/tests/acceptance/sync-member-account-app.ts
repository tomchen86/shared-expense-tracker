import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import type { SyncAccount, SyncEvent, SyncStamp } from '@shared-expense/domain';
import {
  asks,
  endApprovalWorld,
  on,
  phoneOf,
  startApprovalWorld,
  type Inviting,
} from './sharing-approval-app';
import { approves } from './sharing-move-app';
import {
  HOUR,
  deviceId,
  everythingIn,
  keyOf,
  opened,
  setApiTime,
  setClock,
  storedEvents,
  sync,
  type Phone,
} from './sync-loop-app';

// The tests of what a sync writes into the account of the phone's own member (SYNC-588.1 to
// 591.1) run the phones' code in Node against the real API (sync-loop-app, ADR-0027): Taylor's
// phone, which has made Brisbane a shared ledger, and phones that joined it through its
// invite, each approved by Taylor's phone. No test here makes a phone a member by hand.
//
// A phone is signed in by what the account page leaves behind, the noted sign-in: the page
// itself, Apple's sheet and the API's own check of the token are accounts' tests'.

export const BRISBANE = '9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8';
export const TOKYO = 'c4d5e6f7-0a1b-4c2d-8e3f-4a5b6c7d8e9f';
export const TAYLOR = '1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed';
export const CASEY = '6ec0bd7f-11c0-43da-975e-2a8ad9ebae0b';
export const BLAKE = '3f2c1d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f';

/** The `sub` of each person's Apple account, as the scenarios name them. */
export const TAYLORS_APPLE = '001234.0a1b2c3d4e5f60718293a4b5c6d7e8f9.0632';
export const CASEYS_APPLE = '001234.f9e8d7c6b5a4938271605f4e3d2c1b0a.0633';
/** When a sign-in was issued, unless a test says otherwise. */
export const SIGNED_IN = 1794983520000;
/** Every phone's clock and the API's time: two hours after that. */
export const LATER = SIGNED_IN + 2 * HOUR;

/** Taylor's Apple account in Brisbane and in Tokyo, and Casey's in Brisbane, as the spec writes them. */
export const TAYLORS_CODE =
  '1f962439817632b50fa524459f0d4434a35dbc00c6b3f0f4651b1919a0a52de6';
export const TAYLORS_CODE_IN_TOKYO =
  'a1d0acecdd7157b34545d0b479dca5dc02369cc84976ffae55f1abd20aca2c72';
export const CASEYS_CODE =
  '4f3fd2184dcfff6ca7742d3079536d8a4ec301c024ce25b5d5ce380ab0df608c';

/** The code of an Apple account in a group, by the words of ACCOUNTS-50.1. */
export const codeOf = (subject: string, groupId = BRISBANE) =>
  createHash('sha256')
    .update(
      JSON.stringify([
        'shared-expense/account-code/v1',
        'apple',
        subject,
        groupId,
      ]),
    )
    .digest('hex');

export const TAYLORS: SyncAccount = {
  code: TAYLORS_CODE,
  signedInAtMs: SIGNED_IN,
};
export const CASEYS: SyncAccount = {
  code: CASEYS_CODE,
  signedInAtMs: SIGNED_IN,
};

/** Each test starts its own API and leaves nothing: call it at the top of a test file. */
export function inAWorldOfMembers() {
  beforeEach(startApprovalWorld);
  afterEach(endApprovalWorld);
}

/** A group of the phone's own, with these members, of whom the first is the phone's user. */
export async function hasGroup(
  phone: Phone,
  groupId: string,
  name: string,
  members: Record<string, string>,
) {
  await phone.database.transaction(async (tx) => {
    await tx.run(
      `INSERT INTO groups (id, name, position)
       SELECT ?, ?, COALESCE(MAX(position), 0) + 1 FROM groups`,
      [groupId, name],
    );
    for (const [index, [id, memberName]] of Object.entries(members).entries())
      await tx.run(
        `INSERT INTO group_members (id, groupId, userId, name, position)
         VALUES (?, ?, ?, ?, ?)`,
        [
          id,
          groupId,
          index === 0 ? phone.identity.userId : null,
          memberName,
          index + 1,
        ],
      );
    await phone.categories.ensureDefaultCategories(tx, groupId);
  });
}

/** The phone makes its group a shared ledger, as the first Invite does. */
export async function shares(phone: Phone, groupId: string): Promise<Inviting> {
  const invite = await on(phone, () =>
    phone.sharing.prepareInvite(phone.database, groupId),
  );
  if (typeof invite === 'string') throw new Error(`No invite: ${invite}`);
  return {
    taylor: phone,
    A: await deviceId(phone),
    brisbane: groupId,
    code: invite.code,
    secret: invite.secret,
    key: keyOf(phone, groupId),
  };
}

/** Taylor's phone, with Brisbane as a shared ledger: Taylor, Casey and Blake. Nobody is signed in. */
export async function taylorsBrisbane(): Promise<Inviting> {
  setApiTime(LATER);
  const taylor = await phoneOf('Taylor', { brisbane: BRISBANE } as Inviting);
  setClock(taylor, LATER);
  await hasGroup(taylor, BRISBANE, 'Brisbane', {
    [TAYLOR]: 'Taylor',
    [CASEY]: 'Casey',
    [BLAKE]: 'Blake',
  });
  return shares(taylor, BRISBANE);
}

/**
 * A new phone asks to join Taylor's group as this member, or as a new one, or to take the
 * member over; Taylor's phone approves, and the new phone joins, which syncs it once.
 * `asked` runs before the approval, and `approved` between it and the joining.
 */
export async function joins(
  invite: Inviting,
  name: string,
  memberId: string | null,
  {
    takeover = false,
    asked,
    approved,
  }: {
    takeover?: boolean;
    asked?: (phone: Phone) => Promise<unknown>;
    approved?: (phone: Phone) => Promise<unknown>;
  } = {},
): Promise<Phone> {
  const phone = await phoneOf(name, invite);
  setClock(phone, LATER);
  const device = await asks(phone, invite, { memberId, takeover });
  await asked?.(phone);
  await approves(invite.taylor, invite.brisbane, device);
  await approved?.(phone);
  expect(
    await on(phone, () =>
      phone.sharing.askJoinResult(phone.database, invite.code),
    ),
  ).toMatchObject({ outcome: 'joined' });
  return phone;
}

/** Taylor's phone with Brisbane, and Casey's, which has joined as Casey. Nobody is signed in. */
export async function caseyIn() {
  const invite = await taylorsBrisbane();
  const casey = await joins(invite, 'Casey', CASEY);
  await syncUntilRest(BRISBANE, invite.taylor, casey);
  return { invite, taylor: invite.taylor, casey };
}

// Signing in and out, as the account page leaves the phone

/** The phone is signed in to the Apple account with this `sub`. */
export async function signsIn(
  phone: Phone,
  subject: string,
  { signedInAtMs = SIGNED_IN, taken = true, device = '' } = {},
) {
  await phone.notes.saveNote(device || (await deviceId(phone)), {
    provider: 'apple',
    subject,
    signedInAtMs,
    taken,
  });
}

export const signsOut = async (phone: Phone) =>
  phone.notes.deleteNote(await deviceId(phone));

// What the group has

/** An event at the API that carries an account: which phone uploaded it, and what it holds. */
export interface AccountEvent {
  by: string;
  content: Extract<SyncEvent, { type: 'member' }>;
}

/** The events at the API that carry an account, in the order they came, read with the keys the phone has. */
export async function accountEvents(
  phone: Phone,
  groupId = BRISBANE,
): Promise<AccountEvent[]> {
  const found: AccountEvent[] = [];
  for (const event of await storedEvents(groupId)) {
    const plaintext = opened(
      keyOf(phone, groupId, event.epoch),
      event,
      event.content,
    );
    if (!plaintext) throw new Error('An event does not open');
    const content = JSON.parse(
      Buffer.from(plaintext).toString('utf8'),
    ) as AccountEvent['content'];
    if (content.units && 'account' in content.units)
      found.push({ by: event.deviceId, content });
  }
  return found;
}

/** An event that carries the account of this member and nothing else, as `by` uploads it. */
export const onlyTheAccount = (
  by: string,
  memberId: string,
  account: SyncAccount,
  base?: SyncStamp,
) => ({
  by,
  content: {
    version: 1,
    stamp: {
      ms: expect.any(Number) as number,
      counter: expect.any(Number) as number,
      device: by,
    },
    type: 'member',
    id: memberId,
    units: { account: { value: account, ...(base && { base }) } },
  },
});

interface Unit {
  value: unknown;
  stamp: SyncStamp;
}

/** The units that a phone's merged record holds, if the phone has the record. */
export function unitsOn(
  phone: Phone,
  type: 'member' | 'device',
  id: string,
  groupId = BRISBANE,
): Record<string, Unit> | undefined {
  const row = everythingIn(phone)
    .sync_records.map(
      (line) =>
        JSON.parse(line) as Record<
          'groupId' | 'type' | 'id' | 'record',
          string
        >,
    )
    .find(
      (each) =>
        each.groupId === groupId && each.type === type && each.id === id,
    );
  return (
    row && (JSON.parse(row.record) as { units: Record<string, Unit> }).units
  );
}

/** The account that the phone has of a member: `none` when the member has no such unit. */
export function accountOn(phone: Phone, memberId: string, groupId = BRISBANE) {
  const units = unitsOn(phone, 'member', memberId, groupId);
  if (!units) throw new Error('The phone has no such member');
  return units.account ? units.account.value : 'none';
}

/** The phones sync in turns until a whole turn brings the group no new event. */
export async function syncUntilRest(groupId: string, ...phones: Phone[]) {
  for (let turns = 0; turns < 10; turns += 1) {
    const before = (await storedEvents(groupId)).length;
    for (const phone of phones) await sync(phone, groupId);
    if ((await storedEvents(groupId)).length === before) return;
  }
  throw new Error('The phones do not come to rest');
}
