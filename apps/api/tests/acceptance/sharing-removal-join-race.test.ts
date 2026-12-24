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
  gatedClient,
  openOnce,
  sendThrough,
  useGates,
} from './sharing-gate-api';
import {
  NO_INVITE,
  WEEK,
  card,
  expectInvite,
  expectInviteRefused,
  expectRequestAnswered,
  joinRequest,
  putInvite,
  readInvite,
  requestBody,
  requestPath,
} from './sharing-invites-api';
import {
  expectLeft,
  expectRotated,
  leaveRequest,
  rotationOf,
  rotationRequest,
} from './sharing-removal-api';
import { HOUR } from './sharing-transfers-api';
import {
  addMember,
  call,
  createGroup,
  expectCreated,
  useSyncApi,
} from './sync-api';

// A phone sends a request to join under a group's invite while a member device leaves the
// group or is removed, which revokes that invite (SHARING-500.1). Two requests sent together
// hardly ever meet between the statements that matter, so one of the two goes to the app
// through a gate (sharing-gate-api.ts), as in sharing-transfer-join-race.test.ts: it is held
// before one of its turns on the database, and the other is sent to the API meanwhile; the
// gate opens once that one is answered or waits for the held one. A control that is not held
// counts the turns, and a round runs for each.

useGates();
useSyncApi();

type Held = 'request' | 'departure';
type Departure = 'leave' | 'removal';

/**
 * A group of Taylor's and Dana's phones with a valid invite. Another phone's request P under
 * it, or the departure of Dana's phone, is held before its turn numbered `before`, and the
 * other of the two runs meanwhile.
 */
async function meeting(
  round: number,
  departure: Departure,
  held: Held,
  before: number,
) {
  // Two hours a round: the rounds' registrations do not add up against the address.
  setTime(T + round * 2 * HOUR);
  const [taylor, dana, applicant] = [
    await registered(),
    await registered(),
    await registered(),
  ];
  const groupId = randomUUID();
  expectCreated(await createGroup(taylor, groupId), groupId);
  await addMember(groupId, dana);
  const code = randomBytes(16).toString('base64url');
  expectInvite(
    await putInvite(taylor, groupId, code, card()),
    code,
    now() + WEEK,
  );
  const P = joinRequest();
  const rotation = rotationOf([taylor], { remove: [dana.deviceId] });
  const sent: Record<Held, [Phone, RequestInput]> = {
    request: [
      applicant,
      { method: 'PUT', path: requestPath(code), body: requestBody(P) },
    ],
    departure:
      departure === 'leave'
        ? [dana, leaveRequest(groupId)]
        : [taylor, rotationRequest(groupId, rotation)],
  };
  const free: Held = held === 'request' ? 'departure' : 'request';

  const gate = await gatedClient();
  try {
    gate.closeBefore(before);
    const heldAnswer = sendThrough(gate, signedBy(...sent[held]), {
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
    const freeAnswer = call(...sent[free]);
    await openOnce(gate, freeAnswer);
    const answers = {
      [held]: await heldAnswer,
      [free]: await freeAnswer,
    } as Record<Held, Answer>;
    const turns = gate.queries();

    // Whichever came first: the member device is gone, and the request was sent or refused.
    if (departure === 'leave') expectLeft(answers.departure, dana);
    else expectRotated(answers.departure, rotation, [1]);
    const asked = answers.request.status;
    if (asked === 200) expectRequestAnswered(answers.request, code);
    else expectInviteRefused(answers.request, NO_INVITE);
    const read = await readInvite(applicant, code);
    const stored = await timesStored(P);
    return {
      reached,
      turns,
      asked,
      check() {
        expectInviteRefused(read, NO_INVITE);
        expect(stored).toBe(0);
      },
    };
  } finally {
    await gate.end();
  }
}

/** Checks both serial orders and every overlap before it looks at what is left. */
async function atEachTurn(held: Held, departure: Departure) {
  const control = await meeting(0, departure, held, Infinity);
  expect(control.reached).toBe(false);
  expect(control.turns).toBeGreaterThan(0);
  const rounds = [control];
  for (let turn = 0; turn < control.turns; turn += 1) {
    const met = await meeting(turn + 1, departure, held, turn);
    // The held one was really stopped before this turn while the other ran.
    expect(met.reached).toBe(true);
    rounds.push(met);
  }
  // Without a hold the first of the two finishes before the second starts. Held before its
  // first turn, it comes second.
  expect(rounds.slice(0, 2).map(({ asked }) => asked)).toEqual(
    held === 'request' ? [200, 404] : [404, 200],
  );
  for (const { check } of rounds) check();
}

describe('SHARING-500.1', () => {
  test.each(['leave', 'removal'] as const)(
    '[SHARING-500.1] keeps no request to join that is held before each of its turns on the database while the %s of a member device runs',
    (departure) => atEachTurn('request', departure),
  );

  test.each(['leave', 'removal'] as const)(
    '[SHARING-500.1] keeps no request to join that runs while the %s of a member device is held before each of its turns on the database',
    (departure) => atEachTurn('departure', departure),
  );
});
