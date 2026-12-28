import { Buffer } from 'node:buffer';
import { createPublicKey, randomBytes, verify } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import * as React from 'react';
import { View } from 'react-native';
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import { SIGNED_REQUEST_HEADERS } from '@shared-expense/domain/api';
import {
  boxPublicKey,
  decrypt,
  deriveKey,
  encrypt,
  openBox,
  sealBox,
} from '@shared-expense/domain/crypto';
import { listGroups } from '../../src/groups';
import { readDeviceIdentity, sendApiRequest } from '../../src/sharing';
import type { LocalIdentity } from '../../src/shell';
import { applySeed, type Seed } from '../../src/shell/e2e-seed';
import type { Database } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';
import {
  applySyncEvents,
  listUnsentSyncEvents,
  readOnlyCopyOf,
  saveGroupKey,
  shareGroup,
} from '../../src/sync';
import { QrCode } from '../../src/ui/qr-code';
import {
  alertsShown,
  close,
  dataIn,
  exportFrom,
  newPhone,
  startOn,
  writeData,
  type Phone,
} from './backup-app';
import { isOpen, screenOf, textsOn } from './group-details-app';
import { isDisabled } from './ledger-group-expense-app';
import {
  API,
  T,
  apiRoutes,
  apiTime,
  bytesToSign,
  emptySecureStore,
  isOnline,
  received,
  registeredKeyOf,
  settled,
  type Received,
} from './sharing-app';
import { settle } from './shell-appearance-app';
import { componentsIn } from './shell-tabs-app';
import { created, relayed } from './sync-app';
import {
  OTHER_DEVICE,
  apiStores,
  groupNeedsRotation,
} from './sync-screens-app';

// The tests of a move between two phones (docs/specs/sharing/spec.md, SHARING-340.2 to
// 385.1; ADR-0050, ADR-0051) start the whole app on a phone of its own, as the backup
// tests do (backup-app), with the secure store, the random source and the API of
// sharing-app, and in front of that API the event API of sync-screens-app, so a shared
// ledger syncs. This file adds:
//
// - the transfer's three requests, kept in memory and answered as the spec says the real
//   API answers, without its limits;
// - the room: `WebSocket` is replaced by a connection that opens only for a signed
//   upgrade the API would accept, and whose other end is the test. Every test runs one
//   phone, so the test plays the other one. A connection to a group's room stays with
//   sharing-app, where the API has no room unless a test says so;
// - the camera and the screen lock, in place of `expo-camera` and `expo-keep-awake`;
// - what a pairing code, a verification code, a key box and a bundle are, worked out here
//   from the spec and not with the code the app uses;
// - the phones of the scenarios. Every phone in a test shares the one secure store, so
//   "another phone" starts by emptying it.

// What the screens say

export const TITLE = 'Move to a New Phone';
export const DATA_NOTE =
  'Export saves all the data on this phone to a file. The file is not encrypted, so anyone who has it can read it. Import replaces all the data on this phone with the data in a file. Move to a New Phone moves everything, including your place in shared groups, to another phone.';

// The old phone's side
export const SEND_INTRO =
  'Move everything on this phone to a new phone, including your place in your shared groups. Afterward, this phone keeps your personal expenses and a read-only copy of each shared group.';
export const SEND_HOW =
  'On the new phone, go to Settings > Move to a New Phone and tap Show QR Code. Then scan it here.';
export const SCAN = 'Scan QR Code';
export const PASTE_NOTE =
  "Can't scan? On the new phone, tap Share Code, send the code to this phone, and paste it here.";
export const PASTE_FIELD = 'Code from New Phone';
export const PASTE_PLACEHOLDER = 'Paste code';
export const CONTINUE = 'Continue';
export const SCANNER_TITLE = 'Scan QR Code';
export const SCANNER_NAME = 'QR code scanner';
export const SCANNER_HINT =
  'Point the camera at the QR code on your new phone.';
export const NOT_A_MOVE_CODE = "This isn't a QR code from Move to a New Phone.";
export const CAMERA_NEEDED = [
  'Camera Access Needed',
  'To scan, allow camera access for this app in the Settings app. You can also paste the code instead.',
];
export const CAMERA_PURPOSE =
  'The camera scans your receipts, and the QR code on your new phone when you move your data to it.';
export const CAMERA_PURPOSE_IN_CHINESE =
  '相機用來掃描收據，移轉資料時也用來掃描新手機上的 QR 碼。';
export const ENTER_CODE = 'Enter the code shown on your new phone.';
export const CODE_FIELD = 'Verification Code';
export const MOVE = 'Move to New Phone';
export const INCORRECT = [
  'Incorrect Code',
  "That code doesn't match the one on your new phone. Check it and try again.",
];
export const MOVE_COMPLETE = [
  'Move Complete',
  'Your data is on your new phone. This phone keeps your personal expenses and a read-only copy of each shared group.',
];
export const CHECK_NEW_PHONE = [
  'Check Your New Phone',
  'The connection to your new phone was lost. Look at the new phone to see whether the move finished.',
];

// The new phone's side
export const RECEIVE_INTRO =
  'Move everything from your old phone to this one, including your place in your shared groups.';
export const RECEIVE_HOW =
  'Tap Show QR Code. Then, on your old phone, go to Settings > Move to a New Phone and scan it.';
export const SHOW = 'Show QR Code';
export const RECEIVE_NOTE =
  'This moves a phone that is in a shared group. To move only personal expenses, use Export Data on the old phone and Import Data on this one.';
export const QR_NAME = 'Move QR code';
export const QR_HOW =
  'On your old phone, go to Settings > Move to a New Phone and scan this code.';
export const SHARE = 'Share Code';
export const SHARE_NOTE =
  "If the old phone can't scan, share the code to it and paste it there.";
export const ENTER_ON_OLD = 'Enter this code on your old phone.';
export const QR_EXPIRED = [
  'QR Code Expired',
  'Show a new QR code to try again.',
];
export const WAITING_TEXT =
  'Your data is on this phone. Connect to the internet to finish moving your shared groups.';
export const TRY_AGAIN = 'Try Again';

// Both sides
export const CANCEL = 'Cancel';
export const PREPARING = 'Preparing…';
export const STARTING = 'Starting…';
export const sending = (percent: number) => `Sending… ${percent}%`;
export const WAITING_FOR_NEW = 'Waiting for your new phone…';
export const WAITING_FOR_OLD = 'Waiting for your old phone…';
export const receiving = (percent: number) => `Receiving… ${percent}%`;
export const FINISHING = 'Finishing…';

export const UNABLE_TO_SHOW = 'Unable to Show QR Code';
export const UNABLE_TO_MOVE = 'Unable to Move Data';
export const CONNECT = 'Connect to the internet and try again.';
export const WENT_WRONG = 'Something went wrong. Try again.';
export const NOT_SENT_YET =
  "Some changes in your shared groups haven't been sent yet. Try again later.";
export const TOO_MUCH = 'This phone has more data than can be moved this way.';
export const NOT_REACHED =
  "This phone couldn't reach your new phone. Make sure it still shows the QR code, or show a new one, then try again.";
export const BAD_QR =
  "This QR code can't be used. Show a new one on your new phone and try again.";
export const STOPPED_ON_NEW =
  'The move was stopped on your new phone. Nothing was moved from this phone.';
export const STOPPED_ON_OLD =
  'The move was stopped on your old phone. Your data was not changed.';
export const LOST_ON_OLD =
  'The connection to your new phone was lost. Nothing was moved from this phone. Show a new QR code on the new phone and try again.';
export const LOST_ON_NEW =
  'The connection was lost. Your data was not changed. Show a new QR code and try again.';
export const TOO_MANY_CODES =
  'The wrong code was entered too many times. Show a new QR code and try again. Your data was not changed.';
export const UNUSABLE =
  "The data from your old phone can't be used. Show a new QR code and try again. Your data was not changed.";
export const NEWER =
  'Your old phone has a newer version of the app. Update the app on this phone, then try again. Your data was not changed.';
export const NOT_WRITTEN =
  'Your data could not be moved. Your data was not changed.';
export const REPLACE = 'Replace All Data?';
export const replaceMessage = (
  exported: string,
  groups: string,
  expenses: string,
) =>
  `The data on your old phone is from ${exported} and has ${groups} and ${expenses}. Moving it here replaces all the data on this phone, and your old phone will lose access to your shared groups. This cannot be undone.`;
export const NOT_MOVED = [
  "Shared Groups Weren't Moved",
  "Your data is on this phone, but your shared groups couldn't be moved here. They are read-only copies on this phone, and your old phone still has access. To move them, show a new QR code on this phone and scan it with your old phone.",
];
export const NO_MEMBER_BANNER =
  "You're no longer a member of this group. This copy is read-only and won't update.";
export const MOVED_BANNER =
  "You moved this group to another phone. This copy is read-only and won't update.";
export const NO_ANSWER_LINE =
  'Connect to the internet to sync this group. New changes stay on this phone until then.';

export const HOUR = 3_600_000;
export const TEN_MINUTES = 600_000;
/** How long a phone waits for a request's answer, and for the other phone's own answer. */
export const PATIENCE = 60_000;

// A pairing code, a verification code, a key box and a bundle, from the spec
// (SHARING-334.1, SHARING-363.1 to 366.1)

const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');
const unhex = (text: string) => new Uint8Array(Buffer.from(text, 'hex'));
const utf8 = (text: string) => new Uint8Array(Buffer.from(text, 'utf8'));

/** A text or a binary message of the room. */
export type Message = string | Uint8Array;

/** A new transfer ID: 32 random bytes in lowercase hexadecimal. */
export const newTransferId = () => randomBytes(32).toString('hex');

/** The pairing code of a transfer ID and a box public key in hexadecimal (SHARING-363.1). */
export const pairingOf = (transferId: string, publicKey: string) =>
  `semove1-${transferId}-${publicKey}`;

/** What a pairing code holds; undefined when the text is none. */
export function pairingIn(
  text: string,
): { transferId: string; publicKey: string } | undefined {
  const match = /^semove1-([0-9a-f]{64})-([0-9a-f]{64})$/.exec(
    text.replace(/\s/g, ''),
  );
  return match ? { transferId: match[1], publicKey: match[2] } : undefined;
}

/** The six digits of 4 random bytes, or undefined when they give none (SHARING-364.1). */
export function codeOf(four: Uint8Array): string | undefined {
  const value = Buffer.from(four).readUInt32BE(0);
  return value < 4_294_000_000
    ? String(value % 1_000_000).padStart(6, '0')
    : undefined;
}

const saltOf = (code: string) =>
  deriveKey({
    secret: code,
    purpose: 'shared-expense/transfer/verification/v1',
  });
const keyContext = (transferId: string) =>
  utf8(`shared-expense/transfer/key/v1\n${transferId}`);

/** The bundle key in a box from one phone to the other (SHARING-365.1), in hexadecimal. */
export function keyBox(box: {
  from: Uint8Array;
  to: string;
  transferId: string;
  code: string;
  bundleKey: Uint8Array;
}): string {
  return hex(
    sealBox({
      senderSecretKey: box.from,
      recipientPublicKey: unhex(box.to),
      context: keyContext(box.transferId),
      salt: saltOf(box.code),
      nonce: new Uint8Array(randomBytes(24)),
      plaintext: box.bundleKey,
    }),
  );
}

/** What a key box opens to with these digits; undefined when it does not open. */
export function openedKeyBox(box: {
  box: string;
  to: Uint8Array;
  from: string;
  transferId: string;
  code: string;
}): Uint8Array | undefined {
  if (!/^([0-9a-f]{2})+$/.test(box.box) || !/^[0-9a-f]{64}$/.test(box.from))
    return undefined;
  const result = openBox({
    recipientSecretKey: box.to,
    senderPublicKey: unhex(box.from),
    context: keyContext(box.transferId),
    salt: saltOf(box.code),
    box: unhex(box.box),
  });
  return result.ok && result.plaintext.length === 32
    ? result.plaintext
    : undefined;
}

export interface GroupKey {
  groupId: string;
  epoch: number;
  key: Uint8Array;
}

/** A bundle's bytes (SHARING-334.1). */
export function bundleOf(file: Uint8Array, keys: GroupKey[]): Uint8Array {
  const listed = utf8(
    JSON.stringify({
      keys: [...keys]
        .sort((a, b) =>
          a.groupId === b.groupId
            ? a.epoch - b.epoch
            : a.groupId < b.groupId
              ? -1
              : 1,
        )
        .map(({ groupId, epoch, key }) => ({ groupId, epoch, key: hex(key) })),
    }),
  );
  const length = Buffer.alloc(4);
  length.writeUInt32BE(listed.length);
  return new Uint8Array(
    Buffer.concat([Buffer.from([1]), length, listed, file]),
  );
}

/** What a bundle's bytes hold; undefined when they are no bundle of version 1. */
export function openedBundle(bytes: Uint8Array):
  | {
      file: Uint8Array;
      keys: { groupId: string; epoch: number; key: string }[];
    }
  | undefined {
  if (bytes.length < 5 || bytes[0] !== 1) return undefined;
  const length = Buffer.from(bytes).readUInt32BE(1);
  if (5 + length > bytes.length) return undefined;
  try {
    const { keys } = JSON.parse(
      Buffer.from(bytes.subarray(5, 5 + length)).toString('utf8'),
    ) as { keys: { groupId: string; epoch: number; key: string }[] };
    return { file: bytes.subarray(5 + length), keys };
  } catch {
    return undefined;
  }
}

/** The most plaintext bytes of one chunk. */
export const PIECE = 262_103;

const chunkData = (transferId: string, index: number, count: number) =>
  utf8(
    [
      'shared-expense/transfer/v1',
      transferId,
      String(index),
      String(count),
    ].join('\n'),
  );

/** The bundle's chunks, each encrypted under the bundle key (SHARING-334.1). */
export function chunksOf(
  bundle: Uint8Array,
  bundleKey: Uint8Array,
  transferId: string,
): Uint8Array[] {
  const count = Math.max(1, Math.ceil(bundle.length / PIECE));
  return Array.from({ length: count }, (_, index) =>
    encrypt({
      key: bundleKey,
      nonce: new Uint8Array(randomBytes(24)),
      plaintext: bundle.subarray(index * PIECE, (index + 1) * PIECE),
      associatedData: chunkData(transferId, index, count),
    }),
  );
}

/** The chunks opened with the bundle key and joined; undefined when one does not open. */
export function openedChunks(
  chunks: readonly Uint8Array[],
  bundleKey: Uint8Array,
  transferId: string,
  count = chunks.length,
): Uint8Array | undefined {
  const pieces: Uint8Array[] = [];
  for (const [index, chunk] of chunks.entries()) {
    const result = decrypt({
      key: bundleKey,
      ciphertext: chunk,
      associatedData: chunkData(transferId, index, count),
    });
    if (!result.ok) return undefined;
    pieces.push(result.plaintext);
  }
  return new Uint8Array(Buffer.concat(pieces));
}

// The world of a test: the transfer API, the room, the camera and the screen lock. It
// hangs on `globalThis`, since the modules that stand in for `expo-camera` and
// `expo-keep-awake` are loaded apart from the test's own copy of this file.

interface TransferGroup {
  groupId: string;
  epoch: number;
  cursor: number;
}

interface Transfer {
  /** The device that opened it: the new phone. */
  opener: string;
  openedAtMs: number;
  /** The device that approved it, with the groups it named: the old phone. */
  approver?: string;
  approvedAtMs?: number;
  groups?: TransferGroup[];
  /** What the API answered when it was finished. */
  answer?: string;
}

/** A connection the app opened to a room. */
export interface Connection {
  /** The transfer ID in its path; undefined when the path is not a transfer's socket. */
  transferId: string | undefined;
  /** The upgrade request, as the API would have received it. */
  request: Received;
  /** How many requests the API had received over `fetch` before it. */
  after: number;
  state: 'connecting' | 'open' | 'refused' | 'closed by the app' | 'closed';
  /** The code the app closed it with. */
  closeCode?: number;
  /** What the app sent, in order. */
  fromApp: Message[];
  socket: RoomSocket;
}

interface Scanner {
  onBarcodeScanned?: (result: Record<string, unknown>) => void;
  barcodeScannerSettings?: unknown;
}

interface World {
  transfers: Map<string, Transfer>;
  connections: Connection[];
  rooms: 'open' | 'unreachable' | 'never answer';
  peers: Map<string, NewPhone>;
  mistakes: string[];
  camera: {
    status: 'undetermined' | 'granted' | 'denied';
    answer: 'granted' | 'denied';
    asked: number;
    scanners: Scanner[];
  };
  awake: Set<string>;
}

const holder = globalThis as { transferTestWorld?: World };
const world = (): World => {
  if (!holder.transferTestWorld)
    throw new Error('startTransferApi has not run');
  return holder.transferTestWorld;
};

// The transfer API

const json = (status: number, body: unknown) => ({
  status,
  body: JSON.stringify(body),
});

const OPENING = /^\/transfers\/([0-9a-f]{64})$/;
const APPROVAL = /^\/transfers\/([0-9a-f]{64})\/approval$/;
const SOCKET = /^\/transfers\/([0-9a-f]{64})\/socket$/;
const FINISH = /^\/transfers\/([0-9a-f]{64})\/finish$/;
/** The paths of a group's room (docs/specs/sync/spec.md, SYNC-360.2; sharing, SHARING-390.2). */
const GROUP_ROOM = /^\/(groups|invites)\/[^/]+\/socket$/;

const bodyOf = <T,>({ body }: Received) =>
  JSON.parse(Buffer.from(body).toString('utf8')) as T;

const finished = (transfer: Transfer) => transfer.answer !== undefined;
/** Whether a transfer that is not finished has run out of time (SHARING-313.3). */
const expired = (transfer: Transfer) =>
  transfer.approvedAtMs === undefined
    ? apiTime() >= transfer.openedAtMs + TEN_MINUTES
    : apiTime() >= transfer.approvedAtMs + HOUR;

function route(request: Received) {
  const { transfers } = world();
  const device = request.deviceId!;
  const opening = OPENING.exec(request.path);
  if (opening && request.method === 'PUT') {
    const [, id] = opening;
    let transfer = transfers.get(id);
    if (transfer && finished(transfer))
      return json(409, { error: 'transfer-used' });
    if (transfer && expired(transfer))
      return json(410, { error: 'transfer-expired' });
    if (transfer && transfer.opener !== device)
      return json(409, { error: 'transfer-taken' });
    if (!transfer) {
      for (const [other, each] of transfers)
        if (each.opener === device && !finished(each)) transfers.delete(other);
      transfer = { opener: device, openedAtMs: apiTime() };
      transfers.set(id, transfer);
    }
    return json(200, { expiresAtMs: transfer.openedAtMs + TEN_MINUTES });
  }
  const approval = APPROVAL.exec(request.path);
  if (approval && request.method === 'POST') {
    const [, id] = approval;
    const sent = bodyOf<{ groups: TransferGroup[] }>(request);
    const transfer = transfers.get(id);
    if (!transfer || transfer.opener === device)
      return json(404, { error: 'no-transfer' });
    if (finished(transfer)) return json(409, { error: 'transfer-used' });
    if (expired(transfer)) return json(410, { error: 'transfer-expired' });
    if (transfer.approver !== undefined && transfer.approver !== device)
      return json(409, { error: 'transfer-taken' });
    if (transfer.approver === undefined) {
      for (const [other, each] of transfers)
        if (each.approver === device && !finished(each))
          transfers.delete(other);
      transfer.approver = device;
      transfer.approvedAtMs = apiTime();
      transfer.groups = sent.groups;
    }
    return json(200, { expiresAtMs: transfer.approvedAtMs! + HOUR });
  }
  const finish = FINISH.exec(request.path);
  if (finish && request.method === 'POST') {
    const [, id] = finish;
    const sent = bodyOf<{
      groups: { groupId: string; events: { id: string; content: string }[] }[];
    }>(request);
    const transfer = transfers.get(id);
    if (
      !transfer ||
      transfer.opener !== device ||
      transfer.approver === undefined
    )
      return json(404, { error: 'no-transfer' });
    if (transfer.answer !== undefined)
      return { status: 200, body: transfer.answer };
    if (expired(transfer)) return json(410, { error: 'transfer-expired' });
    // The groups of a finish are the approval's (SHARING-319.2).
    if (
      sent.groups.length !== transfer.groups!.length ||
      sent.groups.some(
        ({ groupId }) =>
          !transfer.groups!.some((each) => each.groupId === groupId),
      )
    )
      return json(400, { error: 'request' });
    const answer = JSON.stringify({
      groups: sent.groups.map(({ groupId, events }) => {
        const { epoch } = transfer.groups!.find(
          (each) => each.groupId === groupId,
        )!;
        const sequences = apiStores(groupId, device, epoch, events);
        // The group needs a new key from now on (SHARING-314.3).
        groupNeedsRotation(groupId, [device, OTHER_DEVICE]);
        return {
          groupId,
          events: events.map(({ id: eventId }, at) => ({
            id: eventId,
            sequence: sequences[at],
          })),
        };
      }),
    });
    transfer.answer = answer;
    return { status: 200, body: answer };
  }
  return undefined;
}

/**
 * Call from beforeEach, after sharing-app's resetWorld: gives its API the transfer's
 * requests, puts the room in place of `WebSocket`, and starts with a camera the system
 * already lets the app use and a screen that locks by itself.
 */
export function startTransferApi() {
  holder.transferTestWorld = {
    transfers: new Map(),
    connections: [],
    rooms: 'open',
    peers: new Map(),
    mistakes: [],
    camera: { status: 'granted', answer: 'granted', asked: 0, scanners: [] },
    awake: new Set(),
  };
  apiRoutes(route);
  // A group's room is not this file's: the app's connection to one goes to the stand-in
  // sharing-app put in place, so `connections` holds the connections of a move only.
  const runtime = globalThis as { WebSocket: unknown };
  const GroupRoomSocket = runtime.WebSocket as typeof RoomSocket;
  runtime.WebSocket = Object.assign(
    function (
      url: string,
      protocols?: unknown,
      options?: { headers?: Record<string, string> },
    ) {
      return new (
        GROUP_ROOM.test(new URL(String(url)).pathname)
          ? GroupRoomSocket
          : RoomSocket
      )(url, protocols, options);
    },
    { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 },
  );
}

/** What the app did that the room cannot take; a test's afterEach expects none. */
export const roomMistakes = () => world().mistakes.slice();

/** The transfer the API holds under an ID, if any. */
export const transferOnApi = (transferId: string) =>
  world().transfers.get(transferId);

/** The API holds this transfer: `opener` opened it at `openedAtMs`, now unless given. */
export function apiHasTransfer(
  transferId: string,
  opener: string,
  openedAtMs = apiTime(),
) {
  world().transfers.set(transferId, { opener, openedAtMs });
}

/** The old phone approved the transfer on the API, now unless given. */
export function apiHasApproval(
  transferId: string,
  approval: { device: string; groups: TransferGroup[]; approvedAtMs?: number },
) {
  const transfer = world().transfers.get(transferId);
  if (!transfer) throw new Error('The API has no such transfer');
  transfer.approver = approval.device;
  transfer.approvedAtMs = approval.approvedAtMs ?? apiTime();
  transfer.groups = approval.groups;
}

// What the app sent to the API

const pathOf = ({ path: sent }: { path: string }) => sent.split('?')[0];
type Sent = { method: string; path: string };
export const isOpening = (request: Sent) =>
  request.method === 'PUT' && OPENING.test(pathOf(request));
export const isApproval = (request: Sent) =>
  request.method === 'POST' && APPROVAL.test(pathOf(request));
export const isFinish = (request: Sent) =>
  request.method === 'POST' && FINISH.test(pathOf(request));
export const isTransferRequest = (request: Sent) =>
  request.path.startsWith('/transfers/');

/** How many requests the API has received so far: a mark to read later ones from. */
export const mark = () => received().length;

/** The requests about transfers the app sent over `fetch` since `from`, each as its method and path. */
export const transferRequests = (from = 0) =>
  received()
    .slice(from)
    .filter(isTransferRequest)
    .map(({ method, path: sent }) => `${method} ${sent}`);

export interface SentOpening {
  transferId: string;
  deviceId: string | null;
  /** How many bytes its body had: none (SHARING-373.1). */
  bytes: number;
}

/** The requests that open a transfer, sent since `from`. */
export const openings = (from = 0): SentOpening[] =>
  received()
    .slice(from)
    .filter(isOpening)
    .map((request) => ({
      transferId: OPENING.exec(pathOf(request))![1],
      deviceId: request.deviceId,
      bytes: request.body.length,
    }));

export interface SentApproval {
  transferId: string;
  deviceId: string | null;
  groups: TransferGroup[];
}

/** The approvals sent since `from`. */
export const approvals = (from = 0): SentApproval[] =>
  received()
    .slice(from)
    .filter(isApproval)
    .map((request) => ({
      transferId: APPROVAL.exec(pathOf(request))![1],
      deviceId: request.deviceId,
      ...bodyOf<{ groups: TransferGroup[] }>(request),
    }));

export interface SentFinish {
  transferId: string;
  deviceId: string | null;
  /** The fields of its body. */
  fields: string[];
  groups: { groupId: string; events: { id: string; content: string }[] }[];
}

/** The requests that finish a transfer, sent since `from`. */
export const finishes = (from = 0): SentFinish[] =>
  received()
    .slice(from)
    .filter(isFinish)
    .map((request) => {
      const body = bodyOf<Pick<SentFinish, 'groups'>>(request);
      return {
        transferId: FINISH.exec(pathOf(request))![1],
        deviceId: request.deviceId,
        fields: Object.keys(body),
        groups: body.groups,
      };
    });

/** The requests for a group's events the app sent since `from`, each as its method and path. */
export const groupRequests = (group: string, from = 0) =>
  received()
    .slice(from)
    .filter(({ path: sent }) => sent.startsWith(`/groups/${group}/events`))
    .map(({ method, path: sent }) => `${method} ${sent}`);

// The room

const SPKI_ED25519 = Buffer.from('302a300506032b6570032100', 'hex');

/** Whether the upgrade carries a signature the API would accept from a registered device. */
function signed(request: Received): boolean {
  const key = request.deviceId && registeredKeyOf(request.deviceId);
  if (!key || !/^[0-9a-f]{128}$/.test(request.signature ?? '')) return false;
  try {
    return verify(
      null,
      bytesToSign(request),
      createPublicKey({
        key: Buffer.concat([SPKI_ED25519, Buffer.from(key, 'hex')]),
        format: 'der',
        type: 'spki',
      }),
      Buffer.from(request.signature!, 'hex'),
    );
  } catch {
    return false;
  }
}

type Listener = (event: Record<string, unknown>) => void;

/**
 * Stands in for `WebSocket`, as React Native gives it: the third argument carries the
 * headers of the upgrade. It opens when the API would answer 101 (SHARING-313.3,
 * SHARING-369.1): the request is signed by a registered device, the transfer is on the
 * API and has not run out, and its side of the room is free. The opener of the transfer
 * is the receiver. Any other device is the sender, and gets in only while a new phone of
 * the test (`newPhoneShowsQr`) holds the other side. A binary message reaches the app as
 * an `ArrayBuffer`, whatever `binaryType` says.
 */
class RoomSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  readonly CONNECTING = 0;
  readonly OPEN = 1;
  readonly CLOSING = 2;
  readonly CLOSED = 3;
  readyState = 0;
  binaryType = 'blob';
  bufferedAmount = 0;
  extensions = '';
  protocol = '';
  onopen: Listener | null = null;
  onmessage: Listener | null = null;
  onclose: Listener | null = null;
  onerror: Listener | null = null;
  readonly url: string;
  private readonly listeners = new Map<string, Set<Listener>>();
  private readonly connection: Connection;

  constructor(
    url: string,
    protocols?: unknown,
    options?: { headers?: Record<string, string> },
  ) {
    void protocols;
    this.url = String(url);
    const state = world();
    const headers = new Map(
      Object.entries(options?.headers ?? {}).map(([name, value]) => [
        name.toLowerCase(),
        String(value),
      ]),
    );
    const header = (name: string) => headers.get(name.toLowerCase()) ?? null;
    const target = new URL(this.url);
    const api = new URL(API);
    if (target.protocol !== 'wss:' || target.host !== api.host)
      state.mistakes.push(`The app opened a connection to ${this.url}`);
    this.connection = {
      transferId: SOCKET.exec(target.pathname)?.[1],
      request: {
        method: 'GET',
        url: this.url,
        path: target.pathname + target.search,
        body: new Uint8Array(0),
        deviceId: header(SIGNED_REQUEST_HEADERS.deviceId),
        timestamp: header(SIGNED_REQUEST_HEADERS.timestamp),
        nonce: header(SIGNED_REQUEST_HEADERS.nonce),
        signature: header(SIGNED_REQUEST_HEADERS.signature),
        at: Date.now(),
      },
      after: received().length,
      state: 'connecting',
      fromApp: [],
      socket: this,
    };
    state.connections.push(this.connection);
    void Promise.resolve().then(() => this.answer());
  }

  private accepted(): boolean {
    const state = world();
    const { transferId, request } = this.connection;
    const transfer = transferId && state.transfers.get(transferId);
    if (!isOnline() || state.rooms !== 'open' || !transfer || !signed(request))
      return false;
    if (finished(transfer) || expired(transfer)) return false;
    const receiver = request.deviceId === transfer.opener;
    const taken = state.connections.some(
      (other) =>
        other !== this.connection &&
        other.transferId === transferId &&
        other.state === 'open' &&
        (other.request.deviceId === transfer.opener) === receiver,
    );
    // The sender gets in while the test's new phone holds the receiver's side.
    return !taken && (receiver || state.peers.has(transferId!));
  }

  private answer() {
    if (this.readyState !== 0 || world().rooms === 'never answer') return;
    if (!this.accepted()) {
      this.readyState = 3;
      this.connection.state = 'refused';
      this.emit('error', { message: 'The connection could not be opened' });
      this.emit('close', { code: 1006, reason: '', wasClean: false });
      return;
    }
    this.readyState = 1;
    this.connection.state = 'open';
    this.emit('open', {});
  }

  addEventListener(type: string, listener: Listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(listener);
  }

  removeEventListener(type: string, listener: Listener) {
    this.listeners.get(type)?.delete(listener);
  }

  private emit(type: string, event: Record<string, unknown>) {
    const whole = { type, target: this, ...event };
    (this as unknown as Record<string, Listener | null>)[`on${type}`]?.(whole);
    for (const listener of [...(this.listeners.get(type) ?? [])])
      listener(whole);
  }

  send(data: unknown) {
    if (this.readyState !== 1) {
      world().mistakes.push(
        'The app sent a message on a connection that is not open',
      );
      throw new Error('INVALID_STATE_ERR');
    }
    let message: Message;
    if (typeof data === 'string') message = data;
    else if (data instanceof ArrayBuffer)
      message = new Uint8Array(data.slice(0));
    else if (ArrayBuffer.isView(data))
      message = Uint8Array.from(
        new Uint8Array(data.buffer, data.byteOffset, data.byteLength),
      );
    else {
      world().mistakes.push(
        'The app sent a message that is neither text nor bytes',
      );
      throw new Error('Unsupported message');
    }
    this.connection.fromApp.push(message);
    const { transferId } = this.connection;
    if (transferId)
      world().peers.get(transferId)?.take(message, this.connection);
  }

  close(code = 1000, reason = '') {
    if (this.readyState >= 2) return;
    this.readyState = 3;
    this.connection.state = 'closed by the app';
    this.connection.closeCode = code;
    void Promise.resolve().then(() =>
      this.emit('close', { code, reason, wasClean: true }),
    );
  }

  /** The other phone's message arrives. */
  deliver(message: Message) {
    if (this.readyState !== 1)
      throw new Error("The app's connection is not open");
    this.emit('message', {
      data:
        typeof message === 'string'
          ? message
          : message.buffer.slice(
              message.byteOffset,
              message.byteOffset + message.byteLength,
            ),
    });
  }

  /** The room closes the connection, as it does when the other phone's closes. */
  end(code = 1000) {
    if (this.readyState >= 2) return;
    this.readyState = 3;
    this.connection.state = 'closed';
    this.emit('close', { code, reason: '', wasClean: true });
  }
}

/** From now on no room can be reached: an upgrade fails, as with no network for it alone. */
export function roomsCannotBeReached() {
  world().rooms = 'unreachable';
}

/** From now on an upgrade gets no answer at all. */
export function roomsNeverAnswer() {
  world().rooms = 'never answer';
}

/** Every connection the app has opened, in order. */
export const connections = () => world().connections.slice();

/** The connection the app opened last. */
export function theConnection(): Connection {
  const last = world().connections.at(-1);
  if (!last) throw new Error('The app has opened no connection');
  return last;
}

/** Whether the app has a connection that is open. */
export const connected = () =>
  world().connections.some(({ state }) => state === 'open');

/** The text messages the app sent on its last connection since `from`, each parsed when it is JSON. */
export const textsSent = (from = 0): unknown[] =>
  theConnection()
    .fromApp.slice(from)
    .filter((message): message is string => typeof message === 'string')
    .map((message) => {
      try {
        return JSON.parse(message) as unknown;
      } catch {
        return message;
      }
    });

/** The types of those messages, in order. */
export const typesSent = (from = 0) =>
  textsSent(from).map((message) =>
    typeof message === 'object' && message !== null && 'type' in message
      ? String(message.type)
      : '?',
  );

/** The binary messages the app sent on its last connection. */
export const chunksSent = () =>
  theConnection().fromApp.filter(
    (message): message is Uint8Array => typeof message !== 'string',
  );

/** Whether a message the app sent on any connection holds `bytes`, in any writing. */
export function messagesHold(bytes: Uint8Array | string): boolean {
  const raw = typeof bytes === 'string' ? utf8(bytes) : bytes;
  const writings = [
    Buffer.from(raw).toString('latin1'),
    hex(raw),
    Buffer.from(raw).toString('base64'),
    Buffer.from(raw).toString('base64url'),
  ];
  return world().connections.some(({ fromApp, request }) =>
    [request.url, ...fromApp].some((message) => {
      const text =
        typeof message === 'string'
          ? message
          : `${Buffer.from(message).toString('latin1')} ${hex(message)}`;
      return writings.some((writing) => text.includes(writing));
    }),
  );
}

/** The other phone sends the app a message through the room. */
export async function peerSends(message: Message | object) {
  const sent =
    typeof message === 'string' || message instanceof Uint8Array
      ? message
      : JSON.stringify(message);
  await act(async () => theConnection().socket.deliver(sent));
  await settle();
}

/** The other phone's connection closes, so the room closes the app's. */
export async function peerLeaves() {
  await act(async () => theConnection().socket.end());
  await settle();
}

// The new phone, played by the test, for the old phone's side

/** The device ID of the test's new phone. */
export const NEW_DEVICE = '6ba7b810-9dad-41d1-80b4-00c04fd430c8';

/** The test's new phone: it opened a transfer, holds the receiver's side of its room and shows a QR code. */
export class NewPhone {
  readonly secretKey = new Uint8Array(randomBytes(32));
  readonly publicKey = hex(boxPublicKey(this.secretKey));
  /** The pairing code its QR code holds. */
  readonly pairing: string;
  /** Whether it answers a key box by itself: `ready` when it opens, `wrong-code` when not. */
  answersKeys = true;
  /** Whether it acknowledges each chunk by itself. */
  acknowledges = true;
  /** What the old phone sent, in order. */
  readonly got: Message[] = [];
  /** The box public key of the old phone's `hello`. */
  boxKey: string | undefined;
  /** The box of each `key`, in hexadecimal. */
  readonly boxes: string[] = [];
  /** The bundle key of the box that opened. */
  bundleKey: Uint8Array | undefined;
  /** The chunk count of `start`. */
  count: number | undefined;
  readonly chunks: Uint8Array[] = [];

  constructor(
    readonly transferId: string,
    /** The six digits on its screen. */
    readonly code: string,
  ) {
    this.pairing = pairingOf(transferId, this.publicKey);
  }

  /** The text messages it got, each parsed when it is JSON. */
  texts(): unknown[] {
    return this.got
      .filter((message): message is string => typeof message === 'string')
      .map((message) => {
        try {
          return JSON.parse(message) as unknown;
        } catch {
          return message;
        }
      });
  }

  /** What a box it got opens to with `code`, its own digits unless given. */
  opened(box: string, code = this.code): Uint8Array | undefined {
    return this.boxKey === undefined
      ? undefined
      : openedKeyBox({
          box,
          to: this.secretKey,
          from: this.boxKey,
          transferId: this.transferId,
          code,
        });
  }

  /** The bundle its chunks hold; undefined when one does not open or it has no key or count. */
  bundle(): ReturnType<typeof openedBundle> {
    if (!this.bundleKey || this.count === undefined) return undefined;
    const bytes = openedChunks(
      this.chunks,
      this.bundleKey,
      this.transferId,
      this.count,
    );
    return bytes && openedBundle(bytes);
  }

  /** Called by the room with each message of the old phone. */
  take(message: Message, connection: Connection) {
    this.got.push(message);
    const reply = (answer: object) =>
      void Promise.resolve().then(() => {
        if (connection.state === 'open')
          connection.socket.deliver(JSON.stringify(answer));
      });
    if (typeof message !== 'string') {
      this.chunks.push(message);
      if (this.acknowledges)
        reply({ type: 'ack', index: this.chunks.length - 1 });
      return;
    }
    let read: {
      type?: unknown;
      boxKey?: unknown;
      box?: unknown;
      count?: unknown;
    };
    try {
      read = JSON.parse(message) as typeof read;
    } catch {
      return;
    }
    if (read.type === 'hello' && typeof read.boxKey === 'string')
      this.boxKey = read.boxKey;
    if (read.type === 'start' && typeof read.count === 'number')
      this.count = read.count;
    if (read.type === 'key' && typeof read.box === 'string') {
      this.boxes.push(read.box);
      const key = this.opened(read.box);
      if (key) this.bundleKey = key;
      if (this.answersKeys) reply({ type: key ? 'ready' : 'wrong-code' });
    }
  }
}

/**
 * The test's new phone shows a QR code: the API has its transfer, opened now unless
 * given, and the room has it as the receiver. Its screen will show `code`.
 */
export function newPhoneShowsQr({
  code = '482915',
  openedAtMs = apiTime(),
  transferId = newTransferId(),
}: { code?: string; openedAtMs?: number; transferId?: string } = {}): NewPhone {
  const phone = new NewPhone(transferId, code);
  apiHasTransfer(transferId, NEW_DEVICE, openedAtMs);
  world().peers.set(transferId, phone);
  return phone;
}

// The old phone, played by the test, for the new phone's side

/** The test's old phone: its box keys and the bundle key it draws. */
export interface OldPhone {
  secretKey: Uint8Array;
  publicKey: string;
  bundleKey: Uint8Array;
}

export const oldPhone = (): OldPhone => {
  const secretKey = new Uint8Array(randomBytes(32));
  return {
    secretKey,
    publicKey: hex(boxPublicKey(secretKey)),
    bundleKey: new Uint8Array(randomBytes(32)),
  };
};

/** The QR codes the screen shows: what each holds and how a screen reader names it. */
export const qrCodes = () =>
  componentsIn(screenOf(TITLE), (type) => type === QrCode).map(
    ({ props }) => props as { value: string; accessibilityLabel: string },
  );

/** The pairing code of the QR code on the screen. */
export function pairingShown() {
  const [shown] = qrCodes();
  const pairing = shown && pairingIn(shown.value);
  if (!pairing)
    throw new Error('The screen shows no QR code of a pairing code');
  return { ...pairing, text: shown.value };
}

/** The six digits the screen shows, without their space; undefined when it shows none. */
export const codeShown = () =>
  moveLines()
    .map((line) => /^(\d{3}) (\d{3})$/.exec(line))
    .find((match) => match !== null)
    ?.slice(1)
    .join('');

/** The `key` message of the old phone for the transfer and the key `pairing` names. */
export const keyMessage = (
  old: OldPhone,
  pairing: { transferId: string; publicKey: string },
  code: string,
) => ({
  type: 'key',
  box: keyBox({
    from: old.secretKey,
    to: pairing.publicKey,
    transferId: pairing.transferId,
    code,
    bundleKey: old.bundleKey,
  }),
});

/** The acknowledgements the app has sent on its last connection, as their indexes. */
export const acknowledged = () =>
  textsSent()
    .filter(
      (message): message is { type: 'ack'; index: number } =>
        typeof message === 'object' &&
        message !== null &&
        (message as { type?: unknown }).type === 'ack',
    )
    .map(({ index }) => index);

/**
 * The old phone sends `start` and the bundle's chunks, each once the app has
 * acknowledged the one before, as SHARING-381.1 has it. `chunks` replaces what is sent.
 */
export async function oldPhoneSendsBundle(
  old: OldPhone,
  transferId: string,
  bundle: Uint8Array,
  {
    chunks = chunksOf(bundle, old.bundleKey, transferId),
    count = chunks.length,
  }: { chunks?: Uint8Array[]; count?: number } = {},
) {
  await peerSends({ type: 'start', count });
  for (const [index, chunk] of chunks.entries()) {
    if (theConnection().state !== 'open') return;
    await peerSends(chunk);
    if (index < chunks.length - 1)
      await until(
        () =>
          acknowledged().includes(index) || theConnection().state !== 'open',
        `the acknowledgement of chunk ${index}`,
      );
  }
}

// The camera, in place of `expo-camera`

const permission = () => {
  const { status } = world().camera;
  return {
    status,
    granted: status === 'granted',
    canAskAgain: status !== 'denied',
    expires: 'never' as const,
  };
};

async function requestCameraPermissionsAsync() {
  const state = world().camera;
  if (state.status === 'undetermined') {
    state.asked += 1;
    state.status = state.answer;
  }
  return permission();
}

const getCameraPermissionsAsync = async () => permission();

function CameraView(props: Scanner & Record<string, unknown>) {
  const scanner = React.useRef<Scanner>({});
  scanner.current.onBarcodeScanned = props.onBarcodeScanned;
  scanner.current.barcodeScannerSettings = props.barcodeScannerSettings;
  React.useEffect(() => {
    const mounted = scanner.current;
    world().camera.scanners.push(mounted);
    return () => {
      const { scanners } = world().camera;
      scanners.splice(scanners.indexOf(mounted), 1);
    };
  }, []);
  const { onBarcodeScanned, barcodeScannerSettings, ...rest } = props;
  void onBarcodeScanned;
  void barcodeScannerSettings;
  return <View {...rest} />;
}
// The spec has the scanner inside the app (SHARING-376.2), so the system's own is no way in.
CameraView.launchScanner = async () => {
  throw new Error('The tests have no system scanner');
};
CameraView.dismissScanner = async () => undefined;
CameraView.onModernBarcodeScanned = () => ({ remove: () => undefined });
CameraView.isAvailableAsync = async () => true;

/**
 * Stands in for the `expo-camera` module. The app may ask for the camera through the hook
 * or through the two functions: they read and change the same permission.
 */
export const camera = {
  CameraView,
  PermissionStatus: {
    DENIED: 'denied',
    GRANTED: 'granted',
    UNDETERMINED: 'undetermined',
  },
  useCameraPermissions: () => {
    const [, render] = React.useReducer((turn: number) => turn + 1, 0);
    return [
      permission(),
      async () => {
        const answer = await requestCameraPermissionsAsync();
        render();
        return answer;
      },
      async () => {
        const answer = await getCameraPermissionsAsync();
        render();
        return answer;
      },
    ] as const;
  },
  requestCameraPermissionsAsync,
  getCameraPermissionsAsync,
  Camera: { requestCameraPermissionsAsync, getCameraPermissionsAsync },
};

/** What the system has decided about the camera: it lets the app use it unless a test says otherwise. */
export function cameraIs(status: World['camera']['status']) {
  world().camera.status = status;
}

/** What the user answers when the system asks about the camera. */
export function userAnswersTheCameraPrompt(answer: 'granted' | 'denied') {
  world().camera.answer = answer;
}

/** How many times the system has asked the user about the camera. */
export const timesAskedForTheCamera = () => world().camera.asked;

/** Whether the scanner's camera is on the screen. */
export const scannerIsOpen = () => world().camera.scanners.length > 0;

/** What the scanner's camera was told to read. */
export const scannerSettings = () =>
  world().camera.scanners.at(-1)?.barcodeScannerSettings;

/**
 * The camera reads a QR code that holds `text`, `times` times in a row before the app
 * can react, as a camera that keeps seeing the same code does.
 */
export async function scan(text: string, times = 1) {
  const scanner = world().camera.scanners.at(-1);
  if (!scanner?.onBarcodeScanned) throw new Error('No scanner is open');
  const read = scanner.onBarcodeScanned;
  await act(async () => {
    for (let turn = 0; turn < times; turn += 1)
      read({
        type: 'qr',
        data: text,
        cornerPoints: [],
        bounds: { origin: { x: 0, y: 0 }, size: { width: 0, height: 0 } },
      });
  });
  await settle();
}

// The screen lock, in place of `expo-keep-awake`

const DEFAULT_TAG = 'ExpoKeepAwakeDefaultTag';

const activate = async (tag: string = DEFAULT_TAG) => {
  world().awake.add(tag);
};

/** Stands in for the `expo-keep-awake` module. */
export const keepAwake = {
  ExpoKeepAwakeTag: DEFAULT_TAG,
  activateKeepAwakeAsync: activate,
  activateKeepAwake: activate,
  deactivateKeepAwake: async (tag: string = DEFAULT_TAG) => {
    world().awake.delete(tag);
  },
  isAvailableAsync: async () => true,
  addListener: () => ({ remove: () => undefined }),
  useKeepAwake: (tag?: string) => {
    const own = React.useId();
    React.useEffect(() => {
      const held = tag ?? own;
      world().awake.add(held);
      return () => {
        world().awake.delete(held);
      };
    }, [tag, own]);
  },
};

/** Whether the app has asked the system to keep the screen on, and not yet let go. */
export const screenIsKeptOn = () => world().awake.size > 0;

// The phones

/** Does `work` on the data of a phone, through a connection of its own. */
export async function onPhone<R>(
  phone: Phone,
  work: (database: Database) => Promise<R>,
  readOnly = false,
): Promise<R> {
  const database = openNodeDatabase(phone.database, { readOnly });
  try {
    return await settled(work(database));
  } finally {
    await database.close();
  }
}

/** What makes the group a read-only copy on the phone, if it is one. */
export const copyOn = (phone: Phone, groupId: string) =>
  onPhone(phone, (database) => readOnlyCopyOf(database, groupId), true);

/** The events the phone has not uploaded, in the order it wrote them. */
export const unsentOn = (phone: Phone) =>
  onPhone(phone, listUnsentSyncEvents, true);

/** The phone's device ID; undefined while it has no device identity. */
export const deviceOn = (phone: Phone) =>
  onPhone(
    phone,
    async (database) => {
      const identity = await readDeviceIdentity(database);
      return identity.status === 'none' ? undefined : identity.deviceId;
    },
    true,
  );

export const groupIdOn = (phone: Phone, name: string) =>
  onPhone(
    phone,
    async (database) =>
      (await listGroups(database)).find((group) => group.name === name)!.id,
    true,
  );

/** Coffee, a personal expense of 4.50 USD. */
export const COFFEE = { title: 'Coffee', amount: '4.5', date: '2026-11-18' };

export interface SharedPhone {
  phone: Phone;
  /** The device ID the phone registered. */
  device: string;
  /** The ID of each group named in `shared`, by name. */
  groups: Record<string, string>;
  /** Each shared group's key of key epoch 1, by group ID. */
  keys: Record<string, Uint8Array>;
  /** The member ID of you in each shared group, by group ID. */
  you: Record<string, string>;
  identity: LocalIdentity;
}

export interface SharedPhoneOptions {
  /** The shared ledgers, each with these members after you. Brisbane with Taylor, Casey and Blake unless given. */
  shared?: Record<string, string[]>;
  /** What else the phone holds. Coffee unless given. */
  seed?: Seed;
  /** Whether the roster has an entry for the phone's own device, as on a phone that joined. True unless given. */
  ownEntry?: boolean;
  /** Done on the phone's data once its ledgers are shared, while the app is closed. */
  then?: (
    database: Database,
    phone: Omit<SharedPhone, 'phone'>,
  ) => Promise<unknown>;
}

/**
 * Dana's phone, as the scenarios have it: your name is Dana, the phone has a registered
 * device identity, and each group of `shared` is a shared ledger of that device, created
 * on the API, with its key of key epoch 1 in the secure store, synced and with nothing to
 * upload. The roster has the phone's own entry, which stands for you, as another
 * member's phone wrote it when the phone joined.
 */
export async function danasPhone({
  shared = { Brisbane: ['Taylor', 'Casey', 'Blake'] },
  seed = { expenses: [COFFEE] },
  ownEntry = true,
  then,
}: SharedPhoneOptions = {}): Promise<SharedPhone> {
  const phone = newPhone();
  const made: Omit<SharedPhone, 'phone'> = {
    device: '',
    groups: {},
    keys: {},
    you: {},
    identity: undefined as never,
  };
  await writeData(
    phone,
    {
      name: 'Dana',
      groups: Object.entries(shared).map(([name, members]) => ({
        name,
        members,
      })),
      // Else this first part counts the hints that say what can be done as shown.
      firstHints: seed.firstHints,
    },
    async (database, identity) => {
      made.identity = await applySeed(database, identity, seed);
      for (const group of await listGroups(database)) {
        if (!(group.name in shared)) continue;
        const sent = await settled(
          sendApiRequest(database, {
            apiUrl: API,
            method: 'PUT',
            path: `/groups/${group.id}`,
          }),
        );
        if (sent.outcome !== 'answered' || sent.status !== 200)
          throw new Error('The group was not created on the API');
        const known = await settled(readDeviceIdentity(database));
        if (known.status === 'none') throw new Error('No device identity');
        made.device = known.deviceId;
        made.groups[group.name] = group.id;
        made.keys[group.id] = new Uint8Array(randomBytes(32));
        made.you[group.id] = group.members.find(
          ({ userId }) => userId === identity.userId,
        )!.id;
        await settled(
          shareGroup(database, { groupId: group.id, device: made.device }),
        );
        await settled(
          saveGroupKey(database, {
            groupId: group.id,
            epoch: 1,
            key: made.keys[group.id],
          }),
        );
        if (ownEntry)
          await applySyncEvents(database, group.id, [
            relayed(
              created(
                'device' as never,
                made.device,
                { ms: T - 60_000, counter: 0, device: OTHER_DEVICE },
                {
                  member: {
                    memberId: made.you[group.id],
                    userId: identity.userId,
                    boxKey: hex(new Uint8Array(randomBytes(32))),
                  },
                },
              ),
            ),
          ]);
      }
      await then?.(database, made);
    },
  );
  return { phone, ...made };
}

/** Dana's phone, the export file its app makes, and that file bundled with its keys. */
export interface Bundled extends SharedPhone {
  /** The bundle's bytes. */
  bundle: Uint8Array;
  /** The export file the bundle was made from, outside any phone. */
  exportFile: string;
  /** The groups the phone is in, as its approval names them: key epoch 1 and cursor 0. */
  approved: TransferGroup[];
}

interface Made {
  file: Uint8Array;
  keys: GroupKey[];
}

/**
 * What Dana's phone sends: Dana's phone, the export file its app makes at T, and that
 * file bundled with the keys of the shared ledgers the phone is in, as SHARING-342.3 has
 * the phone do it. Then the secure store is emptied: the next phone is another one.
 * `change` alters the bundle.
 */
export async function danasBundle({
  change,
  exporting = async (phone) => (await exportFrom(phone)).file,
  ...options
}: SharedPhoneOptions & {
  /** Makes the phone's export file with its app and closes the app. Export Data in English unless given. */
  exporting?: (phone: Phone) => Promise<string>;
  change?: (
    made: Made,
  ) =>
    | Partial<Made & { bundle: Uint8Array }>
    | Promise<Partial<Made & { bundle: Uint8Array }>>;
} = {}): Promise<Bundled> {
  const dana = await danasPhone(options);
  const exportFile = await exporting(dana.phone);
  const inGroups: string[] = [];
  for (const groupId of Object.keys(dana.keys).sort())
    if ((await copyOn(dana.phone, groupId)) === undefined)
      inGroups.push(groupId);
  const made: Made = {
    file: new Uint8Array(fs.readFileSync(exportFile)),
    keys: inGroups.map((groupId) => ({
      groupId,
      epoch: 1,
      key: dana.keys[groupId],
    })),
  };
  const changed = (await change?.(made)) ?? {};
  const bundle =
    changed.bundle ??
    bundleOf(changed.file ?? made.file, changed.keys ?? made.keys);
  emptySecureStore();
  return {
    ...dana,
    bundle,
    exportFile,
    approved: inGroups.map((groupId) => ({ groupId, epoch: 1, cursor: 0 })),
  };
}

/**
 * "Dana's phone sends its data" to the app, which shows a QR code: the old phone
 * connects and sends `hello`; once the app shows its digits it sends the key box made
 * with them; once the app is ready the API has Dana's approval, and the old phone sends
 * `start` and every chunk. Resolves with the old phone once the last chunk is sent.
 */
export async function danaSendsData(
  dana: Bundled,
  {
    chunks,
  }: { chunks?: (old: OldPhone, transferId: string) => Uint8Array[] } = {},
): Promise<OldPhone> {
  const old = oldPhone();
  const pairing = pairingShown();
  await peerSends({ type: 'hello', boxKey: old.publicKey });
  await until(() => codeShown() !== undefined, 'the verification code');
  await peerSends(keyMessage(old, pairing, codeShown()!));
  await until(() => typesSent().includes('ready'), 'ready');
  apiHasApproval(pairing.transferId, {
    device: dana.device,
    groups: dana.approved,
  });
  await oldPhoneSendsBundle(old, pairing.transferId, dana.bundle, {
    chunks: chunks?.(old, pairing.transferId),
  });
  return old;
}

/**
 * From now on a request `which` picks never reaches the API, as with no network for it
 * alone, until the function this returns is called.
 */
export function noNetworkFor(
  which: (request: { method: string; path: string }) => boolean,
): () => void {
  const theApi = globalThis.fetch;
  let cut = true;
  globalThis.fetch = (async (...request: Parameters<typeof fetch>) => {
    const sent = new Request(...request);
    const url = new URL(sent.url);
    if (cut && which({ method: sent.method, path: url.pathname + url.search }))
      throw new TypeError('Network request failed');
    return theApi(...request);
  }) as typeof fetch;
  return () => {
    cut = false;
  };
}

/** A copy of the export file `bytes` hold after `sql` ran on it. */
export function editedFile(bytes: Uint8Array, directory: string, sql: string) {
  const file = path.join(
    directory,
    `edited-${randomBytes(4).toString('hex')}.sqlite`,
  );
  fs.writeFileSync(file, bytes);
  const database = new DatabaseSync(file, {
    enableForeignKeyConstraints: false,
  });
  try {
    database.exec(sql);
  } finally {
    database.close();
  }
  return new Uint8Array(fs.readFileSync(file));
}

/** What an export file's bytes hold, by table. */
export function dataOf(bytes: Uint8Array, directory: string) {
  const file = path.join(
    directory,
    `read-${randomBytes(4).toString('hex')}.sqlite`,
  );
  fs.writeFileSync(file, bytes);
  return dataIn(file);
}

// The screen

const press = async (view: ReturnType<typeof screenOf>) => {
  await fireEvent.press(view);
  await settle();
  await settle();
};

/** The row of the Settings root that opens the screen. */
export const moveRow = () => screen.getByRole('button', { name: TITLE });

/** Presses the row on the Settings root and waits for the screen. */
export async function openMove() {
  await press(moveRow());
  await waitFor(() => expect(isOpen(TITLE)).toBe(true));
  await settle();
}

/** The texts the screen shows, top to bottom. */
export const moveLines = () => textsOn(TITLE);

/** A button of the screen, by its accessible name; undefined when it has none. */
export const moveButton = (name: string) =>
  within(screenOf(TITLE)).queryByRole('button', { name }) ?? undefined;

export const canPress = (name: string) => {
  const button = moveButton(name);
  return button !== undefined && !isDisabled(button);
};

export async function pressInMove(name: string) {
  const button = moveButton(name);
  if (!button) throw new Error(`Move to a New Phone has no ${name}`);
  await press(button);
}

/** A field of the screen, by its accessible name; undefined when the screen has none. */
export const moveField = (name: string) =>
  within(screenOf(TITLE)).queryByLabelText(name) ?? undefined;

/** Types into a field of the screen. */
export async function typeIn(name: string, text: string) {
  const field = moveField(name);
  if (!field) throw new Error(`Move to a New Phone has no field ${name}`);
  await fireEvent.changeText(field, text);
  await settle();
}

/** Waits until the app has shown `count` alerts in all, and returns the last. */
export async function alertNumber(count: number) {
  await waitFor(() => expect(alertsShown()).toHaveLength(count));
  await settle();
  return alertsShown()[count - 1];
}

/** Lets the app work until `done` holds, without moving the phone's clock. */
export async function until(done: () => boolean, what: string) {
  for (let turn = 0; turn < 300 && !done(); turn += 1) await settle();
  if (!done()) throw new Error(`Still waiting for ${what}`);
}

/** Starts the app on a phone that was never used, or holds only `seed`, on the Settings root unless `url` says otherwise, at T in Taipei. */
export async function startNewPhone(seed?: Seed, url = '/settings') {
  const phone = newPhone();
  if (seed) await writeData(phone, seed);
  const app = await startOn(phone, { url });
  return { phone, app };
}

export { close };
