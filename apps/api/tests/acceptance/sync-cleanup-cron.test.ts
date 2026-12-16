import worker from '../../src/workers';
import { ROOMY_USAGE, databaseUrl, setTime } from './sharing-api';
import { bothInBrisbane } from './sharing-invites-api';
import {
  BRISBANE,
  download,
  expectPage,
  relayed,
  useSyncApi,
} from './sync-api';
import {
  DAY,
  expectDeleted,
  expectKept,
  expectSnapshotNeeded,
  store,
} from './sync-cleanup-api';

// What starts the cleanup (ADR-0033): on Workers, Cloudflare calls the entry file's
// `scheduled` handler when the Worker's Cron trigger fires. The test calls it the same
// way, on Node, with the test's database in place of the environment's Hyperdrive. The
// handler takes the API's time from the clock, so the events here are as old as they are
// by the clock of the machine the test runs on. The time Cloudflare scheduled the trigger
// for is not that time: here it is two days old, as if the trigger had come late.

useSyncApi();

/** The Worker's bindings on this database. */
function bindingsOn(connectionString: string): {
  HYPERDRIVE: { connectionString: string };
} {
  const bindings = {
    HYPERDRIVE: { connectionString },
    DATABASE_USAGE: ROOMY_USAGE,
  };
  return bindings;
}

/** Where no PostgreSQL answers. */
const NO_DATABASE = 'postgres://postgres:postgres@127.0.0.1:1/postgres';

describe('SYNC-145.2', () => {
  test('[SYNC-145.2] runs the cleanup once, on the database of its environment and at the time it is then, not the time the trigger was scheduled for, has finished it when the call ends, and ends with an error when it cannot', async () => {
    // Casey's phone is a member device too, and has never downloaded (SYNC-171.1).
    const [taylor] = await bothInBrisbane();
    const today = Date.now();
    setTime(today - 31 * DAY);
    const [a] = await store(taylor, 1);
    setTime(today - 29 * DAY);
    const [b] = await store(taylor, 1, 2);
    const waitedFor: Promise<unknown>[] = [];
    /** Cloudflare calls the handler with the trigger, the Worker's bindings and a context. */
    const cronFires = (connectionString: string) =>
      worker.scheduled(
        { cron: '0 19 * * *', scheduledTime: today - 2 * DAY },
        // With a usage configuration no test database comes near, so that the
        // measurement after the cleanup tells nobody (SYNC-464.1).
        bindingsOn(connectionString),
        {
          waitUntil: (promise: Promise<unknown>) => {
            waitedFor.push(promise);
          },
          passThroughOnException: () => {},
          props: {},
        },
      );

    await cronFires(databaseUrl());

    // Before whatever the handler handed to `waitUntil`: the call itself is the cleanup.
    // By the scheduled time A was received 29 days before, and would stay.
    await expectDeleted(a);
    await expectKept(b);
    await Promise.all(waitedFor);
    setTime(Date.now());
    expectSnapshotNeeded(await download(taylor, BRISBANE, 0));
    expectPage(await download(taylor, BRISBANE, 1), {
      events: [relayed(b, { sequence: 2, by: taylor, at: today - 29 * DAY })],
      more: false,
    });

    // A run that could not clean up shows as a failed run.
    await expect(cronFires(NO_DATABASE)).rejects.toThrow();
  });
});
