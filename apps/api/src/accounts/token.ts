import {
  isWhole,
  signInNonceBytes,
  type Provider,
  type SignInRequest,
} from '@shared-expense/domain/api';
import type { AppEnv } from '../app';
import { toHex } from '../sharing/hex';
import { jsonOf } from '../sharing/signed-requests';
import { providerKey } from './provider-keys';

const RS256 = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
const BASE64URL = { alphabet: 'base64url', omitPadding: true } as const;
const DAY_MS = 86_400_000;
// Visible ASCII.
const SUBJECT = /^[\x21-\x7e]{1,255}$/;

/** What each provider writes in the `iss` of its tokens (ACCOUNTS-11.1). */
const ISSUERS: Record<Provider, readonly unknown[]> = {
  apple: ['https://appleid.apple.com'],
  google: ['https://accounts.google.com', 'accounts.google.com'],
};
/** The app's ID at Apple, which is its bundle ID (ACCOUNTS-12.1). It has none at Google. */
const APPLE_APP_ID = 'com.tomchen.sharedexpensetracker';

/** Who signed in, and when, as the provider vouches for it. */
export interface SignIn {
  provider: Provider;
  subject: string;
  signedInAtMs: number;
}

/** The bytes of a part of a token; undefined unless it is written as base64url writes them. */
function bytesOf(part: string) {
  try {
    const bytes = Uint8Array.fromBase64(part, BASE64URL);
    // Padding, white space and bits that belong to no byte are read without an error.
    return bytes.toBase64(BASE64URL) === part ? bytes : undefined;
  } catch {
    return undefined;
  }
}

/** The fields of a JSON object. Anything else has none of those a token needs. */
const fieldsOf = (bytes: Uint8Array) =>
  Object(jsonOf(bytes)) as Record<string, unknown>;

/** Whether `signature` is the RS256 signature of `signed` by the key pair of `key`. */
async function verifies(
  key: JsonWebKey,
  signature: Uint8Array<ArrayBuffer>,
  signed: Uint8Array<ArrayBuffer>,
): Promise<boolean> {
  try {
    const publicKey = await crypto.subtle.importKey('jwk', key, RS256, false, [
      'verify',
    ]);
    return await crypto.subtle.verify(RS256, publicKey, signature, signed);
  } catch {
    // What is no public key verifies nothing.
    return false;
  }
}

/**
 * The sign-in that the token proves for the phone that sent it, or the reason it is
 * refused for, in the order of ACCOUNTS-19.1. What the token says comes first, since that
 * asks nobody. None of it counts before the provider's own key has signed it. Its `kid`
 * only picks one of the keys that the provider lists: the algorithm, and where the keys
 * come from, are fixed (ACCOUNTS-29.1).
 */
export async function provenSignIn(
  env: AppEnv['Bindings'],
  phone: AppEnv['Variables'],
  { provider, token, boxKey, startedAtMs }: SignInRequest,
): Promise<SignIn | 'token' | 'unavailable'> {
  // A fourth part is enough to see that there are too many.
  const parts = token.split('.', 4).map(bytesOf);
  const [header, claims, signature] = parts;
  if (parts.length !== 3 || !header || !claims || !signature) return 'token';

  const { alg, kid, crit } = fieldsOf(header);
  const { iss, aud, exp, nonce, iat, sub } = fieldsOf(claims);
  const appIds: readonly unknown[] =
    provider === 'apple' ? [APPLE_APP_ID] : (env.googleClientIds ?? []);
  const nonceBytes = signInNonceBytes({
    deviceId: phone.deviceId,
    signingKey: phone.publicKey,
    boxKey,
    startedAtMs,
  });
  const digest = await crypto.subtle.digest(
    'SHA-256',
    Uint8Array.from(nonceBytes),
  );
  if (
    alg !== 'RS256' ||
    typeof kid !== 'string' ||
    kid === '' ||
    crit !== undefined ||
    !ISSUERS[provider].includes(iss) ||
    !appIds.includes(aud) ||
    !isWhole(exp, 0) ||
    env.now() >= exp * 1000 ||
    nonce !== toHex(new Uint8Array(digest)) ||
    !isWhole(iat, 0) ||
    Math.abs(iat * 1000 - startedAtMs) > DAY_MS ||
    typeof sub !== 'string' ||
    !SUBJECT.test(sub)
  ) {
    return 'token';
  }

  const key = await providerKey(env, provider, kid);
  if (typeof key === 'string') return key;
  const signed = new TextEncoder().encode(
    token.slice(0, token.lastIndexOf('.')),
  );
  if (!(await verifies(key, signature, signed))) return 'token';
  return { provider, subject: sub, signedInAtMs: iat * 1000 };
}
