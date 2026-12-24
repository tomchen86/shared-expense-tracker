import { randomBytes, randomUUID } from 'node:crypto';
import { cleanUp } from '../../src/cleanup';
import {
  T,
  now,
  registered,
  setTime,
  signedBy,
  sql,
  timesStored,
  type Answer,
  type Phone,
  type RequestInput,
} from './sharing-api';
import {
  NONE,
  NO_REQUEST,
  approvalOf,
  approvalRequest,
  approve as approveJoin,
  askResult,
  bytesOf,
  expectApproved as expectJoinApproved,
  expectDecisionRefused,
} from './sharing-decisions-api';
import {
  gatedClient,
  openOnce,
  sendThrough,
  useGates,
  type Gate,
} from './sharing-gate-api';
import {
  WEEK,
  card,
  expectInvite,
  expectRequestAnswered,
  joinRequest,
  putInvite,
  sendRequest,
} from './sharing-invites-api';
import {
  expectLeft,
  leave,
  listed,
  rotationNeeded,
} from './sharing-removal-api';
import {
  STALE,
  approve,
  expectApproved,
  expectFinished,
  expectOpened,
  expectTransferRefused,
  finishOf,
  finishRequest,
  newId,
  open,
} from './sharing-transfers-api';
import {
  NOT_A_MEMBER,
  addMember,
  call,
  createGroup,
  download,
  event,
  eventsPath,
  expectCreated,
  expectGroupRefused,
  upload,
  useSyncApi,
} from './sync-api';
import { THIRTY_DAYS } from './sync-cleanup-api';
import { snapshotOf, uploadAll as uploadSnapshot } from './sync-snapshot-api';

// A finish also takes its phone out of groups its move does not list (SHARING-515.1), so it
// meets what other phones do there (SHARING-337.5): an approval of the phone's request, the
// phone's own first download, another move's finish, and the cleanup. As in
// sharing-transfer-join-race.test.ts, one of the two goes to the app through a gate that
// holds it before one of its turns on the database while the other runs. A control that is
// not held counts the turns, and a round runs for each.

useGates();
useSyncApi();

/** What a finish meets, or the finish itself, held or free. */
interface Runner {
  held(gate: Gate): Promise<unknown>;
  free(): Promise<unknown>;
}

const sending = (phone: Phone, input: RequestInput): Runner => ({
  held: (gate) =>
    sendThrough(gate, signedBy(phone, input), {
      now,
      tell: async () => undefined,
    }),
  free: () => call(phone, input),
});

/** What is known of a round once both have ended. */
interface Met {
  /** Which of the two results the round has. */
  result: string;
  check(): void;
}

/** One round's start: the finish, the other of the two, and how to read their answers. */
interface Start {
  finish: Runner;
  rival: Runner;
  outcome(finished: unknown, met: unknown): Promise<Met>;
}

/** Runs one of the two before the other's turn numbered `before`, or after it when it has none. */
async function round(
  start: Start,
  held: 'finish' | 'rival',
  before: number,
): Promise<Met & { reached: boolean; turns: number }> {
  const other = held === 'finish' ? 'rival' : 'finish';
  const gate = await gatedClient();
  try {
    gate.closeBefore(before);
    const heldAnswer = start[held].held(gate);
    const reached = await Promise.race([
      gate.held.then(() => true),
      heldAnswer.then(
        () => false,
        () => false,
      ),
    ]);
    const freeAnswer = start[other].free();
    await openOnce(gate, freeAnswer);
    const answers = { [held]: await heldAnswer, [other]: await freeAnswer };
    const turns = gate.queries();
    const met = await start.outcome(answers.finish, answers.rival);
    return { ...met, reached, turns };
  } finally {
    await gate.end();
  }
}

/**
 * Runs a round for each turn of the one held. `results` are the results of the two orders
 * one after the other: the rival first, and the finish first.
 */
async function atEachTurn(
  starting: () => Promise<Start>,
  held: 'finish' | 'rival',
  [rivalFirst, finishFirst]: [string, string],
) {
  let started = 0;
  const next = async () => {
    // Six hours a round: the rounds' registrations do not add up against the address.
    setTime(T + started * (THIRTY_DAYS + 21_600_000));
    started += 1;
    return starting();
  };
  const control = await round(await next(), held, Infinity);
  expect(control.reached).toBe(false);
  expect(control.turns).toBeGreaterThan(0);
  const met = [control];
  for (let turn = 0; turn < control.turns; turn += 1) {
    const one = await round(await next(), held, turn);
    // The held one was really stopped before this turn while the other ran.
    expect(one.reached).toBe(true);
    met.push(one);
  }
  // Without a hold the held one ends before the other starts. Holding it before its first
  // turn reverses the order.
  expect(met.slice(0, 2).map(({ result }) => result)).toEqual(
    held === 'finish' ? [finishFirst, rivalFirst] : [rivalFirst, finishFirst],
  );
  for (const { check } of met) check();
}

/** A new group with these member devices, the first of which made it, and an invite of Taylor's phone. */
async function groupOf(taylor: Phone, ...others: Phone[]) {
  const groupId = randomUUID();
  expectCreated(await createGroup(taylor, groupId), groupId);
  for (const phone of others) await addMember(groupId, phone);
  const code = randomBytes(16).toString('base64url');
  expectInvite(
    await putInvite(taylor, groupId, code, card()),
    code,
    now() + WEEK,
  );
  return { groupId, code };
}

/** `comer` asks to join the group, and resolves with the approval of Taylor's phone, not sent yet. */
async function asks(
  taylor: Phone,
  comer: Phone,
  { groupId, code }: { groupId: string; code: string },
) {
  const P = joinRequest();
  expectRequestAnswered(await sendRequest(comer, code, P), code);
  const snapshot = snapshotOf(taylor, comer);
  await uploadSnapshot(groupId, snapshot);
  return approvalOf(P, snapshot);
}

/** The same, and Taylor's phone approves it. */
async function approvedInto(
  taylor: Phone,
  comer: Phone,
  group: { groupId: string; code: string },
) {
  const approval = await asks(taylor, comer, group);
  expectJoinApproved(
    await approveJoin(taylor, group.groupId, comer, approval),
    comer,
    approval,
    [1],
  );
  return approval;
}

/** `comer` starts a move that `old` approves for the one group it is in. Resolves with the finish. */
async function movingFrom(old: Phone, comer: Phone, groupId: string, last = 0) {
  const id = newId();
  expectOpened(await open(comer, id), now());
  expectApproved(
    await approve(old, id, [{ groupId, epoch: 1, cursor: last }]),
    now(),
  );
  const sent = finishOf(groupId);
  return { sent, runner: sending(comer, finishRequest(id, sent)) };
}

/** The member devices the API lists for the group to `phone`. */
async function devicesOf(phone: Phone, groupId: string) {
  const answer = await call(phone, { path: `/groups/${groupId}/devices` });
  return (answer.body as { devices: { deviceId: string }[] }).devices.map(
    ({ deviceId }) => deviceId,
  );
}

/** What an upload of `phone` meets: whether the group needs its key rotated first. */
const uploading = async (phone: Phone, groupId: string) =>
  upload(phone, groupId, [event()]);

/**
 * Brisbane is a group of Dana's and Taylor's phones, Tokyo one of Taylor's and Casey's. The
 * new phone moves into Brisbane from Dana's phone.
 */
async function phones() {
  const [taylor, casey, dana, fresh] = [
    await registered(),
    await registered(),
    await registered(),
    await registered(),
  ];
  const brisbane = await groupOf(taylor, dana);
  const tokyo = await groupOf(taylor, casey);
  return { taylor, casey, dana, fresh, brisbane, tokyo };
}

/** The new phone's request in Tokyo is approved while its finish runs. */
async function meetsApproval(): Promise<Start> {
  const { taylor, casey, dana, fresh, brisbane, tokyo } = await phones();
  const approval = await asks(taylor, fresh, tokyo);
  const move = await movingFrom(dana, fresh, brisbane.groupId);
  return {
    finish: move.runner,
    rival: sending(taylor, approvalRequest(tokyo.groupId, fresh, approval)),
    async outcome(finished, met) {
      expectFinished(finished as Answer, move.sent, [[1]]);
      const approved = (met as Answer).status === 200;
      if (approved) expectJoinApproved(met as Answer, fresh, approval, [1]);
      else expectDecisionRefused(met as Answer, NO_REQUEST);
      const devices = await devicesOf(taylor, tokyo.groupId);
      const asked = await askResult(fresh, tokyo.code);
      const box = await timesStored(bytesOf(approval.box));
      const uploaded = await uploading(taylor, tokyo.groupId);
      return {
        result: approved ? 'approved' : 'refused',
        check() {
          expect(devices).toEqual(listed(taylor, casey));
          expect(asked).toEqual(NONE);
          expect(box).toBe(0);
          expect(uploaded).toMatchObject(
            approved
              ? { status: 409, body: rotationNeeded(taylor, casey) }
              : { status: 200 },
          );
        },
      };
    },
  };
}

/** The new phone downloads Tokyo's events for the first time while its finish runs. */
async function meetsDownload(): Promise<Start> {
  const { taylor, casey, dana, fresh, brisbane, tokyo } = await phones();
  await approvedInto(taylor, fresh, tokyo);
  const move = await movingFrom(dana, fresh, brisbane.groupId);
  return {
    finish: move.runner,
    rival: sending(fresh, { path: `${eventsPath(tokyo.groupId)}?after=0` }),
    async outcome(finished, met) {
      expectFinished(finished as Answer, move.sent, [[1]]);
      const joined = (met as Answer).status === 200;
      if (!joined) expectGroupRefused(met as Answer, NOT_A_MEMBER);
      const devices = await devicesOf(taylor, tokyo.groupId);
      const uploaded = await uploading(taylor, tokyo.groupId);
      return {
        result: joined ? 'joined' : 'out',
        check() {
          expect(devices).toEqual(
            joined ? listed(taylor, casey, fresh) : listed(taylor, casey),
          );
          expect(uploaded).toMatchObject(
            joined
              ? { status: 200 }
              : { status: 409, body: rotationNeeded(taylor, casey) },
          );
        },
      };
    },
  };
}

/**
 * Another phone moves into Tokyo from Casey's phone. Each of the two new phones has been
 * approved into the group that the other moves into.
 */
async function meetsFinish(): Promise<Start> {
  const { taylor, casey, dana, fresh, brisbane, tokyo } = await phones();
  const other = await registered();
  const mine = await movingFrom(dana, fresh, brisbane.groupId);
  const theirs = await movingFrom(casey, other, tokyo.groupId);
  await approvedInto(taylor, fresh, tokyo);
  await approvedInto(taylor, other, brisbane);
  return {
    finish: mine.runner,
    rival: theirs.runner,
    async outcome(finished, met) {
      const answers = [finished as Answer, met as Answer];
      const statuses = answers.map(({ status }) => status);
      const inBrisbane = await devicesOf(taylor, brisbane.groupId);
      const inTokyo = await devicesOf(taylor, tokyo.groupId);
      return {
        result: statuses.join(),
        check() {
          expect([
            [200, 409],
            [409, 200],
          ]).toContainEqual(statuses);
          if (statuses[0] === 200) {
            expectFinished(answers[0], mine.sent, [[2]]);
            expectTransferRefused(answers[1], STALE);
            expect(inBrisbane).toEqual(listed(taylor, other, fresh));
            expect(inTokyo).toEqual(listed(taylor, casey));
          } else {
            expectTransferRefused(answers[0], STALE);
            expectFinished(answers[1], theirs.sent, [[2]]);
            expect(inBrisbane).toEqual(listed(taylor, dana));
            expect(inTokyo).toEqual(listed(taylor, fresh, other));
          }
        },
      };
    },
  };
}

/**
 * The new phone was approved into Tokyo and into Paris, where nobody else is left, over 30
 * days ago, and has downloaded nothing: the cleanup takes it out of both (SYNC-152.1).
 */
async function meetsCleanup(): Promise<Start> {
  const { taylor, casey, dana, fresh, brisbane, tokyo } = await phones();
  const paris = await groupOf(taylor);
  await approvedInto(taylor, fresh, tokyo);
  await approvedInto(taylor, fresh, paris);
  expectLeft(await leave(taylor, paris.groupId), taylor);
  setTime(now() + THIRTY_DAYS + 1);
  // Dana's and Taylor's phones have synced since: the cleanup leaves them where they are.
  expect((await download(dana, brisbane.groupId, 0)).status).toBe(200);
  const move = await movingFrom(dana, fresh, brisbane.groupId);
  return {
    finish: move.runner,
    rival: {
      held: (gate) => cleanUp(gate.sql, now()),
      free: () => cleanUp(sql(), now()),
    },
    async outcome(finished, met) {
      const devices = await devicesOf(taylor, tokyo.groupId);
      const uploaded = await uploading(taylor, tokyo.groupId);
      const created = await createGroup(taylor, paris.groupId);
      return {
        result: 'out',
        check() {
          expectFinished(finished as Answer, move.sent, [[1]]);
          expect(met).toBeUndefined();
          expect(devices).toEqual(listed(taylor, casey));
          expect(uploaded).toEqual({
            status: 409,
            body: rotationNeeded(taylor, casey),
          });
          expectCreated(created, paris.groupId);
        },
      };
    },
  };
}

describe('SHARING-337.5', () => {
  describe.each(['rival', 'finish'] as const)('the %s held', (held) => {
    const which = held === 'finish' ? 'the finish is held' : 'it is held';

    test(`[SHARING-337.5] [SHARING-515.1] [SHARING-420.2] an approval of the new phone's request in a group its move does not list, when ${which} before each of its turns on the database, leaves the move done and the phone out of that group`, async () => {
      await atEachTurn(meetsApproval, held, ['approved', 'refused']);
    }, 60_000);

    test(`[SHARING-337.5] [SHARING-515.1] the new phone's first download of a group its move does not list, when ${which} before each of its turns, either gets a page and keeps the phone in or is refused as from no member phone`, async () => {
      await atEachTurn(meetsDownload, held, ['joined', 'out']);
    }, 60_000);

    test(`[SHARING-337.5] [SHARING-515.1] another move's finish, of the group the phone was approved into and by a phone approved into this one's, when ${which} before each of its turns, ends with one move done and the other stale, and blocks nothing`, async () => {
      await atEachTurn(meetsFinish, held, ['409,200', '200,409']);
    }, 60_000);

    test(`[SHARING-337.5] [SHARING-515.1] the cleanup that takes the phone out of its other groups, when ${which} before each of its turns, leaves the move done and the phone out of them`, async () => {
      await atEachTurn(meetsCleanup, held, ['out', 'out']);
    }, 60_000);
  });
});
