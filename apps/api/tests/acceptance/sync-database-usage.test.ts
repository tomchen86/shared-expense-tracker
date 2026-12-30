import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {
  GROUP_REFUSAL_STATUS,
  isGroupRefusal,
} from '@shared-expense/domain/api';
import { connect } from '../../src/database/connect';
import worker from '../../src/workers';
import {
  CASEY,
  ROOMY_USAGE,
  T,
  TAYLOR,
  databaseBytes,
  databaseUrl,
  expectRefused,
  registered,
  serveWithUsage,
  setTime,
  signedBy,
  sql,
  tellingFails,
  tellingHangs,
  told,
  usageAt,
  type Answer,
  type Phone,
} from './sharing-api';
import {
  BRISBANE,
  NOT_A_MEMBER,
  REQUEST,
  TOKYO,
  aMinuteLater,
  call,
  callOn,
  createGroup,
  download,
  event,
  expectCreated,
  expectGroupRefused,
  expectUploaded,
  ownServer,
  upload,
  useSyncApi,
} from './sync-api';
import { DAY, expectDeleted, store } from './sync-cleanup-api';
import {
  CODE_A,
  bothInBrisbane,
  card,
  expectRequestAnswered,
  joinRequest,
  putInvite,
  sendRequest,
  taylorWithBrisbaneAndCasey,
} from './sharing-invites-api';
import {
  approvalOf,
  approve,
  expectApproved,
  isMemberDevice,
} from './sharing-decisions-api';
import { snapshotOf, uploadAll } from './sync-snapshot-api';

// The database's usage (issue 329, ADR-0065): the API measures the size PostgreSQL
// reports for its database whenever a phone would create a new group, and after the
// cleanup on each Cron trigger. At the refusal threshold it creates no new group; at
// either threshold it tells the owner at least once per crossing, by a GitHub issue and,
// where the environment has one, an email. No test can fill a database to 900 MB, so each
// test sets the plan's limit from the usage it reads itself: a few requests add kilobytes
// to a database of megabytes, far less than the margins here.

useSyncApi();

const NO_NEW_GROUPS = { error: 'no-new-groups' } as const;

/** The API refused to create a new group because of the database's usage (507). */
function expectNoNewGroups(answer: Answer) {
  expect(answer).toEqual({ status: 507, body: NO_NEW_GROUPS });
  expect(isGroupRefusal(answer.body)).toBe(true);
  expect(
    (GROUP_REFUSAL_STATUS as Record<string, number>)['no-new-groups'],
  ).toBe(507);
}

/** `phone` creates a new group under a new ID; resolves with the answer. */
const createNew = (phone: Phone) => createGroup(phone, randomUUID());

/** `phone` creates a new group under a new ID, and it is created. */
async function createdNew(phone: Phone) {
  const groupId = randomUUID();
  expectCreated(await createGroup(phone, groupId), groupId);
}

/** The issue's title and the email's subject for this threshold (SYNC-463.1). */
const titleOf = (percent: number, environment = 'test') =>
  `Database usage on ${environment} passed ${percent}% of the plan's limit`;

/** The issue's body for this threshold, crossed at `at` (SYNC-463.1). */
function bodyOf(
  percent: number,
  at: number,
  environment = 'test',
  refusing = percent === 90,
) {
  const passed = `The ${environment} API's database passed ${percent}% of its plan's limit at ${new Date(at).toISOString()}.`;
  return refusing
    ? `${passed} The API refuses to create new groups while it stays there. Existing groups keep syncing.`
    : passed;
}

/** Waits until `done` holds, for up to 5 seconds: telling the owner does not hold up the answer. */
async function eventually(done: () => boolean) {
  const until = Date.now() + 5_000;
  while (!done() && Date.now() < until) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

/** Gives telling that should not happen the time to happen. */
const aWhile = () => new Promise((resolve) => setTimeout(resolve, 500));

/** What the API told the owner, as titles and bodies only. */
const issues = () => told().issues.map(({ title, body }) => ({ title, body }));
const subjects = () => told().emails.map(({ subject }) => subject);

/** Thresholds other than 70% and 90%, which no implementation may assume. */
const AT_50_AND_60 = { tellAtPercent: 50, refuseAtPercent: 60 };

describe('SYNC-461.1', () => {
  test('[SYNC-461.1] refuses a new group at 95% of the limit, and creates nothing; existing groups keep syncing', async () => {
    const taylor = await registered(TAYLOR);
    const casey = await registered(CASEY);
    expectCreated(await createGroup(taylor, BRISBANE), BRISBANE);
    await serveWithUsage(await usageAt(95));

    expectNoNewGroups(await createGroup(taylor, TOKYO));

    expectGroupRefused(await download(taylor, TOKYO, 0), NOT_A_MEMBER);
    const a = event();
    expectUploaded(await upload(taylor, BRISBANE, [a]), [a], [1]);
    // A member device creating its own group again is no new group (SYNC-46.1).
    expectCreated(await createGroup(taylor, BRISBANE), BRISBANE);
    // Nobody's: Casey's phone is refused too.
    expectNoNewGroups(await createGroup(casey, TOKYO));
  });

  test('[SYNC-461.1] invites, join requests, snapshots and approvals work at 95% of the limit', async () => {
    const [taylor, casey] = await taylorWithBrisbaneAndCasey();
    await serveWithUsage(await usageAt(95));

    expect((await putInvite(taylor, BRISBANE, CODE_A, card())).status).toBe(
      200,
    );
    const P = joinRequest();
    expectRequestAnswered(await sendRequest(casey, CODE_A, P), CODE_A);
    const S = snapshotOf(taylor, casey);
    await uploadAll(BRISBANE, S);
    const approval = approvalOf(P, S);
    expectApproved(
      await approve(taylor, BRISBANE, casey, approval),
      casey,
      approval,
      [1],
    );

    expect(await isMemberDevice(BRISBANE, casey)).toBe(true);
  });

  test("[SYNC-461.1] [SYNC-60.4] at 95% of the limit, another phone's group is still not a member's, and a query is still a wrong request", async () => {
    const [taylor, casey] = await taylorWithBrisbaneAndCasey();
    await serveWithUsage(await usageAt(95));

    expectGroupRefused(await createGroup(casey, BRISBANE), NOT_A_MEMBER);
    expectRefused(
      await call(taylor, {
        method: 'PUT',
        path: `/groups/${TOKYO}?name=Tokyo`,
      }),
      REQUEST,
    );
  });

  test('[SYNC-461.1] creates a new group at 80% of the limit', async () => {
    const taylor = await registered(TAYLOR);
    await serveWithUsage(await usageAt(80));

    expectCreated(await createGroup(taylor, TOKYO), TOKYO);
  });

  test('[SYNC-461.1] refuses at the refusal threshold the configuration gives, not at 90%', async () => {
    const taylor = await registered(TAYLOR);
    await serveWithUsage(await usageAt(55, AT_50_AND_60));
    expectCreated(await createGroup(taylor, TOKYO), TOKYO);

    await serveWithUsage(await usageAt(65, AT_50_AND_60));

    expectNoNewGroups(await createNew(taylor));
  });

  test('[SYNC-461.1] a refused group is no record of creating one: the phone creates five once the usage is down', async () => {
    const taylor = await registered(TAYLOR);
    const nearlyFull = await usageAt(95);
    await serveWithUsage(nearlyFull);
    for (let sent = 0; sent < 5; sent += 1) {
      expectNoNewGroups(await createNew(taylor));
    }
    aMinuteLater();
    await serveWithUsage({
      ...nearlyFull,
      planBytes: nearlyFull.planBytes * 4,
    });

    for (let made = 0; made < 5; made += 1) await createdNew(taylor);
  });

  test('[SYNC-461.1] [SYNC-60.4] a phone at its limit of five is told too many groups, not no new groups', async () => {
    const taylor = await registered(TAYLOR);
    for (let made = 0; made < 5; made += 1) await createdNew(taylor);
    await serveWithUsage(await usageAt(95));

    const answer = await createNew(taylor);

    expect(answer.status).toBe(429);
    expect(answer.body).toEqual({
      error: 'too-many-groups',
      retryAfterMs: DAY,
    });
  });

  test('[SYNC-461.1] without a usable usage configuration, refuses every new group and still lets a member device create its own group again', async () => {
    const taylor = await registered(TAYLOR);
    expectCreated(await createGroup(taylor, BRISBANE), BRISBANE);
    for (const usage of [
      undefined,
      { ...ROOMY_USAGE, tellAtPercent: 90, refuseAtPercent: 90 },
      { ...ROOMY_USAGE, tellAtPercent: 95, refuseAtPercent: 90 },
      { ...ROOMY_USAGE, planBytes: 0 },
      { ...ROOMY_USAGE, planBytes: 1.5 },
      { ...ROOMY_USAGE, refuseAtPercent: 101 },
      { ...ROOMY_USAGE, tellAtPercent: 0 },
    ]) {
      await serveWithUsage(usage);
      expectNoNewGroups(await createNew(taylor));
      expectCreated(await createGroup(taylor, BRISBANE), BRISBANE);
    }
  });

  test('[SYNC-461.1] measures the usage when the request comes, not when the server started', async () => {
    const taylor = await registered(TAYLOR);
    // The limit is just above what is stored now, so a few uploads of random events,
    // which PostgreSQL cannot compress, pass the refusal threshold.
    const usage = await usageAt(85);
    await serveWithUsage(usage);
    expectCreated(await createGroup(taylor, BRISBANE), BRISBANE);
    expectCreated(await createGroup(taylor, TOKYO), TOKYO);
    for (
      let uploads = 0;
      uploads < 20 && (await databaseBytes()) * 100 < usage.planBytes * 90;
      uploads += 1
    ) {
      const sent = Array.from({ length: 7 }, () => event(65_000));
      expect(
        (await upload(taylor, uploads < 10 ? BRISBANE : TOKYO, sent)).status,
      ).toBe(200);
    }
    expect((await databaseBytes()) * 100).toBeGreaterThanOrEqual(
      usage.planBytes * 90,
    );

    expectNoNewGroups(await createNew(taylor));
  });
});

describe('SYNC-47.3', () => {
  test('[SYNC-47.3] refuses both phones that create one new ID together at 95% of the limit, and creates none of the groups', async () => {
    const taylor = await registered(TAYLOR);
    const casey = await registered(CASEY);
    const nearlyFull = await usageAt(95);
    await serveWithUsage(nearlyFull);
    const ids = Array.from({ length: 5 }, () => randomUUID());

    const answers = await Promise.all(
      ids.flatMap((groupId) => [
        createGroup(taylor, groupId),
        createGroup(casey, groupId),
      ]),
    );

    for (const answer of answers) expectNoNewGroups(answer);
    aMinuteLater();
    await serveWithUsage({
      ...nearlyFull,
      planBytes: nearlyFull.planBytes * 4,
    });
    for (const groupId of ids) {
      expectCreated(await createGroup(casey, groupId), groupId);
    }
  });
});

describe('SYNC-462.1', () => {
  test('[SYNC-462.1] tells the owner once by issue and once by email when the usage passes 70%', async () => {
    const taylor = await registered(TAYLOR);
    await serveWithUsage(await usageAt(80));

    expectCreated(await createGroup(taylor, TOKYO), TOKYO);
    await eventually(() => issues().length > 0 && subjects().length > 0);
    setTime(T + 1_000);
    expectCreated(await createGroup(taylor, BRISBANE), BRISBANE);
    await aWhile();

    expect(issues()).toEqual([{ title: titleOf(70), body: bodyOf(70, T) }]);
    expect(subjects()).toEqual([titleOf(70)]);
  });

  test('[SYNC-462.1] tells both thresholds when one measurement passes both', async () => {
    const taylor = await registered(TAYLOR);
    await serveWithUsage(await usageAt(95));

    expectNoNewGroups(await createGroup(taylor, TOKYO));
    await eventually(() => issues().length >= 2 && subjects().length >= 2);
    await aWhile();

    expect(
      [...issues()].sort((one, other) => one.title.localeCompare(other.title)),
    ).toEqual([
      { title: titleOf(70), body: bodyOf(70, T) },
      { title: titleOf(90), body: bodyOf(90, T) },
    ]);
    expect([...subjects()].sort()).toEqual([titleOf(70), titleOf(90)]);
  });

  test('[SYNC-462.1] tells at the telling threshold the configuration gives, not at 70%', async () => {
    const taylor = await registered(TAYLOR);
    await serveWithUsage(await usageAt(55, AT_50_AND_60));

    expectCreated(await createGroup(taylor, TOKYO), TOKYO);
    await eventually(() => issues().length > 0 && subjects().length > 0);
    await aWhile();

    expect(issues()).toEqual([
      { title: titleOf(50), body: bodyOf(50, T, 'test', false) },
    ]);
    expect(subjects()).toEqual([titleOf(50)]);
  });

  test('[SYNC-462.1] tells again once the usage has been below the threshold and passes it again', async () => {
    const taylor = await registered(TAYLOR);
    const above = await usageAt(80);
    await serveWithUsage(above);
    expectCreated(await createGroup(taylor, TOKYO), TOKYO);
    await eventually(() => issues().length > 0);

    await serveWithUsage({ ...above, planBytes: above.planBytes * 4 });
    setTime(T + 1_000);
    expectCreated(await createGroup(taylor, BRISBANE), BRISBANE);
    await serveWithUsage(above);
    setTime(T + 2_000);
    await createdNew(taylor);
    await eventually(() => issues().length > 1);
    await aWhile();

    expect(issues()).toEqual([
      { title: titleOf(70), body: bodyOf(70, T) },
      { title: titleOf(70), body: bodyOf(70, T + 2_000) },
    ]);
    expect(subjects()).toEqual([titleOf(70), titleOf(70)]);
  });

  test('[SYNC-462.1] tells once when requests that measure arrive together, each phone through a server of its own', async () => {
    const taylor = await registered(TAYLOR);
    const casey = await registered(CASEY);
    await serveWithUsage(await usageAt(80));
    // A server each, so that the requests really meet in the database: through one
    // server they mostly queue for its connections.
    const servers = await Promise.all([ownServer(), ownServer()]);

    const answers = await Promise.all(
      [taylor, casey].flatMap((phone, index) =>
        Array.from({ length: 5 }, async () => {
          const groupId = randomUUID();
          const answer = await callOn(servers[index]!, phone, {
            method: 'PUT',
            path: `/groups/${groupId}`,
          });
          return { answer, groupId };
        }),
      ),
    );
    for (const { answer, groupId } of answers) expectCreated(answer, groupId);
    await eventually(() => issues().length > 0 && subjects().length > 0);
    await aWhile();

    expect(issues()).toEqual([{ title: titleOf(70), body: bodyOf(70, T) }]);
    expect(subjects()).toEqual([titleOf(70)]);
  });

  test('[SYNC-462.1] tries an issue that failed again at the next measurement, with the time it was first found, and not the email that succeeded', async () => {
    const taylor = await registered(TAYLOR);
    await serveWithUsage(await usageAt(80));
    tellingFails({ issue: true });

    expectCreated(await createGroup(taylor, TOKYO), TOKYO);
    await eventually(() => subjects().length > 0);
    await aWhile();
    expect(issues()).toEqual([]);

    tellingFails({ issue: false });
    setTime(T + 1_000);
    expectCreated(await createGroup(taylor, BRISBANE), BRISBANE);
    await eventually(() => issues().length > 0);
    await aWhile();

    expect(issues()).toEqual([{ title: titleOf(70), body: bodyOf(70, T) }]);
    expect(subjects()).toEqual([titleOf(70)]);
  });

  test('[SYNC-462.1] tries an email that failed again at the next measurement, with the time it was first found, and not the issue that succeeded', async () => {
    const taylor = await registered(TAYLOR);
    await serveWithUsage(await usageAt(80));
    tellingFails({ email: true });

    expectCreated(await createGroup(taylor, TOKYO), TOKYO);
    await eventually(() => issues().length > 0);
    await aWhile();
    expect(subjects()).toEqual([]);

    tellingFails({ email: false });
    setTime(T + 1_000);
    expectCreated(await createGroup(taylor, BRISBANE), BRISBANE);
    await eventually(() => subjects().length > 0);
    await aWhile();

    expect(issues()).toEqual([{ title: titleOf(70), body: bodyOf(70, T) }]);
    expect(subjects()).toEqual([titleOf(70)]);
    expect(told().emails[0]!.text.split('\n')[0]).toBe(bodyOf(70, T));
  });

  test('[SYNC-462.1] answers without waiting for a try that never comes back, and tries again only once 600,000 ms have passed since it began', async () => {
    const taylor = await registered(TAYLOR);
    await serveWithUsage(await usageAt(80));
    tellingHangs({ issue: true });

    expectCreated(await createGroup(taylor, TOKYO), TOKYO);
    await eventually(() => subjects().length > 0);
    tellingHangs({ issue: false });
    setTime(T + 599_999);
    await createdNew(taylor);
    await aWhile();
    expect(issues()).toEqual([]);

    setTime(T + 600_000);
    await createdNew(taylor);
    await eventually(() => issues().length > 0);
    await aWhile();

    expect(issues()).toEqual([{ title: titleOf(70), body: bodyOf(70, T) }]);
    expect(subjects()).toEqual([titleOf(70)]);
  });

  test('[SYNC-462.1] answers the request the same when both ways fail or never come back', async () => {
    const taylor = await registered(TAYLOR);
    await serveWithUsage(await usageAt(80));
    tellingFails({ issue: true, email: true });
    expectCreated(await createGroup(taylor, TOKYO), TOKYO);

    tellingHangs({ issue: true, email: true });
    setTime(T + 1_000);
    expectCreated(await createGroup(taylor, BRISBANE), BRISBANE);
  });

  test('[SYNC-462.1] tells nothing below the thresholds', async () => {
    const taylor = await registered(TAYLOR);
    await serveWithUsage(await usageAt(25));

    expectCreated(await createGroup(taylor, TOKYO), TOKYO);
    await aWhile();

    expect(told()).toEqual({ issues: [], emails: [] });
  });
});

describe('SYNC-463.1', () => {
  test('[SYNC-463.1] says in the issue which threshold and when, and in the email also the usage', async () => {
    const taylor = await registered(TAYLOR);
    const usage = await usageAt(80, { environment: 'production' });
    const before = await databaseBytes();
    await serveWithUsage(usage);

    expectCreated(await createGroup(taylor, TOKYO), TOKYO);
    await eventually(() => told().emails.length > 0 && issues().length > 0);

    expect(issues()).toEqual([
      {
        title: "Database usage on production passed 70% of the plan's limit",
        body: "The production API's database passed 70% of its plan's limit at 2026-11-18T06:32:00.000Z.",
      },
    ]);
    const [email] = told().emails;
    expect(email!.subject).toBe(
      "Database usage on production passed 70% of the plan's limit",
    );
    const lines = email!.text.split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe(
      "The production API's database passed 70% of its plan's limit at 2026-11-18T06:32:00.000Z.",
    );
    const usageLine = /^Usage: (\d+) bytes of (\d+) bytes\.$/.exec(lines[1]!);
    expect(usageLine).not.toBeNull();
    const measured = Number(usageLine![1]);
    expect(measured).toBeGreaterThanOrEqual(before);
    expect(measured * 100).toBeGreaterThanOrEqual(usage.planBytes * 70);
    expect(usageLine![2]).toBe(String(usage.planBytes));
  });

  test('[SYNC-463.1] says at the refusal threshold that new groups are refused, and nothing of the usage in the issue', async () => {
    const taylor = await registered(TAYLOR);
    const refusing = await usageAt(95, { environment: 'production' });
    await serveWithUsage(refusing);

    expectNoNewGroups(await createGroup(taylor, TOKYO));
    await eventually(() => issues().length >= 2 && told().emails.length >= 2);

    const ninety = issues().find(({ title }) => title.includes('90%'));
    expect(ninety).toEqual({
      title: "Database usage on production passed 90% of the plan's limit",
      body: "The production API's database passed 90% of its plan's limit at 2026-11-18T06:32:00.000Z. The API refuses to create new groups while it stays there. Existing groups keep syncing.",
    });
    const email = told().emails.find(({ subject }) => subject.includes('90%'));
    expect(email!.text.split('\n')[0]).toBe(ninety!.body);
    // The usage the API measured is in the email only.
    const measured = /^Usage: (\d+) bytes of \d+ bytes\.$/u.exec(
      email!.text.split('\n')[1] ?? '',
    )?.[1];
    expect(measured).toBeDefined();
    for (const issue of issues()) {
      for (const secret of [measured!, String(refusing.planBytes)]) {
        expect(issue.title).not.toContain(secret);
        expect(issue.body).not.toContain(secret);
      }
      expect(issue.body).not.toContain('Usage');
    }
  });
});

// The Workers entry file (SYNC-464.1, SYNC-466.1): Cloudflare calls its `scheduled`
// handler when the Cron trigger fires, as in SYNC-145.2's test, and its `fetch` handler
// with each request the Worker in front hands on, here with the bindings and secrets that
// measure and tell. GitHub's API is the only thing the handlers reach by `fetch`; the test
// answers for it and passes every other request on.

/** The email binding's messages, as the handler hands them over. */
interface SentEmail {
  from: unknown;
  to: unknown;
  subject: unknown;
  text: unknown;
}

const GITHUB_ISSUES =
  'https://api.github.com/repos/tomchen86/shared-expense-tracker/issues';

function useGitHub() {
  const state = {
    status: 201,
    /** Until this settles, GitHub does not answer. */
    answering: Promise.resolve(),
    requests: [] as {
      url: string;
      method: string;
      headers: Headers;
      body: unknown;
    }[],
  };
  const passOn = globalThis.fetch;
  beforeEach(() => {
    state.status = 201;
    state.answering = Promise.resolve();
    state.requests = [];
    globalThis.fetch = (async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const request = new Request(input, init);
      if (!request.url.startsWith('https://api.github.com/')) {
        return passOn(input, init);
      }
      state.requests.push({
        url: request.url,
        method: request.method,
        headers: request.headers,
        body: JSON.parse(await request.text()) as unknown,
      });
      await state.answering;
      return new Response(JSON.stringify({ number: 1 }), {
        status: state.status,
        headers: { 'content-type': 'application/json' },
      });
    }) as typeof fetch;
  });
  afterEach(() => {
    globalThis.fetch = passOn;
  });
  return state;
}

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

describe('the Workers entry file', () => {
  const github = useGitHub();

  /** The bindings a deployed Worker would have, on the test's database. */
  async function bindings(
    percent: number,
    {
      leaveOut = [],
      thresholds = {},
      noEmailFrom = false,
      emailFails = () => false,
    }: {
      leaveOut?: string[];
      thresholds?: { tellAtPercent?: number; refuseAtPercent?: number };
      noEmailFrom?: boolean;
      emailFails?: () => boolean;
    } = {},
  ): Promise<{ env: Record<string, unknown>; emails: SentEmail[] }> {
    const emails: SentEmail[] = [];
    const env: Record<string, unknown> = {
      HYPERDRIVE: { connectionString: databaseUrl() },
      DATABASE_USAGE: await usageAt(percent, {
        environment: 'staging',
        ...thresholds,
      }),
      OWNER_NOTICES: {
        repository: 'tomchen86/shared-expense-tracker',
        assignee: 'tomchen86',
        ...(noEmailFrom ? {} : { emailFrom: 'api@example.test' }),
      },
      GITHUB_ISSUES_TOKEN: 'a token for the tests',
      OWNER_EMAIL_ADDRESS: 'owner@example.test',
      OWNER_EMAIL: {
        send: async (message: SentEmail) => {
          if (emailFails()) {
            throw Object.assign(new Error('The email was not sent'), {
              code: 'E_INTERNAL_SERVER_ERROR',
            });
          }
          emails.push({ ...message });
          return { messageId: 'a message' };
        },
      },
    };
    for (const name of leaveOut) delete env[name];
    return { env, emails };
  }

  /** Calls the handler as Cloudflare does when the Cron trigger fires. */
  function cronFires(env: Record<string, unknown>) {
    return worker.scheduled(
      { cron: '10 17 * * *', scheduledTime: Date.now() },
      env as unknown as Parameters<typeof worker.scheduled>[1],
      contextRecording([]),
    );
  }

  /** The issues GitHub was asked to open, as titles. */
  const issueTitles = () =>
    github.requests.map(
      ({ body }) => (body as Record<string, unknown>).title as string,
    );

  describe('SYNC-464.1', () => {
    test('[SYNC-464.1] [SYNC-466.1] measures after the cleanup and opens the issue and sends the email before the call ends', async () => {
      await registered(TAYLOR);
      const { env, emails } = await bindings(80);
      const before = Date.now();

      await cronFires(env);

      const after = Date.now();
      expect(github.requests).toHaveLength(1);
      const [request] = github.requests;
      expect(request!.url).toBe(GITHUB_ISSUES);
      expect(request!.method).toBe('POST');
      expect(request!.headers.get('authorization')).toBe(
        'Bearer a token for the tests',
      );
      expect(request!.headers.get('user-agent')).toBeTruthy();
      const body = request!.body as Record<string, unknown>;
      expect(Object.keys(body).sort()).toEqual(['assignees', 'body', 'title']);
      expect(body.title).toBe(titleOf(70, 'staging'));
      expect(body.assignees).toEqual(['tomchen86']);
      const at = /passed 70% of its plan's limit at (.+)\.$/u.exec(
        body.body as string,
      );
      expect(at).not.toBeNull();
      const crossedAt = Date.parse(at![1]!);
      expect(crossedAt).toBeGreaterThanOrEqual(before);
      expect(crossedAt).toBeLessThanOrEqual(after);
      expect(body.body).toBe(bodyOf(70, crossedAt, 'staging'));

      expect(emails).toHaveLength(1);
      expect(emails[0]).toMatchObject({
        from: 'api@example.test',
        to: 'owner@example.test',
        subject: titleOf(70, 'staging'),
      });
      expect(String(emails[0]!.text).split('\n')[0]).toBe(body.body);
    });

    test('[SYNC-464.1] ends with an error after the cleanup when GitHub refuses, and opens the issue at the next trigger without sending the email again', async () => {
      const [taylor] = await bothInBrisbane();
      const today = Date.now();
      setTime(today - 31 * DAY);
      const [a] = await store(taylor, 1);
      const { env, emails } = await bindings(80);
      github.status = 401;

      await expect(cronFires(env)).rejects.toThrow();

      await expectDeleted(a);
      expect(emails).toHaveLength(1);
      github.status = 201;
      await cronFires(env);
      expect(github.requests).toHaveLength(2);
      expect(emails).toHaveLength(1);
    });

    test('[SYNC-464.1] measures and tells when the cleanup fails, once, and ends with an error each time', async () => {
      await registered(TAYLOR);
      const { env, emails } = await bindings(80);
      // The cleanup's deletes fail, as every delete does at Neon's limit; the rest works.
      await sql().unsafe(`
        CREATE FUNCTION refuse_deletes() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          RAISE EXCEPTION 'could not extend file: the project size limit was exceeded';
        END $$`);
      await sql().unsafe(`
        CREATE TRIGGER refuse_deletes BEFORE DELETE ON device_requests
          FOR EACH STATEMENT EXECUTE FUNCTION refuse_deletes()`);

      await expect(cronFires(env)).rejects.toThrow();

      expect(issueTitles()).toEqual([titleOf(70, 'staging')]);
      expect(emails).toHaveLength(1);
      await expect(cronFires(env)).rejects.toThrow();
      expect(github.requests).toHaveLength(1);
      expect(emails).toHaveLength(1);
    });

    test('[SYNC-464.1] [SYNC-462.1] tells at every trigger while the database takes no writes, and ends with an error each time', async () => {
      await registered(TAYLOR);
      const { env, emails } = await bindings(95);
      // Every connection the handler opens is read-only, as Neon is at its limit.
      const readOnly = new URL(databaseUrl());
      readOnly.searchParams.set('default_transaction_read_only', 'on');
      env.HYPERDRIVE = { connectionString: readOnly.href };
      const control = connect(readOnly.href);
      try {
        await expect(control`CREATE TABLE written (a int)`).rejects.toThrow(
          /read-only/u,
        );
        const [measured] = await control<{ bytes: string }[]>`
          SELECT pg_database_size(current_database())::text AS bytes`;
        expect(Number(measured!.bytes)).toBeGreaterThan(0);
      } finally {
        await control.end();
      }

      await expect(cronFires(env)).rejects.toThrow();
      await expect(cronFires(env)).rejects.toThrow();

      const crossed = [titleOf(70, 'staging'), titleOf(90, 'staging')];
      expect([...issueTitles()].sort()).toEqual(
        [...crossed, ...crossed].sort(),
      );
      expect(emails.map(({ subject }) => subject).sort()).toEqual(
        [...crossed, ...crossed].sort(),
      );
    });

    test('[SYNC-464.1] [SYNC-461.1] reaches a threshold at exactly that share of the limit, and not one byte of limit later', async () => {
      const { env } = await bindings(25);
      const atHalf = (bytes: number, extra: number) => ({
        ...ROOMY_USAGE,
        environment: 'staging',
        planBytes: bytes * 2 + extra,
        tellAtPercent: 50,
        refuseAtPercent: 60,
      });

      // PostgreSQL can change the database size between readings. Check the extra
      // byte of limit only when the size stayed the same across the trigger.
      for (let attempt = 1; ; attempt++) {
        const bytes = await databaseBytes();
        env.DATABASE_USAGE = atHalf(bytes, 1);
        await cronFires(env);
        if ((await databaseBytes()) === bytes) break;
        if (attempt === 3) {
          throw new Error('Database size changed on all three attempts');
        }
        github.requests = [];
      }
      expect(github.requests).toHaveLength(0);

      env.DATABASE_USAGE = atHalf(await databaseBytes(), 0);
      await cronFires(env);
      expect(issueTitles()).toEqual([titleOf(50, 'staging')]);
    });

    test('[SYNC-464.1] tells nothing and ends without an error below the thresholds', async () => {
      await registered(TAYLOR);
      const { env, emails } = await bindings(25);

      await cronFires(env);

      expect(github.requests).toHaveLength(0);
      expect(emails).toHaveLength(0);
    });

    test('[SYNC-464.1] still cleans up, and ends with an error, without a usage configuration', async () => {
      const [taylor] = await bothInBrisbane();
      setTime(Date.now() - 31 * DAY);
      const [a] = await store(taylor, 1);
      const { env } = await bindings(80, { leaveOut: ['DATABASE_USAGE'] });

      await expect(cronFires(env)).rejects.toThrow();

      await expectDeleted(a);
      expect(github.requests).toHaveLength(0);
    });
  });

  describe('SYNC-466.1', () => {
    test('[SYNC-466.1] answers a request that passes a threshold at once, and tells the owner in the work it hands to waitUntil', async () => {
      const taylor = await registered(TAYLOR);
      const { env, emails } = await bindings(80);
      let answer!: () => void;
      github.answering = new Promise((answered) => {
        answer = answered;
      });
      const signed = signedBy(taylor, {
        method: 'PUT',
        path: `/groups/${TOKYO}`,
        timestampMs: Date.now(),
      });
      const waitedFor: Promise<unknown>[] = [];

      const response = await worker.fetch(
        new Request(`https://api.example.test${signed.path}`, {
          method: signed.method,
          headers: signed.headers,
        }),
        env as unknown as Parameters<typeof worker.fetch>[1],
        contextRecording(waitedFor),
      );

      expectCreated(
        { status: response.status, body: await response.json() },
        TOKYO,
      );
      let done = false;
      const telling = Promise.all(waitedFor).then(() => {
        done = true;
      });
      await aWhile();
      expect(waitedFor.length).toBeGreaterThan(0);
      expect(done).toBe(false);
      answer();
      await telling;
      expect(issueTitles()).toEqual([titleOf(70, 'staging')]);
      expect(emails).toHaveLength(1);
    });

    test('[SYNC-466.1] counts only 201 from GitHub as opened: on 200 the call ends with an error and the next trigger opens it again', async () => {
      await registered(TAYLOR);
      const { env } = await bindings(80);
      github.status = 200;

      await expect(cronFires(env)).rejects.toThrow();

      github.status = 201;
      await cronFires(env);
      expect(github.requests).toHaveLength(2);
    });

    test('[SYNC-466.1] ends with an error when only the email fails, and at the next trigger sends only the email', async () => {
      await registered(TAYLOR);
      let failing = true;
      const { env, emails } = await bindings(80, {
        emailFails: () => failing,
      });

      await expect(cronFires(env)).rejects.toThrow();

      expect(github.requests).toHaveLength(1);
      expect(emails).toHaveLength(0);
      failing = false;
      await cronFires(env);
      expect(github.requests).toHaveLength(1);
      expect(emails).toHaveLength(1);
    });

    test.each([
      ['email binding', { leaveOut: ['OWNER_EMAIL'] }],
      ['sender', { noEmailFrom: true }],
      ['destination address', { leaveOut: ['OWNER_EMAIL_ADDRESS'] }],
    ])(
      '[SYNC-466.1] opens only the issue where the Worker has no %s, and ends without an error',
      async (_, without) => {
        await registered(TAYLOR);
        const { env, emails } = await bindings(80, without);

        await cronFires(env);

        expect(github.requests).toHaveLength(1);
        expect(emails).toHaveLength(0);
      },
    );
  });
});

/** A Wrangler configuration as JSON: its comments are whole lines, and it has trailing commas. */
interface WranglerConfig {
  env?: Record<
    string,
    {
      vars?: Record<string, unknown>;
      triggers?: { crons?: string[] };
      secrets?: { required?: string[] };
    }
  >;
}

const API = path.join(__dirname, '../..');

function readConfig(file: string): WranglerConfig {
  const json = readFileSync(path.join(API, file), 'utf8')
    .split('\n')
    .filter((line) => !/^\s*\/\//u.test(line))
    .join('\n')
    .replace(/,(\s*[}\]])/gu, '$1');
  return JSON.parse(json) as WranglerConfig;
}

/** The configurations of the API's Workers whose environment `environment` has a Cron trigger. */
const withCron = (environment: string) =>
  readdirSync(API)
    .filter((file) => /^wrangler.*\.jsonc$/u.test(file))
    .map(readConfig)
    .filter(
      (config) => (config.env?.[environment]?.triggers?.crons ?? []).length > 0,
    );

describe('SYNC-465.1', () => {
  test.each(['staging', 'production'])(
    '[SYNC-465.1] %s refuses new groups at 90% of 1,000,000,000 bytes and tells at 70%, by an issue in this repository assigned to the owner, and its deploy needs the token',
    (environment) => {
      const configs = withCron(environment);
      expect(configs).toHaveLength(1);
      const level = configs[0]!.env![environment]!;
      const vars = level.vars ?? {};

      expect(vars.DATABASE_USAGE).toEqual({
        environment,
        planBytes: 1_000_000_000,
        tellAtPercent: 70,
        refuseAtPercent: 90,
      });
      expect(vars.OWNER_NOTICES).toMatchObject({
        repository: 'tomchen86/shared-expense-tracker',
        assignee: 'tomchen86',
      });
      expect(level.secrets?.required ?? []).toContain('GITHUB_ISSUES_TOKEN');
    },
  );
});
