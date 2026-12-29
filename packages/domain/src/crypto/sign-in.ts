import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { signInNonceBytes, type SignInNonceInput } from '../api/accounts';

/**
 * The sign-in nonce, which the phone hands Apple or Google and which they put into the
 * token (ACCOUNTS-1.1, ADR-0101). Throws when a value is not written as ACCOUNTS-2.1 says.
 */
export function signInNonce(input: SignInNonceInput): string {
  return bytesToHex(sha256(signInNonceBytes(input)));
}
