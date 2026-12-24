import {
  T,
  registered,
  setTime,
  timesPublicKeyStored,
  timesStored,
  type Phone,
} from './sharing-api';
import {
  approvalOf,
  approve,
  askResult,
  bytesOf,
  caseyAsked,
  expectApproved,
  expectDecisionRefused,
  expectHandover,
  isMemberDevice,
  type Approval,
  type Asked,
} from './sharing-decisions-api';
import {
  CODE_A,
  NO_INVITE,
  card,
  expectInviteRefused,
  expectRequestAnswered,
  joinRequest,
  putInvite,
  sendRequest,
} from './sharing-invites-api';
import {
  DANA,
  boxFor,
  expectLeft,
  expectRotated,
  leave,
  removingDana,
  rotate,
  rotationNeeded,
} from './sharing-removal-api';
import {
  REPLACED,
  TAKEOVER,
  caseyAsksWithDanaIn,
  caseyForDana,
  expectTakenOver,
  takeOver,
} from './sharing-takeover-api';
import {
  BRISBANE,
  EMPTY_PAGE,
  NOT_A_MEMBER,
  TOKYO,
  addMember,
  callForHeaders,
  createGroup,
  download,
  event,
  eventsPath,
  expectCreated,
  expectGroupRefused,
  expectPage,
  expectUploaded,
  upload,
  useSyncApi,
} from './sync-api';
import {
  DAY,
  THIRTY_DAYS,
  cleanUpAt,
  expectDeleted,
  expectSnapshotNeeded,
  reach,
  store,
} from './sync-cleanup-api';
import {
  NO_SNAPSHOT,
  ask,
  chunksStored,
  expectSnapshotRefused,
  snapshotOf,
  uploadAll,
} from './sync-snapshot-api';

// The one kind of member device the cleanup takes out of its group (ADR-0049): a device
// that was approved, or approved to take over, and has not downloaded a page of the
// group's events 30 days after the API last recorded its progress. The cleanup does what
// the device's own request to leave does (ADR-0041).

useSyncApi();

/** Taylor's phone approves Casey's request at the API's time, with one event E, which gets `sequence`. */
async function approved(
  asked: Asked,
  changes: Partial<Approval> = {},
  sequence = 1,
): Promise<Approval> {
  const approval = approvalOf(asked.P, asked.S, changes);
  expectApproved(
    await approve(asked.taylor, BRISBANE, asked.casey, approval),
    asked.casey,
    approval,
    [sequence],
  );
  return approval;
}

/** The API's answer to `phone`'s download of Brisbane from cursor 0, with its headers. */
const downloading = (phone: Phone) =>
  callForHeaders(phone, { path: `${eventsPath(BRISBANE)}?after=0` });

describe('SYNC-152.1', () => {
  test('[SYNC-152.1] takes a device that was approved out of its group once its progress is more than 30 days old, not a millisecond before', async () => {
    const asked = await caseyAsked();
    const { taylor, casey } = asked;
    const approval = await approved(asked);

    await cleanUpAt(T + THIRTY_DAYS);

    expect(await isMemberDevice(BRISBANE, casey)).toBe(true);
    expectHandover(await askResult(casey, CODE_A), BRISBANE, taylor, approval);

    await cleanUpAt(T + THIRTY_DAYS + 1);
    setTime(T + THIRTY_DAYS + 1);

    expect(await isMemberDevice(BRISBANE, casey)).toBe(false);
    expect(await timesStored(bytesOf(approval.box))).toBe(0);
    expect(await timesStored(bytesOf(approval.senderKey))).toBe(0);
    const refused = await downloading(casey);
    expect(refused.status).toBe(403);
    expect(refused.body).toEqual(NOT_A_MEMBER);
    expect(refused.headers.get(REPLACED)).toBeNull();
    expectDecisionRefused(await askResult(casey, CODE_A), NO_INVITE);
    expect(await upload(taylor, BRISBANE, [event()])).toEqual({
      status: 409,
      body: rotationNeeded(taylor),
    });
  });

  test('[SYNC-152.1] [SHARING-260.2] keeps nothing of the device it takes out: the snapshot and the boxes for it go, and the other devices keep theirs', async () => {
    const asked = await caseyAsked();
    const { taylor, casey } = asked;
    await addMember(BRISBANE, await registered(DANA));
    await approved(asked);
    setTime(T + 10 * DAY);
    const S2 = snapshotOf(taylor, casey, { sequence: 1 });
    await uploadAll(BRISBANE, S2);
    const rotation = removingDana(taylor, casey);
    expectRotated(await rotate(taylor, BRISBANE, rotation), rotation, [2]);

    await cleanUpAt(T + THIRTY_DAYS + 1);

    expect(await isMemberDevice(BRISBANE, casey)).toBe(false);
    expect(await chunksStored(S2)).toBe(0);
    expect(await timesStored(bytesOf(boxFor(rotation, casey)))).toBe(0);
    expect(await timesStored(bytesOf(boxFor(rotation, taylor)))).toBe(1);
  });

  test('[SYNC-152.1] counts the 30 days from a later download that was told it needs a snapshot, and not from a later question for a snapshot', async () => {
    const asked = await caseyAsked({ events: 1 });
    const { taylor, casey } = asked;
    const approval = await approved(asked, { cursor: 1 }, 2);
    // Both devices have the first event, so a cleanup clears the group to 1.
    await reach(taylor, 2);
    await cleanUpAt();
    setTime(T + 20 * DAY);
    expectSnapshotNeeded(await download(casey, BRISBANE, 0));

    await cleanUpAt(T + THIRTY_DAYS + 1);
    expectHandover(await askResult(casey, CODE_A), BRISBANE, taylor, approval);
    // That cleanup deleted S. Asking for a snapshot marks the device as waiting for
    // one, and does not count as progress.
    setTime(T + 40 * DAY);
    expectSnapshotRefused(await ask(casey, BRISBANE), NO_SNAPSHOT);
    await cleanUpAt(T + 50 * DAY);
    expectHandover(await askResult(casey, CODE_A), BRISBANE, taylor, approval);
    await cleanUpAt(T + 50 * DAY + 1);

    expectGroupRefused(await download(casey, BRISBANE, 0), NOT_A_MEMBER);
    expect(await isMemberDevice(BRISBANE, casey)).toBe(false);
  });

  test('[SYNC-152.1] leaves a device that was approved and has downloaded a page a member device after a year, and the group with no need of a rotation', async () => {
    const asked = await caseyAsked();
    const { taylor, casey } = asked;
    await approved(asked);
    await reach(casey, 0);

    await cleanUpAt(T + 365 * DAY);
    setTime(T + 365 * DAY);

    expectPage(await download(casey, BRISBANE, 1), EMPTY_PAGE);
    const next = [event()];
    expectUploaded(await upload(taylor, BRISBANE, next), next, [2]);
  });

  test('[SYNC-152.1] leaves a device that has downloaded a page a member device when it takes out another one, which was approved and has not', async () => {
    const asked = await caseyAsked();
    const { taylor, casey } = asked;
    await approved(asked);
    await reach(casey, 0);
    const dana = await registered(DANA);
    const P = joinRequest();
    expectRequestAnswered(await sendRequest(dana, CODE_A, P), CODE_A);
    const S = snapshotOf(taylor, dana, { sequence: 1 });
    await uploadAll(BRISBANE, S);
    const approval = approvalOf(P, S, { cursor: 1 });
    expectApproved(
      await approve(taylor, BRISBANE, dana, approval),
      dana,
      approval,
      [2],
    );

    await cleanUpAt(T + THIRTY_DAYS + 1);

    expect(await isMemberDevice(BRISBANE, dana)).toBe(false);
    expect(await isMemberDevice(BRISBANE, casey)).toBe(true);
  });

  test('[SYNC-152.1] takes out a device that was approved to take over, without saying that it was replaced, and still says so to the device it replaced', async () => {
    const world = await caseyAsksWithDanaIn();
    const { taylor, casey, dana } = world;
    const takeover = caseyForDana(world);
    expectTakenOver(
      await takeOver(taylor, BRISBANE, casey, takeover),
      casey,
      takeover,
      [1],
    );

    await cleanUpAt(T + THIRTY_DAYS + 1);
    setTime(T + THIRTY_DAYS + 1);

    const taken = await downloading(casey);
    expect(taken.status).toBe(403);
    expect(taken.body).toEqual(NOT_A_MEMBER);
    expect(taken.headers.get(REPLACED)).toBeNull();
    const replaced = await downloading(dana);
    expect(replaced.status).toBe(403);
    expect(replaced.body).toEqual(NOT_A_MEMBER);
    expect(replaced.headers.get(REPLACED)).toBe(TAKEOVER);
  });

  test('[SYNC-152.1] deletes the group when the device it takes out was its last member device, and keeps its invite codes used', async () => {
    const asked = await caseyAsked();
    const { taylor } = asked;
    const approval = await approved(asked);
    expectLeft(await leave(taylor, BRISBANE), taylor);

    await cleanUpAt(T + THIRTY_DAYS + 1);
    setTime(T + THIRTY_DAYS + 1);

    await expectDeleted(...approval.events);
    expect(await timesStored(bytesOf(approval.box))).toBe(0);
    const other = await registered();
    expectCreated(await createGroup(other, BRISBANE), BRISBANE);
    const first = [event()];
    expectUploaded(await upload(other, BRISBANE, first), first, [1]);
    expectInviteRefused(
      await putInvite(other, BRISBANE, CODE_A, card()),
      NO_INVITE,
    );
  });

  test('[SYNC-152.1] no longer counts the progress of the device it takes out when it clears the events of that same run', async () => {
    const asked = await caseyAsked();
    const { taylor } = asked;
    const approval = await approved(asked);
    setTime(T + 10 * DAY);
    const [F] = await store(taylor, 1, 2);
    await reach(taylor, 2);

    await cleanUpAt(T + THIRTY_DAYS + 1);

    await expectDeleted(...approval.events, F);
  });

  test('[SYNC-152.1] leaves the device its identity and its other groups', async () => {
    const asked = await caseyAsked();
    const { casey } = asked;
    expectCreated(await createGroup(casey, TOKYO), TOKYO);
    await approved(asked);

    await cleanUpAt(T + THIRTY_DAYS + 1);
    setTime(T + THIRTY_DAYS + 1);

    expect(await isMemberDevice(BRISBANE, casey)).toBe(false);
    expect(await timesPublicKeyStored(casey)).toBe(1);
    expectPage(await download(casey, TOKYO, 0), EMPTY_PAGE);
  });
});
