import type { ExecutionContext } from 'hono';
import { app } from './app';
import { cleanUp } from './cleanup';
import { connect, type Sql } from './database/connect';
import { checkPushReceipts } from './sharing/push';
import { measureAndTell, reasons } from './sync/database-usage';
import { ipHashFrom, notedRooms } from './workers-between';
import { ownerNoticesOf, type NoticeBindings } from './workers-notices';

// The Worker next to the database (ADR-0064): it runs the app, and so every request that
// asks the database something, the daily cleanup, and the measuring of the database's
// usage (ADR-0065). Only the Worker in front of it, workers-front.ts, reaches it, through
// a service binding; it has no address of its own.

/** The bindings in wrangler.database.jsonc. */
interface WorkersEnv extends NoticeBindings {
  HYPERDRIVE: { connectionString: string };
  /**
   * The usage configuration (SYNC-461.1): `environment`, `planBytes`, `tellAtPercent`
   * and `refuseAtPercent`. Without a usable one the API creates no new group.
   */
  DATABASE_USAGE?: unknown;
  EXPO_ACCESS_TOKEN?: string;
}

export default {
  async fetch(request: Request, env: WorkersEnv, context: ExecutionContext) {
    // Routes that use Hyperdrive share one client for this request, which Hyperdrive
    // cleans up when it ends.
    let sql: Sql | undefined;
    // The rooms are in the Worker in front, which does what this answer says of them.
    const noted = notedRooms();
    const response = await app.fetch(
      request,
      {
        // The Worker in front answers the routes of an invite link itself.
        appLinks: {},
        get sql() {
          return (sql ??= connect(env.HYPERDRIVE.connectionString));
        },
        now: Date.now,
        expoAccessToken: env.EXPO_ACCESS_TOKEN,
        // The Worker in front reads the address where Cloudflare tells it, and has the
        // key (SHARING-41.1).
        ipHash: () => Promise.resolve(ipHashFrom(request)),
        rooms: noted.rooms,
        usage: {
          configuration: env.DATABASE_USAGE,
          notices: ownerNoticesOf(env),
          // The answer does not wait for the owner to be told: Cloudflare keeps the
          // Worker going until that is done (SYNC-466.1).
          afterAnswer: (work) => context.waitUntil(work),
        },
      },
      context,
    );
    return noted.answer(response);
  },
  /**
   * What Cloudflare calls when the Worker's Cron trigger fires: runs the cleanup once on
   * this environment's database, at invocation time (SYNC-145.2), then measures the
   * database's usage and tells the owner of a threshold it passed, whether or not the
   * cleanup succeeded: at the plan's limit its deletes fail, and the measurement, which
   * only reads, does not (SYNC-464.1). It resolves once all of that has ended, and
   * rejects then when any of it failed, so that Cloudflare's log shows the failure.
   */
  async scheduled(
    controller: { readonly cron: string; readonly scheduledTime: number },
    env: WorkersEnv,
    context: ExecutionContext,
  ): Promise<void> {
    void controller;
    void context;
    const sql = connect(env.HYPERDRIVE.connectionString);
    const failures: unknown[] = [];
    const noted = (failure: unknown) => failures.push(failure);
    try {
      await cleanUp(sql, Date.now()).catch(noted);
      await measureAndTell(
        sql,
        env.DATABASE_USAGE,
        ownerNoticesOf(env),
        Date.now(),
      ).catch(noted);
      await checkPushReceipts(sql, env.EXPO_ACCESS_TOKEN, Date.now()).catch(
        () => noted(new Error('Could not check push receipts')),
      );
    } finally {
      await sql.end();
    }
    if (failures.length > 0) {
      throw new AggregateError(
        failures,
        `The Cron trigger did not do all it does: ${reasons(failures)}`,
      );
    }
  },
};
