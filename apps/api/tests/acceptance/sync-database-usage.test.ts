import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  GROUP_REFUSAL_STATUS,
  isGroupRefusal,
} from '@shared-expense/domain/api';
import worker from '../../src/workers';
import {
  CASEY,
  ROOMY_USAGE,
  T,
  TAYLOR,
  databaseBytes,
  databaseUrl,
  registered,
  serveWithUsage,
  setTime,
  tellingFails,
  told,
  usageAt,
  type Answer,
  type Phone,
} from './sharing-api';
import {
  BRISBANE,
  NOT_A_MEMBER,
  TOKYO,
  aMinuteLater,
  createGroup,
  download,
  event,
  expectCreated,
  expectGroupRefused,
  expectUploaded,
  upload,
  useSyncApi,
} from './sync-api';
import { DAY, expectDeleted, store } from './sync-cleanup-api';
import { bothInBrisbane } from './sharing-invites-api';

// The database's usage (issue 329, ADR-0065): the API measures the size PostgreSQL
// reports for its database whenever a phone would create a new group, and after the
// cleanup on each Cron trigger. At the refusal threshold it creates no new group; at
// either threshold it tells the owner once per crossing, by a GitHub issue and, where the
// environment has one, an email. No test can fill a database to 900 MB, so each test sets
// the plan's limit from the usage it reads itself: a few requests add kilobytes to a
// database of megabytes, far less than the margins here.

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

/** The issue's title and the email's subject for this threshold (SYNC-463.1). */
const titleOf = (percent: number, environment = 'test') =>
  `Database usage on ${environment} passed ${percent}% of the plan's limit`;

/** The issue's body for this threshold, crossed at `at` (SYNC-463.1). */
function bodyOf(percent: number, at: number, environment = 'test') {
  const passed = `The ${environment} API's database passed ${percent}% of its plan's limit at ${new Date(at).toISOString()}.`;
  return percent === 90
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

  test('[SYNC-461.1] creates a new group at 80% of the limit', async () => {
    const taylor = await registered(TAYLOR);
    await serveWithUsage(await usageAt(80));

    expectCreated(await createGroup(taylor, TOKYO), TOKYO);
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

    for (let made = 0; made < 5; made += 1) {
      const groupId = randomUUID();
      expectCreated(await createGroup(taylor, groupId), groupId);
    }
  });

  test('[SYNC-461.1] [SYNC-60.4] a phone at its limit of five is told too many groups, not no new groups', async () => {
    const taylor = await registered(TAYLOR);
    for (let made = 0; made < 5; made += 1) {
      const groupId = randomUUID();
      expectCreated(await createGroup(taylor, groupId), groupId);
    }
    await serveWithUsage(await usageAt(95));

    const answer = await createNew(taylor);

    expect(answer.status).toBe(429);
    expect(answer.body).toEqual({
      error: 'too-many-groups',
      retryAfterMs: DAY,
    });
  });

  test('[SYNC-461.1] refuses every new group without a usable usage configuration', async () => {
    const taylor = await registered(TAYLOR);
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
    const third = randomUUID();
    expectCreated(await createGroup(taylor, third), third);
    await eventually(() => issues().length > 1);
    await aWhile();

    expect(issues()).toEqual([
      { title: titleOf(70), body: bodyOf(70, T) },
      { title: titleOf(70), body: bodyOf(70, T + 2_000) },
    ]);
    expect(subjects()).toEqual([titleOf(70), titleOf(70)]);
  });

  test('[SYNC-462.1] tells once when requests that measure arrive together', async () => {
    const taylor = await registered(TAYLOR);
    const casey = await registered(CASEY);
    await serveWithUsage(await usageAt(80));

    const answers = await Promise.all(
      [taylor, casey].flatMap((phone) =>
        Array.from({ length: 5 }, () => {
          const groupId = randomUUID();
          return createGroup(phone, groupId).then((answer) => ({
            answer,
            groupId,
          }));
        }),
      ),
    );
    for (const { answer, groupId } of answers) expectCreated(answer, groupId);
    await eventually(() => issues().length > 0 && subjects().length > 0);
    await aWhile();

    expect(issues()).toEqual([{ title: titleOf(70), body: bodyOf(70, T) }]);
    expect(subjects()).toEqual([titleOf(70)]);
  });

  test('[SYNC-462.1] tries a way that failed again at the next measurement, with the time it was first found, and not the way that succeeded', async () => {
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

  test('[SYNC-462.1] answers the request the same when telling fails', async () => {
    const taylor = await registered(TAYLOR);
    await serveWithUsage(await usageAt(80));
    tellingFails({ issue: true, email: true });

    expectCreated(await createGroup(taylor, TOKYO), TOKYO);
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

// The Cron trigger (SYNC-464.1): Cloudflare calls the Workers entry file's `scheduled`
// handler, as in SYNC-145.2's test, here with the bindings and secrets that measure and
// tell. GitHub's API is the only thing the handler reaches by `fetch`; the test answers
// for it and passes every other request on.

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

describe('SYNC-464.1', () => {
  const github = useGitHub();

  /** The bindings a deployed Worker would have, on the test's database. */
  async function bindings(
    percent: number,
    leaveOut: string[] = [],
  ): Promise<{ env: Record<string, unknown>; emails: SentEmail[] }> {
    const emails: SentEmail[] = [];
    const env: Record<string, unknown> = {
      HYPERDRIVE: { connectionString: databaseUrl() },
      DATABASE_USAGE: await usageAt(percent, { environment: 'staging' }),
      OWNER_NOTICES: {
        repository: 'tomchen86/shared-expense-tracker',
        assignee: 'tomchen86',
        emailFrom: 'api@example.test',
      },
      GITHUB_ISSUES_TOKEN: 'a token for the tests',
      OWNER_EMAIL_ADDRESS: 'owner@example.test',
      OWNER_EMAIL: {
        send: async (message: SentEmail) => {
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
    const waitedFor: Promise<unknown>[] = [];
    return worker.scheduled(
      { cron: '10 17 * * *', scheduledTime: Date.now() },
      env as unknown as Parameters<typeof worker.scheduled>[1],
      {
        waitUntil: (promise: Promise<unknown>) => {
          waitedFor.push(promise);
        },
        passThroughOnException: () => {},
        props: {},
      },
    );
  }

  test('[SYNC-464.1] measures after the cleanup and opens the issue and sends the email before the call ends', async () => {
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

  test('[SYNC-464.1] opens only the issue where the Worker has no email binding, and ends without an error', async () => {
    await registered(TAYLOR);
    const { env, emails } = await bindings(80, ['OWNER_EMAIL']);

    await cronFires(env);

    expect(github.requests).toHaveLength(1);
    expect(emails).toHaveLength(0);
  });

  test('[SYNC-464.1] sends no email without the sender or the address either', async () => {
    await registered(TAYLOR);
    const withoutAddress = await bindings(80, ['OWNER_EMAIL_ADDRESS']);
    await cronFires(withoutAddress.env);
    expect(withoutAddress.emails).toHaveLength(0);
    expect(github.requests).toHaveLength(1);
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
    const { env } = await bindings(80, ['DATABASE_USAGE']);

    await expect(cronFires(env)).rejects.toThrow();

    await expectDeleted(a);
    expect(github.requests).toHaveLength(0);
  });
});

/** `apps/api/wrangler.jsonc` as JSON: its comments are whole lines, and it has trailing commas. */
function wranglerConfig(): {
  env: Record<string, { vars?: Record<string, unknown> }>;
} {
  const text = readFileSync(
    path.join(__dirname, '../../wrangler.jsonc'),
    'utf8',
  );
  const json = text
    .split('\n')
    .filter((line) => !/^\s*\/\//u.test(line))
    .join('\n')
    .replace(/,(\s*[}\]])/gu, '$1');
  return JSON.parse(json) as ReturnType<typeof wranglerConfig>;
}

describe('SYNC-465.1', () => {
  test.each(['staging', 'production'])(
    '[SYNC-465.1] %s refuses new groups at 90% of 1,000,000,000 bytes and tells at 70%, by an issue in this repository assigned to the owner',
    (environment) => {
      const vars = wranglerConfig().env[environment]?.vars ?? {};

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
    },
  );
});
