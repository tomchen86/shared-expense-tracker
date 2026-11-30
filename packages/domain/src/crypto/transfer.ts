import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import {
  abytes,
  bytesToHex,
  concatBytes,
  hexToBytes,
  utf8ToBytes,
} from '@noble/hashes/utils.js';

// The transfer code and what is made from it (ADR-0048, SHARING-331.1 to 334.1). Only
// the mobile app imports this, through the crypto entry point. Every random byte comes
// from the caller.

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

/** The three values a transfer code gives. */
export interface TransferSecrets {
  /** 32 bytes. Only the request that finishes the transfer carries it. */
  token: Uint8Array;
  /** 32 bytes. It encrypts the bundle's chunks and never leaves the phone. */
  bundleKey: Uint8Array;
  /** The SHA-256 of the token: 64 lowercase hexadecimal characters. */
  transferId: string;
}

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CODE_LENGTH = 28;
const CODE = /^[0-9A-HJKMNP-TV-Z]{28}$/;
const BUNDLE_VERSION = 1;
const KEY_HEX = /^[0-9a-f]{64}$/;
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** A transfer code from 28 random bytes: its 28 characters, the standard form. */
export function makeTransferCode(random: Uint8Array): string {
  abytes(random, CODE_LENGTH, 'Random bytes');
  return Array.from(random, (byte) => ALPHABET[byte & 31]).join('');
}

/** The code as it is shown: groups of four with `-` between them. */
export function formatTransferCode(code: string): string {
  return code.match(/.{1,4}/g)?.join('-') ?? '';
}

/** The standard form of the code the text holds, or undefined when it holds none. */
export function readTransferCode(text: string): string | undefined {
  const code = text
    .replace(/[\s-]/g, '')
    // Only ASCII letters: a wider uppercase can turn one character into two.
    .replace(/[a-z]/g, (letter) => letter.toUpperCase())
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  return CODE.test(code) ? code : undefined;
}

/** The token, the bundle key and the transfer ID of a code in its standard form. */
export function transferSecrets(code: string): TransferSecrets {
  // SHARING-12.1's derivation with no salt, written out: index.ts re-exports this file.
  const derive = (purpose: string) =>
    hkdf(sha256, utf8ToBytes(code), undefined, utf8ToBytes(purpose), 32);
  const token = derive('shared-expense/transfer/token/v1');
  return {
    token,
    bundleKey: derive('shared-expense/transfer/bundle/v1'),
    transferId: bytesToHex(sha256(token)),
  };
}

/** `https://<host of the API's URL>/t#<code>`. */
export function transferLink(apiUrl: string, code: string): string {
  // The host with its port: what follows the scheme, up to the path.
  const host = apiUrl.replace(/^[^:]*:\/\//, '').split(/[/?#]/)[0];
  return `https://${host}/t#${code}`;
}

/** The standard form of the code a transfer link carries, or undefined for any other link. */
export function readTransferLink(link: string): string | undefined {
  const match =
    /^(?:https:\/\/[^/?#]+\/t|shared-expense-tracker:\/\/t)#(.*)$/.exec(link);
  return match ? readTransferCode(match[1]) : undefined;
}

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
