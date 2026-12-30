/** An RSA public key as a provider's key list writes it (RFC 7518, 6.3.1). */
export interface RsaPublicKey {
  /** The modulus, in base64url. */
  n: string;
  /** The exponent, in base64url. */
  e: string;
}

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
  void input;
  throw new Error('Not implemented');
}
