import WebSocket from 'ws';
import {
  T,
  expectRefused,
  registered,
  send,
  serverUrl,
  setTime,
  signedBy,
  type Answer,
  type Phone,
} from './sharing-api';
import { expectLeft, leave } from './sharing-removal-api';
import {
  NO_TRANSFER,
  TAKEN,
  TEN_MINUTES,
  approvalRequest,
  approve,
  brisbane,
  connected,
  danaApproved,
  expectApproved,
  expectFinished,
  expectOpened,
  expectTransferRefused,
  finish,
  finishOf,
  freshFinished,
  freshOpened,
  newId,
  open,
  openRequest,
  socketPath,
  timesIdStored,
  transferWorld,
  upgrade,
  useTransferSockets,
  type TransferSocket,
} from './sharing-transfers-api';
import {
  BRISBANE,
  EMPTY_PAGE,
  REQUEST,
  call,
  download,
  useSyncApi,
} from './sync-api';
import { cleanUpAt } from './sync-cleanup-api';

// A move ID is used once (SHARING-421.1): after its move was deleted, nobody starts a move
// under it again, so what was sent for the deleted move finds no move, however late it
// arrives. Each test gathers every answer before it compares any, so that one answer that
// is wrong does not hide the others.

useTransferSockets();
useSyncApi();

/**
 * Connects `phone` to the move's room and, when it gets in, sends `message` and closes.
 * Resolves with the answer to the upgrade and with what `receiver` got: the ordinary
 * helper disconnects on 101 and shows no body of a refused upgrade.
 */
async function trySender(
  phone: Phone,
  id: string,
  message: string,
  receiver: TransferSocket,
) {
  const path = socketPath(id);
  const answer = await new Promise<Answer>((resolve, reject) => {
    const sender = new WebSocket(serverUrl().replace(/^http/, 'ws') + path, {
      headers: signedBy(phone, { path }).headers,
      handshakeTimeout: 2_000,
    });
    sender.on('error', reject);
    sender.once('unexpected-response', (_, response) => {
      let text = '';
      response.setEncoding('utf8');
      response.on('data', (chunk: string) => {
        text += chunk;
      });
      response.once('error', reject);
      response.once('end', () => {
        try {
          resolve({ status: response.statusCode!, body: JSON.parse(text) });
        } catch (error) {
          reject(error);
        }
      });
    });
    sender.once('open', () => {
      sender.send(message);
      sender.close();
      sender.once('close', () => resolve({ status: 101, body: '' }));
    });
  });
  // A sender that got in closed its side, which closes the receiver after the message.
  // A refusal leaves the receiver's connection as it is: the test closes it. Either way
  // the receiver has then got whatever it was going to get.
  if (answer.status !== 101) receiver.close();
  await receiver.closed;
  return { answer, received: receiver.unread };
}

const missing = { status: 404, body: NO_TRANSFER };
const members = (phone: Phone) =>
  call(phone, { path: `/groups/${BRISBANE}/devices` });

test("[SHARING-421.1] refuses a third phone that starts a move ID its opener replaced, and with it the old phone's late approval, the third phone's finish and a sender in the first phone's room", async () => {
  const { fresh, X, dana, taylor } = await freshOpened();
  const third = await registered();
  const oldRoom = await connected(fresh, X);
  // Dana's phone signed this for X while X was there. It has not arrived yet.
  const late = signedBy(dana, approvalRequest(X, { groups: [brisbane()] }));
  const Y = newId();
  setTime(T + 100);
  expectOpened(await open(fresh, Y), T + 100);
  const currentRoom = await connected(fresh, Y);
  const before = await members(taylor);
  expect(before.status).toBe(200);

  setTime(T + 200);
  const reopened = await open(third, X);
  const asReceiver = await upgrade(third, X);
  const approval = await send(late);
  // The sender before the finish: a finish that went through would make X a used move.
  const room = await trySender(dana, X, 'for X', oldRoom);
  const finished = await finish(third, X, finishOf());
  const after = await members(taylor);
  const oldPhone = await download(dana, BRISBANE, 0);

  expect({
    reopened,
    asReceiver: { status: asReceiver.status, body: asReceiver.body },
    approval,
    room,
    finished,
    after,
    oldPhone,
  }).toEqual({
    reopened: missing,
    asReceiver: missing,
    approval: missing,
    room: { answer: missing, received: [] },
    finished: missing,
    after: before,
    oldPhone: { status: 200, body: EMPTY_PAGE },
  });
  // Y is as it was: its room passes a sender's message on, and it is approved and finished.
  expect(await trySender(dana, Y, 'for Y', currentRoom)).toEqual({
    answer: { status: 101, body: '' },
    received: ['for Y'],
  });
  expectApproved(await approve(dana, Y), T + 200);
  const sent = finishOf();
  expectFinished(await finish(fresh, Y, sent), sent, [[1]]);
});

test('[SHARING-421.1] refuses the phone that opened a move ID when it starts it again after replacing it, and deletes no move for that', async () => {
  const { fresh, X, dana, casey } = await freshOpened();
  const Y = newId();
  setTime(T + 100);
  expectOpened(await open(fresh, Y), T + 100);

  setTime(T + 200);
  const again = await open(fresh, X);
  const current = await open(fresh, Y);

  expect({ again, current }).toEqual({
    again: missing,
    current: { status: 200, body: { expiresAtMs: T + 100 + TEN_MINUTES } },
  });
  expect(await timesIdStored(X)).toBe(0);
  // Y is still the move the new phone started: nobody else starts it, and it goes on.
  expectTransferRefused(await open(casey, Y), TAKEN);
  expectApproved(await approve(dana, Y), T + 200);
  const sent = finishOf();
  expectFinished(await finish(fresh, Y, sent), sent, [[1]]);
});

test('[SHARING-421.1] refuses a start of a move ID whose move the old phone replaced by approving another, and its late approval leaves the other move approved', async () => {
  const { fresh, X, dana } = await danaApproved();
  const third = await registered();
  const other = await registered();
  // Signed while X was there and Dana's phone had approved it; not the request that did.
  const late = signedBy(dana, approvalRequest(X, { groups: [brisbane()] }));
  const Y = newId();
  setTime(T + 600);
  expectOpened(await open(other, Y), T + 600);
  expectApproved(await approve(dana, Y), T + 600);

  setTime(T + 700);
  const byThird = await open(third, X);
  const byOpener = await open(fresh, X);
  const approval = await send(late);
  const stillApproved = await approve(dana, Y);

  expect({ byThird, byOpener, approval, stillApproved }).toEqual({
    byThird: missing,
    byOpener: missing,
    approval: missing,
    stillApproved: { status: 200, body: { expiresAtMs: T + 600 + 3_600_000 } },
  });
  expect(await timesIdStored(X)).toBe(0);
  const sent = finishOf();
  expectFinished(await finish(other, Y, sent), sent, [[1]]);
});

test('[SHARING-421.1] refuses a start of a move ID whose expired move the cleanup deleted: there is no such move, for the phone that opened it and for another', async () => {
  const { fresh, X } = await freshOpened();
  const third = await registered();
  await cleanUpAt(T + TEN_MINUTES);
  setTime(T + TEN_MINUTES);

  const byOpener = await open(fresh, X);
  const byThird = await open(third, X);

  expect({ byOpener, byThird }).toEqual({
    byOpener: missing,
    byThird: missing,
  });
  expect(await timesIdStored(X)).toBe(0);
});

test('[SHARING-421.1] refuses a start of a move ID whose finished move the cleanup deleted: there is no such move, for the phone that finished it and for another', async () => {
  const { fresh, X } = await freshFinished();
  const third = await registered();
  expectLeft(await leave(fresh, BRISBANE), fresh);
  await cleanUpAt(T + 60_000);
  setTime(T + 60_000);

  const byOpener = await open(fresh, X);
  const byThird = await open(third, X);

  expect({ byOpener, byThird }).toEqual({
    byOpener: missing,
    byThird: missing,
  });
  expect(await timesIdStored(X)).toBe(0);
});

test('[SHARING-421.1] starts a move under an ID that only a refused start named', async () => {
  const { fresh, X } = await transferWorld();
  expectRefused(
    await send(
      signedBy(fresh, { ...openRequest(X), timestampMs: T + 600_000 }),
    ),
    { error: 'clock', serverTimeMs: T },
  );

  expectOpened(await open(fresh, X), T);
});

test('[SHARING-421.1] [SHARING-319.2] finds a start that carries a body malformed before it looks at whether its move ID was started', async () => {
  const { fresh, X } = await freshOpened();
  setTime(T + 100);
  expectOpened(await open(fresh, newId()), T + 100);

  expectTransferRefused(await open(fresh, X, '{}'), REQUEST);
});
