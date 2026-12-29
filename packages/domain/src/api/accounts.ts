import { REFUSAL_STATUS } from './signed-request';

// How a phone is linked to an account at Apple or Google (ADR-0101,
// docs/specs/accounts/spec.md): what it sends, what the API answers, and the bytes whose
// hash binds a sign-in to the phone. The API hashes them with Web Crypto, the phone with
// `signInNonce` of the crypto entry point.

/**
 * Where a phone signs in (`PUT`, with a `SignInRequest` as JSON), signs out (`DELETE`) and
 * asks which account it is linked to (`GET`). The first two are answered 200 with `{}`.
 */
export const ACCOUNT_PATH = '/account';

/** Who vouches for a person. */
export type Provider = 'apple' | 'google';

/** The body of a sign-in. */
export interface SignInRequest {
  provider: Provider;
  /** The ID token, as the provider gave it to the phone. */
  token: string;
  /** The phone's X25519 public key: 64 lowercase hexadecimal characters. */
  boxKey: string;
  /** When the phone began the sign-in: milliseconds since the Unix epoch. */
  startedAtMs: number;
}

/** What the API answers, with status 200, to a phone that asks. */
export interface AccountResponse {
  /** The account the phone is linked to, or `null` when there is none. */
  account: {
    provider: Provider;
    /** When the provider issued the token of the last sign-in: milliseconds since the Unix epoch. */
    signedInAtMs: number;
  } | null;
}

/** The HTTP status of each refusal of a request to `ACCOUNT_PATH`. */
export const ACCOUNT_REFUSAL_STATUS = {
  request: REFUSAL_STATUS.request,
  /** The token is not the proof of a sign-in on this phone. */
  token: 403,
  /** The account is linked to another phone. */
  'in-use': 409,
  /** The provider's keys cannot be had now. */
  unavailable: 503,
} as const;

export type AccountRefusal = { error: keyof typeof ACCOUNT_REFUSAL_STATUS };

/** Whether `value` is exactly the body of a sign-in (ACCOUNTS-18.1). */
export function isSignInRequest(value: unknown): value is SignInRequest {
  void value;
  return false;
}

/** Whether a phone can read `value` as the API's answer when it asks (ACCOUNTS-3.1). */
export function isAccountResponse(value: unknown): value is AccountResponse {
  void value;
  return false;
}

/** Whether a phone can read `value` as the body of a refusal (ACCOUNTS-3.1). */
export function isAccountRefusal(value: unknown): value is AccountRefusal {
  void value;
  return false;
}

/** What a sign-in nonce is computed from. */
export interface SignInNonceInput {
  deviceId: string;
  /** The Ed25519 public key the device registered: 64 lowercase hexadecimal characters. */
  signingKey: string;
  /** The phone's X25519 public key: 64 lowercase hexadecimal characters. */
  boxKey: string;
  /** When the phone began the sign-in: milliseconds since the Unix epoch. */
  startedAtMs: number;
}

/**
 * The bytes whose SHA-256, in lowercase hexadecimal, is the sign-in nonce (ACCOUNTS-1.1).
 * Throws when a value is not written as ACCOUNTS-2.1 says.
 */
export function signInNonceBytes(input: SignInNonceInput): Uint8Array {
  void input;
  return new Uint8Array(0);
}
