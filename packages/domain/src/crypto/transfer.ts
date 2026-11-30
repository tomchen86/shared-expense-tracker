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

// #145: the implementer writes these. Until then each one throws, so the acceptance
// tests fail on what they check.
const todo = (): never => {
  throw new Error('Not implemented: the transfer code (#145)');
};

/** A transfer code from 28 random bytes: its 28 characters, the standard form. */
export function makeTransferCode(random: Uint8Array): string {
  void random;
  return todo();
}

/** The code as it is shown: groups of four with `-` between them. */
export function formatTransferCode(code: string): string {
  void code;
  return todo();
}

/** The standard form of the code the text holds, or undefined when it holds none. */
export function readTransferCode(text: string): string | undefined {
  void text;
  return todo();
}

/** The token, the bundle key and the transfer ID of a code in its standard form. */
export function transferSecrets(code: string): TransferSecrets {
  void code;
  return todo();
}

/** `https://<host of the API's URL>/t#<code>`. */
export function transferLink(apiUrl: string, code: string): string {
  void apiUrl;
  void code;
  return todo();
}

/** The standard form of the code a transfer link carries, or undefined for any other link. */
export function readTransferLink(link: string): string | undefined {
  void link;
  return todo();
}

/** The bundle's bytes: version, the group keys as JSON with their length, then the file. */
export function encodeTransferBundle(bundle: TransferBundle): Uint8Array {
  void bundle;
  return todo();
}

/** What the bytes hold, or undefined when they are no bundle. */
export function decodeTransferBundle(
  bytes: Uint8Array,
): TransferBundle | undefined {
  void bytes;
  return todo();
}

/** The associated data of one chunk: label, transfer ID, index and count, one per line. */
export function transferChunkAssociatedData(chunk: {
  transferId: string;
  index: number;
  count: number;
}): Uint8Array {
  void chunk;
  return todo();
}
