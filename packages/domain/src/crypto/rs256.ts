import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, isBytes } from '@noble/hashes/utils.js';
import { fieldsOf } from '../api/wire';
import { base64urlBytes } from './base64url';

/** An RSA public key as a provider's key list writes it (RFC 7518, 6.3.1). */
export interface RsaPublicKey {
  /** The modulus, in base64url. */
  n: string;
  /** The exponent, in base64url. */
  e: string;
}

/** 65537, the one exponent that RS256 is checked with. */
const EXPONENT = 'AQAB';
/** What stands before the hash in a padded message: the name of SHA-256 with its NULL, in DER. */
const SHA256_NAME = '3031300d060960864801650304020105000420';

/** The modulus of a key that RS256 is checked with; undefined for anything else (ACCOUNTS-53.1). */
function modulusOf(key: unknown): Uint8Array | undefined {
  const { n, e } = fieldsOf(key);
  const modulus = base64urlBytes(n);
  if (
    e !== EXPONENT ||
    !modulus ||
    modulus.length < 256 ||
    modulus.length > 512 ||
    // No zero byte in front, and 2048 bits in 256 bytes need the highest bit.
    modulus[0] < (modulus.length === 256 ? 0x80 : 1) ||
    modulus[modulus.length - 1] % 2 === 0
  ) {
    return undefined;
  }
  return modulus;
}

/** Whether RS256 is checked with such a key at all (ACCOUNTS-53.1). */
export const isRs256Key = (key: unknown): key is RsaPublicKey =>
  modulusOf(key) !== undefined;

const numberIn = (hex: string) => BigInt(`0x${hex}`);

/**
 * Whether `signature` is the one that RS256, RSASSA-PKCS1-v1_5 with SHA-256, has for
 * `message` under `key` (ACCOUNTS-52.1, ACCOUNTS-53.1, ADR-0103). Never throws: what is no
 * key and no signature verifies nothing.
 */
export function verifiesRs256(input: {
  key: RsaPublicKey;
  message: Uint8Array;
  signature: Uint8Array;
}): boolean {
  const { key, message, signature } = input;
  const modulus = modulusOf(key);
  if (!modulus || !isBytes(signature) || signature.length !== modulus.length)
    return false;
  const n = numberIn(bytesToHex(modulus));
  const s = numberIn(bytesToHex(signature));
  if (s >= n) return false;
  // The exponent is 2 to the 16th, and 1.
  let power = s;
  for (let squared = 0; squared < 16; squared += 1) power = (power * power) % n;
  power = (power * s) % n;

  // The one right padded message. Nothing is read out of the signature: with as many bytes,
  // the two numbers are the same only when every byte is.
  const end = `00${SHA256_NAME}${bytesToHex(sha256(message))}`;
  const filling = 'ff'.repeat(modulus.length - 2 - end.length / 2);
  return power === numberIn(`0001${filling}${end}`);
}
