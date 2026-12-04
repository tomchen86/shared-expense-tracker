import {
  isEventsPageResponse,
  type EventsPageResponse,
} from '@shared-expense/domain/api';
import { randomBytes, randomUUID } from 'node:crypto';
import { cleanUp } from '../../src/cleanup';
import type { NodeServer } from '../../src/node';
import {
  CASEY,
  T,
  TAYLOR,
  now,
  registered,
  setTime,
  sql,
  type Answer,
  type Phone,
} from './sharing-api';
import {
  approvalOf,
  approve,
  expectApproved,
  isMemberDevice,
} from './sharing-decisions-api';
import {
  card,
  expectRequestAnswered,
  joinRequest,
  putInvite,
  sendRequest,
} from './sharing-invites-api';
import {
  BRISBANE,
  GROUP_FULL,
  GROUP_LIMIT,
  LARGEST,
  NOT_A_MEMBER,
  SMALLEST,
  aMinuteLater,
  addMember,
  callOn,
  createGroup,
  events,
  eventsPath,
  expectCreated,
  expectGroupRefused,
  expectUploaded,
  ownServer,
  upload,
  uploadOf,
  useSyncApi,
} from './sync-api';
import { DAY, THIRTY_DAYS, expectSnapshotNeeded } from './sync-cleanup-api';
import { snapshotOf, uploadAll } from './sync-snapshot-api';

// A cleanup that runs while phones upload and download (ADR-0033). Every phone sends to a
// server of its own, each with its own connections to the one database, as every request
// has on Workers: through one server the requests would wait for one another's
// connection and never meet the cleanup in the database.

useSyncApi();

/** Waits for all of them, so that nothing is on its way when a test ends, then fails with the first that failed. */
async function all<R>(promises: Promise<R>[]): Promise<R[]> {
  const settled = await Promise.allSettled(promises);
  return settled.map((each) => {
    if (each.status === 'rejected') throw each.reason;
    return each.value;
  });
}

describe('SYNC-140.1', () => {
  test('[SYNC-140.1] answers a download that meets a cleanup with a page that starts right after its cursor or with snapshot-needed, numbers the uploads on, and counts what it deletes once', async () => {
    const ROUNDS = 20;
    const DOWNLOADS_EACH = 12;
    const taylor = await registered(TAYLOR);
    expectCreated(await createGroup(taylor, BRISBANE), BRISBANE);
    const taylorsServer = await ownServer();
    const readers: { phone: Phone; server: NodeServer }[] = [];
    for (const deviceId of [CASEY, undefined, undefined]) {
      const phone = await registered(deviceId);
      await addMember(BRISBANE, phone);
      readers.push({ phone, server: await ownServer() });
    }
    const numbersFrom = (first: number, count: number) =>
      Array.from({ length: count }, (_, index) => first + index);
    const downloads: { cursor: number; answer: Answer }[] = [];
    let last = 0;

    for (let round = 0; round < ROUNDS; round += 1) {
      // A minute of its own, for the request limit of each phone.
      aMinuteLater();
      const before = last;
      const first = events(5, 50);
      expectUploaded(
        await callOn(taylorsServer, taylor, uploadOf(BRISBANE, first)),
        first,
        numbersFrom(before + 1, 5),
      );

      // Together: each of the three phones downloads twelve times in a row from cursors
      // that have events after them, one more upload goes in, and two cleanups, to which
      // every event so far is over 30 days old, start once the first download is
      // answered, a little later each round, so that their commit falls among the
      // downloads. Started with the downloads, a cleanup has committed before the first
      // of them is past the checks of its signature.
      const more = events(3, 50);
      const at = now() + 31 * DAY;
      const uploading = callOn(taylorsServer, taylor, uploadOf(BRISBANE, more));
      let answered!: () => void;
      const firstAnswer = new Promise<void>((resolve) => {
        answered = resolve;
      });
      const reading = readers.map(async ({ phone, server }) => {
        try {
          for (let sent = 0; sent < DOWNLOADS_EACH; sent += 1) {
            const cursor = sent % 3 === 2 ? before + 2 : before;
            const answer = await callOn(server, phone, {
              path: `${eventsPath(BRISBANE)}?after=${cursor}`,
            });
            downloads.push({ cursor, answer });
            answered();
          }
        } finally {
          // The cleanups never wait for a download that failed.
          answered();
        }
      });
      const cleaning = async () => {
        await firstAnswer;
        await new Promise((resolve) => setTimeout(resolve, round % 4));
        await cleanUp(sql(), at);
      };
      const [uploaded] = await all<unknown>([
        uploading,
        cleaning(),
        cleaning(),
        ...reading,
      ]);

      expectUploaded(uploaded as Answer, more, numbersFrom(before + 6, 3));
      last = before + 8;
    }

    expect(downloads).toHaveLength(ROUNDS * readers.length * DOWNLOADS_EACH);
    let pages = 0;
    for (const { cursor, answer } of downloads) {
      if (answer.status === 200) {
        // Events after this cursor were stored before the download was sent: a page
        // holds the first of them, and none means they were deleted under it.
        expect(isEventsPageResponse(answer.body)).toBe(true);
        const page = answer.body as EventsPageResponse;
        expect([cursor, page.events[0]?.sequence]).toEqual([
          cursor,
          cursor + 1,
        ]);
        pages += 1;
      } else {
        expectSnapshotNeeded(answer);
      }
    }
    // Downloads were answered on both sides of a cleanup's commit.
    expect(pages).toBeGreaterThan(0);
    expect(pages).toBeLessThan(downloads.length);

    // Once every event is deleted the group has room for exactly its limit again: each
    // event's size came off its count once, however many cleanups met it.
    aMinuteLater();
    await cleanUp(sql(), now() + 31 * DAY);
    let stored = last;
    for (const count of [...Array.from({ length: 22 }, () => 7), 6]) {
      const sent = events(count, LARGEST);
      expectUploaded(
        await upload(taylor, BRISBANE, sent),
        sent,
        numbersFrom(stored + 1, count),
      );
      stored += count;
    }
    expect((stored - last) * LARGEST).toBe(GROUP_LIMIT);
    expectGroupRefused(
      await upload(taylor, BRISBANE, events(1, SMALLEST)),
      GROUP_FULL,
    );
  }, 180_000);
});

describe('SYNC-152.1', () => {
  test('[SYNC-152.1] answers the first download of an approved device that meets the cleanup that would take it out with a page, and keeps it, or refuses it as no member', async () => {
    const ROUNDS = 3;
    const EACH_ROUND = 8;
    const DOWNLOADS_EACH = 3;
    const servers: NodeServer[] = [];
    for (let each = 0; each < EACH_ROUND; each += 1) {
      servers.push(await ownServer());
    }
    // Every device is approved into a group of its own, by the phone that created it,
    // and has not downloaded. Those of a round are approved a day after the last
    // round's, so that a round's cleanup finds no later round's device 30 days old.
    const rounds: { groupId: string; phone: Phone }[][] = [];
    for (let round = 0; round < ROUNDS; round += 1) {
      setTime(T + round * DAY);
      const devices: { groupId: string; phone: Phone }[] = [];
      for (let each = 0; each < EACH_ROUND; each += 1) {
        const groupId = randomUUID();
        const code = randomBytes(16).toString('base64url');
        const owner = await registered();
        const phone = await registered();
        expectCreated(await createGroup(owner, groupId), groupId);
        expect((await putInvite(owner, groupId, code, card())).status).toBe(
          200,
        );
        const request = joinRequest();
        expectRequestAnswered(await sendRequest(phone, code, request), code);
        const snapshot = snapshotOf(owner, phone);
        await uploadAll(groupId, snapshot);
        const approval = approvalOf(request, snapshot);
        expectApproved(
          await approve(owner, groupId, phone, approval),
          phone,
          approval,
          [1],
        );
        devices.push({ groupId, phone });
      }
      rounds.push(devices);
    }

    const kept: { groupId: string; phone: Phone }[] = [];
    let takenOut = 0;
    for (let round = 0; round < ROUNDS; round += 1) {
      const at = T + round * DAY + THIRTY_DAYS + 1;
      setTime(at);
      let answered!: () => void;
      const firstAnswer = new Promise<void>((resolve) => {
        answered = resolve;
      });
      let cleaned!: () => void;
      const firstCleanup = new Promise<void>((resolve) => {
        cleaned = resolve;
      });
      // Together: the first device downloads at once, and two cleanups, to which every
      // device of this round was approved over 30 days ago, start once it is answered.
      // The others start one after another from then on, so that their first downloads
      // fall before, in and after the cleanups, and the last waits for a cleanup to end.
      const reading = rounds[round].map(async ({ groupId, phone }, index) => {
        const answers: Answer[] = [];
        try {
          if (index === EACH_ROUND - 1) await firstCleanup;
          else if (index > 0) {
            await new Promise((resolve) =>
              setTimeout(resolve, index * (round + 1)),
            );
          }
          let cursor = 0;
          for (let sent = 0; sent < DOWNLOADS_EACH; sent += 1) {
            const answer = await callOn(servers[index], phone, {
              path: `${eventsPath(groupId)}?after=${cursor}`,
            });
            answers.push(answer);
            answered();
            if (answer.status === 200) {
              const page = answer.body as EventsPageResponse;
              cursor = page.events.at(-1)?.sequence ?? cursor;
            }
          }
        } finally {
          // The cleanups never wait for a download that failed.
          answered();
        }
        return answers;
      });
      const cleaning = async (wait: number) => {
        await firstAnswer;
        await new Promise((resolve) => setTimeout(resolve, wait));
        try {
          await cleanUp(sql(), at);
        } finally {
          cleaned();
        }
      };
      const [, , ...answersOfEach] = await all<unknown>([
        cleaning(0),
        cleaning(2),
        ...reading,
      ]);

      for (const [index, answers] of (answersOfEach as Answer[][]).entries()) {
        const device = rounds[round][index];
        expect(answers).toHaveLength(DOWNLOADS_EACH);
        if (answers[0].status === 200) {
          // It was approved with one event, which the cleanup had not deleted under it.
          for (const answer of answers) {
            expect(answer.status).toBe(200);
            expect(isEventsPageResponse(answer.body)).toBe(true);
          }
          const [first] = answers.map(
            (answer) => (answer.body as EventsPageResponse).events,
          );
          expect(first.map(({ sequence }) => sequence)).toEqual([1]);
          expect(await isMemberDevice(device.groupId, device.phone)).toBe(true);
          kept.push(device);
        } else {
          for (const answer of answers) {
            expectGroupRefused(answer, NOT_A_MEMBER);
          }
          expect(await isMemberDevice(device.groupId, device.phone)).toBe(
            false,
          );
          takenOut += 1;
        }
      }
    }
    // First downloads were answered on both sides of a cleanup's commit.
    expect(kept.length).toBeGreaterThanOrEqual(ROUNDS);
    expect(takenOut).toBeGreaterThanOrEqual(ROUNDS);

    // A device that got its page has no handover left: no later cleanup takes it out.
    await cleanUp(sql(), T + 365 * DAY);
    for (const { groupId, phone } of kept) {
      expect(await isMemberDevice(groupId, phone)).toBe(true);
    }
  }, 180_000);
});
