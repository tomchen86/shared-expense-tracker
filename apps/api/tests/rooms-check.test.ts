import { runMigrations } from '../src/database/migrate';
import { migrations } from '../src/migrations';
import { startCommand } from './support/command';
import { useTestDatabase } from './support/database';

// The acceptance tests connect to the Node room. This runs the rooms' scenarios, a
// transfer's and a group's, against the Durable Object in Wrangler's local runtime, as
// `pnpm --filter api check:rooms local` does (ADR-0050, ADR-0052).
const COMMAND_TIMEOUT_MS = 180_000;

const database = useTestDatabase();

test(
  "the rooms check passes on the checkout's Worker, and leaves no row of its own",
  async () => {
    await runMigrations(database.sql, migrations);
    const child = startCommand('tsx', ['tests/rooms/check.ts', 'local'], {
      DATABASE_URL: database.url,
    });
    let output = '';
    for (const stream of [child.stdout, child.stderr]) {
      stream.on('data', (chunk: Buffer) => {
        output += chunk.toString();
      });
    }

    const code = await new Promise((resolve) => child.once('exit', resolve));

    expect(output).toContain('ok    both sides connect');
    expect(output).toContain(
      "ok    an upgrade that names a room's kind, seat or side in headers of its own is refused as one with none\n",
    );
    expect(output).toContain('ok    the largest transfer: 256 chunks');
    // Timed, and held to no limit on this machine (ADR-0064).
    expect(output).toMatch(
      /ok {4}a sync download is answered in \d+ ms \(the median of \d+(, \d+){4}\); no limit holds on this machine; cf-placement: none\n/,
    );
    expect(output).toContain(
      'ok    an upgrade the API takes is answered where it arrived, by no placed Worker (cf-placement: none)\n',
    );
    expect(output).toContain(
      "ok    a member device connects to the group's room",
    );
    expect(output).toContain(
      'ok    the last member device leaves, which deletes the group and closes its connection\n',
    );
    expect(output).toContain(
      'ok    remove the phones, the transfer and the group the check made\n',
    );
    expect(output).not.toContain('FAIL  ');
    expect(code).toBe(0);
    for (const table of [
      'devices',
      'device_requests',
      'live_transfers',
      'groups',
      'group_invites',
      'invite_join_requests',
    ]) {
      await expect(
        database.sql`SELECT 1 FROM ${database.sql(table)} LIMIT 1`,
      ).resolves.toEqual([]);
    }
  },
  COMMAND_TIMEOUT_MS,
);

test('the rooms check names its targets when it is given none', async () => {
  const child = startCommand('tsx', ['tests/rooms/check.ts'], {});
  let output = '';
  child.stderr.on('data', (chunk: Buffer) => {
    output += chunk.toString();
  });

  expect(await new Promise((resolve) => child.once('exit', resolve))).toBe(2);
  expect(output).toContain('Usage: pnpm --filter api check:rooms');
});
