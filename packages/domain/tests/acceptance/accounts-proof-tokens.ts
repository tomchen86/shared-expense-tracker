import type * as NodeBuffer from 'node:buffer';
import type * as NodeCrypto from 'node:crypto';
import type { SignInProof } from '../../src/crypto';

// Sign-ins on another phone, and the tokens that Apple and Google would give for them
// (ADR-0103). The tokens, their signatures, the nonce and the account codes are put together
// here from the words of the accounts spec, with key pairs of the test's own and with Node's
// crypto, which the code under test does not have. The tests of the mobile app use this file
// too.

const { Buffer } = jest.requireActual<typeof NodeBuffer>('node:buffer');
const {
  constants,
  createHash,
  createHmac,
  createPublicKey,
  generateKeyPairSync,
  sign,
} = jest.requireActual<typeof NodeCrypto>('node:crypto');

type Provider = SignInProof['provider'];

// The scenarios

/** The start of Casey's sign-in on the new phone. */
export const T = 1794983520000;
export const SECOND = 1_000;
export const MINUTE = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;

export const BRISBANE = '9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8';
export const ANOTHER_GROUP = 'c4d5e6f7-0a1b-4c2d-8e3f-4a5b6c7d8e9f';

export const CASEYS_APPLE = '001234.f9e8d7c6b5a4938271605f4e3d2c1b0a.0633';
export const CASEYS_GOOGLE = '103547991597142817347';
export const TAYLORS_APPLE = '001234.0a1b2c3d4e5f60718293a4b5c6d7e8f9.0632';

/** The codes that the spec gives for them in Brisbane. */
export const CASEYS_APPLE_CODE =
  '4f3fd2184dcfff6ca7742d3079536d8a4ec301c024ce25b5d5ce380ab0df608c';
export const CASEYS_GOOGLE_CODE =
  '106ab750bedced8ac8d6f8d45e1f5ba388d48730274b6d6227dab295a2b27ff1';
export const TAYLORS_APPLE_CODE =
  '1f962439817632b50fa524459f0d4434a35dbc00c6b3f0f4651b1919a0a52de6';

/** When Casey signed in on the old phone: thirty days before the start. */
export const SIGNED_IN = 1792391520000;

/** The app's ID at Apple. */
export const APPLE_APP = 'com.tomchen.sharedexpensetracker';
/** What a test gives the app as its IDs at Google. */
export const GOOGLE_APP = '123456789012-tests.apps.googleusercontent.com';
export const GOOGLE_APP_TOO = '123456789012-more.apps.googleusercontent.com';

export const OLD_PHONE = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
/** The phone that Casey signed in on, and what its sign-in is bound to. */
export const NEW_PHONE = {
  deviceId: '5b8c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4',
  signingKey:
    '3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c',
  boxKey: '8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a',
  startedAtMs: T,
};

/** The sign-in nonce, as ACCOUNTS-1.1 words it. */
export const nonceOf = (phone: typeof NEW_PHONE): string =>
  createHash('sha256')
    .update(
      `["shared-expense/sign-in/v1","${phone.deviceId}","${phone.signingKey}","${phone.boxKey}",${phone.startedAtMs}]`,
      'utf8',
    )
    .digest('hex');

/** An account code as ACCOUNTS-50.1 words it, also for what is no `sub`. */
export const codeOf = (
  provider: string,
  subject: unknown,
  groupId = BRISBANE,
): string =>
  createHash('sha256')
    .update(
      JSON.stringify([
        'shared-expense/account-code/v1',
        provider,
        subject,
        groupId,
      ]),
      'utf8',
    )
    .digest('hex');

// Keys

/** A key pair that signs tokens, under a key ID. */
export interface SigningKey {
  kid: string;
  privateKey: NodeCrypto.KeyObject;
  /** The public key as its provider lists it. */
  listed: Record<string, unknown>;
}

// An RSA key pair takes long to make, so a file makes each of them once.
const pairs = new Map<string, NodeCrypto.KeyObject>();

/** The key pair of this name under `kid`, written as `provider` writes its keys. */
export function keyPair(
  name: string,
  kid: string,
  provider: Provider = 'apple',
  { bits = 2048, exponent = 65537 } = {},
): SigningKey {
  const privateKey =
    pairs.get(name) ??
    generateKeyPairSync('rsa', {
      modulusLength: bits,
      publicExponent: exponent,
    }).privateKey;
  pairs.set(name, privateKey);
  const { n, e } = privateKey.export({ format: 'jwk' });
  return {
    kid,
    privateKey,
    listed:
      provider === 'apple'
        ? { kty: 'RSA', kid, use: 'sig', alg: 'RS256', n, e }
        : { n, use: 'sig', kid, e, alg: 'RS256', kty: 'RSA' },
  };
}

/** A P-256 key pair under `kid`, as a provider would list one beside its RSA keys. */
export function ellipticKeyPair(kid: string): SigningKey {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const { x, y } = privateKey.export({ format: 'jwk' });
  return {
    kid,
    privateKey,
    listed: { kty: 'EC', kid, use: 'sig', alg: 'ES256', crv: 'P-256', x, y },
  };
}

/** The key that signs a provider's tokens here, and another one that the provider lists. */
export const KID: Record<Provider, string> = {
  apple: 'Sf2lFqwkpX',
  google: 'e8a1c2d3f4b5a6978877665544332211ffeeddcc',
};
export const OTHER_KID: Record<Provider, string> = {
  apple: 'U5R8cHbGw4',
  google: '0123456789abcdef0123456789abcdef01234567',
};
export const signingKey = (provider: Provider = 'apple') =>
  keyPair('signing', KID[provider], provider);
export const otherKey = (provider: Provider = 'apple') =>
  keyPair('other', OTHER_KID[provider], provider);
/** The key of somebody who is no provider, under `kid`. */
export const strangersKey = (kid: string) => keyPair('stranger', kid);

/** What the provider's key list has: two keys, of which the second one signs the tokens. */
export const listedKeys = (provider: Provider = 'apple') => [
  otherKey(provider).listed,
  signingKey(provider).listed,
];

// Signatures

type Signs = (data: Uint8Array, key: SigningKey) => Uint8Array;

export const rs256: Signs = (data, { privateKey }) =>
  sign('sha256', data, privateKey);
export const rs384: Signs = (data, { privateKey }) =>
  sign('sha384', data, privateKey);
export const rs512: Signs = (data, { privateKey }) =>
  sign('sha512', data, privateKey);
export const ps256: Signs = (data, { privateKey }) =>
  sign('sha256', data, {
    key: privateKey,
    padding: constants.RSA_PKCS1_PSS_PADDING,
    saltLength: constants.RSA_PSS_SALTLEN_DIGEST,
  });
export const es256: Signs = (data, { privateKey }) =>
  sign('sha256', data, { key: privateKey, dsaEncoding: 'ieee-p1363' });
/** With the public key, as everybody can read it, for the secret. */
export const hs256: Signs = (data, { privateKey }) =>
  createHmac(
    'sha256',
    createPublicKey(privateKey).export({ type: 'spki', format: 'pem' }),
  )
    .update(data)
    .digest();
export const unsigned: Signs = () => new Uint8Array();

// Tokens

/** What differs from Casey's right token. A field that is `undefined` is left out. */
export interface TokenChanges {
  header?: Record<string, unknown>;
  claims?: Record<string, unknown>;
  /** The header's or the claims' bytes, in place of their JSON. */
  headerBytes?: Uint8Array | string;
  claimsBytes?: Uint8Array | string;
  /** How one of the first two parts is written, before both are signed. */
  writes?: (part: string, index: number) => string;
  key?: SigningKey;
  signs?: Signs;
}

export const base64url = (value: Uint8Array | string) =>
  Buffer.from(value as string).toString('base64url');

/** The header and the claims of Casey's token, which the provider issued a minute after the start. */
export const headerOf = (provider: Provider): Record<string, unknown> =>
  provider === 'apple'
    ? { kid: KID.apple, alg: 'RS256' }
    : { alg: 'RS256', kid: KID.google, typ: 'JWT' };

export const claimsOf = (provider: Provider): Record<string, unknown> => {
  const iat = (T + MINUTE) / SECOND;
  const nonce = nonceOf(NEW_PHONE);
  return provider === 'apple'
    ? {
        iss: 'https://appleid.apple.com',
        aud: APPLE_APP,
        exp: iat + 86_400,
        iat,
        sub: CASEYS_APPLE,
        nonce,
        c_hash: 'q0mSbQqRzT2pZ1bV5xw3Fg',
        auth_time: iat,
        nonce_supported: true,
      }
    : {
        iss: 'https://accounts.google.com',
        azp: GOOGLE_APP,
        aud: GOOGLE_APP,
        sub: CASEYS_GOOGLE,
        nonce,
        iat,
        exp: iat + 3_600,
      };
};

/** Casey's token with `changes`, signed as it then is. */
export function tokenOf(
  provider: Provider,
  changes: TokenChanges = {},
): string {
  const { key = signingKey(provider), signs = rs256 } = changes;
  const written = [
    changes.headerBytes ??
      JSON.stringify({ ...headerOf(provider), ...changes.header }),
    changes.claimsBytes ??
      JSON.stringify({ ...claimsOf(provider), ...changes.claims }),
  ]
    .map((part) => base64url(part))
    .map((part, index) => changes.writes?.(part, index) ?? part)
    .join('.');
  return `${written}.${base64url(signs(Buffer.from(written, 'utf8'), key))}`;
}

/** Casey's sign-in on the new phone, with a token that has `changes`. */
export const proofOf = (
  provider: Provider = 'apple',
  changes: TokenChanges = {},
): SignInProof => ({
  provider,
  token: tokenOf(provider, changes),
  ...NEW_PHONE,
});

/** The parts of a token, and the token of these parts. */
export const partsOf = (token: string) =>
  token.split('.') as [string, string, string];

/** The bytes of a token's signature. */
export const signatureOf = (token: string) =>
  Uint8Array.from(Buffer.from(partsOf(token)[2], 'base64url'));

/** The same token with another signature. */
export const withSignature = (token: string, signature: Uint8Array) =>
  [...partsOf(token).slice(0, 2), base64url(signature)].join('.');
