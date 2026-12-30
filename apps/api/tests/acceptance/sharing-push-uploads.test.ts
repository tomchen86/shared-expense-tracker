import type { UploadedEvent } from '@shared-expense/domain/api';
import { startServer, type NodeServer } from '../../src/node';
import {
  T,
  databaseContents,
  databaseUrl,
  now,
  registered,
  send,
  serveWithExpoAccessToken,
  setTime,
  signedBy,
  timesStored,
  usageOptions,
  useSharingApi,
  type Contents,
  type Phone,
} from './sharing-api';
import {
  CODE_A,
  CODE_B,
  card,
  expectRequestAnswered,
  joinRequest,
  putInvite,
  sendRequest,
} from './sharing-invites-api';
import { turn } from './sharing-notifications-api';
import {
  ACCESS_TOKEN,
  CASEY_TOKEN,
  DANA_TOKEN,
  TAYLOR_TOKEN,
  approvedMessage,
  expectTicketStoredOnce,
  expoAnswers,
  expoReceived,
  hasToken,
  joinRequestMessage,
  messagesOf,
  newExpenseMessage,
  quiet,
  repaymentMessage,
  sends,
  tokenRequest,
  useExpo,
  waitForTicket,
} from './sharing-push-api';
import {
  expectRotated,
  removingDana,
  rotate,
  threeInBrisbane,
} from './sharing-removal-api';
import {
  approvalOf,
  approve,
  caseyAsked,
  expectApproved,
} from './sharing-decisions-api';
import {
  BRISBANE,
  NOT_A_MEMBER,
  REQUEST,
  TOKYO,
  addMember,
  callOn,
  createGroup,
  event,
  events,
  eventsPath,
  expectCreated,
  expectGroupRefused,
  expectUploaded,
  uploadBody,
  wrongEpoch,
} from './sync-api';

// Pushes for new expenses and repayments (ADR-0077): an upload says which kinds of record
// it adds, and the API pushes that to the group's other member phones, each by its own
// settings and at most once a minute. Expo's push service is the stand-in of
// sharing-push-api, and an event is whatever bytes a test picks: the API never reads it.

// Servers beside the world's own. Declared before the world's hooks, which drop the
// database: these close first.
const servers: NodeServer[] = [];
afterEach(async () => {
  for (const server of servers.splice(0)) await server.close();
});

useExpo();
useSharingApi({ expoAccessToken: ACCESS_TOKEN });

type Kind = 'expense' | 'repayment';

const bodySaying = (
  added: string[] | undefined,
  sent: UploadedEvent[],
  epoch = 1,
) => JSON.stringify({ epoch, events: sent, ...(added && { added }) });

/** `phone` uploads `sent`, one new event unless given, and says that it adds `added`; the API stored it. */
async function add(
  phone: Phone,
  groupId: string,
  added: Kind[] | undefined,
  sent = [event()],
) {
  const answer = await uploadBody(phone, groupId, bodySaying(added, sent));
  expect(answer).toMatchObject({
    status: 200,
    body: { events: sent.map(({ id }) => ({ id })) },
  });
}

/** What `action` makes the API send to Expo: `count` requests, each as its messages. */
async function sentBy(count: number, action: () => Promise<unknown>) {
  await quiet();
  const before = sends().length;
  await action();
  await expoReceived(before + count);
  const requests = sends().slice(before).map(messagesOf);
  expect(requests).toHaveLength(count);
  return requests;
}

/** The request holds exactly these messages, in any order. */
function expectMessages(request: unknown[] | undefined, ...messages: object[]) {
  expect(request).toHaveLength(messages.length);
  expect(request).toEqual(expect.arrayContaining(messages));
}

/** Taylor's, Casey's and Dana's phones, Brisbane's member phones, each with a push token. */
async function threeWithTokens(): Promise<[Phone, Phone, Phone]> {
  const phones = await threeInBrisbane();
  await hasToken(phones[0], TAYLOR_TOKEN);
  await hasToken(phones[1], CASEY_TOKEN);
  await hasToken(phones[2], DANA_TOKEN);
  return phones;
}

/** Tokyo, with `phones` as its member phones. */
async function tokyoOf(...[first, ...others]: [Phone, ...Phone[]]) {
  expectCreated(await createGroup(first, TOKYO), TOKYO);
  for (const phone of others) await addMember(TOKYO, phone);
}

describe('SHARING-450.1', () => {
  test('[SHARING-450.1] [SHARING-451.1] pushes a new repayment to the other member phones in one request, and not to the one that uploaded', async () => {
    const [, casey] = await threeWithTokens();
    const sent = [event()];

    const [request] = await sentBy(1, async () =>
      expectUploaded(
        await uploadBody(casey, BRISBANE, bodySaying(['repayment'], sent)),
        sent,
        [1],
      ),
    );

    expectMessages(
      request,
      repaymentMessage(TAYLOR_TOKEN, BRISBANE),
      repaymentMessage(DANA_TOKEN, BRISBANE),
    );
  });

  test('[SHARING-450.1] [SHARING-451.1] pushes a new expense only to the phone that has turned new expenses on', async () => {
    const [taylor, casey] = await threeWithTokens();
    await turn(taylor, BRISBANE, { newExpenses: true });

    const [request] = await sentBy(1, () => add(casey, BRISBANE, ['expense']));

    expectMessages(request, newExpenseMessage(TAYLOR_TOKEN, BRISBANE));
  });

  test.each([
    { added: ['expense', 'repayment'] },
    { added: ['repayment', 'expense'] },
  ] as { added: Kind[] }[])(
    '[SHARING-450.1] sends a phone one message for each kind it has on, however many events the upload has: $added',
    async ({ added }) => {
      const [taylor, casey] = await threeWithTokens();
      await turn(taylor, BRISBANE, { newExpenses: true });

      const [request] = await sentBy(1, () =>
        add(casey, BRISBANE, added, events(10)),
      );

      expectMessages(
        request,
        newExpenseMessage(TAYLOR_TOKEN, BRISBANE),
        repaymentMessage(TAYLOR_TOKEN, BRISBANE),
        repaymentMessage(DANA_TOKEN, BRISBANE),
      );
    },
  );

  test('[SHARING-450.1] [SHARING-453.1] sends nothing for a kind no other phone has on: new expenses until a phone turns them on, repayments once each has turned them off', async () => {
    const [taylor, casey, dana] = await threeWithTokens();
    // What the uploading phone has on does not count.
    await turn(casey, BRISBANE, { newExpenses: true });

    await sentBy(0, () => add(casey, BRISBANE, ['expense']));
    await turn(taylor, BRISBANE, { repayments: false });
    await turn(dana, BRISBANE, { repayments: false });
    await sentBy(0, () => add(casey, BRISBANE, ['repayment']));
  });

  test('[SHARING-450.1] pushes nothing for an upload that does not say what it adds, and none for a refused one', async () => {
    const [taylor, casey] = await threeWithTokens();
    await turn(taylor, BRISBANE, { newExpenses: true });
    const blake = await registered();

    await sentBy(0, async () => {
      await add(casey, BRISBANE, undefined);
      expectGroupRefused(
        await uploadBody(
          casey,
          BRISBANE,
          bodySaying(['repayment'], [event()], 2),
        ),
        wrongEpoch(1),
      );
      expect(
        await uploadBody(
          casey,
          BRISBANE,
          bodySaying(['repayment', 'member'], [event()]),
        ),
      ).toEqual({ status: 400, body: REQUEST });
      expectGroupRefused(
        await uploadBody(blake, BRISBANE, bodySaying(['repayment'], [event()])),
        NOT_A_MEMBER,
      );
    });
    // And one that is stored and says so, within the same minute.
    await sentBy(1, () => add(casey, BRISBANE, ['repayment']));
  });

  test('[SHARING-450.1] pushes nothing when the group already has every event, and pushes once more when it lacks one of them', async () => {
    const [, casey] = await threeWithTokens();
    const A = event();

    await sentBy(1, () => add(casey, BRISBANE, ['repayment'], [A]));
    setTime(T + 60_000);
    await sentBy(0, () => add(casey, BRISBANE, ['repayment'], [A]));
    setTime(T + 120_000);
    const [request] = await sentBy(1, () =>
      add(casey, BRISBANE, ['repayment'], [A, event()]),
    );

    expectMessages(
      request,
      repaymentMessage(TAYLOR_TOKEN, BRISBANE),
      repaymentMessage(DANA_TOKEN, BRISBANE),
    );
  });

  test("[SHARING-450.1] pushes to the member phones of the upload's group alone", async () => {
    const [taylor, casey] = await threeWithTokens();
    await tokyoOf(casey, taylor);

    const [request] = await sentBy(1, () => add(casey, TOKYO, ['repayment']));

    expectMessages(request, repaymentMessage(TAYLOR_TOKEN, TOKYO));
  });

  test('[SHARING-450.1] [SHARING-453.1] goes by what the phone has on in the group of the upload, not in another one', async () => {
    const [taylor, casey] = await threeWithTokens();
    await tokyoOf(taylor, casey);
    await turn(taylor, BRISBANE, { newExpenses: true, repayments: false });

    const [toBrisbane] = await sentBy(1, () =>
      add(casey, BRISBANE, ['expense', 'repayment']),
    );
    const [toTokyo] = await sentBy(1, () =>
      add(casey, TOKYO, ['expense', 'repayment']),
    );

    expectMessages(
      toBrisbane,
      newExpenseMessage(TAYLOR_TOKEN, BRISBANE),
      repaymentMessage(DANA_TOKEN, BRISBANE),
    );
    expectMessages(toTokyo, repaymentMessage(TAYLOR_TOKEN, TOKYO));
  });

  test('[SHARING-450.1] sends nothing to a member phone without a push token, and no request when no other phone has one', async () => {
    const [taylor, casey, dana] = await threeInBrisbane();
    await hasToken(casey, CASEY_TOKEN);

    await sentBy(0, () => add(casey, BRISBANE, ['repayment']));
    await hasToken(dana, DANA_TOKEN);
    const [request] = await sentBy(1, () =>
      add(taylor, BRISBANE, ['repayment']),
    );

    expectMessages(
      request,
      repaymentMessage(CASEY_TOKEN, BRISBANE),
      repaymentMessage(DANA_TOKEN, BRISBANE),
    );
  });

  test('[SHARING-450.1] pushes nothing for the event a key rotation carries, and pushes to the phones that are left', async () => {
    const [taylor, casey] = await threeWithTokens();
    const removal = removingDana(taylor, casey);

    await sentBy(0, async () =>
      expectRotated(await rotate(taylor, BRISBANE, removal), removal, [1]),
    );
    const [request] = await sentBy(1, async () =>
      expect(
        (
          await uploadBody(
            casey,
            BRISBANE,
            bodySaying(['repayment'], [event()], 2),
          )
        ).status,
      ).toBe(200),
    );

    expectMessages(request, repaymentMessage(TAYLOR_TOKEN, BRISBANE));
  });

  test('[SHARING-450.1] answers the upload while Expo has not answered', async () => {
    const [, casey] = await threeWithTokens();
    expoAnswers(() => 'hang');

    await sentBy(1, async () => {
      await add(casey, BRISBANE, ['repayment']);
      // The answer came first: Expo has given nothing back, and nothing was given up.
      expect(sends().filter(({ givenUpAt }) => givenUpAt)).toEqual([]);
    });
  });

  test('[SHARING-405.1] [SHARING-450.1] stores an upload that says what it adds without an Expo access token, and sends Expo nothing', async () => {
    const [, casey] = await threeWithTokens();
    await serveWithExpoAccessToken(undefined);

    await sentBy(0, () => add(casey, BRISBANE, ['expense', 'repayment']));
  });
});

test("[SHARING-451.1] [SHARING-424.1] writes each phone's messages in the language it last reported", async () => {
  const [taylor, casey, dana] = await threeWithTokens();
  const handed = signedBy(
    taylor,
    tokenRequest({ token: TAYLOR_TOKEN, language: 'zh-Hant' }),
  );
  expect(await send(handed)).toEqual({ status: 200, body: {} });
  await turn(taylor, BRISBANE, { newExpenses: true });
  await turn(dana, BRISBANE, { newExpenses: true });

  const [request] = await sentBy(1, () =>
    add(casey, BRISBANE, ['expense', 'repayment']),
  );

  expectMessages(
    request,
    {
      ...newExpenseMessage(TAYLOR_TOKEN, BRISBANE),
      title: '新支出',
      body: '你的共用群組有新的支出。',
    },
    {
      ...repaymentMessage(TAYLOR_TOKEN, BRISBANE),
      title: '還款',
      body: '你的共用群組有新的還款。',
    },
    newExpenseMessage(DANA_TOKEN, BRISBANE),
    repaymentMessage(DANA_TOKEN, BRISBANE),
  );
});

describe('SHARING-452.1', () => {
  test('[SHARING-452.1] sends a phone nothing of a kind for 60,000 milliseconds after the last one; what is held back starts no new minute and is never sent', async () => {
    const [, casey] = await threeWithTokens();

    for (const [after, count] of [
      [0, 1],
      [59_999, 0],
      [60_000, 1],
      [119_999, 0],
      [120_000, 1],
    ] as const) {
      setTime(T + after);
      const requests = await sentBy(count, () =>
        add(casey, BRISBANE, ['repayment']),
      );
      for (const request of requests) {
        expectMessages(
          request,
          repaymentMessage(TAYLOR_TOKEN, BRISBANE),
          repaymentMessage(DANA_TOKEN, BRISBANE),
        );
      }
    }
  });

  test('[SHARING-452.1] a phone that uploaded, and so was sent nothing, is sent the next one within the minute', async () => {
    const [taylor, casey] = await threeWithTokens();

    const [first] = await sentBy(1, () => add(taylor, BRISBANE, ['repayment']));
    setTime(T + 30_000);
    const [second] = await sentBy(1, () => add(casey, BRISBANE, ['repayment']));

    expectMessages(
      first,
      repaymentMessage(CASEY_TOKEN, BRISBANE),
      repaymentMessage(DANA_TOKEN, BRISBANE),
    );
    expectMessages(second, repaymentMessage(TAYLOR_TOKEN, BRISBANE));
  });

  test.each(['turned the kind on', 'handed its first push token'])(
    '[SHARING-452.1] a phone that has %s since the last one is sent the next within the minute',
    async (since) => {
      const [taylor, casey, dana] = await threeInBrisbane();
      await hasToken(taylor, TAYLOR_TOKEN);
      await turn(taylor, BRISBANE, { newExpenses: true });
      const turnsOn = () => turn(dana, BRISBANE, { newExpenses: true });
      const handsToken = () => hasToken(dana, DANA_TOKEN);
      const [before, meanwhile] =
        since === 'turned the kind on'
          ? [handsToken, turnsOn]
          : [turnsOn, handsToken];
      await before();

      const [first] = await sentBy(1, () => add(casey, BRISBANE, ['expense']));
      setTime(T + 10_000);
      await meanwhile();
      setTime(T + 20_000);
      const [second] = await sentBy(1, () => add(casey, BRISBANE, ['expense']));

      expectMessages(first, newExpenseMessage(TAYLOR_TOKEN, BRISBANE));
      expectMessages(second, newExpenseMessage(DANA_TOKEN, BRISBANE));
    },
  );

  test('[SHARING-452.1] each kind and each group has a minute of its own', async () => {
    const [taylor, casey] = await threeInBrisbane();
    await hasToken(taylor, TAYLOR_TOKEN);
    await tokyoOf(taylor, casey);
    await turn(taylor, BRISBANE, { newExpenses: true });

    const [first] = await sentBy(1, () => add(casey, BRISBANE, ['repayment']));
    setTime(T + 1_000);
    const [second] = await sentBy(1, () => add(casey, TOKYO, ['repayment']));
    setTime(T + 2_000);
    const [third] = await sentBy(1, () =>
      add(casey, BRISBANE, ['expense', 'repayment']),
    );

    expectMessages(first, repaymentMessage(TAYLOR_TOKEN, BRISBANE));
    expectMessages(second, repaymentMessage(TAYLOR_TOKEN, TOKYO));
    expectMessages(third, newExpenseMessage(TAYLOR_TOKEN, BRISBANE));
  });

  test('[SHARING-452.1] of two uploads that arrive together on servers of their own, exactly one sends a phone the push', async () => {
    const [taylor, casey, dana] = await threeInBrisbane();
    await hasToken(dana, DANA_TOKEN);
    for (let each = 0; each < 2; each += 1) {
      servers.push(
        await startServer({
          databaseUrl: databaseUrl(),
          now,
          expoAccessToken: ACCESS_TOKEN,
          ...usageOptions(),
        }),
      );
    }

    for (let round = 0; round < 12; round += 1) {
      setTime(T + round * 60_000);
      const [request] = await sentBy(1, async () => {
        const answers = await Promise.all(
          [taylor, casey].map((phone, index) =>
            callOn(servers[index]!, phone, {
              method: 'POST',
              path: eventsPath(BRISBANE),
              body: bodySaying(['repayment'], [event()]),
            }),
          ),
        );
        expect(answers.map(({ status }) => status)).toEqual([200, 200]);
      });
      expectMessages(request, repaymentMessage(DANA_TOKEN, BRISBANE));
    }
  });

  test('[SHARING-452.1] the minute runs also after a push Expo did not take', async () => {
    const [, casey] = await threeWithTokens();
    expoAnswers(() => ({ status: 500, body: {} }));

    await sentBy(1, () => add(casey, BRISBANE, ['repayment']));
    setTime(T + 59_999);
    await sentBy(0, () => add(casey, BRISBANE, ['repayment']));
    setTime(T + 60_000);
    await sentBy(1, () => add(casey, BRISBANE, ['repayment']));
  });

  test('[SHARING-452.1] [SHARING-401.3] never holds back a request to join', async () => {
    const [taylor, casey] = await threeInBrisbane();
    await hasToken(taylor, TAYLOR_TOKEN);
    expect((await putInvite(taylor, BRISBANE, CODE_A, card())).status).toBe(
      200,
    );
    const asks = async () =>
      expectRequestAnswered(
        await sendRequest(await registered(), CODE_A, joinRequest()),
        CODE_A,
      );

    await sentBy(1, () => add(casey, BRISBANE, ['repayment']));
    setTime(T + 1_000);
    const requests = await sentBy(2, async () => {
      await asks();
      await asks();
    });

    for (const request of requests) {
      expectMessages(request, joinRequestMessage(TAYLOR_TOKEN, BRISBANE));
    }
  });
});

test('[SHARING-401.3] does not push a request to join to a phone that has turned that off in the group, and does in another group', async () => {
  const [taylor, , dana] = await threeInBrisbane();
  await hasToken(taylor, TAYLOR_TOKEN);
  await hasToken(dana, DANA_TOKEN);
  await tokyoOf(taylor, dana);
  await turn(dana, BRISBANE, { joinRequests: false });
  const evan = await registered();
  const asks = async (groupId: string, code: string) => {
    expect((await putInvite(taylor, groupId, code, card())).status).toBe(200);
    expectRequestAnswered(await sendRequest(evan, code, joinRequest()), code);
  };

  const [forBrisbane] = await sentBy(1, () => asks(BRISBANE, CODE_A));
  const [forTokyo] = await sentBy(1, () => asks(TOKYO, CODE_B));

  expectMessages(forBrisbane, joinRequestMessage(TAYLOR_TOKEN, BRISBANE));
  expectMessages(
    forTokyo,
    joinRequestMessage(TAYLOR_TOKEN, TOKYO),
    joinRequestMessage(DANA_TOKEN, TOKYO),
  );
});

test('[SHARING-453.1] [SHARING-402.2] pushes the result of a request to a phone that has everything off in another group', async () => {
  const { taylor, casey, P, S } = await caseyAsked();
  await hasToken(casey, CASEY_TOKEN);
  await tokyoOf(casey);
  await turn(casey, TOKYO, { joinRequests: false, repayments: false });
  const approval = approvalOf(P, S);

  const [request] = await sentBy(1, async () =>
    expectApproved(
      await approve(taylor, BRISBANE, casey, approval),
      casey,
      approval,
      [1],
    ),
  );

  expectMessages(request, approvedMessage(CASEY_TOKEN, CODE_A));
});

describe('SHARING-400.3', () => {
  const rowsOf = (contents: Contents) => Object.values(contents).flat();

  test('[SHARING-400.3] stores nothing of a message for a repayment but its ticket', async () => {
    const [taylor, casey] = await threeInBrisbane();
    await hasToken(taylor, TAYLOR_TOKEN);

    await sentBy(1, () => add(casey, BRISBANE, ['repayment']));

    await expectTicketStoredOnce('ticket-1');
    for (const text of [
      'Repayment',
      "There's a new repayment in your shared group.",
      'new-repayment',
    ]) {
      expect(await timesStored(text)).toBe(0);
    }
  });

  test('[SHARING-400.3] keeps one time for each phone, group and kind: a second push a minute later adds its ticket and no other row, and the first time is gone from the phone', async () => {
    const [taylor, casey] = await threeInBrisbane();
    await hasToken(taylor, TAYLOR_TOKEN);
    const rowsAddedBy = async (action: () => Promise<unknown>) => {
      const before = rowsOf(await databaseContents()).length;
      await action();
      return rowsOf(await databaseContents()).length - before;
    };
    /** The rows about Taylor's phone that hold the API's time `at`, apart from its tickets and requests. */
    const timesOfTaylor = async (at: number) =>
      rowsOf(await databaseContents()).filter(
        (row) =>
          row.includes(taylor.deviceId) &&
          row.includes(String(at)) &&
          !row.includes('ticket-') &&
          !row.includes('nonce'),
      ).length;
    // Times no request of the setup has.
    const first = T + 7_000_001;
    const second = first + 60_000;

    setTime(first);
    const silent = await rowsAddedBy(() => add(casey, BRISBANE, undefined));
    await sentBy(1, () => add(casey, BRISBANE, ['repayment']));
    await waitForTicket('ticket-1');
    expect(await timesOfTaylor(first)).toBe(1);
    setTime(second);
    const pushing = await rowsAddedBy(async () => {
      await sentBy(1, () => add(casey, BRISBANE, ['repayment']));
      await waitForTicket('ticket-2');
    });

    // One ticket more than an upload that pushes nothing.
    expect(pushing).toBe(silent + 1);
    expect(await timesOfTaylor(second)).toBe(1);
    expect(await timesOfTaylor(first)).toBe(0);
  });

  test('[SHARING-400.3] stores nothing of what an upload says it adds: with nobody to push to, it leaves what an upload that says nothing leaves', async () => {
    const [, casey] = await threeInBrisbane();
    /** The rows an upload of one event adds or changes, each with the table it is in. */
    const leaves = async (added?: Kind[]) => {
      const before = await databaseContents();
      await add(casey, BRISBANE, added);
      return Object.entries(await databaseContents()).flatMap(([table, rows]) =>
        rows
          .filter((row) => !before[table]!.includes(row))
          .map((row): Record<string, unknown> => ({
            table,
            ...(JSON.parse(row) as Record<string, unknown>),
          })),
      );
    };
    const silent = await leaves();
    const next = await leaves();
    /** A value both silent uploads left is as it is; of one that differs, such as an ID, only its type counts. */
    const seen = (rows: Record<string, unknown>[]) =>
      rows.map((row, index) =>
        Object.fromEntries(
          Object.entries(row).map(([column, value]) => [
            column,
            JSON.stringify(silent[index]?.[column]) ===
            JSON.stringify(next[index]?.[column])
              ? value
              : typeof value,
          ]),
        ),
      );
    expect(seen(next)).toEqual(seen(silent));

    const saying = await leaves(['expense', 'repayment']);

    expect(seen(saying)).toEqual(seen(next));
  });
});
