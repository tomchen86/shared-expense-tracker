import { randomBytes, randomUUID } from 'node:crypto';
import {
  T,
  now,
  registered,
  setTime,
  signedBy,
  timesStored,
  type Answer,
  type Phone,
  type RequestInput,
} from './sharing-api';
import {
  NO_REQUEST,
  approvalOf,
  approvalRequest,
  askResult,
  bytesOf,
  expectApproved as expectJoinApproved,
  expectDecisionRefused,
  expectRequests,
  listRequests,
} from './sharing-decisions-api';
import {
  gatedClient,
  openOnce,
  sendThrough,
  useGates,
} from './sharing-gate-api';
import {
  ALREADY_A_MEMBER,
  WEEK,
  card,
  expectInvite,
  expectRequestAnswered,
  joinRequest,
  putInvite,
  requestBody,
  requestPath,
  sendRequest,
} from './sharing-invites-api';
import { listed } from './sharing-removal-api';
import {
  HOUR,
  approve,
  expectApproved,
  expectFinished,
  expectOpened,
  finishOf,
  finishRequest,
  newId,
  open,
} from './sharing-transfers-api';
import {
  addMember,
  call,
  createGroup,
  expectCreated,
  useSyncApi,
} from './sync-api';
import { snapshotOf, uploadAll as uploadSnapshot } from './sync-snapshot-api';

// The new phone sends a request to join a group, or has one approved, while its own finish
// moves it into that group (SHARING-337.5). Requests of one phone take turns at the checks on signed requests,
// so two sent together hardly ever meet. Here one of the two goes to the app through a gate
// (sharing-gate-api.ts) that holds it before one of its turns on the database, and the
// other is sent to the API meanwhile; the gate opens once that one is answered or waits
// for the held one. A control that is not held counts the turns, and a round runs for each.

useGates();
useSyncApi();

type Rival = 'request' | 'approval';
type Held = Rival | 'finish';

/**
 * A group of three phones with a valid invite and another phone's request Q, and a move
 * the old phone approved for a new phone. The new phone's finish meets its `rival`: its
 * request P, or Taylor's phone's approval of P. The one `held` is held before its turn
 * numbered `before`, and the other of the two runs meanwhile.
 */
async function meeting(
  round: number,
  rival: Rival,
  held: Held,
  before: number,
) {
  // Two hours a round: the rounds' registrations do not add up against the address.
  setTime(T + round * 2 * HOUR);
  const [old, comer, other, taylor, casey] = [
    await registered(),
    await registered(),
    await registered(),
    await registered(),
    await registered(),
  ];
  const groupId = randomUUID();
  expectCreated(await createGroup(old, groupId), groupId);
  await addMember(groupId, taylor);
  await addMember(groupId, casey);
  const code = randomBytes(16).toString('base64url');
  expectInvite(await putInvite(old, groupId, code, card()), code, now() + WEEK);
  const Q = joinRequest();
  expectRequestAnswered(await sendRequest(other, code, Q), code);
  const id = newId();
  expectOpened(await open(comer, id), now());
  expectApproved(
    await approve(old, id, [{ groupId, epoch: 1, cursor: 0 }]),
    now(),
  );
  const P = joinRequest();
  const sent = finishOf(groupId);
  const snapshot = snapshotOf(taylor, comer);
  const approval = approvalOf(P, snapshot);
  if (rival === 'approval') {
    expectRequestAnswered(await sendRequest(comer, code, P), code);
    await uploadSnapshot(groupId, snapshot);
  }
  const inputs: Record<Held, [Phone, RequestInput]> = {
    request: [
      comer,
      { method: 'PUT', path: requestPath(code), body: requestBody(P) },
    ],
    approval: [taylor, approvalRequest(groupId, comer, approval)],
    finish: [comer, finishRequest(id, sent)],
  };
  const free: Held = held === 'finish' ? rival : 'finish';

  const gate = await gatedClient();
  try {
    gate.closeBefore(before);
    const heldAnswer = sendThrough(gate, signedBy(...inputs[held]), {
      now,
      tell: async () => undefined,
    });
    const reached = await Promise.race([
      gate.held.then(() => true),
      heldAnswer.then(
        () => false,
        () => false,
      ),
    ]);
    const freeAnswer = call(...inputs[free]);
    await openOnce(gate, freeAnswer);
    const answers = {
      [held]: await heldAnswer,
      [free]: await freeAnswer,
    } as Record<Held, Answer>;
    const turns = gate.queries();

    // Whichever came first: the move is done, and the new phone has no request.
    const met = answers[rival];
    const first = met.status === 200;
    expectFinished(answers.finish, sent, [
      [rival === 'approval' && first ? 2 : 1],
    ]);
    if (rival === 'approval') {
      if (first) expectJoinApproved(met, comer, approval, [1]);
      else expectDecisionRefused(met, NO_REQUEST);
    } else if (first) expectRequestAnswered(met, code);
    else expect(met).toEqual({ status: 409, body: ALREADY_A_MEMBER });
    const devices = await call(comer, { path: `/groups/${groupId}/devices` });
    const expected = listed(taylor, casey, comer).map((deviceId) => ({
      deviceId,
      syncedAtMs: deviceId === comer.deviceId ? now() : null,
    }));
    // What would be left: the request, or the box of its approval. The scan is slow.
    const left = await timesStored(
      rival === 'approval' ? bytesOf(approval.box) : P,
    );
    const result = await askResult(comer, code);
    const requests = await listRequests(comer, groupId);
    return {
      reached,
      turns,
      asked: met.status,
      check() {
        expect(devices).toEqual({ status: 200, body: { devices: expected } });
        expect(left).toBe(0);
        expect(result).toEqual({ status: 409, body: ALREADY_A_MEMBER });
        expectRequests(requests, [[code, other, Q]]);
      },
    };
  } finally {
    await gate.end();
  }
}

/** Check both serial orders and every overlap before inspecting retained data. */
async function atEachTurn(rival: Rival, held: Held, refusal = 409) {
  const control = await meeting(0, rival, held, Infinity);
  expect(control.reached).toBe(false);
  expect(control.turns).toBeGreaterThan(0);
  const asked = [control.asked];
  const checks: (() => void)[] = [];
  for (let turn = 0; turn < control.turns; turn += 1) {
    const met = await meeting(turn + 1, rival, held, turn);
    // The held one was really stopped before this turn while the other ran.
    expect(met.reached).toBe(true);
    asked.push(met.asked);
    checks.push(met.check);
  }
  // Without a hold the first request finishes before the second starts.
  // Holding it before the first query reverses the order.
  expect(asked.slice(0, 2)).toEqual(
    held === 'finish' ? [refusal, 200] : [200, refusal],
  );
  // A failure in a serial control must not mask the actual overlaps.
  for (const check of checks) check();
  control.check();
}

describe('SHARING-337.5', () => {
  test("[SHARING-337.5] [SHARING-420.2] the new phone's request to join, held before each of its turns on the database while its finish runs, leaves the move done and no request of that phone", async () => {
    await atEachTurn('request', 'request');
  }, 60_000);

  test("[SHARING-337.5] [SHARING-420.2] the finish, held before each of its turns on the database while the new phone's request to join runs, leaves the move done and no request of that phone", async () => {
    await atEachTurn('request', 'finish');
  }, 60_000);

  test("[SHARING-337.5] [SHARING-501.1] the approval of the new phone's request, held before each of its turns on the database while the finish runs, leaves the move done and nothing of that approval", async () => {
    await atEachTurn('approval', 'approval', 404);
  }, 60_000);

  test("[SHARING-337.5] [SHARING-501.1] the finish, held before each of its turns on the database while the new phone's request is approved, leaves the move done and nothing of that approval", async () => {
    await atEachTurn('approval', 'finish', 404);
  }, 60_000);
});
