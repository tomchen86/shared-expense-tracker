import { utf8ToBytes } from '@noble/hashes/utils.js';
import {
  isProvider,
  type Provider,
  type SignInNonceInput,
} from '../api/accounts';
import { fieldsOf, isWhole } from '../api/wire';
import type { SyncAccount } from '../sync/sync';
import { utf8Text } from '../sync/utf8';
import { base64urlBytes } from './base64url';
import { isRs256Key, verifiesRs256, type RsaPublicKey } from './rs256';
import { accountCode, signInNonce } from './sign-in';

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

const DAY_MS = 86_400_000;

/** What each provider writes in the `iss` of its tokens (ACCOUNTS-11.1). */
const ISSUERS: Record<Provider, readonly unknown[]> = {
  apple: ['https://appleid.apple.com'],
  google: ['https://accounts.google.com', 'accounts.google.com'],
};

/** Whether a key in a provider's list counts; anything else there is passed over (ACCOUNTS-64.1). */
export function isProviderKey(listed: unknown): listed is RsaPublicKey {
  const { kty, kid, use, alg } = fieldsOf(listed);
  return (
    kty === 'RSA' &&
    typeof kid === 'string' &&
    (use === undefined || use === 'sig') &&
    (alg === undefined || alg === 'RS256') &&
    isRs256Key(listed)
  );
}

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
  try {
    const { proof, groupId, keys } = input;
    const { provider, token, startedAtMs } = proof;
    const appIds: readonly unknown[] = input.appIds;
    // A fourth part is enough to see that there are too many.
    const parts = token.split('.', 4);
    const [header, claims, signature] = parts.map(base64urlBytes);
    if (parts.length !== 3 || !header || !claims || !signature) return 'fails';

    const { alg, kid, crit } = fieldsOf(JSON.parse(utf8Text(header)));
    const { iss, aud, nonce, iat, sub } = fieldsOf(
      JSON.parse(utf8Text(claims)),
    );
    const { code, signedInAtMs } = fieldsOf(input.account);
    // What needs no key comes first, so that nobody is asked for a key in vain.
    if (
      alg !== 'RS256' ||
      typeof kid !== 'string' ||
      kid === '' ||
      crit !== undefined ||
      !isProvider(provider) ||
      !ISSUERS[provider].includes(iss) ||
      !appIds.includes(aud) ||
      nonce !== signInNonce(proof) ||
      !isWhole(iat, 0) ||
      Math.abs(iat * 1000 - startedAtMs) > DAY_MS ||
      code !== accountCode({ provider, subject: sub as string, groupId }) ||
      !isWhole(signedInAtMs, 0) ||
      iat * 1000 <= signedInAtMs ||
      signature.length < 256 ||
      signature.length > 512
    ) {
      return 'fails';
    }

    const named = (Array.isArray(keys) ? keys : []).filter(
      (key) => fieldsOf(key).kid === kid && isProviderKey(key),
    );
    if (named.length === 0) return 'unknown';
    const message = utf8ToBytes(token.slice(0, token.lastIndexOf('.')));
    return named.some((key) => verifiesRs256({ key, message, signature }))
      ? 'holds'
      : 'fails';
  } catch {
    // What is no proof, no JSON, or has no nonce or no account code (ACCOUNTS-2.1,
    // ACCOUNTS-51.1), proves nothing.
    return 'fails';
  }
}
