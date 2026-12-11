import type { ExecutionContext } from 'hono';
import { app } from './app';
import { cleanUp } from './cleanup';
import { connect, type Sql } from './database/connect';
import { ipHashFrom, notedRooms } from './workers-between';

// The Worker next to the database (ADR-0064): it runs the app, and so every request that
// asks the database something, and the daily cleanup. Only the Worker in front of it,
// workers-front.ts, reaches it, through a service binding; it has no address of its own.

/** The bindings in wrangler.database.jsonc. */
interface WorkersEnv {
  HYPERDRIVE: { connectionString: string };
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
        // The Worker in front reads the address where Cloudflare tells it, and has the
        // key (SHARING-41.1).
        ipHash: () => Promise.resolve(ipHashFrom(request)),
        rooms: noted.rooms,
      },
      context,
    );
    return noted.answer(response);
  },
  /**
   * What Cloudflare calls when the Worker's Cron trigger fires: runs the cleanup once on
   * this environment's database, at invocation time (SYNC-145.2). It resolves once the
   * cleanup has finished.
   */
  async scheduled(
    controller: { readonly cron: string; readonly scheduledTime: number },
    env: Pick<WorkersEnv, 'HYPERDRIVE'>,
    context: ExecutionContext,
  ): Promise<void> {
    void controller;
    void context;
    const sql = connect(env.HYPERDRIVE.connectionString);
    try {
      await cleanUp(sql, Date.now());
    } finally {
      await sql.end();
    }
  },
};
