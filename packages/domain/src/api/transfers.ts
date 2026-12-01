import {
  GROUP_REFUSAL_STATUS,
  isUploadEventsRequest,
  isUploadEventsResponse,
  type UploadedEvent,
} from './group-events';
import { JOIN_REQUEST_REFUSAL_STATUS } from './join-requests';
import { hasExactly, isHexContent, isId, isWhole } from './wire';

// What the transfer API takes and answers (ADR-0048): an old phone uploads its bundle
// in chunks under a transfer ID, and a new phone asks for it, downloads it and finishes
// the transfer. The phone and the API both use this file (SHARING-335.1).

/** On an event upload or download refused because a transfer replaced this device. */
export const REPLACED_BY_TRANSFER = 'transfer';

/** The most chunks a transfer has. */
export const TRANSFER_CHUNK_COUNT_LIMIT = 256;
/** The most groups a transfer names. */
export const TRANSFER_GROUP_LIMIT = 100;
/** How long after its start a transfer can be used. */
export const TRANSFER_LIFETIME_MS = 3_600_000;
/** How many times within `TRANSFER_GUESS_WINDOW_MS` a device may be told "no such transfer". */
export const TRANSFER_GUESS_LIMIT = 10;
export const TRANSFER_GUESS_WINDOW_MS = 3_600_000;

/** A group the old device is in, with its key epoch and cursor when the bundle was made. */
export interface TransferGroup {
  groupId: string;
  epoch: number;
  cursor: number;
}

/** The body of `PUT /transfers/<transfer ID>/chunks/<index>`. */
export interface UploadTransferChunkRequest {
  count: number;
  groups: TransferGroup[];
  /** The chunk: 41 to 262,144 bytes as lowercase hexadecimal. */
  content: string;
}

/** What the API answers once a chunk is stored. */
export interface TransferChunkStoredResponse {
  index: number;
  expiresAtMs: number;
}

/** What the API answers to `GET /transfers/<transfer ID>`. */
export interface TransferResponse {
  count: number;
}

/** What the API answers to `GET /transfers/<transfer ID>/chunks/<index>`. */
export interface TransferChunkResponse {
  content: string;
}

/** The body of `POST /transfers/<transfer ID>/finish`. */
export interface FinishTransferRequest {
  /** The token: 64 lowercase hexadecimal characters. Its SHA-256 is the transfer ID. */
  token: string;
  groups: { groupId: string; events: UploadedEvent[] }[];
}

/** What the API answers once a transfer is finished: each event's sequence number. */
export interface FinishTransferResponse {
  groups: { groupId: string; events: { id: string; sequence: number }[] }[];
}

/** Why the transfer API refused a request, besides the reasons it shares with other routes. */
export type TransferRefusal =
  | { error: 'no-transfer' }
  | { error: 'transfer-expired' }
  | { error: 'transfer-used' }
  | { error: 'transfer-stale' }
  | { error: 'transfer-taken' }
  | { error: 'too-many-guesses'; retryAfterMs: number };

export type TransferRefusalReason = TransferRefusal['error'];

/** The HTTP status of each of these refusals. */
export const TRANSFER_REFUSAL_STATUS: Record<TransferRefusalReason, number> = {
  'no-transfer': 404,
  'transfer-expired': 410,
  'transfer-used': 409,
  'transfer-stale': 409,
  'transfer-taken': 409,
  'too-many-guesses': 429,
};

/** The refusals a finish request shares with other routes. */
export const FINISH_TRANSFER_SHARED_REFUSAL_STATUS = {
  'already-a-member': JOIN_REQUEST_REFUSAL_STATUS['already-a-member'],
  'group-full': GROUP_REFUSAL_STATUS['group-full'],
} as const;

export const transferPath = (transferId: string) => `/transfers/${transferId}`;
export const transferChunkPath = (transferId: string, index: number) =>
  `/transfers/${transferId}/chunks/${index}`;
export const transferFinishPath = (transferId: string) =>
  `/transfers/${transferId}/finish`;

const TRANSFER_ID = /^[0-9a-f]{64}$/;
const isChunk = (value: unknown) => isHexContent(value, 41, 262_144);
const isIndex = (value: unknown) =>
  isWhole(value, 0) && value < TRANSFER_CHUNK_COUNT_LIMIT;

/** Whether `items` has 1 to `limit` items, each passing `isItem`, holes included. */
const isList = (
  items: unknown,
  limit: number,
  isItem: (item: unknown) => boolean,
): items is unknown[] =>
  Array.isArray(items) &&
  items.length >= 1 &&
  items.length <= limit &&
  [...items].every(isItem);

const distinct = (ids: string[]) => new Set(ids).size === ids.length;

/** Whether `value` is a transfer ID: 64 lowercase hexadecimal characters. */
export function isTransferId(value: unknown): value is string {
  return typeof value === 'string' && TRANSFER_ID.test(value);
}

export function isUploadTransferChunkRequest(
  value: unknown,
): value is UploadTransferChunkRequest {
  return (
    hasExactly(value, ['count', 'groups', 'content']) &&
    isWhole(value.count, 1) &&
    value.count <= TRANSFER_CHUNK_COUNT_LIMIT &&
    isList(
      value.groups,
      TRANSFER_GROUP_LIMIT,
      (group) =>
        hasExactly(group, ['groupId', 'epoch', 'cursor']) &&
        isId(group.groupId) &&
        isWhole(group.epoch, 1) &&
        isWhole(group.cursor, 0),
    ) &&
    distinct((value.groups as TransferGroup[]).map((group) => group.groupId)) &&
    isChunk(value.content)
  );
}

export function isTransferChunkStoredResponse(
  value: unknown,
): value is TransferChunkStoredResponse {
  return (
    hasExactly(value, ['index', 'expiresAtMs']) &&
    isIndex(value.index) &&
    isWhole(value.expiresAtMs, 0)
  );
}

export function isTransferResponse(value: unknown): value is TransferResponse {
  return (
    hasExactly(value, ['count']) &&
    isWhole(value.count, 1) &&
    value.count <= TRANSFER_CHUNK_COUNT_LIMIT
  );
}

export function isTransferChunkResponse(
  value: unknown,
): value is TransferChunkResponse {
  return hasExactly(value, ['content']) && isChunk(value.content);
}

export function isFinishTransferRequest(
  value: unknown,
): value is FinishTransferRequest {
  if (
    !hasExactly(value, ['token', 'groups']) ||
    !isTransferId(value.token) ||
    !isList(
      value.groups,
      TRANSFER_GROUP_LIMIT,
      (group) =>
        hasExactly(group, ['groupId', 'events']) &&
        isId(group.groupId) &&
        // As an upload's events (SYNC-53.1).
        isUploadEventsRequest({ epoch: 1, events: group.events }),
    )
  )
    return false;
  const groups = value.groups as FinishTransferRequest['groups'];
  return (
    distinct(groups.map((group) => group.groupId)) &&
    distinct(groups.flatMap((group) => group.events.map((event) => event.id)))
  );
}

export function isFinishTransferResponse(
  value: unknown,
): value is FinishTransferResponse {
  return (
    hasExactly(value, ['groups']) &&
    Array.isArray(value.groups) &&
    [...value.groups].every(
      (group) =>
        hasExactly(group, ['groupId', 'events']) &&
        isId(group.groupId) &&
        isUploadEventsResponse({ events: group.events }),
    )
  );
}

export function isTransferRefusal(value: unknown): value is TransferRefusal {
  if (hasExactly(value, ['error'])) {
    return (
      value.error === 'no-transfer' ||
      value.error === 'transfer-expired' ||
      value.error === 'transfer-used' ||
      value.error === 'transfer-stale'
    );
  }
  return (
    hasExactly(value, ['error', 'retryAfterMs']) &&
    value.error === 'too-many-guesses' &&
    isWhole(value.retryAfterMs, 1) &&
    value.retryAfterMs <= TRANSFER_GUESS_WINDOW_MS
  );
}

// What follows is for a move that a new phone's QR code starts (ADR-0051, SHARING-335.2
// and 366.1). The three functions are stubs: the implementer writes them, and removes
// from this file what only the transfer code used.

/** The body of `POST /transfers/<transfer ID>/approval`. */
export interface ApproveTransferRequest {
  groups: TransferGroup[];
}

/** What the API answers once a transfer is opened, and once it is approved. */
export interface TransferExpiryResponse {
  expiresAtMs: number;
}

/** A text message the two phones send each other through a transfer's room. */
export type TransferMessage =
  | { type: 'hello'; boxKey: string }
  | { type: 'key'; box: string }
  | { type: 'wrong-code' }
  | { type: 'ready' }
  | { type: 'start'; count: number }
  | { type: 'ack'; index: number }
  | { type: 'done' }
  | { type: 'stop' };

export const transferApprovalPath = (transferId: string) =>
  `/transfers/${transferId}/approval`;
export const transferSocketPath = (transferId: string) =>
  `/transfers/${transferId}/socket`;

function notImplemented(...unused: unknown[]): never {
  void unused;
  throw new Error('Not implemented yet: #276');
}

export function isApproveTransferRequest(
  value: unknown,
): value is ApproveTransferRequest {
  return notImplemented(value);
}

export function isTransferExpiryResponse(
  value: unknown,
): value is TransferExpiryResponse {
  return notImplemented(value);
}

/** The message `text` is, or undefined when it is none of them (SHARING-366.1). */
export function readTransferMessage(text: string): TransferMessage | undefined {
  return notImplemented(text);
}
