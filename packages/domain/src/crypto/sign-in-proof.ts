import type { Provider, SignInNonceInput } from '../api/accounts';
import type { SyncAccount } from '../sync/sync';

// What a phone that wants a member's place shows of a sign-in, and what a phone of the
// group makes of it (docs/specs/accounts/spec.md, ADR-0103). Everything here works on
// values alone: the mobile app reads the roster and the member, and gets the provider's
// keys.

/** A sign-in on another phone: the token, and what its nonce binds it to. */
export interface SignInProof extends SignInNonceInput {
  provider: Provider;
  /** The ID token, as the provider gave it to that phone. */
  token: string;
}

/**
 * By what the phone knows now, the proof holds, or something speaks against it, or the phone
 * cannot tell yet, because it lacks the key that is to have signed the token (ACCOUNTS-54.1,
 * ACCOUNTS-64.1).
 */
export type ProofVerdict = 'holds' | 'fails' | 'unknown';

/** Whether `proof` is the member's own sign-in on another phone. Never throws. */
export function judgeSignInProof(input: {
  proof: SignInProof;
  /** The app's IDs at the proof's provider. */
  appIds: readonly string[];
  groupId: string;
  /** The account unit of the member whose place it is about; undefined when it has none. */
  account: SyncAccount | undefined;
  /** What the provider's key list has under `keys`; undefined while the phone has no list. */
  keys: readonly unknown[] | undefined;
}): ProofVerdict {
  void input;
  throw new Error('Not implemented');
}
