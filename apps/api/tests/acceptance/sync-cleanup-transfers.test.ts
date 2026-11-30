import { T, databaseContents, registered, setTime } from './sharing-api';
import { bothInBrisbane } from './sharing-invites-api';
import {
  HOUR,
  NO_TRANSFER,
  TRANSFER,
  askFor,
  chunksStored,
  expectFinished,
  expectStored,
  expectTransferRefused,
  expectWaiting,
  finish,
  finishOf,
  timesIdStored,
  transferOf,
  unknownId,
  uploadAll,
  uploadChunk,
} from './sharing-transfers-api';
import { replacedOn } from './sharing-takeover-api';
import { BRISBANE, eventsPath, useSyncApi } from './sync-api';
import { THIRTY_DAYS, cleanUpAt } from './sync-cleanup-api';

// What the cleanup does with transfers (ADR-0048): it deletes one that expired unused,
// the record of one that was finished more than 30 days before, and the record of each
// "no such transfer" once it is an hour old. Casey's phone is the old one here.

useSyncApi();

/** Brisbane with Taylor's and Casey's phones, the complete transfer of Casey's phone, and a new phone. */
async function caseyUploaded() {
  const [taylor, casey] = await bothInBrisbane();
  const moving = transferOf(casey);
  await uploadAll(moving);
  return { taylor, casey, moving, fresh: await registered() };
}

/** The same once the new phone has finished the transfer, at T. */
async function caseyMoved() {
  const world = await caseyUploaded();
  const finishing = finishOf(world.moving);
  expectFinished(
    await finish(world.fresh, world.moving.id, finishing),
    finishing,
    [[1]],
  );
  return { ...world, finishing };
}

describe('SYNC-321.1', () => {
  test('[SYNC-321.1] deletes a transfer nobody used once it has expired, with its chunks, and not a millisecond before', async () => {
    const { fresh, moving } = await caseyUploaded();

    await cleanUpAt(T + HOUR - 1);

    expect(await chunksStored(moving)).toBe(2);
    expect(await timesIdStored(moving.id)).toBeGreaterThan(0);
    expectWaiting(await askFor(fresh, moving.id), 2);

    await cleanUpAt(T + HOUR);

    expect(await chunksStored(moving)).toBe(0);
    expect(await timesIdStored(moving.id)).toBe(0);
  });

  test('[SYNC-321.1] deletes an expired transfer that lacks a chunk too', async () => {
    const [, casey] = await bothInBrisbane();
    const moving = transferOf(casey);
    expectStored(await uploadChunk(moving, 0), 0, T + HOUR);
    expect(await chunksStored(moving)).toBe(1);

    await cleanUpAt(T + HOUR);

    expect(await chunksStored(moving)).toBe(0);
    expect(await timesIdStored(moving.id)).toBe(0);
  });

  test('[SYNC-321.1] has no transfer for a device that asks for one the cleanup deleted: it does not say that it expired', async () => {
    const { fresh, moving } = await caseyUploaded();
    await cleanUpAt(T + HOUR);
    setTime(T + HOUR);

    const answer = await askFor(fresh, moving.id);

    expectTransferRefused(answer, NO_TRANSFER);
  });
});

describe('SYNC-322.1', () => {
  test('[SYNC-322.1] keeps the record of a transfer finished 30 days before: the device that finished it is answered as the first time', async () => {
    const { fresh, moving, finishing } = await caseyMoved();

    await cleanUpAt(T + THIRTY_DAYS);

    setTime(T + THIRTY_DAYS);
    expectFinished(await finish(fresh, moving.id, finishing), finishing, [[1]]);
  });

  test('[SYNC-322.1] deletes the record of a transfer finished more than 30 days before, and keeps the record of the device it replaced', async () => {
    const { casey, fresh, moving, finishing } = await caseyMoved();
    expect(await timesIdStored(moving.id)).toBeGreaterThan(0);

    await cleanUpAt(T + THIRTY_DAYS + 1);

    setTime(T + THIRTY_DAYS + 1);
    expectTransferRefused(
      await finish(fresh, moving.id, finishing),
      NO_TRANSFER,
    );
    expect(await timesIdStored(moving.id)).toBe(0);
    expect(
      await replacedOn(casey, { path: `${eventsPath(BRISBANE)}?after=0` }),
    ).toBe(TRANSFER);
  });

  test('[SYNC-322.1] deletes the record of a "no such transfer" once it is an hour old, and not a millisecond before', async () => {
    const fresh = await registered();
    // A minute after the registration, so that the cleanups below delete nothing else between them.
    const asked = T + 60_000;
    setTime(asked);
    expectTransferRefused(await askFor(fresh, unknownId()), NO_TRANSFER);

    await cleanUpAt(asked + HOUR - 1);
    const kept = await databaseContents();
    await cleanUpAt(asked + HOUR);
    const left = await databaseContents();

    expect(left).not.toEqual(kept);
    for (const [table, rows] of Object.entries(left)) {
      expect(kept[table]).toEqual(expect.arrayContaining(rows));
    }
  });
});
