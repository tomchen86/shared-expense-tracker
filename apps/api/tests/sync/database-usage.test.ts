import { runMigrations } from '../../src/database/migrate';
import { migrations } from '../../src/migrations';
import {
  measureUsage,
  tellOwner,
  usableUsage,
  type DatabaseUsage,
  type OwnerNotices,
} from '../../src/sync/database-usage';
import { ownerNoticesOf, ownerNoticesWithin } from '../../src/workers-notices';
import { useTestDatabase } from '../support/database';

// What the acceptance tests of the database's usage leave: the shapes of a usage
// configuration no deploy has had, what the 600,000 ms of a try with no outcome count
// from, a try that ends after a later one began, a Worker without its token, and a
// GitHub that does not answer in time.

const USAGE: DatabaseUsage = {
  environment: 'test',
  planBytes: 1_000_000_000,
  tellAtPercent: 70,
  refuseAtPercent: 90,
};

describe('a usage configuration', () => {
  test('is usable with a name, a whole positive limit and two whole percents in order', () => {
    expect(usableUsage(USAGE)).toEqual(USAGE);
    expect(
      usableUsage({ ...USAGE, tellAtPercent: 1, refuseAtPercent: 100 }),
    ).toEqual({ ...USAGE, tellAtPercent: 1, refuseAtPercent: 100 });
    // What else the environment gives is left out.
    expect(usableUsage({ ...USAGE, note: 'raised in May' })).toEqual(USAGE);
  });

  test.each<[string, unknown]>([
    ['nothing', undefined],
    ['null', null],
    ['text', JSON.stringify(USAGE)],
    ['a list', [USAGE]],
    ['no name', { ...USAGE, environment: undefined }],
    ['a name that is no text', { ...USAGE, environment: 7 }],
    ['a limit written as text', { ...USAGE, planBytes: '1000000000' }],
    ['a limit below zero', { ...USAGE, planBytes: -1 }],
    [
      'a limit past what a number holds exactly',
      { ...USAGE, planBytes: 2 ** 60 },
    ],
    ['a percent written as text', { ...USAGE, tellAtPercent: '70' }],
    ['a percent that is not whole', { ...USAGE, refuseAtPercent: 90.5 }],
    ['no refusal threshold', { ...USAGE, refuseAtPercent: undefined }],
  ])('is not usable when it is %s', (_case, value) => {
    expect(usableUsage(value)).toBeUndefined();
  });
});

describe('telling the owner', () => {
  const database = useTestDatabase();
  const T = 1_794_983_520_000;

  beforeEach(async () => {
    await runMigrations(database.sql, migrations);
  });

  /** A usage configuration under which the database is at 80% of its limit now. */
  async function at80Percent(): Promise<DatabaseUsage> {
    const [{ bytes }] = await database.sql<{ bytes: string }[]>`
      SELECT pg_database_size(current_database())::text AS bytes`;
    return { ...USAGE, planBytes: Math.floor((Number(bytes) * 100) / 80) };
  }

  /** The ways of telling of a test, whose tries end when the test says. */
  function notices() {
    const tries: { opened: () => void; failed: (error: Error) => void }[] = [];
    const ways: OwnerNotices = {
      openIssue: () =>
        new Promise((opened, failed) => {
          tries.push({ opened, failed });
        }),
    };
    return { tries, ways };
  }

  const measure = (usage: DatabaseUsage, now: number) =>
    measureUsage(database.sql, usage, ['issue'], now);

  test('counts the 600,000 ms of a try with no outcome from when that try began, not from the crossing', async () => {
    const usage = await at80Percent();
    const { tries, ways } = notices();

    // The first try fails, so the next measurement makes a second, which never ends.
    const first = await measure(usage, T);
    expect(first.tellings).toHaveLength(1);
    const told = tellOwner(database.sql, usage, ways, first.tellings);
    tries[0]!.failed(new Error('GitHub refused the issue'));
    await expect(told).rejects.toThrow();
    const second = await measure(usage, T + 1_000);
    expect(second.tellings).toEqual([
      expect.objectContaining({ crossedAtMs: T, triedAtMs: T + 1_000 }),
    ]);

    expect((await measure(usage, T + 600_000)).tellings).toEqual([]);
    expect((await measure(usage, T + 600_999)).tellings).toEqual([]);
    expect((await measure(usage, T + 601_000)).tellings).toEqual([
      expect.objectContaining({ crossedAtMs: T, triedAtMs: T + 601_000 }),
    ]);
  });

  test('a try that fails after a later one began leaves the later one its record', async () => {
    const usage = await at80Percent();
    const { tries, ways } = notices();
    const first = await measure(usage, T);
    const early = tellOwner(database.sql, usage, ways, first.tellings);
    const second = await measure(usage, T + 600_000);
    expect(second.tellings).toHaveLength(1);
    const late = tellOwner(database.sql, usage, ways, second.tellings);

    tries[0]!.failed(new Error('The first try came back at last'));
    await expect(early).rejects.toThrow();

    // The second try is still out, so nothing is due.
    expect((await measure(usage, T + 600_001)).tellings).toEqual([]);
    tries[1]!.opened();
    await late;
    expect((await measure(usage, T + 1_300_000)).tellings).toEqual([]);
  });

  test('a try that succeeds after a later one began does not count for the later one', async () => {
    const usage = await at80Percent();
    const { tries, ways } = notices();
    const first = await measure(usage, T);
    const early = tellOwner(database.sql, usage, ways, first.tellings);
    const second = await measure(usage, T + 600_000);
    const late = tellOwner(database.sql, usage, ways, second.tellings);

    tries[0]!.opened();
    await early;

    // Only its own try's outcome is recorded: the second is tried again when it fails.
    tries[1]!.failed(new Error('GitHub refused the issue'));
    await expect(late).rejects.toThrow();
    expect((await measure(usage, T + 600_001)).tellings).toHaveLength(1);
  });

  test('a measurement that only reads writes nothing while nothing is due', async () => {
    const usage = await at80Percent();
    const { tries, ways } = notices();
    const first = await measure(usage, T);
    const told = tellOwner(database.sql, usage, ways, first.tellings);
    tries[0]!.opened();
    await told;
    const records = () => database.sql`
      SELECT c.xmin::text AS crossing, t.xmin::text AS telling
      FROM usage_crossings c JOIN usage_tellings t USING (threshold)`;
    const before = await records();

    expect(await measure(usage, T + 5_000)).toEqual({
      refusing: false,
      tellings: [],
    });

    expect(await records()).toEqual(before);
  });
});

describe('a GitHub that does not answer in time', () => {
  const database = useTestDatabase();
  const T = 1_794_983_520_000;
  const passOn = globalThis.fetch;
  const ENV = {
    OWNER_NOTICES: { repository: 'a/b', assignee: 'c' },
    GITHUB_ISSUES_TOKEN: 'a token',
  };

  beforeEach(async () => {
    await runMigrations(database.sql, migrations);
  });
  afterEach(() => {
    globalThis.fetch = passOn;
  });

  /** A usage configuration under which the database is at 80% of its limit now. */
  async function at80Percent(): Promise<DatabaseUsage> {
    const [{ bytes }] = await database.sql<{ bytes: string }[]>`
      SELECT pg_database_size(current_database())::text AS bytes`;
    return { ...USAGE, planBytes: Math.floor((Number(bytes) * 100) / 80) };
  }

  const measure = (usage: DatabaseUsage, now: number) =>
    measureUsage(database.sql, usage, ['issue'], now);

  test('leaves the try with no outcome: it is made again 600,000 ms after it began, not at the next measurement', async () => {
    const usage = await at80Percent();
    // GitHub takes the request, and may open the issue, but never answers: the request
    // ends only when its time limit does, as a real one would.
    const asked = jest.fn(
      (_url: unknown, init?: RequestInit) =>
        new Promise<Response>((_, reject) => {
          init!.signal!.addEventListener('abort', () =>
            reject(init!.signal!.reason),
          );
        }),
    );
    globalThis.fetch = asked as unknown as typeof fetch;
    const ways = ownerNoticesWithin(ENV, 20);

    const first = await measure(usage, T);
    expect(first.tellings).toHaveLength(1);
    // The try still ends as one that did not tell, so the Cron trigger ends with an error.
    await expect(
      tellOwner(database.sql, usage, ways, first.tellings),
    ).rejects.toThrow('GitHub did not answer in 20 ms');
    expect(asked).toHaveBeenCalledTimes(1);

    expect((await measure(usage, T + 1_000)).tellings).toEqual([]);
    expect((await measure(usage, T + 599_999)).tellings).toEqual([]);
    expect((await measure(usage, T + 600_000)).tellings).toEqual([
      expect.objectContaining({ crossedAtMs: T, triedAtMs: T + 600_000 }),
    ]);
  });

  test('is told apart from a GitHub that cannot be reached, which is a failed try', async () => {
    const usage = await at80Percent();
    globalThis.fetch = (async () => {
      throw new TypeError('fetch failed');
    }) as typeof fetch;
    const ways = ownerNoticesWithin(ENV, 20);

    const first = await measure(usage, T);
    await expect(
      tellOwner(database.sql, usage, ways, first.tellings),
    ).rejects.toThrow('fetch failed');
    // Past the time limit of the request that failed: it changes nothing.
    await new Promise((passed) => setTimeout(passed, 40));

    expect((await measure(usage, T + 1_000)).tellings).toHaveLength(1);
  });
});

describe('the Worker next to the database', () => {
  const passOn = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = passOn;
  });

  test.each([
    ['token', { OWNER_NOTICES: { repository: 'a/b', assignee: 'c' } }],
    [
      'repository',
      { OWNER_NOTICES: { assignee: 'c' }, GITHUB_ISSUES_TOKEN: 'a token' },
    ],
    [
      'assignee',
      { OWNER_NOTICES: { repository: 'a/b' }, GITHUB_ISSUES_TOKEN: 'a token' },
    ],
    ['notices at all', { GITHUB_ISSUES_TOKEN: 'a token' }],
  ])(
    'opens no issue, and asks GitHub nothing, without its %s',
    async (_case, env) => {
      const asked = jest.fn();
      globalThis.fetch = asked as unknown as typeof fetch;

      await expect(
        ownerNoticesOf(env).openIssue({ title: 'a title', body: 'a body' }),
      ).rejects.toThrow('No issue was opened');

      expect(asked).not.toHaveBeenCalled();
    },
  );

  test('names in a failure the status GitHub answered, and nothing of the answer', async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ message: 'Bad credentials for a token' }), {
        status: 401,
      })) as typeof fetch;

    await expect(
      ownerNoticesOf({
        OWNER_NOTICES: { repository: 'a/b', assignee: 'c' },
        GITHUB_ISSUES_TOKEN: 'a token',
      }).openIssue({ title: 'a title', body: 'a body' }),
    ).rejects.toThrow(/^No issue was opened: GitHub answered 401$/);
  });
});
