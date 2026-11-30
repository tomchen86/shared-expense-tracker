import { GROUP_REFUSAL_STATUS, type UploadedEvent } from './group-events';
import { JOIN_REQUEST_REFUSAL_STATUS } from './join-requests';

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
  | { error: 'too-many-guesses'; retryAfterMs: number };

export type TransferRefusalReason = TransferRefusal['error'];

/** The HTTP status of each of these refusals. */
export const TRANSFER_REFUSAL_STATUS: Record<TransferRefusalReason, number> = {
  'no-transfer': 404,
  'transfer-expired': 410,
  'transfer-used': 409,
  'transfer-stale': 409,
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

// #145: the implementer writes these. Until then each one throws, so the acceptance
// tests fail on what they check.
const todo = (): never => {
  throw new Error('Not implemented: the transfer API (#145)');
};

/** Whether `value` is a transfer ID: 64 lowercase hexadecimal characters. */
export function isTransferId(value: unknown): value is string {
  void value;
  return todo();
}

export function isUploadTransferChunkRequest(
  value: unknown,
): value is UploadTransferChunkRequest {
  void value;
  return todo();
}

export function isTransferChunkStoredResponse(
  value: unknown,
): value is TransferChunkStoredResponse {
  void value;
  return todo();
}

export function isTransferResponse(value: unknown): value is TransferResponse {
  void value;
  return todo();
}

export function isTransferChunkResponse(
  value: unknown,
): value is TransferChunkResponse {
  void value;
  return todo();
}

export function isFinishTransferRequest(
  value: unknown,
): value is FinishTransferRequest {
  void value;
  return todo();
}

export function isFinishTransferResponse(
  value: unknown,
): value is FinishTransferResponse {
  void value;
  return todo();
}

export function isTransferRefusal(value: unknown): value is TransferRefusal {
  void value;
  return todo();
}
