import { Buffer } from 'node:buffer';
import { createHash, randomBytes } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import { decrypt, deriveKey, encrypt } from '@shared-expense/domain/crypto';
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
  emptySecureStore,
  received,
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

// The transfer tests (docs/specs/sharing/spec.md, SHARING-340.1 to 362.2; ADR-0048) start
// the whole app on a phone of its own, as the backup tests do (backup-app), with the
// secure store, the random source and the API of sharing-app, and in front of that API
// the event API of sync-screens-app, so a shared ledger syncs. This file adds the
// transfer's four requests to that API, kept in memory and answered as the spec says the
// real API answers, without its limits; what a transfer code gives and what a bundle is,
// worked out here from the spec and not with the code the app uses; and the phones of the
// scenarios. Every phone in a test shares the one secure store, so "another phone" starts
// by emptying it.

// What the screens say

export const TITLE = 'Move to a New Phone';
export const DATA_NOTE =
  'Export saves all the data on this phone to a file. The file is not encrypted, so anyone who has it can read it. Import replaces all the data on this phone with the data in a file. Move to a New Phone moves everything, including your place in shared groups, with a one-time code.';
export const CREATE_INTRO =
  'Move everything on this phone to a new phone, including your place in your shared groups. Afterward, this phone keeps your personal expenses and a read-only copy of each shared group.';
export const CREATE = 'Create Transfer Code';
export const NEW_CODE = 'Create New Code';
export const QR_NAME = 'Transfer code QR code';
export const SCAN_NOTE =
  'On your new phone, scan this code with the camera, or go to Settings > Move to a New Phone and enter it.';
export const PERSONAL_NOTE =
  "Personal expenses you add on this phone from now on won't be moved. To include them, create a new code.";
export const ENTER_INTRO =
  'Enter the transfer code shown on your old phone. To get one, go to Settings > Move to a New Phone on the old phone.';
export const FIELD = 'Transfer Code';
export const PLACEHOLDER = 'XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX';
export const CONTINUE = 'Continue';
export const ENTER_NOTE =
  'A transfer code moves a phone that is in a shared group. To move only personal expenses, use Export Data on the old phone and Import Data on this one.';
export const WAITING_TEXT =
  'Your data is on this phone. Connect to the internet to finish moving your shared groups.';
export const TRY_AGAIN = 'Try Again';

export const UNABLE_TO_CREATE = 'Unable to Create Transfer Code';
export const UNABLE_TO_MOVE = 'Unable to Move Data';
export const CONNECT = 'Connect to the internet and try again.';
export const NOT_SENT_YET =
  "Some changes in your shared groups haven't been sent yet. Try again later.";
export const TOO_MUCH =
  'This phone has more data than a transfer code can move.';
export const WENT_WRONG = 'Something went wrong. Try again.';
export const NOT_FOUND =
  "This transfer code wasn't found. Check the code, or create a new one on your old phone. Your data was not changed.";
export const EXPIRED =
  'This transfer code has expired. Create a new one on your old phone. Your data was not changed.';
export const USED =
  'This transfer code has already been used. To move again, create a new code on the phone that has your data now. Your data was not changed.';
export const STALE =
  'Your shared groups changed after this transfer code was created. Create a new one on your old phone. Your data was not changed.';
export const TOO_MANY =
  'Too many codes were tried on this phone. Wait an hour, then try again.';
export const UNUSABLE =
  "The data from your old phone can't be used. Create a new code on your old phone and try again. Your data was not changed.";
export const NEWER =
  'Your old phone has a newer version of the app. Update the app on this phone, then try again. Your data was not changed.';
export const NOT_WRITTEN =
  'Your data could not be moved. Your data was not changed.';
export const LEAVE_FIRST = 'Leave Shared Groups First';
export const leaveFirst = (names: string, several = false) =>
  `This phone is still a member of ${names}, and moving here would remove ${
    several
      ? 'those groups from it. Leave them first'
      : 'that group from it. Leave the group first'
  }, then try again.`;
export const REPLACE = 'Replace All Data?';
export const replaceMessage = (
  exported: string,
  groups: string,
  expenses: string,
) =>
  `The data on your old phone is from ${exported} and has ${groups} and ${expenses}. Moving it here replaces all the data on this phone, and your old phone will lose access to your shared groups. This cannot be undone.`;
export const NOT_MOVED = [
  "Shared Groups Weren't Moved",
  "Your data is on this phone, but your shared groups couldn't be moved here. They are read-only copies on this phone, and your old phone still has access. To move them, create a new code on your old phone.",
];
export const NO_MEMBER_BANNER =
  "You're no longer a member of this group. This copy is read-only and won't update.";
export const NO_ANSWER_LINE =
  'Connect to the internet to sync this group. New changes stay on this phone until then.';

export const HOUR = 3_600_000;

// A transfer code and its bundle, from the spec (SHARING-331.1 to 334.1)

const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');
const unhex = (text: string) => new Uint8Array(Buffer.from(text, 'hex'));
const utf8 = (text: string) => new Uint8Array(Buffer.from(text, 'utf8'));
const sha256 = (bytes: Uint8Array) =>
  new Uint8Array(createHash('sha256').update(bytes).digest());

/** The code of the scenarios, in its standard form, and another one. */
export const CODE = '0123456789ABCDEFGHJKMNPQRSTV';
export const OTHER_CODE = 'ZYXWVTSRQPNMKJHGFEDCBA987654';

/** The code as it is shown: groups of four. */
export const shownCode = (code: string) => code.match(/.{4}/g)!.join('-');

/** The standard form of the code a text holds; undefined when it holds none. */
export function codeIn(text: string): string | undefined {
  const read = text
    .replace(/[\s-]/g, '')
    .toUpperCase()
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  return /^[0-9A-HJKMNP-TV-Z]{28}$/.test(read) ? read : undefined;
}

export interface Secrets {
  token: Uint8Array;
  bundleKey: Uint8Array;
  transferId: string;
}

/** The token, the bundle key and the transfer ID of a code (SHARING-332.1). */
export function secretsOf(code: string): Secrets {
  const token = deriveKey({
    secret: code,
    purpose: 'shared-expense/transfer/token/v1',
  });
  return {
    token,
    bundleKey: deriveKey({
      secret: code,
      purpose: 'shared-expense/transfer/bundle/v1',
    }),
    transferId: hex(sha256(token)),
  };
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

/** The bundle's chunks, each encrypted under the code's bundle key, in lowercase hexadecimal. */
export function chunksOf(bundle: Uint8Array, code: string): string[] {
  const { bundleKey, transferId } = secretsOf(code);
  const count = Math.max(1, Math.ceil(bundle.length / PIECE));
  return Array.from({ length: count }, (_, index) =>
    hex(
      encrypt({
        key: bundleKey,
        nonce: new Uint8Array(randomBytes(24)),
        plaintext: bundle.subarray(index * PIECE, (index + 1) * PIECE),
        associatedData: chunkData(transferId, index, count),
      }),
    ),
  );
}

/** The chunks opened with the code's bundle key and joined; undefined when one does not open. */
export function openedChunks(
  chunks: readonly string[],
  code: string,
): Uint8Array | undefined {
  const { bundleKey, transferId } = secretsOf(code);
  const pieces: Uint8Array[] = [];
  for (const [index, chunk] of chunks.entries()) {
    const result = decrypt({
      key: bundleKey,
      ciphertext: unhex(chunk),
      associatedData: chunkData(transferId, index, chunks.length),
    });
    if (!result.ok) return undefined;
    pieces.push(result.plaintext);
  }
  return new Uint8Array(Buffer.concat(pieces));
}

// The transfer API

interface TransferGroup {
  groupId: string;
  epoch: number;
  cursor: number;
}

interface Transfer {
  device: string;
  count: number;
  groups: TransferGroup[];
  chunks: Map<number, string>;
  startedAtMs: number;
  usedBy?: string;
  answer?: string;
}

interface World {
  transfers: Map<string, Transfer>;
}

const holder = globalThis as { transferTestApi?: World };
const api = (): World => {
  if (!holder.transferTestApi) throw new Error('startTransferApi has not run');
  return holder.transferTestApi;
};

const json = (status: number, body: unknown) => ({
  status,
  body: JSON.stringify(body),
});

const TRANSFER = /^\/transfers\/([0-9a-f]{64})$/;
const CHUNK = /^\/transfers\/([0-9a-f]{64})\/chunks\/(\d+)$/;
const FINISH = /^\/transfers\/([0-9a-f]{64})\/finish$/;

const bodyOf = <T,>({ body }: Received) =>
  JSON.parse(Buffer.from(body).toString('utf8')) as T;

/** What the API says of a transfer a new phone cannot use, if anything (SHARING-313.1). */
function unusable(transfer: Transfer | undefined) {
  if (!transfer || transfer.chunks.size < transfer.count)
    return json(404, { error: 'no-transfer' });
  if (transfer.usedBy) return json(409, { error: 'transfer-used' });
  if (apiTime() >= transfer.startedAtMs + HOUR)
    return json(410, { error: 'transfer-expired' });
  return undefined;
}

function route(request: Received) {
  const { transfers } = api();
  const device = request.deviceId!;
  const chunk = CHUNK.exec(request.path);
  if (chunk && request.method === 'PUT') {
    const [, id, at] = chunk;
    const sent = bodyOf<{
      count: number;
      groups: TransferGroup[];
      content: string;
    }>(request);
    let transfer = transfers.get(id);
    if (!transfer) {
      if (at !== '0') return json(404, { error: 'no-transfer' });
      for (const [other, { device: by, usedBy }] of transfers)
        if (by === device && !usedBy) transfers.delete(other);
      transfer = {
        device,
        count: sent.count,
        groups: sent.groups,
        chunks: new Map(),
        startedAtMs: apiTime(),
      };
      transfers.set(id, transfer);
    }
    if (!transfer.chunks.has(Number(at)))
      transfer.chunks.set(Number(at), sent.content);
    return json(200, {
      index: Number(at),
      expiresAtMs: transfer.startedAtMs + HOUR,
    });
  }
  const asked = TRANSFER.exec(request.path);
  if (asked && request.method === 'GET') {
    const transfer = transfers.get(asked[1]);
    return unusable(transfer) ?? json(200, { count: transfer!.count });
  }
  if (chunk && request.method === 'GET') {
    const transfer = transfers.get(chunk[1]);
    return (
      unusable(transfer) ??
      json(200, { content: transfer!.chunks.get(Number(chunk[2])) })
    );
  }
  const finish = FINISH.exec(request.path);
  if (finish && request.method === 'POST') {
    const [, id] = finish;
    const sent = bodyOf<{
      token: string;
      groups: { groupId: string; events: { id: string; content: string }[] }[];
    }>(request);
    if (hex(sha256(unhex(sent.token))) !== id)
      return json(404, { error: 'no-transfer' });
    const transfer = transfers.get(id);
    if (transfer?.usedBy === device)
      return { status: 200, body: transfer.answer! };
    const refusal = unusable(transfer);
    if (refusal) return refusal;
    const answer = JSON.stringify({
      groups: sent.groups.map(({ groupId, events }) => {
        const { epoch } = transfer!.groups.find(
          (each) => each.groupId === groupId,
        )!;
        const sequences = apiStores(groupId, device, epoch, events);
        // The group needs a new key from now on (SHARING-314.1).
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
    transfer!.usedBy = device;
    transfer!.answer = answer;
    transfer!.chunks.clear();
    return { status: 200, body: answer };
  }
  return undefined;
}

/** Call from beforeEach, after sharing-app's resetWorld: gives its API the transfer's requests. */
export function startTransferApi() {
  holder.transferTestApi = { transfers: new Map() };
  apiRoutes(route);
}

/** The transfer the API holds under a code, if any. */
export const transferOnApi = (code: string) =>
  api().transfers.get(secretsOf(code).transferId);

/** The API holds this transfer: another phone started it at `startedAtMs` and uploaded these chunks. */
export function apiHoldsTransfer(
  code: string,
  transfer: {
    device: string;
    groups: TransferGroup[];
    chunks: string[];
    startedAtMs?: number;
    /** How many chunks the transfer has, when more than were uploaded. */
    count?: number;
  },
) {
  api().transfers.set(secretsOf(code).transferId, {
    device: transfer.device,
    count: transfer.count ?? transfer.chunks.length,
    groups: transfer.groups,
    chunks: new Map(transfer.chunks.map((chunk, index) => [index, chunk])),
    startedAtMs: transfer.startedAtMs ?? apiTime(),
  });
}

// What the app sent

const pathOf = ({ path: sent }: Received) => sent.split('?')[0];
export const isChunkUpload = (request: Received) =>
  request.method === 'PUT' && CHUNK.test(pathOf(request));
export const isAsk = (request: Received) =>
  request.method === 'GET' && TRANSFER.test(pathOf(request));
export const isChunkDownload = (request: Received) =>
  request.method === 'GET' && CHUNK.test(pathOf(request));
export const isFinish = (request: Received) =>
  request.method === 'POST' && FINISH.test(pathOf(request));
export const isTransferRequest = (request: Received) =>
  request.path.startsWith('/transfers/');

/** How many requests the API has received so far: a mark to read later ones from. */
export const mark = () => received().length;

/** A chunk the app uploaded: the transfer ID and index of its path, and what its body says. */
export interface UploadedChunk {
  transferId: string;
  index: number;
  count: number;
  groups: TransferGroup[];
  content: string;
}

export const chunkUploads = (from = 0): UploadedChunk[] =>
  received()
    .slice(from)
    .filter(isChunkUpload)
    .map((request) => {
      const [, transferId, index] = CHUNK.exec(pathOf(request))!;
      return {
        transferId,
        index: Number(index),
        ...bodyOf<Omit<UploadedChunk, 'transferId' | 'index'>>(request),
      };
    });

/** The requests about transfers the app sent since `from`, each as its method and path. */
export const transferRequests = (from = 0) =>
  received()
    .slice(from)
    .filter(isTransferRequest)
    .map(({ method, path: sent }) => `${method} ${sent}`);

export interface SentFinish {
  transferId: string;
  deviceId: string | null;
  token: string;
  groups: { groupId: string; events: { id: string; content: string }[] }[];
}

/** The requests that finish a transfer, sent since `from`. */
export const finishes = (from = 0): SentFinish[] =>
  received()
    .slice(from)
    .filter(isFinish)
    .map((request) => ({
      transferId: FINISH.exec(pathOf(request))![1],
      deviceId: request.deviceId,
      ...bodyOf<Pick<SentFinish, 'token' | 'groups'>>(request),
    }));

/** The requests for a group's events the app sent since `from`, each as its method and path. */
export const groupRequests = (group: string, from = 0) =>
  received()
    .slice(from)
    .filter(({ path: sent }) => sent.startsWith(`/groups/${group}/events`))
    .map(({ method, path: sent }) => `${method} ${sent}`);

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

export interface Uploaded extends SharedPhone {
  code: string;
  /** The bundle's bytes. */
  bundle: Uint8Array;
  /** The export file the bundle was made from, outside any phone. */
  exportFile: string;
}

interface Made {
  file: Uint8Array;
  keys: GroupKey[];
}

/**
 * Dana's transfer code: Dana's phone, the export file its app makes at T, and that file
 * bundled with the keys of the shared ledgers the phone is in, uploaded under `code` as
 * SHARING-342.1 has the phone do it. Then the secure store is emptied: the next phone is
 * another one. `change` alters the bundle before the API gets its chunks.
 */
export async function danasTransfer({
  code = CODE,
  change,
  ...options
}: SharedPhoneOptions & {
  code?: string;
  change?: (
    made: Made,
  ) =>
    | Partial<Made & { bundle: Uint8Array }>
    | Promise<Partial<Made & { bundle: Uint8Array }>>;
} = {}): Promise<Uploaded> {
  const dana = await danasPhone(options);
  const { file: exportFile } = await exportFrom(dana.phone);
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
  apiHoldsTransfer(code, {
    device: dana.device,
    groups: inGroups.map((groupId) => ({ groupId, epoch: 1, cursor: 0 })),
    chunks: chunksOf(bundle, code),
    startedAtMs: T,
  });
  emptySecureStore();
  return { ...dana, code, bundle, exportFile };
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

/** Whether a request is the one that finishes a transfer, by its method and path. */
export const isFinishSent = ({
  method,
  path: sent,
}: {
  method: string;
  path: string;
}) => method === 'POST' && FINISH.test(sent);
/** Whether a request asks for a transfer, by its method and path. */
export const isAskSent = ({
  method,
  path: sent,
}: {
  method: string;
  path: string;
}) => method === 'GET' && TRANSFER.test(sent);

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

/** The field for the code; undefined when the screen has none. */
export const codeField = () =>
  within(screenOf(TITLE)).queryByLabelText(FIELD) ?? undefined;

export async function typeCode(text: string) {
  await fireEvent.changeText(codeField()!, text);
  await settle();
}

/** The QR codes the screen shows: what each holds and how a screen reader names it. */
export const qrCodes = () =>
  componentsIn(screenOf(TITLE), (type) => type === QrCode).map(
    ({ props }) => props as { value: string; accessibilityLabel: string },
  );

/** The code the screen shows, in its standard form; undefined when it shows none. */
export const codeShown = () =>
  moveLines()
    .map(codeIn)
    .find((code) => code !== undefined);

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
