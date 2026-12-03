import {
  GROUP_REFUSAL_STATUS,
  isUploadEventsRequest,
  isUploadEventsResponse,
  type UploadedEvent,
} from './group-events';
import { JOIN_REQUEST_REFUSAL_STATUS } from './join-requests';
import { hasExactly, isHexContent, isId, isWhole } from './wire';

// What the transfer API takes and answers, and the messages two phones send each other
// through a transfer's room (ADR-0050, ADR-0051): a new phone opens a transfer, an old
// phone approves it, and the new phone finishes it. The phone and the API both use this
// file (SHARING-335.2, SHARING-366.1).

/** On an event upload or download refused because a transfer replaced this device. */
export const REPLACED_BY_TRANSFER = 'transfer';

/** The most chunks a transfer has. */
export const TRANSFER_CHUNK_COUNT_LIMIT = 256;
/** The least and the most bytes of one chunk, which is one binary message. */
export const TRANSFER_CHUNK_MIN_BYTES = 41;
export const TRANSFER_CHUNK_MAX_BYTES = 262_144;
/** The most groups a transfer names. */
export const TRANSFER_GROUP_LIMIT = 100;
/** How long after it was opened a transfer can be approved. */
export const TRANSFER_OPEN_MS = 600_000;
/** How long after its approval a transfer can be finished. */
export const TRANSFER_APPROVED_MS = 3_600_000;

/** A group the old device is in, with its key epoch and cursor when the bundle was made. */
export interface TransferGroup {
  groupId: string;
  epoch: number;
  cursor: number;
}

/** The body of `POST /transfers/<transfer ID>/approval`. */
export interface ApproveTransferRequest {
  groups: TransferGroup[];
}

/** What the API answers once a transfer is opened, and once it is approved. */
export interface TransferExpiryResponse {
  expiresAtMs: number;
}

/** The body of `POST /transfers/<transfer ID>/finish`. */
export interface FinishTransferRequest {
  groups: { groupId: string; events: UploadedEvent[] }[];
}

/** What the API answers once a transfer is finished: each event's sequence number. */
export interface FinishTransferResponse {
  groups: { groupId: string; events: { id: string; sequence: number }[] }[];
}

/** Why the transfer API refused a request, besides the reasons it shares with other routes. */
export const TRANSFER_REFUSAL_STATUS = {
  'no-transfer': 404,
  'transfer-expired': 410,
  'transfer-used': 409,
  'transfer-stale': 409,
  'transfer-taken': 409,
} as const;

export type TransferRefusalReason = keyof typeof TRANSFER_REFUSAL_STATUS;
export interface TransferRefusal {
  error: TransferRefusalReason;
}

/** The refusals a finish request shares with other routes. */
export const FINISH_TRANSFER_SHARED_REFUSAL_STATUS = {
  'already-a-member': JOIN_REQUEST_REFUSAL_STATUS['already-a-member'],
  'group-full': GROUP_REFUSAL_STATUS['group-full'],
} as const;

export const transferPath = (transferId: string) => `/transfers/${transferId}`;
export const transferApprovalPath = (transferId: string) =>
  `/transfers/${transferId}/approval`;
export const transferSocketPath = (transferId: string) =>
  `/transfers/${transferId}/socket`;
export const transferFinishPath = (transferId: string) =>
  `/transfers/${transferId}/finish`;

const TRANSFER_ID = /^[0-9a-f]{64}$/;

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

export function isApproveTransferRequest(
  value: unknown,
): value is ApproveTransferRequest {
  return (
    hasExactly(value, ['groups']) &&
    isList(
      value.groups,
      TRANSFER_GROUP_LIMIT,
      (group) =>
        hasExactly(group, ['groupId', 'epoch', 'cursor']) &&
        isId(group.groupId) &&
        isWhole(group.epoch, 1) &&
        isWhole(group.cursor, 0),
    ) &&
    distinct((value.groups as TransferGroup[]).map((group) => group.groupId))
  );
}

export function isTransferExpiryResponse(
  value: unknown,
): value is TransferExpiryResponse {
  return hasExactly(value, ['expiresAtMs']) && isWhole(value.expiresAtMs, 0);
}

export function isFinishTransferRequest(
  value: unknown,
): value is FinishTransferRequest {
  if (
    !hasExactly(value, ['groups']) ||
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
  return (
    hasExactly(value, ['error']) &&
    typeof value.error === 'string' &&
    Object.hasOwn(TRANSFER_REFUSAL_STATUS, value.error)
  );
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

/** The box that carries a bundle key: 73 bytes. */
const KEY_BOX_BYTES = 73;

/** The message `text` is, or undefined when it is none of them (SHARING-366.1). */
export function readTransferMessage(text: string): TransferMessage | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return;
  }
  if (typeof value !== 'object' || value === null) return;
  const message = value as Record<string, unknown>;
  const is = (...fields: string[]) => hasExactly(value, ['type', ...fields]);
  let ok = false;
  switch (message.type) {
    case 'hello':
      ok = is('boxKey') && isHexContent(message.boxKey, 32, 32);
      break;
    case 'key':
      ok = is('box') && isHexContent(message.box, KEY_BOX_BYTES, KEY_BOX_BYTES);
      break;
    case 'start':
      ok =
        is('count') &&
        isWhole(message.count, 1) &&
        message.count <= TRANSFER_CHUNK_COUNT_LIMIT;
      break;
    case 'ack':
      ok =
        is('index') &&
        isWhole(message.index, 0) &&
        message.index < TRANSFER_CHUNK_COUNT_LIMIT;
      break;
    case 'wrong-code':
    case 'ready':
    case 'done':
    case 'stop':
      ok = is();
  }
  return ok ? (value as TransferMessage) : undefined;
}
