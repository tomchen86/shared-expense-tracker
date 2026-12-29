import type { TransactionSql } from 'postgres';
import type { Sql } from '../database/connect';

// The database's usage (ADR-0065): the API measures the size PostgreSQL reports for its
// database whenever a request would create a new group, and after the cleanup each time
// the Cron trigger fires. At the refusal threshold it creates no new group (SYNC-461.1);
// at either threshold it tells the owner, at least once per crossing, by each way the
// environment has (SYNC-462.1).

/**
 * What the environment gives the API to measure its database's usage by (SYNC-461.1,
 * ADR-0065): its name, the plan's limit in bytes, and the two thresholds in whole percent.
 */
export interface DatabaseUsage {
  environment: string;
  planBytes: number;
  tellAtPercent: number;
  refuseAtPercent: number;
}

/** How the API tells the owner that a threshold was crossed (SYNC-462.1, SYNC-463.1). */
export interface OwnerNotices {
  /** Opens a GitHub issue; rejects when it could not. */
  openIssue(issue: { title: string; body: string }): Promise<void>;
  /** Sends the owner an email, where the environment has one; rejects when it could not. */
  sendEmail?(email: { subject: string; text: string }): Promise<void>;
}

/** What an entry file gives the requests that measure the usage. */
export interface UsageBindings {
  /** The usage configuration as the environment gave it, which may be unusable. */
  configuration: unknown;
  notices: OwnerNotices;
  /**
   * Keeps `work` going once the request is answered or its phone has hung up: telling the
   * owner (SYNC-462.1, SYNC-466.1), sending pushes, and asking Apple or Google for their
   * keys (ACCOUNTS-24.1). `work` never rejects.
   */
  afterAnswer(work: Promise<void>): void;
}

const isPercent = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 100;

/**
 * The usage configuration in `value`, or nothing when a value is missing or of another
 * kind, or the telling threshold is not below the refusal threshold (SYNC-461.1).
 */
export function usableUsage(value: unknown): DatabaseUsage | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const { environment, planBytes, tellAtPercent, refuseAtPercent } =
    value as Record<string, unknown>;
  return typeof environment === 'string' &&
    Number.isSafeInteger(planBytes) &&
    (planBytes as number) > 0 &&
    isPercent(tellAtPercent) &&
    isPercent(refuseAtPercent) &&
    tellAtPercent < refuseAtPercent
    ? {
        environment,
        planBytes: planBytes as number,
        tellAtPercent,
        refuseAtPercent,
      }
    : undefined;
}

/** The two thresholds, each crossed and told on its own, in the order they are recorded. */
const THRESHOLDS = ['tell', 'refuse'] as const;
type Threshold = (typeof THRESHOLDS)[number];

type Way = 'issue' | 'email';

/** A try with no outcome is made again once it began this long ago (SYNC-462.1). */
const RETRY_AFTER_MS = 600_000;

const percentOf = (usage: DatabaseUsage, threshold: Threshold) =>
  threshold === 'tell' ? usage.tellAtPercent : usage.refuseAtPercent;

/** Whether `bytes` is at or above this threshold of the plan's limit, to the byte. */
const reaches = (bytes: number, usage: DatabaseUsage, threshold: Threshold) =>
  BigInt(bytes) * 100n >=
  BigInt(usage.planBytes) * BigInt(percentOf(usage, threshold));

/** One way of telling the owner of one crossing, which a measurement took on. */
export interface Telling {
  threshold: Threshold;
  way: Way;
  /** What was measured when the crossing was found, and the API's time then. */
  usageBytes: number;
  crossedAtMs: number;
  /** The API's time when this try began. */
  triedAtMs: number;
}

export interface Measurement {
  /** Whether the usage has reached the refusal threshold. */
  refusing: boolean;
  /** What is left to tell the owner, once what the measurement wrote is committed. */
  tellings: Telling[];
  /** Why what the measurement had to record was not written, when it was not. */
  unrecorded?: unknown;
}

/** What the database records of a crossing and of one way of telling it. */
interface RecordedRow {
  bytes: string;
  threshold: Threshold | null;
  usage_bytes: string | null;
  crossed_at_ms: string | null;
  way: Way | null;
  told: boolean | null;
  tried_at_ms: string | null;
}

/**
 * Runs `write` so that all of it is stored or none of it, and what `client` did before it
 * stays as it was when it fails: in a savepoint of a transaction, or a transaction of its
 * own.
 */
const atomically = <T>(
  client: Sql | TransactionSql,
  write: (transaction: TransactionSql) => Promise<T>,
): Promise<T> =>
  ('savepoint' in client
    ? client.savepoint(write)
    : client.begin('isolation level read committed', write)) as Promise<T>;

/**
 * Measures the database's usage once, and records what it finds of the two thresholds
 * (SYNC-462.1): a threshold the usage has reached is recorded as crossed, with this
 * usage and time, unless it is already; one the usage is below is no longer crossed. For
 * each crossed threshold it takes on the `ways` of telling that are due: those not tried
 * yet, those whose last try failed, and those whose last try began 600,000 ms ago or
 * more and has no outcome. Measurements that meet take each on once.
 *
 * With a transaction as `client`, the caller tells the owner only once it has committed.
 * When the records cannot be written, the measurement still says what is due, by what it
 * read, and the transaction goes on as if it had written nothing.
 */
export async function measureUsage(
  client: Sql | TransactionSql,
  usage: DatabaseUsage,
  ways: readonly Way[],
  now: number,
): Promise<Measurement> {
  // One query when nothing changes, which is nearly always: the size, and what is
  // recorded. The size is read once, whatever the number of rows.
  const rows = await client<RecordedRow[]>`
    SELECT measured.bytes::text AS bytes, c.threshold, c.usage_bytes, c.crossed_at_ms,
      t.way, t.told, t.tried_at_ms
    FROM (SELECT pg_database_size(current_database()) AS bytes) measured
    LEFT JOIN usage_crossings c ON true
    LEFT JOIN usage_tellings t ON t.threshold = c.threshold`;
  const bytes = Number(rows[0]!.bytes);
  const recorded = (threshold: Threshold) =>
    rows.filter((row) => row.threshold === threshold);

  const cleared: Threshold[] = [];
  const due: Telling[] = [];
  for (const threshold of THRESHOLDS) {
    const records = recorded(threshold);
    if (!reaches(bytes, usage, threshold)) {
      if (records.length > 0) cleared.push(threshold);
      continue;
    }
    const [crossing] = records;
    for (const way of ways) {
      const tried = records.find((row) => row.way === way);
      if (
        tried &&
        (tried.told || Number(tried.tried_at_ms) > now - RETRY_AFTER_MS)
      ) {
        continue;
      }
      due.push({
        threshold,
        way,
        usageBytes: crossing ? Number(crossing.usage_bytes) : bytes,
        crossedAtMs: crossing ? Number(crossing.crossed_at_ms) : now,
        triedAtMs: now,
      });
    }
  }
  const refusing = reaches(bytes, usage, 'refuse');
  if (cleared.length === 0 && due.length === 0) {
    return { refusing, tellings: [] };
  }

  try {
    const tellings = await atomically(client, async (transaction) => {
      for (const threshold of cleared) {
        // Its tellings go with it, so that the next crossing is told anew.
        await transaction`
          DELETE FROM usage_crossings WHERE threshold = ${threshold}`;
      }
      const taken: Telling[] = [];
      for (const threshold of THRESHOLDS) {
        const ours = due.filter((telling) => telling.threshold === threshold);
        if (ours.length === 0) continue;
        // Records the crossing unless it is recorded, and holds its row until this
        // commits, so measurements that meet take turns here and each reads what the
        // one before it recorded.
        const [crossing] = await transaction<
          { usage_bytes: string; crossed_at_ms: string }[]
        >`
          INSERT INTO usage_crossings AS c (threshold, usage_bytes, crossed_at_ms)
          VALUES (${threshold}, ${bytes}::bigint, ${now}::bigint)
          ON CONFLICT (threshold) DO UPDATE SET usage_bytes = c.usage_bytes
          RETURNING usage_bytes, crossed_at_ms`;
        for (const telling of ours) {
          // Takes the try on unless a measurement that came first did: one statement,
          // which leaves a way that was told, or tried less than 600,000 ms ago, alone.
          const [mine] = await transaction`
            INSERT INTO usage_tellings AS t (threshold, way, tried_at_ms)
            VALUES (${threshold}, ${telling.way}, ${now}::bigint)
            ON CONFLICT (threshold, way) DO UPDATE SET tried_at_ms = EXCLUDED.tried_at_ms
            WHERE NOT t.told AND t.tried_at_ms <= ${now - RETRY_AFTER_MS}::bigint
            RETURNING 1`;
          if (mine) {
            taken.push({
              ...telling,
              usageBytes: Number(crossing!.usage_bytes),
              crossedAtMs: Number(crossing!.crossed_at_ms),
            });
          }
        }
      }
      return taken;
    });
    return { refusing, tellings };
  } catch (unrecorded) {
    // The database takes no writes, as at its plan's limit: the owner is told all the
    // same, and the next measurement finds it unrecorded and tells again (SYNC-462.1).
    return { refusing, tellings: due, unrecorded };
  }
}

/** The ways of telling the owner that these notices have. */
export const waysOf = (notices: OwnerNotices): Way[] =>
  notices.sendEmail ? ['issue', 'email'] : ['issue'];

/** What the issue and the email of a crossing say (SYNC-463.1). */
function noticeOf(usage: DatabaseUsage, telling: Telling) {
  const { environment, planBytes } = usage;
  const percent = percentOf(usage, telling.threshold);
  const at = new Date(telling.crossedAtMs).toISOString();
  const passed = `The ${environment} API's database passed ${percent}% of its plan's limit at ${at}.`;
  // The issue is public: it carries neither the usage nor the limit.
  const body =
    telling.threshold === 'refuse'
      ? `${passed} The API refuses to create new groups while it stays there. Existing groups keep syncing.`
      : passed;
  return {
    title: `Database usage on ${environment} passed ${percent}% of the plan's limit`,
    body,
    text: `${body}\nUsage: ${telling.usageBytes} bytes of ${planBytes} bytes.`,
  };
}

/** Why each of these failed, on one line for the log. */
export const reasons = (failures: readonly unknown[]) =>
  failures.map(String).join('; ');

/**
 * What a way of telling rejects with when its try ended and nobody knows whether the
 * owner was told: the request was sent and no answer came. The try's record stays, so
 * the way is tried again 600,000 ms after this try began, not at the next measurement
 * (SYNC-462.1).
 */
export class NoOutcome extends Error {}

/** Makes one try, and records its outcome. Rejects when the try, or the record, failed. */
async function tell(
  sql: Sql,
  usage: DatabaseUsage,
  notices: OwnerNotices,
  telling: Telling,
): Promise<void> {
  const { threshold, way, triedAtMs } = telling;
  const { title, body, text } = noticeOf(usage, telling);
  try {
    await (way === 'issue'
      ? notices.openIssue({ title, body })
      : notices.sendEmail!({ subject: title, text }));
  } catch (error) {
    // After a try that failed, the next measurement tries this way again. Only this
    // try's own record goes: a later one may have begun since. When this cannot be
    // written, the try counts as one with no outcome. After a try with no outcome the
    // record stays: the statement decides, so that both run the same code.
    const failed = !(error instanceof NoOutcome);
    await sql`
      DELETE FROM usage_tellings
      WHERE threshold = ${threshold} AND way = ${way}
        AND tried_at_ms = ${triedAtMs}::bigint AND NOT told
        AND ${failed}::boolean`.catch(() => undefined);
    throw error;
  }
  await sql`
    UPDATE usage_tellings SET told = true
    WHERE threshold = ${threshold} AND way = ${way}
      AND tried_at_ms = ${triedAtMs}::bigint`;
}

/**
 * Tells the owner what a measurement took on, each way on its own, and records each
 * outcome. Resolves once every try has ended, and rejects then when one of them failed or
 * its outcome could not be recorded.
 */
export async function tellOwner(
  sql: Sql,
  usage: DatabaseUsage,
  notices: OwnerNotices,
  tellings: readonly Telling[],
): Promise<void> {
  const outcomes = await Promise.allSettled(
    tellings.map((telling) => tell(sql, usage, notices, telling)),
  );
  const failures = outcomes.flatMap((outcome) =>
    outcome.status === 'rejected' ? [outcome.reason as unknown] : [],
  );
  if (failures.length > 0) {
    throw new AggregateError(
      failures,
      `The owner was not told of a threshold the database's usage passed, or that was not recorded: ${reasons(failures)}`,
    );
  }
}

/**
 * The measurement of one request that would create a new group (SYNC-461.1): whether the
 * API refuses to create it, and what telling the owner the request leaves behind.
 */
export function newGroupMeasurement(bindings: UsageBindings, now: number) {
  const usage = usableUsage(bindings.configuration);
  let tellings: Telling[] = [];
  return {
    /**
     * Measures on the transaction that would create the group, before it does, and
     * resolves with whether the API creates no new group: the usage has reached the
     * refusal threshold, or the API has no usable usage configuration.
     */
    refuses: async (transaction: TransactionSql): Promise<boolean> => {
      if (!usage) return true;
      const measured = await measureUsage(
        transaction,
        usage,
        waysOf(bindings.notices),
        now,
      );
      tellings = measured.tellings;
      return measured.refusing;
    },
    /**
     * Once the transaction has committed: starts telling the owner what the measurement
     * took on, and leaves it to go on after the answer (SYNC-462.1).
     */
    tellAfterAnswer: (sql: Sql): void => {
      if (!usage || tellings.length === 0) return;
      bindings.afterAnswer(
        tellOwner(sql, usage, bindings.notices, tellings).catch(
          (error: unknown) => {
            // The request is answered the same. The record says which way to try again.
            console.error(reasons([error]));
          },
        ),
      );
    },
  };
}

/**
 * Measures the usage and tells the owner, for the Cron trigger (SYNC-464.1). Resolves
 * once every try has ended; rejects, after all of that, when there is no usable usage
 * configuration, the usage cannot be measured, a record cannot be written, or a way of
 * telling failed.
 */
export async function measureAndTell(
  sql: Sql,
  configuration: unknown,
  notices: OwnerNotices,
  now: number,
): Promise<void> {
  const usage = usableUsage(configuration);
  if (!usage) {
    throw new Error(
      'The usage was not measured: the API has no usable usage configuration, which the entry files read from DATABASE_USAGE',
    );
  }
  const measured = await measureUsage(sql, usage, waysOf(notices), now);
  const failures: unknown[] = [];
  if ('unrecorded' in measured) failures.push(measured.unrecorded);
  await tellOwner(sql, usage, notices, measured.tellings).catch(
    (error: unknown) => failures.push(error),
  );
  if (failures.length > 0) {
    throw new AggregateError(
      failures,
      `The database's usage was measured, and not all of it was recorded and told: ${reasons(failures)}`,
    );
  }
}
