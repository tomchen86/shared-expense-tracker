import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { runMigrations } from '../src/database/migrate';
import { migrations } from '../src/migrations';
import { runCommand, startCommand } from './support/command';
import { useTestDatabase } from './support/database';

// The check itself needs the owner's Cloudflare login (rule 9 in AGENTS.md). These run
// the same steps on Wrangler's local runtime, so that a failure there means Hyperdrive.
const COMMAND_TIMEOUT_MS = 120_000;

const database = useTestDatabase();

const check = (databaseUrl: string) =>
  runCommand('tsx', ['tests/hyperdrive/check.ts', 'local'], {
    DATABASE_URL: databaseUrl,
  });

test(
  'the Hyperdrive check passes on a PostgreSQL that works',
  async () => {
    await expect(check(database.url)).resolves.toBe(0);
    await expect(
      database.sql`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`,
    ).resolves.toEqual([]);
  },
  COMMAND_TIMEOUT_MS,
);

test(
  "the Hyperdrive check sends the event API's requests where the API's tables are, and leaves no row of its own",
  async () => {
    await runMigrations(database.sql, migrations);
    const child = startCommand('tsx', ['tests/hyperdrive/check.ts', 'local'], {
      DATABASE_URL: database.url,
    });
    let output = '';
    for (const stream of [child.stdout, child.stderr]) {
      stream.on('data', (chunk: Buffer) => {
        output += chunk.toString();
      });
    }

    const code = await new Promise((resolve) => child.once('exit', resolve));

    expect(output).toContain(
      'ok    one event that both phones upload together is stored once\n',
    );
    expect(output).toContain(
      'ok    remove the phones and the group the check made\n',
    );
    expect(output).not.toContain('skip  ');
    expect(code).toBe(0);
    // The API's tables, each as empty as the migrations made it.
    const tables = await database.sql<{ tablename: string }[]>`
      SELECT tablename FROM pg_tables
      WHERE schemaname = 'public' AND tablename <> '_migrations'
      ORDER BY tablename`;
    expect(tables.map(({ tablename }) => tablename)).toEqual([
      'accounts',
      'device_registrations',
      'device_requests',
      'devices',
      'group_creations',
      'group_events',
      'group_invites',
      'group_key_boxes',
      'group_members',
      'group_replaced_devices',
      'group_snapshots',
      'group_transferred_devices',
      'groups',
      'invite_handovers',
      'invite_join_requests',
      'live_transfer_digests',
      'live_transfer_events',
      'live_transfer_groups',
      'live_transfers',
      'push_tickets',
      'push_tokens',
      'snapshot_chunks',
      'usage_crossings',
      'usage_tellings',
    ]);
    for (const { tablename } of tables) {
      await expect(
        database.sql`SELECT 1 FROM ${database.sql(tablename)} LIMIT 1`,
      ).resolves.toEqual([]);
    }
  },
  COMMAND_TIMEOUT_MS,
);

test(
  'the Hyperdrive check fails when the Worker cannot use its database',
  async () => {
    const missing = new URL(database.url);
    missing.pathname += '_missing';
    await expect(check(missing.href)).resolves.toBe(1);
  },
  COMMAND_TIMEOUT_MS,
);

test('the Hyperdrive check runs only where it is told to', async () => {
  await expect(
    runCommand('tsx', ['tests/hyperdrive/check.ts', 'somewhere'], {}),
  ).resolves.toBe(2);
});

describe('interrupted', () => {
  // The check keeps Wrangler's state in the temporary directory, so one of its own shows
  // what this check left there. Under /tmp, because tsx listens on a socket in it, and a
  // socket's path is short.
  let temporary: string;
  beforeEach(() => {
    temporary = mkdtempSync('/tmp/api-check-');
  });
  afterEach(() => {
    rmSync(temporary, { recursive: true, force: true });
  });

  function startCheck() {
    const child = startCommand('tsx', ['tests/hyperdrive/check.ts', 'local'], {
      DATABASE_URL: database.url,
      TMPDIR: temporary,
    });
    let output = '';
    let read = () => {};
    for (const stream of [child.stdout, child.stderr]) {
      stream.on('data', (chunk: Buffer) => {
        output += chunk.toString();
        read();
      });
    }
    const code = new Promise<number | null>((resolve) =>
      child.once('exit', resolve),
    );
    return {
      code,
      output: () => output,
      /** Resolves once the check has printed `text`. */
      printed: (text: string) =>
        new Promise<void>((resolve, reject) => {
          read = () => output.includes(text) && resolve();
          read();
          void code.then(() =>
            reject(new Error(`The check ended first:\n${output}`)),
          );
        }),
      // As the terminal's Ctrl-C does: to the check's process group, which Wrangler's is not.
      interrupt: () => process.kill(-child.pid!, 'SIGINT'),
      /** As a closed terminal, or a `| tee` that ended first: whatever it prints next fails. */
      closeOutput: () => {
        child.stdout.destroy();
        child.stderr.destroy();
      },
    };
  }

  /** Runs `during` while the check waits in its write, which goes on once `during` ends. */
  const whileItsWriteWaits = (
    check: ReturnType<typeof startCheck>,
    during: () => void | Promise<void>,
  ) =>
    database.sql.begin(async (transaction) => {
      // Nothing creates a table while this is held.
      await transaction`LOCK TABLE pg_class IN SHARE ROW EXCLUSIVE MODE`;
      // Only a client's session is the check's. Autovacuum waits here as well when it
      // analyzes pg_database from this database, which it does the more often, the more
      // databases the tests make and drop. Asked outside this transaction: inside one,
      // pg_stat_activity stays as it was when first read, without the sessions that
      // connect later, and the check's connects after autovacuum started to wait.
      const waiting = () => database.sql`
        SELECT 1 FROM pg_locks JOIN pg_stat_activity USING (pid)
        WHERE relation = 'pg_class'::regclass AND NOT granted
          AND backend_type = 'client backend'
          AND database = (
            SELECT oid FROM pg_database WHERE datname = current_database()
          )`;
      while ((await waiting()).length === 0) {
        await Promise.race([
          new Promise((resolve) => setTimeout(resolve, 50)),
          check.code.then(() => {
            throw new Error(`The check ended first:\n${check.output()}`);
          }),
        ]);
      }
      await during();
    });

  const leftBehind = () =>
    readdirSync(temporary).filter((name) =>
      name.startsWith('api-hyperdrive-check-'),
    );

  test(
    'a Hyperdrive check interrupted between its write and its end drops its table and stops Wrangler',
    async () => {
      const check = startCheck();
      await whileItsWriteWaits(check, async () => {
        check.interrupt();
        await check.printed('SIGINT: stopping after the request in flight');
      });

      await expect(check.code).resolves.toBe(130);
      expect(check.output()).toContain('ok    write\n');
      expect(check.output()).toContain(
        'FAIL  read back: The check was interrupted\n',
      );
      expect(check.output()).toContain('ok    drop the table the check made\n');
      await expect(
        database.sql`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`,
      ).resolves.toEqual([]);
      expect(leftBehind()).toEqual([]);
    },
    COMMAND_TIMEOUT_MS,
  );

  test(
    'a Hyperdrive check whose output closes still runs to its end',
    async () => {
      const check = startCheck();
      await whileItsWriteWaits(check, check.closeOutput);

      await expect(check.code).resolves.toBe(0);
      await expect(
        database.sql`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`,
      ).resolves.toEqual([]);
      expect(leftBehind()).toEqual([]);
    },
    COMMAND_TIMEOUT_MS,
  );

  test(
    'a Hyperdrive check interrupted while Wrangler starts stops it',
    async () => {
      const check = startCheck();
      await check.printed('Hyperdrive check on local');
      check.interrupt();

      await expect(check.code).resolves.toBe(130);
      expect(check.output()).toContain('wrangler was interrupted');
      expect(check.output()).not.toContain('ok    ');
      expect(leftBehind()).toEqual([]);
    },
    COMMAND_TIMEOUT_MS,
  );
});
