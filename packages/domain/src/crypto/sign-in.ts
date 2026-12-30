import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import {
  signInNonceBytes,
  type Provider,
  type SignInNonceInput,
} from '../api/accounts';

/**
 * The sign-in nonce, which the phone hands Apple or Google and which they put into the
 * token (ACCOUNTS-1.1, ADR-0101). Throws when a value is not written as ACCOUNTS-2.1 says.
 */
export function signInNonce(input: SignInNonceInput): string {
  return bytesToHex(sha256(signInNonceBytes(input)));
}

/** What an account code is computed from. */
export interface AccountCodeInput {
  provider: Provider;
  /** The ID that the provider has for the person: the `sub` of its tokens. */
  subject: string;
  groupId: string;
}

/**
 * What stands for an account in one group: 64 lowercase hexadecimal characters
 * (ACCOUNTS-50.1, ADR-0103). Throws when a value is not written as ACCOUNTS-51.1 says.
 */
export function accountCode(input: AccountCodeInput): string {
  void input;
  throw new Error('Not implemented');
}
