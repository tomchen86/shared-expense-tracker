import { T, registered, setTime, type Phone } from './sharing-api';
import { bothInBrisbane } from './sharing-invites-api';
import { expectLeft, leave } from './sharing-removal-api';
import {
  HOUR,
  NO_TRANSFER,
  TEN_MINUTES,
  TRANSFER,
  approve,
  brisbane,
  expectApproved,
  expectFinished,
  expectOpened,
  expectTransferRefused,
  finish,
  finishOf,
  newId,
  open,
  timesIdStored,
  type TransferGroup,
} from './sharing-transfers-api';
import { replacedOn } from './sharing-takeover-api';
import {
  BRISBANE,
  TOKYO,
  createGroup,
  eventsPath,
  expectCreated,
  useSyncApi,
} from './sync-api';
import {
  THIRTY_DAYS,
  cleanUpAt,
  expectDeleted,
  expectKept,
} from './sync-cleanup-api';

// What the cleanup does with transfers (ADR-0051): it deletes one that expired before it
// was finished, and the record of a finished one once the phone that finished it is in
// none of its groups. Casey's phone is the old one here.

useSyncApi();

/** Brisbane with Taylor's and Casey's phones, and a new phone that opened a transfer at T. */
async function freshOpenedAtT() {
  const [taylor, casey] = await bothInBrisbane();
  const fresh = await registered();
  const id = newId();
  expectOpened(await open(fresh, id), T);
  return { taylor, casey, fresh, id };
}

/** The new phone opened a transfer at T, and Casey's phone approved it at `approvedAt`, naming `groups`. */
async function caseyApproved(
  approvedAt: number,
  groups: TransferGroup[] = [brisbane()],
  before: (casey: Phone) => Promise<void> = async () => undefined,
) {
  const world = await freshOpenedAtT();
  await before(world.casey);
  setTime(approvedAt);
  expectApproved(await approve(world.casey, world.id, groups), approvedAt);
  return world;
}

/** The same once the new phone has finished it at T with one event for each group. */
async function caseyMoved(
  groups: TransferGroup[] = [brisbane()],
  before?: (casey: Phone) => Promise<void>,
) {
  const world = await caseyApproved(T, groups, before);
  const finishing = finishOf(...groups.map(({ groupId }) => groupId));
  expectFinished(
    await finish(world.fresh, world.id, finishing),
    finishing,
    groups.map(() => [1]),
  );
  return { ...world, finishing };
}

describe('SYNC-321.2', () => {
  test('[SYNC-321.2] deletes a transfer nobody approved once its ten minutes are over, and not a millisecond before', async () => {
    const { fresh, id } = await freshOpenedAtT();

    await cleanUpAt(T + TEN_MINUTES - 1);

    expect(await timesIdStored(id)).toBeGreaterThan(0);
    expectOpened(await open(fresh, id), T);

    await cleanUpAt(T + TEN_MINUTES);

    expect(await timesIdStored(id)).toBe(0);
  });

  test('[SYNC-321.2] deletes an approved transfer with its approval an hour after the approval, and not a millisecond before', async () => {
    const { casey, id } = await caseyApproved(T + 500);

    await cleanUpAt(T + 500 + HOUR - 1);

    expect(await timesIdStored(id)).toBeGreaterThan(0);
    expectApproved(await approve(casey, id), T + 500);

    await cleanUpAt(T + 500 + HOUR);

    expect(await timesIdStored(id)).toBe(0);
  });

  test('[SYNC-321.2] has no transfer for the phone that opened one the cleanup deleted: it does not say that it expired', async () => {
    const { fresh, id } = await caseyApproved(T + 500);
    await cleanUpAt(T + 500 + HOUR);
    setTime(T + 500 + HOUR);

    const answer = await finish(fresh, id, finishOf());

    expectTransferRefused(answer, NO_TRANSFER);
  });
});

describe('SYNC-322.2', () => {
  test('[SYNC-322.2] keeps the record of a finished transfer however long ago: the phone that finished it is answered as the first time, after the cleanup deleted the event it stored', async () => {
    const { fresh, id, finishing } = await caseyMoved();
    await expectKept(...finishing.groups[0].events);

    await cleanUpAt(T + THIRTY_DAYS + 1);

    // The event the transfer stored is gone: it was received more than 30 days before.
    await expectDeleted(...finishing.groups[0].events);
    setTime(T + THIRTY_DAYS + 1);
    expectFinished(await finish(fresh, id, finishing), finishing, [[1]]);
  });

  test('[SYNC-322.2] deletes the record of a finished transfer once the phone that finished it has left its group, and keeps the record of the phone it replaced', async () => {
    const { casey, fresh, id, finishing } = await caseyMoved();
    expectLeft(await leave(fresh, BRISBANE), fresh);
    expect(await timesIdStored(id)).toBeGreaterThan(0);

    await cleanUpAt(T + 60_000);

    setTime(T + 60_000);
    expectTransferRefused(await finish(fresh, id, finishing), NO_TRANSFER);
    expect(await timesIdStored(id)).toBe(0);
    expect(
      await replacedOn(casey, { path: `${eventsPath(BRISBANE)}?after=0` }),
    ).toBe(TRANSFER);
  });

  test('[SYNC-322.2] keeps the record while the phone that finished the transfer is still in one of its groups', async () => {
    const { fresh, id, finishing } = await caseyMoved(
      [brisbane(), { groupId: TOKYO, epoch: 1, cursor: 0 }],
      async (casey) => {
        expectCreated(await createGroup(casey, TOKYO), TOKYO);
      },
    );
    expectLeft(await leave(fresh, BRISBANE), fresh);

    await cleanUpAt(T + 60_000);

    setTime(T + 60_000);
    expectFinished(await finish(fresh, id, finishing), finishing, [[1], [1]]);
  });
});
