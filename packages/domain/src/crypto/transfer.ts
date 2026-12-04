import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import {
  abytes,
  bytesToHex,
  concatBytes,
  hexToBytes,
  utf8ToBytes,
} from '@noble/hashes/utils.js';

// What a move to a new phone is made of (ADR-0051, SHARING-334.1, SHARING-363.1 to
// 364.1): the pairing code a QR code holds, the six digits, and the bundle. Only the
// mobile app imports this, through the crypto entry point, which adds the box that
// carries the bundle key. Every random byte comes from the caller.

/** The most plaintext bytes of one chunk, so that a chunk's content is at most 256 KiB. */
export const TRANSFER_CHUNK_PLAINTEXT_LIMIT = 262_103;

/** A group key the bundle carries. */
export interface TransferGroupKey {
  groupId: string;
  epoch: number;
  /** The key's 32 bytes. */
  key: Uint8Array;
}

/** What a bundle holds: the export file and the group keys. Never the seed. */
export interface TransferBundle {
  file: Uint8Array;
  keys: TransferGroupKey[];
}

/** What a pairing code holds. */
export interface TransferPairing {
  /** 64 lowercase hexadecimal characters, chosen by the new phone. */
  transferId: string;
  /** The new phone's box public key: 32 bytes. */
  boxPublicKey: Uint8Array;
}

const BUNDLE_VERSION = 1;
const TRANSFER_ID = /^[0-9a-f]{64}$/;
const PAIRING = /^semove1-([0-9a-f]{64})-([0-9a-f]{64})$/;
const VERIFICATION_CODE = /^[0-9]{6}$/;
const KEY_HEX = /^[0-9a-f]{64}$/;
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** The bundle's bytes: version, the group keys as JSON with their length, then the file. */
export function encodeTransferBundle(bundle: TransferBundle): Uint8Array {
  const keys = [...bundle.keys]
    .sort((a, b) =>
      a.groupId === b.groupId
        ? a.epoch - b.epoch
        : a.groupId < b.groupId
          ? -1
          : 1,
    )
    .map((key) => ({
      groupId: key.groupId,
      epoch: key.epoch,
      key: bytesToHex(key.key),
    }));
  const json = utf8ToBytes(JSON.stringify({ keys }));
  const header = new Uint8Array(5);
  header[0] = BUNDLE_VERSION;
  new DataView(header.buffer).setUint32(1, json.length);
  return concatBytes(header, json, bundle.file);
}

function isBundleKey(
  value: unknown,
): value is { groupId: string; epoch: number; key: string } {
  return (
    typeof value === 'object' &&
    value !== null &&
    Object.keys(value).length === 3 &&
    'groupId' in value &&
    'epoch' in value &&
    'key' in value &&
    typeof value.groupId === 'string' &&
    UUID.test(value.groupId) &&
    typeof value.epoch === 'number' &&
    Number.isSafeInteger(value.epoch) &&
    value.epoch >= 1 &&
    typeof value.key === 'string' &&
    KEY_HEX.test(value.key)
  );
}

/** What the bytes hold, or undefined when they are no bundle. */
export function decodeTransferBundle(
  bytes: Uint8Array,
): TransferBundle | undefined {
  if (bytes.length < 5 || bytes[0] !== BUNDLE_VERSION) return;
  const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(1);
  if (length > bytes.length - 5) return;
  // A keys part is only ever ASCII: every one of its values is.
  let json = '';
  for (const byte of bytes.subarray(5, 5 + length)) {
    if (byte >= 0x80) return;
    json += String.fromCharCode(byte);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return;
  }
  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    Object.keys(parsed).length !== 1 ||
    !('keys' in parsed) ||
    !Array.isArray(parsed.keys) ||
    ![...parsed.keys].every(isBundleKey)
  )
    return;
  const entries = parsed.keys as {
    groupId: string;
    epoch: number;
    key: string;
  }[];
  if (
    new Set(entries.map((entry) => `${entry.groupId}/${entry.epoch}`)).size !==
    entries.length
  )
    return;
  return {
    file: bytes.slice(5 + length),
    keys: entries.map((entry) => ({
      groupId: entry.groupId,
      epoch: entry.epoch,
      key: hexToBytes(entry.key),
    })),
  };
}

/** The associated data of one chunk: label, transfer ID, index and count, one per line. */
export function transferChunkAssociatedData(chunk: {
  transferId: string;
  index: number;
  count: number;
}): Uint8Array {
  return utf8ToBytes(
    `shared-expense/transfer/v1\n${chunk.transferId}\n${chunk.index}\n${chunk.count}`,
  );
}

/** Throws unless `transferId` is 64 lowercase hexadecimal characters. */
export function requireTransferId(transferId: string): void {
  if (!TRANSFER_ID.test(transferId)) throw new Error('Not a transfer ID');
}

/** `semove1-<transfer ID>-<box public key>` (SHARING-363.1). */
export function transferPairingCode(pairing: TransferPairing): string {
  requireTransferId(pairing.transferId);
  abytes(pairing.boxPublicKey, 32, 'Box public key');
  return `semove1-${pairing.transferId}-${bytesToHex(pairing.boxPublicKey)}`;
}

/** What the pairing code in `text` holds, or undefined when the text is none (SHARING-363.1). */
export function readTransferPairingCode(
  text: string,
): TransferPairing | undefined {
  const match = PAIRING.exec(text.replace(/[ \t\r\n]/g, ''));
  if (match) {
    return { transferId: match[1], boxPublicKey: hexToBytes(match[2]) };
  }
}

/**
 * The six digits of 4 random bytes, or undefined when they give none and the caller has
 * to draw 4 more (SHARING-364.1).
 */
export function transferVerificationCode(
  random: Uint8Array,
): string | undefined {
  abytes(random, 4, 'Random bytes');
  const number = new DataView(random.buffer, random.byteOffset).getUint32(0);
  // Below a multiple of a million, so that every code is as likely as any other.
  if (number < 4_294_000_000) {
    return String(number % 1_000_000).padStart(6, '0');
  }
}

/** Whether `text` is a verification code: exactly six digits (SHARING-364.1). */
export function isTransferVerificationCode(text: string): boolean {
  return VERIFICATION_CODE.test(text);
}

/** The salt of the box that carries the bundle key (SHARING-364.1). */
export function transferVerificationSalt(code: string): Uint8Array {
  if (!isTransferVerificationCode(code)) {
    throw new Error('Not a verification code');
  }
  // SHARING-12.1's derivation with no salt, written out: index.ts re-exports this file.
  return hkdf(
    sha256,
    utf8ToBytes(code),
    undefined,
    utf8ToBytes('shared-expense/transfer/verification/v1'),
    32,
  );
}

/** The context of the box that carries a transfer's bundle key (SHARING-365.1). */
export function transferKeyContext(transferId: string): Uint8Array {
  requireTransferId(transferId);
  return utf8ToBytes(`shared-expense/transfer/key/v1\n${transferId}`);
}
