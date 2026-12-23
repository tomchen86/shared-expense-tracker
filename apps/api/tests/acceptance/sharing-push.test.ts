import { readFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as aWhile } from 'node:timers/promises';
import worker from '../../src/workers';
import {
  CASEY,
  ROOMY_USAGE,
  T,
  databaseContents,
  databaseUrl,
  fieldOf,
  now,
  registered,
  send,
  serveWithExpoAccessToken,
  setTime,
  signedBy,
  sql,
  timesStored,
  useSharingApi,
  type Answer,
  type Phone,
  type RequestInput,
  type SentRequest,
} from './sharing-api';
import {
  approvalOf,
  approvalRequest,
  approve,
  caseyAsked,
  decisionPath,
  expectApproved,
  expectDecisionRefused,
  expectRejected,
  naming,
  reject,
  BEHIND,
  NO_REQUEST,
} from './sharing-decisions-api';
import {
  CODE_A,
  CODE_B,
  CODE_C,
  NO_INVITE,
  ALREADY_A_MEMBER,
  bothInBrisbane,
  brisbaneInvitesCasey,
  cancelRequest,
  card,
  expectRequestAnswered,
  expectRequestRefused,
  expectRevoked,
  joinRequest,
  putInvite,
  requestBody,
  requestPath,
  revokeInvite,
  sendRequest,
  withEvents,
} from './sharing-invites-api';
import {
  ACCESS_TOKEN,
  CASEY_TOKEN,
  DANA_TOKEN,
  GIVE_UP_AFTER_MS,
  NOT_REGISTERED,
  PUSH_TOKEN_PATH,
  RECEIPTS_URL,
  SEND_URL,
  TAYLOR_TOKEN,
  approvedMessage,
  declinedMessage,
  expoAnswers,
  expoAnswersAsUsual,
  expoHasReceipts,
  expoReceived,
  expoRequests,
  handToken,
  hasToken,
  joinRequestMessage,
  messagesOf,
  pushed,
  pushedTo,
  quiet,
  receiptChecks,
  repaymentMessage,
  sends,
  tokenRequest,
  useExpo,
} from './sharing-push-api';
import {
  DANA,
  expectLeft,
  expectRotated,
  leave,
  removingDana,
  rotate,
} from './sharing-removal-api';
import {
  caseyAsksWithDanaIn,
  caseyForDana,
  expectTakenOver,
  takeOver,
  takeoverRequest,
} from './sharing-takeover-api';
import {
  NEW_PHONE,
  approve as approveMove,
  brisbane,
  expectApproved as expectMoveApproved,
  expectFinished,
  expectOpened,
  finish,
  finishOf,
  newId,
  open,
} from './sharing-transfers-api';
import {
  BRISBANE,
  TOKYO,
  addMember,
  createGroup,
  event,
  eventsPath,
  expectCreated,
  expectUploaded,
} from './sync-api';
import { DAY, THIRTY_DAYS, cleanUpAt } from './sync-cleanup-api';

// Pushes for requests to join (ADR-0068). Expo's push service is a stand-in
// (sharing-push-api): the tests read what it received and script what it answers. The API
// sends a push after it has answered the request that caused it, so a test waits until
// Expo has been quiet before it counts what arrived.

useExpo();
useSharingApi({ expoAccessToken: ACCESS_TOKEN });

const MINUTE = 60_000;
const HOUR = 3_600_000;
const NEWER = 'ExponentPushToken[Taylor2Taylor2Taylor2T]';

/** An answer of Expo that waits until the test lets it go, and is then its usual one. */
function expoHoldsItsAnswer() {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let arrived = () => {};
  const received = new Promise<void>((resolve) => {
    arrived = resolve;
  });
  expoAnswers(async () => {
    arrived();
    await held;
    return undefined;
  });
  return { release, received };
}

/** Another registered phone that sends a new request under `code`. */
async function someoneAsks(code: string = CODE_A): Promise<Phone> {
  const phone = await registered();
  expectRequestAnswered(await sendRequest(phone, code, joinRequest()), code);
  return phone;
}

/** The messages Expo is sent because of what `action` does. */
async function pushedBy(action: () => Promise<unknown>) {
  await quiet();
  const before = pushed().length;
  await action();
  await quiet();
  return pushed().slice(before);
}

// Expo can be quiet before the API commits its writes. Leave the verdict
// to the original assertion and cap retries even if the clock stops.
async function waitForCount(
  read: () => Promise<number>,
  pending: (count: number) => boolean,
) {
  const until = Date.now() + 2_000;
  let count = await read();
  for (let retry = 0; pending(count) && retry < 100; retry++) {
    if (Date.now() >= until) break;
    await aWhile(20);
    count = await read();
  }
  return count;
}

function waitForTicket(id: string) {
  return waitForCount(
    () => timesStored(id),
    (count) => count === 0,
  );
}

function waitForTokenRemoval(token: string) {
  return waitForCount(
    () => timesStored(token),
    (count) => count > 0,
  );
}

async function expectTicketStoredOnce(id: string) {
  expect(await waitForTicket(id)).toBe(1);
}

/** Whether a later request under `code` is pushed to `token`: whether the device still has it. */
async function stillPushedTo(token: string, code: string = CODE_A) {
  const messages = await pushedBy(() => someoneAsks(code));
  return messages.some(({ to }) => to === token);
}

/** Brisbane with its invite under code A; Taylor's, Casey's and Dana's phones its member devices. */
async function threeInBrisbaneInviting(): Promise<[Phone, Phone, Phone]> {
  const [taylor, casey] = await brisbaneInvitesCasey();
  const dana = await registered(DANA);
  await addMember(BRISBANE, casey);
  await addMember(BRISBANE, dana);
  return [taylor, casey, dana];
}

/** Tokyo, which `phone` creates, with its invite under code B. */
async function tokyoInvitesFrom(phone: Phone) {
  expectCreated(await createGroup(phone, TOKYO), TOKYO);
  expect((await putInvite(phone, TOKYO, CODE_B, card())).status).toBe(200);
}

/** An hour ago, Taylor and Dana each had a token, and one push gave Taylor ticket-1 and Dana ticket-2. */
async function twoTickets() {
  setTime(Date.now() - HOUR);
  const [taylor, , dana] = await threeInBrisbaneInviting();
  await hasToken(taylor, TAYLOR_TOKEN);
  await hasToken(dana, DANA_TOKEN);
  await pushedBy(() => someoneAsks());
  await expectTicketStoredOnce('ticket-1');
  await expectTicketStoredOnce('ticket-2');
  return { taylor, dana };
}

// A signed request leaves its replay record even if its body is refused.
async function apartFromRequests(...requests: SentRequest[]) {
  const nonces = requests.map((request) => fieldOf(request, 'nonce'));
  return Object.entries(await databaseContents()).map(([table, rows]) => [
    table,
    rows.filter((row) => !nonces.some((nonce) => row.includes(nonce))),
  ]);
}

describe('SHARING-397.2', () => {
  test('[SHARING-397.2] takes a push token from a registered device that is in no group, and pushes to it from then on', async () => {
    const { taylor, casey, P, S } = await caseyAsked();

    expect(await handToken(casey, CASEY_TOKEN)).toEqual({
      status: 200,
      body: {},
    });

    const approval = approvalOf(P, S);
    const messages = await pushedBy(async () =>
      expectApproved(
        await approve(taylor, BRISBANE, casey, approval),
        casey,
        approval,
        [1],
      ),
    );
    expect(messages.map(({ to }) => to)).toEqual([CASEY_TOKEN]);
  });

  test('[SHARING-397.2] keeps one token for a device: the one handed last, and the same one handed again changes nothing', async () => {
    const { taylor, casey, P } = await caseyAsked();
    const second = 'ExponentPushToken[Casey2Casey2Casey2Case]';
    await hasToken(casey, CASEY_TOKEN);
    await hasToken(casey, second);
    await hasToken(casey, second);

    const messages = await pushedBy(async () =>
      expectRejected(await reject(taylor, BRISBANE, casey, P), casey),
    );

    expect(messages.map(({ to }) => to)).toEqual([second]);
    expect(await timesStored(CASEY_TOKEN)).toBe(0);
    expect(await timesStored(second)).toBe(1);
  });

  test('[SHARING-397.2] keeps a token for one device: the device that handed it last has it, and the one before has none', async () => {
    const [taylor, , dana] = await threeInBrisbaneInviting();
    await hasToken(taylor, TAYLOR_TOKEN);
    await hasToken(dana, TAYLOR_TOKEN);

    const messages = await pushedBy(() => someoneAsks());

    expect(messages.map(({ to }) => to)).toEqual([TAYLOR_TOKEN]);
    expect(await timesStored(TAYLOR_TOKEN)).toBe(1);
    // Dana's phone hands another: Taylor's has none to be sent to.
    await hasToken(dana, DANA_TOKEN);
    expect((await pushedBy(() => someoneAsks())).map(({ to }) => to)).toEqual([
      DANA_TOKEN,
    ]);
  });

  test('[SHARING-397.2] no longer keeps the tickets of a device whose token another device handed: their receipts delete no token it hands later', async () => {
    setTime(Date.now() - HOUR);
    const [taylor, , dana] = await threeInBrisbaneInviting();
    await hasToken(taylor, TAYLOR_TOKEN);
    await pushedBy(() => someoneAsks());
    await expectTicketStoredOnce('ticket-1');

    await hasToken(dana, TAYLOR_TOKEN);
    await hasToken(taylor, NEWER);
    expoHasReceipts({ 'ticket-1': NOT_REGISTERED });
    await cronFires();

    expect(idsAsked()).toEqual([]);
    setTime(Date.now());
    expect(await stillPushedTo(NEWER)).toBe(true);
  });

  test("[SHARING-397.2] a token another device hands ends the tickets of the device that had it, and no other device's: their receipts are still asked about", async () => {
    await twoTickets();
    const other = await registered(NEW_PHONE);

    await hasToken(other, TAYLOR_TOKEN);
    await cronFires();

    expect(idsAsked()).toEqual(['ticket-2']);
  });
});

describe('SHARING-398.2', () => {
  const a = (count: number) => 'a'.repeat(count);
  const other = 'ExponentPushToken[Casey2Casey2Casey2Case]';

  test.each([
    ['no body', ''],
    ['an empty object', '{}'],
    ['a token that is null', '{"token":null}'],
    ['a token that is a number', '{"token":1}'],
    ['an empty token', '{"token":""}'],
    ['a token without its frame', '{"token":"CaseyCaseyCaseyCaseyCa"}'],
    ['nothing between the brackets', '{"token":"ExponentPushToken[]"}'],
    ['a space between the brackets', '{"token":"ExponentPushToken[a b]"}'],
    ['a bracket between the brackets', '{"token":"ExponentPushToken[a]b]"}'],
    ['an opening bracket inside', '{"token":"ExponentPushToken[a[b]"}'],
    ['a character that is not ASCII', '{"token":"ExponentPushToken[é]"}'],
    ['a control character', '{"token":"ExponentPushToken[a\\u0007b]"}'],
    ['201 characters', `{"token":"ExponentPushToken[${a(201)}]"}`],
    ['a space after the token', `{"token":"${other} "}`],
    ['a space before the token', `{"token":" ${other}"}`],
    ['another prefix', '{"token":"ExpoPushToken[Casey2Casey2Casey2Case]"}'],
    ['an unknown field', `{"token":"${other}","platform":"ios"}`],
    ['an array', `["${other}"]`],
    ['a string', `"${other}"`],
    ['text that is not JSON', `{"token":"${other}"`],
  ])(
    '[SHARING-398.2] refuses %s as a malformed request and keeps the token the device had',
    async (_, body) => {
      const { taylor, casey, P } = await caseyAsked();
      await hasToken(casey, CASEY_TOKEN);

      const answer = await send(signedBy(casey, tokenRequest(body)));

      expect(answer).toEqual({ status: 400, body: { error: 'request' } });
      const messages = await pushedBy(async () =>
        expectRejected(await reject(taylor, BRISBANE, casey, P), casey),
      );
      expect(messages.map(({ to }) => to)).toEqual([CASEY_TOKEN]);
    },
  );

  test('[SHARING-398.2] refuses a hand-over whose path has a query', async () => {
    const casey = await registered(CASEY);

    const answer = await send(
      signedBy(casey, tokenRequest({ token: CASEY_TOKEN }, '?x=1')),
    );

    expect(answer).toEqual({ status: 400, body: { error: 'request' } });
    expect(await timesStored(CASEY_TOKEN)).toBe(0);
  });

  test.each([1, 22, 200])(
    '[SHARING-398.2] takes a token with %d characters between the brackets',
    async (count) => {
      const casey = await registered(CASEY);

      expect(await handToken(casey, `ExponentPushToken[${a(count)}]`)).toEqual({
        status: 200,
        body: {},
      });
    },
  );

  test.each([
    ['an explicit English tag', { language: 'en' }],
    ['a regional tag', { language: 'zh-Hant-TW' }],
    ['a language recognized only on the phone', { language: 'zh-TW' }],
    ['Simplified Chinese', { language: 'zh-Hans' }],
    ['an unsupported language', { language: 'ja' }],
    ['a trailing space', { language: 'zh-Hant ' }],
    ['the wrong case', { language: 'zh-hant' }],
    ['an empty language', { language: '' }],
    ['null', { language: null }],
    ['a flag', { language: true }],
    ['a list', { language: ['zh-Hant'] }],
    ['a region too', { language: 'zh-Hant', region: 'TW' }],
    ['no token', { language: 'zh-Hant', token: undefined }],
    ['an invalid token', { language: 'zh-Hant', token: 'zh-Hant' }],
    [
      'a long token',
      { language: 'zh-Hant', token: `ExponentPushToken[${a(201)}]` },
    ],
  ] as const)(
    '[SHARING-398.2] refuses a hand-over with %s',
    async (_, fields) => {
      const casey = await registered(CASEY);
      const request = signedBy(
        casey,
        tokenRequest({ token: other, ...fields }),
      );
      const before = await apartFromRequests(request);
      expect(await send(request)).toEqual({
        status: 400,
        body: { error: 'request' },
      });
      expect(await apartFromRequests(request)).toEqual(before);
    },
  );
});

describe('SHARING-399.1', () => {
  test.each(['GET', 'HEAD', 'POST', 'PATCH', 'DELETE'])(
    '[SHARING-399.1] answers a signed %s to the path as a path with no route, and the token stays',
    async (method) => {
      const { taylor, casey, P } = await caseyAsked();
      await hasToken(casey, CASEY_TOKEN);
      const withBody = method === 'POST' || method === 'PATCH';

      const answer = await send(
        signedBy(casey, {
          method,
          path: PUSH_TOKEN_PATH,
          ...(withBody ? { body: JSON.stringify({ token: DANA_TOKEN }) } : {}),
        }),
      );

      expect(answer.status).toBe(404);
      const messages = await pushedBy(async () =>
        expectRejected(await reject(taylor, BRISBANE, casey, P), casey),
      );
      expect(messages.map(({ to }) => to)).toEqual([CASEY_TOKEN]);
    },
  );
});

describe('SHARING-400.3', () => {
  test('[SHARING-400.3] stores the token and the ticket of an accepted message, once each, and nothing of the message', async () => {
    const [taylor, casey] = await brisbaneInvitesCasey();
    await hasToken(taylor, TAYLOR_TOKEN);

    await pushedBy(async () =>
      expectRequestAnswered(
        await sendRequest(casey, CODE_A, joinRequest()),
        CODE_A,
      ),
    );

    expect(await timesStored(TAYLOR_TOKEN)).toBe(1);
    await expectTicketStoredOnce('ticket-1');
    // The message's kind is not looked for: a migration's name holds the same words.
    for (const text of [
      'Join Request',
      'Someone wants to join your shared group.',
      ACCESS_TOKEN,
    ]) {
      expect(await timesStored(text)).toBe(0);
    }
  });

  test("[SHARING-400.3] [SHARING-186.2] a rejection of a phone that has a push token adds this request's record and one ticket, which holds its ID, the device ID and one time", async () => {
    const { taylor, casey, P } = await caseyAsked({ sequence: false });
    await hasToken(casey, CASEY_TOKEN);
    await quiet();
    const had = new Set(Object.values(await databaseContents()).flat());
    const request = signedBy(taylor, {
      method: 'DELETE',
      path: `${decisionPath(BRISBANE, casey)}${naming(P)}`,
    });

    const messages = await pushedBy(async () =>
      expectRejected(await send(request), casey),
    );

    expect(messages).toEqual([declinedMessage(CASEY_TOKEN, CODE_A)]);
    await waitForTicket('ticket-1');
    const added = Object.values(await databaseContents())
      .flat()
      .filter((row) => !had.has(row));
    const tickets = added.filter((row) => row.includes('ticket-1'));
    const others = added.filter((row) => !row.includes('ticket-1'));
    // The other row is the record of the request the API accepted.
    expect(others).toHaveLength(1);
    expect(others[0]).toContain(fieldOf(request, 'nonce'));
    expect(tickets).toHaveLength(1);
    const held = Object.values(JSON.parse(tickets[0]!) as object)
      .filter((value) => value !== null)
      .map(String);
    // The device ID as text, or as its 16 bytes.
    const deviceIds = [
      casey.deviceId,
      `bytes:${casey.deviceId.replaceAll('-', '')}`,
    ];
    expect(held).toHaveLength(3);
    expect(held.filter((value) => value === 'ticket-1')).toHaveLength(1);
    expect(held.filter((value) => deviceIds.includes(value))).toHaveLength(1);
    expect(held.filter((value) => /^(bigint:)?\d+$/u.test(value))).toHaveLength(
      1,
    );
    expect(await timesStored(P)).toBe(0);
  });

  test('[SHARING-400.3] stores nothing of a hand-over it refused, nor the other headers of one it took', async () => {
    const casey = await registered(CASEY);
    const refused = signedBy(
      casey,
      tokenRequest({
        token: 'ExponentPushToken[Casey2Casey2Casey2Case]',
        platform: 'ios',
      }),
    );
    refused.headers['User-Agent'] = 'CaseysPhone/1.0';
    const taken = signedBy(casey, tokenRequest({ token: CASEY_TOKEN }));
    taken.headers['User-Agent'] = 'CaseysPhone/1.0';

    expect((await send(refused)).status).toBe(400);
    expect((await send(taken)).status).toBe(200);

    expect(await timesStored('Casey2Casey2Casey2Case')).toBe(0);
    expect(await timesStored('CaseysPhone')).toBe(0);
    expect(await timesStored(CASEY_TOKEN)).toBe(1);
  });

  test('[SHARING-400.3] [SHARING-401.3] a phone removed from one group keeps its token: it is pushed for the group it is still in, and not for the one it was removed from', async () => {
    const [taylor, casey, dana] = await threeInBrisbaneInviting();
    await hasToken(dana, DANA_TOKEN);
    await tokyoInvitesFrom(dana);
    const removal = removingDana(taylor, casey);
    expectRotated(await rotate(taylor, BRISBANE, removal), removal, [1]);
    // The removal revoked Brisbane's invite (SHARING-500.1).
    expect((await putInvite(taylor, BRISBANE, CODE_C, card())).status).toBe(
      200,
    );

    const forBrisbane = await pushedBy(() => someoneAsks(CODE_C));
    const forTokyo = await pushedBy(() => someoneAsks(CODE_B));

    expect(forBrisbane).toEqual([]);
    expect(forTokyo).toEqual([joinRequestMessage(DANA_TOKEN, TOKYO)]);
  });

  test('[SHARING-400.3] a phone that leaves a group keeps its token', async () => {
    const [taylor, , dana] = await threeInBrisbaneInviting();
    await hasToken(dana, DANA_TOKEN);
    await tokyoInvitesFrom(dana);
    expectLeft(await leave(dana, BRISBANE), dana);
    // The leave revoked Brisbane's invite (SHARING-500.1).
    expect((await putInvite(taylor, BRISBANE, CODE_C, card())).status).toBe(
      200,
    );

    expect(await pushedBy(() => someoneAsks(CODE_C))).toEqual([]);
    expect(await stillPushedTo(DANA_TOKEN, CODE_B)).toBe(true);
  });

  test('[SHARING-400.3] a phone that a takeover replaces in a group keeps its token', async () => {
    const world = await caseyAsksWithDanaIn();
    const { taylor, casey, dana } = world;
    await hasToken(dana, DANA_TOKEN);
    await tokyoInvitesFrom(dana);
    const takeover = caseyForDana(world);
    expectTakenOver(
      await takeOver(taylor, BRISBANE, casey, takeover),
      casey,
      takeover,
      [1],
    );

    expect(await stillPushedTo(DANA_TOKEN, CODE_B)).toBe(true);
  });

  test('[SHARING-400.3] a phone the cleanup takes out of a group keeps its token', async () => {
    const { taylor, casey, P, S } = await caseyAsked();
    await hasToken(casey, CASEY_TOKEN);
    const approval = approvalOf(P, S);
    expectApproved(
      await approve(taylor, BRISBANE, casey, approval),
      casey,
      approval,
      [1],
    );
    // Approved, and no page downloaded for over 30 days (SYNC-152.1).
    await cleanUpAt(T + THIRTY_DAYS + 1);
    setTime(T + THIRTY_DAYS + 2);
    await tokyoInvitesFrom(casey);

    expect(await stillPushedTo(CASEY_TOKEN, CODE_B)).toBe(true);
  });
});

describe('SHARING-401.3', () => {
  test('[SHARING-401.3] sends one message to each member device that has a token, in one request and in the order of their device IDs, and none to the phone that asked', async () => {
    const [taylor, casey] = await brisbaneInvitesCasey();
    const dana = await registered(DANA);
    const third = await registered();
    // The device that became a member last has the device ID that sorts first.
    const early = await registered('00a1b2c3-d4e5-4f60-8a7b-9c0d1e2f3a4b');
    const earlyToken = 'ExponentPushToken[EarlyEarlyEarlyEarlyEa]';
    await addMember(BRISBANE, dana);
    await addMember(BRISBANE, third);
    await addMember(BRISBANE, early);
    // Dana's first: the order is that of the device IDs, not of the hand-overs.
    await hasToken(dana, DANA_TOKEN);
    await hasToken(taylor, TAYLOR_TOKEN);
    await hasToken(early, earlyToken);
    await hasToken(casey, CASEY_TOKEN);

    expectRequestAnswered(
      await sendRequest(casey, CODE_A, joinRequest()),
      CODE_A,
    );
    await expoReceived(1);

    expect(sends()).toHaveLength(1);
    expect(messagesOf(sends()[0]!)).toEqual([
      joinRequestMessage(earlyToken, BRISBANE),
      joinRequestMessage(TAYLOR_TOKEN, BRISBANE),
      joinRequestMessage(DANA_TOKEN, BRISBANE),
    ]);
  });

  test('[SHARING-401.3] each request sends a message of its own: two requests a second apart are two messages with the same thread', async () => {
    const [taylor, casey] = await brisbaneInvitesCasey();
    await hasToken(taylor, TAYLOR_TOKEN);

    expectRequestAnswered(
      await sendRequest(casey, CODE_A, joinRequest()),
      CODE_A,
    );
    setTime(T + 1_000);
    await someoneAsks();
    await expoReceived(2);

    expect(sends()).toHaveLength(2);
    expect(pushed()).toEqual([
      joinRequestMessage(TAYLOR_TOKEN, BRISBANE),
      joinRequestMessage(TAYLOR_TOKEN, BRISBANE),
    ]);
  });

  test('[SHARING-401.3] pushes a request whose content was replaced, and not one sent again with the same content, nor a cancellation', async () => {
    const [taylor, casey] = await brisbaneInvitesCasey();
    await hasToken(taylor, TAYLOR_TOKEN);
    const P = joinRequest();
    const Q = joinRequest();

    const first = await pushedBy(() => sendRequest(casey, CODE_A, P));
    const again = await pushedBy(() => sendRequest(casey, CODE_A, P));
    const replaced = await pushedBy(() => sendRequest(casey, CODE_A, Q));
    const cancelled = await pushedBy(() => cancelRequest(casey, CODE_A));

    expect(first).toEqual([joinRequestMessage(TAYLOR_TOKEN, BRISBANE)]);
    expect(again).toEqual([]);
    expect(replaced).toEqual([joinRequestMessage(TAYLOR_TOKEN, BRISBANE)]);
    expect(cancelled).toEqual([]);
    expect(sends()).toHaveLength(2);
  });

  test('[SHARING-401.3] sends Expo nothing when no member device has a token', async () => {
    const [, casey] = await brisbaneInvitesCasey();
    await hasToken(casey, CASEY_TOKEN);

    expectRequestAnswered(
      await sendRequest(casey, CODE_A, joinRequest()),
      CODE_A,
    );
    await quiet();

    expect(expoRequests()).toEqual([]);
  });

  test('[SHARING-401.3] a refused request and a revoked invite push nothing', async () => {
    const [taylor, casey] = await brisbaneInvitesCasey();
    await hasToken(taylor, TAYLOR_TOKEN);
    await hasToken(casey, CASEY_TOKEN);

    expectRequestRefused(
      await sendRequest(casey, CODE_B, joinRequest()),
      NO_INVITE,
    );
    expectRequestRefused(
      await sendRequest(taylor, CODE_A, joinRequest()),
      ALREADY_A_MEMBER,
    );
    expectRequestAnswered(
      await sendRequest(casey, CODE_A, joinRequest()),
      CODE_A,
    );
    await expoReceived(1);
    expectRevoked(await revokeInvite(taylor, BRISBANE, CODE_A), CODE_A);
    await quiet();

    // Only the one request that was stored.
    expect(pushedTo()).toEqual([TAYLOR_TOKEN]);
  });
});

describe('SHARING-402.2', () => {
  test('[SHARING-402.2] pushes an approval to the phone that asked, and to no member device', async () => {
    const { taylor, casey, P, S } = await caseyAsked();
    const dana = await registered(DANA);
    await addMember(BRISBANE, dana);
    await hasToken(casey, CASEY_TOKEN);
    await hasToken(taylor, TAYLOR_TOKEN);
    await hasToken(dana, DANA_TOKEN);
    const approval = approvalOf(P, S);

    const messages = await pushedBy(async () =>
      expectApproved(
        await approve(taylor, BRISBANE, casey, approval),
        casey,
        approval,
        [1],
      ),
    );

    expect(messages).toEqual([approvedMessage(CASEY_TOKEN, CODE_A)]);
    expect(sends()).toHaveLength(1);
  });

  test('[SHARING-402.2] pushes an approval in a takeover as any approval', async () => {
    const world = await caseyAsksWithDanaIn();
    const { taylor, casey, dana } = world;
    await hasToken(casey, CASEY_TOKEN);
    await hasToken(dana, DANA_TOKEN);
    const takeover = caseyForDana(world);

    const messages = await pushedBy(async () =>
      expectTakenOver(
        await takeOver(taylor, BRISBANE, casey, takeover),
        casey,
        takeover,
        [1],
      ),
    );

    expect(messages).toEqual([approvedMessage(CASEY_TOKEN, CODE_A)]);
  });

  test('[SHARING-402.2] pushes a rejection to the phone that asked, and to no other phone that asked', async () => {
    const { taylor, casey, P } = await caseyAsked();
    await hasToken(casey, CASEY_TOKEN);
    await hasToken(taylor, TAYLOR_TOKEN);
    const other = await someoneAsks();
    await hasToken(other, DANA_TOKEN);
    await quiet();
    const before = pushed().length;

    expectRejected(await reject(taylor, BRISBANE, casey, P), casey);
    await quiet();

    expect(pushed().slice(before)).toEqual([
      declinedMessage(CASEY_TOKEN, CODE_A),
    ]);
  });

  test('[SHARING-402.2] sends Expo nothing for a decision when the phone that asked has no token', async () => {
    const { taylor, casey, P, S } = await caseyAsked();
    await hasToken(taylor, TAYLOR_TOKEN);
    const approval = approvalOf(P, S);

    const messages = await pushedBy(async () =>
      expectApproved(
        await approve(taylor, BRISBANE, casey, approval),
        casey,
        approval,
        [1],
      ),
    );

    expect(messages).toEqual([]);
    expect(expoRequests()).toEqual([]);
  });

  test('[SHARING-402.2] a refused approval, a refused rejection, a cancellation and a revoked invite push nothing to a phone that asked', async () => {
    const { taylor, casey, P, S } = await caseyAsked({ sequence: 0 });
    await hasToken(casey, CASEY_TOKEN);
    await withEvents(taylor, BRISBANE, 3);

    expectDecisionRefused(
      await approve(taylor, BRISBANE, casey, approvalOf(P, S)),
      BEHIND,
    );
    // A rejection that names another content than the request's.
    expectDecisionRefused(
      await reject(taylor, BRISBANE, casey, joinRequest()),
      NO_REQUEST,
    );
    const other = await someoneAsks();
    await hasToken(other, DANA_TOKEN);
    expect((await cancelRequest(casey, CODE_A)).status).toBe(200);
    expectRevoked(await revokeInvite(taylor, BRISBANE, CODE_A), CODE_A);
    await quiet();

    expect(expoRequests()).toEqual([]);
  });
});

describe('SHARING-403.1', () => {
  test("[SHARING-403.1] sends one POST to Expo's send endpoint with the access token and a JSON array, also for one message", async () => {
    const [taylor, casey] = await brisbaneInvitesCasey();
    await hasToken(taylor, TAYLOR_TOKEN);

    expectRequestAnswered(
      await sendRequest(casey, CODE_A, joinRequest()),
      CODE_A,
    );
    await expoReceived(1);

    expect(expoRequests()).toHaveLength(1);
    const [request] = expoRequests();
    expect(request!.url).toBe(SEND_URL);
    expect(request!.method).toBe('POST');
    expect(request!.headers.authorization).toBe(`Bearer ${ACCESS_TOKEN}`);
    expect(request!.headers['content-type']).toMatch(/^application\/json/u);
    expect(Array.isArray(request!.body)).toBe(true);
    expect(request!.body).toHaveLength(1);
    // Nothing of a phone but its push token.
    const sent = JSON.stringify([request!.body, request!.headers]);
    for (const phone of [taylor, casey]) {
      expect(sent).not.toContain(phone.deviceId);
      expect(sent).not.toContain(phone.publicKey);
    }
  });

  test('[SHARING-403.1] the messages for twenty member devices go in one request', async () => {
    const [taylor, casey] = await brisbaneInvitesCasey();
    await hasToken(taylor, 'ExponentPushToken[member-0]');
    for (let each = 1; each < 20; each += 1) {
      const member = await registered();
      await addMember(BRISBANE, member);
      await hasToken(member, `ExponentPushToken[member-${each}]`);
    }

    expectRequestAnswered(
      await sendRequest(casey, CODE_A, joinRequest()),
      CODE_A,
    );
    await expoReceived(1);

    expect(sends()).toHaveLength(1);
    expect(pushedTo().sort()).toEqual(
      Array.from(
        { length: 20 },
        (_, each) => `ExponentPushToken[member-${each}]`,
      ).sort(),
    );
  });
});

describe('SHARING-404.1', () => {
  test('[SHARING-404.1] answers the request to join while Expo has not answered, gives Expo up after 5,000 milliseconds, and sends nothing again', async () => {
    const [taylor, casey] = await brisbaneInvitesCasey();
    await hasToken(taylor, TAYLOR_TOKEN);
    expoAnswers(() => 'hang');

    const answer = await sendRequest(casey, CODE_A, joinRequest());

    // The answer came first: nothing sent to Expo has been given up by now.
    expect(sends().filter(({ givenUpAt }) => givenUpAt)).toEqual([]);
    expectRequestAnswered(answer, CODE_A);
    await expoReceived(1);
    const [request] = sends();
    const until = Date.now() + GIVE_UP_AFTER_MS + 2_000;
    while (request!.givenUpAt === undefined && Date.now() < until) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    expect(request!.givenUpAt).toBeDefined();
    const waited = request!.givenUpAt! - request!.receivedAt;
    expect(waited).toBeGreaterThanOrEqual(GIVE_UP_AFTER_MS - 100);
    expect(waited).toBeLessThan(GIVE_UP_AFTER_MS + 1_500);
    await quiet();
    expect(expoRequests()).toHaveLength(1);
    // Nothing was stored or deleted because of it.
    expect(await timesStored(TAYLOR_TOKEN)).toBe(1);
    expoAnswersAsUsual();
    expect(await stillPushedTo(TAYLOR_TOKEN)).toBe(true);
  });

  test.each([
    ['500', { status: 500, body: {} }],
    ['429', { status: 429, body: { errors: [{ code: 'TOO_MANY_REQUESTS' }] } }],
    ['401', { status: 401, body: { errors: [{ code: 'UNAUTHORIZED' }] } }],
    ['text that is not JSON', { status: 200, text: 'not json' }],
    ['no ticket for the message', { status: 200, body: { data: [] } }],
    [
      'two tickets for one message',
      {
        status: 200,
        body: { data: [NOT_REGISTERED, { status: 'ok', id: 'ticket-9' }] },
      },
    ],
    ['data that is no array', { status: 200, body: { data: NOT_REGISTERED } }],
    [
      'a ticket as an error status',
      { status: 400, body: { data: [NOT_REGISTERED] } },
    ],
  ] as const)(
    '[SHARING-404.1] gives the same answer when Expo answers %s, does not send again, stores no ticket and deletes no token',
    async (_, expoAnswer) => {
      const [taylor, casey] = await brisbaneInvitesCasey();
      await hasToken(taylor, TAYLOR_TOKEN);
      expoAnswers(() => expoAnswer);

      const answer = await sendRequest(casey, CODE_A, joinRequest());
      await expoReceived(1);

      expectRequestAnswered(answer, CODE_A);
      expect(expoRequests()).toHaveLength(1);
      expect(await timesStored('ticket-9')).toBe(0);
      expoAnswersAsUsual();
      expect(await stillPushedTo(TAYLOR_TOKEN)).toBe(true);
    },
  );

  test('[SHARING-404.1] gives the same answer when Expo cannot be reached', async () => {
    const [taylor, casey] = await brisbaneInvitesCasey();
    await hasToken(taylor, TAYLOR_TOKEN);
    expoAnswers(() => 'unreachable');

    const answer = await sendRequest(casey, CODE_A, joinRequest());
    await expoReceived(1);

    expectRequestAnswered(answer, CODE_A);
    expect(expoRequests()).toHaveLength(1);
    expoAnswersAsUsual();
    expect(await stillPushedTo(TAYLOR_TOKEN)).toBe(true);
  });

  test('[SHARING-404.1] answers an approval and a rejection while Expo has not answered', async () => {
    const { taylor, casey, P, S } = await caseyAsked();
    await hasToken(casey, CASEY_TOKEN);
    const other = await someoneAsks();
    await hasToken(other, DANA_TOKEN);
    const Q = joinRequest();
    expectRequestAnswered(await sendRequest(other, CODE_A, Q), CODE_A);
    expoAnswers(() => 'hang');
    const approval = approvalOf(P, S);

    const rejected = await reject(taylor, BRISBANE, other, Q);
    const approved = await approve(taylor, BRISBANE, casey, approval);

    expect(sends().filter(({ givenUpAt }) => givenUpAt)).toEqual([]);
    expectRejected(rejected, other);
    expectApproved(approved, casey, approval, [1]);
    await expoReceived(2);
    expect(pushedTo().sort()).toEqual([CASEY_TOKEN, DANA_TOKEN].sort());
  });
});

describe('SHARING-405.1', () => {
  test('[SHARING-405.1] served without an Expo access token, takes tokens and sends Expo nothing; served with one, pushes to the tokens it took', async () => {
    const [taylor, casey] = await brisbaneInvitesCasey();
    await serveWithExpoAccessToken(undefined);

    await hasToken(taylor, TAYLOR_TOKEN);
    expectRequestAnswered(
      await sendRequest(casey, CODE_A, joinRequest()),
      CODE_A,
    );
    await quiet();
    const without = expoRequests().length;
    await serveWithExpoAccessToken(ACCESS_TOKEN);
    const messages = await pushedBy(() => someoneAsks());

    expect(without).toBe(0);
    expect(messages).toEqual([joinRequestMessage(TAYLOR_TOKEN, BRISBANE)]);
  });
});

describe('SHARING-406.1', () => {
  test('[SHARING-406.1] deletes at once the token whose ticket says the device is not registered, and keeps the ticket of the message Expo accepted', async () => {
    const [taylor, casey, dana] = await threeInBrisbaneInviting();
    void casey;
    await hasToken(taylor, TAYLOR_TOKEN);
    await hasToken(dana, DANA_TOKEN);
    // In the order of the messages: Taylor's device ID comes before Dana's.
    expoAnswers(() => ({
      status: 200,
      body: { data: [NOT_REGISTERED, { status: 'ok', id: 'ticket-kept' }] },
    }));

    const first = await pushedBy(() => someoneAsks());
    expoAnswersAsUsual();
    await waitForTokenRemoval(TAYLOR_TOKEN);
    const second = await pushedBy(() => someoneAsks());

    expect(first.map(({ to }) => to)).toEqual([TAYLOR_TOKEN, DANA_TOKEN]);
    expect(second.map(({ to }) => to)).toEqual([DANA_TOKEN]);
    expect(await timesStored(TAYLOR_TOKEN)).toBe(0);
    await expectTicketStoredOnce('ticket-kept');
  });

  test.each([
    [
      'another error',
      {
        status: 'error',
        message: 'too many',
        details: { error: 'MessageRateExceeded' },
      },
    ],
    ['an error with no details', { status: 'error', message: 'unknown' }],
    ['an ok with no ID', { status: 'ok' }],
    ['an ok with an empty ID', { status: 'ok', id: '' }],
    [
      'an ok with an ID of 101 characters',
      { status: 'ok', id: 'x'.repeat(101) },
    ],
    ['a status it does not know', { status: 'later', id: 'ticket-odd' }],
  ])(
    '[SHARING-406.1] keeps the token and stores no ticket when the ticket is %s',
    async (_, ticket) => {
      const [taylor] = await brisbaneInvitesCasey();
      await hasToken(taylor, TAYLOR_TOKEN);
      expoAnswers(() => ({ status: 200, body: { data: [ticket] } }));

      await pushedBy(() => someoneAsks());
      expoAnswersAsUsual();

      expect(await stillPushedTo(TAYLOR_TOKEN)).toBe(true);
      await waitForTicket('ticket-1');
      expect(await timesStored('ticket-odd')).toBe(0);
      expect(await timesStored('x'.repeat(101))).toBe(0);
      // The Cron trigger has nothing of that push to ask Expo about.
      const checksBefore = receiptChecks().length;
      await cronFires();
      const asked = receiptChecks()
        .slice(checksBefore)
        .flatMap(({ body }) => (body as { ids: string[] }).ids);
      // Only the ticket of the later push, which Expo accepted.
      expect(asked).toEqual(['ticket-1']);
    },
  );

  test('[SHARING-406.1] keeps the token a device handed after the message was sent, when the ticket says the old one is not registered', async () => {
    const [taylor] = await brisbaneInvitesCasey();
    await hasToken(taylor, TAYLOR_TOKEN);
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    expoAnswers(async () => {
      await held;
      return { status: 200, body: { data: [NOT_REGISTERED] } };
    });

    await someoneAsks();
    await expoReceived(1);
    await hasToken(taylor, NEWER);
    release();
    await quiet();
    expoAnswersAsUsual();

    expect(await stillPushedTo(NEWER)).toBe(true);
  });

  test('[SHARING-406.1] does not keep the ticket of a message Expo accepted when the device handed another token before Expo answered', async () => {
    setTime(Date.now() - HOUR);
    const [taylor] = await brisbaneInvitesCasey();
    await hasToken(taylor, TAYLOR_TOKEN);
    const { release } = expoHoldsItsAnswer();

    await someoneAsks();
    await expoReceived(1);
    await hasToken(taylor, NEWER);
    release();
    await quiet();
    expoAnswersAsUsual();
    // The receipt of the message to the old token.
    expoHasReceipts({ 'ticket-1': NOT_REGISTERED });
    await cronFires();

    expect(idsAsked()).toEqual([]);
    setTime(Date.now());
    expect(await stillPushedTo(NEWER)).toBe(true);
  });

  test('[SHARING-406.1] no longer keeps the other tickets of a device whose token a ticket says is not registered: their receipts delete no token it hands later', async () => {
    setTime(Date.now() - HOUR);
    const [taylor] = await brisbaneInvitesCasey();
    await hasToken(taylor, TAYLOR_TOKEN);
    await pushedBy(() => someoneAsks());
    await expectTicketStoredOnce('ticket-1');
    expoAnswers(() => ({ status: 200, body: { data: [NOT_REGISTERED] } }));
    await pushedBy(() => someoneAsks());
    expoAnswersAsUsual();

    await waitForTokenRemoval(TAYLOR_TOKEN);
    await hasToken(taylor, NEWER);
    expoHasReceipts({ 'ticket-1': NOT_REGISTERED });
    await cronFires();

    expect(idsAsked()).toEqual([]);
    setTime(Date.now());
    expect(await stillPushedTo(NEWER)).toBe(true);
  });

  test("[SHARING-406.1] a ticket that says one device is not registered ends that device's tickets, and no other device's: their receipts are still asked about", async () => {
    await twoTickets();
    expoAnswers((request) =>
      request.url.endsWith('/send')
        ? {
            status: 200,
            body: { data: [NOT_REGISTERED, { status: 'ok', id: 'ticket-9' }] },
          }
        : undefined,
    );

    await pushedBy(() => someoneAsks());
    expoAnswersAsUsual();

    await waitForTokenRemoval(TAYLOR_TOKEN);
    expect(await timesStored(TAYLOR_TOKEN)).toBe(0);
    await waitForTicket('ticket-9');
    await cronFires();
    expect(idsAsked()).toEqual(['ticket-2', 'ticket-9']);
  });
});

// The Workers entry file's `scheduled` handler, called as Cloudflare calls it when the
// Cron trigger fires (SYNC-145.2's test). The handler takes the API's time from the
// machine's clock, so a push that is to be an hour old at the check is made with the
// API's time an hour before now.

/** Calls the handler with the Worker's bindings on the test's database. */
function cronFires(
  bindings: Record<string, unknown> = { EXPO_ACCESS_TOKEN: ACCESS_TOKEN },
) {
  return worker.scheduled(
    { cron: '10 17 * * *', scheduledTime: Date.now() },
    {
      HYPERDRIVE: { connectionString: databaseUrl() },
      DATABASE_USAGE: ROOMY_USAGE,
      ...bindings,
    } as unknown as Parameters<typeof worker.scheduled>[1],
    { waitUntil: () => {}, passThroughOnException: () => {}, props: {} },
  );
}

/** The bindings of the Worker next to the database, on the test's database. */
const workerBindings = () =>
  ({
    HYPERDRIVE: { connectionString: databaseUrl() },
    DATABASE_USAGE: ROOMY_USAGE,
    EXPO_ACCESS_TOKEN: ACCESS_TOKEN,
  }) as unknown as Parameters<typeof worker.fetch>[1];

/** What Cloudflare hands a handler beside the request: here, a record of `waitUntil`. */
function contextRecording(waitedFor: Promise<unknown>[]) {
  return {
    waitUntil: (promise: Promise<unknown>) => {
      waitedFor.push(promise);
    },
    passThroughOnException: () => {},
    props: {},
  };
}

/** The ticket IDs the receipt checks since `from` asked Expo about, sorted. */
const idsAsked = (from = 0) =>
  receiptChecks()
    .slice(from)
    .flatMap(({ body }) => (body as { ids: string[] }).ids)
    .sort();

describe('SHARING-407.1', () => {
  test('[SHARING-407.1] asks Expo for the receipts of its tickets, deletes the token of a device that is not registered, and keeps no ticket that got a receipt', async () => {
    setTime(Date.now() - HOUR);
    const [taylor, , dana] = await threeInBrisbaneInviting();
    await hasToken(taylor, TAYLOR_TOKEN);
    await hasToken(dana, DANA_TOKEN);
    // ticket-1 is Taylor's and ticket-2 Dana's: the tickets follow the messages.
    await pushedBy(() => someoneAsks());
    expoHasReceipts({
      'ticket-1': NOT_REGISTERED,
      'ticket-2': { status: 'ok' },
    });

    await waitForTicket('ticket-1');
    await waitForTicket('ticket-2');
    await cronFires();

    expect(receiptChecks()).toHaveLength(1);
    const [check] = receiptChecks();
    expect(check!.url).toBe(RECEIPTS_URL);
    expect(check!.method).toBe('POST');
    expect(check!.headers.authorization).toBe(`Bearer ${ACCESS_TOKEN}`);
    expect(check!.headers['content-type']).toMatch(/^application\/json/u);
    expect(Object.keys(check!.body as object)).toEqual(['ids']);
    expect(idsAsked()).toEqual(['ticket-1', 'ticket-2']);
    expect(await timesStored('ticket-1')).toBe(0);
    expect(await timesStored('ticket-2')).toBe(0);
    expect(await timesStored(TAYLOR_TOKEN)).toBe(0);
    setTime(Date.now());
    const later = await pushedBy(() => someoneAsks());
    expect(later.map(({ to }) => to)).toEqual([DANA_TOKEN]);
    // The next trigger asks only about the push made since.
    const from = receiptChecks().length;
    await waitForTicket('ticket-3');
    await cronFires();
    expect(idsAsked(from)).toEqual(['ticket-3']);
  });

  test('[SHARING-407.1] keeps a ticket that has no receipt yet and asks again at the next trigger, until the ticket is over 24 hours old', async () => {
    setTime(Date.now() - (24 * HOUR - MINUTE));
    const [taylor] = await brisbaneInvitesCasey();
    await hasToken(taylor, TAYLOR_TOKEN);
    await pushedBy(() => someoneAsks());

    await waitForTicket('ticket-1');
    await cronFires();
    await cronFires();

    // A minute short of 24 hours old: asked about each time, and still kept.
    expect(idsAsked()).toEqual(['ticket-1', 'ticket-1']);
    expect(await timesStored('ticket-1')).toBe(1);
    // The same push, had it been made a minute over 24 hours ago.
    setTime(Date.now() - (24 * HOUR + MINUTE));
    await pushedBy(() => someoneAsks());
    const from = receiptChecks().length;
    await waitForTicket('ticket-2');
    await cronFires();
    expect(idsAsked(from)).toEqual(['ticket-1', 'ticket-2']);
    expect(await timesStored('ticket-2')).toBe(0);
    expect(await timesStored('ticket-1')).toBe(1);
    // No receipt deleted a token.
    setTime(Date.now());
    expect(await stillPushedTo(TAYLOR_TOKEN)).toBe(true);
  });

  test.each([
    ['InvalidCredentials'],
    ['MessageTooBig'],
    ['MessageRateExceeded'],
    ['MismatchSenderId'],
  ])(
    '[SHARING-407.1] a receipt with the error %s deletes no token, and its ticket is no longer kept',
    async (error) => {
      setTime(Date.now() - HOUR);
      const [taylor] = await brisbaneInvitesCasey();
      await hasToken(taylor, TAYLOR_TOKEN);
      await pushedBy(() => someoneAsks());
      expoHasReceipts({
        'ticket-1': { status: 'error', message: 'no', details: { error } },
      });

      await waitForTicket('ticket-1');
      await cronFires();

      expect(await timesStored('ticket-1')).toBe(0);
      setTime(Date.now());
      expect(await stillPushedTo(TAYLOR_TOKEN)).toBe(true);
    },
  );

  test('[SHARING-407.1] a receipt for the token a device had before does not delete the one it has now', async () => {
    setTime(Date.now() - HOUR);
    const [taylor] = await brisbaneInvitesCasey();
    await hasToken(taylor, TAYLOR_TOKEN);
    await pushedBy(() => someoneAsks());
    await waitForTicket('ticket-1');
    await hasToken(taylor, NEWER);
    expoHasReceipts({ 'ticket-1': NOT_REGISTERED });

    await cronFires();

    // The ticket went with the token it was for (SHARING-400.3).
    expect(idsAsked()).toEqual([]);
    setTime(Date.now());
    expect(await stillPushedTo(NEWER)).toBe(true);
  });

  test("[SHARING-397.2] [SHARING-400.3] a device that hands another token ends its own tickets, and no other device's: their receipts are still asked about", async () => {
    const { taylor } = await twoTickets();

    await hasToken(taylor, NEWER);
    await cronFires();

    expect(idsAsked()).toEqual(['ticket-2']);
  });

  test('[SHARING-407.1] a receipt read after the device handed another token deletes nothing: the ticket was no longer kept by then', async () => {
    setTime(Date.now() - HOUR);
    const [taylor] = await brisbaneInvitesCasey();
    await hasToken(taylor, TAYLOR_TOKEN);
    await pushedBy(() => someoneAsks());
    expoHasReceipts({ 'ticket-1': NOT_REGISTERED });
    const { release, received } = expoHoldsItsAnswer();

    await waitForTicket('ticket-1');
    const check = cronFires();
    // Expo has the check's request, and has not answered it yet.
    await received;
    await hasToken(taylor, NEWER);
    release();
    await check;
    expoAnswersAsUsual();

    expect(idsAsked()).toEqual(['ticket-1']);
    setTime(Date.now());
    expect(await stillPushedTo(NEWER)).toBe(true);
  });

  test('[SHARING-407.1] a receipt that deletes a token ends the other tickets of that device: one with no receipt yet deletes nothing later', async () => {
    setTime(Date.now() - HOUR);
    const [taylor] = await brisbaneInvitesCasey();
    await hasToken(taylor, TAYLOR_TOKEN);
    await pushedBy(() => someoneAsks());
    await pushedBy(() => someoneAsks());
    // ticket-2 has no receipt yet.
    expoHasReceipts({ 'ticket-1': NOT_REGISTERED });

    await waitForTicket('ticket-1');
    await waitForTicket('ticket-2');
    await cronFires();

    expect(idsAsked()).toEqual(['ticket-1', 'ticket-2']);
    expect(await timesStored(TAYLOR_TOKEN)).toBe(0);
    expect(await timesStored('ticket-2')).toBe(0);
    await hasToken(taylor, NEWER);
    const from = receiptChecks().length;
    expoHasReceipts({ 'ticket-2': NOT_REGISTERED });
    await cronFires();
    expect(idsAsked(from)).toEqual([]);
    setTime(Date.now());
    expect(await stillPushedTo(NEWER)).toBe(true);
  });

  test("[SHARING-407.1] a receipt that deletes one device's token ends that device's tickets, and no other device's: one with no receipt yet is asked about at the next trigger", async () => {
    await twoTickets();
    expoHasReceipts({ 'ticket-1': NOT_REGISTERED });

    await cronFires();

    expect(await timesStored('ticket-2')).toBe(1);
    const from = receiptChecks().length;
    await cronFires();
    expect(idsAsked(from)).toEqual(['ticket-2']);
  });

  test('[SHARING-407.1] asks about more than 1,000 tickets in requests of at most 1,000, each ticket once', async () => {
    setTime(Date.now() - HOUR);
    const [taylor, casey] = await brisbaneInvitesCasey();
    await hasToken(taylor, 'ExponentPushToken[member-0]');
    for (let each = 1; each < 20; each += 1) {
      const member = await registered();
      await addMember(BRISBANE, member);
      await hasToken(member, `ExponentPushToken[member-${each}]`);
    }
    await hasToken(casey, CASEY_TOKEN);
    // Fifty requests of 20 messages: the same phone replaces its request's content.
    let last = joinRequest();
    for (let each = 0; each < 50; each += 1) {
      last = joinRequest();
      expectRequestAnswered(await sendRequest(casey, CODE_A, last), CODE_A);
    }
    // And one message more, to the phone that asked.
    expectRejected(await reject(taylor, BRISBANE, casey, last), casey);
    await expoReceived(51);
    expect(pushed()).toHaveLength(1_001);

    await waitForCount(
      async () => {
        const [{ count }] = await sql()<{ count: number }[]>`
          SELECT count(*)::int AS count FROM push_tickets`;
        return count;
      },
      (count) => count < 1_001,
    );
    await cronFires();

    expect(receiptChecks()).toHaveLength(2);
    for (const { body } of receiptChecks()) {
      expect((body as { ids: string[] }).ids.length).toBeLessThanOrEqual(1_000);
    }
    expect(idsAsked()).toEqual(
      Array.from({ length: 1_001 }, (_, each) => `ticket-${each + 1}`).sort(),
    );
  }, 60_000);

  test('[SHARING-407.1] sends Expo nothing when it keeps no ticket', async () => {
    const [taylor] = await brisbaneInvitesCasey();
    await hasToken(taylor, TAYLOR_TOKEN);

    await cronFires();

    expect(expoRequests()).toEqual([]);
  });
});

/** Everything an error says: its own text, its cause's, and that of the errors it gathers. */
function saidBy(error: unknown): string {
  if (!(error instanceof Error)) {
    try {
      return `${String(error)}\n${JSON.stringify(error)}`;
    } catch {
      return String(error);
    }
  }
  const gathered = error instanceof AggregateError ? error.errors : [];
  return [
    error.name,
    error.message,
    error.stack ?? '',
    JSON.stringify(Object.entries(error)),
    ...[error.cause, ...gathered]
      .filter((each) => each !== undefined)
      .map(saidBy),
  ].join('\n');
}

/** The trigger ends with an error, and nothing the error says holds the Expo access token (SHARING-405.1). */
async function expectFailedWithoutTheToken(ending: Promise<unknown>) {
  const failure = await ending.then(
    () => undefined,
    (error: unknown) => ({ error }),
  );
  expect(failure).toBeDefined();
  expect(saidBy(failure!.error)).not.toContain(ACCESS_TOKEN);
}

describe('SHARING-408.1', () => {
  /** A push an hour ago to Taylor's token, with the ticket `ticket-1`. */
  async function anHourAgo() {
    setTime(Date.now() - HOUR);
    const [taylor] = await brisbaneInvitesCasey();
    await hasToken(taylor, TAYLOR_TOKEN);
    await pushedBy(() => someoneAsks());
    await expectTicketStoredOnce('ticket-1');
  }

  test.each([
    ['503', { status: 503, body: {} }],
    ['401', { status: 401, body: { errors: [{ code: 'UNAUTHORIZED' }] } }],
    ['text that is not JSON', { status: 200, text: 'not json' }],
    ['data that is an array', { status: 200, body: { data: [] } }],
    ['no data', { status: 200, body: {} }],
    ['nothing it can reach', 'unreachable'],
  ] as const)(
    '[SHARING-408.1] [SHARING-405.1] ends with an error that does not hold the access token when Expo answers the check with %s, keeps the ticket and the token, and asks again at the next trigger',
    async (_, expoAnswer) => {
      await anHourAgo();
      expoHasReceipts({ 'ticket-1': NOT_REGISTERED });
      expoAnswers(() => expoAnswer);

      await expectFailedWithoutTheToken(cronFires());

      expect(await timesStored('ticket-1')).toBe(1);
      expect(await timesStored(TAYLOR_TOKEN)).toBe(1);
      expoAnswersAsUsual();
      const from = receiptChecks().length;
      await cronFires();
      expect(idsAsked(from)).toEqual(['ticket-1']);
      expect(await timesStored(TAYLOR_TOKEN)).toBe(0);
    },
  );

  test('[SHARING-408.1] gives the check up 5,000 milliseconds after Expo got it, and ends with an error then', async () => {
    await anHourAgo();
    expoAnswers(() => 'hang');
    const started = Date.now();

    await expectFailedWithoutTheToken(cronFires());

    const [check] = receiptChecks();
    expect(check!.givenUpAt).toBeDefined();
    expect(check!.givenUpAt! - check!.receivedAt).toBeGreaterThanOrEqual(
      GIVE_UP_AFTER_MS - 100,
    );
    expect(Date.now() - started).toBeLessThan(GIVE_UP_AFTER_MS + 3_000);
    expect(await timesStored('ticket-1')).toBe(1);
    expect(await timesStored(TAYLOR_TOKEN)).toBe(1);
  });

  test('[SHARING-408.1] ends with an error when it keeps a ticket and has no Expo access token, and sends Expo nothing', async () => {
    await anHourAgo();
    const before = expoRequests().length;

    await expect(cronFires({})).rejects.toThrow();

    expect(expoRequests()).toHaveLength(before);
    expect(await timesStored('ticket-1')).toBe(1);
  });

  test('[SHARING-408.1] without a ticket, a trigger with no Expo access token ends as it did before', async () => {
    await brisbaneInvitesCasey();

    await cronFires({});

    expect(expoRequests()).toEqual([]);
  });

  test('[SHARING-408.1] a ticket over 24 hours old is no longer kept even when the check cannot be done', async () => {
    setTime(Date.now() - 25 * HOUR);
    const [taylor] = await brisbaneInvitesCasey();
    await hasToken(taylor, TAYLOR_TOKEN);
    await pushedBy(() => someoneAsks());
    expoAnswers(() => ({ status: 503, body: {} }));

    await waitForTicket('ticket-1');
    await expectFailedWithoutTheToken(cronFires());

    expect(await timesStored('ticket-1')).toBe(0);
    expect(await timesStored(TAYLOR_TOKEN)).toBe(1);
  });

  test('[SHARING-408.1] checks the receipts when the cleanup fails, and ends with an error', async () => {
    await anHourAgo();
    expoHasReceipts({ 'ticket-1': { status: 'ok' } });
    // The cleanup's first delete fails; the rest works (SYNC-464.1's test).
    await sql().unsafe(`
      CREATE FUNCTION refuse_deletes() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'could not extend file: the project size limit was exceeded';
      END $$`);
    await sql().unsafe(`
      CREATE TRIGGER refuse_deletes BEFORE DELETE ON device_requests
        FOR EACH STATEMENT EXECUTE FUNCTION refuse_deletes()`);

    await expectFailedWithoutTheToken(cronFires());

    expect(idsAsked()).toEqual(['ticket-1']);
    expect(await timesStored('ticket-1')).toBe(0);
  });

  test('[SHARING-408.1] a check that cannot be done does not undo the cleanup', async () => {
    await anHourAgo();
    expoAnswers(() => ({ status: 503, body: {} }));
    // A request record old enough for the cleanup to delete (SYNC-140.1).
    const old = await registered();
    setTime(Date.now() - 2 * DAY);
    expect((await send(signedBy(old))).status).toBe(404);
    const [{ before }] = await sql()<{ before: number }[]>`
      SELECT count(*)::int AS before FROM device_requests
      WHERE device_id = ${old.deviceId}`;

    await expectFailedWithoutTheToken(cronFires());

    const [{ after }] = await sql()<{ after: number }[]>`
      SELECT count(*)::int AS after FROM device_requests
      WHERE device_id = ${old.deviceId}`;
    expect(before).toBeGreaterThan(0);
    expect(after).toBeLessThan(before);
  });
});

/** A Wrangler configuration as JSON: its comments are whole lines, and it has trailing commas. */
function readConfig(file: string) {
  const json = readFileSync(path.join(__dirname, '../..', file), 'utf8')
    .split('\n')
    .filter((line) => !/^\s*\/\//u.test(line))
    .join('\n')
    .replace(/,(\s*[}\]])/gu, '$1');
  return JSON.parse(json) as {
    env?: Record<string, { secrets?: { required?: string[] } }>;
  };
}

async function workerAnswer(
  signed: SentRequest,
  waitedFor: Promise<unknown>[],
): Promise<Answer> {
  const response = await worker.fetch(
    new Request(`https://api.example.test${signed.path}`, {
      method: signed.method,
      headers: signed.headers,
      body: signed.body,
    }),
    workerBindings(),
    contextRecording(waitedFor),
  );
  return { status: response.status, body: await response.json() };
}

// Wait for the whole send, including the database work after Expo answers.
async function throughWorker(phone: Phone, input: RequestInput) {
  const waitedFor: Promise<unknown>[] = [];
  const answer = await workerAnswer(signedBy(phone, input), waitedFor);
  await Promise.all(waitedFor);
  return answer;
}

describe('the language of a push', () => {
  beforeEach(() => setTime(Date.now()));

  const chinese = (phone: Phone, token: string) =>
    send(signedBy(phone, tokenRequest({ token, language: 'zh-Hant' })));
  const accepted = { status: 200, body: {} };
  const requestInChinese = (token: string) => ({
    ...joinRequestMessage(token, BRISBANE),
    title: '加入申請',
    body: '有人想加入你的共用群組。',
  });
  const approvedInChinese = {
    ...approvedMessage(CASEY_TOKEN, CODE_A),
    title: '申請已核准',
    body: '你已加入共用群組。',
  };
  const declinedInChinese = {
    ...declinedMessage(CASEY_TOKEN, CODE_A),
    title: '申請遭拒',
    body: '你的加入申請未獲核准。',
  };
  const rejectionOf = (casey: Phone, content: Uint8Array) => ({
    method: 'DELETE',
    path: decisionPath(BRISBANE, casey) + naming(content),
  });

  async function ask(phone: Phone) {
    const answer = await throughWorker(phone, {
      method: 'PUT',
      path: requestPath(CODE_A),
      body: requestBody(joinRequest()),
    });
    expectRequestAnswered(answer, CODE_A);
  }

  test.each([1, 200])(
    '[SHARING-397.2] [SHARING-398.2] takes the first report in Traditional Chinese with a %d-character token',
    async (length) => {
      const [taylor, casey] = await brisbaneInvitesCasey();
      const token = `ExponentPushToken[${'a'.repeat(length)}]`;
      const report = await chinese(taylor, token);
      await ask(casey);
      expect({ report, messages: pushed() }).toEqual({
        report: accepted,
        messages: [requestInChinese(token)],
      });
    },
  );

  test('[SHARING-397.2] [SHARING-400.3] [SHARING-401.3] [SHARING-424.1] uses each member’s last language in a single send, also after changing just the language', async () => {
    const [taylor, casey] = await brisbaneInvitesCasey();
    const dana = await registered(DANA);
    await addMember(BRISBANE, dana);
    await addMember(BRISBANE, await registered());
    await hasToken(dana, DANA_TOKEN);
    await hasToken(taylor, TAYLOR_TOKEN);
    await hasToken(casey, CASEY_TOKEN);
    const first = await chinese(taylor, TAYLOR_TOKEN);
    await ask(casey);
    expect(await timesStored('ticket-1')).toBe(1);
    expect(await timesStored('ticket-2')).toBe(1);

    // The same applicant replaces the request. The two members switch
    // languages without changing tokens or invalidating the first tickets.
    const second = await chinese(dana, DANA_TOKEN);
    await hasToken(taylor, TAYLOR_TOKEN);
    await ask(casey);
    expect(sends().map(messagesOf)).toEqual([
      [
        requestInChinese(TAYLOR_TOKEN),
        joinRequestMessage(DANA_TOKEN, BRISBANE),
      ],
      [
        joinRequestMessage(TAYLOR_TOKEN, BRISBANE),
        requestInChinese(DANA_TOKEN),
      ],
    ]);
    expect([first, second]).toEqual([accepted, accepted]);
    for (const id of [
      'ticket-1',
      'ticket-2',
      'ticket-3',
      'ticket-4',
      TAYLOR_TOKEN,
      DANA_TOKEN,
    ]) {
      expect(await timesStored(id)).toBe(1);
    }
    for (const request of sends()) {
      expect(JSON.stringify(request.headers)).not.toContain('zh-Hant');
    }
    const stored = Object.values(await databaseContents())
      .flat()
      .join('\n');
    for (const text of ['加入申請', '有人想加入你的共用群組。']) {
      expect(stored).not.toContain(text);
    }
  });

  test('[SHARING-400.3] stores a language change and keeps no history when the phone switches back', async () => {
    const phone = await registered(CASEY);
    await hasToken(phone, CASEY_TOKEN);
    const change = signedBy(
      phone,
      tokenRequest({ token: CASEY_TOKEN, language: 'zh-Hant' }),
    );
    const back = signedBy(phone, tokenRequest({ token: CASEY_TOKEN }));
    // Only the signed requests' own records survive a round trip to English.
    const contents = () => apartFromRequests(change, back);
    const before = await contents();
    const answer = await send(change);
    const changed = await contents();
    expect(await send(back)).toEqual(accepted);

    expect(await contents()).toEqual(before);
    expect(changed).not.toEqual(before);
    expect(answer).toEqual(accepted);
  });

  // Compare the former holder's rows before it hands any token and after
  // it loses the binding. Signing requests leaves replay records. Finishing a
  // move also changes membership and the transfer itself, independently.
  async function deviceRows(phone: Phone, moving = false) {
    const unrelated = new Set(['device_requests']);
    if (moving) {
      unrelated.add('group_members');
      unrelated.add('group_transferred_devices');
      unrelated.add('live_transfers');
    }
    const id = phone.deviceId;
    const bytes = `bytes:${id.replaceAll('-', '')}`;
    return Object.entries(await databaseContents())
      .filter(([table]) => !unrelated.has(table))
      .map(([table, rows]) => [
        table,
        rows.filter((row) => row.includes(id) || row.includes(bytes)),
      ]);
  }

  describe.each(['English', 'Traditional Chinese'])(
    'a binding in %s',
    (language) => {
      async function bind(phone: Phone, token: string, moving = false) {
        const before = await deviceRows(phone, moving);
        await hasToken(phone, token);
        expect(await deviceRows(phone, moving)).not.toEqual(before);
        if (language === 'Traditional Chinese') {
          const report = signedBy(
            phone,
            tokenRequest({ token, language: 'zh-Hant' }),
          );
          const english = await apartFromRequests(report);
          expect(await send(report)).toEqual(accepted);
          expect(await apartFromRequests(report)).not.toEqual(english);
        }
        expect(await timesStored(token)).toBe(1);
        return before;
      }

      const requestFor = (token: string) =>
        language === 'Traditional Chinese'
          ? requestInChinese(token)
          : joinRequestMessage(token, BRISBANE);

      test.each(['ticket', 'receipt'])(
        '[SHARING-400.3] a DeviceNotRegistered %s clears the token and its language',
        async (source) => {
          const [taylor, casey] = await brisbaneInvitesCasey();
          const before = await bind(taylor, TAYLOR_TOKEN);
          if (source === 'ticket') {
            expoAnswers(() => ({
              status: 200,
              body: { data: [NOT_REGISTERED] },
            }));
          }
          await ask(casey);
          expect(pushed()).toEqual([requestFor(TAYLOR_TOKEN)]);
          if (source === 'receipt') {
            expect(await timesStored('ticket-1')).toBe(1);
            expoHasReceipts({ 'ticket-1': NOT_REGISTERED });
            await cronFires();
            expect(idsAsked()).toEqual(['ticket-1']);
          }
          expect(await timesStored('ticket-1')).toBe(0);
          expect(await timesStored(TAYLOR_TOKEN)).toBe(0);
          expect(await deviceRows(taylor)).toEqual(before);
        },
      );

      test('[SHARING-400.3] finishing a move clears the old phone’s token and language', async () => {
        const [, , dana] = await threeInBrisbaneInviting();
        const fresh = await registered(NEW_PHONE);
        const X = newId();
        const opened = now();
        expectOpened(await open(fresh, X), opened);
        setTime(opened + 500);
        expectMoveApproved(
          await approveMove(dana, X, [brisbane()]),
          opened + 500,
        );
        setTime(opened + 1_000);
        const before = await bind(dana, DANA_TOKEN, true);
        const sent = finishOf(BRISBANE);
        expectFinished(await finish(fresh, X, sent), sent, [[1]]);
        expect(await timesStored(DANA_TOKEN)).toBe(0);
        expect(await deviceRows(dana, true)).toEqual(before);
      });

      test('[SHARING-397.2] [SHARING-400.3] [SHARING-424.1] a claim in English clears the former holder’s language and pushes in English to the new holder', async () => {
        const [taylor, casey] = await brisbaneInvitesCasey();
        const dana = await registered(DANA);
        const before = await bind(dana, DANA_TOKEN);
        await hasToken(taylor, DANA_TOKEN);
        expect(await deviceRows(dana)).toEqual(before);
        expect(await timesStored(DANA_TOKEN)).toBe(1);
        await ask(casey);
        expect(pushed()).toEqual([joinRequestMessage(DANA_TOKEN, BRISBANE)]);
      });

      test('[SHARING-397.2] [SHARING-400.3] [SHARING-424.1] replacing the token in English pushes only to the replacement, in English', async () => {
        const [taylor, casey] = await brisbaneInvitesCasey();
        await bind(taylor, TAYLOR_TOKEN);
        await ask(casey);
        expect(await timesStored('ticket-1')).toBe(1);
        await hasToken(taylor, NEWER);
        expect(await timesStored(TAYLOR_TOKEN)).toBe(0);
        expect(await timesStored('ticket-1')).toBe(0);
        await ask(casey);
        expect(sends().map(messagesOf)).toEqual([
          [requestFor(TAYLOR_TOKEN)],
          [joinRequestMessage(NEWER, BRISBANE)],
        ]);
      });
    },
  );

  test('[SHARING-397.2] [SHARING-400.3] [SHARING-424.1] the same token claimed by another device takes its new language and loses its old tickets', async () => {
    const [taylor, , dana] = await threeInBrisbaneInviting();
    const applicant = await registered();
    await hasToken(taylor, TAYLOR_TOKEN);
    await ask(applicant);
    expect(await timesStored('ticket-1')).toBe(1);
    const claim = await chinese(dana, TAYLOR_TOKEN);
    await hasToken(taylor, NEWER);
    await ask(applicant);

    expect(sends().map(messagesOf)).toEqual([
      [joinRequestMessage(TAYLOR_TOKEN, BRISBANE)],
      [joinRequestMessage(NEWER, BRISBANE), requestInChinese(TAYLOR_TOKEN)],
    ]);
    expect(claim).toEqual(accepted);
    expect(await timesStored('ticket-1')).toBe(0);
    expect(await timesStored(TAYLOR_TOKEN)).toBe(1);
  });

  test('[SHARING-398.2] [SHARING-400.3] a malformed report changes neither the push token nor its language', async () => {
    const { taylor, casey, P } = await caseyAsked();
    await hasToken(casey, CASEY_TOKEN);
    const first = await chinese(casey, CASEY_TOKEN);
    const token = 'ExponentPushToken[other]';
    for (const invalid of [
      tokenRequest({ token, language: 'zh-TW' }),
      tokenRequest({ token, language: null }),
      tokenRequest({ token, language: 'zh-Hant', region: 'TW' }),
      tokenRequest({ token, language: 'zh-Hant' }, '?x=1'),
      tokenRequest({ token: CASEY_TOKEN, language: 'ja' }),
      tokenRequest({ token: CASEY_TOKEN }, '?x=1'),
    ]) {
      expect(await send(signedBy(casey, invalid))).toEqual({
        status: 400,
        body: { error: 'request' },
      });
    }
    expect(await timesStored(token)).toBe(0);
    expectRejected(await throughWorker(taylor, rejectionOf(casey, P)), casey);
    expect(pushed()).toEqual([declinedInChinese]);
    expect(first).toEqual(accepted);
  });

  test.each([
    ['approval', 'Traditional Chinese', approvedInChinese],
    ['takeover', 'Traditional Chinese', approvedInChinese],
    ['rejection', 'Traditional Chinese', declinedInChinese],
    ['approval', 'English', approvedMessage(CASEY_TOKEN, CODE_A)],
    ['takeover', 'English', approvedMessage(CASEY_TOKEN, CODE_A)],
    ['rejection', 'English', declinedMessage(CASEY_TOKEN, CODE_A)],
  ] as const)(
    '[SHARING-402.2] [SHARING-424.1] sends the %s in the applicant’s %s when the deciding phone uses the other language',
    async (decision, language, expected) => {
      const world = await caseyAsksWithDanaIn();
      const { taylor, casey, dana, P, S } = world;
      await hasToken(dana, DANA_TOKEN);
      await hasToken(taylor, TAYLOR_TOKEN);
      await hasToken(casey, CASEY_TOKEN);
      const reports = [await chinese(casey, CASEY_TOKEN)];
      if (language === 'English') {
        await hasToken(casey, CASEY_TOKEN);
        reports.push(await chinese(taylor, TAYLOR_TOKEN));
      }

      // Observe the deciding phone's language too. Neither the other applicant
      // nor a member (including the one replaced in a takeover) gets the result.
      const other = await registered();
      await ask(other);
      await hasToken(other, 'ExponentPushToken[other]');

      if (decision === 'rejection') {
        expectRejected(
          await throughWorker(taylor, rejectionOf(casey, P)),
          casey,
        );
      } else if (decision === 'takeover') {
        const takeover = caseyForDana(world);
        expectTakenOver(
          await throughWorker(
            taylor,
            takeoverRequest(BRISBANE, casey, takeover),
          ),
          casey,
          takeover,
          [1],
        );
      } else {
        const approval = approvalOf(P, S);
        expectApproved(
          await throughWorker(
            taylor,
            approvalRequest(BRISBANE, casey, approval),
          ),
          casey,
          approval,
          [1],
        );
      }

      const toTaylor =
        language === 'English'
          ? requestInChinese(TAYLOR_TOKEN)
          : joinRequestMessage(TAYLOR_TOKEN, BRISBANE);
      expect(sends().map(messagesOf)).toEqual([
        [toTaylor, joinRequestMessage(DANA_TOKEN, BRISBANE)],
        [expected],
      ]);
      expect(reports).toEqual(
        language === 'English' ? [accepted, accepted] : [accepted],
      );
      const stored = Object.values(await databaseContents())
        .flat()
        .join('\n');
      expect(stored).not.toContain(expected.title);
      expect(stored).not.toContain(expected.body);
    },
  );
});

describe('the Workers entry file', () => {
  /**
   * The entry file answers `phone`'s request while Expo holds its answer, and sends Expo
   * `message` in the work it hands to `waitUntil`, with the access token of its bindings.
   */
  async function answersBeforeExpo(
    phone: Phone,
    input: RequestInput,
    expectAnswered: (answer: Answer) => void,
    message: object,
  ) {
    const { release } = expoHoldsItsAnswer();
    const signed = signedBy(phone, { ...input, timestampMs: Date.now() });
    const waitedFor: Promise<unknown>[] = [];

    const answered = workerAnswer(signed, waitedFor);
    const answer = await Promise.race([
      answered,
      aWhile(3_000).then(() => 'no answer while Expo has not answered'),
    ]);

    try {
      expectAnswered(answer as Answer);
      await expoReceived(1);
      expect(waitedFor.length).toBeGreaterThan(0);
      let done = false;
      const sending = Promise.all(waitedFor).then(() => {
        done = true;
      });
      await aWhile(300);
      expect(done).toBe(false);
      expect(sends()).toHaveLength(1);
      expect(sends()[0]!.headers.authorization).toBe(`Bearer ${ACCESS_TOKEN}`);
      expect(pushed()).toEqual([message]);
      release();
      await sending;
      // The work Cloudflare waited for took Expo's answer: the ticket is kept.
      expect(await timesStored('ticket-1')).toBe(1);
    } finally {
      release();
      await answered.catch(() => {});
    }
  }

  test('[SHARING-404.1] [SHARING-405.1] answers a request to join while Expo has not answered, and sends the push in the work it hands to waitUntil, with the Expo access token of its bindings', async () => {
    setTime(Date.now());
    const [taylor, casey] = await brisbaneInvitesCasey();
    await hasToken(taylor, TAYLOR_TOKEN);

    await answersBeforeExpo(
      casey,
      {
        method: 'PUT',
        path: requestPath(CODE_A),
        body: requestBody(joinRequest()),
      },
      (answer) => expectRequestAnswered(answer, CODE_A),
      joinRequestMessage(TAYLOR_TOKEN, BRISBANE),
    );
  });

  test('[SHARING-450.1] answers an upload that adds a repayment while Expo has not answered, and sends the push in the work it hands to waitUntil', async () => {
    setTime(Date.now());
    const [taylor, casey] = await bothInBrisbane();
    await hasToken(taylor, TAYLOR_TOKEN);
    const sent = [event()];

    await answersBeforeExpo(
      casey,
      {
        method: 'POST',
        path: eventsPath(BRISBANE),
        body: JSON.stringify({ epoch: 1, events: sent, added: ['repayment'] }),
      },
      (answer) => expectUploaded(answer, sent, [1]),
      repaymentMessage(TAYLOR_TOKEN, BRISBANE),
    );
  });

  test.each(['staging', 'production'])(
    '[SHARING-405.1] a deploy of the Worker next to the database to %s needs the secret EXPO_ACCESS_TOKEN',
    (environment) => {
      const level = readConfig('wrangler.database.jsonc').env?.[environment];

      expect(level).toBeDefined();
      expect(level!.secrets?.required ?? []).toContain('EXPO_ACCESS_TOKEN');
    },
  );
});

describe('SHARING-409.1', () => {
  /** Dana's phone, with a token, approved the move X the new phone opened. */
  async function danaApprovedX() {
    const [taylor, , dana] = await threeInBrisbaneInviting();
    await hasToken(dana, DANA_TOKEN);
    const fresh = await registered(NEW_PHONE);
    const X = newId();
    const opened = T;
    expectOpened(await open(fresh, X), opened);
    setTime(opened + 500);
    expectMoveApproved(await approveMove(dana, X, [brisbane()]), opened + 500);
    setTime(opened + 1_000);
    return { taylor, dana, fresh, X };
  }

  test("[SHARING-409.1] finishing a move deletes the old phone's token: the group's requests are pushed to the new phone's token, and the same finish sent again changes nothing, though the old phone has handed a token since", async () => {
    const { dana, fresh, X } = await danaApprovedX();
    const sent = finishOf(BRISBANE);

    expectFinished(await finish(fresh, X, sent), sent, [[1]]);
    expect(await timesStored(DANA_TOKEN)).toBe(0);
    const newToken = 'ExponentPushToken[NewNewNewNewNewNewNewN]';
    await hasToken(fresh, newToken);
    // The old phone can hand a token again, as any registered device can.
    await hasToken(dana, DANA_TOKEN);
    expectFinished(await finish(fresh, X, sent), sent, [[1]]);

    expect(await timesStored(DANA_TOKEN)).toBe(1);
    const messages = await pushedBy(() => someoneAsks());
    expect(messages).toEqual([joinRequestMessage(newToken, BRISBANE)]);
  });

  test("[SHARING-409.1] no longer keeps the old phone's tickets", async () => {
    setTime(Date.now() - HOUR);
    const [, , dana] = await threeInBrisbaneInviting();
    await hasToken(dana, DANA_TOKEN);
    await pushedBy(() => someoneAsks());
    await expectTicketStoredOnce('ticket-1');
    const fresh = await registered(NEW_PHONE);
    const X = newId();
    const opened = now();
    expectOpened(await open(fresh, X), opened);
    setTime(opened + 500);
    expectMoveApproved(await approveMove(dana, X, [brisbane()]), opened + 500);
    setTime(opened + 1_000);
    const sent = finishOf(BRISBANE);

    expectFinished(await finish(fresh, X, sent), sent, [[1]]);

    expect(await timesStored('ticket-1')).toBe(0);
    await cronFires();
    expect(receiptChecks()).toEqual([]);
  });

  test("[SHARING-409.1] finishing a move ends the old phone's tickets, and no other device's: their receipts are still asked about", async () => {
    const { dana } = await twoTickets();
    const fresh = await registered(NEW_PHONE);
    const X = newId();
    const opened = now();
    expectOpened(await open(fresh, X), opened);
    setTime(opened + 500);
    expectMoveApproved(await approveMove(dana, X, [brisbane()]), opened + 500);
    setTime(opened + 1_000);
    const sent = finishOf(BRISBANE);

    expectFinished(await finish(fresh, X, sent), sent, [[1]]);

    expect(await timesStored('ticket-2')).toBe(0);
    await cronFires();
    expect(idsAsked()).toEqual(['ticket-1']);
  });

  test('[SHARING-409.1] a refused finish deletes nothing', async () => {
    const { fresh, X } = await danaApprovedX();

    const refused = await finish(fresh, X, finishOf(BRISBANE, TOKYO));

    expect(refused.status).toBeGreaterThanOrEqual(400);

    expect(await timesStored(DANA_TOKEN)).toBe(1);
    expect(await stillPushedTo(DANA_TOKEN)).toBe(true);
  });
});
