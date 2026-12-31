import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import {
  isProvider,
  signInNonceBytes,
  type Provider,
  type SignInNonceInput,
} from '../api/accounts';
import { isId } from '../api/wire';

/**
 * The sign-in nonce, which the phone hands Apple or Google and which they put into the
 * token (ACCOUNTS-1.1, ADR-0101). Throws when a value is not written as ACCOUNTS-2.1 says.
 */
export function signInNonce(input: SignInNonceInput): string {
  return bytesToHex(sha256(signInNonceBytes(input)));
}

// Visible ASCII.
const SUBJECT = /^[\x21-\x7e]{1,255}$/;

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
  const { provider, subject, groupId } = input;
  if (
    !isProvider(provider) ||
    typeof subject !== 'string' ||
    !SUBJECT.test(subject) ||
    !isId(groupId)
  ) {
    throw new Error('An account code needs a provider, a `sub` and a group ID');
  }
  const values = ['shared-expense/account-code/v1', provider, subject, groupId];
  return bytesToHex(sha256(utf8ToBytes(JSON.stringify(values))));
}
